// Sorelly Admin · montagem — pages/pf/PagamentosMes.js
// NEGOCIAÇÕES › PAGAMENTOS POR MÊS (Lucas, 17/12/2026): em todo fornecedor, um resumo do que foi pago em cada mês e, ao clicar no mês,
// a relação dos pedidos que entraram em cada data de pagamento e os Pix que pagaram. Conta igual ao resto da tela (janelas, pixVale, maquininha).
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { hojeIso, mesLabel, pagamentosPorMes } from "@/apps/montagem/domain/pf";
import { e, useState } from "@/shared/react";
import { COMPACTA } from "./Lancamentos";
import { brl, dbr } from "./ui";

var TP = {escura:true, grade:true, semMao:true, centro:true, semContagem:true, semLimpar:true};
var r2 = function(v){ return Math.round(v*100)/100; };
var brlOu = function(v){ return v>0.005 ? brl(v) : "—"; };
var verde = function(){ return "text-success"; };
var Bloco = function(t, dir, filho, aoTitulo, fechado){ return e(BlocoPainel,{titulo:t, dir:dir, aoTitulo:aoTitulo, fechado:fechado, compacto:true, cls:COMPACTA+" [&>div:first-child]:!py-1"}, filho); };

function PagamentosMes(p){
  var pf = p.pf, fid = p.fId;
  var sm = useState(null), mesAb = sm[0], setMesAb = sm[1];
  var sa = useState(true), aberto = sa[0], setAberto = sa[1];
  // o pago de cada data não passa do que vencia nela (igual a Meses e dezenas); o que passou fica em "A mais"
  var meses = pagamentosPorMes(pf, fid).map(function(m){
    var pagoC = 0, aMais = 0;
    m.janelas.forEach(function(j){ pagoC += Math.min(j.total, j.pago); aMais += Math.max(0, j.pago-j.total); });
    return Object.assign({}, m, {id:m.mes, nome:mesLabel(m.mes+"-01"), datas:m.janelas.map(function(j){ return dbr(j.limite); }).join(" · "), pagoC:r2(pagoC), aMais:r2(aMais), faltaC:r2(Math.max(0, m.total-pagoC))});
  });
  if(!meses.length) return null;
  var mesHoje = hojeIso().slice(0, 7);
  var cm = [{k:"nome", t:"Mês"}, {k:"datas", t:"Datas de pagamento"}, {k:"nPedidos", t:"Pedidos"}, {k:"total", t:"A pagar", fmt:brl},
    {k:"pagoC", t:"Pago", fmt:brlOu, cor:verde}, {k:"faltaC", t:"Falta", fmt:brlOu, cor:function(l){ return l.faltaC>0.005 ? (l.mes<mesHoje ? "text-destructive" : "text-warning") : ""; }},
    {k:"aMais", t:"A mais", fmt:brlOu}, {k:"nPix", t:"Pix"}, {k:"mq", t:"Maquininha", fmt:brlOu}];
  var sT = function(k){ return meses.reduce(function(t, x){ return t+(x[k] || 0); }, 0); };
  var tabMeses = e(TabelaPlanilha, Object.assign({}, TP, {cols:cm, linhas:meses, chave:"id", aoClicar:function(l){ setMesAb(mesAb===l.id ? null : l.id); },
    linhaCls:function(l){ return l.id===mesAb ? "!bg-[#26385c]" : ""; }, vazio:"",
    totalRodape:function(){ return ["Total", "", "", brl(sT("total")), brl(sT("pagoC")), brlOu(sT("faltaC")), brlOu(sT("aMais")), String(sT("nPix")), brlOu(sT("mq"))]; }}));

  var M = mesAb ? meses.find(function(x){ return x.id===mesAb; }) : null, detalhe = null;
  if(M){
    // pedidos de cada data de pagamento: uma linha por parcela, na ordem da data e do vencimento
    var linhasP = [], linhasX = [];
    M.janelas.forEach(function(j){
      j.itens.slice().sort(function(a, b){ return a.p.venc.localeCompare(b.p.venc) || a.pd.id-b.pd.id; }).forEach(function(it){
        var num = String(it.pd.numero || "").trim();
        linhasP.push({id:j.chave+"#"+it.pd.id+"#"+it.idx, pag:j.limite, ped:"#"+it.pd.id+(num && num!=="---" ? " · "+num : ""), data:it.pd.data, parc:(it.idx+1)+"/"+it.pd.parcelas.length, venc:it.p.venc, valor:it.p.valor, sit:it.p.status==="Pago" ? "Paga" : "Em aberto"});
      });
      j.pix.forEach(function(l){ linhasX.push({id:"x"+l.id, pag:j.limite, data:l.data, quem:l.revendedora || "—", conta:l.conta || "—", valor:l.valor}); });
      if(j.mq>0.005) linhasX.push({id:"mq"+j.chave, pag:j.limite, data:j.limite, quem:"Desconto da maquininha", conta:"Maquininha", valor:j.mq});
    });
    linhasX.sort(function(a, b){ return a.pag.localeCompare(b.pag) || a.data.localeCompare(b.data); });
    var sP = function(ls, k){ return ls.reduce(function(t, x){ return t+x[k]; }, 0); };
    var tabPed = e(TabelaPlanilha, Object.assign({}, TP, {chave:"id", linhas:linhasP, vazio:"Sem pedidos neste mês.",
      cols:[{k:"pag", t:"Data de pagamento", fmt:dbr}, {k:"ped", t:"Pedido"}, {k:"data", t:"Data do pedido", fmt:dbr}, {k:"parc", t:"Parcela"}, {k:"venc", t:"Vencimento", fmt:dbr}, {k:"valor", t:"Valor", fmt:brl}, {k:"sit", t:"Situação", cor:function(l){ return l.sit==="Paga" ? "text-success" : "text-warning"; }}],
      totalRodape:function(){ return ["Total", "", "", "", "", brl(sP(linhasP, "valor")), ""]; }}));
    var tabPix = e(TabelaPlanilha, Object.assign({}, TP, {chave:"id", linhas:linhasX, vazio:"Nenhum pagamento neste mês.",
      cols:[{k:"pag", t:"Data de pagamento", fmt:dbr}, {k:"data", t:"Data do Pix", fmt:dbr}, {k:"quem", t:"Revendedora"}, {k:"conta", t:"Conta"}, {k:"valor", t:"Valor", fmt:brl, cor:verde}],
      totalRodape:function(){ return ["Total", "", "", "", brl(sP(linhasX, "valor"))]; }}));
    detalhe = e("div",{className:"flex flex-col gap-0 border-t-2 border-white"},
      Bloco("Pedidos pagos em "+M.nome, linhasP.length+" parcelas", tabPed),
      Bloco("Pagamentos de "+M.nome, linhasX.length+" lançamentos", tabPix));
  }
  return e("div",{className:"flex flex-col gap-0"},
    Bloco((aberto ? "▾ " : "▸ ")+"Pagamentos por mês"+(p.nome ? " · "+p.nome : ""), String(meses.length), aberto ? tabMeses : null, function(){ setAberto(!aberto); }, !aberto),
    aberto ? detalhe : null);
}
export { PagamentosMes };
