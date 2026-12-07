// Sorelly Admin · montagem — components/menu-acoes-linha.js
// Menu "⋯" das ações de uma linha de pagamento (Marcus, 05/12/2026): botão pequeno que abre uma lista por cima da tabela (não aumenta a altura da linha),
// alinhada à direita da linha, que fecha ao escolher, clicar fora ou apertar Esc. `itens` = ações comuns; `perigo` = ações destrutivas (separadas, em vermelho discreto).
import { createPortal } from "react-dom";
import { e, Fragment, useEffect, useState } from "@/shared/react";

var ITEM = "flex h-[26px] w-full items-center px-2.5 text-left text-[13px] leading-none whitespace-nowrap hover:bg-[#B8862B]/30";

function MenuAcoesLinha(p){
  var st = useState(null), aberto = st[0], setAberto = st[1];
  useEffect(function(){
    if(!aberto) return;
    var esc = function(ev){ if(ev.key==="Escape") setAberto(null); };
    window.addEventListener("keydown", esc); return function(){ window.removeEventListener("keydown", esc); };
  }, [aberto]);
  var itens = p.itens || [], perigo = p.perigo || [], n = itens.length+perigo.length;
  if(!n) return null;
  var abre = function(ev){ ev.stopPropagation(); if(aberto){ setAberto(null); return; }
    var r = ev.currentTarget.getBoundingClientRect(), alto = n*26+(perigo.length && itens.length ? 5 : 0)+4, abaixo = window.innerHeight-r.bottom > alto+8;
    setAberto({dir:Math.max(8, window.innerWidth-r.right), top:abaixo ? r.bottom+2 : Math.max(4, r.top-alto-2)}); };
  var escolhe = function(f){ return function(ev){ ev.stopPropagation(); setAberto(null); f(); }; };
  var item = function(x, k, cls){ return e("button",{key:k, type:"button", onClick:escolhe(x.onClick), className:ITEM+(cls || "")}, x.rot); };
  return e(Fragment,null,
    e("button",{type:"button", "aria-label":p.rot || "Mais ações", "aria-haspopup":"menu", "aria-expanded":!!aberto, title:p.rot || "Mais ações", onClick:abre, className:(p.rot ? "grid h-6 min-w-6 px-1.5 whitespace-nowrap" : "grid h-6 w-6")+" shrink-0 place-items-center rounded-md border border-border bg-card text-[13px] leading-none hover:bg-white/10"}, p.rot ? p.rot+" ▾" : "⋯"),
    aberto && createPortal(e(Fragment,null,
      e("div",{className:"fixed inset-0 z-[90]", onClick:function(ev){ ev.stopPropagation(); setAberto(null); }}),
      e("div",{role:"menu", className:"fixed z-[95] w-48 overflow-hidden rounded-md border border-[#6f8fbf] bg-[#15213a] text-white shadow-lg", style:{right:aberto.dir, top:aberto.top}, onClick:function(ev){ ev.stopPropagation(); }},
        itens.map(function(x, k){ return item(x, "i"+k, ""); }),
        perigo.length && itens.length ? e("div",{key:"sp", className:"h-px bg-white/20"}) : null,
        perigo.map(function(x, k){ return item(x, "p"+k, " text-[#F87171]"); })
      )), document.body));
}

export { MenuAcoesLinha };
