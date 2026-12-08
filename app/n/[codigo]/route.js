export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Link externo da negociação do fornecedor (08/12/2026): página PÚBLICA. Ver src/server/negociacao-externa.js.
import { PAGINA_ERRO } from "@/server/acerto-link";
import { paginaFx } from "@/server/negociacao-externa";

const html = (corpo, status) => new Response(corpo, { status: status || 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer", "x-frame-options": "DENY" } });

export async function GET(req, { params }) {
  try {
    const p = await params, h = await paginaFx(String(p.codigo || ""));
    if (!h) return html(PAGINA_ERRO("Link não encontrado", "Este link não existe ou foi desativado. Peça um link novo ao Financeiro do Grupo Sorelly."), 404);
    return html(h);
  } catch (x) {
    console.error(x);
    return html(PAGINA_ERRO("Não foi possível abrir agora", "Tente de novo em alguns minutos."), 500);
  }
}
