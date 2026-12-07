// LOTE DE NEGOCIAÇÕES (Marcus, 06/12/2026 · Pagamentos 2.0). Função pura e idempotente: aplica no módulo "pf" as regularizações autorizadas
// (duplicidade comprovada, abatimento novo, correção de valor, passada de maquininha), todas sinalizadas para a revisão do Lucas (rev).
// Usada em dois lugares: (1) na 3110 (SIMULACAO_ACERTOS=1), por cima da LEITURA, sem gravar nada (decisoes-3110.js);
// (2) no script scripts/aplicar-lote-pf.mjs, que grava no banco oficial só com --aplicar e ordem do Marcus.
// Formato do lote: {id, lanc:{patch:[{id, confere:{campo:valor}, set:{...}}], novos:[{origemLote, ...campos}]}, mq:{patch:[...], novos:[...]}}
// Nunca apaga. Patch só entra se o registro existe e bate com "confere". Novo só entra se ainda não existe um com o mesmo origemLote.
const igual = (a, b) => (typeof a === "number" || typeof b === "number") ? Math.abs(Number(a) - Number(b)) < 0.005 : String(a == null ? "" : a) === String(b == null ? "" : b);

export function aplicarLotePf(pf, lote) {
  const rel = { aplicados: [], pulados: [] };
  if (!pf || !lote) return { pf, rel };
  const out = { ...pf };
  const fazer = (lista, seqK, bloco, nome, cR) => {   // cR = campo da revisão do Lucas: "rev" no lançamento; "revisao" na passada (lá "rev" é o nome da revendedora)
    if (!bloco || !Array.isArray(lista)) return lista;
    const l2 = lista.map((x) => x);
    (bloco.patch || []).forEach((p) => {
      const i = l2.findIndex((x) => x.id === p.id);
      if (i < 0) { rel.pulados.push(nome + " " + p.id + ": não existe"); return; }
      const dif = Object.keys(p.confere || {}).filter((k) => !igual(l2[i][k], p.confere[k]));
      if (dif.length) { rel.pulados.push(nome + " " + p.id + ": não confere (" + dif.join(", ") + ")"); return; }
      const antes = l2[i], revAntes = (antes[cR] && typeof antes[cR] === "object") ? antes[cR] : null, set = { ...p.set };
      if (set[cR] && revAntes && revAntes.lote === lote.id) set[cR] = { ...set[cR], ok: revAntes.ok, okPor: revAntes.okPor, okEm: revAntes.okEm };   // a revisão que o Lucas já marcou não volta atrás
      if (set[cR]) set[cR] = { ...set[cR], lote: lote.id };
      l2[i] = { ...antes, ...set };
      rel.aplicados.push(nome + " " + p.id);
    });
    (bloco.novos || []).forEach((n) => {
      if (!n.origemLote) { rel.pulados.push(nome + " novo sem origemLote"); return; }
      if (l2.some((x) => x.origemLote === n.origemLote)) { rel.aplicados.push(nome + " " + n.origemLote + " (já existia)"); return; }
      out.seq = { ...(out.seq || {}) }; const id = out.seq[seqK] || (l2.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1); out.seq[seqK] = id + 1;
      const novo = { id, ...n }; if (n[cR] && typeof n[cR] === "object") novo[cR] = { ...n[cR], lote: lote.id }; l2.push(novo);
      rel.aplicados.push(nome + " novo " + n.origemLote + " = nº " + id);
    });
    return l2;
  };
  out.lancamentos = fazer(pf.lancamentos, "L", lote.lanc, "lançamento", "rev");
  out.mqPassadas = fazer(pf.mqPassadas, "mqP", lote.mq, "passada", "revisao");
  // mesma regra de mqSincronizarBruto (domain/pf.js): o bruto do fechamento segue a soma das passadas, a menos que tenha sido ajustado à mão
  const somaMes = (ls, m) => (ls || []).filter((x) => String(x.data || "").slice(0, 7) === m).reduce((s, x) => s + (Number(x.valor) || 0), 0);
  if (pf.mqFech && out.mqPassadas !== pf.mqPassadas) Object.keys(pf.mqFech).forEach((m) => { const fe = pf.mqFech[m], antes = somaMes(pf.mqPassadas, m), depois = somaMes(out.mqPassadas, m);
    if (fe && fe.bruto != null && Math.abs(antes - depois) > 0.004 && Math.abs(fe.bruto - antes) < 0.005) { out.mqFech = { ...(out.mqFech || pf.mqFech), [m]: { ...fe, bruto: depois } }; } });
  return { pf: out, rel };
}
