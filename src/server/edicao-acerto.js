// EDITAR ACERTO, lado do SERVIDOR (Marcus, 08/12/2026). Regras em apps/montagem/domain/edicao-acerto.js (a mesma peça do teste scripts/testar-edicao-acerto.mjs).
// Quem edita (20/12/2026): a lista individual em qualquer etapa e a equipe do setor Financeiro só na Conferência e com a vez do acerto (domain/permissao-editar-acerto.js, conferido aqui). UMA gravação para o acerto inteiro: lançamento (lf_), pedidos do Direcionar (dp_) e auditoria de valor (ac_) entram juntos ou nada entra.
// Nunca confirma, baixa ou abate; parte confirmada não é tocada. Sem motivo digitado: o histórico é automático. Gravação comum não desfaz a edição: ver protegerEdicaoAcerto em gravarModulo.
import { consulta } from "@/server/db";
import { gravarModulo } from "@/server/estado-modulo";
import { ativo as simulando, overlayDe, registrarSaldoPr, sobrepor } from "@/server/decisoes-3110";
import { creditoExterna, ehProdPecas } from "@/apps/montagem/domain/pf";
import { aplicarSaldosPr } from "@/apps/montagem/domain/saldo-externa";
import { pfDaEdicao } from "@/apps/montagem/domain/edicao-pf";
import { acertarPixJaPago } from "@/apps/montagem/domain/pix-ja-pago-fornecedor";
import { ehMarcus, NOME_MARCUS } from "@/apps/montagem/domain/correcao-valor";
import { aplicarEdicaoAcerto, trocarContaParte, aplicarEdicaoFora, aplicarExclusoes, foraDoLancamento, semLancamento } from "@/apps/montagem/domain/edicao-acerto";
import { contaDoCadastro } from "@/apps/montagem/lib/chave-da-parte";
import { comCadastro } from "@/server/cadastro-3110";
import { permissaoEditarAcerto, nomeDoEditor, etapaServidor, guardaEditarAcerto, marcaDoAcerto, MOTIVOS_EDITAR } from "@/apps/montagem/domain/permissao-editar-acerto";
import { lerTravas, pegarTrava } from "@/server/direcionador";
import { createHash } from "node:crypto";
import { juntarSemApagar } from "@/apps/montagem/lib/estado-patch";
import { extrairArquivos } from "@/server/arquivos-modulo";
import { travarPixInelegivel } from "@/server/trava-elegibilidade-pix";

const falha = (msg, statusCode) => Object.assign(new Error(msg), { statusCode });
// texto igual para o mesmo conteúdo, qualquer que seja a ordem das chaves (o jsonb do banco reordena as chaves: JSON.stringify direto não serve para comparar o que foi com o que voltou)
const canon = (v) => (Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : v && typeof v === "object" ? "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}" : JSON.stringify(v === undefined ? null : v));
const resumoDe = (v) => createHash("sha256").update(canon(v)).digest("hex").slice(0, 32);
const VIVO_DP = { direcionado: 1, agendamento: 1 };
// EXCEÇÃO DE SALDO NÃO SE HERDA NA EDIÇÃO (20/12/2026). A marca acimaDoSaldo de uma divisão é a autorização da direção para AQUELE valor. Quem edita sem ser a conta da direção
// e SOBE o Pix para o mesmo fornecedor ou prestador perde a marca: a trava de saldo (trava-saldo-fornecedor.js) confere o valor novo contra o disponível, como em qualquer Pix novo.
// Baixar ou manter o valor não mexe na marca. A conta da direção continua como era (a autorização dela vale).
function semExcecaoHerdada(antes, depois, direcao) {
  if (direcao) return;
  const soma = (d, dest) => (d && VIVO_DP[d.status] ? (d.divisoes || []).reduce((t, x) => t + (x && x.destinoId === dest ? Math.round((Number(x.valor) || 0) * 100) : 0), 0) : 0);
  Object.keys(depois).forEach((k) => {
    const d = depois[k]; if (!d || !Array.isArray(d.divisoes) || !d.divisoes.some((x) => x && x.acimaDoSaldo)) return;
    const sobe = {}; d.divisoes.forEach((x) => { if (x && x.acimaDoSaldo && x.destinoId && soma(d, x.destinoId) > soma(antes[k], x.destinoId)) sobe[x.destinoId] = 1; });
    if (Object.keys(sobe).length) depois[k] = { ...d, divisoes: d.divisoes.map((x) => { if (!x || !x.acimaDoSaldo || !sobe[x.destinoId]) return x; const y = { ...x }; delete y.acimaDoSaldo; return y; }) };
  });
}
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
    const jp = extra && extra.lf ? acertarPixJaPago(r.pf, cp, Object.values(D), extra.lf, { por, data: diaSP(ts) }) : null;   // 22/12/2026: Pix já pago (sem divisão) acompanha a conta da parte
    if (jp && jp.mud.length) { r.pf = jp.pf; r.mud = r.mud.concat(jp.mud); }
    mud = r.mud; if (!mud.length) return novo;
    // SALDO CREDOR DA PRODUÇÃO EXTERNA (08/12/2026): só o efeito DESTA edição (excedente depois − antes) vai para pr.saldoExterna, a única origem
    saldos = (r.pf.fornecedores || []).filter((f) => ehProdPecas(f)).map((f) => ({ f, d: Math.round((creditoExterna(r.pf, f) - creditoExterna(base, f)) * 100) / 100 }))
      .filter((x) => Math.abs(x.d) >= 0.01).map((x) => ({ id: "edicao|" + ts + "|" + x.f.id, func: x.f.nome, valor: x.d, motivo: (x.d > 0 ? "Pix enviado a mais" : "Pix a mais desfeito") + " na edição do acerto (" + diaSP(ts) + ")", por, em: diaSP(ts) }));
    return { ...novo, lancamentos: r.pf.lancamentos, pedidos: r.pf.pedidos, seq: r.pf.seq, ...(extra && extra.excluidas && extra.excluidas.length || Object.values(D).some((d) => d.status === "cancelado") || r.mq ? { mqPassadas: r.pf.mqPassadas } : {}), ...(r.mq && r.pf.mqFech ? { mqFech: r.pf.mqFech } : {}) };   // 22/12/2026: a diferença do brinde no cartão mexe na maquininha e no bruto do mês
  });
  if (saldos.length) {
    if (simulando()) registrarSaldoPr(saldos);   // 3110: a gravação volta; a decisão fica no lote local da Produção
    else await gravarModulo("pr", {}, "chaves", por + " · edição do acerto", (guardado, novo) => ({ ...novo, ...aplicarSaldosPr(guardado, saldos).pr }));
    mud = mud.concat(saldos.map((x) => "Produção: saldo de " + x.func + " " + (x.valor > 0 ? "+" : "−") + " R$ " + Math.abs(x.valor).toFixed(2).replace(".", ",")));
  }
  return mud;
}

// CADASTRO DAS CONTAS (22/12/2026): a conta escolhida na tela vira o texto do cadastro, a identidade e a chave Pix daquela conta (lib/chave-da-parte.js › contaDoCadastro).
// Só é lido quando a edição troca ou escolhe uma conta.
async function lerCadastroContas() {
  const r = await consulta("select modulo, conteudo from sorelly.estado_modulo where modulo = any($1::text[])", [["cp", "sc", "px", "ff", "pf", "pr", "rh"]]), m = {};
  r.rows.forEach((x) => { m[x.modulo] = comCadastro(x.modulo, x.conteudo || {}, true); });
  return { saldosContas: (m.sc && m.sc.saldosContas) || {}, px: (m.px && (m.px.px || m.px)) || {}, cp: m.cp || {}, ff: m.ff || {}, pf: m.pf || {}, pr: m.pr || {}, rh: m.rh || {} };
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
  let minha = false, outro = ""; const minhas = [];
  Object.keys(tr).forEach((k) => { const x = tr[k]; if (x.minha) { minha = true; minhas.push(k); } else outro = outro || x.por || "Outra pessoa"; });
  return { minha, outro, chaves: [...chaves], minhas };
}
// A VEZ CONFERIDA DE NOVO DENTRO DA GRAVAÇÃO (20/12/2026). Entre a conferência acima e a gravação a vez pode vencer (45 s sem renovar) e outra pessoa assumir.
// Com a linha do módulo pag já travada pela transação: outra pessoa com o acerto = 409 e nada é gravado; a vez de quem salva é RENOVADA pelo mesmo comando atômico do Assumir
// (ninguém assume no meio da gravação). Vale igual com várias instâncias do servidor: a decisão é do banco. `q` = consulta da própria transação.
async function confirmarVezNaGravacao(q, eu, vez) {
  const tr = await lerTravas(vez.chaves, eu, undefined, q);
  const outro = Object.values(tr).find((x) => !x.minha);
  if (outro) throw falha(MOTIVOS_EDITAR.outro(outro.por || "Outra pessoa"), 409);
  for (const k of vez.minhas) { const r = await pegarTrava(k, eu, undefined, q); if (!r.ok) throw falha(MOTIVOS_EDITAR.outro(r.por || "Outra pessoa"), 409); }
}

export async function editarAcerto(eu, b, segundaLeitura) {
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
  // REENVIO DO MESMO PEDIDO (20/12/2026): clique duplo, novo envio depois de timeout ou resposta perdida depois de gravar. O lançamento guarda o resumo da última edição aplicada
  // (edAcerto.op: pedido, conta e resultado). Mesmo pedido, mesma conta e lançamento ainda igual ao resultado = já foi aplicado: responde com o estado atual e NÃO aplica de novo
  // (antes, o reenvio retirava o pagamento recém-criado e criava outro: pedido cancelado a mais, histórico em dobro e, com anexo novo, o arquivo duas vezes).
  // Só Negociações é conferida de novo (os pedidos daquela edição, sem "antes": o caminho compara cada pedido com os lançamentos que ele já gerou e nunca abate em dobro): se ela falhou depois da gravação, o reenvio completa.
  const opH = semLf ? "" : resumoDe([id, linhas, foraEd, fora]), opAnt = (!semLf && c.lf.edAcerto && c.lf.edAcerto.op) || null;
  if (opAnt && opAnt.h === opH && opAnt.por === String(eu.id) && opAnt.res === resumoDe(c.lf.linhas || [])) {
    const itens = { [key]: c.lf }, tocados = {}; Object.keys(pedidosAc).forEach((k) => { itens[k] = pedidosAc[k]; if ((opAnt.dps || []).includes(k)) tocados[k] = pedidosAc[k]; });
    let neg = [];
    try { neg = await sincNegociacoes({}, tocados, ts, { lfId: id, internoId: c.lf.internoId || "", excluidas: [], mapa: {}, por: NOME_EDITOR, lf: c.lf }); }
    catch (e) { console.warn("[edição → Negociações] " + id + ": " + ((e && e.message) || e)); neg = ["Negociações NÃO foi atualizada (" + ((e && e.message) || e) + "): avise o financeiro."]; }
    let versaoAtual; try { versaoAtual = ((await consulta("select versao from sorelly.estado_modulo where modulo = 'pag'")).rows[0] || {}).versao; } catch (e) { /* a resposta segue sem a versão */ }
    return { ok: true, repetida: true, resumo: neg, itens, negociacoes: neg, versao: versaoAtual };
  }
  const vez = await vezDoAcerto(eu, b, c.lf, pedidosAc, dpId);
  const guarda = guardaEditarAcerto(eu, etapaServidor(c.lf, Object.values(pedidosAc)), vez);
  if (!guarda.ok) throw falha(guarda.erro, guarda.status);
  // TELA PARADA (20/12/2026): a tela manda a marca do lançamento que ela abriu (domain/permissao-editar-acerto.js › marcaDoAcerto). Marca diferente = o acerto mudou depois: nada é aplicado.
  if (!semLf && typeof b.base === "string" && b.base && b.base !== marcaDoAcerto(c.lf)) throw falha(MOTIVOS_EDITAR.mudou, 409);
  const itensFora = foraDoLancamento(c.lf, Object.values(ac.todos), ac.outrosLf), escolhidos = itensFora.filter((x) => fora.includes(x.chave));
  if (escolhidos.length !== new Set(fora).size) throw falha("O pagamento mudou enquanto a edição era feita. Atualize a tela e tente de novo.", 409);
  const cadastro = linhas.concat(foraEd).some((l) => l && l.conta && l.conta.id) ? await lerCadastroContas() : null, daConta = cadastro ? (conta, forma) => contaDoCadastro(cadastro, conta, forma) : null;
  const r = semLf ? { ok: true, igual: true, lf: c.lf, dps: {}, auds: {}, resumo: [] } : aplicarEdicaoAcerto(c.lf, c.dps, { linhas }, { por: NOME_EDITOR, ts, contaDoCadastro: daConta, outros: itensFora.length - escolhidos.length, pedidosDoAcerto: ac.todos });
  if (!r.ok) throw falha(r.erro, 422);
  if (semLf && escolhidos.length && escolhidos.length >= itensFora.length) throw falha("O acerto não pode ficar sem nenhum pagamento. Use o Cancelar do pedido se for o caso.", 422);
  const editados = foraEd.filter((e) => e && !fora.includes(String(e.chave)));
  if (r.igual && !escolhidos.length && !editados.length) return { ok: true, igual: true };
  const depois = {}; Object.keys(r.dps).forEach((pid) => { depois[c.chaves[pid] || "dp_r" + pid] = r.dps[pid]; }); Object.assign(depois, r.dpsChave || {});   // dpsChave: pedido do atendimento interno (sem código), da diferença do brinde
  const excluidas = r.excluidas || [], x = aplicarExclusoes(r.lf, { ...ac.todos, ...depois }, { por: NOME_EDITOR, ts, excluidas, mapa: r.mapa || {}, itens: escolhidos });
  Object.assign(depois, x.dps);
  const f = aplicarEdicaoFora({ ...ac.todos, ...depois }, itensFora, editados, { por: NOME_EDITOR, ts, contaDoCadastro: daConta });
  if (!f.ok) throw falha(f.erro, 422);
  Object.assign(depois, f.dps);
  const dpsAntes = { ...ac.todos }; Object.keys(c.dps).forEach((pid) => { dpsAntes[c.chaves[pid]] = c.dps[pid]; });
  semExcecaoHerdada(dpsAntes, depois, ehMarcus(eu));   // autorizar Pix acima do disponível continua sendo da direção: editar não herda a exceção para um valor maior
  // o resumo desta edição fica no próprio lançamento, na MESMA gravação (reenvio do mesmo pedido não é aplicado de novo: ver acima). res = como as linhas ficam depois de os arquivos novos virarem link
  const lfNovo = semLf ? null : { ...x.lf, edAcerto: { ...(x.lf.edAcerto || {}), op: { h: opH, por: String(eu.id), ts, res: resumoDe(extrairArquivos(x.lf.linhas || [], new Map())), dps: Object.keys(depois).filter((k) => { const a = dpsAntes[k], d = depois[k]; return !(a && d && JSON.stringify(a.divisoes || []) === JSON.stringify(d.divisoes || []) && a.status === d.status); }) } } };   // dps = os pedidos em que a edição mexeu na conta, no valor ou no estado (os únicos que Negociações confere)
  const chegou = semLf ? { ...depois } : { [key]: lfNovo, ...depois };
  Object.keys(r.auds).forEach((pid) => { chegou["ac_" + pid] = r.auds[pid]; });
  // alteração concorrente: se o lançamento (ou, sem lançamento, o pedido) mudou entre a leitura e a gravação, nada é gravado
  const marcaDp = (d) => JSON.stringify(d ? [d.status, d.valor, d.pagos || null] : null);
  const saida = { correcaoServidor: true, comprovanteServidor: true, edicaoAcerto: true };
  const ajustar = (guardado, novo) => {
    const mudou = semLf ? !!guardado[dpKey] && !(dpKey in overlayDe("pag")) && marcaDp(guardado[dpKey]) !== marcaDp(dpBase) : marca(guardado[key]) !== antes;
    if (mudou) {
      // clique duplo: os dois envios leram o acerto antes de qualquer um gravar. Se o que mudou foi ESTE MESMO pedido, da mesma conta, já aplicado, não é conflito: é reenvio.
      const o = !semLf && !segundaLeitura && guardado[key] && guardado[key].edAcerto && guardado[key].edAcerto.op;
      if (o && o.h === opH && o.por === String(eu.id) && o.res === resumoDe(guardado[key].linhas || [])) throw Object.assign(falha("reenvio", 409), { reenvio: true });
      throw falha("O acerto mudou enquanto a edição era feita. Atualize a tela e tente de novo.", 409);
    }
    // NADA PELA METADE (20/12/2026). As travas do módulo pag (Pix só em conta elegível, saldo do fornecedor, etapa, confirmação...) devolvem ao guardado a chave que recusam
    // e deixam o resto seguir. Numa edição isso gravava o lançamento com a conta nova e o pedido com a conta antiga, e Negociações abatia um Pix recusado.
    // Aqui, já depois de todas as travas: se QUALQUER chave da edição não ficou como a edição pediu, a transação inteira é desfeita.
    const recusadas = Object.keys(chegou).filter((k) => canon(novo[k]) !== canon(juntarSemApagar(guardado[k], chegou[k])));
    if (recusadas.length) throw Object.assign(falha("recusada", 422), { recusadas, avisos: (saida.avisos || []).slice() });
    return novo;
  };
  let versao;   // versão do módulo pag depois DESTA gravação: só cresce (linha do módulo travada). A tela usa para nunca aplicar uma resposta antiga por cima de uma nova
  try { versao = await gravarModulo("pag", chegou, "chaves", String(eu.id), ajustar, saida, (q) => confirmarVezNaGravacao(q, eu, vez)); }
  catch (e) {
    if (e && e.reenvio) return editarAcerto(eu, b, true);   // lê de novo, já com a primeira gravação feita: responde "já aplicado" (uma vez só; se mudar de novo, é conflito)
    if (!(e && e.recusadas)) throw e;
    // o motivo escrito: o aviso da trava de saldo já vem pronto; o da conta inelegível é lido de novo, sem gravar (cópias)
    let motivo = (e.avisos || []).map((a) => String(a).replace(/\s*O pedido voltou ao que estava\.\s*$/, "").replace(/[.\s]+$/, "")).join("; ");
    if (!motivo) { try { const el = await travarPixInelegivel({ query: (s, p) => consulta(s, p) }, { [key]: c.lf, ...pedidosAc }, { ...chegou }, Object.keys(chegou)); motivo = [...new Set(el.map((z) => z.motivo).filter(Boolean))].map((m) => "a conta escolhida não pode receber Pix novo (" + m + ")").join("; "); } catch (e2) { /* fica o motivo geral */ } }
    console.warn("[edição do acerto] " + (id || dpId) + ": edição de " + eu.id + " recusada inteira; travas devolveram " + e.recusadas.join(", "));
    throw falha("A edição NÃO foi gravada: " + (motivo || "uma regra de proteção do Direcionar recusou parte da alteração") + ". Nada do acerto foi alterado.", 422);
  }
  const itens = {}; Object.keys(chegou).forEach((k) => { if (!k.startsWith("ac_")) itens[k] = (saida.devolver && k in saida.devolver) ? saida.devolver[k] : chegou[k]; });   // arquivo novo vira link /api/arquivo ao gravar
  let negociacoes = [];
  try { negociacoes = await sincNegociacoes(dpsAntes, depois, ts, { lfId: id, internoId: c.lf.internoId || "", excluidas, mapa: r.mapa || {}, por: NOME_EDITOR, lf: itens[key] || r.lf }); }   // 20/12/2026: Negociações registra quem editou de verdade
  catch (e) { console.warn("[edição → Negociações] " + id + ": " + ((e && e.message) || e)); negociacoes = ["Negociações NÃO foi atualizada (" + ((e && e.message) || e) + "): avise o financeiro."]; }
  return { ok: true, resumo: r.resumo.concat(x.resumo, f.resumo, negociacoes), itens, negociacoes, versao };
}

// TROCAR A CONTA DO PAGAMENTO (Financeiro, 09/12/2026). Regra em domain/edicao-acerto.js › trocarContaParte (teste: scripts/testar-edicao-acerto.mjs).
// Quem: Diretoria (perfil ADMIN) ou conta com o setor Financeiro; nunca conta de representante. Só Pix, só pagamento NÃO confirmado, uma parte por vez.
// A conta nova é montada AQUI, pelo cadastro de destinos (cp.destinos ativo, de qualquer tipo desde 10/12/2026) e pelo mesmo texto que o Direcionar grava (contaDoCadastro): a tela não escolhe o texto gravado.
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
  const cadastro = await lerCadastroContas(), cp = cadastro.cp;
  // 10/12/2026 (Leonardo: "aqui tem que ter todas as contas"): qualquer destino ativo do cadastro (empresa, família, fornecedor, representante, prestador). Conta da empresa continua exigindo a conta bancária.
  const d = (cp.destinos || []).find((x) => x && String(x.id) === destinoId && x.ativo && TIPOS_TROCA.includes(x.tipo));
  if (!d) throw falha("Conta não encontrada no cadastro de contas.", 422);
  if (d.tipo === "CNPJ" && !cta) throw falha("Escolha a conta certa.", 400);
  const conta = { id: d.id, cta, ...contaDoCadastro(cadastro, { id: d.id, cta }, "pix") };   // 22/12/2026: a mesma regra do Editar acerto e do Direcionar
  const key = "lf_" + id, c = await ler(key); if (!c.lf) throw falha("Lançamento não encontrado.", 404);
  const antes = marca(c.lf), ts = Date.now(), por = String(eu.nome || eu.id || "");
  const r = trocarContaParte(c.lf, c.dps[pid] || null, { pid, j }, conta, { por, porId: eu.id, ts });
  if (!r.ok) throw falha(r.erro, 422);
  if (r.igual) return { ok: true, igual: true };
  const chegou = { [key]: r.lf }; if (r.dp) chegou[c.chaves[pid] || "dp_r" + pid] = r.dp;
  const ajustar = (guardado, novo) => { if (marca(guardado[key]) !== antes) throw falha("O acerto mudou enquanto a troca era feita. Atualize a tela e tente de novo.", 409); return novo; };
  const saida = { correcaoServidor: true, trocaConta: true, edicaoAcerto: true };   // 22/12/2026 (acerto 1309): sem edicaoAcerto, a trava da edição devolvia a conta antiga de um acerto que já passou pelo Editar acerto, e a tela dizia "Conta trocada". A base é conferida em ajustar
  await gravarModulo("pag", chegou, "chaves", String(eu.id), ajustar, saida);
  const itens = {}; Object.keys(chegou).forEach((k) => { itens[k] = (saida.devolver && k in saida.devolver) ? saida.devolver[k] : chegou[k]; });
  // o Pix que abatia um fornecedor ou prestador acompanha a conta nova (mesmo caminho da edição do acerto); falha aqui não desfaz a troca
  let negociacoes = [];
  if (r.dp && c.dps[pid]) {
    try { negociacoes = await sincNegociacoes({ [pid]: c.dps[pid] }, { [pid]: r.dp }, ts, { por, lf: r.lf }); }
    catch (e) { console.warn("[troca de conta → Negociações] " + id + ": " + ((e && e.message) || e)); negociacoes = ["Negociações NÃO foi atualizada (" + ((e && e.message) || e) + "): avise a direção."]; }
  }
  return { ok: true, de: r.de, para: r.para, itens, negociacoes };
}
