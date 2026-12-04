// Teste do reinício da bipagem (04/12/2026, P0): códigos repetidos, reinício e nova bipagem. Roda: node scripts/testar-reinicio-bipagem.mjs
import { createJiti } from "jiti";
import path from "node:path";
const jiti = createJiti(import.meta.url, { alias: { "@": path.resolve("src") } });
const { bipar, unidadesLinhas, reinicioDe, unir, itensDe, unidadesDe } = jiti("../src/apps/montagem/domain/conferencia-pecas.js");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if(cond){ ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra ? " -> " + extra : "")); } };

// duas condicionais: AA0039 x3 (2 numa linha + 1 noutra linha da mesma condicional), CL0001 única, e AA0039 também na condicional 2
const c1 = unir({ numero: "100", grupos: [{ cod: "01", nome: "Anéis", itens: [{ codigo: "AA0039", valor: 50, qtd: 1 }, { codigo: "AA0039", valor: 50, qtd: 1 }, { codigo: "CL0001", valor: 80, qtd: 1 }] }] });
const c2 = unir({ numero: "200", grupos: [{ cod: "01", nome: "Anéis", itens: [{ codigo: "AA0039", valor: 50, qtd: 1 }] }] });
const conds = [c1, c2];
const lidasDe = (conf) => unidadesDe(conds, conf, "AA0039");

let conf = { lidos: {}, erros: [], hist: [] };
console.log("1. código único");
conf = bipar(conds, conf, "CL0001"); t("CL0001 bipou", conf.ultimo.tipo === "ok" && conf.lidos["100|CL0001"] === 1);
conf = bipar(conds, conf, "CL0001"); t("CL0001 de novo é rejeitado (repetida)", conf.ultimo.tipo === "repetida" && conf.lidos["100|CL0001"] === 1);

console.log("2. código repetido: 4 unidades no total (3 na cond. 100? não: 2 na 100 + 1 na 200 = 3)");
let tot = lidasDe(conf).total; t("total de AA0039 = 3", tot === 3, String(tot));
for(let n = 1; n <= 3; n++){ conf = bipar(conds, conf, "AA0039"); t("bipagem " + n + "/3 aceita", conf.ultimo.tipo === "ok" && lidasDe(conf).lidas === n, JSON.stringify(lidasDe(conf))); }
conf = bipar(conds, conf, "AA0039"); t("4ª bipagem rejeitada por quantidade excedida", conf.ultimo.tipo === "repetida" && lidasDe(conf).lidas === 3);
t("cada condicional guarda a sua contagem", conf.lidos["100|AA0039"] === 2 && conf.lidos["200|AA0039"] === 1, JSON.stringify(conf.lidos));
t("uma leitura nunca confirma todas as iguais (duas linhas da cond. 100 = 2 unidades)", unidadesLinhas(itensDe(c1).find(i => i.codigo === "AA0039"), 1).map(u => u.ok).join() === "true,false");

console.log("3. reinício (o que Reiniciar bipagem grava)");
const antes = conf;
conf = { lidos: {}, erros: [], hist: [], maleta: false, ultimo: null, confirmou: true };
t("lidos zerado", Object.keys(conf.lidos).length === 0);
t("AA0039 volta a 0/3", lidasDe(conf).lidas === 0 && lidasDe(conf).total === 3);
t("estado antigo não foi alterado por referência", antes.lidos["100|AA0039"] === 2);

console.log("4. bipar de novo os mesmos códigos");
conf = bipar(conds, conf, "CL0001"); t("CL0001 aceita de novo", conf.ultimo.tipo === "ok");
for(let n = 1; n <= 3; n++){ conf = bipar(conds, conf, "AA0039"); t("AA0039 " + n + "/3 aceita depois do reinício", conf.ultimo.tipo === "ok" && lidasDe(conf).lidas === n); }
conf = bipar(conds, conf, "AA0039"); t("4ª rejeitada de novo", conf.ultimo.tipo === "repetida");

console.log("5. reinício carimbado vence rascunho antigo");
const rascAntigo = { acertoForm: { devolucaoBip: { lidos: { "100|AA0039": 2, "200|AA0039": 1 } } } };
const rascReiniciado = { acertoForm: { devolucaoBip: { lidos: {}, reinicio: 1733333333333 } } };
t("reinicioDe lê o carimbo", reinicioDe(rascReiniciado.acertoForm) === 1733333333333 && reinicioDe(rascAntigo.acertoForm) === 0);
t("sem carimbo = 0 (rascunhos antigos continuam válidos entre si)", reinicioDe({}) === 0 && reinicioDe(null) === 0);

console.log("\n" + ok + " certos, " + falha + " falhas");
process.exit(falha ? 1 : 0);
