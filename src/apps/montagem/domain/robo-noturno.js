// Sorelly Admin · montagem — domain/robo-noturno.js
// ROBÔ NOTURNO DO DIRECIONAR (Marcus, 05/12/2026): o Financeiro não direciona mais na mão o que as regras automáticas já resolvem.
// Peça PURA (sem banco, sem relógio): decide quais pedidos entram, chama o MESMO caminho do botão "Aplicar regras" (reducer, op auto_pendentes: maquininha única e Link CNPJ 59)
// e devolve o que mudou e o histórico. Quem lê e grava no banco é src/server/robo-noturno.js. Nenhuma regra nova de negócio mora aqui.
// Barreiras: só Pix/cartão de representante ainda na FILA; nunca mexe em pedido direcionado, pago, cancelado ou mexido há pouco; acima do limite do Direcionar (R$ 3.000) fica manual;
// saldo das contas que não é do dia fica de fora (o pedido que precisa de saldo fica na fila); possível duplicado fica na fila.
import { LIMITE_ALTO_PADRAO, dpPlanoMaqUnica, duplicadosNaFila, vivos } from "@/apps/montagem/domain/direcionar-pix";
import { planoPixRep } from "@/apps/montagem/domain/contas-automaticas";
import { dataReferencia } from "@/apps/montagem/domain/saldos-contas";

var ROBO0 = {ligada:false, inicio:20, fim:6, parado:10};   // hora em Brasília; "parado" = minutos que o pedido precisa estar sem mexida
var r2 = function(n){ return Math.round(n*100)/100; };
var hora0 = function(v, pad){ var n = Math.floor(Number(v)); return n>=0 && n<=23 ? n : pad; };

// configuração gravada em dp.auto.noite (módulo dpc); valor ruim volta ao padrão
function roboCfg(dp){
  var n = (dp && dp.auto && dp.auto.noite) || {};
  var par = Math.floor(Number(n.parado)); par = par>=0 && par<=240 ? par : ROBO0.parado;
  return {ligada:n.ligada===true, inicio:hora0(n.inicio, ROBO0.inicio), fim:hora0(n.fim, ROBO0.fim), parado:par};
}
// janela que atravessa a meia-noite (20 às 6): vale de 20h até 5h59. Início igual ao fim = janela de 24 horas
function horaNaJanela(cfg, hora){
  if(cfg.inicio===cfg.fim) return true;
  return cfg.inicio<cfg.fim ? hora>=cfg.inicio && hora<cfg.fim : hora>=cfg.inicio || hora<cfg.fim;
}
// dia "do robô": de madrugada ainda vale o dia que fechou (o saldo das contas é lançado durante o dia anterior)
function diaDoRobo(agoraMs, cfg){
  var d = new Date(agoraMs - (cfg.fim+3)*3600000);   // 3 = Brasília (UTC-3, sem horário de verão desde 2019); o servidor roda em UTC
  return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2, "0")+"-"+String(d.getUTCDate()).padStart(2, "0");
}
// última mexida no pedido (chegada, troca de forma, histórico, confirmação)
function ultimaMexida(p){
  var t = Math.max(p.recebidoEm||0, p.formaMudouEm||0, p.confirmadoEm||0);
  (p.historico||[]).forEach(function(h){ if(h && h.ts>t) t = h.ts; });
  return t;
}
// motivo para NÃO entrar na rodada ("" = pode entrar)
function motivoPular(p, ctx){
  if(vivos(p.recebimentos).length) return "Já tem pagamento recebido";
  if(ctx.dups[p.id]) return "Possível duplicado de pedido já direcionado";
  if((p.valor||0)>ctx.limite) return "Acima de R$ "+ctx.limite.toLocaleString("pt-BR", {minimumFractionDigits:2})+": o Financeiro liga";
  var t = ultimaMexida(p); if(t && ctx.agora-t<ctx.cfg.parado*60000) return "Mexido há menos de "+ctx.cfg.parado+" minutos";
  return "";
}
var nomeDestino = function(s, id){ var d = ((s.cp && s.cp.destinos) || []).find(function(x){ return x.id===id; }); return d ? d.nome : ""; };
// motivo de um pedido ter ficado na fila (o primeiro motivo que alguma regra der)
function motivoDaFila(s, id, hojeIso, agoraMs){
  var a = dpPlanoMaqUnica(s, id); if(!a.ok && a.motivo) return a.motivo;
  var b = planoPixRep(s, id, hojeIso, agoraMs || Date.now()); if(!b.ok && b.motivo) return b.motivo;
  return "Nenhuma regra automática se aplica";
}
// compara o estado antes e depois: ids dos pedidos (dp.pix) e dos lançamentos (lancFin) que mudaram, e chaves de primeiro nível que mudaram fora desses dois
var IGNORA = {dp:1, lancFin:1, aviso:1, toast:1, avisoTs:1};
function diferencas(antes, depois){
  var mapa = function(l){ var m = {}; (l||[]).forEach(function(x){ if(x && x.id!==undefined) m[x.id] = JSON.stringify(x); }); return m; };
  var dif = function(a, b){ var out = []; Object.keys(b).forEach(function(k){ if(a[k]!==b[k]) out.push(k); }); return out; };
  var pix = dif(mapa(antes.dp && antes.dp.pix), mapa(depois.dp && depois.dp.pix)), lf = dif(mapa(antes.lancFin), mapa(depois.lancFin));
  var outros = []; Object.keys(depois).forEach(function(k){ if(IGNORA[k]) return; if(antes[k]!==depois[k] && JSON.stringify(antes[k])!==JSON.stringify(depois[k])) outros.push(k); });
  return {pix:pix, lf:lf, outros:outros};
}
// RODADA. s = estado montado do servidor; ctx = {agora, reducer, por}. Devolve {s, itens, fila, pulados, saldoOk, saldoRef, dia, dif}
function rodarRobo(s, ctx){
  var dp = s.dp || {pix:[]}, cfg = ctx.cfg || roboCfg(dp), agora = ctx.agora, v2 = !!ctx.v2, dia = v2 ? ctx.hojeIso : diaDoRobo(agora, cfg);   // v2 = Contas Automáticas 2.0: sem limite de valor, sem espera de mexida, último saldo informado e data de São Paulo (quem decide tudo é ca2Plano)
  var dups = {}; duplicadosNaFila(dp).forEach(function(x){ dups[x.id] = 1; });
  var limite = Number(dp.limiteAlto)>0 ? Number(dp.limiteAlto) : LIMITE_ALTO_PADRAO, cx = {dups:dups, limite:limite, agora:agora, cfg:cfg};
  var elegiveis = [], pulados = [];
  (dp.pix||[]).forEach(function(p){
    if(p.status!=="fila" || p.origem!=="rep" || p.demo || /(simula[cç][aã]o)/i.test(String(p.revendedora||"")+" "+String(p.quem||""))) return;   // pedido de demonstração ou de simulação nunca entra
    var m = v2 ? "" : motivoPular(p, cx);
    if(m) pulados.push({id:p.id, kitId:p.kitId||"", pid:p.pid||"", rep:p.repOrigem||"", rev:p.revendedora||"", valor:p.valor, motivo:m}); else elegiveis.push(p.id); });
  // saldo das contas só vale se for do dia do robô; sem isso a regra do Link (que escolhe a conta pelo saldo) deixa o pedido na fila
  var sc = s.saldosContas, ref = sc ? dataReferencia(sc, dia) : null, saldoOk = !!ref && (v2 || ref===dia);
  var sRod = Object.assign({}, s, {saldosContas:saldoOk ? sc : null}, v2 ? {ca2Hoje:dia, ca2Agora:agora} : null);
  var s2 = elegiveis.length ? ctx.reducer(sRod, {type:"DP", op:"auto_pendentes", ids:elegiveis, por:ctx.por || "Automático"}) : sRod;
  var depoisPix = ((s2.dp && s2.dp.pix) || []), itens = [], fila = [];
  elegiveis.forEach(function(id){
    var p = depoisPix.find(function(x){ return x.id===id; }), a = (dp.pix||[]).find(function(x){ return x.id===id; });
    if(p && p.status==="direcionado" && a.status==="fila"){
      var av = p.autoDirecionamento || {}, dv = (p.divisoes||[]);
      var m = String(p.autoRegra||"").match(/CNPJ\s*(34|46|59|67)/i);
      itens.push({id:p.id, kitId:p.kitId||"", pid:p.pid||"", rep:p.repOrigem||"", rev:p.revendedora||"", forma:p.forma||"pix", valor:p.valor, regra:p.autoRegra||"", cnpj:av.cnpj || (m ? m[1] : ""), conta:av.conta || (dv[0] && dv[0].conta) || "",
        saldo:av.saldo!==undefined ? av.saldo : null, tipo:av.tipo || "", motivo:av.motivo || "", reservas:av.reservas || [], destino:dv.map(function(d){ return nomeDestino(s, d.destinoId); }).filter(Boolean).join(" + "), valorDirecionado:r2(dv.reduce(function(t, d){ return t+(d.valor||0); }, 0)), resultado:"direcionado"});
    } else fila.push({id:id, kitId:a.kitId||"", pid:a.pid||"", rep:a.repOrigem||"", rev:a.revendedora||"", valor:a.valor, motivo:motivoDaFila(sRod, id, dia, agora)}); });
  return {s:s2, itens:itens, fila:fila, pulados:pulados, saldoOk:saldoOk, saldoRef:ref||"", dia:dia, dif:diferencas(sRod, s2)};
}
export { ROBO0, roboCfg, horaNaJanela, diaDoRobo, ultimaMexida, motivoPular, diferencas, rodarRobo };
