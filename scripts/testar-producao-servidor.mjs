// Teste da PRODUÇÃO CASA NO SERVIDOR (29/12/2026): reconhecimento ligado à gravação do módulo pr, corte do automático, sinal da grade parada e trava de disponível no Direcionar.
// Dados INVENTADOS. Sem banco: o servidor roda com leitura e gravação simuladas em memória (as mesmas dependências que a peça real aceita).
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-producao-servidor.mjs
import { pfReduz, chaveDoCiclo } from "../src/apps/montagem/domain/pf.js";
import { reconciliarProducaoCasa, sinalEntregasCasa, PRODUCAO_CASA_AUTO_DESDE } from "../src/apps/montagem/domain/producao-reconciliar.js";
import { posicaoProducaoCasa } from "../src/apps/montagem/domain/limite-producao-casa.js";
import { aplicarLimite } from "../src/apps/montagem/domain/limite-fornecedor.js";
import { reconhecerProducaoCasaNoServidor, producaoCasaServidorLigado } from "../src/server/producao-reconhecer.js";

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra !== undefined ? " -> " + JSON.stringify(extra) : "")); } };
const J = (o) => JSON.parse(JSON.stringify(o)), r2 = (n) => Math.round(n * 100) / 100;

// ---------- banco simulado ----------
let pf = null;
const roda = (a) => { const r = pfReduz({ pf }, a); if (r.patch && r.patch.pf) { pf = r.patch.pf; return true; } return false; };
const fornecedor = (nome) => { roda({ op: "forn_add", nome, tipo: "prestador", cat: "Produção de peças", ciclo: { periodicidade: "venc", cortes: [31], prazoDias: 0 } }); return pf.fornecedores[pf.fornecedores.length - 1].id; };
roda({ op: "forn_add", nome: "Base", tipo: "prestador", cat: "Outros" }); roda({ op: "forn_add", nome: "Base dois", tipo: "prestador", cat: "Outros" });   // os códigos 1 e 2 têm regra própria em Negociações (maquininha e conta corrente): as produtoras do teste começam no 3
const F_A = fornecedor("Produtora Alfa"), F_B = fornecedor("Produtora Beta"), F_C = fornecedor("Dávila Exemplo");
const banco = { pr: { versao: 1, conteudo: { v: 1, lancamentos: {}, pessoasCasa: [
  { id: "pc-alfa", nome: "Produtora Alfa", tipo: "externo", nomes: ["Produtora Alfa"], fornId: F_A, destinoId: "d-alfa" },
  { id: "pc-beta", nome: "Produtora Beta", tipo: "externo", nomes: ["Produtora Beta"], fornId: F_B, destinoId: "d-beta" },
  { id: "pc-davila", nome: "Dávila Exemplo", tipo: "externo", nomes: ["Dávila Exemplo"], fornId: F_C, destinoId: "d-c" }] } }, pf: { versao: 10, conteudo: J(pf) } };
let gravacoes = [], conflitos = 0, interferir = null;
const dep = { ler: async (m) => J(banco[m]),
  gravar: async (m, chaves, versaoLida, por) => { if (interferir) { const f = interferir; interferir = null; f(); } if (banco[m].versao !== versaoLida) { conflitos++; throw Object.assign(new Error("versão mudou"), { conflito: true }); } banco[m].conteudo = Object.assign({}, banco[m].conteudo, J(chaves)); banco[m].versao++; gravacoes.push({ m, por, chaves: Object.keys(chaves) }); return banco[m].versao; } };
// "gravação do módulo pr": a Produção grava a entrega e o servidor roda em seguida, sem nenhuma tela de Negociações aberta
const gravaPr = async (dia, func, qtd, hoje, opc) => { const L = banco.pr.conteudo.lancamentos; (L[dia] = L[dia] || []).push({ func, qtd, unidade: "CASA", codigo: "X" + qtd }); banco.pr.versao++; return reconhecerProducaoCasaNoServidor(Object.assign({ hoje, gravar: true }, opc || {}), dep); };
const servidor = (hoje, opc) => reconhecerProducaoCasaNoServidor(Object.assign({ hoje, gravar: true }, opc || {}), dep);
const P = () => banco.pf.conteudo, peds = (fid) => P().pedidos.filter((p) => p.fornId === fid), total = (fid) => r2(peds(fid).reduce((s, p) => s + p.total, 0));
const noBanco = (a) => { pf = P(); const r = roda(a); if (r) { banco.pf.conteudo = pf; banco.pf.versao++; } return r; };
let seqPix = 0; const pagar = (fid, ciclo, valor, dia) => noBanco({ op: "pix_dir", mq: [], itens: [{ origemPix: "dp_s" + (++seqPix) + "#0", fornId: fid, chave: chaveDoCiclo(fid, ciclo), valor, data: dia, revendedora: "Teste", conta: "Conta teste", por: "teste" }] });

console.log("\n1 · entrega nova, complemento, correções, cancelamento, reprocessamento");
let r = await gravaPr("2026-12-23", "Produtora Alfa", 100, "2026-12-23");
t("1. entrega nova gravada na Produção: o servidor cria a obrigação (R$ 30,00) sem tela aberta, autor do automático", r.mudou && total(F_A) === 30 && gravacoes.length === 1 && gravacoes[0].por === "Produção Casa (automático)" && gravacoes[0].m === "pf", r);
t("1b. só as chaves alteradas do pf são gravadas (pedidos e numeração; nunca lançamentos de pagamento)", gravacoes[0].chaves.includes("pedidos") && !gravacoes[0].chaves.includes("lancamentos") && !gravacoes[0].chaves.includes("fornecedores"), gravacoes[0].chaves);
r = await gravaPr("2026-12-23", "Produtora Alfa", 40, "2026-12-23");
t("2. complemento no mesmo dia: entra só o novo (R$ 12,00), total R$ 42,00, 1 pedido", r.mudou && total(F_A) === 42 && peds(F_A).length === 1);
banco.pr.conteudo.lancamentos["2026-12-23"][1].qtd = 60; r = await servidor("2026-12-24");
t("3. correção para cima (40 → 60): mais R$ 6,00, total R$ 48,00", r.mudou && total(F_A) === 48, total(F_A));
banco.pr.conteudo.lancamentos["2026-12-23"][1].qtd = 10; r = await servidor("2026-12-24");
const aj = peds(F_A)[0].prodCasa.ajustes || [];
t("4. correção para baixo (60 → 10): ajuste de −R$ 15,00 com antes e depois, total R$ 33,00", r.mudou && total(F_A) === 33 && aj.length === 1 && aj[0].antes.valor === 48 && aj[0].depois.valor === 33 && aj[0].por === "Produção Casa (automático)", { tot: total(F_A), aj });
await gravaPr("2026-12-24", "Produtora Beta", 50, "2026-12-24"); banco.pr.conteudo.lancamentos["2026-12-24"] = []; r = await servidor("2026-12-26");
t("5. cancelamento: a obrigação da entrega vai a zero com histórico; a origem continua gravada", r.mudou && total(F_B) === 0 && /cancelada/.test(peds(F_B)[0].prodCasa.ajustes[0].motivo) && peds(F_B)[0].parcelas.some((p) => p.orig.some((o) => o.k === "casa|pc-beta|2026-12-24" && o.valor === 15)));
const nG = gravacoes.length, vPf = banco.pf.versao, snap = JSON.stringify(P()); r = await servidor("2026-12-26");
t("6. reprocessamento: segunda rodada vazia (0 operações, nada gravado, versão igual)", !r.mudou && r.operacoes === 0 && gravacoes.length === nG && banco.pf.versao === vPf && JSON.stringify(P()) === snap, r);

console.log("\n2 · pagamento parcial, período fechado, ciclo 22 a 21, vencimento dia 29, tarifa");
pagar(F_A, "2027-01", 20, "2026-12-27"); await gravaPr("2026-12-28", "Produtora Alfa", 100, "2026-12-28");
let pos = posicaoProducaoCasa({ pf: P(), cp: { destinos: [] }, dp: [], pr: banco.pr.conteudo }, F_A);
t("7. pagamento parcial (R$ 20,00) fica; entrega nova soma só o novo: reconhecido R$ 63,00, pago R$ 20,00, saldo R$ 43,00", pos.reconhecido === 63 && pos.pago === 20 && pos.saldoDevedor === 43, pos);
await gravaPr("2027-01-21", "Produtora Alfa", 10, "2027-01-21"); await gravaPr("2027-01-22", "Produtora Alfa", 10, "2027-01-22");
const cic = {}; peds(F_A).forEach((p) => { cic[p.prodCasa.ciclo] = p.prodCasa.vencimento; });
t("8. entrega do dia 21 fecha o ciclo 01/2027 (paga 29/01/2027); a do dia 22 abre 02/2027 (paga 26/02/2027, dia útil anterior)", cic["2027-01"] === "2027-01-29" && cic["2027-02"] === "2027-02-26" && peds(F_A).find((p) => p.prodCasa.ciclo === "2027-01").parcelas.some((x) => x.orig.some((o) => o.dia === "2027-01-21")) && peds(F_A).find((p) => p.prodCasa.ciclo === "2027-02").parcelas.every((x) => x.orig.every((o) => o.dia === "2027-01-22")), cic);
banco.pr.conteudo.lancamentos["2026-12-28"][0].qtd = 50; const s8 = JSON.stringify(P()); r = await servidor("2027-01-22");
t("9. período fechado (hoje 22/01, ciclo fechou dia 21): correção para baixo NÃO grava, vira pendência", !r.mudou && r.pendencias >= 1 && JSON.stringify(P()) === s8, r);
banco.pr.conteudo.lancamentos["2026-12-28"][0].qtd = 100;
await gravaPr("2027-01-25", "Dávila Exemplo", 10, "2027-01-25"); await gravaPr("2027-01-25", "Produtora Beta", 10, "2027-01-25");
t("10. tarifa vigente na data: exceção por identificador R$ 0,45 (R$ 4,50) e padrão R$ 0,30 (R$ 3,00)", total(F_C) === 4.5 && peds(F_B).find((p) => p.prodCasa.ciclo === "2027-02").total === 3);

console.log("\n3 · duas gravações simultâneas e atualização da tela");
banco.pr.conteudo.lancamentos["2027-01-26"] = [{ func: "Produtora Beta", qtd: 100, unidade: "CASA", codigo: "S1" }];
conflitos = 0; const gAntes = gravacoes.length; const [u1, u2] = await Promise.all([servidor("2027-01-26"), servidor("2027-01-26")]);
t("11. duas execuções ao mesmo tempo: uma vence, a outra bate na versão, relê e não duplica (R$ 30,00 uma vez)", conflitos === 1 && gravacoes.length === gAntes + 1 && [u1, u2].filter((x) => x.mudou).length === 1 && [u1, u2].some((x) => x.tentativas === 2 && !x.mudou) && peds(F_B).find((p) => p.prodCasa.ciclo === "2027-02").total === 33, [u1, u2].map((x) => ({ m: x.mudou, t: x.tentativas })));
banco.pr.conteudo.lancamentos["2027-01-27"] = [{ func: "Produtora Beta", qtd: 10, unidade: "CASA", codigo: "S2" }];
const lancAntes = P().lancamentos.length; interferir = () => { pagar(F_B, "2027-02", 5, "2027-01-27"); };   // outra pessoa lança um pagamento no pf no meio da gravação do servidor
r = await servidor("2027-01-27");
t("12. o pf mudou no meio (pagamento de outra pessoa): o servidor relê e grava por cima do estado NOVO; o pagamento continua lá", r.mudou && r.tentativas === 2 && P().lancamentos.length === lancAntes + 1 && peds(F_B).find((p) => p.prodCasa.ciclo === "2027-02").total === 36, { r, n: P().lancamentos.length });
let sempre = 0; const depRuim = { ler: dep.ler, gravar: async () => { sempre++; throw Object.assign(new Error("versão mudou"), { conflito: true }); } };
banco.pr.conteudo.lancamentos["2027-01-28"] = [{ func: "Produtora Beta", qtd: 10, unidade: "CASA", codigo: "S3" }];
r = await reconhecerProducaoCasaNoServidor({ hoje: "2027-01-28", gravar: true }, depRuim);
t("13. conflito repetido: para em 3 tentativas, não grava e devolve o erro sem lançar exceção (a gravação do pr não cai)", r.ok === false && sempre === 3 && r.tentativas === 3 && !r.mudou, r);
r = await servidor("2027-01-28");
const telaPr = J(banco.pr.conteudo), telaPf = J(P());   // o navegador recebe o pf pela sincronização normal (a cada 20 s) e roda a MESMA função
t("14. atualização da tela: com o pf que veio do servidor, a tela não tem nada a fazer; cópia velha da operação é recusada", reconciliarProducaoCasa(telaPr, telaPf, { hoje: "2027-01-28", desde: PRODUCAO_CASA_AUTO_DESDE }).ops.length === 0 && !pfReduz({ pf: telaPf }, { type: "PF", op: "prod_casa_reconhecer", fornId: F_B, ciclo: "2027-02", venc: "2027-02-26", origens: [{ k: "casa|pc-beta|2027-01-28", dia: "2027-01-28", qtd: 10, valor: 3 }] }).patch.pf);

console.log("\n4 · sem vínculo, corte do automático, chave do servidor, sinal da grade");
banco.pr.conteudo.lancamentos["2027-01-28"].push({ func: "Produtora Sem Vínculo", qtd: 500, unidade: "CASA", codigo: "S4" }); const nP = P().pedidos.length; r = await servidor("2027-01-28");
t("15. sem vínculo estruturado não nasce obrigação (nem por nome parecido): 0 gravações, 1 pendência de vínculo", !r.mudou && r.semVinculo === 1 && P().pedidos.length === nP, r);
banco.pr.conteudo.lancamentos["2026-12-10"] = [{ func: "Produtora Alfa", qtd: 999, unidade: "CASA", codigo: "ANT" }]; r = await servidor("2027-01-28");
t("16. NÃO RETROATIVO: entrega anterior a 22/12/2026 lançada depois não gera nada sozinha (fica em antesDoCorte)", !r.mudou && r.operacoes === 0 && r.antesDoCorte === 1 && P().pedidos.length === nP, r);
delete banco.pr.conteudo.lancamentos["2026-12-10"];
banco.pr.conteudo.lancamentos["2027-01-29"] = [{ func: "Produtora Alfa", qtd: 10, unidade: "CASA", codigo: "S5" }];
const gN = gravacoes.length; delete process.env.PRODUCAO_CASA_AUTO_SERVIDOR; r = await reconhecerProducaoCasaNoServidor({ hoje: "2027-01-29" }, dep);
t("17. chave desligada (padrão): modo observação, calcula e NÃO grava", producaoCasaServidorLigado() === false && r.observacao === true && r.gravaria === 1 && !r.mudou && gravacoes.length === gN, r);
process.env.PRODUCAO_CASA_AUTO_SERVIDOR = "1"; r = await reconhecerProducaoCasaNoServidor({ hoje: "2027-01-29" }, dep); delete process.env.PRODUCAO_CASA_AUTO_SERVIDOR;
t("17b. chave ligada: grava", r.mudou === true && gravacoes.length === gN + 1);
const prParado = { lancamentos: { "2026-12-03": [{ func: "Produtora Alfa", qtd: 5, unidade: "CASA" }], "2026-12-20": [{ func: "Interna", qtd: 5, unidade: "MATRIZ" }] } };
let sn = sinalEntregasCasa(prParado, "2026-12-29");
t("18. sinal: grade parada desde 03/12/2026 (26 dias) e ciclo 01/2027 sem entrega = alerta com texto curto", sn.alerta && sn.ultimaEntrega === "2026-12-03" && sn.diasSemEntrega === 26 && sn.ciclo === "2027-01" && sn.entregasNoCiclo === 0 && /desde 03\/12\/2026/.test(sn.texto) && /ciclo 01\/2027 sem entrega/.test(sn.texto), sn);
sn = sinalEntregasCasa(banco.pr.conteudo, "2027-01-29");
t("18b. sinal: grade em dia = sem alerta e sem texto", !sn.alerta && sn.texto === "" && sn.entregasNoCiclo > 0 && sn.diasSemEntrega === 0, sn);
t("18c. sinal: começo do ciclo (menos de 5 dias) sem entrega ainda não alerta; grade vazia alerta", !sinalEntregasCasa({ lancamentos: { "2027-01-21": [{ func: "A", qtd: 1, unidade: "CASA" }] } }, "2027-01-24").alerta && sinalEntregasCasa({ lancamentos: {} }, "2027-01-24").alerta);

console.log("\n5 · caso de controle (dados inventados que reproduzem a conta): faltam R$ 469,35; saldo depois R$ 523,10");
const manual = (fid, nome, levou, entregas, pecas, taxa, venc) => noBanco({ op: "pedido_add", fornId: fid, numero: "Produção externa · " + nome + " · levou " + levou, data: "2026-12-19", total: r2(pecas * taxa), nfTipo: "sem", forcar: true,
  descricao: "Levou as peças em " + levou + " · entregou em " + entregas + " · " + pecas + " peças × R$ " + taxa.toFixed(2).replace(".", ",") + " · códigos X1", limite: venc, pixMin: r2(pecas * taxa), linhas: [{ forma: "pix_revendedora", venc, valor: String(r2(pecas * taxa)), qtd: "1", conta: "Pix revendedora", status: "Pendente" }] });
banco.pr.conteudo.lancamentos = {}; pf = P(); pf.pedidos = []; pf.lancamentos = []; banco.pf.conteudo = pf;
manual(F_C, "Dávila Exemplo", "19/12/2026", "22/12", 170, 0.45, "2027-01-29"); pagar(F_C, "2027-01", 22.75, "2026-12-23");
const est0 = () => ({ pf: P(), cp: { destinos: [{ id: "d-c", nome: "Dávila Exemplo", tipo: "PRESTADOR", ativo: true, fornId: F_C }] }, dp: [], pr: banco.pr.conteudo });
pos = posicaoProducaoCasa(est0(), F_C);
t("19. antes: reconhecido R$ 76,50 (pedido lançado à mão), pago R$ 22,75, disponível R$ 53,75", pos.reconhecido === 76.5 && pos.pago === 22.75 && pos.disponivel === 53.75, pos);
banco.pr.conteudo.lancamentos["2026-12-22"] = [{ func: "Dávila Exemplo", qtd: 170, unidade: "CASA", codigo: "M1" }, { func: "Dávila Exemplo", qtd: 995, unidade: "CASA", codigo: "B1" }];
banco.pr.conteudo.lancamentos["2026-12-28"] = [{ func: "Dávila Exemplo", qtd: 48, unidade: "CASA", codigo: "T1" }];
const manualAntes = JSON.stringify(P().pedidos[0]); r = await servidor("2026-12-29"); pos = posicaoProducaoCasa(est0(), F_C);
t("20. as entregas que faltavam entram uma vez: 995 peças (R$ 447,75) + 48 peças (R$ 21,60) = R$ 469,35", r.mudou && r.total.reconhecer === 469.35 && r.total.ajustar === 0, r.total);
t("21. depois: reconhecido R$ 545,85, pago R$ 22,75, saldo e disponível R$ 523,10; o pedido lançado à mão não mudou", pos.reconhecido === 545.85 && pos.pago === 22.75 && pos.saldoDevedor === 523.1 && pos.disponivel === 523.1 && JSON.stringify(P().pedidos[0]) === manualAntes, pos);
r = await servidor("2026-12-29"); t("22. rodar de novo: zero", !r.mudou && r.operacoes === 0);

console.log("\n6 · trava de disponível na gravação do Direcionar (aplicarLimite, o mesmo ponto do prestador da família)");
// a trava geral dos fornecedores roda antes, no mesmo ponto, e usa o relógio real; aqui ela fica neutra (disponivelDe, a troca que os testes dela já usam) para medir só a da Produção Casa. As duas valem juntas: passa quem cabe nas duas.
const SO_CASA = () => ({ semPosicao: true });
const pedDp = (id, valor, extra) => Object.assign({ id, status: "direcionado", forma: "pix", divisoes: [Object.assign({ destinoId: "d-c", valor, via: "pix" }, extra || {})] });
const tenta = (valor, opc, extra, guardadoPed) => { const novo = { dp_1: pedDp("dp_1", valor, extra) }, guardado = { dp_1: guardadoPed || null }, e0 = est0(); e0.dp = guardadoPed ? [guardadoPed] : []; const fora = aplicarLimite(e0, guardado, novo, ["dp_1"], Object.assign({ disponivelDe: SO_CASA }, opc || {})); return { fora, ficou: novo.dp_1 }; };
let x = tenta(523.1);
t("23. Pix igual ao disponível (R$ 523,10) passa", x.fora.length === 0 && x.ficou && x.ficou.divisoes[0].valor === 523.1, x.fora);
x = tenta(523.11);
t("24. Pix acima do disponível é barrado e o pedido volta ao guardado", x.fora.length === 1 && x.fora[0].fornId === F_C && x.fora[0].disponivel === 523.1 && x.fora[0].aumento === 523.11 && x.ficou.status === "fila" && x.ficou.divisoes.length === 0, x);
x = tenta(600, { direcao: true }, { acimaDoSaldo: true });
t("25. acima do disponível só com a divisão marcada E gravação da direção", x.fora.length === 0 && tenta(600, { direcao: false }, { acimaDoSaldo: true }).fora.length === 1 && tenta(600, { direcao: true }).fora.length === 1);
x = tenta(400, {}, {}, pedDp("dp_1", 400));
t("26. regravar o mesmo pedido sem aumento não é barrado; aumentar R$ 200,00 com R$ 123,10 livres é", x.fora.length === 0 && tenta(600, {}, {}, pedDp("dp_1", 400)).fora.length === 1 && tenta(523.1, {}, {}, pedDp("dp_1", 400)).fora.length === 0, x.fora);
const eSem = est0(); eSem.pf = J(eSem.pf); eSem.pf.pedidos = []; eSem.pf.lancamentos = [];
t("27. produtora sem produção reconhecida: qualquer Pix é barrado (sem obrigação, nada disponível)", aplicarLimite(eSem, { dp_1: null }, { dp_1: pedDp("dp_1", 10) }, ["dp_1"], { disponivelDe: SO_CASA }).some((f) => /sem produção reconhecida/.test(f.motivo)));

console.log("\n" + (falha ? "FALHOU " + falha + " de " + (ok + falha) : "PASSOU " + ok + " de " + ok));
process.exit(falha ? 1 : 0);
