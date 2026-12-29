// Sorelly Admin · montagem — components/valor-corrigido.js
// VALOR CORRIGIDO (Marcus, 05/12/2026): o valor de um pagamento corrigido (pela IA ou por ele) aparece em VERMELHO, centralizado, com tooltip compacto (passar o mouse ou tocar).
// Vermelho = "este lançamento sofreu correção", não "pendente" nem "errado". Sem coluna extra, sem badge e sem aumentar a linha. Regras e textos: domain/correcao-valor.js.
import { createPortal } from "react-dom";
import { dataHora, linhasTooltip, resumoCorr } from "@/apps/montagem/domain/correcao-valor";
import { e, Fragment, useState } from "@/shared/react";

function ValorCorrigido(p){
  var st = useState(null), pos = st[0], setPos = st[1];
  var rs = resumoCorr(p.corr, p.informadoPor);
  if(!rs || (p.soIA && !rs.teveIA)) return e("span",{className:p.className}, p.texto);   // soIA (Consolidado, 22/12/2026): só vermelho quando a IA corrigiu de verdade; correção só manual fica normal
  var abre = function(ev){ var b = ev.currentTarget.getBoundingClientRect(); setPos({x:Math.max(8, Math.min(b.left+b.width/2, window.innerWidth-120)), y:b.bottom+4}); };
  var fecha = function(){ setPos(null); };
  var ls = linhasTooltip(rs);
  return e(Fragment,null,
    e("span",{tabIndex:0, "aria-label":p.texto+". "+ls.join(". "), className:"cursor-help text-[#F87171] "+(p.className||""), onMouseEnter:abre, onMouseLeave:fecha, onFocus:abre, onBlur:fecha, onClick:function(ev){ ev.stopPropagation(); if(pos) fecha(); else abre(ev); }}, p.texto, rs.teveIA ? e("sup",{className:"ml-0.5 text-[10px] font-semibold leading-none text-[#F87171]", "aria-hidden":"true"}, "IA") : null),
    pos && createPortal(e("div",{role:"tooltip", style:{left:pos.x, top:pos.y, transform:"translateX(-50%)"}, className:"pointer-events-none fixed z-[97] w-max max-w-[16rem] rounded-md border border-[#6f8fbf] bg-[#15213a] px-2 py-1 text-left text-[11px] leading-tight text-white shadow-lg"},
      ls.map(function(t, i){ return e("div",{key:i, className:i===0 ? "font-semibold" : ""}, t); })), document.body));
}

// MARCA IA da conta preenchida pelo robô de comprovantes (19/12/2026): "IA" discreta, com dica do que foi feito. Só aparece em conta que o robô preencheu.
function MarcaIA(p){ var ia = p.ia || {}; return e("sup",{className:"ml-0.5 cursor-help text-[10px] font-semibold leading-none text-[#F87171]", title:p.titulo || ("Conta preenchida pela IA a partir do comprovante"+(ia.em ? " em "+dataHora(ia.em) : ""))}, "IA"); }

// CAMPO CORRIGIDO PELA IA (22/12/2026, Marcus): conta, forma ou parcelamento alterados pela IA, em vermelho, com dica (original, corrigido, data). Só com registro real de auditoria.
function TextoCorrigidoIA(p){
  var st = useState(null), pos = st[0], setPos = st[1];
  var abre = function(ev){ var b = ev.currentTarget.getBoundingClientRect(); setPos({x:Math.max(8, Math.min(b.left+b.width/2, window.innerWidth-120)), y:b.bottom+4}); };
  var fecha = function(){ setPos(null); };
  var ls = (p.linhas||[]).filter(Boolean);
  return e(Fragment,null,
    e("span",{tabIndex:0, "aria-label":p.texto+". "+ls.join(". "), className:"cursor-help text-[#F87171] "+(p.className||""), onMouseEnter:abre, onMouseLeave:fecha, onFocus:abre, onBlur:fecha}, p.texto),
    pos && createPortal(e("div",{role:"tooltip", style:{left:pos.x, top:pos.y, transform:"translateX(-50%)"}, className:"pointer-events-none fixed z-[97] w-max max-w-[18rem] rounded-md border border-[#6f8fbf] bg-[#15213a] px-2 py-1 text-left text-[11px] leading-snug text-white shadow-lg"},
      ls.map(function(x, i){ return e("div",{key:i, className:i===0 ? "font-semibold" : ""}, x); })), document.body));
}

export { ValorCorrigido, MarcaIA, TextoCorrigidoIA };
