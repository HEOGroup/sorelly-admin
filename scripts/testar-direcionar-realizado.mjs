// Teste do Pagamento já realizado e da Isenção no Direcionar (05/12/2026). Roda: node scripts/testar-direcionar-realizado.mjs
import { createJiti } from "jiti";
import path from "node:path";
const jiti = createJiti(import.meta.url, { alias: { "@": path.resolve("src") } });
const { dpReduz, saldoPedido, vivos } = jiti("../src/apps/montagem/domain/direcionar-pix.js");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if(cond){ ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra ? " -> " + extra : "")); } };
const r2 = (n) => Math.round(n * 100) / 100;
const hoje = (() => { const n = new Date(); return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0"); })();
// caso real: Kethlin, R$ 986,70 + R$ 22,00 (diferença do brinde), pago em um Pix só de R$ 1.008,70 em 04/12
const pedido = (o) => Object.assign({ id: "PI1", origem: "interno", internoId: "1", quem: "Kethlin Gabrielly dos Santos", status: "fila", valor: 1008.70, forma: "pix", divisoes: [], recebidoEm: Date.now(),
  partes: [{ forma: "pix", valor: 986.70 }, { forma: "pix", valor: 22, brinde: true }], linhas: [0, 1] }, o || {});
let s = { dp: { pix: [pedido()], regras: [] } };
const run = (a) => { const r = dpReduz(s, Object.assign({ por: "Teste" }, a)); if(r.patch.dp) s = Object.assign({}, s, { dp: r.patch.dp }); return r; };
const it = () => s.dp.pix.find(x => x.id === "PI1");
const rz = (v, d, o) => run(Object.assign({ op: "realizado", id: "PI1", valor: v, data: d === undefined ? "2026-12-04" : d, destinoId: "D34", conta: "Sicredi", via: "pix" }, o || {}));

console.log("1. caso real: um Pix de R$ 1.008,70 pago em 04/12");
let r = rz(1008.70);
t("pedido saiu da fila (direcionado)", it().status === "direcionado", it().status);
t("saldo zero", saldoPedido(it()).saldo === 0, JSON.stringify(saldoPedido(it())));
t("recebido R$ 1.008,70 e isentado R$ 0,00", saldoPedido(it()).recebido === 1008.70 && saldoPedido(it()).isentado === 0);
const dv = it().divisoes;
t("divisões somam R$ 1.008,70 e seguem as duas partes (pix#0 e pix#1)", r2(dv.reduce((a, d) => a + d.valor, 0)) === 1008.70 && dv.map(d => d.parte).join() === "pix#0,pix#1" && dv[0].valor === 986.70 && dv[1].valor === 22, JSON.stringify(dv));
t("todas as divisões na conta que recebeu", dv.every(d => d.destinoId === "D34" && d.conta === "Sicredi"));
t("data do pagamento = 04/12/2026", new Date(it().confirmadoEm).toISOString().slice(0, 10) === "2026-12-04" || new Date(it().confirmadoEm).getDate() === 4, String(new Date(it().confirmadoEm)));
t("histórico guardado", it().historico.some(h => /pagamento já realizado/.test(h.acao)));
t("recebimento duplicado em pedido fechado recusado", rz(1008.70).patch.dp === undefined);

console.log("2. pagamento parcial e duplicidade");
s = { dp: { pix: [pedido()], regras: [] } };
r = rz(500);
t("parcial: continua na fila com saldo R$ 508,70", it().status === "fila" && saldoPedido(it()).saldo === 508.70, JSON.stringify(saldoPedido(it())));
r = rz(500);
t("mesmo valor, data e conta de novo = recusado", r.patch.dp === undefined && /já está registrado/.test(r.msg), r.msg);
r = rz(600, "2026-12-04", { conta: "Itaú" });
t("valor acima do saldo = recusado", r.patch.dp === undefined && /passa do saldo/.test(r.msg), r.msg);
r = run({ op: "confirma", id: "PI1" });
t("confirmar pelo caminho normal com recebimento aberto = recusado", r.patch.dp === undefined && /Pagamento já realizado/.test(r.msg), r.msg);
r = rz(508.70, "2026-12-05", { destinoId: "D46", conta: "Itaú" });
t("segundo recebimento fecha o saldo: saiu da fila", it().status === "direcionado" && saldoPedido(it()).saldo === 0);
t("duas contas: divisões somam o devido", r2(it().divisoes.reduce((a, d) => a + d.valor, 0)) === 1008.70 && new Set(it().divisoes.map(d => d.destinoId)).size === 2, JSON.stringify(it().divisoes));
t("data = a do último recebimento (05/12)", new Date(it().confirmadoEm).getDate() === 5);

console.log("3. validações");
s = { dp: { pix: [pedido()], regras: [] } };
t("sem conta = recusado", rz(100, "2026-12-04", { destinoId: "" }).patch.dp === undefined);
t("sem data = recusado", rz(100, "").patch.dp === undefined);
t("data no futuro = recusado", rz(100, "2999-01-01").patch.dp === undefined);
t("valor zero = recusado", rz(0).patch.dp === undefined);
t("nada foi gravado nas recusas", (it().recebimentos || []).length === 0);

console.log("4. isenção parcial (R$ 5) na diferença do brinde e depois o recebimento");
s = { dp: { pix: [pedido()], regras: [] } };
r = run({ op: "isentar", id: "PI1", n: 1, valor: 5, motivo: "Diferença pequena" });
t("sem motivo = recusado", run({ op: "isentar", id: "PI1", n: 1, valor: 5, motivo: "" }).patch.dp === undefined);
t("08/12: isentar o Pix comum (parte 0) = recusado (só a diferença do brinde)", run({ op: "isentar", id: "PI1", n: 0, valor: 5, motivo: "Diferença pequena" }).patch.dp === undefined);
t("devido R$ 1.008,70, isentado R$ 5,00, recebido R$ 0,00, saldo R$ 1.003,70", JSON.stringify(saldoPedido(it())) === JSON.stringify({ devido: 1008.70, recebido: 0, isentado: 5, saldo: 1003.70 }), JSON.stringify(saldoPedido(it())));
t("isenção não vira dinheiro recebido", saldoPedido(it()).recebido === 0 && (it().recebimentos || []).length === 0);
t("pedido continua na fila", it().status === "fila");
t("registra responsável, valor, data e motivo", it().isencoes[0].por === "Teste" && it().isencoes[0].valor === 5 && !!it().isencoes[0].ts && it().isencoes[0].motivo === "Diferença pequena");
r = rz(1003.70);
t("recebido + isentado fecha o devido; pedido sai da fila", it().status === "direcionado" && saldoPedido(it()).saldo === 0 && saldoPedido(it()).recebido === 1003.70 && saldoPedido(it()).isentado === 5);
t("divisões somam só o recebido (R$ 1.003,70)", r2(it().divisoes.reduce((a, d) => a + d.valor, 0)) === 1003.70);

console.log("5. isenção total de um pagamento (a diferença de R$ 22,00)");
s = { dp: { pix: [pedido()], regras: [] } };
r = run({ op: "isentar", id: "PI1", n: 1, valor: 22, motivo: "Diferença de brinde" });
t("o pagamento vira desconto (isento) e o saldo cai para R$ 986,70", it().partes[1].forma === "desconto" && saldoPedido(it()).saldo === 986.70 && saldoPedido(it()).isentado === 22, JSON.stringify(saldoPedido(it())));
r = rz(986.70);
t("recebe R$ 986,70 e o pedido sai da fila", it().status === "direcionado" && it().divisoes.length === 1 && it().divisoes[0].parte === "pix#0");
t("valor acima do pagamento = recusado", (() => { s = { dp: { pix: [pedido()], regras: [] } }; return run({ op: "isentar", id: "PI1", n: 1, valor: 30, motivo: "teste" }).patch.dp === undefined; })());

console.log("6. isenção de tudo (sem receber nada)");
s = { dp: { pix: [pedido({ partes: [{ forma: "pix", valor: 8, brinde: true }], linhas: undefined, valor: 8 })], regras: [] } };
r = run({ op: "isentar", id: "PI1", n: 0, valor: 8, motivo: "Resíduo" });
t("saiu da fila com recebido R$ 0,00 e isentado R$ 8,00", it().status === "direcionado" && saldoPedido(it()).recebido === 0 && saldoPedido(it()).isentado === 8 && it().divisoes.length === 0, JSON.stringify(saldoPedido(it())));

console.log("7. desfazer isenção e estornar recebimento");
s = { dp: { pix: [pedido({ partes: [{ forma: "pix", valor: 986.70, brinde: true }, { forma: "pix", valor: 22, brinde: true }] })], regras: [] } };   // 08/12/2026: isenção só em parte de brinde
run({ op: "isentar", id: "PI1", n: 0, valor: 5, motivo: "Resíduo" }); run({ op: "isentar", id: "PI1", n: 1, valor: 22, motivo: "Brinde" });
const [i5, i22] = it().isencoes.map(x => x.id);
r = run({ op: "isenta_desfaz", id: "PI1", iid: i5 });
t("desfez a parcial: valor volta a R$ 986,70 na parte e saldo R$ 986,70", it().partes[0].valor === 986.70 && saldoPedido(it()).saldo === 986.70, JSON.stringify(saldoPedido(it())));
t("isenção desfeita fica no histórico (quem e quando)", it().isencoes[0].desfeitaPor === "Teste" && !!it().isencoes[0].desfeitaEm && vivos(it().isencoes).length === 1);
t("desfazer duas vezes = recusado", run({ op: "isenta_desfaz", id: "PI1", iid: i5 }).patch.dp === undefined);
r = run({ op: "isenta_desfaz", id: "PI1", iid: i22 });
t("desfez a total: o pagamento volta a Pix e o saldo a R$ 1.008,70", it().partes[1].forma === "pix" && saldoPedido(it()).saldo === 1008.70 && it().valorOriginal === undefined, JSON.stringify(saldoPedido(it())));
rz(1008.70);
t("fechado pelo recebimento", it().status === "direcionado");
t("estornar com pedido fechado = recusado (reabrir antes)", run({ op: "estorna_recebimento", id: "PI1", rid: it().recebimentos[0].id }).patch.dp === undefined);
run({ op: "reabre", id: "PI1" });
t("reabrir: volta para a fila sem divisões e sem perder o recebimento", it().status === "fila" && it().divisoes.length === 0 && vivos(it().recebimentos).length === 1 && saldoPedido(it()).saldo === 0);
r = run({ op: "concluir_saldo", id: "PI1" });
t("saldo zero: concluir fecha de novo sem duplicar", it().status === "direcionado" && it().divisoes.length === 2 && vivos(it().recebimentos).length === 1);
run({ op: "reabre", id: "PI1" });
r = run({ op: "estorna_recebimento", id: "PI1", rid: it().recebimentos[0].id, motivo: "Pix não caiu" });
t("estorno: saldo volta a R$ 1.008,70 e o recebimento fica no histórico", saldoPedido(it()).saldo === 1008.70 && it().recebimentos[0].estornadoPor === "Teste" && it().recebimentos[0].estornoMotivo === "Pix não caiu");
t("depois do estorno o mesmo valor pode ser registrado de novo (sem duplicar)", rz(1008.70).patch.dp !== undefined && vivos(it().recebimentos).length === 1 && it().recebimentos.length === 2);

console.log("8. reenvio do atendimento não desfaz nem duplica");
s = { dp: { pix: [pedido()], regras: [] } };
rz(500);
r = run({ op: "int_pedir", internoId: "1", nome: "Kethlin", abertas: [{ forma: "pix", valor: 986.70, linha: 0 }, { forma: "pix", valor: 22, linha: 1, brinde: true }], pagos: [] });
t("pedido com recebimento fica como está", it().status === "fila" && vivos(it().recebimentos).length === 1 && saldoPedido(it()).saldo === 508.70 && s.dp.pix.length === 1);

console.log("9. caminho completo pelo reducer: o atendimento e o acerto recebem a conta, a isenção e o estorno");
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { contasDefinidas } = await jiti.import("@/apps/montagem/domain/atendimento-interno");
const lin = (tipo, v) => ({ tipo, forma: "pix", valor: v, isento: false, enviada: true, partes: [{ descricao: "", valor: v, comprovante: null, ok: false }] });
const base = () => ({ usuario: "Marcus", dp: { pix: [pedido()], regras: [], contasRep: {}, contasRepExtra: {} }, cp: { destinos: [{ id: "D34", nome: "CNPJ 34 · Sorelly", tipo: "CNPJ", ativo: true }], orientacoes: [], lanc: [] },
  lancFin: [{ id: "LF1", internoId: "1", nome: "Kethlin", linhas: [lin("pagamento", 986.70), lin("brinde", 22)], finalizado: false, conferido: false }] });
const A = (st, a) => reducer(st, Object.assign({ type: "DP", por: "Marcus", id: "PI1" }, a));
const L = (st) => st.lancFin[0].linhas;
const P = (st) => st.dp.pix.find(x => x.id === "PI1");
let st = A(base(), { op: "realizado", valor: 1008.70, data: "2026-12-04", destinoId: "D34", conta: "Sicredi", via: "pix" });
t("o pedido saiu da fila e a data é 04/12", P(st).status === "direcionado" && new Date(P(st).confirmadoEm).getDate() === 4, P(st).status);
t("as duas linhas do atendimento receberam a conta (CNPJ 34 · Sicredi)", L(st).every(l => contasDefinidas(l) && /CNPJ 34/.test(l.partes[0].descricao) && /Sicredi/.test(l.partes[0].descricao)), JSON.stringify(L(st).map(l => l.partes)));
t("Direcionar não duplica: um só pedido", st.dp.pix.length === 1);
st = A(st, { op: "reabre" });
t("reabrir devolve as linhas ao atendimento (sem conta) e o recebimento fica", L(st).every(l => !contasDefinidas(l)) && P(st).status === "fila" && P(st).recebimentos.length === 1);

st = A(base(), { op: "isentar", n: 1, valor: 5, motivo: "Resíduo" });   // 08/12/2026: só a diferença do brinde recebe isenção
t("isenção parcial na fila ainda não mexe no acerto", L(st)[1].valor === 22 && !L(st)[1].isencaoPedido);
t("08/12: isentar o Pix comum de R$ 986,70 = recusado", A(base(), { op: "isentar", n: 0, valor: 5, motivo: "Resíduo" }).dp === base().dp || !vivos(P(A(base(), { op: "isentar", n: 0, valor: 5, motivo: "Resíduo" })).isencoes).length);
st = A(st, { op: "realizado", valor: 1003.70, data: "2026-12-04", destinoId: "D34", conta: "Sicredi" });
t("fechado: a linha do brinde passa a valer R$ 17,00 e guarda o original R$ 22,00", L(st)[1].valor === 17 && L(st)[1].valorOriginal === 22 && contasDefinidas(L(st)[1]), JSON.stringify(L(st)[1]));
t("o pagamento de R$ 986,70 continua inteiro", L(st)[0].valor === 986.70 && contasDefinidas(L(st)[0]));
st = A(st, { op: "reabre" });
st = A(st, { op: "isenta_desfaz", iid: P(st).isencoes[0].id });
t("isenção desfeita: a linha volta a R$ 22,00 sem marca de isenção", L(st)[1].valor === 22 && L(st)[1].valorOriginal === undefined && P(st).valor === 1008.70 && P(st).valorOriginal === undefined, JSON.stringify(L(st)[1]));
t("o recebimento continua registrado e o saldo é só a isenção devolvida (R$ 5,00)", saldoPedido(P(st)).recebido === 1003.70 && saldoPedido(P(st)).saldo === 5, JSON.stringify(saldoPedido(P(st))));

st = A(base(), { op: "isentar", n: 1, valor: 22, motivo: "Brinde" });
st = A(st, { op: "realizado", valor: 986.70, data: "2026-12-04", destinoId: "D34", conta: "Sicredi" });
t("isenção total: a linha da diferença fica isenta, sem conta, e não é dinheiro recebido", L(st)[1].isento === true && L(st)[1].partes.length === 0 && /Isenção/.test(L(st)[1].auto) && P(st).recebimentos.reduce((a, z) => a + z.valor, 0) === 986.70);
st = A(st, { op: "reabre" });
st = A(st, { op: "isenta_desfaz", iid: P(st).isencoes[0].id });
t("isenção total desfeita: a linha volta a ser cobrada", L(st)[1].isento === false && L(st)[1].valor === 22 && L(st)[1].partes.length === 1 && P(st).partes[1].forma === "pix", JSON.stringify(L(st)[1]));

st = A(base(), { op: "realizado", valor: 1008.70, data: "2026-12-04", destinoId: "D34", conta: "Sicredi" });
const sf = st;
st = A(st, { op: "estorna_recebimento", rid: P(st).recebimentos[0].id });
t("estornar com pedido já direcionado: recusado, nada muda", P(st).status === "direcionado" && vivos(P(st).recebimentos).length === 1);

console.log("10. representante: um Pix de R$ 1.008,70 paga dois pedidos do mesmo acerto (R$ 986,70 + R$ 22,00)");
const repPed = (id, pid, v) => ({ id, origem: "rep", kitId: "K1", pid, quem: "Representante Jessica Castro", repOrigem: "Jessica Castro", revendedora: "Kethlin Gabrielly dos Santos", status: "fila", valor: v, forma: "pix", divisoes: [], recebidoEm: Date.now(), pagos: [] });
const linRep = (pid, v) => ({ tipo: "pagamento", forma: "pix", valor: v, pid, isento: false, enviada: true, partes: [{ descricao: "", valor: v, comprovante: null, ok: false }] });
const baseRep = () => ({ usuario: "Marcus", dp: { pix: [repPed("ra", "p1", 986.70), repPed("rb", "p2", 22)], regras: [], contasRep: {}, contasRepExtra: {} }, cp: { destinos: [{ id: "D34", nome: "CNPJ 34 · Sorelly", tipo: "CNPJ", ativo: true }], orientacoes: [], lanc: [] },
  lancFin: [{ id: "LFR_PK1", repAcertoId: "K1", origem: "rep", nome: "Kethlin", linhas: [linRep("p1", 986.70), linRep("p2", 22)], finalizado: false, conferido: false }] });
const B = (st, a) => reducer(st, Object.assign({ type: "DP", por: "Marcus" }, a));
const PR = (st, id) => st.dp.pix.find(x => x.id === id);
let sr = B(baseRep(), { op: "realizado", id: "ra", ids: ["ra", "rb"], valor: 1008.70, data: "2026-12-04", destinoId: "D34", conta: "Sicredi" });
t("os dois pedidos saíram da fila com saldo zero", PR(sr, "ra").status === "direcionado" && PR(sr, "rb").status === "direcionado" && saldoPedido(PR(sr, "ra")).saldo === 0 && saldoPedido(PR(sr, "rb")).saldo === 0);
t("recebido R$ 986,70 e R$ 22,00 = R$ 1.008,70, uma conta só", PR(sr, "ra").recebimentos[0].valor === 986.70 && PR(sr, "rb").recebimentos[0].valor === 22 && PR(sr, "ra").recebimentos[0].grupo === PR(sr, "rb").recebimentos[0].grupo);
t("as linhas do acerto da representante receberam a conta", sr.lancFin[0].linhas.every(l => contasDefinidas(l) && /CNPJ 34/.test(l.partes[0].descricao)), JSON.stringify(sr.lancFin[0].linhas.map(l => l.partes)));
t("repetir o mesmo pagamento = recusado (pedidos já fora da fila)", B(sr, { op: "realizado", id: "ra", ids: ["ra", "rb"], valor: 1008.70, data: "2026-12-04", destinoId: "D34", conta: "Sicredi" }).dp === sr.dp);
let sr2 = B(baseRep(), { op: "realizado", id: "ra", ids: ["ra", "rb"], valor: 1000, data: "2026-12-04", destinoId: "D34", conta: "Sicredi" });
// 05/12/2026 (Marcus): saldo residual até R$ 10,00 de pedido com pagamento recebido vira isenção automática; o R$ 8,70 que sobra fecha o pedido como isentado
t("08/12: R$ 1.000,00: o primeiro fecha (R$ 986,70); o segundo (pagamento comum, sem marca de brinde) recebe R$ 13,30 e o saldo de R$ 8,70 continua na fila, sem isenção", PR(sr2, "ra").status === "direcionado" && PR(sr2, "rb").status === "fila" && saldoPedido(PR(sr2, "rb")).recebido === 13.30 && saldoPedido(PR(sr2, "rb")).isentado === 0 && saldoPedido(PR(sr2, "rb")).saldo === 8.70, JSON.stringify(saldoPedido(PR(sr2, "rb"))));
let sr3 = B(baseRep(), { op: "realizado", id: "ra", ids: ["ra", "rb"], valor: 990, data: "2026-12-04", destinoId: "D34", conta: "Sicredi" });
t("R$ 990,00: sobra R$ 18,70 (acima de R$ 10,00), não isenta sozinho e o segundo continua na fila", PR(sr3, "rb").status === "fila" && saldoPedido(PR(sr3, "rb")).saldo === 18.70 && saldoPedido(PR(sr3, "rb")).isentado === 0, JSON.stringify(saldoPedido(PR(sr3, "rb"))));
t("acima do total do acerto = recusado e nada gravado", B(baseRep(), { op: "realizado", id: "ra", ids: ["ra", "rb"], valor: 1008.71, data: "2026-12-04", destinoId: "D34" }).dp.pix.every(x => !x.recebimentos));
t("pedidos de acertos diferentes não dividem pagamento", (() => { const b = baseRep(); b.dp.pix[1].kitId = "K2"; return B(b, { op: "realizado", id: "ra", ids: ["ra", "rb"], valor: 1008.70, data: "2026-12-04", destinoId: "D34" }).dp.pix.every(x => !x.recebimentos); })());

console.log("11. dados reais da Kethlin (formato gravado no banco em 05/12/2026, sem partes, comprovante só com nome)");
const real = (id, pid, v, ts) => ({ aPagar: 1008.7, atendente: "", comprovante: { nome: "dc23784f.jpeg" }, divida: 0, divisoes: [], forma: "pix", id, kitId: "U1795825346699", maq: "", obs: "Pagamento · pedido pelo admin das representantes", origem: "rep", pagos: [], pid, quem: "Representante Jessica Castro", recebidoEm: ts, repOrigem: "Jessica Castro", revendedora: "Kethlin Gabrielly dos Santos", status: "fila", valor: v, vendas: 1518 });
const lr = (pid, v, ts) => ({ data: "2026-12-04", enviada: false, forma: "pix", isento: false, parcelas: 1, partes: [{ comprovante: { nome: "dc23784f.jpeg", url: "/api/arquivo/ar_x.jpg" }, descricao: "", ok: false, valor: v }], pedidoTs: ts, pid, tipo: "pagamento", valor: v });
const baseReal = () => ({ usuario: "Marcus", dp: { pix: [real("rpmx9kjt6arii", "pmx9kjt6arii", 986.7, 1796424139383), real("rpmx9lbo93aw9", "pmx9lbo93aw9", 22, 1796425439371)], regras: [], contasRep: {}, contasRepExtra: {} }, cp: { destinos: [{ id: "D34", nome: "CNPJ 34 · Sorelly", tipo: "CNPJ", ativo: true }], orientacoes: [], lanc: [] },
  lancFin: [{ conferido: false, enviadoTs: 1796424139380, etapaComprovantes: true, finalizado: true, id: "LFR_PU1795825346699", linhas: [lr("pmx9kjt6arii", 986.7, 1796424139380), lr("pmx9lbo93aw9", 22, 1796425439368)], nome: "Kethlin Gabrielly dos Santos", origem: "rep", pedidoRep: "U1795825346699", por: "Jessica Castro", repAcertoId: "AC1796425895560" }] });
const ids2 = ["rpmx9kjt6arii", "rpmx9lbo93aw9"];
let sk = B(baseReal(), { op: "realizado", id: ids2[0], ids: ids2, valor: 1008.70, data: "2026-12-04", destinoId: "D34", conta: "Sicredi Serenity", via: "pix" });
t("real: os dois pedidos saíram da fila", ids2.every(i => PR(sk, i).status === "direcionado"), ids2.map(i => PR(sk, i).status).join());
t("real: recebido 986,70 + 22,00, saldo zero", PR(sk, ids2[0]).recebimentos[0].valor === 986.70 && PR(sk, ids2[1]).recebimentos[0].valor === 22 && ids2.every(i => saldoPedido(PR(sk, i)).saldo === 0));
t("real: sem ids (só o primeiro): R$ 1.008,70 passa do saldo e nada é gravado", B(baseReal(), { op: "realizado", id: ids2[0], valor: 1008.70, data: "2026-12-04", destinoId: "D34" }).dp.pix.every(x => !x.recebimentos));

console.log("\n" + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
