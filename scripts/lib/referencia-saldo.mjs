// MODELO DE REFERÊNCIA INDEPENDENTE do saldo de fornecedores e prestadores (agente E · Qualidade, 20/12/2026).
// Escrito SÓ a partir da especificação da rodada. Não importa nem copia nada do motor (src/). Tudo em CENTAVOS INTEIROS: nenhum float.
//
// Especificação (resumo):
//   líquida      = original − descontos aprovados − líquido de máquina aprovado ± ajustes documentados
//   saldo        = líquida − abatimentos confirmados − créditos aplicados (cada um UMA vez)
//   saldo devedor = max(0, saldo)        crédito = max(0, −saldo)
//   reserva      = pagamentos válidos em Direcionado ou Conferência ainda não baixados
//   disponível   = max(0, saldo devedor − reservas)        reservado além = max(0, reservas − saldo devedor)
//   Etapas: Direcionado (reserva) → Conferência (reserva) → Confirmado (abate uma vez; a reserva sai).
//
// DECISÕES DE MODELAGEM (onde a especificação deixa margem; cada uma está justificada pelo texto dela):
//   D1. Operação SEM destino explícito preenche as obrigações elegíveis da mais antiga para a mais nova (caso 6: 700 na anterior, 1.000 na próxima).
//       Os confirmados abatem primeiro (é a fórmula do saldo: líquida − abatimentos confirmados); as reservas ocupam o que sobra, na ordem em que foram instruídas.
//       Por isso a repartição POR OBRIGAÇÃO de operações sem destino explícito depende da ordem; os totais por fornecedor não dependem.
//   D2. Operação COM destino explícito fica no destino ("preserva a destinação explícita"). O que passa do destino só vai para outras obrigações
//       elegíveis (mais antigas primeiro) quando o excedente foi AUTORIZADO. Sem autorização, o excedente fica no próprio destino
//       (crédito se confirmado; "reservado além do saldo" se reserva).
//   D3. Resíduo de pagamento CONFIRMADO vira crédito identificável (guarda a operação de origem). Resíduo de RESERVA nunca vira crédito.
//   D4. Reserva nova (ou aumento de valor) acima do disponível, sem autorização, é RECUSADA e o modelo informa o disponível e o excedente
//       (casos 4 e 7: o operador então reserva o disponível informado; a sobra vai para outro destino, fora deste livro).
//       Limite sem destino explícito = soma do disponível das obrigações elegíveis no horizonte; com destino explícito = disponível do destino.
//   D5. Cancelar só vale para instrução NÃO paga. Com pagamento bancário ocorrido (comprovante ou confirmação), cancelar é recusado: só estorno desfaz.
//   D6. Reabrir tira a confirmação (o abatimento sai). A operação reaberta fica "reaberta": não abate e não reserva até nova instrução.
//       A marca antiga de confirmado NÃO volta sozinha: só um novo evento confirmar abate de novo, e uma única vez.
//   D7. Divergência material (valor, favorecido, conta) deixa a operação em revisão: confirmar é recusado até resolver.
//   D8. Idempotência: evento com id já aplicado não tem efeito e devolve o mesmo resultado.
//   D9. O valor contratado (original) só muda pelo evento explícito corrigir_valor. Pagamento, reserva e rateio nunca mudam o original.

export const ETAPA = Object.freeze({ ABERTO: "aberto", DIRECIONADO: "direcionado", CONFERENCIA: "conferencia", CONFIRMADO: "confirmado", CANCELADO: "cancelado", ESTORNADO: "estornado", OUTRO_DESTINO: "outro_destino" });
const RESERVA = { direcionado: 1, conferencia: 1 };

/** "1.700,00" | 1700 | "1700.5" → centavos inteiros, sem passar por float */
export function centavos(v) {
  if (typeof v === "number" && Number.isInteger(v)) return v * 100;
  let t = String(v).trim().replace(/^R\$\s*/, "");
  const neg = /^[-−]/.test(t); t = t.replace(/^[-−]/, "");
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) throw new Error("valor inválido: " + v);
  const c = Number(m[1]) * 100 + Number(((m[2] || "") + "00").slice(0, 2));
  return neg ? -c : c;
}
/** centavos → "R$ 1.700,00" */
export function reais(c) {
  const a = Math.abs(c), i = String(Math.trunc(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, "."), d = String(a % 100).padStart(2, "0");
  return (c < 0 ? "−" : "") + "R$ " + i + "," + d;
}
const inteiro = (n, nome) => { if (!Number.isInteger(n)) throw new Error(nome + " precisa ser inteiro em centavos: " + n); return n; };

export function novoEstado() { return { obr: {}, ops: {}, vistos: {}, seq: 0, confSeq: 0, creditosAplicados: [] }; }
export const clonar = (est) => JSON.parse(JSON.stringify(est));

const grupo = (x) => x.fornecedor + "§" + (x.contexto || "");
const obrsDoGrupo = (est, g) => Object.values(est.obr).filter((o) => grupo(o) === g).sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.id < b.id ? -1 : 1));

/** POSIÇÃO derivada do estado (sempre do zero; nada acumulado). */
export function posicao(est) {
  const porObr = {}, porForn = {}, creditos = [], alemSolto = [];
  const grupos = {}; Object.values(est.obr).forEach((o) => { grupos[grupo(o)] = 1; });
  Object.values(est.ops).forEach((o) => { grupos[grupo(o)] = 1; });
  Object.keys(grupos).sort().forEach((g) => {
    const obrs = obrsDoGrupo(est, g), P = {};
    obrs.forEach((o) => { P[o.id] = porObr[o.id] = { id: o.id, fornecedor: o.fornecedor, data: o.data, original: o.original, liquida: o.original - o.descontos - o.maquina + o.ajustes, abatido: 0, creditoAplicado: 0, direcionado: 0, conferencia: 0, detalhes: [] }; });
    const ops = Object.values(est.ops).filter((o) => grupo(o) === g);
    const eleg = obrs.filter((o) => o.elegivel !== false);
    const saldoDe = (id) => P[id].liquida - P[id].abatido - P[id].creditoAplicado;
    const resDe = (id) => P[id].direcionado + P[id].conferencia;
    const aloca = (op, abate) => {
      let rest = op.valor; const n0 = { n: 0 };
      const campo = abate ? "abatido" : op.etapa === ETAPA.CONFERENCIA ? "conferencia" : "direcionado";
      const cabe = (id) => Math.max(0, abate ? saldoDe(id) : saldoDe(id) - resDe(id));
      const poe = (id, v, tipo) => { if (v <= 0) return; P[id][campo] += v; P[id].detalhes.push({ op: op.id, valor: v, tipo: tipo || campo }); rest -= v; n0.n++; };
      if (op.obr && P[op.obr]) {
        poe(op.obr, Math.min(rest, cabe(op.obr)));
        if (rest > 0 && op.autorizado) eleg.forEach((o) => { if (o.id !== op.obr && rest > 0) poe(o.id, Math.min(rest, cabe(o.id))); });
        if (rest > 0) { const v = rest; poe(op.obr, v, abate ? "credito" : "alem"); if (abate) creditos.push({ op: op.id, obr: op.obr, fornecedor: op.fornecedor, valor: v }); }
      } else {
        eleg.forEach((o) => { if (rest > 0) poe(o.id, Math.min(rest, cabe(o.id))); });
        if (rest > 0) { (abate ? creditos : alemSolto).push({ op: op.id, obr: null, fornecedor: op.fornecedor, valor: rest }); rest = 0; }
      }
    };
    ops.filter((o) => o.etapa === ETAPA.CONFIRMADO).sort((a, b) => a.confSeq - b.confSeq).forEach((op) => aloca(op, true));
    // créditos aplicados (cada um UMA vez): saem do crédito de origem e abatem o destino
    est.creditosAplicados.filter((c) => P[c.obr]).forEach((c) => { const cr = creditos.find((x) => x.op === c.op); if (!cr) return;   // o crédito de origem deixou de existir (estorno, reabertura): a aplicação não vale
      const v = Math.min(c.valor, cr.valor); if (v <= 0) return;
      cr.valor -= v; P[c.obr].creditoAplicado += v; P[c.obr].detalhes.push({ op: c.op, valor: v, tipo: "credito_aplicado" });
      if (cr.obr && P[cr.obr]) { P[cr.obr].abatido -= v; const d = P[cr.obr].detalhes.find((x) => x.op === c.op && x.tipo === "credito"); if (d) d.valor -= v; } });
    ops.filter((o) => RESERVA[o.etapa]).sort((a, b) => a.seq - b.seq).forEach((op) => aloca(op, false));
    const F = porForn[g] = { fornecedor: g.split("§")[0], contexto: g.split("§")[1], liquida: 0, abatido: 0, saldoDevedor: 0, credito: 0, reserva: 0, direcionado: 0, conferencia: 0, disponivel: 0, disponivelHorizonte: 0, reservadoAlem: 0, reaberto: 0 };
    obrs.forEach((o) => { const p = P[o.id], saldo = saldoDe(o.id), res = resDe(o.id);
      p.saldo = saldo; p.saldoDevedor = Math.max(0, saldo); p.credito = Math.max(0, -saldo); p.reserva = res;
      p.disponivel = Math.max(0, p.saldoDevedor - res); p.reservadoAlem = Math.max(0, res - p.saldoDevedor);
      F.liquida += p.liquida; F.abatido += p.abatido; F.saldoDevedor += p.saldoDevedor; F.credito += p.credito; F.reserva += res; F.direcionado += p.direcionado; F.conferencia += p.conferencia;
      F.disponivel += p.disponivel; if (o.noHorizonte !== false && o.elegivel !== false) F.disponivelHorizonte += p.disponivel; F.reservadoAlem += p.reservadoAlem; });
    creditos.filter((c) => grupo(est.ops[c.op]) === g && !c.obr).forEach((c) => { F.credito += c.valor; F.abatido += c.valor; });
    alemSolto.filter((c) => grupo(est.ops[c.op]) === g).forEach((c) => { F.reserva += c.valor; F.reservadoAlem += c.valor; const op = est.ops[c.op]; if (op.etapa === ETAPA.CONFERENCIA) F.conferencia += c.valor; else F.direcionado += c.valor; });
    ops.filter((o) => o.etapa === ETAPA.ABERTO).forEach((o) => { F.reaberto += o.valor; });
  });
  return { porObr, porForn, creditos: creditos.filter((c) => c.valor > 0), creditosTodos: creditos, alemSolto };
}
/** limite para reservar sem autorização (D4) */
export function limiteSemAutorizacao(est, fornecedor, contexto, obr) {
  const pos = posicao(est);
  if (obr) return pos.porObr[obr] ? pos.porObr[obr].disponivel : 0;
  const f = pos.porForn[fornecedor + "§" + (contexto || "")];
  return f ? f.disponivelHorizonte : 0;
}
/** partes de uma operação na apresentação: [{k, n, obr, valor, texto:"(1/2) R$ 700,00"}] */
export function partesDaOperacao(est, opId) {
  const pos = posicao(est), ps = [];
  Object.values(pos.porObr).sort((a, b) => (a.data < b.data ? -1 : 1)).forEach((p) => p.detalhes.forEach((d) => { if (d.op === opId) { const j = ps.find((x) => x.obr === p.id); if (j) j.valor += d.valor; else ps.push({ obr: p.id, valor: d.valor }); } }));
  return ps.map((x, i) => ({ k: i + 1, n: ps.length, obr: x.obr, valor: x.valor, texto: (ps.length > 1 ? "(" + (i + 1) + "/" + ps.length + ") " : "") + reais(x.valor) }));
}
/** pedido com várias partes: confirmado só com TODAS as partes obrigatórias confirmadas; partes confirmadas continuam confirmadas */
export function estadoPedido(est, pedido) {
  const ps = Object.values(est.ops).filter((o) => o.pedido === pedido && o.etapa !== ETAPA.CANCELADO && o.etapa !== ETAPA.ESTORNADO && o.etapa !== ETAPA.OUTRO_DESTINO);
  const obrig = ps.filter((o) => o.obrigatoria !== false);
  if (!obrig.length) return { etapa: null, partes: [] };
  const todas = obrig.every((o) => o.etapa === ETAPA.CONFIRMADO && !o.divergencias.length);
  return { etapa: todas ? ETAPA.CONFIRMADO : obrig.some((o) => o.etapa !== ETAPA.DIRECIONADO && o.etapa !== ETAPA.ABERTO) ? ETAPA.CONFERENCIA : ETAPA.DIRECIONADO, partes: ps.map((o) => ({ op: o.id, etapa: o.etapa, confirmada: o.etapa === ETAPA.CONFIRMADO })) };
}

const recusa = (motivo, extra) => Object.assign({ ok: false, motivo }, extra || {});
/** APLICA um evento (muda est). Idempotente por ev.id. Devolve {ok, motivo?, repetido?, ...}. */
export function aplicar(est, ev) {
  if (ev.id != null && est.vistos[ev.id]) return Object.assign({}, est.vistos[ev.id], { repetido: true });
  const r = aplicarSemId(est, ev);
  if (ev.id != null) est.vistos[ev.id] = r;
  return r;
}
function aplicarSemId(est, ev) {
  const op = ev.op != null ? est.ops[ev.op] : null, ob = ev.obr != null ? est.obr[ev.obr] : null;
  switch (ev.tipo) {
    case "obrigacao": {
      if (est.obr[ev.obr]) return recusa("obrigação já existe");
      est.obr[ev.obr] = { id: ev.obr, fornecedor: ev.fornecedor, contexto: ev.contexto || "", data: ev.data, original: inteiro(ev.valor, "valor"), descontos: 0, maquina: 0, ajustes: 0, elegivel: ev.elegivel !== false, noHorizonte: ev.noHorizonte !== false };
      return { ok: true };
    }
    case "corrigir_valor": { if (!ob) return recusa("obrigação não existe"); if (!(inteiro(ev.valor, "valor") >= 0)) return recusa("valor"); ob.original = ev.valor; return { ok: true }; }
    case "desconto": { if (!ob) return recusa("obrigação não existe"); ob.descontos += inteiro(ev.valor, "valor"); return { ok: true }; }
    case "maquina": { if (!ob) return recusa("obrigação não existe"); ob.maquina += inteiro(ev.valor, "valor"); return { ok: true }; }
    case "ajuste": { if (!ob) return recusa("obrigação não existe"); ob.ajustes += inteiro(ev.valor, "valor"); return { ok: true }; }
    case "horizonte": { if (!ob) return recusa("obrigação não existe"); ob.noHorizonte = !!ev.noHorizonte; return { ok: true }; }
    case "reservar": {   // nova instrução (Direcionado). pago:true + etapa "conferencia" = pagamento lançado direto com comprovante
      inteiro(ev.valor, "valor"); if (!(ev.valor > 0)) return recusa("valor", { disponivel: limiteSemAutorizacao(est, ev.fornecedor, ev.contexto, ev.obr), excedente: 0 });
      if (op && op.etapa !== ETAPA.ABERTO) return recusa("operação já existe");
      if (ev.obr && (!ob || ob.fornecedor !== ev.fornecedor)) return recusa("destino não é deste fornecedor");
      const lim = limiteSemAutorizacao(est, ev.fornecedor, ev.contexto, ev.obr);
      if (ev.valor > lim && !ev.autorizado) return recusa("acima", { disponivel: lim, excedente: ev.valor - lim });
      if (op) { op.etapa = ETAPA.DIRECIONADO; op.valor = ev.valor; op.obr = ev.obr || null; op.autorizado = !!ev.autorizado; op.seq = ++est.seq; return { ok: true, reaproveitada: true, excedente: Math.max(0, ev.valor - lim) }; }
      est.ops[ev.op] = { id: ev.op, seq: ++est.seq, confSeq: 0, fornecedor: ev.fornecedor, contexto: ev.contexto || "", obr: ev.obr || null, valor: ev.valor, etapa: ev.etapa === ETAPA.CONFERENCIA ? ETAPA.CONFERENCIA : ETAPA.DIRECIONADO, autorizado: !!ev.autorizado, pago: !!ev.pago || ev.etapa === ETAPA.CONFERENCIA,
        conta: ev.conta || "", favorecido: ev.favorecido || "", pedido: ev.pedido || null, obrigatoria: ev.obrigatoria !== false, divergencias: [], lancado: ev.lancado !== false };
      return { ok: true, excedente: Math.max(0, ev.valor - lim) };
    }
    case "lancar": { if (!op) return recusa("operação não existe"); op.lancado = true; return { ok: true }; }   // lançamento definitivo criado: sem efeito financeiro
    case "conferencia": {   // comprovante chegou: o pagamento bancário ocorreu
      if (!op) return recusa("operação não existe"); if (op.etapa !== ETAPA.DIRECIONADO) return recusa("etapa");
      op.etapa = ETAPA.CONFERENCIA; op.pago = true; return { ok: true };
    }
    case "confirmar": {
      if (!op) return recusa("operação não existe"); if (!RESERVA[op.etapa]) return recusa(op.etapa === ETAPA.CONFIRMADO ? "já confirmado" : "etapa");
      if (op.divergencias.length) return recusa("divergência em revisão");
      op.etapa = ETAPA.CONFIRMADO; op.pago = true; op.confSeq = ++est.confSeq; return { ok: true };
    }
    case "desconfirmar": {   // desfaz a conferência (inverso de confirmar): volta para Conferência e reserva de novo
      if (!op) return recusa("operação não existe"); if (op.etapa !== ETAPA.CONFIRMADO) return recusa("etapa");
      op.etapa = ETAPA.CONFERENCIA; op.confSeq = 0; return { ok: true };
    }
    case "cancelar": {
      if (!op) return recusa("operação não existe"); if (!RESERVA[op.etapa] && op.etapa !== ETAPA.ABERTO) return recusa(op.etapa === ETAPA.CONFIRMADO ? "pagamento já ocorreu" : "etapa");
      if (op.pago) return recusa("pagamento já ocorreu");
      op.etapa = ETAPA.CANCELADO; return { ok: true };
    }
    case "estornar": {   // o dinheiro voltou (documentado): sai do abatimento e da reserva
      if (!op) return recusa("operação não existe"); if (op.etapa === ETAPA.CANCELADO || op.etapa === ETAPA.ESTORNADO || op.etapa === ETAPA.OUTRO_DESTINO) return recusa("etapa");
      op.etapa = ETAPA.ESTORNADO; op.confSeq = 0; return { ok: true };
    }
    case "reabrir": {
      if (!op) return recusa("operação não existe"); if (op.etapa !== ETAPA.CONFIRMADO && !RESERVA[op.etapa]) return recusa("etapa");
      op.etapa = ETAPA.ABERTO; op.confSeq = 0; op.reaberto = true; return { ok: true };
    }
    case "editar_valor": {
      if (!op) return recusa("operação não existe"); inteiro(ev.valor, "valor"); if (!(ev.valor > 0)) return recusa("valor");
      if (op.etapa === ETAPA.CONFIRMADO) return recusa("confirmado: reabrir antes");
      if (!RESERVA[op.etapa]) return recusa("etapa");
      const aumento = ev.valor - op.valor, lim = limiteSemAutorizacao(est, op.fornecedor, op.contexto, op.obr);
      if (aumento > lim && !(ev.autorizado || op.autorizado)) return recusa("acima", { disponivel: lim, excedente: aumento - lim });
      if (ev.autorizado) op.autorizado = true;
      op.valor = ev.valor; return { ok: true };
    }
    case "trocar_conta": { if (!op) return recusa("operação não existe"); op.conta = ev.conta || ""; return { ok: true }; }   // sem efeito no saldo; divergência é evento à parte
    case "trocar_destino": {   // o pagamento não era deste fornecedor: sai deste livro (o registro fica)
      if (!op) return recusa("operação não existe"); if (op.etapa === ETAPA.CANCELADO || op.etapa === ETAPA.ESTORNADO || op.etapa === ETAPA.OUTRO_DESTINO) return recusa("etapa");
      op.etapa = ETAPA.OUTRO_DESTINO; op.confSeq = 0; op.destinoCerto = ev.destino || ""; return { ok: true };
    }
    case "divergir": { if (!op) return recusa("operação não existe"); if (op.divergencias.indexOf(ev.divergencia) < 0) op.divergencias.push(ev.divergencia); return { ok: true }; }
    case "resolver": { if (!op) return recusa("operação não existe"); op.divergencias = op.divergencias.filter((d) => d !== ev.divergencia); return { ok: true }; }
    case "autorizar": { if (!op) return recusa("operação não existe"); op.autorizado = true; return { ok: true }; }   // rateio de excedente autorizado
    case "aplicar_credito": {   // crédito identificável (resíduo da operação ev.op) aplicado a uma obrigação: cada centavo UMA vez
      const cr = posicao(est).creditos.find((c) => c.op === ev.op); if (!cr) return recusa("crédito não existe");
      if (!ob || ob.fornecedor !== cr.fornecedor) return recusa("destino não é deste fornecedor");
      const v = ev.valor == null ? cr.valor : inteiro(ev.valor, "valor"); if (!(v > 0) || v > cr.valor) return recusa("crédito insuficiente", { disponivel: cr.valor });
      est.creditosAplicados.push({ op: ev.op, obr: ev.obr, valor: v }); return { ok: true };
    }
    default: return recusa("evento desconhecido: " + ev.tipo);
  }
}
/** invariantes do próprio modelo (usadas nos testes de propriedade): devolve a lista de violações */
export function invariantes(est) {
  const pos = posicao(est), v = [];
  Object.values(pos.porObr).forEach((p) => {
    if (p.disponivel < 0) v.push("disponível negativo em " + p.id);
    if (p.saldoDevedor - p.credito !== p.saldo) v.push("saldo devedor − crédito ≠ saldo em " + p.id);
    if (p.liquida - p.abatido - p.creditoAplicado !== p.saldo) v.push("líquida − abatimentos − créditos ≠ saldo em " + p.id);
    const sd = p.detalhes.reduce((t, d) => t + d.valor, 0); if (sd !== p.abatido + p.creditoAplicado + p.direcionado + p.conferencia) v.push("soma dos detalhes ≠ colunas em " + p.id);
  });
  // conservação por operação: cada centavo de operação viva aparece exatamente uma vez
  Object.values(est.ops).forEach((o) => { if (o.etapa !== ETAPA.CONFIRMADO && !RESERVA[o.etapa]) return;
    let t = 0; Object.values(pos.porObr).forEach((p) => p.detalhes.forEach((d) => { if (d.op === o.id) t += d.valor; }));
    pos.creditosTodos.concat(pos.alemSolto).forEach((c) => { if (c.op === o.id && !c.obr) t += c.valor; });
    if (t !== o.valor) v.push("operação " + o.id + ": detalhes somam " + t + " de " + o.valor); });
  return v;
}
