// Sorelly Admin · montagem — domain/direcionar-confirmar.js
// O QUE OS DOIS BOTÕES "CONFIRMAR" DO DIRECIONAR PODEM FAZER (20/12/2026, rodada DIRECIONAR). Peça pura: sem tela, sem banco, não muda o estado. A tela (pages/DirecionarPix.js) e os testes usam a mesma conta.
//  1) linhasDoConfirmar: quais linhas do lançamento o Confirmar de UM pagamento marca como conferidas (só as dele);
//  2) recusaAoDirecionar: o motivo pelo qual o Direcionar recusaria os destinos escolhidos, perguntado ANTES de despachar (a tela não apaga o rascunho nem pula de pedido quando há recusa);
//  3) contaSemRepetir: o texto da conta de uma parte antiga, sem segmento repetido, só para mostrar.
//  4) recusaDaAcao: o motivo pelo qual o Direcionar recusaria UMA ação (pagamento já realizado, isenção), perguntado antes de despachar (a tela não fecha o formulário quando há recusa);
//  5) parteComContaEscolhida: a parte do pagamento com a conta escolhida na linha, já com a referência do destino (destinoId) certa.

import { linhasAConfirmar } from "@/apps/montagem/domain/etapa-fila";
import { dpReduz } from "@/apps/montagem/domain/direcionar-pix";
import { limiteAoDirecionar } from "@/apps/montagem/domain/limite-fornecedor";
import { faltaCarregar } from "@/apps/montagem/domain/direcionar-modulos";
import { semIdentidadeAntiga } from "@/apps/montagem/lib/conta-identidade";

// LINHAS DO CONFIRMAR. Pedido do Direcionar = a regra de etapa-fila.js (linhasAConfirmar): só as linhas DESTE pedido; o brinde de outro pedido fica de fora.
// Item automático da tela (x.auto: lançamento sem pedido no Direcionar) = as mesmas linhas de pagamento de antes, mais o brinde que NÃO tem pedido ativo como dono
// (sem isso ninguém confirmaria esse brinde e o acerto nunca ficaria conferido). O brinde que é de um pedido ativo fica com o pedido dele.
// cobertos = o que os pedidos ativos (fila e direcionado) já cobrem, no formato da tela: {"<internoId>#<posição>":1, "<internoId>#*":1, "pid#<código>":1}.
// Devolve as posições no lançamento, em ordem.
export function linhasDoConfirmar(x, l, previa, cobertos){
  var idx = linhasAConfirmar(x, l, previa);
  if(!x || !x.auto || !l || !Array.isArray(l.linhas)) return idx;
  var cob = cobertos || {}, int = l.internoId || x.internoId || "";
  l.linhas.forEach(function(q, i){
    if(!q || q.tipo!=="brinde" || q.isento || !(q.partes||[]).length || idx.indexOf(i)>=0) return;
    if((int && (cob[int+"#"+i] || cob[int+"#*"])) || (q.pid && cob["pid#"+q.pid])) return;
    idx.push(i); });
  return idx.sort(function(a, b){ return a-b; }); }

// CONTA SEM REPETIR (só para MOSTRAR): parte antiga gravada como "X · X" aparece como "X". O dado gravado não muda.
// Contas juntas ("A + B") são limpas uma a uma, para o CNPJ da segunda conta não sumir. Maiúscula, minúscula e acento diferentes contam como o mesmo texto.
var semAcentoCaixa = function(t){ return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim(); };
export function contaSemRepetir(txt){
  return String(txt==null ? "" : txt).split(" + ").map(function(conta){ var vistos = {}, out = [];
    conta.split(" · ").forEach(function(sg){ var t = sg.trim(), k = semAcentoCaixa(t); if(!t || vistos[k]) return; vistos[k] = 1; out.push(t); });
    return out.join(" · "); }).filter(Boolean).join(" + "); }

// RECUSA AO DIRECIONAR. Faz a mesma conta do reducer (state/reducer.js, case "DP": "divisao" e depois "confirma"), numa cópia, sem gravar nada:
// destino pequeno sem Itaú Marco PJ, pedido que já tem pagamento recebido, soma que não fecha, conta que não recebe Pix novo e módulo ainda sem ler do servidor (direcionar-modulos.js).
// Devolve o texto do motivo, ou "" quando o Direcionar aceita. Não muda s.
export function recusaAoDirecionar(s, id, divisoes, por){
  var r1 = dpReduz(s, {type:"DP", op:"divisao", id:id, divisoes:divisoes||[]});
  if(!(r1 && r1.patch && r1.patch.dp)) return (r1 && r1.msg) || "Não deu para guardar os destinos deste pedido.";
  var s1 = Object.assign({}, s, {dp:r1.patch.dp}), r2 = dpReduz(s1, {type:"DP", op:"confirma", id:id, por:por});
  if(!(r2 && r2.patch && r2.patch.dp)) return (r2 && r2.msg) || "Não deu para direcionar este pedido.";
  var p = r2.patch.dp.pix.find(function(z){ return z.id===id; }), f = p && p.status==="direcionado" ? faltaCarregar(p, (s.cp && s.cp.destinos) || []) : null;
  if(f) return f.msg;
  return p && p.status==="direcionado" ? limiteAoDirecionar(s, p) : ""; }   // 22/12/2026 (Lucas, acerto 001261): valor acima do disponível do fornecedor ou prestador: a mesma regra do servidor, dita antes de enviar

// RECUSA DE UMA AÇÃO (20/12/2026, rodada DIRECIONAR). A mesma conta do reducer (state/reducer.js, case "DP") para UMA ação, numa cópia, sem gravar nada:
// o Direcionar recusa (pedido fora da fila, valor acima do saldo, data no futuro, conta que falta, isenção fora do brinde...) ou a ação fecha o pedido pelo saldo e falta ler um módulo do servidor.
// acao = a ação sem o "type" ({op:"realizado", id, ...} ou {op:"isentar", id, ...}). Devolve o texto do motivo, ou "" quando a ação é aceita ou não tem nada a fazer. Não muda s.
var FECHA_PELO_SALDO = ["realizado", "isentar", "isenta_brinde_auto", "efetiva_isencao", "concluir_saldo"];
export function recusaDaAcao(s, acao){
  var a = Object.assign({}, acao, {type:"DP"}), r = dpReduz(s, a);
  if(!(r && r.patch && r.patch.dp)) return (r && r.msg) || "";
  if(FECHA_PELO_SALDO.indexOf(a.op)<0) return "";
  var dest = (s.cp && s.cp.destinos) || [], f = null;
  ((a.ids && a.ids.length) ? a.ids : [a.id]).forEach(function(idz){ var p = f ? null : r.patch.dp.pix.find(function(z){ return z.id===idz; }); if(p && p.status==="direcionado" && p.fechadoPorSaldo) f = faltaCarregar(p, dest); });
  return f ? f.msg : ""; }

// CONTA ESCOLHIDA NA LINHA (20/12/2026, rodada DIRECIONAR, pedido A2 5.4). A tela gravava só o TEXTO da conta na parte; a referência do destino (destinoId) ficava a antiga
// e o reconhecimento do comprovante passava a comparar com o destino errado. Agora a parte sai com o texto e a referência do destino escolhido.
// Quando o texto MUDA, a identidade e a instrução do Pix da conta anterior saem junto (lib/conta-identidade.js, a mesma regra da troca de conta pelo Financeiro).
// Valor, comprovante e confirmação não mudam. Não altera p.
export function parteComContaEscolhida(p, destinoId, rotulo){
  var txt = String(rotulo==null ? "" : rotulo), n = String((p && p.descricao) || "")!==txt ? semIdentidadeAntiga(p || {}) : Object.assign({}, p);
  n.descricao = txt; if(destinoId!=null && destinoId!=="") n.destinoId = destinoId; else delete n.destinoId;
  return n; }
