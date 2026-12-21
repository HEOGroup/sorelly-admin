// TESTE: o conserto "brinde sem conta entra na fila" (reducer, case "FIN_FILA") não cria um SEGUNDO pedido para a linha que já tem pedido (20/12/2026, rodada DIRECIONAR, pedido H 5.2, defeito F2).
// Caso real (só o desenho): o pedido do brinde foi direcionado e, segundos depois, a tela do Atendimento criou outro pedido ("PB...") para a mesma linha, porque só contava pedido "na fila".
// Roda o reducer DE VERDADE (state/reducer.js). Dado FICTÍCIO. Não toca em banco nem em servidor.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-fin-fila-linha-coberta.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.env.BASE || process.cwd();
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  ok    " + nome); } else { falha++; console.log("  FALHA " + nome + (extra === undefined ? "" : "  → " + JSON.stringify(extra).slice(0, 500))); } };
const copia = (x) => JSON.parse(JSON.stringify(x));

// lançamento do atendimento interno: dinheiro (0), Pix com conta (1), diferença do brinde SEM conta (2)
const lf = (x) => Object.assign({ id: "LFX1", internoId: "X1", nome: "Cliente Teste", por: "Atendente Teste", resumo: { vendido: 238, aPagar: 238 }, linhas: [
  { tipo: "pagamento", forma: "dinheiro", valor: 30, partes: [{ ok: true, valor: 30, descricao: "DINHEIRO" }] },
  { tipo: "pagamento", forma: "pix", valor: 200, partes: [{ ok: false, valor: 200, descricao: "Conta Um", comprovante: null }] },
  { tipo: "brinde", forma: "", valor: 8, partes: [{ ok: false, valor: 8, descricao: "", comprovante: null }] }] }, x);
const ped = (id, linhas, status, x) => Object.assign({ id, origem: "interno", internoId: "X1", status, linhas, forma: "pix", valor: linhas.indexOf(2) >= 0 ? 8 : 200, partes: [{ forma: "pix", valor: linhas.indexOf(2) >= 0 ? 8 : 200, brinde: linhas.indexOf(2) >= 0 }], divisoes: status === "direcionado" ? [{ destinoId: "a", valor: 8 }] : [], pagos: [] }, x);
const estado = (pedidos, l) => ({ dp: { pix: pedidos, kits: [], regras: [] }, lancFin: [l || lf()], internos: [], cp: { destinos: [] }, acertosConsignado: [] });
const rodar = (s0) => { const s1 = reducer(copia(s0), { type: "FIN_FILA", internoId: "X1" }); return { s1, pedidos: (s1.dp && s1.dp.pix) || [], pb: ((s1.dp && s1.dp.pix) || []).find((x) => x.id === "PBX1") }; };
const donosDaLinha = (pedidos, i) => pedidos.filter((x) => x.internoId === "X1" && x.status !== "cancelado" && !x._apagado && (x.linhas || []).indexOf(i) >= 0).map((x) => x.id);

console.log("1) A linha que já tem pedido não ganha outro");
{
  const r = rodar(estado([ped("PIX1", [1], "direcionado"), ped("PIX1~2", [2], "direcionado")]));
  t("pedido do brinde já DIRECIONADO: nenhum pedido novo para a mesma linha", !r.pb && donosDaLinha(r.pedidos, 2).join() === "PIX1~2", r.pedidos.map((x) => x.id + ":" + x.status));
  const r2 = rodar(estado([ped("PIX1", [1, 2], "direcionado", { valor: 208 })]));
  t("um pedido direcionado que cobre o Pix e o brinde: nenhum pedido novo", !r2.pb && r2.pedidos.length === 1, r2.pedidos.map((x) => x.id));
  const r3 = rodar(estado([ped("PIX1~2", [2], "fila")]));
  t("[regressão] pedido do brinde ainda NA FILA: nenhum pedido novo (já era assim)", !r3.pb && r3.pedidos.length === 1, r3.pedidos.map((x) => x.id));
}
console.log("2) A linha sem pedido continua entrando na fila (conserto de 12/11/2026)");
{
  const r = rodar(estado([]));
  t("[regressão] sem pedido nenhum: o brinde sem conta entra na fila (pedido à parte)", !!r.pb && r.pb.status === "fila" && (r.pb.linhas || []).join() === "2", r.pedidos);
  const r2 = rodar(estado([ped("PIX1", [1], "direcionado")]));
  t("pedido direcionado de OUTRA linha: o brinde sem conta entra na fila", !!r2.pb && (r2.pb.linhas || []).join() === "2" && donosDaLinha(r2.pedidos, 2).join() === "PBX1", r2.pedidos.map((x) => x.id + ":" + (x.linhas || []).join("+")));
  const r3 = rodar(estado([ped("PIX1~2", [2], "cancelado")]));
  t("pedido do brinde CANCELADO não conta: o brinde volta a entrar na fila", !!r3.pb && r3.pb.status === "fila", r3.pedidos.map((x) => x.id + ":" + x.status));
  const r4 = rodar(estado([ped("PIX1~2", [2], "direcionado", { _apagado: true })]));
  t("pedido do brinde apagado não conta: o brinde volta a entrar na fila", !!r4.pb && r4.pb.status === "fila", r4.pedidos.map((x) => x.id + ":" + x.status));
  const r5 = rodar(r.s1);
  t("chamar de novo não cria outro pedido (um só para a linha)", donosDaLinha(r5.pedidos, 2).length === 1 && r5.pedidos.length === r.pedidos.length, r5.pedidos.map((x) => x.id));
}
console.log("3) O que não entra");
{
  t("lançamento conferido: nada muda", !rodar(estado([], lf({ conferido: true }))).pb);
  t("lançamento cancelado: nada muda", !rodar(estado([], lf({ cancelado: { ts: 1 } }))).pb);
  const comConta = lf(); comConta.linhas[2].partes[0].descricao = "Conta Um";
  t("brinde que já tem conta: nada muda", !rodar(estado([], comConta)).pb);
  const isento = lf(); isento.linhas[2].isento = true;
  t("brinde isento: nada muda", !rodar(estado([], isento)).pb);
  const outro = estado([Object.assign(ped("PIY1~2", [2], "direcionado"), { internoId: "Y1" })]);
  t("pedido de OUTRO atendimento na mesma posição não conta", !!rodar(outro).pb);
}
console.log("\nFIN_FILA · linha coberta: " + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
