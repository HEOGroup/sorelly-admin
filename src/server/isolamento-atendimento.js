// ISOLAMENTO DO ATENDIMENTO NO SERVIDOR (07/12/2026, Marcus, P0 integridade dos acertos).
// O que aconteceu: até 04/12/2026 10:50 a calculadora das representantes levava o formulário de uma revendedora para a seguinte (pagamentos, condicionais, peças bipadas).
// Casos gravados: Isabelly -> Alessandra (30/11/2026, Pix de R$ 1.015,20 e 2 condicionais) e Manuelly -> Sara (03 e 04/12/2026, condicional 095774 e Pix de R$ 255,00).
// A tela foi corrigida em 04/12 (v0.21.405), mas a conferência ficava só nela. Aqui o servidor é a última conferência:
//   1. acerto NOVO não entra com condicional ou pagamento que já está em OUTRO acerto, nem repete a mesma revendedora no mesmo dia (uma operação = um acerto);
//   2. acerto NOVO e rascunho não levam pagamento cujo pedido do Direcionar (dp_r<pid>) é de OUTRO kit e de OUTRA revendedora.
// Nada é apagado nem alterado no que já está guardado. Atualizar o MESMO registro (mesma chave) passa sempre. Teste: scripts/testar-isolamento-atendimento.mjs.
import { consulta } from "./db.js";
import { overlayDe } from "./decisoes-3110.js";

const obj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const vivo = (v) => obj(v) && !v._apagado && !v.cancelado;
const lista = (x) => (Array.isArray(x) ? x : []);
// nome para comparar: sem acento, caixa alta, um espaço só
export const nomeIgual = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
const pidsDe = (v) => lista(v && v.pagamentos).map((p) => (obj(p) && p.pid ? String(p.pid) : "")).filter(Boolean);
const condsDe = (v) => lista(v && v.condicionaisSelecionadas).map(String).filter(Boolean);

// PURA. guardados = o que está no banco ({chave: valor}) · novos = o que esta mesma gravação já aceitou · chave e v = o acerto que quer entrar.
// Devolve null (pode entrar) ou {tipo: "condicional" | "pagamento" | "dia", valor, chave, rev} do acerto que já existe. Acerto reaberto (cancelado) não segura nada.
// "dia" = a mesma revendedora já tem acerto nessa data e os dois não provam operações distintas (condicionais diferentes nos dois).
export function conflitoDoAcerto(guardados, novos, chave, v) {
  if (!obj(v) || v.tipo !== "acerto") return null;
  const kit = String(v.kitId || ""), rev = nomeIgual(v.rev), data = String(v.data || ""), conds = condsDe(v), pids = pidsDe(v), visto = {};
  for (const fonte of [novos, guardados]) {
    for (const k of Object.keys(fonte || {}).sort()) {
      if (k === chave || visto[k] || !k.startsWith("a_")) continue;
      visto[k] = true;
      const base = fonte[k], kx = "ax_" + k.slice(2), ax = novos && kx in novos ? novos[kx] : guardados && guardados[kx];
      const a = vivo(base) && vivo(ax) ? Object.assign({}, base, ax) : base;   // o ajuste da equipe (ax_) vale por cima, como na tela (montarAcertos)
      if (!vivo(a) || a.tipo !== "acerto" || (kit && String(a.kitId || "") === kit)) continue;
      const ac = condsDe(a), c = conds.find((n) => ac.includes(n));
      if (c) return { tipo: "condicional", valor: c, chave: k, rev: String(a.rev || "") };
      const ap = pidsDe(a), p = pids.find((x) => ap.includes(x));
      if (p) return { tipo: "pagamento", valor: p, chave: k, rev: String(a.rev || "") };
      if (rev && nomeIgual(a.rev) === rev && data && String(a.data || "") === data && (!conds.length || !ac.length)) return { tipo: "dia", valor: data, chave: k, rev: String(a.rev || "") };
    }
  }
  return null;
}
export function fraseDoConflito(c) {
  if (!c) return "";
  if (c.tipo === "condicional") return "A condicional " + c.valor + " já está no acerto de " + c.rev + ". Atualize a tela e confira as condicionais deste atendimento.";
  if (c.tipo === "pagamento") return "Um pagamento deste acerto já está no acerto de " + c.rev + ". Exclua esse pagamento e lance de novo.";
  return "Essa revendedora já tem acerto nesta data. Atualize a tela: o acerto que existe é o que vale.";
}

// PURA. donos = {pid: {kitId, rev}} dos pedidos do Direcionar. Um pagamento é de OUTRO atendimento quando o pedido dele é de outro kit E de outra revendedora
// (a mesma revendedora pode ter o rascunho no código dela, R…, e o pedido no kit, U…: isso não é vazamento).
// desde (opcional, ms): só conta o pedido criado a partir dessa hora. Usado no RASCUNHO: pedidos de antes da correção da tela (CORTE_TELA) podem ter nascido no kit da revendedora ANTERIOR
// (medido em 07/12/2026: Alessandra Basem, Kauane, Fernanda), então o pagamento pode ser dela mesma; nesses o servidor não tira nada sozinho, só conta como suspeito.
export const CORTE_TELA = Date.parse("2026-12-04T13:50:00Z");   // 04/12/2026 10:50 (Brasília): correção do formulário levado de uma revendedora para a outra (v0.21.405)
export function pidsDeOutroAtendimento(pids, kitId, rev, donos, desde) {
  const kit = String(kitId || ""), r = nomeIgual(rev);
  return lista(pids).map(String).filter((p) => { const d = donos && donos[p]; return !!d && !!d.kitId && String(d.kitId) !== kit && !!nomeIgual(d.rev) && !!r && nomeIgual(d.rev) !== r && (!desde || Number(d.ts) >= desde); });
}
// PURA. Tira do formulário do rascunho os pagamentos de outro atendimento. Devolve {dados, tirados}; sem nada para tirar devolve os MESMOS dados.
export function limparRascunho(dados, kitId, rev, donos, desde) {
  const f = obj(dados) && obj(dados.acertoForm) ? dados.acertoForm : null;
  if (!f || !Array.isArray(f.pagamentos)) return { dados, tirados: [] };
  const fora = pidsDeOutroAtendimento(pidsDe(f), kitId, rev, donos, desde);
  if (!fora.length) return { dados, tirados: [] };
  return { dados: Object.assign({}, dados, { acertoForm: Object.assign({}, f, { pagamentos: f.pagamentos.filter((p) => !(obj(p) && p.pid && fora.includes(String(p.pid)))) }) }), tirados: fora };
}

// BANCO (só leitura): de quem é cada pagamento, pelo pedido do Direcionar (módulo pag, chave dp_r<pid>). Lê só as chaves pedidas.
// comLancamento = também procura o pid nas linhas dos lançamentos das representantes (lf_LFR_P<kit>): o pedido pode ter sido apagado e o lançamento ficado (caso Manuelly).
// Essa segunda leitura percorre o módulo inteiro: usar só ao REGISTRAR o acerto e ao DEVOLVER o rascunho, nunca a cada gravação do rascunho.
export async function donosDosPagamentos(pids, comLancamento) {
  const ps = [...new Set(lista(pids).map(String).filter((p) => /^[A-Za-z0-9_-]{1,64}$/.test(p)))];
  if (!ps.length) return {};
  const chaves = ps.map((p) => "dp_r" + p);
  const r = await consulta("select (select coalesce(jsonb_object_agg(e.key, jsonb_build_object('kitId', e.value->'kitId', 'revendedora', e.value->'revendedora', 'recebidoEm', e.value->'recebidoEm')), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($1::text[]) and jsonb_typeof(e.value) = 'object') as c from sorelly.estado_modulo where modulo = 'pag'", [chaves]);
  const at = (r.rows[0] && r.rows[0].c) || {};
  { const ov = overlayDe("pag"); chaves.forEach((k) => { if (k in ov) { if (obj(ov[k])) at[k] = ov[k]; else delete at[k]; } }); }   // 3110 (simulação): vale a decisão local; fora da simulação o overlay é vazio
  const donos = {};
  ps.forEach((p) => { const d = at["dp_r" + p]; if (obj(d) && d.kitId) donos[p] = { kitId: String(d.kitId), rev: String(d.revendedora || ""), ts: Number(d.recebidoEm) || 0 }; });
  const faltam = ps.filter((p) => !donos[p]);
  if (comLancamento && faltam.length) {
    const q = await consulta("select e.key k, e.value->>'nome' nome, l->>'pid' pid, l->>'pedidoTs' ts from sorelly.estado_modulo m cross join lateral jsonb_each(m.conteudo) e cross join lateral jsonb_array_elements(case when jsonb_typeof(e.value->'linhas') = 'array' then e.value->'linhas' else '[]'::jsonb end) l where m.modulo = 'pag' and left(e.key, 8) = 'lf_LFR_P' and l->>'pid' = any($1::text[])", [faltam]);
    const lfs = {}; q.rows.forEach((x) => { (lfs[x.k] = lfs[x.k] || { nome: x.nome, pids: [], ts: {} }).pids.push(String(x.pid)); lfs[x.k].ts[String(x.pid)] = Number(x.ts) || 0; });
    { const ov = overlayDe("pag"); Object.keys(ov).forEach((k) => { if (!k.startsWith("lf_LFR_P")) return; if (obj(ov[k])) { const tsO = {}; lista(ov[k].linhas).forEach((l) => { if (obj(l) && l.pid) tsO[String(l.pid)] = Number(l.pedidoTs) || 0; }); lfs[k] = { nome: ov[k].nome, pids: Object.keys(tsO), ts: tsO }; } else delete lfs[k]; }); }   // 3110: vale a decisão local
    Object.keys(lfs).forEach((k) => { lfs[k].pids.forEach((p) => { if (faltam.includes(p) && !donos[p]) donos[p] = { kitId: k.slice(8), rev: String(lfs[k].nome || ""), ts: lfs[k].ts[p] || 0 }; }); });
  }
  return donos;
}
