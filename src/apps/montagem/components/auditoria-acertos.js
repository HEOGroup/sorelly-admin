// Sorelly Admin · montagem — components/auditoria-acertos.js
// AUDITORIA DOS ACERTOS (05/12/2026, pedido do Marcus): visão administrativa, SÓ LEITURA, para entrar no Consolidado das representantes.
// Peça independente: recebe os dados prontos e não grava nada. As contas são de domain/auditoria-acertos.js (que usa o mesmo motor dos acertos: comissoes.js e credito-acerto.js).
// Uso: e(AuditoriaAcertos,{acertos:s.acertosConsignado, dividas:s.inad.dividas, pedidos:<pedidos do Direcionar>, comis:s.comis})
//   pedidos e comis são opcionais: sem pedidos a causa da dívida fica "sem cobrança"; sem comis a visão Comissões fica vazia.
// Visual: receita da planilha cheia (docs/design/PADRAO-VISUAL.md): bloco, barra em forma de tabela, TabelaPlanilha fina com filtro em cada coluna.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { brl } from "@/apps/montagem/components/padrao-fin";
import { BarraTabela, CLS_FINA_ESPACO, CampoMini, CelulaBarra, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { auditarAcertos } from "@/apps/montagem/domain/auditoria-acertos";
import { formatarDia } from "@/apps/montagem/domain/inadimplencia";
import { e, useMemo, useState } from "@/shared/react";

var R$ = function(v){ return brl(v||0); };
var DIA = function(v){ return formatarDia(v); };
var SIM = function(v){ return v ? "Sim" : "Não"; };
var ruim = function(c){ return function(l){ return l[c]>0.004 ? "text-red-400" : ""; }; };
var bom = function(c){ return function(l){ return l[c]>0.004 ? "text-emerald-400" : ""; }; };
var MOTIVO = {marcado:"Marcado como teste", nome:"Nome de teste", piloto:"Piloto antes do lançamento"};

// cada visão: título, lista do resultado, colunas e as colunas que somam no rodapé
var VISOES = [
  {k:"repetidos", t:"Acertos repetidos", cols:[{k:"data", t:"Data", fmt:DIA}, {k:"hora", t:"Hora"}, {k:"rev", t:"Revendedora"}, {k:"por", t:"Quem fez"}, {k:"atendimento", t:"Atendimento"}, {k:"ordemTxt", t:"Registro"},
    {k:"venda", t:"Venda", fmt:R$}, {k:"devido", t:"Devido", fmt:R$}, {k:"pago", t:"Pago", fmt:R$}, {k:"falta", t:"Falta", fmt:R$, cor:ruim("falta")}, {k:"diferenca", t:"Diferença de brinde", fmt:R$}, {k:"igualTxt", t:"Igual ao primeiro", cor:function(l){ return l.igualAoPrimeiro ? "" : "text-red-400 font-semibold"; }}],
    soma:["venda", "devido", "pago", "falta"]},
  {k:"aMais", t:"Pagamento a mais", cols:[{k:"data", t:"Data", fmt:DIA}, {k:"base", t:"Origem"}, {k:"rep", t:"Representante"}, {k:"rev", t:"Revendedora"}, {k:"formas", t:"Forma"}, {k:"devido", t:"Devido", fmt:R$}, {k:"pago", t:"Pago", fmt:R$},
    {k:"sobra", t:"Pago a mais", fmt:R$}, {k:"confirmado", t:"Confirmado", fmt:R$, cor:bom("confirmado")}, {k:"aguardando", t:"Aguardando", fmt:R$}, {k:"usado", t:"Usado", fmt:R$}, {k:"saldo", t:"Crédito", fmt:R$, cor:bom("saldo")}],
    soma:["sobra", "confirmado", "aguardando", "usado", "saldo"]},
  {k:"dividas", t:"Dívidas", cols:[{k:"data", t:"Data", fmt:DIA}, {k:"rev", t:"Revendedora"}, {k:"base", t:"Origem"}, {k:"rep", t:"Representante"}, {k:"valor", t:"Dívida", fmt:R$, cor:ruim("valor")}, {k:"diferenca", t:"Diferença de brinde", fmt:R$},
    {k:"saldoAcerto", t:"Saldo do acerto", fmt:R$}, {k:"causaTxt", t:"Causa"}, {k:"suspeitaTxt", t:"Suspeita", cor:function(l){ return l.suspeita ? "text-red-400 font-semibold" : ""; }}, {k:"situacao", t:"Situação"}],
    soma:["valor"]},
  {k:"brindes", t:"Brindes", cols:[{k:"data", t:"Data", fmt:DIA}, {k:"rep", t:"Representante"}, {k:"rev", t:"Revendedora"}, {k:"direito", t:"Direito", fmt:R$}, {k:"usado", t:"Usado", fmt:R$}, {k:"diferenca", t:"Diferença", fmt:R$},
    {k:"isencao", t:"Isenção", fmt:R$}, {k:"direitoEfetivo", t:"Direito efetivo", fmt:R$}, {k:"aPagar", t:"A pagar", fmt:R$}, {k:"semCobrar", t:"Sem cobrança", fmt:R$, cor:ruim("semCobrar")}, {k:"perdoadoTxt", t:"Perdoado"}],
    soma:["isencao", "aPagar", "semCobrar"]},
  {k:"saldos", t:"Saldos", cols:[{k:"data", t:"Data", fmt:DIA}, {k:"rep", t:"Representante"}, {k:"rev", t:"Revendedora"}, {k:"saldoJoias", t:"Saldo de joias", fmt:R$}, {k:"saldoAcerto", t:"Saldo do acerto", fmt:R$, cor:ruim("saldoAcerto")},
    {k:"saldoFinanceiro", t:"Saldo financeiro", fmt:R$}],
    soma:["saldoJoias", "saldoAcerto", "saldoFinanceiro"]},
  {k:"comissoes", t:"Comissões", cols:[{k:"data", t:"Pagamento", fmt:DIA}, {k:"rep", t:"Representante"}, {k:"atendimentos", t:"Atendimentos"}, {k:"esperado", t:"Esperado", fmt:R$}, {k:"liberado", t:"Liberado", fmt:R$, cor:bom("liberado")},
    {k:"pendente", t:"Pendente", fmt:R$}, {k:"combustivel", t:"Combustível", fmt:R$}, {k:"pagoRegistrado", t:"Pago", fmt:R$}, {k:"diferenca", t:"Diferença", fmt:R$, cor:function(l){ return Math.abs(l.diferenca)>0.01 ? "text-red-400" : ""; }},
    {k:"semOkFinanceiro", t:"Sem confirmação do financeiro"}, {k:"semConferencia", t:"Sem conferência"}, {k:"semPromissoria", t:"Sem promissória"}],
    soma:["esperado", "liberado", "pendente", "combustivel", "pagoRegistrado"]},
  {k:"semMarca", t:"Assinatura", cols:[{k:"data", t:"Data", fmt:DIA}, {k:"base", t:"Origem"}, {k:"rep", t:"Representante"}, {k:"por", t:"Quem fez"}, {k:"rev", t:"Revendedora"}], soma:[]},
  {k:"testes", t:"Testes", cols:[{k:"data", t:"Data", fmt:DIA}, {k:"base", t:"Origem"}, {k:"rep", t:"Representante"}, {k:"rev", t:"Revendedora"}, {k:"motivoTxt", t:"Motivo"}, {k:"venda", t:"Venda", fmt:R$}, {k:"acerto", t:"Acerto", fmt:R$}],
    soma:["venda", "acerto"]}];

// textos prontos para a tabela (o filtro da coluna usa o texto)
function linhasDaVisao(res, k){
  return (res[k]||[]).map(function(x, i){ var l = Object.assign({}, x, {linhaId:k+"_"+(x.id||"")+"_"+i});
    if(k==="repetidos"){ l.ordemTxt = x.ordem+" de "+x.de; l.igualTxt = x.primeiro ? "Primeiro" : SIM(x.igualAoPrimeiro); }
    if(k==="dividas") l.suspeitaTxt = SIM(x.suspeita);
    if(k==="brindes") l.perdoadoTxt = SIM(x.perdoado);
    if(k==="testes") l.motivoTxt = MOTIVO[x.motivo] || x.motivo || "";
    return l; });
}
function contagem(res, k){ return (res[k]||[]).length; }

function AuditoriaAcertos(p){
  var st = useState(p.visao || "repetidos"), visao = st[0], setVisao = st[1];
  var res = useMemo(function(){ return auditarAcertos({acertos:p.acertos, dividas:p.dividas, pedidos:p.pedidos, comis:p.comis, ctx:p.ctx, agora:p.agora}); }, [p.acertos, p.dividas, p.pedidos, p.comis, p.ctx, p.agora]);
  var v = VISOES.find(function(x){ return x.k===visao; }) || VISOES[0];
  var linhas = useMemo(function(){ return linhasDaVisao(res, v.k); }, [res, v.k]);
  var rodape = function(ls){ return v.cols.map(function(c, i){ return i===0 ? "Total" : v.soma.indexOf(c.k)>=0 ? R$(ls.reduce(function(t, l){ return t+(l[c.k]||0); }, 0)) : i===1 ? ls.length : ""; }); };
  return e(BlocoPainel,{titulo:"Auditoria dos acertos", compacto:true},
    e(BarraTabela,null,
      e(CelulaBarra,{rotulo:"Visão"}, e(CampoMini,{valor:v.k, rotulo:"Visão da auditoria", aoMudar:setVisao, ops:VISOES.map(function(x){ return [x.k, x.t+" ("+contagem(res, x.k)+")"]; })}))),
    e("div",{ref:refCheia(), className:CLS_FINA_ESPACO},
      e(TabelaPlanilha,{key:v.k, fina:true, cols:v.cols, linhas:linhas, chave:"linhaId", grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, limite:2000, totalRodape:rodape, vazio:"Nada para conferir."})));
}

export { AuditoriaAcertos, VISOES, linhasDaVisao };
