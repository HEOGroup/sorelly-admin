export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Devolve a mídia de uma mensagem do SorellyChat. Só abre para quem é membro de uma conversa que tem uma mensagem com esta chave.
//   GET /api/chat/midia/md_...   resposta: { url: "data:..." }  (404 enquanto o envio ainda não terminou: a tela tenta de novo)
// 30/11/2026: a mídia de uma chave nunca muda: a resposta 200 fica no cache do navegador (privado, 1 ano). O 404 não vai para o cache.
// A busca pela chave usa a MESMA expressão do índice (dados->'midia'->>'key'); a conversa sai pela chave primária e membros @> array[cid].
import { erro, rota } from "@/server/http";
import { consulta } from "@/server/db";
import { exigirContato } from "@/server/chat";
import { chaveMidiaValida, garantirTabelaMidia } from "@/server/chat-midia";

export const GET = rota(async (req, { eu, params }) => {
  const cid = exigirContato(eu), key = params.key;
  if (!chaveMidiaValida(key)) return erro("Mídia inválida.", 400);
  await garantirTabelaMidia();
  const pode = await consulta(
    `select 1 from sorelly.chat_msg m join sorelly.chat_conv c on c.id = m.conv
      where m.dados->'midia'->>'key' = $1 and c.membros @> array[$2::text] limit 1`, [key, cid]);
  if (!pode.rowCount) return erro("Mídia não encontrada.", 404);
  const r = await consulta("select url from sorelly.chat_midia where id = $1", [key]);
  if (!r.rowCount) return erro("Mídia ainda não chegou.", 404);
  return Response.json({ url: r.rows[0].url }, {
    headers: { "Cache-Control": "private, max-age=31536000, immutable", Vary: "Authorization" },
  });
});
