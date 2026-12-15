// Teste isolado (sem banco) do EDITAR ACERTO (08/12/2026). Uso: node scripts/testar-edicao-acerto.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { aplicarEdicaoAcerto, protegerEdicaoAcerto, somaPagamentos } = await jiti.import("@/apps/montagem/domain/edicao-acerto.js");
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };
const clone = (x) => JSON.parse(JSON.stringify(x));
const o = () => { let k = 0; return { por: "Marcus Hess", ts: 1000, novoPid: () => "NOVO" + (++k) }; };
const comp = (n) => ({ nome: n + ".jpg", url: "/api/arquivo/ar_" + n.padEnd(32, "0") + ".jpg" });
const dp = (pid, valor, divisoes, extra) => Object.assign({ id: "r" + pid, origem: "rep", quem: "Representante X", repOrigem: "X", revendedora: "Rev", kitId: "K1", pid, aPagar: 515.25, valor, status: "direcionado", divisoes, forma: "pix", modo: "", parcelas: null }, extra || {});

// A. um pagamento em duas partes (caso do tipo Khenlsen): Pix 353,25 + 162,00
const lfA = { id: "LFR_PK1", origem: "rep", linhas: [{ tipo: "pagamento", forma: "pix", valor: 515.25, isento: false, pid: "PA", parcelas: 1, data: "2026-12-08", enviada: true,
  partes: [{ descricao: "Conta A", valor: 353.25, comprovante: comp("a"), ok: false }, { descricao: "Conta B", valor: 162, comprovante: comp("b"), ok: false }] }] };
const dpsA = { PA: dp("PA", 515.25, [{ destinoId: "dA", valor: 353.25, regra: 3, conta: "", via: "pix" }, { destinoId: "dB", valor: 162, regra: 3, conta: "", via: "pix" }]) };
const manter = (i, j) => ({ manter: true, de: [{ i, j }] });
const row = (de, forma, valorCent, x) => Object.assign({ de, forma, parcelas: 1, valorCent, data: "", conta: null }, x || {});

// A1. valor de UMA parte muda, a outra fica (não junta)
let r = aplicarEdicaoAcerto(clone(lfA), clone(dpsA), { linhas: [manter(0, 0), row([{ i: 0, j: 1 }], "pix", 18776)] }, o());
t("A1 ok", r.ok && !r.igual);
t("A1 duas partes", r.lf.linhas.length === 1 && r.lf.linhas[0].partes.length === 2);
t("A1 parte 1 igual", r.lf.linhas[0].partes[0].valor === 353.25 && r.lf.linhas[0].partes[0].descricao === "Conta A");
t("A1 parte 2 nova", r.lf.linhas[0].partes[1].valor === 187.76 && r.lf.linhas[0].partes[1].comprovante.url === comp("b").url);
t("A1 total", r.lf.linhas[0].valor === 541.01 && somaPagamentos(r.lf) === 54101);
t("A1 correção registrada", r.lf.linhas[0].corr.orig === 51525 && r.lf.linhas[0].corr.atual === 54101 && r.lf.linhas[0].corr.hist[0].por === "Marcus Hess");
t("A1 pedido", r.dps.PA.valor === 541.01 && r.dps.PA.divisoes.length === 2 && r.dps.PA.divisoes[1].valor === 187.76 && r.dps.PA.divisoes[1].destinoId === "dB" && r.dps.PA.status === "direcionado");
t("A1 auditoria", r.auds.PA && r.auds.PA.atual === 54101);
t("A1 histórico", r.lf.edAcerto.hist.length === 1 && r.lf.edAcerto.hist[0].antes[0].valor === 515.25);

// A2. juntar as duas partes numa conta: comprovantes seguem juntos, sem repetir
r = aplicarEdicaoAcerto(clone(lfA), clone(dpsA), { linhas: [row([{ i: 0, j: 0 }, { i: 0, j: 1 }], "pix", 51525, { conta: { id: "dB", cta: "", rot: "Conta B" } })] }, o());
t("A2 uma parte", r.ok && r.lf.linhas[0].partes.length === 1 && r.lf.linhas[0].partes[0].valor === 515.25 && r.lf.linhas[0].partes[0].descricao === "Conta B");
t("A2 dois comprovantes", r.lf.linhas[0].partes[0].comprovante.url === comp("a").url && r.lf.linhas[0].partes[0].extras.length === 1 && r.lf.linhas[0].partes[0].extras[0].url === comp("b").url);
t("A2 origem guardada", r.lf.linhas[0].partes[0].juntouDe.length === 2);
t("A2 sem correção de valor", !r.lf.linhas[0].corr && r.dps.PA.divisoes.length === 1 && r.dps.PA.divisoes[0].destinoId === "dB");

// A2b. juntar escolhendo o comprovante principal (09/12/2026): o outro sai da coluna, fica no histórico e o arquivo não se perde
const juntaEsc = (princ, tira) => aplicarEdicaoAcerto(clone(lfA), clone(dpsA), { linhas: [row([{ i: 0, j: 0 }, { i: 0, j: 1 }], "pix", 51525, { conta: { id: "dB", cta: "", rot: "Conta B" }, compTira: [tira.url], compPrincipal: princ.url, compMotivo: "Comprovante do pagamento X" })] }, o());
r = juntaEsc(comp("a"), comp("b"));
t("A2b escolheu o 1º", r.ok && r.lf.linhas[0].partes[0].comprovante.url === comp("a").url && !r.lf.linhas[0].partes[0].extras);
t("A2b 2º no histórico", r.lf.linhas[0].partes[0].compHist.some((h) => h.acao === "removido" && h.de.url === comp("b").url));
t("A2b principal registrado", r.lf.linhas[0].partes[0].compHist.some((h) => h.acao === "principal" && h.para.url === comp("a").url && /Comprovante do pagamento X/.test(h.motivo)));
t("A2b valor sem duplicar", r.lf.linhas[0].valor === 515.25 && somaPagamentos(r.lf) === 51525 && r.lf.linhas[0].partes[0].juntouDe.length === 2);
r = juntaEsc(comp("b"), comp("a"));
t("A2b escolheu o 2º", r.ok && r.lf.linhas[0].partes[0].comprovante.url === comp("b").url && !r.lf.linhas[0].partes[0].extras && r.lf.linhas[0].partes[0].compHist.some((h) => h.acao === "removido" && h.de.url === comp("a").url));
r = aplicarEdicaoAcerto(clone(lfA), clone(dpsA), { linhas: [row([{ i: 0, j: 0 }, { i: 0, j: 1 }], "pix", 51525, { conta: { id: "dB", cta: "", rot: "Conta B" }, compPrincipal: comp("z").url })] }, o());
t("A2b principal inválido bloqueia", !r.ok && /principal/.test(r.erro));

// A3. separar a parte 2 em duas: a nova herda a conta e não copia o comprovante
r = aplicarEdicaoAcerto(clone(lfA), clone(dpsA), { linhas: [manter(0, 0), row([{ i: 0, j: 1 }], "pix", 10000), row([], "pix", 6200, { sep: { i: 0, j: 1 } })] }, o());
t("A3 três partes", r.ok && r.lf.linhas[0].partes.length === 3 && r.lf.linhas[0].valor === 515.25);
t("A3 herda conta sem comprovante", r.lf.linhas[0].partes[2].descricao === "Conta B" && !r.lf.linhas[0].partes[2].comprovante && r.lf.linhas[0].partes[1].comprovante.url === comp("b").url);
t("A3 divisões", r.dps.PA.divisoes.length === 3 && r.dps.PA.divisoes[2].destinoId === "dB" && r.dps.PA.divisoes[2].valor === 62);

// A4. uma parte vira maquininha crédito 3x: sai para um pagamento novo, com pedido próprio
r = aplicarEdicaoAcerto(clone(lfA), clone(dpsA), { linhas: [manter(0, 0), row([{ i: 0, j: 1 }], "credito", 16200, { parcelas: 3, conta: { id: "mq1", cta: "", rot: "CNPJ 59 · Safra" } })] }, o());
t("A4 duas linhas", r.ok && r.lf.linhas.length === 2 && r.lf.linhas[0].partes.length === 1 && r.lf.linhas[0].valor === 353.25);
t("A4 linha nova", r.lf.linhas[1].pid === "NOVO1" && r.lf.linhas[1].forma === "credito" && r.lf.linhas[1].parcelas === 3 && r.lf.linhas[1].valor === 162 && r.lf.linhas[1].partes[0].comprovante.url === comp("b").url);
t("A4 pedido novo", r.dps.NOVO1 && r.dps.NOVO1.forma === "maquininha" && r.dps.NOVO1.modo === "credito" && r.dps.NOVO1.parcelas === 3 && r.dps.NOVO1.status === "direcionado" && r.dps.NOVO1.kitId === "K1" && r.dps.NOVO1.divisoes[0].destinoId === "mq1");
t("A4 total igual", somaPagamentos(r.lf) === 51525 && r.dps.PA.valor === 353.25);

// A5. retirar a parte 2 e adicionar pagamento novo; novo sem conta é recusado
r = aplicarEdicaoAcerto(clone(lfA), clone(dpsA), { linhas: [manter(0, 0), row([], "pix", 5000)] }, o());
t("A5 novo sem conta recusado", !r.ok);
r = aplicarEdicaoAcerto(clone(lfA), clone(dpsA), { linhas: [manter(0, 0), row([], "link", 5000, { parcelas: 2, conta: { id: "L59", cta: "", rot: "Link 59" } })] }, o());
t("A5 retirou e adicionou", r.ok && r.lf.linhas.length === 2 && r.lf.linhas[0].partes.length === 1 && r.lf.linhas[1].forma === "link" && r.lf.linhas[1].parcelas === 2 && somaPagamentos(r.lf) === 40325);

// A6. parcelas editadas com comprovante; comprovante trocado sem motivo digitado
const lfC = { id: "LFR_PK2", origem: "rep", linhas: [{ tipo: "pagamento", forma: "credito", valor: 123, isento: false, pid: "PC", parcelas: 1, data: "2026-12-08", partes: [{ descricao: "", valor: 123, comprovante: comp("c"), ok: false }] }] };
const dpsC = { PC: dp("PC", 123, [], { forma: "maquininha", modo: "credito", parcelas: 1, comprovante: { nome: "c.jpg" } }) };
r = aplicarEdicaoAcerto(clone(lfC), clone(dpsC), { linhas: [row([{ i: 0, j: 0 }], "credito", 12300, { parcelas: 4, conta: { id: "mq1", cta: "", rot: "CNPJ 59 · Safra" }, compNovo: [comp("d")], compTira: [comp("c").url] })] }, o());
t("A6 parcelas", r.ok && r.lf.linhas[0].parcelas === 4 && r.lf.linhas[0].edPag.hist.length === 1 && r.dps.PC.parcelas === 4 && r.dps.PC.edPag);
t("A6 comprovante trocado", r.lf.linhas[0].partes[0].comprovante.url === comp("d").url && !r.lf.linhas[0].partes[0].extras && r.lf.linhas[0].partes[0].compHist.length === 2 && r.lf.linhas[0].partes[0].compOriginal.url === comp("c").url);
t("A6 conta e pedido", r.lf.linhas[0].partes[0].descricao === "CNPJ 59 · Safra" && r.dps.PC.divisoes[0].destinoId === "mq1" && r.dps.PC.comprovante.nome === "d.jpg" && !r.lf.linhas[0].corr);

// A7. pedido ainda na fila recebe a conta pelo Editar acerto (15/12/2026, caso Michele): a representante tem que ver a conta
const { estadoPagRep } = await jiti.import("@/apps/montagem/domain/pagamento-rep.js");
const lfF = { id: "LFR_PK7", origem: "rep", pedidoRep: "K7", linhas: [{ tipo: "pagamento", forma: "pix", valor: 668.85, isento: false, pid: "PF", parcelas: 1, data: "2026-12-15", enviada: false, partes: [{ descricao: "", valor: 668.85, comprovante: null, ok: false }] }] };
const dpsF = { PF: dp("PF", 668.85, [], { status: "fila", kitId: "K7" }) }, contaF = { conta: { id: "d34", cta: "Safra 34", rot: "CNPJ 34 · Sorelly · Safra" } };
t("A7 antes: aguardando conta", estadoPagRep([lfF], "K7", "PF").aguardando === true);
r = aplicarEdicaoAcerto(clone(lfF), clone(dpsF), { linhas: [row([{ i: 0, j: 0 }], "pix", 66885, contaF)] }, o());
t("A7 conta enviada e pedido direcionado", r.ok && r.lf.linhas[0].enviada === true && r.dps.PF.status === "direcionado");
t("A7 a representante vê a conta", estadoPagRep([r.lf], "K7", "PF").aguardando === false && estadoPagRep([r.lf], "K7", "PF").conta === "CNPJ 34 · Sorelly · Safra");
t("A7 nada confirmado", r.lf.linhas[0].partes[0].ok === false && !estadoPagRep([r.lf], "K7", "PF").pago);
r = aplicarEdicaoAcerto(clone(lfF), clone(dpsF), { linhas: [row([{ i: 0, j: 0 }], "pix", 60000)] }, o());
t("A7 sem conta continua aguardando", !r.ok || (r.lf.linhas[0].enviada === false && estadoPagRep([r.lf], "K7", "PF").aguardando === true));
r = aplicarEdicaoAcerto(Object.assign(clone(lfF), { origem: "interno" }), clone(dpsF), { linhas: [row([{ i: 0, j: 0 }], "pix", 66885, contaF)] }, o());
t("A7 atendimento interno não muda", r.ok && r.lf.linhas[0].enviada === false);

// B. quatro pagamentos separados (caso do tipo Karolayne); o primeiro já confirmado
const lfB = { id: "LFR_PK3", origem: "rep", conferido: false, linhas: [
  { tipo: "pagamento", forma: "credito", valor: 607, isento: false, pid: "P1", parcelas: 1, partes: [{ descricao: "Safra", valor: 607, comprovante: comp("1"), ok: true, confPor: "Marcus Hess" }] },
  { tipo: "pagamento", forma: "credito", valor: 93.2, isento: false, pid: "P2", parcelas: 1, partes: [{ descricao: "Getnet", valor: 93.2, comprovante: comp("2"), ok: false }] },
  { tipo: "pagamento", forma: "debito", valor: 798, isento: false, pid: "P3", parcelas: 1, partes: [{ descricao: "Getnet", valor: 798, comprovante: comp("3"), ok: false }] },
  { tipo: "pagamento", forma: "credito", valor: 9, isento: false, pid: "P4", parcelas: 1, partes: [{ descricao: "Getnet", valor: 9, comprovante: comp("2"), ok: false }] }] };
const dpsB = { P1: dp("P1", 607, [{ destinoId: "s", valor: 607 }], { forma: "maquininha", modo: "credito" }), P2: dp("P2", 93.2, [], { forma: "maquininha", modo: "credito", status: "fila" }), P3: dp("P3", 798, [], { forma: "maquininha", modo: "debito", status: "fila" }), P4: dp("P4", 9, [], { forma: "maquininha", modo: "credito", status: "fila" }) };
// B1. confirmado não se edita
r = aplicarEdicaoAcerto(clone(lfB), clone(dpsB), { linhas: [row([{ i: 0, j: 0 }], "credito", 60000), manter(1, 0), manter(2, 0), manter(3, 0)] }, o());
t("B1 confirmado recusado", !r.ok && /reabra/i.test(r.erro));
// B2. juntar P2 + P4 (mesmo comprovante) e manter P3
r = aplicarEdicaoAcerto(clone(lfB), clone(dpsB), { linhas: [row([{ i: 1, j: 0 }, { i: 3, j: 0 }], "credito", 10220, { conta: { id: "s", cta: "", rot: "Safra" } }), manter(2, 0)] }, o());
t("B2 ok", r.ok && r.lf.linhas.length === 3 && r.lf.linhas[0].partes[0].ok === true);
t("B2 juntado", r.lf.linhas[1].pid === "P2" && r.lf.linhas[1].valor === 102.2 && r.lf.linhas[1].partes.length === 1 && !r.lf.linhas[1].partes[0].extras && r.lf.linhas[1].partes[0].comprovante.url === comp("2").url);
t("B2 pedido cancelado com histórico", r.dps.P4.status === "cancelado" && r.dps.P4.historico.length === 1 && r.dps.P4.historico[0].antes.valor === 9 && r.lf.edAcerto.retirados.P4 === 1000);
t("B2 fila vira direcionado com conta", r.dps.P2.status === "direcionado" && r.dps.P2.valor === 102.2 && r.dps.P2.divisoes[0].destinoId === "s");
t("B2 total igual e P3 intocado", somaPagamentos(r.lf) === somaPagamentos(lfB) && !r.dps.P3 && JSON.stringify(r.lf.linhas[2]) === JSON.stringify(lfB.linhas[2]));
// B3. nada mudou
r = aplicarEdicaoAcerto(clone(lfB), clone(dpsB), { linhas: [manter(1, 0), manter(2, 0), manter(3, 0)] }, o());
t("B3 igual", r.ok && r.igual);
// B4. a mesma parte duas vezes
r = aplicarEdicaoAcerto(clone(lfB), clone(dpsB), { linhas: [manter(1, 0), row([{ i: 1, j: 0 }], "credito", 100), manter(2, 0), manter(3, 0)] }, o());
t("B4 duplicidade recusada", !r.ok);
// B5. tirar todos os pagamentos não confirmados: fica só o confirmado
r = aplicarEdicaoAcerto(clone(lfB), clone(dpsB), { linhas: [] }, o());
t("B5 retira os três", r.ok && r.lf.linhas.length === 1 && r.dps.P2.status === "cancelado" && r.dps.P3.status === "cancelado" && r.dps.P4.status === "cancelado");
r = aplicarEdicaoAcerto(clone(lfA), clone(dpsA), { linhas: [] }, o());
t("B5 acerto não fica vazio", !r.ok);

// C. trava do servidor: tela velha não desfaz a edição
const ed = aplicarEdicaoAcerto(clone(lfB), clone(dpsB), { linhas: [row([{ i: 1, j: 0 }, { i: 3, j: 0 }], "credito", 10220, { conta: { id: "s", cta: "", rot: "Safra" } }), manter(2, 0)] }, o());
let novo = { lf_LFR_PK3: clone(lfB) }, n = protegerEdicaoAcerto({ lf_LFR_PK3: ed.lf }, novo, false);
t("C1 tela velha devolvida", n === 1 && novo.lf_LFR_PK3.linhas.length === 3 && novo.lf_LFR_PK3.linhas.find((l) => l.pid === "P2").valor === 102.2 && !novo.lf_LFR_PK3.linhas.some((l) => l.pid === "P4") && novo.lf_LFR_PK3.edAcerto);
novo = { lf_LFR_PK3: clone(ed.lf) }; novo.lf_LFR_PK3.linhas[1].partes[0].ok = true;
n = protegerEdicaoAcerto({ lf_LFR_PK3: ed.lf }, novo, false);
t("C2 confirmar depois da edição passa", n === 0 && novo.lf_LFR_PK3.linhas[1].partes[0].ok === true);
novo = { lf_LFR_PK3: null }; n = protegerEdicaoAcerto({ lf_LFR_PK3: ed.lf }, novo, false);
t("C3 lançamento editado não é apagado", n === 1 && novo.lf_LFR_PK3 && novo.lf_LFR_PK3.linhas.length === 3);

// D. Link com destino editável (Marcus, 09/12/2026): Evelyn Cristine, Link 1.000,00 em CNPJ 59 · Serenity + Pix 296,00; o destino do Link vira Getnet · Pontual sem tocar no Pix
const lfD = { id: "LFR_EV", origem: "rep", linhas: [
  { tipo: "pagamento", forma: "link", valor: 1000, isento: false, pid: "PL", parcelas: 1, data: "2026-12-08", enviada: true, partes: [{ descricao: "CNPJ 59 · Serenity", valor: 1000, comprovante: comp("l"), ok: false, dataPagamento: "2026-12-08" }] },
  { tipo: "pagamento", forma: "pix", valor: 296, isento: false, pid: "PP", parcelas: 1, data: "2026-12-08", enviada: true, partes: [{ descricao: "Conta Pix", valor: 296, comprovante: comp("p"), ok: false }] }] };
const dpsD = { PL: dp("PL", 1000, [{ destinoId: "d59", valor: 1000, regra: 0, conta: "Link · Link 59", via: "link" }], { forma: "link" }), PP: dp("PP", 296, [{ destinoId: "dPix", valor: 296, regra: 0, conta: "", via: "pix" }]) };
const contaGet = { id: "dPont", cta: "Link · Getnet", rot: "Getnet · Pontual" };
r = aplicarEdicaoAcerto(clone(lfD), clone(dpsD), { linhas: [row([{ i: 0, j: 0 }], "link", 100000, { conta: contaGet }), manter(1, 0)] }, o());
t("D1 ok", r.ok && !r.igual);
t("D2 continua Link", r.lf.linhas.find((l) => l.pid === "PL").forma === "link" && r.dps.PL.forma === "link");
t("D3 destino novo", r.lf.linhas.find((l) => l.pid === "PL").partes[0].descricao === "Getnet · Pontual" && r.dps.PL.divisoes.length === 1 && r.dps.PL.divisoes[0].destinoId === "dPont" && r.dps.PL.divisoes[0].via === "link");
t("D4 valor, parcelas, data e comprovante preservados", r.lf.linhas.find((l) => l.pid === "PL").valor === 1000 && r.lf.linhas.find((l) => l.pid === "PL").parcelas === 1 && r.lf.linhas.find((l) => l.pid === "PL").partes[0].comprovante.url === comp("l").url && r.lf.linhas.find((l) => l.pid === "PL").partes[0].ok === false);
t("D5 Pix intacto", JSON.stringify(r.lf.linhas.find((l) => l.pid === "PP")) === JSON.stringify(lfD.linhas[1]) && !r.dps.PP);
t("D6 sem cobrança nova nem pedido novo", Object.keys(r.dps).join() === "PL" && r.lf.linhas.length === 2 && r.dps.PL.status === "direcionado" && !r.lf.linhas.find((l) => l.pid === "PL").corr);
t("D7 histórico da edição", r.lf.edAcerto.hist.length === 1 && r.lf.edAcerto.hist[0].por === "Marcus Hess");

// T. TROCA DE CONTA PELO FINANCEIRO (09/12/2026): Pix marcado "Safra 46" que foi para o Sicredi 46
const { trocarContaParte, protegerTrocaConta } = await jiti.import("@/apps/montagem/domain/edicao-acerto.js");
const lfT = { id: "LFR_T", origem: "rep", linhas: [
  { tipo: "pagamento", forma: "pix", valor: 400.5, isento: false, pid: "PT", parcelas: 1, data: "2026-12-09", enviada: true, partes: [{ descricao: "CNPJ 46 · Safra", valor: 400.5, comprovante: comp("t"), ok: false }] },
  { tipo: "pagamento", forma: "dinheiro", valor: 50, isento: false, pid: "PD", partes: [{ descricao: "", valor: 50, ok: false }] }] };
const dpT = dp("PT", 400.5, [{ destinoId: "d46", valor: 400.5, regra: 0, conta: "Safra", via: "pix" }]);
const sic = { id: "d46", cta: "Sicredi", rot: "CNPJ 46 · Sicredi" }, oF = { por: "Ana Financeiro", porId: 7, ts: 2000 };
r = trocarContaParte(clone(lfT), clone(dpT), { pid: "PT", j: 0 }, sic, oF);
const pT = r.ok && r.lf.linhas[0].partes[0];
t("T1 ok", r.ok && r.de === "CNPJ 46 · Safra" && r.para === "CNPJ 46 · Sicredi");
t("T2 conta nova na parte", pT.descricao === "CNPJ 46 · Sicredi" && pT.valor === 400.5 && pT.comprovante.url === comp("t").url && pT.ok === false);
t("T3 registro (original, nova, quem, quando)", pT.contaOriginal === "CNPJ 46 · Safra" && pT.contaHist.length === 1 && pT.contaHist[0].de === "CNPJ 46 · Safra" && pT.contaHist[0].para === "CNPJ 46 · Sicredi" && pT.contaHist[0].por === "Ana Financeiro" && pT.contaHist[0].ts === 2000);
t("T4 direcionamento acompanha", r.dp.divisoes.length === 1 && r.dp.divisoes[0].destinoId === "d46" && r.dp.divisoes[0].conta === "Sicredi" && r.dp.divisoes[0].valor === 400.5 && r.dp.contaHist[0].antes[0].conta === "Safra");
t("T5 resto intacto", JSON.stringify(r.lf.linhas[1]) === JSON.stringify(lfT.linhas[1]) && r.lf.linhas[0].valor === 400.5 && !r.lf.linhas[0].corr);
const r2t = trocarContaParte(clone(r.lf), clone(r.dp), { pid: "PT", j: 0 }, { id: "d46", cta: "Itaú", rot: "CNPJ 46 · Itaú" }, { por: "Ana Financeiro", ts: 3000 });
t("T6 segunda troca guarda a original", r2t.ok && r2t.lf.linhas[0].partes[0].contaOriginal === "CNPJ 46 · Safra" && r2t.lf.linhas[0].partes[0].contaHist.length === 2);
t("T7 mesma conta = nada muda", trocarContaParte(clone(r.lf), null, { pid: "PT", j: 0 }, sic, oF).igual === true);
const lfOk = clone(lfT); lfOk.linhas[0].partes[0].ok = true;
t("T8 confirmado recusa", !trocarContaParte(lfOk, null, { pid: "PT", j: 0 }, sic, oF).ok);
t("T9 não-Pix recusa", !trocarContaParte(clone(lfT), null, { pid: "PD", j: 0 }, sic, oF).ok && !trocarContaParte(clone(lfD), null, { pid: "PL", j: 0 }, sic, oF).ok);
t("T10 pagamento inexistente recusa", !trocarContaParte(clone(lfT), null, { pid: "XX", j: 0 }, sic, oF).ok);
// trava: cópia velha (sem a troca) não volta a conta antiga; a própria rota passa
const gT = { lf_LFR_T: r.lf, dp_rPT: r.dp }, velho = { lf_LFR_T: clone(lfT), dp_rPT: clone(dpT) };
velho.lf_LFR_T.linhas[0].partes[0].dataPagamento = "2026-12-09";   // outra mudança legítima da tela velha
const nV = protegerTrocaConta(gT, velho, false);
t("T11 trava devolve a conta trocada", nV === 2 && velho.lf_LFR_T.linhas[0].partes[0].descricao === "CNPJ 46 · Sicredi" && velho.lf_LFR_T.linhas[0].partes[0].contaHist.length === 1 && velho.lf_LFR_T.linhas[0].partes[0].contaOriginal === "CNPJ 46 · Safra");
t("T12 trava mantém o resto da tela velha", velho.lf_LFR_T.linhas[0].partes[0].dataPagamento === "2026-12-09");
t("T13 trava devolve o direcionamento", velho.dp_rPT.divisoes[0].conta === "Sicredi" && velho.dp_rPT.contaHist.length === 1);
const pr = { lf_LFR_T: clone(lfT) };
t("T14 rota da troca passa", protegerTrocaConta(gT, pr, true) === 0 && pr.lf_LFR_T.linhas[0].partes[0].descricao === "CNPJ 46 · Safra");
const atual = { lf_LFR_T: clone(r.lf) };
t("T15 cópia atual não é mexida", protegerTrocaConta(gT, atual, false) === 0);
// Editar acerto do Marcus também registra a troca de conta
r = aplicarEdicaoAcerto(clone(lfT), { PT: clone(dpT) }, { linhas: [row([{ i: 0, j: 0 }], "pix", 40050, { conta: sic }), manter(1, 0)] }, o());
const pE = r.ok && r.lf.linhas.find((l) => l.pid === "PT").partes[0];
t("T16 Editar acerto registra a conta", r.ok && pE.descricao === "CNPJ 46 · Sicredi" && pE.contaOriginal === "CNPJ 46 · Safra" && pE.contaHist && pE.contaHist[0].de === "CNPJ 46 · Safra" && pE.contaHist[0].por === "Marcus Hess");
// E. Editar TODOS (Marcus, 11/12/2026): "já pago", pedido solto, dinheiro e acerto sem lançamento
const { aplicarEdicaoFora, semLancamento, foraDoLancamento } = await jiti.import("@/apps/montagem/domain/edicao-acerto.js");
const dpsE = { dp_a: dp("PA", 28, [], { id: "ra", pagos: [{ forma: "dinheiro", valor: 200, obs: "DINHEIRO" }, { forma: "link", valor: 138, cnpj: "59", parcInf: 2, obs: "" }] }),
  dp_b: dp("PB", 1377.6, [{ destinoId: "dA", valor: 1377.6, regra: 0, conta: "", via: "pix" }], { id: "rb", comprovante: { nome: "x.jpg" } }) };
const lfE = semLancamento(dpsE.dp_a);
let itensE = foraDoLancamento(lfE, Object.values(dpsE), []);
t("E1 sem lançamento lista pedidos e já pagos", itensE.filter((x) => x.tipo === "pedido").length === 2 && itensE.filter((x) => x.tipo === "pago").length === 2);
const din = itensE.find((x) => x.forma === "dinheiro"), solto = itensE.find((x) => x.id === "rb");
let f = aplicarEdicaoFora(clone(dpsE), itensE, [{ chave: din.chave, forma: "dinheiro", valorCent: 25000 }, { chave: solto.chave, forma: "pix", valorCent: 137960 }], o());
t("E2 ok", f.ok);
t("E3 já pago muda valor e guarda a edição", f.dps.dp_a.pagos[0].valor === 250 && f.dps.dp_a.pagos[0].edK === din.chave && f.dps.dp_a.pagosEditados.length === 1 && f.dps.dp_a.pagos[1].valor === 138);
t("E4 pedido solto muda valor e mantém a conta", f.dps.dp_b.valor === 1379.6 && f.dps.dp_b.divisoes[0].valor === 1379.6 && f.dps.dp_b.divisoes[0].destinoId === "dA" && f.dps.dp_b.status === "direcionado");
const velhoE = { dp_a: clone(dpsE.dp_a), dp_b: clone(dpsE.dp_b) };
protegerEdicaoAcerto({ dp_a: f.dps.dp_a, dp_b: f.dps.dp_b }, velhoE, false);
t("E5 tela velha não desfaz", velhoE.dp_a.pagos[0].valor === 250 && velhoE.dp_b.valor === 1379.6);
itensE = foraDoLancamento(lfE, [f.dps.dp_a, f.dps.dp_b], []);
t("E6 segunda edição acha o mesmo pagamento", itensE.some((x) => x.chave === din.chave && x.valor === 250));
const link = foraDoLancamento(lfE, Object.values(dpsE), []).find((x) => x.forma === "link");
f = aplicarEdicaoFora(clone(dpsE), foraDoLancamento(lfE, Object.values(dpsE), []), [{ chave: link.chave, forma: "pix", valorCent: 13800, conta: { id: "dZ", cta: "", rot: "Sicredi 59" } }], o());
t("E7 já pago muda de Link para Pix com conta", f.ok && f.dps.dp_a.pagos[1].forma === "pix" && f.dps.dp_a.pagos[1].obs === "Sicredi 59" && f.dps.dp_a.pagos[1].cnpj === "");
t("E8 confirmado não edita", !aplicarEdicaoFora({ dp_b: dp("PB", 10, [], { id: "rb", status: "confirmado" }) }, [{ tipo: "pedido", chave: "o:rb", id: "rb" }], [{ chave: "o:rb", forma: "pix", valorCent: 100 }], o()).ok);
r = aplicarEdicaoAcerto(clone(lfD), clone(dpsD), { linhas: [manter(0, 0), row([{ i: 1, j: 0 }], "dinheiro", 29600)] }, o());
t("E9 Pix vira dinheiro", r.ok && r.lf.linhas.find((l) => l.pid === "PP").forma === "dinheiro" && r.lf.linhas.find((l) => l.pid === "PP").partes[0].descricao === "Dinheiro" && r.dps.PP.forma === "dinheiro" && r.dps.PP.divisoes.length === 0);

console.log("edição do acerto: " + ok + " OK, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
