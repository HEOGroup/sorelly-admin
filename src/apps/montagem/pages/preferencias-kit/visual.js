// Sorelly Admin · montagem — pages/preferencias-kit/visual.js
// Peças visuais só de Preferências do kit (setor Kits), usadas pelas abas Listagem, Relatórios e Configurações.
// 03/12/2026 (Marcus: "padronização definitiva"): as peças seguem o desenho do Consolidado e das Listagens: azul do sistema (--bloco-titulo e --bloco-colunas), bordas finas brancas,
// cantos retos, controles de 22 px e letra de 10 a 11 px, sem cartões pretos, sem degradê dourado e sem pílulas. O dourado fica só no botão de ação principal; verde e vermelho só para estado.
// Regras de negócio NÃO ficam aqui (estão em domain/preferencias-kit.js).
import { nomeDe } from "@/apps/montagem/domain/equipe";
import { apiAtiva, ehAdmin } from "@/apps/montagem/lib/api";
import { Ph } from "@/apps/montagem/components/chat/chat-ui";
import { use } from "@/apps/montagem/state/context";
import { INPUT, MONO } from "@/apps/montagem/ui/input";
import { e } from "@/shared/react";

var OURO = "#E8B84B", PRATA = "#CBD5E1", COR_SETOR = "#E8B84B";
var MCOR = {"Ouro":OURO, "Prata":PRATA, "Ouro + Prata":"#F3D98B"};
var SITCOR = {sem:"#F87171", pendente:"#FBBF24", montado:"#4ADE80"};   // estado: vermelho = sem preferências, amarelo = pendente de montagem, verde = já montado
var cap1 = function(t){ return typeof t==="string" && t ? t.charAt(0).toUpperCase()+t.slice(1) : t; };
var pct1 = function(v){ return (Math.round((v||0)*10)/10).toFixed(1).replace(".", ",")+"%"; };
var FUNDO = "bg-[color-mix(in_srgb,var(--bloco-colunas)_38%,transparent)]";   // o mesmo fundo do corpo das tabelas finas

// Formulário do app (blocos): é o que o app da revendedora mostra (GET /api/kit/preferences). Como no admin antigo, só a Diretoria edita (18/11/2026);
// sem servidor (modo navegador) continua livre. O servidor também descarta essa mudança de quem não é da Diretoria (app/api/estado/[modulo]).
var OPS_FORMULARIO = ["bloco_add", "bloco_edit", "bloco_enabled", "bloco_del", "reordenar", "versao_subir"];
function podeEditarFormulario(){ return !apiAtiva() || ehAdmin(); }
// acesso ao estado e à ação do módulo: pk("rev_add", {...}) já leva quem fez
function usePk(){
  var c = use(), s = c.state, por = nomeDe(s.usuario);
  return {s:s, pk:function(op, x){ if(OPS_FORMULARIO.indexOf(op)>=0 && !podeEditarFormulario()) return; c.dispatch(Object.assign({type:"PK", op:op, por:por}, x||{})); }};
}

// botões: 22 px no PC; no celular 32 px (alvo de toque)
var BT = {normal:"border-white/25 bg-white/10 text-white hover:bg-white/20", forte:"border-[#E8B84B] bg-[#E8B84B] text-[#111] hover:brightness-110 [&:not(:disabled)]:!border-[#E8B84B] [&:not(:disabled)]:!bg-[#E8B84B] [&:not(:disabled)]:!text-[#111]",   /* o !important dentro da barra azul (BarraTabela) só vale para o botão ligado */ perigo:"border-[#F87171]/70 bg-[#EF4444]/20 text-[#FCA5A5] hover:bg-[#EF4444]/35", ok:"border-[#4ADE80]/70 bg-[#22C55E]/20 text-[#86EFAC] hover:bg-[#22C55E]/35"};
function Bt(p){ return e("button",{type:"button", onClick:p.onClick, disabled:p.disabled, title:p.titulo, className:"inline-flex h-[22px] items-center justify-center gap-1 whitespace-nowrap rounded border px-2 text-[10px] font-normal normal-case transition disabled:cursor-not-allowed disabled:opacity-40 max-md:h-8 max-md:text-[11px] "+BT[p.tipo||"normal"]+" "+(p.className||"")}, p.ic && e(Ph,{n:p.ic, s:11}), p.children); }
// botão só de ícone (aria-label e dica obrigatórios)
function Ic(p){ return e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); p.onClick(); }, disabled:p.disabled, "aria-label":p.titulo, title:p.titulo,
  className:"grid "+(p.mini ? "size-[18px]" : "size-[22px]")+" shrink-0 place-items-center rounded border transition disabled:cursor-not-allowed disabled:opacity-30 max-md:size-8 "+(p.forte ? "border-[#E8B84B] bg-[#E8B84B] text-[#111] hover:brightness-110" : p.perigo ? "border-[#F87171]/70 bg-[#EF4444]/20 text-[#FCA5A5] hover:bg-[#EF4444]/35" : "border-white/25 bg-white/10 text-white hover:bg-white/20")}, e(Ph,{n:p.ic, s:p.mini ? 10 : 12})); }
// rótulo de estado: só a cor da letra (sem fundo, sem pílula)
function Selo(p){ var c = p.cor || "#FFFFFF"; return e("span",{title:p.titulo, className:"inline-flex w-fit items-center gap-1 whitespace-nowrap text-[10px] font-normal", style:{color:c}}, p.ic && e(Ph,{n:p.ic, s:11}), p.children); }
// cor de apoio por cor (fundo de linha de resposta): só uma barra fina na esquerda
function grad(c){ return {boxShadow:"inset 3px 0 0 "+c+", inset 0 0 0 1px rgba(255,255,255,.25)"}; }

// campos
var H9 = "h-[22px]! text-[11px]! max-md:h-9! max-md:text-[16px]!";   // padrao-ok: no celular a letra do campo é 16 px para o navegador não dar zoom ao digitar (pedido do Marcus, 03/12/2026)
var CAIXA = "rounded! border-white/25! bg-white/10! px-1.5!";
function Campo(p){ return e("label",{className:"flex min-w-0 flex-col gap-0.5 text-center"}, e("span",{className:"text-[10px] font-normal text-white"}, p.rot), p.children, p.dica && e("span",{className:"text-[10px] text-white"}, cap1(p.dica))); }
function Txt(p){ return e("input",{type:p.tipo||"text", value:p.v, placeholder:p.ph, maxLength:p.max, "aria-label":p.rot, min:p.min, max:p.maxv, onChange:function(ev){ p.set(ev.target.value); }, className:INPUT+" "+H9+" "+CAIXA+" w-full text-center "+(p.className||"")}); }
function Area(p){ return e("textarea",{value:p.v, placeholder:p.ph, rows:p.rows||4, "aria-label":p.rot, onChange:function(ev){ p.set(ev.target.value); }, className:INPUT+" "+CAIXA+" h-auto! w-full resize-y py-1! text-center text-[11px]! max-md:text-[16px]! "+(p.className||"")}); }   // padrao-ok: 16 px no celular, sem zoom ao digitar (03/12/2026)
function Busca(p){
  return e("div",{className:"relative min-w-48 max-w-sm flex-1 basis-56"}, e(Ph,{n:"magnifying-glass", s:12, className:"pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-white"}),
    e("input",{type:"search", value:p.v, placeholder:p.ph, "aria-label":p.ph, onChange:function(ev){ p.set(ev.target.value); }, className:INPUT+" "+H9+" "+CAIXA+" w-full pl-7! text-center"}));
}
// opcoes = [[valor, rótulo]]; o primeiro item "" é o "todos"
function Sel(p){
  return e("select",{value:p.v, "aria-label":p.rot, title:p.rot, onChange:function(ev){ p.set(ev.target.value); }, className:INPUT+" "+H9+" "+CAIXA+" cursor-pointer text-center "+(p.className||"")},
    [["", p.todos || p.rot]].concat(p.opcoes).map(function(o){ return e("option",{key:o[0], value:o[0], className:"bg-card text-foreground"}, o[1]); }));
}
function Data(p){
  return e("label",{className:"inline-flex items-center gap-1 text-[10px] font-normal text-white"}, p.rot,
    e("input",{type:"date", value:p.v, "aria-label":p.rot, onChange:function(ev){ p.set(ev.target.value); }, className:INPUT+" "+H9+" "+CAIXA+" w-32 text-center"}));
}
// botão de opção (liga/desliga ou escolha entre poucas): retangular, ativo = azul do sistema com borda branca
function Chip(p){ return e("button",{type:"button", "aria-pressed":!!p.on, disabled:p.disabled, onClick:p.onClick, title:p.titulo, className:"inline-flex h-[22px] items-center justify-center gap-1 rounded border px-2 text-[10px] font-normal text-white transition disabled:opacity-40 max-md:h-8 max-md:text-[11px] "+(p.on ? "border-white bg-[#2d5190]" : "border-white/25 bg-white/10 hover:bg-white/20")}, p.ic && e(Ph,{n:p.ic, s:11}), p.children); }
// interruptor: ligado = verde (estado); a área de toque é maior que o desenho
function Interruptor(p){
  return e("button",{type:"button", role:"switch", "aria-checked":!!p.on, "aria-label":p.rot, title:p.rot, onClick:p.onClick, className:"inline-flex shrink-0 items-center "+(p.compacto ? "p-0" : "p-1")+" max-md:p-2"},
    e("span",{className:"relative block h-4 w-8 rounded-full border border-white/40 transition "+(p.on ? "bg-[#22C55E]" : "bg-white/20")}, e("span",{className:"absolute top-px size-3 rounded-full bg-white shadow transition-all "+(p.on ? "left-[17px]" : "left-px")})));
}
function Avatar(p){
  var t = String(p.nome||"?").trim().split(/\s+/).filter(Boolean), s = p.s || 30, ini = ((t[0]||"?").charAt(0)+(t.length>1 ? t[t.length-1].charAt(0) : "")).toUpperCase();
  return e("span",{"aria-hidden":true, className:"inline-grid shrink-0 place-items-center rounded border border-white/40 bg-[var(--bloco-titulo)] font-normal text-white", style:{width:s, height:s, fontSize:Math.round(s*0.4)}}, ini);
}

// blocos de apoio
function Vazio(p){ return e("div",{className:"flex items-center justify-center gap-2 border border-white/25 px-3 py-3 text-center text-[11px] text-white "+FUNDO}, e(Ph,{n:p.ic || "tray", s:14}), p.children); }
// bloco de janela: barra de título azul de 22 px e corpo no fundo das tabelas; cantos retos e borda branca fina
function Painel(p){
  return e("section",{className:"flex min-w-0 flex-col border border-white/30 text-center "+FUNDO+" "+(p.className||"")},
    p.t && e("div",{className:"flex h-[22px] shrink-0 items-center justify-center gap-1 border-b border-white/30 bg-[var(--bloco-titulo)] text-[11px] font-normal text-white"}, p.ic && e(Ph,{n:p.ic, s:12}), p.t),
    e("div",{className:"flex min-w-0 flex-col gap-1.5 p-2"}, p.children));
}
// aviso formal curto e discreto
function Aviso(p){ return e("div",{className:"flex items-center justify-center gap-1.5 border-b border-white/25 px-3 py-0.5 text-center text-[10px] font-normal text-[#FDE68A]"}, e(Ph,{n:"warning", s:11, className:"shrink-0"}), p.children); }
// barra de porcentagem compacta
function BarraPct(p){
  var c = p.cor || OURO;
  return e("div",{className:"h-1.5 w-full overflow-hidden bg-white/15", role:"img", "aria-label":p.rot||""}, e("div",{className:"h-full", style:{width:Math.max(0, Math.min(100, p.pct||0))+"%", background:c}}));
}
// proporção ouro/prata em uma barra só, com os dois valores
function BarraMetal(p){
  var o = Math.max(0, Math.min(100, p.ouro||0)), pr = Math.max(0, Math.min(100, p.prata==null ? 100-o : p.prata));
  return e("div",{className:"flex w-full flex-col gap-0.5"},
    e("div",{className:"flex h-1.5 w-full overflow-hidden bg-white/15", role:"img", "aria-label":"Ouro "+pct1(o)+", prata "+pct1(pr)}, e("div",{style:{width:o+"%", background:OURO}}), e("div",{style:{width:pr+"%", background:PRATA}})),
    !p.sem && e("div",{className:"flex justify-between text-[10px] font-normal"}, e("span",{style:{color:OURO}}, "Ouro "+pct1(o)), e("span",{style:{color:PRATA}}, "Prata "+pct1(pr))));
}
function Bolinha(p){ return e("span",{title:p.titulo, className:"inline-block shrink-0 rounded-full", style:{width:p.s||12, height:p.s||12, background:p.cor, boxShadow:"inset 0 0 0 1px rgba(255,255,255,.5)"}}); }
// paginação centralizada
function Paginar(p){
  if(p.total<=1) return null;
  return e("div",{className:"flex items-center justify-center gap-2"},
    e(Ic,{ic:"caret-left", titulo:"Página anterior", disabled:p.pg<=1, onClick:function(){ p.set(p.pg-1); }}),
    e("span",{className:"text-[10px] font-normal text-white"}, "Página "+p.pg+" de "+p.total),
    e(Ic,{ic:"caret-right", titulo:"Próxima página", disabled:p.pg>=p.total, onClick:function(){ p.set(p.pg+1); }}));
}
export { OURO, PRATA, COR_SETOR, MCOR, SITCOR, MONO, FUNDO, cap1, pct1, usePk, podeEditarFormulario, Bt, Ic, Selo, grad, Campo, Txt, Area, Busca, Sel, Data, Chip, Interruptor, Avatar, Vazio, Painel, Aviso, BarraPct, BarraMetal, Bolinha, Paginar };
