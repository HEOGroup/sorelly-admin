// Teste (08/12/2026, Marcus): nome único das maquininhas e vínculo do "Link" do acerto com o setor de links (Confirmado Setor Link).
// node --import ./scripts/lib/alias-src.mjs scripts/testar-direcionar-links-maq.mjs
const { nomeMaquininha, rotuloMaquininha, rotuloContaPadrao, nomeContaEmpresa } = await import("../src/apps/montagem/lib/nome-conta.js");
const { solDoLinkPago, confirmacaoDoSetor, dadosDoLink } = await import("../src/apps/montagem/domain/link-pagamento.js");
const { dpReduz } = await import("../src/apps/montagem/domain/direcionar-pix.js");
let ok = 0, falha = 0;
const t = (nome, cond) => { if (cond) ok++; else { falha++; console.log("FALHOU:", nome); } };

// 1. maquininhas
t("1a Getnet", nomeMaquininha("GETNET - P") === "Getnet · Pontual");
t("1b Getnet crédito", nomeMaquininha("CRÉDITO - GETNET - P") === "Getnet · Pontual");
t("1c Cielo", nomeMaquininha("CIELO - P") === "Cielo · Pontual");
t("1c2 Bradesco Cielo 59 não vira Pontual", nomeMaquininha("CRÉDITO - BRADESCO CIELO - SERENITY - 59") === "Bradesco 59" && nomeMaquininha("Bradesco Cielo") === "");
t("1c3 rótulo com a forma", rotuloMaquininha("CRÉDITO - GETNET - P") === "Crédito · Getnet · Pontual" && rotuloMaquininha("Safra 59") === "");
t("1d Pontual · Getnet", nomeMaquininha("Pontual · Getnet") === "Getnet · Pontual");
t("1e meio Getnet", nomeMaquininha({ id: "MGETNET", nome: "Getnet", adquirente: "Getnet", tipo: "MAQUININHA" }) === "Getnet · Pontual");
t("1f Safra 59", nomeMaquininha({ id: "MQ_SAFRA_X", nome: "Safra · Fulana", adquirente: "Safra", cnpjId: "59", tipo: "MAQUININHA" }) === "Safra 59");
t("1g Bradesco 59", nomeMaquininha({ nome: "Bradesco · Fulana", adquirente: "Bradesco", cnpjId: "59", tipo: "MAQUININHA" }) === "Bradesco 59");
t("1h Itaú Empresa 59", nomeMaquininha({ nome: "Itaú Empresa · Fulana", adquirente: "Itaú", cnpjId: "59", tipo: "MAQUININHA" }) === "Itaú Empresa 59");
t("1i Sicredi 67", nomeMaquininha({ nome: "Sicredi 67 (Axis) · Fulana", adquirente: "Sicredi", cnpjId: "67", tipo: "MAQUININHA" }) === "Sicredi 67");
t("1j texto Safra crédito", nomeMaquininha("CRÉDITO - SAFRA - SERENITY - 59") === "Safra 59");
t("1k link não é maquininha", nomeMaquininha("LINK - SICREDI - SERENITY - 59") === "");
t("1l Pix não muda", nomeMaquininha("PIX - Itaú Marco PJ") === "" && rotuloContaPadrao("PIX - Itaú Marco PJ") === "Itaú Marco PJ");
t("1m rotativo não é maquininha", nomeMaquininha("Crédito rotativo Sicredi 59") === "");
t("1n rótulo padrão", rotuloContaPadrao("DÉBITO - CIELO - P") === "Cielo · Pontual" && nomeContaEmpresa("GETNET - P", []) === "Getnet · Pontual");

// 2. link do acerto x setor de links
const lp = { meios: [{ id: "L59", nome: "Link 59", tipo: "LINK", adquirente: "Sicredi", cnpjId: "59" }], solicitacoes: [
  { id: "S1", valor: 156, parcelas: 3, status: "pago", pagoEm: "2026-12-02T17:36:50", meioId: "L59", acertoId: "AC1", revendedora: "Cliente Teste Um", esitefNsu: "111", autorizacao: "A1", bandeira: "Mastercard",
    historico: [{ de: "expirado", para: "pago", por: "Pessoa do Setor", em: "2026-12-07T08:43:38", nota: "Confirmado pelo relatório do e-SiTef" }] },
  { id: "E2", valor: 96, parcelas: 1, status: "pago", pagoEm: "2026-12-02T17:21:32", meioId: "L59", acertoId: "AC1", revendedora: "Cliente Teste Um", importadoEsitef: true, esitefNsu: "222", historico: [] },
  { id: "S3", valor: 96, parcelas: 1, status: "gerado", meioId: "L59", acertoId: "", revendedora: "Cliente Teste Um", historico: [] },
  { id: "S4", valor: 50, parcelas: 2, status: "pago", pagoEm: "2026-12-03T10:00:00", meioId: "L59", acertoId: "AC2", revendedora: "Cliente Teste Dois", historico: [{ de: "gerado", para: "pago", por: "sistema" }] }] };
const us = {};
const a = solDoLinkPago(lp, { forma: "link", valor: 156 }, "Cliente Teste Um", "AC1", us), b = solDoLinkPago(lp, { forma: "link", valor: 96 }, "Cliente Teste Um", "AC1", us);
t("2a acha pelo acerto", a && a.id === "S1" && b && b.id === "E2");
t("2b link só gerado nunca entra", solDoLinkPago(lp, { forma: "link", valor: 96 }, "Cliente Teste Um", "AC1", us) === null);
t("2c pelo linkSolId", solDoLinkPago(lp, { forma: "link", valor: 1, linkSolId: "S4" }, "", "", {}).id === "S4");
t("2d confirmado pelo setor (e-SiTef + pessoa)", confirmacaoDoSetor(a) && confirmacaoDoSetor(a).por === "Pessoa do Setor");
t("2e confirmado pelo e-SiTef importado", confirmacaoDoSetor(b) && confirmacaoDoSetor(b).por === "e-SiTef");
t("2f gerado não é confirmado", confirmacaoDoSetor(lp.solicitacoes[2]) === null);
t("2g pago só pelo sistema, sem prova, não é confirmado", confirmacaoDoSetor(lp.solicitacoes[3]) === null);
const dd = dadosDoLink(lp, a), v = (r) => (dd.find((x) => x[0] === r) || [])[1];
t("2h dados da transação", v("Parcelas") === "3x" && v("CNPJ") === "CNPJ 59" && v("Data do pagamento") === "02/12/2026 17:36" && v("Comprovante") === "Sem arquivo" && /Pessoa do Setor/.test(v("Confirmação")));

// 3. contexto do acerto não perde data, parcelas, link nem comprovante
const s0 = { dp: { pix: [{ id: "rP1", origem: "rep", kitId: "K1", pid: "P1", valor: 740.4, status: "direcionado", pagos: [] }] } };
const r = dpReduz(s0, { op: "rep_ctx", kitId: "K1", ctx: { vendas: 1000, aPagar: 992.4, pagos: [
  { pid: "P1", forma: "pix", valor: 740.4 }, { pid: "", forma: "link", valor: 156, parc: 3, parcInf: 3, data: "2026-12-02", linkSolId: "S1", bandeira: "Mastercard" },
  { pid: "P9", forma: "credito", modo: "credito", parcInf: 1, valor: 100, data: "2026-12-05", comp: { url: "/api/arquivo/x.jpg", nome: "c.jpg" } }] } });
const pg = r.patch.dp.pix[0].pagos;
t("3a Pix do próprio pedido fica fora", pg.length === 2);
t("3b link leva data, parcelas e linkSolId", pg[0].data === "2026-12-02" && pg[0].parc === 3 && pg[0].linkSolId === "S1");
t("3c cartão leva modo, 1x e comprovante", pg[1].modo === "credito" && pg[1].parcInf === 1 && pg[1].comp && pg[1].comp.url === "/api/arquivo/x.jpg");

console.log(falha ? `${ok} OK · ${falha} FALHA` : `${ok}/${ok} OK`);
process.exit(falha ? 1 : 0);
