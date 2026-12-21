// Encaminhamento AUTOMÁTICO da domiciliar ao Financeiro ao fechar o ciclo (Diretoria, 02/12/2026; substitui a liberação do RH de 01/12/2026).
// Dados inventados, tudo em memória: nada grava no servidor, nada paga. Roda com: node scripts/testar-producao-envio-automatico.mjs
import { createJiti } from "jiti"; import path from "node:path"; import fs from "node:fs";
const raiz = process.cwd(); const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const p = await jiti.import("@/apps/montagem/domain/producao");
let ok = 0, falha = 0; const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra ? " · " + extra : "")); } };
const base = () => ({ v: 1, seq: 0, notas: [], movCasa: [], lancamentos: {}, historico: [], funcionarias: [], codigos: [], ajustes: [], pagos: {}, diasPagos: {}, controleCasa: {}, envios: {}, saldoExterna: {}, conferidos: {}, liberados: {} });
const lanc = (pr, dia, func, qtd) => { (pr.lancamentos[dia] = pr.lancamentos[dia] || []).push({ func, codigo: "B1", qtd, valor: qtd * 0.3, unidade: "CASA" }); };
const lista = (pr, hoje) => p.pagamentosDaProducao(pr, hoje).filter((x) => x.tipo === "Produção externa");
const da = (pr, hoje, func) => lista(pr, hoje).filter((x) => x.func === func);
// o que o Direcionar mostra sozinho (mesmo filtro de pages/DirecionarPix.js)
const direcionar = (pr, hoje) => lista(pr, hoje).filter((q) => q.noFinanceiro && !q.pago && q.valor > 0.004 && !q.envio && !q.envio2);

console.log("1. Fechamento do ciclo mensal (22 a 21; primeiro ciclo de 01/12 a 21/12/2026: regra de 20/12/2026, que substitui o corte do dia 20)");
let pr = base(); lanc(pr, "2026-12-05", "Teste Ana", 100); lanc(pr, "2026-12-10", "Teste Ana", 50); lanc(pr, "2026-12-18", "Teste Ana", 20);
t("um único pagamento por pessoa e ciclo (3 dias lançados)", da(pr, "2026-12-10", "Teste Ana").length === 1 && da(pr, "2026-12-10", "Teste Ana")[0].dias.length === 3);
// SUBSTITUÍDO em 20/12/2026 (Marcus): a entrega lançada fica disponível na hora; o dia 20 só encerra a competência
t("ciclo aberto no dia 20: a competência ainda não encerrou, mas o valor JÁ está disponível no Financeiro", da(pr, "2026-12-20", "Teste Ana")[0].cicloFechado === false && da(pr, "2026-12-20", "Teste Ana")[0].noFinanceiro === true);
// SUBSTITUÍDO em 20/12/2026 (Marcus): o ciclo fecha no dia 21, inclusive (antes: "no dia 21 o ciclo fechou" e "fim do ciclo é o dia 20")
t("no dia 21 a competência ainda está aberta (o dia 21 entra no ciclo) e o valor segue disponível", da(pr, "2026-12-21", "Teste Ana")[0].cicloFechado === false && da(pr, "2026-12-21", "Teste Ana")[0].noFinanceiro === true);
t("no dia 22 o ciclo fechou: continua no Financeiro", da(pr, "2026-12-22", "Teste Ana")[0].cicloFechado === true && da(pr, "2026-12-22", "Teste Ana")[0].noFinanceiro === true);
t("fim do ciclo é o dia 21", da(pr, "2026-12-22", "Teste Ana")[0].cicloFim === "2026-12-21");
t("sem nenhuma liberação do RH, ciclo fechado vai ao Financeiro", da(pr, "2026-12-22", "Teste Ana")[0].liberado === null && da(pr, "2026-12-22", "Teste Ana")[0].noFinanceiro === true);
t("valor apurado = peças × valor vigente (170 × R$ 0,30 = R$ 51,00), fechar não muda o valor", Math.abs(da(pr, "2026-12-22", "Teste Ana")[0].valor - 51) < 0.005, "valor=" + da(pr, "2026-12-22", "Teste Ana")[0].valor);
t("aparece no Direcionar uma vez, com o valor certo", direcionar(pr, "2026-12-22").length === 1 && Math.abs(direcionar(pr, "2026-12-22")[0].valor - 51) < 0.005);
t("com ciclo aberto o Direcionar JÁ mostra a entrega lançada (decisão de 20/12/2026)", direcionar(pr, "2026-12-15").length > 0);

console.log("2. A liberação do RH não condiciona mais nada");
const id = da(pr, "2026-12-10", "Teste Ana")[0].id;
let r = p.prReduz({ pr }, { op: "pag_liberar", id, por: "RH" }); const prLib = r.patch && r.patch.pr;
t("a operação antiga continua gravando (histórico preservado)", !!prLib && !!prLib.liberados[id]);
t("liberar nunca foi condição: com ciclo aberto o valor já está no Financeiro (20/12/2026)", da(prLib, "2026-12-10", "Teste Ana")[0].noFinanceiro === true);
t("liberar não muda o valor", Math.abs(da(prLib, "2026-12-10", "Teste Ana")[0].valor - 51) < 0.005);
t("histórico: pr.liberados continua sendo lido (quem liberou aparece)", da(prLib, "2026-12-22", "Teste Ana")[0].liberado && da(prLib, "2026-12-22", "Teste Ana")[0].liberado.por === "RH");

console.log("3. Idempotência e persistência");
const antes = JSON.stringify(pr); const a1 = JSON.stringify(lista(pr, "2026-12-22")), a2 = JSON.stringify(lista(pr, "2026-12-22"));
t("calcular de novo dá o mesmo resultado", a1 === a2);
t("calcular não altera o estado salvo (pr)", JSON.stringify(pr) === antes);
let pr2 = JSON.parse(JSON.stringify(pr)); pr2.envios[id] = { numero: "Produção externa · Teste Ana · 30/12/2026", valor: 51 };
t("com pedido já criado (envio gravado) o Direcionar não duplica", direcionar(pr2, "2026-12-22").length === 0);
t("o envio gravado é lido no pagamento (um só pedido principal)", da(pr2, "2026-12-22", "Teste Ana")[0].envio.valor === 51 && da(pr2, "2026-12-22", "Teste Ana")[0].envio2 === null);

console.log("4. Pagamento parcial e pedido complementar");
let pr3 = JSON.parse(JSON.stringify(pr2)); pr3.diasPagos["Teste Ana|2026-12-05"] = { em: "2026-12-30", valor: 30 };
const parc = da(pr3, "2026-12-22", "Teste Ana")[0];
t("dia já pago sai do valor em aberto (R$ 21,00 = 70 × R$ 0,30)", Math.abs(parc.valor - 21) < 0.005 && !parc.pago, "valor=" + parc.valor);
t("o total do ciclo continua R$ 51,00 (pago anterior preservado)", Math.abs(parc.total - 51) < 0.005);
t("pagamento parcial segue com ciclo fechado e no Financeiro", parc.cicloFechado && parc.noFinanceiro);
let pr4 = JSON.parse(JSON.stringify(pr3)); pr4.envios[id + "#2"] = { numero: "Produção externa · Teste Ana · 30/12/2026 · complemento", valor: 21 };
t("pedido complementar é lido numa chave própria (#2), sem tocar no principal", da(pr4, "2026-12-22", "Teste Ana")[0].envio2.valor === 21 && da(pr4, "2026-12-22", "Teste Ana")[0].envio.valor === 51);
t("com principal e complemento gravados o Direcionar não duplica", direcionar(pr4, "2026-12-22").length === 0);
let pr5 = JSON.parse(JSON.stringify(pr2)); ["2026-12-05", "2026-12-10", "2026-12-18"].forEach((d) => { pr5.diasPagos["Teste Ana|" + d] = { em: "2026-12-30", valor: 1 }; });
t("tudo pago: aparece como pago e não vai ao Direcionar", !!da(pr5, "2026-12-31", "Teste Ana")[0].pago && direcionar(pr5, "2026-12-31").length === 0);

console.log("5. Vários ciclos e várias pessoas");
// SUBSTITUÍDO em 20/12/2026 (Marcus): o dia 21 pertence ao MESMO ciclo do dia 18 (fecha no dia 21); o ciclo seguinte começa no dia 22 e fecha em 21/01. Antes o teste usava 21/12 como primeiro dia do ciclo seguinte.
let pr6 = base(); lanc(pr6, "2026-12-18", "Teste Ana", 10); lanc(pr6, "2026-12-21", "Teste Ana", 10); lanc(pr6, "2026-12-22", "Teste Ana", 10); lanc(pr6, "2026-12-05", "Teste Bia", 10);
t("dia 18 e dia 21 são o mesmo ciclo; o dia 22 é outro (dois pagamentos da mesma pessoa, não três)", da(pr6, "2026-12-22", "Teste Ana").length === 2 && da(pr6, "2026-12-22", "Teste Ana").find((x) => x.dias.includes("2026-12-18")).dias.includes("2026-12-21"));
const c1 = da(pr6, "2026-12-22", "Teste Ana").find((x) => x.dias.includes("2026-12-18")), c2 = da(pr6, "2026-12-22", "Teste Ana").find((x) => x.dias.includes("2026-12-22"));
t("o ciclo dos dias 18 e 21 fechou; o do dia 22 ainda está aberto (fecha em 21/01)", c1.cicloFechado === true && c2.cicloFechado === false && c2.cicloFim === "2027-01-21", c2 && c2.cicloFim);
t("pessoas diferentes ficam em pagamentos diferentes", lista(pr6, "2026-12-22").some((x) => x.func === "Teste Bia"));

console.log("6. Sem geração retroativa e ciclo antigo");
let pr7 = base(); lanc(pr7, "2026-11-10", "Teste Ana", 100);
t("entrega antiga com vencimento em novembro NUNCA gera pedido sozinha", da(pr7, "2026-12-02", "Teste Ana")[0].data < p.ENVIO_AUTO_DESDE && da(pr7, "2026-12-02", "Teste Ana")[0].noFinanceiro === false);
let pr8 = base(); lanc(pr8, "2026-11-27", "Teste Ana", 100); lanc(pr8, "2026-11-30", "Teste Ana", 100);
const leg = da(pr8, "2026-12-01", "Teste Ana")[0];
t("ciclo antigo (entregue até 30/11) vence em 08/12/2026", leg.data === "2026-12-08", leg.data);
t("ciclo antigo fecha na segunda 30/11 e já pode seguir em 01/12", leg.cicloFim === "2026-11-30" && leg.cicloFechado === true);
t("ciclo antigo ainda não fechou em 30/11", da(pr8, "2026-11-30", "Teste Ana")[0].cicloFechado === false);
t("valor do ciclo antigo preserva R$ 0,45 por peça (200 × 0,45 = R$ 90,00)", Math.abs(leg.valor - 90) < 0.005, "valor=" + leg.valor);

console.log("7. Vigência das regras individuais");
t("até 30/11/2026 R$ 0,45 para todas", p.precoPecaCasa("Teste Ana", "2026-11-30") === 0.45);
t("desde 01/12/2026 R$ 0,30", p.precoPecaCasa("Teste Ana", "2026-12-01") === 0.3);
t("exceção individual (decisão de 20/12/2026): só Dávila e Ligia (Didi) seguem R$ 0,45; a Leci vale R$ 0,30", ["Davila Aline", "Ligia (Didi)"].every((n) => p.precoPecaCasa(n, "2026-12-01") === 0.45) && p.precoPecaCasa("Leci Rosa", "2026-12-01") === 0.3);
t("Amanda de Oliveira e Amanda de Miranda continuam duas pessoas", p.pessoaDaProducao("Amanda de Oliveira") === "Amanda de Oliveira" && p.pessoaDaProducao("Amanda Gonçalves") === "Amanda de Miranda");

console.log("8. Bônus da Serenity não muda");
let pr9 = base(); for (let d = 2; d <= 28; d++) pr9.lancamentos["2026-11-" + String(d).padStart(2, "0")] = [{ func: "Sandra Maia", codigo: "B1", qtd: 400, valor: 0, unidade: "SERENITY" }];
const bon = p.pagamentosDaProducao(pr9, "2026-12-02").filter((x) => x.tipo === "Produção Serenity");
t("bônus de mês fechado segue indo ao Financeiro como antes (sem depender de ciclo)", bon.length === 1 && bon[0].noFinanceiro === true && bon[0].cicloFechado === false, "n=" + bon.length);

console.log("9. Amarração no código (o envio automático não depende mais da liberação)");
const fonte = fs.readFileSync(path.join(raiz, "src/apps/montagem/pages/producao/ProdPagamentos.js"), "utf8");
const linhaFechou = fonte.split("\n").find((l) => l.includes("var fechou = ")) || "";
t("o efeito automático decide por cicloFechado", linhaFechou.includes("p.cicloFechado") && !/\.liberado/.test(linhaFechou.split("//")[0]));
const dir = fs.readFileSync(path.join(raiz, "src/apps/montagem/pages/DirecionarPix.js"), "utf8");
// SUBSTITUÍDO em 20/12/2026 (Marcus): o Direcionar não lê mais o pagamento antigo da externa; só a entrega ainda NÃO reconhecida (producao-obrigacao) entra na lista, e liberação nunca é condição
t("o Direcionar usa o reconhecimento da obrigação (nunca liberado, nunca marca de dia pago)", dir.includes("situacaoDoReconhecimento(s.pr, s.pf)") && !/q\.liberado/.test(dir) && !/diasPagos/.test(dir));

console.log("\n" + ok + " ok, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
