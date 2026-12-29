// Sorelly Admin · montagem — components/janela-consolidado.js
// PEÇAS DAS JANELAS DO CONSOLIDADO DOS REPRESENTANTES (28/12/2026): moldura, linha com campo, menu suspenso, mensagem e botão. Só desenho; nenhuma regra aqui.
import { BlocoPainel, PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
import { e } from "@/shared/react";

export var LINHA = "min-h-6 border-b border-white/[.18] text-center text-[11px]";                                     // altura e borda de toda linha
export var MSG = "flex items-center justify-center px-[6px] py-px bg-[#172643] "+LINHA;                                              // mensagem de uma linha (texto livre pode quebrar)
export var CAMPO = "h-[22px] w-full min-w-0 rounded border border-white/40 bg-white/10 px-1 text-center text-[11px] text-white outline-none placeholder:text-white/70 focus-visible:ring-2 focus-visible:ring-white";
export function Botao(p){
  return e("button",{type:"button", onClick:p.onClick, disabled:p.desabilitado, className:"h-[22px] min-w-20 whitespace-nowrap rounded border px-2 text-[11px] font-semibold "+((p.cheio ? "w-full " : "")+(p.principal ? "border-primary bg-primary/20 text-primary hover:bg-primary/30" : "border-white/40 bg-white/10 text-white hover:bg-white/20"))+(p.desabilitado ? " opacity-50" : "")}, p.children);
}
export function JanelaFluxo(p){
  return e("div",{className:"fixed inset-0 z-[60] grid place-items-center bg-[#0b1530]/85 p-2"},
    e("div",{role:"dialog", "aria-modal":"true", "aria-label":p.t, style:{"--bloco-titulo":"#2D5190"}, className:"max-h-[96vh] w-full overflow-y-auto [&_*]:!normal-case text-[11px] text-[#E5EAF1] "+(p.larga ? "max-w-2xl " : "max-w-md ")+PADRAO_BLOCOS},
      e(BlocoPainel,{titulo:p.t, dir:p.fechar && e("button",{type:"button", onClick:p.fechar, "aria-label":"Fechar", title:"Fechar", className:"grid size-6 place-items-center rounded hover:bg-white/20"}, "×")},
        e("div",{className:"border-x border-b border-white/[.38] bg-[#172643] text-[11px]"}, p.children))));
}
export var Sel = function(p){ return e("select",{value:p.valor, "aria-label":p.rotulo, onChange:function(ev){ p.aoMudar(ev.target.value); }, className:CAMPO+" cursor-pointer [color-scheme:dark]"}, p.ops.map(function(o){ return e("option",{key:o[0], value:o[0], className:"bg-[#1f3358]"}, o[1]); })); };
export var LinhaCampo = function(t, ctl){ return e("div",{key:t, className:"grid grid-cols-[40%_60%] items-center border-b border-white/[.18] bg-[#172643]"}, e("span",{className:"px-2 py-1 text-left text-[#B9C6D6]"}, t), e("div",{className:"px-2 py-1"}, ctl)); };
export var Pe = function(){ return e.apply(null, ["div", {className:"flex flex-wrap justify-center gap-2 px-2 py-2"}].concat([].slice.call(arguments))); };
