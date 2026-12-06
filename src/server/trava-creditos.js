// TRAVA DO CRÉDITO DE PAGAMENTO A MAIS NO SERVIDOR (diretoria, 05/12/2026; auditoria dos acertos, item D4).
// O crédito nasce da conta do acerto de origem e é consumido pelo registro do acerto que o usa (domain/credito-acerto.js). A tela confere antes de finalizar,
// mas duas telas podem usar o mesmo crédito ao mesmo tempo. Aqui o servidor é a última conferência, DENTRO da transação que grava o acerto (módulo travado):
//   - o acerto novo só leva o crédito que ainda tem saldo confirmado na hora da gravação; o que passar é tirado e fica marcado no registro (creditoPagamento.recusado);
//   - o acerto NÃO é recusado (a representante conclui o atendimento): sem o crédito, a diferença aparece como falta, pela conta de sempre (faltaDe);
//   - depois de gravado, o crédito usado não muda por edição da tela (diferença parcial que mexe em creditoPagamento não entra).
// Nada é apagado nem alterado no que já está guardado. Este arquivo não abre o banco: quem chama entrega a consulta da transação.
import { creditosPagamento } from "../apps/montagem/domain/credito-acerto.js";
import { aplicar } from "../apps/montagem/lib/estado-patch.js";

const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const objeto = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const MOTIVO = "Crédito já usado ou sem saldo confirmado na hora da gravação";

// PURA. reg = acerto que chegou · acertos = acertos já guardados da mesma base (com os que chegaram antes nesta gravação). Devolve {reg, recusado}.
// O próprio registro não conta (exceto): mandar o mesmo acerto de novo dá o mesmo resultado.
export function limitarCreditoDoAcerto(reg, acertos, opt) {
  const itens = objeto(reg) && objeto(reg.creditoPagamento) ? reg.creditoPagamento.itens : null;
  if (!Array.isArray(itens) || !itens.length) return { reg, recusado: 0 };
  const saldo = {};
  creditosPagamento((acertos || []).filter((a) => a && a.id !== reg.id), reg.rev, Object.assign({}, opt, { exceto: reg.id })).forEach((c) => { saldo[c.origemId] = c.saldo; });
  const aceitos = [], vistos = {}; let total = 0, pedido = 0;
  itens.forEach((x) => {
    if (!x || !(x.valor > 0.004)) return;
    pedido += Number(x.valor); const id = String(x.origemId || "");
    if (!id || vistos[id]) return; vistos[id] = 1;
    const v = Math.min(r2(x.valor), saldo[id] || 0);
    if (v > 0.004) { aceitos.push({ origemId: id, valor: r2(v) }); total += v; }
  });
  total = r2(total); pedido = r2(pedido);
  if (pedido - total <= 0.009) return { reg, recusado: 0 };
  return { reg: Object.assign({}, reg, { creditoPagamento: Object.assign({}, reg.creditoPagamento, { usado: total, itens: aceitos, recusado: r2(pedido - total), recusadoMotivo: MOTIVO }) }), recusado: r2(pedido - total) };
}

// PURA. Tira de uma diferença parcial ($o/$d) a mudança de creditoPagamento. Devolve true se tirou.
export function tirarEdicaoDeCredito(op) {
  if (!objeto(op) || "$set" in op) return false;
  let tirou = false;
  if (objeto(op.$o) && "creditoPagamento" in op.$o) { delete op.$o.creditoPagamento; tirou = true; }
  if (Array.isArray(op.$d) && op.$d.includes("creditoPagamento")) { op.$d = op.$d.filter((k) => k !== "creditoPagamento"); tirou = true; }
  return tirou;
}

// Módulo aci (Atendimento interno), chamada dentro da transação da gravação. Devolve [{chave, recusado, motivo}] do que mudou em `chegou`.
export async function protegerCreditoAci(chegou, modo, consulta) {
  const mexidos = [], novos = [];
  Object.keys(chegou || {}).forEach((k) => {
    if (!k.startsWith("a_")) return;
    if (modo === "patch" && objeto(chegou[k]) && !("$set" in chegou[k])) { if (tirarEdicaoDeCredito(chegou[k])) mexidos.push({ chave: k, recusado: 0, motivo: "Crédito de um acerto gravado não muda pela tela" }); return; }
    let v = chegou[k]; if (modo === "patch") { try { v = aplicar(undefined, v); } catch { v = null; } }
    if (objeto(v) && v.tipo === "acerto" && objeto(v.creditoPagamento) && Array.isArray(v.creditoPagamento.itens) && v.creditoPagamento.itens.length) novos.push({ chave: k, reg: v });
  });
  if (!novos.length) return mexidos;
  const nomes = Array.from(new Set(novos.map((n) => String(n.reg.rev || "").toLowerCase().trim()).filter(Boolean)));
  // só os campos da conta (sem formulário, assinatura, peças e memória): o acerto do aci chega a pesar centenas de KB
  const r = await consulta(
    "select (e.value - 'formSnapshot' - 'assinatura' - 'memoria' - 'pecasVendidas' - 'pecasBrinde' - 'pecasTrocas' - 'brindesLancados') as reg from sorelly.estado_modulo m cross join lateral jsonb_each(m.conteudo) e " +
    "where m.modulo = 'aci' and e.key like 'a\\_%' and jsonb_typeof(e.value) = 'object' and e.value->>'tipo' = 'acerto' and lower(btrim(e.value->>'rev')) = any($1::text[])", [nomes]);
  const guardados = r.rows.map((x) => x.reg).filter(objeto);
  novos.sort((a, b) => (a.chave < b.chave ? -1 : 1)).forEach((n) => {
    const res = limitarCreditoDoAcerto(n.reg, guardados);
    if (res.recusado > 0) { chegou[n.chave] = modo === "patch" ? { $set: res.reg } : res.reg; mexidos.push({ chave: n.chave, recusado: res.recusado, motivo: MOTIVO }); }
    guardados.push(res.reg);   // o próximo acerto desta mesma gravação já enxerga o uso deste
  });
  return mexidos;
}
