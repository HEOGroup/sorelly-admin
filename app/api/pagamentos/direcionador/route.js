export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Direcionador do Direcionar (07/12/2026, Marcus): um funcionário por vez em cada acerto. Regras em src/server/direcionador.js.
// GET ?ids=a,b,c = quem está com cada acerto · POST {id, acao:"pegar"|"soltar"} = pega (ou renova) e solta a vez.
import { json, erro, rota, corpo } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { pegarTrava, soltarTrava, lerTravas } from "@/server/direcionador";

export const GET = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag") || eu.repCod) return erro("Você não tem acesso a este módulo.", 403);
  const ids = String(new URL(req.url).searchParams.get("ids") || "").split(",").map((x) => x.trim()).filter(Boolean);
  return json({ travas: await lerTravas(ids, eu) });
});
export const POST = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag") || eu.repCod) return erro("Você não tem acesso a este módulo.", 403);
  const b = await corpo(req, 4 * 1024);
  try {
    if (b.acao === "pegar") return json(await pegarTrava(String(b.id || ""), eu));
    if (b.acao === "soltar") return json(await soltarTrava(String(b.id || ""), eu));
    return erro("Ação inválida.", 400);
  } catch (e) {
    if (e && e.statusCode && e.statusCode < 500) return erro(e.message, e.statusCode);
    throw e;
  }
});
