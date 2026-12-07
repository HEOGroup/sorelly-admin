// Sorelly Admin — lib/numero-acerto.js
// NÚMERO DO ACERTO na tela (07/12/2026, Marcus): "Acerto nº 000125", discreto no topo. Quem gera é só o servidor (src/server/numero-acerto.js);
// aqui só se lê o mapa (GET /api/acerto-numeros) uma vez por minuto, com uma cópia só para todas as telas.
// Chave = kitId (acerto da representante) ou internoId (atendimento interno). O número gravado no pedido (numeroAcerto) vale primeiro.
import { chamar } from "@/apps/montagem/lib/api";
import { e, useEffect, useState } from "@/shared/react";

var mapa = null, quando = 0, pedido = null, ouvintes = [];
function carregar(){
  if(pedido || (mapa && Date.now()-quando < 60000)) return pedido;
  pedido = chamar("GET", "/acerto-numeros").then(function(r){ mapa = (r && r.numeros) || {}; quando = Date.now(); pedido = null; ouvintes.slice().forEach(function(f){ f(mapa); }); return mapa; })
    .catch(function(){ pedido = null; quando = Date.now(); return mapa; });
  return pedido;
}

function formatarNumeroAcerto(n){ return Number(n)>0 ? "Acerto nº "+String(Math.floor(Number(n))).padStart(6, "0") : ""; }

// número de um acerto: chaves = kitId e/ou internoId; fixo = numeroAcerto já gravado no pedido
function useNumeroAcerto(chaves, fixo){
  var st = useState(mapa), m = st[0], setM = st[1];
  useEffect(function(){ ouvintes.push(setM); carregar(); return function(){ ouvintes = ouvintes.filter(function(f){ return f!==setM; }); }; }, []);
  if(Number(fixo)>0) return Number(fixo);
  var ks = [].concat(chaves || []).filter(Boolean).map(String);
  for(var i=0; i<ks.length; i++){ if(m && m[ks[i]]) return m[ks[i]]; }
  return 0;
}

// peça pronta: texto discreto "Acerto nº 000125" (nada aparece enquanto o acerto não tem número)
function NumeroAcerto(p){ var n = useNumeroAcerto(p.chaves, p.fixo); return n ? e("span",{className:"whitespace-nowrap tabular-nums text-[11px] font-semibold text-white"+(p.className ? " "+p.className : ""), title:"Número do acerto (gerado pelo servidor; o mesmo do começo ao fim)"}, p.soNumero ? String(Math.floor(Number(n))).padStart(6, "0") : formatarNumeroAcerto(n)) : (p.soNumero ? "—" : null); }

export { formatarNumeroAcerto, NumeroAcerto, useNumeroAcerto };
