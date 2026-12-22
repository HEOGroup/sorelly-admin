// CADA COMPROVANTE NO PIX DO SEU VALOR, lado do servidor (Lucas, 22/12/2026, acerto 1294). A regra é pura: domain/comprovantes-rep.js › distribuirPorValor.
// Roda DENTRO da gravação que uma pessoa fez (Financeiro ou representante) e usa só leitura já guardada: não chama a IA, não tem custo e não grava por conta própria
// (o robô continua sem gravar em lançamento, decisão do Marcus em rc_cfg.gravarOficial). Só consulta quando há pagamento dividido com mais de um comprovante.
// Falha na consulta nunca derruba a gravação: a linha fica como veio.
import { comprovantesDaLinha, distribuirPorValor } from "../apps/montagem/domain/comprovantes-rep.js";
const ARQ = /\/api\/arquivo\/(ar_[A-Za-z0-9_-]+(?:\.[A-Za-z0-9]+)?)$/;
const arqDe = (u) => { const m = ARQ.exec(String(u || "")); return m ? m[1] : ""; };
const dividida = (l) => !!l && Array.isArray(l.partes) && l.partes.length > 1 && comprovantesDaLinha(l).filter((c) => arqDe(c.url)).length > 1;
/** ajusta `novo` e devolve as chaves lf_ que mudaram. q = consulta da própria transação */
export async function comprovantePorValor(q, guardado, novo, chaves) {
  const ks = (chaves || []).filter((k) => /^lf_/.test(k) && novo[k] && Array.isArray(novo[k].linhas) && novo[k].linhas.some(dividida)); if (!ks.length) return [];
  let ponto = false;
  try {
    const arqs = [...new Set(ks.flatMap((k) => novo[k].linhas.filter(dividida).flatMap((l) => comprovantesDaLinha(l).map((c) => arqDe(c.url)).filter(Boolean))))];
    await q("savepoint comprovante_por_valor"); ponto = true;
    const r = await q("select arquivo, leitura->'valor' as valor from sorelly.comprovante_leitura where arquivo = any($1::text[]) and coalesce(leitura->>'legivel', 'true') <> 'false'", [arqs]);
    await q("release savepoint comprovante_por_valor"); ponto = false;
    const val = {}; r.rows.forEach((x) => { if (typeof x.valor === "number") val[x.arquivo] = x.valor; });
    const valorDe = (u) => { const v = val[arqDe(u)]; return v === undefined ? null : v; }, mudou = [];
    ks.forEach((k) => {
      const velhas = (guardado[k] && guardado[k].linhas) || []; let m = false;
      const linhas = novo[k].linhas.map((l) => { if (!dividida(l)) return l; const n = distribuirPorValor(l, valorDe, l.pid ? velhas.find((x) => x && x.pid === l.pid) : null); if (n !== l) m = true; return n; });
      if (m) { novo[k] = { ...novo[k], linhas }; mudou.push(k); }
    });
    return mudou;
  } catch (e) {
    if (ponto) await q("rollback to savepoint comprovante_por_valor").catch(() => {});
    console.warn("[comprovante por valor] não rodou: " + ((e && e.message) || e)); return [];
  }
}
