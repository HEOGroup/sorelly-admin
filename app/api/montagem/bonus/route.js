export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Relatório do bônus por produtividade da montagem: GET /api/montagem/bonus?de=AAAA-MM-DD&ate=AAAA-MM-DD&quem=
import { erro, json, rota } from "@/server/http";
import { podeMontagem, relatorioBonus } from "@/server/montagem-kit";
import { veValoresMontagem } from "@/server/valores-montagem";

export const GET = rota(async (req, { eu, url }) => {
  if (!podeMontagem(eu)) return erro("Só o setor Montagem e a Diretoria abrem o bônus da montagem.", 403);
  if (!veValoresMontagem(eu)) return erro("O bônus é dinheiro: só a supervisão da montagem e a Diretoria abrem.", 403);   // 04/12/2026
  const q = url.searchParams;
  return json(await relatorioBonus({ de: q.get("de"), ate: q.get("ate"), quem: q.get("quem") || "" }));
});
