// PIX DIRETO PARA REPRESENTANTE MEI, lado do SERVIDOR (Marcus, 05/12/2026). Regras e contas em apps/montagem/domain/rep-mei.js.
// Dois usos: RELATÓRIO (só leitura: acha no cache de leituras os Pix cujo beneficiário é uma representante, agrupa por beneficiária e diz a situação do abatimento em Negociações)
// e TROCA DE CONTA (só a conta do Marcus, conferida no servidor): põe o Pix na representante que recebeu. Nenhum dos dois confirma pagamento nem grava em Negociações:
// o abatimento continua sendo o da ponte oficial do Direcionar (pf, op pix_dir), que não duplica lançamento manual já feito.
import { consulta } from "@/server/db";
import { gravarModulo } from "@/server/estado-modulo";
import { overlayDe } from "@/server/decisoes-3110";
import { todasLeituras } from "@/server/comprovante-leitura";
import { montarMapaRep, identificarBeneficiario, planoNegociacao, corrigirContaRep } from "@/apps/montagem/domain/rep-mei";
import { ehMarcus, NOME_MARCUS } from "@/apps/montagem/domain/correcao-valor";

const falha = (msg, statusCode) => Object.assign(new Error(msg), { statusCode });
const lerModulo = async (m) => { const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = $1", [m]); return (r.rows[0] && r.rows[0].conteudo) || {}; };
const arqDe = (u) => (/^\/api\/arquivo\/ar_/.test(u || "") ? String(u).split("/").pop() : "");
const dataLocal = (ts) => { if (!ts) return ""; const d = new Date(ts); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

// itens do módulo pag (banco + decisões da 3110 por cima)
async function itensPag() {
  const r = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and (e.key like 'dp\\_%' or e.key like 'lf\\_%')");
  const out = {}; r.rows.forEach((x) => { out[x.key] = x.value; });
  const ov = overlayDe("pag"); Object.keys(ov).forEach((k) => { if (k.startsWith("dp_") || k.startsWith("lf_")) out[k] = ov[k]; });
  return out;
}
const lfDoPid = (itens) => { const m = {}; Object.keys(itens).forEach((k) => { if (!k.startsWith("lf_")) return; ((itens[k] && itens[k].linhas) || []).forEach((l) => { if (l && l.pid) m[l.pid] = { key: k, lf: itens[k], linha: l }; }); }); return m; };
// lançamento do dp: pelo pid (pedido da representante) ou, nos Pix antigos sem pid, pelo internoId (= id do lançamento sem "LF")
const lfPorInterno = (itens) => { const m = {}; Object.keys(itens).forEach((k) => { if (!k.startsWith("lf_") || !itens[k] || !itens[k].id) return; m[String(itens[k].id).replace(/^LF/, "")] = itens[k]; }); return m; };
const arquivosDoLf = (lf) => { const s = new Set(); ((lf && lf.linhas) || []).forEach((l) => ((l && l.partes) || []).forEach((p) => { const a = arqDe(p && p.comprovante && p.comprovante.url); if (a) s.add(a); })); return [...s]; };
const arquivosDoDp = (dp, lfx) => {
  const s = new Set(); ((dp.recebimentos) || []).forEach((z) => { if (z && !z.estornadoEm) { const a = arqDe(z.comprovante && z.comprovante.url); if (a) s.add(a); } });
  if (lfx) ((lfx.linha.partes) || []).forEach((p) => { const a = arqDe(p && p.comprovante && p.comprovante.url); if (a) s.add(a); });
  return [...s];
};

async function mapaDaRep() {
  const [cp, pf] = await Promise.all([lerModulo("cp"), lerModulo("pf")]);
  return { mapa: montarMapaRep({ chaves: cp.chaves, destinos: cp.destinos, forns: pf.fornecedores }), destinos: cp.destinos || [], pf };
}

export async function relatorioRep(eu) {
  if (eu && eu.repCod) throw falha("Sem acesso.", 403);
  const { mapa, destinos, pf } = await mapaDaRep(), itens = await itensPag(), lfs = lfDoPid(itens), { leituras } = await todasLeituras();
  const dest = {}; destinos.forEach((d) => { dest[d.id] = d; });
  const lfInt = lfPorInterno(itens), grupos = {}, ignoradas = { semLeitura: 0, naoRep: 0, dividido: 0 }; let total = 0;
  Object.keys(itens).forEach((k) => {
    if (!k.startsWith("dp_")) return; const dp = itens[k]; if (!dp || dp._apagado || !(dp.valor > 0)) return;
    total++;
    if (/~d+$/.test(String(dp.id || "")) && itens["dp_" + String(dp.id).replace(/~d+$/, "")]) { ignoradas.dividido++; return; }   // parte "~N" (brinde ou ajuste) que divide o comprovante do pedido principal: não é um Pix à parte
    const arqs = arquivosDoDp(dp, lfs[dp.pid]).concat(!dp.pid && dp.internoId ? arquivosDoLf(lfInt[dp.internoId]) : []).filter((a, i, l) => l.indexOf(a) === i), L = arqs.map((a) => leituras[a] && leituras[a].leitura).filter((x) => x && x.legivel);
    if (!L.length) { ignoradas.semLeitura++; return; }
    if (L.length > 1 || (dp.divisoes || []).length > 1) { ignoradas.dividido++; return; }   // vários comprovantes ou Pix dividido: direção decide
    const ident = identificarBeneficiario(L[0], mapa); if (!ident.rep) { ignoradas.naoRep++; return; }
    const atual = dest[((dp.divisoes || [])[0] || {}).destinoId] || null, dt = dataLocal(dp.confirmadoEm) || (L[0].data || "");
    const plano = planoNegociacao(dp, ident.rep, pf.lancamentos, dt), g = (grupos[ident.rep.id] = grupos[ident.rep.id] || { representante: ident.rep.nome, fornId: ident.rep.fornId, destinoId: ident.rep.destinoId, numerario: ident.rep.numerario, avisos: ident.rep.avisos, quantidade: 0, total: 0, abatimento: {}, itens: [] });
    const certa = !!atual && atual.id === ident.rep.destinoId;
    g.quantidade++; g.total = Math.round((g.total + dp.valor) * 100) / 100; g.abatimento[plano.situacao] = (g.abatimento[plano.situacao] || 0) + 1;
    g.itens.push({ pid: dp.pid || "", dp: dp.id, revendedora: dp.revendedora || dp.quem || "", valor: dp.valor, data: dt, situacaoDp: dp.status, contaAtual: atual ? atual.nome + (((dp.divisoes || [])[0] || {}).conta ? " · " + dp.divisoes[0].conta : "") : "sem conta", contaCertaJa: certa, identificacao: ident.estado, motivo: ident.motivo, abatimento: plano.situacao, lancamentoNegociacoes: plano.lancId });
  });
  const lista = Object.values(grupos).sort((a, b) => b.total - a.total);
  return { ok: true, pagamentosVistos: total, ignoradas, representantes: lista, mapa: mapa.map((e) => ({ id: e.id, nome: e.nome, tipoChave: e.tipoChave, documento: e.docMascarado, banco: e.banco, numerario: e.numerario, destinoId: e.destinoId, fornId: e.fornId, avisos: e.avisos })) };
}

// troca a conta de um Pix para a representante beneficiária. Só a conta do Marcus. Não confirma nada.
export async function trocarContaRep(eu, b) {
  if (!ehMarcus(eu)) throw falha("Só a conta do Marcus Hess troca a conta de um Pix para a representante.", 403);
  const motivo = String((b && b.motivo) || "").trim(); if (motivo.length < 3) throw falha("Escreva o motivo.", 400);
  const pid = String((b && b.pid) || ""), repId = String((b && b.repId) || ""); if (!/^[A-Za-z0-9_-]{4,40}$/.test(pid) || !repId) throw falha("Informe o pagamento e a representante.", 400);
  const { mapa, pf } = await mapaDaRep(), rep = mapa.find((e) => e.id === repId); if (!rep) throw falha("Representante não está no cadastro.", 404);
  const itens = await itensPag(), lfs = lfDoPid(itens), lfx = lfs[pid], dpKey = Object.keys(itens).find((k) => k.startsWith("dp_") && itens[k] && itens[k].pid === pid);
  if (!lfx || !dpKey) throw falha("Pagamento não encontrado.", 404);
  const dp = itens[dpKey], plano = planoNegociacao(dp, rep, pf.lancamentos, dataLocal(dp.confirmadoEm));
  const r = corrigirContaRep(lfx.lf, dp, { pid, rep, por: NOME_MARCUS, origem: "manual", motivo, plano });
  if (!r.ok) throw falha(r.motivo, 422); if (r.igual) return { ok: true, igual: true };
  await gravarModulo("pag", { [lfx.key]: r.lf, [dpKey]: r.dp }, "chaves", String(eu.id), null, { correcaoServidor: true });
  return { ok: true, representante: rep.nome, abatimento: plano.situacao, lancamentoNegociacoes: plano.lancId, itens: { [lfx.key]: r.lf, [dpKey]: r.dp } };
}
