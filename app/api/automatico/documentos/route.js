export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;
// Sincroniza a BASE PRÓPRIA DOS DOCUMENTOS E VENDAS com a DevMaster (src/server/documentos-base.js, 05/12/2026). Só LÊ a DevMaster.
//   agendador da Vercel (vercel.json): rodada comum no expediente; ?completa=1 de madrugada (cabeçalhos dos últimos 90 dias + verificação dos itens); ?completa=1&total=1 aos domingos (todo o 2026).
//   O AGENDADOR NÃO FAZ NADA até a migração estar aplicada e a Diretoria ativar a cópia (scripts/ativar-documentos.mjs): a carga inicial é por script, nunca pelo agendador.
//   GET ?situacao=1 -> última sincronização, totais e o que falta (sem sincronizar)
// Quem pode chamar: o agendador (Authorization: Bearer CRON_SECRET) ou a Diretoria logada.
import { erro, json, rota, usuarioDe } from "@/server/http";
import { sincronizarDocumentos, situacaoDocumentos } from "@/server/documentos-base";

const executar = rota(async (req) => {
  const h = req.headers.get("authorization") || "", segredo = process.env.CRON_SECRET || "";
  const ehCron = !!segredo && h === "Bearer " + segredo;
  const eu = ehCron ? null : await usuarioDe(req);
  if (!ehCron && !eu) return erro("Entre no sistema para continuar.", 401);
  if (!ehCron && eu.perfil !== "ADMIN") return erro("Só a Diretoria pode rodar a sincronização.", 403);
  const u = new URL(req.url);
  if (u.searchParams.get("situacao") === "1") return json(await situacaoDocumentos());
  const completa = u.searchParams.get("completa") === "1", totalAno = completa && u.searchParams.get("total") === "1";
  return json(await sincronizarDocumentos({ completa, totalAno, agendador: ehCron, orcamentoMs: completa ? 250000 : 50000 }));
}, { publica: true });

export const GET = executar;
export const POST = executar;
