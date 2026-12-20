// Prova no SERVIDOR (edicao-acerto.js) quem passa na trava de "Editar acerto". Não grava nada: com corpo vazio, quem passa a trava recebe 400; quem não passa, 403.
//   node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/testar-permissao-editar-acerto-servidor.mjs
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; globalThis.window = { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
const { editarAcerto } = await import("@/server/edicao-acerto");
const { pool } = await import("@/server/db");
const cod = async (eu) => { try { await editarAcerto(eu, {}); return 200; } catch (e) { return e.statusCode || 500; } };
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };
const liberados = { Marcus: 16, Nickolas: 17, Lucas: 28, Nayale: 27, Anamaria: 29, "Bruna (Financeiro)": 36, "Ana Beatriz": 30 };
for (const [n, id] of Object.entries(liberados)) t(n + " passa a trava (400, não 403)", (await cod({ id: "u" + id, pessoaId: id })) === 400);
const barrados = { "Ana Maria (Agendamento)": 24, Mariana: 25, Tamara: 26, "sem pessoa": null, "pessoa qualquer": 99, "id como texto de nome": "Anamaria" };
for (const [n, id] of Object.entries(barrados)) t(n + " é barrado (403)", (await cod({ id: "u", pessoaId: id })) === 403);
t("representante é barrada mesmo com id liberado", (await cod({ id: "r", pessoaId: 16, repCod: "123" })) === 403);
t("sem usuário é barrado", (await cod(null)) === 403);
console.log("ok " + ok + ", falhas " + falha); try { await pool.end(); } catch {} process.exit(falha ? 1 : 0);
