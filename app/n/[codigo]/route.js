export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Conferência de pagamentos do fornecedor (08/12/2026): sem sessão do fornecedor mostra o login. Ver src/server/negociacao-externa.js.
import { PAGINA_ERRO } from "@/server/acerto-link";
import { paginaFx } from "@/server/negociacao-externa";

const html = (corpo, status) => new Response(corpo, { status: status || 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer", "x-frame-options": "DENY" } });

export async function GET(req, { params }) {
  try {
    const p = await params, h = await paginaFx(String(p.codigo || ""), req.headers.get("cookie"));
    if (!h) return html(PAGINA_ERRO("Link não encontrado", "Este link não existe ou foi desativado. Peça um link novo ao Financeiro do Grupo Sorelly."), 404);
    if (h.expirado) return html(PAGINA_ERRO("Link expirado", h.expirado), 410);   // 72 horas (src/server/negociacao-externa.js)
    return html(h);
  } catch (x) {
    console.error(x);
    return html(PAGINA_ERRO("Não foi possível abrir agora", "Tente de novo em alguns minutos."), 500);
  }
}
