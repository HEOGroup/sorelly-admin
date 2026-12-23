// Sorelly Admin · montagem — lib/lista-segura.js (23/12/2026)
// LISTAS FINANCEIRAS: nenhuma tela apaga nem troca lançamento de outra pessoa. Usado pela tela (lib/sync-modulos.js) e pelo servidor (src/server/estado-modulo.js).
//
// Defeito que resolve (23/12/2026, cartões da Pontual que sumiam):
//   1. a lista tinha números repetidos; a diferença por número (lib/estado-patch.js) desistia e mandava a lista INTEIRA ({$set}): uma tela atrasada apagava o que os outros tinham lançado;
//   2. duas telas criavam lançamentos diferentes com o MESMO número: o segundo entrava no lugar do primeiro (também em listas sem número repetido);
//   3. excluir por número levava junto a outra venda com o mesmo número.
//
// Como funciona: cada item alterado ou excluído leva a impressão (hash) de como a tela o recebeu. O servidor acha o item pelo número E pela impressão, dentro da transação:
//   - item novo com número já usado por outro pagamento recebe outro número (a tela recebe de volta);
//   - item novo que já entrou (mesmo código uid, ou mesma origem automática) não entra de novo;
//   - campo que outra pessoa mudou depois: a mudança antiga é recusada e a pessoa é avisada; campos diferentes do mesmo item se juntam;
//   - exclusão só vale para o item exato e nunca tira mais de um;
//   - tela antiga (sem impressão) só inclui: troca de lista inteira, alteração e exclusão são recusadas;
//   - quando o item novo recebe outro número, tudo o que a MESMA tela apontou para ele muda junto (trocaRefs): o Pix, a parcela, o link e a chave da data nunca ficam no pedido ou no fornecedor de outra pessoa.
// Formato (a parte `s` é a novidade; o resto é o $a de lib/estado-patch.js, então o histórico continua legível):
//   {$a:{u:[itens novos ou alterados], r:[números excluídos], p:[novos que vão no começo], n:[números criados], s:{b:[por item de u: {t:uid} se novo, {h:impressão, c:{campo:valor antes}, t:uid} se alterado], x:[por item de r: {h, t}]}}}

var LISTAS = {pf:["fornecedores", "pedidos", "mqPassadas", "lancamentos", "pagamentos", "mqBaixas"], ff:["pix", "repasses", "dividas"]};
var CITADAS = {pf:["fornecedores", "pedidos"]};   // listas cujo número aparece em outros itens (na Família os números são sorteados e não se repetem). A ordem importa: o pedido cita o fornecedor
var SEQ_DA_LISTA = {fornecedores:"F", lancamentos:"L", pedidos:"P", mqPassadas:"mqP", pagamentos:"Pg", mqBaixas:"mqB"};
var ANEXA = {hist:1, pedHist:1, historico:1};   // campos que só crescem: duas pessoas podem escrever, as linhas das duas ficam
// campos que dizem QUAL é o pagamento (usados só quando o item não tem uid nem origem automática)
var QUAL_E = ["fornId", "origemPix", "ajusteChave", "par", "revendedora", "rev", "numero", "valor", "total", "data", "personaId", "dividaId"];

var ehObj = function(v){ return v!==null && typeof v==="object" && !Array.isArray(v); };
var tem = function(o, k){ return Object.prototype.hasOwnProperty.call(o, k); };
function canon(v){ if(Array.isArray(v)) return v.map(canon); if(ehObj(v)){ var o = {}; Object.keys(v).sort().forEach(function(k){ if(v[k]!==undefined) o[k] = canon(v[k]); }); return o; } return v; }
function txt(v){ return JSON.stringify(canon(v===undefined ? null : v)); }
function impressao(t){   // cyrb53: rápido, igual na tela e no servidor
  var a = 0xdeadbeef, b = 0x41c6ce57; for(var i = 0; i < t.length; i++){ var c = t.charCodeAt(i); a = Math.imul(a^c, 2654435761); b = Math.imul(b^c, 1597334677); }
  a = Math.imul(a^(a>>>16), 2246822507)^Math.imul(b^(b>>>13), 3266489909); b = Math.imul(b^(b>>>16), 2246822507)^Math.imul(a^(a>>>13), 3266489909);
  return (4294967296*(2097151&b)+(a>>>0)).toString(36); }
function semUid(x){ if(!tem(x, "uid")) return x; var o = Object.assign({}, x); delete o.uid; return o; }
function textoItem(x){ return txt(semUid(x)); }
function hashItem(x){ return impressao(textoItem(x)); }
function ehItem(x){ return ehObj(x) && (typeof x.id==="string" || typeof x.id==="number"); }
function listaDeItens(a){ return Array.isArray(a) && a.every(ehItem); }
var ch = function(id){ return typeof id+":"+id; };
function listaProtegida(modulo, chave){ return !!(LISTAS[modulo] && LISTAS[modulo].indexOf(chave)>=0); }
// identidade que nasce do próprio fluxo (cartão do acerto, Pix do Direcionar, ajuste e par automáticos): duas telas criam o mesmo item, só um entra
function origemDe(x){
  if(x.origemPix) return "o:"+x.origemPix; if(x.origemDirecionar) return "d:"+x.origemDirecionar; if(x.ajusteChave) return "a:"+x.ajusteChave;
  if(x.auto && x.paraChave) return "p:"+x.chave+">"+x.paraChave; if(x.auto && x.deChave) return "q:"+x.deChave+">"+x.chave; return ""; }
// item que o sistema refaz sozinho a cada ação: divergência nele não é trabalho de ninguém e não gera aviso
function ehAutomatico(x){ return !!(x && (x.ajusteChave || (x.auto && (x.paraChave || x.deChave)))); }
function novoUid(){ var s = ""; try { var a = new Uint8Array(10); crypto.getRandomValues(a); a.forEach(function(n){ s += (n%36).toString(36)+((n>>3)%36).toString(36); }); } catch(e){ s = Math.random().toString(36).slice(2, 12)+Math.random().toString(36).slice(2, 12); } return s.slice(0, 16)+Date.now().toString(36); }
// valor de antes do campo: curto vai inteiro; longo (comprovante, histórico) vai só a impressão
function marca(v, f){ var t = txt(v); return t.length>200 ? (f==="parcelas" && Array.isArray(v) ? {"#":impressao(t), st:v.map(function(p){ return (p && p.status) || ""; })} : {"#":impressao(t)}) : (v===undefined ? null : v); }
function igualMarca(m, v){ return ehObj(m) && tem(m, "#") && Object.keys(m).every(function(k){ return k==="#" || k==="st"; }) ? impressao(txt(v))===m["#"] : txt(m)===txt(v); }

// para onde o dinheiro vai e quanto: vai junto da exclusão de um pagamento com origem, para a troca de fornecedor conferir se outra pessoa mexeu nisso
var DESTINO = ["fornId", "personaId", "prestId", "valor", "data", "chave"];
var mesmoDestino = function(a, b, campos){ return campos.every(function(f){ return txt(a[f])===txt(b[f]); }); };
// PARCELAS DO PEDIDO: Pago ou Pendente sai da soma dos Pix da data (domain/pf.js, sincronizarJanela). Duas pessoas que lançam Pix na mesma data mudam a situação das mesmas parcelas: não é conflito.
// Junta parcela a parcela (vale quem mudou). Se mudou outra coisa (valor, vencimento, conta), devolve null e segue a regra comum.
function juntaParcelas(m, y, x){
  if(!Array.isArray(y) || !Array.isArray(x) || y.length!==x.length) return null; var st = Array.isArray(m) ? m.map(function(p){ return (p && p.status) || ""; }) : ehObj(m) ? m.st : null; if(!Array.isArray(st) || st.length!==y.length) return null;
  var sem = function(p){ var o = Object.assign({}, p); delete o.status; return o; }; if(txt(y.map(sem))!==txt(x.map(sem))) return null;
  return y.map(function(p, i){ return ((x[i] && x[i].status) || "")!==st[i] ? Object.assign({}, p, {status:x[i].status}) : p; }); }

// REFERÊNCIAS. mapa = {fornecedores:{70:71}, pedidos:{411:412}}: número que a tela usou → número que ficou. Só passa por aqui o que a própria tela criou ou mudou (a operação dela), nunca o item dos outros.
var CHAVE_DATA = /^((?:mq|pc)\|)?(\d+)(\|.*)$/;   // "7|2026-12-10" (fornecedor e data), "mq|7|2026-12-10"
var CAMPO_CHAVE = {chave:1, paraChave:1, deChave:1, ajusteChave:1};
function trocaRefs(nome, v, mapa){
  var F = mapa.fornecedores || {}, P = mapa.pedidos || {};
  var num = function(m, x){ return (typeof x==="number" || typeof x==="string") && m[x]!==undefined ? (typeof x==="string" ? String(m[x]) : m[x]) : x; };
  var chv = function(x){ var r = typeof x==="string" && CHAVE_DATA.exec(x); return r && F[r[2]]!==undefined ? (r[1] || "")+F[r[2]]+r[3] : x; };
  var anda = function(n, x){
    if(n==="fornId" || n==="mqFornId") return num(F, x);
    if(n==="pedidoId" || n==="pedId") return num(P, x);
    if(typeof x==="string") return CAMPO_CHAVE[n] ? chv(x) : x;
    if(Array.isArray(x)) return n==="pedidos" && x.every(function(y){ return typeof y==="number"; }) ? x.map(function(y){ return num(P, y); }) : x.map(function(y){ return anda("", y); });
    if(!ehObj(x)) return x;
    var o = {}; Object.keys(x).forEach(function(k){ o[n==="ptAberto" ? num(P, k) : chv(k)] = anda(k, x[k]); }); return o; };
  return {valor:anda(nome, v), chave:function(k){ return nome==="ptAberto" ? num(P, k) : chv(k); }, anda:anda};
}
function trocaNoOp(nome, op, mapa){
  if(!ehObj(op) || !mapa || !Object.keys(mapa).length) return op;
  if("$set" in op) return {$set:trocaRefs(nome, op.$set, mapa).valor};
  if(op.$o || op.$d){ var T = trocaRefs(nome, null, mapa), o = {}; Object.keys(op.$o || {}).forEach(function(k){ o[T.chave(k)] = trocaNoOp(k, op.$o[k], mapa); });
    var r = Object.assign({}, op, {$o:o}); if(op.$d) r.$d = op.$d.map(T.chave); return r; }
  if(op.$a){ var bs = op.$a.s && op.$a.s.b, novos = {}; (op.$a.n || []).forEach(function(id){ novos[ch(id)] = 1; });
    return Object.assign({}, op, {$a:Object.assign({}, op.$a, {u:(op.$a.u || []).map(function(x, i){ if(!ehObj(x)) return x; var y = trocaRefs("", x, mapa).valor, g = bs && bs[i];
      if(g ? !g.c : novos[ch(x.id)]) return y;   // item novo: troca tudo
      if(!g) return x; var z = Object.assign({}, x); Object.keys(g.c).forEach(function(f){ if(tem(y, f)) z[f] = y[f]; }); return z; })})}); }   // item que já existia: só os campos que a tela mudou
  return op;
}
function juntaMapa(a, b){ if(!b) return a; var r = Object.assign({}, a); Object.keys(b).forEach(function(l){ r[l] = Object.assign({}, r[l], b[l]); }); return r; }
// NÚMERO QUE MUDOU DE DONO nesta tela: uma janela aberta antes da troca ainda guarda o número antigo, que agora é de outra pessoa. Por 3 minutos a ação com esse número é recusada (domain/pf.js) e a pessoa reabre o item.
// A marca fica no estado da tela (pfTrocas), posta pelo SYNC_MODULO que trouxe o número novo.
function marcarTrocados(antes, renum){ var r = {}, ag = Date.now(); Object.keys(antes || {}).forEach(function(k){ if(ag-antes[k]<180000) r[k] = antes[k]; }); Object.keys(renum || {}).forEach(function(l){ Object.keys(renum[l]).forEach(function(de){ r[l+":"+de] = ag; }); }); return r; }
function trocadoAgora(trocas, l, id){ var t = trocas && id!==undefined && id!==null && trocas[l+":"+id]; return !!t && Date.now()-t<180000; }

// casa os itens de duas listas com multiplicidade: igual ao original primeiro, depois mesmo uid, depois mesmo número na ordem em que aparecem
function casar(base, atual){
  var porId = {}, usado = [], par = new Array(atual.length);
  base.forEach(function(x, i){ (porId[ch(x.id)] = porId[ch(x.id)] || []).push(i); });
  var tb = [], ta = [], T = function(c, l, i){ return c[i]===undefined ? (c[i] = textoItem(l[i])) : c[i]; };
  var volta = function(ok){ atual.forEach(function(x, i){ if(par[i]!==undefined) return; var l = porId[ch(x.id)]; if(!l) return; for(var k = 0; k < l.length; k++){ if(!usado[l[k]] && ok(l[k], i)){ usado[l[k]] = 1; par[i] = l[k]; return; } } }); };
  volta(function(b, a){ return base[b]===atual[a] || T(tb, base, b)===T(ta, atual, a); });
  volta(function(b, a){ return !!base[b].uid && base[b].uid===atual[a].uid; });
  volta(function(b, a){ return !(base[b].uid && atual[a].uid) && !(origemDe(base[b]) && origemDe(atual[a]) && origemDe(base[b])!==origemDe(atual[a]) && porId[ch(atual[a].id)].length>1); });
  return {par:par, usado:usado, texto:function(b, a){ return T(tb, base, b)===T(ta, atual, a); }};
}
// diferença de uma lista protegida. memo = {número: uid} dos itens criados nesta tela e ainda não confirmados (o reenvio usa o mesmo uid)
function diffLista(base, atual, memo){
  // item sem número (não deveria existir): se ele não mudou, fica como está no servidor e não trava a gravação dos outros
  if(Array.isArray(base) && Array.isArray(atual) && (!listaDeItens(base) || !listaDeItens(atual))){ var semNum = function(l){ return l.filter(function(z){ return !ehItem(z); }); }; if(txt(semNum(base))===txt(semNum(atual))){ base = base.filter(ehItem); atual = atual.filter(ehItem); } }
  if(!listaDeItens(base) || !listaDeItens(atual)) return txt(base)===txt(atual) ? null : {$set:atual};
  memo = memo || {}; var c = casar(base, atual), u = [], b = [], n = [], p = [], velho = -1;
  atual.forEach(function(x, i){ var q = c.par[i];
    if(q===undefined){ var k = ch(x.id), m = memo[k]; if(!m) m = memo[k] = x.uid && Object.keys(memo).some(function(z){ return memo[z]===x.uid; }) ? x.uid : novoUid();   // item desfeito e refeito ganha código novo; item ainda esperando resposta mantém o dele
      u.push(x); b.push({t:m}); n.push(x.id); return; }
    if(velho<0) velho = i; if(c.texto(q, i)) return;
    var y = base[q], cs = {}; Object.keys(y).concat(Object.keys(x)).forEach(function(f){ if(f==="id" || f==="uid" || tem(cs, f)) return; if(txt(y[f])!==txt(x[f])) cs[f] = marca(y[f], f); });
    var g = {h:hashItem(y), c:cs}, t = x.uid || y.uid || memo[ch(x.id)]; if(t) g.t = t; u.push(x); b.push(g); });
  if(velho>0) atual.slice(0, velho).forEach(function(x, i){ if(c.par[i]===undefined) p.push(x.id); });
  var r = [], xs = []; base.forEach(function(y, i){ if(c.usado[i]) return; r.push(y.id); var g = {h:hashItem(y)}, t = y.uid || memo[ch(y.id)]; if(t) g.t = t; if(origemDe(y) && !ehAutomatico(y)){ g.q = {o:origemDe(y)}; DESTINO.forEach(function(f){ if(y[f]!==undefined) g.q[f] = y[f]; }); } xs.push(g); });
  if(!u.length && !r.length) return null;
  var a = {u:u, n:n, s:{b:b, x:xs}}; if(r.length) a.r = r; if(p.length) a.p = p; return {$a:a};
}

// aplica no que está guardado. ctx: {tela:true = veio de uma tela (sem impressão = tela antiga), tumbas:{uid:1} = itens já excluídos, seq:número mínimo do próximo}
// mapa = {número que a tela usou: número que vale} dos itens novos desta operação
// devolve {lista, mapa, rel:{novos, mudados, tirados, repetidos, renumerados, recusados}, mudouPedido (a lista ficou diferente do que a tela mandou), antiga}
function aplicarLista(guardado, op, ctx){
  ctx = ctx || {}; var rel = {novos:[], mudados:[], tirados:[], repetidos:[], renumerados:[], recusados:[]}, lista = Array.isArray(guardado) ? guardado.slice() : [], mapa = {};
  var fim = function(extra){ return Object.assign({lista:lista, mapa:mapa, rel:rel, mudouPedido:!!(rel.repetidos.length || rel.renumerados.length || rel.recusados.length)}, extra); };
  if(!ehObj(op)) return fim();
  if("$set" in op){
    if(!lista.length && Array.isArray(op.$set)){ lista = op.$set; rel.novos = op.$set.filter(ehItem).map(function(x){ return x.id; }); return fim(); }
    if(txt(op.$set)===txt(guardado)) return fim();
    rel.recusados.push({id:null, motivo:"lista inteira de uma tela desatualizada"}); return fim({antiga:true}); }
  var a = op.$a; if(!a) return fim();
  var s = a.s, us = a.u || [], rs = a.r || [];
  if(!s || !Array.isArray(s.b) || s.b.length!==us.length || (rs.length && (!Array.isArray(s.x) || s.x.length!==rs.length))){   // tela antiga: só inclui
    var criou = {}; (a.n || []).forEach(function(id){ criou[ch(id)] = 1; }); var ja = {}; lista.forEach(function(x){ if(ehItem(x)) ja[ch(x.id)] = 1; });
    var mexe = us.filter(function(x){ return ehItem(x) && !(Array.isArray(a.n) ? criou[ch(x.id)] : !ja[ch(x.id)]); });
    if(mexe.length || rs.length){ mexe.forEach(function(x){ rel.recusados.push({id:x.id, motivo:"alteração de uma tela antiga"}); }); rs.forEach(function(id){ rel.recusados.push({id:id, motivo:"exclusão de uma tela antiga"}); }); return fim({antiga:true}); }
    rs = []; s = {b:us.map(function(x){ return {t:"h"+(ehItem(x) ? hashItem(x) : "")}; }), x:[]}; }   // código tirado do conteúdo: o reenvio da mesma tela não repete
  var porId = {}, porUid = {}, porOrigem = {}, maior = 0;
  lista.forEach(function(x, i){ if(!ehItem(x)) return; (porId[ch(x.id)] = porId[ch(x.id)] || []).push(i); if(x.uid) porUid[x.uid] = i; var o = origemDe(x); if(o && !x.retirado && porOrigem[o]===undefined) porOrigem[o] = i; if(typeof x.id==="number" && x.id>maior) maior = x.id; });
  us.forEach(function(x){ if(ehItem(x) && typeof x.id==="number" && x.id>maior) maior = x.id; }); if(ctx.seq>maior+1) maior = ctx.seq-1;
  // mesmo pagamento? uid decide; sem uid, a origem automática; sem as duas, no máximo um campo de identificação pode ter mudado desde que a tela leu
  var campoAntes = function(x, g, f){ return g.c && tem(g.c, f) ? g.c[f] : (x[f]===undefined ? null : x[f]); };
  var mesmo = function(y, x, g){ if(y.uid && g.t) return y.uid===g.t; if(y.nome!==undefined && !igualMarca(campoAntes(x, g, "nome"), y.nome)) return false; var oy = origemDe(y); if(oy && y.origemPix && igualMarca(campoAntes(x, g, "origemPix"), y.origemPix)) return true;
    var dif = 0; QUAL_E.forEach(function(f){ if(!igualMarca(campoAntes(x, g, f), y[f])) dif++; }); return dif<=1; };
  // 1) confere tudo antes de mexer
  var fora = {}, planoU = [], planoR = [], pego = {}, grupo = function(x){ return x && x.par ? "par:"+x.par : ""; };
  var recusa = function(x, id, motivo, auto){ rel.recusados.push({id:id, motivo:motivo, auto:!!auto}); var g = grupo(x); if(g) fora[g] = 1; };
  // PAGAMENTO REDIRECIONADO: no mesmo envio a tela tira o Pix de um fornecedor e cria no outro, com a mesma origem. Se nesse meio tempo só entrou o comprovante, a troca vale e o comprovante vai junto.
  // Outra pessoa conferiu, corrigiu o valor ou já mandou para outro fornecedor: nada muda e a pessoa é avisada uma vez.
  var MUDOU_TROCA = "outra pessoa conferiu, corrigiu ou redirecionou este pagamento antes; não foi redirecionado";
  var trocaDe = {}, travada = {}, redir = {}, novaDaOrigem = function(o){ return !!o && us.some(function(x, j){ return ehItem(x) && !(s.b[j] || {}).c && origemDe(x)===o; }); };
  rs.forEach(function(id, i){ if(s.x[i].q && novaDaOrigem(s.x[i].q.o)) redir[s.x[i].q.o] = 1; var g = s.x[i], cand = (porId[ch(id)] || []).filter(function(k){ return !pego[k]; }), k = g.t && porUid[g.t]!==undefined ? porUid[g.t] : undefined;
    var exatos = cand.filter(function(q){ return hashItem(lista[q])===g.h; });
    if(exatos.length){ k = k!==undefined && exatos.indexOf(k)>=0 ? k : exatos[0]; pego[k] = 1; planoR.push({k:k, id:id, t:g.t || ""}); return; }
    if(k!==undefined || cand.some(function(q){ return !(lista[q].uid && g.t && lista[q].uid!==g.t); }) && cand.length){ var kv = k!==undefined ? k : cand[0], v = lista[kv], ov = origemDe(v);
      if(novaDaOrigem(ov)){ if(!v.conferido && !ehAutomatico(v) && g.q && mesmoDestino(g.q, v, DESTINO)){ trocaDe[ov] = v; pego[kv] = 1; planoR.push({k:kv, id:id, t:g.t || ""}); return; } if(!ehAutomatico(v)){ travada[ov] = 1; recusa(v, id, MUDOU_TROCA, true); return; } }
      recusa(v, id, "o item mudou depois que a tela leu; não foi excluído", ehAutomatico(v)); }
  });   // nenhum candidato: outra pessoa já tinha excluído
  us.forEach(function(x, i){ if(!ehItem(x)) return; var g = s.b[i] || {}, cand = porId[ch(x.id)] || [];
    if(!g.c){   // item novo
      var o = origemDe(x), ja1 = g.t && porUid[g.t]!==undefined ? porUid[g.t] : x.uid && porUid[x.uid]!==undefined ? porUid[x.uid] : o && porOrigem[o]!==undefined && !pego[porOrigem[o]] ? porOrigem[o] : cand.find(function(q){ return !pego[q] && textoItem(lista[q])===textoItem(x); });
      if(o && travada[o]){ recusa(x, x.id, MUDOU_TROCA); return; }
      if(o && redir[o] && ja1!==undefined && !(g.t && porUid[g.t]!==undefined) && !mesmoDestino(x, lista[ja1], ["fornId", "personaId", "prestId", "valor"])){ recusa(x, x.id, MUDOU_TROCA); return; }
      if(o && trocaDe[o] && !x.arqData && !x.arqNome && !x.arqKey){ var vt = trocaDe[o]; x = Object.assign({}, x); ["arqNome", "arqTipo", "arqData", "arqKey", "arqId", "aguardaComp"].forEach(function(f){ if(vt[f]!==undefined) x[f] = vt[f]; }); }
      if(ja1!==undefined){ rel.repetidos.push({id:x.id}); if(lista[ja1].id!==x.id) mapa[x.id] = lista[ja1].id; return; }
      if(ctx.tumbas && g.t && ctx.tumbas[g.t]){ recusa(x, x.id, "já tinha sido excluído por outra pessoa"); return; }
      planoU.push({novo:true, x:x, t:g.t}); return; }
    var k; if(g.t && porUid[g.t]!==undefined) k = porUid[g.t];
    if(k===undefined) cand.some(function(q){ if(!pego[q] && hashItem(lista[q])===g.h){ k = q; return true; } return false; });
    if(k===undefined){ var ms = cand.filter(function(q){ return !pego[q] && mesmo(lista[q], x, g); }); if(ms.length===1) k = ms[0]; }
    if(k===undefined || pego[k]){ recusa(x, x.id, cand.length ? "o número já é de outro pagamento ou o item mudou" : "o item já tinha sido excluído por outra pessoa", ehAutomatico(x)); return; }
    var y = lista[k], novo = Object.assign({}, y), choque = null, mudou = [];
    Object.keys(g.c).forEach(function(f){ if(f==="id" || f==="uid" || txt(y[f])===txt(x[f])) return;
      if(igualMarca(g.c[f], y[f])){ if(x[f]===undefined) delete novo[f]; else novo[f] = x[f]; mudou.push(f); return; }
      if(ANEXA[f] && Array.isArray(y[f]) && Array.isArray(x[f])){ var temL = {}; y[f].forEach(function(h){ temL[txt(h)] = 1; }); novo[f] = y[f].concat(x[f].filter(function(h){ return !temL[txt(h)]; })); mudou.push(f); return; }
      var jp = f==="parcelas" ? juntaParcelas(g.c[f], y[f], x[f]) : null; if(jp){ if(txt(jp)!==txt(y[f])){ novo[f] = jp; mudou.push(f); } return; }
      choque = choque || f; });
    if(choque){ recusa(x, y.id, "outra pessoa mudou o campo "+choque+" antes", ehAutomatico(y)); return; }
    pego[k] = 1; if(mudou.length) planoU.push({k:k, x:novo, campos:mudou, g:grupo(x)}); });
  // 2) o par (transferência entre duas datas) entra inteiro ou não entra
  var sai = function(pl){ var y = pl.x || lista[pl.k], g = grupo(y); if(!g || !fora[g]) return false; rel.recusados.push({id:y.id, motivo:"a outra metade do par foi recusada", auto:ehAutomatico(y)}); return true; };
  planoR = planoR.filter(function(pl){ return !sai(pl); }); planoU = planoU.filter(function(pl){ return !sai(pl); });
  // 3) aplica
  var frente = {}, comeco = [], pares = {}, paresGuardados = {}, tira = {}; (a.p || []).forEach(function(id){ frente[ch(id)] = 1; });
  lista.forEach(function(x){ if(x && x.par) paresGuardados[x.par] = 1; });
  planoR.forEach(function(pl){ tira[pl.k] = 1; rel.tirados.push({id:pl.id, uid:lista[pl.k].uid || pl.t}); });
  planoU.forEach(function(pl){ if(!pl.novo){ lista[pl.k] = pl.x; rel.mudados.push({id:pl.x.id, campos:pl.campos}); } });
  var usados = {}; lista.forEach(function(x, i){ if(ehItem(x)) usados[ch(x.id)] = 1; });
  planoU.forEach(function(pl){ if(!pl.novo) return; var x = Object.assign({}, pl.x), de = x.id, naFrente = frente[ch(de)];
    if(usados[ch(x.id)]){ x.id = typeof x.id==="number" ? ++maior : x.id+"-"+String(pl.t || "").slice(0, 6); rel.renumerados.push({de:de, para:x.id}); mapa[de] = x.id; }
    if(x.par && paresGuardados[x.par]){ var np = pares[x.par] || (pares[x.par] = x.par+"-"+String(pl.t || "").slice(0, 6)); x.par = np; }   // duas telas também criam pares com o mesmo código
    if(pl.t && !origemDe(x)) x.uid = pl.t; else delete x.uid;
    usados[ch(x.id)] = 1; rel.novos.push(x.id); if(naFrente) comeco.push(x); else lista.push(x); });
  lista = comeco.concat(lista.filter(function(x, i){ return !tira[i]; }));
  if(Object.keys(pares).length) rel.renumerados.push({de:"par", para:"par"});
  return fim();
}
// reaplica sobre o valor novo do servidor o que a tela fez desde `antes`
function rebasear(doServidor, antes, agora, memo, mapa){ if(antes===agora) return doServidor; var op = trocaNoOp("", diffLista(antes || [], agora || [], memo), mapa); return op ? aplicarLista(doServidor, op).lista : doServidor; }

export { LISTAS, CITADAS, SEQ_DA_LISTA, trocaNoOp, juntaMapa, marcarTrocados, trocadoAgora, listaProtegida, diffLista, aplicarLista, rebasear, ehAutomatico, hashItem, novoUid };
