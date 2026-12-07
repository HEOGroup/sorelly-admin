// REGISTRO DE DECISÕES DA 3110 (Marcus, 05/12/2026). Só funciona com SIMULACAO_ACERTOS=1 (a 3110). Na 3000 nada disto roda.
// Problema: na simulação o banco desfaz toda gravação; a decisão manual (confirmar, corrigir conta, agrupar, rejeitar, direcionar) sumia ao recarregar.
// Solução simples: o que o PUT do módulo "pag" gravaria fica num arquivo FORA do Git e FORA do banco (overlay por chave) e é devolvido por cima nas leituras.
// O arquivo tem também o REGISTRO (quem, quando, ação, valor antes e depois, e se já foi gravado na 3000). Nada é copiado para a produção daqui:
// no fim, o lote vira um relatório e só vai para a 3000 pelo fluxo oficial, com ordem do Marcus.
import fs from "node:fs";
import path from "node:path";
import { aplicarLotePf } from "./lote-pf.js";

const MODULOS = ["pag", "rpf", "dpc", "nac"];   // nac (07/12/2026): número do acerto (src/server/numero-acerto.js); na 3110 o contador fica só aqui   // dpc (07/12/2026): só a chave ca2 (configuração das Contas Automáticas 2.0 em homologação), num arquivo À PARTE (ARQ_CA2): não entra no overlay nem no registro do lote   // rpf (05/12/2026): só as chaves ax_ (acerto da representante ajustado pelo admin, ex.: exceção histórica autorizada); ver PREFIXO_RPF   // chaves por item (lf_, dp_...): pequenas e sem conflito com o que a produção grava em outras chaves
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
export const overlayDe = (modulo) => (!ativo(modulo) ? {} : modulo === "dpc" ? lerCa2() : ler().overlay[modulo] || {});
// junta as decisões por cima do que veio do banco (a decisão da 3110 vale)
// LOTE DE NEGOCIAÇÕES NA 3110 (06/12/2026): o módulo pf não tem overlay por chave (lancamentos é uma lista só). As regularizações autorizadas ficam num arquivo de lote
// fora do Git e entram por cima da LEITURA, registro a registro (aplicarLotePf é idempotente). Nada é gravado; a produção só recebe pelo script, com ordem do Marcus.
const ARQ_LOTE_PF = () => process.env.LOTE_PF_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/pf-lote-3110.json";
function comLotePf(conteudo) {
  if (String(process.env.SIMULACAO_ACERTOS || "").trim() !== "1" || !conteudo || !Array.isArray(conteudo.lancamentos)) return conteudo;
  try { const lote = JSON.parse(fs.readFileSync(ARQ_LOTE_PF(), "utf8")); return aplicarLotePf(conteudo, lote).pf; } catch { return conteudo; }
}
export function sobrepor(modulo, conteudo) {
  if (modulo === "pf") return comLotePf(conteudo);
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
export function registrar(modulo, mudou, guardado, por) {
  if (!ativo(modulo)) return;
  if (modulo === "dpc") { if ("ca2" in mudou) { const f = ARQ_CA2(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify({ ca2: mudou.ca2, em: new Date().toISOString(), por: por || "" })); fs.renameSync(f + ".tmp", f); } return; }
  const d = ler(), ov = (d.overlay[modulo] = d.overlay[modulo] || {}), ts = new Date().toISOString();
  Object.keys(mudou).forEach((k) => {
    if (modulo === "rpf" && !k.startsWith(PREFIXO_RPF)) return;
    const antes = k in ov ? ov[k] : guardado[k];
    if (antes !== undefined && ok(antes) === ok(mudou[k])) return;
    ov[k] = mudou[k];
    d.registro.push({ ts, modulo, chave: k, acao: acaoDe(k, antes, mudou[k]), por: nomeDe(mudou[k]) || por || "", antes: antes === undefined ? null : antes, depois: mudou[k], base: guardado[k] === undefined ? null : ok(guardado[k]).length, gravadaNa3000: false });
  });
  gravar(d);
}
