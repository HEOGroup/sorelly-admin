export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Comprovante de um pagamento do link externo da negociação (08/12/2026): só abre com a sessão do fornecedor e se o Pix for da negociação do link. Ver src/server/negociacao-externa.js.
import { comprovanteFx } from "@/server/negociacao-externa";

export async function GET(req, { params }) {
  try {
    const p = await params, a = await comprovanteFx(String(p.codigo || ""), String(p.id || ""), req.headers.get("cookie"));
    if (!a) return new Response("Comprovante não encontrado.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    return new Response(a.dados, { headers: { "content-type": a.mime, "content-disposition": "inline; filename=\"" + encodeURIComponent(a.nome) + "\"", "cache-control": "private, max-age=300", "x-robots-tag": "noindex, nofollow", "x-content-type-options": "nosniff" } });
  } catch (x) {
    return new Response("Não foi possível abrir o comprovante agora.", { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
}
