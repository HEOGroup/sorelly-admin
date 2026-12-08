export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Resposta do fornecedor no link externo da negociação (08/12/2026): PÚBLICA, só com o código. Confirma o recebimento ou informa divergência de UM pagamento.
// Grava só a resposta (módulo pfx); nada muda em valores nem confirmações internas. Ver src/server/negociacao-externa.js.
import { erro, json, rota, corpo } from "@/server/http";
import { limiteFx, responder } from "@/server/negociacao-externa";

export const POST = rota(async (req, { params }) => {
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim(), codigo = String(params.codigo || "");
  if (!limiteFx(ip + "|" + codigo)) return erro("Muitos envios por aqui. Tente de novo mais tarde.", 429);
  await responder(codigo, await corpo(req, 8 * 1024));
  return json({ ok: true }, 201);
}, { publica: true });
