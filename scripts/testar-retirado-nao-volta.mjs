// Negociações (pf) · RETIRADO NÃO VOLTA (22/12/2026, Lucas, acerto 1260). Dados FICTÍCIOS, sem banco e sem servidor ligado.
// Caso real: um lançamento errado foi retirado; seis minutos depois outra tela, com a lista antiga, completou o comprovante dele e a gravação o pôs de volta.
// Roda o código de verdade: lib/estado-patch.js (o que a tela manda) e src/server/estado-modulo.js › gravarComCliente (o que o servidor grava).
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-retirado-nao-volta.mjs
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; globalThis.window = { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
delete process.env.DATABASE_URL; process.env.SIMULACAO_ACERTOS = "";   // garantia: nunca abre conexão
console.warn = () => {};
const { gravarComCliente } = await import("@/server/estado-modulo");
const { diff, aplicar, retiradoNaoVolta } = await import("@/apps/montagem/lib/estado-patch");
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("FALHOU:", n, x === undefined ? "" : JSON.stringify(x)); } };
const copia = (v) => JSON.parse(JSON.stringify(v)), ids = (l) => l.map((x) => x.id).join();
function banco(conteudo) {
  const db = { conteudo: copia(conteudo), versao: 7 }; let tx = null;
  const query = async (sql, params) => {
    const s = String(sql).trim().toLowerCase();
    if (s === "begin") { tx = copia(db); return { rows: [] }; }
    if (s === "commit") { Object.assign(db, tx); tx = null; return { rows: [] }; }
    if (s === "rollback") { tx = null; return { rows: [] }; }
    if (s.startsWith("insert into")) return { rows: [] };
    if (s.startsWith("select (select coalesce")) { const parte = {}; params[1].forEach((k) => { if (k in tx.conteudo) parte[k] = copia(tx.conteudo[k]); }); return { rows: [{ parte, versao: tx.versao }] }; }
    if (s.startsWith("update sorelly.estado_modulo set conteudo")) { Object.assign(tx.conteudo, JSON.parse(params[1])); tx.versao++; return { rows: [{ versao: tx.versao }] }; }
    return { rows: [] };
  };
  return { db, c: { query } };
}
const manda = async (b, base, atual, saida) => { const p = {}; Object.keys(atual).forEach((k) => { const op = diff(base[k], atual[k]); if (op) p[k] = op; }); if (Object.keys(p).length) await gravarComCliente(b.c, "pf", copia(p), "patch", "teste", undefined, saida); return p; };
const lan = (id, forn, valor, origem, extra) => Object.assign({ id, fornId: forn, valor, origemPix: origem, conferido: false }, extra);
const base = { lancamentos: [lan(1, 41, 100, "a#0"), lan(2, 44, 169.52, "b#0", { aguardaComp: true }), lan(3, 41, 55.48, "b#1", { aguardaComp: true })], pedidos: [{ id: 10, fornId: 41, total: 500 }, { id: 11, fornId: 41, total: 16.15, auto: true }], mqPassadas: [{ id: 5, valor: 30, origemPix: "c#0" }] };

// 1. o caso: a primeira tela retira 2 e 3 e lança o 4; a tela atrasada completa o comprovante de 2 e 3
{ const b = banco(base), novo = copia(base); novo.lancamentos = novo.lancamentos.filter((x) => x.id === 1).concat(lan(4, 42, 225, "b#0")); novo.pedidos = novo.pedidos.filter((x) => x.id !== 11);
  await manda(b, base, novo, {}); t("1a. a retirada foi gravada", ids(b.db.conteudo.lancamentos) === "1,4", ids(b.db.conteudo.lancamentos));
  const velha = copia(base); velha.lancamentos.forEach((x) => { if (x.aguardaComp) { x.aguardaComp = false; x.arqData = "/api/arquivo/x.jpg"; } }); velha.pedidos[1].total = 20; const s = {};
  await manda(b, base, velha, s);
  t("1b. os dois retirados não voltam", ids(b.db.conteudo.lancamentos) === "1,4", ids(b.db.conteudo.lancamentos)); t("1c. o ajuste automático retirado também não volta", ids(b.db.conteudo.pedidos) === "10");
  t("1d. a tela recebe a lista que vale", s.devolver && ids(s.devolver.lancamentos) === "1,4" && ids(s.devolver.pedidos) === "10"); t("1e. a tela sabe quais saíram", s.retirados && s.retirados.lancamentos.join() === "2,3" && s.retirados.pedidos.join() === "11", s.retirados); }
// 2. o que a tela atrasada fez de bom continua valendo na mesma gravação
{ const b = banco(base), novo = copia(base); novo.lancamentos = novo.lancamentos.filter((x) => x.id !== 3); await manda(b, base, novo, {});
  const velha = copia(base); velha.lancamentos[0].conferido = true; velha.lancamentos[2].aguardaComp = false; velha.lancamentos.push(lan(9, 50, 70, "z#0")); await manda(b, base, velha, {});
  t("2a. o lançamento novo entra", ids(b.db.conteudo.lancamentos) === "1,2,9", ids(b.db.conteudo.lancamentos)); t("2b. a conferência do outro lançamento entra", b.db.conteudo.lancamentos[0].conferido === true); }
// 3. uso normal: criar, alterar, retirar e pôr no começo não mudam
{ const b = banco(base), n = copia(base); n.lancamentos[1].valor = 170; n.lancamentos.unshift(lan(8, 60, 10, "y#0")); n.lancamentos = n.lancamentos.filter((x) => x.id !== 1); const s = {}; await manda(b, base, n, s);
  t("3a. grava igual à tela", ids(b.db.conteudo.lancamentos) === "8,2,3" && b.db.conteudo.lancamentos[1].valor === 170, ids(b.db.conteudo.lancamentos)); t("3b. nada é devolvido", !s.devolver && !s.retirados);
  const m = copia(b.db.conteudo); m.lancamentos.push(lan(1, 41, 100, "a#0")); await manda(b, b.db.conteudo, m, {}); t("3c. pôr de novo de propósito (tela atualizada) vale", ids(b.db.conteudo.lancamentos) === "8,2,3,1"); }
{ const vazia = { lancamentos: [], pedidos: [], mqPassadas: [] }, b = banco(vazia), n = copia(vazia); n.lancamentos.push(lan(1, 1, 5, "q#0")); await manda(b, vazia, n, {}); t("3d. primeiro item de uma lista vazia entra", ids(b.db.conteudo.lancamentos) === "1"); }
// 4. envio repetido porque a resposta se perdeu: o item criado continua lá e não dobra
{ const b = banco(base), n = copia(base); n.lancamentos.push(lan(4, 42, 225, "k#0")); await manda(b, base, n, {}); await manda(b, base, n, {}); t("4. reenvio não perde nem dobra", ids(b.db.conteudo.lancamentos) === "1,2,3,4"); }
// 5. passada da Maquininha Banho segue a mesma regra
{ const b = banco(base), n = copia(base); n.mqPassadas = []; await manda(b, base, n, {}); const v = copia(base); v.mqPassadas[0].valor = 31; await manda(b, base, v, {}); t("5. passada retirada não volta", b.db.conteudo.mqPassadas.length === 0); }
// 6. tela ainda não atualizada (não manda a lista do que criou): tudo como antes
{ const guard = { lancamentos: [lan(1, 41, 100, "a#0")] }, op = { lancamentos: { $a: { u: [lan(3, 41, 55.48, "b#1")] } } }, novo = { lancamentos: aplicar(guard.lancamentos, op.lancamentos) }; t("6. sem a marca, nada muda", !retiradoNaoVolta(guard, novo, op, ["lancamentos"]).length && ids(novo.lancamentos) === "1,3"); }
// 7. sorteio: duas telas mexendo na mesma base. Nada retirado volta e nada criado some.
{ let seed = 20261222; const r = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; }; let ruim = 0;
  for (let i = 0; i < 300; i++) { const B = { lancamentos: Array.from({ length: 1 + r(8) }, (_, k) => lan(k + 1, 1, 10 + k, "s" + k + "#0")), pedidos: [], mqPassadas: [] }, b = banco(B), fora = new Set(), criou = [];
    for (let tela = 0; tela < 2; tela++) { const a = copia(B), saem = a.lancamentos.filter(() => r(4) === 0).map((x) => x.id); a.lancamentos = a.lancamentos.filter((x) => !saem.includes(x.id)); a.lancamentos.forEach((x) => { if (r(2)) x.valor += 1; }); const id = 100 + tela; if (r(2)) { a.lancamentos.push(lan(id, 1, 5, "t" + id + "#0")); criou.push(id); } saem.forEach((x) => fora.add(x)); await manda(b, B, a, {}); }
    const f = new Set(b.db.conteudo.lancamentos.map((x) => x.id)); if ([...fora].some((x) => f.has(x)) || criou.some((x) => !f.has(x)) || B.lancamentos.some((x) => !fora.has(x.id) && !f.has(x.id))) ruim++; }
  t("7. 300 sorteios de duas telas", ruim === 0, ruim); }
console.log(`retirado não volta: ${ok} ok, ${falha} falha(s)`); process.exit(falha ? 1 : 0);
