// Confirmar pagamento pela equipe autorizada (29/12/2026): lista de quem confirma + trava do servidor (vez do acerto, carimbo, falha fechada). Sem banco, sem rede, sem .env.
// Uso: node scripts/testar-confirmar-equipe.mjs
import { createJiti } from "jiti"; import path from "node:path"; import { fileURLToPath } from "node:url";
process.env.SIMULACAO_ACERTOS = "1";   // a vez fica na memória do processo (server/direcionador.js)
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), jiti = createJiti(import.meta.url, { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const P = await jiti.import("@/apps/montagem/domain/permissao-confirmar");
const T = await jiti.import("@/server/trava-confirmar-equipe");
const D = await jiti.import("@/server/direcionador");
let ok = 0, falhou = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  ok      " + n); } else { falhou++; console.log("  FALHOU  " + n + (x !== undefined ? " -> " + JSON.stringify(x) : "")); } };
const copia = (v) => JSON.parse(JSON.stringify(v));

// ---- quem pode confirmar ----
const pessoa = (id, extra) => Object.assign({ pessoaId: id }, extra || {});
[16, 17, 28, 27, 36, 29, 30].forEach((id) => t("id " + id + " confirma", P.podeConfirmarPagamento(pessoa(id))));
t("conta do Agendamento (id 24) não confirma", !P.podeConfirmarPagamento(pessoa(24, { setores: ["agendamento", "montagem", "kitsnovos"] })));
t("conta de representante com o mesmo id não confirma", !P.podeConfirmarPagamento(pessoa(29, { repCod: "R1" })));
t("conta com o setor Financeiro confirma, fora da lista", P.podeConfirmarPagamento(pessoa(31, { setores: ["financeiro"] })));
t("conta sem setor e fora da lista não confirma", !P.podeConfirmarPagamento(pessoa(50, { setores: ["marketing"] })));
t("sem pessoa ou sem conta não confirma", !P.podeConfirmarPagamento(pessoa(null)) && !P.podeConfirmarPagamento(null) && !P.podeConfirmarPagamento({}));

// ---- trava do servidor ----
const lf = (ok0) => ({ id: "LFR_PX1", numeroAcerto: 900, pedidoRep: "PX1", linhas: [{ pid: "p1", tipo: "pagamento", forma: "pix", valor: 100, partes: [{ ok: !!ok0, valor: 100, descricao: "CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34", comprovante: { url: "/api/arquivo/ar_00000000000000000000000000000001.jpg", nome: "a.jpg" } }] }, { pid: "p2", tipo: "pagamento", forma: "pix", valor: 50, partes: [{ ok: false, valor: 50, descricao: "x" }] }], conferido: false });
const dp = { id: "dpx1", pid: "p1", origem: "rep", kitId: "PX1", status: "direcionado" };
const guardado = () => ({ lf_LFR_PX1: lf(false), dp_x1: dp });
const chegou = (g) => { const n = copia(g); n.lf_LFR_PX1.linhas[0].partes[0].ok = true; n.lf_LFR_PX1.linhas[0].partes[0].confPor = "Fulano na tela"; n.lf_LFR_PX1.linhas[0].partes[0].confEm = 1; return n; };
const A = { id: "u-a", nome: "Conta A", pessoaId: 27 }, B = { id: "u-b", nome: "Conta B", pessoaId: 36 };
const q = async () => ({ rows: [] });

// sem ninguém com o acerto: recusa e volta ao guardado
let g = guardado(), n = chegou(g), r = await T.travarConfirmacaoEquipe(q, g, n, ["lf_LFR_PX1"], A, 1000);
t("sem assumir o acerto: a parte volta a não confirmada", n.lf_LFR_PX1.linhas[0].partes[0].ok === false && r.recusadas.length === 1 && /Assuma/.test(r.recusadas[0].motivo), r);
t("sem assumir: o carimbo falso da tela não fica", n.lf_LFR_PX1.linhas[0].partes[0].confPor === undefined);

// A assume: confirma e o servidor carimba
await D.pegarTrava("K" + "PX1", A);
g = guardado(); n = chegou(g); r = await T.travarConfirmacaoEquipe(q, g, n, ["lf_LFR_PX1"], A, 1234567);
const p = n.lf_LFR_PX1.linhas[0].partes[0];
t("com a vez: a confirmação vale", p.ok === true && r.carimbadas.length === 1 && r.recusadas.length === 0, r);
t("com a vez: quem, quando e origem vêm do servidor", p.confPor === "Conta A" && p.confEm === 1234567 && p.confOrigem === "financeiro" && p.confId === "u-a" && p.confPessoaId === 27, p);
t("a outra parte (não confirmada) continua como estava", n.lf_LFR_PX1.linhas[1].partes[0].ok === false);

// B tenta confirmar o acerto que está com A
g = guardado(); n = chegou(g); r = await T.travarConfirmacaoEquipe(q, g, n, ["lf_LFR_PX1"], B, 2000);
t("acerto com outra pessoa: recusa e diz com quem está", n.lf_LFR_PX1.linhas[0].partes[0].ok === false && /Conta A/.test((r.recusadas[0] || {}).motivo || ""), r);

// finalizar (conferido) com parte pendente: volta
g = guardado(); n = copia(g); n.lf_LFR_PX1.conferido = true; r = await T.travarConfirmacaoEquipe(q, g, n, ["lf_LFR_PX1"], B, 2000);
t("conferido com parte pendente e sem a vez: volta a não conferido", n.lf_LFR_PX1.conferido === false, r);

// nada de confirmação nova: não mexe
g = guardado(); n = copia(g); n.lf_LFR_PX1.linhas[0].valor = 100; r = await T.travarConfirmacaoEquipe(q, g, n, ["lf_LFR_PX1"], B, 2000);
t("sem confirmação nova: nada muda e nada é recusado", r.recusadas.length === 0 && r.carimbadas.length === 0);

// falha ao ler a vez = falha fechada
const quebrado = { id: "u-x", nome: "X", pessoaId: 17 };
delete process.env.SIMULACAO_ACERTOS;   // sem simulação a leitura vai ao banco, que aqui responde erro
g = guardado(); n = chegou(g); const qErro = async () => { throw new Error("banco fora"); };
r = await T.travarConfirmacaoEquipe(qErro, g, n, ["lf_LFR_PX1"], quebrado, 3000);
t("falha ao ler a vez: ninguém confirma (falha fechada)", n.lf_LFR_PX1.linhas[0].partes[0].ok === false && r.recusadas.length === 1, r);

console.log("\n" + ok + " certos, " + falhou + " falhas");
process.exit(falhou ? 1 : 0);
