// Sorelly Admin · montagem — components/busca-revendedora.js
// BUSCA DE REVENDEDORA PELA DEVMASTER (29/12/2026, Marcus): campo com lista pesquisável por nome (parte, sem acento), código da cliente ou número da condicional.
// Setas escolhem, Enter confirma, Esc fecha. A lista fica dentro da janela, embaixo do campo: nada fica cortado em tela estreita. Só leitura (GET /consolidado/acerto-manual).
import { CAMPO, MSG } from "@/apps/montagem/components/ficha-base";
import { Sel } from "@/apps/montagem/components/consolidado-fluxo";
import { fmtDataBR } from "@/apps/montagem/domain/comissoes";
import { chamar } from "@/apps/montagem/lib/api";
import { e, useEffect, useRef, useState } from "@/shared/react";

var COLS = "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_4rem] sm:grid-cols-[minmax(0,1.5fr)_3.5rem_minmax(0,1fr)_4rem_4.75rem_minmax(0,1.15fr)]";
var C = "flex items-center justify-center px-1 py-[2px] text-center text-[11px] leading-tight break-words";
export var situacaoCond = function(c){ return c.st==="A" ? "Aberta" : c.fech ? "Fechada em "+fmtDataBR(c.fech) : "Encerrada"; };

// p = {rep (código, vem primeiro), escolher(item), fechar}
export function BuscaRevendedora(p){
  var qs = useState(""), q = qs[0], setQ = qs[1], es = useState("0"), enc = es[0], setEnc = es[1], rs = useState(null), res = rs[0], setRes = rs[1], ms = useState(0), marca = ms[0], setMarca = ms[1], vez = useRef(0), lista = useRef(null);
  var limpo = q.trim(), num = /^[\d\s.-]+$/.test(limpo), pode = num ? limpo.replace(/\D/g, "").length>=3 : limpo.length>=3;
  useEffect(function(){
    var n = ++vez.current; if(!pode){ setRes(null); return; }
    var t = setTimeout(function(){ setRes(function(x){ return Object.assign({}, x, {lendo:true}); });
      chamar("GET", "/consolidado/acerto-manual?q="+encodeURIComponent(limpo)+"&enc="+enc+"&rep="+encodeURIComponent(p.rep||"")).then(function(r){ if(n===vez.current){ setRes(r); setMarca(0); } }).catch(function(x){ if(n===vez.current) setRes({itens:[], erro:x.message || "A busca falhou"}); }); }, 220);
    return function(){ clearTimeout(t); };
  }, [limpo, enc, p.rep]);
  var itens = (res && res.itens) || [];
  useEffect(function(){ var el = lista.current && lista.current.querySelector('[data-i="'+marca+'"]'); if(el) el.scrollIntoView({block:"nearest"}); }, [marca]);
  var tecla = function(ev){
    if(ev.key==="ArrowDown" || ev.key==="ArrowUp"){ ev.preventDefault(); if(itens.length) setMarca((marca+(ev.key==="ArrowDown" ? 1 : itens.length-1))%itens.length); }
    else if(ev.key==="Enter"){ ev.preventDefault(); if(itens[marca] && !res.lendo) p.escolher(itens[marca]); }
    else if(ev.key==="Escape" && (q || p.fechar)){ ev.preventDefault(); ev.stopPropagation(); if(q) setQ(""); else p.fechar(); } };
  var aviso = !res ? "" : res.erro || (res.lendo && !itens.length ? "Buscando" : res.aviso || (!itens.length ? (enc==="1" ? "Nenhuma condicional encerrada encontrada" : "Nenhuma condicional aberta. Veja em Encerradas") : ""));
  var cel = function(k, v, cls){ return e("span",{key:k, className:C+" border-r border-white/[.18] last:border-r-0 "+(cls||"")}, v); };
  return e("div",{className:"border-b border-white/[.18]"},
    e("div",{className:"grid grid-cols-[40%_60%] items-center bg-[#172643]"}, e("span",{className:"px-2 py-1 text-left text-[#B9C6D6]"}, "Revendedora"),
      e("div",{className:"flex gap-1 px-2 py-1"},
        e("input",{value:q, autoFocus:true, maxLength:80, autoComplete:"off", role:"combobox", "aria-label":"Revendedora", "aria-expanded":itens.length>0, "aria-controls":"lista-rev-manual", "aria-activedescendant":itens.length ? "rev-manual-"+marca : undefined, placeholder:"Nome, código ou condicional", className:CAMPO, onKeyDown:tecla, onChange:function(ev){ setQ(ev.target.value); }}),
        e("div",{className:"w-24 shrink-0"}, e(Sel,{rotulo:"Condicionais da busca", valor:enc, ops:[["0", "Abertas"], ["1", "Encerradas"]], aoMudar:setEnc})))),
    aviso && e("div",{role:"status", className:MSG+(res.erro ? " font-semibold text-destructive" : "")}, aviso),
    itens.length>0 && e("div",{className:"border-t border-white/[.18] "+(res.lendo ? "opacity-60" : "")},
      e("div",{"aria-hidden":true, className:COLS+" bg-[#25437A] font-medium max-sm:hidden"}, ["Revendedora", "Código", "Representante", "Condicional", "Emissão", "Situação"].map(function(t){ return cel(t, t, "min-h-[22px]"); })),
      e("div",{ref:lista, id:"lista-rev-manual", role:"listbox", "aria-label":"Revendedoras encontradas", className:"max-h-[210px] overflow-y-auto [scrollbar-width:thin]"}, itens.map(function(x, i){
        var outra = p.rep && x.rep && !x.minha;
        return e("div",{key:x.cod+x.n, id:"rev-manual-"+i, "data-i":i, role:"option", "aria-selected":i===marca, onMouseMove:function(){ if(i!==marca) setMarca(i); }, onClick:function(){ p.escolher(x); },
          className:COLS+" min-h-6 cursor-pointer border-b border-white/[.18] "+(i===marca ? "bg-[#2D5190]" : i%2 ? "bg-[#1D3153]" : "bg-[#172643]")},
          cel("n", x.nome, "font-semibold max-sm:order-1"), cel("c", x.cod, "tabular-nums max-sm:order-3 max-sm:border-r-0"), cel("r", x.repNome || "—", "max-sm:order-2 "+(outra ? "text-warning" : "")), cel("d", x.n, "tabular-nums max-sm:order-6 max-sm:border-r-0"), cel("e", fmtDataBR(x.emissao), "tabular-nums max-sm:order-5"), cel("s", situacaoCond(x)+" · "+x.tipo, "max-sm:order-4 max-sm:last:border-r")); }))),
    res && res.mais && e("div",{className:MSG}, "Há mais resultados. Escreva mais uma parte do nome"));
}
