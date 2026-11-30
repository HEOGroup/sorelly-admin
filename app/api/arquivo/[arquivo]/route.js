export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Arquivo de um módulo (30/11/2026, src/server/arquivos-modulo.js): GET /api/arquivo/ar_<hash>.<ext> devolve o arquivo (imagem ou PDF).
// Precisa de login: token no cabeçalho Authorization OU o cookie de sessão (httpOnly, só para /api/arquivo), que o login e /api/auth/eu gravam.
// Assim <img src>, <a href> e window.open funcionam direto. O id é o hash do conteúdo: o arquivo nunca muda, então o navegador guarda por 1 ano.
import { usuarioDe } from "@/server/http";
import { bytesDoArquivo, idDoLink, tokenDoCookie } from "@/server/arquivos-modulo";

export async function GET(req, ctx) {
  try {
    const p = ctx && ctx.params ? await ctx.params : {};
    const caminho = "/api/arquivo/" + String((p && p.arquivo) || "");
    if (!idDoLink(caminho)) return new Response("Não encontrado.", { status: 404 });
    let eu = await usuarioDe(req);
    if (!eu) { const t = tokenDoCookie(req); if (t) eu = await usuarioDe(new Request(req.url, { headers: { authorization: "Bearer " + t } })); }
    if (!eu) return new Response("Entre no sistema para ver este arquivo.", { status: 401 });
    const a = await bytesDoArquivo(caminho);
    if (!a) return new Response("Não encontrado.", { status: 404 });
    return new Response(a.bytes, { status: 200, headers: {
      "content-type": a.mime,
      "cache-control": "private, max-age=31536000, immutable",
      "content-disposition": "inline; filename=\"" + caminho.split("/").pop() + "\"",
    } });
  } catch (e) {
    if (e && e.statusCode === 503) return new Response("Indisponível agora.", { status: 503 });
    console.error("[arquivo]", e && e.message);
    return new Response("Indisponível agora.", { status: 503 });
  }
}
