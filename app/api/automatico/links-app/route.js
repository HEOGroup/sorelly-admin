export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// Pedidos de link feitos no app da revendedora entram em Link de pagamento › Solicitações e, desde 21/12/2026, o link, o pagamento e o cancelamento feitos aqui voltam ao app (ver src/server/links-app.js). Idempotente.
// Quem pode chamar: o agendador da Vercel (Authorization: Bearer CRON_SECRET) ou quem abre o Link de pagamento. ?ensaio=1 mostra o plano sem gravar.
import { erro, json, rota, usuarioDe } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { sincronizarLinksApp } from "@/server/links-app";

const executar = rota(async (req) => {
  const h = req.headers.get("authorization") || "", segredo = process.env.CRON_SECRET || "";
  const ehCron = !!segredo && h === "Bearer " + segredo;
  const eu = ehCron ? null : await usuarioDe(req);
  if (!ehCron && !eu) return erro("Entre no sistema para continuar.", 401);
  if (!ehCron && !podeModulo(eu, "lp")) return erro("Você não tem acesso aos links de pagamento.", 403);
  const ensaio = new URL(req.url).searchParams.get("ensaio") === "1";
  return json(await sincronizarLinksApp({ ensaio }));
}, { publica: true });

export const GET = executar;
export const POST = executar;
