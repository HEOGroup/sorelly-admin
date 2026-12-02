// Sorelly Admin · montagem — lib/vendas-mensais.js
// Últimos acertos (com data) e venda no app de UMA revendedora, para a Ficha da revendedora (Listagens), 02/12/2026.
// Fonte oficial, a mesma do admin das representantes: GET /api/representante/revendedoras?rep=...&vendedor=... (só leitura; a rota já guarda 60 s no servidor).
// Cada item traz: cod (DevMaster), vendas4 = os 4 últimos acertos [{d, v}] (mais novo primeiro, sem brinde, mesmo dia junto: a base da média do kit) e vendaApp = venda do app (ciclo atual).
// A lista de cada representante é buscada UMA vez e guardada aqui; a revendedora é achada pelo CÓDIGO (nunca pelo nome, para não ligar o kit à pessoa errada).
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { useEffect, useState } from "@/shared/react";

var LISTAS = {};   // "rep|vendedor" -> Promise da lista
function lista(rep, vendedor){
  var k = rep+"|"+(vendedor || "");
  if(!LISTAS[k]) LISTAS[k] = chamar("GET", "/representante/revendedoras?rep="+encodeURIComponent(rep)+(vendedor ? "&vendedor="+encodeURIComponent(vendedor) : "")).catch(function(){ delete LISTAS[k]; return null; });
  return LISTAS[k];
}
var cod6 = function(c){ return String(c || "").replace(/\D/g, "").padStart(6, "0"); };

/** {estado:"carregando"|"ok"|"sem-dados", acertos, vendaApp}. "sem-dados" = servidor fora, revendedora fora da lista ou kit sem código DevMaster: a ficha mostra "Sem informação", nunca zero. */
function useVendasMensais(rep, vendedor, codRev){
  var st = useState({estado:"carregando"}), r = st[0], set = st[1];
  useEffect(function(){
    var vivo = true;
    if(!rep || !codRev || !apiAtiva()){ set({estado:"sem-dados"}); return; }
    set({estado:"carregando"});
    lista(rep, vendedor).then(function(d){
      if(!vivo) return;
      var it = d && (d.itens || []).find(function(i){ return cod6(i.cod)===cod6(codRev); });
      set(it ? {estado:"ok", acertos:it.vendas4 || it.vendas || [], vendaApp:typeof it.vendaApp==="number" ? it.vendaApp : null} : {estado:"sem-dados"});
    });
    return function(){ vivo = false; };
  }, [rep, vendedor, codRev]);   // eslint-disable-line react-hooks/exhaustive-deps
  return r;
}

export { useVendasMensais };
