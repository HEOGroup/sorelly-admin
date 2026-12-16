// TESTE: trocar o comprovante até o Financeiro confirmar, no SERVIDOR (16/12/2026, Leonardo). Roda a gravação de verdade (src/server/rep-pag.js + estado-modulo.js) num banco de mentira, em memória.
// Não toca em banco real. Uso: node scripts/testar-troca-comprovante-rep.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(), guard = {}, copia = (o) => JSON.parse(JSON.stringify(o));
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
delete process.env.DATABASE_URL; delete process.env.SIMULACAO_ACERTOS;   // garantia: este teste nunca abre conexão
let ok = 0, falhou = 0; const conf = (nome, cond, extra) => { if (cond) ok++; else { falhou++; console.log("FALHOU:", nome, extra === undefined ? "" : JSON.stringify(extra)); } };
const M = {}, V = { pag: 1 }, RPO = { k_K1: { repCod: "AA" }, k_K2: { repCod: "BB" } };
const so = (o, ks) => { const r = {}; ks.forEach((k) => { if (o && k in o) r[k] = copia(o[k]); }); return r; };
const query = async (t, p) => {
  const s = String(typeof t === "string" ? t : t.text).trim(), mod = (s.match(/modulo = '(\w+)'/) || [])[1] || (p && p[0]);
  if (/estado_item/.test(s)) return { rows: /select chave, valor/i.test(s) && mod === "rpo" ? Object.entries(RPO).map(([chave, valor]) => ({ chave, valor })) : [] };
  if (/rascunho_rep/.test(s)) return { rows: [{ x: 1 }] };
  if (/->'representantes'/.test(s)) return { rows: [{ reps: [{ codigo: "AA", nome: "Teste Um" }] }] };
  if (/^update sorelly\.estado_modulo set conteudo/i.test(s)) { M[p[0]] = Object.assign({}, M[p[0]], JSON.parse(p[1])); V[p[0]] = (V[p[0]] || 0) + 1; return { rows: [{ versao: V[p[0]] }] }; }
  if (/left\(e\.key, 3\) = 'dp_'/.test(s)) { const c = {}; Object.entries(M.pag).forEach(([k, v]) => { if (k.startsWith("dp_") && v && p[0].includes(v.kitId)) c[k] = copia(v); }); return { rows: [{ c }] }; }
  if (/e\.key = any\(\$1/.test(s)) return { rows: [{ conteudo: so(M.pag, p[0]), versao: V.pag }] };
  if (/e\.key = any\(\$2/.test(s)) return { rows: [{ parte: so(M[p[0]], p[1]), versao: V[p[0]] || 0 }] };
  if (/^select conteudo from sorelly\.estado_modulo/i.test(s)) return { rows: M[mod] ? [{ conteudo: copia(M[mod]) }] : [] };
  return { rows: [] };
};
globalThis.__sorellyPool = { query, connect: async () => ({ query, release() {} }) };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { gravarPagRep } = await jiti.import("@/server/rep-pag"), { gravarModulo } = await jiti.import("@/server/estado-modulo");
const avisoDoNode = console.warn; console.warn = (...a) => { if (process.env.VER) avisoDoNode(...a); };

const link = (c) => "/api/arquivo/ar_" + c.repeat(32) + ".jpg", A = { nome: "a.jpg", url: link("a") }, B = { nome: "b.jpg", url: link("b") }, D = { nome: "d.jpg", url: link("d") };
const eu = { repCod: "AA", nome: "Teste Um" }, LF = "lf_LFR_PK1", DP = "dp_rp1";
const parte = (x) => Object.assign({ descricao: "PIX - CONTA 34", valor: 100, ok: false, comprovante: A }, x);
const monta = (partes, dp) => { M.nac = { _max: 7, K1: { n: 7 } }; M.pag = {
  [LF]: { id: "LFR_PK1", origem: "rep", pedidoRep: "K1", nome: "Cliente", numeroAcerto: 7, finalizado: true, linhas: [{ tipo: "pagamento", forma: "pix", pid: "p1", valor: partes.reduce((n, q) => n + q.valor, 0), partes }] },
  [DP]: Object.assign({ id: "rp1", pid: "p1", origem: "rep", kitId: "K1", forma: "pix", valor: 100, status: "direcionado", numeroAcerto: 7, comprovante: { nome: "a.jpg" }, comprovanteEm: 111, divisoes: [{ destinoId: "x", valor: 100, conta: "CONTA 34" }] }, dp) }; };
const envia = (comp, mais) => { const v = copia(M.pag[LF]), q = v.linhas[0].partes[0]; q.comprovante = comp; Object.assign(q, mais); return gravarPagRep({ [LF]: v }, eu); };
const agora = () => M.pag[LF].linhas[0].partes;

monta([parte()]); let r = await envia({ ...B, trocaDe: [A.url] }); let q = agora()[0];
conf("troca depois da conta", q.comprovante.url === B.url, { q, r });
conf("conta, valor e conferência ficam", q.descricao === "PIX - CONTA 34" && q.valor === 100 && q.ok === false);
conf("fica o histórico com o arquivo antigo e quem trocou", q.compTrocas && q.compTrocas.length === 1 && q.compTrocas[0].de.url === A.url && q.compTrocas[0].para.url === B.url && /Teste/.test(q.compTrocas[0].por), q);
conf("o recado da tela (trocaDe) não fica guardado", !q.comprovante.trocaDe);
conf("o Direcionar mostra o nome do novo e segue igual no resto", M.pag[DP].comprovante.nome === "b.jpg" && M.pag[DP].status === "direcionado" && M.pag[DP].comprovanteEm === 111 && M.pag[DP].divisoes.length === 1, M.pag[DP]);
conf("o servidor devolve a linha para a tela dela", !!r.devolver[LF] && !r.avisos.length, r);
await envia({ ...B, trocaDe: [A.url] }); conf("reenviar a mesma troca não repete o histórico", agora()[0].compTrocas.length === 1);
r = await envia(A); conf("tela velha que reenvia o arquivo antigo não volta o errado", agora()[0].comprovante.url === B.url && !r.avisos.length, r.avisos);
await envia({ ...D, trocaDe: [A.url, B.url] }); conf("segunda troca", agora()[0].comprovante.url === D.url && agora()[0].compTrocas.length === 2);
await envia({ ...A, trocaDe: [B.url, D.url] }); conf("dá para voltar ao primeiro arquivo de propósito", agora()[0].comprovante.url === A.url && agora()[0].compTrocas.length === 3);

monta([parte({ ok: true })]); r = await envia({ ...B, trocaDe: [A.url] });
conf("PAGAMENTO CONFIRMADO não troca", agora()[0].comprovante.url === A.url && agora()[0].ok === true && !agora()[0].compTrocas);
conf("e avisa que não trocou", r.avisos.some((x) => /não foi trocado/.test(x)), r.avisos);
monta([parte({ valor: 60 }), parte({ valor: 40, ok: true })]); await envia({ ...B, trocaDe: [A.url] }); conf("dividido com uma parte confirmada não troca", agora().every((x) => x.comprovante.url === A.url));
monta([parte()], { recebimentos: [{ id: "r1", valor: 50 }] }); await envia({ ...B, trocaDe: [A.url] }); conf("com recebimento já baixado não troca", agora()[0].comprovante.url === A.url);
monta([parte({ compHist: [{ ts: 1, acao: "removido" }] })]); await envia({ ...B, trocaDe: [A.url] }); conf("comprovante tratado pela direção não troca", agora()[0].comprovante.url === A.url);
monta([parte({ valor: 60 }), parte({ valor: 40 })]); await envia({ ...B, trocaDe: [A.url] });
conf("dividido em duas contas: as duas partes recebem o novo, com a mesma divisão", agora().length === 2 && agora().every((x) => x.comprovante.url === B.url) && agora().map((x) => x.valor).join() === "60,40");
monta([parte({ comprovante: null })], { comprovante: null }); await envia(B); conf("sem arquivo antes continua anexando, sem histórico de troca", agora()[0].comprovante.url === B.url && !agora()[0].compTrocas);
monta([parte()]); await envia(B); conf("outro arquivo sem dizer o que substitui não passa por cima", agora()[0].comprovante.url === A.url);
const X = { nome: "x.jpg", url: link("e"), rep: true }, Y = { nome: "y.jpg", url: link("f"), rep: true };
monta([parte({ extras: [X] })]); await envia(A, { extras: [Y] }); conf("comprovante a mais também troca depois da conta", agora()[0].extras.length === 1 && agora()[0].extras[0].url === Y.url && agora()[0].comprovante.url === A.url, agora());
monta([parte({ ok: true, extras: [X] })]); await envia(A, { extras: [Y] }); conf("comprovante a mais de pagamento confirmado não troca", agora()[0].extras[0].url === X.url);
monta([parte({ descricao: "" })], { status: "fila" }); await envia({ ...B, trocaDe: [A.url] }); q = agora()[0];
conf("antes da conta também troca e guarda o histórico", q.comprovante.url === B.url && !q.comprovante.trocaDe && q.compTrocas && q.compTrocas.length === 1, q);
monta([parte()]); r = await gravarPagRep({ [LF]: (() => { const v = copia(M.pag[LF]); v.linhas[0].partes[0].comprovante = { ...B, trocaDe: [A.url] }; return v; })() }, { repCod: "BB", nome: "Outra" }); conf("outra representante não troca", agora()[0].comprovante.url === A.url);

// Financeiro com a tela aberta desde antes da troca: a conta que ele grava vale, o arquivo antigo não volta
monta([parte()]); const telaVelha = copia(M.pag[LF]); await envia({ ...B, trocaDe: [A.url] }); telaVelha.linhas[0].partes[0].descricao = "PIX - CONTA 46";
await gravarModulo("pag", { [LF]: telaVelha }, "chaves", "financeiro@teste"); q = agora()[0];
conf("Financeiro com tela velha: o arquivo novo e o histórico ficam", q.comprovante.url === B.url && q.compTrocas && q.compTrocas.length === 1, q); conf("e a conta que ele escolheu entra", q.descricao === "PIX - CONTA 46", q.descricao);

console.log(ok + " conferências certas, " + falhou + " falharam"); process.exit(falhou ? 1 : 0);
