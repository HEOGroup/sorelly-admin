export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// IMPORTAÇÃO DA PLANILHA DE ACERTOS (29/12/2026, Marcus): só existe na simulação da 3110. Lê e liga ou desliga o arquivo local (src/server/importacao-acertos.js). Nunca grava no banco.
//   GET → {lote, ativo, linhas} · POST {ativo:false} = desfazer o lote · POST {ativo:true} = refazer
import { corpo, erro, json, rota } from "@/server/http";
import { alternarLote, lerImportacao, ligado } from "@/server/importacao-acertos";
import { podeLancarManual } from "@/server/trava-manual";

const saida = (d) => json(d ? { lote: d.lote, ativo: d.ativo !== false, linhas: d.linhas } : { linhas: null });
export const GET = rota(async (req, { eu }) => (!podeLancarManual(eu) ? erro("Só o Agendamento, o Financeiro e a supervisão veem a importação.", 403) : saida(ligado() ? lerImportacao() : null)));
export const POST = rota(async (req, { eu }) => {
  if (!ligado()) return erro("A importação só existe na simulação.", 404);
  if (!podeLancarManual(eu)) return erro("Só o Agendamento, o Financeiro e a supervisão mexem na importação.", 403);
  const b = await corpo(req, 2000); return saida(alternarLote(b.ativo !== false, eu.nome || String(eu.id)));
});
