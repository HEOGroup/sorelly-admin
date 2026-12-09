// EDITAR ACERTO, lado do SERVIDOR (Marcus, 08/12/2026). Regras em apps/montagem/domain/edicao-acerto.js (a mesma peça do teste scripts/testar-edicao-acerto.mjs).
// Só a conta do Marcus (pessoaId 16, conferido aqui). UMA gravação para o acerto inteiro: lançamento (lf_), pedidos do Direcionar (dp_) e auditoria de valor (ac_) entram juntos ou nada entra.
// Nunca confirma, baixa ou abate; parte confirmada continua confirmada (editar não a confirma de novo). Sem motivo digitado: o histórico é automático. Gravação comum não desfaz a edição: ver protegerEdicaoAcerto em gravarModulo.
import { consulta } from "@/server/db";
import { gravarModulo } from "@/server/estado-modulo";
import { ativo as simulando, overlayDe, registrarSaldoPr, sobrepor } from "@/server/decisoes-3110";
import { creditoExterna } from "@/apps/montagem/domain/pf";
import { aplicarSaldosPr } from "@/apps/montagem/domain/saldo-externa";
import { pfDaEdicao } from "@/apps/montagem/domain/edicao-pf";
import { ehMarcus, NOME_MARCUS } from "@/apps/montagem/domain/correcao-valor";
import { aplicarEdicaoAcerto } from "@/apps/montagem/domain/edicao-acerto";

const falha = (msg, statusCode) => Object.assign(new Error(msg), { statusCode });
const URL_OK = /^(data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+|\/api\/arquivo\/ar_[a-f0-9]{32}\.(jpg|png|webp|gif|pdf))$/;
const marca = (lf) => JSON.stringify((lf && lf.linhas) || null);

// lançamento e pedidos (pelo código pid de cada linha), olhando o banco E as decisões da 3110
async function ler(key) {
  const ov = overlayDe("pag");
  let lf = null;
  if (key in ov) lf = ov[key] || null;
  else { const r = await consulta("select conteudo->$1 as v from sorelly.estado_modulo where modulo = 'pag'", [key]); lf = (r.rows[0] && r.rows[0].v) || null; }
  if (!lf) return { lf: null, dps: {}, chaves: {} };
  const pids = (lf.linhas || []).map((l) => l && l.pid && String(l.pid)).filter(Boolean), dps = {}, chaves = {};
  if (pids.length) {
    const r = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and left(e.key, 3) = 'dp_' and e.value->>'pid' = any($1::text[])", [pids]);
    r.rows.forEach((x) => { dps[String(x.value.pid)] = x.value; chaves[String(x.value.pid)] = x.key; });
    Object.keys(ov).forEach((k) => { const v = ov[k]; if (!k.startsWith("dp_")) return; if (v && pids.includes(String(v.pid))) { dps[String(v.pid)] = v; chaves[String(v.pid)] = k; } else if (!v) { const p = Object.keys(chaves).find((q) => chaves[q] === k); if (p) { delete dps[p]; delete chaves[p]; } } });
  }
  return { lf, dps, chaves };
}

// NEGOCIAÇÕES (08/12/2026, Marcus): a edição mudou a conta ou o valor de um Pix que já abatia um fornecedor ou prestador → o abatimento acompanha
// (domain/edicao-pf.js: valor novo, retirada com histórico ou lançamento novo pelo mesmo caminho da confirmação; nunca em dobro). Gravação À PARTE, depois do pag:
// falha aqui não desfaz a edição; o aviso volta para a tela e o log registra. Na 3110 (simulação) a decisão fica no lote local de Negociações (decisoes-3110.js).
const diaSP = (ts) => new Date(ts - 3 * 3600e3).toISOString().slice(0, 10);
export async function sincNegociacoes(antesPorPid, depoisPorPid, ts) {
  const A = {}, D = {};
  Object.keys(depoisPorPid || {}).forEach((pid) => { const d = depoisPorPid[pid]; if (!d || !d.id) return; D[d.id] = d; if (antesPorPid && antesPorPid[pid]) A[d.id] = antesPorPid[pid]; });
  if (!Object.keys(D).length) return [];
  const cp = ((await consulta("select conteudo from sorelly.estado_modulo where modulo = 'cp'")).rows[0] || {}).conteudo || {};
  let mud = [], saldos = [];
  await gravarModulo("pf", {}, "chaves", NOME_MARCUS + " · edição do acerto", (guardado, novo) => {
    const base = sobrepor("pf", guardado), r = pfDaEdicao(base, cp, A, D, { por: NOME_MARCUS, data: diaSP(ts) });
    mud = r.mud; if (!mud.length) return novo;
    // SALDO CREDOR DA PRODUÇÃO EXTERNA (08/12/2026): só o efeito DESTA edição (excedente depois − antes) vai para pr.saldoExterna, a única origem
    saldos = (r.pf.fornecedores || []).filter((f) => f.cat === "Produção externa").map((f) => ({ f, d: Math.round((creditoExterna(r.pf, f) - creditoExterna(base, f)) * 100) / 100 }))
      .filter((x) => Math.abs(x.d) >= 0.01).map((x) => ({ id: "edicao|" + ts + "|" + x.f.id, func: x.f.nome, valor: x.d, motivo: (x.d > 0 ? "Pix enviado a mais" : "Pix a mais desfeito") + " na edição do acerto (" + diaSP(ts) + ")", por: NOME_MARCUS, em: diaSP(ts) }));
    return { ...novo, lancamentos: r.pf.lancamentos, pedidos: r.pf.pedidos, seq: r.pf.seq };
  });
  if (saldos.length) {
    if (simulando()) registrarSaldoPr(saldos);   // 3110: a gravação volta; a decisão fica no lote local da Produção
    else await gravarModulo("pr", {}, "chaves", NOME_MARCUS + " · edição do acerto", (guardado, novo) => ({ ...novo, ...aplicarSaldosPr(guardado, saldos).pr }));
    mud = mud.concat(saldos.map((x) => "Produção: saldo de " + x.func + " " + (x.valor > 0 ? "+" : "−") + " R$ " + Math.abs(x.valor).toFixed(2).replace(".", ",")));
  }
  return mud;
}

export async function editarAcerto(eu, b) {
  if (!ehMarcus(eu)) throw falha("Só a conta do Marcus Hess edita os pagamentos de um acerto.", 403);
  const id = String((b && b.lfId) || ""); if (!/^[A-Za-z0-9_-]{2,60}$/.test(id)) throw falha("Lançamento inválido.", 400);
  const linhas = b && Array.isArray(b.linhas) ? b.linhas : null; if (!linhas || linhas.length > 60) throw falha("Edição inválida.", 400);
  linhas.forEach((r) => (Array.isArray(r && r.compNovo) ? r.compNovo : []).forEach((c) => { if (!c || !URL_OK.test(String(c.url || ""))) throw falha("Arquivo inválido: use foto (JPG, PNG, WEBP) ou PDF.", 400); }));
  const key = "lf_" + id, c = await ler(key); if (!c.lf) throw falha("Lançamento não encontrado.", 404);
  const antes = marca(c.lf), ts = Date.now();
  const r = aplicarEdicaoAcerto(c.lf, c.dps, { linhas }, { por: NOME_MARCUS, ts });
  if (!r.ok) throw falha(r.erro, 422);
  if (r.igual) return { ok: true, igual: true };
  const chegou = { [key]: r.lf };
  Object.keys(r.dps).forEach((pid) => { chegou[c.chaves[pid] || "dp_r" + pid] = r.dps[pid]; });
  Object.keys(r.auds).forEach((pid) => { chegou["ac_" + pid] = r.auds[pid]; });
  // alteração concorrente: se o lançamento mudou entre a leitura e a gravação, nada é gravado
  const ajustar = (guardado, novo) => { if (marca(guardado[key]) !== antes) throw falha("O acerto mudou enquanto a edição era feita. Atualize a tela e tente de novo.", 409); return novo; };
  const saida = { correcaoServidor: true, comprovanteServidor: true, edicaoAcerto: true };
  await gravarModulo("pag", chegou, "chaves", String(eu.id), ajustar, saida);
  const itens = {}; Object.keys(chegou).forEach((k) => { if (!k.startsWith("ac_")) itens[k] = (saida.devolver && k in saida.devolver) ? saida.devolver[k] : chegou[k]; });   // arquivo novo vira link /api/arquivo ao gravar
  let negociacoes = [];
  try { negociacoes = await sincNegociacoes(c.dps, r.dps, ts); }
  catch (e) { console.warn("[edição → Negociações] " + id + ": " + ((e && e.message) || e)); negociacoes = ["Negociações NÃO foi atualizada (" + ((e && e.message) || e) + "): avise o financeiro."]; }
  return { ok: true, resumo: r.resumo.concat(negociacoes), itens, negociacoes };
}
