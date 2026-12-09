export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Avaliações ao vivo (09/12/2026): perguntas e avaliações das revendedoras lidas do banco do admin antigo (só leitura), src/server/avaliacoes-antigo.js.
//   GET /api/avaliacoes/estado?atualizar=1
// Quem abre o módulo av (setores rh e cadastro, e a Diretoria). Sem ADMIN_ANTIGO_DATABASE_URL devolve {ligado:false} e a tela segue como antes.
import { erro, json, rota } from "@/server/http";
import { estadoAvaliacoes, podeAvaliacoes } from "@/server/avaliacoes-antigo";

export const GET = rota(async (req, { eu, url }) => {
  if (!podeAvaliacoes(eu)) return erro("Seu acesso não abre as Avaliações.", 403);
  return json(await estadoAvaliacoes({ atualizar: url.searchParams.get("atualizar") === "1" }));
});
