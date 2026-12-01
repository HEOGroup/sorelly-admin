// Sorelly Admin · montagem — components/visual-consolidado.js
// PEÇAS VISUAIS DO CONSOLIDADO DOS REPRESENTANTES, para outras telas usarem o MESMO desenho sem copiar (01/12/2026, Marcus: Listagens e Condicionais viram uma tela só, "usar o Consolidado como referência").
// O Consolidado (pages/ConsolidadoRepresentantes.js) continua com as cópias dele (não foi mexido: está em ajuste por outra conversa); quando ele for liberado, passa a importar daqui.
// Conteúdo: SelConsolidado (menu suspenso de 18 px), TAB_PAL (letra de 10 px e linha de 22 px, peso regular), refAjuste (tabela com rolagem interna até o fim da janela), celulaBarra (célula da barra de filtros) e Rodape.
import { e, useRef, useState } from "@/shared/react";

/** Menu suspenso do topo: 18 px, 10 px, sem negrito. ops = [[valor, texto]]. Cópia fiel do SelConsolidado. */
function SelConsolidado(p){
  var st = useState(false), ab = st[0], setAb = st[1], ref = useRef(null);
  var atual = (p.ops.find(function(o){ return o[0]===p.valor; }) || ["", ""])[1];
  var r = ab && ref.current ? ref.current.getBoundingClientRect() : null;
  return e("div",{className:"relative inline-flex"},
    e("button",{ref:ref, type:"button", "aria-haspopup":"listbox", "aria-expanded":ab, "aria-label":p.rotulo, title:p.rotulo, onClick:function(){ setAb(!ab); }, onKeyDown:function(ev){ if(ev.key==="Escape") setAb(false); }, style:{height:"18px"},
      className:"flex items-center gap-1 whitespace-nowrap rounded border border-white/25 bg-white/10 px-1.5 text-[10px] font-normal text-white outline-none focus-visible:ring-1 focus-visible:ring-white/70"}, e("span",null,atual), e("span",{"aria-hidden":"true", className:"text-[10px]"}, "▾")),
    ab && e("div",{className:"fixed inset-0 z-40", onClick:function(){ setAb(false); }}),
    ab && e("div",{role:"listbox", style:r ? {position:"fixed", left:r.left, top:r.bottom, minWidth:r.width, maxHeight:Math.max(160, window.innerHeight-r.bottom-12)} : undefined, className:"z-50 overflow-y-auto border border-white/30 bg-[var(--bloco-colunas)] shadow-lg"},
      p.ops.map(function(o){ var on = o[0]===p.valor; return e("button",{key:o[0], type:"button", role:"option", "aria-selected":on, onClick:function(){ p.aoMudar(o[0]); setAb(false); }, className:"block w-full whitespace-nowrap px-2 py-0.5 text-left text-[10px] font-normal text-white hover:bg-white/15"+(on ? " bg-[#2d5190]" : "")}, o[1]); })));
}

/** Letra de 10 px, peso regular, linha de 22 px (cabeçalho, corpo, rodapé e linha de grupo). Vai na caixa da tabela junto de style {"--lh":"22px"}. */
var TAB_PAL = " [&_table_th]:!font-normal [&_table_th]:!text-[10px] [&_table_th]:!h-[22px] [&_table_td]:!text-[10px] [&_table_td]:!h-[22px] [&_tbody_td]:!font-normal [&_tbody_td_*]:!font-normal [&_tfoot_td]:!text-[10px] [&_tfoot_td]:!h-[22px] [&_tbody_tr:nth-child(n)_td[colspan]]:!font-normal [&_tbody_tr:nth-child(n)_td[colspan]]:!h-[22px] [&_tbody_tr:nth-child(n)_td[colspan]]:!text-[10px]";

/** ref da caixa da tabela: a rolagem fica DENTRO da tabela (cabeçalho fixo) e vai até o fim da janela, deixando `reserva` px para o rodapé (preenche=true: ocupa a janela inteira mesmo com poucas linhas). */
function refAjuste(reserva, preenche){
  return function(el){
    if(!el) return;
    var ajusta = function(){ var sc = el.querySelector(".overflow-x-auto"); if(!sc) return; var top = sc.getBoundingClientRect().top; var h = Math.max(140, Math.floor(window.innerHeight-top-(reserva || 10)))+"px"; sc.style.maxHeight = h; if(preenche) sc.style.height = h; };
    ajusta(); setTimeout(ajusta, 150);
    if(!el.__aj){ el.__aj = ajusta; window.addEventListener("resize", function(){ if(el.__aj) el.__aj(); }); } else el.__aj = ajusta;
  };
}

/** Célula da barra de filtros em forma de tabela (rótulo em cima, controle embaixo), igual à do Consolidado. */
function celulaBarra(t, ctl){
  return e("div",{key:t, className:"flex flex-col items-stretch border-r border-white/25 [&_:is(select,input,button,b)]:!text-[10px]"},
    e("span",{className:"min-h-[11px] border-b border-white/25 px-2 py-0.5 text-center text-[10px] font-normal leading-none text-white"}, t),
    e("div",{className:"flex flex-1 items-center justify-center px-1.5 py-0.5"}, ctl));
}

/** Barra azul inferior de 18 px, fora da área rolável (sem filhos = sem texto). */
function Rodape(p){ return e("div",{"aria-hidden":p.children ? undefined : "true", className:"relative z-[2] flex h-[18px] shrink-0 items-center justify-start gap-x-4 border-t border-white/25 bg-[var(--bloco-titulo)] px-2 text-[10px] font-normal text-white"}, p.children); }

export { SelConsolidado, TAB_PAL, refAjuste, celulaBarra, Rodape };
