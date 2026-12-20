export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;
// Robô de conferência de comprovantes (ver src/server/robo-comprovantes.js). Desligado até o Marcus ligar.
// Agendador da Vercel (Authorization: Bearer CRON_SECRET): roda só no horário configurado (12h e 17h de Brasília = 15:00 e 20:00 UTC); ?novos=1 (de 15 em 15 minutos) só lê comprovantes novos. Pessoa do Financeiro (módulo pag): GET = estado; POST ?agora=1 roda já; POST ?seco=1 só mostra; POST {cfg} muda a configuração.
import { erro, json, rota, usuarioDe } from "@/server/http";
import { bloqueiaEscrita, podeModulo } from "@/server/permissoes";
import { estadoDoRoboComprovantes, lerNovos, registrarTick, rodarRoboComprovantes, salvarConfig } from "@/server/robo-comprovantes";

const executar = rota(async (req, { url }) => {
  const h = req.headers.get("authorization") || "", segredo = process.env.CRON_SECRET || "";
  const ehCron = !!segredo && h === "Bearer " + segredo;
  const eu = ehCron ? null : await usuarioDe(req);
  if (!ehCron && !eu) return erro("Entre no sistema para continuar.", 401);
  if (!ehCron && (eu.repCod || !podeModulo(eu, "pag"))) return erro("Você não tem acesso a este módulo.", 403);
  if (!ehCron && req.method !== "GET" && bloqueiaEscrita(eu, url.pathname)) return erro("Seu acesso é só para visualizar.", 403);
  try {
    if (ehCron && url.searchParams.get("novos") === "1") { const res = await lerNovos({ por: "Robô de comprovantes (leitura dos novos)" }); await registrarTick("novos", res); return json(res); }   // rede de segurança da leitura imediata: só lê o que ainda não foi lido
    if (!ehCron && req.method === "POST" && url.searchParams.get("lote") === "1") return json(await lerNovos({ por: "Leitura em lote (" + (eu.nome || "Financeiro") + ")", atrasados: true }));   // lê o estoque antigo, 40 por chamada, respeitando o orçamento
    if (req.method === "GET" && !ehCron) return json(await estadoDoRoboComprovantes({ completo: url.searchParams.get("completo") === "1" }));
    if (!ehCron && req.method === "POST") {
      let b = {}; try { b = await req.json(); } catch { b = {}; }
      if (b && b.cfg) { if (eu.pessoaId !== 16) return erro("Só o Marcus muda a configuração do robô.", 403); return json(await salvarConfig(b.cfg, eu.nome || "Marcus")); }
    }
    const agora = url.searchParams.get("agora") === "1", seco = url.searchParams.get("seco") === "1";
    { const res = await rodarRoboComprovantes({ forcar: !ehCron && (agora || seco), seco: !ehCron && seco, por: ehCron ? "Robô de comprovantes (agendado)" : "Robô de comprovantes (" + (eu.nome || "Financeiro") + ")" }); if (ehCron) await registrarTick("revisao", res); return json(res); }
  } catch (e) { console.error("[robo-comprovantes]", e); return erro("Robô de comprovantes: " + String((e && e.message) || "erro").slice(0, 300), 500); }
}, { publica: true });   // o agendador da Vercel não tem sessão: a conferência do CRON_SECRET e do acesso ao módulo pag é feita dentro da rota

export const GET = executar;
export const POST = executar;
