// Sorelly Admin · montagem — domain/cadastro-central.js
// CENTRAL DE CADASTROS V1 (10/12/2026): projeção consolidada, SÓ DE LEITURA, das fontes cadastrais que continuam sendo as oficiais.
// Peça PURA (sem imports): recebe os registros já lidos de cada fonte (domain/cadastro-fontes.js) e devolve as fichas. Não lê banco, não grava, não altera a entrada.
//
// IDENTIDADE (conservadora). Dois registros só viram a MESMA ficha por:
//   1. ligação explícita (id guardado, ou a chave que o próprio sistema usa para achar o outro registro) → vem pronta em `ligacoes`;
//   2. CPF/CNPJ válido, igual e sem outro documento diferente.
// Nome igual ou parecido e chave Pix igual NUNCA juntam: viram "possível duplicidade" para uma pessoa conferir.

var semAcento = function(t){ return String(t==null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
var normNome = function(t){ return semAcento(t).replace(/[^a-z0-9]+/g, " ").trim(); };
var digitos = function(t){ return String(t==null ? "" : t).replace(/\D/g, ""); };
var PARTICULAS = {da:1, de:1, do:1, das:1, dos:1, e:1};
var palavrasNome = function(t){ return normNome(t).split(" ").filter(function(w){ return w && !PARTICULAS[w]; }); };

function cpfValido(v){ var d = digitos(v); if(d.length!==11 || /^(\d)\1+$/.test(d)) return false; var c = function(n){ var s = 0; for(var i = 0; i<n; i++) s += Number(d[i])*(n+1-i); var r = (s*10)%11; return r===10 ? 0 : r; }; return c(9)===Number(d[9]) && c(10)===Number(d[10]); }
function cnpjValido(v){ var d = digitos(v); if(d.length!==14 || /^(\d)\1+$/.test(d)) return false; var c = function(n){ var p = n-7, s = 0; for(var i = 0; i<n; i++){ s += Number(d[i])*p--; if(p<2) p = 9; } var r = s%11; return r<2 ? 0 : 11-r; }; return c(12)===Number(d[12]) && c(13)===Number(d[13]); }
var docValido = function(v){ var d = digitos(v); return (d.length===11 && cpfValido(d)) || (d.length===14 && cnpjValido(d)) ? d : ""; };
function formatarDoc(v){ var d = digitos(v); if(d.length===11) return d.slice(0,3)+"."+d.slice(3,6)+"."+d.slice(6,9)+"-"+d.slice(9); if(d.length===14) return d.slice(0,2)+"."+d.slice(2,5)+"."+d.slice(5,8)+"/"+d.slice(8,12)+"-"+d.slice(12); return String(v || ""); }

// chave Pix só para COMPARAR (o valor mostrado é sempre o original)
function chaveComparavel(v){
  var t = String(v || "").trim(); if(!t) return "";
  if(t.indexOf("@")>=0 || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(t) || /[a-z]{3}/i.test(t)) return t.toLowerCase();
  var d = digitos(t); if((d.length===12 || d.length===13) && d.indexOf("55")===0) d = d.slice(2);
  return d;
}

function conjuntos(){
  var pai = {};
  var achar = function(x){ while(pai[x]!==x){ pai[x] = pai[pai[x]]; x = pai[x]; } return x; };
  return {novo:function(x){ if(pai[x]===undefined) pai[x] = x; }, achar:achar, unir:function(a, b){ var x = achar(a), y = achar(b); if(x!==y) pai[y] = x; }};
}
var unicos = function(lista, chave){ var v = {}, out = []; lista.forEach(function(x){ var k = chave ? chave(x) : x; if(k==="" || v[k]) return; v[k] = 1; out.push(x); }); return out; };

/**
 * montarCentral(registros, ligacoes)
 * registro = {rid, ordem, fonte, entidade, idOriginal, nome, nomeCompleto?, doc?, docRestrito?, empresa?, papel?, contas?, chaves?, numerarios?, alertas?}
 * ligacao  = {a:rid, b:rid, como:"texto"}
 */
function montarCentral(registros, ligacoes){
  var regs = {}, c = conjuntos(), ordenados = (registros || []).slice().sort(function(a, b){ return (a.ordem-b.ordem) || (a.rid<b.rid ? -1 : a.rid>b.rid ? 1 : 0); });
  ordenados.forEach(function(r){ if(regs[r.rid]) return; regs[r.rid] = r; c.novo(r.rid); });
  var ids = ordenados.map(function(r){ return r.rid; }).filter(function(id, i, a){ return a.indexOf(id)===i; });
  var feitas = (ligacoes || []).filter(function(l){ return regs[l.a] && regs[l.b]; });
  feitas.forEach(function(l){ c.unir(l.a, l.b); });

  // 2. documento igual e compatível
  var docsDo = {}, porDoc = {}, docDivergente = {};
  ids.forEach(function(id){ var d = docValido(regs[id].doc); if(!d) return; var g = c.achar(id); (docsDo[g] = docsDo[g] || {})[d] = 1; (porDoc[d] = porDoc[d] || []).push(id); });
  Object.keys(porDoc).sort().forEach(function(d){
    var grupos = unicos(porDoc[d].map(function(id){ return c.achar(id); })); if(grupos.length<2) return;
    var todos = {}; ids.forEach(function(id){ if(grupos.indexOf(c.achar(id))>=0 && docValido(regs[id].doc)) todos[docValido(regs[id].doc)] = 1; });
    if(Object.keys(todos).length>1){ porDoc[d].forEach(function(id){ docDivergente[id] = d; }); return; }
    for(var i = 1; i<porDoc[d].length; i++){ var a = porDoc[d][0], b = porDoc[d][i]; if(c.achar(a)!==c.achar(b)){ c.unir(a, b); feitas.push({a:a, b:b, como:"Mesmo CPF/CNPJ válido"}); } }
  });

  var grupos = {}, ordemGrupos = [];
  ids.forEach(function(id){ var g = c.achar(id); if(!grupos[g]){ grupos[g] = []; ordemGrupos.push(g); } grupos[g].push(regs[id]); });
  var ligDo = {}; feitas.forEach(function(l){ var g = c.achar(l.a); (ligDo[g] = ligDo[g] || []).push({de:l.a, para:l.b, como:l.como}); });

  var fichas = ordemGrupos.map(function(g){
    var rs = grupos[g], primeiro = rs[0];   // já em ordem de prioridade: a primeira fonte dá o nome
    var junta = function(campo){ var out = []; rs.forEach(function(r){ (r[campo] || []).forEach(function(x){ out.push(Object.assign({fonte:r.fonte, rid:r.rid}, x)); }); }); return out; };
    var nomes = unicos(rs.reduce(function(l, r){ return l.concat([r.nomeCompleto || "", r.nome || ""], r.apelidos || []); }, []).filter(Boolean), normNome);
    var preferido = rs.filter(function(r){ return r.nomePreferido && r.nome; })[0];   // 11/12/2026: nome de exibição confirmado (ex.: Didi), quando a fonte o declara
    var completo = preferido ? preferido.nome : rs.map(function(r){ return r.nomeCompleto; }).filter(Boolean)[0] || primeiro.nome || "";
    var exibir = rs.map(function(r){ return r.exibir; }).filter(Boolean)[0]; if(exibir) completo = exibir;   // 15/12/2026: nome da identidade confirmado pela direção (domain/cadastro-identidades.js)
    var nomeFicha = exibir ? exibir : preferido ? preferido.nome : primeiro.nome || completo;
    var docs = unicos(rs.map(function(r){ return docValido(r.doc); }).filter(Boolean));
    var vinculos = unicos(rs.map(function(r){ return r.papel ? Object.assign({fonte:r.fonte, idOriginal:r.idOriginal, rid:r.rid}, r.papel) : null; }).filter(Boolean), function(v){ return [v.categoria, v.vinculo, v.fonte, v.idOriginal].join("|"); });
    // chaves: mesmo valor = uma linha só, guardando TODAS as origens
    var chaves = [], porChave = {};
    junta("chaves").forEach(function(k){
      var n = chaveComparavel(k.valor); if(!n) return;
      var j = porChave[n];
      if(!j){ porChave[n] = j = Object.assign({}, k, {origens:[], rids:[]}); chaves.push(j); }
      if(j.rids.indexOf(k.rid)<0) j.rids.push(k.rid);   // de quais registros a chave veio: a ficha mostra o contexto de cada conta (15/12/2026)
      ["tipo", "banco", "titular", "regra", "contaId"].forEach(function(f){ if(!j[f] && k[f]) j[f] = k[f]; });
      if(k.editar && (!j.editar || k.editar.pri<j.editar.pri)) j.editar = k.editar;   // onde a chave é editada: vale o cadastro DONO do dado (menor prioridade)
      if(j.origens.indexOf(k.origem || k.fonte)<0) j.origens.push(k.origem || k.fonte);
    });
    var contas = unicos(junta("contas"), function(x){ return x.id; });
    var numerarios = unicos(junta("numerarios"), function(x){ return x.cod+"|"+x.ligadoA; });
    var empresa = rs.some(function(r){ return r.empresa; }), donos = vinculos.filter(function(v){ return rs.some(function(r){ return r.principal && r.rid===v.rid; }); });   // `principal`: o papel deste registro é a categoria principal da ficha (17/12/2026)
    var sits = vinculos.map(function(v){ return v.situacao || ""; });
    var situacao = sits.indexOf("Ativo")>=0 ? "Ativo" : sits.length && sits.every(function(x){ return x==="Inativo"; }) ? "Inativo" : "Não informada";

    var pend = [], add = function(grupo, texto, evidencia){ pend.push({grupo:grupo, texto:texto, evidencia:evidencia || ""}); };
    var docRestrito = rs.some(function(r){ return r.docRestrito; });
    if(!docs.length && !docRestrito) add("dados", "Sem CPF/CNPJ");
    var soNaoRecebe = contas.length>0 && contas.every(function(x){ return x.semPix; });
    if(!chaves.length && !soNaoRecebe) add("dados", "Chave Pix pendente");
    contas.forEach(function(x){ if(!x.temChave && !x.semPix && x.pessoal!==false && !x.inativa) add("conta", "Conta sem chave Pix", x.banco || x.nome); });   // conta que não recebe Pix (semPix) ou fora das contas pessoais confirmadas não é pendência de chave
    var novaChave = rs.map(function(r){ return r.novaChave; }).filter(Boolean).sort(function(a, b){ return a.pri-b.pri; })[0] || null;
    chaves.forEach(function(k){ if(!k.banco && !k.contaId) add("chave", "Chave sem banco identificado", k.origens.join(", ")); });
    if(docs.length>1) add("divergencia", "Documentos diferentes entre as fontes", docs.map(formatarDoc).join(" e "));
    rs.forEach(function(r){ if(docDivergente[r.rid]) add("duplicidade", "Mesmo CPF/CNPJ em outra ficha com documento divergente", formatarDoc(docDivergente[r.rid])); });
    // mesmo banco, chaves diferentes vindas de fontes diferentes
    var porBanco = {}; chaves.forEach(function(k){ var b = normNome(k.banco); if(b) (porBanco[b] = porBanco[b] || []).push(k); });
    Object.keys(porBanco).forEach(function(b){ var ks = porBanco[b]; if(ks.length>1 && unicos(ks.reduce(function(l, k){ return l.concat(k.origens); }, [])).length>1 && !empresa) add("divergencia", "Chaves diferentes no mesmo banco entre fontes", ks[0].banco+": "+ks.map(function(k){ return k.origens.join("/"); }).join(" x ")); });
    rs.forEach(function(r){ (r.alertas || []).forEach(function(a){ add(a.grupo, a.texto, a.evidencia); }); });

    return {despesa:rs.every(function(r){ return !!r.despesa; }), id:primeiro.rid, nome:nomeFicha, nomeCompleto:completo, novaChave:novaChave, outrosNomes:nomes.filter(function(n){ return normNome(n)!==normNome(nomeFicha) && normNome(n)!==normNome(completo); }),
      doc:docs[0] || "", docs:docs, docRestrito:docRestrito && !docs.length, tipo:docs[0] ? (docs[0].length===14 ? "PJ" : "PF") : "", empresa:empresa, situacao:situacao,
      distintoDe:rs.reduce(function(l, r){ return l.concat(r.distintoDe || []); }, []), categorias:unicos(donos.concat(vinculos).map(function(v){ return v.categoria; })).filter(function(c, i, l){ return c!=="Sem categoria" || l.length===1; }), vinculos:vinculos, contas:contas, chaves:chaves, numerarios:numerarios,
      fontes:rs.map(function(r){ return {fonte:r.fonte, entidade:r.entidade, id:r.idOriginal, rid:r.rid, nome:r.nome}; }), ligacoes:ligDo[g] || [], pendencias:pend, candidatos:[]};
  });

  // 17/12/2026: conta, chave avulsa e despesa não são pessoa nem empresa. Saem ANTES da procura por duplicidade, para não acusar a própria pessoa (ver item 4).
  fichas = fichas.filter(function(f){ return !f.despesa && !(f.categorias.length===1 && f.categorias[0]==="Sem categoria"); });

  // 3. candidatos a duplicidade (só aviso). Índices por nome, primeira palavra e chave: sem comparar todos com todos.
  var porNome = {}, porInicio = {}, porValor = {};
  fichas.forEach(function(f){
    if(!f.empresa){
      unicos([f.nome, f.nomeCompleto].concat(f.outrosNomes), normNome).forEach(function(n){
        var k = normNome(n), p = palavrasNome(n); if(!p.length) return;
        (porNome[k] = porNome[k] || []).push(f);
        (porInicio[p[0]] = porInicio[p[0]] || []).push({f:f, p:p});
      });
    }
    f.chaves.forEach(function(x){ var k = chaveComparavel(x.valor); (porValor[k] = porValor[k] || []).push(f); });
  });
  var marcar = function(a, b, motivo){ if(a===b || a.distintoDe.some(function(id){ return b.fontes.some(function(x){ return x.rid===id; }); }) || a.candidatos.some(function(x){ return x.id===b.id; })) return; a.candidatos.push({id:b.id, nome:b.nomeCompleto, fontes:unicos(b.fontes.map(function(x){ return x.fonte; })).join(", "), motivo:motivo}); };
  var pares = function(lista, motivo){ var l = unicos(lista, function(f){ return f.id; }); l.forEach(function(a){ l.forEach(function(b){ marcar(a, b, motivo); }); }); };
  Object.keys(porNome).forEach(function(k){ pares(porNome[k], "Mesmo nome"); });
  // 17/12/2026 (rodada 7): a chave é o CPF de UMA das fichas e a outra ficha tem CPF próprio e diferente. Não é duplicidade: são duas pessoas, e a chave está guardada no cadastro errado. O aviso vai só para quem tem a chave errada.
  var temDoc = function(f, k){ return f.docs.some(function(d){ return String(d).replace(/\D/g, "")===k; }); };
  Object.keys(porValor).forEach(function(k){
    var l = unicos(porValor[k], function(f){ return f.id; }), dono = l.length>1 ? l.filter(function(f){ return temDoc(f, k); })[0] : null;
    if(!dono) return pares(l, "Mesma chave Pix");
    var alheias = l.filter(function(f){ return f!==dono && f.docs.length; });
    alheias.forEach(function(f){ f.pendencias.push({grupo:"divergencia", texto:"Chave Pix é o CPF de outra pessoa", evidencia:dono.nomeCompleto}); });
    pares(l.filter(function(f){ return alheias.indexOf(f)<0; }), "Mesma chave Pix");
  });
  Object.keys(porInicio).forEach(function(k){
    var l = porInicio[k];
    l.forEach(function(a){ l.forEach(function(b){
      if(a.f===b.f || a.p.length>=b.p.length) return;
      if(a.p.every(function(w){ return b.p.indexOf(w)>=0; })){ marcar(a.f, b.f, "Nome parecido"); marcar(b.f, a.f, "Nome parecido"); }
    }); });
  });
  fichas.forEach(function(f){
    f.candidatos.forEach(function(x){ f.pendencias.push({grupo:"duplicidade", texto:"Possível duplicidade: "+x.motivo.toLowerCase(), evidencia:x.nome+" ("+x.fontes+")"}); });
    f.incompleto = f.pendencias.some(function(p){ return p.grupo==="dados"; });
    f.pendente = f.pendencias.some(function(p){ return p.grupo==="duplicidade" || p.grupo==="vinculo" || p.grupo==="divergencia"; });
    f.busca = textoDeBusca(f);
  });
  // 4. conta, cartão, caixa ou numerário sem titular identificado NÃO é pessoa nem empresa (15/12/2026, pedido do Marcus):
  // fica de fora da listagem principal; continua inteiro nos cadastros financeiros (Contas da família, Chaves das contas, Contas bancárias).
  // Despesa ou referência de evento confirmada pela direção também fica fora (decisões 3.16 e 3.17). O filtro está no começo do item 3.
  fichas.sort(function(a, b){ return a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR", {sensitivity:"base"}) || (a.id<b.id ? -1 : 1); });
  return fichas;
}

// BUSCA ÚNICA: nome, razão social, documento, banco, chave, numerário, categoria e vínculo. Normaliza só o texto de busca; o dado original não muda.
function textoDeBusca(f){
  var t = [f.nome, f.nomeCompleto].concat(f.outrosNomes, f.categorias,
    f.vinculos.map(function(v){ return [v.vinculo, v.responsavel, v.codigo].join(" "); }),
    f.chaves.map(function(k){ return [k.banco, k.titular, k.valor].join(" "); }),
    f.contas.map(function(x){ return [x.banco, x.nome, x.titular].join(" "); }),
    f.numerarios.map(function(n){ return n.cod+" "+n.nome; }));
  var nums = f.docs.concat(f.chaves.map(function(k){ return chaveComparavel(k.valor); }), f.chaves.map(function(k){ return digitos(k.valor); })).filter(function(x){ return /^\d{6,}$/.test(x); });
  return semAcento(t.concat(f.docs.map(formatarDoc), nums).join(" | "));
}
/** Todas as palavras digitadas precisam aparecer. Número com pontuação (CPF, telefone) também é procurado só pelos dígitos. */
function combina(ficha, busca){
  var q = semAcento(busca).trim(); if(!q) return true;
  var d = digitos(q);
  if(d.length>=6 && /^[\d\s().+\/-]+$/.test(q)){ if(d.indexOf("55")===0 && d.length>=12) d = d.slice(2); return ficha.busca.indexOf(d)>=0; }
  return q.split(/\s+/).every(function(p){ return ficha.busca.indexOf(p)>=0; });
}

var FILTROS_SITUACAO = {
  "":function(){ return true; },
  ativo:function(f){ return f.situacao==="Ativo"; },
  inativo:function(f){ return f.situacao==="Inativo"; },
  naoinformada:function(f){ return f.situacao==="Não informada"; },
  incompleto:function(f){ return !!f.incompleto; },
  pendente:function(f){ return !!f.pendente; }
};
function filtrarFichas(fichas, o){
  var sit = FILTROS_SITUACAO[o.situacao || ""] || FILTROS_SITUACAO[""];
  return fichas.filter(function(f){ return (!o.categoria || f.categorias.indexOf(o.categoria)>=0) && sit(f) && combina(f, o.busca); });
}

export { montarCentral, filtrarFichas, combina, chaveComparavel, docValido, formatarDoc, normNome, semAcento };
