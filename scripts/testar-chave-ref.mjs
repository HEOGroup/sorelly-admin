// Teste da referência estável chaveRef em lib/chave-do-destino.js. Dados sintéticos: não lê banco nem grava.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-chave-ref.mjs
import { chavesDoDestino } from "../src/apps/montagem/lib/chave-do-destino.js";
let falhas = 0; const ok = (c, t) => { if (!c) { falhas++; console.log("FALHOU: " + t); } else console.log("ok: " + t); };
const cp = {chaves: {"forn|Madeira Cor": {nome: "Madeira Cor", grupo: "forn", banco: "Banco X", chave: "11122233344", chaveTipo: "CPF", regra: "fixa"},
  "forn|Madeira Cor Velha": {nome: "Madeira Cor", grupo: "forn", banco: "Banco Y", chave: "99988877766", chaveTipo: "CPF"}}, func: {}, destinos: []};
const s = {cp, saldosContas: {contas: []}, px: {}, ff: {prest: []}, pf: {fornecedores: [], pedidos: []}};
const base = {id: "d1", nome: "Madeira Cor", tipo: "PRESTADOR", ativo: true};
const sem = chavesDoDestino(s, base);
ok(sem.length === 2, "sem chaveRef: a busca por nome acha as duas fichas (ambiguidade antiga continua igual)");
const com = chavesDoDestino(s, Object.assign({}, base, {chaveRef: "forn|Madeira Cor"}));
ok(com.length === 1 && com[0].chave === "11122233344" && com[0].banco === "Banco X", "com chaveRef: lê só a ficha apontada");
ok(chavesDoDestino(s, Object.assign({}, base, {chaveRef: "forn|NaoExiste"})).length === 2, "chaveRef quebrada: volta para a busca por nome (fallback preservado)");
ok(chavesDoDestino(s, Object.assign({}, base, {chaveRef: "forn|Madeira Cor", numerario: "PMC", numerarioNome: "Pix - Madeira Cor"}))[0].folha === "Pix - Madeira Cor", "numerário continua escrevendo na folha");
const vazia = {cp: {chaves: {"forn|Madeira Cor": {nome: "Madeira Cor", grupo: "forn", chave: "A preencher"}}, func: {}}, saldosContas: {contas: []}, px: {}, ff: {prest: []}, pf: {fornecedores: [], pedidos: []}};
ok(JSON.stringify(chavesDoDestino(vazia, Object.assign({}, base, {chaveRef: "forn|Madeira Cor"}))) === JSON.stringify(chavesDoDestino(vazia, base)), "ficha sem chave válida: o resultado é igual ao de antes (a referência não muda nada)");
console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTODOS OS TESTES PASSARAM");
process.exit(falhas ? 1 : 0);
