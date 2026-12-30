// TESTE (29/12/2026): pagamento excluído e lançado de novo depois do lançamento finalizado, e anexo que ficou na origem (domain/anexo-rep-lancamento.js).
// Dados INVENTADOS. Não abre banco nem servidor.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-anexo-relancado.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { levarAnexosAoLancamento, relancarLinhasDaOrigem, comprovanteDoAnexo } = await jiti.import("@/apps/montagem/domain/anexo-rep-lancamento");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  ok    " + nome); } else { falha++; console.log("  FALHA " + nome + (extra === undefined ? "" : "  → " + JSON.stringify(extra))); } };
const copia = (v) => JSON.parse(JSON.stringify(v));
const arq = (n) => ({ nome: n + ".jpg", url: "/api/arquivo/ar_" + n + ".jpg" });
const anexo = (n) => ({ nome: n + ".jpg", tipo: "image/jpeg", dados: "/api/arquivo/ar_" + n + ".jpg" });
const parte = (o) => Object.assign({ descricao: "", valor: 100, comprovante: null, ok: false }, o);
const linha = (pid, partes, o) => Object.assign({ tipo: "pagamento", forma: "pix", valor: 100, isento: false, pid, parcelas: 1, partes }, o);
const lf = (linhas) => ({ id: "LFR_PK1", origem: "rep", pedidoRep: "K1", nome: "Cliente Ficticia", por: "Rep Teste", finalizado: true, linhas });
const dp = (pid, o) => Object.assign({ id: "r" + pid, pid, origem: "rep", kitId: "K1", forma: "pix", valor: 100, status: "fila" }, o);
const leva = (l, pags, dps) => { const r = relancarLinhasDaOrigem(l, pags, { de: "acerto", dps, ts: 1 }); const x = levarAnexosAoLancamento(r.lf, pags, { de: "acerto", dps, ts: 1, por: "Rep Teste" }); return { r, x }; };

console.log("1. excluiu e lançou de novo: a linha morta sai e o código novo entra com o arquivo");
{
  const l0 = lf([linha("p1", [parte()]), linha("p9", [parte({ ok: true, descricao: "Conta A", comprovante: arq("z9") })])]);
  const dps = { p1: dp("p1", { status: "cancelado" }), p2: dp("p2"), p9: dp("p9", { status: "direcionado" }) };
  const pags = [{ pid: "p2", valor: 100, anexo: anexo("n2") }, { pid: "p9", valor: 100 }];
  const antes = copia(l0), { r, x } = leva(l0, pags, dps);
  t("entrada não muda", JSON.stringify(l0) === JSON.stringify(antes));
  t("relançado registrado", r.feitos.length === 1 && r.feitos[0].pid === "p2" && r.feitos[0].saiu[0] === "p1", r.feitos);
  t("linha morta saiu", !x.lf.linhas.some((l) => l.pid === "p1"));
  t("linha confirmada ficou igual", JSON.stringify(x.lf.linhas.find((l) => l.pid === "p9")) === JSON.stringify(antes.linhas[1]));
  const n = x.lf.linhas.find((l) => l.pid === "p2");
  t("linha nova com valor do pedido e arquivo da origem", n && n.valor === 100 && n.partes[0].comprovante.url === "/api/arquivo/ar_n2.jpg" && n.partes[0].ok === false, n);
  t("pedido Pix com arquivo vai para Conferência", x.dps.p2 && x.dps.p2.status === "direcionado" && x.dps.p2.comprovante.nome === "n2.jpg");
  const de2 = leva(x.lf, pags, Object.assign({}, dps, x.dps));
  t("reprocessar não duplica", de2.r.feitos.length === 0 && de2.x.feitos.length === 0 && de2.x.lf.linhas.length === 2);
}
console.log("2. linha com dinheiro nunca sai");
{
  const l0 = lf([linha("p1", [parte({ comprovante: arq("a1") })]), linha("p3", [parte({ ok: true })])]);
  const dps = { p1: dp("p1", { status: "cancelado" }), p3: dp("p3", { status: "cancelado" }), p2: dp("p2") };
  const { r } = leva(l0, [{ pid: "p2", valor: 100, anexo: anexo("n2") }], dps);
  t("linha com arquivo e linha confirmada ficam; sem linha morta nada entra", r.lf === l0 && r.feitos.length === 0, r.feitos);
  const l2 = Object.assign(lf([linha("p1", [parte()]), linha("p3", [parte({ ok: true })])]), { conferido: true });
  t("lançamento conferido não é reaberto", relancarLinhasDaOrigem(l2, [{ pid: "p2", valor: 100 }], { de: "acerto", dps }).lf === l2);
  const l3 = lf([linha("p3", [parte({ ok: true })])]);
  t("pedido ativo sem linha em lançamento todo confirmado não cria linha", relancarLinhasDaOrigem(l3, [{ pid: "p2", valor: 100 }], { de: "acerto", dps }).lf === l3);
}
console.log("3. sem pedido ativo, rascunho, ou código retirado pela direção: nada entra");
{
  const l0 = lf([linha("p1", [parte()])]);
  t("pedido cancelado não cria linha", relancarLinhasDaOrigem(l0, [{ pid: "p2", valor: 100 }], { de: "acerto", dps: { p2: dp("p2", { status: "cancelado" }) } }).lf === l0);
  t("sem pedido não cria linha", relancarLinhasDaOrigem(l0, [{ pid: "p2", valor: 100 }], { de: "acerto", dps: {} }).lf === l0);
  t("rascunho não cria linha", relancarLinhasDaOrigem(l0, [{ pid: "p2", valor: 100 }], { de: "rascunho", dps: { p2: dp("p2") } }).lf === l0);
  const l1 = Object.assign({}, l0, { edAcerto: { retirados: { p2: 1 } } });
  t("retirado pela direção não volta", relancarLinhasDaOrigem(l1, [{ pid: "p2", valor: 100 }], { de: "acerto", dps: { p2: dp("p2") } }).lf === l1);
}
console.log("4. arquivo só na origem, pagamento dividido, nome sem arquivo, mesmo documento de novo");
{
  const l0 = lf([linha("p1", [parte({ valor: 60, descricao: "Conta A" }), parte({ valor: 40, descricao: "Conta B" })])]);
  const x = levarAnexosAoLancamento(l0, [{ pid: "p1", anexo: anexo("n1") }], { de: "acerto", dps: { p1: dp("p1", { status: "direcionado" }) }, ts: 1 });
  t("dividido: as duas partes recebem; valor, conta e confirmação ficam", x.feitos[0].partes === 2 && x.lf.linhas[0].partes.every((q, j) => q.comprovante.nome === "n1.jpg" && !q.ok && q.valor === l0.linhas[0].partes[j].valor && q.descricao === l0.linhas[0].partes[j].descricao));
  t("nome sem arquivo não é comprovante", comprovanteDoAnexo({ nome: "so-nome.jpg" }) === null && levarAnexosAoLancamento(l0, [{ pid: "p1", anexo: { nome: "so-nome.jpg" } }], { de: "acerto" }).lf === l0);
  t("mesmo documento de novo não muda nada", levarAnexosAoLancamento(x.lf, [{ pid: "p1", anexo: anexo("n1") }], { de: "acerto", ts: 2 }).lf === x.lf);
  t("código diferente nunca recebe (não vincula por valor)", levarAnexosAoLancamento(l0, [{ pid: "p7", valor: 100, anexo: anexo("n7") }], { de: "acerto" }).lf === l0);
}
console.log("\n" + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
