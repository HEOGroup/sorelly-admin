export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// MEDIÇÃO DA BIPAGEM (03/12/2026, Leonardo: "7 de 11 disseram que está lenta. Antes de contratar SDK, preciso medir: tempo até ler cada peça,
// quantas tentativas, quantas vezes terminou digitado, modelo do aparelho"). O celular manda os eventos em lote (src/apps/montagem/lib/metricas-bip.js).
//   POST /api/representante/bipagem  {sessao, motivo, aparelho:{ua, modelo, tela, dpr, nucleos, memoriaGB}, itens:[{em, tipo, onde, origem, ms, quadros, msQuadro, fmt, kitId, rev, ...}]}
// Cada lote vira UMA linha em sorelly.estado_item, módulo "bipm" (sem tabela nova; nenhuma tela sincroniza esse módulo), chave b_<quem>_<sessão>_<hora>.
// A representante sai do login (repCod), nunca do corpo. Só números e textos curtos: nada da imagem da câmera.
// Consulta de exemplo (tempo por peça e % digitado por representante e aparelho):
//   select valor->>'repCod' rep, valor->'aparelho'->>'modelo' modelo, i->>'origem' origem, count(*), percentile_cont(0.5) within group (order by (i->>'ms')::int) ms_mediano
//   from sorelly.estado_item, jsonb_array_elements(valor->'itens') i where modulo = 'bipm' and i->>'tipo' = 'leitura' group by 1, 2, 3;
import { corpo, erro, json, rota } from "@/server/http";
import { gravarItens } from "@/server/estado-itens";

const txt = (v, n) => (v == null ? null : String(v).slice(0, n));
const num = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);
const ID = (v) => String(v || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 24);

export const POST = rota(async (req, { eu }) => {
  const b = await corpo(req, 64 * 1024);
  const itens = Array.isArray(b && b.itens) ? b.itens.slice(0, 200) : [];
  if (!itens.length) return json({ ok: true, gravados: 0 });
  const quem = eu.repCod ? String(eu.repCod) : "eq" + ID(eu.id || eu.nome || "x");
  const sessao = ID(b.sessao) || "s";
  const a = (b && typeof b.aparelho === "object" && b.aparelho) || {};
  const aparelho = { ua: txt(a.ua, 300), modelo: txt(a.modelo, 60), versao: txt(a.versao, 30), plataforma: txt(a.plataforma, 30), tela: txt(a.tela, 20), dpr: num(a.dpr), nucleos: num(a.nucleos), memoriaGB: num(a.memoriaGB) };
  const limpos = itens.filter((x) => x && typeof x === "object").map((x) => ({
    em: num(x.em), tipo: txt(x.tipo, 20), onde: txt(x.onde, 20), origem: txt(x.origem, 20), ms: num(x.ms), quadros: num(x.quadros), msQuadro: num(x.msQuadro), fmt: txt(x.fmt, 20),
    escala: num(x.escala), motor: txt(x.motor, 30), imagem: txt(x.imagem, 20), qps: num(x.qps), lente: txt(x.lente, 20), nomeLente: txt(x.nomeLente, 60), zoom: num(x.zoom), erro: txt(x.erro, 60),
    modo: txt(x.modo, 10), msNativo: num(x.msNativo), msCopia: num(x.msCopia), msZxing: num(x.msZxing),   // 16/12/2026: tempo de cada motor e da cópia da imagem (modo leve do Android)
    kitId: txt(x.kitId, 40), rev: txt(x.rev, 80),
  }));
  if (!limpos.length) return erro("Lote vazio.", 400);
  const chave = "b_" + quem + "_" + sessao + "_" + Date.now().toString(36);
  await gravarItens("bipm", { [chave]: { repCod: eu.repCod || null, quem: eu.repCod ? null : txt(eu.nome, 60), sessao, motivo: txt(b.motivo, 20), aparelho, itens: limpos, em: new Date().toISOString() } }, "app", "bipagem:" + quem);
  return json({ ok: true, gravados: limpos.length });
});
