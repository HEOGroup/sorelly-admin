// Teste da leitura única do recebido por acerto (domain/recebido-oficial.js). Dados fictícios.
import assert from "node:assert";
import { recebidosOficiais, indiceRecebidos } from "@/apps/montagem/domain/recebido-oficial";

let n = 0; const t = (nome, fn) => { fn(); n++; };
const comp = (x) => ({ url: "/api/arquivo/ar_" + x, nome: x + ".jpg" });
const parte = (valor, ok, extra) => Object.assign({ valor, ok, confEm: ok ? 1798000000000 : undefined, confPor: ok ? "Financeiro" : undefined }, extra || {});
const linha = (valor, partes, extra) => Object.assign({ tipo: "pagamento", forma: "pix", valor, partes }, extra || {});
const lf = (id, linhas, extra) => Object.assign({ id, linhas, enviadoTs: 1797000000000, nome: "Cliente Exemplo", por: "Rep Exemplo", repAcertoId: "AC" + id, numeroAcerto: 7 }, extra || {});
const um = (fontes, chave) => indiceRecebidos(recebidosOficiais(fontes))[chave];
const reg = (id, devido, extra) => Object.assign({ id, tipo: "acerto", rep: "Rep Exemplo", rev: "Cliente Exemplo", data: "2026-12-10", valorAcerto: devido, pagamentos: [] }, extra || {});

t("quitado com registro", () => {
  const a = um({ lancFin: [lf("L1", [linha(100, [parte(100, true)], { pid: "p1" })])], acertosConsignado: [reg("ACL1", 100)] }, "ACL1");
  assert.equal(a.devidoFonte, "registro"); assert.equal(a.confirmado, 100); assert.equal(a.pendente, 0); assert.equal(a.situacao, "quitado"); assert.equal(a.confirmacoes.length, 1);
});
t("parcial: só o confirmado conta", () => {
  const a = um({ lancFin: [lf("L2", [linha(100, [parte(60, true), parte(40, false)])])] }, "ACL2");
  assert.equal(a.confirmado, 60); assert.equal(a.pendente, 40); assert.equal(a.lancadoSemConfirmacao, 40); assert.equal(a.situacao, "parcial"); assert.equal(a.parcial, true); assert.equal(a.devidoFonte, "soma_das_linhas");
});
t("excedente separado", () => {
  const a = um({ lancFin: [lf("L3", [linha(120, [parte(120, true)])])], acertosConsignado: [reg("ACL3", 100)] }, "ACL3");
  assert.equal(a.confirmado, 120); assert.equal(a.confirmadoNoAcerto, 100); assert.equal(a.excedente, 20); assert.equal(a.situacao, "com_excedente");
});
t("espelho não duplica", () => {
  const r = recebidosOficiais({ lancFin: [lf("L4", [linha(50, [parte(50, true)], { pid: "p4" })]), lf("L4b", [linha(50, [parte(50, true)], { pid: "p4" })], { repAcertoId: "ACL4", espelhoDe: "L4" })] });
  assert.equal(r.acertos.length, 1); assert.equal(r.acertos[0].confirmado, 50);
});
t("mesmo pagamento em dois lançamentos do mesmo acerto conta uma vez", () => {
  const r = recebidosOficiais({ lancFin: [lf("L5", [linha(50, [parte(50, true)], { pid: "p5" })]), lf("L5b", [linha(50, [parte(50, true)], { pid: "p5" })], { repAcertoId: "ACL5" })] });
  assert.equal(r.acertos.length, 1); assert.equal(r.acertos[0].confirmado, 50); assert.ok(r.acertos[0].alertas.includes("pagamento_em_dois_lancamentos"));
});
t("comprovante repetido conta uma vez", () => {
  const r = recebidosOficiais({ lancFin: [lf("L6", [linha(80, [parte(80, true, { comprovante: comp("x") })])]), lf("L7", [linha(80, [parte(80, true, { comprovante: comp("x") })])], { enviadoTs: 1797000000001 })] });
  const [a, b] = [r.acertos.find((x) => x.chave === "ACL6"), r.acertos.find((x) => x.chave === "ACL7")];
  assert.equal(a.confirmado, 80); assert.equal(b.confirmado, 0); assert.equal(b.valorEmDuvida, 80);
});
t("um Pix de lote para dois acertos conta a parte de cada um", () => {
  const r = recebidosOficiais({ lancFin: [lf("L8", [linha(80, [parte(80, true, { comprovante: comp("y"), lote: "1" })])]), lf("L9", [linha(80, [parte(80, true, { comprovante: comp("y"), lote: "1" })])])] });
  assert.equal(r.acertos.reduce((s, x) => s + x.confirmado, 0), 160);
});
t("Pix dividido em destinos soma uma vez", () => {
  const a = um({ lancFin: [lf("L10", [linha(100, [parte(30, true, { comprovante: comp("z") }), parte(70, true, { comprovante: comp("z") })])])] }, "ACL10");
  assert.equal(a.confirmado, 100);
});
t("brinde separado e multa no devido", () => {
  const a = um({ lancFin: [lf("L11", [linha(100, [parte(100, true)]), { tipo: "brinde", forma: "pix", valor: 16, partes: [parte(16, true)] }])], acertosConsignado: [reg("ACL11", 100, { excedenteBrinde: 16, multas: 20 })] }, "ACL11");
  assert.equal(a.componentes.brindes, 16); assert.equal(a.componentes.pagamentos, 100); assert.equal(a.composicaoDevido.multas, 20); assert.equal(a.devido, 136); assert.equal(a.pendente, 20);
});
t("loja fica fora", () => {
  const a = um({ lancFin: [lf("L12", [linha(40, [parte(40, true)], { forma: "acerto_loja" })])] }, "ACL12");
  assert.equal(a.confirmado, 0); assert.equal(a.foraDoDirecionar.loja, 40);
});
t("cancelado não recebe", () => {
  const a = um({ lancFin: [lf("L13", [linha(40, [parte(40, true)])], { cancelado: true })] }, "ACL13");
  assert.equal(a.situacao, "cancelado"); assert.equal(a.confirmado, 0); assert.equal(a.devido, 0);
});
t("correção, estorno e reabertura aparecem", () => {
  const a = um({ lancFin: [lf("L14", [linha(90, [parte(90, false, { confDesfeita: { ts: 1798000000000, por: "F", motivo: "erro" } })], { corr: { hist: [{ de: 100, para: 90, ts: 1798000000000, por: "IA", motivo: "digitação" }] } })], { conferenciaDesfeita: { ts: 1798000000000, por: "F", motivo: "reaberto" } })] }, "ACL14");
  assert.equal(a.correcoes.length, 1); assert.equal(a.estornos.length, 1); assert.equal(a.reaberturas.length, 1); assert.equal(a.confirmado, 0);
});
t("assinatura muda quando entra dinheiro", () => {
  const f = (ok) => um({ lancFin: [lf("L15", [linha(10, [parte(10, ok)])])] }, "ACL15").assinatura;
  assert.notEqual(f(false), f(true));
});
t("dívida antiga quitada sai do acerto; crédito usado entra", () => {
  const a = um({ lancFin: [lf("L16", [linha(100, [parte(100, true)])])], acertosConsignado: [reg("ACL16", 100, { abatidoDivida: 30, creditoPagamento: { usado: 10 } })] }, "ACL16");
  assert.equal(a.quitouDividaAnterior, 30); assert.equal(a.creditoUsado, 10); assert.equal(a.pendente, 20);
});

console.log("recebido-oficial: " + n + " OK");
