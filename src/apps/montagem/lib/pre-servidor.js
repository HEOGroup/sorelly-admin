// Sorelly Admin · montagem — lib/pre-servidor.js
// Leitura ANTECIPADA de uma rota GET (03/12/2026, Marcus: "sem tela intermediária ao clicar em Montar"): o botão lê os dados do kit ANTES de trocar de tela
// e a tela nova (useServidor, pages/fila-montagem/comum.js) reaproveita a mesma resposta, sem buscar de novo. Só em memória, vale 15 s.
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";

var VALE = 15000, PRE = {}, PEND = {};

/** Lê `caminho` (GET). Resolve com os dados; rejeita com Error se falhar ou passar de `prazo` ms (15 s). Pedido já em andamento é reaproveitado. */
function preCarregar(caminho, prazo){
  if(!apiAtiva()) return Promise.resolve(null);
  var h = PRE[caminho]; if(h && Date.now()-h.q < VALE) return Promise.resolve(h.dados);
  if(!PEND[caminho]) PEND[caminho] = chamar("GET", caminho).then(function(j){ PRE[caminho] = {dados:j, q:Date.now()}; delete PEND[caminho]; return j; }, function(x){ delete PEND[caminho]; throw x; });
  return new Promise(function(ok, falha){
    var fim = false, t = setTimeout(function(){ if(!fim){ fim = true; falha(new Error("A leitura demorou demais.")); } }, prazo || 15000);
    PEND[caminho].then(function(j){ if(!fim){ fim = true; clearTimeout(t); ok(j); } }, function(x){ if(!fim){ fim = true; clearTimeout(t); falha(x); } });
  });
}

/** Resposta antecipada ainda válida ({dados}) ou null. Não é consumida (o modo estrito do React lê duas vezes); expira sozinha em 15 s, então voltar depois lê de novo. */
function pegarPre(caminho){ var h = PRE[caminho]; return h && Date.now()-h.q < VALE ? h : null; }

export { preCarregar, pegarPre };
