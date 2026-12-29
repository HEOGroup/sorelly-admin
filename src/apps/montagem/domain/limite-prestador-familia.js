// Sorelly Admin · montagem — domain/limite-prestador-familia.js
// LIMITE DO PIX PARA PRESTADOR DA FAMÍLIA (29/12/2026, Marcus: "enviar dinheiro para as pessoas corretas, respeitando o saldo real disponível de cada dívida").
// Peça PURA: sem tela e sem banco. A trava dos fornecedores (limite-fornecedor.js) deixava o prestador da família de fora. A tela (direcionar-confirmar.js) e o servidor
// (src/server/trava-saldo-fornecedor.js, dentro da transação do módulo pag) usam esta mesma conta.
//   disponível = falta das dívidas na janela do Direcionar − pago a mais − reserva
//   falta      = baixaDividas (Financeiro familiar): já desconta repasses (automáticos, à mão, pagamento externo) e descontos
//   reserva    = Pix direcionado, agendado ou já recebido que AINDA NÃO virou repasse (cada Pix conta uma vez só, pela origem "pedido#n")
import { baixaDividas, prazoDaDivida } from "@/apps/montagem/domain/financeiro-familiar";
import { dividaNaJanela } from "@/apps/montagem/domain/elegibilidade-pix";
import { chaveDaContaFamilia } from "@/apps/montagem/lib/conta-escolhida";
import { chaveValida } from "@/apps/montagem/lib/chave-do-destino";

const VIVO = { direcionado: 1, agendamento: 1 };
// dinheiro confirmado antes desta data e sem repasse é achado de auditoria, nunca bloqueio automático (mesma data da trava dos fornecedores)
const SEM_VINCULO_DESDE = "2026-12-20";
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const lista = (x) => (Array.isArray(x) ? x : []);
const semAc = (t) => String(t == null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const ehPix = (d, p) => String((d && d.via) || (p && p.forma) || "pix") === "pix";
const diaDe = (v) => { if (!v) return ""; if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10); const t = new Date(v); return isNaN(t) ? "" : new Date(t.getTime() - 3 * 3600e3).toISOString().slice(0, 10); };
const hojeBr = () => diaDe(Date.now());
const soChave = (c) => String(c || "").toLowerCase().replace(/[\s.\-/()+]/g, "");
export const reais = (n) => "R$ " + (Number(n) || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");

const contasDoPrest = (ff, id) => lista(ff.contasBanc).filter((c) => c && c.prestadorId === id && c.ativo !== false);

/** De quem é a divisão: {pr, cb, ambigua} quando vai para um prestador da família; null quando não vai (conta do próprio sócio, fornecedor, empresa...). */
export function prestadorDaDivisao(ff, destino, d) {
  if (!ff || !destino || !d) return null;
  const ps = lista(ff.prest), cbs = lista(ff.contasBanc);
  const prest = (id) => ps.find((p) => p && p.id === id) || null;
  const comConta = (pr, cb) => {
    if (!pr) return null;
    if (cb) return { pr, cb, ambigua: false };
    const l = contasDoPrest(ff, pr.id), chaves = new Set(l.map((c) => soChave(c.chavePix)).filter(Boolean));
    return { pr, cb: l[0] || null, ambigua: chaves.size > 1 };
  };
  const porId = d.contaId && d.contaOrigem === "ff.cb" ? cbs.find((c) => c && c.id === d.contaId) : null;
  if (destino.prestFamId) return comConta(prest(destino.prestFamId), porId && porId.prestadorId === destino.prestFamId ? porId : null);
  if (destino.tipo !== "FAMILIA" || !destino.personaId) return null;
  if (d.contaId && d.contaOrigem === "ff.prest") return comConta(prest(d.contaId), null);
  if (porId) return porId.prestadorId ? comConta(prest(porId.prestadorId), porId) : null;
  const nome = String(d.conta || ""); if (!nome) return null;
  const doNome = cbs.filter((c) => c && c.nome === nome);
  if (doNome.length) {
    const cb = doNome.find((c) => c.personaId === destino.personaId && c.ativo !== false) || doNome.find((c) => c.personaId === destino.personaId) || doNome[0];
    return cb.prestadorId ? comConta(prest(cb.prestadorId), cb) : null;
  }
  const pr = ps.filter((p) => p && p.nome === nome && p.responsavelId === destino.personaId);
  if (!pr.length) return null;
  const um = comConta(pr[0], null); if (um && pr.length > 1) um.ambigua = true; return um;
}

// divisões Pix vivas de um pedido que vão para prestador: [{prest, valor, origem, autorizado, d, achou}]
function divisoesDePrest(ff, destinos, p) {
  if (!p || !VIVO[p.status] || p.exemplo || p.demo || p.fechadoPorSaldo) return [];
  const out = [];
  lista(p.divisoes).forEach((d, k) => {
    if (!d || !ehPix(d, p)) return;
    const a = prestadorDaDivisao(ff, destinos.find((x) => x && x.id === d.destinoId), d);
    if (a) out.push({ prest: a.pr.id, valor: r2(d.valor), origem: p.id + "#" + k, autorizado: !!d.acimaDoSaldo, d, achou: a });
  });
  return out;
}

/** Posição do prestador. opc.hoje; opc.fora = ids de pedido que não entram (os que a própria gravação traz: nem a reserva nem o repasse deles). */
export function posicaoPrestFam(ff, dp, destinos, prestId, opc) {
  const o = opc || {}, hoje = o.hoje || hojeBr(), fora = o.fora || new Set();
  const pxOrigem = {}; lista(ff.pix).forEach((x) => { if (x && x.origemDirecionar) pxOrigem[x.id] = x.origemDirecionar; });
  const origemDe = (r) => r.origemDirecionar || (r.origemPixLancId && pxOrigem[r.origemPixLancId]) || "";
  const daFora = (og) => !!og && fora.has(String(og).split("#")[0]);
  const repasses = lista(ff.repasses).filter((r) => r && !daFora(origemDe(r)));
  const bx = baixaDividas({ ...ff, repasses, dividas: lista(ff.dividas) }, prestId);
  const excesso = r2(bx.sobra);   // tudo que foi pago a mais (baixaDividas já soma a dívida paga além do valor): é crédito da próxima
  let devido = 0;
  bx.lista.forEach((dv) => {
    const falta = bx.porId[dv.id].falta;
    if (falta > 0.005 && dividaNaJanela(prazoDaDivida(dv, hoje), hoje)) devido = r2(devido + falta);
  });
  // repasses que já abatem (os mesmos critérios de baixaDividas): pela origem, ou lançados à mão
  const abatem = repasses.filter((r) => r.prestId === prestId && !(r.semDestino && !r.divId));
  const refletido = new Set(abatem.map(origemDe).filter(Boolean));
  const manuais = abatem.filter((r) => !origemDe(r)), usado = new Set();
  const coberto = (valor, dia) => {
    const m = manuais.find((r) => !usado.has(r.id) && Math.round(r.valor * 100) === Math.round(valor * 100) && (!dia || !r.data || Math.abs(Date.parse(r.data + "T12:00:00Z") - Date.parse(dia + "T12:00:00Z")) <= 5 * 864e5));
    if (m) usado.add(m.id);
    return !!m;
  };
  const reservas = [];
  lista(dp).forEach((p) => {
    if (!p || p.exemplo || p.demo || p.status === "cancelado") return;
    // "pagamento já realizado": o dinheiro já foi e esse caminho não cria repasse. Vale em qualquer etapa do pedido, inclusive no que está sendo gravado.
    lista(p.recebimentos).forEach((z, n) => {
      if (!z || z.estornadoEm || z.desfeitaEm || String(z.via || "pix") !== "pix") return;
      const a = prestadorDaDivisao(ff, destinos.find((x) => x && x.id === z.destinoId), z), v = r2(z.valor), dia = diaDe(z.data || z.ts);
      if (!a || a.pr.id !== prestId || !(v > 0) || (dia && dia < SEM_VINCULO_DESDE) || coberto(v, dia)) return;
      reservas.push({ valor: v, origem: p.id + "#r" + n });
    });
    if (fora.has(p.id)) return;
    divisoesDePrest(ff, destinos, p).forEach((x) => {
      if (x.prest !== prestId || !(x.valor > 0) || refletido.has(x.origem)) return;
      const dia = p.status === "direcionado" ? diaDe(p.confirmadoEm || p.confirmadoRegistroEm) : "";
      if (dia && (dia < SEM_VINCULO_DESDE || coberto(x.valor, dia))) return;
      reservas.push({ valor: x.valor, origem: x.origem });
    });
  });
  const reservado = r2(reservas.reduce((t, x) => t + x.valor, 0));
  return { semPosicao: !bx.lista.length && !(bx.sobra > 0.005), devido, excesso, reservado, reservas, disponivel: Math.max(0, r2(devido - excesso - reservado)) };
}

// divisão NOVA (destino ou conta que não estava gravada como direcionada): a conta e a chave precisam estar certas. Autorização de saldo não libera isto.
function problemaDaConta(s, destino, d, achou) {
  const { pr, cb, ambigua } = achou;
  if (pr.ativo === false || pr.encerrado) return "prestador encerrado";
  if (ambigua) return "o prestador tem mais de uma conta: escolha a conta";
  if (cb && cb.ativo === false) return "conta inativa";
  if (cb && cb.semPix) return "conta marcada: não recebe Pix";
  const ch = chaveDaContaFamilia(s, destino, cb ? { contaId: cb.id, contaOrigem: "ff.cb" } : { contaId: pr.id, contaOrigem: "ff.prest" });
  if (!ch || ch.semChave || !chaveValida(ch.chave)) return "chave Pix pendente ou inválida";
  return "";
}
// a instrução que veio NESTA gravação (parte do lançamento) tem que ter a chave de hoje do cadastro
function chaveMudou(s, destino, d, achou, partes) {
  const { pr, cb } = achou;
  const ch = chaveDaContaFamilia(s, destino, cb ? { contaId: cb.id, contaOrigem: "ff.cb" } : { contaId: pr.id, contaOrigem: "ff.prest" });
  if (!ch || !ch.chave) return false;
  return partes.some((q) => q.destinoId === d.destinoId && (cb ? q.contaId === cb.id || String(q.descricao || "").indexOf(cb.nome) >= 0 : String(q.descricao || "").indexOf(pr.nome) >= 0) && q.pix && q.pix.chave && soChave(q.pix.chave) !== soChave(ch.chave));
}
function partesNovas(guardado, novo, chaves) {
  const out = [];
  (chaves || []).forEach((k) => {
    if (!k.startsWith("lf_") || !novo[k]) return;
    const antes = new Set(); lista(guardado[k] && guardado[k].linhas).forEach((l) => lista(l && l.partes).forEach((q) => { if (q && q.pix) antes.add(JSON.stringify(q.pix)); }));
    lista(novo[k].linhas).forEach((l) => lista(l && l.partes).forEach((q) => { if (q && q.pix && !antes.has(JSON.stringify(q.pix))) out.push(q); }));
  });
  return out;
}
const chaveDiv = (d) => [d.destinoId || "", d.conta || "", d.contaId || ""].join("|");
const voltar = (novo, guardado, k) => { const g = guardado[k], n = novo[k]; if (g) novo[k] = g; else novo[k] = { ...n, status: "fila", divisoes: [] }; };

/** Esta gravação sobe ou troca Pix de prestador da família? (o servidor só lê o resto do banco quando sim) */
export function mexeEmPrestFam(ff, destinos, guardado, novo, chaves) {
  return (chaves || []).some((k) => {
    if (!k.startsWith("dp_")) return false;
    const antes = divisoesDePrest(ff, destinos, guardado[k]);
    return divisoesDePrest(ff, destinos, novo[k]).some((x) => !antes.some((y) => y.prest === x.prest && chaveDiv(y.d) === chaveDiv(x.d) && y.valor >= x.valor - 0.005));
  });
}

/** est = {ff, cp, dp}. Devolve [{destino, nome, pedidos, aumento, disponivel, motivo}] e, em `novo`, volta cada pedido recusado ao guardado (mesmo formato de aplicarLimite). */
export function aplicarLimiteFamilia(est, guardado, novo, chaves, opc) {
  const o = opc || {}, ff = est.ff, destinos = lista(est.cp && est.cp.destinos);
  if (!ff || !destinos.length) return [];
  const fora = [], partes = partesNovas(guardado, novo, chaves);
  const recusar = (pids, x, aumento, disponivel, motivo) => { pids.forEach((k) => voltar(novo, guardado, k)); fora.push({ destino: x.d.destinoId, nome: x.achou.pr.nome, pedidos: pids, aumento, disponivel, motivo }); };
  const dpKeys = (chaves || []).filter((k) => k.startsWith("dp_"));
  // 1) conta, chave e favorecido das divisões novas
  dpKeys.forEach((k) => {
    const g = guardado[k], ja = new Set((g && VIVO[g.status] ? lista(g.divisoes) : []).map(chaveDiv));
    divisoesDePrest(ff, destinos, novo[k]).forEach((x) => {
      if (ja.has(chaveDiv(x.d)) || !novo[k] || !VIVO[novo[k].status]) return;
      const dest = destinos.find((z) => z.id === x.d.destinoId), s = { cp: est.cp, ff };
      const m = problemaDaConta(s, dest, x.d, x.achou) || (chaveMudou(s, dest, x.d, x.achou, partes) ? "a chave Pix mudou enquanto direcionava: atualize a tela" : "");
      if (m) recusar([k], x, x.valor, null, m);
    });
  });
  // 2) saldo, por prestador (dois destinos ou contas do mesmo prestador somam)
  const grupos = {};
  dpKeys.forEach((k) => {
    divisoesDePrest(ff, destinos, novo[k]).forEach((x) => { const g = grupos[x.prest] || (grupos[x.prest] = { x, novo: 0, antes: 0, autorizado: true, pids: [] }); g.novo = r2(g.novo + x.valor); if (g.pids.indexOf(k) < 0) g.pids.push(k); g.autorizado = g.autorizado && x.autorizado; });
    divisoesDePrest(ff, destinos, guardado[k]).forEach((x) => { if (grupos[x.prest]) grupos[x.prest].antes = r2(grupos[x.prest].antes + x.valor); });
  });
  Object.keys(grupos).forEach((id) => {
    const g = grupos[id], aumento = r2(g.novo - g.antes);
    if (aumento <= 0.005) return;
    const ids = new Set(dpKeys.map((k) => k.slice(3)));
    const pos = posicaoPrestFam(ff, est.dp, destinos, id, { hoje: o.hoje, fora: ids });
    if (pos.semPosicao || g.novo <= pos.disponivel + 0.005) return;
    if (g.autorizado && o.direcao) return;   // autorização explícita da direção (fica no pedido)
    recusar(g.pids, g.x, aumento, Math.max(0, r2(pos.disponivel - g.antes)), g.autorizado ? "autorização só da direção" : "acima do disponível");
  });
  return fora;
}
