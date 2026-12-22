// Sorelly Admin · montagem — domain/saldo-externa.js
// SALDO CREDOR DA PRODUÇÃO EXTERNA (Marcus, 08/12/2026: "uma única origem financeira, sem contabilizar o crédito duas vezes").
// A origem é UMA: pr.saldoExterna[nome] (Produção). Positivo = pagamos a mais (desconta da próxima semana na Produção).
// O Pix pago a mais numa negociação da Produção externa entra lá pela operação oficial saldo_somar (prReduz), UMA vez por origem:
// 22/12/2026 (Lucas): Negociações não lê mais este saldo. De dezembro/2026 em diante a sobra sai da próxima parcela no próprio Financeiro (ajustarExcessos, domain/pf.js).
// pr.saldoOrigens[id] guarda o que já entrou. Repetir não soma de novo. Negociações só LÊ o saldo (creditoDaProducao).
import { prReduz } from "@/apps/montagem/domain/producao";

var sa = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); };
var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
// mesma regra do Direcionar (01/12/2026): nome igual, ou o mesmo primeiro nome e um nome cabe dentro do outro (Graziella = Graziella de Antoni)
function mesmaPessoa(a, b){
  var x = sa(a).split(/\s+/), y = sa(b).split(/\s+/), dentro = function(p, q){ return p.every(function(t){ return q.indexOf(t)>=0; }); };
  return sa(a)===sa(b) || (!!x[0] && x[0]===y[0] && (dentro(x, y) || dentro(y, x)));
}
// nome usado na Produção para a pessoa do fornecedor (chave de pr.saldoExterna); sem par, o próprio nome
function nomeNaProducao(pr, nome){
  var ks = Object.keys((pr && pr.saldoExterna) || {}).concat(((pr && pr.funcionarias) || []).map(function(f){ return f && (f.nome || f); }));
  return ks.filter(function(k){ return typeof k==="string" && mesmaPessoa(k, nome); })[0] || nome;
}
// saldo da pessoa na Produção (a única origem). Positivo = crédito a descontar.
function creditoDaProducao(pr, nome){
  var se = (pr && pr.saldoExterna) || {};
  return r2(Object.keys(se).filter(function(k){ return mesmaPessoa(k, nome); }).reduce(function(t, k){ return t+(Number(se[k])||0); }, 0));
}
function saldoJaAplicado(pr, id){ return !!(pr && pr.saldoOrigens && pr.saldoOrigens[id]); }
// itens: [{id, func, valor, motivo, por, em}] → {pr, feitos:[id]}. Idempotente por id.
function aplicarSaldosPr(pr, itens){
  var cur = pr || {}, feitos = [];
  (itens || []).forEach(function(it){
    if(!it || !it.id || saldoJaAplicado(cur, it.id) || !(Math.abs(Number(it.valor)||0)>=0.01)) return;
    var func = nomeNaProducao(cur, it.func);
    var r = prReduz({pr:cur}, {op:"saldo_somar", admin:true, func:func, valor:r2(it.valor), motivo:String(it.motivo||"")+" ["+it.id+"]", por:it.por || "—", agora:it.em});
    if(!r.patch || !r.patch.pr) return;
    cur = r.patch.pr; cur.saldoOrigens = Object.assign({}, cur.saldoOrigens || {}); cur.saldoOrigens[it.id] = {func:func, valor:r2(it.valor), em:it.em || "", por:it.por || "—"};
    feitos.push(it.id);
  });
  return {pr:cur, feitos:feitos};
}

export { aplicarSaldosPr, creditoDaProducao, mesmaPessoa, nomeNaProducao, saldoJaAplicado };
