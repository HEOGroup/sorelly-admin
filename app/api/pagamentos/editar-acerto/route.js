export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Editar acerto (Marcus, 08/12/2026). POST {lfId, linhas:[...], vez} = quem pode é conferido no servidor (lista individual em qualquer etapa; equipe do setor Financeiro só na Conferência e com a vez, 20/12/2026). Uma gravação para o acerto inteiro.
// GET = o que ESTA conta pode: {todas, conferencia}. A tela só usa para mostrar o botão; quem manda é o POST.
// Regras: src/server/edicao-acerto.js e domain/edicao-acerto.js. Nunca confirma, baixa ou abate.
import { json, erro, rota, corpo } from "@/server/http";
import { podeModulo, bloqueiaEscrita } from "@/server/permissoes";
import { editarAcerto } from "@/server/edicao-acerto";
import { permissaoEditarAcerto } from "@/apps/montagem/domain/permissao-editar-acerto";

export const GET = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag") || eu.repCod || bloqueiaEscrita(eu, "/api/pagamentos/editar-acerto")) return json({ todas: false, conferencia: false });   // conta só para visualizar não edita
  return json(permissaoEditarAcerto(eu));
});

export const POST = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag") || eu.repCod) return erro("Você não tem acesso a este módulo.", 403);
  const b = await corpo(req, 24 * 1024 * 1024);
  try { return json(await editarAcerto(eu, b)); }
  catch (e) { if (e && e.statusCode && e.statusCode < 500) return erro(e.message, e.statusCode); throw e; }
});
