// Sorelly Admin · montagem — components/cab-filtro.js
// Cabeçalho de coluna com filtro e ordenação no mesmo padrão compacto das tabelas do Direcionar (Marcus, 05/12/2026): clicar no nome abre um
// painel pequeno com ordenar, pesquisar e limpar. Serve para texto (busca parcial, sem acento) e para valor (exato ou de/até).
//   f = {q, min, max, dir}   dir: "asc" | "desc" | "" (só UMA coluna ordena por vez: quem manda é a tabela)   onChange(novoF)   onLimpar()
import { createPortal } from "react-dom";
import { e, Fragment, useEffect, useState } from "@/shared/react";

var BT = "h-[18px] rounded border border-white/40 bg-white/10 px-1.5 text-[10px] leading-none text-white hover:bg-white/25";
var IN = "h-[18px] w-full rounded border border-[#5b7db5] bg-[#2a4272] px-1 text-center text-[10px] text-white outline-none placeholder:text-[#9fc3ee]";

function CabFiltro(p){
  var st = useState(null), r = st[0], setR = st[1];
  var f = p.f || {}, ativo = !!(f.q || f.min || f.max || f.dir);
  useEffect(function(){
    if(!r) return;
    var esc = function(ev){ if(ev.key==="Escape") setR(null); };
    window.addEventListener("keydown", esc); return function(){ window.removeEventListener("keydown", esc); };
  }, [r]);
  var muda = function(c){ p.onChange(Object.assign({}, f, c)); };
  var abre = function(ev){ ev.stopPropagation(); if(r){ setR(null); return; } var b = ev.currentTarget.getBoundingClientRect(); setR({l:b.left, t:b.bottom, w:b.width}); };
  var valor = p.tipo==="valor", data = p.tipo==="data";   // tipo "data" (06/12/2026): ordena da mais antiga para a mais nova e pesquisa por dia/mês
  var largura = 190, esq = r ? Math.max(4, Math.min(r.l + r.w/2 - largura/2, window.innerWidth - largura - 4)) : 0;
  var painel = r && e("div",{className:"fixed z-[95] flex flex-col gap-1 rounded-md border border-[#6f8fbf] bg-[#15213a] p-1.5 text-white shadow-lg normal-case", style:{left:esq, top:r.t+2, width:largura}, onClick:function(ev){ ev.stopPropagation(); }},
    e("div",{className:"grid grid-cols-2 gap-1"},
      e("button",{type:"button", onClick:function(){ muda({dir:f.dir==="asc" ? "" : "asc"}); }, className:BT+(f.dir==="asc" ? " !bg-[#B8862B]/60" : "")}, valor ? "Menor → maior" : data ? "Antiga → nova" : "A → Z"),
      e("button",{type:"button", onClick:function(){ muda({dir:f.dir==="desc" ? "" : "desc"}); }, className:BT+(f.dir==="desc" ? " !bg-[#B8862B]/60" : "")}, valor ? "Maior → menor" : data ? "Nova → antiga" : "Z → A")),
    valor
      ? e("div",{className:"grid grid-cols-2 gap-1"},
          e("input",{type:"text", inputMode:"decimal", autoFocus:true, value:f.min||"", placeholder:"Exato ou de", "aria-label":"Valor exato ou mínimo", onChange:function(ev){ muda({min:ev.target.value}); }, className:IN}),
          e("input",{type:"text", inputMode:"decimal", value:f.max||"", placeholder:"Até", "aria-label":"Valor máximo", onChange:function(ev){ muda({max:ev.target.value}); }, className:IN}))
      : e("input",{type:"text", autoFocus:true, value:f.q||"", placeholder:data ? "Dia/mês (ex.: 06/12)" : "Pesquisar (parte do nome)", "aria-label":"Pesquisar em "+p.rotulo, onChange:function(ev){ muda({q:ev.target.value}); }, className:IN}),
    e("div",{className:"grid grid-cols-2 gap-1"},
      e("button",{type:"button", onClick:function(){ p.onLimpar(); }, className:BT}, "Limpar"),
      e("button",{type:"button", onClick:function(){ setR(null); }, className:BT}, "Fechar")));
  return e(Fragment,null,
    e("button",{type:"button", "aria-label":"Filtrar e ordenar "+p.rotulo, title:"Clique para pesquisar, filtrar e ordenar", onClick:abre, className:"inline-flex max-w-full items-center justify-center gap-1 whitespace-nowrap rounded px-1 hover:bg-white/15 "+(ativo ? "text-[#f5c14b]" : "")},
      p.rotulo, e("span",{"aria-hidden":true, className:"text-[10px] leading-none"}, f.dir==="asc" ? "▲" : f.dir==="desc" ? "▼" : "▾")),
    r && createPortal(e(Fragment,null, e("div",{className:"fixed inset-0 z-[90]", onClick:function(){ setR(null); }}), painel), document.body));
}

// "1.234,50" ou "1234.5" ou "R$ 1.234,50" -> número (null se vazio)
var numBR = function(t){ var s = String(t==null ? "" : t).replace(/[^0-9,.-]/g, ""); if(!s) return null; s = s.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); var n = Number(s); return isNaN(n) ? null : n; };
var semAc = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
// só um valor preenchido = valor exato; os dois = intervalo; "até" sozinho = no máximo
var passaValor = function(v, f){ var a = numBR(f.min), b = numBR(f.max); if(a===null && b===null) return true; if(a!==null && b===null) return Math.abs(v-a)<0.005; if(a===null) return v<=b+0.005; return v>=a-0.005 && v<=b+0.005; };
var passaTexto = function(t, f){ var sp = function(x){ return semAc(x).replace(/\s+/g, " ").trim(); }; return !f.q || sp(t).indexOf(sp(f.q))>=0; };   // 08/12/2026 (P0 Sabrina): espaços repetidos não impedem achar o nome completo

export { CabFiltro, passaValor, passaTexto };
