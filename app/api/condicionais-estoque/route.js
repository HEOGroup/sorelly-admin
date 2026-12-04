export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Setor "Condicionais e estoque" (04/12/2026, Marcus). Lê só a base própria (sincronizada com a DevMaster a cada 2 min); nunca chama a DevMaster.
//   GET ?v=condicionais          -> todas as condicionais abertas (interno e representantes), com cliente, vendedor, origem e tipo
//   GET ?v=pecas&cond=095104     -> peças de uma condicional
//   GET ?v=estoque               -> estoque por produto em todos os almoxarifados + o que está fora em condicional
// Quem abre: toda conta de funcionário (Marcus, 04/12/2026: "todos os setores"). Conta de representante não chega aqui (rota() recusa: não está em ROTAS_REP).
import { erro, json, rota } from "@/server/http";
import { estoqueGeral, listaCondicionais, pecasDaCondicional } from "@/server/condicionais-estoque";

export const GET = rota(async (req, { url }) => {
  const v = url.searchParams.get("v");
  if (v === "condicionais") return json(await listaCondicionais());
  if (v === "pecas") {
    const cond = String(url.searchParams.get("cond") || "").trim();
    if (!/^[A-Za-z0-9]{1,12}$/.test(cond)) return erro("Informe ?cond= com o número da condicional.", 400);
    return json(await pecasDaCondicional(cond));
  }
  if (v === "estoque") return json(await estoqueGeral());
  return erro("Informe ?v=condicionais, ?v=pecas ou ?v=estoque.", 400);
});
