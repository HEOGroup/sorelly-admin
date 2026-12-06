// Sorelly Admin · montagem — domain/credito-tela.js
// CRÉDITOS NA CALCULADORA DE ACERTOS (decisões da diretoria de 05/12/2026): o que a tela mostra e como a escolha da representante fica guardada.
// Arquivo puro (sem tela, sem estado, sem banco): serve para a calculadora da representante e para a do Atendimento interno. A conta continua no motor (domain/acerto-derivado.js).
//  · Crédito de garantia: vem sozinho do setor Garantia. A representante escolhe Usar ou Não usar (form.garantiaNaoUsar). Usado, desconta da VENDA.
//  · Crédito de pagamento a mais: saldo confirmado de acertos anteriores da mesma revendedora (domain/credito-acerto.js). Usado, reduz SÓ o valor a pagar (form.creditoPagamento.itens).
//  · As duas escolhas moram no formulário do acerto. Sair e voltar não perde nada: o rascunho guarda o formulário inteiro. Ao voltar, conferirAoVoltar confere o saldo de novo.
// CONTRATO DE INTEGRAÇÃO (para quem ligar nas telas):
//   var painel = painelCreditos({form, acertos, rev, garantia, aPagar, editandoId});        // o que mostrar
//   setForm(usarGarantia(form, true|false));                                                 // botão Usar / Não usar da garantia
//   setForm(usarCreditoPagamento(form, {acertos, rev, aPagar, editandoId}, true|false));     // botão Usar / Não usar do crédito
//   var c = conferirAoVoltar(form, {acertos, rev, aPagar, editandoId}); if(c.mudou) setForm(c.form);   // ao abrir o rascunho e antes de finalizar
//   aPagar = valor a pagar do acerto SEM o crédito de pagamento a mais (totalAPagar do motor com creditoPagamento vazio).
import { creditosPagamento, itensParaUsar, validarUsoCredito } from "@/apps/montagem/domain/credito-acerto";
import { garantiaNaoUsada } from "@/apps/montagem/domain/acerto-derivado";

function r2(n){ return Math.round((Number(n)||0)*100)/100; }
function soma(l, c){ return r2((l||[]).reduce(function(t, x){ return t+(Number(x && x[c])||0); }, 0)); }
function opcoes(d){ return {ctx:d.ctx, exceto:d.editandoId, desde:d.desde}; }
function itensDoForm(form){ return (((form||{}).creditoPagamento||{}).itens||[]).filter(function(x){ return x && x.origemId && Number(x.valor)>0.004; }); }

// Histórico de cada crédito: a origem (pagamento a mais confirmado), cada uso e o saldo depois de cada linha. Do mais antigo para o mais novo.
function historicoCreditos(creditos){
  var out = [];
  (creditos||[]).slice().sort(function(a, b){ return String(a.data)<String(b.data) ? -1 : String(a.data)>String(b.data) ? 1 : 0; }).forEach(function(c){
    var saldo = r2(c.valor);
    if(c.valor>0.004) out.push({origemId:c.origemId, data:c.data, tipo:"Origem", acertoId:c.origemId, valor:r2(c.valor), saldo:saldo});
    if(c.aguardando>0.004) out.push({origemId:c.origemId, data:c.data, tipo:"Aguardando", acertoId:c.origemId, valor:r2(c.aguardando), saldo:saldo});
    (c.usos||[]).slice().sort(function(a, b){ return String(a.data)<String(b.data) ? -1 : String(a.data)>String(b.data) ? 1 : 0; }).forEach(function(u){ saldo = r2(saldo-u.valor); out.push({origemId:c.origemId, data:u.data, tipo:"Uso", acertoId:u.acertoId, valor:r2(u.valor), saldo:Math.max(0, saldo)}); });
  });
  return out;
}

// O que a tela mostra. d = {form, acertos, rev, garantia (crédito disponível no setor Garantia; sem isso usa form.garantia), aPagar, editandoId, ctx, desde}
function painelCreditos(d){
  d = d || {}; var form = d.form || {}, opt = opcoes(d);
  var creditos = creditosPagamento(d.acertos, d.rev, opt), disponivel = soma(creditos, "saldo"), aguardando = soma(creditos, "aguardando");
  var itens = itensDoForm(form), pedido = soma(itens, "valor"), val = validarUsoCredito(d.acertos, d.rev, itens, opt);
  var maximo = d.aPagar!=null ? Math.min(disponivel, Math.max(0, r2(d.aPagar))) : disponivel;
  var garantia = Math.max(0, r2(d.garantia!=null ? d.garantia : form.garantia));
  return {
    garantia:{disponivel:garantia, pode:garantia>0.004, usar:garantia>0.004 && !garantiaNaoUsada(form)},
    pagamento:{creditos:creditos, disponivel:disponivel, aguardando:aguardando, maximo:r2(maximo), pode:maximo>0.004, usar:pedido>0.004, pedido:pedido, ok:val.ok && pedido<=maximo+0.009, erros:val.erros},
    historico:historicoCreditos(creditos)};
}

// Botão Usar / Não usar do crédito de garantia. Não usar = o crédito fica guardado no setor Garantia para o próximo acerto.
// Grava os DOIS campos juntos (garantiaConf da tela e garantiaNaoUsar do motor): nunca ficam em desacordo.
function usarGarantia(form, usar){ return Object.assign({}, form, {garantiaConf:!!usar, garantiaNaoUsar:!usar}); }

// Botão Usar / Não usar do crédito de pagamento a mais. Usar = pega do crédito mais antigo para o mais novo, até o valor a pagar.
function usarCreditoPagamento(form, d, usar){
  d = d || {};
  if(!usar) return Object.assign({}, form, {creditoPagamento:null});
  var creditos = creditosPagamento(d.acertos, d.rev, opcoes(d)), itens = itensParaUsar(creditos, d.aPagar!=null ? Math.max(0, r2(d.aPagar)) : null);
  return Object.assign({}, form, {creditoPagamento:itens.length ? {itens:itens} : null});
}

// Ao abrir o rascunho de novo e antes de finalizar: o saldo pode ter mudado (outro acerto usou o crédito, o valor a pagar caiu).
// Mantém a escolha dela (usar) e refaz os itens dentro do saldo. Devolve {form, mudou, aviso}.
function conferirAoVoltar(form, d){
  d = d || {}; var itens = itensDoForm(form);
  if(!itens.length) return {form:form, mudou:false, aviso:""};
  var antes = soma(itens, "valor"), novo = usarCreditoPagamento(form, d, true), depois = soma(itensDoForm(novo), "valor");
  var iguais = JSON.stringify(itensDoForm(novo).map(function(x){ return [x.origemId, r2(x.valor)]; }))===JSON.stringify(itens.map(function(x){ return [String(x.origemId), r2(x.valor)]; }));
  if(iguais) return {form:form, mudou:false, aviso:""};
  return {form:novo, mudou:true, aviso:depois<antes-0.004 ? "O crédito disponível mudou. Usado agora: R$ "+depois.toFixed(2).replace(".", ",")+"." : ""};
}

export { painelCreditos, historicoCreditos, usarGarantia, usarCreditoPagamento, conferirAoVoltar };
