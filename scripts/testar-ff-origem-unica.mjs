// O MESMO PIX DO DIRECIONAR NÃO ENTRA DUAS VEZES NO FINANCEIRO FAMILIAR (direção, 07/12/2026, auditoria financeira; caso real de R$ 677,80 confirmado por duas telas).
// Dados INVENTADOS, tudo em memória: nada de banco real, nada de rede, nada de .env. Uso: node scripts/testar-ff-origem-unica.mjs   (saída 1 = falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { gravarComCliente } = await jiti.import("@/server/estado-modulo");
const { protegerAbatimentoUnico, ORIGEM_FF } = await jiti.import("@/server/identidade-acerto");
let ok = 0, falhou = 0;
const t = (n, c, x) => { if (c) { ok++; console.log("  ok      " + n); } else { falhou++; console.log("  FALHOU  " + n + (x !== undefined ? " -> " + JSON.stringify(x) : "")); } };
const copia = (v) => JSON.parse(JSON.stringify(v));
const calado = async (fn) => { const w = console.warn; console.warn = () => {}; try { return await fn(); } finally { console.warn = w; } };
function banco(ini) {
  const b = { mod: copia(ini), versao: {} }; Object.keys(b.mod).forEach((m) => { b.versao[m] = 1; });
  b.cliente = () => ({ async query(sql, p) { const q = String(sql).replace(/\s+/g, " ").trim().toLowerCase();
    if (q === "begin" || q === "commit" || q === "rollback" || q.startsWith("insert into sorelly.estado_modulo (") || q.startsWith("insert into sorelly.estado_modulo_log")) return { rows: [] };
    if (q.startsWith("select (select coalesce(jsonb_object_agg")) { const parte = {}; p[1].forEach((k) => { if (k in b.mod[p[0]]) parte[k] = copia(b.mod[p[0]][k]); }); return { rows: [{ parte, versao: b.versao[p[0]] }] }; }
    if (q.startsWith("update sorelly.estado_modulo set conteudo")) { Object.assign(b.mod[p[0]], JSON.parse(p[1])); b.versao[p[0]]++; return { rows: [{ versao: b.versao[p[0]] }] }; }
    throw new Error("consulta não prevista no teste: " + q.slice(0, 90)); } });
  b.gravar = (modulo, chegou, saida) => calado(() => gravarComCliente(b.cliente(), modulo, copia(chegou), "chaves", "teste", undefined, saida || {}));
  return b;
}
const px = (id, origem, valor) => ({ id, personaId: "p1", data: "2026-12-07", valor: valor || 677.8, origem: "Cliente Ficticia", forma: "PIX", origemDirecionar: origem });

console.log("\n1. Pix do Direcionar na Família (ff.pix)");
{
  const b = banco({ ff: { pix: [px("pxA", "rp1#0"), { id: "pxM", personaId: "p1", data: "2026-12-01", valor: 50, origem: "lançado à mão" }], repasses: [] } });
  const sd = {}; await b.gravar("ff", { pix: [px("pxB", "rp1#0")] }, sd);
  t("segunda tela confirma o mesmo pedido: o Pix repetido não entra", b.mod.ff.pix.filter((x) => x.origemDirecionar === "rp1#0").length === 1 && b.mod.ff.pix.some((x) => x.id === "pxA") && !b.mod.ff.pix.some((x) => x.id === "pxB"), b.mod.ff.pix.map((x) => x.id));
  t("a tela recebe de volta a lista que ficou valendo", !!(sd.devolver && Array.isArray(sd.devolver.pix)) && !sd.devolver.pix.some((x) => x.id === "pxB"));
  t("o Pix lançado à mão continua", b.mod.ff.pix.some((x) => x.id === "pxM"));
  await b.gravar("ff", { pix: [px("pxC", "rp2#0", 100)] });
  t("Pix de outro pedido entra normalmente", b.mod.ff.pix.some((x) => x.id === "pxC") && b.mod.ff.pix.length === 3, b.mod.ff.pix.map((x) => x.id));
  await b.gravar("ff", { pix: [px("pxD", "rp3#0", 80), px("pxE", "rp3#0", 80)] });
  t("dois Pix novos com a mesma origem na mesma gravação: entra um só", b.mod.ff.pix.filter((x) => x.origemDirecionar === "rp3#0").length === 1);
  await b.gravar("ff", { pix: [{ id: "pxN1", personaId: "p1", valor: 10, origem: "à mão" }, { id: "pxN2", personaId: "p1", valor: 10, origem: "à mão" }] });
  t("lançamentos à mão (sem origem do Direcionar) nunca são barrados", b.mod.ff.pix.some((x) => x.id === "pxN1") && b.mod.ff.pix.some((x) => x.id === "pxN2"));
}
console.log("\n2. Repasse a prestador da família (ff.repasses)");
{
  const b = banco({ ff: { pix: [], repasses: [{ id: "rpA", prestId: "h1", valor: 312.8, origemDirecionar: "rp9#0" }] } });
  await b.gravar("ff", { repasses: [{ id: "rpB", prestId: "h1", valor: 312.8, origemDirecionar: "rp9#0" }] });
  t("repasse repetido do mesmo pedido não entra", b.mod.ff.repasses.length === 1 && b.mod.ff.repasses[0].id === "rpA", b.mod.ff.repasses.map((x) => x.id));
}
console.log("\n3. Reabrir e confirmar de novo");
{
  const g = { pix: [px("pxA", "rp1#0")] }, n = { pix: [px("pxZ", "rp1#0")] };   // a tela tirou o antigo (reabriu) e lançou o novo
  const rec = protegerAbatimentoUnico(g, n, ORIGEM_FF);
  t("o antigo saiu da lista e o novo entra (reabrir continua valendo)", rec.length === 0 && n.pix.length === 1 && n.pix[0].id === "pxZ");
  const pf = { lancamentos: [{ id: 1, origemPix: "rp1#0" }] }, pfN = { lancamentos: [{ id: 1, origemPix: "rp1#0" }, { id: 2, origemPix: "rp1#0" }] };
  t("Negociações (pf) continua com a mesma trava de antes", protegerAbatimentoUnico(pf, pfN).length === 1 && pfN.lancamentos.length === 1);
}
console.log("\n" + (falhou ? `PIX ÚNICO NA FAMÍLIA FALHOU ${falhou}/${ok + falhou}` : `PIX ÚNICO NA FAMÍLIA OK ${ok}/${ok}`));
process.exit(falhou ? 1 : 0);
