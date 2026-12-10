// Sorelly Admin · montagem — components/coroinha/guia.js
// "Mostrar onde clicar" do Coroinha (09/12/2026, pedido do Leonardo): guia passo a passo em cima da tela de verdade.
// Cada passo: {tela?, alvo?, dica}. Se tem tela, abre a tela (como o menu faria). Se tem alvo, acha na tela o botão/aba/coluna/campo com esse texto,
// escurece o resto e mostra um balão com a dica. Quando a pessoa clica no destaque, o guia passa para o próximo passo sozinho.
// O guia NUNCA clica, digita nem grava nada: quem faz é a pessoa. O destaque não bloqueia a tela (pointer-events none).
// Baixado só quando a pessoa clica em "Mostrar onde clicar" (coroinha/botao.js).
import { e, useEffect, useRef, useState } from "@/shared/react";
import { abrirTelaPorCaminho } from "@/apps/montagem/components/coroinha/navegar";

var OURO = "#E8B84B", OURO_CLARO = "#F5D68A", LARG = 290;
var SELETOR = "button, a[href], [role=tab], [role=menuitem], [role=button], [role=option], th, label, summary, input, textarea, select, h1, h2, h3, [data-titulo]";
var norm = function(t){ return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[▾▸✕×*"“”]/g, "").replace(/\s+/g, " ").trim(); };

function textoDe(el){
  var tag = el.tagName;
  if(tag==="INPUT" || tag==="TEXTAREA" || tag==="SELECT") return el.getAttribute("placeholder") || el.getAttribute("aria-label") || el.getAttribute("title") || "";
  var t = el.innerText || el.textContent || "";
  return t.trim() ? t : (el.getAttribute("aria-label") || el.getAttribute("title") || "");
}
function visivel(el){
  if(!el.getClientRects().length) return false;
  var r = el.getBoundingClientRect(); if(r.width<4 || r.height<4) return false;
  var cs = window.getComputedStyle(el); return cs.visibility!=="hidden" && cs.opacity!=="0";
}
// acha o elemento pelo texto visível: igual > começa com > contém (texto curto); no empate, o menor (o botão, não a caixa em volta)
export function acharAlvo(alvo){
  var q = norm(alvo); if(q.length<2) return null;
  var melhor = null, nota = 0, area = Infinity;
  [].forEach.call(document.querySelectorAll(SELETOR), function(el){
    if(el.closest("[data-coroinha]")) return;
    var t = norm(textoDe(el)); if(!t || t.length>q.length+40) return;
    var n = t===q ? 3 : t.indexOf(q)===0 ? 2 : t.indexOf(q)>=0 ? 1 : 0;
    if(!n || n<nota || !visivel(el)) return;
    var r = el.getBoundingClientRect(), a = r.width*r.height;
    if(n>nota || a<area){ melhor = el; nota = n; area = a; }
  });
  return melhor;
}

// p: {passos, i (passo atual), ir(n), atual() (passo atual agora), fim(concluiu)}. O passo fica no botão (coroinha/botao.js): o guia continua mesmo se a tela nova trocar o botão de lugar.
function Guia(p){
  var passos = p.passos || [], total = passos.length, i = p.i || 0;
  var sr = useState(null), rect = sr[0], setRect = sr[1];
  var se = useState({procurando:true, semTela:"", semAlvo:false}), estado = se[0], setEstado = se[1];
  var refEl = useRef(null);
  var passo = passos[i] || {}, ultimo = i>=total-1;
  var ir = p.ir;

  // entra no passo: abre a tela (se tiver) e procura o alvo por até 5 s (a tela pode estar carregando)
  useEffect(function(){
    refEl.current = null; setRect(null);
    var semTela = "";
    if(passo.tela && !abrirTelaPorCaminho(passo.tela)) semTela = passo.tela;
    if(!passo.alvo){ setEstado({procurando:false, semTela:semTela, semAlvo:false}); return; }
    setEstado({procurando:true, semTela:semTela, semAlvo:false});
    var vezes = 0, id = null, vivo = true;
    var tenta = function(){
      if(!vivo) return;
      var el = acharAlvo(passo.alvo);
      if(el){
        refEl.current = el;
        var r = el.getBoundingClientRect();
        if(r.top<60 || r.bottom>window.innerHeight-20) el.scrollIntoView({block:"center", inline:"nearest"});
        setRect(el.getBoundingClientRect()); setEstado({procurando:false, semTela:semTela, semAlvo:false});
        return;
      }
      if(++vezes>=25){ setEstado({procurando:false, semTela:semTela, semAlvo:true}); return; }
      id = setTimeout(tenta, 200);
    };
    id = setTimeout(tenta, passo.tela ? 350 : 30);
    return function(){ vivo = false; clearTimeout(id); };
  }, [i]);   // eslint-disable-line react-hooks/exhaustive-deps

  // o destaque acompanha o elemento (rolagem, tamanho da janela, tela mudando); clicar nele passa para o próximo passo
  useEffect(function(){
    var mede = function(){
      var el = refEl.current; if(!el) return;
      if(!el.isConnected){ var novo = passo.alvo && acharAlvo(passo.alvo); if(!novo){ setRect(null); return; } refEl.current = el = novo; }
      var r = el.getBoundingClientRect();
      setRect(function(a){ return a && Math.abs(a.left-r.left)<1 && Math.abs(a.top-r.top)<1 && Math.abs(a.width-r.width)<1 && Math.abs(a.height-r.height)<1 ? a : r; });
    };
    var clique = function(ev){
      var el = refEl.current; if(!el || !el.contains(ev.target)) return;
      var agora = p.atual(); setTimeout(function(){ if(p.atual()===agora) ir(agora+1); }, 450);   // deixa a tela reagir ao clique (abrir a lista, trocar de aba) antes do próximo passo
    };
    var esc = function(ev){ if(ev.key==="Escape") p.fim(false); };
    var relogio = setInterval(mede, 500);   // performance-ok: não busca nada no servidor; só mede a posição de um botão enquanto o guia está aberto (a tela pode mudar de lugar sem rolar)
    window.addEventListener("scroll", mede, true); window.addEventListener("resize", mede);
    document.addEventListener("click", clique, true); window.addEventListener("keydown", esc);
    return function(){ clearInterval(relogio); window.removeEventListener("scroll", mede, true); window.removeEventListener("resize", mede); document.removeEventListener("click", clique, true); window.removeEventListener("keydown", esc); };
  }, [i, total]);   // eslint-disable-line react-hooks/exhaustive-deps

  // balão: embaixo do destaque (ou em cima, se não couber); sem destaque, no meio da tela
  var vw = typeof window!=="undefined" ? window.innerWidth : 1200, vh = typeof window!=="undefined" ? window.innerHeight : 800;
  var M = 6, estiloBalao;
  if(rect){
    var left = Math.max(8, Math.min(rect.left, vw-LARG-8));
    estiloBalao = rect.bottom+M+12 < vh*0.62 ? {left:left, top:rect.bottom+M+10} : {left:left, bottom:Math.max(8, vh-rect.top+M+10)};
  } else estiloBalao = {left:"50%", top:"38%", transform:"translateX(-50%)"};

  var nota = estado.semTela ? "Não encontrei a tela \"" + estado.semTela + "\" no seu menu. Procure pelo nome na busca de tela, no menu da esquerda."
    : estado.semAlvo ? "Não encontrei \"" + passo.alvo + "\" nesta tela. Procure por esse nome." : "";

  return e("div",{"data-coroinha":true},
    rect && e("div",{"aria-hidden":true, className:"pointer-events-none fixed z-[69] rounded-md motion-safe:transition-all motion-safe:duration-200",
      style:{left:rect.left-M, top:rect.top-M, width:rect.width+M*2, height:rect.height+M*2, border:"2px solid "+OURO, boxShadow:"0 0 0 9999px rgba(0,0,0,.55), 0 0 18px 4px rgba(232,184,75,.55)"}}),
    e("div",{role:"dialog", "aria-label":"Sorelly IA mostrando onde clicar", "aria-live":"polite",
        className:"fixed z-[70] rounded-xl border bg-[#111111] p-3 shadow-2xl", style:Object.assign({width:LARG, maxWidth:"calc(100vw - 16px)", borderColor:OURO}, estiloBalao)},
      e("div",{className:"mb-1.5 flex items-center gap-2"},
        e("span",{className:"flex-1 text-[11px] font-semibold", style:{color:OURO_CLARO}}, total>1 ? "Passo " + (i+1) + " de " + total : "Onde clicar"),
        e("button",{type:"button", onClick:function(){ p.fim(false); }, "aria-label":"Fechar o guia", title:"Fechar (Esc)", className:"grid size-6 place-items-center rounded-md text-[13px] text-white hover:bg-white/10"}, "✕")),
      e("p",{className:"text-[13px] leading-snug text-white"}, passo.dica || (passo.alvo ? "Clique em " + passo.alvo + "." : "")),
      estado.procurando && passo.alvo && e("p",{className:"mt-1 text-[11px] italic", style:{color:OURO_CLARO}}, "Procurando na tela..."),
      nota && e("p",{className:"mt-1 text-[11px] text-white/70"}, nota),
      e("div",{className:"mt-2.5 flex items-center justify-end gap-1.5"},
        i>0 && e("button",{type:"button", onClick:function(){ ir(i-1); }, className:"rounded-md border border-white/25 px-2.5 text-[11px] font-semibold text-white hover:bg-white/10", style:{height:24}}, "Voltar"),
        e("button",{type:"button", onClick:function(){ ir(i+1); }, className:"rounded-md px-2.5 text-[11px] font-semibold text-[#111111]", style:{height:24, background:OURO}}, ultimo ? "Concluir" : "Próximo"))));
}

export default Guia;
