// Sorelly Admin · montagem — lib/estado-patch.js (11/11/2026)
// GRAVAÇÃO POR ITEM dos módulos do servidor (sorelly.estado_modulo). Usado pela tela (lib/sync-modulos.js) e pelo servidor (src/server/estado-modulo.js).
//
// Problema que resolve (11/11/2026: PIX de novembro do Financeiro familiar e materiais do Estoque de material sumiram):
// a tela mandava a chave INTEIRA (ex.: ff.pix com 600 PIX) e o servidor trocava o que tinha pelo que chegou. Uma tela que ainda não tinha recebido
// os lançamentos de outra pessoa gravava a cópia antiga por cima e apagava esses lançamentos.
//
// Agora a tela manda só a DIFERENÇA entre o que ela recebeu do servidor (a base) e o que tem agora, e o servidor aplica essa diferença no que está guardado:
//   {$set: valor}                                trocar o valor inteiro (número, texto, lista sem id...)
//   {$o: {chave: op}, $d: [chaves]}              objeto: mexe só nas chaves que mudaram ($d = chaves apagadas de propósito)
//   {$a: {u: [itens], r: [ids], p: [ids]}}       lista de itens com id: u = itens novos ou alterados, r = ids apagados de propósito, p = novos que vão no começo,
//                                                n = ids que a tela CRIOU (os outros de u ela recebeu do servidor e alterou); ver retiradoNaoVolta
// Uma tela desatualizada só consegue apagar o que ela mesma viu e tirou; o que ela nunca recebeu continua guardado.

var ehObj = function(v){ return v!==null && typeof v==="object" && !Array.isArray(v); };
var js = function(v){ try { return JSON.stringify(v===undefined ? null : v); } catch(x){ return ""; } };
var idDe = function(x){ return ehObj(x) && (typeof x.id==="string" || typeof x.id==="number") ? x.id : undefined; };
var chaveId = function(id){ return typeof id+":"+id; };
// 04/12/2026 (Listagens sem gravar desde 14:19, erro 413): o banco (jsonb) devolve os campos de cada kit em outra ordem. A comparação por texto achava ~570 kits
// "alterados" só pela ordem dos campos e cada envio levava a lista quase inteira, até passar do limite de 4,5 MB da Vercel. Agora a ordem dos campos não conta.
var canon = function(v){ if(Array.isArray(v)) return v.map(canon); if(ehObj(v)){ var o = {}; Object.keys(v).sort().forEach(function(k){ if(v[k]!==undefined) o[k] = canon(v[k]); }); return o; } return v; };
var jsc = function(v){ try { return JSON.stringify(canon(v===undefined ? null : v)); } catch(x){ return ""; } };

// lista em que todo item é um objeto com id próprio e sem repetir
function ehListaIds(a){
  if(!Array.isArray(a)) return false;
  var vistos = {};
  for(var i = 0; i < a.length; i++){ var id = idDe(a[i]); if(id===undefined) return false; var k = chaveId(id); if(vistos[k]) return false; vistos[k] = 1; }
  return true;
}

// diferença entre base (o que veio do servidor) e atual (o que a tela tem). null = nada mudou.
function diff(base, atual){
  if(js(base)===js(atual)) return null;
  if(ehObj(base) && ehObj(atual)){
    var o = {}, d = [], n = 0;
    Object.keys(atual).forEach(function(k){ if(atual[k]===undefined) return; var op = k in base ? diff(base[k], atual[k]) : {$set:atual[k]}; if(op){ o[k] = op; n++; } });
    Object.keys(base).forEach(function(k){ if(base[k]!==undefined && (!(k in atual) || atual[k]===undefined)){ d.push(k); n++; } });
    if(!n) return null;
    var r = {$o:o}; if(d.length) r.$d = d; return r;
  }
  // lista vazia de um lado: vale como lista de itens se o outro lado for (ex.: primeiro material cadastrado numa lista vazia)
  if(Array.isArray(base) && Array.isArray(atual) && ehListaIds(base) && ehListaIds(atual) && (base.length || atual.length)){
    var antes = {}; base.forEach(function(x){ antes[chaveId(x.id)] = jsc(x); });
    var agora = {}, u = [], p = [], primeiroVelho = -1;
    atual.forEach(function(x, i){ var k = chaveId(x.id); agora[k] = 1; if(!(k in antes)){ u.push(x); } else { if(primeiroVelho<0) primeiroVelho = i; if(antes[k]!==jsc(x)) u.push(x); } });
    // novos que estão antes do primeiro item que já existia: a tela põe os mais novos no começo (unshift)
    if(primeiroVelho>0) atual.slice(0, primeiroVelho).forEach(function(x){ if(!(chaveId(x.id) in antes)) p.push(x.id); });
    var r2 = base.filter(function(x){ return !agora[chaveId(x.id)]; }).map(function(x){ return x.id; });
    if(!u.length && !r2.length) return null;   // só mudou a ordem: a ordem do servidor fica
    var a = {u:u, n:u.filter(function(x){ return !(chaveId(x.id) in antes); }).map(function(x){ return x.id; })}; if(r2.length) a.r = r2; if(p.length) a.p = p; return {$a:a};
  }
  if(jsc(base)===jsc(atual)) return null;   // só a ordem dos campos mudou
  return {$set:atual};
}

// aplica uma diferença no valor guardado. Nunca muda o objeto recebido (devolve outro).
function aplicar(valor, op){
  if(!ehObj(op)) return valor;
  if("$set" in op) return op.$set;
  if(op.$o || op.$d){
    var o = ehObj(valor) ? Object.assign({}, valor) : {};
    Object.keys(op.$o || {}).forEach(function(k){ o[k] = aplicar(o[k], op.$o[k]); });
    (op.$d || []).forEach(function(k){ delete o[k]; });
    return o;
  }
  if(op.$a){
    var lista = Array.isArray(valor) ? valor.slice() : [], a = op.$a, pos = {};
    lista.forEach(function(x, i){ var id = idDe(x); if(id!==undefined && !(chaveId(id) in pos)) pos[chaveId(id)] = i; });
    var frente = {}; (a.p || []).forEach(function(id){ frente[chaveId(id)] = 1; });
    var noComeco = [];
    (a.u || []).forEach(function(x){
      var id = idDe(x); if(id===undefined) return; var k = chaveId(id);
      if(k in pos) lista[pos[k]] = x;
      else if(frente[k]) noComeco.push(x);
      else { pos[k] = lista.length; lista.push(x); }
    });
    if(noComeco.length) lista = noComeco.concat(lista);
    if(a.r && a.r.length){ var tira = {}; a.r.forEach(function(id){ tira[chaveId(id)] = 1; }); lista = lista.filter(function(x){ var id = idDe(x); return id===undefined || !tira[chaveId(id)]; }); }
    return lista;
  }
  return valor;
}

// RETIRADO NÃO VOLTA (22/12/2026, Lucas, acerto 1260): uma tela com a lista antiga alterava um item que outra pessoa já tinha retirado (o comprovante chegou e a tela completou os dois lançamentos)
// e a junção punha o item de volta na lista. Item que a tela recebeu do servidor (não está em $a.n) e que não está mais guardado = foi retirado: a retirada vale.
// Tela antiga não manda `n`: nada muda para ela. listas = nomes das listas conferidas. Muda `novo` (listas trocadas por cópias) e devolve [{lista, id}].
function retiradoNaoVolta(guardado, novo, chegou, listas){
  var fora = [];
  (listas || []).forEach(function(l){ var a = chegou && ehObj(chegou[l]) && chegou[l].$a; if(!a || !Array.isArray(a.n) || !Array.isArray(novo[l])) return;
    var criados = {}, tem = {}, tira = {}; a.n.forEach(function(id){ criados[chaveId(id)] = 1; });
    (Array.isArray(guardado[l]) ? guardado[l] : []).forEach(function(x){ var id = idDe(x); if(id!==undefined) tem[chaveId(id)] = 1; });
    (a.u || []).forEach(function(x){ var id = idDe(x); if(id===undefined) return; var k = chaveId(id); if(!criados[k] && !tem[k] && !tira[k]){ tira[k] = 1; fora.push({lista:l, id:id}); } });
    if(Object.keys(tira).length) novo[l] = novo[l].filter(function(x){ var id = idDe(x); return id===undefined || !tira[chaveId(id)]; }); });
  return fora;
}

// VALOR CORRIGIDO NÃO VOLTA (23/12/2026, Lucas, acerto 1288): "Editar acerto" mudou o lançamento de R$ 1.050,00 para R$ 1.000,00 e, 18 minutos depois, uma tela que não tinha recebido a mudança
// gravou a cópia antiga inteira (só queria levar o comprovante) e o valor voltou. A mudança deixa a marca valorAntesEdicao: item que chega SEM a marca e com o valor de antes é cópia velha.
// Fica o valor, a marca e o histórico guardados; o resto que a tela mandou entra. Muda `novo` (lista trocada por cópia) e devolve [{lista, id}].
function valorEditadoNaoVolta(guardado, novo, lista){
  var g = {}, volta = []; if(!guardado || !novo || !Array.isArray(guardado[lista]) || !Array.isArray(novo[lista]) || guardado[lista]===novo[lista]) return volta;
  var cent = function(v){ return Math.round((Number(v)||0)*100); };
  guardado[lista].forEach(function(x){ if(x && x.valorAntesEdicao!=null && cent(x.valor)!==cent(x.valorAntesEdicao)) g[chaveId(x.id)] = x; });
  if(!Object.keys(g).length) return volta;
  novo[lista] = novo[lista].map(function(x){ var v = x && g[chaveId(x.id)]; if(!v || x===v || x.valorAntesEdicao!=null || cent(x.valor)!==cent(v.valorAntesEdicao)) return x;
    volta.push({lista:lista, id:x.id}); var tem = (v.hist||[]).map(js);
    return Object.assign({}, x, {valor:v.valor, valorAntesEdicao:v.valorAntesEdicao, hist:(v.hist||[]).concat((x.hist||[]).filter(function(h){ return tem.indexOf(js(h))<0; }))}); });
  return volta;
}

// CONFERIDO NÃO VOLTA (23/12/2026, Lucas): o pagamento conferido voltava sozinho para a Conferência. Uma tela que ainda não tinha recebido a conferência completava o comprovante
// e gravava a cópia antiga inteira por cima (50 voltas em 36 pagamentos, de 16 a 23/12). O botão Desfazer conferência (lanc_conferido) sempre deixa a linha "Conferência desfeita" no histórico.
// Item conferido que chega sem conferir e SEM uma linha dessas a mais é cópia velha: ficam a conferência, a data e o histórico guardados; o resto que a tela mandou entra.
// Não vale para lançamento automático (crédito que o sistema refaz) nem para outro pagamento que tomou o mesmo número. Muda `novo` (lista trocada por cópia) e devolve [{lista, id}].
var desfeitas = function(x){ return ((x && x.hist)||[]).filter(function(h){ return /^Conferência desfeita/.test(String((h && h.antes)||"")); }).length; };
function conferidoNaoVolta(guardado, novo, lista){
  var g = {}, volta = []; if(!guardado || !novo || !Array.isArray(guardado[lista]) || !Array.isArray(novo[lista]) || guardado[lista]===novo[lista]) return volta;
  guardado[lista].forEach(function(x){ if(x && x.conferido===true && !x.auto) g[chaveId(x.id)] = x; });
  var mesmo = function(a, b){ return a.origemPix || b.origemPix ? a.origemPix===b.origemPix : a.fornId===b.fornId || a.revendedora===b.revendedora; };
  var ls = novo[lista].map(function(x){ var v = x && g[chaveId(x.id)]; if(!v || x===v || x.conferido===true || x.auto || !mesmo(v, x) || desfeitas(x)>desfeitas(v)) return x;
    volta.push({lista:lista, id:x.id}); var tem = (v.hist||[]).map(jsc), h2 = (v.hist||[]).concat((x.hist||[]).filter(function(h){ return tem.indexOf(jsc(h))<0; })), r = Object.assign({}, x, {conferido:true, conferidoEm:v.conferidoEm || ""});
    if(h2.length) r.hist = h2; return r; });
  if(volta.length) novo[lista] = ls;
  return volta;
}

// CARTÃO NÃO SOME (23/12/2026, Lucas): 11 cartões da Maquininha Banho (R$ 13.279,60) sumiram da lista (pf.mqPassadas) sem ninguém apagar. Duas causas:
//  1) desde 14/12 havia passadas com número repetido. Lista com número repetido não é gravada item a item: a tela manda a lista INTEIRA ($set) e a cópia atrasada cobria os cartões dos outros;
//  2) duas telas lançando ao mesmo tempo davam o mesmo número a cartões diferentes, e o segundo entrava no lugar do primeiro.
var rNome = function(x){ return String((x && x.rev)||"").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); };
var centP = function(x){ return Math.round((Number(x && x.valor)||0)*100); };
var chaveCartao = function(x){ return [rNome(x), centP(x), (x && x.data)||"", (x && x.origemPix)||""].join("|"); };
var maiorNumero = function(ls){ return (ls||[]).reduce(function(m, x){ var id = idDe(x); return typeof id==="number" && id>m ? id : m; }, 0); };
// número repetido: o primeiro da lista fica com o número, os outros recebem um novo. Nenhum outro dado muda. Sem repetição, devolve a mesma lista.
function semNumeroRepetido(lista){
  if(!Array.isArray(lista)) return lista;
  var vistos = {}, prox = maiorNumero(lista), mudou = false;
  var r = lista.map(function(x){ var id = idDe(x); if(id===undefined) return x; var k = chaveId(id); if(!vistos[k]){ vistos[k] = 1; return x; } mudou = true; prox++; vistos[chaveId(prox)] = 1; return Object.assign({}, x, {id:prox}); });
  return mudou ? r : lista;
}
// cartão novo da tela com número que já é de OUTRO cartão ganha número livre. Cartão que a tela não marcou como novo só é "outro" quando a revendedora E o valor são diferentes (editar um cartão muda um dos dois).
function numerosLivres(lista, op){
  var a = op && op.$a; if(!a || !Array.isArray(a.u) || !Array.isArray(lista)) return op;
  var tem = {}, novos = {}, troca = {}, prox = Math.max(maiorNumero(lista), maiorNumero(a.u)), n = 0;
  lista.forEach(function(x){ var id = idDe(x); if(id!==undefined) tem[chaveId(id)] = x; }); (a.n||[]).forEach(function(id){ novos[chaveId(id)] = 1; });
  var u = a.u.map(function(x){ var id = idDe(x), k = chaveId(id), g = id===undefined ? null : tem[k]; if(!g || jsc(g)===jsc(x)) return x;
    if(!(novos[k] || (rNome(g)!==rNome(x) && centP(g)!==centP(x)))) return x;
    prox++; n++; troca[k] = prox; return Object.assign({}, x, {id:prox}); });
  if(!n) return op;
  var t = function(id){ return troca[chaveId(id)] || id; }, r = Object.assign({}, a, {u:u});
  if(a.n) r.n = a.n.map(t).concat(Object.keys(troca).filter(function(k){ return !novos[k]; }).map(function(k){ return troca[k]; })); if(a.p) r.p = a.p.map(t);
  return {$a:r};
}
// No servidor. Muda `novo` (mqPassadas; e mqFech.bruto do mês que acompanhava a soma, se ele veio na gravação) e devolve {corrigiu, fora}.
// fora = cartões que só a lista inteira de uma tela atrasada trazia: não entram (podem ter sido apagados ou corrigidos por outra pessoa) e a tela avisa quais são, para a pessoa conferir.
function cartaoNaoSome(guardado, novo, chegou){
  var g0 = guardado && guardado.mqPassadas, op = chegou && chegou.mqPassadas, res = {corrigiu:false, fora:[]};
  if(!op || !Array.isArray(novo && novo.mqPassadas)) return res;
  var antes = novo.mqPassadas, inteira = Array.isArray(op) ? op : ehObj(op) && Array.isArray(op.$set) ? op.$set : null;
  if(!Array.isArray(g0) || !g0.length){ novo.mqPassadas = semNumeroRepetido(antes); res.corrigiu = novo.mqPassadas!==antes; return res; }
  var g = semNumeroRepetido(g0);
  if(inteira){
    var falta = {}; g.forEach(function(x){ var k = chaveCartao(x); falta[k] = (falta[k]||0)+1; });
    inteira.forEach(function(x){ if(!ehObj(x)) return; var k = chaveCartao(x); if(falta[k]>0) falta[k]--; else res.fora.push(x); });
    novo.mqPassadas = g;
  } else novo.mqPassadas = semNumeroRepetido(aplicar(g, numerosLivres(g, op)));
  res.corrigiu = jsc(novo.mqPassadas)!==jsc(antes);
  if(res.corrigiu && ehObj(novo.mqFech) && ehObj(guardado.mqFech)){
    var somaM = function(ls, m){ return ls.reduce(function(s, x){ return s+(String((x && x.data)||"").slice(0, 7)===m ? centP(x) : 0); }, 0); }, f = null;
    Object.keys(novo.mqFech).forEach(function(m){ var fg = guardado.mqFech[m], fn = novo.mqFech[m]; if(!ehObj(fg) || !ehObj(fn) || Math.round((Number(fg.bruto)||0)*100)!==somaM(g0, m)) return;
      var certo = somaM(novo.mqPassadas, m); if(Math.round((Number(fn.bruto)||0)*100)!==certo && Math.round((Number(fn.bruto)||0)*100)===somaM(inteira || antes, m)){ f = f || Object.assign({}, novo.mqFech); f[m] = Object.assign({}, fn, {bruto:certo/100}); } });
    if(f){ novo.mqFech = f; res.fech = true; }
  }
  return res;
}

// Gravação de TELA ANTIGA (manda a chave inteira, {chaves:{...}}), até todas as telas serem atualizadas:
// junta sem apagar. Lista de itens com id: os itens que chegaram valem e os que só o servidor tem continuam. Objeto: junta chave a chave.
function juntarSemApagar(guardado, chegou){
  if(ehObj(guardado) && ehObj(chegou)){
    var o = Object.assign({}, guardado);
    Object.keys(chegou).forEach(function(k){ o[k] = k in guardado ? juntarSemApagar(guardado[k], chegou[k]) : chegou[k]; });
    return o;
  }
  if(Array.isArray(guardado) && Array.isArray(chegou) && guardado.length && ehListaIds(guardado) && ehListaIds(chegou)){
    var tem = {}; chegou.forEach(function(x){ tem[chaveId(x.id)] = 1; });
    return chegou.concat(guardado.filter(function(x){ return !tem[chaveId(x.id)]; }));
  }
  return chegou;
}

// contador de ids (seq) nunca volta: uma tela atrasada que grava um seq menor faria o próximo item repetir um id já usado
// 20/12/2026: o contador também pode ser um OBJETO com um número por lista (Negociações: seq = {L, F, P, Pg, mqP, mqB}). Antes só o número solto era protegido:
// a tela atrasada gravava um contador menor dentro do objeto e o próximo item repetia um id já usado (13 passadas de maquininha com o mesmo número em dezembro/2026).
// Agora vale campo a campo: cada número só sobe; campo que a gravação não trouxe continua como estava.
function seqNuncaVolta(guardado, novo){
  if(typeof guardado==="number" && typeof novo==="number" && novo < guardado) return guardado;
  if(ehObj(guardado) && ehObj(novo)){
    var o = Object.assign({}, novo), mudou = false;
    Object.keys(guardado).forEach(function(k){ var g = guardado[k], n = novo[k];
      if(typeof g==="number" && (n===undefined || (typeof n==="number" && n < g))){ o[k] = g; mudou = true; } });
    return mudou ? o : novo;
  }
  return novo;
}

export { diff, aplicar, juntarSemApagar, seqNuncaVolta, ehListaIds, retiradoNaoVolta, valorEditadoNaoVolta, conferidoNaoVolta, cartaoNaoSome, numerosLivres, semNumeroRepetido };
