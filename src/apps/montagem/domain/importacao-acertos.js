// Sorelly Admin · montagem — domain/importacao-acertos.js
// IMPORTAÇÃO DA PLANILHA DE ACERTOS (29/12/2026, Marcus): a linha da planilha vira um lançamento manual pelas MESMAS regras da janela Lançar acerto
// (conferirManual, faltasDoManual, repetidoDoManual, registroManual). Arquivo puro: o script scripts/importar-acertos-planilha.mjs lê as fontes e grava só no arquivo local da simulação.
// O que nunca é presumido: a coluna Assinado não confirma documento nenhum; pagamento informado não é pagamento confirmado; a data da planilha é a da ENTREGA na Sorelly, não a do atendimento.
import { conferirManual, limpaNome, mesmaRep, numero, numerosDe, parecidos, repDasCondicionais, sugerirCondicionais } from "@/apps/montagem/domain/acerto-condicionais";
import { condsDoForm, entreguesDe, condicionaisDoRegistro, faltasDoManual, novaDoForm, registroManual, repetidoDoManual, temAcerto, temCondNova, totalDoForm, vivoManual } from "@/apps/montagem/domain/acerto-manual";

export var CATEGORIAS = [["ok", "Já existente e correto"], ["divergente", "Já existente com divergência"], ["pronto", "Ausente com dados suficientes"], ["incompleto", "Ausente com informações incompletas"], ["duplicado", "Possível duplicidade"], ["remunerado", "Histórico já remunerado"]];
var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; }, igual = function(a, b){ return Math.abs(r2(a)-r2(b))<0.015; };
var dia = function(d){ return Math.round(Date.parse(String(d||"").slice(0, 10)+"T12:00:00Z")/86400000); };
var brl = function(v){ return "R$ "+r2(v).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); };
var texto = function(v){ return String(v==null ? "" : v).trim(); };

export function tipoDaPlanilha(st){
  var t = limpaNome(st).replace(/\s*\+\s*/g, "+");
  if(t==="acerto+kit novo") return "acerto"; if(t==="acerto+kit outro dia") return "sem_kit"; if(t==="acerto+saiu") return "saiu";
  if(/^kit novo/.test(t)) return "kit_novo"; if(/^reposicao/.test(t)) return "reposicao"; return "";
}
// CONTAS: o nome da planilha → o nome do cadastro (mesma conta escrita de outro jeito). O que não está aqui e não bate com o cadastro fica para a pessoa escolher.
var chaveConta = function(t){ return limpaNome(t).replace(/serenety|serenity/g, "serenity").replace(/\.\d+/g, "").replace(/[^a-z0-9&]+/g, " ").trim(); };
var APELIDOS = {
  "pix sicredi shopping 46":"PIX - SICREDI - SHOPPING 46", "axis":"PIX - SICREDI - AXIS", "pix sicredi serenity 59":"PIX - SICREDI - SERENITY - 59", "pix sicredi sorelly 34":"PIX - SICREDI - SORELLY - 34",
  "prestador de servico":"PIX PRESTADORES DE SERVIÇOS", "pix servicos":"PIX PRESTADORES DE SERVIÇOS", "pix representantes":"PIX REPRESENTANTES",
  "credito cielo":"CRÉDITO - CIELO - P", "credito sicredi serenity 59":"CRÉDITO - SICREDI - SERENITY - 59", "credito bradesco cielo serenity 59":"CRÉDITO - BRADESCO CIELO - SERENITY - 59", "credito safra 34":"CRÉDITO - SAFRA - SORELLY - 34",
  "debito bradesco cielo serenity 59":"DÉBITO - BRADESCO CIELO - SERENITY - 59", "debito itau serenity 59":"DÉBITO - ITAÚ - SERENITY", "link sicredi serenity 59":"LINK - SICREDI - SERENITY - 59"};
export function contaDoCadastro(formas, forma, nome){
  var f = (formas||[]).find(function(x){ return x.k===forma; }), l = (f && f.descricoes) || [], k = chaveConta(nome); if(forma==="dinheiro") return l[0] || "DINHEIRO"; if(!k) return "";
  var ap = APELIDOS[k], c = ap && l.indexOf(ap)>=0 ? [ap] : l.filter(function(x){ return chaveConta(x)===k || chaveConta(x)==="pix "+k; });
  return c.length ? c[0] : "";
}
// linha = {linha, data, rep, rev, status, conds, novas, assinado, aPagar (P), final (R), vendas, loja, pags:[{forma:"pix|dinheiro|cartao|link", conta, valor, parcelas, data}]}
export function formasDaLinha(l, formas){
  return (l.pags||[]).map(function(p){ var fm = p.forma==="cartao" ? (/^d[eé]b/i.test(texto(p.conta)) ? "debito" : "credito") : p.forma, o = {forma:fm, descricao:contaDoCadastro(formas, fm, p.conta), valor:r2(p.valor), conta:texto(p.conta)};
    if(p.parcelas>1) o.parcelas = p.parcelas; if(p.data) o.dataPagamento = p.data; return o; });
}
var parecido = function(a, b){ var x = limpaNome(a).split(" ").filter(function(t){ return t.length>2; }), y = limpaNome(b).split(" ").filter(function(t){ return t.length>2; });
  var n = x.filter(function(t){ return y.indexOf(t)>=0; }).length; return !!x.length && x[0]===y[0] && n>=2; };

// COMISSÃO DA DEVMASTER deste atendimento: linhas da tabela de comissões (dmadc) do cliente, agrupadas pela venda; a 1ª parcela a até 3 dias antes e 10 depois da entrega.
// dc = [{titulo (venda ou condicional), data, base, pct, com, ctpag, obs, prefixo, rep}] · titulos = {numero: {venc, valor, saldo}}
export function comissaoDmDaLinha(dc, titulos, data, novas){
  var g = {}, D = dia(data); (dc||[]).forEach(function(x){ var k = x.prefixo+"|"+x.titulo; (g[k] = g[k] || []).push(x); });
  var sel = []; Object.keys(g).forEach(function(k){ var l = g[k], d0 = Math.min.apply(null, l.map(function(x){ return dia(x.data); })), q = d0-D;
    var kit = l[0].prefixo==="CND"; if(kit ? (novas||[]).some(function(n){ return numero(n)===numero(l[0].titulo); }) || (q>=-3 && q<=10) : q>=-3 && q<=10 && l.some(function(x){ return numero(x.parcela)==="1"; })) sel = sel.concat(l); });   // sem a 1ª parcela é venda antiga recebida agora: não prova este atendimento
  if(!sel.length) return null;
  var o = {valor:0, base:0, pago:0, aPagar:0, semTitulo:0, vencs:[], titulos:[]};
  sel.forEach(function(x){ var t = titulos[numero(x.ctpag)], c = Number(x.com)||0; o.valor += c; o.base += Number(x.base)||0;
    if(!numero(x.ctpag) || !t) o.semTitulo += c; else {   /* título que não foi achado não prova pagamento */ if(o.titulos.indexOf(numero(x.ctpag))<0) o.titulos.push(numero(x.ctpag)); if(t && o.vencs.indexOf(t.venc)<0) o.vencs.push(t.venc); if(t && t.saldo>0.009) o.aPagar += c; else o.pago += c; } });
  ["valor", "base", "pago", "aPagar", "semTitulo"].forEach(function(k){ o[k] = r2(o[k]); }); o.vencs.sort(); return o;
}

// PROVA PELA DEVMASTER (29/12/2026, Marcus: "resolva na simulação os casos determinísticos comprovados pelas fontes oficiais"). Nada por aproximação: só corrige a linha quando
//   1. a condicional anotada é da revendedora (mesmo nome, ou o nome dela com até 2 letras trocadas);
//   2. a venda oficial dela, de 3 dias antes a 10 depois, é IGUAL AO CENTAVO ao valor a pagar, ao valor final ou à soma dos pagamentos da linha;
//   3. a representante da venda é a da planilha; 4. nada ficou como acerto com loja.
// Pagamento que não fecha com a venda dá lugar às formas oficiais. Condicional digitada errada só muda quando existe UMA parecida, ou UMA sugerida, desta revendedora.
// ctx.vendas = {cod: [{n, data, rep, pago, loja, pags:[{forma, conta, valor}]}]}. Devolve a linha corrigida com l.prova = {cod, valor, txt:[...]}, ou null.
var letras = function(a, b){ var p = [], i, j; for(i = 0; i<=a.length; i++){ p[i] = [i]; for(j = 1; j<=b.length; j++) p[i][j] = i===0 ? j : Math.min(p[i-1][j]+1, p[i][j-1]+1, p[i-1][j-1]+(a[i-1]===b[j-1] ? 0 : 1)); } return p[a.length][b.length]; };
export function nomeQuase(a, b){ var x = limpaNome(a), y = limpaNome(b); return !!x && x.split(" ").length>=2 && x.split(" ").length===y.split(" ").length && letras(x, y)<=2; }
export function provarLinha(l, o, ctx){
  var tipo = tipoDaPlanilha(l.status); if(!tipo || !temAcerto(tipo) || r2(l.loja)>0) return null;
  var conds = numerosDe(l.conds), novas = temCondNova(tipo) ? numerosDe(l.novas) : [], nomeDe = function(c){ return ctx.bases[c] && ctx.bases[c].cliente ? ctx.bases[c].cliente.nome : ""; };
  var dn = conds.concat(novas).map(function(n){ return ctx.donos[n]; }).filter(function(x, i, a){ return x && a.indexOf(x)===i && (parecido(nomeDe(x), l.rev) || limpaNome(nomeDe(x))===limpaNome(l.rev) || nomeQuase(nomeDe(x), l.rev)); });
  var so = ctx.porNome[limpaNome(l.rev)]||[], cod = dn.length===1 ? dn[0] : !dn.length && so.length===1 ? so[0] : ""; if(!cod) return null;
  var base = ctx.bases[cod], lista = base.lista||[], txt = [], D = dia(l.data);
  var vs = ((ctx.vendas||{})[cod]||[]).filter(function(v){ var q = dia(v.data)-D; return q>=-3 && q<=10; }); if(!vs.length || vs.some(function(v){ return v.loja>0.009; })) return null;
  var acerto = r2(l.aPagar), final = r2(l.final), soma = r2((l.pags||[]).reduce(function(t, p){ return t+p.valor; }, 0)), cent = function(a, b){ return a>0 && Math.abs(a-b)<0.005; };
  var bate = function(t){ return cent(final, t) || cent(acerto, t) || cent(soma, t); }, tot = r2(vs.reduce(function(t, v){ return t+v.pago; }, 0)), us = bate(tot) ? vs : vs.filter(function(v){ return bate(v.pago); }); if(us!==vs && us.length!==1) return null;
  var T = us===vs ? tot : us[0].pago, rp = ctx.repDoNome(l.rep, us[0].rep); if(!rp || !us.every(function(v){ return mesmaRep(ctx.reps, v.rep, rp.codigo); })) return null;
  if(!dn.length && !(cent(final, T) || cent(acerto, T))) return null;   // só o nome: a venda tem de ser do valor do acerto
  var n = Object.assign({}, l, {rev:nomeDe(cod)}); txt.push("Venda "+us.map(function(v){ return v.n; }).join(" e ")+" da DevMaster: "+brl(T));
  if(limpaNome(l.rev)!==limpaNome(n.rev)) txt.push("Nome na planilha: "+texto(l.rev));
  if(!cent(final || acerto, T)) txt.push("Valor na planilha: "+brl(final || acerto)); n.final = T; if(!(acerto>0) || acerto>T || cent(soma, T) && !cent(final, T) && !cent(acerto, T)){ if(acerto>T && cent(final, T)) txt.push("Valor a pagar na planilha: "+brl(acerto)); n.aPagar = T; }
  if(!cent(soma, T) || formasDaLinha(l, ctx.formas).some(function(p){ return !p.descricao; })){ n.pags = [].concat.apply([], us.map(function(v){ return v.pags; })); txt.push("Pagamentos da DevMaster no lugar dos da planilha ("+brl(soma)+")"); }
  var troca = function(ns, papel){ return ns.map(function(x){ if(ctx.donos[x]===cod) return x; var p = lista.filter(function(c){ return ns.indexOf(c.n)<0 && parecidos(c.n, x) && (papel==="novas" ? Math.abs(dia(c.emissao)-D)<=15 : dia(c.emissao)<D-3); }); if(p.length!==1) return x; txt.push("Condicional "+x+" da planilha é a "+p[0].n); return p[0].n; }); };
  var c2 = troca(conds, "conds"), v2 = troca(novas, "novas"), iguais = v2.filter(function(x){ return c2.indexOf(x)>=0; }), sg = sugerirCondicionais(lista, {tipo:tipo, atendimento:l.data});
  if(iguais.length) c2 = c2.filter(function(x){ return iguais.indexOf(x)<0; });
  if(!c2.length && sg.conds.length===1 && v2.indexOf(sg.conds[0])<0){ c2 = sg.conds; txt.push("Condicional que voltou, pela DevMaster: "+c2[0]); }
  if(temCondNova(tipo) && !v2.length && sg.novas.length===1){ v2 = sg.novas; txt.push("Condicional entregue, pela DevMaster: "+v2[0]); }
  n.conds = c2.join(", "); n.novas = v2.join(", "); n.prova = {cod:cod, valor:T, vendas:us.map(function(v){ return v.n; }), txt:txt}; return n;
}
// 1ª passada classifica; as incompletas (e as que só repetem a condicional de outra linha) passam pela prova; a 2ª passada aplica as MESMAS regras na linha corrigida. Sem ficar completa, a linha volta ao que era.
export function classificarComProva(linhas, ctx){
  var um = classificarPlanilha(linhas, ctx), tenta = {}; um.forEach(function(o, i){ if(o.cat==="incompleto" || o.cat==="duplicado" && /^Mesma condicional/.test(o.motivos[0]||"")){ var p = provarLinha(linhas[i], o, ctx); if(p) tenta[i] = p; } });
  for(var v = 0; v<3; v++){ var ls = classificarPlanilha(linhas.map(function(l, i){ return tenta[i] || l; }), ctx), sai = Object.keys(tenta).filter(function(i){ return ["pronto", "remunerado", "ok"].indexOf(ls[i].cat)<0; }); if(!sai.length) return ls; sai.forEach(function(i){ delete tenta[i]; }); }
  return classificarPlanilha(linhas.map(function(l, i){ return tenta[i] || l; }), ctx);
}

// ctx = {registros (Consolidado de hoje), formas, reps, bases:{cod: {cliente, lista, reps}}, donos:{numero6: cod}, outras:{numero6:{cliente, nome, emissao}}, porNome:{nome limpo:[cod]}, dc:{cod:[...]}, titulos, hoje, estado, quem, lote:{id, arquivo, sha}, chaveDe(txt), agora}
// → {linhas:[{linha, cat, motivos, difs, form, reg|null, existente, com}], }
export function classificarPlanilha(linhas, ctx){
  var vivos = (ctx.registros||[]).filter(function(r){ return vivoManual(r) && r.tipo!=="manual_excluido" && r.origem!=="interno"; });
  var porCond = {}; vivos.forEach(function(r){ var ent = entreguesDe(r); condicionaisDoRegistro(r).forEach(function(n){ var papel = r.tipo==="acerto" && ent.indexOf(n)>=0 ? "nova" : r.tipo==="acerto" ? "acerto" : "nova"; (porCond[papel+n] = porCond[papel+n] || []).push(r); }); });
  var naPlanilha = {}; linhas.forEach(function(l){ var tp = tipoDaPlanilha(l.status); numerosDe(l.conds).forEach(function(n){ var k = (temAcerto(tp) ? "acerto" : "nova")+numero(n); (naPlanilha[k] = naPlanilha[k] || []).push(l.linha); }); numerosDe(l.novas).forEach(function(n){ var k = "nova"+numero(n); (naPlanilha[k] = naPlanilha[k] || []).push(l.linha); }); });
  var novos = [];
  return linhas.map(function(l){
    var tipo = tipoDaPlanilha(l.status), conds = numerosDe(l.conds).filter(function(n){ return numero(n).length<=6; }), novas = numerosDe(l.novas).filter(function(n){ return numero(n).length<=6; }), motivos = [], notas = [];
    if(tipo && !temAcerto(tipo)){ novas = novas.concat(conds.filter(function(n){ return novas.indexOf(n)<0; })); conds = []; }   // kit novo e reposição: a planilha às vezes anota a condicional na coluna da antiga
    if(tipo && !temCondNova(tipo)) novas = [];
    var out = {linha:l.linha, data:l.data, status:texto(l.status), tipo:tipo, revPlanilha:texto(l.rev), repPlanilha:texto(l.rep), assinado:texto(l.assinado), motivos:motivos, difs:[], notas:notas, existente:"", form:null, reg:null, com:null}; if(l.prova){ out.prova = l.prova; l.prova.txt.forEach(function(t){ notas.push(t); }); }
    // cliente: dono das condicionais na DevMaster + nome. Só o nome nunca basta.
    var donos = conds.concat(novas).map(function(n){ return ctx.donos[n]; }).filter(function(x, i, a){ return x && a.indexOf(x)===i; }), nomeDe = function(c){ return ctx.bases[c] && ctx.bases[c].cliente ? ctx.bases[c].cliente.nome : ""; };
    var cod = (l.prova && l.prova.cod) || donos.find(function(c){ return limpaNome(nomeDe(c))===limpaNome(l.rev); }) || donos.find(function(c){ return parecido(nomeDe(c), l.rev); }) || "", soNome = "";
    if(!cod){ var pn = ctx.porNome[limpaNome(l.rev)]||[]; if(pn.length===1) soNome = pn[0]; }
    var c1 = cod || soNome, base = ctx.bases[c1] || {cliente:null, lista:[], reps:ctx.reps}, repDm = repDasCondicionais(base.lista, conds, novas, ctx.reps), repPl = ctx.repDoNome(l.rep, repDm);
    if(cod && limpaNome(nomeDe(cod))!==limpaNome(l.rev)) notas.push("Na planilha: "+texto(l.rev));
    var usaveis = conds.concat(novas).filter(function(n){ return ctx.donos[n]===c1; });
    var rep = repPl && repDm && mesmaRep(ctx.reps, repPl.codigo, repDm) ? ctx.reps.find(function(x){ return String(x.codigo)===String(repDm); }) : repPl || (repDm ? ctx.reps.find(function(x){ return String(x.codigo)===String(repDm); }) : null);
    var pags = temAcerto(tipo) ? formasDaLinha(l, ctx.formas) : [], acerto = r2(l.aPagar)>0 ? r2(l.aPagar) : r2(l.final), final = r2(l.final)>0 ? r2(l.final) : acerto, soma = r2(pags.reduce(function(t, p){ return t+p.valor; }, 0));
    var f = {data:l.data, atendimento:"", rep:rep ? rep.nome : "", repCod:rep ? String(rep.codigo) : "", rev:base.cliente ? base.cliente.nome : texto(l.rev), codRev:c1, tipo:tipo || "acerto", conds:conds.join(", "), novas:novas.join(", "), ass:{}, prom:"", termo:"", divergencias:[], motivo:"",
      valor:temAcerto(tipo) ? acerto : 0, cobrancas:temAcerto(tipo) && final>acerto+0.009 ? r2(final-acerto) : 0, pagamentos:pags.map(function(p){ var o = Object.assign({}, p); delete o.conta; return o; })};
    out.form = f; out.rev = f.rev; out.cod = c1; out.rep = f.rep || texto(l.rep); out.repCod = f.repCod; out.conds = conds; out.novas = novas; out.valor = f.valor; out.total = temAcerto(tipo) ? final : 0; out.pago = soma;
    out.com = c1 ? comissaoDmDaLinha(ctx.dc[c1], ctx.titulos, l.data, novas) : null;
    // já está no Consolidado? pela condicional, com o papel dela
    var ach = conds.map(function(n){ return (porCond["acerto"+numero(n)]||[])[0]; }).concat(novas.map(function(n){ return (porCond["nova"+numero(n)]||[])[0]; })).filter(Boolean)[0];
    if(ach){
      out.existente = String(ach.id); var tot = ach.totalAPagar!=null ? ach.totalAPagar : ach.valorAcerto||0, pg = r2((ach.pagamentos||[]).reduce(function(t, p){ return t+(p.valor||0); }, 0)), D = out.difs;
      if(ach.rev && !parecido(ach.rev, f.rev) && limpaNome(ach.rev)!==limpaNome(f.rev)) D.push("Revendedora: Admin "+texto(ach.rev));
      if(rep && ach.rep && limpaNome(ach.rep).split(" ")[0]!==limpaNome(rep.nome).split(" ")[0]) D.push("Representante: Admin "+texto(ach.rep)+", planilha "+texto(l.rep));
      if(ach.tipo==="acerto" && temAcerto(tipo)){
        if(!igual(tot, final) && !igual(ach.valorAcerto||0, acerto) && !igual(tot, acerto) && !igual(ach.valorAcerto||0, final)) D.push("Valor: Admin "+brl(tot)+", planilha "+brl(final));
        if(!igual(pg, soma)) D.push("Pago: Admin "+brl(pg)+", planilha "+brl(soma)); }
      else if((ach.tipo==="acerto")!==temAcerto(tipo) && tipo) D.push("Tipo: planilha "+texto(l.status));
      out.cat = D.length ? "divergente" : "ok"; return out;
    }
    // duplicidade: outra linha da própria planilha com a mesma condicional, ou a mesma cliente a até 5 dias sem condicional em comum
    var rep1 = conds.map(function(n){ return ["acerto", n]; }).concat(novas.map(function(n){ return ["nova", n]; })).map(function(x){ return (naPlanilha[x[0]+numero(x[1])]||[]).filter(function(y){ return y!==l.linha; })[0]; }).filter(Boolean)[0];
    var perto = repetidoDoManual(vivos.concat(novos), Object.assign({}, f, {atendimento:l.data}), "");
    if(rep1){ out.cat = "duplicado"; motivos.push("Mesma condicional na linha "+rep1); return out; }
    if(perto){ out.cat = "duplicado"; out.existente = String(perto.id); motivos.push(perto.txt); return out; }
    // dados: o que a janela exigiria, menos os documentos (que ninguém conferiu)
    if(!tipo) motivos.push("Status sem modalidade: "+(texto(l.status) || "vazio"));
    if(!c1) motivos.push(donos.length ? "A condicional é de "+nomeDe(donos[0]) : "Revendedora não encontrada no cadastro"); else if(!cod) motivos.push(usaveis.length || !conds.concat(novas).length ? "Sem condicional que prove a revendedora" : "A condicional anotada não é desta revendedora");
    if(!repPl) motivos.push("Representante não encontrada: "+(texto(l.rep) || "vazia"));
    if(tipo && temAcerto(tipo)){
      if(!(final>0)) motivos.push("Sem valor do acerto"); else if(final<acerto-0.009) motivos.push("Valor final menor que o valor a pagar");
      if(!pags.length) motivos.push("Sem forma de pagamento"); else if(!igual(soma, final)) motivos.push(soma<final ? "Pagamentos somam "+brl(soma)+" de "+brl(final) : "Pagamentos passam do acerto em "+brl(soma-final));
      pags.filter(function(p){ return !p.descricao; }).forEach(function(p){ motivos.push("Conta fora do cadastro: "+(p.conta || "vazia")); });
      if(r2(l.loja)>0) motivos.push("Acerto com loja de "+brl(l.loja)); }
    if(tipo && c1){
      var falta = faltasDoManual(f, ctx.hoje, {lote:true}).filter(function(t){ return !/representante|revendedora|valor do acerto|pagamento/i.test(t); });
      var sg = sugerirCondicionais(base.lista, Object.assign({}, f, {atendimento:l.data})); falta.forEach(function(t){ var s1 = /voltou/.test(t) ? sg.conds : /entregue/.test(t) ? sg.novas : []; motivos.push(t+(s1.length ? ". DevMaster sugere "+s1.join(", ") : "")); });
      var cf = conferirManual(Object.assign({}, f, {atendimento:l.data}), base.cliente ? Object.assign({outras:ctx.outras}, base) : {cliente:null}); cf.bloqueios.forEach(function(t){ if(motivos.indexOf(t)<0) motivos.push(t); });
      cf.divergencias.forEach(function(x){ if(x.k.indexOf("aberta:")===0 || x.k==="valor" && l.prova && igual(l.prova.valor, final)) notas.push(x.txt); else motivos.push(x.txt); });   // aberta = a DevMaster ainda não recebeu o retorno: não impede o registro, só avisa
      cf.avisos.forEach(function(t){ notas.push(t); }); }
    if(motivos.length){ out.cat = "incompleto"; return out; }
    var chave = "X"+ctx.chaveDe([c1, tipo, l.data, condsDoForm(f).sort().join("+"), novaDoForm(f).sort().join("+")].join("|")), lote = {id:ctx.lote.id, arquivo:ctx.lote.arquivo, sha:ctx.lote.sha, linha:l.linha, chave:chave, assinado:texto(l.assinado), obs:notas.join(" · ").slice(0, 300)};
    var reg = registroManual(ctx.estado, f, ctx.quem, ctx.agora, null, lote); reg.manual.notas = notas;
    if(out.com && out.com.valor>0 && out.com.pago>0 && out.com.aPagar<=0.009 && out.com.semTitulo<=0.009) { reg.manual.remunerado = {valor:out.com.pago, vencs:out.com.vencs, titulos:out.com.titulos}; if(temAcerto(tipo) && !igual(out.com.base, acerto) && !igual(out.com.base, final)) notas.push("Comissão da DevMaster sobre "+brl(out.com.base)); }
    out.reg = reg; novos.push(reg); out.cat = reg.manual.remunerado ? "remunerado" : "pronto"; return out;
  });
}
export function resumoDaImportacao(ls){ var o = {}; CATEGORIAS.forEach(function(c){ var x = ls.filter(function(l){ return l.cat===c[0]; }); o[c[0]] = {n:x.length, valor:r2(x.reduce(function(t, l){ return t+(l.valor||0); }, 0)), pago:r2(x.reduce(function(t, l){ return t+(l.pago||0); }, 0))}; }); return o; }
