export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Comprovantes pela direção (Marcus, 07/12/2026). POST {lfId, i, j, acao:"adicionar"|"substituir"|"remover"|"revisado", alvo, comp:{nome,url}, motivo}
// = só a conta do Marcus (conferida no servidor). Regras: src/server/comprovantes-direcao.js e domain/comprovantes-direcao.js.
import { json, erro, rota, corpo } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { alterarComprovante } from "@/server/comprovantes-direcao";

export const POST = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag") || eu.repCod) return erro("Você não tem acesso a este módulo.", 403);
  const b = await corpo(req, 4 * 1024 * 1024);
  try {
    return json(await alterarComprovante(eu, b));
  } catch (e) {
    if (e && e.statusCode && e.statusCode < 500) return erro(e.message, e.statusCode);
    throw e;
  }
});
