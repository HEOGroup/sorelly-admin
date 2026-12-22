export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;
// SINCRONIZAÇÃO AUTOMÁTICA DOS RETORNOS COM A DEVMASTER (22/12/2026, Marcus). Roda no servidor (agendador da Vercel), com o computador de ninguém ligado.
//   Sempre: consulta a DevMaster em lote e deixa o resultado pronto (cache) para a tela e para a fila de bipagem.
//   Só grava o carimbo recebimento.retDm se RETORNOS_DM_GRAVAR=1 E houver RETORNOS_DM_CORTE=aaaa-mm-dd (acertos daquela data em diante). Sem isso, só devolve o plano. Histórico: nunca por aqui.
// Quem pode chamar: o agendador (Authorization: Bearer CRON_SECRET) ou a Diretoria logada.
import { erro, json, rota, usuarioDe } from "@/server/http";
import { carimbarRetornos, conciliarRetornos, previaRegularizacao } from "@/server/conciliacao-retornos";

const executar = rota(async (req) => {
  const h = req.headers.get("authorization") || "", segredo = process.env.CRON_SECRET || "";
  const ehCron = !!segredo && h === "Bearer " + segredo;
  const eu = ehCron ? null : await usuarioDe(req);
  if (!ehCron && !eu) return erro("Entre no sistema para continuar.", 401);
  if (!ehCron && eu.perfil !== "ADMIN") return erro("Só a Diretoria pode rodar a sincronização.", 403);
  const dados = await conciliarRetornos({ forcar: true });
  const corte = process.env.RETORNOS_DM_CORTE || "", gravar = process.env.RETORNOS_DM_GRAVAR === "1" && /^\d{4}-\d{2}-\d{2}$/.test(corte);
  const plano = await carimbarRetornos(dados, { corte, gravar });
  const previa = previaRegularizacao(dados);
  return json({ geradoEm: dados.geradoEm, totais: dados.totais, carimbo: { gravar, corte, gravados: plano.gravados, planejados: plano.planejados }, historico: { auto: previa.auto.length, revisar: previa.revisar.length, jaOk: previa.jaOk } });
}, { publica: true });

export const GET = executar;
export const POST = executar;
