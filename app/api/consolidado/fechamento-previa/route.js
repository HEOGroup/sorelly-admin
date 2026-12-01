export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// PRÉVIA DO FECHAMENTO DO MÊS (01/12/2026, Marcus). SÓ LEITURA (nenhum POST, PUT nem DELETE): cruza os acertos do mês com as condicionais da DevMaster pelo código oficial da cliente.
//   GET /api/consolidado/fechamento-previa?mes=2026-11 -> {totais:{total, finalizado, regularizavel, pendente, divergente}, porRep:[...], lista:[{id, rev, rep, data, estado, motivos}]}
// GET nunca grava. POST ?mes=AAAA-MM&confirmo=N regulariza (01/12/2026, autorizado pelo Marcus para os 98 de novembro): só os 'regularizáveis', só se N for igual ao número de hoje, só diretoria.
import { erro, json, rota } from "@/server/http";
import { previaFechamento, aplicarFechamento } from "@/server/conciliacao-devmaster";

export const GET = rota(async (req, { url }) => {
  const mes = String(url.searchParams.get("mes") || "");
  if (!/^\d{4}-\d{2}$/.test(mes)) return erro("Informe ?mes=AAAA-MM.", 400);
  return json(await previaFechamento(mes));
}, { diretoria: true });

export const POST = rota(async (req, { url }) => {
  const mes = String(url.searchParams.get("mes") || ""), confirmo = String(url.searchParams.get("confirmo") || "");
  if (!/^\d{4}-\d{2}$/.test(mes) || !/^\d{1,4}$/.test(confirmo)) return erro("Informe ?mes=AAAA-MM&confirmo=N.", 400);
  return json(await aplicarFechamento(mes, Number(confirmo)));
}, { diretoria: true });
