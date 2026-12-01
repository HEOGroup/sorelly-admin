export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// DevMaster → Kits novos (26/11/2026): kit com condicional aberto na DevMaster ganha o código e vira Bipado (src/server/kits-novos-devmaster.js).
// No site publicado (Vercel) o servidor não fica ligado: quem chama a cada 10 minutos é o agendador (vercel.json, Authorization: Bearer CRON_SECRET).
// Desliga só com KITS_NOVOS_DEVMASTER=0.
//   GET  /api/kits-novos-devmaster -> agendador: roda uma rodada; pessoa logada: o resultado da última
//   POST /api/kits-novos-devmaster -> Kits novos ou Diretoria pedem uma rodada agora (?simular=1 só mostra, não grava)
import { erro, json, rota, usuarioDe } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { lerModulo } from "@/server/app-rep/base";
import { gravarModulo } from "@/server/estado-modulo";
import { gravarCache, lerCache, mesmoValor } from "@/server/cache-servidor";
import { sincronizarBipadoDevMaster } from "@/server/kits-novos-devmaster";

const ehCron = (req) => {
  const segredo = process.env.CRON_SECRET || "";
  return !!segredo && (req.headers.get("authorization") || "") === "Bearer " + segredo;
};
const desligado = () => process.env.KITS_NOVOS_DEVMASTER === "0";

// guarda a hora e o resumo da rodada: serve de trava para a rodada puxada pela tela e para conferir o que o servidor fez.
// 30/11/2026 (desempenho): toda rodada vai para sorelly.cache_servidor (não muda módulo nenhum); o knkommo (chave dmsinc) só é gravado quando o resumo muda
// (antes era a cada 10 minutos, com versão nova do módulo e linha no histórico, mesmo sem nada novo).
const CHAVE_DM = "sinc:dmsinc";
const semEm = (o) => { const c = Object.assign({}, o); delete c.em; return c; };
async function rodar() {
  const r = await sincronizarBipadoDevMaster();
  const resumo = { bipados: r.bipados, gravados: r.gravados, semKit: r.semKit, duvida: (r.duvida || []).length, erros: (r.erros || []).slice(0, 5) };
  const atual = Object.assign({ em: new Date().toISOString() }, resumo);
  const noCache = await gravarCache(CHAVE_DM, atual).then(() => true, () => false);   // sem o cache (falha), a hora vai para o knkommo como antes
  try {
    const ant = (await lerModulo("knkommo")).dmsinc;
    if (!noCache || !ant || !mesmoValor(semEm(ant), resumo)) await gravarModulo("knkommo", { dmsinc: atual }, "chaves", "devmaster");
  } catch (e) { /* guardar o resumo nunca derruba a rodada */ }
  return r;
}
// a mais nova entre a linha do cache e o knkommo
async function guardadaDm() {
  const [c, m] = await Promise.all([lerCache(CHAVE_DM).catch(() => null), lerModulo("knkommo").then((x) => x.dmsinc || null)]);
  const v = c && c.valor && c.valor.em ? c.valor : null;
  if (!v) return m;
  if (!m || !m.em) return v;
  return Date.parse(v.em) >= Date.parse(m.em) ? v : m;
}

export const GET = rota(async (req, { url }) => {
  if (ehCron(req)) return json(desligado() ? { ligado: false } : await rodar());
  const eu = await usuarioDe(req);
  if (!eu) return erro("Entre no sistema para continuar.", 401);
  // Sem agendador (sem CRON_SECRET na Vercel): a tela dos Kits novos pede ?rodar=1 e o servidor só roda se a última rodada tem mais de 9 minutos.
  let guardada = await guardadaDm();
  if (url.searchParams.get("rodar") === "1" && !desligado() && podeModulo(eu, "kndados") && (!guardada || !guardada.em || Date.now() - Date.parse(guardada.em) > 540000)) {
    await rodar();
    guardada = (await guardadaDm()) || guardada;
  }
  return json({ ligado: !desligado(), guardada });
}, { publica: true });

export const POST = rota(async (req, { eu, url }) => {
  if (!podeModulo(eu, "kndados")) return erro("Você não tem acesso aos Kits novos.", 403);
  return json(await sincronizarBipadoDevMaster({ simular: url.searchParams.get("simular") === "1" }));
});
