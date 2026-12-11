// SOBREPOSIÇÃO DA 3110 × BANCO OFICIAL (Marcus, 10/12/2026). Antes a decisão local valia sempre, mesmo mais velha que o oficial: um "desfazer" de teste
// de 08/12 escondia a confirmação feita na 3000 em 10/12. Agora cada registro compara três estados: BASE (o oficial quando a decisão local foi tomada),
// LOCAL (a decisão da 3110) e OFICIAL (o banco agora). O que o oficial mudou depois da base vale o oficial; o que ele não mudou continua valendo o local.
// Função pura (sem arquivo e sem banco). Teste: scripts/testar-mesclar-3110.mjs.
export const canon = (v) => (v === null || typeof v !== "object" ? JSON.stringify(v === undefined ? null : v) : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}");
const igual = (a, b) => canon(a) === canon(b);
const cent = (v) => Math.round((Number(v) || 0) * 100);
// campos do lançamento que andam juntos: se o oficial mexeu em um, vale o grupo inteiro do oficial (evita meio confirmado, meio desfeito)
const GRUPO_ETAPA = ["conferido", "conferidoPor", "finalizado", "finalizadoTs", "etapaComprovantes", "viaConfere", "lote", "rejeicoes", "cancelado", "canceladoAntigo", "canceladoEm", "canceladoPor", "canceladoMotivo"];

function mesclarLinha(b, l, o) {
  if (igual(o, b)) return l;
  if (igual(l, b) || !o || !l || !b) return o;
  const op = o.partes, lp = l.partes, bp = b.partes;
  const semPartes = (x) => ({ ...x, partes: 0 });
  if (!igual(semPartes(o), semPartes(b)) || !Array.isArray(op) || !Array.isArray(lp) || !Array.isArray(bp) || op.length !== lp.length || op.length !== bp.length || cent(l.valor) !== cent(o.valor)) return o;
  // os dois mexeram na linha, mas o oficial só nas partes: parte que o oficial NÃO mexeu fica com a decisão local (se o dinheiro é o mesmo)
  return { ...o, partes: op.map((p, j) => (igual(p, bp[j]) && !igual(lp[j], bp[j]) && cent(lp[j] && lp[j].valor) === cent(p && p.valor) ? lp[j] : p)) };
}

function mesclarLancamento(b, l, o) {
  const out = { ...o }, etapaOficial = GRUPO_ETAPA.some((k) => !igual(o[k], b[k]));
  new Set(Object.keys(o).concat(Object.keys(l))).forEach((k) => {
    if (k === "linhas" || (etapaOficial && GRUPO_ETAPA.includes(k))) return;
    if (igual(o[k], b[k]) && !igual(l[k], b[k])) { if (l[k] === undefined) delete out[k]; else out[k] = l[k]; }
  });
  const ol = o.linhas, ll = l.linhas, bl = b.linhas;
  if (Array.isArray(ol) && Array.isArray(ll) && Array.isArray(bl) && ol.length === bl.length && ll.length === bl.length) out.linhas = ol.map((x, i) => mesclarLinha(bl[i], ll[i], x));
  else if (igual(ol, bl) && ll !== undefined) out.linhas = ll;
  return out;
}

// devolve o que a tela deve ver. undefined = o registro não existe (o oficial apagou depois da decisão).
export function mesclar(chave, base, local, oficial) {
  if (local === undefined) return oficial;
  if (oficial === undefined || oficial === null) return base === undefined || base === null ? local : oficial === null ? local : undefined;
  if (base !== undefined && base !== null && igual(oficial, base)) return local;
  if (base !== undefined && base !== null && igual(local, base)) return oficial;
  if (igual(local, oficial)) return oficial;
  if (chave.startsWith("lf_") && base && local && !local._apagado) return mesclarLancamento(base, local, oficial);
  return oficial;   // pedido do Direcionar e auditoria: um pagamento por registro; o oficial é mais novo
}
