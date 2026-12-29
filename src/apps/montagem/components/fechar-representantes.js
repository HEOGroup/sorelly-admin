// Sorelly Admin · montagem — components/fechar-representantes.js
// FECHAR PAGAMENTO DAS REPRESENTANTES (29/12/2026, Marcus): uma tabela só, uma linha por representante, comparando o Admin com os títulos da DevMaster (que é quem paga).
// Clicar abre os atendimentos dela. Só leitura: aqui nada é pago nem gerado. A conta vem de domain/comissao-devmaster.js e do motor de domain/comissoes.js.
import { e, useEffect, useMemo, useState } from "@/shared/react";
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { SIT_DM, compararRemessa, totalComparado } from "@/apps/montagem/domain/comissao-devmaster";
import { fmtDataBR, grupoDaRep, remessaPorData } from "@/apps/montagem/domain/comissoes";
import { nomePropio } from "@/apps/montagem/lib/nome-conta";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { BKC as BK } from "@/apps/montagem/lib/format";

var AMARELO = "text-[#FBBF24]", VERMELHO = "text-[#F87171]", VERDE = "text-success";
var din = function(v){ return v ? (v<0 ? "- " : "")+BK(Math.abs(v)) : "—"; };
// {dados, carregando, erro, reler}: a leitura da DevMaster da data escolhida
export function useComissoesDm(data){
  var st = useState({}), m = st[0], setM = st[1], ns = useState(0), n = ns[0], setN = ns[1];
  useEffect(function(){ var vivo = true; if(!data || !apiAtiva()) return;
    setM(function(a){ return a.data===data ? Object.assign({}, a, {carregando:true, erro:""}) : {data:data, carregando:true}; });
    chamar("GET", "/consolidado/comissoes-dm?data="+data+(n ? "&novo=1" : "")).then(function(r){ if(vivo) setM(r && r.titulos ? {data:data, dados:r} : {data:data, erro:"A DevMaster não respondeu"}); }, function(){ if(vivo) setM({data:data, erro:"A DevMaster não respondeu"}); });
    return function(){ vivo = false; }; }, [data, n]);
  var ok = m.data===data;
  return {dados:ok ? m.dados||null : null, carregando:!ok || !!m.carregando, erro:ok ? m.erro||"" : "", reler:function(){ setN(n+1); }};
}
// p = {s, d, c, itens, data, hoje, dm (useComissoesDm), tabela, clsTitulo}
export function FecharRepresentantes(p){
  var ss = useState(""), sel = ss[0], setSel = ss[1], dm = p.dm.dados;
  var x = useMemo(function(){ if(!dm) return null; var ontem = new Date(Date.parse(p.hoje+"T12:00:00Z")-86400000).toISOString().slice(0, 10);
    return compararRemessa({c:p.c, s:p.s, itens:p.itens, dm:dm, data:p.data, hoje:p.hoje, proximaDe:function(r){ return remessaPorData(p.c, grupoDaRep(p.c, r), ontem); }}); }, [dm, p.c, p.s, p.itens, p.data, p.hoje]);
  if(!x) return p.tabela({cols:[{k:"a", t:"Representante"}], linhas:[], vazio:p.dm.erro || "Consultando a DevMaster"});
  var linhas = x.reps.map(function(R){ return Object.assign({}, R, {id:R.rep, nome:nomePropio(R.rep), pend:x.paga ? 0 : R.linhas.filter(function(l){ return l.motivo; }).length}); }), aberta = linhas.find(function(l){ return l.id===sel; });
  var cols = [{k:"nome", t:"Representante"}, {k:"acertos", t:"Acertos"}, {k:"kits", t:"Kits"}, {k:"repos", t:"Reposição"}, {k:"recebido", t:"Recebido", fmt:din}, {k:"calc", t:"Comissão", fmt:din}, {k:"retida", t:"Retida", fmt:din, cor:function(l){ return l.retida>0.009 ? AMARELO : ""; }},
    {k:"direto", t:"Pix direto", fmt:din}, {k:"titulo", t:"DevMaster", fmt:din}, {k:"dif", t:"Diferença", fmt:din, cor:function(l){ return Math.abs(l.dif)>1 ? AMARELO : ""; }}, {k:"fora", t:"Sem título", fmt:din, cor:function(l){ return l.fora>0.009 ? AMARELO : ""; }}, {k:"saldo", t:"Saldo devido", fmt:din, cor:function(l){ return l.saldo>0.009 ? VERMELHO : ""; }}, {k:"pend", t:"Conferir", fmt:function(v){ return v || "—"; }, cor:function(l){ return l.pend ? AMARELO : ""; }}];
  var tot = function(ls){ var t = totalComparado(ls); return ["Total · "+ls.length, t.acertos, t.kits, t.repos, din(t.recebido), din(t.calc), din(t.retida), din(t.direto), din(t.titulo), din(t.dif), din(t.fora), din(t.saldo), ls.reduce(function(q, l){ return q+l.pend; }, 0) || "—"]; };
  var colsA = [{k:"data", t:"Data", fmt:function(v){ return fmtDataBR(v).slice(0, 5); }}, {k:"rev", t:"Revendedora", render:function(v, l){ return l.regId ? e("button",{type:"button", title:"Abrir a ficha", className:"underline underline-offset-2", onClick:function(){ p.d({type:"ABRIR_ACERTO", id:l.regId}); }}, nomePropio(v)) : nomePropio(v); }}, {k:"tipo", t:"Tipo"},
    {k:"rec", t:"Recebido", fmt:din}, {k:"calc", t:"Comissão Admin", fmt:din}, {k:"dm", t:"Comissão DevMaster", fmt:din}, {k:"dif", t:"Diferença", fmt:din, cor:function(l){ return Math.abs(l.dif)>1 ? AMARELO : ""; }},
    {k:"titulo", t:"Título", cor:function(l){ return l.sit==="titulo" || l.sit==="paga" ? VERDE : AMARELO; }}, {k:"falta", t:"Falta", cor:function(l){ return l.falta ? AMARELO : ""; }}];
  var det = aberta ? aberta.linhas.map(function(l){ return Object.assign({}, l, {dif:l.calc || l.dm ? Math.round((l.calc-l.dm)*100)/100 : 0, titulo:SIT_DM[l.sit]+(l.atrasado ? " · atrasada" : ""), falta:l.motivo ? l.motivo.replace("Aguardando o agendamento conferir", l.manual ? "Conferir os documentos" : "Conferir no Consolidado") : ""}); }) : [];
  return e("div",{className:"max-xl:[&_table_tbody_td]:!px-[2px] max-xl:[&_table_thead_th]:!px-[2px] max-xl:[&_table_tfoot_td]:!px-[2px]"},   // cabe em notebook com o Windows em 125% (1093 px) e o menu aberto
    p.tabela({key:"f"+p.data, cols:cols, linhas:linhas, vazio:"Nenhuma comissão nesta data.", aoClicar:function(l){ setSel(sel===l.id ? "" : l.id); }, linhaCls:function(l){ return l.id===sel ? "rg-sel font-bold !cursor-pointer" : "!cursor-pointer"; }, totalRodape:tot}),
    aberta && e(BlocoPainel,{titulo:aberta.nome+" · pagamento de "+fmtDataBR(p.data), compacto:true, dir:e("button",{type:"button", onClick:function(){ setSel(""); }, className:p.clsTitulo}, "Fechar")},
      p.tabela({key:"d"+aberta.id+p.data, cols:colsA, linhas:det, vazio:"Nenhum atendimento.", totalRodape:function(ls){ var q = function(k){ return din(Math.round(ls.reduce(function(t, l){ return t+(l[k]||0); }, 0)*100)/100); }; return ["Total", ls.length, "", q("rec"), q("calc"), q("dm"), q("dif"), "", ""]; }})));
}
