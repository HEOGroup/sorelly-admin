// Teste isolado (sem banco, dados inventados) de EXCLUIR uma forma de pagamento do acerto (10/12/2026). Uso: node scripts/testar-excluir-pagamento.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { aplicarEdicaoAcerto, aplicarExclusoes, foraDoLancamento, protegerEdicaoAcerto, chavePago } = await jiti.import("@/apps/montagem/domain/edicao-acerto.js");
const { pfDaEdicao } = await jiti.import("@/apps/montagem/domain/edicao-pf.js");
const { dpReduz } = await jiti.import("@/apps/montagem/domain/direcionar-pix.js");
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };
const clone = (x) => JSON.parse(JSON.stringify(x));
const o = (x) => Object.assign({ por: "Marcus Hess", ts: 5000, novoPid: () => "NOVO" }, x || {});
const parte = (valor, descricao) => ({ valor, descricao, ok: false, comprovante: { nome: "c.jpg", url: "/api/arquivo/ar_" + "a".repeat(32) + ".jpg" } });
const linha = (pid, forma, valor, desc) => ({ tipo: "pagamento", forma, valor, isento: false, pid, parcelas: 1, data: "2026-12-10", enviada: true, partes: [parte(valor, desc)] });
const pedido = (id, pid, valor, extra) => Object.assign({ id, pid, origem: "rep", kitId: "K1", status: "direcionado", valor, aPagar: 1000, divisoes: [], pagos: [] }, extra || {});
const pfBase = (lancamentos, mqPassadas) => ({ fornecedores: [{ id: 1, nome: "Fornecedor X", tipo: "fornecedor" }], pedidos: [], acertos: {}, pagamentos: [], lancamentos, mqPassadas, mqFech: {}, mqBaixas: [], mqDist: {}, seq: { L: 100, mqP: 100, P: 10, F: 10 } });

// A. sobra de versão anterior (pedido solto de 28 + "já pago" de 972) junto da linha atual de 1.000
const lfA = { id: "LFR_PK1", origem: "rep", pedidoRep: "K1", linhas: [linha("NOVA", "pix", 1000, "Fornecedor X")] };
const dpsA = { dp_rNOVA: pedido("rNOVA", "NOVA", 1000, { divisoes: [{ destinoId: "dX", valor: 1000, via: "pix" }] }), dp_rVELHA: pedido("rVELHA", "VELHA", 28, { pagos: [{ pid: "ANTES", forma: "pix", valor: 972 }] }), dp_rOUTRO: pedido("rOUTRO", "OUTRO", 50, { kitId: "K2" }) };
const itens = foraDoLancamento(lfA, Object.values(dpsA));
t("A mostra as duas sobras e nada mais", itens.length === 2 && itens[0].chave === "o:rVELHA" && itens[1].chave === "p:ANTES" && itens[1].valor === 972);

// A1. excluir só o "já pago": linha e pedido solto ficam
let x = aplicarExclusoes(lfA, clone(dpsA), o({ itens: [itens[1]] }));
t("A1 tira só o já pago", x.dps.dp_rVELHA.pagos.length === 0 && x.dps.dp_rVELHA.status === "direcionado" && x.dps.dp_rNOVA.status === "direcionado" && x.dps.dp_rNOVA.valor === 1000 && x.dps.dp_rNOVA.pagosExcluidos[0].chave === "p:ANTES");
t("A1 histórico", x.dps.dp_rVELHA.pagosExcluidos[0].valor === 972 && x.lf.edAcerto.pagosFora[0].chave === "p:ANTES" && x.lf.linhas.length === 1);
t("A1 some da lista", foraDoLancamento(x.lf, Object.values(Object.assign(clone(dpsA), x.dps))).length === 1);
// A1b. a sincronização do admin das representantes não traz de volta
const dpState = { pix: [clone(x.dps.dp_rVELHA)] };
const r1 = dpReduz({ dp: dpState }, { op: "rep_ctx", kitId: "K1", ctx: { vendas: 1, aPagar: 1000, pagos: [{ pid: "ANTES", forma: "pix", valor: 972 }, { pid: "LINK", forma: "link", valor: 5 }] } });
t("A1b rep_ctx não recria", r1.patch.dp.pix[0].pagos.length === 1 && r1.patch.dp.pix[0].pagos[0].pid === "LINK");
// A1c. gravação de uma tela velha não traz de volta
let guard = { dp_rVELHA: clone(x.dps.dp_rVELHA) }, novo = { dp_rVELHA: clone(dpsA.dp_rVELHA) };
protegerEdicaoAcerto(guard, novo, false);
t("A1c trava o já pago", novo.dp_rVELHA.pagos.length === 0 && novo.dp_rVELHA.pagosExcluidos.length === 1);

// A2. excluir o pedido solto
x = aplicarExclusoes(lfA, clone(dpsA), o({ itens: [itens[0]] }));
t("A2 pedido cancelado com histórico", x.dps.dp_rVELHA.status === "cancelado" && x.dps.dp_rVELHA.excluidoDoAcerto === 5000 && x.dps.dp_rVELHA.historico[0].antes.valor === 28 && x.dps.dp_rNOVA.status === "direcionado" && x.dps.dp_rNOVA.valor === 1000);
guard = { dp_rVELHA: clone(x.dps.dp_rVELHA) }; novo = { dp_rVELHA: clone(dpsA.dp_rVELHA) }; protegerEdicaoAcerto(guard, novo, false);
t("A2 trava o pedido cancelado", novo.dp_rVELHA.status === "cancelado");

// A2b. excluir as duas sobras de uma vez: o bloqueio do "já pago" vale mesmo no pedido que saiu e passa para os outros pedidos do acerto
x = aplicarExclusoes(lfA, clone(dpsA), o({ itens: [itens[0], itens[1]] }));
t("A2b os dois bloqueios gravados", x.dps.dp_rVELHA.status === "cancelado" && x.dps.dp_rVELHA.pagos.length === 0 && ["p:ANTES", "p:VELHA"].every((k) => x.dps.dp_rNOVA.pagosExcluidos.some((z) => z.chave === k)));
const r2 = dpReduz({ dp: { pix: Object.values(x.dps) } }, { op: "rep_ctx", kitId: "K1", ctx: { vendas: 1, aPagar: 1000, pagos: [{ pid: "ANTES", forma: "pix", valor: 972 }, { pid: "VELHA", forma: "pix", valor: 28 }] } });
t("A2b a sincronização não traz nenhum dos dois", r2.patch.dp.pix.every((y) => (y.pagos || []).length === 0));

// A3. excluir a ÚNICA linha: pode, porque ainda há outro pagamento; sem outro, não pode
let r = aplicarEdicaoAcerto(clone(lfA), { NOVA: clone(dpsA.dp_rNOVA) }, { linhas: [] }, o({ outros: 2 }));
t("A3 exclui a única linha", r.ok && r.lf.linhas.length === 0 && r.dps.NOVA.status === "cancelado" && r.dps.NOVA.excluidoDoAcerto === 5000 && r.excluidas.length === 1 && r.lf.edAcerto.retirados.NOVA);
const r0 = aplicarEdicaoAcerto(clone(lfA), { NOVA: clone(dpsA.dp_rNOVA) }, { linhas: [] }, o({ outros: 0 }));
t("A3 sem outro pagamento recusa", !r0.ok && /sem nenhum pagamento/.test(r0.erro));
// A3b. Negociações: o abatimento ligado ao pedido sai, o resto fica
let pf = pfBase([{ id: 1, fornId: 1, valor: 1000, origemPix: "rNOVA#0", lf: { pid: "NOVA" }, data: "2026-12-10", chave: "" }, { id: 2, fornId: 1, valor: 300, origemPix: "outro#0", data: "2026-12-10", chave: "" }], []);
let p = pfDaEdicao(pf, { destinos: [{ id: "dX", tipo: "FORNECEDOR", nome: "Fornecedor X" }] }, { dp_rNOVA: dpsA.dp_rNOVA }, { dp_rNOVA: r.dps.NOVA }, { por: "Marcus Hess", data: "2026-12-10", lfId: lfA.id, excluidas: r.excluidas, mapa: r.mapa });
t("A3b abatimento retirado", p.pf.lancamentos.find((l) => l.id === 1).retirado === true && !p.pf.lancamentos.find((l) => l.id === 2).retirado);

// B. interno: três formas (link, cartão Getnet, Pix); excluir o cartão do meio
const lfB = { id: "LFIK9", internoId: "IK9", linhas: [linha("", "link", 100, "Link 59"), linha("", "credito", 200, "CRÉDITO - GETNET - P"), linha("", "pix", 300, "Conta 59")] };
lfB.linhas.forEach((q) => delete q.pid);
const dpsB = { dp_PIIK9: { id: "PIIK9", internoId: "IK9", origem: "interno", status: "direcionado", valor: 300, linhas: [2], partes: [{ forma: "pix", valor: 300 }], divisoes: [{ destinoId: "dC", valor: 300 }], pagos: [{ forma: "link", valor: 100, pagId: "LFIK9#0", linha: 0 }, { forma: "credito", valor: 200, pagId: "LFIK9#1", linha: 1 }] } };
t("B nada de fora (resumos são das próprias linhas)", foraDoLancamento(lfB, Object.values(dpsB)).length === 0);
r = aplicarEdicaoAcerto(clone(lfB), {}, { linhas: [{ manter: true, de: [{ i: 0, j: 0 }] }, { manter: true, de: [{ i: 2, j: 0 }] }] }, o());
t("B sai só o cartão", r.ok && r.lf.linhas.length === 2 && r.lf.linhas[1].valor === 300 && r.excluidas.length === 1 && r.excluidas[0].i === 1 && r.mapa[2] === 1);
x = aplicarExclusoes(r.lf, clone(dpsB), o({ excluidas: r.excluidas, mapa: r.mapa }));
const dB = x.dps.dp_PIIK9;
t("B pedido continua apontando para o Pix", dB.status === "direcionado" && dB.valor === 300 && JSON.stringify(dB.linhas) === "[1]");
t("B resumo do cartão some e o do link fica", dB.pagos.length === 1 && dB.pagos[0].forma === "link" && !dB.pagosExcluidos && x.lf.edAcerto.semPid === 1);
pf = pfBase([{ id: 3, fornId: 1, valor: 300, origemPix: "PIIK9#0", lf: { internoId: "IK9", li: 2, k: 0 }, data: "2026-12-10", chave: "" }], [{ id: 7, maq: "Getnet", valor: 200, data: "2026-12-10", rev: "R", origemPix: "LF:LFIK9#1", lf: { internoId: "IK9", li: 1, k: 0 } }, { id: 8, maq: "Getnet", valor: 90, data: "2026-12-10", rev: "S", origemPix: "LF:OUTRO#0" }]);
p = pfDaEdicao(pf, { destinos: [] }, {}, {}, { por: "Marcus Hess", data: "2026-12-10", lfId: lfB.id, internoId: "IK9", excluidas: r.excluidas, mapa: r.mapa });
t("B passada do cartão excluído sai; a de outro acerto fica", p.pf.mqPassadas.length === 1 && p.pf.mqPassadas[0].id === 8);
t("B vínculo do Pix acompanha a nova posição, sem perder o abatimento", !p.pf.lancamentos[0].retirado && p.pf.lancamentos[0].lf.li === 1);
guard = { lf_LFIK9: x.lf }; novo = { lf_LFIK9: clone(lfB) }; protegerEdicaoAcerto(guard, novo, false);
t("B gravação velha não recria a linha", novo.lf_LFIK9.linhas.length === 2);
// B2. excluir a linha que o pedido paga: o pedido é cancelado
r = aplicarEdicaoAcerto(clone(lfB), {}, { linhas: [{ manter: true, de: [{ i: 0, j: 0 }] }, { manter: true, de: [{ i: 1, j: 0 }] }] }, o());
x = aplicarExclusoes(r.lf, clone(dpsB), o({ excluidas: r.excluidas, mapa: r.mapa }));
t("B2 pedido cancelado", x.dps.dp_PIIK9.status === "cancelado");
t("chave estável", chavePago({ pid: "a" }) === "p:a" && chavePago({ forma: "pix", valor: 1.5 }) === "v:pix|150|");
console.log("excluir pagamento: " + ok + " OK, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
