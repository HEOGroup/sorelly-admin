// Sorelly Admin · montagem — pages/pf/Revisao.js
// FINANCEIRO › NEGOCIAÇÕES › aba Revisão (29/12/2026): uma tabela só com o que as travas de duplicidade seguraram ou marcaram
// (Pix possivelmente em dobro, Pix ligado a lançamento manual, passadas da maquininha para revisar, retiradas, com adquirente presumida ou com aviso).
// As linhas e as ações vêm de domain/revisao-financeira.js; o comprovante vem da busca central (é do pagamento, nunca de outro fornecedor).
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { CLS_FINA_ESPACO } from "@/apps/montagem/components/planilha-cheia";
import { comprovanteBotao } from "@/apps/montagem/components/comprovante-botao";
import { comprovantesDe } from "@/apps/montagem/domain/comprovantes-pagamento";
import { linhasRevisao } from "@/apps/montagem/domain/revisao-financeira";
import { brl, dbr, op, usePf } from "@/apps/montagem/pages/pf/ui";
import { MONO } from "@/apps/montagem/ui/input";
import { e } from "@/shared/react";

var BTN_ACAO = "inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md bg-muted/50 px-2 text-[11px] font-semibold hover:bg-white/15";
var COR_SIT = function(l){ return l.situacao==="Aberta" ? "text-warning" : "text-success"; };

// p = {s, pf, edita, agir(acao)}: sem estado próprio (o teste desenha esta peça com dados inventados)
function RevisaoTabela(p){
  var linhas = linhasRevisao(p.pf).map(function(l){ return Object.assign({}, l, {dataTxt:dbr(l.data), fornecedor:l.fornecedor || "—", lanc:l.lanc || "—", origem:l.origem || "—", motivo:l.motivo || "—"}); });
  var cols = [
    {k:"tipo", t:"Tipo"}, {k:"situacao", t:"Situação", cor:COR_SIT}, {k:"origem", t:"Origem"}, {k:"dataTxt", t:"Data"}, {k:"fornecedor", t:"Fornecedor"},
    {k:"valor", t:"Valor", render:function(v){ return e("span",{className:MONO}, brl(v)); }},
    {k:"motivo", t:"Motivo"}, {k:"efeito", t:"Efeito no saldo"}, {k:"lanc", t:"Lançamento original"},
    {k:"comp", t:"Comprovante", semFiltro:true, render:function(v, l){ return l.comp ? comprovanteBotao(comprovantesDe(p.s, l.comp.tipo, l.comp.reg), {valor:l.valor}) : "—"; }},
    {k:"acoes", t:"Ação", semFiltro:true, render:function(v, l){ if(!p.edita || !l.acoes.length) return "—";
      return e("span",{className:"inline-flex items-center justify-center gap-1"}, l.acoes.map(function(a){ return e("button",{key:a.op, type:"button", className:BTN_ACAO, onClick:function(ev){ ev.stopPropagation(); p.agir(a); }}, a.rot); })); }}];
  return e("div",{className:CLS_FINA_ESPACO}, e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, centro:true, cols:cols, linhas:linhas, chave:"id", vazio:"Nada para revisar."}));
}

function Revisao(){
  var c = usePf();
  if(!c.pf || !c.pf.fornecedores) return e("p",{className:"p-6"}, "Carregando…");
  return e(RevisaoTabela,{s:c.s, pf:c.pf, edita:c.edita, agir:function(a){ op(c, a.op, a.args); }});
}

export { Revisao, RevisaoTabela };
