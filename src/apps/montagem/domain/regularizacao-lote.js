// Sorelly Admin · montagem — domain/regularizacao-lote.js
// REGULARIZAÇÃO EM LOTE da 3110 (Marcus, 05/12/2026). Funções PURAS: recebem lançamento (lf) e pedido (dp), devolvem cópias novas e a lista do que mudou. Nada grava aqui.
// Três tipos de repetição (não se misturam): VISUAL (o mesmo pagamento aparece duas vezes na tela), SOLICITAÇÃO (a representante pediu duas vezes o mesmo pagamento) e FINANCEIRA (o dinheiro saiu duas vezes: só o extrato prova; este código NUNCA declara financeira).
// Regras: nunca apaga (a linha cancelada fica em `cancelados` e o pedido fica `cancelado` com histórico); nunca mexe em Pix pago/confirmado pelo banco; reaproveita o cancelamento oficial (domain/pagamento-rep.js: repCancelarPedido).
// Cada ação é idempotente: marca `lote` no item e, se a marca já existe, devolve {igual:true}.
import { repCancelarPedido, idPedidoRep } from "@/apps/montagem/domain/pagamento-rep";
import { semIdentidadeAntiga } from "@/apps/montagem/lib/conta-identidade";

var ROTULO_LOTE = "Regularização em lote autorizada pela direção";
var copia = function(o){ return JSON.parse(JSON.stringify(o)); };   // performance-ok: copia UM lançamento (poucas linhas), nunca o estado inteiro
var marca = function(ts, regra, extra){ return Object.assign({ts:ts, por:ROTULO_LOTE, regra:regra}, extra || {}); };

// 1) SOLICITAÇÃO REPETIDA (rep): cancela o pedido repetido com o mesmo efeito do cancelamento oficial (comprovante passa para o mantido) e guarda tudo no histórico.
function cancelarSolicitacaoRepetida(lf, dpCancela, dpMantido, o){
  if(!dpCancela || !dpMantido || dpCancela.id===dpMantido.id) return {ok:false, motivo:"Pedido mantido inválido."};
  if(dpCancela.status==="cancelado" && dpCancela.lote) return {ok:true, igual:true, dp:dpCancela, dpMantido:dpMantido, lf:lf};
  if(dpCancela.kitId!==dpMantido.kitId) return {ok:false, motivo:"Os dois pedidos não são do mesmo acerto."};
  var ts = o.ts || Date.now(), dp = copia(dpCancela), mant = copia(dpMantido);
  dp.historico = (dp.historico || []).concat([{ts:ts, por:ROTULO_LOTE, acao:"cancelou por repetição", motivo:o.motivo, mantido:mant.id}]);
  dp.divisoesAntes = dp.divisoes || []; dp.divisoes = []; dp.status = "cancelado"; dp.canceladoEm = ts; dp.canceladoPor = ROTULO_LOTE; dp.motivoCancelamento = o.motivo; dp.duplicadoDe = mant.id; dp.tipoDuplicidade = "solicitacao";
  dp.lote = marca(ts, "solicitacao-repetida", {evidencia:o.evidencia || ""});
  if(dp.comprovante && !mant.comprovante){ mant.comprovante = dp.comprovante; mant.historico = (mant.historico || []).concat([{ts:ts, por:ROTULO_LOTE, acao:"recebeu o comprovante do pedido cancelado "+dp.id, motivo:o.motivo}]); dp.comprovanteMovidoPara = mant.id; }
  var lf2 = lf;
  if(lf && dp.pid && dp.kitId && lf.id===idPedidoRep(dp.kitId) && (lf.linhas || []).some(function(q){ return q.pid===dp.pid; })){
    lf2 = repCancelarPedido([copia(lf)], dp.kitId, dp.pid, mant.pid || "", o.motivo, ROTULO_LOTE)[0];
    lf2.cancelados = (lf2.cancelados || []).map(function(c){ return c.pid===dp.pid && !c.lote ? Object.assign({}, c, {lote:marca(ts, "solicitacao-repetida"), tipoDuplicidade:"solicitacao"}) : c; });
  }
  return {ok:true, dp:dp, dpMantido:mant, lf:lf2};
}

// 2) LINHA REPETIDA no atendimento interno (visual): a mesma linha, mesmo valor e mesmo comprovante, entrou duas vezes no lançamento e na divisão do Pix. A segunda sai das contas (fica em `cancelados` do lf).
function removerLinhaInternaRepetida(lf, dp, idx, o){
  var q = lf && (lf.linhas || [])[idx]; if(!q) return {ok:false, motivo:"Linha não encontrada."};
  if((lf.cancelados || []).some(function(c){ return c.lote && c.lote.regra==="linha-repetida"; })) return {ok:true, igual:true, lf:lf, dp:dp};
  var ts = o.ts || Date.now(), l2 = copia(lf), d2 = dp ? copia(dp) : null, saiu = l2.linhas[idx];
  if((saiu.partes || []).some(function(p){ return p.ok; })) return {ok:false, motivo:"A linha já tem parte confirmada."};
  l2.cancelados = (l2.cancelados || []).concat([Object.assign({}, saiu, {canceladaEm:ts, canceladaPor:ROTULO_LOTE, motivoCancelamento:o.motivo, duplicadaDe:String(o.mantida), tipoDuplicidade:"visual", lote:marca(ts, "linha-repetida", {evidencia:o.evidencia || ""})})]);
  l2.linhas = l2.linhas.filter(function(x, i){ return i!==idx; });
  if(d2){
    var pos = (d2.linhas || []).indexOf(idx); if(pos<0) return {ok:false, motivo:"A linha não está no pedido."};
    d2.divisoesAntes = d2.divisoesAntes || copia(d2.divisoes || []);
    var tiraI = function(a){ return (a || []).filter(function(x, i){ return i!==pos; }); };
    d2.divisoes = tiraI(d2.divisoes); d2.partes = tiraI(d2.partes); d2.linhas = tiraI(d2.linhas).map(function(n){ return n>idx ? n-1 : n; });
    d2.valor = Math.round(d2.divisoes.reduce(function(t, x){ return t + (Number(x.valor) || 0); }, 0) * 100) / 100;
    d2.historico = (d2.historico || []).concat([{ts:ts, por:ROTULO_LOTE, acao:"tirou linha repetida", motivo:o.motivo}]);
    d2.lote = marca(ts, "linha-repetida");
  }
  return {ok:true, lf:l2, dp:d2};
}

// 3) COMPROVANTE DE OUTRA PESSOA: tira o arquivo da parte errada (o histórico guarda nome e endereço). A parte fica sem comprovante próprio.
function desvincularComprovante(lf, i, j, o){
  var p = lf && lf.linhas && lf.linhas[i] && (lf.linhas[i].partes || [])[j]; if(!p || !p.comprovante) return {ok:false, motivo:"Parte sem comprovante."};
  var ts = o.ts || Date.now(), l2 = copia(lf), p2 = l2.linhas[i].partes[j], tirado = p2.comprovante;
  p2.comprovanteRemovido = (p2.comprovanteRemovido || []).concat([{ts:ts, por:ROTULO_LOTE, nome:tirado.nome || "", url:tirado.url || "", motivo:o.motivo, pertenceA:o.pertenceA || ""}]);
  p2.comprovante = null; p2.lote = marca(ts, "comprovante-de-outra-pessoa");
  return {ok:true, lf:l2};
}

// 4) ESPELHO AC: o lançamento LFR_AC… é o mesmo acerto do LFR_PU…; marca o AC como espelho do PU (a tela já esconde o repetido; o registro financeiro fica).
function marcarEspelho(lfAc, idPu, ts){
  if(lfAc.espelhoDe) return {ok:true, igual:true, lf:lfAc};
  var l2 = copia(lfAc); l2.espelhoDe = idPu; l2.tipoDuplicidade = "visual"; l2.lote = marca(ts || Date.now(), "espelho-ac-pu", {pu:idPu});
  return {ok:true, lf:l2};
}

// 5) LANÇAMENTO CONFERIDO: todas as linhas ok ou isentas ⇒ conferido (mesma regra do reducer: finalizado && lancamentoConferido). Se faltava finalizar, usa o mesmo caminho do botão Conferir (etapaComprovantes + finalizado + viaConfere).
function fecharConferido(lf, linhaOk, o){
  if(lf.conferido) return {ok:true, igual:true, lf:lf};
  var tudo = (lf.linhas || []).length>0 && lf.linhas.every(linhaOk); if(!tudo) return {ok:false, motivo:"Há linha sem confirmação."};
  var ts = o.ts || Date.now(), l2 = copia(lf);
  if(!l2.finalizado){ l2.finalizado = true; l2.finalizadoTs = ts; l2.etapaComprovantes = true; l2.viaConfere = true; }
  l2.conferido = true; l2.conferidoPor = ROTULO_LOTE; l2.lote = Object.assign({}, l2.lote || {}, {conferido:marca(ts, "partes-todas-confirmadas")});
  return {ok:true, lf:l2};
}

// 6) CONFIRMAR PARTE COMPATÍVEL (lote autorizado): só a parte; o resultado da IA fica guardado em `confIa`. Confirmação operacional: não é conciliação bancária nem baixa na DevMaster.
function confirmarParteCompativel(lf, i, j, analise, o){
  var p = lf && lf.linhas && lf.linhas[i] && (lf.linhas[i].partes || [])[j]; if(!p) return {ok:false, motivo:"Parte não encontrada."};
  if(p.ok) return {ok:true, igual:true, lf:lf};
  if(!p.comprovante) return {ok:false, motivo:"Parte sem comprovante."};
  var ts = o.ts || Date.now(), l2 = copia(lf), p2 = l2.linhas[i].partes[j];
  p2.ok = true; p2.confPor = ROTULO_LOTE; p2.confEm = ts; p2.confOrigem = "lote-autorizado";
  p2.confIa = {estado:analise.estado, achados:(analise.achados || []).map(function(x){ return x.t; }), lido:analise.leitura ? {valorCent:analise.leitura.valorCent, txid:analise.leitura.txid || ""} : null};
  p2.lote = marca(ts, "confirmar-compativel");
  return {ok:true, lf:l2};
}

// Corrige a CONTA do Pix (Marcus/direção, 05/12/2026): a conta registrada não é a do comprovante (ex.: Safra 34 x Sicredi Sorelly 34; CNPJ 34 x CNPJ 46).
// Troca a descrição da parte, a conta e o destino da divisão do pedido (dp) e guarda o histórico (contaHist). Não confirma nada. Repetir a chamada não muda de novo.
function corrigirContaPix(lf, i, j, dp, o){
  var linha = lf.linhas[i], p = linha && (linha.partes||[])[j]; if(!p) return {ok:false, erro:"Parte não encontrada."};
  if(p.descricao===o.descricao && (!dp || (dp.divisoes||[]).every(function(d){ return d.conta===o.conta && d.destinoId===o.destinoId; }))) return {ok:true, igual:true, lf:lf, dp:dp};
  var h = {ts:o.ts||Date.now(), por:o.por||ROTULO_LOTE, de:p.descricao||"", para:o.descricao, motivo:String(o.motivo||"").slice(0, 300), evidencia:String(o.evidencia||"").slice(0, 200)};
  var np = Object.assign(semIdentidadeAntiga(p, h), {descricao:o.descricao, contaHist:(p.contaHist||[]).concat([h])});
  var linhas = lf.linhas.slice(); linhas[i] = Object.assign({}, linha, {partes:linha.partes.map(function(x, k){ return k===j ? np : x; })});
  var ndp = dp ? Object.assign({}, dp, {divisoes:(dp.divisoes||[]).map(function(d){ return Object.assign(semIdentidadeAntiga(d), {conta:o.conta, destinoId:o.destinoId}); }), contaHist:(dp.contaHist||[]).concat([{ts:h.ts, por:h.por, de:(dp.divisoes||[]).map(function(d){ return d.conta; }).join(" + "), para:o.conta, motivo:h.motivo}])}) : dp;
  return {ok:true, lf:Object.assign({}, lf, {linhas:linhas}), dp:ndp};
}

export { ROTULO_LOTE, corrigirContaPix, cancelarSolicitacaoRepetida, removerLinhaInternaRepetida, desvincularComprovante, marcarEspelho, fecharConferido, confirmarParteCompativel };
