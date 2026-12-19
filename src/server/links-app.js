// PEDIDOS DE LINK DO APP DA REVENDEDORA → Link de pagamento › Solicitações (19/12/2026, Nickolas: "teria que puxar do app da revendedora porque não está puxando os links").
// O app grava o pedido na tabela payment_requests e manda para a Kommo. O Leonardo criou a rota de leitura GET {MOBILE_API_URL}/admin/links-pagamento
// (devolve {data:[{id, groupId, status, valor, parcelas, bandeira, cliente, link, motivo, solicitadoEm, kommoLeadId, revendedora:{id, nome, telefone}}], dias}).
// Regras:
//   - SÓ LEITURA no app (GET). Nunca grava no app.
//   - Entra só o pedido "em_analise" (a revendedora ainda espera o link). Os outros já foram atendidos e chegam pelo e-SiTef.
//   - Cada pedido do app vira UMA solicitação (canal "app", status "solicitado"), com appId = id do pedido no app: nunca entra duas vezes.
//   - Pedido do app que já tem solicitação parecida (mesma revendedora, mesmo valor, do mesmo dia em diante) não entra: a equipe já lançou à mão ou pelo e-SiTef.
//   - Depois de entrar, a situação muda só no Admin (gerar link, e-SiTef confirma o pagamento). O e-SiTef acha a solicitação pelo nome, valor e dia (esitefPlanejar).
// Chamado pelo agendador da Vercel (/api/automatico/links-app, a cada 10 minutos) e pela equipe do Link de pagamento.
import { consulta } from "@/server/db";
import { gravarModulo } from "@/server/estado-modulo";
import { agoraSP, nomeParecido, nomeProprio, repDaRevendedora } from "@/apps/montagem/domain/link-pagamento";

const DESDE = "2026-12-01";   // pedidos antigos do app ficam de fora (já foram tratados à mão)
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const norm = (t) => String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const BANDEIRAS = { visa: "Visa", mastercard: "Mastercard", master: "Mastercard", elo: "Elo", amex: "Amex", "american express": "Amex", hipercard: "Hipercard" };

// "2026-12-19T17:37:45.781Z" → "2026-12-19T14:37:45" (São Paulo, sem fuso), igual ao resto do módulo
function isoSP(iso) {
  const t = Date.parse(iso); if (!Number.isFinite(t)) return "";
  return new Date(t - 3 * 3600e3).toISOString().slice(0, 19);
}

export async function lerPedidosApp() {
  const base = String(process.env.MOBILE_API_URL || "").replace(/\/+$/, ""), chave = process.env.MOBILE_API_KEY || "";
  if (!base || !chave) throw Object.assign(new Error("Falta MOBILE_API_URL ou MOBILE_API_KEY no servidor."), { statusCode: 503 });
  const r = await fetch(base + "/admin/links-pagamento", { headers: { Authorization: "Bearer " + chave, "X-App-Version": "3.5.0", Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw Object.assign(new Error("O app recusou a leitura dos pedidos de link (" + r.status + ")."), { statusCode: 502 });
  const j = await r.json();
  return Array.isArray(j && j.data) ? j.data : [];
}

// representante pela base de revendedoras da DevMaster (cópia no banco), quando o módulo lp ainda não conhece a revendedora
async function repsDaBase() {
  try {
    const r = await consulta("select valor from sorelly.cache_servidor where chave = 'revs_base_v12'");
    const v = r.rows[0] && r.rows[0].valor, itens = Array.isArray(v) ? v : (v && v.itens) || [];
    const m = new Map(); itens.forEach((x) => { if (x && x.nome && x.representante) m.set(norm(x.nome), String(x.representante)); });
    return m;
  } catch { return new Map(); }
}

// Plano puro: quais pedidos do app viram solicitação nova. Não grava nada.
export function planejarLinksApp(lp, pedidos, reps) {
  const sols = (lp && lp.solicitacoes) || [], jaTem = new Set(sols.map((s) => String(s.appId || "")).filter(Boolean)), novos = [];
  for (const p of pedidos || []) {
    const appId = String(p && p.id || ""), nome = nomeProprio(p && p.revendedora && p.revendedora.nome), quando = isoSP(p && p.solicitadoEm), valor = r2(p && p.valor);
    if (!appId || jaTem.has(appId) || p.status !== "em_analise" || !nome || !quando || quando.slice(0, 10) < DESDE || !(valor > 0)) continue;
    const parecida = sols.some((s) => r2(s.valor) === valor && String(s.criadoEm || "").slice(0, 10) >= quando.slice(0, 10) && nomeParecido(s.revendedora || "", nome));
    if (parecida) continue;
    const rep = repDaRevendedora(lp, nome) || (reps && reps.get(norm(nome))) || "";
    novos.push({ appId, nome, quando, valor, parcelas: Math.max(1, Math.round(Number(p.parcelas) || 1)), bandeira: BANDEIRAS[norm(p.bandeira)] || (p.bandeira ? "Outras" : ""),
      cliente: String(p.cliente || "").trim().slice(0, 80), rep, kommoLeadId: p.kommoLeadId || null, linkUrl: String(p.link || "") });
  }
  return novos;
}

function aplicar(lp, novos, agora) {
  const c = JSON.parse(JSON.stringify(lp)), ja = new Set(c.solicitacoes.map((s) => String(s.appId || "")).filter(Boolean));
  c.seq = Number(c.seq) || 0;
  for (const n of novos) {
    if (ja.has(n.appId)) continue; ja.add(n.appId);
    c.solicitacoes.push({ id: "S" + (++c.seq), canal: "app", revendedora: n.nome, representante: n.rep, valor: n.valor, parcelas: n.parcelas, meioId: "", bandeira: n.bandeira, status: "solicitado", emissor: "atendimento", semMeio: true,
      geradoPor: "", geradoEm: "", expiraEm: "", pagoEm: "", comprovanteEm: "", comprovantePor: "", dataAcerto: "", tentativa: 1, observacao: "", motivo: "", linkUrl: n.linkUrl, acertoId: "", usadoEm: "", usadoValor: 0, excedente: 0,
      cliente: n.cliente, appId: n.appId, kommoLeadId: n.kommoLeadId, criadoEm: n.quando, criadoPor: "App da revendedora",
      historico: [{ em: agora, por: "App da revendedora", de: "", para: "solicitado", nota: "Pedido feito no app da revendedora em " + n.quando.slice(8, 10) + "/" + n.quando.slice(5, 7) + " às " + n.quando.slice(11, 16) + " (pedido " + n.appId + " no app)" }] });
    if (n.rep && !repDaRevendedora(c, n.nome)) c.revendedoras.push({ id: "R" + (++c.seq), nome: n.nome, representante: n.rep });
  }
  return c;
}

// Lê o app e grava as solicitações novas. ensaio = true só mostra o plano.
export async function sincronizarLinksApp({ ensaio = false } = {}) {
  const [pedidos, reps, r0] = await Promise.all([lerPedidosApp(), repsDaBase(), consulta("select conteudo from sorelly.estado_modulo where modulo = 'lp'")]);
  const lp0 = r0.rows[0] && r0.rows[0].conteudo; if (!lp0) return { lidos: pedidos.length, novos: 0, itens: [] };
  const plano = planejarLinksApp(lp0, pedidos, reps);
  const resumo = { lidos: pedidos.length, emAnalise: pedidos.filter((p) => p.status === "em_analise").length, novos: plano.length, itens: plano.map((n) => ({ appId: n.appId, valor: n.valor, quando: n.quando })) };
  if (ensaio || !plano.length) return resumo;
  const agora = agoraSP();
  // dentro da trava do módulo: refaz o plano com o lp do momento (a equipe pode ter lançado à mão no meio tempo)
  resumo.versao = await gravarModulo("lp", {}, "chaves", "App da revendedora", (atual) => aplicar(atual, planejarLinksApp(atual, pedidos, reps), agora));
  return resumo;
}
