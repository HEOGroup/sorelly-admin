// Teste isolado da RETOMADA da montagem (04/12/2026): separar, "sair", voltar e conferir que nada se perdeu. Roda o reducer de verdade EM MEMÓRIA:
// não usa banco, servidor, rede nem kit real. Os kits e as listagens abaixo são inventados aqui.
// Rodar: node scripts/testar-retomada-montagem.mjs
import { register } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url)), src = path.join(aqui, "..", "src");
// carregador: "@/x" vira src/x(.js) e imports sem extensão ganham ".js" (o projeto roda dentro do Next, que faz isso sozinho)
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

let ok = 0, falhas = 0;
const confere = (nome, cond, extra) => { if (cond) ok++; else { falhas++; console.log("FALHOU: " + nome + (extra ? " -> " + extra : "")); } };

// estado inventado: uma listagem e um kit pendente; a montadora é a do cadastro de equipe (id 1)
let s = inicial();
const kitTeste = Object.assign({}, s.kits[0], { id: "teste-retomada-1", lid: "teste-lista-1", rev: "Revendedora de Teste", status: "pendente", montId: null, iniM: null, fimM: null, sep: undefined, designada: null, valor: 3000, cond: null });
s = Object.assign({}, s, { kits: [kitTeste], listagens: [Object.assign({}, s.listagens[0], { id: "teste-lista-1", fechada: false, data: "2026-12-01", horario: "17:00" })], usuario: 1 });
const montId = 1;

s = reducer(s, { type: "INICIAR_M", id: kitTeste.id, montId });
let k = s.kits[0];
confere("iniciar grava início e a dona", k.status === "montando" && k.montId === montId && !!k.iniM, JSON.stringify({ st: k.status, m: k.montId, i: k.iniM }));
const iniOriginal = k.iniM;

s = reducer(s, { type: "SEPARAR_M", id: kitTeste.id, sep: { "t:colares": true, "t:pulseiras": true } });
k = s.kits[0];
confere("separar grava no kit", k.sep && k.sep["t:colares"] === true && k.sep["t:pulseiras"] === true);

// "sair e voltar": o que vai ao servidor é o kit; outra tela/aparelho recebe só isso. Simula por cópia pela rede (JSON), sem o resto do estado
const noServidor = JSON.parse(JSON.stringify(s.kits));
let outro = Object.assign({}, inicial(), { kits: noServidor, listagens: s.listagens, usuario: 1 });
const kv = outro.kits[0];
confere("voltar: o kit chega com o que foi separado e o início", kv.sep && kv.sep["t:colares"] === true && kv.sep["t:pulseiras"] === true && kv.iniM === iniOriginal && kv.status === "montando");
// a tela Montar usa (kitM && kitM.sep) como ponto de partida; marcar mais um tipo não apaga os anteriores
outro = reducer(outro, { type: "SEPARAR_M", id: kitTeste.id, sep: Object.assign({}, kv.sep, { "t:aneis": true }) });
confere("marcar mais um mantém os anteriores", Object.keys(outro.kits[0].sep).length === 3 && outro.kits[0].sep["t:colares"] === true);
// desmarcar um (clique de novo) grava false e não perde os outros
outro = reducer(outro, { type: "SEPARAR_M", id: kitTeste.id, sep: Object.assign({}, outro.kits[0].sep, { "t:colares": false }) });
confere("desmarcar grava e mantém os outros", outro.kits[0].sep["t:colares"] === false && outro.kits[0].sep["t:pulseiras"] === true);

// iniciar de novo (clique repetido / outra tela) NÃO apaga o que foi separado nem troca o horário
let rep = reducer(outro, { type: "INICIAR_M", id: kitTeste.id, montId });
confere("iniciar repetido é recusado e não mexe no kit", rep.kits[0].iniM === iniOriginal && rep.kits[0].sep["t:pulseiras"] === true && rep.kits[0].status === "montando");
// outra montadora tenta pegar o mesmo kit
let outra = reducer(outro, { type: "INICIAR_M", id: kitTeste.id, montId: 2 });
confere("outra montadora não pega o kit em montagem", outra.kits[0].montId === montId && outra.kits[0].iniM === iniOriginal);
// separar em kit que NÃO está montando é ignorado (não cria separação em kit parado)
let parado = reducer(Object.assign({}, s, { kits: [Object.assign({}, kitTeste)] }), { type: "SEPARAR_M", id: kitTeste.id, sep: { x: true } });
confere("separar em kit parado é ignorado", !parado.kits[0].sep);

// conclusão: sem condicionais a conferir, conclui uma vez; a segunda é ignorada (kit já não está montando)
let fim = reducer(outro, { type: "CONCLUIR_M", id: kitTeste.id, condPegas: true });
const fimM = fim.kits[0].fimM;
confere("concluir muda a situação e grava o fim", ["montado", "supervisao"].includes(fim.kits[0].status) && !!fimM, fim.kits[0].status);
let fim2 = reducer(fim, { type: "CONCLUIR_M", id: kitTeste.id, condPegas: true });
confere("concluir de novo não muda nada (sem conclusão duplicada)", fim2.kits[0].fimM === fimM && fim2.kits[0].status === fim.kits[0].status);
confere("o que foi separado fica no kit depois de concluir", fim.kits[0].sep && fim.kits[0].sep["t:pulseiras"] === true);
// concluir antes de iniciar
let sem = reducer(Object.assign({}, s, { kits: [Object.assign({}, kitTeste)] }), { type: "CONCLUIR_M", id: kitTeste.id, condPegas: true });
confere("concluir antes de iniciar é ignorado", sem.kits[0].status === "pendente" && !sem.kits[0].fimM);

console.log(falhas ? falhas + " falha(s), " + ok + " ok" : "OK: " + ok + " conferências passaram");
process.exit(falhas ? 1 : 0);
