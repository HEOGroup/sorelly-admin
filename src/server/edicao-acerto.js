// EDITAR ACERTO, lado do SERVIDOR (Marcus, 08/12/2026). Regras em apps/montagem/domain/edicao-acerto.js (a mesma peça do teste scripts/testar-edicao-acerto.mjs).
// Quem edita (20/12/2026): a lista individual em qualquer etapa e a equipe do setor Financeiro só na Conferência e com a vez do acerto (domain/permissao-editar-acerto.js, conferido aqui). UMA gravação para o acerto inteiro: lançamento (lf_), pedidos do Direcionar (dp_) e auditoria de valor (ac_) entram juntos ou nada entra.
// Nunca confirma, baixa ou abate; parte confirmada não é tocada. Sem motivo digitado: o histórico é automático. Gravação comum não desfaz a edição: ver protegerEdicaoAcerto em gravarModulo.
import { consulta } from "@/server/db";
import { gravarModulo } from "@/server/estado-modulo";
import { ativo as simulando, overlayDe, registrarSaldoPr, sobrepor } from "@/server/decisoes-3110";
import { creditoExterna, ehProdPecas } from "@/apps/montagem/domain/pf";
import { aplicarSaldosPr } from "@/apps/montagem/domain/saldo-externa";
import { pfDaEdicao } from "@/apps/montagem/domain/edicao-pf";
import { ehMarcus, NOME_MARCUS } from "@/apps/montagem/domain/correcao-valor";
import { aplicarEdicaoAcerto, trocarContaParte, aplicarEdicaoFora, aplicarExclusoes, foraDoLancamento, semLancamento } from "@/apps/montagem/domain/edicao-acerto";
import { rotuloDestino } from "@/apps/montagem/lib/nome-conta";
import { permissaoEditarAcerto, nomeDoEditor, etapaServidor, guardaEditarAcerto, MOTIVOS_EDITAR } from "@/apps/montagem/domain/permissao-editar-acerto";
import { lerTravas } from "@/server/direcionador";

const falha = (msg, statusCode) => Object.assign(new Error(msg), { statusCode });
const URL_OK = /^(data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+|\/api\/arquivo\/ar_[a-f0-9]{32}\.(jpg|png|webp|gif|pdf))$/;
const marca = (lf) => JSON.stringify((lf && lf.linhas) || null);
const TIPOS_TROCA = ["CNPJ", "FAMILIA", "FORNECEDOR", "REPRESENTANTE", "PRESTADOR"];   // tipos do cadastro de destinos (TIPOS_DESTINO em domain/controle-pagamentos.js)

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

// 10/12/2026 (Excluir): todos os pedidos do acerto (também os que não são linha do lançamento) e os outros lançamentos do mesmo acerto
async function doAcerto(lf) {
  const ov = overlayDe("pag"), intId = String(lf.internoId || ""), kit = String(lf.pedidoRep || ""), todos = {}, outrosLf = [];
  if (!intId && !kit) return { todos, outrosLf };
  const meu = (k, v) => !!v && (k.startsWith("dp_") ? (intId ? v.internoId === intId : v.kitId === kit && v.origem === "rep") : (intId ? v.internoId === intId : v.pedidoRep === kit || v.repAcertoId === kit));
  const r = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and left(e.key, 3) in ('dp_', 'lf_') and (case when $1 <> '' then e.value->>'internoId' = $1 else (e.value->>'kitId' = $2 or e.value->>'pedidoRep' = $2 or e.value->>'repAcertoId' = $2) end)", [intId, kit]);
  const juntos = {}; r.rows.forEach((x) => { juntos[x.key] = x.value; }); Object.keys(ov).forEach((k) => { if (k in juntos || meu(k, ov[k])) juntos[k] = ov[k]; });
  Object.keys(juntos).forEach((k) => { const v = juntos[k]; if (!meu(k, v)) return; if (k.startsWith("dp_")) todos[k] = v; else if (v.id !== lf.id) outrosLf.push(v); });
  return { todos, outrosLf };
}

// NEGOCIAÇÕES (08/12/2026, Marcus): a edição mudou a conta ou o valor de um Pix que já abatia um fornecedor ou prestador → o abatimento acompanha
// (domain/edicao-pf.js: valor novo, retirada com histórico ou lançamento novo pelo mesmo caminho da confirmação; nunca em dobro). Gravação À PARTE, depois do pag:
// falha aqui não desfaz a edição; o aviso volta para a tela e o log registra. Na 3110 (simulação) a decisão fica no lote local de Negociações (decisoes-3110.js).
const diaSP = (ts) => new Date(ts - 3 * 3600e3).toISOString().slice(0, 10);
export async function sincNegociacoes(antesPorPid, depoisPorPid, ts, extraOuQuem) {
  const extra = extraOuQuem && typeof extraOuQuem === "object" ? extraOuQuem : null, por = typeof extraOuQuem === "string" && extraOuQuem ? extraOuQuem : (extra && extra.por) || NOME_MARCUS;   // a troca de conta manda quem fez; o Editar acerto manda os dados da edição
  const A = {}, D = {};
  Object.keys(depoisPorPid || {}).forEach((pid) => { const d = depoisPorPid[pid]; if (!d || !d.id) return; D[d.id] = d; if (antesPorPid && antesPorPid[pid]) A[d.id] = antesPorPid[pid]; });
  if (!Object.keys(D).length && !(extra && extra.lfId)) return [];
  const cp = ((await consulta("select conteudo from sorelly.estado_modulo where modulo = 'cp'")).rows[0] || {}).conteudo || {};
  let mud = [], saldos = [];
  await gravarModulo("pf", {}, "chaves", por + " · edição do acerto", (guardado, novo) => {
    const base = sobrepor("pf", guardado), r = pfDaEdicao(base, cp, A, D, Object.assign({ por, data: diaSP(ts) }, extra || {}));
    mud = r.mud; if (!mud.length) return novo;
    // SALDO CREDOR DA PRODUÇÃO EXTERNA (08/12/2026): só o efeito DESTA edição (excedente depois − antes) vai para pr.saldoExterna, a única origem
    saldos = (r.pf.fornecedores || []).filter((f) => ehProdPecas(f)).map((f) => ({ f, d: Math.round((creditoExterna(r.pf, f) - creditoExterna(base, f)) * 100) / 100 }))
      .filter((x) => Math.abs(x.d) >= 0.01).map((x) => ({ id: "edicao|" + ts + "|" + x.f.id, func: x.f.nome, valor: x.d, motivo: (x.d > 0 ? "Pix enviado a mais" : "Pix a mais desfeito") + " na edição do acerto (" + diaSP(ts) + ")", por, em: diaSP(ts) }));
    return { ...novo, lancamentos: r.pf.lancamentos, pedidos: r.pf.pedidos, seq: r.pf.seq, ...(extra && extra.excluidas && extra.excluidas.length || Object.values(D).some((d) => d.status === "cancelado") ? { mqPassadas: r.pf.mqPassadas } : {}) };
  });
  if (saldos.length) {
    if (simulando()) registrarSaldoPr(saldos);   // 3110: a gravação volta; a decisão fica no lote local da Produção
    else await gravarModulo("pr", {}, "chaves", por + " · edição do acerto", (guardado, novo) => ({ ...novo, ...aplicarSaldosPr(guardado, saldos).pr }));
    mud = mud.concat(saldos.map((x) => "Produção: saldo de " + x.func + " " + (x.valor > 0 ? "+" : "−") + " R$ " + Math.abs(x.valor).toFixed(2).replace(".", ",")));
  }
  return mud;
}

// VEZ DO ACERTO (20/12/2026, Marcus): a mesma trava do botão Assumir (server/direcionador.js). O servidor monta as chaves deste acerto (as mesmas da tela: kit, atendimento ou pedido)
// e lê quem está com ele. A chave que a tela manda (b.vez) só entra se for deste acerto; a do kit de um acerto de representante só a tela conhece (acertosConsignado).
async function vezDoAcerto(eu, b, lf, pedidos, dpId) {
  const chaves = new Set(), poe = (k) => { if (k) chaves.add(String(k)); };
  if (lf.internoId) poe("I" + lf.internoId);
  if (lf.pedidoRep) poe("K" + lf.pedidoRep);
  if (lf.id) poe("AUTO_" + lf.id);
  poe(dpId);
  Object.values(pedidos).forEach((d) => { if (!d) return; poe(d.id); if (d.origem === "rep" && d.kitId) poe("K" + d.kitId); if (d.internoId) poe("I" + d.internoId); });
  const vez = String((b && b.vez) || ""), kit = /^K./.test(vez) ? vez.slice(1) : "";
  if (kit && (lf.repAcertoId || lf.id === "LFR_P" + kit || lf.id === "LFR_" + kit)) poe(vez);
  const tr = await lerTravas([...chaves], eu);
  let minha = false, outro = "";
  Object.values(tr).forEach((x) => { if (x.minha) minha = true; else outro = outro || x.por || "Outra pessoa"; });
  return { minha, outro };
}

export async function editarAcerto(eu, b) {
  if (!permissaoEditarAcerto(eu).conferencia) throw falha(MOTIVOS_EDITAR.semPermissao, 403);   // 19/12/2026 (Marcus): lista central de contas, por id oficial. 20/12/2026: mais a equipe do setor Financeiro (só na Conferência; etapa e vez conferidas abaixo, com o acerto lido)
  const NOME_EDITOR = nomeDoEditor(eu);   // o histórico mostra quem editou de verdade (antes era sempre o nome do Marcus)
  const id = String((b && b.lfId) || ""), dpId = String((b && b.dpId) || ""), semLf = !id;   // 11/12/2026: acerto sem lançamento vem pelo pedido (dpId)
  if (!/^[A-Za-z0-9_-]{2,60}$/.test(semLf ? dpId : id)) throw falha("Lançamento inválido.", 400);
  const linhas = b && Array.isArray(b.linhas) ? b.linhas : null; if (!linhas || linhas.length > 60) throw falha("Edição inválida.", 400);
  const foraEd = b && Array.isArray(b.foraEdit) ? b.foraEdit.slice(0, 40) : [];
  linhas.concat(foraEd).forEach((r) => (Array.isArray(r && r.compNovo) ? r.compNovo : []).forEach((c) => { if (!c || !URL_OK.test(String(c.url || ""))) throw falha("Arquivo inválido: use foto (JPG, PNG, WEBP) ou PDF.", 400); }));
  const fora = b && Array.isArray(b.fora) ? b.fora.slice(0, 40).map(String) : [];
  const key = "lf_" + id, dpKey = "dp_" + dpId;
  let c, dpBase = null;
  if (semLf) {
    const ov = overlayDe("pag");
    if (dpKey in ov) dpBase = ov[dpKey] || null;
    else { const q = await consulta("select conteudo->$1 as v from sorelly.estado_modulo where modulo = 'pag'", [dpKey]); dpBase = (q.rows[0] && q.rows[0].v) || null; }
    if (!dpBase) throw falha("Pagamento não encontrado.", 404);
    c = { lf: semLancamento(dpBase), dps: {}, chaves: {} };
  } else { c = await ler(key); if (!c.lf) throw falha("Lançamento não encontrado.", 404); }
  const antes = marca(c.lf), ts = Date.now();
  const ac = await doAcerto(c.lf); if (semLf) ac.todos[dpKey] = dpBase;
  // 20/12/2026 (Marcus): etapa e vez conferidas AQUI, com o que está gravado. Equipe do Financeiro: só na Conferência e com o Assumir. Ninguém edita o acerto que está com outra pessoa.
  const pedidosAc = { ...ac.todos }; Object.keys(c.dps).forEach((pid) => { pedidosAc[c.chaves[pid] || "dp_r" + pid] = c.dps[pid]; });
  const guarda = guardaEditarAcerto(eu, etapaServidor(c.lf, Object.values(pedidosAc)), await vezDoAcerto(eu, b, c.lf, pedidosAc, dpId));
  if (!guarda.ok) throw falha(guarda.erro, guarda.status);
  const itensFora = foraDoLancamento(c.lf, Object.values(ac.todos), ac.outrosLf), escolhidos = itensFora.filter((x) => fora.includes(x.chave));
  if (escolhidos.length !== new Set(fora).size) throw falha("O pagamento mudou enquanto a edição era feita. Atualize a tela e tente de novo.", 409);
  const r = semLf ? { ok: true, igual: true, lf: c.lf, dps: {}, auds: {}, resumo: [] } : aplicarEdicaoAcerto(c.lf, c.dps, { linhas }, { por: NOME_EDITOR, ts, outros: itensFora.length - escolhidos.length });
  if (!r.ok) throw falha(r.erro, 422);
  if (semLf && escolhidos.length && escolhidos.length >= itensFora.length) throw falha("O acerto não pode ficar sem nenhum pagamento. Use o Cancelar do pedido se for o caso.", 422);
  const editados = foraEd.filter((e) => e && !fora.includes(String(e.chave)));
  if (r.igual && !escolhidos.length && !editados.length) return { ok: true, igual: true };
  const depois = {}; Object.keys(r.dps).forEach((pid) => { depois[c.chaves[pid] || "dp_r" + pid] = r.dps[pid]; });
  const excluidas = r.excluidas || [], x = aplicarExclusoes(r.lf, { ...ac.todos, ...depois }, { por: NOME_EDITOR, ts, excluidas, mapa: r.mapa || {}, itens: escolhidos });
  Object.assign(depois, x.dps);
  const f = aplicarEdicaoFora({ ...ac.todos, ...depois }, itensFora, editados, { por: NOME_EDITOR, ts });
  if (!f.ok) throw falha(f.erro, 422);
  Object.assign(depois, f.dps);
  const chegou = semLf ? { ...depois } : { [key]: x.lf, ...depois };
  Object.keys(r.auds).forEach((pid) => { chegou["ac_" + pid] = r.auds[pid]; });
  // alteração concorrente: se o lançamento (ou, sem lançamento, o pedido) mudou entre a leitura e a gravação, nada é gravado
  const marcaDp = (d) => JSON.stringify(d ? [d.status, d.valor, d.pagos || null] : null);
  const ajustar = (guardado, novo) => {
    const mudou = semLf ? !!guardado[dpKey] && !(dpKey in overlayDe("pag")) && marcaDp(guardado[dpKey]) !== marcaDp(dpBase) : marca(guardado[key]) !== antes;
    if (mudou) throw falha("O acerto mudou enquanto a edição era feita. Atualize a tela e tente de novo.", 409);
    return novo;
  };
  const saida = { correcaoServidor: true, comprovanteServidor: true, edicaoAcerto: true };
  await gravarModulo("pag", chegou, "chaves", String(eu.id), ajustar, saida);
  const itens = {}; Object.keys(chegou).forEach((k) => { if (!k.startsWith("ac_")) itens[k] = (saida.devolver && k in saida.devolver) ? saida.devolver[k] : chegou[k]; });   // arquivo novo vira link /api/arquivo ao gravar
  let negociacoes = [];
  const dpsAntes = { ...ac.todos }; Object.keys(c.dps).forEach((pid) => { dpsAntes[c.chaves[pid]] = c.dps[pid]; });
  try { negociacoes = await sincNegociacoes(dpsAntes, depois, ts, { lfId: id, internoId: c.lf.internoId || "", excluidas, mapa: r.mapa || {}, por: NOME_EDITOR }); }   // 20/12/2026: Negociações registra quem editou de verdade
  catch (e) { console.warn("[edição → Negociações] " + id + ": " + ((e && e.message) || e)); negociacoes = ["Negociações NÃO foi atualizada (" + ((e && e.message) || e) + "): avise o financeiro."]; }
  return { ok: true, resumo: r.resumo.concat(x.resumo, f.resumo, negociacoes), itens, negociacoes };
}

// TROCAR A CONTA DO PAGAMENTO (Financeiro, 09/12/2026). Regra em domain/edicao-acerto.js › trocarContaParte (teste: scripts/testar-edicao-acerto.mjs).
// Quem: Diretoria (perfil ADMIN) ou conta com o setor Financeiro; nunca conta de representante. Só Pix, só pagamento NÃO confirmado, uma parte por vez.
// A conta nova é montada AQUI, pelo cadastro de destinos (cp.destinos ativo, de qualquer tipo desde 10/12/2026) e pelo mesmo rótulo do Direcionar (rotuloDestino): a tela não escolhe o texto gravado.
// UMA gravação: lançamento (lf_) e pedido do Direcionar (dp_) juntos. Registro: contaHist {ts, por, porId, de, para} na parte e no pedido; contaOriginal = o que a representante marcou.
export function podeTrocarConta(eu) {
  if (!eu || eu.repCod) return false;
  return eu.perfil === "ADMIN" || (eu.setores || []).includes("financeiro") || ehMarcus(eu);
}
export async function trocarContaPagamento(eu, b) {
  if (!podeTrocarConta(eu)) throw falha("Só o Financeiro troca a conta de um pagamento.", 403);
  const id = String((b && b.lfId) || ""); if (!/^[A-Za-z0-9_-]{2,60}$/.test(id)) throw falha("Lançamento inválido.", 400);
  const pid = String((b && b.pid) || ""); if (!/^[A-Za-z0-9_-]{2,60}$/.test(pid)) throw falha("Pagamento inválido.", 400);
  const j = Math.floor(Number(b && b.j) || 0); if (j < 0 || j > 20) throw falha("Pagamento inválido.", 400);
  const destinoId = String((b && b.destinoId) || ""), cta = String((b && b.conta) || "").slice(0, 80);
  if (!destinoId) throw falha("Escolha a conta certa.", 400);
  const cp = ((await consulta("select conteudo from sorelly.estado_modulo where modulo = 'cp'")).rows[0] || {}).conteudo || {};
  // 10/12/2026 (Leonardo: "aqui tem que ter todas as contas"): qualquer destino ativo do cadastro (empresa, família, fornecedor, representante, prestador). Conta da empresa continua exigindo a conta bancária.
  const d = (cp.destinos || []).find((x) => x && String(x.id) === destinoId && x.ativo && TIPOS_TROCA.includes(x.tipo));
  if (!d) throw falha("Conta não encontrada no cadastro de contas.", 422);
  if (d.tipo === "CNPJ" && !cta) throw falha("Escolha a conta certa.", 400);
  const conta = { id: d.id, cta, rot: rotuloDestino(d, cta) };
  const key = "lf_" + id, c = await ler(key); if (!c.lf) throw falha("Lançamento não encontrado.", 404);
  const antes = marca(c.lf), ts = Date.now(), por = String(eu.nome || eu.id || "");
  const r = trocarContaParte(c.lf, c.dps[pid] || null, { pid, j }, conta, { por, porId: eu.id, ts });
  if (!r.ok) throw falha(r.erro, 422);
  if (r.igual) return { ok: true, igual: true };
  const chegou = { [key]: r.lf }; if (r.dp) chegou[c.chaves[pid] || "dp_r" + pid] = r.dp;
  const ajustar = (guardado, novo) => { if (marca(guardado[key]) !== antes) throw falha("O acerto mudou enquanto a troca era feita. Atualize a tela e tente de novo.", 409); return novo; };
  const saida = { correcaoServidor: true, trocaConta: true };
  await gravarModulo("pag", chegou, "chaves", String(eu.id), ajustar, saida);
  const itens = {}; Object.keys(chegou).forEach((k) => { itens[k] = (saida.devolver && k in saida.devolver) ? saida.devolver[k] : chegou[k]; });
  // o Pix que abatia um fornecedor ou prestador acompanha a conta nova (mesmo caminho da edição do acerto); falha aqui não desfaz a troca
  let negociacoes = [];
  if (r.dp && c.dps[pid]) {
    try { negociacoes = await sincNegociacoes({ [pid]: c.dps[pid] }, { [pid]: r.dp }, ts, por); }
    catch (e) { console.warn("[troca de conta → Negociações] " + id + ": " + ((e && e.message) || e)); negociacoes = ["Negociações NÃO foi atualizada (" + ((e && e.message) || e) + "): avise a direção."]; }
  }
  return { ok: true, de: r.de, para: r.para, itens, negociacoes };
}
