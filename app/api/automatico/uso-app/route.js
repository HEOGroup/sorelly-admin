export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;
// Pós-vendas › Contatos: lê do app (só GET) as preferências e o uso de cada conta uma vez por dia, de madrugada (vercel.json, 30/11/2026).
// Antes só a abertura da tela (só a Diretoria abre) disparava a leitura. No teste de 30/11/2026 a tela mostrou por cerca de 1 minuto números de dias atrás.
// Quem pode chamar: o agendador da Vercel (Authorization: Bearer CRON_SECRET) ou a Diretoria. As duas leituras não rodam em dobro na mesma instância.
import { erro, json, rota, usuarioDe } from "@/server/http";
import { sincronizarUso } from "@/server/pos-vendas";
import { sincronizarPreferencias } from "@/server/preferencias-app";

const executar = rota(async (req) => {
  const h = req.headers.get("authorization") || "", segredo = process.env.CRON_SECRET || "";
  const ehCron = !!segredo && h === "Bearer " + segredo;
  const eu = ehCron ? null : await usuarioDe(req);
  if (!ehCron && !eu) return erro("Entre no sistema para continuar.", 401);
  if (!ehCron && eu.perfil !== "ADMIN") return erro("Só a Diretoria pode fazer isso.", 403);
  const inicio = Date.now();
  await sincronizarPreferencias();   // primeiro a lista de contas do app (o uso lê as contas dela)
  await sincronizarUso();
  return json({ ok: true, ms: Date.now() - inicio });
}, { publica: true });

export const GET = executar;
