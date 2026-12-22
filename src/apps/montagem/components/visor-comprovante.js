// VISOR DE COMPROVANTE (Marcus, 08/12/2026): clicar em "Comprovante" abre o arquivo num bloco por cima da tela, com X para fechar.
// Nada de baixar nem de trocar de aba. Foto aparece inteira; PDF aparece no leitor do navegador. Fecha no X, no Esc ou clicando fora.
// Uso: abrirVisor({url, nome}) com link /api/arquivo/..., data URL ou blob; abrirVisorAnexo(key) para anexo do servidor (lib/anexo).
import { createRoot } from "react-dom/client";
import { e, useEffect } from "@/shared/react";
import { lerAnexo } from "@/apps/montagem/lib/anexo";   // busca o anexo pela chave no servidor (antes importava lerArquivo, que lê arquivo do computador: nada abria)

function ehPdf(url, nome){ return /^data:application\/pdf/i.test(url) || /\.pdf(\?|$)/i.test(url) || /\.pdf$/i.test(nome || ""); }

function Visor(p){
  useEffect(function(){ var f = function(ev){ if(ev.key==="Escape") p.fechar(); }; window.addEventListener("keydown", f); return function(){ window.removeEventListener("keydown", f); }; }, []);
  var pdf = p.url && (p.pdf || ehPdf(p.url, p.nome));
  return e("div",{className:"fixed inset-0 z-[95] grid place-items-center bg-black/70 p-4 max-sm:p-2", "data-visor":"1", role:"dialog", "aria-modal":"true", "aria-label":"Comprovante", onClick:p.fechar},
    e("div",{className:"flex max-h-[92vh] w-[min(56rem,96vw)] max-sm:w-full flex-col overflow-hidden rounded-lg border border-white/20 bg-[#0F1A2E]", onClick:function(ev){ ev.stopPropagation(); }},
      e("div",{className:"flex h-6 max-sm:h-8 items-center justify-between gap-2 bg-[#1F3358]"},
        // 22/12/2026 (caso Fabila): botão Voltar visível no celular; o voltar do próprio celular também fecha só o comprovante
        e("button",{type:"button", onClick:p.fechar, className:"flex h-6 max-sm:h-8 items-center gap-1 px-2 text-[11px] max-sm:text-[13px] font-bold text-white hover:bg-white/15"}, "← Voltar"),
        e("span",{className:"text-[11px] font-bold text-white"}, "Comprovante"),
        e("button",{type:"button", "aria-label":"Fechar", title:"Fechar (Esc)", onClick:p.fechar, className:"grid h-6 w-6 max-sm:h-8 max-sm:w-8 place-items-center text-[13px] font-bold text-white hover:bg-white/15"}, "✕")),
      e("div",{className:"grid min-h-0 flex-1 place-items-center overflow-auto bg-black/40 p-2"},
        !p.url ? e("span",{className:"text-[11px] text-white"}, p.erro || "Abrindo o comprovante")
        : pdf ? e("iframe",{src:p.url, title:"Comprovante", className:"h-[82vh] w-full rounded bg-white"})
        : e("img",{src:p.url, alt:"Comprovante", loading:"lazy", decoding:"async", className:"max-h-[84vh] max-w-full object-contain"}))));
}

// VOLTAR DO CELULAR (22/12/2026, caso Fabila): sem isto, o voltar do Android saía da tela (ou do admin instalado) com o comprovante aberto.
// Ao abrir, o visor cria um passo no histórico (mesmo endereço); o voltar consome esse passo e fecha só o visor.
// Fechar pelo X, pelo Voltar, pelo Esc ou clicando fora tira o passo, para o próximo voltar funcionar normal.
var raiz = null, el = null, noHistorico = false;
function aoVoltarCelular(){ if(!noHistorico) return; noHistorico = false; window.removeEventListener("popstate", aoVoltarCelular); if(raiz) raiz.render(null); }
function mostrar(props){
  if(!el){ el = document.createElement("div"); document.body.appendChild(el); raiz = createRoot(el); }
  if(!noHistorico){ try { window.history.pushState(Object.assign({}, window.history.state, {visorComp:1}), ""); noHistorico = true; window.addEventListener("popstate", aoVoltarCelular); } catch(_){ noHistorico = false; } }
  raiz.render(e(Visor, Object.assign({fechar:fecharVisor}, props)));
}
export function fecharVisor(){
  if(raiz) raiz.render(null);
  if(!noHistorico) return;
  noHistorico = false; window.removeEventListener("popstate", aoVoltarCelular);
  try { if(window.history.state && window.history.state.visorComp) window.history.back(); } catch(_){ /* sem histórico: nada a desfazer */ }
}
// data URL vira blob: o leitor de PDF do navegador não abre data: dentro de iframe
function paraBlob(url){ return /^data:/i.test(url || "") ? fetch(url).then(function(b){ return b.blob(); }).then(function(b){ return URL.createObjectURL(b); }) : Promise.resolve(url); }
function exibir(url, nome, mime){ var pdf = mime==="application/pdf" || ehPdf(url || "", nome); return paraBlob(url).then(function(u){ mostrar({url:u, nome:nome, pdf:pdf}); }); }
export function abrirVisor(arq){ if(!arq || !arq.url) return mostrar({erro:"Não consegui abrir o comprovante."}); mostrar({}); exibir(arq.url, arq.nome).catch(function(){ mostrar({erro:"Não consegui abrir o comprovante."}); }); }
export function abrirVisorAnexo(key){
  mostrar({});
  return lerAnexo(key).then(function(r){ return exibir(r.url, r.nome, r.mime); }).then(null, function(){ mostrar({erro:"Não consegui abrir o comprovante."}); });
}
