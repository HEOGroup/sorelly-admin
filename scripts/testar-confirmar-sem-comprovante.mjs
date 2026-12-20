// Teste isolado (sem banco) da regra "confirmar exige comprovante" (20/12/2026, caso Bruna 000642). Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-confirmar-sem-comprovante.mjs
import { travarConfirmacaoSemComprovante } from "../src/server/trava-confirmar-sem-comprovante.js";
import { pedidoSemLinhaNoLancamento, verificacaoComprovante, partesSemComprovante, formaExigeComprovante } from "../src/apps/montagem/domain/comprovante-vinculo.js";
let ok = 0, falha = 0; const t = (nome, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", nome); } };
const C = (x) => JSON.parse(JSON.stringify(x));
const parte = (forma, valor, extra) => ({ tipo: "pagamento", pid: "p" + forma + valor, forma, valor, partes: [Object.assign({ valor, ok: false }, extra || {})] });
const base = () => ({ lf_A: { id: "A", conferido: false, linhas: [parte("pix", 100), parte("credito", 200), parte("debito", 50), parte("link", 80), parte("dinheiro", 30), Object.assign(parte("pix", 10), { isento: true })] } });
const confirma = (b, i, extra) => { const n = C(b); n.lf_A.linhas[i].partes[0] = Object.assign({}, n.lf_A.linhas[i].partes[0], { ok: true, confPor: "16", confEm: 9 }, extra || {}); return n; };
// 1. Pix, crédito, débito e link sem comprovante voltam
[0, 1, 2, 3].forEach((i) => { const g = base(), n = confirma(g, i), r = travarConfirmacaoSemComprovante(g, n, ["lf_A"]); t("1." + i + " volta", n.lf_A.linhas[i].partes[0].ok === false && !n.lf_A.linhas[i].partes[0].confPor && r.length === 1); });
// 2. com comprovante válido passa
{ const g = base(), n = confirma(g, 0, { comprovante: { nome: "c.pdf" } }), r = travarConfirmacaoSemComprovante(g, n, ["lf_A"]); t("2 com comprovante passa", r.length === 0 && n.lf_A.linhas[0].partes[0].ok === true); }
// 3. comprovante vazio ({nome:""}) não vale
{ const g = base(), n = confirma(g, 0, { comprovante: { nome: "" } }); travarConfirmacaoSemComprovante(g, n, ["lf_A"]); t("3 comprovante vazio volta", n.lf_A.linhas[0].partes[0].ok === false); }
// 4. dinheiro e isenção continuam como estão
{ const g = base(), n = confirma(g, 4), r = travarConfirmacaoSemComprovante(g, n, ["lf_A"]); t("4 dinheiro passa", r.length === 0 && n.lf_A.linhas[4].partes[0].ok === true); const n2 = confirma(g, 5); const r2 = travarConfirmacaoSemComprovante(g, n2, ["lf_A"]); t("4 isento passa", r2.length === 0); }
// 5. link confirmado pelo setor de links, sem comprovante no pagamento, também volta
{ const g = base(), n = confirma(g, 3, { confOrigem: "setor-links" }); travarConfirmacaoSemComprovante(g, n, ["lf_A"]); t("5 link do setor sem comprovante volta", n.lf_A.linhas[3].partes[0].ok === false); }
// 6. pagamento misto: confirmar com comprovante uma linha e sem comprovante outra: só a sem comprovante volta; a outra fica
{ const g = base(), n = confirma(g, 0, { comprovante: { nome: "c.pdf" } }); n.lf_A.linhas[1].partes[0].ok = true; const r = travarConfirmacaoSemComprovante(g, n, ["lf_A"]); t("6 misto: Pix com comprovante fica", n.lf_A.linhas[0].partes[0].ok === true); t("6 misto: crédito sem comprovante volta", n.lf_A.linhas[1].partes[0].ok === false && r.length === 1); }
// 7. lançamento conferido sem todas as partes volta a não conferido
{ const g = base(), n = confirma(g, 0); n.lf_A.conferido = true; n.lf_A.conferidoPor = "16"; const r = travarConfirmacaoSemComprovante(g, n, ["lf_A"]); t("7 conferido volta", n.lf_A.conferido === false && n.lf_A.conferidoPor === undefined && r.some((x) => x.conferido)); }
// 8. confirmação por conciliação, extrato ou lote passa (registro histórico)
{ for (const f of [{ conc: { em: 5, titulo: "1" } }, { extrato: { id: 1 } }, { lote: { ts: 1 } }, { verificacaoBancaria: { ok: 1 } }]) { const g = base(), n = confirma(g, 0, f), r = travarConfirmacaoSemComprovante(g, n, ["lf_A"]); t("8 histórico passa " + Object.keys(f)[0], r.length === 0 && n.lf_A.linhas[0].partes[0].ok === true); } }
// 9. desfazer, linha nova e o que já estava confirmado passam
{ const g = confirma(base(), 0); const n = C(g); n.lf_A.linhas[0].partes[0].ok = false; t("9 desfazer passa", travarConfirmacaoSemComprovante(g, n, ["lf_A"]).length === 0);
  const n2 = C(base()); n2.lf_A.linhas.push({ tipo: "pagamento", pid: "novo", forma: "link", valor: 30, auto: "Link já pago", partes: [{ valor: 30, ok: true }] }); t("9 linha nova passa (link já pago do atendimento interno)", travarConfirmacaoSemComprovante(base(), n2, ["lf_A"]).length === 0 && n2.lf_A.linhas[6].partes[0].ok === true);
  const n3 = C(g); t("9 já confirmado fica", travarConfirmacaoSemComprovante(g, n3, ["lf_A"]).length === 0 && n3.lf_A.linhas[0].partes[0].ok === true); }
// 10. pedido sem linha no lançamento (caso Bruna) não herda o Confirmado
const lf = { linhas: [{ tipo: "pagamento", pid: "ok1", forma: "pix", valor: 1088.6, partes: [{ ok: true }] }] };
t("10 pedido solto", pedidoSemLinhaNoLancamento({ origem: "rep", pid: "solto", status: "direcionado" }, lf) === true);
t("10 pedido com linha", pedidoSemLinhaNoLancamento({ origem: "rep", pid: "ok1", status: "direcionado" }, lf) === false);
t("10 pedido cancelado", pedidoSemLinhaNoLancamento({ origem: "rep", pid: "solto", status: "cancelado" }, lf) === false);
t("10 atendimento interno fica de fora", pedidoSemLinhaNoLancamento({ internoId: "I1", pid: "solto" }, lf) === false);
t("10 lançamento sem pid fica de fora", pedidoSemLinhaNoLancamento({ origem: "rep", pid: "x", status: "direcionado" }, { linhas: [{ tipo: "pagamento", forma: "pix", valor: 1, partes: [] }] }) === false);
// 11. pagamento substituído (pedido antigo cancelado e novo com linha): o cancelado não conta, o novo confirma com a própria linha
t("11 substituído cancelado", pedidoSemLinhaNoLancamento({ origem: "rep", pid: "velho", status: "cancelado" }, lf) === false && pedidoSemLinhaNoLancamento({ origem: "rep", pid: "ok1", status: "direcionado" }, lf) === false);
// 12. comprovante indisponível x ausente
const ln = (comp, extra) => [{ forma: "pix", valor: 10, partes: [Object.assign({ ok: true, comprovante: comp }, extra || {})] }];
t("12 ausente", verificacaoComprovante(ln(null), false) === "Sem comprovante");
t("12 registrado sem arquivo", verificacaoComprovante(ln({ nome: "a.jpg" }), false) === "Verificar comprovante");
t("12 registrado com arquivo", verificacaoComprovante(ln({ nome: "a.jpg", url: "/api/arquivo/ar_1.jpg" }), true) === "");
t("12 conciliado fica", verificacaoComprovante(ln(null, { conc: { em: 1 } }), false) === "");
t("12 dinheiro e isento ficam", verificacaoComprovante([{ forma: "dinheiro", valor: 5, partes: [{ ok: true }] }, { forma: "pix", isento: true, valor: 5, partes: [{ ok: true }] }], false) === "");
t("12 link do setor sem comprovante", verificacaoComprovante([{ forma: "link", valor: 5, partes: [{ ok: true, confOrigem: "setor-links" }] }], false) === "Sem comprovante");
// 13. regras gerais da tela
t("13 formas", formaExigeComprovante("pix") && formaExigeComprovante("credito") && formaExigeComprovante("link") && formaExigeComprovante("getnet") && !formaExigeComprovante("dinheiro") && !formaExigeComprovante("isencao"));
t("13 partes sem comprovante", partesSemComprovante({ forma: "pix", partes: [{ ok: false }] }).length === 1 && partesSemComprovante({ forma: "dinheiro", partes: [{ ok: false }] }).length === 0);
console.log("confirmar exige comprovante:", ok, "OK,", falha, "falha(s)"); process.exit(falha ? 1 : 0);
