// Teste de regressão (20/12/2026, Marcus): tarifa da Produção Casa pela DATA DA ENTREGA, exceções por identificador, ciclo, fechamento sem duplicar e consolidação derivada.
// Dados INVENTADOS (nada de chave Pix, documento ou pessoa real além dos nomes de produtoras já usados nas regras). Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-tarifa-casa-20-12.mjs
import * as P from "../src/apps/montagem/domain/producao.js";
import * as C from "../src/apps/montagem/domain/producao-ciclo.js";
import { consolidarProducaoPf } from "../src/apps/montagem/domain/pf-mes.js";

let ok = 0, falha = 0;
const t = (nome, cond) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome); } };
const p = (n, d) => P.precoPecaCasa(n, d);

console.log("\n1 a 6 · data efetiva da entrega");
t("1. entrega em 30/11/2026: R$ 0,45 para todas (histórico)", ["Davila Aline", "Leci Rosa", "Teste Nova"].every((n) => p(n, "2026-11-30") === 0.45));
t("2. entrega em 01/12/2026: padrão R$ 0,30, Dávila R$ 0,45", p("Teste Nova", "2026-12-01") === 0.3 && p("Davila Aline", "2026-12-01") === 0.45);
t("3. entrega em 20/12/2026: mesma regra de dezembro", p("Teste Nova", "2026-12-20") === 0.3 && p("Davila Aline", "2026-12-20") === 0.45);
t("4. entrega em 22/12/2026 (ciclo seguinte): mesma tarifa", p("Teste Nova", "2026-12-22") === 0.3 && p("Ligia (Didi)", "2026-12-22") === 0.45);
// 5 e 6: o preço olha SÓ a data da entrega; a data em que levou nunca entra (a função nem recebe essa data)
t("5. levou em novembro e entregou em dezembro: vale a data da entrega (R$ 0,30)", p("Teste Nova", "2026-12-02") === 0.3);
t("6. levou antes do fechamento e entregou depois: vale a data da entrega", p("Teste Nova", "2026-12-22") === 0.3 && p("Teste Nova", "2026-11-29") === 0.45);

console.log("\n7 a 12 · quem recebe quanto");
t("7. Dávila R$ 0,45 (por nome antigo, por id da pessoa e por id do fornecedor)", p("Davila Aline", "2026-12-10") === 0.45 && p("Dávila", "2026-12-10") === 0.45 && p({ pessoaId: "pc-davila", nome: "x" }, "2026-12-10") === 0.45 && p({ fornId: 26 }, "2026-12-10") === 0.45);
t("8. Didi R$ 0,45", p("Didi", "2026-12-10") === 0.45 && p({ pessoaId: "pc-didi" }, "2026-12-10") === 0.45);
t("9. Ligia reconhecida como a mesma pessoa que Didi", ["Ligia", "Ligia (Didi)", "Didi", "Ligia Aparecida Hess Keppen"].every((n) => p(n, "2026-12-10") === 0.45) && P.excecaoTarifaCasa("Ligia", "2026-12-10").pessoaId === P.excecaoTarifaCasa("Didi", "2026-12-10").pessoaId && p({ fornId: 38 }, "2026-12-10") === 0.45);
t("10. Leci R$ 0,30 (nome, id da pessoa e id do fornecedor)", p("Leci Rosa", "2026-12-10") === 0.3 && p("Leci Nunes da Rosa", "2026-12-10") === 0.3 && p({ pessoaId: "pc-leci-nunes-da-rosa" }, "2026-12-10") === 0.3 && p({ fornId: 27 }, "2026-12-10") === 0.3);
t("11. funcionária que produz em casa R$ 0,30", ["Crisbele Silva", "Rayssa", "Graziella", "Deysiane", "Agatha"].every((n) => p(n, "2026-12-10") === 0.3));
t("12. produtora nova R$ 0,30 por padrão, mesmo com nome começando igual ao de uma exceção", p("Davila Souza", "2026-12-10") === 0.3 && p("Ligiane", "2026-12-10") === 0.3 && p("Didiane", "2026-12-10") === 0.3 && p("Leci", "2026-12-10") === 0.3);
t("12b. só duas exceções autorizadas, sem Leci", P.CASA_EXCECOES_045.length === 2 && !P.CASA_EXCECOES_045.some((x) => /leci/.test(x.aliases.join(" "))));
t("12c. identificador manda sobre nome (id de Dávila com nome de outra pessoa continua R$ 0,45)", p({ pessoaId: "pc-davila", nome: "Outra Pessoa" }, "2026-12-10") === 0.45);
t("12d. exceção não retroage antes da vigência (R$ 0,45 vem da regra histórica, não da exceção)", P.tarifaCasa("Davila Aline", "2026-11-30").regra.indexOf("histórico") === 0);

console.log("\n13 · histórico e valor do dia (pago não é recalculado para trás)");
const pr0 = { lancamentos: { "2026-11-20": [{ func: "Leci Rosa", qtd: 100, unidade: "CASA" }], "2026-12-02": [{ func: "Leci Rosa", qtd: 197, unidade: "CASA" }, { func: "Davila Aline", qtd: 100, unidade: "CASA" }] }, diasPagos: {} };
t("13a. dia de novembro da Leci continua 100 × R$ 0,45", P.valorDiaCasa(pr0, "Leci Rosa", "2026-11-20") === 45);
t("13b. dia de dezembro da Leci: 197 × R$ 0,30 = R$ 59,10 (o valor que o Financeiro já usa)", P.valorDiaCasa(pr0, "Leci Rosa", "2026-12-02") === 59.1);
t("13c. Dávila em dezembro: 100 × R$ 0,45", P.valorDiaCasa(pr0, "Davila Aline", "2026-12-02") === 45);

console.log("\n14 · produção interna e bônus não mudam");
t("14. bônus por dia da interna igual ao de antes (R$ 15 / 20 / 25)", P.bonusDoDia(300, "Cristiane Soares") === 15 && P.bonusDoDia(350, "Cristiane Soares") === 20 && P.bonusDoDia(400, "Cristiane Soares") === 25 && P.bonusDoDia(100, "Cristiane Soares") === 0);

console.log("\n15 a 20 · pagamentos, ciclo e reexecução");
const prC = { lancamentos: {}, diasPagos: {}, envios: {}, saldoExterna: {}, pagos: {}, liberados: {} };
const lanca = (d, f, q) => { (prC.lancamentos[d] = prC.lancamentos[d] || []).push({ func: f, qtd: q, unidade: "CASA", codigo: "X1" }); };
lanca("2026-12-04", "Produtora Teste", 100); lanca("2026-12-10", "Produtora Teste", 200); lanca("2026-12-18", "Produtora Teste", 50);   // 3 dias no MESMO ciclo
lanca("2026-12-22", "Produtora Teste", 80);   // ciclo seguinte
const ls = (hoje) => P.pagamentosDaProducao(prC, hoje).filter((x) => x.tipo === "Produção externa" && x.func === "Produtora Teste");
const l20 = ls("2026-12-20"), l21 = ls("2026-12-21"), l22 = ls("2026-12-22");
t("15. vários dias da mesma pessoa no mesmo ciclo viram UM pagamento (R$ 105,00 = 350 × 0,30)", l21.filter((x) => x.data === "2026-12-29").length === 1 && l21.filter((x) => x.data === "2026-12-29")[0].total === 105 && l21.filter((x) => x.data === "2026-12-29")[0].dias.length === 3);
t("16. ciclos diferentes da mesma pessoa ficam separados (29/12 e 29/01)", l21.length === 2 && l21.map((x) => x.data).sort().join() === "2026-12-29,2027-01-29");
t("21a. dia 20/12: a competência ainda não encerrou, mas o valor JÁ está disponível no Financeiro (decisão de 20/12/2026)", l20.filter((x) => x.data === "2026-12-29").every((x) => !x.cicloFechado && x.noFinanceiro === true));
t("21b. dia 21/12 ainda é competência de dezembro (fecha no dia 21, inclusive); em 22/12 o ciclo de dezembro está fechado e o de janeiro continua aberto", l21.filter((x) => x.data === "2026-12-29")[0].cicloFechado === false && l22.filter((x) => x.data === "2026-12-29")[0].cicloFechado === true && l22.filter((x) => x.data === "2027-01-29")[0].cicloFechado === false);
t("19. reexecutar o cálculo dá exatamente o mesmo resultado (idempotente)", JSON.stringify(ls("2026-12-21")) === JSON.stringify(ls("2026-12-21")));
// 20 e 17/18: já encaminhado e pago
prC.envios["casa|Produtora Teste|2026-12-29"] = { em: "2026-12-21", por: "t", valor: 105, pedId: 999, numero: "Produção externa · Produtora Teste · 30/12/2026" };
const lEnv = ls("2026-12-21").filter((x) => x.data === "2026-12-29")[0];
t("20. obrigação já encaminhada é reconhecida (envio presente: a rotina não cria outra)", !!lEnv.envio && lEnv.envio.pedId === 999 && lEnv.valor === 105);
prC.diasPagos["Produtora Teste|2026-12-04"] = { em: "2026-12-22", por: "t", valor: 30 };   // pagamento parcial: um dia pago
const lPar = ls("2026-12-21").filter((x) => x.data === "2026-12-29")[0];
t("17. pagamento parcial: falta só o que não foi pago (R$ 75,00) e o total não muda", lPar.valor === 75 && lPar.total === 105 && lPar.diasPagos.length === 1);
prC.diasPagos["Produtora Teste|2026-12-10"] = { em: "2026-12-22", por: "t", valor: 60 }; prC.diasPagos["Produtora Teste|2026-12-18"] = { em: "2026-12-22", por: "t", valor: 15 };
const lPg = ls("2026-12-21").filter((x) => x.data === "2026-12-29")[0];
t("18. pagamento integral: nada em aberto e marcado como pago", lPg.valor === 0 && !!lPg.pago && lPg.pago.valor === 105);

console.log("\n22 e 23 · mês curto, mudança de ano, fim de semana e feriado");
t("22a. entregas de 20/12 e 21/12/2026 = ciclo de dezembro (01/12 a 21/12, regra de 20/12/2026), paga 29/12/2026", C.cicloMensal("2026-12-20").mes === "2026-12" && C.cicloMensal("2026-12-21").mes === "2026-12" && C.cicloMensal("2026-12-21").de === "2026-12-01" && C.cicloMensal("2026-12-21").ate === "2026-12-21" && C.cicloMensal("2026-12-21").paga === "2026-12-29");
t("22b. entrega 22/12/2026 = ciclo de janeiro de 2027 (22/12 a 21/01), paga 29/01/2027", C.cicloMensal("2026-12-22").mes === "2027-01" && C.cicloMensal("2026-12-22").de === "2026-12-22" && C.cicloMensal("2026-12-22").ate === "2027-01-21" && C.cicloMensal("2026-12-22").paga === "2027-01-29");
t("22c. fevereiro (mês curto): 22/01 a 21/02/2027, paga no último dia útil antes do dia 28 (26/02)", C.cicloMensal("2027-01-22").ate === "2027-02-21" && C.cicloMensal("2027-01-22").paga === "2027-02-26");
t("22d. mudança de ano: 22/12/2026 em diante entra no ciclo de 2027", C.cicloMensal("2026-12-22").mes === "2027-01" && C.cicloMensal("2026-12-31").mes === "2027-01");
t("23a. fim de semana antecipa para o dia útil anterior (sábado 30/01/2027 → sexta 29/01)", C.diaUtilAnterior("2027-01-30") === "2027-01-29" && C.diaUtilAnterior("2027-02-28") === "2027-02-26");
t("23b. feriado antecipa (aniversário de Curitiba, 29/03/2027)", C.diaUtilAnterior("2027-03-29") !== "2027-03-29");
t("23c. entrega até 30/11/2026 não pertence ao ciclo mensal", C.cicloMensal("2026-11-30") === null);

console.log("\n2 e 3 · consolidação derivada (uma produtora, um ciclo, um valor; detalhe preservado)");
const linha = (ped, parc, v, pago, nome, ate, fornId, comp) => ({ id: "pp" + ped + "-" + parc, nome: nome + " (produção de peças)", pessoa: nome, aPagar: v, pago: pago, saldo: Math.round((v - pago) * 100) / 100, ate: ate, destinoId: "d1", fornId: fornId, janela: fornId + "|" + ate, pedidoId: ped, parcela: parc, numero: "Produção externa · " + nome + " · x", complemento: !!comp, ciclo: ate.slice(0, 7) === "2027-01" ? "2027-01" : "2026-12" });
const base = [linha(1, 0, 1000, 1000, "Pessoa A", "2026-12-31", 7), linha(2, 0, 1500, 0, "Pessoa A", "2026-12-31", 7), linha(3, 0, 852.5, 0, "Pessoa A", "2026-12-31", 7),
  linha(4, 0, 100, 0, "Pessoa A", "2027-01-29", 7), linha(5, 0, 200, 0, "Pessoa B", "2026-12-31", 8), linha(6, 0, 50, 0, "Pessoa A", "2026-12-31", 7, true)];
const cons = consolidarProducaoPf(base), a31 = cons.filter((x) => x.fornId === 7 && x.ciclo === "2026-12")[0];
// SUBSTITUÍDO em 20/12/2026 (Marcus): o agrupamento é por fornecedor + CICLO (não por vencimento) e o complemento do mesmo ciclo integra o total, identificado no detalhe
t("2a. um grupo por pessoa + CICLO (ciclos e pessoas diferentes não se misturam; o complemento do mesmo ciclo entra no mesmo grupo)", cons.length === 3 && cons.filter((x) => x.pessoa === "Pessoa A").length === 2);
t("2b. o grupo guarda o detalhe: 4 registros (3 pedidos + 1 complemento identificado) com pedido e parcela originais", a31.registros === 4 && a31.itens.map((i) => i.pedidoId).sort().join() === "1,2,3,6" && a31.itens.filter((i) => i.complemento).length === 1 && a31.itens.every((i) => i.parcela === 0));
t("2c. a soma do grupo é a soma dos itens (nada some nem aparece duas vezes)", a31.aPagar === 3402.5 && a31.pago === 1000 && a31.saldo === 2402.5 && a31.itens.reduce((s, i) => s + i.saldo, 0) === a31.saldo);
t("2d. vencimentos gravados diferentes (29, 30 e 31) no mesmo ciclo viram UMA obrigação com o vencimento da regra (29/12)", (() => { const v = [linha(11, 0, 10, 0, "Pessoa C", "2026-12-29", 9), linha(12, 0, 20, 0, "Pessoa C", "2026-12-30", 9), linha(13, 0, 30, 0, "Pessoa C", "2026-12-31", 9)]; const c = consolidarProducaoPf(v); return c.length === 1 && c[0].aPagar === 60 && c[0].ate === "2026-12-29" && c[0].registros === 3; })());
t("3. com R$ 1.000,00 já abatidos o saldo da pessoa no ciclo é R$ 2.402,50 (com o complemento) e as linhas somam o mesmo total", cons.reduce((s, x) => s + x.saldo, 0) === base.reduce((s, x) => s + x.saldo, 0));
t("3b. consolidar duas vezes dá o mesmo resultado", JSON.stringify(consolidarProducaoPf(base)) === JSON.stringify(consolidarProducaoPf(base)));
t("3c. linha sem identidade (sem fornId) não é fundida", consolidarProducaoPf([{ id: "pp9-0", nome: "Sem Id", aPagar: 10, pago: 0, saldo: 10, ate: "2026-12-31" }, { id: "pp9-1", nome: "Sem Id", aPagar: 10, pago: 0, saldo: 10, ate: "2026-12-31" }]).length === 2);

console.log("\n" + ok + " ok, " + falha + " com falha");
process.exit(falha ? 1 : 0);
