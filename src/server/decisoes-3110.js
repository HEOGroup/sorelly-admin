// REGISTRO DE DECISÕES DA 3110 (Marcus, 05/12/2026). Só funciona com SIMULACAO_ACERTOS=1 (a 3110). Na 3000 nada disto roda.
// Problema: na simulação o banco desfaz toda gravação; a decisão manual (confirmar, corrigir conta, agrupar, rejeitar, direcionar) sumia ao recarregar.
// Solução simples: o que o PUT do módulo "pag" gravaria fica num arquivo FORA do Git e FORA do banco (overlay por chave) e é devolvido por cima nas leituras.
// O arquivo tem também o REGISTRO (quem, quando, ação, valor antes e depois, e se já foi gravado na 3000). Nada é copiado para a produção daqui:
// no fim, o lote vira um relatório e só vai para a 3000 pelo fluxo oficial, com ordem do Marcus.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
// 08/12/2026: impressão do estado OFICIAL na hora da decisão (mesma conta do scripts/lote-direcao.mjs). O lote sabe que a decisão foi tomada sobre o oficial de agora: sem conflito falso.
const canonE = (v) => (v === null || typeof v !== "object" ? JSON.stringify(v === undefined ? null : v) : Array.isArray(v) ? "[" + v.map(canonE).join(",") + "]" : "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canonE(v[k])).join(",") + "}");
export const hashEstado = (v) => crypto.createHash("sha1").update(canonE(v === undefined ? null : v)).digest("hex");
import { aplicarLotePf } from "./lote-pf.js";
import { canon, mesclar } from "./mesclar-3110.js";
import { pfReduz } from "../apps/montagem/domain/pf.js";
import { aplicarSaldosPr } from "../apps/montagem/domain/saldo-externa.js";

// mav (10/12/2026): montagens avulsas de teste na 3110, em arquivo À PARTE (ARQ_MAV): não entram no registro do lote que vai para a 3000.
const ARQ_MAV = () => process.env.MAV_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/mav-3110.json";
const lerMav = () => { try { return JSON.parse(fs.readFileSync(ARQ_MAV(), "utf8")) || {}; } catch { return {}; } };
const MODULOS = ["mav", "pag", "rpf", "dpc", "nac", "pf", "pfx", "pk", "cp"];   // cp (20/12/2026): SÓ a chave benef (beneficiários Pix), em arquivo À PARTE (ARQ_CP_BENEF), lida por cima do banco; as outras chaves do cp seguem como antes (cadastro-3110.js)   // pk (19/12/2026): formulário de preferências do app, versão enxuta só em arquivo À PARTE (ARQ_PK), lido por cima do banco   // pfx (08/12/2026): link externo da negociação (links e respostas do fornecedor), overlay por chave como o pag   // pf (08/12/2026): Negociações não tem overlay por chave; a decisão vira lote local (ARQ_PF_DEC), ver registrarPf   // nac (07/12/2026): número do acerto (src/server/numero-acerto.js); na 3110 o contador fica só aqui   // dpc (07/12/2026): só a chave ca2 (configuração das Contas Automáticas 2.0 em homologação), num arquivo À PARTE (ARQ_CA2): não entra no overlay nem no registro do lote   // rpf (05/12/2026): só as chaves ax_ (acerto da representante ajustado pelo admin, ex.: exceção histórica autorizada); ver PREFIXO_RPF   // chaves por item (lf_, dp_...): pequenas e sem conflito com o que a produção grava em outras chaves
const ARQUIVO = () => process.env.DECISOES_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/decisoes-3110.json";
export const ativo = (modulo) => String(process.env.SIMULACAO_ACERTOS || "").trim() === "1" && (!modulo || MODULOS.includes(modulo));

function ler() {
  try { const d = JSON.parse(fs.readFileSync(ARQUIVO(), "utf8")); d.overlay = d.overlay || {}; d.registro = d.registro || []; return d; }
  catch { return { versao: 1, overlay: {}, registro: [] }; }
}
function gravar(d) {
  const f = ARQUIVO(); fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(d)); fs.renameSync(tmp, f);   // troca inteira: nunca fica arquivo pela metade
}

const PREFIXO_RPF = "ax_";
// CONFIGURAÇÃO DAS CONTAS AUTOMÁTICAS 2.0 NA 3110 (07/12/2026): fica só neste arquivo local, fora do banco, fora do Git e fora do lote que vai para a 3000.
const ARQ_CA2 = () => process.env.CA2_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/ca2-3110.json";
function lerCa2() { try { const d = JSON.parse(fs.readFileSync(ARQ_CA2(), "utf8")); return d && d.ca2 ? { ca2: d.ca2 } : {}; } catch { return {}; } }
// FORMULÁRIO DE PREFERÊNCIAS NA 3110 (19/12/2026, Marcus: "Aplicar na 3110"): versão enxuta dos blocos fica só neste arquivo local, fora do banco, fora do Git. Apagar o arquivo volta ao oficial.
const ARQ_PK = () => process.env.PK_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/pk-3110.json";
function lerPk() { try { const d = JSON.parse(fs.readFileSync(ARQ_PK(), "utf8")); return d && Array.isArray(d.blocos) ? { blocos: d.blocos } : {}; } catch { return {}; } }
// BENEFICIÁRIOS PIX NA 3110 (20/12/2026, Marcus): a chave `benef` do módulo cp (domain/beneficiarios-pix.js) fica só neste arquivo local, fora do banco e fora do Git.
// Arquivo = {versao, em, por, benef:{id: vínculo}}. Guarda só o vínculo que é novo ou diferente do oficial; na leitura entra por cima do oficial, vínculo a vínculo. Apagar o arquivo volta ao oficial.
const ARQ_CP_BENEF = () => process.env.CP_BENEF_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/cp-benef-3110.json";
const ehMapa = (v) => !!v && typeof v === "object" && !Array.isArray(v);
function lerCpBenef() { try { const d = JSON.parse(fs.readFileSync(ARQ_CP_BENEF(), "utf8")); return d && ehMapa(d.benef) ? d.benef : {}; } catch { return {}; } }
function gravarCpBenef(mapa, oficial, por) {
  const of = ehMapa(oficial) ? oficial : {}, benef = {};
  Object.keys(mapa).forEach((id) => { if (ehMapa(mapa[id]) && canonE(mapa[id]) !== canonE(of[id])) benef[id] = mapa[id]; });
  const f = ARQ_CP_BENEF(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify({ versao: 1, em: new Date().toISOString(), por: String(por || ""), benef }, null, 1)); fs.renameSync(f + ".tmp", f);
}
/** base de uma chave na gravação da 3110: o que está no arquivo local por cima do oficial. Em cp.benef junta vínculo a vínculo (o oficial que o arquivo não tem continua na base); nos outros módulos vale o local inteiro, como sempre. */
export const baseDaGravacao = (modulo, chave, guardado, local) => (modulo === "cp" && chave === "benef" ? { ...(ehMapa(guardado) ? guardado : {}), ...(ehMapa(local) ? local : {}) } : local);
export const overlayDe = (modulo) => (!ativo(modulo) || modulo === "pf" ? {} : modulo === "mav" ? lerMav() :modulo === "dpc" ? lerCa2() : modulo === "pk" ? lerPk() : modulo === "cp" ? (Object.keys(lerCpBenef()).length ? { benef: lerCpBenef() } : {}) : ler().overlay[modulo] || {});
// OFICIAL MAIS NOVO VENCE (Marcus, 10/12/2026): a cada leitura oficial do pag, cada decisão local é comparada com a BASE (o oficial quando ela foi tomada).
// Oficial mudou depois → sai a parte velha da decisão (mesclar-3110.js). O que era igual ao oficial sai da sobreposição, para não voltar a cobrir uma mudança futura.
// `oficial` = valores CRUS do banco (todas as chaves ou só algumas: chave que não veio não é julgada). O histórico (registro) não é tocado; o que saiu fica em d.liberadas.
export function reconciliar(modulo, oficial) {
  if (modulo !== "pag" || !ativo(modulo) || !oficial) return 0;
  const d = ler(), ov = d.overlay.pag || {}, chaves = Object.keys(ov).filter((k) => k in oficial); if (!chaves.length) return 0;
  const base = (d.base = d.base || {}), b = (base.pag = base.pag || {}); let primeira = null;
  const baseDe = (k) => { if (k in b) return b[k]; if (!primeira) { primeira = {}; (d.registro || []).forEach((e) => { if (e.modulo === "pag" && !(e.chave in primeira)) primeira[e.chave] = e.antes; }); } return primeira[k]; };
  const ts = new Date().toISOString(); let n = 0;
  chaves.forEach((k) => {
    const o = oficial[k], r = mesclar(k, baseDe(k), ov[k], o);
    if (r === undefined || canon(r) === canon(o)) { delete ov[k]; delete b[k]; (d.liberadas = d.liberadas || []).push({ ts, chave: k }); n++; return; }
    if (!(k in b) || canon(b[k]) !== canon(o)) { ov[k] = r; b[k] = o === undefined ? null : o; n++; }
  });
  if (n) gravar(d);
  return n;
}
// leitura de tela: primeiro atualiza a sobreposição com o oficial lido, depois junta
export const sobreporOficial = (modulo, oficial) => { reconciliar(modulo, oficial); return sobrepor(modulo, oficial); };

// junta as decisões por cima do que veio do banco (a decisão da 3110 vale)
// LOTE DE NEGOCIAÇÕES NA 3110 (06/12/2026): o módulo pf não tem overlay por chave (lancamentos é uma lista só). As regularizações autorizadas ficam num arquivo de lote
// fora do Git e entram por cima da LEITURA, registro a registro (aplicarLotePf é idempotente). Nada é gravado; a produção só recebe pelo script, com ordem do Marcus.
const ARQ_LOTE_PF = () => process.env.LOTE_PF_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/pf-lote-3110.json";
// DECISÕES DA DIREÇÃO EM NEGOCIAÇÕES NA 3110 (08/12/2026, Marcus: "preservar todas as minhas alterações legítimas na simulação"). Antes, o que a tela gravava no pf
// (confirmação, junção, troca de conta que muda o abatimento) voltava atrás com o banco. Agora cada gravação do pf na 3110 vira item deste lote local
// (mesmo formato do lote de Negociações: patch com "confere" = valor que estava no banco oficial, e novos com origemLote). Fora do Git e fora do banco;
// a produção só recebe pelo scripts/aplicar-lote-pf.mjs, com ordem do Marcus e conferência do estado oficial do momento.
const ARQ_PF_DEC = () => process.env.PF_DECISOES_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/pf-decisoes-3110.json";
function lerPfDec() {
  try { const d = JSON.parse(fs.readFileSync(ARQ_PF_DEC(), "utf8")); d.lanc = d.lanc || {}; d.lanc.patch = d.lanc.patch || []; d.lanc.novos = d.lanc.novos || []; d.registro = d.registro || []; return d; }
  catch { return { id: "direcao-3110", lanc: { patch: [], novos: [] }, registro: [] }; }
}
// depois de aplicar decisões, refaz o que toda ação de Negociações refaz (ajustes de pago a mais e parcelas pagas): a tela vê o mesmo que veria se tivesse gravado
const ressinc = (pf) => { try { const r = pfReduz({ pf }, { op: "mut", fn: () => "3110" }); return (r.patch && r.patch.pf) || pf; } catch { return pf; } };
function comLotePf(conteudo) {
  if (String(process.env.SIMULACAO_ACERTOS || "").trim() !== "1" || !conteudo || !Array.isArray(conteudo.lancamentos)) return conteudo;
  let pf = conteudo;
  try { const lote = JSON.parse(fs.readFileSync(ARQ_LOTE_PF(), "utf8")); pf = aplicarLotePf(pf, semRepetir(pf, lote)).pf; } catch { /* sem lote antigo */ }
  try { const c = lerCentral(); if (c.pf) pf = aplicarLotePf(pf, { id: c.id, ...c.pf }).pf; } catch { /* sem lote da central */ }   // central de pagamentos (09/12/2026): vínculo do id do Direcionar no lançamento que já existe
  const dec = lerPfDec();
  let mexeu = false;
  if (dec.lanc.patch.length || dec.lanc.novos.length) { const r = aplicarLotePf(pf, dec); pf = r.pf; mexeu = r.rel.aplicados.length > 0; }
  const ped = dec.ped || {};
  if (Object.keys(ped).length && Array.isArray(pf.pedidos)) { pf = { ...pf, pedidos: pf.pedidos.map((p) => (p && ped[p.id] ? { ...p, ...ped[p.id] } : p)) }; mexeu = true; }
  // MAQUININHA (10/12/2026, Excluir forma de pagamento): passada retirada ou reposicionada na 3110 sai pela operação oficial (refaz o bruto do mês)
  const mq = dec.mq || {};
  (mq.fora || []).forEach((z) => { const p = (pf.mqPassadas || []).find((x) => x.id === z.id && String(x.origemPix || "") === z.origemPix); if (!p) return; const r = pfReduz({ pf }, { op: "mq_passada_del", id: p.id, origemPix: p.origemPix, ref: p }); if (r.patch && r.patch.pf) pf = r.patch.pf; });
  if (mq.troca && Array.isArray(pf.mqPassadas)) pf = { ...pf, mqPassadas: pf.mqPassadas.map((p) => (mq.troca[p.id] && String(p.origemPix || "") === mq.troca[p.id].de ? { ...p, ...mq.troca[p.id].set } : p)) };
  if (mexeu) pf = ressinc(pf);
  return pf;
}
// 10/12/2026: item do lote antigo que o OFICIAL já registrou depois (mesmo vínculo do Direcionar num registro ativo) não entra de novo na 3110 — era lançamento e passada em dobro
function semRepetir(pf, lote) {
  const ocupado = (lista, og, id) => !!og && (pf[lista] || []).some((x) => x && !x.retirado && x.id !== id && x.origemPix === og);
  const limpa = (bloco, lista) => bloco && { ...bloco, novos: (bloco.novos || []).filter((n) => !ocupado(lista, n.origemPix)), patch: (bloco.patch || []).filter((p) => !(p.set && ocupado(lista, p.set.origemPix, p.id))) };
  return { ...lote, lanc: limpa(lote.lanc, "lancamentos"), mq: limpa(lote.mq, "mqPassadas") };
}
const parAuto = (l) => !!(l && l.auto && (l.paraChave || l.deChave));   // par automático de "pago a mais": a conta refaz sozinha, não é decisão
const CONFERE_PF = ["valor", "fornId", "chave", "retirado"];
// TRANSFERÊNCIA DE SALDO DESFEITA (08/12/2026, direção: Pontual 30/11 → 10/12): as parcelas do pedido mudam (saldo_desfazer). Só o pedido com saldoDesfeito
// novo entra no lote (parcelas + histórico); o resto dos pedidos segue o banco oficial
function registrarPedPf(mudou, guardado, por) {
  if (!Array.isArray(mudou.pedidos)) return;
  const base = new Map(((comLotePf({ ...guardado }) || {}).pedidos || []).map((p) => [p.id, p])), d = lerPfDec(); d.ped = d.ped || {}; let n = 0;
  mudou.pedidos.forEach((p) => {
    if (!p || p.ajusteChave || !Array.isArray(p.saldoDesfeito)) return;
    const b = base.get(p.id); if (b && JSON.stringify(b.saldoDesfeito || []) === JSON.stringify(p.saldoDesfeito)) return;
    d.ped[p.id] = { parcelas: p.parcelas, saldoDesfeito: p.saldoDesfeito };
    d.registro.push({ ts: new Date().toISOString(), por: por || "", acao: "desfazer-saldo", pedido: p.id, item: p.saldoDesfeito[p.saldoDesfeito.length - 1], gravadaNa3000: false }); n++;
  });
  if (!n) return;
  const f = ARQ_PF_DEC(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(d)); fs.renameSync(f + ".tmp", f);
}
// só a EDIÇÃO DO ACERTO guarda mudança de passada na 3110; o resto das passadas segue o banco oficial
function registrarMqPf(mudou, guardado, por) {
  if (!Array.isArray(mudou.mqPassadas) || !/edição do acerto/.test(String(por || ""))) return;
  const base = (comLotePf({ ...guardado }) || {}).mqPassadas || [], depois = new Map(mudou.mqPassadas.map((p) => [p.id, p])), d = lerPfDec(), ts = new Date().toISOString(); let n = 0;
  d.mq = d.mq || {}; d.mq.fora = d.mq.fora || []; d.mq.troca = d.mq.troca || {};
  base.forEach((p) => {
    const q = depois.get(p.id), og = String(p.origemPix || "");
    if (!q) { d.mq.fora.push({ id: p.id, origemPix: og }); d.registro.push({ ts, por, acao: "excluir-passada", id: p.id, antes: p, gravadaNa3000: false }); n++; return; }
    if (String(q.origemPix || "") === og && JSON.stringify(q.lf || null) === JSON.stringify(p.lf || null)) return;
    d.mq.troca[p.id] = { de: og, set: { origemPix: q.origemPix, lf: q.lf } }; d.registro.push({ ts, por, acao: "reposicionar-passada", id: p.id, gravadaNa3000: false }); n++;
  });
  if (!n) return;
  const f = ARQ_PF_DEC(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(d)); fs.renameSync(f + ".tmp", f);
}
function registrarPf(mudou, guardado, por, chegou) {
  registrarPedPf(mudou, guardado, por);
  registrarMqPf(mudou, guardado, por);
  if (!Array.isArray(mudou.lancamentos)) return;
  // 08/12/2026 (Dávila: cada "Conferir" desfazia o anterior): a tela manda só os Pix que ELA mudou ({$a:{u,r,p}}). O resto da lista vem do banco oficial,
  // que não tem as decisões da 3110; comparar a lista inteira com o lote lia isso como "desfazer". Agora só entram os ids que chegaram.
  const op = chegou && chegou.lancamentos, a = op && op.$a, tocados = a ? new Set([].concat(a.u || [], a.p || []).map((x) => x && x.id).concat(a.r || [])) : null;
  if (tocados) mudou = { ...mudou, lancamentos: mudou.lancamentos.filter((l) => l && tocados.has(l.id)) };
  const base = comLotePf({ ...guardado }), vis = new Map((base.lancamentos || []).map((l) => [l.id, l])), ofi = new Map(((guardado && guardado.lancamentos) || []).map((l) => [l.id, l]));
  const d = lerPfDec(), ts = new Date().toISOString(), j = (v) => JSON.stringify(v === undefined ? null : v); let n = 0;
  mudou.lancamentos.forEach((l) => {
    if (!l || parAuto(l)) return;
    const b = vis.get(l.id), o = ofi.get(l.id);
    if (!o) {   // não existe no banco oficial: lançamento novo (ou novo já guardado e mexido de novo)
      if (b && j(b) === j(l)) return;
      const og = l.origemLote || "3110|" + (l.origemPix || "L" + l.id), i = d.lanc.novos.findIndex((x) => x.origemLote === og || x.id === l.id), item = { ...l, origemLote: og };
      if (i >= 0) d.lanc.novos[i] = item; else d.lanc.novos.push(item);
      d.registro.push({ ts, por: por || "", acao: b ? "alterar-novo" : "novo", id: l.id, origemLote: og, valor: l.valor, fornId: l.fornId }); n++; return;
    }
    const campos = [...new Set(Object.keys(b || {}).concat(Object.keys(l)))].filter((k) => j((b || {})[k]) !== j(l[k]));
    if (!campos.length) return;
    let p = d.lanc.patch.find((x) => x.id === l.id); if (!p) { p = { id: l.id, confere: {}, set: {} }; d.lanc.patch.push(p); }
    CONFERE_PF.forEach((k) => { if (!(k in p.confere)) p.confere[k] = o[k] === undefined || o[k] === null ? "" : o[k]; });
    campos.forEach((k) => { p.set[k] = l[k] === undefined ? null : l[k]; });
    d.registro.push({ ts, por: por || "", acao: "alterar", id: l.id, campos, antes: Object.fromEntries(campos.map((k) => [k, (b || {})[k] === undefined ? null : b[k]])), depois: Object.fromEntries(campos.map((k) => [k, l[k] === undefined ? null : l[k]])), gravadaNa3000: false }); n++;
  });
  if (!n) return;
  const f = ARQ_PF_DEC(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(d)); fs.renameSync(f + ".tmp", f);
}
// PRODUÇÃO (08/12/2026): saldo credor da produção externa (pr.saldoExterna) decidido na 3110. Fica em ARQ_PR_DEC e entra pela operação oficial saldo_somar, uma vez por id (domain/saldo-externa.js).
const ARQ_PR_DEC = () => process.env.PR_DECISOES_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/pr-decisoes-3110.json";
export function lerPrDec() { try { const d = JSON.parse(fs.readFileSync(ARQ_PR_DEC(), "utf8")); d.saldos = d.saldos || []; return d; } catch { return { saldos: [] }; } }
export function registrarSaldoPr(itens) {
  const d = lerPrDec(), tem = new Set(d.saldos.map((x) => x.id)), novos = (itens || []).filter((x) => x && x.id && !tem.has(x.id));
  if (!novos.length) return 0;
  d.saldos = d.saldos.concat(novos); const f = ARQ_PR_DEC(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(d, null, 1)); fs.renameSync(f + ".tmp", f);
  return novos.length;
}
function comLotePr(conteudo) {
  if (String(process.env.SIMULACAO_ACERTOS || "").trim() !== "1" || !conteudo || typeof conteudo !== "object") return conteudo;
  const d = lerPrDec(); return d.saldos.length ? aplicarSaldosPr(conteudo, d.saldos).pr : conteudo;
}
// 3110 · Financeiro familiar (08/12/2026, Marcus): baixas manuais PREPARADAS para a direção ver antes de gravar no banco real.
// Arquivo C:/Sorelly/lote-comprovantes/ff-lote-3110.json = {dividas:[{id, prestId, valor (negativo = baixa), data, descricao, fechamento}]}; entra só na leitura e só com SIMULACAO_ACERTOS=1.
function comLoteFf(conteudo) {
  if (String(process.env.SIMULACAO_ACERTOS || "").trim() !== "1" || !conteudo || !Array.isArray(conteudo.dividas)) return conteudo;
  conteudo = comVinculosFf(conteudo);
  let d = null; try { d = JSON.parse(fs.readFileSync("C:/Sorelly/lote-comprovantes/ff-lote-3110.json", "utf8")); } catch { return conteudo; }
  const ja = new Set(conteudo.dividas.map((x) => x.id)), novos = ((d && d.dividas) || []).filter((x) => x && x.id && !ja.has(x.id));
  return novos.length ? { ...conteudo, dividas: conteudo.dividas.concat(novos) } : conteudo;
}
// CENTRAL DE PAGAMENTOS · LOTE PILOTO (09/12/2026, Marcus): C:/Sorelly/lote-comprovantes/central-lote-3110.json. Só leitura e só na 3110 (SIMULACAO_ACERTOS=1).
// pf.lanc.patch = vínculo do id do Direcionar (origemPix) no lançamento da negociação que já existe; ff.vinculos = o mesmo no Pix/repasse do Financeiro familiar (origemDirecionar).
// Idempotente: só aplica se o registro ainda confere (valor e data) e não tem outro vínculo; aplicar de novo não muda nada. Nenhum registro novo, nenhum valor muda.
const ARQ_CENTRAL = () => process.env.CENTRAL_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/central-lote-3110.json";
const igualC = (a, b) => (typeof a === "number" || typeof b === "number") ? Math.abs(Number(a) - Number(b)) < 0.005 : String(a == null ? "" : a) === String(b == null ? "" : b);
function lerCentral() { try { return JSON.parse(fs.readFileSync(ARQ_CENTRAL(), "utf8")) || {}; } catch { return {}; } }
function comVinculosFf(conteudo) {
  const vs = ((lerCentral().ff || {}).vinculos) || []; if (!vs.length) return conteudo;
  const out = { ...conteudo };
  vs.forEach((v) => { const lista = out[v.lista]; if (!Array.isArray(lista)) return; const i = lista.findIndex((x) => x && x.id === v.id); if (i < 0) return;
    const x = lista[i], conf = v.confere || {}; if (Object.keys(conf).some((k) => !igualC(x[k], conf[k]))) return; if (x.origemDirecionar && x.origemDirecionar !== v.origemDirecionar) return;
    if (out[v.lista] === conteudo[v.lista]) out[v.lista] = lista.slice(); out[v.lista][i] = { ...x, origemDirecionar: v.origemDirecionar, vinculoLote: "central-50-2026-12-09" }; });
  return out;
}
export function sobrepor(modulo, conteudo) {
  if (modulo === "pf") return comLotePf(conteudo);
  if (modulo === "ff") return comLoteFf(conteudo);
  if (modulo === "pr") return comLotePr(conteudo);
  if (!ativo(modulo)) return conteudo;
  if (modulo === "cp") { const bf = lerCpBenef(); return Object.keys(bf).length && ehMapa(conteudo) ? { ...conteudo, benef: { ...(ehMapa(conteudo.benef) ? conteudo.benef : {}), ...bf } } : conteudo; }   // beneficiários Pix: o arquivo local por cima do oficial, vínculo a vínculo
  const o = overlayDe(modulo);
  return Object.keys(o).length ? { ...(conteudo || {}), ...o } : conteudo;
}

const ok = (v) => JSON.stringify(v);
// responsável = quem conferiu (nome na decisão); sem isso, o id de quem gravou
const nomeDe = (v) => { if (!v || typeof v !== "object") return ""; let n = v.conferidoPor || ""; const rh = v.repBenef && v.repBenef.hist; if (rh && rh.length) n = rh[rh.length - 1].por || n; ((v.linhas) || []).forEach((l) => { const h = l && l.corr && l.corr.hist; if (h && h.length) n = h[h.length - 1].por || n; }); ((v.linhas) || []).forEach((l) => ((l && l.partes) || []).forEach((q) => { if (q && q.confPor) n = q.confPor; })); return n; };
function acaoDe(chave, antes, depois) {
  if (depois && depois._apagado) return chave.startsWith("dp_") ? "remover-direcionamento" : "excluir";
  if (chave.startsWith("dp_")) { const rb = (x) => ((x && x.repBenef && x.repBenef.hist) || []).length; if (rb(depois) > rb(antes)) return "corrigir-conta-representante"; const u = (x) => !!(x && x.uni && x.uni.gid); if (u(depois) && !u(antes)) return "unificar"; if (u(antes) && !u(depois)) return "desagrupar"; return "direcionar"; }
  const hc = (x) => ((x && x.linhas) || []).reduce((n, l) => n + ((l && l.corr && l.corr.hist) || []).length, 0);
  if (hc(depois) > hc(antes)) return "corrigir-valor";   // 05/12/2026: correção de valor (IA ou Marcus)
  const conf = (x) => !!(x && x.conferido);
  const nPartes = (x) => ((x && x.linhas) || []).reduce((n, l) => n + ((l && l.partes) || []).filter((p) => p && p.ok).length, 0);
  if ((conf(depois) && !conf(antes)) || nPartes(depois) > nPartes(antes)) return "confirmar";
  if ((conf(antes) && !conf(depois)) || nPartes(depois) < nPartes(antes)) return "desfazer";
  return "alterar";
}

// `mudou` = chaves que a gravação mudaria; `guardado` = valores que estavam no banco para essas chaves. Chamado dentro de gravarModulo, antes do COMMIT que vira ROLLBACK.
export function registrar(modulo, mudou, guardado, por, chegou, oficial) {
  if (!ativo(modulo) || modulo === "pk") return;   // pk: o que se mexe na tela não vira registro; a versão enxuta é só o arquivo ARQ_PK
  if (modulo === "pf") { registrarPf(mudou, guardado, por, chegou); return; }
  if (modulo === "cp") { if (mudou && ehMapa(mudou.benef)) gravarCpBenef(mudou.benef, oficial && oficial.benef, por); return; }   // cp: só os beneficiários Pix ficam aqui; nada entra no overlay nem no registro do lote
  if (modulo === "mav") { const f = ARQ_MAV(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify({ ...lerMav(), ...mudou })); fs.renameSync(f + ".tmp", f); return; }
  if (modulo === "dpc") { if ("ca2" in mudou) { const f = ARQ_CA2(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify({ ca2: mudou.ca2, em: new Date().toISOString(), por: por || "" })); fs.renameSync(f + ".tmp", f); } return; }
  const d = ler(), ov = (d.overlay[modulo] = d.overlay[modulo] || {}), ts = new Date().toISOString();
  Object.keys(mudou).forEach((k) => {
    if (modulo === "rpf" && !k.startsWith(PREFIXO_RPF)) return;
    const antes = k in ov ? ov[k] : guardado[k];
    if (antes !== undefined && ok(antes) === ok(mudou[k])) return;
    ov[k] = mudou[k];
    if (modulo === "pag" && oficial) { const bm = (d.base = d.base || {}); (bm.pag = bm.pag || {})[k] = oficial[k] === undefined ? null : oficial[k]; }   // base = o oficial sobre o qual esta decisão foi tomada
    d.registro.push({ ts, modulo, chave: k, acao: acaoDe(k, antes, mudou[k]), por: nomeDe(mudou[k]) || por || "", antes: antes === undefined ? null : antes, depois: mudou[k], base: guardado[k] === undefined ? null : ok(guardado[k]).length, oficial: hashEstado(guardado[k]), gravadaNa3000: false });
  });
  gravar(d);
}
