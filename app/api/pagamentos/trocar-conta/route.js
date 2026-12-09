// POST /api/pagamentos/trocar-conta (Financeiro, 09/12/2026): troca a conta de um pagamento Pix de representante ainda NÃO confirmado
// (Consolidado › Ficha do atendimento › Pagamentos). Corpo: {lfId, pid, j, destinoId, conta}. Regras e registro: src/server/edicao-acerto.js › trocarContaPagamento.
import { json, erro, rota, corpo } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { trocarContaPagamento } from "@/server/edicao-acerto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag") || eu.repCod) return erro("Sem permissão para trocar a conta deste pagamento.", 403);
  const b = await corpo(req, 64 * 1024);
  try { return json(await trocarContaPagamento(eu, b)); }
  catch (e) { if (e && e.statusCode && e.statusCode < 500) return erro(e.message, e.statusCode); throw e; }
});
