// Sorelly Admin · montagem — components/aviso-gravacao.js (23/12/2026)
// O QUE NÃO FOI GRAVADO em Negociações e na Família fica na tela até a pessoa fechar: qual lançamento, o que ela tinha feito e por que não entrou. O aviso comum some em 3 segundos.
// Envio que falhou aparece com "Tentar de novo" (repetir não duplica: cada item novo leva o próprio código, lib/lista-segura.js).
import { fecharRecusas, ouvirGravacao, situacaoGravacao, tentarDeNovo } from "@/apps/montagem/lib/sync-modulos";
import { e, useEffect, useState } from "@/shared/react";

var BOTAO = "inline-flex h-8 items-center rounded-md border border-border bg-card px-3 text-[13px] font-semibold text-white hover:bg-white/10";
function AvisoGravacao(){
  var st = useState(0), cp = useState(false);
  useEffect(function(){ return ouvirGravacao(function(){ st[1](function(n){ return n+1; }); cp[1](false); }); }, []);
  var g = situacaoGravacao(); if(!g.recusas.length && !g.falhas.length) return null;
  var linha = function(x){ return x.titulo+". "+x.fez+". Motivo: "+x.motivo+"."; };
  var copiar = function(){ if(navigator.clipboard) navigator.clipboard.writeText(g.recusas.map(linha).join("\n")).then(function(){ cp[1](true); }, function(){}); };
  return e("div",{role:"alert", "data-aviso-gravacao":"1", className:"fixed bottom-4 left-1/2 z-50 flex max-h-[60vh] w-[560px] max-w-[94vw] -translate-x-1/2 flex-col gap-2 overflow-auto rounded-lg border border-destructive bg-popover p-3 text-center text-[13px] text-white shadow-lg"},
    e("b",null, "Não foi gravado"),
    g.falhas.map(function(f){ return e("div",{key:f.modulo}, (f.modulo==="ff" ? "Financeiro da família" : "Negociações")+": a alteração continua nesta tela. "+(f.msg || "Sem resposta do servidor.")); }),
    g.recusas.map(function(x, i){ return e("div",{key:i, className:"rounded-md border border-border px-2 py-1"}, e("div",{className:"font-semibold"}, x.titulo), e("div",null, x.fez), e("div",null, "Motivo: "+x.motivo)); }),
    e("div",{className:"flex flex-wrap items-center justify-center gap-2"},
      g.falhas.length ? e("button",{type:"button", className:BOTAO, onClick:tentarDeNovo}, "Tentar de novo") : null,
      g.recusas.length ? e("button",{type:"button", className:BOTAO, onClick:copiar}, cp[0] ? "Copiado" : "Copiar") : null,
      g.recusas.length ? e("button",{type:"button", className:BOTAO, onClick:fecharRecusas}, "Fechar") : null));
}
export { AvisoGravacao };
