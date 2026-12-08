export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Conferência de pagamentos do fornecedor (08/12/2026): login (acao "entrar") e resposta de UM pagamento (Confirmar ou marcar divergência), só com a sessão do fornecedor.
// Grava só a resposta (módulo pfx); nada muda em valores, contas nem confirmações internas. Ver src/server/negociacao-externa.js.
import { erro, json, rota, corpo } from "@/server/http";
import { entrar, limiteFx, responder } from "@/server/negociacao-externa";

export const POST = rota(async (req, { params }) => {
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim(), codigo = String(params.codigo || ""), b = await corpo(req, 8 * 1024);
  if (b.acao === "entrar") {
    if (!limiteFx(ip + "|entrar", 10)) return erro("Muitas tentativas. Tente de novo mais tarde.", 429);
    const ck = await entrar(codigo, b, (req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "")) === "https");
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json", "set-cookie": ck, "cache-control": "no-store" } });
  }
  if (!limiteFx(ip + "|" + codigo)) return erro("Muitos envios por aqui. Tente de novo mais tarde.", 429);
  await responder(codigo, b, req.headers.get("cookie"));
  return json({ ok: true }, 201);
}, { publica: true });
