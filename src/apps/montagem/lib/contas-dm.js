// Sorelly Admin · montagem — lib/contas-dm.js
// Traz do servidor (que lê a DevMaster) as contas a pagar e as contas pagas: ao abrir o sistema e quando a pessoa volta para a aba (no máximo uma vez a cada 10 minutos). Quem não é do Financeiro recebe 403 e fica sem isso (em silêncio).
// 30/11/2026: sem relógio. Falhou (rede, servidor ocupado): tenta UMA vez de novo em 15 s (antes cada falha marcava outra tentativa e elas se acumulavam).
import { apiAtiva, chamar, token } from "@/apps/montagem/lib/api";
import { aoVoltarParaAba } from "@/apps/montagem/lib/aba-visivel";
import { definirContasServidor } from "@/apps/montagem/domain/contas-empresa";
import { useEffect, useState } from "@/shared/react";

function useContasDm(logado, dispatch){
  var st = useState(0), setTick = st[1], tk = token();
  useEffect(function(){
    if(!apiAtiva() || !tk || logado===false) return undefined;
    var vivo = true, parado = false, lendo = false, deNovo = null;
    var buscar = function(tentativa){
      if(parado || !vivo || lendo) return;
      if(deNovo){ clearTimeout(deNovo); deNovo = null; }
      lendo = true;
      chamar("GET", "/contas-dm").then(function(r){
        lendo = false;
        if(!vivo || !r || !r.apagar) return;
        definirContasServidor(r);
        dispatch({type:"CONTAS_DM", diario:r.diario || {}});
        setTick(function(n){ return n+1; });   // refaz a tela com a lista nova
      }).catch(function(x){
        lendo = false;
        if(/Só o Financeiro/.test(x.message||"")) parado = true;
        else if(vivo && !tentativa) deNovo = setTimeout(function(){ deNovo = null; buscar(true); }, 15000);   // uma nova tentativa só (02/11/2026: sem ela a tela ficava com números antigos)
      });
    };
    buscar();
    var desligar = aoVoltarParaAba(function(){ buscar(); }, 600000);
    return function(){ vivo = false; if(deNovo) clearTimeout(deNovo); desligar(); };
  }, [tk, logado]);
}
export { useContasDm };
