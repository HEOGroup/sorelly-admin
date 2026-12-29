export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// COMISSÕES NA DEVMASTER (29/12/2026, Marcus): GET ?data=2027-01-01[&novo=1] → {data, em, titulos, grupos, clientes}. Só leitura (src/server/comissoes-devmaster.js). Conta de representante não entra.
import { erro, json, rota } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { comissoesDaDevmaster } from "@/server/comissoes-devmaster";

export const GET = rota(async (req, { eu, url }) => {
  if (eu.repCod || !podeModulo(eu, "comis")) return erro("Só o Financeiro e a supervisão veem as comissões.", 403);
  const data = url.searchParams.get("data") || ""; if (!/^20\d{2}-\d{2}-\d{2}$/.test(data)) return erro("Data inválida.", 400);
  return json(await comissoesDaDevmaster(data, url.searchParams.get("novo") === "1"));
});
