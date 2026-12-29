// Sorelly Admin · montagem — components/ficha-base.js
// PEÇAS DA FICHA DO ATENDIMENTO (Consolidado dos representantes): linha, célula, grade, bloco e botão. Saíram de pages/ConsolidadoRepresentantes.js em 22/12/2026, sem mudar nada, para a ficha, o painel de peças e as janelas do fluxo usarem as mesmas.
import { e } from "@/shared/react";

export var LINHA = "min-h-6 border-b border-white/[.18] text-center text-[11px]";                                     // altura e borda de toda linha
export var CEL = "flex items-center justify-center whitespace-nowrap px-[6px] py-[var(--py,2px)]";                                         // célula: uma linha só, centralizada
export var PAR = "grid grid-cols-[minmax(min-content,1fr)_var(--vcol,60%)] items-stretch "+LINHA+" bg-[#172643]";                    // linha nome | valor (a 2ª coluna é --vcol; sem ela, 60%)
export var PAR_ROT = CEL+" border-r border-white/[.18]";                                                               // célula do nome (linha vertical à direita)
export var PAR_VAL = CEL;                                                                                           // célula do valor
export var LIN = "flex items-center justify-center gap-2 px-[6px] bg-[#172643] "+LINHA;                                              // linha inteira com um texto ou um botão
export var MSG = "flex items-center justify-center px-[6px] py-px bg-[#172643] "+LINHA;                                              // mensagem de uma linha (texto livre pode quebrar)
export function GradeFicha(p){
  var n = p.cab.length, k = 0;
  var cel = function(c, j, cab, alt, ult){ return e("div",{key:k++, className:(p.quebra ? CEL.replace("whitespace-nowrap", "whitespace-normal break-words leading-tight") : CEL).replace(p.apert ? "px-[6px]" : p.junto ? "px-[6px]" : "@@", p.apert ? "px-[2px]" : "px-1")+(cab ? " min-h-[26px]" : " min-h-6")+(ult && p.semFim ? "" : " border-b border-white/[.18]")+" text-center text-[11px]"+(j<n-1 ? " border-r" : "")+(cab ? " bg-[#25437A] font-medium sticky top-0 z-[1]" : alt ? " bg-[#1D3153]" : " bg-[#172643]")}, c); };
  return e("div",{className:"grid", style:{gridTemplateColumns:p.cols}},
    p.cab.map(function(h, j){ return cel(h, j, true); }),
    p.linhas.map(function(ln, ri){ return ln.map(function(c, j){ return cel(c, j, false, ri%2===1, ri===p.linhas.length-1); }); }));
}
export function GradeRodape(p){   // linha de totais com as mesmas colunas (cols) da GradeFicha: divisórias alinhadas, borda inferior fechada e fundo próprio
  return e("div",{className:"grid border-b border-white/[.18]", style:{gridTemplateColumns:p.cols}}, p.cels.map(function(c, j){ return e("div",{key:j, className:CEL+" min-h-6 bg-[#25437A] text-center text-[11px] font-semibold"+(j<p.cels.length-1 ? " border-r border-white/[.18]" : "")}, c); }));
}
export function Rodape(p){ return e("div",{className:"relative z-[2] shrink-0 bg-[#172643]"}, p.children); }   // rodapé de totais das abas de peças: separado da área rolável, com a borda de cima própria (01/12/2026)
export var ROL = "min-h-0 flex-1 overflow-y-auto pb-px [scrollbar-width:none]";   // área rolável das listas de peças: ocupa a altura que sobra entre as abas e o rodapé (a coluna da direita tem altura fixa)
export var ABA = "flex min-h-0 flex-1 flex-col";   // raiz do conteúdo de cada aba: lista (ROL) em cima, rodapé fixo (Rodape) embaixo
export var VAZIO = function(txt){ return e("div",{className:"min-h-0 flex-1"}, e("div",{className:MSG}, txt)); };
export function Par(p){ var g = p.grande ? " [&&]:!text-[12px]" : ""; return e("div",{className:PAR+g}, e("span",{className:PAR_ROT}, p.t), e("b",{className:"tabular-nums "+PAR_VAL+(p.grande ? " whitespace-nowrap" : "")+" "+(p.cor||"")}, p.v)); }   // padrao-ok: grande = nomes em 14 px (Marcus 26/11/2026); nome de pessoa nunca quebra a linha
export function ParCad(p){ return e("div",{className:"grid grid-cols-[40%_60%] items-stretch min-h-6 border-b border-white/[.18] bg-[#1F3358] text-[11px]"}, e("span",{className:"flex items-center justify-start border-r border-white/[.18] px-2 py-[var(--py,3px)] text-left text-[#B9C6D6]"}, p.t), e("span",{className:"flex items-center justify-start break-words px-2 py-[var(--py,3px)] text-left text-[#F0E9D9]"}, p.cor ? e("span",{className:p.cor}, p.v) : p.v)); }
export function ParFin(p){ return e("div",{title:p.title, className:"grid grid-cols-[minmax(0,1fr)_minmax(7rem,auto)] items-stretch min-h-6 border-b border-white/[.18] text-[11px] "+(p.fundo||"bg-[#172643]")}, e("span",{className:"flex items-center justify-start px-2 py-[var(--py,3px)] text-left"}, p.t), e("b",{className:"flex items-center justify-end whitespace-nowrap px-2 py-[var(--py,3px)] text-right tabular-nums "+(p.cor||"")}, p.v)); }
export var CAMPO = "h-[22px] w-full min-w-0 rounded border border-white/40 bg-white/10 px-1 text-center text-[11px] text-white outline-none placeholder:text-white/70 focus-visible:ring-2 focus-visible:ring-white";
export function Bloco(p){
  return e("section",{className:"flex flex-col "+(p.cresce ? "flex-1" : "border-b border-white/[.38]")},
    e("div",{style:{"--fs":"12px"}, className:"flex min-h-[26px] shrink-0 items-center justify-center gap-3 whitespace-nowrap border-b border-white/[.18] bg-[#2D5190] px-2 text-center text-[11px] font-medium text-white"}, e("span",null,p.t), p.dir),
    e("div",{className:"flex flex-col"+(p.cresce ? " flex-1" : "")}, p.children, p.fim ? e("div",{className:"mt-auto"}, p.fim) : null));   // fim = linha fixa no pé do bloco (ex.: Total final do acerto), sempre na mesma posição
}
export function Botao(p){
  return e("button",{type:"button", onClick:p.onClick, disabled:p.desabilitado, className:"h-[22px] min-w-20 whitespace-nowrap rounded border px-2 text-[11px] font-semibold "+((p.cheio ? "w-full " : "")+(p.principal ? "border-primary bg-primary/20 text-primary hover:bg-primary/30" : "border-white/40 bg-white/10 text-white hover:bg-white/20"))+(p.desabilitado ? " opacity-50" : "")}, p.children);
}
