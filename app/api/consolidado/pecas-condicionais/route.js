export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// PEÇAS DAS CONDICIONAIS DO ACERTO, para o Consolidado (30/11/2026, Marcus: peças vendidas de cada acerto). SÓ LEITURA, API 2 (tabela dmafj): nada é gravado.
//   GET /api/consolidado/pecas-condicionais?conds=095400,095573  ->  {conds:{"095400":[{codigo, desc, valor, qtd}]}, vazias:["..."]}
// Diferente de /api/representante/condicionais, aqui NÃO filtra por condicional aberta: o acerto já fechou e a condicional pode estar baixada (a lista de peças continua na DevMaster).
// O mesmo código em duas linhas da mesma condicional soma a quantidade (a DevMaster grava uma linha por peça). A leitura e o cache ficam em src/server/pecas-condicionais.js (23/12/2026).
// Conta de representante não passa: o rota() só libera as rotas de ROTAS_REP.
import { erro, json, rota } from "@/server/http";
import { lerPecasCondicionais } from "@/server/pecas-condicionais";

export const GET = rota(async (req, { url }) => {
  const nums = [...new Set(String(url.searchParams.get("conds") || "").split(",").map((x) => x.trim()).filter((x) => /^\d{1,10}$/.test(x)))];
  if (!nums.length) return erro("Informe ?conds=número,número (só números).", 400);
  if (nums.length > 40) return erro("No máximo 40 condicionais por chamada.", 400);
  const conds = await lerPecasCondicionais(nums, url.searchParams.get("fresh") === "1");
  return json({ conds, vazias: nums.filter((n) => !conds[n].length) });
});
