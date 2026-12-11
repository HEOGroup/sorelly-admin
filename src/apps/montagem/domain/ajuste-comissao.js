// Sorelly Admin · montagem — domain/ajuste-comissao.js
// AJUSTE DE COMISSÃO PELA DIFERENÇA DE BRINDE (pedido da direção, 09/12/2026). PEÇA PURA: só calcula e confere. Não grava nada, não lê banco, não muda venda, brinde nem pagamento.
// A representante às vezes paga um valor diferente do calculado por causa de brindes. A direção pode, por AÇÃO EXPLÍCITA em Editar acerto, ajustar a comissão da revendedora
// para o valor devido coincidir com o valor efetivamente pago e comprovado:
//   pagou MAIS que o devido  → a comissão cai na mesma quantia (o devido sobe até o pago);
//   pagou MENOS que o devido → a comissão sobe na mesma quantia (o devido cai até o pago).
// Conta: comissaoAjustada = comissaoOriginal − (pago − devido) · novoDevido = devido + (comissaoOriginal − comissaoAjustada) = pago.
// Nunca esconde divergência bancária, duplicidade, outro débito ou valor sem comprovante; nunca passa dos limites oficiais; sem permissão ou motivo, vira PENDÊNCIA (ok:false), nunca fecha à força.
// Quem liga isto ao registro do acerto (gravação, comissoes.js, Consolidado) depende de decisão da direção: ver docs/DECISOES.md (09/12/2026).
var c2 = function(n){ return Math.round((Number(n)||0)*100); };          // reais → centavos
var r2 = function(cent){ return Math.round(cent)/100; };                  // centavos → reais

// e = { comissaoOriginal, valorDevido, pagoComprovado, comprovado, atribuivelComissao, confirmadaPelaDirecao, motivo, por, ts,
//       comissaoMin (padrão 0), comissaoMax (limite oficial da faixa; obrigatório), diferencaBrinde (a diferença do acerto, para o teto do ajuste),
//       divergenciaBancaria, duplicidade, outroDebito }
export function calcularAjusteComissao(e){
  e = e || {};
  var pend = function(m){ return {ok:false, pendencia:true, erro:m}; };
  if(!e.confirmadaPelaDirecao) return pend("O ajuste só acontece por ação explícita da direção em Editar acerto.");
  if(!String(e.motivo||"").trim()) return pend("Escreva o motivo do ajuste de comissão.");
  if(!e.atribuivelComissao) return pend("Marque que a diferença é atribuível à comissão (brindes). Sem isso, nada é ajustado.");
  if(e.divergenciaBancaria || e.duplicidade || e.outroDebito) return pend("Há divergência bancária, duplicidade ou outro débito: resolva isso antes. O ajuste não pode escondê-los.");
  if(!e.comprovado || !(c2(e.pagoComprovado)>0)) return pend("O valor pago precisa estar informado e comprovado.");
  if(!(e.comissaoMax>0)) return pend("Falta o limite oficial da comissão desta faixa. Não dá para ajustar sem ele.");
  var com0 = c2(e.comissaoOriginal), devido = c2(e.valorDevido), pago = c2(e.pagoComprovado), dif = pago-devido;
  if(!(com0>=0) || !(devido>=0)) return pend("Comissão original ou valor devido inválido.");
  if(dif===0) return {ok:true, igual:true, diferenca:0, comissaoOriginal:r2(com0), comissaoAjustada:r2(com0), novoValorDevido:r2(devido), classificarComoDiferencaBrinde:false};
  var teto = e.diferencaBrinde!=null ? c2(e.diferencaBrinde) : null;
  if(teto!=null && Math.abs(dif)>teto) return pend("A diferença de R$ "+r2(Math.abs(dif)).toFixed(2).replace(".", ",")+" é maior que a diferença de brinde do acerto. Só a parte dos brindes pode ir para a comissão.");
  var nova = com0-dif;   // pagou mais (dif>0): comissão cai; pagou menos (dif<0): comissão sobe
  var min = c2(e.comissaoMin||0), max = c2(e.comissaoMax);
  if(nova<min) return pend("A comissão ajustada ficaria abaixo do mínimo permitido. Apresente a pendência: o acerto não fecha à força.");
  if(nova>max) return pend("A comissão ajustada passaria do limite oficial da faixa. Apresente a pendência: o acerto não fecha à força.");
  var novoDevido = devido+(com0-nova);
  if(novoDevido!==pago) return pend("O cálculo não fechou com o valor pago. Nada foi ajustado.");
  return {ok:true, igual:false, diferenca:r2(dif), comissaoOriginal:r2(com0), comissaoAjustada:r2(nova), novoValorDevido:r2(novoDevido), classificarComoDiferencaBrinde:false,
    historico:{por:String(e.por||""), ts:e.ts||Date.now(), motivo:String(e.motivo).trim().slice(0, 300), antes:{comissao:r2(com0), valorDevido:r2(devido)}, depois:{comissao:r2(nova), valorDevido:r2(novoDevido)}, pago:r2(pago)}};
}
