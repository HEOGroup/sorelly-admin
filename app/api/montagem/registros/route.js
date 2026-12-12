export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Registros de montagem (quem montou, valor do kit, início e término). Sem edição nem exclusão, como no admin antigo.
//   GET  /api/montagem/registros?resellerId=&page=&pageSize=
//   POST /api/montagem/registros  {resellerId, resellerNome, staffNome, iniciadoEm, concluidoEm, valorKit, usouPreferencias}
import { corpo, erro, json, rota } from "@/server/http";
import { criarRegistro, listarRegistros, podeMontagem } from "@/server/montagem-kit";
import { registrosSemValor, veValoresMontagem } from "@/server/valores-montagem";
import { podeTelaMontadora } from "@/server/permissoes";

export const GET = rota(async (req, { eu, url }) => {
  if (!podeMontagem(eu)) return erro("Só o setor Montagem e a Diretoria abrem os registros de montagem.", 403);
  const q = url.searchParams, rid = q.get("resellerId");
  const r = await listarRegistros({ resellerId: rid ? Number(rid) : null, page: Number(q.get("page")) || 1, pageSize: Number(q.get("pageSize")) || 20 });
  return json(veValoresMontagem(eu) ? r : { ...r, data: registrosSemValor(r.data) });   // 04/12/2026: valor do kit é dinheiro; quem não vê recebe 0
});

export const POST = rota(async (req, { eu }) => {
  if (!podeTelaMontadora(eu)) return erro("Só o setor Montagem e a Diretoria registram montagem.", 403);
  const b = await corpo(req);
  if (!veValoresMontagem(eu)) b.valorKit = 0;   // 04/12/2026: montadora e bipadora não definem valor do kit; a supervisão define depois (PATCH do registro)
  return json(await criarRegistro(b, eu), 201);
});
