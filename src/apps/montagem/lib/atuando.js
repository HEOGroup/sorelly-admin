// Sorelly Admin — lib/atuando.js
// "ATUAR COMO" MONTADORA que sobrevive a atualizar a página (04/12/2026, Marcus). A escolha fica na URL (?atuando=ID), sem gravar nada no navegador nem no banco, e vale só para o Marcus (id 16)
// vendo uma montadora. Outras pessoas escolhidas em "Atuar como" seguem como antes (atualizar a página volta para o Marcus).
import { montadorValido, papelDe } from "@/apps/montagem/domain/equipe";

var ehMontadora = function(id){ return id!=null && montadorValido(id) && papelDe(id)!=="supervisao"; };

// texto para somar ao caminho do Início: "?atuando=1" para montadora, "" para qualquer outra pessoa
function sufixoAtuando(id){ return ehMontadora(id) ? "?atuando="+encodeURIComponent(String(id)) : ""; }
// id da montadora pedido na URL, só se a conta que entrou for o Marcus; senão nada
function atuandoNaUrl(pessoaReal){
  if(String(pessoaReal)!=="16" || typeof window==="undefined") return null;
  var id = Number(new URLSearchParams(window.location.search).get("atuando"));
  return Number.isFinite(id) && ehMontadora(id) ? id : null;
}

export { ehMontadora, sufixoAtuando, atuandoNaUrl };
