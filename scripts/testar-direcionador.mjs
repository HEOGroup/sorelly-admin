// Teste da trava do Direcionador (07/12/2026). Roda as regras com DOIS funcionários:
//   parte 1 = modo simulação (memória do servidor, como na 3110);
//   parte 2 = banco de verdade, mas TUDO dentro de uma transação que termina em ROLLBACK (nada fica gravado).
// Uso: node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/testar-direcionador.mjs
// Saída: "DIRECIONADOR OK n/n" e código 0; qualquer falha = código 1.
import pg from "pg";

let ok = 0, falhas = 0;
const conf = (nome, cond) => { if (cond) ok++; else { falhas++; console.log("FALHOU:", nome); } };
const ana = { id: "t-ana", nome: "Ana Teste" }, bia = { id: "t-bia", nome: "Bia Teste" };

// ---------- parte 1: memória (SIMULACAO_ACERTOS=1)
process.env.SIMULACAO_ACERTOS = "1";
const M = await import("@/server/direcionador");
const t0 = 1_800_000_000_000, ID = "KTESTE-DIRECIONADOR";
let r = await M.pegarTrava(ID, ana, t0);                     conf("mem: Ana pega o acerto livre", r.ok && r.por === "Ana Teste");
r = await M.pegarTrava(ID, bia, t0 + 1000);                  conf("mem: Bia não pega o acerto da Ana", !r.ok && r.por === "Ana Teste");
let l = await M.lerTravas([ID], bia, t0 + 2000);             conf("mem: Bia vê Ana como direcionadora", l[ID] && l[ID].por === "Ana Teste" && !l[ID].minha);
r = await M.pegarTrava(ID, ana, t0 + 30000);                 conf("mem: Ana renova", r.ok);
r = await M.pegarTrava(ID, bia, t0 + 30000 + M.TRAVA_MS - 1); conf("mem: ainda vale 1 ms antes de vencer", !r.ok);
await M.soltarTrava(ID, bia);                                 // Bia tenta soltar a vez da Ana: nada muda
r = await M.pegarTrava(ID, bia, t0 + 31000);                 conf("mem: Bia não solta a vez da Ana", !r.ok);
r = await M.pegarTrava(ID, bia, t0 + 30000 + M.TRAVA_MS + 1); conf("mem: vez da Ana vence (navegador fechado) e Bia pega", r.ok && r.por === "Bia Teste");
await M.soltarTrava(ID, bia);
l = await M.lerTravas([ID], ana, t0 + 30000 + M.TRAVA_MS + 2); conf("mem: depois de soltar fica Disponível", !l[ID]);
r = await M.pegarTrava(ID, ana, t0 + 30000 + M.TRAVA_MS + 3); conf("mem: Ana pega de novo depois de solta", r.ok);
let erro = ""; try { await M.pegarTrava("x y;drop", ana); } catch (e) { erro = e.message; } conf("mem: id inválido recusado", /inválido/.test(erro));
erro = ""; try { await M.pegarTrava(ID, {}); } catch (e) { erro = e.message; } conf("mem: conta sem identificação recusada", /identificação/.test(erro));
await M.soltarTrava(ID, ana);

// ---------- parte 2: banco, transação desfeita
process.env.SIMULACAO_ACERTOS = "0";
if (process.env.DATABASE_URL) {
  const cli = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: true } });
  await cli.connect();
  await cli.query("begin");
  const antigo = globalThis.__sorellyPool;
  globalThis.__sorellyPool = { query: (a, b) => cli.query(a, b) };   // toda consulta do módulo cai nesta transação
  try {
    const IDB = "KTESTE-DIRECIONADOR-" + Date.now();
    r = await M.pegarTrava(IDB, ana);                         conf("db: Ana pega", r.ok);
    r = await M.pegarTrava(IDB, bia);                         conf("db: Bia recusada, vê Ana", !r.ok && r.por === "Ana Teste");
    l = await M.lerTravas([IDB], bia);                        conf("db: leitura mostra Ana", l[IDB] && l[IDB].por === "Ana Teste" && !l[IDB].minha);
    r = await M.pegarTrava(IDB, ana);                         conf("db: Ana renova", r.ok);
    await M.soltarTrava(IDB, bia);
    l = await M.lerTravas([IDB], ana);                        conf("db: Bia não solta a vez da Ana", l[IDB] && l[IDB].minha);
    await cli.query("update sorelly.cache_servidor set em = now() - interval '60 seconds' where chave = $1", ["dir-trava:" + IDB]);   // simula navegador fechado há 60 s
    l = await M.lerTravas([IDB], bia);                        conf("db: vez vencida não aparece", !l[IDB]);
    r = await M.pegarTrava(IDB, bia);                         conf("db: Bia pega a vez vencida", r.ok && r.por === "Bia Teste");
    await M.soltarTrava(IDB, bia);
    l = await M.lerTravas([IDB], ana);                        conf("db: solta = Disponível", !l[IDB]);
  } finally {
    await cli.query("rollback");
    globalThis.__sorellyPool = antigo;
    await cli.end();
  }
  // conferência: nada ficou no banco
  const c2 = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: true } });
  await c2.connect(); const q = await c2.query("select count(*)::int n from sorelly.cache_servidor where chave like 'dir-trava:KTESTE-%'"); await c2.end();
  conf("db: nada ficou gravado", q.rows[0].n === 0);
} else console.log("(sem DATABASE_URL: parte do banco pulada)");

const total = ok + falhas;
if (falhas) { console.log("DIRECIONADOR FALHOU " + falhas + "/" + total); process.exit(1); }
console.log("DIRECIONADOR OK " + ok + "/" + total);
process.exit(0);
