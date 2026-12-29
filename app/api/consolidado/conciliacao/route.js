export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;
// CONCILIAÇÃO ADMIN x DEVMASTER (22/12/2026, Marcus). SÓ LEITURA. GET /api/consolidado/conciliacao[?desde=2026-10-23][&forcar=1][&previa=1]
//   -> {geradoEm, desde, totais, porAcerto:{<id>:{ret:{estado,data,por,pecas}, prox:{estado,numero,pecas,valor,motivos,candidatas}}}, cache?, aviso?}
//   previa=1 -> prévia da regularização histórica: {auto:[...], revisar:[...], jaOk}. Nada é gravado em lugar nenhum.
import { json, rota } from "@/server/http";
import { conciliarRetornos, lerRodadas, previaRegularizacao } from "@/server/conciliacao-retornos";

export const GET = rota(async (req, { url }) => {
  const desde = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("desde") || "") ? url.searchParams.get("desde") : undefined;
  const d = await conciliarRetornos({ desde, forcar: url.searchParams.get("forcar") === "1" });
  if (url.searchParams.get("previa") === "1") return json(Object.assign({ geradoEm: d.geradoEm, desde: d.desde, totais: d.totais }, previaRegularizacao(d)));
  const porAcerto = {};
  Object.entries(d.porAcerto).forEach(([id, x]) => { porAcerto[id] = { ret: x.ret, prox: x.prox, fat: x.fat, valorProx: x.valorProx, condOrig: x.condOrig }; });
  const rod = await lerRodadas();
  return json({ geradoEm: d.geradoEm, desde: d.desde, totais: d.totais, porAcerto, cache: !!d.cache, aviso: d.aviso || "", rodadas: { ultima: rod.ultima, ultimaOk: rod.ultimaOk, lista: (rod.lista || []).slice(0, 12) } });
});
