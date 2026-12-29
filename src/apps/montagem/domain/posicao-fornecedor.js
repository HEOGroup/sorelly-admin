// Sorelly Admin · montagem — domain/posicao-fornecedor.js
// REGRA COMUM DE FORNECEDORES E PRESTADORES (Marcus, 20/12/2026; primeiro caso de validação: Pontual).
// Uma janela de pagamento tem: negociado, ajustes, compensação das maquininhas, e Pix em três etapas (Direcionado, Conferência, Confirmado).
//   dívida          = negociado − ajustes − maquininha                (a compensação das maquininhas da Pontual continua valendo, como no Resumo)
//   saldo devedor   = dívida − confirmados                            (só confirmado abate a dívida, uma única vez)
//   disponível      = saldo devedor − conferência − direcionados      (o que está em Conferência ou Direcionado RESERVA o valor)
// Exemplo: dívida 1.000, confirmados 300, conferência 200, direcionados 150 → saldo devedor 700, disponível 350.
// Só LÊ: nada é gravado. Cancelar, desfazer ou trocar destino muda as etapas e a reserva é recalculada por esta mesma conta.
var r2 = function(n){ return Math.round((Number(n) || 0)*100)/100; };

// o = {negociado, ajustes, maquininha, direcionados, conferencia, confirmados, creditoUsado}
// creditoUsado (29/12/2026) = crédito de pago a mais REGISTRADO como usado nesta obrigação (conta corrente da Point): abate a dívida uma vez, como os ajustes, com nome próprio. Sem registro = 0 = a conta de sempre.
export function posicaoCiclo(o){
  o = o || {};
  var neg = r2(o.negociado), aj = r2(o.ajustes), mq = r2(o.maquininha), d = r2(o.direcionados), c = r2(o.conferencia), ok = r2(o.confirmados), cu = r2(Math.max(0, o.creditoUsado));
  var divida = r2(neg-aj-mq-cu), saldo = r2(divida-ok), disp = r2(Math.max(0, saldo-c-d));
  return {negociado:neg, ajustes:aj, maquininha:mq, creditoUsado:cu, divida:divida, direcionados:d, conferencia:c, confirmados:ok, saldoDevedor:saldo, credito:saldo<-0.005 ? r2(-saldo) : 0, reservado:r2(c+d), disponivel:disp,
    reservadoAlem: r2(Math.max(0, r2(c+d)-Math.max(0, saldo))),   // quanto da reserva passa do saldo devedor (sempre mostrado; nunca some no "disponível 0")
    acimaDoSaldo: r2(c+d) > Math.max(0, saldo)+0.005};   // reservou mais do que a dívida: precisa de revisão
}
export function somarPosicoes(lista){
  var t = {negociado:0, ajustes:0, maquininha:0, direcionados:0, conferencia:0, confirmados:0, creditoUsado:0};
  (lista || []).forEach(function(p){ if(!p) return; Object.keys(t).forEach(function(k){ t[k] += Number(p[k]) || 0; }); });
  return posicaoCiclo(t);
}
// texto da composição do saldo (title da célula e relatório)
export function composicaoTexto(p){
  var m = function(v){ return "R$ "+(Math.abs(v) < 0.005 ? 0 : v).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); };
  var l = ["Negociado "+m(p.negociado)];
  if(p.ajustes > 0.005) l.push("Ajustes −"+m(p.ajustes));
  if(p.maquininha > 0.005) l.push("Maquininha −"+m(p.maquininha));
  if(p.creditoUsado > 0.005) l.push("Crédito utilizado −"+m(p.creditoUsado));
  l.push("Dívida "+m(p.divida), "Confirmados −"+m(p.confirmados), "Saldo devedor "+m(p.saldoDevedor), "Conferência −"+m(p.conferencia), "Direcionados −"+m(p.direcionados), "Disponível para direcionar "+m(p.disponivel));
  if(p.reservadoAlem > 0.005) l.push("Reservado além do saldo "+m(p.reservadoAlem));
  if(p.credito > 0.005) l.push("Crédito (pago a mais) "+m(p.credito));
  return l.join(" · ");
}
// pode direcionar este valor? Acima do disponível só com autorização explícita (autorizado = true). Serve à tela e ao servidor.
export function avaliarDirecionamento(pos, valor, autorizado){
  var v = r2(valor), disp = pos ? pos.disponivel : 0;
  if(!(v > 0)) return {ok:false, motivo:"valor", max:disp, excesso:0};
  if(v <= disp + 0.005) return {ok:true, max:disp, excesso:0};
  return autorizado ? {ok:true, max:disp, excesso:r2(v-disp), autorizado:true} : {ok:false, motivo:"acima", max:disp, excesso:r2(v-disp)};
}

// CONCILIAÇÃO DIRECIONAR × RESUMO (mesma regra nas duas telas). Nunca "vale a etapa mais avançada": divergência de valor, beneficiário ou conta é sinalizada.
// l = lançamento do pf; d = {et, mao, valor, conta} da divisão no Direcionar (ou null); leit = leitura do comprovante {valor, beneficiario:{doc,nome}} (opcional); benefOk = (leitura) → true/false/null
export function avisosDivergencia(l, d, leit, benefOk){
  var av = [], rs = function(n){ return r2(n).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); };   // 1.700,00 (com o ponto de milhar)
  if(l && d && d.valor != null && Math.abs((Number(l.valor) || 0)-(Number(d.valor) || 0)) > 0.009) av.push({tipo:"valor", txt:"Valor do Direcionar R$ "+rs(d.valor)+" difere do lançamento R$ "+rs(l.valor)});
  if(l && d && d.conta && l.conta && l.conta !== "—" && String(d.conta).toLowerCase() !== String(l.conta).toLowerCase()) av.push({tipo:"conta", txt:"Conta do Direcionar ("+d.conta+") difere do lançamento ("+l.conta+")"});
  if(l && leit && leit.valor != null && Math.abs((Number(l.valor) || 0)-(Number(leit.valor) || 0)) > 0.009) av.push({tipo:"valor", txt:"Valor do comprovante R$ "+rs(leit.valor)+" difere do lançamento R$ "+rs(l.valor)});
  if(leit && typeof benefOk === "function" && benefOk(leit) === false) av.push({tipo:"beneficiario", txt:"Beneficiário do comprovante ("+((leit.beneficiario && leit.beneficiario.nome) || "?")+") não é o do fornecedor"});
  return av;
}
// etapa única de um pagamento ligado nas duas telas
//  • sem divergência: confirmado em QUALQUER das duas telas = Confirmado nas duas (correspondência inequívoca: mesmo valor);
//  • com divergência: confirmação do Direcionar não abate sozinha (fica em Conferência, sinalizada); a conferência explícita do Financeiro (l.conferido) continua valendo, sinalizada.
export function etapaConciliada(l, d, avisos, comp){
  var conf = !!(l && (l.auto || l.conferido)), dir3 = !!(d && d.et === 3), temAviso = !!(avisos && avisos.length);
  if(conf) return {etapa:3, avisos:avisos || []};
  if(dir3) return temAviso ? {etapa:2, avisos:avisos} : {etapa:3, avisos:[]};
  if(d) return {etapa:(d.mao ? d.et : Math.max(d.et, comp ? 2 : 1)), avisos:avisos || []};
  return {etapa:comp ? 2 : 1, avisos:avisos || []};
}
// ESTADO DE CADA PARTE de um pagamento dividido (fornecedor, família, empresa e outras), pelo livro onde ela é confirmada (20/12/2026):
//   pf  = lançamento do fornecedor/prestador em Negociações (origemPix id#k, conferido);   ff = Pix do Financeiro familiar (origemDirecionar id#k, auditoria CONFIRMADO);
//   sem = a parte não tem livro no Resumo (empresa/CNPJ, representante, conta sem vínculo): só o Direcionar a confirma, então o pedido não fecha pelo Resumo.
// Cada parte abate a SUA obrigação uma única vez: o abatimento é a linha do livro dela (a origem id#k não se repete). Uma parte com vários lançamentos (Pix cortado em ~n) conta como uma só.
// ledgerFF = {"id#k": [ff.pix...]}. Devolve [{k, livro, confirmada, aviso}].
export function estadoPartes(divisoesPix, lancPorOrigem, idPedido, avisosPorOrigem, ledgerFF){
  return (divisoesPix || []).map(function(d, k){ var o = idPedido+"#"+k, ls = (lancPorOrigem && lancPorOrigem[o]) || [], fs = (ledgerFF && ledgerFF[o]) || [], av = (avisosPorOrigem && avisosPorOrigem[o]) || [];
    if(ls.length) return {k:k, livro:"pf", confirmada:ls.every(function(x){ return !!x.conferido; }) && !av.length, aviso:av.length > 0};
    if(fs.length) return {k:k, livro:"ff", confirmada:fs.every(function(x){ return x.auditoria === "CONFIRMADO"; }), aviso:fs.some(function(x){ return /^DIV/.test(String(x.auditoria || "")) || x.auditoria === "REJEITADO"; })};
    return {k:k, livro:"sem", confirmada:false, aviso:false}; }).filter(function(p){ var d = divisoesPix[p.k]; return !(d && d.valor != null && !(Number(d.valor) > 0)); });   // divisão zerada não é parte (o índice k continua o da gravação)
}
// o pedido do Direcionar (várias divisões/partes) só vira Confirmado no Direcionar quando TODAS as partes estão ligadas, sem divergência e confirmadas no livro delas
export function pedidoConfirmadoNoResumo(divisoesPix, lancPorOrigem, idPedido, avisosPorOrigem, ledgerFF){
  var ps = estadoPartes(divisoesPix, lancPorOrigem, idPedido, avisosPorOrigem, ledgerFF); if(!ps.length) return false;
  return ps.every(function(p){ return p.confirmada && !p.aviso; });
}
