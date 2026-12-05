// Teste isolado da EXCEÇÃO de falta de peça na montagem (03/12/2026): registrar, bloquear a conclusão, autorizar e concluir. Roda o reducer de verdade EM MEMÓRIA:
// não usa banco, servidor, rede nem kit real. O kit e a listagem abaixo são inventados aqui.
// Rodar: node scripts/testar-excecao-montagem.mjs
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
const { papelDe } = await import(pathToFileURL(path.join(src, "apps/montagem/domain/equipe.js")).href);

let s = inicial();
const kitTeste = Object.assign({}, s.kits[0], { id: "teste-excecao-1", lid: "teste-lista-1", rev: "Revendedora de Teste", status: "pendente", montId: null, iniM: null, fimM: null, sep: undefined, exc: undefined, designada: null, valor: 3000, cond: null });
s = Object.assign({}, s, { kits: [kitTeste], listagens: [Object.assign({}, s.listagens[0], { id: "teste-lista-1", fechada: false, data: "2026-12-01", horario: "17:00" })], usuario: 1 });
const montId = 1, supId = [11, 16, 39, 44].find((id) => ["supervisao", "familia"].indexOf(papelDe(id)) >= 0);
confere("há uma conta de supervisão ou diretoria para o teste", supId != null && papelDe(montId) === "montadora", "montadora=" + papelDe(montId) + " sup=" + supId);
const kit = () => s.kits[0];

// antes de iniciar: nada é registrado
s = reducer(s, { type: "EXCECAO_M", id: kitTeste.id, tipo: "brincos", falta: 2 });
confere("kit fora de montagem não aceita falta", !kit().exc);

s = reducer(s, { type: "INICIAR_M", id: kitTeste.id, montId });
s = reducer(s, { type: "SEPARAR_M", id: kitTeste.id, sep: { "t:colares": true, "t:brincos": true } });
s = reducer(s, { type: "EXCECAO_M", id: kitTeste.id, tipo: "brincos", falta: 3 });
confere("falta registrada com quem e quando", !!kit().exc && kit().exc.brincos.falta === 3 && kit().exc.brincos.por === montId && !!kit().exc.brincos.em && !kit().exc.brincos.okPor);
confere("o tipo com falta deixa de estar separado; os outros ficam", !kit().sep["t:brincos"] && kit().sep["t:colares"] === true);

// quantidade separada dentro da faixa (04/12/2026): fora da faixa o reducer recusa; dentro grava quantidade e faixa no kit
const FX = { "t:colares": { min: 20, max: 24 } };
s = reducer(s, { type: "SEPARAR_M", id: kitTeste.id, sep: { "t:colares": 19 }, fx: FX });
confere("quantidade abaixo da faixa é recusada", kit().sep["t:colares"] === true && !kit().fx);
s = reducer(s, { type: "SEPARAR_M", id: kitTeste.id, sep: { "t:colares": 25 }, fx: FX });
confere("quantidade acima da faixa é recusada", kit().sep["t:colares"] === true && !kit().fx);
s = reducer(s, { type: "SEPARAR_M", id: kitTeste.id, sep: { "t:colares": 22.5 }, fx: FX });
confere("quantidade quebrada é recusada", kit().sep["t:colares"] === true);
s = reducer(s, { type: "SEPARAR_M", id: kitTeste.id, sep: { "t:colares": 23 }, fx: FX });
confere("quantidade dentro da faixa grava a quantidade e a faixa", kit().sep["t:colares"] === 23 && kit().fx["t:colares"].min === 20 && kit().fx["t:colares"].max === 24);
s = reducer(s, { type: "SEPARAR_M", id: kitTeste.id, sep: {}, fx: FX });
confere("desfazer a categoria tira a quantidade e a faixa", !kit().sep["t:colares"] && !(kit().fx && kit().fx["t:colares"]));
s = reducer(s, { type: "SEPARAR_M", id: kitTeste.id, sep: { "t:colares": true, "t:brincos": true } });

// concluir fica bloqueado com falta aberta
s = reducer(s, { type: "CONCLUIR_M", id: kitTeste.id, condPegas: true });
confere("não conclui com falta sem autorização", kit().status === "montando");

// a montadora não autoriza a própria falta
s = reducer(s, { type: "EXCECAO_M_OK", id: kitTeste.id, tipo: "brincos" });
confere("montadora não autoriza", !kit().exc.brincos.okPor);

// retirar o registro (falta 0) e registrar de novo
s = reducer(s, { type: "EXCECAO_M", id: kitTeste.id, tipo: "brincos", falta: 0 });
confere("falta 0 retira o registro", !kit().exc.brincos);
s = reducer(s, { type: "EXCECAO_M", id: kitTeste.id, tipo: "brincos", falta: 1 });

// a supervisão autoriza e o kit conclui
s = Object.assign({}, s, { usuario: supId });
s = reducer(s, { type: "EXCECAO_M_OK", id: kitTeste.id, tipo: "brincos" });
confere("supervisão autoriza, com quem e quando", kit().exc.brincos.okPor === supId && !!kit().exc.brincos.okEm && kit().exc.brincos.falta === 1);
s = reducer(s, { type: "CONCLUIR_M", id: kitTeste.id, condPegas: true });
confere("com a falta autorizada o kit conclui", kit().status === "montado" || kit().status === "supervisao", kit().status);
confere("o registro da falta fica no kit depois de concluir", kit().exc.brincos.falta === 1);

console.log(falhas ? falhas + " de " + (ok + falhas) + " conferências FALHARAM" : "OK: " + ok + " conferências passaram");
process.exit(falhas ? 1 : 0);

// estado inventado: uma listagem e um kit pendente; a montadora é a do cadastro de equipe (id 1)
