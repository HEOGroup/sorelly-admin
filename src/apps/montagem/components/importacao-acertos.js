// Sorelly Admin · montagem — components/importacao-acertos.js
// JANELA "PLANILHA" DO CONSOLIDADO (29/12/2026, Marcus): cada linha da planilha de acertos com a situação dela. Só aparece na simulação (a rota não devolve nada fora dela).
import { e, useEffect, useMemo, useState } from "@/shared/react";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { CLS_FINA_ESPACO } from "@/apps/montagem/components/planilha-cheia";
import { TAB_PAL } from "@/apps/montagem/components/visual-consolidado";
import { Botao } from "@/apps/montagem/components/ficha-base";
import { JanelaFluxo, Pe, Sel } from "@/apps/montagem/components/consolidado-fluxo";
import { CATEGORIAS } from "@/apps/montagem/domain/importacao-acertos";
import { TIPO_CURTO } from "@/apps/montagem/domain/acerto-manual";
import { nomePropio } from "@/apps/montagem/lib/nome-conta";
import { chamar } from "@/apps/montagem/lib/api";
import { recarregarModulos } from "@/apps/montagem/lib/sync-modulos";
import { BKC as BK } from "@/apps/montagem/lib/format";

var CAT = {}; CATEGORIAS.forEach(function(c){ CAT[c[0]] = c[1]; });
var COR = {ok:"text-success", pronto:"text-success", remunerado:"text-white", divergente:"text-warning", incompleto:"text-warning", duplicado:"text-destructive"};
var br = function(d){ return String(d||"").slice(5, 10).split("-").reverse().join("/"); };
// importação lida do servidor: null = não existe (oficial) · {lote, ativo, linhas}
export function useImportacao(pode){
  var st = useState(null), x = st[0], setX = st[1];
  useEffect(function(){ var vivo = true; if(pode) chamar("GET", "/consolidado/importacao").then(function(r){ if(vivo && r && r.linhas) setX(r); }, function(){}); return function(){ vivo = false; }; }, [pode]);
  return [x, setX];
}
export function JanelaImportacao(p){   // p = {imp, setImp, registros, abrir(id), fechar}
  var cs = useState(""), cat = cs[0], setCat = cs[1], es = useState(""), est = es[0], setEst = es[1], cf = useState(false), certeza = cf[0], setCerteza = cf[1];
  var vivos = useMemo(function(){ var o = {}; (p.registros||[]).forEach(function(r){ o[String(r.id)] = r; }); return o; }, [p.registros]);
  var L = useMemo(function(){ return p.imp.linhas.map(function(l){ var rg = vivos[l.id], conf = !!(rg && rg.recebimento && rg.recebimento.ok);
    return {id:String(l.linha), linha:l.linha, data:l.data, rep:nomePropio(l.rep), rev:nomePropio(l.rev), tipo:TIPO_CURTO[l.tipo] || l.status || "", cat:l.cat, sit:CAT[l.cat], valor:l.total||0, pago:l.pago||0, com:l.com ? l.com.valor : 0,
      obs:l.difs.concat(l.motivos, l.notas||[]).join(" · "), doc:l.id ? (conf ? "Conferido" : "Falta conferir") : "", reg:l.id || l.existente || ""}; }); }, [p.imp, vivos]);
  var ls = cat ? L.filter(function(l){ return l.cat===cat; }) : L, n = function(k){ return L.filter(function(l){ return l.cat===k; }).length; };
  var troca = function(ativo){ setEst("Aguarde"); setCerteza(false); chamar("POST", "/consolidado/importacao", {ativo:ativo}).then(function(r){ if(r && r.linhas){ p.setImp(r); setEst(""); recarregarModulos(["aci"]); } else setEst("Não deu certo. Tente de novo."); }, function(){ setEst("Não deu certo. Tente de novo."); }); };
  var cols = [{k:"linha", t:"Linha"}, {k:"data", t:"Entrega", fmt:br}, {k:"rep", t:"Representante"}, {k:"rev", t:"Revendedora"}, {k:"tipo", t:"Tipo"}, {k:"sit", t:"Situação", cor:function(l){ return COR[l.cat]; }, render:function(v){ return e("span",{className:"block min-w-[8rem] whitespace-normal leading-tight"}, v); }}, {k:"obs", t:"Conferir", render:function(v){ return e("span",{className:"block min-w-[13rem] whitespace-normal leading-tight"}, v || "—"); }}, {k:"valor", t:"Valor", num:true, fmt:function(v){ return v ? BK(v) : ""; }}, {k:"pago", t:"Informado", num:true, fmt:function(v){ return v ? BK(v) : ""; }}, {k:"com", t:"Comissão", num:true, fmt:function(v){ return v ? BK(v) : ""; }}, {k:"doc", t:"Documentos"}];
  return e(JanelaFluxo,{t:"Planilha de acertos · simulação", larga:"tela", fechar:p.fechar},
    e("div",{className:"flex flex-wrap items-center justify-center gap-2 px-2 py-2"},
      e("div",{className:"w-72"}, e(Sel,{rotulo:"Situação", valor:cat, aoMudar:setCat, ops:[["", "Todas · "+L.length]].concat(CATEGORIAS.map(function(c){ return [c[0], c[1]+" · "+n(c[0])]; }))})),
      e("span",{className:p.imp.ativo ? "text-success" : "text-warning"}, est || (p.imp.ativo ? "No Consolidado da simulação" : "Lote desfeito")),
      p.imp.ativo ? e(Botao,{onClick:function(){ if(certeza) troca(false); else setCerteza(true); }}, certeza ? "Confirmar: desfazer o lote" : "Desfazer lote") : e(Botao,{principal:true, onClick:function(){ troca(true); }}, "Refazer lote")),
    e("div",{className:CLS_FINA_ESPACO+TAB_PAL+" max-xl:[&_table_tbody_td]:!px-[2px] max-xl:[&_table_thead_th]:!px-[2px] max-xl:[&_table_tfoot_td]:!px-[2px]", style:{"--lh":"22px"}}, e(TabelaPlanilha,{fina:true, cols:cols, linhas:ls, chave:"id", grade:true, semContagem:true, semLimpar:true, semCaixaAlta:true, tracoVazio:"—", limite:200, alturaMax:"66vh", aoClicar:function(l){ if(l.reg && vivos[l.reg]) p.abrir(l.reg); }, vazio:"Nenhuma linha."})),
    Pe(e(Botao,{onClick:p.fechar}, "Fechar")));
}
