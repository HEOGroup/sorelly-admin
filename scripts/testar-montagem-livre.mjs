// Teste isolado: MONTAGEM LIVRE (Montadora 2.0, 10/12/2026). Reducer, trava do servidor, anéis fixos e aviso de "só prata".
// Roda EM MEMÓRIA: sem banco, sem rede, sem DevMaster, sem revendedora real.
// Rodar: node scripts/testar-montagem-livre.mjs
import { register } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url)), src = path.join(aqui, "..", "src");
const hooks = `
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL, fileURLToPath } from "node:url";
const SRC = ${JSON.stringify(src)};
const tenta = (p) => [p, p + ".js", path.join(p, "index.js")].find((x) => { try { return fs.statSync(x).isFile(); } catch { return false; } });
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) { const f = tenta(path.join(SRC, spec.slice(2))); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  else if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL && ctx.parentURL.startsWith("file:")) { const f = tenta(path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec)); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  return next(spec, ctx);
}`;
register("data:text/javascript," + encodeURIComponent(hooks), import.meta.url);
globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };

const imp = (p) => import(pathToFileURL(path.join(src, p)).href);
const { reducer } = await imp("apps/montagem/state/reducer.js");
const { inicial } = await imp("apps/montagem/state/store.js");
const { protegerAvulsas } = await imp("server/trava-avulsas.js");
const { pedeSoPrata } = await imp("apps/montagem/domain/observacoes-kit.js");

let falhas = 0, total = 0;
const confere = (nome, ok, extra) => { total++; if (!ok) { falhas++; console.log("FALHOU: " + nome + (extra ? " (" + extra + ")" : "")); } };

// 1) salvar: cria no primeiro toque, sem limite de quantidade, e o OK cai quando a quantidade muda
const base = { cod: "000001", nome: "Teste", valor: 6000 };
let s = { ...inicial(), usuario: 1, mav: {} };
const kitsAntes = s.kits;
s = reducer(s, { type: "AVULSA_SALVAR", id: "x", base, soma: { brincos: 200 } });
confere("cria o registro com a quantidade, sem limite", s.mav.a_x && s.mav.a_x.itens.brincos === 200 && s.mav.a_x.montId === 1);
s = reducer(s, { type: "AVULSA_SALVAR", id: "x", base, ok: { brincos: true } });
confere("guarda o OK da etapa", s.mav.a_x.ok.brincos > 0);
s = reducer(s, { type: "AVULSA_SALVAR", id: "x", base, soma: { brincos: -1 } });
confere("mudar a quantidade tira o OK", s.mav.a_x.ok.brincos === 0 && s.mav.a_x.itens.brincos === 199);
s = reducer(s, { type: "AVULSA_SALVAR", id: "x", base, soma: { brincos: -999 } });
confere("quantidade nunca fica negativa", s.mav.a_x.itens.brincos === 0);
confere("não toca nos kits das listagens", s.kits === kitsAntes);

// 2) outra montadora não altera
const outra = reducer({ ...s, usuario: 2 }, { type: "AVULSA_SALVAR", id: "x", base, soma: { brincos: 5 } });
confere("outra montadora não altera", outra.mav.a_x.itens.brincos === 0);

// 3) trava do servidor: nada some e ninguém mexe na montagem de outra
const guardado = { a_x: { montId: "M1", itens: { brincos: 3 } } };
let novo = {};
protegerAvulsas(guardado, novo, { pessoaId: "M1" });
confere("servidor: montagem não some", !!novo.a_x);
novo = { a_x: { montId: "M1", itens: { brincos: 9 } } };
protegerAvulsas(guardado, novo, { pessoaId: "M2" });
confere("servidor: outra montadora não altera", novo.a_x.itens.brincos === 3);
novo = { a_x: { montId: "M1", itens: { brincos: 9 } } };
protegerAvulsas(guardado, novo, { supervisao: true, pessoaId: "S" });
confere("servidor: supervisão altera", novo.a_x.itens.brincos === 9);

// 4) aviso de "só prata"
const casos = [["nao quero nada dourado, apenas prata", true], ["Só prata", true], ["somente peças em prata", true], ["Não quero dourado", true],
  ["mais prata que ouro", false], ["ouro e prata", false], ["não quero só prata", false], ["", false]];
casos.forEach(([t, esp]) => confere("só prata: " + JSON.stringify(t), pedeSoPrata(t) === esp));

if (falhas) { console.log(`${falhas} de ${total} falharam`); process.exit(1); }
console.log(`OK: ${total} conferências passaram`);
