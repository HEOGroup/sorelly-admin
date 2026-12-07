export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;
// Robô noturno do Direcionar (ver src/server/robo-noturno.js). Desligado até alguém ligar em Regras automáticas.
// POST/GET com o agendador da Vercel (Authorization: Bearer CRON_SECRET): roda só dentro da janela configurada. Pessoa logada com acesso ao módulo de pagamentos: POST ?forcar=1 roda agora (botão "Rodar agora").
// GET sem ?rodar devolve o estado (configuração, última rodada e histórico) para a tela. `?seco=1` mostra o que faria, sem gravar nada.
import { erro, json, rota, usuarioDe } from "@/server/http";
import { bloqueiaEscrita, podeModulo } from "@/server/permissoes";
import { estadoContasAutomaticas, estadoDoRobo, liberarReservaCa2, rodarContasAutomaticas, rodarRoboNoturno } from "@/server/robo-noturno";

const executar = rota(async (req, { url }) => {
  const h = req.headers.get("authorization") || "", segredo = process.env.CRON_SECRET || "";
  const ehCron = !!segredo && h === "Bearer " + segredo;
  const eu = ehCron ? null : await usuarioDe(req);
  if (!ehCron && !eu) return erro("Entre no sistema para continuar.", 401);
  if (!ehCron && (eu.repCod || !podeModulo(eu, "pag"))) return erro("Você não tem acesso a este módulo.", 403);
  if (!ehCron && req.method !== "GET" && bloqueiaEscrita(eu, url.pathname)) return erro("Seu acesso é só para visualizar.", 403);
  // CONTAS AUTOMÁTICAS 2.0 (07/12/2026): ?ca2=1 com o agendador (minuto em minuto) roda o motor; pessoa logada só consulta (?ca2=estado), simula sem gravar (?ca2=simular) ou libera uma reserva conferida (POST ?ca2=liberar&origem=).
  const ca2 = url.searchParams.get("ca2");
  if (ca2) {
    try {
      if (ehCron) return json(await rodarContasAutomaticas({ por: "Contas Automáticas 2.0" }));
      if (ca2 === "estado") return json(await estadoContasAutomaticas());
      if (ca2 === "simular") return json(await rodarContasAutomaticas({ seco: true, simular: true, por: "Simulação (" + (eu.nome || "Financeiro") + ")" }));
      if (ca2 === "liberar" && req.method === "POST") return json(await liberarReservaCa2(String(url.searchParams.get("origem") || ""), eu.nome || "Financeiro"));
      return erro("Operação não permitida.", 400);
    } catch (e) { console.error("[contas automáticas]", e); return erro("Contas Automáticas: " + String((e && e.message) || "erro").slice(0, 300), 500); }
  }
  if (req.method === "GET" && url.searchParams.get("rodar") !== "1" && !ehCron) return json(await estadoDoRobo());
  const forcar = url.searchParams.get("forcar") === "1" && !ehCron;
  const seco = url.searchParams.get("seco") === "1" && !ehCron;
  try { return json(await rodarRoboNoturno({ forcar, seco, por: ehCron ? "Robô noturno" : "Robô noturno (" + (eu.nome || "Financeiro") + ")" })); }
  catch (e) { console.error("[robô noturno]", e); return erro("Robô noturno: " + String((e && e.message) || "erro").slice(0, 300), 500); }
}, { publica: true });

export const GET = executar;
export const POST = executar;
