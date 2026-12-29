// Teste do RECONHECIMENTO AUTOMÁTICO da Produção Casa (29/12/2026): a entrega lançada vira obrigação sem ninguém abrir tela (domain/producao-reconciliar.js + src/server/producao-reconhecer.js).
// Dados INVENTADOS (nenhuma pessoa, chave Pix ou valor real). Não usa banco: o servidor roda com leitura e gravação simuladas em memória.
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-producao-obrigacao-auto.mjs
import { pfReduz, chaveDoCiclo } from "../src/apps/montagem/domain/pf.js";
import { reconciliarProducaoCasa, aplicarReconciliacao, reconciliarAteEstabilizar } from "../src/apps/montagem/domain/producao-reconciliar.js";
import { consolidarProducaoPf, linhasProducaoPf } from "../src/apps/montagem/domain/pf-mes.js";
import { reconhecerProducaoCasaNoServidor } from "../src/server/producao-reconhecer.js";

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra !== undefined ? " -> " + (typeof extra === "string" ? extra : JSON.stringify(extra)) : "")); } };
const r2 = (n) => Math.round(n * 100) / 100, J = (o) => JSON.parse(JSON.stringify(o));

// ---------- fixtures ----------
let pf = null;
const roda = (a) => { const r = pfReduz({ pf }, a); if (r.patch && r.patch.pf) { pf = r.patch.pf; return true; } return false; };
const fornecedor = (nome) => { roda({ op: "forn_add", nome, tipo: "prestador", cat: "Produção de peças", ciclo: { periodicidade: "venc", cortes: [31], prazoDias: 0 } }); return pf.fornecedores[pf.fornecedores.length - 1].id; };
roda({ op: "forn_add", nome: "Base", tipo: "prestador", cat: "Outros" });
const F_A = fornecedor("Produtora Alfa"), F_B = fornecedor("Produtora Beta"), F_DAV = fornecedor("Dávila Exemplo"), F_P = fornecedor("Produtora Paga");
const novoPr = () => ({ v: 1, lancamentos: {}, pessoasCasa: [
  { id: "pc-alfa", nome: "Produtora Alfa", tipo: "externo", nomes: ["Produtora Alfa"], fornId: F_A },
  { id: "pc-beta", nome: "Produtora Beta", tipo: "externo", nomes: ["Produtora Beta"], fornId: F_B },
  { id: "pc-davila", nome: "Dávila Exemplo", tipo: "externo", nomes: ["Dávila Exemplo"], fornId: F_DAV },
  { id: "pc-paga", nome: "Produtora Paga", tipo: "externo", nomes: ["Produtora Paga"], fornId: F_P },
  { id: "pc-solta", nome: "Produtora Sem Cadastro", tipo: "externo", nomes: ["Produtora Sem Cadastro"], fornId: "" }] });
let pr = novoPr();
const lanca = (dia, func, qtd, codigo) => { (pr.lancamentos[dia] = pr.lancamentos[dia] || []).push({ func, qtd, unidade: "CASA", codigo: codigo || "X" + qtd }); };
const reconcilia = (hoje) => { const rec = reconciliarProducaoCasa(pr, pf, { hoje, por: "teste" }), ap = aplicarReconciliacao(pf, rec.ops, pfReduz); pf = ap.pf; return Object.assign(rec, { aplicadas: ap.aplicadas }); };
const obrig = (fornId, ciclo) => consolidarProducaoPf(linhasProducaoPf(pf, null)).find((x) => x.fornId === fornId && x.ciclo === ciclo) || { aPagar: 0, pago: 0, saldo: 0 };
const pedidos = (fornId) => pf.pedidos.filter((p) => p.fornId === fornId);
const origens = (fornId) => pedidos(fornId).flatMap((p) => p.parcelas.flatMap((x) => (x.orig || []).map((o) => o.k)));
let seqPix = 0;
const pagar = (fornId, ciclo, valor, dia) => roda({ op: "pix_dir", mq: [], itens: [{ origemPix: "dp_t" + (++seqPix) + "#0", fornId, chave: chaveDoCiclo(fornId, ciclo), valor, data: dia || "2026-12-10", revendedora: "Teste", conta: "Conta teste", por: "teste" }] });

console.log("\n1 · nova entrega atualiza a dívida sem abrir tela (só a função pura + reducer)");
lanca("2026-12-10", "Produtora Alfa", 100);
let r = reconcilia("2026-12-10");
t("1. entrega de 100 peças × R$ 0,30 vira obrigação de R$ 30,00 no ciclo 12/2026, vencimento 29/12", r.aplicadas === 1 && obrig(F_A, "2026-12").aPagar === 30 && pedidos(F_A)[0].prodCasa.vencimento === "2026-12-29", obrig(F_A, "2026-12"));
t("1b. origem estável casa|pessoa|dia gravada na parcela", origens(F_A).join() === "casa|pc-alfa|2026-12-10");

console.log("\n2 · duas entregas da mesma pessoa no mesmo dia");
lanca("2026-12-10", "Produtora Alfa", 50, "Y1");
r = reconcilia("2026-12-10");
t("2. a segunda entrega do dia acrescenta só as 50 peças novas (R$ 15,00): total R$ 45,00, 1 pedido", r.aplicadas === 1 && r.total.reconhecer === 15 && obrig(F_A, "2026-12").aPagar === 45 && pedidos(F_A).length === 1, { tot: r.total, ob: obrig(F_A, "2026-12") });
t("2b. complemento com chave própria (origem+1)", origens(F_A).join() === "casa|pc-alfa|2026-12-10,casa|pc-alfa|2026-12-10+1");

console.log("\n3 · duas produtoras diferentes");
lanca("2026-12-11", "Produtora Beta", 200); lanca("2026-12-11", "Dávila Exemplo", 10);
r = reconcilia("2026-12-11");
t("3. cada produtora recebe a SUA obrigação (Beta R$ 60,00; a outra não muda)", r.aplicadas === 2 && obrig(F_B, "2026-12").aPagar === 60 && obrig(F_A, "2026-12").aPagar === 45);

console.log("\n4 · reenvio da mesma entrega");
let snap = JSON.stringify(pf);
r = reconcilia("2026-12-11");
t("4. segunda execução com o mesmo estado: zero operações e nada muda", r.ops.length === 0 && r.aplicadas === 0 && JSON.stringify(pf) === snap);
const opVelha = { type: "PF", op: "prod_casa_reconhecer", fornId: F_B, ciclo: "2026-12", venc: "2026-12-29", origens: [{ k: "casa|pc-beta|2026-12-11", dia: "2026-12-11", qtd: 200, valor: 60 }], pessoa: "Produtora Beta", pessoaId: "pc-beta" };
t("4b. a mesma operação reenviada (cópia velha) é recusada pelo reducer", roda(opVelha) === false && JSON.stringify(pf) === snap);

console.log("\n5 · entrega editada (quantidade corrigida para baixo, ciclo aberto, nada pago)");
pr.lancamentos["2026-12-11"].find((l) => l.func === "Produtora Beta").qtd = 150;
r = reconcilia("2026-12-12");
const pedB = pedidos(F_B)[0], aj = (pedB.prodCasa.ajustes || [])[0];
t("5. ajuste de −R$ 15,00: obrigação cai de R$ 60,00 para R$ 45,00", r.aplicadas === 1 && r.total.ajustar === -15 && obrig(F_B, "2026-12").aPagar === 45 && pedB.total === 45, { tot: r.total, ob: obrig(F_B, "2026-12"), total: pedB.total });
t("5b. o registro original fica (200 peças, R$ 60,00) e o ajuste tem antes, depois e motivo", pedB.parcelas.some((p) => (p.orig || []).some((o) => o.k === "casa|pc-beta|2026-12-11" && o.qtd === 200 && o.valor === 60)) && aj && aj.antes.valor === 60 && aj.depois.valor === 45 && aj.antes.qtd === 200 && aj.depois.qtd === 150 && /corrigida/.test(aj.motivo) && aj.por === "teste", aj);
snap = JSON.stringify(pf); r = reconcilia("2026-12-12");
t("5c. rodar de novo depois do ajuste: zero", r.ops.length === 0 && JSON.stringify(pf) === snap);

console.log("\n6 · entrega cancelada (o dia some da Produção)");
pr.lancamentos["2026-12-11"] = pr.lancamentos["2026-12-11"].filter((l) => l.func !== "Dávila Exemplo");
r = reconcilia("2026-12-12");
const pedD = pedidos(F_DAV)[0];
t("6. cancelamento zera a obrigação (R$ 4,50 → R$ 0,00) com histórico e sem apagar a origem", r.aplicadas === 1 && pedD.total === 0 && pedD.prodCasa.ajustes.length === 1 && /cancelada/.test(pedD.prodCasa.ajustes[0].motivo) && origens(F_DAV).includes("casa|pc-davila|2026-12-11"), { total: pedD.total, aj: pedD.prodCasa.ajustes });
snap = JSON.stringify(pf); r = reconcilia("2026-12-12");
t("6b. rodar de novo depois do cancelamento: zero", r.ops.length === 0 && JSON.stringify(pf) === snap);
lanca("2026-12-11", "Dávila Exemplo", 20); r = reconcilia("2026-12-12");
t("6c. a entrega volta com 20 peças: entra só o valor novo (R$ 9,00 a R$ 0,45)", r.aplicadas === 1 && pedidos(F_DAV)[0].total === 9, pedidos(F_DAV)[0].total);

console.log("\n7 · alteração de tarifa não reprecifica entrega antiga");
const recon0 = obrig(F_A, "2026-12").aPagar;
const pfTarifa = J(pf); pfTarifa.pedidos.filter((p) => p.fornId === F_A).forEach((p) => p.parcelas.forEach((x) => (x.orig || []).forEach((o) => { o.valor = r2(o.qtd * 0.25); }))); pfTarifa.pedidos.filter((p) => p.fornId === F_A).forEach((p) => { p.parcelas.forEach((x) => { x.valor = r2((x.orig || []).reduce((s, o) => s + o.valor, 0)); }); p.total = r2(p.parcelas.reduce((s, x) => s + x.valor, 0)); });
const rT = reconciliarProducaoCasa(pr, pfTarifa, { hoje: "2026-12-12" });   // simula: reconhecido a R$ 0,25 no passado; a tabela de hoje diz R$ 0,30
t("7. entrega já reconhecida com outra tarifa: nenhuma operação, só informação", rT.ops.filter((o) => o.fornId === F_A).length === 0 && rT.informacoes.some((i) => i.tipo === "tarifa-nao-reprecifica" && i.pessoa === "Produtora Alfa"), rT.ops);
t("7b. exceção de tarifa por pessoa e data: a pessoa da exceção vale R$ 0,45, as demais R$ 0,30", recon0 === 45 && pedidos(F_DAV)[0].parcelas.some((p) => (p.orig || []).some((o) => o.qtd === 20 && o.valor === 9)));

console.log("\n8 · dias 20, 21, 22 e 31 e a virada de dezembro para janeiro");
pr = novoPr(); pf = J(pf); pf.pedidos = []; pf.lancamentos = [];
["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-31", "2027-01-21", "2027-01-22"].forEach((d) => lanca(d, "Produtora Alfa", 10));
r = reconcilia("2027-01-22");
const porCiclo = {}; pedidos(F_A).forEach((p) => { porCiclo[p.prodCasa.ciclo] = { total: p.total, venc: p.prodCasa.vencimento, dias: p.parcelas.flatMap((x) => x.orig.map((o) => o.dia)).sort().join() }; });
t("8. dias 20 e 21 ficam em 12/2026 (vencimento 29/12/2026)", porCiclo["2026-12"] && porCiclo["2026-12"].dias === "2026-12-20,2026-12-21" && porCiclo["2026-12"].venc === "2026-12-29" && porCiclo["2026-12"].total === 6, porCiclo);
t("8b. dias 22/12, 31/12 e 21/01 ficam em 01/2027 (vencimento 29/01/2027)", porCiclo["2027-01"] && porCiclo["2027-01"].dias === "2026-12-22,2026-12-31,2027-01-21" && porCiclo["2027-01"].venc === "2027-01-29" && porCiclo["2027-01"].total === 9, porCiclo);
t("8c. dia 22/01 abre 02/2027 (vencimento 26/02/2027, dia útil anterior)", porCiclo["2027-02"] && porCiclo["2027-02"].dias === "2027-01-22" && porCiclo["2027-02"].venc === "2027-02-26", porCiclo);
pr.lancamentos["2026-11-30"] = [{ func: "Produtora Alfa", qtd: 99, unidade: "CASA", codigo: "ANT" }];
t("8d. entrega até 30/11/2026 (ciclo antigo) nunca é reconhecida por aqui", reconcilia("2027-01-22").ops.length === 0);

console.log("\n9 · produtora parcialmente paga e produtora quitada");
pr = novoPr(); pf.pedidos = []; pf.lancamentos = [];
lanca("2026-12-05", "Produtora Paga", 100); lanca("2026-12-05", "Produtora Beta", 100); reconcilia("2026-12-05");
pagar(F_P, "2026-12", 30); pagar(F_B, "2026-12", 10);
t("9. Paga quitada (R$ 30,00 de R$ 30,00) e Beta parcial (R$ 10,00 de R$ 30,00)", obrig(F_P, "2026-12").saldo === 0 && obrig(F_B, "2026-12").saldo === 20 && obrig(F_B, "2026-12").pago === 10);
lanca("2026-12-06", "Produtora Paga", 40); lanca("2026-12-06", "Produtora Beta", 40); r = reconcilia("2026-12-06");
t("9b. nova entrega depois do pagamento: só o valor novo fica aberto (R$ 12,00 e R$ 32,00); o pago continua igual", obrig(F_P, "2026-12").saldo === 12 && obrig(F_P, "2026-12").pago === 30 && obrig(F_B, "2026-12").saldo === 32 && obrig(F_B, "2026-12").pago === 10, [obrig(F_P, "2026-12"), obrig(F_B, "2026-12")]);
t("9c. a parcela já paga continua Pago e intocada", pedidos(F_P)[0].parcelas[0].status === "Pago" && pedidos(F_P)[0].parcelas[0].valor === 30);
pr.lancamentos["2026-12-05"].find((l) => l.func === "Produtora Paga").qtd = 60;   // corrigem para baixo uma entrega JÁ PAGA
snap = JSON.stringify(pf); r = reconcilia("2026-12-07");
t("9d. correção para baixo de entrega já paga NÃO altera nada: vira pendência (parcela paga)", r.ops.length === 0 && JSON.stringify(pf) === snap && r.pendencias.some((p) => p.tipo === "ajuste-bloqueado" && p.motivo === "parcela paga" && p.diferenca === -12), r.pendencias);
pr.lancamentos["2026-12-06"].find((l) => l.func === "Produtora Beta").qtd = 30;   // corrigem depois do fechamento do ciclo
snap = JSON.stringify(pf); r = reconcilia("2026-12-22");
t("9e. correção depois do dia 21 (ciclo fechado) NÃO altera nada: vira pendência (ciclo fechado)", JSON.stringify(pf) === snap && r.pendencias.some((p) => p.motivo === "ciclo fechado" && p.fornId === F_B), r.pendencias);
r = reconciliarProducaoCasa(pr, pf, {});
t("9f. sem a data de hoje, ajuste para baixo falha fechado (pendência, nunca operação)", r.ops.every((o) => o.op !== "prod_casa_ajustar") && r.pendencias.length >= 2);

console.log("\n10 · duas operações simultâneas");
pr = novoPr(); pf.pedidos = []; pf.lancamentos = [];
lanca("2026-12-08", "Produtora Alfa", 100);
const base = J(pf), recA = reconciliarProducaoCasa(pr, base, { hoje: "2026-12-08", por: "A" }), recB = reconciliarProducaoCasa(pr, base, { hoje: "2026-12-08", por: "B" });   // as duas leram o MESMO estado
const depoisA = aplicarReconciliacao(base, recA.ops, pfReduz), depoisB = aplicarReconciliacao(depoisA.pf, recB.ops, pfReduz);
t("10. a segunda execução, calculada sobre o mesmo estado, acrescenta zero", depoisA.aplicadas === 1 && depoisB.aplicadas === 0 && depoisB.pf.pedidos.filter((p) => p.fornId === F_A).length === 1 && depoisB.pf.pedidos.find((p) => p.fornId === F_A).total === 30);
pf = depoisB.pf; pr.lancamentos["2026-12-08"][0].qtd = 80;
const a1 = reconciliarProducaoCasa(pr, pf, { hoje: "2026-12-09" }), a2 = reconciliarProducaoCasa(pr, pf, { hoje: "2026-12-09" });
const dA = aplicarReconciliacao(pf, a1.ops, pfReduz), dB = aplicarReconciliacao(dA.pf, a2.ops, pfReduz);
t("10b. dois ajustes simultâneos iguais: o segundo não desconta de novo (R$ 24,00, um ajuste só)", dA.aplicadas === 1 && dB.aplicadas === 0 && dB.pf.pedidos.find((p) => p.fornId === F_A).total === 24 && dB.pf.pedidos.find((p) => p.fornId === F_A).prodCasa.ajustes.length === 1);
const est = reconciliarAteEstabilizar(pr, pf, { hoje: "2026-12-09" }, pfReduz);
t("10c. execução interrompida e repetida: estabiliza e a rodada seguinte é vazia", est.final.ops.length === 0 && est.pf.pedidos.find((p) => p.fornId === F_A).total === 24);
pf = est.pf;

console.log("\n11 · ausência de vínculo financeiro");
lanca("2026-12-09", "Produtora Sem Cadastro", 300); lanca("2026-12-09", "Nome Que Ninguém Cadastrou", 50);
const nPed = pf.pedidos.length; r = reconcilia("2026-12-09");
t("11. sem vínculo gravado não nasce obrigação; as duas entregas entram na lista de pendências com valor", r.ops.length === 0 && pf.pedidos.length === nPed && r.semVinculo.length === 2 && r.semVinculo.some((x) => x.valor === 90) && r.semVinculo.some((x) => x.valor === 15), r.semVinculo);
pr.pessoasCasa.push({ id: "pc-fantasma", nome: "Produtora Fantasma", tipo: "externo", nomes: ["Produtora Fantasma"], fornId: 99999 }); lanca("2026-12-09", "Produtora Fantasma", 10);
r = reconcilia("2026-12-09");
t("11b. vínculo para cadastro que não existe em Negociações também não cria obrigação", r.ops.length === 0 && r.semVinculo.some((x) => /não existe/.test(x.motivo)));
t("11c. módulo não carregado: nenhuma operação (falha fechada)", reconciliarProducaoCasa(pr, {}, { hoje: "2026-12-09" }).naoCarregado === true && reconciliarProducaoCasa(null, pf, {}).ops.length === 0);

console.log("\n12 · pedido lançado à mão (histórico) não é reconhecido de novo nem reaberto");
pr = novoPr(); pf.pedidos = []; pf.lancamentos = [];
roda({ op: "pedido_add", fornId: F_A, numero: "Produção externa · Produtora Alfa · levou 01/12/2026", data: "2026-12-01", total: 30, nfTipo: "sem", forcar: true, descricao: "Levou as peças em 01/12/2026 · entregou em 03/12 · 100 peças × R$ 0,30 · códigos X1", limite: "2026-12-29", pixMin: 30,
  linhas: [{ forma: "pix_revendedora", venc: "2026-12-29", valor: "30", qtd: "1", conta: "Pix revendedora", status: "Pago" }] });
lanca("2026-12-03", "Produtora Alfa", 100); snap = JSON.stringify(pf); r = reconcilia("2026-12-23");
t("12. data já citada em pedido manual quitado: zero operações, dezembro não reabre", r.ops.length === 0 && JSON.stringify(pf) === snap);
lanca("2026-12-03", "Produtora Alfa", 40, "Z9"); r = reconcilia("2026-12-23");
t("12b. peças a mais na mesma data entram só pela diferença (40 peças, R$ 12,00), sem mexer no pedido manual", r.aplicadas === 1 && r.total.reconhecer === 12 && pf.pedidos.find((p) => !p.prodCasa).total === 30 && pf.pedidos.find((p) => p.prodCasa).total === 12, r.total);

console.log("\n13 · servidor: roda sem tela, confere a versão e não duplica (desde vazio = sem o corte de 22/12/2026, para usar datas de dezembro; gravar ligado)");
pr = novoPr(); pf.pedidos = []; pf.lancamentos = []; lanca("2026-12-10", "Produtora Beta", 100);
const banco = { pr: { versao: 5, conteudo: J(pr) }, pf: { versao: 40, conteudo: J(pf) } }; let gravacoes = 0, conflitos = 0;
const dep = (interferir) => ({
  ler: async (m) => J(banco[m]),
  gravar: async (m, chaves, versaoLida, por) => { if (interferir && interferir()) { banco.pf.versao++; } if (banco[m].versao !== versaoLida) { conflitos++; const e = new Error("versão mudou"); e.conflito = true; throw e; } Object.assign(banco[m].conteudo, J(chaves)); banco[m].versao++; gravacoes++; return banco[m].versao; } });
let s1 = await reconhecerProducaoCasaNoServidor({ desde: "", gravar: true, por: "servidor", hoje: "2026-12-10" }, dep());
t("13. primeira execução grava a obrigação (R$ 30,00) com a versão conferida", s1.mudou === true && s1.aplicadas === 1 && gravacoes === 1 && banco.pf.versao === 41 && banco.pf.conteudo.pedidos.find((p) => p.fornId === F_B).total === 30, s1);
let s2 = await reconhecerProducaoCasaNoServidor({ desde: "", gravar: true, por: "servidor", hoje: "2026-12-10" }, dep());
t("13b. segunda execução: nada a fazer, nada gravado", s2.mudou === false && gravacoes === 1 && banco.pf.versao === 41);
banco.pr.conteudo.lancamentos["2026-12-11"] = [{ func: "Produtora Beta", qtd: 10, unidade: "CASA", codigo: "N1" }];
let vezes = 0; const s3 = await reconhecerProducaoCasaNoServidor({ desde: "", gravar: true, por: "servidor", hoje: "2026-12-11" }, dep(() => ++vezes === 1));   // outra gravação entra no meio da primeira tentativa
t("13c. versão mudou no meio: relê, recalcula e grava uma vez só (R$ 33,00)", s3.mudou === true && conflitos === 1 && s3.tentativas === 2 && banco.pf.conteudo.pedidos.find((p) => p.fornId === F_B).total === 33, { s3, conflitos });
const [p1, p2] = await Promise.all([reconhecerProducaoCasaNoServidor({ desde: "", gravar: true, por: "a", hoje: "2026-12-11" }, dep()), reconhecerProducaoCasaNoServidor({ desde: "", gravar: true, por: "b", hoje: "2026-12-11" }, dep())]);
t("13d. duas chamadas ao mesmo tempo com tudo reconhecido: nenhuma grava", !p1.mudou && !p2.mudou && banco.pf.conteudo.pedidos.filter((p) => p.fornId === F_B).length === 1);
banco.pr.conteudo.lancamentos["2026-12-12"] = [{ func: "Produtora Beta", qtd: 10, unidade: "CASA", codigo: "N2" }];
const [q1, q2] = await Promise.all([reconhecerProducaoCasaNoServidor({ desde: "", gravar: true, por: "a", hoje: "2026-12-12" }, dep()), reconhecerProducaoCasaNoServidor({ desde: "", gravar: true, por: "b", hoje: "2026-12-12" }, dep())]);
t("13e. duas chamadas ao mesmo tempo com entrega nova: entra UMA vez (R$ 36,00)", banco.pf.conteudo.pedidos.find((p) => p.fornId === F_B).total === 36 && [q1, q2].filter((x) => x.mudou).length === 1, [q1, q2].map((x) => ({ mudou: x.mudou, tentativas: x.tentativas })));
const s4 = await reconhecerProducaoCasaNoServidor({ desde: "", gravar: true, por: "servidor", hoje: "2026-12-12" }, { ler: async () => { throw new Error("banco fora"); }, gravar: async () => 0 });
t("13f. falha de leitura não grava e sai dita (ok:false)", s4.ok === false && s4.mudou === false && /banco fora/.test(s4.erro));

console.log("\n" + (falha ? "FALHOU " + falha + " de " + (ok + falha) : "PASSOU " + ok + " de " + ok));
process.exit(falha ? 1 : 0);
