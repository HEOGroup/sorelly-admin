// Validação ISOLADA da base dos documentos (05/12/2026). Roda a migração, a carga de 2026 e as rodadas de sincronização dentro de UMA transação do Postgres
// que termina SEMPRE em ROLLBACK: nada fica no banco (nem as tabelas novas). A DevMaster só é lida (GET). Nenhum dado financeiro ou fiscal é alterado.
// Uso: node --import ./scripts/lib/alias-src.mjs --env-file=.env.local scripts/validar-documentos.mjs [limiteItens=700] [desde=2026-01-01]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const limiteItens = Number(process.argv[2]) || 700, desde = process.argv[3] || "2026-01-01";
process.env.SIMULACAO_ACERTOS = "0";   // o banco real nunca recebe COMMIT daqui: a conexão abaixo é única e termina em ROLLBACK
const cli = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: true } });
await cli.connect();
const q = cli.query.bind(cli);
let nivel = 0;
const texto = (a) => (typeof a === "string" ? a : a && a.text) || "";
const consultaIsolada = async (a, ...r) => {   // begin/commit/rollback do código viram savepoints dentro da transação única
  const t = texto(a);
  if (/^\s*begin\s*;?\s*$/i.test(t)) { nivel++; return q("savepoint sp" + nivel); }
  if (/^\s*commit\s*;?\s*$/i.test(t)) { const x = await q("release savepoint sp" + nivel); nivel--; return x; }
  if (/^\s*rollback\s*;?\s*$/i.test(t)) { if (nivel > 0) { const x = await q("rollback to savepoint sp" + nivel); await q("release savepoint sp" + nivel); nivel--; return x; } return { rows: [] }; }
  return q(a, ...r);
};
globalThis.__sorellyPool = { query: consultaIsolada, connect: async () => ({ query: consultaIsolada, release() {} }), end() {}, on() {} };

const saida = [];
const log = (titulo, obj) => { const l = "## " + titulo + "\n" + JSON.stringify(obj, null, 1); saida.push(l); console.log(l); };
const conta = () => globalThis.__sorellyContaDm || 0;
async function medir(fn) { const c0 = conta(), t0 = Date.now(); const r = await fn(); return { r, ms: Date.now() - t0, consultasDevMaster: conta() - c0 }; }

const base = await import("@/server/documentos-base");
const vf = await import("@/server/vendas-faturamento");
const limpaCache = () => { globalThis.__sorellyVendasFat = {}; };
let abortou = null;
try {
  await q("begin");
  await q(fs.readFileSync(path.join(raiz, "banco/migracoes/2026-12-05-documentos-base.sql"), "utf8"));
  const antesPronta = await base.baseDeDocumentos(true);
  log("0. antes da carga: cópia pronta?", antesPronta);

  // ── ANTES: leitura ao vivo da DevMaster (como era) ──
  limpaCache();
  const vivoAno = await medir(() => vf.listaNotas("2026"));
  const vivoMes = (limpaCache(), await medir(() => vf.listaNotas("2026-12")));
  const vivoVendas = (limpaCache(), await medir(() => vf.listaVendas("2026-12")));
  const vivoVendasAno = (limpaCache(), await medir(() => vf.listaVendas("2026")));
  const vivoOp = (limpaCache(), await medir(() => vf.detalheOperacao("068615")));
  log("1. ANTES (ao vivo, sem cópia)", { notasAno: { ms: vivoAno.ms, dm: vivoAno.consultasDevMaster, docs: vivoAno.r.total, fonte: vivoAno.r.fonte }, notasDezembro: { ms: vivoMes.ms, dm: vivoMes.consultasDevMaster, docs: vivoMes.r.total },
    vendasDezembro: { ms: vivoVendas.ms, dm: vivoVendas.consultasDevMaster, linhas: vivoVendas.r.total }, vendasAno: { ms: vivoVendasAno.ms, dm: vivoVendasAno.consultasDevMaster, linhas: vivoVendasAno.r.total }, operacao068615: { ms: vivoOp.ms, dm: vivoOp.consultasDevMaster, docs: vivoOp.r.docs.length } });

  // ── CARGA de 2026 (documentos e vendas completos; itens limitados nesta validação) ──
  const carga = await medir(() => base.sincronizarDocumentos({ completa: false, orcamentoMs: 25 * 60000, desde, limiteItens }));
  log("2. CARGA de 2026 (rodada 1)", carga.r);
  const sit = await base.situacaoDocumentos();
  log("2b. situação da cópia", sit);
  const prontaDepois = await base.baseDeDocumentos(true);
  log("2c. cópia pronta?", prontaDepois);

  // ── conferência: a cópia entrega o mesmo que a DevMaster ao vivo ──
  limpaCache();
  const baseAno = await medir(() => vf.listaNotas("2026"));
  const idsVivo = new Set(vivoAno.r.itens.map((d) => d.id)), idsBase = new Set(baseAno.r.itens.map((d) => d.id));
  const soma = (l) => Math.round(l.reduce((a, d) => a + d.valor, 0) * 100) / 100;
  const porStatus = (l) => l.reduce((o, d) => { o[d.situacaoCod] = (o[d.situacaoCod] || 0) + 1; return o; }, {});
  log("3. CONFERÊNCIA ano 2026: ao vivo x cópia", { vivo: { docs: vivoAno.r.total, soma: soma(vivoAno.r.itens), status: porStatus(vivoAno.r.itens) }, copia: { docs: baseAno.r.total, soma: soma(baseAno.r.itens), status: porStatus(baseAno.r.itens), fonte: baseAno.r.fonte, ms: baseAno.ms, consultasDevMaster: baseAno.consultasDevMaster },
    soNoVivo: [...idsVivo].filter((i) => !idsBase.has(i)).slice(0, 10), soNaCopia: [...idsBase].filter((i) => !idsVivo.has(i)).slice(0, 10),
    vinculados: baseAno.r.itens.filter((d) => d.vinculo === "Identificado").length, naoVinculados: baseAno.r.itens.filter((d) => d.vinculo !== "Identificado").length, vinculadosAoVivo: vivoAno.r.itens.filter((d) => d.vinculo === "Identificado").length, naoVinculadosAoVivo: vivoAno.r.itens.filter((d) => d.vinculo !== "Identificado").length });
  const vendasBase = (limpaCache(), await medir(() => vf.listaVendas("2026")));
  const vv = new Set(vivoVendasAno.r.itens.filter((l) => l.dmValores).map((l) => l.venda)), vb = new Set(vendasBase.r.itens.filter((l) => l.dmValores).map((l) => l.venda));
  const vendidoSoma = (l) => Math.round(l.filter((x) => x.dmValores).reduce((a, x) => a + x.vendido, 0) * 100) / 100;
  log("3a. CONFERÊNCIA vendas 2026: ao vivo x cópia", { vivo: { linhas: vivoVendasAno.r.total, vendasDm: vv.size, vendido: vendidoSoma(vivoVendasAno.r.itens), ms: vivoVendasAno.ms, dm: vivoVendasAno.consultasDevMaster }, copia: { linhas: vendasBase.r.total, vendasDm: vb.size, vendido: vendidoSoma(vendasBase.r.itens), ms: vendasBase.ms, dm: vendasBase.consultasDevMaster, fonte: vendasBase.r.fonte }, soNoVivo: [...vv].filter((x) => !vb.has(x)).slice(0, 10), soNaCopia: [...vb].filter((x) => !vv.has(x)).slice(0, 10), situacaoVivo: vivoVendasAno.r.itens.reduce((o, l) => { o[l.situacao] = (o[l.situacao] || 0) + 1; return o; }, {}), situacaoCopia: vendasBase.r.itens.reduce((o, l) => { o[l.situacao] = (o[l.situacao] || 0) + 1; return o; }, {}) });
  const meses = {};
  baseAno.r.itens.forEach((d) => { const m = d.emissao.slice(0, 7); meses[m] = meses[m] || { docs: 0, valor: 0, canceladas: 0 }; meses[m].docs++; meses[m].valor = Math.round((meses[m].valor + d.valor) * 100) / 100; if (d.situacaoCod === "C") meses[m].canceladas++; });
  log("3b. documentos por mês (cópia)", meses);

  // ── DEPOIS: leituras comuns da interface, com a contagem de consultas à DevMaster ──
  const leituras = {};
  for (const [nome, fn] of [["notasDezembro", () => vf.listaNotas("2026-12")], ["notasNovembro", () => vf.listaNotas("2026-11")], ["vendasDezembro", () => vf.listaVendas("2026-12")], ["vendasAno", () => vf.listaVendas("2026")],
    ["operacao068615", () => vf.detalheOperacao("068615")], ["detalheVenda068615", () => vf.detalheVenda("068615")]]) {
    limpaCache(); const m = await medir(fn); leituras[nome] = { ms: m.ms, consultasDevMaster: m.consultasDevMaster };
  }
  const op = (limpaCache(), await vf.detalheOperacao("068615"));
  leituras.operacao068615.docs = op.docs.map((d) => ({ doc: d.documento, filial: d.filial, valor: d.valor, situacao: d.situacao, itens: d.itens ? d.itens.length : null }));
  log("4. DEPOIS (cópia): leituras da interface", leituras);

  // ── sincronização repetida: não duplica ──
  const r2 = await medir(() => base.sincronizarDocumentos({ completa: false, orcamentoMs: 10 * 60000, desde, limiteItens: 0 }));
  const dup = (await q("select count(*) as total, count(distinct (filial, serie, numero)) as distintos from sorelly.dm_doc")).rows[0];
  const dupV = (await q("select count(*) as total, count(distinct codigo) as distintos from sorelly.dm_venda")).rows[0];
  log("5. SINCRONIZAÇÃO REPETIDA (rodada comum, sem itens)", { ms: r2.ms, consultasDevMaster: r2.consultasDevMaster, docsNovos: r2.r.docsNovos, docsMudaram: r2.r.docsMudaram, vendasNovas: r2.r.vendasNovas, vendasMudaram: r2.r.vendasMudaram, duplicados: Number(dup.total) - Number(dup.distintos) + Number(dupV.total) - Number(dupV.distintos), erro: r2.r.erro || null });

  // ── cancelamento posterior reconhecido: volta uma nota cancelada para "autorizada" na cópia e roda a rodada comum com a última rodada boa antes da data do cancelamento ──
  const canc = (await q("select filial, serie, numero, nfedtcanc, emissao from sorelly.dm_doc where nfeautorizada = 'C' and emissao >= '2026-10-01' order by emissao desc limit 3")).rows;
  if (canc.length) {
    const c = canc[canc.length - 1];
    await q("update sorelly.dm_doc set nfeautorizada = 'S', nfedtcanc = '', nfejustcanc = '', assinatura = 'adulterada' where filial = $1 and serie = $2 and numero = $3", [c.filial, c.serie, c.numero]);
    await q("update sorelly.dm_sync set em = $1::timestamptz where chave = 'docs_ultima_ok'", [c.nfedtcanc.slice(0, 10) + "T12:00:00-03:00"]);
    const r3 = await medir(() => base.sincronizarDocumentos({ completa: false, orcamentoMs: 10 * 60000, desde, limiteItens: 0 }));
    const dep = (await q("select nfeautorizada, nfedtcanc from sorelly.dm_doc where filial = $1 and serie = $2 and numero = $3", [c.filial, c.serie, c.numero])).rows[0];
    log("6. CANCELAMENTO POSTERIOR reconhecido (nota " + c.serie + " " + c.numero + ", filial " + c.filial + ", emitida em " + c.emissao.slice(0, 10) + ", cancelada em " + c.nfedtcanc.slice(0, 10) + ")", { statusDepois: dep.nfeautorizada, canceladaEm: dep.nfedtcanc, docsMudaram: r3.r.docsMudaram, ms: r3.ms, consultasDevMaster: r3.consultasDevMaster, erro: r3.r.erro || null });
  } else log("6. CANCELAMENTO POSTERIOR", { aviso: "nenhuma nota cancelada de outubro em diante para testar" });

  // ── documento que sumiu da DevMaster: a conferência completa marca como removido ──
  await q("insert into sorelly.dm_doc (filial, serie, numero, emissao, assinatura) values ('01', 'ZZZ', '999999999', '2026-03-01T00:00:00', 'teste')");
  const r4 = await medir(() => base.sincronizarDocumentos({ completa: true, orcamentoMs: 25 * 60000, desde, limiteItens: 0 }));
  const rem = (await q("select removido_em is not null as removido from sorelly.dm_doc where serie = 'ZZZ'")).rows[0];
  log("7. CONFERÊNCIA COMPLETA (madrugada)", { ms: r4.ms, consultasDevMaster: r4.consultasDevMaster, docsNovos: r4.r.docsNovos, docsMudaram: r4.r.docsMudaram, docsRemovidos: r4.r.docsRemovidos, vendasMudaram: r4.r.vendasMudaram, vendasRemovidas: r4.r.vendasRemovidas, documentoFalsoMarcadoRemovido: rem && rem.removido, erro: r4.r.erro || null });

  // ── duas rodadas ao mesmo tempo: a segunda desiste ──
  const [a, b] = await Promise.all([base.sincronizarDocumentos({ orcamentoMs: 120000, desde, limiteItens: 0 }), base.sincronizarDocumentos({ orcamentoMs: 120000, desde, limiteItens: 0 })]);
  log("8. DUAS RODADAS AO MESMO TEMPO", { primeira: a.pulou || "rodou", segunda: b.pulou || "rodou" });

  // ── DevMaster fora do ar: a tela segue com a cópia ──
  const urlAntes = process.env.DEVMASTER_API_URL_V2;
  process.env.DEVMASTER_API_URL_V2 = "http://127.0.0.1:9";
  limpaCache();
  let foraDoAr;
  try { const m = await medir(() => vf.listaNotas("2026-12")); foraDoAr = { ok: true, docs: m.r.total, fonte: m.r.fonte, ms: m.ms }; } catch (e) { foraDoAr = { ok: false, erro: e.message }; }
  const sy = await base.sincronizarDocumentos({ orcamentoMs: 60000, desde, limiteItens: 0 });
  process.env.DEVMASTER_API_URL_V2 = urlAntes;
  log("9. DEVMASTER FORA DO AR", { leituraDaTela: foraDoAr, rodadaDeSincronizacao: { erro: sy.erro || null, docsNovos: sy.docsNovos } });
  const dadosDepois = await base.situacaoDocumentos();
  log("9b. dados preservados depois da falha", { documentos: dadosDepois.documentos, vendas: dadosDepois.vendas, ultimaOk: dadosDepois.ultimaOk && dadosDepois.ultimaOk.em });
} catch (e) {
  abortou = e;
  console.error("ERRO NA VALIDAÇÃO:", e && e.stack || e);
} finally {
  await q("rollback").catch(() => {});
  const vestigio = await new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: true } });
  await cli.end().catch(() => {});
  await vestigio.connect();
  const t = await vestigio.query("select to_regclass('sorelly.dm_doc') as doc, to_regclass('sorelly.dm_venda') as venda");
  await vestigio.end();
  const fim = "## FIM: ROLLBACK feito. Tabelas novas no banco real? doc=" + t.rows[0].doc + " venda=" + t.rows[0].venda + (abortou ? " | ABORTOU: " + abortou.message : "");
  saida.push(fim); console.log(fim);
  fs.writeFileSync(process.env.SAIDA_VALIDACAO || "validacao-documentos.txt", saida.join("\n\n"));   // SAIDA_VALIDACAO = onde gravar o relatório
}
