// TESTE (30/12/2026): "Completar com a DevMaster" e nome editável no cartão de Kits novos (cartão da Kommo com nome curto).
// Dados INVENTADOS, em memória. Uso: node scripts/testar-kit-novo-completar-dm.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/kits-novos/state/reducer");
let ok = 0, bad = 0; const t = (n, c) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n); } };

const cartao = { id: "LK1", nome: "Maria Souza", st: "liberado", lib: "2026-12-20", rep: "", tel: "41999990000", end: "", bai: "Centro", cid: "Curitiba", kId: 1, hist: [] };
const outro = { id: "LK2", nome: "Joana Lima", st: "cadastrada", tel: "41988887777", hist: [] };
const s0 = { dados: [cartao, outro], cfg: {}, usuario: "", dialogo: { tipo: "nova" } };
const ficha = { nome: "Ana Maria de Souza Lima", dmCod: "012345", tel: "(41) 97777-6666", end: "Rua A, 10", bai: "Boqueirão", cid: "São José dos Pinhais" };

const s1 = reducer(s0, { type: "COMPLETAR_DM", id: "LK1", dados: ficha }), c1 = s1.dados.find((c) => c.id === "LK1");
t("nome completo da DevMaster", c1.nome === "Ana Maria de Souza Lima");
t("ganha o código da DevMaster", c1.dm && c1.dm.cod === "012345");
t("etapa, representante e datas não mudam", c1.st === "liberado" && c1.lib === "2026-12-20" && c1.rep === "" && c1.kId === 1);
t("telefone e bairro que já existiam ficam", c1.tel === "41999990000" && c1.bai === "Centro" && c1.cid === "Curitiba");
t("endereço vazio é preenchido", c1.end === "Rua A, 10");
t("histórico registra o nome antigo e o novo", /Maria Souza.*Ana Maria de Souza Lima/.test(c1.hist[c1.hist.length - 1].txt));
t("fecha o diálogo", s1.dialogo === null);
t("outro cartão não muda", s1.dados.find((c) => c.id === "LK2") === outro);
t("sem código não faz nada", reducer(s0, { type: "COMPLETAR_DM", id: "LK1", dados: { nome: "X Y" } }) === s0);
t("cartão inexistente não faz nada", reducer(s0, { type: "COMPLETAR_DM", id: "NAO", dados: ficha }) === s0);

const s2 = reducer(s0, { type: "SALVAR", id: "LK1", campos: { nome: "Maria Aparecida Souza" } }), c2 = s2.dados.find((c) => c.id === "LK1");
t("nome editado no detalhe é salvo e entra no histórico", c2.nome === "Maria Aparecida Souza" && /nome/.test(c2.hist[c2.hist.length - 1].txt));

console.log("\n" + ok + " ok, " + bad + " falha(s)");
process.exit(bad ? 1 : 0);
