// Sorelly Admin · montagem — lib/situacao-dm.js
// SITUAÇÃO OFICIAL DA DEVMASTER (07/12/2026, Marcus: "a Pamela e a Deysiane devem consultar a mesma situação oficial").
// UMA leitura só, usada pela tela da montadora (mobile/montagem-app.js) e pelas Listagens do Admin (components/fila-planilha.js):
// POST /api/montagem/kits-emitidos. O servidor lê a DevMaster (só leitura), aplica a regra por revendedora e sequência de condicionais
// (domain/kit-emitido.js, situacoesDaFila) e grava a marca emitidoDm nos kits FEITOS. Aqui só se pede a conferência e se guarda o último resultado.
// Resposta: sit = {kitId: {s: FEITO | PENDENTE | EM_MONTAGEM | DIVERGENCIA, n: condicional nova, e: emissão}}.
// DevMaster fora do ar ou resposta com erro: fora = true (nada é dado como feito nem como seguramente não emitido: "não verificado").
// Sem relógio (docs/PERFORMANCE.md): pede ao abrir, ao voltar para a aba e quando `deps` mudam; no máximo 1 vez a cada 30 s ao voltar. O servidor guarda 60 s.
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import * as srv from "@/apps/montagem/lib/api";
import { recarregarModulos } from "@/apps/montagem/lib/sync-modulos";
import { useEffect, useRef, useState } from "@/shared/react";

var ultimo = {sit:null, fora:false};   // guardado fora do componente: a tela não pisca ao reabrir
function conferirEmitidos(aoMudar){
  if(!srv.apiAtiva()) return;
  var falhou = function(){ ultimo = {sit:ultimo.sit, fora:true}; aoMudar(ultimo); };
  srv.chamar("POST", "/montagem/kits-emitidos").then(function(r){
    if(!r || !r.ok){ falhou(); return; }
    ultimo = {sit:r.situacoes || r.achados || {}, fora:false}; aoMudar(ultimo);
    if(r.marcados) recarregarModulos(["lst"]);   // a marca foi gravada agora: a tela lê as Listagens de novo
  }).catch(falhou);
}

// pausado = true não pede (ex.: a montadora está dentro de um kit); ao voltar (pausado false) pede de novo
function useSituacaoDm(pausado){
  var st = useState(ultimo), vivo = useRef(true);
  useEffect(function(){ vivo.current = true; return function(){ vivo.current = false; }; }, []);
  useAoAbrirEVoltar(function(){ if(!pausado) conferirEmitidos(function(m){ if(vivo.current) st[1](m); }); }, [pausado], 30000);
  return st[0];
}

export { conferirEmitidos, useSituacaoDm };
