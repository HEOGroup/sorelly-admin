// Sorelly Admin · montagem — domain/producao-ciclo.js (30/11/2026)
// CICLO MENSAL DA PRODUÇÃO EXTERNA (regra permanente do Marcus, 30/11/2026), sem configurar mês a mês:
//   entrega do dia 22 do mês anterior ao dia 21 do mês do ciclo · vencimento no dia 29 do mês do ciclo
//   (mês sem dia 29 = último dia do mês) · vencimento em sábado, domingo ou feriado ANTECIPA para o dia útil anterior.
// 20/12/2026 (Marcus, DECISÃO FINAL): vencimento permanente = DIA 29 (antes 30). Sem etapa de conferência ou liberação da Produção: o lançamento da entrega já gera o direito de receber (o valor fica disponível na hora, sem esperar o fechamento).
// 20/12/2026 (Marcus, REGRA VIGENTE; SUBSTITUI o corte do dia 20): o ciclo FECHA NO DIA 21, inclusive. Primeiro ciclo ajustado = 01/12/2026 a 21/12/2026; os seguintes vão do dia 22 ao dia 21. O pagamento continua até o dia 29.
//   O identificador do ciclo não muda de formato ("AAAA-MM" = mês do fechamento). Só a entrega do dia 21 muda de ciclo: antes abria o mês seguinte, agora fecha o mês corrente.
//   Os campos confereDe/confereAte ficam só por compatibilidade histórica e NÃO condicionam nada.
// Exceção de dezembro/2026: o ciclo começa em 01/12 (o que foi entregue até 30/11 segue o ciclo antigo e paga em 08/12/2026).
// Vale a DATA DA ENTREGA da peça, nunca a data de envio ou de lançamento. Sem importar nada além dos feriados: dá para testar direto (scripts/testar-ciclo-producao.mjs).
import { feriadosDe } from "./feriados";

var p2 = function(n){ return String(n).padStart(2, "0"); };
var utcDe = function(dia){ var a = String(dia).split("-").map(Number); return Date.UTC(a[0], a[1]-1, a[2]); };
var iso = function(ms){ var d = new Date(ms); return d.getUTCFullYear()+"-"+p2(d.getUTCMonth()+1)+"-"+p2(d.getUTCDate()); };
var somaD = function(dia, n){ return iso(utcDe(dia)+n*86400000); };

/** Primeira entrega que entra no ciclo mensal novo. Até 30/11/2026 vale o ciclo antigo (terça a segunda, pago na quinta). */
var CICLO_MENSAL_DESDE = "2026-12-01";
/** Pagamentos de ciclo antigo que o Marcus adiou (30/11/2026: "transferir os pagamentos pendentes de 03/12 para 08/12"). */
var PAGAMENTO_ADIADO = {"2026-12-03":"2026-12-08"};

function ultimoDiaDoMesDe(ano, mes){ return new Date(Date.UTC(ano, mes, 0)).getUTCDate(); }
/** Dia útil ANTERIOR (ou o próprio dia, se já for útil): pula sábado, domingo e feriado. */
function diaUtilAnterior(dia){ for(var g = 0; g<14; g++){ var dow = new Date(utcDe(dia)).getUTCDay(); if(dow!==0 && dow!==6 && !feriadosDe(dia.slice(0, 4))[dia]) return dia; dia = somaD(dia, -1); } return dia; }
/** Último dia do ciclo (inclusive) da Produção Casa (Marcus, 20/12/2026; antes dia 20). O ciclo seguinte começa no dia depois dele. */
var DIA_FECHAMENTO_CASA = 21;
/** Dia do vencimento permanente da Produção Casa (Marcus, 20/12/2026). */
var DIA_VENCIMENTO_CASA = 29;
/** Data de pagamento do ciclo que fecha em ano/mes: dia 29 (ou o último dia do mês, quando não existe dia 29), antecipada para o dia útil anterior. */
function pagamentoDoCiclo(ano, mes){ return diaUtilAnterior(ano+"-"+p2(mes)+"-"+p2(Math.min(DIA_VENCIMENTO_CASA, ultimoDiaDoMesDe(ano, mes)))); }
/** Ciclo mensal que contém a entrega `dia` (YYYY-MM-DD), ou null se for anterior a 01/12/2026. → {de, ate, confereDe, confereAte, paga, mes} */
function cicloMensal(dia){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(dia||"")) || dia<CICLO_MENSAL_DESDE) return null;
  var ano = Number(dia.slice(0, 4)), mes = Number(dia.slice(5, 7)), d = Number(dia.slice(8, 10));
  if(d>DIA_FECHAMENTO_CASA){ mes += 1; if(mes>12){ mes = 1; ano += 1; } }   // do dia 22 em diante já é o ciclo do mês seguinte (o dia 21 ainda fecha o mês)
  var ant = mes===1 ? {a:ano-1, m:12} : {a:ano, m:mes-1};
  var de = ant.a+"-"+p2(ant.m)+"-"+p2(DIA_FECHAMENTO_CASA+1); if(de<CICLO_MENSAL_DESDE) de = CICLO_MENSAL_DESDE;   // primeiro ciclo: 01/12/2026 a 21/12/2026
  return {de:de, ate:ano+"-"+p2(mes)+"-"+p2(DIA_FECHAMENTO_CASA), confereDe:ano+"-"+p2(mes)+"-"+p2(DIA_FECHAMENTO_CASA+1), confereAte:ano+"-"+p2(mes)+"-"+p2(DIA_FECHAMENTO_CASA+5), paga:pagamentoDoCiclo(ano, mes), mes:ano+"-"+p2(mes)};
}
/** Data de pagamento já com o adiamento de 30/11/2026 (03/12 → 08/12). */
function pagamentoFinal(data){ return PAGAMENTO_ADIADO[data] || data; }

export { DIA_FECHAMENTO_CASA, DIA_VENCIMENTO_CASA, CICLO_MENSAL_DESDE, PAGAMENTO_ADIADO, ultimoDiaDoMesDe, diaUtilAnterior, pagamentoDoCiclo, cicloMensal, pagamentoFinal };
