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
// 02/12/2026 (Marcus: "o cálculo automático do valor do kit deve seguir a mesma regra da ficha"): a MESMA função serve à ficha, ao valor automático (reducer KIT_COND_NUMS)
// e à tela Montar. info (opcional) = {appAcerto, appEm, histCompleto}:
//   - VENDA DO APP JÁ FECHADA: o app mostra a venda desde o último acerto. Se a data do acerto do ciclo do app (appAcerto) for igual ou anterior ao último acerto fechado,
//     ou se a última venda do app (appEm) for anterior a ele, essa venda já está dentro de um acerto: só aparece ("ja-fechado"), nunca entra duas vezes.
//   - HISTÓRICO INCOMPLETO (histCompleto === false): a base de acertos não cobre a janela de 12 meses. Menos de 4 acertos então não prova "poucos acertos" nem "kit novo".
function calculoMediaKit(acertos, vendaApp, cfg, info){
  info = info || {};
  var minimo = (cfg && cfg.minVendaApp) || 500, lista = (acertos || []).filter(function(x){ return x && typeof x.v==="number" && x.v>0; }).slice(0, 4);
  var ultimo = lista.length ? String(lista[0].d || "").slice(0, 10) : "";
  var temApp = typeof vendaApp==="number" && isFinite(vendaApp);
  var jaFechado = temApp && !!ultimo && ((info.appAcerto && String(info.appAcerto).slice(0, 10) <= ultimo) || (!info.appAcerto && info.appEm && String(info.appEm).slice(0, 10) < ultimo));
  var appConta = temApp && vendaApp>=minimo && lista.length>0 && !jaFechado;
  var usadosAc = lista.slice(0, appConta ? 3 : 4);
  var valores = (appConta ? [vendaApp] : []).concat(usadosAc.map(function(x){ return x.v; }));
  var media = valores.length ? valores.reduce(function(t, x){ return t+x; }, 0)/valores.length : null;
  var incompleto = info.histCompleto===false && lista.length<4;
  return {
    acertos:lista.map(function(x, i){ return {d:x.d, v:x.v, usado:i<usadosAc.length}; }),   // do mais novo para o mais antigo; a tela inverte
    app:{valor:temApp ? vendaApp : null, usado:appConta, motivo:!temApp || appConta ? null : jaFechado ? "ja-fechado" : vendaApp<minimo ? "abaixo" : "sem-acertos"},
    valores:valores,   // o que entrou na média, do mais novo para o mais antigo (vai para kit.vendas: "Usar sugerido" e "Confirmar valores" dão o mesmo valor da ficha)
    media:media, n:valores.length, novo:lista.length===0 && !incompleto, histIncompleto:incompleto,
    sugerido:lista.length===0 ? (incompleto ? null : cfg ? cfg.kitInicial : null) : sugerido(valores, cfg)
  };
}

// VENDA INFORMADA PELA REPRESENTANTE (03/12/2026, Marcus): a venda que a revendedora avisou por WhatsApp. Fica no kit (k.vendaRep = {valor, por, em}), ligada à revendedora (k.codRev) e ao ciclo do kit.
// No MESMO ciclo vale só a MAIOR entre a venda do app e a informada, nunca a soma. A escolhida entra na média como "a venda do app" de calculoMediaKit, então continuam valendo: os 4 acertos, o mínimo de R$ 500,00
// e o bloqueio da venda que já está dentro de um acerto fechado. Venda informada NÃO é pagamento recebido nem venda confirmada pelo financeiro: só alimenta a média.
//   - app já fechado (já está no último acerto) não concorre;
//   - informada registrada ANTES da data do último acerto é de ciclo velho: não concorre ("ja-fechado");
//   - a informada que vence não usa a data do app para se declarar "já fechada".
// Devolve o mesmo objeto de calculoMediaKit + considerada: {valor, origem: "app"|"informada"|"igual"|null, app, informada, informadaMotivo}.
function calculoMediaKitComInformada(acertos, vendaApp, informada, cfg, info){
  var base = calculoMediaKit(acertos, vendaApp, cfg, info);
  var ultimo = base.acertos.length ? String(base.acertos[0].d || "").slice(0, 10) : "";
  var vi = informada && typeof informada.valor==="number" && isFinite(informada.valor) && informada.valor>0 ? informada.valor : null;
  // 07/12/2026: o reducer grava vendaRep.em como NÚMERO (Date.now()); comparado como texto ("1765…" < "2026-…") toda informada saía "já fechada" e nunca entrava na média. Agora vira dia "AAAA-MM-DD".
  var diaEm = function(v){ if(typeof v==="number" && isFinite(v)){ var d0 = new Date(v); return d0.getFullYear()+"-"+String(d0.getMonth()+1).padStart(2, "0")+"-"+String(d0.getDate()).padStart(2, "0"); } return String(v || "").slice(0, 10); };
  var viMotivo = vi===null ? null : (ultimo && informada.em && diaEm(informada.em) < ultimo) ? "ja-fechado" : null;
  var viOk = vi!==null && !viMotivo;
  var appOk = base.app.valor!==null && base.app.valor>0 && base.app.motivo!=="ja-fechado";   // venda zero não "vence": sem fonte positiva, ninguém é considerada
  var origem = null, valor = null;
  if(viOk && appOk){ valor = Math.max(vi, base.app.valor); origem = vi===base.app.valor ? "igual" : vi>base.app.valor ? "informada" : "app"; }
  else if(viOk){ valor = vi; origem = "informada"; }
  else if(appOk){ valor = base.app.valor; origem = "app"; }
  var calc = base;
  if(viOk && origem!=="app") calc = calculoMediaKit(acertos, valor, cfg, Object.assign({}, info, {appAcerto:null, appEm:null}));   // a informada vence: o ciclo é o dela, não o do app
  calc.considerada = {valor:valor, origem:origem, app:base.app.valor, informada:vi, informadaMotivo:viMotivo, appMotivo:base.app.motivo};
  return calc;
}

// ELEGIBILIDADE PRELIMINAR PARA RENOVAR O KIT (07/12/2026, diretoria). Entrada = o resultado de calculoMediaKitComInformada (a MESMA conta da Listagem e do valor automático).
// Mínimo de referência = cfg.minVendaApp (R$ 500,00, o mesmo da venda considerada). Renova quando a VENDA CONSIDERADA (maior entre app e informada, nunca a soma)
// OU a MÉDIA chega ao mínimo: venda atual boa vale com média fraca, e média boa vale com venda atual fraca. Valor do kit = calc.sugerido (tabela de kit de sempre).
// Exemplos aprovados: 400/300/200 + atual 700 = renova · 3.000/2.000/1.500/1.000 + atual 100 = renova · 300/400/500/200 + atual 200 = não renova.
// É só a PRELIMINAR (libera pedir a montagem). A autorização DEFINITIVA da entrega sai do acerto (pagamento e vendas mínimas: kitNovoLiberado em acerto-derivado.js).
function elegibilidadeKit(calc, cfg){
  var minimo = (cfg && cfg.minVendaApp) || 500;
  if(!calc) return {estado:"sem-dados", pode:null, porVenda:false, porMedia:false, minimo:minimo, valorKit:null};
  if(calc.novo) return {estado:"novo", pode:true, porVenda:false, porMedia:false, minimo:minimo, valorKit:calc.sugerido};
  var cons = calc.considerada ? calc.considerada.valor : null;
  var porVenda = typeof cons==="number" && cons>=minimo, porMedia = typeof calc.media==="number" && calc.media>=minimo, pode = porVenda || porMedia;
  return {estado:pode ? "pode" : "nao", pode:pode, porVenda:porVenda, porMedia:porMedia, minimo:minimo, incompleto:!!calc.histIncompleto, valorKit:pode ? calc.sugerido : null};
}

export { comissaoRev, media3, sugerido, FAIXA_VENDA, vendasPara, calculoMediaKit, calculoMediaKitComInformada, elegibilidadeKit };
