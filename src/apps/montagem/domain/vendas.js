// Sorelly Admin · montagem e bipagem — domain/vendas.js
// Extraído de sorelly_admin_montagem_bipagem.html sem alterar o corpo das funções.
import { tabelaAtual } from "@/apps/montagem/domain/config";

function comissaoRev(v, c){ return (c.comissoesRev||[]).slice().sort(function(a,b){return b.min-a.min;}).find(function(x){return v>=x.min;}) || null; }
function media3(v){ if(!v || !v.length) return null; return v.reduce(function(t,x){return t+x;},0)/v.length; }
function sugerido(vendas, c){
  var m = media3(vendas); if(m===null) return c.kitInicial;
  var f = tabelaAtual(c).slice().sort(function(a,b){return b.min-a.min;}).find(function(x){return m>=x.min;});
  return f ? f.kit : c.kitInicial;
}
var FAIXA_VENDA = {20000:[5000,6400],17000:[4000,4900],15000:[2500,3900],12000:[1600,2450],
  10000:[1000,1550],8000:[700,980],6000:[400,680],5000:[180,390]};
function vendasPara(alvo, n, s){
  var f = FAIXA_VENDA[alvo] || FAIXA_VENDA[8000], out = [];
  for(var i=0;i<n;i++){ var r = ((s*37 + i*53) % 100)/100; out.push(Math.round((f[0]+(f[1]-f[0])*r)/10)*10); }
  return out;
}


// MÉDIA DO KIT NA FICHA DA REVENDEDORA (02/12/2026, Marcus). vm = vendido líquido por mês calendário da DevMaster {"2026-11": valor}; vendaApp = venda no app agora (mês atual/ciclo); mes = "AAAA-MM" de hoje.
// Regra: venda do app >= cfg.minVendaApp (R$ 500,00) = o mês atual e os 3 anteriores; abaixo disso o mês atual fica FORA e valem os 4 anteriores. A venda atual aparece sempre.
// Mês atual vem só do app e meses anteriores só da DevMaster (nunca os dois para o mesmo mês: sem duplicar). Mês sem informação não entra e não é inventado; sem nenhum mês, não há média nem sugestão (insuficiente).
// O valor sugerido usa a tabela de kit de sempre (sugerido). Não troca o valor automático que o sistema já grava no kit.
function mesAnterior(mes, n){ var a = +String(mes).slice(0, 4), m = +String(mes).slice(5, 7) - n; while(m<1){ m += 12; a--; } return a+"-"+String(m).padStart(2, "0"); }
function calculoMediaKit(vm, vendaApp, cfg, mes){
  vm = vm || {}; var minimo = (cfg && cfg.minVendaApp) || 500;
  var temApp = typeof vendaApp==="number" && isFinite(vendaApp), contaAtual = temApp && vendaApp>=minimo;
  var linhas = [{mes:mes, tipo:"atual", valor:temApp ? vendaApp : null, usado:contaAtual}];
  for(var i=1;i<=4;i++){ var m = mesAnterior(mes, i), v = typeof vm[m]==="number" ? vm[m] : null; linhas.push({mes:m, tipo:"anterior", valor:v, usado:i<=(contaAtual ? 3 : 4)}); }
  var usados = linhas.filter(function(x){ return x.usado && x.valor!==null; }).map(function(x){ return x.valor; });
  var media = usados.length ? usados.reduce(function(t, x){ return t+x; }, 0)/usados.length : null;
  var previstos = contaAtual ? 4 : 4;
  return {linhas:linhas, media:media, sugerido:media===null ? null : sugerido(usados, cfg), n:usados.length, previstos:previstos, regra:contaAtual ? "atual+3" : "4anteriores", insuficiente:usados.length<previstos};
}

export { comissaoRev, media3, sugerido, FAIXA_VENDA, vendasPara, calculoMediaKit, mesAnterior };
