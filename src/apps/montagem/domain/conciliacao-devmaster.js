// Sorelly Admin · montagem — domain/conciliacao-devmaster.js
// CONCILIAÇÃO DO FECHAMENTO COM O DEVMASTER (01/12/2026, Marcus): o atendimento está ENCERRADO no DevMaster quando TODAS as condicionais dele (as do registro oficial do acerto)
// existem na tabela dmafi, são da cliente do kit (código oficial afi_cliente = codRev do kit, NUNCA o nome nem o valor da venda), estão fechadas (afi_status F) e têm data de fechamento
// dentro do ciclo do acerto (a partir da data do acerto). Função PURA: só lê, não grava, não chama nada. O servidor (src/server/conciliacao-devmaster.js) só entrega os dados.
// Resultado de cada atendimento: {estado, motivos[]}
//   "finalizado"    já é Faturado no Consolidado (nada a fazer)
//   "regularizavel" encerrado no DevMaster com identificação confiável, mas ainda aparece pendente no Consolidado
//   "pendente"      sem fechamento confirmado no DevMaster (condicional aberta, resíduo ou jurídico, ou sem data de fechamento)
//   "divergente"    não dá para ter certeza: kit sem código de cliente, condicional não achada, de outra cliente, repetida em outro acerto, sem condicionais registradas, fechamento antes do acerto
// Uma venda encerrada NÃO quita dívida: este módulo nunca olha pagamentos nem valores.

var dia = function(x){ return String(x || "").slice(0, 10); };

// o Consolidado já mostra o atendimento como Faturado (mesma regra da tela: etapaDe em pages/ConsolidadoRepresentantes.js)
export function jaFaturado(r){
  var rec = (r && r.recebimento) || {}, fin = r && r.fin;
  return !!(rec.fat || (fin && (fin.k || (typeof fin==="object" && Object.keys(fin).some(function(k){ return !!fin[k]; })))));
}

// etapa atual como o Consolidado mostra (mesma ordem de etapaDe em pages/ConsolidadoRepresentantes.js)
export function etapaAtual(r){
  var rec = (r && r.recebimento) || {};
  if(rec.encDm) return "Finalizado";
  if(jaFaturado(r)) return "Faturado";
  if(rec.bip) return "Aguardando faturamento";
  if(rec.ok) return "Aguardando bipagem";
  if(rec.inicioTs) return "Em conferência";
  return "Aguardando conferência";
}

// r = acerto gravado · kit = kit do acerto (codRev) · dm = {número: {cliente, status, fechamento, data}} · usadoEm = {número: [ids dos acertos que usam]}
export function classificarFechamento(r, kit, dm, usadoEm){
  var motivos = [], conds = (r.condicionaisSelecionadas || []).filter(Boolean), cod = String((kit && kit.codRev) || "").trim();
  if(jaFaturado(r) || (r.recebimento && r.recebimento.encDm)) return {estado:"finalizado", motivos:[]};
  if(!conds.length) return {estado:"divergente", motivos:["Sem condicionais registradas no acerto"]};
  if(!cod) motivos.push("Kit sem o código da cliente no DevMaster");
  var abertas = [], semData = [];
  conds.forEach(function(n){
    var x = (dm || {})[n];
    if(!x){ motivos.push("Condicional "+n+" não achada no DevMaster"); return; }
    if(cod && String(x.cliente).trim()!==cod){ motivos.push("Condicional "+n+" é de outra cliente no DevMaster"); return; }
    if((usadoEm && usadoEm[n] || []).filter(function(id){ return id!==r.id; }).length) motivos.push("Condicional "+n+" também está em outro acerto");
    if(x.status!=="F"){ abertas.push(n+" ("+(x.status==="R" ? "resíduo" : x.status==="J" ? "jurídico" : "aberta")+")"); return; }
    if(!x.fechamento){ semData.push(n); return; }
    if(dia(x.fechamento) < dia(r.data)) motivos.push("Condicional "+n+" foi fechada em "+dia(x.fechamento)+", antes do acerto ("+dia(r.data)+")");
  });
  if(motivos.length) return {estado:"divergente", motivos:motivos};
  if(abertas.length) return {estado:"pendente", motivos:["Sem fechamento no DevMaster: "+abertas.join(", ")]};
  if(semData.length) return {estado:"pendente", motivos:["Fechada sem data de fechamento: "+semData.join(", ")]};
  return {estado:"regularizavel", motivos:[]};
}

// prévia do mês: contagens e resumo por representante. acertos = [{r, kit}] já filtrados (mês, tipo acerto, não interno)
export function previaDoMes(acertos, dm){
  var usadoEm = {}; acertos.forEach(function(a){ (a.r.condicionaisSelecionadas || []).forEach(function(n){ (usadoEm[n] = usadoEm[n] || []).push(a.r.id); }); });
  var tot = {total:0, finalizado:0, regularizavel:0, pendente:0, divergente:0}, porRep = {}, lista = [], etapas = {};
  acertos.forEach(function(a){
    var c = classificarFechamento(a.r, a.kit, dm, usadoEm), rep = a.r.rep || "—", o = porRep[rep] || (porRep[rep] = {rep:rep, total:0, finalizado:0, regularizavel:0, pendente:0, divergente:0});
    tot.total++; tot[c.estado]++; o.total++; o[c.estado]++;
    var et = etapaAtual(a.r); etapas[et] = (etapas[et] || 0)+1;
    lista.push({id:a.r.id, rev:a.r.rev, rep:rep, data:a.r.data, estado:c.estado, etapa:et, motivos:c.motivos});
  });
  return {totais:tot, etapas:etapas, porRep:Object.keys(porRep).sort().map(function(k){ return porRep[k]; }), lista:lista};
}

// Carimbo da sincronização (recebimento.encDm). SEM responsável, SEM hora de etapa e SEM data de hoje: só a origem e o que o DevMaster diz (data de fechamento, condicionais, código da cliente).
// Por isso o mesmo atendimento sempre gera o MESMO carimbo: rodar de novo não muda nada (idempotente). Não toca em pagamento, dívida, valor, venda, nota nem estoque.
export function carimboEncerramento(r, kit, dm){
  var conds = (r.condicionaisSelecionadas || []).filter(Boolean), fechamentos = conds.map(function(n){ return dia(((dm || {})[n] || {}).fechamento); }).filter(Boolean).sort();
  return {origem:"sincronizacao-devmaster", fechamento:fechamentos[fechamentos.length-1] || "", condicionais:conds.slice(), cliente:String((kit && kit.codRev) || "").trim()};
}
