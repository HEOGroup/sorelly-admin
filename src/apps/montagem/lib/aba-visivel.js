// Sorelly Admin · montagem — lib/aba-visivel.js
// Aba escondida (outra aba do navegador, janela minimizada, tela do celular apagada) não precisa buscar nada no servidor.
//
// PADRÃO DE ATUALIZAÇÃO (30/11/2026, Leonardo; regra em docs/PERFORMANCE.md): SEM RELÓGIO. Nada de setInterval buscando no servidor.
// A tela busca ao abrir e de novo quando a pessoa VOLTA para a aba (no máximo uma vez a cada `minimoMs`). Recarregar a página traz tudo.
// Depois de gravar, quem gravou já recebe a resposta do servidor: não precisa perguntar de novo.
import { useEffect, useRef } from "@/shared/react";

function abaVisivel(){
  try { return typeof document==="undefined" || document.visibilityState!=="hidden"; } catch(x){ return true; }
}

// Chama fn quando a aba volta a ficar visível (no máximo uma vez a cada minimoMs). Devolve a função que desliga.
function aoVoltarParaAba(fn, minimoMs){
  if(typeof document==="undefined") return function(){};
  var ultimo = Date.now(), min = minimoMs==null ? 30000 : minimoMs;
  var ouve = function(){ if(!abaVisivel() || Date.now()-ultimo < min) return; ultimo = Date.now(); fn(); };
  document.addEventListener("visibilitychange", ouve);
  return function(){ document.removeEventListener("visibilitychange", ouve); };
}

// Hook: busca ao abrir a tela (e quando deps mudam) e ao voltar para a aba. fn sempre é a versão mais nova (sem refazer o efeito a cada render).
// Uso: useAoAbrirEVoltar(function(){ chamar("GET", "/x").then(...); }, [id]);
function useAoAbrirEVoltar(fn, deps, minimoMs){
  var ref = useRef(fn); ref.current = fn;
  useEffect(function(){
    ref.current();
    return aoVoltarParaAba(function(){ ref.current(); }, minimoMs);
  }, deps || []);   // eslint-disable-line react-hooks/exhaustive-deps
}

export { abaVisivel, aoVoltarParaAba, useAoAbrirEVoltar };
