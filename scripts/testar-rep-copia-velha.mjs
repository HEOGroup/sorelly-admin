// Teste (acerto 749, 12/12/2026): o envio da representante não grava por cima do que o Financeiro salvou no meio. Dados INVENTADOS; não acessa o banco.
import { createJiti } from "jiti";
import path from "node:path";
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { mudouDesdeALeitura } = await jiti.import("@/server/rep-pag");
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };
const lf = (conta) => ({ linhas: [{ pid: "p1", partes: [{ descricao: conta }] }] });
const lido = { lf_x: lf(""), dp_rp1: null };
t("nada mudou", !mudouDesdeALeitura(lido, { lf_x: lf("") }, ["lf_x", "dp_rp1"]));
t("Financeiro escolheu a conta no meio", mudouDesdeALeitura(lido, { lf_x: lf("Conta A") }, ["lf_x"]));
t("pedido criado no meio", mudouDesdeALeitura(lido, { lf_x: lf(""), dp_rp1: { status: "fila" } }, ["dp_rp1"]));
t("chave que não foi lida não conta", !mudouDesdeALeitura(lido, { dp_outro: {} }, ["dp_outro"]));
console.log("cópia velha da representante: " + ok + " OK, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
