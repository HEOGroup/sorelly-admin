// TESTE DAS DECISÕES DA DIRETORIA DE 05/12/2026 (auditoria dos acertos): crédito de pagamento a mais, crédito de garantia com confirmação e isenção da diferença de brinde.
// Valores conferidos à mão, com as regras de 27/10/2026. Só memória: sem navegador, sem banco e sem registro real.
// Uso: node scripts/testar-credito-acerto.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { derivarAcerto, contaDoRegistro, conferirRegistro, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const { devidoDe, pagoDe, faltaDe, brindeConcedidoDe, isencaoBrindeDe, dividasAnteriores } = await jiti.import("@/apps/montagem/domain/comissoes");
const K = await jiti.import("@/apps/montagem/domain/credito-acerto");

const BR = n => "R$ "+Number(n||0).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2});
let ok = 0, erro = 0; const falhas = [];
const confere = (nome, obtido, esperado) => { const igual = typeof esperado==="number" ? Math.abs(obtido-esperado)<0.005 : obtido===esperado; if(igual) ok++; else { erro++; falhas.push(nome+": obtido "+(typeof obtido==="number" ? BR(obtido) : obtido)+", esperado "+(typeof esperado==="number" ? BR(esperado) : esperado)); } };
const titulo = t => console.log(t);
const V1 = C.novaVersaoRegras({id:"rv20261027", vigenciaDesde:"2026-10-27"});
const pix = (v, conf) => Object.assign({forma:"pix", valor:v, data:"2026-12-01"}, conf ? {confirmado:true} : {});
const param = (form, extra) => Object.assign({versaoBase:V1, modalidade:"padrao", especial:null, vez:0, form:Object.assign({}, FORM_ACERTO_VAZIO, form), condicionais:[], autoPecas:true, dividaAnterior:0, dataAcerto:"2026-12-01"}, extra||{});
// registro como o reducer grava: campos do acerto + tudo que vem em res (é assim que o crédito usado chega ao registro, sem mexer no reducer)
const registro = (id, rev, data, form, extraReg) => { const ct = contaDoRegistro(param(form, {dataAcerto:data}));
  return Object.assign({id, rev, tipo:"acerto", data, hora:"10:00", modalidade:"padrao", regrasVersaoId:"rv20261027", pagamentos:form.pagamentos||[], formSnapshot:Object.assign({}, FORM_ACERTO_VAZIO, form), brindesLancados:form.brindes||[],
    excedenteBrinde:ct.excedenteBrinde, contaUnica:true, totalAPagar:ct.totalAPagar, cobrancasAParte:ct.cobrancasAParte, memoria:ct.memoria, abatidoDivida:0}, ct.res, extraReg||{}); };
const REV = "Maria da Silva";

titulo("1. Pago a mais CONFIRMADO vira crédito (venda R$ 1.000,00: 35% = R$ 350,00; acerto R$ 650,00; pagou R$ 700,00)");
const A = registro("AC_A", REV, "2026-11-10", {vendaBruta:1000, pagamentos:[pix(700, true)]});
confere("devido do acerto A", devidoDe(A), 650); confere("pago do acerto A", pagoDe(A), 700);
let cr = K.creditosPagamento([A], REV);
confere("um crédito", cr.length, 1); confere("origem", cr[0].origemId, "AC_A"); confere("valor do crédito", cr[0].valor, 50); confere("saldo", cr[0].saldo, 50); confere("aguardando", cr[0].aguardando, 0);
confere("disponível", K.creditoPagamentoDisponivel([A], REV), 50);
confere("outra revendedora não vê", K.creditoPagamentoDisponivel([A], "Joana Souza"), 0);
confere("nome com acento e caixa diferentes é a mesma pessoa", K.creditoPagamentoDisponivel([A], "MARIA  DA SILVA"), 50);

titulo("2. Pago a mais SEM confirmação não vira crédito");
const A2 = registro("AC_A2", REV, "2026-11-10", {vendaBruta:1000, pagamentos:[pix(700, false)]});
cr = K.creditosPagamento([A2], REV);
confere("valor confirmado", cr[0].valor, 0); confere("aguardando confirmação", cr[0].aguardando, 50); confere("disponível", K.creditoPagamentoDisponivel([A2], REV), 0); confere("aguardando (soma)", K.creditoPagamentoAguardando([A2], REV), 50);
confere("a integração financeira confirma (ctx)", K.creditoPagamentoDisponivel([A2], REV, {ctx:{confirmado:() => true}}), 50);
confere("a integração financeira rejeita (ctx) mesmo com marca", K.creditoPagamentoDisponivel([A], REV, {ctx:{confirmado:() => false}}), 0);
const Adin = registro("AC_AD", REV, "2026-11-10", {vendaBruta:1000, pagamentos:[{forma:"dinheiro", valor:700, data:"2026-11-10"}]});
confere("dinheiro sem conferência na empresa", K.creditoPagamentoDisponivel([Adin], REV), 0);
confere("dinheiro conferido na empresa", K.creditoPagamentoDisponivel([Object.assign({}, Adin, {recebimento:{ok:true}})], REV), 50);
confere("pedido de conta sem pagamento (solicitação) nunca conta", K.pagamentoConfirmado(A, {forma:"pix", valor:10, solicitacao:true, confirmado:true}, 0), false);

titulo("3. Usar o crédito: reduz o valor a pagar, não a venda, a comissão nem o brinde (venda R$ 800,00: 30% = R$ 240,00; acerto R$ 560,00)");
const itens = K.itensParaUsar(K.creditosPagamento([A], REV));
confere("itens para o formulário", JSON.stringify(itens), JSON.stringify([{origemId:"AC_A", valor:50}]));
const semCred = derivarAcerto(param({vendaBruta:800, pagamentos:[pix(560)]}, {finalizado:true}));
const comCred = derivarAcerto(param({vendaBruta:800, pagamentos:[pix(510)], creditoPagamento:{itens}}, {finalizado:true}));
confere("venda líquida igual", comCred.previaAcerto.vendaLiquida, semCred.previaAcerto.vendaLiquida); confere("venda líquida", comCred.previaAcerto.vendaLiquida, 800);
confere("comissão igual", comCred.previaAcerto.comissao, 240); confere("valor do acerto igual", comCred.previaAcerto.valorAcerto, 560);
confere("brinde Normal igual", comCred.libN, semCred.libN); confere("brinde Normal", comCred.libN, 88); confere("brinde Select igual", comCred.libS, 96);
confere("total a pagar não muda", comCred.totalAPagar, 560); confere("crédito aplicado", comCred.creditoPagamento.aplicado, 50);
confere("pendente zero (crédito + Pix)", comCred.previaAcerto.pendente, 0); confere("sem multa", comCred.multasSoma, 0); confere("restante", comCred.restanteAcerto, 0); confere("restante total", comCred.restanteTotal, 0);

titulo("4. Crédito sozinho, sem pagar o resto: falta R$ 510,00 (91%), multa de 10% = R$ 51,00, sem brinde");
const soCred = derivarAcerto(param({vendaBruta:800, pagamentos:[], creditoPagamento:{itens}}, {finalizado:true}));
confere("pendente", soCred.previaAcerto.pendente, 510); confere("multa", soCred.multasSoma, 51); confere("total", soCred.totalAPagar, 611); confere("restante", soCred.restanteAcerto, 561);
confere("brinde Normal sem direito", soCred.libN, 0); confere("venda não muda", soCred.previaAcerto.vendaLiquida, 800); confere("comissão não muda", soCred.previaAcerto.comissao, 240);

titulo("5. O registro guarda a origem e a dívida some; o servidor refaz a conta e confere");
const formB = {vendaBruta:800, pagamentos:[pix(510, true)], creditoPagamento:{itens}};
const B = registro("AC_B", REV, "2026-12-01", formB);
confere("registro.creditoPagamento.usado", B.creditoPagamento.usado, 50); confere("origem no registro", B.creditoPagamento.itens[0].origemId, "AC_A");
confere("memória guarda o crédito", B.memoria.creditoPagamento, 50);
confere("crédito não entra em pagamentos", B.pagamentos.length, 1);
confere("pago do acerto B (Pix + crédito)", pagoDe(B), 560); confere("falta do acerto B", faltaDe(B), 0);
confere("sem dívida anterior no próximo acerto", dividasAnteriores([A, B], REV).length, 0);
const conf = conferirRegistro(B, V1);
confere("conferência do registro com crédito", conf.ok, true);
const semChave = registro("AC_S", REV, "2026-12-01", {vendaBruta:800, pagamentos:[pix(560, true)]});
confere("acerto sem crédito não ganha a chave", "creditoPagamento" in semChave, false);

titulo("6. O mesmo crédito não é usado duas vezes");
cr = K.creditosPagamento([A, B], REV);
const cA = cr.find(c => c.origemId==="AC_A");
confere("usado", cA.usado, 50); confere("saldo depois do uso", cA.saldo, 0); confere("histórico de uso", cA.usos[0].acertoId, "AC_B"); confere("disponível", K.creditoPagamentoDisponivel([A, B], REV), 0);
confere("nada para usar", K.itensParaUsar(cr).length, 0);
let v = K.validarUsoCredito([A, B], REV, [{origemId:"AC_A", valor:50}]);
confere("segundo uso é recusado", v.ok, false);
v = K.validarUsoCredito([A], REV, [{origemId:"AC_A", valor:50}]); confere("primeiro uso passa", v.ok, true);
v = K.validarUsoCredito([A], REV, [{origemId:"AC_A", valor:50.02}]); confere("acima do saldo é recusado", v.ok, false);
v = K.validarUsoCredito([A], REV, [{origemId:"AC_A", valor:20}, {origemId:"AC_A", valor:20}]); confere("origem repetida é recusada", v.ok, false);
v = K.validarUsoCredito([A], REV, [{origemId:"AC_X", valor:10}]); confere("origem de outra revendedora é recusada", v.ok, false);
confere("reabrir o próprio acerto B devolve o saldo para ele", K.creditoPagamentoDisponivel([A, B], REV, {exceto:"AC_B"}), 50);

titulo("7. Crédito maior que o acerto: usa só o que cabe e o resto continua como saldo");
const Agr = registro("AC_G", REV, "2026-11-05", {vendaBruta:1000, pagamentos:[pix(1350, true)]});   // devido 650, sobra 700
const itG = K.itensParaUsar(K.creditosPagamento([Agr], REV));
const dG = derivarAcerto(param({vendaBruta:800, pagamentos:[], creditoPagamento:{itens:itG}}, {finalizado:true}));
confere("crédito informado", dG.creditoPagamento.informado, 700); confere("aplicado = total do acerto", dG.creditoPagamento.aplicado, 560); confere("item cortado", dG.creditoPagamento.itens[0].valor, 560);
confere("pendente", dG.previaAcerto.pendente, 0); confere("restante", dG.restanteAcerto, 0); confere("brinde liberado só com crédito", dG.libN, 88);
const Bg = registro("AC_BG", REV, "2026-12-01", {vendaBruta:800, pagamentos:[], creditoPagamento:{itens:itG}});
confere("registro usa só R$ 560,00", Bg.creditoPagamento.usado, 560); confere("saldo que sobra", K.creditoPagamentoDisponivel([Agr, Bg], REV), 140);
confere("limite pedido pela tela", JSON.stringify(K.itensParaUsar(K.creditosPagamento([Agr], REV), 100)), JSON.stringify([{origemId:"AC_G", valor:100}]));
const Aant = registro("AC_0", REV, "2026-10-30", {vendaBruta:1000, pagamentos:[pix(680, true)]});   // sobra 30, mais antigo
confere("usa o mais antigo primeiro", JSON.stringify(K.itensParaUsar(K.creditosPagamento([Agr, Aant], REV), 100)), JSON.stringify([{origemId:"AC_0", valor:30}, {origemId:"AC_G", valor:70}]));

titulo("8. Acerto repetido do mesmo atendimento interno (auditoria, D3) gera crédito uma vez só; teste e cancelado não geram");
const I1 = Object.assign(registro("AC_I1", REV, "2026-11-30", {vendaBruta:1000, pagamentos:[pix(697.92, true)]}), {internoId:"IRV1", origem:"interno", hora:"10:02"});
const I2 = Object.assign({}, I1, {id:"AC_I2", hora:"10:03"});
confere("dois registros, um crédito", K.creditoPagamentoDisponivel([I1, I2], REV), 47.92);
confere("registro de teste não gera", K.creditoPagamentoDisponivel([Object.assign({}, A, {teste19:true})], REV), 0);
confere("cancelado não gera", K.creditoPagamentoDisponivel([Object.assign({}, A, {cancelado:true})], REV), 0);
confere("desde: origem antiga fica de fora", K.creditoPagamentoDisponivel([A], REV, {desde:"2026-12-01"}), 0);
confere("parte que quitou dívida antiga não é sobra", K.creditoPagamentoDisponivel([Object.assign({}, A, {abatidoDivida:50})], REV), 0);

titulo("9. Crédito de garantia: desconta da VENDA, antes da faixa (venda R$ 772,00 − R$ 112,00 = R$ 660,00: 25%). Sem confirmação, não desconta e não é consumido");
const gSim = derivarAcerto(param({vendaBruta:772, garantia:112, pagamentos:[pix(495)]}, {finalizado:true}));
confere("venda líquida com garantia", gSim.previaAcerto.vendaLiquida, 660); confere("comissão 25%", gSim.previaAcerto.comissaoPct, 25); confere("comissão", gSim.previaAcerto.comissao, 165); confere("acerto", gSim.previaAcerto.valorAcerto, 495);
confere("brinde da faixa de R$ 500,00", gSim.libN, 44); confere("garantia usada", gSim.garantiaUsada, 112); confere("garantia recusada", gSim.garantiaRecusada, false);
const gNao = derivarAcerto(param({vendaBruta:772, garantia:112, garantiaNaoUsar:true, pagamentos:[pix(540.4)]}, {finalizado:true}));
confere("venda líquida sem usar", gNao.previaAcerto.vendaLiquida, 772); confere("comissão 30%", gNao.previaAcerto.comissaoPct, 30); confere("comissão", gNao.previaAcerto.comissao, 231.6); confere("acerto", gNao.previaAcerto.valorAcerto, 540.4);
confere("nada consumido", gNao.garantiaUsada, 0); confere("sobra não é criada", gNao.garantiaSobra, 0); confere("marca de recusa", gNao.garantiaRecusada, true); confere("crédito que continua disponível", gNao.garantiaDisponivel, 112);
const RG = registro("AC_RG", REV, "2026-12-01", {vendaBruta:772, garantia:112, garantiaNaoUsar:true, pagamentos:[pix(540.4, true)]});
confere("memória: garantia recusada", RG.memoria.garantiaRecusada, true); confere("memória: garantia usada", RG.memoria.garantiaUsada, 0); confere("conferência do registro", conferirRegistro(RG, V1).ok, true);
// Unificação dos dois campos (garantiaNaoUsar do motor e garantiaConf da tela): um significado só.
const gConfNao = derivarAcerto(param({vendaBruta:772, garantia:112, garantiaConf:false, pagamentos:[pix(540.4)]}, {finalizado:true}));
confere("garantiaConf falso = não usa", gConfNao.previaAcerto.vendaLiquida, 772); confere("garantiaConf falso: nada consumido", gConfNao.garantiaUsada, 0); confere("garantiaConf falso: marca de recusa", gConfNao.garantiaRecusada, true);
const gConfSim = derivarAcerto(param({vendaBruta:772, garantia:112, garantiaConf:true, garantiaNaoUsar:false, pagamentos:[pix(495)]}, {finalizado:true}));
confere("garantiaConf verdadeiro = usa", gConfSim.previaAcerto.vendaLiquida, 660); confere("garantiaConf verdadeiro: usada", gConfSim.garantiaUsada, 112);
const gTela = derivarAcerto(param({vendaBruta:772, garantia:0, garantiaConf:false, garantiaNaoUsar:true, garantiaOferecida:112, pagamentos:[pix(540.4)]}, {finalizado:true}));
confere("tela (Não utilizar): venda cheia", gTela.previaAcerto.vendaLiquida, 772); confere("tela: marca de recusa", gTela.garantiaRecusada, true); confere("tela: crédito que continua disponível", gTela.garantiaDisponivel, 112);
const gRascunho = derivarAcerto(param({vendaBruta:772, garantia:0, garantiaConf:false, pagamentos:[pix(540.4)]}, {finalizado:true}));
confere("rascunho sem crédito: sem marca de recusa", gRascunho.garantiaRecusada, false);
const formAntigo = Object.assign({}, FORM_ACERTO_VAZIO, {vendaBruta:772, garantia:112, pagamentos:[pix(495)]}); delete formAntigo.garantiaNaoUsar; delete formAntigo.garantiaConf;
const gAntigo = derivarAcerto(Object.assign(param({}, {finalizado:true}), {form:formAntigo}));
confere("registro antigo (sem os campos): garantia gravada vale", gAntigo.garantiaUsada, 112); confere("registro antigo: venda líquida", gAntigo.previaAcerto.vendaLiquida, 660);
const gMaior = derivarAcerto(param({vendaBruta:100, garantia:150, pagamentos:[]}, {finalizado:true}));
confere("garantia maior que a venda: usa só a venda", gMaior.garantiaUsada, 100); confere("sobra guardada", gMaior.garantiaSobra, 50);

titulo("10. Isenção da diferença de brinde (até R$ 10,00): vira brinde concedido, não é pagamento e não gera dívida");
// venda R$ 1.000,00: direito Normal R$ 118,00 e Select R$ 122,00 (R$ 240,00). Brindes: Normal R$ 128,00 + Select R$ 122,00 = R$ 250,00. Diferença R$ 10,00.
const formE = {vendaBruta:1000, pagamentos:[pix(650, true)], brindes:[{cat:"normal", valor:128, codigo:"AN1001"}, {cat:"bb", valor:122, codigo:"BB1001"}]};
const E = registro("AC_E", REV, "2026-12-02", formE);
confere("diferença de brinde", E.excedenteBrinde, 10); confere("sem isenção: deve", devidoDe(E), 660); confere("sem isenção: falta", faltaDe(E), 10);
const Ei = Object.assign({}, E, {isencaoBrinde:{valor:10, por:"Financeiro", em:"2026-12-02T15:00:00Z"}});
confere("com isenção: deve", devidoDe(Ei), 650); confere("com isenção: falta", faltaDe(Ei), 0); confere("pago não muda (isenção não é pagamento)", pagoDe(Ei), 650);
const bc = brindeConcedidoDe(Ei);
confere("direito original", bc.direito, 240); confere("brindes utilizados", bc.utilizado, 250); confere("isenção", bc.isencao, 10); confere("direito efetivo", bc.direitoEfetivo, 250); confere("diferença a pagar", bc.diferencaAPagar, 0);
confere("sem isenção: diferença a pagar", brindeConcedidoDe(E).diferencaAPagar, 10); confere("sem isenção: direito efetivo", brindeConcedidoDe(E).direitoEfetivo, 240);
confere("isenção nunca passa da diferença", isencaoBrindeDe(Object.assign({}, E, {isencaoBrinde:{valor:15}})), 10);
confere("isenção cancelada volta a dever", faltaDe(Object.assign({}, E, {isencaoBrinde:{valor:10, cancelada:true}})), 10);
confere("isenção não vira crédito de pagamento a mais", K.creditoPagamentoDisponivel([Ei], REV), 0);
confere("isenção não cria dívida anterior", dividasAnteriores([Ei], REV).length, 0);

console.log("\nRESUMO: "+ok+" certos, "+erro+" errados"); if(falhas.length){ console.log(falhas.map(x => "  ERRO "+x).join("\n")); process.exit(1); }
