// VALOR NA CONFERÊNCIA DE PAGAMENTOS (Lucas, 23/12/2026, Office Graf: resumo R$ 790,40 e linha R$ 750,40).
// A linha mostrava o valor LIDO na foto pela IA no lugar do valor lançado; o resumo e o total somam o lançado. Os dois números nunca fechavam.
// Agora a linha mostra sempre o valor lançado (o mesmo do resumo) e a diferença vira AVISO na Situação ("revisar"). Substitui a troca do número (08/12/2026).
// Peça pura: só lê e devolve avisos {tipo:"valor", txt}. Não muda valor, situação nem comprovante.
import { parteDoLancamento } from "@/apps/montagem/domain/comprovantes-rep";

var cent = function(v){ return Math.round((Number(v)||0)*100); };
var rs = function(c){ return "R$ "+(c/100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
var nomeArq = function(u){ var m = String(u||"").match(/(ar_[a-z0-9]+\.[a-z0-9]+)/i); return m ? m[1] : ""; };
// arquivo do lançamento: link do servidor ou anexo guardado direto na Conferência
function arqDoLanc(l){ return nomeArq(l && l.arqData) || (/^an_/.test((l && l.arqKey) || "") ? l.arqKey : ""); }
// linha do acerto e a parte que este lançamento paga
function parteNoAcerto(l, lancFin){
  var f = l && l.lf; if(!f || !(lancFin||[]).length) return null;
  if(f.repId){ var x = lancFin.find(function(z){ return z && z.id===f.repId; }), li = x && (x.linhas||[]).find(function(z){ return z && z.pid===f.pid; }); return li ? parteDoLancamento(l, li) : null; }
  if(!f.internoId) return null;
  var xi = lancFin.find(function(z){ return z && z.internoId===f.internoId; }), q = xi && (xi.linhas||[])[f.li];
  return (q && (q.partes||[])[f.k]) || null;
}
// outros comprovantes do MESMO pagamento (ex.: Pix de R$ 768,00 e outro de R$ 0,80)
function outrasFotos(l, lancFin){
  var p = parteNoAcerto(l, lancFin), a = arqDoLanc(l); if(!p || nomeArq(p.comprovante && p.comprovante.url)!==a) return [];
  return (p.extras||[]).map(function(x){ return nomeArq(x && x.url); }).filter(function(u, i, v){ return u && u!==a && v.indexOf(u)===i; });
}
function arquivosDoLanc(l, lancFin){ var a = arqDoLanc(l); return (a ? [a] : []).concat(outrasFotos(l, lancFin)); }
var ehPrestador = function(pf, l){ var f = ((pf && pf.fornecedores)||[]).find(function(x){ return x.id===l.fornId; }); return !f || f.tipo==="prestador" || /^Prestador/.test(f.cat||""); };

// valor lançado × valor lido no comprovante (só fornecedor). leituraDe(arquivo) = leitura guardada, ou null
function avisoDoComprovante(pf, l, lancFin, leituraDe){
  if(!l || l.auto || l.retirado || ehPrestador(pf, l)) return null;
  var lidoDe = function(a){ var r = a ? leituraDe(a) : null; return r && r.legivel!==false && typeof r.valor==="number" ? cent(r.valor) : null; };
  var arq = arqDoLanc(l), lido = lidoDe(arq); if(lido===null) return null;
  // um comprovante pode pagar mais de um lançamento: compara com a SOMA dos lançamentos do mesmo arquivo
  var irmaos = (pf.lancamentos||[]).filter(function(x){ return x && !x.retirado && !x.auto && arqDoLanc(x)===arq; }), soma = irmaos.reduce(function(t, x){ return t+cent(x.valor); }, 0);
  var bate = function(v){ return Math.abs(v-soma)<=1; }; if(bate(lido)) return null;
  // pagamento dividido com o mesmo arquivo em dois Pix (22/12/2026, acerto 1294): o comprovante é do Pix que tem o valor dele
  if(l.lf && l.lf.pid && irmaos.length>1 && irmaos.every(function(x){ return x.lf && x.lf.pid===l.lf.pid; }) && irmaos.filter(function(x){ return Math.abs(cent(x.valor)-lido)<=1; }).length===1) return null;
  // mais de um comprovante no mesmo pagamento: vale a soma. Se algum ainda não foi lido, não dá para afirmar a diferença
  var outras = outrasFotos(l, lancFin).map(lidoDe); if(outras.some(function(v){ return v===null; })) return null;
  var total = lido+outras.reduce(function(t, v){ return t+v; }, 0); if(bate(total)) return null;
  return {tipo:"valor", txt:"Valor lido no comprovante "+rs(total)+", lançado "+rs(soma)+(irmaos.length>1 ? " (soma de "+irmaos.length+" lançamentos)" : "")+", diferença "+rs(Math.abs(total-soma))};
}
// valor lançado × valor da parte no acerto. O já conferido fica de fora: ali o Financeiro já decidiu o valor
function avisoDoAcerto(pf, l, lancFin){
  if(!l || l.auto || l.retirado || l.conferido || !l.lf) return null;
  var p = parteNoAcerto(l, lancFin); if(!p) return null;
  var soma = (pf.lancamentos||[]).reduce(function(t, x){ return t+(x && x.lf && !x.retirado && !x.auto && parteNoAcerto(x, lancFin)===p ? cent(x.valor) : 0); }, 0);   // pagamento dividido entre vencimentos: vale a soma
  return Math.abs(soma-cent(p.valor))<=1 ? null : {tipo:"valor", txt:"Valor no acerto "+rs(cent(p.valor))+", lançado "+rs(soma)};
}
function avisosDeValor(pf, l, lancFin, leituraDe){ return [avisoDoComprovante(pf, l, lancFin, leituraDe), avisoDoAcerto(pf, l, lancFin)].filter(Boolean); }

export { arqDoLanc, arquivosDoLanc, avisosDeValor };
