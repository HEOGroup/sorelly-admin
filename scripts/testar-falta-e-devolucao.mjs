// Teste isolado do fluxo de 07/12/2026 (decisão da direção): falta de peça SEM autorização da supervisora e "Devolver para a fila" pela própria montadora.
// Roda o reducer e a trava do servidor de verdade EM MEMÓRIA: não usa banco, servidor, rede nem kit real. Os kits e a listagem abaixo são inventados aqui.
// Rodar: node scripts/testar-falta-e-devolucao.mjs
import { register } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url)), src = path.join(aqui, "..", "src");
// carregador: "@/x" vira src/x(.js) e imports sem extensão ganham ".js" (o mesmo de scripts/testar-excecao-montagem.mjs)
const hooks = `
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const SRC = ${JSON.stringify(src)};
const tenta = (p) => [p, p + ".js", path.join(p, "index.js")].find((x) => { try { return fs.statSync(x).isFile(); } catch { return false; } });
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) { const f = tenta(path.join(SRC, spec.slice(2))); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  else if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL && ctx.parentURL.startsWith("file:")) { const f = tenta(path.resolve(path.dirname(new URL(ctx.parentURL).pathname.replace(/^\\/([A-Za-z]:)/, "$1")), spec)); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  return next(spec, ctx);
}`;
register("data:text/javascript," + encodeURIComponent(hooks), import.meta.url);
globalThis.window = globalThis.window || undefined;
globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };

const { reducer } = await import(pathToFileURL(path.join(src, "apps/montagem/state/reducer.js")).href);
const { inicial } = await import(pathToFileURL(path.join(src, "apps/montagem/state/store.js")).href);
const { papelDe } = await import(pathToFileURL(path.join(src, "apps/montagem/domain/equipe.js")).href);
const { protegerMontagem } = await import(pathToFileURL(path.join(src, "server/trava-montagem.js")).href);

let ok = 0, falhas = 0;
const confere = (nome, cond, extra) => { if (cond) ok++; else { falhas++; console.log("FALHOU: " + nome + (extra ? " -> " + extra : "")); } };

// estado inventado: uma listagem e dois kits na fila; montadoras A e B do cadastro de equipe
let s = inicial();
const modelo = s.kits[0], A = 1, B = 2;
const novoKit = (id, rev) => Object.assign({}, modelo, { id, lid: "teste-lista-1", rev, status: "pendente", montId: null, iniM: null, fimM: null, tempoM: null, sep: undefined, fx: undefined, exc: undefined, tentativas: undefined, designada: null, valor: 3000, cond: null, ajustes: 0, motivo: null, pausaMs: 0, pausadoEm: null });
s = Object.assign({}, s, { kits: [novoKit("teste-k1", "Revendedora Teste 1"), novoKit("teste-k2", "Revendedora Teste 2")], listagens: [Object.assign({}, s.listagens[0], { id: "teste-lista-1", fechada: false, data: "2026-12-01", horario: "17:00" })], usuario: A });
confere("as duas contas do teste são montadoras", papelDe(A) === "montadora" && papelDe(B) === "montadora", papelDe(A) + " / " + papelDe(B));
const kit = (id) => s.kits.find((k) => k.id === id);
const como = (quem, acao) => { s = reducer(Object.assign({}, s, { usuario: quem }), acao); };
const FX = { "t:brincos": { min: 25, max: 30 }, "t:colares": { min: 20, max: 24 } };

// 1. a montadora inicia um kit
como(A, { type: "INICIAR_M", id: "teste-k1", montId: A });
confere("1 montadora inicia o kit", kit("teste-k1").status === "montando" && kit("teste-k1").montId === A && !!kit("teste-k1").iniM);

// 2 e 3. separa menos que o mínimo: a falta entra sozinha, com a quantidade colocada, sem autorização
como(A, { type: "EXCECAO_M", id: "teste-k1", tipo: "brincos", falta: 5, qtd: 20 });
const f1 = kit("teste-k1").exc && kit("teste-k1").exc.brincos;
confere("2 falta registrada com quantidade, quem e quando", !!f1 && f1.falta === 5 && f1.qtd === 20 && f1.por === A && !!f1.em);
confere("3 a falta não pede autorização", !!f1 && !f1.okPor);

// outra montadora não registra falta no kit que não é dela
como(B, { type: "EXCECAO_M", id: "teste-k1", tipo: "colares", falta: 3, qtd: 17 });
confere("3b outra montadora não registra falta no kit alheio", !kit("teste-k1").exc.colares);

// 4. continua nas outras categorias
como(A, { type: "SEPARAR_M", id: "teste-k1", sep: { "t:colares": 22 }, fx: { "t:colares": FX["t:colares"] } });
confere("4 segue nas outras categorias com a falta registrada", kit("teste-k1").sep["t:colares"] === 22 && kit("teste-k1").exc.brincos.falta === 5);

// 5. encerra a separação com falta
como(A, { type: "CONCLUIR_M", id: "teste-k1", condPegas: true });
confere("5 conclui a separação com falta, sem autorização", ["montado", "supervisao"].includes(kit("teste-k1").status), kit("teste-k1").status);
confere("5b a falta segue com o kit (não é apagada)", kit("teste-k1").exc.brincos.falta === 5 && kit("teste-k1").exc.brincos.qtd === 20);
confere("5c aviso diz que concluiu com falta", /com falta|confer/i.test((s.aviso && s.aviso.txt) || ""), s.aviso && s.aviso.txt);

// 6. consegue iniciar outro kit
como(A, { type: "INICIAR_M", id: "teste-k2", montId: A });
confere("6 montadora inicia outro kit depois de concluir com falta", kit("teste-k2").status === "montando" && kit("teste-k2").montId === A);

// regra de um kit por montadora continua: com kit em montagem não começa outro
s = Object.assign({}, s, { kits: s.kits.concat([novoKit("teste-k3", "Revendedora Teste 3")]) });
como(A, { type: "INICIAR_M", id: "teste-k3", montId: A });
confere("6b um kit ativo por montadora continua valendo", kit("teste-k3").status === "pendente");

// 7. devolve o kit em andamento (com quantidade e falta registradas)
como(A, { type: "SEPARAR_M", id: "teste-k2", sep: { "t:colares": 21 }, fx: { "t:colares": FX["t:colares"] } });
como(A, { type: "EXCECAO_M", id: "teste-k2", tipo: "brincos", falta: 25, qtd: 0 });
const antes = kit("teste-k2"), iniAntes = antes.iniM;
como(B, { type: "DEVOLVER", id: "teste-k2" });
confere("7a outra montadora não devolve o kit alheio", kit("teste-k2").status === "montando" && kit("teste-k2").montId === A);
const guardado = { kits: s.kits, listagens: s.listagens };   // o que o servidor tem antes da devolução
como(A, { type: "DEVOLVER", id: "teste-k2" });
const k2 = kit("teste-k2");
confere("7 a própria montadora devolve o kit para a fila", k2.status === "pendente" && k2.montId === null && k2.iniM === null);

// 9. a nova tentativa começa limpa
confere("9 kit volta limpo (sem quantidade, faixa nem falta)", !k2.sep && !k2.fx && !k2.exc);

// 10. o histórico da tentativa anterior permanece
const t = (k2.tentativas || [])[0];
confere("10 histórico guarda a tentativa (quem, início, devolução, quantidades e faltas)", !!t && t.montId === A && t.iniM === iniAntes && t.devPor === A && !!t.devEm && t.sep["t:colares"] === 21 && t.exc.brincos.falta === 25);

// servidor: a devolução passa na trava; devolução repetida ou de tela antiga não passa
const novo1 = { kits: s.kits.map((k) => Object.assign({}, k)), listagens: s.listagens };
const r1 = protegerMontagem(guardado, novo1);
confere("7b a trava do servidor aceita a devolução", r1.devolvidos === 0 && novo1.kits.find((k) => k.id === "teste-k2").status === "pendente");

// devolução repetida no navegador não faz nada
const sAntes = s; como(A, { type: "DEVOLVER", id: "teste-k2" });
confere("7c devolver de novo não muda nada", s.kits === sAntes.kits);

// a montadora que devolveu fica livre
como(A, { type: "INICIAR_M", id: "teste-k3", montId: A });
confere("7d quem devolveu inicia outro kit", kit("teste-k3").status === "montando" && kit("teste-k3").montId === A);

// 8. outra montadora assume o kit devolvido
const guardado2 = { kits: s.kits, listagens: s.listagens };
como(B, { type: "INICIAR_M", id: "teste-k2", montId: B });
confere("8 outra montadora assume o kit devolvido", kit("teste-k2").status === "montando" && kit("teste-k2").montId === B);
confere("9b a nova montagem começa do zero", !kit("teste-k2").sep && !kit("teste-k2").exc);
confere("10b o histórico continua no kit depois que outra assume", (kit("teste-k2").tentativas || []).length === 1);
const novo2 = { kits: s.kits.map((k) => Object.assign({}, k)), listagens: s.listagens };
confere("8b a trava do servidor aceita a nova montadora", protegerMontagem(guardado2, novo2).devolvidos === 0);

// servidor: tela antiga da A tenta devolver de novo depois que a B assumiu → o kit fica com a B
const servidorAgora = { kits: s.kits, listagens: s.listagens };
const telaVelha = { kits: s.kits.map((k) => k.id === "teste-k2" ? Object.assign({}, k, { status: "pendente", montId: null, iniM: null, tentativas: [{ montId: A, iniM: iniAntes, devEm: 1, devPor: A }] }) : k), listagens: s.listagens };
const r3 = protegerMontagem(servidorAgora, telaVelha);
confere("8c devolução concorrente não tira o kit de quem assumiu", r3.devolvidos === 1 && telaVelha.kits.find((k) => k.id === "teste-k2").montId === B);

// 11. sem atribuição duplicada: cada montadora tem no máximo um kit em montagem
const porMont = {}; s.kits.filter((k) => k.status === "montando").forEach((k) => { porMont[k.montId] = (porMont[k.montId] || 0) + 1; });
confere("11 nenhuma montadora com dois kits em montagem", Object.values(porMont).every((n) => n === 1), JSON.stringify(porMont));
confere("11b nenhum kit duplicado", new Set(s.kits.map((k) => k.id)).size === s.kits.length);

// 12. nada de estoque ou bipagem mexido: o kit devolvido não ganhou campo de bipagem, e o concluído com falta segue o caminho normal
const k1 = kit("teste-k1");
confere("12 devolução não toca em bipagem nem retirada", !k2.bipId && !k2.iniB && !k2.fimB && kit("teste-k2").valor === 3000);
confere("12b kit concluído com falta segue o fluxo normal (aguarda bipagem ou conferência)", ["montado", "supervisao"].includes(k1.status) && !!k1.fimM && k1.montId === A);

console.log(falhas ? falhas + " de " + (ok + falhas) + " conferências FALHARAM" : "OK: " + ok + " conferências passaram");
process.exit(falhas ? 1 : 0);
