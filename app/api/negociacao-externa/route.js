export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Link externo da negociação, lado do Admin (08/12/2026): lista links e respostas, cria e desativa link. Só Diretoria e Financeiro.
import { erro, json, rota, corpo } from "@/server/http";
import { criarLink, listarFx, podeFx, revogarLink } from "@/server/negociacao-externa";

export const GET = rota(async (req, { eu }) => {
  if (!podeFx(eu)) return erro("Só a Diretoria e o Financeiro veem os links dos fornecedores.", 403);
  return json(await listarFx());
});
export const POST = rota(async (req, { eu }) => {
  if (!podeFx(eu)) return erro("Só a Diretoria e o Financeiro criam links dos fornecedores.", 403);
  const b = await corpo(req, 4 * 1024);
  if (b.acao === "criar") return json(await criarLink(eu, b.chave));
  if (b.acao === "revogar") { await revogarLink(eu, b.codigo); return json({ ok: true }); }
  return erro("Ação inválida.", 400);
});
