// Sorelly Admin · montagem — domain/reserva-fornecedor.js
// CONSULTA DE RESERVA DE UM PIX PARA FORNECEDOR OU PRESTADOR (Marcus, 20/12/2026). Peça PURA: só lê, não grava, sem tela e sem banco.
// Serve a quem precisa perguntar "este valor cabe?" sem refazer a conta do saldo: a resposta usa a MESMA conta da tela e da trava do servidor
// (domain/posicao-estado.js). Quem GRAVA continua sendo o módulo pag, com a trava dentro da transação (src/server/trava-saldo-fornecedor.js).
//   est     = {pf, cp, dp:[pedidos do Direcionar], lancFin:[...], meios:[...], contas:[...], versao?}   (versao = versão do módulo pag lida junto)
//   entrada = {acertoId, pedidoId, parteId, obrigacaoId, fornecedor (id do destino), origem, eventoId, versaoEsperada, valorCentavos, autorizado}
//   saída   = {ok, versao, vinculos:[{lancId, valorCentavos, conferido, chave}], reserva:{...Centavos}, etapaPermitida, motivo}
// Dinheiro em CENTAVOS inteiros na entrada e na saída. Estado incompleto NUNCA vira saldo zero: devolve ok:false com motivo "estado_incompleto".
// Reenvio do mesmo pedido com o mesmo valor não soma de novo: só o que SOBE em relação ao que já está gravado no pedido consome disponível.
import { disponivelDoDestino } from "@/apps/montagem/domain/posicao-estado";

var VIVO = {direcionado:1, agendamento:1}, TIPOS = {FORNECEDOR:1, PRESTADOR:1};
var cent = function(n){ return Math.round((Number(n) || 0)*100); };
var inteiro = function(n){ return typeof n === "number" && isFinite(n) && Math.round(n) === n; };

// lançamentos do pf ligados a esta parte do pedido (origemPix "pedido#k" ou "pedido#k~n"), sem os retirados
function vinculosDaParte(pf, pedidoId, k){
  var o = pedidoId+"#"+k;
  return ((pf && pf.lancamentos) || []).filter(function(l){ return l && !l.retirado && l.origemPix && String(l.origemPix).split("~")[0] === o; })
    .map(function(l){ return {lancId:l.id, valorCentavos:cent(l.valor), conferido:!!(l.conferido || l.auto), chave:l.chave || ""}; });
}
// índice da divisão: parteId pode ser o índice gravado (0, 1, ...) ou "pedido#k"; sem ele, a primeira divisão Pix do pedido para o destino
function indiceDaParte(p, parteId, destinoId){
  var m = /#(\d+)$/.exec(String(parteId == null ? "" : parteId)), k = m ? Number(m[1]) : (parteId !== "" && parteId != null && !isNaN(Number(parteId)) ? Number(parteId) : -1), divs = (p && p.divisoes) || [];
  if(k >= 0 && k < divs.length && divs[k] && divs[k].destinoId === destinoId) return k;
  for(var i = 0; i < divs.length; i++) if(divs[i] && divs[i].destinoId === destinoId && String(divs[i].via || p.forma || "pix") === "pix") return i;
  return -1;
}

export function validarReservaFornecedor(est, entrada, opc){
  var en = entrada || {}, versao = est && est.versao != null ? est.versao : null;
  var falha = function(motivo, extra){ return Object.assign({ok:false, versao:versao, vinculos:[], reserva:null, etapaPermitida:0, motivo:motivo}, extra || {}); };
  if(!est || !est.pf || !Array.isArray(est.pf.lancamentos) || !Array.isArray(est.pf.fornecedores) || !est.cp || !Array.isArray(est.cp.destinos) || !Array.isArray(est.dp)) return falha("estado_incompleto");
  if(!inteiro(en.valorCentavos) || en.valorCentavos <= 0) return falha("valor");
  if(en.versaoEsperada != null && versao != null && String(en.versaoEsperada) !== String(versao)) return falha("versao");
  var destinoId = en.fornecedor, dest = est.cp.destinos.filter(function(d){ return d && d.id === destinoId; })[0];
  if(!dest) return falha("destino_desconhecido");
  var p = est.dp.filter(function(x){ return x && x.id === en.pedidoId; })[0] || null, k = p ? indiceDaParte(p, en.parteId, destinoId) : -1;
  var vinc = p && k >= 0 ? vinculosDaParte(est.pf, p.id, k) : [];
  var ja = p && VIVO[p.status] && !p.exemplo && !p.demo && !p.fechadoPorSaldo && k >= 0 ? cent(p.divisoes[k].valor) : 0;
  // etapa que o livro do Financeiro permite para esta parte: 3 só com todos os lançamentos ligados conferidos e com o mesmo valor; senão Conferência
  var somaV = vinc.reduce(function(t, v){ return t+v.valorCentavos; }, 0), diverge = vinc.length > 0 && ja > 0 && Math.abs(somaV-ja) > 0;
  var etapa = vinc.length && !diverge && vinc.every(function(v){ return v.conferido; }) ? 3 : 2;
  if(!TIPOS[dest.tipo]) return {ok:true, versao:versao, vinculos:vinc, reserva:null, etapaPermitida:etapa, motivo:"fora_da_regra"};   // representante, família, empresa: esta trava não se aplica
  var pos = ((opc && opc.disponivelDe) || disponivelDoDestino)(est, destinoId);   // disponivelDe: só os testes trocam a leitura
  if(pos.naoCarregado) return falha("estado_incompleto");
  if(pos.semPosicao) return {ok:true, versao:versao, vinculos:vinc, reserva:null, etapaPermitida:etapa, motivo:"sem_negociacao_aberta"};
  // a parte que já virou lançamento não é mais "reserva sem vínculo": o valor dela já está na posição (Direcionado, Conferência ou Confirmado)
  var disp = cent(pos.disponivel), aumento = Math.max(0, en.valorCentavos-ja), excesso = Math.max(0, aumento-disp);
  var reserva = {disponivelCentavos:disp, saldoCentavos:cent(pos.saldo), semVinculoCentavos:cent(pos.semVinculo), jaReservadoCentavos:ja, aumentoCentavos:aumento, maxCentavos:ja+disp, excessoCentavos:excesso};
  if(diverge) return {ok:excesso === 0 || !!en.autorizado, versao:versao, vinculos:vinc, reserva:reserva, etapaPermitida:2, motivo:"divergencia_valor"};
  if(excesso > 0 && !en.autorizado) return {ok:false, versao:versao, vinculos:vinc, reserva:reserva, etapaPermitida:etapa, motivo:"acima_do_disponivel"};
  return {ok:true, versao:versao, vinculos:vinc, reserva:reserva, etapaPermitida:etapa, motivo:excesso > 0 ? "autorizado_acima_do_disponivel" : "ok"};
}
