// CONFIRMAR EXIGE O ARQUIVO DE VERDADE (20/12/2026, rodada do Direcionar, defeito C). Dois pagamentos foram confirmados apontando para um arquivo que não existe no banco
// (o link /api/arquivo/ar_<id> estava na parte, mas a linha da tabela sorelly.anexo_modulo não). A trava de 20/12 (trava-confirmar-sem-comprovante.js) olha só se a parte TEM comprovante;
// esta confere, na hora de confirmar, se o arquivo apontado EXISTE.
// O que volta ao que estava guardado: parte de pagamento já existente que chegou confirmada (ok de falso para verdadeiro) em Pix, cartão, link ou outra forma que exige comprovante,
// quando TODOS os arquivos dela (principal e os a mais) são links do servidor e NENHUM existe.
// Não mexe em: dinheiro, isenção e desconto (não exigem comprovante); parte conciliada (conc, extrato, lote, verificacaoBancaria); parte ou linha nova; desfazer confirmação;
// o que já estava confirmado; comprovante em outro formato (arquivo embutido, que é gravado nesta mesma gravação; chave antiga; só o nome), que não dá para conferir aqui.
// Falha na consulta NUNCA derruba nem recusa a gravação: a confirmação segue como chegou e o aviso vai para o registro do servidor.
const objeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const cent = (v) => Math.round((Number(v) || 0) * 100);
const exige = (forma) => !/^(dinheiro|especie|espécie|isencao|isenção|desconto)$/.test(String(forma || "").toLowerCase());
const conciliada = (p) => !!(p.conc || p.extrato || p.lote || p.verificacaoBancaria);
const LINK = /^\/api\/arquivo\/(ar_[a-f0-9]{32})\.[a-z0-9]+$/;
const idDe = (c) => { const m = objeto(c) ? LINK.exec(String(c.url || "")) : null; return m ? m[1] : ""; };
export const AVISO_ARQUIVO_NAO_EXISTE = "O comprovante deste pagamento não abre: o arquivo não foi encontrado. Peça o arquivo de novo e anexe antes de confirmar.";

// arquivos da parte: {ids:[...], conferivel}. conferivel = todos os arquivos são links do servidor (dá para saber se existem)
export function arquivosDaParte(q) {
  const cs = [q && q.comprovante].concat((q && q.extras) || []).filter((c) => objeto(c) && (String(c.nome || "").trim() || String(c.url || c.key || c.anexoKey || "").trim()));
  const ids = cs.map(idDe);
  return { ids: ids.filter(Boolean), conferivel: cs.length > 0 && ids.every(Boolean) };
}
// PURA: confirmações novas desta gravação cujos arquivos dá para conferir. Devolve [{chave, linha, parte, ids}].
export function confirmacoesAConferir(guardado, novo, chaves) {
  const out = [];
  (chaves || Object.keys(novo || {})).forEach((k) => {
    const g = guardado && guardado[k], n = novo && novo[k];
    if (!/^lf_/.test(k) || !objeto(g) || !objeto(n) || n._apagado || !Array.isArray(g.linhas) || !Array.isArray(n.linhas)) return;
    n.linhas.forEach((nl, j) => {
      if (!objeto(nl) || nl.isento || !exige(nl.forma) || !Array.isArray(nl.partes)) return;
      const gl = nl.pid ? g.linhas.find((x) => objeto(x) && x.pid === nl.pid) : g.linhas[j];
      if (!objeto(gl) || !Array.isArray(gl.partes) || (!nl.pid && gl.tipo !== nl.tipo)) return;   // linha nova: fica como chegou
      nl.partes.forEach((q, x) => {
        const gq = gl.partes[x];
        if (!objeto(q) || q.ok !== true || !objeto(gq) || gq.ok === true || cent(gq.valor) !== cent(q.valor) || conciliada(q)) return;
        const a = arquivosDaParte(q); if (a.conferivel) out.push({ chave: k, linha: j, parte: x, ids: a.ids });
      });
    });
  });
  return out;
}
// PURA: desfaz a confirmação das partes em que nenhum arquivo existe. existem = conjunto (Set) dos ids achados no banco. Devolve as mexidas [{chave, linha, parte}].
export function desfazerSemArquivo(guardado, novo, lista, existem) {
  const mexidas = [];
  (lista || []).forEach((it) => {
    if (it.ids.some((id) => existem.has(id))) return;
    const g = guardado[it.chave], n = novo[it.chave], nl = n.linhas[it.linha], gl = nl.pid ? g.linhas.find((x) => objeto(x) && x.pid === nl.pid) : g.linhas[it.linha], gq = gl.partes[it.parte], q = nl.partes[it.parte];
    const v = Object.assign({}, q, { ok: gq.ok === undefined ? false : gq.ok });
    ["confPor", "confEm", "confTs", "confOrigem"].forEach((f) => { if (gq[f] === undefined) delete v[f]; else v[f] = gq[f]; });
    const partes = nl.partes.slice(); partes[it.parte] = v;
    const linhas = n.linhas.slice(); linhas[it.linha] = Object.assign({}, nl, { partes });
    const nv = Object.assign({}, n, { linhas });
    if (g.conferido !== true && nv.conferido === true) { nv.conferido = g.conferido === undefined ? false : g.conferido; if (g.conferidoPor === undefined) delete nv.conferidoPor; else nv.conferidoPor = g.conferidoPor; }   // sobrou parte sem confirmar: o lançamento não fica conferido
    novo[it.chave] = nv; mexidas.push({ chave: it.chave, linha: it.linha, parte: it.parte });
  });
  return mexidas;
}
// NO SERVIDOR: roda dentro da gravação do módulo pag (sql = consulta da própria transação). Usa um ponto de retorno: se a consulta falhar, a transação continua valendo.
export async function travarConfirmacaoAnexoInexistente(sql, guardado, novo, chaves) {
  const lista = confirmacoesAConferir(guardado, novo, chaves);
  if (!lista.length) return [];
  const ids = [...new Set([].concat(...lista.map((x) => x.ids)))];
  let existem = null, ponto = false;
  try {
    await sql("savepoint anexo_existe"); ponto = true;
    const r = await sql("select id from sorelly.anexo_modulo where id = any($1::text[])", [ids]);
    await sql("release savepoint anexo_existe"); ponto = false;
    existem = new Set(r.rows.map((x) => String(x.id)));
  } catch (e) {
    if (ponto) await sql("rollback to savepoint anexo_existe").catch(() => {});
    console.warn("[confirmar exige o arquivo] conferência não rodou: " + ((e && e.message) || e));
    return [];
  }
  return desfazerSemArquivo(guardado, novo, lista, existem);
}
