// Teste do CICLO DA PRODUÇÃO CASA com fechamento no dia 21 (regra do Marcus de 20/12/2026, que SUBSTITUI o corte do dia 20).
//   primeiro ciclo ajustado: 01/12/2026 a 21/12/2026 (inclusive) · ciclos seguintes: do dia 22 ao dia 21
//   pagamento até o dia 29 do mês do fechamento · mês sem dia 29 = último dia · sábado, domingo ou feriado ANTECIPA para o dia útil anterior
//   vale a data EFETIVA da entrega · uma obrigação por pessoa e ciclo · tarifa por identidade · reprocessar não reabre o que já foi pago
// Dados INVENTADOS e determinísticos (nenhuma chave Pix, documento ou valor real; os nomes de produtoras são só os que já estão nas regras de tarifa do código).
// Tudo roda por função pura, sem abrir tela nem servidor:
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-producao-ciclo-21.mjs
import fs from "node:fs";
import { pfReduz, chaveDoCiclo, leChaveDoCiclo, cicloDoPedido } from "../src/apps/montagem/domain/pf.js";
import { consolidarProducaoPf, linhasProducaoPf } from "../src/apps/montagem/domain/pf-mes.js";
import { entregasDeCasa, situacaoDoReconhecimento, resumoDoCiclo } from "../src/apps/montagem/domain/producao-obrigacao.js";
import { cicloMensal, pagamentoDoCiclo } from "../src/apps/montagem/domain/producao-ciclo.js";
import { feriadosDe } from "../src/apps/montagem/domain/feriados.js";
import { cicloCasaDaEntrega, fimDoCicloCasaDaEntrega, pagamentoDoCicloCasa, entregasForaDoCicloGravado, periodoCasa, fimDoCicloCasa, quartaDaSemana, pagamentosDaProducao, precoPecaCasa, tarifaCasa, valorDiaCasa, CASA_EXCECOES_045 } from "../src/apps/montagem/domain/producao.js";

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra !== undefined ? " -> " + (typeof extra === "string" ? extra : JSON.stringify(extra)) : "")); } };
const r2 = (n) => Math.round(n * 100) / 100;
const J = (o) => JSON.parse(JSON.stringify(o));
const utc = (d) => { const a = d.split("-").map(Number); return Date.UTC(a[0], a[1] - 1, a[2]); };
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const mais = (d, n) => iso(utc(d) + n * 86400000);
const dow = (d) => new Date(utc(d)).getUTCDay();
const util = (d) => dow(d) !== 0 && dow(d) !== 6 && !feriadosDe(d.slice(0, 4))[d];

// ============================================================ 1. ciclo pela data efetiva da entrega
console.log("\n1 · ciclo pela data efetiva da entrega (fronteiras 20/12, 21/12, 22/12, 21/01 e 22/01)");
const c = (d) => cicloCasaDaEntrega(d);
t("1a. 01/12/2026 abre o primeiro ciclo: 01/12 a 21/12/2026, paga 29/12/2026", JSON.stringify(c("2026-12-01")) === JSON.stringify({ ciclo: "2026-12", de: "2026-12-01", ate: "2026-12-21", paga: "2026-12-29" }), c("2026-12-01"));
t("1b. 20/12/2026 = ciclo de dezembro", c("2026-12-20").ciclo === "2026-12" && c("2026-12-20").ate === "2026-12-21");
t("1c. 21/12/2026 = AINDA dezembro (o dia 21 entra, inclusive), paga 29/12/2026", c("2026-12-21").ciclo === "2026-12" && c("2026-12-21").de === "2026-12-01" && c("2026-12-21").ate === "2026-12-21" && c("2026-12-21").paga === "2026-12-29", c("2026-12-21"));
t("1d. 22/12/2026 = ciclo de janeiro/2027: 22/12 a 21/01, paga 29/01/2027", JSON.stringify(c("2026-12-22")) === JSON.stringify({ ciclo: "2027-01", de: "2026-12-22", ate: "2027-01-21", paga: "2027-01-29" }), c("2026-12-22"));
t("1e. 21/01/2027 = AINDA janeiro (fecha no dia 21)", c("2027-01-21").ciclo === "2027-01" && c("2027-01-21").ate === "2027-01-21", c("2027-01-21"));
t("1f. 22/01/2027 = ciclo de fevereiro/2027: 22/01 a 21/02, paga 26/02/2027", JSON.stringify(c("2027-01-22")) === JSON.stringify({ ciclo: "2027-02", de: "2027-01-22", ate: "2027-02-21", paga: "2027-02-26" }), c("2027-01-22"));
t("1g. fim do ciclo, função própria: 21/12 para o primeiro ciclo; 21/01 para a entrega de 22/12; \"\" antes de 01/12/2026", fimDoCicloCasaDaEntrega("2026-12-05") === "2026-12-21" && fimDoCicloCasaDaEntrega("2026-12-21") === "2026-12-21" && fimDoCicloCasaDaEntrega("2026-12-22") === "2027-01-21" && fimDoCicloCasaDaEntrega("2026-11-30") === "");
t("1h. virada de ano: 31/12/2026 e 01/01/2027 são do ciclo de janeiro/2027", c("2026-12-31").ciclo === "2027-01" && c("2027-01-01").ciclo === "2027-01");
t("1i. data inválida ou vazia não tem ciclo (null), sem erro", c("") === null && c("21/12/2026") === null && c(null) === null && c(undefined) === null && fimDoCicloCasaDaEntrega("x") === "");
// propriedade: 3 anos de entregas, dia a dia
let ruins = [], ant = null;
for (let d = "2026-12-01"; d <= "2029-12-31"; d = mais(d, 1)) {
  const x = c(d), m = cicloMensal(d), p = periodoCasa(d);
  if (!x || !(x.de <= d && d <= x.ate)) { ruins.push(d + " fora da janela"); continue; }
  if (x.ate.slice(8) !== "21") ruins.push(d + " não fecha no dia 21");
  if (x.de !== "2026-12-01" && x.de.slice(8) !== "22") ruins.push(d + " não começa no dia 22");
  if (x.ate.slice(0, 7) !== x.ciclo || x.paga.slice(0, 7) !== x.ciclo) ruins.push(d + " ciclo ≠ mês do fechamento/pagamento");
  if (!(x.paga > x.ate)) ruins.push(d + " paga antes de fechar");
  if (!m || m.mes !== x.ciclo || m.de !== x.de || m.ate !== x.ate || m.paga !== x.paga || !p || p.mes !== x.ciclo || p.ate !== x.ate) ruins.push(d + " duas regras diferentes no código");
  if (ant && ant.ciclo !== x.ciclo && mais(ant.ate, 1) !== x.de) ruins.push(d + " buraco entre ciclos");
  ant = x;
}
t("1j. três anos, dia a dia: toda entrega cai em UM ciclo, que fecha no dia 21, começa no dia 22 (menos o primeiro), sem buraco nem sobreposição, e paga depois de fechar; periodoCasa, cicloMensal e cicloCasaDaEntrega dão a mesma resposta (uma regra só)", ruins.length === 0, ruins.slice(0, 5));

console.log("\n2 · histórico anterior a 01/12/2026 preservado");
t("2a. entrega até 30/11/2026 não tem ciclo mensal (segue o ciclo antigo)", c("2026-11-30") === null && periodoCasa("2026-11-30") === null && c("2026-11-21") === null);
t("2b. ciclo antigo intocado: terça 24/11/2026 fecha na segunda 30/11 e paga na quinta 03/12/2026", fimDoCicloCasa(["2026-11-24"]) === "2026-11-30" && quartaDaSemana("2026-11-24") === "2026-12-03", fimDoCicloCasa(["2026-11-24"]) + " " + quartaDaSemana("2026-11-24"));
t("2c. ciclo antigo intocado: sexta 20/11 e sábado 21/11/2026 fecham na segunda 23/11 e pagam na quinta 26/11", fimDoCicloCasa(["2026-11-20", "2026-11-21"]) === "2026-11-23" && quartaDaSemana("2026-11-21") === "2026-11-26");
t("2d. fimDoCicloCasa (lista de dias) acompanha a regra nova: [18/12, 21/12] fecha 21/12; [22/12] fecha 21/01", fimDoCicloCasa(["2026-12-18", "2026-12-21"]) === "2026-12-21" && fimDoCicloCasa(["2026-12-22"]) === "2027-01-21");

// ============================================================ 3. data de pagamento
console.log("\n3 · pagamento: dia 29, último dia do mês sem dia 29, dia útil anterior");
t("3a. dezembro/2026 = terça 29/12/2026; janeiro/2027 = sexta 29/01/2027 (dia útil: fica no dia 29)", pagamentoDoCicloCasa("2026-12") === "2026-12-29" && pagamentoDoCicloCasa("2027-01") === "2027-01-29" && util("2026-12-29") && util("2027-01-29"));
t("3b. fevereiro/2027 NÃO tem dia 29: vale o último dia (28/02, domingo), antecipado para sexta 26/02/2027", pagamentoDoCicloCasa("2027-02") === "2027-02-26" && dow("2027-02-28") === 0);
t("3c. fevereiro/2028 TEM dia 29, mas 29/02/2028 é terça de Carnaval e 28/02 é segunda de Carnaval: antecipa para sexta 25/02/2028", pagamentoDoCicloCasa("2028-02") === "2028-02-25" && !!feriadosDe(2028)["2028-02-29"] && !!feriadosDe(2028)["2028-02-28"]);
t("3d. dia 29 em SÁBADO (29/05/2027) antecipa para sexta 28/05/2027", dow("2027-05-29") === 6 && pagamentoDoCicloCasa("2027-05") === "2027-05-28");
t("3e. dia 29 em DOMINGO (29/08/2027) antecipa para sexta 27/08/2027", dow("2027-08-29") === 0 && pagamentoDoCicloCasa("2027-08") === "2027-08-27");
t("3f. dia 29 em FERIADO num dia de semana (quarta 29/03/2028, aniversário de Curitiba) antecipa para terça 28/03/2028", dow("2028-03-29") === 3 && !!feriadosDe(2028)["2028-03-29"] && pagamentoDoCicloCasa("2028-03") === "2028-03-28");
t("3g. feriado + fim de semana + feriado em sequência (29/03/2027 feriado, 27 e 28 fim de semana, 26/03 Sexta-feira Santa) antecipa para quinta 25/03/2027", pagamentoDoCicloCasa("2027-03") === "2027-03-25");
t("3h. nunca ADIA: o pagamento jamais passa do dia 29 nem do mês do fechamento", ["2027-05", "2027-08", "2028-02", "2027-03", "2028-03"].every((m) => pagamentoDoCicloCasa(m) < m + "-29" && pagamentoDoCicloCasa(m).slice(0, 7) === m));
let ruinsP = [];
for (let a = 2026; a <= 2032; a++) for (let m = 1; m <= 12; m++) {
  if (a === 2026 && m < 12) continue;
  const k = a + "-" + String(m).padStart(2, "0"), p = pagamentoDoCicloCasa(k), ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate(), lim = k + "-" + String(Math.min(29, ultimo)).padStart(2, "0");
  let esperado = lim; while (!util(esperado)) esperado = mais(esperado, -1);   // conta independente: volta dia a dia até o primeiro dia útil
  if (p !== esperado || p !== pagamentoDoCiclo(a, m)) ruinsP.push(k + " " + p + " ≠ " + esperado);
}
t("3i. sete anos (dez/2026 a dez/2032), mês a mês: a data é o dia 29 (ou o último dia do mês) voltando até o primeiro dia útil, conferida por conta independente", ruinsP.length === 0, ruinsP.slice(0, 5));
t("3j. ciclo inválido ou anterior a dezembro/2026 não tem data de pagamento (\"\")", pagamentoDoCicloCasa("2026-11") === "" && pagamentoDoCicloCasa("2027-13") === "" && pagamentoDoCicloCasa("") === "" && pagamentoDoCicloCasa("2027-1") === "" && pagamentoDoCicloCasa(null) === "");

// ============================================================ 4. tarifa por identidade
console.log("\n4 · tarifa desde dezembro: R$ 0,45 só para a identidade da Dávila e da Ligia (Didi); demais R$ 0,30");
const exDav = CASA_EXCECOES_045.find((x) => x.pessoaId === "pc-davila"), exDidi = CASA_EXCECOES_045.find((x) => x.pessoaId === "pc-didi");
t("4a. as duas exceções existem por identificador (pessoa e fornecedor) e são só duas", CASA_EXCECOES_045.length === 2 && !!exDav && !!exDidi && exDav.fornId != null && exDidi.fornId != null && exDav.valor === 0.45 && exDidi.valor === 0.45);
t("4b. pela identidade da pessoa: R$ 0,45 com qualquer nome escrito no lançamento", precoPecaCasa({ pessoaId: "pc-davila", nome: "Nome Qualquer" }, "2026-12-21") === 0.45 && precoPecaCasa({ pessoaId: "pc-didi", nome: "" }, "2026-12-22") === 0.45);
t("4c. pela identidade do fornecedor: R$ 0,45", precoPecaCasa({ fornId: exDav.fornId, nome: "x" }, "2026-12-10") === 0.45 && precoPecaCasa({ fornId: String(exDidi.fornId), nome: "x" }, "2026-12-10") === 0.45);
t("4d. duas pessoas com o MESMO PRIMEIRO NOME não herdam a exceção (Dávila Outra e Ligia Outra = R$ 0,30)", precoPecaCasa("Davila Outra Pessoa", "2026-12-10") === 0.3 && precoPecaCasa("Dávila Souza", "2026-12-10") === 0.3 && precoPecaCasa("Ligia Outra Pessoa", "2026-12-10") === 0.3 && precoPecaCasa("Didi Souza", "2026-12-10") === 0.3
  && precoPecaCasa({ pessoaId: "pc-davila-outra", fornId: 9001, nome: "Davila Outra Pessoa" }, "2026-12-10") === 0.3);
t("4e. HOMÔNIMA com identidade própria não herda nem com o nome idêntico (outra pessoa cadastrada como \"Dávila\" ou \"Ligia\" = R$ 0,30)", precoPecaCasa({ pessoaId: "pc-outra-davila", fornId: 9002, nome: "Dávila" }, "2026-12-10") === 0.3 && precoPecaCasa({ pessoaId: "pc-outra-ligia", nome: "Ligia" }, "2026-12-10") === 0.3 && precoPecaCasa({ fornId: 9003, nome: "Didi" }, "2026-12-10") === 0.3);
t("4f. registro antigo que só tem o nome: vale o alias EXATO (Davila Aline, Ligia (Didi), Didi), nunca o começo do nome", precoPecaCasa("Davila Aline", "2026-12-10") === 0.45 && precoPecaCasa("Ligia (Didi)", "2026-12-10") === 0.45 && precoPecaCasa("Didi", "2026-12-10") === 0.45 && precoPecaCasa("Davila", "2026-12-10") === 0.45 && precoPecaCasa("Davil", "2026-12-10") === 0.3);
t("4g. todas as demais R$ 0,30, inclusive uma produtora cadastrada (por nome e por identidade)", precoPecaCasa("Produtora Teste F", "2026-12-10") === 0.3 && precoPecaCasa("Produtora Teste F Completa", "2026-12-21") === 0.3 && precoPecaCasa({ pessoaId: "pc-produtora-teste-f", fornId: 9005, nome: "Produtora Teste F" }, "2026-12-10") === 0.3 && precoPecaCasa("Produtora Teste", "2026-12-10") === 0.3 && tarifaCasa("Produtora Teste", "2026-12-10").regra === "padrão desde 01/12/2026");
t("4h. a tarifa vale pela data da ENTREGA: até 30/11/2026 R$ 0,45 para todas (histórico); o dia 21 e o dia 22 não mudam a tarifa", precoPecaCasa("Produtora Teste", "2026-11-30") === 0.45 && precoPecaCasa("Produtora Teste F", "2026-11-30") === 0.45 && precoPecaCasa("Produtora Teste", "2026-12-21") === 0.3 && precoPecaCasa("Produtora Teste", "2026-12-22") === 0.3 && precoPecaCasa("Davila Aline", "2026-12-22") === 0.45);
// valor do dia pela identidade gravada em pr.pessoasCasa: uma pessoa lançada com o apelido "Ligia", mas ligada a OUTRA identidade, fica em R$ 0,30; sem ligação gravada o alias exato continua valendo
const prTar = { lancamentos: { "2026-12-10": [{ func: "Ligia", qtd: 100, unidade: "CASA" }, { func: "Davila Aline", qtd: 100, unidade: "CASA" }] }, diasPagos: {}, pessoasCasa: [{ id: "pc-ligia-outra", nome: "Ligia Outra Pessoa", tipo: "rh", nomes: ["Ligia"], fornId: 9004 }, { id: "pc-davila", nome: "Dávila", tipo: "externo", nomes: ["Davila Aline"], fornId: exDav.fornId }] };
t("4i. valor do dia (Produção): apelido igual ao da exceção, ligado a outra identidade = 100 × R$ 0,30; a Dávila ligada = 100 × R$ 0,45; sem ligação gravada o alias exato segue valendo", valorDiaCasa(prTar, "Ligia", "2026-12-10") === 30 && valorDiaCasa(prTar, "Davila Aline", "2026-12-10") === 45 && valorDiaCasa({ lancamentos: prTar.lancamentos, diasPagos: {} }, "Ligia", "2026-12-10") === 45);

// ============================================================ fixtures do Financeiro e da Produção (tudo inventado)
let pf = null;
const roda = (a) => { const r = pfReduz({ pf }, a); if (r.patch && r.patch.pf) { pf = r.patch.pf; return true; } return false; };
const fornecedor = (nome) => { roda({ op: "forn_add", nome, tipo: "prestador", cat: "Produção de peças", ciclo: { periodicidade: "venc", cortes: [31], prazoDias: 0 } }); return pf.fornecedores[pf.fornecedores.length - 1].id; };
roda({ op: "forn_add", nome: "Base", tipo: "prestador", cat: "Outros" });
const F_A = fornecedor("Produtora Teste A"), F_B = fornecedor("Produtora Teste B"), F_C = fornecedor("Produtora Teste C"), F_D = fornecedor("Produtora Teste D"), F_E = fornecedor("Produtora Teste E"), F_DAV = fornecedor("Dávila");
let pr = {
  v: 1, seq: 0, funcionarias: [], codigos: [], ajustes: [], pagos: {}, diasPagos: {}, envios: {}, controleCasa: {}, movCasa: [], notas: [], saldoExterna: {}, conferidos: {}, liberados: {}, historico: [], lancamentos: {},
  pessoasCasa: [
    { id: "pc-teste-a", nome: "Produtora Teste A", tipo: "rh", nomes: ["Produtora Teste A", "Teste A"], fornId: F_A },
    { id: "pc-teste-b", nome: "Produtora Teste B", tipo: "rh", nomes: ["Produtora Teste B"], fornId: F_B },
    { id: "pc-teste-c", nome: "Produtora Teste C", tipo: "rh", nomes: ["Produtora Teste C"], fornId: F_C },
    { id: "pc-teste-d", nome: "Produtora Teste D", tipo: "rh", nomes: ["Produtora Teste D"], fornId: F_D },
    { id: "pc-teste-e", nome: "Produtora Teste E", tipo: "rh", nomes: ["Produtora Teste E"], fornId: F_E },
    { id: "pc-davila", nome: "Dávila", tipo: "externo", nomes: ["Davila Aline", "Dávila"], fornId: F_DAV }]
};
const lanca = (dia, func, qtd, cod) => { (pr.lancamentos[dia] = pr.lancamentos[dia] || []).push({ func, qtd, unidade: "CASA", codigo: cod || "X" + qtd }); };
const acaoDe = (ac) => ({ op: "prod_casa_reconhecer", fornId: ac.fornId, ciclo: ac.ciclo, venc: ac.venc, origens: ac.origens, pessoa: ac.pessoa, pessoaId: ac.pessoaId, data: "2026-12-21", por: "teste" });
const reconhecer = () => { let n = 0; situacaoDoReconhecimento(pr, pf).acoes.forEach((ac) => { if (roda(acaoDe(ac))) n++; }); return n; };
const obrigs = (fornId) => consolidarProducaoPf(linhasProducaoPf(pf, null)).filter((x) => x.fornId === fornId);
const obrig = (fornId, ciclo) => obrigs(fornId).find((x) => x.ciclo === ciclo);
const pedidosDoCiclo = (fornId, ciclo) => pf.pedidos.filter((p) => p.fornId === fornId && p.prodCasa && p.prodCasa.ciclo === ciclo);
let seqPix = 0;
const pagar = (fornId, ciclo, valor, dia) => roda({ op: "pix_dir", mq: [], itens: [{ origemPix: "dp_c21_" + (++seqPix) + "#0", fornId, chave: chaveDoCiclo(fornId, ciclo), valor, data: dia || "2026-12-21", revendedora: "Teste", conta: "Conta teste", por: "teste" }] });
const manual = (fornId, nome, levou, entregas, pecas, taxa, venc) => roda({ op: "pedido_add", fornId, numero: "Produção externa · " + nome + " · levou " + levou, data: "2026-12-16", total: r2(pecas * taxa), nfTipo: "sem", forcar: true,
  descricao: "Levou as peças em " + levou + " · entregou em " + entregas + " · " + pecas + " peças × R$ " + String(taxa.toFixed(2)).replace(".", ",") + " · códigos X1", limite: venc, pixMin: r2(pecas * taxa),
  linhas: [{ forma: "pix_revendedora", venc, valor: String(r2(pecas * taxa)), qtd: "1", conta: "Pix revendedora", status: "Pendente" }] });

// ============================================================ 5. uma obrigação por pessoa e ciclo, com a virada 21→22
console.log("\n5 · uma obrigação por pessoa e competência; o dia 21 fecha o ciclo e o dia 22 abre o seguinte");
lanca("2026-12-04", "Produtora Teste A", 100);
t("5a. a entrega lançada já é obrigação disponível (sem conferência, sem esperar o fechamento): R$ 30,00, vencimento 29/12/2026", reconhecer() === 1 && obrig(F_A, "2026-12").aPagar === 30 && obrig(F_A, "2026-12").saldo === 30 && obrig(F_A, "2026-12").ate === "2026-12-29");
lanca("2026-12-20", "Produtora Teste A", 100); lanca("2026-12-21", "Produtora Teste A", 100); lanca("2026-12-22", "Produtora Teste A", 200); lanca("2027-01-21", "Produtora Teste A", 100); lanca("2027-01-22", "Produtora Teste A", 300);
const entA = entregasDeCasa(pr).filter((x) => x.pessoaId === "pc-teste-a");
t("5b. cada entrega cai no ciclo da sua data efetiva: 04, 20 e 21/12 = 2026-12 · 22/12 e 21/01 = 2027-01 · 22/01 = 2027-02", entA.map((x) => x.dia + "=" + x.ciclo + "@" + x.venc).join(" ") === "2026-12-04=2026-12@2026-12-29 2026-12-20=2026-12@2026-12-29 2026-12-21=2026-12@2026-12-29 2026-12-22=2027-01@2027-01-29 2027-01-21=2027-01@2027-01-29 2027-01-22=2027-02@2027-02-26", entA.map((x) => x.dia + "=" + x.ciclo + "@" + x.venc).join(" "));
reconhecer();
t("5c. dezembro (04, 20 e 21/12) = R$ 90,00 numa obrigação; janeiro (22/12 e 21/01) = R$ 90,00 em outra; fevereiro (22/01) = R$ 90,00 em outra", obrig(F_A, "2026-12").aPagar === 90 && obrig(F_A, "2027-01").aPagar === 90 && obrig(F_A, "2027-02").aPagar === 90 && obrig(F_A, "2027-01").ate === "2027-01-29" && obrig(F_A, "2027-02").ate === "2027-02-26");
t("5d. UMA obrigação por pessoa e ciclo: 3 ciclos = 3 linhas e 3 pedidos (nunca um pedido por dia); cada entrega nova é uma parcela do pedido do ciclo", obrigs(F_A).length === 3 && ["2026-12", "2027-01", "2027-02"].every((k) => pedidosDoCiclo(F_A, k).length === 1 && obrigs(F_A).filter((x) => x.ciclo === k).length === 1) && pedidosDoCiclo(F_A, "2026-12")[0].parcelas.length === 2);
t("5e. a parcela da entrega de 21/12 nasce com vencimento 29/12/2026 e a de 22/12 com 29/01/2027", pedidosDoCiclo(F_A, "2026-12")[0].parcelas.every((p) => p.venc === "2026-12-29") && pedidosDoCiclo(F_A, "2027-01")[0].parcelas.every((p) => p.venc === "2027-01-29") && pedidosDoCiclo(F_A, "2026-12")[0].parcelas.some((p) => p.orig.some((o) => o.dia === "2026-12-21")));
t("5f. identificador do ciclo intacto: chave pc|<fornecedor>|AAAA-MM, lida de volta sem perda", chaveDoCiclo(F_A, "2026-12") === "pc|" + F_A + "|2026-12" && JSON.stringify(leChaveDoCiclo("pc|" + F_A + "|2027-01")) === JSON.stringify({ fornId: F_A, ciclo: "2027-01" }) && obrig(F_A, "2026-12").id === "pc|" + F_A + "|2026-12");
const lst = (hoje) => pagamentosDaProducao(pr, hoje).filter((x) => x.tipo === "Produção externa" && x.func === "Produtora Teste A" && x.data === "2026-12-29")[0];
t("5g. lista da Produção: a competência de dezembro segue aberta em 21/12 e encerra em 22/12 (fim do ciclo = 21/12); o valor está disponível o tempo todo", lst("2026-12-21").cicloFechado === false && lst("2026-12-22").cicloFechado === true && lst("2026-12-22").cicloFim === "2026-12-21" && lst("2026-12-10").noFinanceiro === true && lst("2026-12-21").dias.join() === "2026-12-04,2026-12-20,2026-12-21");

// ============================================================ 6. reenvio da mesma entrega
console.log("\n6 · reenvio da mesma entrega é idempotente");
let snap = JSON.stringify(pf);
t("6a. reconhecer de novo, com os mesmos dados, acrescenta ZERO (nenhuma ação, estado idêntico)", situacaoDoReconhecimento(pr, pf).acoes.length === 0 && reconhecer() === 0 && JSON.stringify(pf) === snap);
const replay = { op: "prod_casa_reconhecer", fornId: F_A, ciclo: "2026-12", venc: "2026-12-29", origens: [{ k: "casa|pc-teste-a|2026-12-21", dia: "2026-12-21", qtd: 100, valor: 30 }], pessoa: "Produtora Teste A", pessoaId: "pc-teste-a", data: "2026-12-21" };
t("6b. reenviar a MESMA entrega direto ao Financeiro (mesma origem) é recusado e não muda nada, quantas vezes for", roda(replay) === false && roda(replay) === false && roda(J(replay)) === false && JSON.stringify(pf) === snap);
t("6c. a mesma origem repetida dentro de UM envio entra uma vez só", (() => { lanca("2026-12-07", "Produtora Teste B", 100); const ac = situacaoDoReconhecimento(pr, pf).acoes.find((a) => a.fornId === F_B), dobrada = acaoDe(ac); dobrada.origens = ac.origens.concat(J(ac.origens)); return roda(dobrada) && obrig(F_B, "2026-12").aPagar === 30 && pedidosDoCiclo(F_B, "2026-12")[0].parcelas[0].orig.length === 1 && reconhecer() === 0; })());

// ============================================================ 7. duas origens gravando a mesma entrega (dois navegadores)
console.log("\n7 · dois navegadores gravando a mesma entrega não duplicam");
lanca("2026-12-21", "Produtora Teste B", 200);   // R$ 60,00 no dia 21
const S0 = J(pf), acNav = situacaoDoReconhecimento(pr, S0).acoes.filter((a) => a.fornId === F_B).map(acaoDe);
t("7a. os dois navegadores calculam, do mesmo estado, a mesma ação (determinístico)", acNav.length === 1 && JSON.stringify(situacaoDoReconhecimento(pr, J(S0)).acoes.filter((a) => a.fornId === F_B).map(acaoDe)) === JSON.stringify(acNav));
pf = J(S0); const okNav1 = roda(J(acNav[0])); const S1 = JSON.stringify(pf);
const okNav2 = roda(J(acNav[0]));   // o segundo chega depois, com a ação calculada no estado velho
t("7b. o primeiro grava (R$ 60,00); o segundo, com a mesma entrega calculada no estado velho, é recusado: obrigação R$ 90,00, não R$ 150,00", okNav1 === true && okNav2 === false && JSON.stringify(pf) === S1 && obrig(F_B, "2026-12").aPagar === 90 && pedidosDoCiclo(F_B, "2026-12").length === 1);
const pfNavA = (() => { const r = pfReduz({ pf: J(S0) }, J(acNav[0])); return r.patch.pf; })(), pfNavB = (() => { const r = pfReduz({ pf: J(S0) }, J(acNav[0])); return r.patch.pf; })();
t("7c. se cada navegador grava sozinho a partir do mesmo estado, os dois resultados são IGUAIS (qualquer um que prevaleça tem a entrega uma vez)", JSON.stringify(pfNavA) === JSON.stringify(pfNavB) && pfNavA.pedidos.filter((p) => p.fornId === F_B && p.prodCasa).length === 1);
lanca("2026-12-22", "Produtora Teste B", 100);   // ciclo de janeiro
const acVelha = J(acNav[0]); acVelha.origens.push({ k: "casa|pc-teste-b|2026-12-19", dia: "2026-12-19", qtd: 50, valor: 15 });   // navegador atrasado: uma origem já gravada + uma nova
t("7d. envio atrasado com uma origem já gravada e uma nova: entra SÓ a nova (R$ 15,00)", roda(acVelha) === true && obrig(F_B, "2026-12").aPagar === 105 && pedidosDoCiclo(F_B, "2026-12")[0].parcelas.slice(-1)[0].orig.length === 1 && pedidosDoCiclo(F_B, "2026-12")[0].parcelas.slice(-1)[0].valor === 15);
t("7e. depois da confusão, recalcular do estado final só traz o que é de verdade novo (a entrega de 22/12, em janeiro)", (() => { const ac = situacaoDoReconhecimento(pr, pf).acoes.filter((a) => a.fornId === F_B); return ac.length === 1 && ac[0].ciclo === "2027-01" && ac[0].total === 30 && reconhecer() === 1 && reconhecer() === 0; })());

// ============================================================ 8. alteração de quantidade
console.log("\n8 · alteração de quantidade de uma entrega já reconhecida");
lanca("2026-12-08", "Produtora Teste C", 100); reconhecer();
pr.lancamentos["2026-12-08"].find((l) => l.func === "Produtora Teste C").qtd = 160;
t("8a. quantidade corrigida para MAIS: entra só a diferença (60 peças = R$ 18,00), na mesma obrigação, e uma vez só", reconhecer() === 1 && obrig(F_C, "2026-12").aPagar === 48 && pedidosDoCiclo(F_C, "2026-12").length === 1 && pedidosDoCiclo(F_C, "2026-12")[0].parcelas.length === 2 && pedidosDoCiclo(F_C, "2026-12")[0].parcelas[1].orig[0].qtd === 60 && reconhecer() === 0);
pr.lancamentos["2026-12-08"].find((l) => l.func === "Produtora Teste C").qtd = 200;
t("8b. segunda correção para mais: de novo só a diferença (40 peças = R$ 12,00)", reconhecer() === 1 && obrig(F_C, "2026-12").aPagar === 60 && reconhecer() === 0);
(pr.lancamentos["2026-12-08"]).push({ func: "Produtora Teste C", qtd: 50, unidade: "CASA", codigo: "OUTRO" });
t("8c. segunda linha (outro código) no MESMO dia soma na mesma entrega: entra só a diferença (50 peças = R$ 15,00), sem duplicar o dia", reconhecer() === 1 && obrig(F_C, "2026-12").aPagar === 75 && reconhecer() === 0);

// ============================================================ 9. nova entrega depois da quitação
console.log("\n9 · nova entrega depois da quitação não reabre o que foi pago");
lanca("2026-12-09", "Produtora Teste D", 300); reconhecer();   // R$ 90,00
t("9a. obrigação quitada antes do fechamento: saldo zero, parcela Paga", pagar(F_D, "2026-12", 90, "2026-12-15") && obrig(F_D, "2026-12").saldo === 0 && obrig(F_D, "2026-12").pago === 90 && pedidosDoCiclo(F_D, "2026-12")[0].parcelas[0].status === "Pago");
const parcPaga = J(pedidosDoCiclo(F_D, "2026-12")[0].parcelas[0]), lancsAntes = JSON.stringify(pf.lancamentos.filter((l) => l.fornId === F_D));
lanca("2026-12-21", "Produtora Teste D", 100);   // R$ 30,00 novos, no último dia do ciclo
t("9b. entrega nova no MESMO ciclo (21/12): cria só a diferença (R$ 30,00) como parcela nova; a parcela paga fica idêntica e Paga; o pagamento não muda", reconhecer() === 1 && obrig(F_D, "2026-12").aPagar === 120 && obrig(F_D, "2026-12").pago === 90 && obrig(F_D, "2026-12").saldo === 30
  && pedidosDoCiclo(F_D, "2026-12").length === 1 && pedidosDoCiclo(F_D, "2026-12")[0].parcelas.length === 2 && JSON.stringify(pedidosDoCiclo(F_D, "2026-12")[0].parcelas[0]) === JSON.stringify(parcPaga) && pedidosDoCiclo(F_D, "2026-12")[0].parcelas[1].status !== "Pago" && JSON.stringify(pf.lancamentos.filter((l) => l.fornId === F_D)) === lancsAntes);
snap = JSON.stringify(pf);
t("9c. reprocessar tudo de novo depois da quitação não reabre nem recria nada", reconhecer() === 0 && JSON.stringify(pf) === snap);
lanca("2026-12-22", "Produtora Teste D", 100);
t("9d. entrega do dia 22/12 abre a obrigação de janeiro, sem tocar na de dezembro (paga R$ 90,00, saldo R$ 30,00)", reconhecer() === 1 && obrig(F_D, "2027-01").aPagar === 30 && obrig(F_D, "2026-12").pago === 90 && obrig(F_D, "2026-12").saldo === 30);

// ============================================================ 10. produção corrigida abaixo do pago
console.log("\n10 · produção corrigida para baixo do que já foi pago: divergência, nunca estorno automático");
lanca("2026-12-10", "Produtora Teste E", 300); reconhecer(); pagar(F_E, "2026-12", 90, "2026-12-15");   // R$ 90,00 reconhecidos e pagos
pr.lancamentos["2026-12-10"].find((l) => l.func === "Produtora Teste E").qtd = 100;   // corrigido para 100 peças = R$ 30,00 (abaixo do pago)
snap = JSON.stringify(pf);
const sitE = situacaoDoReconhecimento(pr, pf), divE = sitE.divergencias.filter((d) => d.tipo === "produzido-menor-que-reconhecido" && d.dia === "2026-12-10" && d.pessoa === "Produtora Teste E"), resE = resumoDoCiclo(pr, pf).linhas.find((x) => x.fornId === F_E && x.ciclo === "2026-12");
t("10a. a produção corrigida (R$ 30,00) ficou abaixo do pago (R$ 90,00): aparece UMA divergência com os dois valores e a diferença (−R$ 60,00)", divE.length === 1 && divE[0].produzido === 30 && divE[0].reconhecido === 90 && divE[0].diferenca === -60 && resE.produzido === 30 && obrig(F_E, "2026-12").pago === 90 && resE.produzido < obrig(F_E, "2026-12").pago, divE);
t("10b. nenhuma ação automática: sem estorno, sem crédito, sem parcela negativa, sem mexer no pagamento (estado idêntico depois de reprocessar)", sitE.acoes.every((a) => a.fornId !== F_E) && reconhecer() === 0 && JSON.stringify(pf) === snap && pf.pedidos.every((p) => p.parcelas.every((x) => x.valor > 0)) && pf.lancamentos.filter((l) => l.fornId === F_E).every((l) => l.valor > 0 && !l.retirado) && obrig(F_E, "2026-12").aPagar === 90 && obrig(F_E, "2026-12").saldo === 0);
lanca("2026-12-21", "Produtora Teste E", 50);
t("10c. a divergência não trava a pessoa: entrega nova (21/12, R$ 15,00) entra normalmente e a divergência continua visível para revisão", reconhecer() === 1 && obrig(F_E, "2026-12").aPagar === 105 && obrig(F_E, "2026-12").pago === 90 && situacaoDoReconhecimento(pr, pf).divergencias.some((d) => d.tipo === "produzido-menor-que-reconhecido" && d.pessoa === "Produtora Teste E"));

// ============================================================ 11. pedidos manuais
console.log("\n11 · entregas já cobertas por pedido lançado à mão não são reconhecidas de novo");
manual(F_DAV, "Dávila", "18/12/2026", "19/12, 21/12", 1000, 0.45, "2026-12-31");   // pedido manual cobre 19/12 e 21/12 (1.000 peças)
manual(F_DAV, "Dávila", "21/12/2026", "22/12", 200, 0.45, "2027-01-29");          // pedido manual de 22/12 (ciclo seguinte)
const pedManDez = pf.pedidos.find((p) => p.fornId === F_DAV && /levou 18\/12/.test(p.numero)), pedManJan = pf.pedidos.find((p) => p.fornId === F_DAV && /levou 21\/12/.test(p.numero));
t("11a. ciclo do pedido manual pela MAIOR data de entrega: \"entregou em 19/12, 21/12\" = dezembro; \"entregou em 22/12\" = janeiro", cicloDoPedido(pedManDez) === "2026-12" && cicloDoPedido(pedManJan) === "2027-01");
lanca("2026-12-19", "Davila Aline", 400); lanca("2026-12-21", "Davila Aline", 600); lanca("2026-12-22", "Davila Aline", 200);
snap = JSON.stringify(pf);
t("11b. a Produção lança as mesmas entregas (400 + 600 e 200 peças): nada a reconhecer, nenhum valor novo, estado idêntico", reconhecer() === 0 && JSON.stringify(pf) === snap && obrig(F_DAV, "2026-12").aPagar === 450 && obrig(F_DAV, "2027-01").aPagar === 90);
t("11c. as três entregas aparecem como cobertas pelo pedido manual (pela data), não como pendentes", situacaoDoReconhecimento(pr, pf).entregas.filter((e) => e.fornId === F_DAV).every((e) => e.estado === "coberta-por-data"));
pr.lancamentos["2026-12-21"].find((l) => l.func === "Davila Aline").qtd = 700;   // a produção mostra 100 peças a mais que o pedido manual
t("11d. produção maior que o pedido manual nas mesmas datas: entra SÓ a sobra (100 peças × R$ 0,45 = R$ 45,00), uma vez, na obrigação de dezembro", reconhecer() === 1 && obrig(F_DAV, "2026-12").aPagar === 495 && obrig(F_DAV, "2026-12").registros === 2 && reconhecer() === 0);
t("11e. e continua UMA obrigação por ciclo para a pessoa (dezembro e janeiro), com o vencimento da regra (29/12 e 29/01), mesmo com a parcela manual gravada em 31/12", obrigs(F_DAV).length === 2 && obrig(F_DAV, "2026-12").ate === "2026-12-29" && obrig(F_DAV, "2027-01").ate === "2027-01-29" && obrig(F_DAV, "2026-12").itens.some((i) => i.ate === "2026-12-31"));

// ============================================================ 12. função pura, sem tela
console.log("\n12 · funciona sem abrir a tela de Produção (funções puras)");
const prAntes = JSON.stringify(pr), pfAntes = JSON.stringify(pf), sitRef = JSON.stringify(situacaoDoReconhecimento(pr, pf)), resRef = JSON.stringify(resumoDoCiclo(pr, pf));
t("12a. calcular a situação não altera a Produção nem o Financeiro (entradas intactas) e repetir dá o mesmo resultado", JSON.stringify(pr) === prAntes && JSON.stringify(pf) === pfAntes && JSON.stringify(situacaoDoReconhecimento(J(pr), J(pf))) === sitRef);
const DataReal = globalThis.Date;
const comHoje = (isoHoje, f) => { globalThis.Date = class extends DataReal { constructor(...a) { if (a.length) super(...a); else super(isoHoje + "T15:00:00Z"); } static now() { return new DataReal(isoHoje + "T15:00:00Z").getTime(); } }; try { return f(); } finally { globalThis.Date = DataReal; } };
t("12b. o resultado não depende do dia em que roda (relógio em 05/12/2026, 21/12/2026, 22/12/2026 e 15/07/2031): mesmo ciclo, mesma situação", ["2026-12-05", "2026-12-21", "2026-12-22", "2031-07-15"].every((h) => comHoje(h, () => JSON.stringify(situacaoDoReconhecimento(pr, pf)) === sitRef && JSON.stringify(resumoDoCiclo(pr, pf)) === resRef && cicloCasaDaEntrega("2026-12-21").ciclo === "2026-12" && pagamentoDoCicloCasa("2027-02") === "2027-02-26")));
const semTela = ["producao-ciclo.js", "producao-obrigacao.js", "producao.js", "pf.js", "feriados.js"].map((f) => [f, fs.readFileSync(new URL("../src/apps/montagem/domain/" + f, import.meta.url), "utf8").split("\n").filter((l) => /^import /.test(l))]);
t("12c. a regra e o reconhecimento não importam tela nem React (só arquivos de domínio e biblioteca)", semTela.every(([, imps]) => imps.every((l) => !/\/pages\/|shared\/react|from "react"|components\//.test(l))), semTela.map(([f, i]) => f + ":" + i.filter((l) => /\/pages\/|shared\/react|from "react"|components\//.test(l)).length));
t("12d. sem ligação gravada (pessoa sem fornecedor) nada é inventado: a entrega fica em \"sem vínculo\" e nenhuma ação é criada", (() => { const p2 = J(pr); p2.pessoasCasa = p2.pessoasCasa.filter((p) => p.id !== "pc-teste-a"); const s = situacaoDoReconhecimento(p2, J(S0)); return s.semVinculo.some((e) => e.func === "Produtora Teste A") && s.acoes.every((a) => a.fornId !== F_A); })());

// ============================================================ 13. entrega do dia 21 gravada por navegador com a regra ANTIGA
console.log("\n13 · transição: entrega de 21/12 já gravada no ciclo errado (navegador ainda com o corte no dia 20) é sinalizada, nunca reescrita");
t("13a. com tudo gravado pela regra nova não existe divergência de competência", entregasForaDoCicloGravado(pf).length === 0);
const F_T = fornecedor("Produtora Teste T"); pr.pessoasCasa.push({ id: "pc-teste-t", nome: "Produtora Teste T", tipo: "rh", nomes: ["Produtora Teste T"], fornId: F_T });
lanca("2026-12-21", "Produtora Teste T", 100);
// o navegador antigo põe a entrega de 21/12 no ciclo de janeiro, com vencimento 29/01/2027 (era a regra do corte no dia 20)
// (o código novo recusa entrega com data de outro ciclo; o dado do navegador antigo é montado aqui gravando sem a data e pondo a data depois, direto no que ficou guardado)
roda({ op: "prod_casa_reconhecer", fornId: F_T, ciclo: "2027-01", venc: "2027-01-29", origens: [{ k: "casa|pc-teste-t|2026-12-21", dia: "", qtd: 100, valor: 30 }], pessoa: "Produtora Teste T", pessoaId: "pc-teste-t", data: "2026-12-21", por: "navegador antigo" });
pf = J(pf); pf.pedidos.filter((p) => p.fornId === F_T).forEach((p) => p.parcelas.forEach((z) => (z.orig || []).forEach((o) => { if (o.k === "casa|pc-teste-t|2026-12-21") o.dia = "2026-12-21"; })));
snap = JSON.stringify(pf);
const foraT = entregasForaDoCicloGravado(pf);
t("13b. a divergência aparece com o ciclo gravado (2027-01, vence 29/01/2027) e o ciclo da regra (2026-12, vence 29/12/2026)", foraT.length === 1 && foraT[0].fornId === F_T && foraT[0].dia === "2026-12-21" && foraT[0].cicloGravado === "2027-01" && foraT[0].cicloDaRegra === "2026-12" && foraT[0].vencGravado === "2027-01-29" && foraT[0].vencDaRegra === "2026-12-29" && foraT[0].valor === 30, foraT);
t("13c. o código novo NÃO grava de novo (a origem já existe: nada duplica) e NÃO reescreve o que está gravado: zero ações, estado idêntico, a obrigação continua onde foi gravada", situacaoDoReconhecimento(pr, pf).acoes.every((a) => a.fornId !== F_T) && reconhecer() === 0 && JSON.stringify(pf) === snap && obrig(F_T, "2027-01").aPagar === 30 && !obrig(F_T, "2026-12"));
t("13d. olhar a divergência não muda nada (função só de leitura) e a entrega seguinte, de 22/12, entra normalmente em janeiro", JSON.stringify(pf) === snap && (() => { lanca("2026-12-22", "Produtora Teste T", 100); return reconhecer() === 1 && obrig(F_T, "2027-01").aPagar === 60 && entregasForaDoCicloGravado(pf).length === 1; })());
t("13e. pedido lançado à mão e pedido antigo (sem ciclo gravado) nunca entram nessa lista", entregasForaDoCicloGravado({ pedidos: pf.pedidos.filter((p) => !p.prodCasa) }).length === 0 && entregasForaDoCicloGravado(null).length === 0 && entregasForaDoCicloGravado({}).length === 0);

// ============================================================ 14. complemento de quantidade da entrega gravada no ciclo antigo
console.log("\n14 · a entrega nunca fica dividida em dois vencimentos: o complemento entra no MESMO pedido da entrega; data de outro ciclo é recusada");
pr.lancamentos["2026-12-21"].find((l) => l.func === "Produtora Teste T").qtd = 150;
const totJanT = () => r2(pedidosDoCiclo(F_T, "2027-01").reduce((t0, p) => t0 + p.total, 0)), janAntes = totJanT(), n14 = reconhecer();
t("14a. a entrega de 21/12 gravada em janeiro sobe de 100 para 150 peças: os R$ 15,00 entram no pedido de janeiro (vence 29/01/2027) e dezembro continua sem pedido", n14 === 1 && pedidosDoCiclo(F_T, "2026-12").length === 0 && r2(totJanT() - janAntes) === 15 && pedidosDoCiclo(F_T, "2027-01").every((p) => p.parcelas.every((z) => z.venc === "2027-01-29")), { n14, dez: pedidosDoCiclo(F_T, "2026-12").length, dif: r2(totJanT() - janAntes) });
t("14b. repetir o reconhecimento não acrescenta nada", reconhecer() === 0 && r2(totJanT() - janAntes) === 15);
const r14 = pfReduz({ pf }, { op: "prod_casa_reconhecer", fornId: F_T, ciclo: "2027-01", venc: "2027-01-29", origens: [{ k: "casa|pc-teste-t|2026-12-20", dia: "2026-12-20", qtd: 10, valor: 3 }], pessoa: "Produtora Teste T", pessoaId: "pc-teste-t", data: "2026-12-21" });
t("14c. entrega nova com a data de outro ciclo (20/12 mandada como janeiro) é recusada com o motivo", !(r14.patch && r14.patch.pf) && /pertence ao ciclo 12\/2026/.test(r14.msg || ""), r14.msg);

console.log("\n" + ok + " ok, " + falha + " com falha");
process.exit(falha ? 1 : 0);
