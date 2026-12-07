// TESTE (07/12/2026, P0 integridade dos acertos): isolamento do atendimento no servidor (src/server/isolamento-atendimento.js). Dados INVENTADOS, em memória, não grava nada e não abre o banco.
// Uso: node scripts/testar-isolamento-atendimento.mjs (saída 1 = falha). Caso real que originou: Manuelly x Sara (03 e 04/12/2026) e Isabelly x Alessandra (30/11/2026).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { conflitoDoAcerto: cf, fraseDoConflito, pidsDeOutroAtendimento: fora, limparRascunho, nomeIgual } = await jiti.import("@/server/isolamento-atendimento");
let ok = 0, bad = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  OK   " + n); } else { bad++; console.log("  FALHA " + n + " -> " + (x === undefined ? "" : JSON.stringify(x))); } };
const A = (kitId, rev, data, conds, pids, extra) => Object.assign({ tipo: "acerto", kitId, rev, data, condicionaisSelecionadas: conds, pagamentos: (pids || []).map((p) => (p ? { pid: p, forma: "pix", valor: 10 } : { forma: "dinheiro", valor: 10 })) }, extra || {});
// 1) caso real: o acerto da revendedora B foi gravado com a condicional da A (formulário levado de uma para a outra)
const banco = { a_B: A("KB", "Revendedora B", "2026-12-04", ["900", "901", "902"], ["pB"]) };
let r = cf(banco, {}, "a_A", A("KA", "Revendedora A", "2026-12-03", ["900"], ["pA", ""]));
t("condicional que já está em outro acerto: recusa", r && r.tipo === "condicional" && r.valor === "900" && r.chave === "a_B", r);
t("frase diz a condicional e de quem é", /900/.test(fraseDoConflito(r)) && /Revendedora B/.test(fraseDoConflito(r)));
// 2) depois de corrigir o registro da B (sem a condicional da A), o acerto da A entra
t("registro corrigido: o acerto certo entra", cf({ a_B: A("KB", "Revendedora B", "2026-12-04", ["901", "902"], ["pB"]) }, {}, "a_A", A("KA", "Revendedora A", "2026-12-03", ["900"], ["pA"])) === null);
// 3) pagamento (pid) que já está em outro acerto
r = cf(banco, {}, "a_A", A("KA", "Revendedora A", "2026-12-03", ["950"], ["pB"]));
t("pagamento que já está em outro acerto: recusa", r && r.tipo === "pagamento" && r.valor === "pB", r);
// 4) atualizar o MESMO registro passa sempre; o mesmo kit fica com a trava do kit (acertoDoMesmoKit)
t("o próprio registro não é conflito", cf(banco, {}, "a_B", banco.a_B) === null);
t("outro registro do MESMO kit não é tratado aqui", cf(banco, {}, "a_B2", A("KB", "Revendedora B", "2026-12-04", ["900"], ["pB"])) === null);
// 5) acerto reaberto (cancelado) ou apagado não segura nada
t("acerto cancelado não segura a condicional", cf({ a_B: Object.assign({}, banco.a_B, { cancelado: true }) }, {}, "a_A", A("KA", "Revendedora A", "2026-12-03", ["900"], [])) === null);
t("acerto apagado não segura a condicional", cf({ a_B: { _apagado: true } }, {}, "a_A", A("KA", "Revendedora A", "2026-12-03", ["900"], [])) === null);
// 6) o que esta mesma gravação já aceitou também conta (dois acertos no mesmo envio)
r = cf({}, { a_B: banco.a_B }, "a_A", A("KA", "Revendedora A", "2026-12-03", ["902"], []));
t("conflito com acerto aceito no mesmo envio", r && r.tipo === "condicional" && r.valor === "902", r);
// 7) a mesma revendedora no mesmo dia: um acerto só, salvo operação distinta provada (condicionais diferentes nos dois)
const dia = { a_1: A("K1", "Maria José da Silva", "2026-12-05", [], ["p1"]) };
r = cf(dia, {}, "a_2", A("K2", "MARIA JOSE  DA SILVA", "2026-12-05", [], ["p2"]));
t("mesma revendedora (com acento e caixa diferentes) no mesmo dia: recusa", r && r.tipo === "dia", r);
t("mesma revendedora em OUTRO dia: entra", cf(dia, {}, "a_2", A("K2", "Maria José da Silva", "2026-12-06", [], ["p2"])) === null);
t("outra revendedora no mesmo dia: entra", cf(dia, {}, "a_2", A("K2", "Maria Josefa da Silva", "2026-12-05", [], ["p2"])) === null);
t("mesmo dia com condicionais diferentes nos dois = operação distinta: entra", cf({ a_1: A("K1", "Maria José da Silva", "2026-12-05", ["100"], ["p1"]) }, {}, "a_2", A("K2", "Maria José da Silva", "2026-12-05", ["200"], ["p2"])) === null);
t("mesmo dia, só um dos dois tem condicional: recusa", (cf({ a_1: A("K1", "Maria José da Silva", "2026-12-05", ["100"], ["p1"]) }, {}, "a_2", A("K2", "Maria José da Silva", "2026-12-05", [], ["p2"])) || {}).tipo === "dia");
// 8) reposição, multa e outros tipos não entram na regra
t("registro que não é acerto passa", cf(banco, {}, "a_R", Object.assign(A("KA", "Revendedora A", "2026-12-03", ["900"], ["pB"]), { tipo: "reposicao" })) === null);
t("o banco não é alterado", banco.a_B.condicionaisSelecionadas.length === 3 && banco.a_B.pagamentos.length === 1);
// 9) pagamento pelo pedido do Direcionar: outro kit E outra revendedora = de outro atendimento
const donos = { pA: { kitId: "KA", rev: "Revendedora A" }, pR: { kitId: "U123", rev: "Revendedora B" }, pS: { kitId: "KX", rev: "" } };
t("pedido de outro kit e de outra revendedora: é de outro atendimento", fora(["pA", "pB"], "KB", "Revendedora B", donos).join() === "pA");
t("a mesma revendedora com o rascunho no código dela (R…) e o pedido no kit (U…): não é vazamento", fora(["pR"], "R000123", "REVENDEDORA B", donos).length === 0);
t("pedido sem nome de revendedora ou pagamento sem pedido: fica", fora(["pS", "pZ"], "KB", "Revendedora B", donos).length === 0);
t("o próprio kit: fica", fora(["pA"], "KA", "Outra grafia", donos).length === 0);
// 10) rascunho: sai só o pagamento de outro atendimento; dinheiro (sem pid) e o próprio ficam; sem nada para tirar devolve os MESMOS dados
const rasc = { tela: "acerto", acertoForm: { vendaBruta: 540, pagamentos: [{ forma: "dinheiro", valor: 150 }, { pid: "pA", forma: "pix", valor: 255 }, { pid: "pB", forma: "pix", valor: 99 }], condicionaisSelecionadas: ["901"] } };
const l1 = limparRascunho(rasc, "KB", "Revendedora B", donos);
t("rascunho da B devolve sem o Pix da A", l1.tirados.join() === "pA" && l1.dados.acertoForm.pagamentos.length === 2 && l1.dados.acertoForm.pagamentos.every((p) => p.pid !== "pA"), l1.tirados);
t("o resto do rascunho fica igual", l1.dados.tela === "acerto" && l1.dados.acertoForm.vendaBruta === 540 && l1.dados.acertoForm.condicionaisSelecionadas[0] === "901");
t("o rascunho original não é alterado", rasc.acertoForm.pagamentos.length === 3);
const l2 = limparRascunho(rasc, "KA", "Revendedora A", donos);
t("rascunho da própria A fica inteiro (mesmo objeto)", l2.dados === rasc && l2.tirados.length === 0);
t("rascunho sem formulário não quebra", limparRascunho({ tela: "x" }, "KA", "A", donos).tirados.length === 0 && limparRascunho(null, "KA", "A", donos).dados === null);
t("nome igual ignora acento, caixa e espaço", nomeIgual("  José  da Conceição ") === "JOSE DA CONCEICAO");
// 11) o ajuste da equipe (ax_) vale por cima do registro: depois de corrigir o registro da B pelo ajuste, o acerto da A entra
t("ajuste da equipe tira a condicional do outro acerto: entra", cf({ a_B: banco.a_B, ax_B: { condicionaisSelecionadas: ["901", "902"] } }, {}, "a_A", A("KA", "Revendedora A", "2026-12-03", ["900"], ["pA"])) === null);
t("ajuste apagado não vale", (cf({ a_B: banco.a_B, ax_B: { _apagado: true, condicionaisSelecionadas: [] } }, {}, "a_A", A("KA", "Revendedora A", "2026-12-03", ["900"], [])) || {}).tipo === "condicional");
// 12) rascunho: pedido criado ANTES da correção da tela não sai sozinho (o dono pode estar trocado); criado depois, sai
const CORTE = 1000, dT = { pV: { kitId: "KA", rev: "Revendedora A", ts: 999 }, pN: { kitId: "KA", rev: "Revendedora A", ts: 1000 } };
t("pedido antigo: fica no rascunho; pedido novo: sai", fora(["pV", "pN"], "KB", "Revendedora B", dT, CORTE).join() === "pN");
t("sem corte (registro do acerto): os dois são de outro atendimento", fora(["pV", "pN"], "KB", "Revendedora B", dT).length === 2);
const l3 = limparRascunho({ acertoForm: { pagamentos: [{ pid: "pV" }, { pid: "pN" }] } }, "KB", "Revendedora B", dT, CORTE);
t("rascunho com corte: sai só o novo", l3.tirados.join() === "pN" && l3.dados.acertoForm.pagamentos.length === 1);
console.log("\n" + ok + " ok, " + bad + " falha(s)"); process.exit(bad ? 1 : 0);
