// CONFIRMAR PAGAMENTO PELA EQUIPE AUTORIZADA (Marcus, 29/12/2026). Substitui, para quem pode confirmar, a trava "só o Marcus" (trava-confirmar-marcus.js).
// Roda na gravação do módulo pag (src/server/estado-modulo.js) quando saida.confirmador existe: a conta autenticada está na lista de domain/permissao-confirmar.js e NÃO é o Marcus.
// Regra: a parte que chegou confirmada (ok:true) e estava sem confirmar só vale se a pessoa tem a VEZ (Assumir) do acerto neste instante, lida dentro da transação.
//   Sem a vez (ou com outra pessoa com o acerto): a parte volta a ok:false, como na trava do Marcus, e a tela recebe o estado de volta.
//   Com a vez: o servidor carimba a confirmação com a conta autenticada, a hora do servidor e a origem "financeiro". O que a tela mandou em confPor/confEm não vale.
// Não mexe em: parte nova, baixa automática da conciliação, desfazer confirmação, nem o resto da regra (reabrir, excluir, isentar e pagamento conciliado seguem pelas outras travas).
import { lerTravas } from "./direcionador.js";
import { travarConfirmacaoSoMarcus } from "./trava-confirmar-marcus.js";

const objeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const cent = (v) => Math.round((Number(v) || 0) * 100);
const marcaConc = (q) => (objeto(q.conc) ? q.conc.em || q.conc.titulo || "" : "");

/** chaves da vez deste acerto (as mesmas do Assumir e do Editar acerto: kit, atendimento, acerto automático e pedido) */
export function chavesDaVez(lf, pedidos) {
  const s = new Set(), poe = (k) => { if (k) s.add(String(k)); };
  if (lf.internoId) poe("I" + lf.internoId);
  if (lf.pedidoRep) poe("K" + lf.pedidoRep);
  if (lf.id) poe("AUTO_" + lf.id);
  (pedidos || []).forEach((d) => { if (!d) return; poe(d.id); if (d.origem === "rep" && d.kitId) poe("K" + d.kitId); if (d.internoId) poe("I" + d.internoId); });
  return [...s];
}
export function pedidosDoAcerto(guardado, lf) {
  return Object.keys(guardado || {}).filter((k) => /^dp_/.test(k)).map((k) => guardado[k]).filter((x) => objeto(x) && x.status !== "cancelado" && (lf.internoId ? x.internoId === lf.internoId : (x.origem === "rep" && x.kitId && (lf.id === "LFR_P" + x.kitId || lf.id === "LFR_" + x.kitId || lf.repAcertoId === x.kitId))));
}

/** partes que passaram de não confirmada para confirmada neste lf: [{linha, parte}] */
function novasConfirmacoes(g, n) {
  const out = [];
  (n.linhas || []).forEach((nl, j) => {
    if (!objeto(nl) || !Array.isArray(nl.partes)) return;
    const gl = nl.pid ? (g.linhas || []).find((x) => objeto(x) && x.pid === nl.pid) : (g.linhas || [])[j];
    if (!objeto(gl) || !Array.isArray(gl.partes) || (!nl.pid && gl.tipo !== nl.tipo)) return;
    nl.partes.forEach((q, x) => { const gq = gl.partes[x]; if (!objeto(q) || q.ok !== true || !objeto(gq) || gq.ok === true || cent(gq.valor) !== cent(q.valor)) return; if (marcaConc(q) && marcaConc(q) !== marcaConc(gq)) return; out.push({ linha: j, parte: x }); });
  });
  return out;
}

/**
 * travarConfirmacaoEquipe(q, guardado, novo, chaves, quem) · q = consulta da transação; quem = {id, nome, pessoaId, ...conta autenticada}.
 * Muda `novo` no lugar. Devolve {recusadas:[{chave, linha, parte, motivo}], carimbadas:[{chave, linha, parte}]}.
 */
export async function travarConfirmacaoEquipe(q, guardado, novo, chaves, quem, agora = Date.now()) {
  const recusadas = [], carimbadas = [];
  for (const k of (chaves || Object.keys(novo || {}))) {
    const g = guardado && guardado[k], n = novo && novo[k];
    if (!/^lf_/.test(k) || !objeto(g) || !objeto(n) || n._apagado || !Array.isArray(g.linhas) || !Array.isArray(n.linhas)) continue;
    const novas = novasConfirmacoes(g, n), conf = g.conferido !== true && n.conferido === true;
    if (!novas.length && !conf) continue;
    let tr = {};
    try { tr = await lerTravas(chavesDaVez(g, pedidosDoAcerto(guardado, g)), quem, undefined, q); } catch (e) { tr = null; }   // falha na leitura da vez = falha fechada: ninguém confirma
    const lista = tr ? Object.values(tr) : [], minha = lista.some((x) => x.minha), outro = lista.find((x) => !x.minha);
    if (!tr || !minha || outro) {
      const motivo = !tr ? "Não foi possível conferir quem está com o acerto" : outro ? "O acerto está com " + (outro.por || "outra pessoa") : "Assuma o acerto antes de confirmar";
      const r = travarConfirmacaoSoMarcus(guardado, novo, [k]);
      r.forEach((x) => recusadas.push({ chave: k, linha: x.linha, parte: x.parte, conferido: x.conferido, motivo }));
      continue;
    }
    // com a vez: carimbo do servidor (quem, quando, origem) em cada parte que passou a confirmada
    const linhas = n.linhas.map((nl, j) => (novas.some((x) => x.linha === j) ? Object.assign({}, nl, { partes: nl.partes.map((p, x) => (novas.some((y) => y.linha === j && y.parte === x) ? Object.assign({}, p, { ok: true, confPor: quem.nome, confEm: agora, confOrigem: "financeiro", confId: quem.id, confPessoaId: quem.pessoaId == null ? null : quem.pessoaId }) : p)) }) : nl));
    novas.forEach((x) => carimbadas.push({ chave: k, linha: x.linha, parte: x.parte }));
    const v = Object.assign({}, n, { linhas }); if (conf) { v.conferidoPor = quem.nome; v.conferidoEm = agora; v.conferidoId = quem.id; }
    novo[k] = v;
  }
  return { recusadas, carimbadas };
}
