// BANCO DE TESTE EM POSTGRESQL DE VERDADE (23/12/2026): o estado dos módulos e o histórico do arnês vão para um PostgreSQL ISOLADO (serviço do CI, criado e apagado a cada execução).
// As consultas de src/server/estado-modulo.js e listas-seguras.js rodam lá sem adaptação: jsonb, transação e "for update" reais. O resto (contas, listagens) continua no banco em memória do arnês.
// TRAVA: só liga em endereço local e em banco com "teste" no nome. Nunca lê o .env do projeto.
import pg from "pg"; import fs from "node:fs"; import { setTimeout as esperaReal } from "node:timers";
export function enderecoDeTeste(url) { const u = new URL(url); if (!["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) || !/teste/.test(u.pathname)) throw new Error("PG_TESTE_URL recusado: só banco local com \"teste\" no nome."); return url; }
export async function criarTabelas(url) {   // as mesmas tabelas do banco oficial (banco/schema.sql)
  const c = new pg.Client({ connectionString: enderecoDeTeste(url) }); await c.connect(); const sql = fs.readFileSync("banco/schema.sql", "utf8");
  const ddl = (sql.match(/CREATE (?:TABLE|INDEX) IF NOT EXISTS [^;]*estado_modulo(?:_log|_copia)?\b[^;]*;/g) || []); if (ddl.length < 3) throw new Error("tabelas de estado_modulo não achadas em banco/schema.sql");
  await c.query("drop schema if exists sorelly cascade; create schema sorelly;"); for (const x of ddl) await c.query(x); return c;
}
export function ligarNoPostgres(url) {
  const memoria = globalThis.__sorellyPool, pool = new pg.Pool({ connectionString: enderecoDeTeste(url), max: 6 }); globalThis.__arnesPausa = (r) => esperaReal(r, 1);
  const deLa = (s) => /sorelly\.estado_modulo(_log|_copia)?\b/.test(s), tx = (s) => /^\s*(begin|commit|rollback|savepoint|release)\b/i.test(s), txt = (t) => String(typeof t === "string" ? t : t.text);
  globalThis.__sorellyPool = { query: (t, p) => (deLa(txt(t)) ? pool.query(t, p) : memoria.query(t, p)), on() {}, end: () => pool.end(),
    connect: async () => { const c = await pool.connect(), m = await memoria.connect(); return { query: async (t, p) => { const s = txt(t); if (tx(s)) { if (!/savepoint|release/i.test(s)) await m.query(t, p); return c.query(t, p); } return deLa(s) ? c.query(t, p) : m.query(t, p); }, release(e) { m.release(); c.release(e); } }; } };
  return pool;
}
