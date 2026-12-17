// LINHA DO COMPROVANTE COM MINIATURA (16/12/2026, Leonardo: dois pagamentos saíram com o arquivo errado e ela só via o nome do arquivo).
// Tocar na miniatura ou em "Ver" abre a foto grande por cima da tela; PDF abre no leitor do aparelho (o leitor dentro da tela não funciona no celular).
// Uso: e(LinhaComprovante, {arq:{url, nome}, rotulo:"Comprovante 2: foto.jpg", lado:true}, botões). lado = botões ao lado da miniatura, sem o texto em cima.
import { e, useState } from "@/shared/react";
import { abrirVisor } from "@/apps/montagem/components/visor-comprovante";

export var BOTAO_COMP = "flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 text-[13px] font-semibold ring-1 ring-[#CA8A04] disabled:opacity-60", ESTILO_COMP = {background:"#FFFFFF", color:"#7A5D12"};
function ehPdf(a){ return /^data:application\/pdf/i.test(a.url || "") || /\.pdf(\?|$)/i.test(a.url || "") || /\.pdf$/i.test(a.nome || ""); }
export function verComprovante(a){
  if(!a || !a.url) return;
  if(!ehPdf(a)){ abrirVisor({url:a.url, nome:a.nome}); return; }
  if(!/^data:/i.test(a.url)){ window.open(a.url, "_blank"); return; }
  fetch(a.url).then(function(r){ return r.blob(); }).then(function(b){ var k = document.createElement("a"); k.href = URL.createObjectURL(b); k.target = "_blank"; k.rel = "noopener"; document.body.appendChild(k); k.click(); k.remove(); }).catch(function(){});
}
export function LinhaComprovante(p){
  var a = p.arq || {}, st = useState(""), falhou = st[0], setFalhou = st[1], foto = a.url && !ehPdf(a) && falhou!==a.url;   // foto que o aparelho não mostra (HEIC, sem internet): fica a palavra no lugar
  var ver = function(){ verComprovante(a); };
  var botoes = e("div",{className:"flex min-w-0 flex-1 gap-1"}, a.url && e("button",{type:"button", onClick:ver, className:BOTAO_COMP, style:ESTILO_COMP}, "Ver"), p.children);
  return e("div",{className:"flex min-w-0 items-center gap-2", "data-linhacomp":"1"},
    a.url && e("button",{type:"button", onClick:ver, "aria-label":"Abrir o comprovante "+(a.nome || ""), className:"grid size-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-lg bg-white text-[13px] font-bold text-[#7A5D12] ring-1 ring-[#CA8A04]"},
      foto ? e("img",{src:a.url, alt:"", loading:"lazy", decoding:"async", onError:function(){ setFalhou(a.url); }, className:"size-full object-cover"}) : ehPdf(a) ? "PDF" : "Foto"),
    p.lado ? botoes : e("div",{className:"flex min-w-0 flex-1 flex-col gap-1"},
      e("span",{className:"min-w-0 break-words text-[13px] font-semibold text-[#15803D] [overflow-wrap:anywhere]"}, p.rotulo), botoes));
}
