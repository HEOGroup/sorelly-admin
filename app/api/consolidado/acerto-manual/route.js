export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// JANELA LANÇAR ACERTO (29/12/2026, Marcus): busca de revendedoras e condicionais e conferência com a DevMaster. SÓ LEITURA: a gravação continua em PUT /api/estado/aci.
//   GET ?q=amanda&enc=0|1&rep=AS                          → {itens:[{cod, nome, n, tipo, st, emissao, fech, rep, repNome}], mais, aviso}
//   GET ?cod=007274&atendimento=2026-12-04                → {cliente, lista, reps, notas}
//   GET ?conferir={codRev, rev, repCod, tipo, atendimento, conds, novas, valor}  → {bloqueios, divergencias, avisos}
import { erro, json, rota } from "@/server/http";
import { buscarRevendedoras, conferirNaDevmaster, dadosDaRevendedora } from "@/server/acerto-condicionais";
import { podeLancarManual } from "@/server/trava-manual";

export const GET = rota(async (req, { eu, url }) => {
  if (!podeLancarManual(eu)) return erro("Só o Agendamento, o Financeiro e a supervisão lançam acerto manual.", 403);
  const p = url.searchParams;
  if (p.get("conferir")) { let f; try { f = JSON.parse(p.get("conferir")); } catch { return erro("Pedido inválido.", 400); } return json(await conferirNaDevmaster(f && typeof f === "object" ? f : {})); }
  if (p.get("cod")) { const d = await dadosDaRevendedora(p.get("cod"), p.get("atendimento") || ""); return d.cliente ? json(d) : erro("Revendedora não encontrada na DevMaster.", 404); }
  return json(await buscarRevendedoras({ q: p.get("q") || "", encerradas: p.get("enc") === "1", rep: p.get("rep") || "" }));
});
