// TESTE DOS CRÉDITOS NA CALCULADORA (domain/credito-tela.js, 05/12/2026): o que a tela mostra, os botões Usar / Não usar, o histórico e a persistência ao sair e voltar.
// Só memória: sem navegador, sem banco e sem registro real. Nomes inventados.
// Uso: node scripts/testar-credito-tela.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { derivarAcerto, contaDoRegistro, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const { devidoDe } = await jiti.import("@/apps/montagem/domain/comissoes");
const T = await jiti.import("@/apps/montagem/domain/credito-tela");

const BR = n => "R$ "+Number(n||0).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2});
let ok = 0, erro = 0; const falhas = [];
const confere = (nome, obtido, esperado) => { const igual = typeof esperado==="number" ? Math.abs(obtido-esperado)<0.005 : obtido===esperado; if(igual) ok++; else { erro++; falhas.push(nome+": obtido "+(typeof obtido==="number" ? BR(obtido) : obtido)+", esperado "+(typeof esperado==="number" ? BR(esperado) : esperado)); } };
const titulo = t => console.log(t);
const V1 = C.novaVersaoRegras({id:"rv20261027", vigenciaDesde:"2026-10-27"});
const pix = (v, conf) => Object.assign({forma:"pix", valor:v, data:"2026-12-01"}, conf ? {confirmado:true} : {});
const param = (form, extra) => Object.assign({versaoBase:V1, modalidade:"padrao", especial:null, vez:0, form:Object.assign({}, FORM_ACERTO_VAZIO, form), condicionais:[], autoPecas:true, dividaAnterior:0, dataAcerto:"2026-12-01"}, extra||{});
const registro = (id, rev, data, form, extraReg) => { const ct = contaDoRegistro(param(form, {dataAcerto:data}));
  return Object.assign({id, rev, tipo:"acerto", data, hora:"10:00", modalidade:"padrao", regrasVersaoId:"rv20261027", pagamentos:form.pagamentos||[], formSnapshot:Object.assign({}, FORM_ACERTO_VAZIO, form), brindesLancados:form.brindes||[],
    excedenteBrinde:ct.excedenteBrinde, contaUnica:true, totalAPagar:ct.totalAPagar, cobrancasAParte:ct.cobrancasAParte, memoria:ct.memoria, abatidoDivida:0}, ct.res, extraReg||{}); };
const REV = "Maria da Silva";
const idaEVolta = f => JSON.parse(JSON.stringify(f));   // o rascunho é guardado como texto: sair e voltar = gravar e ler

titulo("1. O que a tela mostra (acerto A pagou R$ 50,00 a mais, confirmado; acerto novo de R$ 800,00: devido R$ 560,00)");
const A = registro("AC_A", REV, "2026-11-10", {vendaBruta:1000, pagamentos:[pix(700, true)]});
confere("devido do acerto A", devidoDe(A), 650);
let form = Object.assign({}, FORM_ACERTO_VAZIO, {vendaBruta:800, pagamentos:[pix(510)], garantia:0});
let d = {acertos:[A], rev:REV, aPagar:560};
let p = T.painelCreditos(Object.assign({form}, d));
confere("crédito disponível", p.pagamento.disponivel, 50); confere("máximo neste acerto", p.pagamento.maximo, 50); confere("pode usar", p.pagamento.pode, true); confere("ainda não usa", p.pagamento.usar, false);
confere("sem garantia: botão não aparece", p.garantia.pode, false);
confere("histórico: uma linha de origem", p.historico.length, 1); confere("histórico: tipo", p.historico[0].tipo, "Origem"); confere("histórico: saldo", p.historico[0].saldo, 50);

titulo("2. Botão Usar do crédito de pagamento a mais");
form = T.usarCreditoPagamento(form, d, true);
confere("um item no formulário", form.creditoPagamento.itens.length, 1); confere("origem do item", form.creditoPagamento.itens[0].origemId, "AC_A"); confere("valor do item", form.creditoPagamento.itens[0].valor, 50);
p = T.painelCreditos(Object.assign({form}, d));
confere("tela mostra em uso", p.pagamento.usar, true); confere("pedido", p.pagamento.pedido, 50); confere("uso válido", p.pagamento.ok, true);
let dv = derivarAcerto(param(form, {finalizado:true}));
confere("motor aplicou o crédito", dv.creditoPagamento.aplicado, 50); confere("valor a pagar não muda (venda, comissão e brinde iguais)", dv.totalAPagar, 560);

titulo("3. Sair e voltar: a escolha fica guardada e a conta é a mesma");
const voltou = idaEVolta(form);
confere("item continua no formulário", voltou.creditoPagamento.itens[0].valor, 50);
const dv2 = derivarAcerto(param(voltou, {finalizado:true}));
confere("mesmo crédito aplicado", dv2.creditoPagamento.aplicado, dv.creditoPagamento.aplicado); confere("mesmo valor a pagar", dv2.totalAPagar, dv.totalAPagar);
let c = T.conferirAoVoltar(voltou, d);
confere("saldo igual: nada muda", c.mudou, false);

titulo("4. Voltou e o crédito já foi usado por outro acerto (R$ 30,00 de R$ 50,00)");
const B = registro("AC_B", REV, "2026-11-25", {vendaBruta:800, pagamentos:[pix(530, true)], creditoPagamento:{itens:[{origemId:"AC_A", valor:30}]}});
d = {acertos:[A, B], rev:REV, aPagar:560};
p = T.painelCreditos(Object.assign({form:voltou}, d));
confere("disponível caiu para R$ 20,00", p.pagamento.disponivel, 20); confere("o pedido antigo (R$ 50,00) não é mais válido", p.pagamento.ok, false);
c = T.conferirAoVoltar(voltou, d);
confere("a conferência refaz os itens", c.mudou, true); confere("usa só o saldo", c.form.creditoPagamento.itens[0].valor, 20); confere("avisa a representante", c.aviso.length>0, true);
confere("depois da conferência o uso é válido", T.painelCreditos(Object.assign({form:c.form}, d)).pagamento.ok, true);
const h = T.painelCreditos(Object.assign({form:c.form}, d)).historico;
confere("histórico: origem e uso", h.length, 2); confere("histórico: uso de R$ 30,00", h[1].valor, 30); confere("histórico: quem usou", h[1].acertoId, "AC_B"); confere("histórico: saldo depois do uso", h[1].saldo, 20);

titulo("5. Voltou e o crédito acabou");
const B2 = registro("AC_B2", REV, "2026-11-25", {vendaBruta:800, pagamentos:[pix(510, true)], creditoPagamento:{itens:[{origemId:"AC_A", valor:50}]}});
c = T.conferirAoVoltar(voltou, {acertos:[A, B2], rev:REV, aPagar:560});
confere("tira o crédito do formulário", c.form.creditoPagamento, null); confere("mudou", c.mudou, true);
confere("a falta aparece na conta (pagou R$ 510,00 de R$ 560,00)", derivarAcerto(param(c.form, {finalizado:true})).creditoPagamento.aplicado, 0);

titulo("6. O crédito nunca passa do valor a pagar");
const Agr = registro("AC_G", REV, "2026-11-05", {vendaBruta:1000, pagamentos:[pix(1650, true)]});   // R$ 1.000,00 a mais
let f6 = T.usarCreditoPagamento(Object.assign({}, FORM_ACERTO_VAZIO, {vendaBruta:800, pagamentos:[]}), {acertos:[Agr], rev:REV, aPagar:560}, true);
confere("usa R$ 560,00 de R$ 1.000,00", f6.creditoPagamento.itens[0].valor, 560);
confere("sobra R$ 440,00 de crédito", T.painelCreditos({form:f6, acertos:[Agr], rev:REV, aPagar:560}).pagamento.disponivel-560, 440);

titulo("7. Botão Não usar e crédito ainda não confirmado");
confere("Não usar limpa o formulário", T.usarCreditoPagamento(form, d, false).creditoPagamento, null);
const N = registro("AC_N", "Joana Souza", "2026-11-12", {vendaBruta:1000, pagamentos:[pix(700)]});   // pago a mais, sem confirmação
p = T.painelCreditos({form:Object.assign({}, FORM_ACERTO_VAZIO), acertos:[N], rev:"Joana Souza", aPagar:560});
confere("sem confirmação: nada disponível", p.pagamento.disponivel, 0); confere("aparece como aguardando", p.pagamento.aguardando, 50); confere("botão não aparece", p.pagamento.pode, false);
confere("Usar sem saldo não cria item", T.usarCreditoPagamento(Object.assign({}, FORM_ACERTO_VAZIO), {acertos:[N], rev:"Joana Souza", aPagar:560}, true).creditoPagamento, null);
confere("crédito de outra revendedora não aparece", T.painelCreditos({form:{}, acertos:[A], rev:"Joana Souza", aPagar:560}).pagamento.disponivel, 0);

titulo("8. Crédito de garantia: vem sozinho, ela escolhe usar ou não (venda R$ 772,00, garantia R$ 112,00)");
let fg = Object.assign({}, FORM_ACERTO_VAZIO, {vendaBruta:772, garantia:112, pagamentos:[]});
p = T.painelCreditos({form:fg, acertos:[], rev:REV});
confere("garantia disponível", p.garantia.disponivel, 112); confere("botão aparece", p.garantia.pode, true); confere("começa em Usar", p.garantia.usar, true);
const comG = derivarAcerto(param(fg, {finalizado:true}));
fg = T.usarGarantia(fg, false);
confere("Não usar marcado", T.painelCreditos({form:fg, acertos:[], rev:REV}).garantia.usar, false);
confere("Não usar grava os dois campos juntos", fg.garantiaConf===false && fg.garantiaNaoUsar===true, true);
confere("só garantiaConf falso (tela da representante) = Não usar", T.painelCreditos({form:Object.assign({}, fg, {garantiaNaoUsar:false}), acertos:[], rev:REV}).garantia.usar, false);
const semG = derivarAcerto(param(idaEVolta(fg), {finalizado:true}));
confere("Não usar: o crédito fica guardado", semG.garantiaRecusada, true); confere("Não usar: continua disponível", semG.garantiaDisponivel, 112);
confere("Usar reduz o valor a pagar; Não usar não reduz", semG.totalAPagar>comG.totalAPagar, true);
fg = T.usarGarantia(idaEVolta(fg), true);
confere("Usar grava os dois campos juntos", fg.garantiaConf===true && fg.garantiaNaoUsar===false, true);
confere("voltou a Usar: mesma conta do começo", derivarAcerto(param(fg, {finalizado:true})).totalAPagar, comG.totalAPagar);
confere("a garantia não mexe no crédito de pagamento a mais", T.painelCreditos({form:fg, acertos:[A], rev:REV, aPagar:comG.totalAPagar}).pagamento.disponivel, 50);

console.log("\nRESUMO: "+ok+" certos, "+erro+" errados"); if(falhas.length){ console.log(falhas.map(x => "  ERRO "+x).join("\n")); process.exit(1); }
