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
import { pfReduz } from "../apps/montagem/domain/pf.js";
import { aplicarSaldosPr } from "../apps/montagem/domain/saldo-externa.js";

// mav (10/12/2026): montagens avulsas de teste na 3110, em arquivo À PARTE (ARQ_MAV): não entram no registro do lote que vai para a 3000.
const ARQ_MAV = () => process.env.MAV_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/mav-3110.json";
const lerMav = () => { try { return JSON.parse(fs.readFileSync(ARQ_MAV(), "utf8")) || {}; } catch { return {}; } };
const MODULOS = ["mav", "pag", "rpf", "dpc", "nac", "pf", "pfx"];   // pfx (08/12/2026): link externo da negociação (links e respostas do fornecedor), overlay por chave como o pag   // pf (08/12/2026): Negociações não tem overlay por chave; a decisão vira lote local (ARQ_PF_DEC), ver registrarPf   // nac (07/12/2026): número do acerto (src/server/numero-acerto.js); na 3110 o contador fica só aqui   // dpc (07/12/2026): só a chave ca2 (configuração das Contas Automáticas 2.0 em homologação), num arquivo À PARTE (ARQ_CA2): não entra no overlay nem no registro do lote   // rpf (05/12/2026): só as chaves ax_ (acerto da representante ajustado pelo admin, ex.: exceção histórica autorizada); ver PREFIXO_RPF   // chaves por item (lf_, dp_...): pequenas e sem conflito com o que a produção grava em outras chaves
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
export const overlayDe = (modulo) => (!ativo(modulo) || modulo === "pf" ? {} : modulo === "mav" ? lerMav() : modulo === "dpc" ? lerCa2() : ler().overlay[modulo] || {});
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
  try { const lote = JSON.parse(fs.readFileSync(ARQ_LOTE_PF(), "utf8")); pf = aplicarLotePf(pf, lote).pf; } catch { /* sem lote antigo */ }
  const dec = lerPfDec();
  let mexeu = false;
  if (dec.lanc.patch.length || dec.lanc.novos.length) { const r = aplicarLotePf(pf, dec); pf = r.pf; mexeu = r.rel.aplicados.length > 0; }
  const ped = dec.ped || {};
  if (Object.keys(ped).length && Array.isArray(pf.pedidos)) { pf = { ...pf, pedidos: pf.pedidos.map((p) => (p && ped[p.id] ? { ...p, ...ped[p.id] } : p)) }; mexeu = true; }
  if (mexeu) pf = ressinc(pf);
  return pf;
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
function registrarPf(mudou, guardado, por, chegou) {
  registrarPedPf(mudou, guardado, por);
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
export function sobrepor(modulo, conteudo) {
  if (modulo === "pf") return comLotePf(conteudo);
  if (modulo === "pr") return comLotePr(conteudo);
  if (!ativo(modulo)) return conteudo;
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
export function registrar(modulo, mudou, guardado, por, chegou) {
  if (!ativo(modulo)) return;
  if (modulo === "pf") { registrarPf(mudou, guardado, por, chegou); return; }
  if (modulo === "mav") { const f = ARQ_MAV(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify({ ...lerMav(), ...mudou })); fs.renameSync(f + ".tmp", f); return; }
  if (modulo === "dpc") { if ("ca2" in mudou) { const f = ARQ_CA2(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify({ ca2: mudou.ca2, em: new Date().toISOString(), por: por || "" })); fs.renameSync(f + ".tmp", f); } return; }
  const d = ler(), ov = (d.overlay[modulo] = d.overlay[modulo] || {}), ts = new Date().toISOString();
  Object.keys(mudou).forEach((k) => {
    if (modulo === "rpf" && !k.startsWith(PREFIXO_RPF)) return;
    const antes = k in ov ? ov[k] : guardado[k];
    if (antes !== undefined && ok(antes) === ok(mudou[k])) return;
    ov[k] = mudou[k];
    d.registro.push({ ts, modulo, chave: k, acao: acaoDe(k, antes, mudou[k]), por: nomeDe(mudou[k]) || por || "", antes: antes === undefined ? null : antes, depois: mudou[k], base: guardado[k] === undefined ? null : ok(guardado[k]).length, oficial: hashEstado(guardado[k]), gravadaNa3000: false });
  });
  gravar(d);
}
