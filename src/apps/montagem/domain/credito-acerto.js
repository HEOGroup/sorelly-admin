// Sorelly Admin — domain/credito-acerto.js
// CRÉDITO DE PAGAMENTO A MAIS (decisão da diretoria, 05/12/2026; auditoria dos acertos, item D4).
// PURO (sem React, sem navegador): a calculadora, o servidor e os testes usam as mesmas funções.
//
// Regra aprovada:
//  1. Todo valor EFETIVAMENTE pago a mais num acerto vira crédito para o próximo acerto da MESMA revendedora.
//  2. Só pagamento CONFIRMADO gera crédito. Pagamento informado e ainda não confirmado aparece como "aguardando" e não pode ser usado.
//  3. O crédito é FINANCEIRO: reduz o valor a pagar. Não mexe na venda, na faixa, na comissão nem na tabela do brinde (domain/acerto-derivado.js, form.creditoPagamento).
//  4. Nada é guardado à parte: o crédito NASCE da conta do acerto de origem (pago confirmado − devido) e é CONSUMIDO pelo registro do acerto que o usa
//     (registro.creditoPagamento = {usado, itens:[{origemId, valor}]}). Saldo = valor − soma dos usos. Por isso o mesmo crédito não pode ser usado duas vezes.
//  5. Origem, valor, saldo, utilização e histórico saem de creditosPagamento().
//
// PONTOS DE INTEGRAÇÃO (outra sessão: Pagamentos automáticos, Direcionar e integração financeira):
//  a) "Confirmado" é decidido por quem confirma o dinheiro. Aqui vale o padrão conservador de pagamentoConfirmado(); a tela passa ctx.confirmado(r, p, i)
//     com a situação real do pedido no Direcionar (true/false). Sem resposta (undefined) vale o padrão.
//  b) Acerto gravado em duplicidade pelo Atendimento interno (auditoria, D3): só o PRIMEIRO registro de cada atendimento (internoId) conta. O repetido não gera crédito.
import { devidoDe, valorLinha, ehLoja, creditoUsadoDe, r2 } from "@/apps/montagem/domain/comissoes";

function nomeIgual(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }
function ordem(a, b){ var ka = String(a.data||"")+" "+String(a.hora||"")+" "+String(a.id||""), kb = String(b.data||"")+" "+String(b.hora||"")+" "+String(b.id||""); return ka<kb ? -1 : ka>kb ? 1 : 0; }

// Acertos válidos da revendedora, do mais antigo para o mais novo, sem teste, sem cancelado e sem o repetido do mesmo atendimento interno.
function acertosDaRevendedora(acertos, rev){
  var n = nomeIgual(rev), vistos = {}; if(!n) return [];
  return (acertos||[]).filter(function(r){ return r && r.tipo==="acerto" && r.id && !r.cancelado && !r.demo && !r.teste19 && nomeIgual(r.rev)===n; }).slice().sort(ordem)
    .filter(function(r){ if(!r.internoId) return true; if(vistos[r.internoId]) return false; vistos[r.internoId] = 1; return true; });
}

// Pagamento confirmado? ctx.confirmado (integração financeira) responde primeiro. Padrão conservador, sem ela:
// OK do financeiro na linha (r.fin[i].ts) · marca de confirmação gravada no pagamento · dinheiro conferido na empresa (recebimento.ok). Pedido de conta sem pagamento (solicitacao) nunca é pago.
function pagamentoConfirmado(r, p, i, ctx){
  if(!p || p.solicitacao) return false;
  if(ctx && typeof ctx.confirmado==="function"){ var c = ctx.confirmado(r, p, i); if(c===true || c===false) return c; }
  var f = (r.fin||{})[i]; if(f && f.ts) return true;
  if(p.confirmado===true || p.confirmadoEm) return true;
  if(p.forma==="dinheiro") return !!(r.recebimento && r.recebimento.ok);
  return false;
}
// Quanto do acerto está pago, só com o confirmado e com tudo que foi informado. Mesma base de pagoDe (comissoes.js): sem "acerto com loja", menos o que quitou dívida antiga, mais o crédito usado.
function pagoDoAcerto(r, ctx){
  var conf = 0, inf = 0;
  (r.pagamentos||[]).forEach(function(p, i){ if(!p || p.solicitacao || ehLoja(r, p)) return; var v = valorLinha(r, i)||0; inf += v; if(pagamentoConfirmado(r, p, i, ctx)) conf += v; });
  var fora = (r.abatidoDivida||0) - creditoUsadoDe(r);
  return {confirmado:Math.max(0, r2(conf-fora)), informado:Math.max(0, r2(inf-fora))};
}
// Sobra do acerto: o que passou do devido. confirmada = vira crédito · aguardando = pago a mais ainda sem confirmação (não pode ser usado).
function sobraDoAcerto(r, ctx){
  var dev = devidoDe(r), pg = pagoDoAcerto(r, ctx), conf = Math.max(0, r2(pg.confirmado-dev)), inf = Math.max(0, r2(pg.informado-dev));
  return {devido:dev, confirmada:conf, aguardando:Math.max(0, r2(inf-conf))};
}

// Lista dos créditos da revendedora, com origem, valor, usado, saldo e histórico de uso.
// opt: {ctx, exceto (id do acerto em edição: não conta como origem nem como uso), desde ("AAAA-MM-DD": só acertos de origem a partir desta data)}
function creditosPagamento(acertos, rev, opt){
  opt = opt || {}; var lista = acertosDaRevendedora(acertos, rev).filter(function(r){ return r.id!==opt.exceto; }), usos = {};
  lista.forEach(function(r){ (((r.creditoPagamento||{}).itens)||[]).forEach(function(x){ if(!x || !x.origemId || !(x.valor>0)) return; (usos[x.origemId] = usos[x.origemId] || []).push({acertoId:r.id, data:r.data||"", valor:r2(x.valor)}); }); });
  return lista.filter(function(r){ return !opt.desde || String(r.data||"")>=opt.desde; }).map(function(r){
    var s = sobraDoAcerto(r, opt.ctx), u = usos[r.id] || [], usado = r2(u.reduce(function(t, x){ return t+x.valor; }, 0));
    return {origemId:r.id, data:r.data||"", rep:r.rep||"", devido:s.devido, valor:s.confirmada, aguardando:s.aguardando, usado:usado, saldo:Math.max(0, r2(s.confirmada-usado)), usos:u};
  }).filter(function(c){ return c.valor>0.004 || c.aguardando>0.004 || c.usado>0.004; });
}
function creditoPagamentoDisponivel(acertos, rev, opt){ return r2(creditosPagamento(acertos, rev, opt).reduce(function(t, c){ return t+c.saldo; }, 0)); }
function creditoPagamentoAguardando(acertos, rev, opt){ return r2(creditosPagamento(acertos, rev, opt).reduce(function(t, c){ return t+c.aguardando; }, 0)); }

// Itens para o formulário do acerto (form.creditoPagamento.itens): do crédito mais antigo para o mais novo, até "maximo" (sem maximo = todo o saldo).
function itensParaUsar(creditos, maximo){
  var falta = maximo!=null ? Math.max(0, r2(maximo)) : null, out = [];
  (creditos||[]).filter(function(c){ return c.saldo>0.004; }).forEach(function(c){ if(falta!==null && falta<=0.004) return; var v = falta===null ? c.saldo : Math.min(c.saldo, falta); if(falta!==null) falta = r2(falta-v); out.push({origemId:c.origemId, valor:r2(v)}); });
  return out;
}
// Última conferência antes de gravar (tela e servidor): cada item tem origem da mesma revendedora, sem origem repetida e sem passar do saldo. Devolve {ok, erros:[texto]}.
function validarUsoCredito(acertos, rev, itens, opt){
  var creditos = creditosPagamento(acertos, rev, opt), porId = {}, vistos = {}, erros = [];
  creditos.forEach(function(c){ porId[c.origemId] = c; });
  (itens||[]).forEach(function(x){
    if(!x || !(x.valor>0.004)) return;
    if(vistos[x.origemId]){ erros.push("Crédito repetido no mesmo acerto ("+x.origemId+")."); return; } vistos[x.origemId] = 1;
    var c = porId[x.origemId];
    if(!c){ erros.push("Crédito sem origem nesta revendedora ("+x.origemId+")."); return; }
    if(x.valor>c.saldo+0.009) erros.push("Crédito acima do saldo ("+x.origemId+"): saldo "+c.saldo.toFixed(2).replace(".", ",")+", pedido "+Number(x.valor).toFixed(2).replace(".", ",")+".");
  });
  return {ok:!erros.length, erros:erros};
}

export { acertosDaRevendedora, pagamentoConfirmado, pagoDoAcerto, sobraDoAcerto, creditosPagamento, creditoPagamentoDisponivel, creditoPagamentoAguardando, itensParaUsar, validarUsoCredito };
