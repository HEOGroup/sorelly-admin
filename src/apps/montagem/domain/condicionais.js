// Sorelly Admin · montagem e bipagem — domain/condicionais.js
// Extraído de sorelly_admin_montagem_bipagem.html sem alterar o corpo das funções.

function condNums(k){ return (k.cond && k.cond.nums) || []; }
function condNovas(k){ var c = k.cond || {}; return c.novas || (c.nova ? [c.nova] : []); }
function condEstado(k, n){ var c = k.cond || {};
  return {m: !!(c.pegas || (c.chkM||{})[n]), b: !!(c.chkB||{})[n], p: !!(c.chkP||{})[n], imp: (c.impressas||{})[n] || null, falta: !!(c.faltas||{})[n] && !(c.impressas||{})[n]}; }
function condOk(k, papel){ return condNums(k).every(function(n){ var st = condEstado(k, n); return papel==="b" ? st.b : st.m; }); }
// Quais condicionais a DevMaster traz pra conferência prévia: saída da revendedora traz todas (inclusive expositor,
// que sempre tem previsão de devolução lá na frente); nos demais casos (acerto + kit, kit novo) só as com previsão
// de devolução em até 90 dias — é assim que o expositor fica de fora sem confundir quem tá conferindo.
function condVisiveisPre(k){
  var nums = condNums(k); if(k.tipoKit==="saiu") return nums;
  var prev = (k.cond||{}).prev || {}, lim = Date.now() + 90*86400000;
  return nums.filter(function(n){ var d = prev[n]; return !d || new Date(d).getTime()<=lim; });
}
// Conferência prévia (antes de liberar para a fila de montagem): true quando não há nenhuma pra conferir, ou todas já foram
function condOkPre(k){ var n = condVisiveisPre(k); return n.length===0 || n.every(function(x){ return condEstado(k, x).p; }); }

// Liberada ANTIGA sai da lista (Marcus, 16/11/2026): ficam só as que aguardam conferência e as liberadas HOJE (dia de Brasília). Movido de pages/Condicionais.js em 01/12/2026 (Listagens e Condicionais viraram uma tela).
function condLiberadaHoje(k){
  var m = k.cond && k.cond.liberadoEm, hoje = new Date(Date.now()-3*3600000).toISOString().slice(0, 10);
  return !!m && new Date(Number(m)-3*3600000).toISOString().slice(0, 10)===hoje;
}
// Resumo da conferência prévia de um kit: situação em texto, quantas foram achadas e quantas faltam (a mesma conta da antiga tela Condicionais)
function condResumoPre(k){
  var nums = condVisiveisPre(k), lib = k.status!=="precond", ok = condOkPre(k);
  var feitas = nums.filter(function(n){ return condEstado(k, n).p; }).length, faltas = nums.filter(function(n){ return condEstado(k, n).falta; }).length;
  return {nums:nums, lib:lib, ok:ok, feitas:feitas, faltas:faltas, sit:lib ? "Liberada" : faltas ? faltas+" falta"+(faltas>1 ? "m" : "") : ok ? "Conferida" : "A conferir"};
}

export { condNums, condNovas, condEstado, condOk, condVisiveisPre, condOkPre, condLiberadaHoje, condResumoPre };
