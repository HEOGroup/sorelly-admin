export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// REABRIR O ACERTO (05/12/2026, Marcus): a representante reabre o PRÓPRIO acerto enquanto a empresa não conferiu. Regras e limites em src/server/rep-reabrir.js.
//   POST /api/representante/acerto-reabrir {kitId} -> {ok, id} · 4xx {erro} com o motivo em português (já conferido, tem pagamento, não é dela...)
import { corpo, erro, json, rota } from "@/server/http";
import { reabrirAcertoDaRep } from "@/server/rep-reabrir";

export const POST = rota(async (req, { eu }) => {
  const b = await corpo(req, 8 * 1024);
  const r = await reabrirAcertoDaRep(b.kitId, eu);
  if (!r.ok) return erro(r.erro, r.status || 409);
  return json({ ok: true, id: r.id });
});
