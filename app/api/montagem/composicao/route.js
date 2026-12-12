export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// Montar kit › Recomendação de composição: peças vendidas por tipo nos últimos até 4 acertos da revendedora (DevMaster, só leitura).
//   GET /api/montagem/composicao?cod=005273  →  { cod, lidoEm, meses, vendasLidas, vendas:{acertos, total, tipos, semLinha}, precos|null, comValores }
// Quem abre: setor Montagem e Diretoria (a mesma regra da Fila de montagem). PREÇO E VALOR só para a Diretoria e a supervisão: a montadora recebe só quantidades.
// A conta fica na tela, em domain/composicao-kit.js (a mesma função do teste scripts/testar-composicao-kit.mjs).
import { erro, json, rota } from "@/server/http";
import { veValoresMontagem, vendasPorTipo } from "@/server/composicao-kit";
import { podeTelaMontadora } from "@/server/permissoes";

export const GET = rota(async (req, { eu, url }) => {
  if (!podeTelaMontadora(eu)) return erro("Só o setor Montagem e a Diretoria abrem a Fila de montagem.", 403);
  const cod = String(url.searchParams.get("cod") || "").replace(/\D/g, "");
  if (!cod) return erro("Informe o código da revendedora.", 400);
  return json(await vendasPorTipo(cod, { comValores: veValoresMontagem(eu) }));
});
