// Sorelly Admin · montagem — mobile/agenda-ficha-dados.js
// Dados do bloco de AGENDAMENTO NA FICHA DA REVENDEDORA (07/12/2026, diretoria: "integração da ficha, agendamento e listagem"). Só funções puras, sem tela.
// Nada aqui calcula média nem valor de kit: isso é calculoMediaKitComInformada + elegibilidadeKit (domain/vendas.js), a MESMA conta da Listagem.
// As listagens que aceitam a revendedora vêm de validarInclusao (domain/listagem-inclusao.js), a MESMA trava do ADD_KIT (vaga, prazo, uma por dia, reposições).
import { validarInclusao } from "@/apps/montagem/domain/listagem-inclusao";
import { isoDia } from "@/apps/montagem/lib/format";

// O kit que já está agendado para a revendedora (listagem de hoje ou futura, ainda não retirado): é nele que a ficha e a Listagem leem e gravam
// a venda informada (vendaRep), as observações (obsMontagem), o horário (horaAtend) e a listagem (lid).
function kitAgendadoDe(s, rep, rev, cod){
  var hojeI = isoDia(new Date()), c6 = function(x){ var t = String(x || "").replace(/\D/g, ""); return t ? t.padStart(6, "0") : ""; };
  var minhas = {}; (s.listagens || []).forEach(function(x){ if(x.rep===rep && !x.fechada && String(x.data || "")>=hojeI) minhas[x.id] = x; });
  var ks = (s.kits || []).filter(function(k){ return minhas[k.lid] && k.status!=="retirado" && k.status!=="acertado" && (k.rev===rev || (cod && c6(k.codRev)===c6(cod))); });
  ks.sort(function(a, b){ return String(minhas[a.lid].data).localeCompare(String(minhas[b.lid].data)); });
  return ks[0] ? {k:ks[0], l:minhas[ks[0].lid]} : null;
}

// Listagens da representante que aceitam esta revendedora agora (data de hoje em diante), na ordem do dia e do horário.
function listagensElegiveis(s, rep, rev, tipoKit){
  var hojeI = isoDia(new Date());
  return (s.listagens || []).filter(function(x){ return x.rep===rep && !x.fechada && String(x.data || "")>=hojeI && !validarInclusao(s, x, {rev:rev, tipoKit:tipoKit, porRep:true}); })
    .sort(function(a, b){ return String(a.data).localeCompare(String(b.data)) || String(a.horario || "").localeCompare(String(b.horario || "")); });
}

// HISTÓRICO DE EXEMPLO (só na aba de exemplo, sem servidor): os 3 casos aprovados pela diretoria, no formato da rota /api/media-kit.
// ?hist=1 → 400/300/200 + atual 700 · ?hist=2 → 3.000/2.000/1.500/1.000 + atual 100 · ?hist=3 → 300/400/500/200 + atual 200. Sem ?hist vale o 1.
var CASOS_EXEMPLO = {1:[[400, 300, 200], 700], 2:[[3000, 2000, 1500, 1000], 100], 3:[[300, 400, 500, 200], 200]};
function historicoExemplo(n){
  var c = CASOS_EXEMPLO[n] || CASOS_EXEMPLO[1], hj = new Date();
  var acertos = c[0].map(function(v, i){ var d0 = new Date(hj.getFullYear(), hj.getMonth()-1-i, 10); return {d:isoDia(d0), v:v}; });
  return {estado:"ok", acertos:acertos, vendaApp:c[1], info:{appAcerto:null, appEm:isoDia(hj), histCompleto:true}};
}
function casoExemploDaUrl(){ try { var n = +new URLSearchParams(window.location.search).get("hist"); return CASOS_EXEMPLO[n] ? n : 1; } catch(err){ return 1; } }

export { kitAgendadoDe, listagensElegiveis, historicoExemplo, casoExemploDaUrl };
