// Teste isolado (sem banco) da trava "Conferência → Confirmados só na conta do Marcus" (08/12/2026). Uso: node scripts/testar-trava-confirmar-marcus.mjs
import { travarConfirmacaoSoMarcus } from "../src/server/trava-confirmar-marcus.js";
let ok = 0, falha = 0; const t = (nome, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", nome); } };
const C = (x) => JSON.parse(JSON.stringify(x));
const base = { lf_A: { id: "A", conferido: false, linhas: [{ tipo: "pagamento", pid: "p1", valor: 100, partes: [{ valor: 100, ok: false, comprovante: { nome: "c.pdf" } }] }, { tipo: "pagamento", pid: "p2", valor: 50, partes: [{ valor: 50, ok: true, confPor: "16", confEm: 1 }] }] } };
// 1. funcionário confirma parte pendente → volta a ok:false, sem carimbo, conferido não muda
let n = C(base); n.lf_A.linhas[0].partes[0] = Object.assign({}, n.lf_A.linhas[0].partes[0], { ok: true, confPor: "24", confEm: 9 }); n.lf_A.conferido = true; n.lf_A.conferidoPor = "24";
let r = travarConfirmacaoSoMarcus(C(base), n, ["lf_A"]);
t("1 parte volta", n.lf_A.linhas[0].partes[0].ok === false && !n.lf_A.linhas[0].partes[0].confPor && !n.lf_A.linhas[0].partes[0].confEm);
t("1 conferido volta", n.lf_A.conferido === false && n.lf_A.conferidoPor === undefined && r.length === 2);
t("1 comprovante fica", n.lf_A.linhas[0].partes[0].comprovante.nome === "c.pdf");
// 2. parte já confirmada (pelo Marcus) fica como está
t("2 confirmada fica", n.lf_A.linhas[1].partes[0].ok === true && n.lf_A.linhas[1].partes[0].confPor === "16");
// 3. desfazer (true → false) passa
n = C(base); n.lf_A.linhas[1].partes[0].ok = false; r = travarConfirmacaoSoMarcus(C(base), n, ["lf_A"]); t("3 desfazer passa", r.length === 0 && n.lf_A.linhas[1].partes[0].ok === false);
// 4. linha nova com ok:true (link já pago do atendimento interno) passa
n = C(base); n.lf_A.linhas.push({ tipo: "pagamento", pid: "p3", valor: 30, auto: "Link já pago", partes: [{ valor: 30, ok: true }] }); r = travarConfirmacaoSoMarcus(C(base), n, ["lf_A"]); t("4 linha nova passa", r.length === 0 && n.lf_A.linhas[2].partes[0].ok === true);
// 5. lançamento novo inteiro passa
n = C(base); n.lf_B = { id: "B", conferido: true, linhas: [{ tipo: "pagamento", pid: "q", valor: 10, partes: [{ valor: 10, ok: true }] }] }; r = travarConfirmacaoSoMarcus(C(base), n, ["lf_B"]); t("5 lançamento novo passa", r.length === 0 && n.lf_B.conferido === true);
// 6. baixa da conciliação (marca conc nova) passa
n = C(base); n.lf_A.linhas[0].partes[0] = Object.assign({}, n.lf_A.linhas[0].partes[0], { ok: true, conc: { em: 5, titulo: "123" } }); r = travarConfirmacaoSoMarcus(C(base), n, ["lf_A"]); t("6 conciliação passa", r.length === 0 && n.lf_A.linhas[0].partes[0].ok === true);
// 7. pedido do Direcionar (dp_) e envio não são tocados
n = C(base); n.dp_X = { status: "direcionado", divisoes: [{ conta: "X", valor: 100 }] }; r = travarConfirmacaoSoMarcus(Object.assign(C(base), { dp_X: { status: "fila" } }), n, ["dp_X", "lf_A"]); t("7 envio passa", r.length === 0 && n.dp_X.status === "direcionado");
// 8. valor diferente na mesma posição (parte trocada) não é tratado como confirmação de parte antiga
n = C(base); n.lf_A.linhas[0].partes[0] = { valor: 80, ok: true }; r = travarConfirmacaoSoMarcus(C(base), n, ["lf_A"]); t("8 valor diferente fica", r.length === 0);
console.log("trava só Marcus confirma:", ok, "OK,", falha, "falha(s)"); process.exit(falha ? 1 : 0);
