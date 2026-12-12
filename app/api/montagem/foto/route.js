export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Montar kit › ordem de separação: foto de UMA peça na DevMaster (miniatura das mais vendidas). GET /api/montagem/foto?cod=SP0615  →  { url: "data:image/jpeg;base64,..." } ou { url: null }
// Só leitura. Quem abre: setor Montagem e Diretoria. A foto fica guardada no servidor por um tempo (fotoDaPeca).
import { erro, json, rota } from "@/server/http";
import { fotoDaPeca } from "@/server/separar-pecas";
import { podeTelaMontadora } from "@/server/permissoes";

export const GET = rota(async (req, { eu, url }) => {
  if (!podeTelaMontadora(eu)) return erro("Só o setor Montagem e a Diretoria abrem a Fila de montagem.", 403);
  const f = await fotoDaPeca(url.searchParams.get("cod"));
  return json({ url: f ? f.url : null });
});
