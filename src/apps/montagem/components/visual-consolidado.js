// Sorelly Admin · montagem — components/visual-consolidado.js
// PEÇAS VISUAIS DO CONSOLIDADO DOS REPRESENTANTES, para outras telas usarem o MESMO desenho sem copiar (01/12/2026, Marcus: Listagens e Condicionais viram uma tela só, "usar o Consolidado como referência").
// O Consolidado (pages/ConsolidadoRepresentantes.js) continua com as cópias dele (não foi mexido: está em ajuste por outra conversa); quando ele for liberado, passa a importar daqui.
// Conteúdo: SelConsolidado (menu suspenso de 18 px), TAB_PAL (letra de 10 px e linha de 22 px, peso regular), refAjuste (tabela com rolagem interna até o fim da janela), celulaBarra (célula da barra de filtros) e Rodape.
import { BlocoPainel, PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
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
function refAjuste(reserva, preenche, zoom){   // zoom (opcional): quando a caixa usa CSS zoom, a altura em px é dividida por ele para a rolagem chegar ao fim da janela
  return function(el){
    if(!el) return;
    var ajusta = function(){ var sc = el.querySelector(".overflow-x-auto"); if(!sc) return; var top = sc.getBoundingClientRect().top; var h = Math.max(140, Math.floor((window.innerHeight-top-(reserva || 10))/(zoom || 1)))+"px"; sc.style.maxHeight = h; if(preenche) sc.style.height = h; };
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

// ---- FICHA DO ATENDIMENTO DO CONSOLIDADO, para outras fichas usarem o MESMO desenho (02/12/2026, Marcus: "a base é a ficha de atendimento do consolidado"). Cópia fiel de FichaJanela, Bloco, PAR e LIN de pages/ConsolidadoRepresentantes.js (não mexido).
var FICHA_FINA = "[&_*]:!text-[length:var(--fs,12px)] [&_.text-success]:!text-[#61DB96] [&_.text-destructive]:!text-[#FF9292] [&_*]:!leading-4 [&_.min-h-6]:!min-h-[var(--lh,24px)] [&_.min-h-7]:!min-h-[var(--lh,24px)] [&_button]:!h-[22px] [&_select]:!h-[22px] [&_input]:!h-[22px] [&_button]:!leading-none [&_.font-bold]:!font-normal [&_b:not(.font-semibold)]:!font-normal [&_button]:!font-medium text-[#E5EAF1]";   // padrao-ok: ficha do atendimento em 12 px, linha de 25 px, dados em 400 e cabeçalhos em 500 (Marcus, 01/12/2026)
var F_LINHA = "min-h-6 border-b border-white/[.18] text-center text-[11px]";
var F_CEL = "flex items-center justify-center whitespace-nowrap px-[6px] py-[var(--py,2px)]";
var F_PAR = "grid grid-cols-[minmax(min-content,1fr)_var(--vcol,60%)] items-stretch "+F_LINHA+" bg-[#172643]";
var F_LIN = "flex items-center justify-center gap-2 px-[6px] bg-[#172643] "+F_LINHA;
/** Janela da ficha: fundo azul-marinho, contorno e barra azul (#2D5190) do Consolidado. dir = status ao lado do botão fechar. colunas = filhos da grade. */
function FichaJanela(p){
  // semTitulo (03/12/2026, Marcus): sem a barra azul de cima (o nome já está no bloco); o × fica no canto e as setas ‹ › ficam nas laterais do cartão (p.ant / p.prox = função ou null)
  var seta = function(lado, fn, rot){ return e("button",{type:"button", disabled:!fn, title:rot, "aria-label":rot, onClick:function(ev){ ev.stopPropagation(); if(fn) fn(); }, style:lado==="left" ? {left:"max(4px, calc(50% - 33rem - 2.5rem))"} : {right:"max(4px, calc(50% - 33rem - 2.5rem))"}   /* 33rem = metade da ficha */, className:"fixed top-1/2 z-[81] grid size-8 -translate-y-1/2 place-items-center rounded-full border border-white/[.38] bg-[#2D5190] text-[13px] font-bold text-white hover:bg-[#3a62a8] disabled:opacity-30"}, rot==="Anterior" ? "‹" : "›"); };
  return e("div",{className:"fixed inset-0 z-[80] grid place-items-center bg-[#0b1530]/85 p-2", onClick:p.fechar},
    p.semTitulo && seta("left", p.ant, "Anterior"), p.semTitulo && seta("right", p.prox, "Próxima"),
    e("div",{onClick:function(ev){ ev.stopPropagation(); }, style:p.semTitulo ? {"--bloco-titulo":"#2D5190", "--lh":"20px"} : {"--bloco-titulo":"#2D5190"}, className:"relative max-h-[98vh] "+(p.semTitulo ? "w-[calc(100vw-6rem)] [--py:0px] [&_.min-h-5]:!min-h-[20px] [&_.min-h-6]:!min-h-[20px] [&_.min-h-7]:!min-h-[20px] [&_.min-h-8]:!min-h-[24px] " : "w-[98vw] ")+(p.semTitulo ? "max-w-[66rem]" : p.largo ? "max-w-[84rem]" : "max-w-[62rem]")+" overflow-y-auto [&_*]:!normal-case "+FICHA_FINA+" "+PADRAO_BLOCOS},
      p.semTitulo ? e("div",{className:"border border-white/[.38] bg-[#172643]"}, e("button",{type:"button", onClick:p.fechar, "aria-label":"Fechar", title:"Fechar", className:"absolute right-1 top-[3px] z-[2] grid size-5 place-items-center rounded text-white hover:bg-white/20"}, "×"), p.colunas) :
      e(BlocoPainel,{titulo:p.t, dir:e("span",{className:"flex items-center gap-3"}, p.dir, e("button",{type:"button", onClick:p.fechar, "aria-label":"Fechar", title:"Fechar", className:"grid size-6 place-items-center rounded hover:bg-white/20"}, "×"))},
        e("div",{className:"border-x border-b border-white/[.38] bg-[#172643]"}, p.colunas))));
}
/** Bloco com barra de título azul e linhas por baixo (igual ao Bloco do Consolidado). */
function FBloco(p){
  return e(p.semBorda ? "div" : "section",{className:"flex flex-col "+(p.cresce ? "flex-1" : p.semBorda ? "flex-1" : "border-b border-white/[.38]")},
    e("div",{style:{"--fs":"12px"}, className:"flex min-h-[22px] shrink-0 items-center justify-center gap-3 whitespace-nowrap border-b border-white/[.18] bg-[#2D5190] px-2 text-center text-[11px] font-medium text-white"}, e("span",null,p.t), p.dir),
    e("div",{className:"flex flex-col"+(p.cresce || p.semBorda ? " flex-1" : "")}, p.children));
}
/** Linha nome | valor (o valor pode levar cor: text-success, text-destructive). */
function FPar(p){ return e("div",{className:F_PAR+" flex-1 last:!border-b-0"}, e("div",{className:F_CEL+" border-r border-white/[.18]"}, p.rot), e("div",{className:F_CEL+(p.cor ? " "+p.cor : "")}, p.val)); }

export { FICHA_FINA, F_LINHA, F_CEL, F_PAR, F_LIN, FichaJanela, FBloco, FPar };

