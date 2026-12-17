// Sorelly Admin · montagem — domain/sugestao-inteligente.js
// LIGAÇÃO DO MOTOR INTELIGENTE COM A MONTADORA (15/12/2026, Marcus). O motor (domain/motor-kits.js) roda no servidor; aqui fica só o encaixe dele na tela de montar, sem conta nova.
// O motor vira uma TABELA DE PEÇAS daquela revendedora, no mesmo formato da tabela "Peças por kit", e passa pela mesma ordemSeparacao: tamanhos de anel, prioridades e metal continuam valendo.
// Sem resposta do motor, sem acerto lido ou com erro: vale a tabela "Peças por kit", como antes. Nada aqui trava quantidade: a montadora coloca mais ou menos do que quiser.
import { TIPOS } from "@/apps/montagem/domain/composicao-kit";

var MOTOR_NA_MONTAGEM = true;   // false devolve a tela de montar à tabela "Peças por kit", sem apagar nada
// REGRA DAS MONTADORAS (aprovada pelo Marcus em 15/12/2026): uma só para todas, no servidor. A tela de simulação escolhe outros cenários só para consulta e não muda isto.
var REGRA_MONTADORA = Object.freeze({cenario:"equilibrado", ciclos:3, suspender:true, destino:"redistribuir"});
var ROTULO = {aumentar:"Aumentar", manter:"Manter", reduzir:"Reduzir", suspender:"Suspensão sugerida", retestar:"Testar de novo", dados:"Pouca informação"};

// a frase da montadora nasce no motor (fraseDoTipo, domain/motor-kits.js): sem percentual e sem venda estimada (regra de 08/12/2026). O texto técnico fica só na simulação da diretoria.
// valor = o que a tela pediu · valorPecas = o usado na conta, nunca acima do teto · peso = parte do teto que uma peça média da categoria ocupa (só para avisar quando as peças passam do limite; não aparece na tela)
// resposta do servidor para a montadora. r = retorno de simular() (server/motor-kits.js)
function paraMontadora(r){
  var x = r.rec, parte = function(l){ return l && l.length ? l.map(function(i){ return {nome:i.nome, q:i.q}; }) : null; };
  return {cod:r.revendedora.cod, versao:x.versao, cenario:x.cenario, ciclosSemVenda:x.regra.ciclos, lidoEm:r.lidoEm, acertos:x.ciclos, valor:x.valorPedido, valorPecas:x.valor, teto:x.limite.teto, valorRobo:x.valorCalculado, valorMotivo:String(x.motivoCalculado || "").replace(/mantém\.$/, "mantém o valor do último kit."), tendencia:x.tendencia.nome, confianca:x.confianca.nome, temKit:!!r.atual,
    tipos:x.tipos.map(function(t){ return {id:t.id, q:t.robo, atual:t.kitAtual, decisao:t.decisao, motivo:t.frase, peso:Math.round(t.preco/x.limite.teto*1e7)/1e7, metal:parte(t.metal), sub:parte(t.sub)}; })};
}
// serve para montar? Precisa de acerto lido, do mesmo valor de kit e de pelo menos uma peça
function sugestaoServe(sug, valor){ return !!(sug && sug.acertos>0 && sug.tipos && sug.tipos.some(function(t){ return t.q>0; }) && (!valor || Number(sug.valor)===Number(valor))); }

// reparte q inteiro pelos pesos, somando q (maior resto)
function reparte(q, pesos){
  var S = pesos.reduce(function(a, b){ return a+b; }, 0); if(!(S>0)) return pesos.map(function(x, i){ return i===0 ? q : 0; });
  var cru = pesos.map(function(p){ return q*p/S; }), out = cru.map(Math.floor), falta = q-out.reduce(function(a, b){ return a+b; }, 0);
  cru.map(function(c, i){ return {i:i, r:c-out[i]}; }).sort(function(a, b){ return b.r-a.r || a.i-b.i; }).slice(0, falta).forEach(function(x){ out[x.i]++; });
  return out;
}
// A TABELA DELA: a linha oficial do valor do kit com as quantidades do motor. Ouro e prata saem do motor quando ele sabe; senão, na proporção da tabela. Categoria que o motor não calcula fica com a da tabela.
function tabelaDoMotor(tabela, sug){
  var de = {}; sug.tipos.forEach(function(t){ de[t.id] = t; });
  var novo = {};
  TIPOS.forEach(function(t){ var m = de[t.id]; if(t.fixo || !m) return;
    var of = t.linhas.map(function(n){ var i = tabela.itens.find(function(x){ return x.nome===n; }); return i ? Number(i.q) || 0 : 0; });
    var pesos = t.par && m.metal ? ["ouro", "prata"].map(function(n){ var i = m.metal.find(function(x){ return x.nome===n; }); return i ? i.q : 0; }) : of;
    reparte(m.q, pesos).forEach(function(q, i){ novo[t.linhas[i]] = q; }); });
  var itens = tabela.itens.map(function(i){ return novo[i.nome]===undefined ? i : Object.assign({}, i, {q:novo[i.nome], max:novo[i.nome]}); });
  Object.keys(novo).forEach(function(n){ if(novo[n]>0 && !itens.some(function(i){ return i.nome===n; })) itens.push({nome:n, q:novo[n], max:novo[n]}); });
  return Object.assign({}, tabela, {itens:itens});
}
// ANÉIS: ouro e prata também são os do motor (antes a tela refazia a conta só pela venda e mostrava outra divisão)
// depois da ordemSeparacao: a quantidade do motor é um número só (sem a folga de 80%) e cada categoria leva o motivo, o último kit e a quantidade da tabela
function marcarSugestao(ordem, sug, tabela){
  var de = {}; sug.tipos.forEach(function(t){ de[t.id] = t; });
  return Object.assign({}, ordem, {tipos:ordem.tipos.map(function(t){ var m = de[t.id]; if(!m || t.fixo) return t;
    var linhas = t.linhas.map(function(l){ return Object.assign({}, l, {min:l.q, max:l.q}); }), td = TIPOS.find(function(x){ return x.id===t.id; });
    var naTab = td.linhas.reduce(function(n, nome){ var i = tabela.itens.find(function(x){ return x.nome===nome; }); return n+(i ? Number(i.q) || 0 : 0); }, 0);
    var dist = t.dist; if(t.id==="aneis" && dist && dist.metais && m.metal) dist = Object.assign({}, dist, {metais:m.metal.filter(function(l){ return l.q>0; }).map(function(l){ return {rotulo:l.nome==="ouro" ? "Ouro" : "Prata", min:l.q, max:l.q}; })});
    return Object.assign({}, t, dist ? {dist:dist} : null, {linhas:linhas, q:m.q, min:m.q, max:m.q, mi:{decisao:m.decisao, rotulo:ROTULO[m.decisao] || "", motivo:m.motivo, atual:sug.temKit ? m.atual : null, tabela:naTab, sub:m.q>0 ? m.sub : null}}); })});
}

export { MOTOR_NA_MONTAGEM, REGRA_MONTADORA, ROTULO, paraMontadora, sugestaoServe, tabelaDoMotor, marcarSugestao };
