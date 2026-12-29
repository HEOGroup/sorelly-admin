// Sorelly Admin — domain/comissao-fluxo.js
// REGRA PROPOSTA (23/12/2026, Marcus), ainda NÃO oficial: a comissão libera depois de acerto + retorno + faturamento, sempre proporcional ao que a revendedora já pagou.
// Nada aqui muda o motor oficial (domain/comissoes.js) nem libera pagamento: só LÊ a conta oficial linha a linha e diz como ficaria. Quem usa: scripts/simular-comissao-fluxo.mjs.
//  · promissória sem assinatura = AVISO, não trava;
//  · pendência interna (Próximo mês, conferência de peças, conferência do Agendamento) = AVISO: não prejudica a representante;
//  · novembro (e antes) foi pago inteiro no sistema anterior: não entra;
//  · dezembro sem pagamento retroativo: valor que cairia numa data de pagamento já passada fica separado, para decisão da direção.
import { analisar, corteDe, grupoDaRep, r2, remessaPorData, unico } from "@/apps/montagem/domain/comissoes";

export var INICIO_FLUXO = "2026-12-01";
var RET_OK = {comprovado:1}, FAT_OK = {faturado:1};

// conc = conciliação do acerto com a DevMaster ({ret, fat, prox}); agora = ms. Devolve valores em reais, já arredondados pelo motor oficial.
export function comissaoPeloFluxo(c, r, conc, agora){
  var of = analisar(c, r), rec = r.recebimento || {}, k = conc || {}, ret = (k.ret||{}).estado, fat = (k.fat||{}).estado, avisos = [], falta = [];
  var linhas = of.linhas.filter(function(l){ return l.base>0; });
  var soma = function(l){ return r2(l.reduce(function(t, x){ return t+x.comissao; }, 0)); };
  var recebida = soma(linhas), confirmada = soma(linhas.filter(function(l){ return !!l.fin; }));   // recebida = pagamento lançado; confirmada = com o OK do Financeiro (é a que pode virar pagamento)
  var rep = unico(c, r.rep), data = String(r.data||"").slice(0,10), remessa = rep && data ? remessaPorData(c, grupoDaRep(c, rep), data) : null;
  if(!RET_OK[ret]) falta.push("Retorno");
  if(!FAT_OK[fat]) falta.push("Faturamento");
  if(of.promPrec && !of.promOk) avisos.push("Promissória não assinada");
  if(!rec.ok) avisos.push("Conferência do Agendamento pendente");
  if((k.prox||{}).estado && k.prox.estado!=="nao-aplica" && k.prox.estado!=="localizada") avisos.push("Próximo mês pendente");
  var libera = !falta.length, valor = libera ? confirmada : 0, potencial = libera ? recebida : 0, antigo = data<INICIO_FLUXO, passou = !!remessa && corteDe(c, remessa)<agora;
  var sit = r.cancelado || r._apagado ? "cancelado" : antigo ? "anterior" : !libera ? "bloqueada" : !(confirmada>0) ? "sem-recebimento" : passou && of.liberada<confirmada ? "retroativa" : "liberada";
  if(sit==="cancelado" || sit==="anterior"){ valor = 0; potencial = 0; }   // potencial = o que liberaria se todo pagamento lançado tivesse o OK do Financeiro
  return {id:r.id, rep:rep, rev:r.rev, data:data, remessa:remessa, pct:of.pct, total:of.total, recebida:recebida, confirmada:confirmada, oficial:of.liberada, proposta:valor, potencial:potencial, retida:r2(Math.max(0, of.total-valor)), diferenca:r2(valor-of.liberada), falta:falta, avisos:avisos, sit:sit};
}

export function impactoPeloFluxo(c, acertos, porAcerto, agora){
  var linhas = acertos.map(function(r){ return comissaoPeloFluxo(c, r, porAcerto[r.id], agora); }), por = {}, sit = {}, tot = {n:0, total:0, recebida:0, confirmada:0, oficial:0, proposta:0, potencial:0, retroativa:0};
  linhas.forEach(function(x){ var g = sit[x.sit] = sit[x.sit] || {n:0, total:0, recebida:0, confirmada:0, oficial:0, proposta:0, potencial:0}; g.n++; ["total","recebida","confirmada","oficial","proposta","potencial"].forEach(function(k){ g[k] = r2(g[k]+x[k]); });
    if(x.sit==="cancelado" || x.sit==="anterior") return;
    var p = por[x.rep||"Sem representante"] = por[x.rep||"Sem representante"] || {rep:x.rep||"Sem representante", n:0, total:0, recebida:0, confirmada:0, oficial:0, proposta:0, potencial:0, retroativa:0};
    [p, tot].forEach(function(o){ o.n++; ["total","recebida","confirmada","oficial","proposta","potencial"].forEach(function(k){ o[k] = r2(o[k]+x[k]); }); if(x.sit==="retroativa") o.retroativa = r2(o.retroativa+x.proposta); }); });
  return {linhas:linhas, situacoes:sit, porRep:Object.keys(por).map(function(k){ return por[k]; }).sort(function(a, b){ return b.total-a.total; }), total:tot};
}
