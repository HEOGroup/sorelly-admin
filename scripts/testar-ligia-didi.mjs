// Lígia e Didi são a MESMA pessoa (Marcus, 01/12/2026). Dados inventados, nada grava no servidor.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const p = await jiti.import("@/apps/montagem/domain/producao");
let ok = 0, falha = 0; const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra ? " · " + extra : "")); } };
const N = "Ligia (Didi)";
// preço
t("R$ 0,45 até 30/11", p.precoPecaCasa(N, "2026-11-27") === 0.45);
t("R$ 0,45 a partir de 01/12 (Lígia/Didi mantém)", p.precoPecaCasa(N, "2026-12-05") === 0.45);
t("Didi antigo segue em R$ 0,45", p.precoPecaCasa("Didi", "2026-12-05") === 0.45);
t("outra pessoa cai para R$ 0,30 em 01/12", p.precoPecaCasa("Rayssa", "2026-12-05") === 0.30);
// regra DEFINITIVA (Marcus, 01/12/2026): Dávila, Leci e Lígia (Didi) R$ 0,45; todas as demais R$ 0,30 a partir de 01/12
t("Dávila segue em R$ 0,45 em dezembro; Leci vale R$ 0,30 (decisão de 20/12/2026)", p.precoPecaCasa("Davila Aline", "2026-12-10") === 0.45 && p.precoPecaCasa("Leci Rosa", "2026-12-10") === 0.3);
t("Crisbele, Michele e Amanda caem para R$ 0,30 em dezembro", ["Crisbele Silva", "Michele Brito", "Amanda de Miranda", "Deysiane", "Agatha"].every((n) => p.precoPecaCasa(n, "2026-12-10") === 0.30));
t("até 30/11 todas em R$ 0,45 (valores anteriores preservados)", ["Crisbele Silva", "Rayssa", "Leci Rosa"].every((n) => p.precoPecaCasa(n, "2026-11-30") === 0.45));
// lista e bônus
t("é externa", p.ehExterna(N) && p.ehExterna("Didi") && p.ehExterna("Ligia"));
const base = { seq: 0, notas: [], movCasa: [], lancamentos: {}, historico: [], funcionarias: [], codigos: [], ajustes: [], pagos: {}, diasPagos: {}, controleCasa: {}, envios: {}, saldoExterna: {} };
const lista = p.listaExternas({ ...base, movCasa: [{ func: "Didi", codigo: "X1", qtd: 1 }, { func: "Ligia", codigo: "X2", qtd: 1 }, { func: N, codigo: "X3", qtd: 1 }] });
t("lista com a pessoa uma vez só", lista.filter((n) => /didi|ligia/i.test(n)).length === 1 && lista.includes(N), lista.join(" | "));
// cenário: 781 conhecidas + 4 sem código = 785 enviadas em 19/11; devolução de 785 em 27/11; novo envio de 201 em 27/11
let pr = JSON.parse(JSON.stringify(base));
const mov = (dia, codigo, qtd) => { pr.seq++; pr.movCasa.push({ id: pr.seq, dia, func: N, codigo, qtd, feitas: 0, por: "t", em: dia }); };
mov("2026-11-19", "BB1350", 591); mov("2026-11-19", "BB1354", 190); mov("2026-11-19", "SEMCODIGO", 4);
const r = p.prReduz({ pr }, { op: "nota_devolucao", dia: "2026-11-27", func: N, resp: "Teste", por: "t", itens: [{ codigo: "BB1350", produzidas: 591 }, { codigo: "BB1354", produzidas: 190 }, { codigo: "SEMCODIGO", produzidas: 4 }] });
t("nota de devolução aceita", !!(r.patch && r.patch.pr), r.msg); pr = r.patch.pr;
const r2 = p.prReduz({ pr }, { op: "nota_envio", dia: "2026-11-27", func: N, resp: "Teste", por: "t", itens: [{ codigo: "B5323", qtd: 49 }, { codigo: "B5324", qtd: 103 }, { codigo: "B5318", qtd: 49 }] });
t("nota de envio aceita", !!(r2.patch && r2.patch.pr), r2.msg); pr = r2.patch.pr;
const rs = p.resumoExterna(pr, 2026, 11, N);
t("785 peças produzidas", rs.pecas === 785, "pecas=" + rs.pecas);
t("785 × R$ 0,45 = R$ 353,25", Math.abs(rs.valor - 353.25) < 0.005, "valor=" + rs.valor);
const sit = p.situacaoCasa(pr, N); const emPosse = (Array.isArray(sit) ? sit : sit.linhas || sit.itens || []).reduce((a, x) => a + (x.comEla != null ? x.comEla : x.saldo != null ? x.saldo : 0), 0);
t("201 peças em posse", emPosse === 201 || rs.comEla === 201, "emPosse=" + emPosse + " comEla=" + rs.comEla);
t("devolução repetida é recusada (sem pagar em dobro)", !p.prReduz({ pr }, { op: "nota_devolucao", dia: "2026-11-27", func: N, resp: "Teste", por: "t", itens: [{ codigo: "BB1350", produzidas: 591 }, { codigo: "BB1354", produzidas: 190 }, { codigo: "SEMCODIGO", produzidas: 4 }] }).patch.pr);
console.log("\n" + ok + " ok, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
