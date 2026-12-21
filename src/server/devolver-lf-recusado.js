// DEVOLVER A LINHA DO LANÇAMENTO QUANDO O PEDIDO FOI RECUSADO (20/12/2026, rodada DIRECIONAR, pedido P4). Peça PURA: sem banco, sem tela.
// As travas da gravação do módulo pag (conta elegível: trava-elegibilidade-pix.js; saldo do fornecedor: trava-saldo-fornecedor.js) devolvem só o pedido (dp_) recusado.
// A linha do lançamento (lf_) que veio NA MESMA gravação ficava com a conta recusada (texto, identidade e instrução do Pix, "enviada") e a representante podia ver uma conta que o servidor recusou.
// UM lugar só para as duas travas: quem grava (src/server/estado-modulo.js) chama esta função UMA vez, depois das travas, com as chaves dos pedidos recusados.
//
// devolverLfDosRecusados(guardado, novo, chavesDp) → ["lf_...", ...]
//   guardado = o que estava gravado; novo = o que vai ser gravado, JÁ com os pedidos recusados devolvidos pelas travas; chavesDp = chaves dp_ dos pedidos RECUSADOS.
//   Muda `novo` no lugar (troca o lançamento por uma cópia; nunca altera os objetos de `guardado`). Devolve as chaves lf_ ajustadas, sem repetir.
// REGRA, por pedido recusado, no lançamento do MESMO acerto:
//   - só as linhas DESTE pedido (representante: mesmo código do pagamento; atendimento interno: as posições guardadas no pedido);
//   - só quando a gravação trouxe a linha com conta DIFERENTE da guardada (lançamento que não veio na gravação, ou veio sem mexer na conta, fica como está);
//   - linha que existe no guardado: volta ao guardado; linha nova (nada guardado): fica sem a conta e sem a instrução (uma parte sem descrição, "enviada" falso);
//   - o comprovante NUNCA se perde: o que veio na gravação e não estava guardado continua na linha;
//   - não toca: linha de venda, desconto ou isenta; linha em que a gravação trouxe parte confirmada ou conciliada (ok, conc, extrato, lote, verificação bancária); as outras linhas e os outros campos do lançamento.
// Idempotente: chamar de novo não muda nada. Erro em um lançamento nunca derruba a gravação (ele fica como veio e o log avisa).

const ehLfDoPedido = (l, p) => !!l && !l._apagado && Array.isArray(l.linhas) && (p.internoId ? l.internoId === p.internoId : !!(p.pid && p.kitId) && (l.id === "LFR_P" + p.kitId || l.id === "LFR_" + p.kitId || l.repAcertoId === p.kitId));
const posicoesDoPedido = (l, p) => (p.internoId ? (Array.isArray(p.linhas) ? p.linhas.filter((i) => !!l.linhas[i]) : []) : l.linhas.map((q, i) => (q && q.pid === p.pid ? i : -1)).filter((i) => i >= 0));
const ehPagamento = (q) => !!q && (q.tipo === "pagamento" || q.tipo === "brinde") && !q.isento && String(q.forma || "").toLowerCase() !== "desconto";
const parteFechada = (z) => !!z && !!(z.ok || z.conc || z.extrato || z.lote || z.verificacaoBancaria);
// a "conta" de uma linha: enviada + texto, identidade e chave de cada parte (o que o Direcionar escreve)
const contaDaLinha = (q) => JSON.stringify(q ? [!!q.enviada, (q.partes || []).map((z) => (z ? [z.descricao || "", z.destinoId || "", z.contaId || "", z.contaOrigem || "", (z.pix && z.pix.chave) || ""] : null))] : null);
const temConta = (q) => !!q && (q.partes || []).some((z) => z && (z.descricao || z.destinoId || z.contaId || z.pix));
const temArquivo = (c) => !!c && typeof c === "object" && !!(String(c.nome || "").trim() || c.url || c.key || c.anexoKey);
const idComp = (c) => String(c.url || c.key || c.anexoKey || "") + "|" + String(c.nome || "");
const compsDe = (q) => { const out = []; ((q && q.partes) || []).forEach((z) => { if (z) [z.comprovante].concat(z.extras || []).forEach((c) => { if (temArquivo(c)) out.push(c); }); }); return out; };
// a linha `base` com os comprovantes de `veio` que ela ainda não tem (primeiro na parte sem comprovante; o resto nos extras da primeira parte)
function comComprovantesDe(base, veio) {
  const tem = new Set(compsDe(base).map(idComp)), faltam = compsDe(veio).filter((c) => { const k = idComp(c); if (tem.has(k)) return false; tem.add(k); return true; });
  if (!faltam.length) return base;
  const partes = (base.partes || []).map((z) => (z ? { ...z } : z)).filter(Boolean);
  if (!partes.length) partes.push({ descricao: "", valor: base.valor, comprovante: null, ok: false });
  faltam.forEach((c) => { const livre = partes.find((z) => !temArquivo(z.comprovante)); if (livre) livre.comprovante = c; else partes[0].extras = (partes[0].extras || []).concat([c]); });
  return { ...base, partes };
}
// linha nova (nada guardado) sem a conta recusada: uma parte sem descrição, com os comprovantes que vieram
function semConta(q) {
  const r = { ...q, enviada: false, partes: [{ descricao: "", valor: q.valor, comprovante: null, ok: false }] }; delete r.auto;
  return comComprovantesDe(r, q);
}
// o pedido voltou mesmo? (igual ao guardado em situação e destinos; ou, sem nada guardado, na fila e sem destino). Pedido que continua com direcionamento novo não é "recusado": nada a devolver.
const destinos = (p) => JSON.stringify(((p && p.divisoes) || []).map((d) => (d ? [d.destinoId || "", d.conta || "", d.contaId || "", Number(d.valor) || 0, d.via || ""] : null)));
const pedidoVoltou = (n, g) => !!n && (g ? n.status === g.status && destinos(n) === destinos(g) : n.status !== "direcionado" && !(n.divisoes || []).length);

export function devolverLfDosRecusados(guardado, novo, chavesDp) {
  const mexidas = [], G = guardado || {};
  if (!novo || typeof novo !== "object") return mexidas;
  const pedidos = [], vistos = {};
  (chavesDp || []).forEach((k) => { if (typeof k !== "string" || !k.startsWith("dp_") || vistos[k]) return; vistos[k] = 1; const p = novo[k] || G[k]; if (p && typeof p === "object" && pedidoVoltou(novo[k], G[k])) pedidos.push(p); });
  if (!pedidos.length) return mexidas;
  Object.keys(novo).forEach((k) => {
    if (!k.startsWith("lf_")) return;
    try {
      const l = novo[k], g = G[k];
      if (!l || l === g || !Array.isArray(l.linhas)) return;   // o mesmo objeto do guardado = a gravação não trouxe este lançamento
      let linhas = null;
      pedidos.forEach((p) => {
        if (!ehLfDoPedido(l, p)) return;
        posicoesDoPedido(l, p).forEach((i) => {
          const q = (linhas || l.linhas)[i], qg = g && Array.isArray(g.linhas) ? (p.internoId ? g.linhas[i] : g.linhas.find((y) => y && y.pid === p.pid)) : null;
          if (!ehPagamento(q) || !temConta(q) || contaDaLinha(q) === contaDaLinha(qg)) return;   // venda, desconto, isenta, ou linha que a gravação não trouxe com conta nova
          if ((q.partes || []).some(parteFechada)) return;   // parte confirmada ou conciliada na gravação: não é conta nova esperando, não se toca
          linhas = linhas || l.linhas.slice();
          linhas[i] = qg ? comComprovantesDe(qg, q) : semConta(q);
        });
      });
      if (linhas) { novo[k] = { ...l, linhas }; mexidas.push(k); }
    } catch (err) { console.warn("[devolver lf do recusado] não consegui devolver a linha de " + k + ": " + String((err && err.message) || err).slice(0, 120)); }
  });
  return mexidas;
}
