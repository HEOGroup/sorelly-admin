// Sorelly Admin · montagem — domain/etapa-fila.js
// ETAPA DO PEDIDO QUE AINDA ESTÁ "fila" NO BANCO (Marcus, 19/12/2026, acerto 001143 Giovanna). Peça pura (sem tela e sem banco); a tela (pages/DirecionarPix.js, etapaAuto) e os testes usam a mesma regra.
// A etapa nunca é gravada: é derivada das linhas do lançamento (lf). Três regras:
//  1) pedido do atendimento interno NÃO tem pid: as linhas dele são as posições gravadas no pedido (x.linhas), parte a parte (partes[n] ↔ linhas[n]);
//  2) a parte do brinde que a isenção automática (até R$ 10,00) vai isentar não pede conta nem comprovante (previa = pedido com a isenção aplicada, dpPreviaAuto);
//  3) comprovante válido e vinculado leva o pagamento para Conferência mesmo sem conta (o Financeiro escolhe a conta lá). O comprovante sozinho NUNCA confirma.
// Retorno: 3 = tudo confirmado; 2 = todo pagamento pendente tem comprovante; 0 = ainda não (continua na fila).

import { pedidoSemLinhaNoLancamento } from "@/apps/montagem/domain/comprovante-vinculo";

// comprovante "válido": tem arquivo ou nome, não é {nome:""} (removido) e não é o arquivo marcado como incorreto
export function compValido(c, nomeIncorreto){
  if(!c || typeof c!=="object") return false;
  var nome = String(c.nome||"").trim(), arq = String(c.url||c.key||c.anexoKey||"").trim();
  if(!nome && !arq) return false;
  return !(nomeIncorreto && nome && nome===nomeIncorreto); }

// linhas do lançamento que são pagamento deste pedido (sem linha isenta e sem a parte que a isenção automática vai isentar)
export function linhasDoPedidoFila(x, l, previa){
  if(!x || !l || !Array.isArray(l.linhas)) return [];
  if(x.pid) return l.linhas.filter(function(q){ return q.tipo==="pagamento" && !q.isento && q.pid===x.pid; });
  if(!x.internoId || !Array.isArray(x.linhas)) return [];
  var pts = (previa && previa.partes) || [];
  return x.linhas.map(function(i, n){ var q = l.linhas[i], pt = pts[n];
    return q && (q.tipo==="pagamento" || q.tipo==="brinde") && !q.isento && !(pt && pt.forma==="desconto") && (q.partes||[]).length>0 ? q : null; }).filter(Boolean); }

// PEDIDO SEM LINHA (20/12/2026, rodada DIRECIONAR): o pedido ativo cujo pagamento não está no lançamento do acerto NÃO herda o "conferido" do acerto.
//  representante: o lançamento tem linhas com código (pid) e nenhuma é a deste pedido (mesma regra de comprovante-vinculo.js, pedidoSemLinhaNoLancamento);
//  atendimento interno (sem pid): o pedido guarda posições (x.linhas) e nenhuma delas existe mais no lançamento.
export function pedidoSemLinha(x, l){
  if(!x || x.status==="cancelado" || !l || !Array.isArray(l.linhas)) return false;
  if(x.origem==="rep" && x.pid) return pedidoSemLinhaNoLancamento(x, l);
  if(x.internoId && Array.isArray(x.linhas) && x.linhas.length) return x.linhas.every(function(i){ return !l.linhas[i]; });
  return false; }

export function etapaPedidoFila(x, l, previa){
  var qs = linhasDoPedidoFila(x, l, previa), inc = x && x.comprovanteIncorreto ? x.comprovanteIncorreto.nome : "";
  var todas = function(fn){ return qs.length>0 && qs.every(function(q){ return (q.partes||[]).length>0 && q.partes.every(fn); }); };
  // 20/12/2026: antes, o pedido da fila sem linha no lançamento virava Confirmado só porque o acerto estava conferido (a correção anterior do mesmo dia cobria só o pedido já direcionado)
  if((l && l.conferido && !pedidoSemLinha(x, l)) || todas(function(p){ return !!p.ok; })) return 3;
  if(todas(function(p){ return !!p.ok || compValido(p.comprovante, inc); })) return 2;
  return 0; }

// ── ETAPA DE QUALQUER PEDIDO (20/12/2026). A MESMA regra da tela (pages/DirecionarPix.js, etapaAuto), agora em peça pura para a tela, o servidor, o robô e os testes usarem uma conta só.
// O que depende de outros módulos entra pronto em ctx (a peça não lê nada):
//   ctx.previa             = pedido com a isenção automática aplicada (dpPreviaAuto), só para pedido do atendimento interno na fila;
//   ctx.link               = {vivo, pago} da solicitação de link do pedido (setor de links); sem link, não informar;
//   ctx.confirmadoNoResumo = true quando TODAS as partes do pedido estão confirmadas no Resumo de pagamentos (posicao-fornecedor.js, pedidoConfirmadoNoResumo);
//   ctx.subsInformadas     = false quando alguma linha do topo do acerto ainda está sem informação (subsDe da tela).
// Retorno: 0 Na fila · 1 Direcionados · 2 Conferência · 3 Confirmados. O comprovante sozinho nunca confirma; pedido sem linha nunca herda o Confirmado do acerto.
var informado = function(x, l){ if(!l || !Array.isArray(l.linhas)) return false;
  var pays = l.linhas.filter(function(q){ return q && q.tipo==="pagamento" && !q.isento && !(x && x.origem==="rep" && x.pid && q.pid && q.pid!==x.pid); });
  return pays.every(function(q){ var ps = q.partes || []; return ps.length>0 && ps.every(function(p){ return !!p.ok || !!p.comprovante; }); }); };
var temCompMaq = function(x, l){ if(x.comprovante && x.comprovante.nome) return true;
  var qs = l && x.pid ? (l.linhas||[]).filter(function(q){ return q && q.pid===x.pid && !q.isento; }) : [];
  return qs.length>0 && qs.every(function(q){ return (q.partes||[]).length>0 && q.partes.every(function(p){ return !!p.ok || !!p.comprovante; }); }); };
export function etapaPedido(x, l, ctx){
  var c = ctx || {}; if(!x) return 0;
  if(c.link && c.link.vivo && !(l && l.conferido)) return c.link.pago ? 2 : 1;
  if(x.status==="fila") return etapaPedidoFila(x, l, x.pid ? null : (c.previa || null));
  if(l && l.conferido && !pedidoSemLinha(x, l)) return 3;
  if(x.status==="direcionado" && c.confirmadoNoResumo) return 3;
  if(x.auto && (x.ls||[]).length && x.ls.every(function(q){ return (q.partes||[]).length>0 && q.partes.every(function(p){ return !!p.ok; }); })) return 2;
  if(x.semDirecionamento) return x.forma==="maquininha" && !temCompMaq(x, l) ? 1 : 2;
  var pronto = x.internoId || x.auto
    ? !!(l && (informado(x, l) || (l.etapaComprovantes && l.finalizado && !l.viaConfere)))
    : !!(l && x.pid && l.linhas.some(function(q){ return q && q.tipo==="pagamento" && !q.isento && q.pid===x.pid; })
      ? (informado(x, l) || !!(x.comprovante && x.comprovante.nome && l.linhas.some(function(q){ return q && q.pid===x.pid && (q.partes||[]).length===1 && !(q.partes[0].ok); })))
      : (x.comprovante || informado(x, l)));
  if(pronto && l && x.status==="direcionado" && c.subsInformadas===false) pronto = false;
  return pronto ? 2 : 1; }
// etapa movida à mão (etapaManual, só a direção) vale sobre a automática, menos sobre Confirmados: Confirmados só entra e sai pelas operações oficiais
export function etapaEfetiva(x, l, ctx){ var a = etapaPedido(x, l, ctx), m = x && x.etapaManual; return m && a!==3 && m.et>=0 && m.et<=2 ? m.et : a; }

// ── LINHAS QUE O "CONFIRMAR" DE UM PEDIDO PODE TOCAR (20/12/2026): só as linhas DESTE pedido. Devolve as posições no lançamento.
// Fica de fora: linha isenta, linha sem parte, a parte do brinde que a isenção automática isenta (previa), linha de outro pedido (outro pid, ou posição fora de x.linhas no atendimento interno)
// e a linha de brinde que não é deste pedido (antes, confirmar um pagamento confirmava junto todas as linhas de brinde do acerto).
export function linhasAConfirmar(x, l, previa){
  if(!x || !l || !Array.isArray(l.linhas) || pedidoSemLinha(x, l)) return [];
  // Item automático da tela (x.auto: lançamento sem pedido no Direcionar): a tela já separou as linhas DELE em x.ls (as que nenhum pedido ativo cobre e que têm conta).
  // Confirmar o item marca só essas posições (achadas em x.lf, valem também numa cópia do mesmo acerto). Sem a lista, ou com linha que não é deste lançamento: a regra de antes.
  if(x.auto && Array.isArray(x.ls) && x.lf && Array.isArray(x.lf.linhas)){
    var pos = x.ls.map(function(q){ return x.lf.linhas.indexOf(q); });
    if(pos.every(function(i){ return i>=0 && i<l.linhas.length; }))
      return pos.filter(function(i){ var q = l.linhas[i]; return q && !q.isento && (q.partes||[]).length && q.tipo==="pagamento"; }).sort(function(a, b){ return a-b; }); }
  var interno = !!x.internoId && Array.isArray(x.linhas), pts = (previa && previa.partes) || [], out = [];
  l.linhas.forEach(function(q, i){
    if(!q || q.isento || !(q.partes||[]).length || (q.tipo!=="pagamento" && q.tipo!=="brinde")) return;
    if(interno){ var n = x.linhas.indexOf(i); if(n<0 || (pts[n] && pts[n].forma==="desconto")) return; }
    else if(x.origem==="rep" && x.pid){ if(q.pid ? q.pid!==x.pid : q.tipo==="brinde") return; }
    else if(q.tipo==="brinde") return;
    out.push(i); });
  return out; }
