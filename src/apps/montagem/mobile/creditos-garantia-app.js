// Sorelly Admin · montagem — mobile/creditos-garantia-app.js
// CRÉDITO DE GARANTIA NO ACERTO DO ADMIN DAS REPRESENTANTES (03/12/2026, Leonardo: "6 de 7 representantes disseram que o crédito não aparece no app para descontar no acerto").
// O setor Garantia lança o crédito em Garantia › Créditos (módulo gr). A conta de representante não abre o gr, então os créditos vêm do SERVIDOR (/api/representante/creditos),
// no mesmo molde dos links pagos (useLinksPagos). Lê ao abrir o acerto e quando a pessoa volta para a aba (sem relógio, docs/PERFORMANCE.md).
// Devolve {itens:null} enquanto não chegou (ou sem servidor) e {itens:[{id, cod, valor, obs, origem, em, usado}]} depois. A tela junta com os créditos locais (juntarCreditos).
import { chamar } from "@/apps/montagem/lib/api";
import { aoVoltarParaAba } from "@/apps/montagem/lib/aba-visivel";
import { useEffect, useState } from "@/shared/react";

function useCreditosGarantia(rev, cod){
  var st = useState({itens:null, txt:""}), set = st[1];
  useEffect(function(){
    if(!rev){ set({itens:null, txt:""}); return undefined; }
    var vivo = true;
    var busca = function(){ chamar("GET", "/representante/creditos?rev="+encodeURIComponent(rev)+(cod ? "&cod="+encodeURIComponent(cod) : "")).then(function(r){ if(!vivo) return; var l = (r && r.itens) || [], t = JSON.stringify(l);
      set(function(o){ return o.txt===t ? o : {itens:l, txt:t}; }); }, function(){}); };
    busca(); var desligar = aoVoltarParaAba(busca);
    return function(){ vivo = false; desligar(); };
  }, [rev, cod]);   // eslint-disable-line react-hooks/exhaustive-deps
  return st[0];
}

// lista final (mais novos primeiro, como creditosDaRevendedora): os do servidor valem; os locais entram só se não vieram do servidor
// (conta da equipe: mesmos ids; conta da representante: crédito manual lançado no próprio acerto). Os do servidor levam srv:true (só eles vão para o servidor consumir).
function juntarCreditos(local, srv){
  if(!srv) return local;
  var ids = {}; srv.forEach(function(c){ ids[c.id] = 1; });
  var t = function(x){ var n = typeof x==="number" ? x : Date.parse(x||""); return isFinite(n) ? n : 0; };
  var doSrv = srv.slice().sort(function(a, b){ return t(b.em)-t(a.em); }).map(function(c){ return Object.assign({}, c, {srv:true}); });
  return doSrv.concat(local.filter(function(c){ return !ids[c.id] && c.origem==="Manual"; }));
}

export { useCreditosGarantia, juntarCreditos };
