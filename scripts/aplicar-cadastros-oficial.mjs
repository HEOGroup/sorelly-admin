// APLICADOR OFICIAL DOS CADASTROS · rodadas 5, 6, 7 e 8 (Marcus, 17/12/2026). Grava no banco de verdade SÓ com --aplicar-oficial.
// Entrada: C:/Sorelly/lote-comprovantes/cadastro-3110.json (fora do Git). Nunca copia o arquivo inteiro: leva só os itens cuja última gravação é destas rodadas.
// Regras:
//   1. Item a item e campo a campo. O campo só entra se o oficial ainda tem o valor visto na preparação (`confere`). Mudou depois = CONFLITO: fica o oficial.
//   2. O plano é REFEITO dentro da transação, com a linha do módulo travada (gravarModulo: trava, soma a versão, registra em estado_modulo_log).
//   3. Só as coleções de COLECOES. Pagamento, pedido, dívida, saldo, baixa, comprovante e conciliação são conferidos antes e depois (assinatura do resto do módulo) e não podem mudar.
//   4. Repetir não muda nada. Saída sem CPF nem chave: só o nome do campo.
// Ensaio:    node --env-file=.env.local --import ./scripts/lib/alias-src.mjs scripts/aplicar-cadastros-oficial.mjs
// Aplicar:   ... --aplicar-oficial        Desfazer: ... --desfazer=<arquivo de backup> [--aplicar-oficial]
import fs from "node:fs";
import crypto from "node:crypto";
delete process.env.SIMULACAO_ACERTOS;
const APLICAR = process.argv.includes("--aplicar-oficial"), VOLTA = (process.argv.find((a) => a.startsWith("--desfazer=")) || "").slice(11);
const PASTA = "C:/Sorelly/lote-comprovantes/", RODADAS = /^rodada[5678]-cadastros-/;
const { consulta, pool } = await import("../src/server/db.js");
const { gravarModulo } = await import("../src/server/estado-modulo.js");
const { COLECOES, aplicarColecao } = await import("../src/server/cadastro-3110.js");
const POR = VOLTA ? "Marcus · cadastros rodadas 5 a 8 desfeitas" : "Marcus · cadastros rodadas 5 a 8 (17/12/2026)";
const canon = (v) => (v === null || typeof v !== "object" ? JSON.stringify(v === undefined ? null : v) : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}");
const igual = (a, b) => canon(a) === canon(b), nulo = (v) => (v === undefined ? null : v);
const pegar = (tipo, col, id) => (tipo === "lista" ? (Array.isArray(col) ? col : []).find((x) => x && String(x.id) === id) : (col || {})[id]);
const assina = (o) => crypto.createHash("sha256").update(canon(o)).digest("hex").slice(0, 16);
const resto = (m, c) => Object.fromEntries(Object.entries(c || {}).filter(([k]) => !COLECOES[m][k]));
const MODULOS = ["cp", "pf", "ff", "rh"];

// ── o que aplicar: { modulo: { colecao: { id: entrada } } }
let lote = {};
if (VOLTA) {   // desfazer: cada campo volta ao valor de antes, só se o oficial ainda tem o valor que este lote gravou
  JSON.parse(fs.readFileSync(VOLTA, "utf8")).itens.forEach((x) => {
    const c = ((lote[x.modulo] = lote[x.modulo] || {})[x.colecao] = (lote[x.modulo] || {})[x.colecao] || {});
    if (x.novo) { c[x.id] = { apagar: true, item: x.depois }; return; }
    c[x.id] = { set: Object.fromEntries(Object.entries(x.antes).filter(([, v]) => v !== null)), tira: Object.keys(x.antes).filter((k) => x.antes[k] === null), confere: x.depois };
  });
} else {
  const d = JSON.parse(fs.readFileSync(PASTA + "cadastro-3110.json", "utf8")), ult = {};
  d.registro.forEach((r) => { ult[r.modulo + "." + r.colecao + ":" + r.id] = r.por; });
  MODULOS.forEach((m) => Object.entries(d.colecoes[m] || {}).forEach(([col, its]) => Object.entries(its).forEach(([id, en]) => {
    const ref = m + "." + col + ":" + id; if (!RODADAS.test(ult[ref] || "")) { console.log("fora do lote: " + ref); return; }
    ((lote[m] = lote[m] || {})[col] = lote[m][col] || {})[id] = en;
  })));
}

function plano(modulo, conteudo) {
  const out = { cols: {}, aplicados: [], jaTinha: [], conflitos: [], itens: [] };
  Object.entries(lote[modulo] || {}).forEach(([col, ent]) => {
    const tipo = COLECOES[modulo][col], of = conteudo[col], vale = {};
    Object.entries(ent).forEach(([id, en]) => {
      const a = pegar(tipo, of, id), ref = modulo + "." + col + ":" + id, base = { modulo, colecao: col, id };
      if (en.apagar) { if (a === undefined) out.jaTinha.push(ref); else if (igual(a, en.item)) { vale[id] = en; out.aplicados.push(ref + " (sai)"); } else out.conflitos.push(ref + " · mudou depois da gravação"); return; }
      if (en.novo) {
        const par = col === "destinos" ? (of || []).find((x) => x.nome === en.item.nome && x.ativo !== false) : null;
        if (a !== undefined) { if (igual(a, en.item)) out.jaTinha.push(ref); else out.conflitos.push(ref + " · já existe no oficial, diferente"); }
        else if (par) out.conflitos.push(ref + " · o oficial já tem destino ativo com este nome (" + par.id + ")");
        else { vale[id] = en; out.aplicados.push(ref + " (novo)"); out.itens.push({ ...base, novo: true, depois: en.item }); }
        return;
      }
      if (a === undefined) { out.conflitos.push(ref + " · não existe mais no oficial"); return; }
      const alvo = (c) => ((en.tira || []).includes(c) ? null : nulo((en.set || {})[c])), campos = Object.keys(en.confere || {});
      const ja = campos.filter((c) => igual(nulo(a[c]), alvo(c))), conf = campos.filter((c) => !ja.includes(c) && !igual(nulo(a[c]), en.confere[c])), vai = campos.filter((c) => !ja.includes(c) && !conf.includes(c));
      if (conf.length) out.conflitos.push(ref + " · mudou no oficial: " + conf.join(", "));
      if (!vai.length) { if (!conf.length) out.jaTinha.push(ref); return; }
      vale[id] = en; out.aplicados.push(ref + " [" + vai.join(", ") + "]");
      out.itens.push({ ...base, antes: Object.fromEntries(vai.map((c) => [c, nulo(a[c])])), depois: Object.fromEntries(vai.map((c) => [c, alvo(c)])) });
    });
    const sai = Object.keys(vale).filter((id) => vale[id].apagar), entra = Object.fromEntries(Object.entries(vale).filter(([, en]) => !en.apagar));
    let nv = aplicarColecao(tipo, of, entra);
    if (sai.length) nv = tipo === "lista" ? nv.filter((x) => !sai.includes(String(x.id))) : Object.fromEntries(Object.entries(nv).filter(([id]) => !sai.includes(id)));
    if (Object.keys(vale).length && !igual(of, nv)) out.cols[col] = nv;
  });
  return out;
}
const ler = async () => { const r = await consulta("select modulo, conteudo, versao from sorelly.estado_modulo where modulo = any($1::text[])", [MODULOS]); return Object.fromEntries(r.rows.map((x) => [x.modulo, x])); };

const atual = await ler(), resumo = {};
console.log((APLICAR ? "APLICAR NO OFICIAL" : "ENSAIO (nada gravado)") + (VOLTA ? " · DESFAZER" : "") + " · versões: " + MODULOS.map((m) => m + " v" + atual[m].versao).join(" · "));
MODULOS.forEach((m) => { const p = (resumo[m] = plano(m, atual[m].conteudo)); console.log("== " + m + ": a aplicar " + p.aplicados.length + " · já no oficial " + p.jaTinha.length + " · conflitos " + p.conflitos.length); p.aplicados.forEach((a) => console.log("   + " + a)); p.conflitos.forEach((c) => console.log("   CONFLITO " + c)); });
const total = MODULOS.reduce((t, m) => t + resumo[m].aplicados.length, 0); console.log("total a aplicar: " + total);
if (APLICAR && total) {
  const em = new Date().toISOString(), arq = PASTA + "backup-cadastros-oficial-" + (VOLTA ? "volta" : "rodadas5a8") + "-" + em.replace(/[:.]/g, "-") + ".json";
  const copia = { em, por: POR, versoes: Object.fromEntries(MODULOS.map((m) => [m, atual[m].versao])), colecoes: Object.fromEntries(MODULOS.map((m) => [m, Object.fromEntries(Object.keys(lote[m] || {}).map((c) => [c, atual[m].conteudo[c]]))])), itens: MODULOS.flatMap((m) => resumo[m].itens) };
  fs.writeFileSync(arq, JSON.stringify(copia)); console.log("backup: " + arq);
  const feitos = [];
  for (const m of MODULOS) {
    if (!resumo[m].aplicados.length) continue;
    let p = null, antesResto = "";
    const v = await gravarModulo(m, {}, "chaves", POR, (g) => { p = plano(m, g || {}); antesResto = assina(resto(m, g)); return Object.keys(p.cols).length ? { ...g, ...p.cols } : g; });
    feitos.push(...p.itens); fs.writeFileSync(arq, JSON.stringify({ ...copia, itens: feitos }));
    const r = await consulta("select conteudo, versao from sorelly.estado_modulo where modulo = $1", [m]), depois = plano(m, r.rows[0].conteudo), mesma = r.rows[0].versao === v;
    console.log("gravado " + m + ": " + p.aplicados.length + " item(ns) · v" + atual[m].versao + " → v" + (typeof v === "object" ? JSON.stringify(v) : v) + " · falta aplicar: " + depois.aplicados.length + " · resto do módulo " + (assina(resto(m, r.rows[0].conteudo)) === antesResto ? "IGUAL" : mesma ? "DIFERENTE: CONFERIR" : "mudou por outra gravação posterior (v" + r.rows[0].versao + ")"));
  }
}
await pool().end();
