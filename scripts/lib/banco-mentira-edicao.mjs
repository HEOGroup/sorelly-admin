// BANCO DE MENTIRA para os testes do Editar acerto e da vez do acerto (20/12/2026). Dados FICTÍCIOS, só memória: nunca abre conexão, nunca lê .env.
// Serve o CAMINHO REAL do servidor (SIMULACAO_ACERTOS desligado): editarAcerto, gravarModulo (transação com a linha do módulo travada) e a vez do acerto (sorelly.cache_servidor).
// O que ele imita do Postgres, e só isso:
//   - transação por conexão: o que a transação grava só aparece para as outras no COMMIT; ROLLBACK descarta tudo;
//   - "select ... for update" na linha do módulo: a segunda transação ESPERA a primeira terminar e lê o que ficou gravado (READ COMMITTED);
//   - "insert ... on conflict (chave) do update ... where ..." da vez: um comando só, atômico (o Postgres trava a linha em conflito e confere o WHERE na versão gravada);
//   - now() = relógio do BANCO (db.relogio.t), o mesmo para todas as instâncias do servidor.
// Consulta que o teste não conhece DERRUBA o teste ("consulta não prevista"): o banco de mentira nunca responde no escuro.
// Uso no mesmo processo:   const db = criarBanco({ pag: {...}, cp: {...} }); instalarPool(db);
// Uso em duas instâncias:  o processo pai chama servirFilho(db, filho); cada filho chama instalarPoolPorIpc() (ver scripts/lib/instancia-edicao.mjs).

const copia = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
// o jsonb do Postgres NÃO guarda a ordem das chaves (ordena por tamanho e depois pelo texto): o banco de mentira devolve na ordem do jsonb, para o teste pegar código que dependa da ordem
const jsonb = (v) => { if (Array.isArray(v)) return v.map(jsonb); if (v && typeof v === "object") { const o = {}; Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)).forEach((k) => { if (v[k] !== undefined) o[k] = jsonb(v[k]); }); return o; } return v; };
const limpa = (sql) => String((sql && sql.text) || sql || "").replace(/\s+/g, " ").trim().toLowerCase();
const PREFIXO_TRAVA = "dir-trava:";

export function criarBanco(modulos) {
  const db = {
    mod: {}, versao: {}, log: [], cache: new Map(), anexos: new Map(), itens: {}, contas: {},   // contas = {uuid: linha de sorelly.conta} (fictícias)
    relogio: { t: 1_800_000_000_000 },   // now() do banco; o teste adianta com db.relogio.t += ms
    consultas: 0, commits: 0, rollbacks: 0,
    antes: null,        // async (info) => {}: chamado antes de cada comando (o teste injeta falha ou atraso). info = {sql, params, con, n}
    depoisDoCommit: null,   // (info) => {}: chamado DEPOIS de o commit valer (o teste simula a resposta que se perde: lançar erro aqui não desfaz nada)
    filas: {},          // modulo -> fila de quem espera a linha travada
    dono: {},           // modulo -> id da conexão que travou a linha
    seqCon: 0,
  };
  Object.keys(modulos || {}).forEach((m) => { db.mod[m] = jsonb(copia(modulos[m])); db.versao[m] = 1; });

  const travar = async (con, m) => {
    if (db.dono[m] === con.id) return;
    while (db.dono[m] !== undefined) await new Promise((ok) => { (db.filas[m] = db.filas[m] || []).push(ok); });
    db.dono[m] = con.id; con.travas.add(m);
  };
  const soltar = (con) => { con.travas.forEach((m) => { delete db.dono[m]; const f = db.filas[m] || []; db.filas[m] = []; f.forEach((ok) => ok()); }); con.travas.clear(); };
  const conteudo = (con, m) => (con.pend && m in con.pend ? con.pend[m].conteudo : db.mod[m]);
  const versaoDe = (con, m) => (con.pend && m in con.pend ? con.pend[m].versao : db.versao[m]);
  const linhas = (rows) => ({ rows, rowCount: rows.length });

  db.exec = async (con, sql, params) => {
    const q = limpa(sql), p = params || [];
    db.consultas++;
    if (db.antes) await db.antes({ sql: q, params: p, con, n: db.consultas });
    await null;   // cada comando cede a vez: duas requisições "ao mesmo tempo" se intercalam de verdade

    // ---- transação ----
    if (q === "begin") { con.pend = {}; con.logPend = []; con.anexPend = []; return linhas([]); }
    if (q === "commit" || q === "end") {
      const pend = con.pend || {};
      Object.keys(pend).forEach((m) => { db.mod[m] = pend[m].conteudo; db.versao[m] = pend[m].versao; });
      (con.logPend || []).forEach((l) => db.log.push(l)); (con.anexPend || []).forEach((a) => { if (!db.anexos.has(a.id)) db.anexos.set(a.id, a); });
      con.pend = null; con.logPend = null; con.anexPend = null; soltar(con); db.commits++;
      if (db.depoisDoCommit) db.depoisDoCommit({ con });
      return linhas([]);
    }
    if (q === "rollback") { con.pend = null; con.logPend = null; con.anexPend = null; soltar(con); db.rollbacks++; return linhas([]); }
    if (/^(savepoint|release savepoint|rollback to savepoint)\b/.test(q)) return linhas([]);
    if (/^(create (table|index|unique index)|alter table)\b/.test(q)) return linhas([]);

    // ---- vez do acerto (sorelly.cache_servidor) ----
    if (q.startsWith("insert into sorelly.cache_servidor (chave, valor, em) values ($1, $2::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = now() where sorelly.cache_servidor.valor->>'uid' = $3 or sorelly.cache_servidor.em <")) {
      const [chave, valor, uid, ms] = p, v = JSON.parse(valor), l = db.cache.get(chave), agora = db.relogio.t;
      if (!l) { db.cache.set(chave, { valor: v, em: agora }); return { rows: [{ chave }], rowCount: 1 }; }
      if (String((l.valor || {}).uid) === String(uid) || l.em < agora - Number(ms)) { db.cache.set(chave, { valor: v, em: agora }); return { rows: [{ chave }], rowCount: 1 }; }
      return { rows: [], rowCount: 0 };
    }
    if (q.startsWith("select valor->>'por' por, (extract(epoch from em) * 1000)::bigint em from sorelly.cache_servidor where chave = $1")) {
      const l = db.cache.get(p[0]); return linhas(l ? [{ por: (l.valor || {}).por, em: String(l.em) }] : []);
    }
    if (q.startsWith("delete from sorelly.cache_servidor where chave = $1 and valor->>'uid' = $2")) {
      const l = db.cache.get(p[0]); if (l && String((l.valor || {}).uid) === String(p[1])) { db.cache.delete(p[0]); return { rows: [], rowCount: 1 }; } return { rows: [], rowCount: 0 };
    }
    if (q.startsWith("delete from sorelly.cache_servidor where left(chave, 10) = $1 and em < now() - interval '1 day'")) {
      let n = 0; [...db.cache.keys()].forEach((k) => { if (k.slice(0, 10) === p[0] && db.cache.get(k).em < db.relogio.t - 864e5) { db.cache.delete(k); n++; } }); return { rows: [], rowCount: n };
    }
    if (q.startsWith("select chave, valor->>'uid' uid, valor->>'por' por from sorelly.cache_servidor where chave = any($1::text[]) and em >= now() - make_interval")) {
      const out = []; (p[0] || []).forEach((k) => { const l = db.cache.get(k); if (l && l.em >= db.relogio.t - Number(p[1])) out.push({ chave: k, uid: (l.valor || {}).uid, por: (l.valor || {}).por }); }); return linhas(out);
    }

    // ---- sorelly.estado_modulo ----
    if (q.startsWith("insert into sorelly.estado_modulo (modulo, conteudo, versao, atualizado_por) values ($1, '{}'::jsonb, 0, $2) on conflict (modulo) do nothing")) {
      if (!(p[0] in db.mod) && !(con.pend && p[0] in con.pend)) { if (con.pend) con.pend[p[0]] = { conteudo: {}, versao: 0 }; else { db.mod[p[0]] = {}; db.versao[p[0]] = 0; } }
      return linhas([]);
    }
    if (q === "select versao from sorelly.estado_modulo where modulo = $1 for update") { await travar(con, p[0]); return linhas(p[0] in db.mod || (con.pend && p[0] in con.pend) ? [{ versao: versaoDe(con, p[0]) }] : []); }
    if (q === "select conteudo as parte, versao from sorelly.estado_modulo where modulo = $1 for update") { await travar(con, p[0]); const c = conteudo(con, p[0]); return linhas(c ? [{ parte: copia(c), versao: versaoDe(con, p[0]) }] : []); }
    if (q.startsWith("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($2::text[])) as parte, versao from sorelly.estado_modulo where modulo = $1 for update")) {
      await travar(con, p[0]); const c = conteudo(con, p[0]); if (!c) return linhas([]);
      const parte = {}; (p[1] || []).forEach((k) => { if (k in c) parte[k] = copia(c[k]); }); return linhas([{ parte, versao: versaoDe(con, p[0]) }]);
    }
    if (q.startsWith("update sorelly.estado_modulo set conteudo = conteudo || $2::jsonb, versao = versao + 1, atualizado_por = $3, atualizado_em = now() where modulo = $1 returning versao")) {
      const novo = { conteudo: jsonb(Object.assign({}, copia(conteudo(con, p[0]) || {}), JSON.parse(p[1]))), versao: (versaoDe(con, p[0]) || 0) + 1 };
      if (con.pend) con.pend[p[0]] = novo; else { db.mod[p[0]] = novo.conteudo; db.versao[p[0]] = novo.versao; }
      return linhas([{ versao: novo.versao }]);
    }
    if (q.startsWith("insert into sorelly.estado_modulo_log (modulo, versao, tipo, dados, por) values")) { const l = { modulo: p[0], versao: p[1], tipo: p[2], dados: JSON.parse(p[3]), por: p[4], em: db.relogio.t }; if (con.logPend) con.logPend.push(l); else db.log.push(l); return linhas([]); }
    if (q.startsWith("delete from sorelly.estado_modulo_log where")) return linhas([]);
    if (q === "select conteudo->$1 as v from sorelly.estado_modulo where modulo = 'pag'") { const c = conteudo(con, "pag") || {}; return linhas([{ v: p[0] in c ? copia(c[p[0]]) : null }]); }
    if (q === "select conteudo->'pessoascasa' as pc from sorelly.estado_modulo where modulo = 'pr'") { const c = conteudo(con, "pr"); return linhas(c ? [{ pc: copia(c.pessoasCasa || null) }] : []); }   // 29/12/2026: trava de disponível da Produção Casa (src/server/trava-saldo-fornecedor.js)
    if (q === "select versao from sorelly.estado_modulo where modulo = 'pag'") return linhas([{ versao: versaoDe(con, "pag") || 0 }]);
    let m = /^select conteudo from sorelly\.estado_modulo where modulo = '([a-z_]+)'$/.exec(q);
    if (m) { const c = conteudo(con, m[1]); return linhas(c ? [{ conteudo: copia(c) }] : []); }
    if (q === "select conteudo from sorelly.estado_modulo where modulo = $1") { const c = conteudo(con, p[0]); return linhas(c ? [{ conteudo: copia(c) }] : []); }
    if (q.startsWith("select modulo, conteudo from sorelly.estado_modulo where modulo = any($1::text[])")) return linhas((p[0] || []).filter((x) => conteudo(con, x)).map((x) => ({ modulo: x, conteudo: copia(conteudo(con, x)) })));
    const pag = () => conteudo(con, "pag") || {};
    if (q.startsWith("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and left(e.key, 3) = 'dp_' and e.value->>'pid' = any($1::text[])")) {
      const c = pag(); return linhas(Object.keys(c).filter((k) => k.slice(0, 3) === "dp_" && c[k] && (p[0] || []).includes(String(c[k].pid))).map((k) => ({ key: k, value: copia(c[k]) })));
    }
    if (q.startsWith("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and left(e.key, 3) in ('dp_', 'lf_') and (case when $1 <> ''")) {
      const c = pag(), [intId, kit] = p;
      return linhas(Object.keys(c).filter((k) => { const v = c[k]; if (!v || !["dp_", "lf_"].includes(k.slice(0, 3))) return false; return intId !== "" ? v.internoId === intId : (v.kitId === kit || v.pedidoRep === kit || v.repAcertoId === kit); }).map((k) => ({ key: k, value: copia(c[k]) })));
    }
    if (q.startsWith("select e.key as k, e.value as v from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and (e.key like 'dp\\_%' or e.key like 'lf\\_%')")) {
      const c = pag(); return linhas(Object.keys(c).filter((k) => /^(dp|lf)_/.test(k)).map((k) => ({ k, v: copia(c[k]) })));
    }
    if (q.startsWith("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'lf\\_%'")) {
      const c = pag(); return linhas(Object.keys(c).filter((k) => /^lf_/.test(k)).map((k) => ({ key: k, value: copia(c[k]) })));
    }
    if (q.startsWith("select e.key as chave from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key = any($1::text[])")) {
      const c = pag(); return linhas((p[0] || []).filter((k) => c[k] && String(c[k]._apagado) !== "true" && String(c[k].cancelado) !== "true").map((k) => ({ chave: k })));
    }

    // ---- contas do sistema (login): o servidor lê a conta do banco a cada pedido autenticado ----
    if (q.startsWith("select id, nome, email, status, perfil, setores, pessoa_id, login, abas, ocultar, grupo, cid, rep_cod, rep_extra from sorelly.conta where id = $1::uuid")) { const c = db.contas[p[0]]; return linhas(c ? [copia(c)] : []); }

    // ---- vizinhos que a gravação toca e que estes testes não exercitam: respondem vazio, nunca inventam dado ----
    if (q.includes("from sorelly.estado_item where modulo = 'rpf'")) return linhas([]);
    if (q.startsWith("insert into sorelly.anexo_modulo (id, modulo, nome, mime, url, tamanho, por) values")) { const a = { id: p[0], modulo: p[1], nome: p[2], mime: p[3], tamanho: p[5], por: p[6] }; if (con.anexPend) con.anexPend.push(a); else if (!db.anexos.has(a.id)) db.anexos.set(a.id, a); return linhas([]); }
    if (q.includes("sorelly.robo_comprovantes_") || q.includes("sorelly.comprovante_leitura")) return /^select/.test(q) ? linhas([]) : { rows: [], rowCount: 0 };

    throw new Error("consulta não prevista no banco de mentira: " + q.slice(0, 160));
  };

  db.conexao = () => { const con = { id: ++db.seqCon, pend: null, logPend: null, anexPend: null, travas: new Set() }; return con; };
  // estado para comparar "nada mudou": módulos, versões, histórico e anexos (a vez do acerto fica de fora: ela é renovada de propósito)
  db.foto = () => JSON.stringify({ mod: db.mod, versao: db.versao, log: db.log.length, anexos: [...db.anexos.keys()] });
  return db;
}

// pool de mentira no formato do pg: query() fora de transação e connect() para transação
export function poolDe(exec, novaConexao, fecharConexao) {
  return {
    query: async (sql, params) => { const con = await novaConexao(); try { return await exec(con, sql, params); } finally { if (fecharConexao) await fecharConexao(con); } },
    connect: async () => { const con = await novaConexao(); return { query: (sql, params) => exec(con, sql, params), release: () => { if (fecharConexao) fecharConexao(con); } }; },
    end: async () => {}, on: () => {},
  };
}
// instala no MESMO processo (o servidor guarda o pool em globalThis.__sorellyPool: src/server/db.js)
export function instalarPool(db) {
  delete process.env.SIMULACAO_ACERTOS; delete process.env.COMPROVANTES_IA; delete process.env.ANTHROPIC_API_KEY;   // caminho real de gravação, sem leitura paga de comprovante
  globalThis.__sorellyPool = poolDe((con, sql, params) => db.exec(con, sql, params), async () => db.conexao());
  return db;
}

// ---- DUAS INSTÂNCIAS: o banco fica no processo pai; cada processo filho é uma instância do servidor com a própria memória ----
export function servirFilho(db, filho) {
  const cons = new Map();
  filho.on("message", async (msg) => {
    if (!msg || msg.t !== "sql") return;
    let con = cons.get(msg.con); if (!con) { con = db.conexao(); cons.set(msg.con, con); }
    try { const r = await db.exec(con, msg.sql, msg.params); filho.send({ t: "sql-r", id: msg.id, r: { rows: r.rows, rowCount: r.rowCount } }); }
    catch (e) { filho.send({ t: "sql-r", id: msg.id, erro: String((e && e.message) || e) }); }
  });
}
export function instalarPoolPorIpc() {
  delete process.env.SIMULACAO_ACERTOS; delete process.env.COMPROVANTES_IA; delete process.env.ANTHROPIC_API_KEY;
  let seq = 0, seqCon = 0; const espera = new Map();
  process.on("message", (msg) => { if (!msg || msg.t !== "sql-r") return; const e = espera.get(msg.id); if (!e) return; espera.delete(msg.id); if (msg.erro) e.nao(new Error(msg.erro)); else e.ok(msg.r); });
  const exec = (con, sql, params) => new Promise((ok, nao) => { const id = ++seq; espera.set(id, { ok, nao }); process.send({ t: "sql", id, con, sql: String((sql && sql.text) || sql), params: params || [] }); });
  globalThis.__sorellyPool = poolDe(exec, async () => process.pid + ":" + (++seqCon));
}

// ---- gerador com semente (para os testes de propriedade e para os atrasos): o mesmo número de semente refaz a mesma sequência ----
export function sorteio(semente) {
  let a = (Number(semente) >>> 0) || 1;
  const prox = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { prox, int: (min, max) => min + Math.floor(prox() * (max - min + 1)), um: (lista) => lista[Math.floor(prox() * lista.length)], sim: (p) => prox() < (p === undefined ? 0.5 : p) };
}
