export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;
// Sincroniza a BASE PRÓPRIA DAS CONDICIONAIS com a DevMaster (src/server/condicionais-base.js, 04/12/2026).
//   agendador da Vercel: a cada 2 minutos das 07h às 20h, de segunda a sábado; ?completa=1 de madrugada (confere as peças de todas as abertas)
//   GET ?situacao=1 -> última sincronização, abertas, pendentes e peças na cópia (sem sincronizar)
// Quem pode chamar: o agendador (Authorization: Bearer CRON_SECRET) ou a Diretoria logada.
import { erro, json, rota, usuarioDe } from "@/server/http";
import { sincronizarCondicionais, situacaoSincronizacao } from "@/server/condicionais-base";

const executar = rota(async (req) => {
  const h = req.headers.get("authorization") || "", segredo = process.env.CRON_SECRET || "";
  const ehCron = !!segredo && h === "Bearer " + segredo;
  const eu = ehCron ? null : await usuarioDe(req);
  if (!ehCron && !eu) return erro("Entre no sistema para continuar.", 401);
  if (!ehCron && eu.perfil !== "ADMIN") return erro("Só a Diretoria pode rodar a sincronização.", 403);
  const u = new URL(req.url);
  if (u.searchParams.get("situacao") === "1") return json(await situacaoSincronizacao());
  const completa = u.searchParams.get("completa") === "1";
  return json(await sincronizarCondicionais({ completa, orcamentoMs: completa ? 250000 : 50000 }));
}, { publica: true });

export const GET = executar;
export const POST = executar;
