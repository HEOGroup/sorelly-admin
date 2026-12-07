// TESTE DO CENÁRIO M · HOMOLOGAÇÃO COMPLETA DA KARINE TESTE (07/12/2026). Só memória: nada vai ao banco, ao Financeiro nem à DevMaster.
// Confere que o cenário tem venda acima de R$ 5.000,00, 100 peças do próximo mês, brinde BB usando o saldo Normal com excedente, dívida anterior separada e garantia.
// Uso: node scripts/testar-cenario-homologacao.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"?exemplo=1&cen=M", origin:"http://localhost", href:"http://localhost/inicio?exemplo=1&cen=M" }, history:{ replaceState(){} } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { derivarAcerto, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const X = await jiti.import("@/apps/montagem/mobile/exemplo-cenarios");

let ok = 0, erro = 0; const falhas = [];
const confere = (nome, cond, info) => { if (cond) ok++; else { erro++; falhas.push(nome + (info != null ? " (" + info + ")" : "")); } };
const cz = X.montarCz("M"), V = C.novaVersaoRegras({ id: "rv20261027", vigenciaDesde: "2026-10-27" }), HOJE = "2026-12-08";
const conta = (pagamentos) => derivarAcerto({ versaoBase: V, modalidade: "padrao", especial: null, vez: cz.multas.cobraveis, autoPecas: true, condicionais: [], dividaAnterior: cz.dividaAnterior, dataAcerto: HOJE, dividaSoExplicita: true,
  form: Object.assign({}, FORM_ACERTO_VAZIO, { vendaBruta: cz.venda, garantia: cz.garantia, garantiaConf: true, trocas: cz.trocas, atrasoDias: cz.multas.atrasoDias, brindes: cz.brindes, devolucaoBip: cz.devolucao, materiaisValor: cz.devolucao.resumo.materiais, pagamentos }) });
const d0 = conta([]);
const pagDiv = cz.pagDivida.map((v) => ({ forma: "dinheiro", valor: v, divida: v, data: HOJE }));
const d = conta([{ forma: "dinheiro", valor: d0.totalAPagar, divida: 0, data: HOJE }].concat(pagDiv));
console.log({ venda: cz.venda, liquida: d.previaAcerto.vendaLiquida, libN: d.libN, libS: d.libS, lancN: d.confBrinde.lancadoNormal, lancS: d.confBrinde.lancadoSelect, excedente: d.excedenteBrinde, total: d.totalAPagar, divida: d.dividaAnterior, abate: d.abateDivida, restante: d.restanteBruto, pecas: d.pecasProx && d.pecasProx.liberadas });

confere("cenário M existe", X.CENARIOS.M && cz.id === "M");
confere("venda líquida acima de R$ 5.000,00", d.previaAcerto.vendaLiquida > 5000, d.previaAcerto.vendaLiquida);
confere("100 peças do próximo mês", d.pecasProx && d.pecasProx.liberadas === 100, d.pecasProx && d.pecasProx.liberadas);
confere("remarcação reduz o brinde", d.previaAcerto.descontoRemarcacao.brindePct > 0);
confere("atraso reduz o brinde", d.previaAcerto.atrasoBrindePct > 0, d.previaAcerto.atrasoBrindePct);
confere("brindes AN e NO nos dois cartões", ["normal", "bb"].every((k) => ["antiga", "nova"].every((o) => cz.brindes.some((b) => b.cat === k && b.origem === o))));
confere("BB passa do crédito BB", d.confBrinde.lancadoSelect > d.libS);
confere("excedente cobrado", d.excedenteBrinde > 0.009, d.excedenteBrinde);
confere("excedente = Normal + BB do motor", Math.abs(d.excedenteBrinde - (d.excedenteNormal + d.excedenteSelect)) < 0.01);
confere("dívida anterior baixa só com o pagamento dela (R$ 120,00)", Math.abs(d.abateDivida - 120) < 0.01, d.abateDivida);
confere("acerto fecha em zero e faltam R$ 60,00 da dívida", Math.abs(d.restanteAcertoBruto) < 0.01 && Math.abs(d.restanteBruto - 60) < 0.01, d.restanteBruto);
confere("dívida fora do total do acerto", Math.abs(d.totalAPagar - d0.totalAPagar) < 0.01);
confere("materiais e bolsinhas cobrados", cz.devolucao.resumo.materiais > 0, cz.devolucao.resumo.materiais);
confere("trocas e garantia no cenário", cz.trocas.length === 3 && cz.garantia === 100 && cz.garantiaConf);
confere("cenário G continua o mesmo (vendidas)", X.montarCz("G").vendidas === X.montarCz("A").vendidas);

console.log("\n" + ok + " ok · " + erro + " com erro");
if (erro) { falhas.forEach((f) => console.log("  ✗ " + f)); process.exit(1); }
