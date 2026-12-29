// Banco de mentira (só sorelly.estado_item e sorelly.dm_sync) com a trava por módulo de verdade (uma transação por vez) e volta (rollback). Uso: scripts/testar-fluxo-acerto.mjs
import { register } from "node:module";
register("./fluxo-mentira-hook.mjs", import.meta.url);
const copia = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
export function instalarBanco(inicial) {
  const db = { itens: copia(inicial), sync: {}, seq: 1, gravacoes: 0, falhaBanco: false }, filas = {};
  const R = (rows) => ({ rows, rowCount: rows.length });
  const exec = async (con, sql, p = []) => {
    const q = String((sql && sql.text) || sql).replace(/\s+/g, " ").trim().toLowerCase();
    if (db.falhaBanco && !/^(rollback|begin)/.test(q)) throw new Error("banco fora (teste)");
    if (/^begin/.test(q)) { con.antes = null; return R([]); }
    if (/^select pg_advisory_xact_lock/.test(q)) { const k = p[0], ant = filas[k] || Promise.resolve(); let solta; filas[k] = new Promise((ok) => { solta = ok; }); await ant; con.solta = solta; con.antes = { itens: copia(db.itens) }; return R([]); }
    if (/^(commit|rollback)/.test(q)) { if (/^rollback/.test(q) && con.antes) db.itens = con.antes.itens; con.antes = null; if (con.solta) { con.solta(); con.solta = null; } return R([]); }
    if (/^create /.test(q)) return R([]);
    if (q.includes("from sorelly.dm_sync")) return R(db.sync[p[0]] !== undefined ? [{ valor: copia(db.sync[p[0]]) }] : []);
    if (q.startsWith("insert into sorelly.dm_sync")) { db.sync[p[0]] = JSON.parse(p[1]); return R([]); }
    if (q.startsWith("insert into sorelly.estado_item")) { db.gravacoes++; return R(p[1].map((c, i) => { (db.itens[p[0]] = db.itens[p[0]] || {})[c] = JSON.parse(p[2][i]); return { seq: ++db.seq }; })); }
    const m = (n) => db.itens[n] || {};
    if (q.includes("coalesce(max(seq), 0)")) return R([{ v: db.seq }]);
    if (q.startsWith("select valor->'recebimento' as rec")) { const x = m("rpf")[p[0]]; return R(x ? [{ rec: copia(x.recebimento), base: copia(m("rpf")[p[1]]) || null }] : []); }
    if (q.startsWith("select valor from sorelly.estado_item where modulo = 'rpf' and chave = $1")) { const x = m("rpf")[p[0]]; return R(x ? [{ valor: copia(x) }] : []); }
    if (q.includes("valor->'recebimento'->'condnova'->>'numero' = $2")) return R(Object.keys(m("rpf")).filter((c) => c.startsWith("ax_") && c !== p[0] && String(((m("rpf")[c].recebimento || {}).condNova || {}).numero || "") === p[1]).map((chave) => ({ chave })));
    if (q.includes("where modulo = 'rpf' and chave = any($1")) return R(p[0].filter((c) => m("rpf")[c]).map((chave) => ({ chave, valor: copia(m("rpf")[chave]) })));
    if (q.includes("chave = any($2")) return R(p[1].filter((c) => m(p[0])[c]).map((chave) => ({ chave, valor: copia(m(p[0])[chave]) })));
    if (q.includes("split_part(chave")) return R(Object.keys(m(p[0])).filter((c) => p[1].includes(c.split("_")[0] + "_")).map((chave) => ({ chave, valor: copia(m(p[0])[chave]) })));
    if (q.startsWith("select chave, valor, seq")) return R(Object.keys(m(p[0])).map((chave) => ({ chave, valor: copia(m(p[0])[chave]), seq: db.seq })));
    throw new Error("SQL sem resposta no banco de mentira: " + q.slice(0, 160));
  };
  globalThis.__sorellyPool = { query: (sql, p) => exec({}, sql, p), connect: async () => { const con = {}; return { query: (sql, p) => exec(con, sql, p), release() {} }; }, on() {}, end: async () => {} };
  return db;
}
