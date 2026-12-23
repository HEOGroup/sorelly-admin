// BANCO DE TESTE EM ARQUIVO (23/12/2026): troca o banco em memória do arnês por um arquivo SQLite (node:sqlite) para o estado dos módulos e o histórico.
// Serve à prova com DOIS PROCESSOS independentes gravando no mesmo arquivo (scripts/testar-listas-seguras-integracao.mjs). Não é Postgres: a trava é a do arquivo (BEGIN IMMEDIATE), que ordena as
// gravações como o "for update" da linha do módulo. O resto (contas, listagens) continua no banco em memória do arnês.
import { DatabaseSync } from "node:sqlite";
export function abrirArquivo(arquivo) {
  const d = new DatabaseSync(arquivo); d.exec("pragma journal_mode=wal; pragma busy_timeout=15000;");
  d.exec("create table if not exists estado_modulo (modulo text primary key, conteudo text not null, versao integer not null, atualizado_em text, atualizado_por text); create table if not exists estado_modulo_log (id integer primary key, modulo text, versao integer, tipo text, dados text, por text, em text)");
  return d;
}
export function ligarNoArquivo(arquivo) {
  const memoria = globalThis.__sorellyPool, J = JSON.parse, agora = () => new Date().toISOString();
  const consultaDe = (d, resto) => async (t, p) => {
    const s = String(typeof t === "string" ? t : t.text).replace(/\s+/g, " ").trim(); p = p || [];
    if (/^begin/i.test(s)) { d.exec("begin immediate"); return { rows: [] }; }
    if (/^commit/i.test(s)) { d.exec("commit"); return { rows: [] }; }
    if (/^rollback$/i.test(s)) { try { d.exec("rollback"); } catch { /* sem transação */ } return { rows: [] }; }
    if (/^(create|delete|savepoint|release|rollback to)/i.test(s)) return { rows: [] };
    if (!/sorelly\.estado_modulo/.test(s) || /estado_modulo_copia/.test(s)) return resto(t, p);
    const lit = (s.match(/modulo = '(\w+)'/) || [])[1], linha = (m) => d.prepare("select * from estado_modulo where modulo = ?").get(m), so = (o, ks) => Object.fromEntries((ks || []).filter((k) => k in o).map((k) => [k, o[k]]));
    if (/^insert into sorelly\.estado_modulo_log/i.test(s)) { d.prepare("insert into estado_modulo_log (modulo, versao, tipo, dados, por, em) values (?,?,?,?,?,?)").run(p[0], p[1], p[2], p[3], String(p[4]), agora()); return { rows: [] }; }
    if (/^select 1 from sorelly\.estado_modulo_log/i.test(s)) return { rows: [] };
    if (/jsonb_exists\(dados, 'excluidos'\)/.test(s)) return { rows: d.prepare("select json_extract(dados, '$.excluidos') as x from estado_modulo_log where modulo = ? and json_extract(dados, '$.excluidos') is not null").all(p[0]).map((l) => ({ x: J(l.x) })) };
    if (/from sorelly\.estado_modulo_log/.test(s)) { const ls = d.prepare("select versao, dados from estado_modulo_log where modulo = ? and versao > ? and versao <= ?").all(p[0], p[1], p[2]), ks = new Set(); ls.forEach((l) => Object.keys(J(l.dados)).forEach((k) => ks.add(k))); return { rows: [{ n: new Set(ls.map((l) => l.versao)).size, chaves: [...ks] }] }; }
    if (/^insert into sorelly\.estado_modulo \(/i.test(s)) { d.prepare("insert or ignore into estado_modulo (modulo, conteudo, versao, atualizado_em) values (?, '{}', 0, ?)").run(p[0], agora()); return { rows: [] }; }
    if (/^update sorelly\.estado_modulo set conteudo/i.test(s)) { const l = linha(p[0]); d.prepare("update estado_modulo set conteudo = ?, versao = versao + 1, atualizado_em = ?, atualizado_por = ? where modulo = ?").run(JSON.stringify(Object.assign(J(l.conteudo), J(p[1]))), agora(), String(p[2]), p[0]); return { rows: [{ versao: l.versao + 1 }] }; }
    if (/select modulo, versao, atualizado_em/.test(s)) return { rows: p[0].map(linha).filter(Boolean).map((l) => ({ modulo: l.modulo, versao: l.versao, atualizado_em: l.atualizado_em })) };
    if (/select modulo, conteudo/.test(s)) return { rows: p[0].map(linha).filter(Boolean).map((l) => ({ modulo: l.modulo, conteudo: J(l.conteudo), versao: l.versao })) };
    const m = lit || (typeof p[0] === "string" ? p[0] : ""), l = linha(m);
    if (/e\.key = any\(\$2/.test(s)) return { rows: l ? [{ parte: so(J(l.conteudo), p[1]), versao: l.versao }] : [] };
    if (/select conteudo as parte, versao/.test(s)) return { rows: l ? [{ parte: J(l.conteudo), versao: l.versao }] : [] };
    if (/select conteudo, versao, atualizado_em/.test(s)) return { rows: l ? [{ conteudo: J(l.conteudo), versao: l.versao, atualizado_em: l.atualizado_em }] : [] };
    if (/^select versao from/i.test(s)) return { rows: l ? [{ versao: l.versao }] : [] };
    if (/^select 1 from/i.test(s)) return { rows: l ? [{ x: 1 }] : [], rowCount: l ? 1 : 0 };
    return resto(t, p);
  };
  const solta = abrirArquivo(arquivo);
  globalThis.__sorellyPool = { query: consultaDe(solta, memoria.query), connect: async () => { const d = abrirArquivo(arquivo), c = await memoria.connect(); return { query: consultaDe(d, c.query), release() { try { d.close(); } catch { /* fechado */ } c.release(); } }; }, on() {}, end() {} };
  return solta;
}
