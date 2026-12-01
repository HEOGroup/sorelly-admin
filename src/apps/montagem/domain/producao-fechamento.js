// Sorelly Admin · montagem — domain/producao-fechamento.js
// FECHAMENTO DA PRODUÇÃO POR PESSOA (Marcus, 28/11/2026): abrir um mês, escolher uma pessoa e ver QUAL trabalho ela fez, QUEM conferiu, QUANTO ela tem a receber,
// COMO o sistema chegou ao valor e o QUE já foi pago. Só LÊ o estado s.pr: não grava nada e usa as MESMAS regras de domain/producao.js (nenhum número novo).
// Três frentes, cada uma com a sua regra:
//   Externa  : R$ por peça APROVADA (precoPecaCasa); lote = nota de devolução (ND), conferida por quem recebeu (resp); pago por dia (pr.diasPagos).
//   Serenity : bônus POR DIA (faixas de 300/350/400 peças; supervisora 100 a menos; dia com menos de 100 peças não conta); lote = pessoa + dia; pago por mês (pr.pagos).
//   Sorelly  : só anota peças, NÃO paga produção (salário e demais verbas ficam na folha do RH).
// Conferência de lote sem nota: pr.conferidos[chave] = {por, em}, gravada pelas ações lote_conferir e lote_reabrir (domain/producao.js).
import { CASA_PECA_DESDE, DIA_MINIMO, ROTULO_UNIDADE, dataPagBonus, eCasa, formatarDia, hojeSP, nomeMes, precoPecaCasa, premiacaoDoMes, valorDiaCasa } from "./producao";

var r2 = function(n){ return Math.round((n||0)*100)/100; };
var num = function(v){ var n = Number(typeof v==="string" ? v.replace(",", ".") : v); return isFinite(n) ? n : 0; };
var trim = function(v){ return String(v==null ? "" : v).trim(); };
var mesmo = function(a, b){ return trim(a).toLowerCase()===trim(b).toLowerCase(); };
var p2 = function(n){ return String(n).padStart(2, "0"); };

/** Chave da conferência de um lote SEM nota. Externa: "ext|pessoa|dia". Serenity e Sorelly: "int|pessoa|UNIDADE|dia". */
function chaveLote(tipo, func, dia, unidade){ return tipo==="externa" ? "ext|"+trim(func)+"|"+dia : "int|"+trim(func)+"|"+(unidade || "SERENITY")+"|"+dia; }

function notaDe(pr, numero){ return numero ? (pr.notas||[]).filter(function(n){ return n.tipo==="devolucao" && n.numero===numero; })[0] || null : null; }

// ---------- frente EXTERNA ----------
function frenteExterna(pr, func, ym, hoje){
  var m = ym, linhas = [], porDia = {}, dp = pr.diasPagos || {}, conf = pr.conferidos || {};
  Object.keys(pr.lancamentos||{}).sort().forEach(function(d){
    if(d.slice(0, 7)!==m) return;
    (pr.lancamentos[d]||[]).forEach(function(l){ if(eCasa(l) && mesmo(l.func, func) && num(l.qtd)>0){ (porDia[d] = porDia[d] || []).push(l); } });
  });
  var vistos = {};   // notas que já entraram (para listar depois as que só devolveram SEM produzir)
  Object.keys(porDia).forEach(function(d){
    var ls = porDia[d];
    if(d<CASA_PECA_DESDE){   // antes de 16/11/2026 a casa era paga por DIA, não por peça
      var q0 = ls.reduce(function(t, l){ return t+num(l.qtd); }, 0);
      linhas.push({dia:d, codigo:"Diária", lote:"", entregue:q0, aprovada:q0, unitario:null, valor:valorDiaCasa(pr, func, d), conferiu:"", motivo:"Diária por dia trabalhado (regra até 15/11/2026)", pago:!!dp[func+"|"+d]});
      return;
    }
    ls.forEach(function(l){
      var nt = notaDe(pr, l.nota), it = nt && (nt.itens||[]).filter(function(i){ return i.codigo===l.codigo; })[0], aprov = num(l.qtd), pu = precoPecaCasa(func, d);
      if(nt) vistos[nt.numero+"|"+l.codigo] = 1;
      var entregue = it ? num(it.produzidas)+num(it.semProduzir)+num(it.defeito) : aprov, cf = conf[chaveLote("externa", func, d)];
      var motivo = it ? "Nota "+nt.numero+": "+num(it.produzidas)+" prontas"+(num(it.defeito) ? " + "+num(it.defeito)+" com defeito (pagas)" : "")+(num(it.semProduzir) ? " · "+num(it.semProduzir)+" voltaram sem produzir (não pagam)" : "") : "Lançada direto na grade, sem nota de devolução";
      linhas.push({dia:d, codigo:l.codigo, lote:nt ? nt.numero : "", entregue:entregue, aprovada:aprov, unitario:pu, valor:r2(aprov*pu), conferiu:nt ? trim(nt.resp) : (cf ? cf.por : ""), conferidoEm:nt ? nt.em : (cf ? cf.em : ""), motivo:motivo, pago:!!dp[func+"|"+d]});
    });
  });
  // notas do mês em que a pessoa só devolveu SEM produzir: aparecem no lote, sem valor
  (pr.notas||[]).forEach(function(nt){
    if(nt.tipo!=="devolucao" || !mesmo(nt.func, func) || String(nt.dia).slice(0, 7)!==m) return;
    (nt.itens||[]).forEach(function(it){ if(vistos[nt.numero+"|"+it.codigo] || num(it.produzidas)+num(it.defeito)>0 || num(it.semProduzir)<=0) return;
      linhas.push({dia:nt.dia, codigo:it.codigo, lote:nt.numero, entregue:num(it.semProduzir), aprovada:0, unitario:precoPecaCasa(func, nt.dia), valor:0, conferiu:trim(nt.resp), conferidoEm:nt.em, motivo:"Nota "+nt.numero+": voltou sem produzir (não paga)", pago:false}); });
  });
  linhas.sort(function(a, b){ return a.dia<b.dia ? -1 : a.dia>b.dia ? 1 : a.codigo<b.codigo ? -1 : 1; });
  if(!linhas.length) return null;
  var bruto = r2(linhas.reduce(function(t, l){ return t+l.valor; }, 0)), diasPagos = {}, pago = 0, semConf = 0;
  Object.keys(dp).forEach(function(k){ var p = k.split("|"); if(mesmo(p[0], func) && String(p[1]).slice(0, 7)===m && !diasPagos[p[1]]){ diasPagos[p[1]] = 1; pago += num(dp[k].valor); } });
  linhas.forEach(function(l){ if(!l.conferiu && l.valor>0) semConf += l.valor; });
  var ajustes = [], saldo = num((pr.saldoExterna||{})[Object.keys(pr.saldoExterna||{}).filter(function(n){ return mesmo(n, func); })[0]]);
  if(Math.abs(saldo)>0.004 && m===String(hoje).slice(0, 7)) ajustes.push({motivo:saldo>0 ? "Pago a mais antes: desconta do próximo Pix" : "Faltou pagar antes: soma no próximo Pix", valor:r2(-saldo)});
  var ajuste = r2(ajustes.reduce(function(t, a){ return t+a.valor; }, 0)), devido = r2(Math.max(0, bruto+ajuste));
  var ciclos = {}; linhas.forEach(function(l){ if(l.valor>0 || l.aprovada>0) ciclos[l.dia] = 1; });
  return {tipo:"externa", rotulo:ROTULO_UNIDADE.CASA, regra:"R$ por peça aprovada (pronta ou com defeito). O que volta sem produzir não paga. Ciclo de terça a segunda; Pix de revendedora na quinta.",
    pagaEm:"Toda quinta (ciclo terça a segunda)", unidadeLote:"nota", linhas:linhas, entregue:linhas.reduce(function(t, l){ return t+l.entregue; }, 0), aprovada:linhas.reduce(function(t, l){ return t+l.aprovada; }, 0),
    bruto:bruto, ajustes:ajustes, ajuste:ajuste, devido:devido, pago:r2(pago), saldo:r2(devido-pago), semConferencia:r2(semConf)};
}

// ---------- frentes INTERNAS (Serenity paga, Sorelly não) ----------
function frenteInterna(pr, func, ano, mes, unidade, pm, hoje){
  var m = ano+"-"+p2(mes), por = {}, conf = pr.conferidos || {};
  Object.keys(pr.lancamentos||{}).sort().forEach(function(d){
    if(d.slice(0, 7)!==m) return;
    (pr.lancamentos[d]||[]).forEach(function(l){ if(!eCasa(l) && l.unidade===unidade && mesmo(l.func, func) && num(l.qtd)>0){ var x = por[d] || (por[d] = {pecas:0, codigos:{}}); x.pecas += num(l.qtd); x.codigos[l.codigo] = 1; } });
  });
  var dias = Object.keys(por).sort();
  if(!dias.length) return null;
  var li = unidade==="SERENITY" ? pm.linhas.filter(function(l){ return mesmo(l.nome, func); })[0] : null, paga = unidade==="SERENITY" && !!li;
  var linhas = dias.map(function(d){
    var q = por[d].pecas, b = paga ? ((li.bonusDia||{})[d] || 0) : 0, cf = conf[chaveLote("interna", func, d, unidade)];
    var motivo = !paga ? "Só anota as peças do dia (não paga produção)" : q<DIA_MINIMO ? "Menos de "+DIA_MINIMO+" peças: o dia não conta" : b>0 ? "Bateu a faixa do dia: "+q+" peças = R$ "+String(b).replace(".", ",") : "Abaixo da meta do dia ("+li.meta+" peças)";
    return {dia:d, codigo:Object.keys(por[d].codigos).sort().join(", "), lote:"", entregue:q, aprovada:q, unitario:null, valor:r2(b), conferiu:cf ? cf.por : "", conferidoEm:cf ? cf.em : "", motivo:motivo, pago:false};
  });
  var bruto = paga ? r2(li.calculado) : 0, ajustes = [];
  if(paga && li.ajuste) ajustes.push({motivo:"Ajuste do mês feito pela diretoria (substitui o calculado)"+(li.ajuste.por ? " · "+li.ajuste.por : ""), valor:r2(li.ajuste.valor-li.calculado)});
  var ajuste = r2(ajustes.reduce(function(t, a){ return t+a.valor; }, 0)), devido = paga ? r2(bruto+ajuste) : 0;
  var pg = paga ? (pr.pagos||{})["bonus|"+li.nome+"|"+m] : null, pago = pg ? r2(num(pg.valor)) : 0;
  if(pg) linhas.forEach(function(l){ l.pago = true; });
  var semConf = paga ? r2(linhas.reduce(function(t, l){ return t+(l.conferiu ? 0 : l.valor); }, 0)) : 0;
  return {tipo:paga ? "serenity" : "sorelly", rotulo:ROTULO_UNIDADE[unidade], regra:paga ? "Bônus por dia trabalhado: 300 peças = R$ 15,00 · 350 = R$ 20,00 · 400 ou mais = R$ 25,00 (supervisora: 100 peças a menos). Menos de "+DIA_MINIMO+" peças o dia não conta. Pago em dinheiro no dia 12 do mês seguinte."
    : "Produção da Sorelly só anota as peças. Não paga produção; salário e demais verbas ficam na folha do RH.",
    pagaEm:paga ? formatarDia(dataPagBonus(ano, mes))+" · dinheiro" : "Não paga", unidadeLote:"dia", linhas:linhas, entregue:linhas.reduce(function(t, l){ return t+l.entregue; }, 0), aprovada:linhas.reduce(function(t, l){ return t+l.aprovada; }, 0),
    bruto:bruto, ajustes:ajustes, ajuste:ajuste, devido:devido, pago:pago, saldo:r2(devido-pago), semConferencia:semConf, mesAberto:m>=String(hoje).slice(0, 7)};
}

/**
 * FECHAMENTO DO MÊS: uma entrada por pessoa, com as frentes em que ela trabalhou.
 * Devolve {ano, mes, rotulo, pessoas:[{nome, frentes, devido, pago, saldo, semConferencia}], totais:{devido, pago, saldo}}.
 */
function fechamentoDoMes(pr, ano, mes, hoje){
  hoje = hoje || hojeSP();
  var m = ano+"-"+p2(mes), nomes = {}, ordem = [];
  var junta = function(n){ var k = trim(n).toLowerCase(); if(k && !nomes[k]){ nomes[k] = trim(n); ordem.push(trim(n)); } };
  Object.keys(pr.lancamentos||{}).forEach(function(d){ if(d.slice(0, 7)===m) (pr.lancamentos[d]||[]).forEach(function(l){ if(num(l.qtd)>0) junta(l.func); }); });
  (pr.notas||[]).forEach(function(n){ if(n.tipo==="devolucao" && String(n.dia).slice(0, 7)===m) junta(n.func); });
  var pm = premiacaoDoMes(pr, ano, mes), pessoas = [];
  ordem.sort(function(a, b){ return a<b ? -1 : 1; }).forEach(function(n){
    var frentes = [frenteExterna(pr, n, m, hoje), frenteInterna(pr, n, ano, mes, "SERENITY", pm, hoje), frenteInterna(pr, n, ano, mes, "SORELLY", pm, hoje)].filter(Boolean);
    if(!frentes.length) return;
    var soma = function(k){ return r2(frentes.reduce(function(t, f){ return t+f[k]; }, 0)); };
    pessoas.push({nome:n, frentes:frentes, entregue:soma("entregue"), aprovada:soma("aprovada"), devido:soma("devido"), pago:soma("pago"), saldo:soma("saldo"), semConferencia:soma("semConferencia")});
  });
  var tot = function(k){ return r2(pessoas.reduce(function(t, p){ return t+p[k]; }, 0)); };
  return {ano:ano, mes:mes, rotulo:nomeMes(ano, mes), pessoas:pessoas, totais:{devido:tot("devido"), pago:tot("pago"), saldo:tot("saldo"), semConferencia:tot("semConferencia")}};
}

// ---------- EXEMPLO FICTÍCIO (nomes com "(exemplo)"; não toca no estado real) ----------
var EXEMPLO = {ano:2026, mes:12, hoje:"2026-12-10"};
function prExemplo(){
  var L = function(func, codigo, qtd, unidade, nota){ var l = {func:func, codigo:codigo, qtd:qtd, valor:0, unidade:unidade}; if(nota) l.nota = nota; return l; };
  var DV = "Dávila (exemplo)", CA = "Carla (exemplo)", CR = "Crisbele (exemplo)", MA = "Marta (exemplo)", BR = "Bruna (exemplo)", PA = "Paula (exemplo)", DE = "Deysiane (exemplo)";
  var nd = function(numero, dia, func, itens){ return {id:numero, tipo:"devolucao", numero:numero, dia:dia, func:func, resp:DE, itens:itens, por:DE, em:dia}; };
  var it = function(codigo, produzidas, semProduzir, defeito){ return {codigo:codigo, produzidas:produzidas, semProduzir:semProduzir, defeito:defeito}; };
  var pr = {v:1, seq:10, funcionarias:[], codigos:[], lancamentos:{}, ajustes:[], pagos:{}, diasPagos:{}, envios:{}, controleCasa:{}, movCasa:[], notas:[], saldoExterna:{}, conferidos:{}, historico:[]};
  pr.notas = [
    nd("ND-0001", "2026-12-02", DV, [it("BB1517", 180, 20, 5), it("2B0133", 100, 0, 0)]),
    nd("ND-0002", "2026-12-04", DV, [it("BB1538", 150, 50, 0)]),
    nd("ND-0003", "2026-12-08", DV, [it("BB1517", 120, 0, 0)]),
    nd("ND-0004", "2026-12-03", CR, [it("A200", 100, 0, 0)])];
  pr.lancamentos = {
    "2026-12-01": [L(MA, "AP10", 320, "SERENITY"), L(CR, "AP11", 210, "SERENITY"), L(BR, "AP12", 330, "SERENITY"), L(PA, "A1", 150, "SORELLY")],
    "2026-12-02": [L(MA, "AP10", 360, "SERENITY"), L(CR, "AP11", 260, "SERENITY"), L(BR, "AP12", 305, "SERENITY"), L(PA, "A1", 180, "SORELLY"), L(DV, "BB1517", 185, "CASA", "ND-0001"), L(DV, "2B0133", 100, "CASA", "ND-0001")],
    "2026-12-03": [L(MA, "AP10", 410, "SERENITY"), L(CR, "AP11", 310, "SERENITY"), L(PA, "A1", 160, "SORELLY"), L(CA, "A100", 200, "CASA"), L(CR, "A200", 100, "CASA", "ND-0004")],
    "2026-12-04": [L(MA, "AP10", 280, "SERENITY"), L(DV, "BB1538", 150, "CASA", "ND-0002")],
    "2026-12-05": [L(CA, "A100", 100, "CASA")],
    "2026-12-07": [L(MA, "AP10", 90, "SERENITY")],
    "2026-12-08": [L(DV, "BB1517", 120, "CASA", "ND-0003")]};
  pr.diasPagos = {};
  pr.diasPagos[DV+"|2026-12-02"] = {em:"2026-12-10", por:"Lucas (exemplo)", valor:r2(285*0.45)};
  pr.diasPagos[DV+"|2026-12-04"] = {em:"2026-12-10", por:"Lucas (exemplo)", valor:r2(150*0.45)};
  pr.saldoExterna[CA] = 5;
  pr.conferidos[chaveLote("externa", CA, "2026-12-05")] = {por:DE, em:"2026-12-07"};
  pr.conferidos[chaveLote("interna", MA, "2026-12-01", "SERENITY")] = {por:CR, em:"2026-12-02"};
  pr.conferidos[chaveLote("interna", MA, "2026-12-02", "SERENITY")] = {por:CR, em:"2026-12-03"};
  pr.ajustes = [{id:"a1", func:BR, ano:2026, mes:12, valor:50, por:"Marcus (exemplo)", em:"2026-12-09"}];
  return pr;
}

export { EXEMPLO, chaveLote, fechamentoDoMes, notaDe, prExemplo };
