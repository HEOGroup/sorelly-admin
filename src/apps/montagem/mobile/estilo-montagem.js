// Sorelly Admin · montagem — mobile/estilo-montagem.js
// ESTILO ÚNICO DO CELULAR DA MONTAGEM (04/12/2026, Marcus: "a tela de montar kit tem que parecer continuação da tela inicial da Pamela").
// Estes são os valores REAIS da tela inicial da montadora (mobile/montagem-app.js): preto do cabeçalho, dourado, creme do fundo, bege dos cabeçalhos de cartão, botões e ondas douradas.
// A tela inicial e a ordem de separação (mobile/ordem-separacao.js) leem daqui: mudou o visual, muda nas duas. Não criar outra paleta.
import { e } from "@/shared/react";

var FUNDO = "#FBF7EC", PRETO = "#0B0B0D", OURO = "#E8B84B", OURO_ESCURO = "#C9A13B", BEGE = "#F0E7D0", MARROM = "#5B4410", BORDA = "#DCC99A", TEXTO = "#111827", SUAVE = "#4B5563";
var BT_PRINCIPAL = "flex h-12 w-full items-center justify-center rounded-xl bg-[#E8B84B] px-4 text-[17px] font-semibold text-[#111] outline-none disabled:opacity-60";
var BT_LINHA = "flex h-10 min-w-[6.5rem] shrink-0 items-center justify-center rounded-lg bg-[#C9A13B] px-3 text-[15px] font-semibold text-[#111] outline-none disabled:opacity-50";
var BT_LINHA_VAZIO = "flex h-10 min-w-[6.5rem] shrink-0 items-center justify-center rounded-lg bg-white px-3 text-[15px] font-semibold text-[#5B4410] ring-1 ring-[#BFA064] outline-none disabled:opacity-50";
var COR_SIT = {ok:"#15803D", espera:"#B45309", neutro:"#4B5563"};
var CARTAO = "overflow-hidden rounded-xl bg-white ring-1 ring-[#DCC99A]";   // cartão branco; o cabeçalho dele é BEGE (#F0E7D0) com texto MARROM

// as ondas douradas do cabeçalho preto (a mesma composição do Admin da representante)
function ondasDoCabecalho(){
  return e("div",{className:"pointer-events-none absolute inset-0 overflow-hidden rounded-b-[34px]", "aria-hidden":true},
    e("svg",{viewBox:"0 0 380 190", preserveAspectRatio:"none", className:"absolute inset-0 h-full w-full", style:{transform:"scaleX(-1)"}, "aria-hidden":true},
      e("defs",null, e("linearGradient",{id:"montGoldA", x1:"0%", y1:"0%", x2:"100%", y2:"100%"},
        e("stop",{offset:"0%", stopColor:"#B8862B", stopOpacity:0.9}), e("stop",{offset:"55%", stopColor:"#E8B84B", stopOpacity:0.5}), e("stop",{offset:"100%", stopColor:"#F1E4C6", stopOpacity:0}))),
      e("path",{d:"M80 -30 C 200 15 250 65 410 35 L 410 -30 Z", fill:"url(#montGoldA)"}),
      e("path",{d:"M-30 140 C 90 95 220 175 410 105 L 410 210 L -30 210 Z", fill:"url(#montGoldA)", opacity:0.35})));
}

export { FUNDO, PRETO, OURO, OURO_ESCURO, BEGE, MARROM, BORDA, TEXTO, SUAVE, BT_PRINCIPAL, BT_LINHA, BT_LINHA_VAZIO, COR_SIT, CARTAO, ondasDoCabecalho };
