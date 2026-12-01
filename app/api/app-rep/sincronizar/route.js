export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// Sincronização com o app da representante (kits novos, respostas, aviso de kit pronto), só com APP_REP_SINCRONIZAR=1.
// No site publicado (Vercel) quem chama a cada minuto é o agendador da Vercel (vercel.json, Authorization: Bearer CRON_SECRET). 12/11/2026.
// No servidor local (sem agendador) quem dispara é a tela dos Kits novos (?rodar=1). O relógio do instrumentation.js saiu em 30/11/2026 (nunca era ligado).
//   GET  /api/app-rep/sincronizar -> agendador: roda uma rodada; pessoa logada: {ligada, ultima}
//   POST /api/app-rep/sincronizar -> Diretoria pede uma rodada agora: {enviados, retirados, respostas, avisos, erros}
// 30/11/2026: a hora da última rodada vem de rodadaGuardada() (linha do sorelly.cache_servidor, gravada a cada rodada; o knkommo só muda quando o resumo muda).
import { erro, json, rota, usuarioDe } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { podeGravar } from "@/server/app-rep/cliente-app";
import { rodadaGuardada, sincronizarApp, ultimaSincronizacao } from "@/server/app-rep/sincronizar";

const ehCron = (req) => {
  const segredo = process.env.CRON_SECRET || "";
  return !!segredo && (req.headers.get("authorization") || "") === "Bearer " + segredo;
};

export const GET = rota(async (req, { url }) => {
  if (ehCron(req)) return json(await sincronizarApp());
  const eu = await usuarioDe(req);
  if (!eu) return erro("Entre no sistema para continuar.", 401);
  // Sem agendador na Vercel (sem CRON_SECRET), quem dispara é a tela dos Kits novos: a cada minuto pede ?rodar=1 e o servidor só roda se a última rodada (guardada no banco) tem mais de 50 s. 26/11/2026.
  // Com o agendador (CRON_SECRET), a tela não roda nada: só lê a situação. 30/11/2026
  let guardada = await rodadaGuardada(), rodou = null;
  if (url.searchParams.get("rodar") === "1" && !process.env.CRON_SECRET && podeModulo(eu, "kndados") && (!guardada || !guardada.em || Date.now() - Date.parse(guardada.em) > 50000)) {
    rodou = await sincronizarApp();
    guardada = (await rodadaGuardada()) || guardada;
  }
  // agendador: o cron da Vercel só roda os robôs com CRON_SECRET configurado. Sem ele, a tela dos Kits novos usa o disparo de reserva (lib/sync-servidor.js), 30/11/2026
  return json({ agendador: !!process.env.CRON_SECRET, ligada: podeGravar(), ultima: rodou || ultimaSincronizacao(), guardada });
}, { publica: true });

export const POST = rota(async () => json(await sincronizarApp()), { diretoria: true });
