export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Editar acerto (Marcus, 08/12/2026). POST {lfId, linhas:[...]} = só a conta do Marcus (conferida no servidor). Uma gravação para o acerto inteiro.
// Regras: src/server/edicao-acerto.js e domain/edicao-acerto.js. Nunca confirma, baixa ou abate.
import { json, erro, rota, corpo } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { editarAcerto } from "@/server/edicao-acerto";

export const POST = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag") || eu.repCod) return erro("Você não tem acesso a este módulo.", 403);
  const b = await corpo(req, 24 * 1024 * 1024);
  try { return json(await editarAcerto(eu, b)); }
  catch (e) { if (e && e.statusCode && e.statusCode < 500) return erro(e.message, e.statusCode); throw e; }
});
