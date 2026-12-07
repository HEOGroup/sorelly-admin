export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Pix direto para representante MEI (Marcus, 05/12/2026). GET = relatório por representante beneficiária (só leitura). POST {pid, repId, motivo} = troca a conta do Pix (só a conta do Marcus, conferida no servidor).
import { json, erro, rota, corpo } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { relatorioRep, trocarContaRep } from "@/server/rep-mei";

const tratar = (e) => { if (e && e.statusCode && e.statusCode < 500) return erro(e.message, e.statusCode); throw e; };
export const GET = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag") || eu.repCod) return erro("Você não tem acesso a este módulo.", 403);
  try { return json(await relatorioRep(eu)); } catch (e) { return tratar(e); }
});
export const POST = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag") || eu.repCod) return erro("Você não tem acesso a este módulo.", 403);
  const b = await corpo(req, 16 * 1024);
  try { return json(await trocarContaRep(eu, b)); } catch (e) { return tratar(e); }
});
