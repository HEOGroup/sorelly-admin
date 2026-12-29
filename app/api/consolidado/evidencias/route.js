export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// PROVAS DE UM ACERTO NA DEVMASTER (22/12/2026). SÓ LEITURA. GET /api/consolidado/evidencias?id=<acerto>
//   -> {venda:{numero, situacao, itens:[{codigo,qtd,tes}]}|null, ret:[{codigo,qtd}], fat:{estado, venda, data, doc, valor, por}, retPor, retEm}
// A ficha usa para marcar sozinha as peças comprovadas (domain/fluxo-acerto.js, checklistPecas). Nada é gravado.
import { erro, json, rota } from "@/server/http";
import { evidenciasDoAcerto } from "@/server/conciliacao-retornos";

export const GET = rota(async (req, { url }) => {
  const id = String(url.searchParams.get("id") || "");
  if (!/^[A-Za-z0-9_-]{3,60}$/.test(id)) return erro("Informe o acerto.", 400);
  const x = await evidenciasDoAcerto(id);
  return x ? json(x) : erro("Acerto não encontrado.", 404);
});
