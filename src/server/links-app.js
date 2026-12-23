// PEDIDOS DE LINK DO APP DA REVENDEDORA → Link de pagamento › Solicitações (19/12/2026, Nickolas: "teria que puxar do app da revendedora porque não está puxando os links").
// O app grava o pedido na tabela payment_requests e manda para a Kommo. O Leonardo criou a rota de leitura GET {MOBILE_API_URL}/admin/links-pagamento
// (devolve {data:[{id, groupId, status, valor, parcelas, bandeira, cliente, link, motivo, solicitadoEm, kommoLeadId, revendedora:{id, nome, telefone}}], dias}).
// Regras:
//   - 21/12/2026 (Leonardo: "tem que passar pelo admin, não queremos mais acessar a Kommo"): o admin agora DEVOLVE ao app o que a equipe fez (enviarLinksApp, abaixo),
//     pela rota PATCH {MOBILE_API_URL}/admin/links-pagamento/:id. Antes o link só chegava à revendedora se a equipe colasse também na Kommo.
//   - Entra só o pedido "em_analise" (a revendedora ainda espera o link). Os outros já foram atendidos e chegam pelo e-SiTef.
//   - Cada pedido do app vira UMA solicitação (canal "app", status "solicitado"), com appId = id do pedido no app: nunca entra duas vezes.
//   - Pedido do app que já tem solicitação parecida (mesma revendedora, mesmo valor, do mesmo dia em diante) não entra: a equipe já lançou à mão ou pelo e-SiTef.
//     23/12/2026 (Leonardo, caso Amanda Mendes Fante): só conta como parecida a solicitação SEM pedido do app (lançada à mão ou pelo e-SiTef) e que não morreu (negada, cancelada, expirada...).
//     Antes, a revendedora cancelava e pedia de novo no app, e o pedido novo nunca entrava: o app ficava "em análise" e o admin mostrava só a negada.
//   - Pedido que SUMIU do app (a revendedora tocou em cancelar: o app apaga o pedido) com a solicitação ainda aberta no admin (solicitado ou link gerado) vira "Cancelado",
//     com o motivo "Cancelado pela revendedora no app" (planejarCanceladosApp). Se a cliente pagar o link mesmo assim, o e-SiTef ainda passa a solicitação para Pago.
//   - Depois de entrar, a situação muda só no Admin (gerar link, e-SiTef confirma o pagamento). O e-SiTef acha a solicitação pelo nome, valor e dia (esitefPlanejar).
// Chamado pelo agendador da Vercel (/api/automatico/links-app, a cada 2 minutos) e pela equipe do Link de pagamento.
import { consulta } from "@/server/db";
import { gravarModulo } from "@/server/estado-modulo";
import { agoraSP, agruparTentativas, foiPago, MORTOS_LINK, nomeParecido, nomeProprio, repDaRevendedora } from "@/apps/montagem/domain/link-pagamento";

const DESDE = "2026-12-01";   // pedidos antigos do app ficam de fora (já foram tratados à mão)
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const norm = (t) => String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const BANDEIRAS = { visa: "Visa", mastercard: "Mastercard", master: "Mastercard", elo: "Elo", amex: "Amex", "american express": "Amex", hipercard: "Hipercard" };

// "2026-12-19T17:37:45.781Z" → "2026-12-19T14:37:45" (São Paulo, sem fuso), igual ao resto do módulo
function isoSP(iso) {
  const t = Date.parse(iso); if (!Number.isFinite(t)) return "";
  return new Date(t - 3 * 3600e3).toISOString().slice(0, 19);
}

function apiApp() {
  const base = String(process.env.MOBILE_API_URL || "").replace(/\/+$/, ""), chave = process.env.MOBILE_API_KEY || "";
  if (!base || !chave) throw Object.assign(new Error("Falta MOBILE_API_URL ou MOBILE_API_KEY no servidor."), { statusCode: 503 });
  return { base, chave };
}

// dias = quantos dias de pedidos já fechados (pago/cancelado) vêm junto; os abertos vêm sempre
export async function lerPedidosApp(dias = 30) {
  const { base, chave } = apiApp();
  const r = await fetch(base + "/admin/links-pagamento?dias=" + Math.min(90, Math.max(1, Math.round(Number(dias) || 30))), { headers: { Authorization: "Bearer " + chave, "X-App-Version": "3.5.0", Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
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
    const parecida = sols.some((s) => !s.appId && !MORTOS_LINK[s.status] && r2(s.valor) === valor && String(s.criadoEm || "").slice(0, 10) >= quando.slice(0, 10) && nomeParecido(s.revendedora || "", nome));
    if (parecida) continue;
    const rep = repDaRevendedora(lp, nome) || (reps && reps.get(norm(nome))) || "";
    novos.push({ appId, nome, quando, valor, parcelas: Math.max(1, Math.round(Number(p.parcelas) || 1)), bandeira: BANDEIRAS[norm(p.bandeira)] || (p.bandeira ? "Outras" : ""),
      cliente: String(p.cliente || "").trim().slice(0, 80), rep, kommoLeadId: p.kommoLeadId || null, linkUrl: String(p.link || "") });
  }
  return novos;
}

function aplicar(lp, novos, agora) {
  if (!novos.length) return lp;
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

// PEDIDO CANCELADO NO APP (23/12/2026, Leonardo): quando a revendedora cancela, o app APAGA o pedido (cancelPaymentRequest no backend). Plano puro, não grava nada.
// Só vale com a lista do app lida (não vazia) e para solicitação criada nos últimos 25 dias: a leitura traz os abertos sempre e os fechados dos últimos 30 dias,
// então um pedido recente que não veio na lista foi apagado. Devolve [{solId, appId}].
const JANELA_CANCELADO = 25;
export function planejarCanceladosApp(sols, pedidos, agora) {
  if (!Array.isArray(pedidos) || !pedidos.length) return [];
  const t = Date.parse(String(agora || "").slice(0, 10) + "T00:00:00Z"); if (!Number.isFinite(t)) return [];
  const desde = new Date(t - JANELA_CANCELADO * 864e5).toISOString().slice(0, 10), noApp = new Set(pedidos.map((p) => String(p && p.id || "")));
  return (sols || []).filter((s) => s && s.appId && (s.status === "solicitado" || s.status === "gerado") && String(s.criadoEm || "").slice(0, 10) >= desde && !noApp.has(String(s.appId)))
    .map((s) => ({ solId: s.id, appId: String(s.appId) }));
}

function aplicarCancelados(lp, canc, agora) {
  const c = JSON.parse(JSON.stringify(lp)); let mudou = false;
  for (const k of canc) {
    const x = (c.solicitacoes || []).find((y) => y.id === k.solId);
    if (!x || String(x.appId || "") !== k.appId || (x.status !== "solicitado" && x.status !== "gerado")) continue;   // a equipe mexeu no meio tempo
    const de = x.status; x.status = "cancelado"; x.motivo = "Cancelado pela revendedora no app";
    (x.historico = x.historico || []).push({ em: agora, por: "App da revendedora", de, para: "cancelado", nota: "A revendedora cancelou o pedido no app (pedido " + k.appId + " no app)" });
    mudou = true;
  }
  return mudou ? c : lp;
}

// ---------- ADMIN → APP (21/12/2026, Leonardo) ----------
// O que a equipe faz em Link de pagamento › Solicitações chega ao pedido do app (payment_requests), sem Kommo:
//   Link gerado (com o endereço colado)  → "aguardando_pagamento" com o link (a revendedora vê o link no app e recebe aviso)
//   Pago                                 → "pago" (o app finaliza o pedido e as garantias)
//   Cancelado, recusado ou desistiu      → "cancelado" com o motivo
//   Negada, expirado, bloqueada, antifraude, abandonada → "cancelado" (reprovado) com o motivo, 30 min depois de a solicitação chegar a essa situação (ENCERRA_APP, abaixo).
//     Se nesses 30 min a equipe gerar uma NOVA TENTATIVA da mesma compra (mesmo dia), o link novo vai para o mesmo pedido do app e nada é cancelado.
//     23/12/2026 (Leonardo, caso Manuella, S576): antes o app ficava "aguardando pagamento" com o link vencido ou negado, sem a revendedora saber.
//     Agora ela recebe o aviso "Link de pagamento reprovado", com o motivo, e pede de novo no app; o pedido novo entra no admin como solicitação nova.
// Sempre compara com a situação REAL do app (lida na hora): repetir não manda nada duas vezes, e uma tela velha que regravar a solicitação não desfaz o envio.
const ABERTO_APP = { em_analise: 1, gerado: 1, aguardando_pagamento: 1 };
const CANCELA_APP = { cancelado: 1, recusado: 1, desistiu: 1 };
const ENCERRA_APP = { expirado: "O link venceu sem pagamento.", negada: "Pagamento negado pelo cartão.", bloqueada: "Pagamento bloqueado.", antifraude: "Pagamento recusado pela análise de segurança.", abandonada: "A cliente não concluiu o pagamento." };
const ESPERA_ENCERRA = 30 * 60e3;   // tempo para a equipe gerar a nova tentativa antes de o pedido do app ser reprovado
// quando a solicitação chegou à situação atual (último registro do histórico com essa situação; sem registro, a validade ou a criação)
const desdeQuando = (x) => { const h = (x && x.historico) || []; for (let i = h.length - 1; i >= 0; i--) if (h[i] && h[i].para === x.status && h[i].em) return String(h[i].em); return String((x && (x.expiraEm || x.criadoEm)) || ""); };
const motivoEncerra = (x) => { const m = String(x.motivo || "").trim(); return (m.length >= 3 && x.status !== "expirado" ? (ENCERRA_APP[x.status] || "").replace(/\.$/, "") + ": " + m.replace(/\.$/, "") + "." : ENCERRA_APP[x.status]).slice(0, 300); };
const linkOk = (u) => /^https?:\/\/\S+$/i.test(String(u || "").trim());
const ultimoPor = (x) => { const h = (x && x.historico) || []; for (let i = h.length - 1; i >= 0; i--) if (h[i] && h[i].por && h[i].por !== "App da revendedora") return String(h[i].por); return String((x && x.geradoPor) || "Admin"); };

// Plano puro: o que mandar a cada pedido do app. Não grava nada. sols = solicitações do lp; pedidos = lista do app (GET).
// Devolve [{appId, solId, passos:[{status, paymentLink?, motivo?}], operador}] e, em `pendentes`, os que não dá para mandar (ex.: link gerado sem endereço).
export function planejarEnvioApp(sols, pedidos, so, agora) {
  const tAgora = Date.parse(String(agora || agoraSP()).slice(0, 19) + "Z");   // horários de São Paulo sem fuso: os dois lados lidos do mesmo jeito
  const porId = new Map((pedidos || []).map((p) => [String(p && p.id || ""), p])), envios = [], pendentes = [];
  const grupos = agruparTentativas(sols || []), filtro = so && so.length ? new Set(so.map(String)) : null;
  for (const g of grupos) {
    g.itens.forEach((x, i) => {
      const appId = String(x.appId || ""); if (!appId || (filtro && !filtro.has(appId))) return;
      const p = porId.get(appId); if (!p || !ABERTO_APP[p.status]) return;   // pedido final no app (pago/cancelado) ou fora da lista: nada a fazer
      // as tentativas desta compra a partir deste pedido, até outro pedido do app começar
      const minhas = [x]; for (let j = i + 1; j < g.itens.length && !g.itens[j].appId; j++) minhas.push(g.itens[j]);
      const alvo = minhas.find(foiPago) || minhas[minhas.length - 1];
      const link = linkOk(alvo.linkUrl) ? String(alvo.linkUrl).trim() : (minhas.slice().reverse().find((y) => linkOk(y.linkUrl)) || {}).linkUrl || "";
      const linkApp = String(p.link || "").trim(), operador = ultimoPor(alvo).slice(0, 80), passos = [];
      // link que o admin não conhece (colado na Kommo): o admin não troca nem cancela por cima; fica pendente para a equipe ver
      const deFora = !!linkApp && !minhas.some((y) => String(y.linkUrl || "").trim() === linkApp || (y.appLinks || []).includes(linkApp));   // appLinks = links que o próprio admin já mandou
      if (deFora && !foiPago(alvo)) { if (alvo.status === "gerado" || CANCELA_APP[alvo.status] || ENCERRA_APP[alvo.status]) pendentes.push({ appId, solId: alvo.id, motivo: "o app já tem um link que não está no admin" }); return; }
      if (foiPago(alvo)) {
        if (p.status === "em_analise") { if (!link) { pendentes.push({ appId, solId: alvo.id, motivo: "pago sem endereço do link" }); return; } passos.push({ status: "aguardando_pagamento", paymentLink: String(link).trim() }); }
        passos.push({ status: "pago" });
      } else if (alvo.status === "gerado") {
        if (!link) { pendentes.push({ appId, solId: alvo.id, motivo: "link gerado sem endereço" }); return; }
        if (p.status === "em_analise" || linkApp !== String(link).trim()) passos.push({ status: "aguardando_pagamento", paymentLink: String(link).trim() });
      } else if (CANCELA_APP[alvo.status]) {
        const m = String(alvo.motivo || "").trim();
        passos.push({ status: "cancelado", motivo: m.length >= 3 ? m.slice(0, 300) : "Pedido cancelado pela Sorelly." });
      } else if (ENCERRA_APP[alvo.status]) {
        const t = Date.parse(desdeQuando(alvo).slice(0, 19) + "Z");
        if (Number.isFinite(t) && Number.isFinite(tAgora) && tAgora - t < ESPERA_ENCERRA) return;   // ainda dá tempo de a equipe gerar a nova tentativa
        passos.push({ status: "cancelado", motivo: motivoEncerra(alvo) });
      }
      if (passos.length) envios.push({ appId, solId: alvo.id, origemId: x.id, passos, operador });
    });
  }
  return { envios, pendentes };
}

async function mandarApp(appId, passo, operador) {
  const { base, chave } = apiApp();
  const r = await fetch(base + "/admin/links-pagamento/" + encodeURIComponent(appId), { method: "PATCH", signal: AbortSignal.timeout(10000),
    headers: { Authorization: "Bearer " + chave, "X-App-Version": "3.5.0", Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ ...passo, operador }) });
  if (r.ok) return null;
  let msg = ""; try { const j = await r.json(); msg = (j && (j.message || j.error)) || ""; } catch { /* corpo sem JSON */ }
  return "O app recusou (" + r.status + ")" + (msg ? ": " + String(msg).slice(0, 200) : "");
}

const ROT_PASSO = { aguardando_pagamento: "Link enviado ao app da revendedora", pago: "Pagamento enviado ao app da revendedora", cancelado: "Cancelamento enviado ao app da revendedora" };

// Manda ao app o que mudou. so = lista de appIds (só esses); pedidos = lista do app já lida (o agendador reaproveita a leitura).
export async function enviarLinksApp({ so = null, pedidos = null, ensaio = false } = {}) {
  const r0 = await consulta("select jsonb_path_query_array(conteudo->'solicitacoes', '$[*] ? (exists(@.appId))') as s from sorelly.estado_modulo where modulo = 'lp'");
  const sols = (r0.rows[0] && r0.rows[0].s) || [];
  if (!sols.length) return { envios: 0, enviados: 0, erros: [] };
  const lista = pedidos || await lerPedidosApp(30);
  const { envios, pendentes } = planejarEnvioApp(sols, lista, so);
  const resumo = { envios: envios.length, enviados: 0, erros: [], pendentes, itens: envios.map((v) => ({ appId: v.appId, solId: v.solId, passos: v.passos.map((s) => s.status) })) };
  if (ensaio || !envios.length) return resumo;
  const notas = [];   // {solId, nota, erro}
  for (const v of envios) {   // performance-ok: um pedido por vez de propósito (poucos por rodada; a rota do app trava cada pedido e manda aviso à revendedora)
    for (const passo of v.passos) {
      let erro; try { erro = await mandarApp(v.appId, passo, v.operador); } catch (e) { erro = "O app não respondeu: " + ((e && e.message) || e); }
      if (erro) { resumo.erros.push({ appId: v.appId, solId: v.solId, erro }); notas.push({ solId: v.solId, erro }); console.warn("[links-app envio] pedido " + v.appId + " (" + passo.status + "): " + erro); break; }
      resumo.enviados++; notas.push({ solId: v.solId, nota: ROT_PASSO[passo.status] + " (pedido " + v.appId + " no app)", link: passo.paymentLink });
    }
  }
  // anota na própria solicitação: envio feito vai para o histórico; erro fica em appErro (só grava se a mensagem mudou)
  const agora = agoraSP();
  resumo.versao = await gravarModulo("lp", {}, "chaves", "App da revendedora", (atual) => {
    const c = JSON.parse(JSON.stringify(atual)); let mudou = false;
    for (const n of notas) {
      const x = (c.solicitacoes || []).find((y) => y.id === n.solId); if (!x) continue;
      if (n.erro) { if (x.appErro !== n.erro) { x.appErro = n.erro; (x.historico = x.historico || []).push({ em: agora, por: "App da revendedora", de: x.status, para: x.status, nota: "Não chegou ao app da revendedora: " + n.erro }); mudou = true; } continue; }
      if (x.appErro) delete x.appErro;
      if (n.link && !(x.appLinks || []).includes(n.link)) x.appLinks = (x.appLinks || []).concat(n.link).slice(-5);
      (x.historico = x.historico || []).push({ em: agora, por: "App da revendedora", de: x.status, para: x.status, nota: n.nota }); mudou = true;
    }
    return mudou ? c : atual;
  });
  return resumo;
}

// Lê o app, grava as solicitações novas e devolve ao app o que a equipe já fez. ensaio = true só mostra o plano.
export async function sincronizarLinksApp({ ensaio = false } = {}) {
  const [pedidos, reps, r0] = await Promise.all([lerPedidosApp(30), repsDaBase(), consulta("select conteudo from sorelly.estado_modulo where modulo = 'lp'")]);
  const lp0 = r0.rows[0] && r0.rows[0].conteudo; if (!lp0) return { lidos: pedidos.length, novos: 0, itens: [] };
  const agora = agoraSP(), plano = planejarLinksApp(lp0, pedidos, reps), canc = planejarCanceladosApp(lp0.solicitacoes, pedidos, agora);
  const resumo = { lidos: pedidos.length, emAnalise: pedidos.filter((p) => p.status === "em_analise").length, novos: plano.length, itens: plano.map((n) => ({ appId: n.appId, valor: n.valor, quando: n.quando })), canceladosNoApp: canc };
  if (!ensaio && (plano.length || canc.length)) {
    // dentro da trava do módulo: refaz os planos com o lp do momento (a equipe pode ter lançado ou mexido no meio tempo)
    resumo.versao = await gravarModulo("lp", {}, "chaves", "App da revendedora", (atual) => aplicarCancelados(aplicar(atual, planejarLinksApp(atual, pedidos, reps), agora), planejarCanceladosApp(atual.solicitacoes, pedidos, agora), agora));
  }
  try { resumo.envio = await enviarLinksApp({ pedidos, ensaio }); }
  catch (e) { resumo.envio = { erro: (e && e.message) || String(e) }; console.warn("[links-app envio] " + resumo.envio.erro); }
  return resumo;
}
