// Sorelly Admin — lib/atuando.js
// "ATUAR COMO" MONTADORA que sobrevive a atualizar a página (04/12/2026, Marcus). A escolha fica na URL (?atuando=ID), sem gravar nada no navegador nem no banco, e vale só para o Marcus (id 16)
// vendo uma montadora. Outras pessoas escolhidas em "Atuar como" seguem como antes (atualizar a página volta para o Marcus).
import { useEffect, useState } from "@/shared/react";
import { montadorValido, papelDe, soCelular } from "@/apps/montagem/domain/equipe";

var ehMontadora = function(id){ return id!=null && montadorValido(id) && papelDe(id)!=="supervisao"; };

// texto para somar ao caminho do Início: "?atuando=1" para montadora, "" para qualquer outra pessoa
function sufixoAtuando(id){ return ehMontadora(id) ? "?atuando="+encodeURIComponent(String(id)) : ""; }
// id da montadora pedido na URL, só se a conta que entrou for o Marcus; senão nada
function atuandoNaUrl(pessoaReal){
  if(String(pessoaReal)!=="16" || typeof window==="undefined") return null;
  var id = Number(new URLSearchParams(window.location.search).get("atuando"));
  return Number.isFinite(id) && ehMontadora(id) ? id : null;
}

// Quem usa o layout de celular (04/12/2026, Marcus): as 11 montadoras "só celular" sempre; as outras que montam (Elen, Agatha, Eduarda Gabriela) só em tela estreita; no PC abrem o Admin normal.
function usaCelular(id, estreito){ return ehMontadora(id) && (soCelular(id) || !!estreito); }
function useTelaEstreita(){
  var q = "(max-width: 767px)";
  var st = useState(function(){ return typeof window!=="undefined" && !!window.matchMedia && window.matchMedia(q).matches; });
  useEffect(function(){
    if(typeof window==="undefined" || !window.matchMedia) return;
    var m = window.matchMedia(q), f = function(){ st[1](m.matches); };
    f(); m.addEventListener("change", f);
    return function(){ m.removeEventListener("change", f); };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return st[0];
}

export { ehMontadora, sufixoAtuando, atuandoNaUrl, usaCelular, useTelaEstreita };
