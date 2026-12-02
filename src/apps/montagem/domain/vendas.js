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


// MÉDIA DO KIT NA FICHA DA REVENDEDORA (02/12/2026, regra definitiva do Marcus). Base = ACERTOS (vendas fechadas, com data, sem brinde, o mesmo dia junto), NUNCA agrupados por mês.
// acertos = [{d, v}] do mais novo para o mais antigo (a lista que a rota já entrega); vendaApp = venda no app agora; cfg.minVendaApp = R$ 500,00.
// 4 ou mais acertos = média dos últimos 4; 3, 2 ou 1 = média dos que existem (nunca preenche com zero); nenhum = regra de kit novo (cfg.kitInicial).
// Venda do app >= mínimo entra como o ciclo mais recente, no máximo 4 registros no total; abaixo do mínimo só aparece. O valor sugerido sai da tabela de kit de sempre (sugerido).
function calculoMediaKit(acertos, vendaApp, cfg){
  var minimo = (cfg && cfg.minVendaApp) || 500, lista = (acertos || []).filter(function(x){ return x && typeof x.v==="number" && x.v>0; }).slice(0, 4);
  var temApp = typeof vendaApp==="number" && isFinite(vendaApp), appConta = temApp && vendaApp>=minimo && lista.length>0;
  var usadosAc = lista.slice(0, appConta ? 3 : 4);
  var valores = (appConta ? [vendaApp] : []).concat(usadosAc.map(function(x){ return x.v; }));
  var media = valores.length ? valores.reduce(function(t, x){ return t+x; }, 0)/valores.length : null;
  return {
    acertos:lista.map(function(x, i){ return {d:x.d, v:x.v, usado:i<usadosAc.length}; }),   // do mais novo para o mais antigo; a tela inverte
    app:{valor:temApp ? vendaApp : null, usado:appConta},
    media:media, n:valores.length, novo:lista.length===0,
    sugerido:lista.length===0 ? (cfg ? cfg.kitInicial : null) : sugerido(valores, cfg)
  };
}

export { comissaoRev, media3, sugerido, FAIXA_VENDA, vendasPara, calculoMediaKit };
