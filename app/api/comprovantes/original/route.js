export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// COMPROVANTE ORIGINAL (07/12/2026, Marcus, caso Fabiana): o arquivo que a representante anexou ficou só no rascunho dela (rascunho_rep) e nunca foi guardado
// como comprovante. GET /api/comprovantes/original?kit=U…&pid=… devolve o arquivo para VER, mesmo marcado como incorreto. Só leitura; Financeiro e Diretoria.
import { consulta } from "@/server/db";
import { erro, json, rota } from "@/server/http";
import { podeModulo } from "@/server/permissoes";

export const GET = rota(async (req, { url, eu }) => {
  if (!podeModulo(eu, "pf")) return erro("Só o Financeiro e a Diretoria veem comprovantes.", 403);
  const kit = String(url.searchParams.get("kit") || ""), pid = String(url.searchParams.get("pid") || "");
  if (!/^U\d{6,20}$/.test(kit) || !/^[A-Za-z0-9_-]{1,64}$/.test(pid)) return erro("Pedido inválido.", 400);
  const r = await consulta("select p->'anexo' a from sorelly.rascunho_rep, jsonb_array_elements(coalesce(dados->'acertoForm'->'pagamentos', '[]'::jsonb)) p where kit_id = $1 and p->>'pid' = $2 limit 1", [kit, pid]);
  const a = r.rows[0] && r.rows[0].a;
  if (!a || !/^data:(image\/|application\/pdf)/.test(String(a.dados || ""))) return erro("O arquivo não está no rascunho da representante.", 404);
  return json({ nome: String(a.nome || "comprovante"), url: a.dados });
});
