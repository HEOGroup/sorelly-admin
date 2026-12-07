// VALIDAÇÃO COMPLETA E ISOLADA da cópia dos documentos e vendas (06/12/2026), num Postgres LOCAL em memória (PGlite): o banco real (Neon) nunca é aberto.
// A DevMaster é só LEIDA (GET). Roda a migração, a carga inteira de 2026 com todos os itens, a ativação, a rodada comum, a conferência da madrugada e os cenários de falha.
// Pré-requisito: PGlite instalado FORA do projeto, ex.: mkdir C:\temp\pglite && cd C:\temp\pglite && npm init -y && npm i @electric-sql/pglite
// Uso: PGLITE_DIR=C:/temp/pglite SAIDA_VALIDACAO=saida.txt node --import ./scripts/lib/alias-src.mjs --env-file=.env.local scripts/validar-documentos-local.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { PGlite } = createRequire(path.join(process.env.PGLITE_DIR || ".", "x.js"))("@electric-sql/pglite");
process.env.SIMULACAO_ACERTOS = "0";   // o "banco" aqui é local e descartável
const db = new PGlite();
const texto = (a) => (typeof a === "string" ? a : a && a.text) || "";
const consultaLocal = async (a, p) => {
  const t = texto(a), r = await db.query(t, (typeof a === "object" && a.values) || p || []);
  return { rows: r.rows, rowCount: /^\s*select/i.test(t) ? r.rows.length : (r.affectedRows != null ? r.affectedRows : r.rows.length) };
};
globalThis.__sorellyPool = { query: consultaLocal, connect: async () => ({ query: consultaLocal, release() {} }), end() {}, on() {} };

const saida = [];
const log = (titulo, obj) => { const l = "## " + titulo + "\n" + JSON.stringify(obj, null, 1); saida.push(l); console.log(l); fs.writeFileSync(process.env.SAIDA_VALIDACAO || "validacao-local.txt", saida.join("\n") + "\n"); };
const conta = () => globalThis.__sorellyContaDm || 0;
async function medir(fn) { const c0 = conta(), t0 = Date.now(); const r = await fn(); return { r, ms: Date.now() - t0, consultasDevMaster: conta() - c0 }; }
const enxuto = (r) => ({ ms: r.ms, erro: r.erro || null, pulou: r.pulou || null, docsNovos: r.docsNovos, docsMudaram: r.docsMudaram, docsRemovidos: r.docsRemovidos, vendasNovas: r.vendasNovas, vendasMudaram: r.vendasMudaram, vendasRemovidas: r.vendasRemovidas,
  itensDocLinhas: r.itensDocLinhas, itensVendaLinhas: r.itensVendaLinhas, itensAlterados: r.itensAlterados, docsVerificados: r.docsVerificados, vendasVerificadas: r.vendasVerificadas, lotesFalhos: r.lotesFalhos, remocao: r.remocao, conferidoDesde: r.conferidoDesde, consultasDevMaster: r.consultasDevMaster });

await db.exec("create schema sorelly");
await db.exec("create table sorelly.dm_cliente (codigo text primary key, nome text, celular text, cidade text, uf text, situacao text, atualizado_em timestamptz not null default now())");
await db.exec("create table sorelly.dm_cond (codigo text primary key, dtfechamento text)");
await db.exec("create table sorelly.estado_modulo (modulo text primary key, conteudo jsonb)");
const sorte = (x) => Math.abs(Math.sin(x * 9301 + 49297)) % 1;

const base = await import("@/server/documentos-base");
const vf = await import("@/server/vendas-faturamento");
const dm2 = await import("@/server/devmaster2");
const sync = (o) => base.sincronizarDocumentos(Object.assign({}, o, process.env.DESDE_TESTE ? { desde: process.env.DESDE_TESTE } : {}));   // DESDE_TESTE=2026-12-01 = ensaio rápido
const limpaCache = () => { delete globalThis.__sorellyVendasFat; };
let abortou = null;
try {
  // P0. nada de migração: o agendador e a carga manual não podem consultar a DevMaster
  const p0 = await medir(() => sync({ agendador: true }));
  const p0b = await medir(() => sync({ agendador: false }));
  log("0. ANTES DA MIGRAÇÃO (nenhuma tabela)", { agendador: p0.r, cargaManual: p0b.r, consultasDevMaster: p0.consultasDevMaster + p0b.consultasDevMaster, leituraDaTela: await base.baseDeDocumentos(true) });

  // P1. migração (duas vezes: idempotência) e agendador ainda desligado
  const sql = fs.readFileSync(path.join(raiz, "banco/migracoes/2026-12-05-documentos-base.sql"), "utf8");
  await db.exec(sql); await db.exec(sql);
  const tabelas = (await consultaLocal("select table_name from information_schema.tables where table_schema = 'sorelly' and table_name like 'dm\\_%' order by 1")).rows.map((x) => x.table_name);
  const p1 = await medir(() => sync({ agendador: true }));
  log("1. MIGRAÇÃO aplicada duas vezes sem erro; agendador sem ativação", { tabelas, agendador: p1.r, consultasDevMaster: p1.consultasDevMaster });

  // P2. carga inicial completa por rodadas (retomável)
  const rodadas = [];
  let semProgresso = 0, ultimoPend = Infinity;
  for (let i = 1; i <= 60; i++) {
    const m = await medir(() => sync({ completa: false, agendador: false, orcamentoMs: 240000 }));
    const st = await base.situacaoDocumentos();
    const linha = Object.assign({ rodada: i }, enxuto(m.r), { documentos: st.documentos, docsSemItens: st.documentosSemItens, vendas: st.vendas, vendasSemItens: st.vendasSemItens, itensDocumentos: st.itensDocumentos, itensVendas: st.itensVendas });
    rodadas.push(linha); console.log("rodada", JSON.stringify(linha));
    if (i === 1) { let falhou = null; try { await base.ativarDocumentos(true, "teste"); } catch (e) { falhou = e.message; } log("2a. ATIVAR com a carga incompleta é recusado", { recusou: falhou }); }
    const pend = st.documentosSemItens + st.vendasSemItens;
    if (!m.r.erro && !m.r.pulou && pend === 0) break;
    semProgresso = pend >= ultimoPend ? semProgresso + 1 : 0; ultimoPend = pend;
    if (semProgresso >= 3) { log("2. CARGA SEM PROGRESSO", linha); break; }
  }
  const totR = rodadas.reduce((a, r) => ({ ms: a.ms + r.ms, consultas: a.consultas + r.consultasDevMaster, itensDoc: a.itensDoc + r.itensDocLinhas, itensVenda: a.itensVenda + r.itensVendaLinhas, falhos: a.falhos + r.lotesFalhos }), { ms: 0, consultas: 0, itensDoc: 0, itensVenda: 0, falhos: 0 });
  log("2. CARGA INICIAL COMPLETA de 2026 (rodadas retomáveis)", { rodadas: rodadas.length, total: totR, ultima: rodadas[rodadas.length - 1], situacao: await base.situacaoDocumentos() });

  // P3. ativação
  const at = await base.ativarDocumentos(true, "teste");
  const pronta = await base.baseDeDocumentos(true);
  log("3. ATIVAÇÃO", { at, pronta });

  // P4. integridade: cabeçalhos ao vivo x cópia e amostra de itens
  const vivoDocs = [];
  for (const f of ["01", "02", "03", "04", "05"]) (await dm2.todasAsPaginas("dmabl", { filial: f, filtro: { abl_emissao: { gte: "2026-01-01T00:00:00" } }, campos: ["abl_numero", "abl_serie", "abl_valortotal", "abl_nfeautorizada"] }, 600)).forEach((x) => vivoDocs.push(x));
  const copiaDocs = (await consultaLocal("select count(*) as n, coalesce(sum(valortotal), 0) as soma from sorelly.dm_doc where removido_em is null")).rows[0];
  const somaVivo = Math.round(vivoDocs.reduce((a, x) => a + (Number(x.abl_valortotal) || 0), 0) * 100) / 100;
  const amostraDocs = (await consultaLocal("select filial, serie, numero from sorelly.dm_doc where removido_em is null order by md5(filial || serie || numero) limit 240")).rows;
  let docsDiferentes = 0, docsConferidos = 0;
  for (let i = 0; i < amostraDocs.length; i += 40) {
    const lote = amostraDocs.slice(i, i + 40), g = new Map();
    lote.forEach((d) => { const k = d.filial + "|" + d.serie; if (!g.has(k)) g.set(k, []); g.get(k).push(d.numero); });
    for (const [k, nums] of g) {
      const [filial, serie] = k.split("|");
      const vivo = await dm2.todasAsPaginas("dmabm", { filial, filtro: { abm_serie: serie, abm_numero: { in: nums } }, campos: ["abm_numero", "abm_item", "abm_produto", "abm_quantidade", "abm_valortotal"] }, 60);
      const copia = (await consultaLocal("select numero, item, produto, quantidade, valortotal from sorelly.dm_doc_item where filial = $1 and serie = $2 and numero = any($3::text[])", [filial, serie, nums])).rows;
      const chv = (n, i, p, q, v) => [n, i, p, Number(q), Number(v)].join("|");
      const a = vivo.map((x) => chv(String(x.abm_numero).trim(), String(x.abm_item).trim(), String(x.abm_produto).trim(), x.abm_quantidade, x.abm_valortotal)).sort(), b = copia.map((x) => chv(x.numero, x.item, x.produto, x.quantidade, x.valortotal)).sort();
      docsConferidos += nums.length; if (JSON.stringify(a) !== JSON.stringify(b)) docsDiferentes += nums.length;
    }
  }
  const vend = (await consultaLocal("select count(*) as n, coalesce(sum(valormerc), 0) as soma from sorelly.dm_venda where removido_em is null and emissao >= '2026-01-01'")).rows[0];
  const vendasVivo = await dm2.todasAsPaginas("dmach", { filtro: { ach_emissao: { gte: "2026-01-01T00:00:00" } }, campos: ["ach_codigo", "ach_valormerc"] }, 600);
  const st4 = await base.situacaoDocumentos();
  log("4. INTEGRIDADE ao vivo x cópia", { documentos: { vivo: vivoDocs.length, copia: Number(copiaDocs.n), somaVivo, somaCopia: Math.round(Number(copiaDocs.soma) * 100) / 100 }, vendas: { vivo: vendasVivo.length, copia: Number(vend.n), somaVivo: Math.round(vendasVivo.reduce((a, x) => a + (Number(x.ach_valormerc) || 0), 0) * 100) / 100, somaCopia: Math.round(Number(vend.soma) * 100) / 100 },
    amostraItensDocumentos: { conferidos: docsConferidos, diferentes: docsDiferentes }, ligados: st4.comVenda, semVinculo: st4.semVenda, itensDocumentos: st4.itensDocumentos, itensVendas: st4.itensVendas, semItens: st4.documentosSemItens + st4.vendasSemItens });

  // P5. interface: nenhuma consulta à DevMaster
  const ui = {};
  for (const [nome, fn] of [["notasDezembro", () => vf.listaNotas("2026-12")], ["notasAno", () => vf.listaNotas("2026")], ["vendasDezembro", () => vf.listaVendas("2026-12")], ["vendasAno", () => vf.listaVendas("2026")], ["operacao068615", () => vf.detalheOperacao("068615")], ["venda068615", () => vf.detalheVenda("068615")]]) {
    limpaCache(); const m = await medir(fn); ui[nome] = { ms: m.ms, consultasDevMaster: m.consultasDevMaster, fonte: m.r.fonte || null, itensPendentes: m.r.itensPendentes || false };
  }
  limpaCache(); const rep = await medir(async () => { await vf.listaNotas("2026-12"); await vf.listaNotas("2026-11"); await vf.listaVendas("2026-12"); await vf.detalheOperacao("068615"); await vf.listaNotas("2026-12"); });
  log("5. INTERFACE com a cópia ativa (cache limpo antes de cada leitura)", { leituras: ui, abrirTrocarMesEAbrirDetalhe: { ms: rep.ms, consultasDevMaster: rep.consultasDevMaster } });

  // P6. sincronização em regime: rodada comum x2, madrugada (janela 90 dias), semanal (ano todo)
  const comum1 = await medir(() => sync({ agendador: true, orcamentoMs: 50000 }));
  const comum2 = await medir(() => sync({ agendador: true, orcamentoMs: 50000 }));
  const madrugada = await medir(() => sync({ agendador: true, completa: true, orcamentoMs: 250000 }));
  const semanal = await medir(() => sync({ agendador: true, completa: true, totalAno: true, orcamentoMs: 250000 }));
  log("6. SINCRONIZAÇÃO EM REGIME (agendador ativado)", { rodadaComum1: enxuto(comum1.r), rodadaComum2: enxuto(comum2.r), madrugada90dias: enxuto(madrugada.r), semanalAnoTodo: enxuto(semanal.r) });

  // P7. item mudou com o cabeçalho igual: simula a cópia "velha" (itens e hash antigos) e confere se a verificação troca pelos itens atuais da DevMaster
  const alvo = (await consultaLocal("select d.filial, d.serie, d.numero from sorelly.dm_doc d where removido_em is null and emissao >= $1 and exists (select 1 from sorelly.dm_doc_item i where i.filial = d.filial and i.serie = d.serie and i.numero = d.numero) order by emissao desc limit 1", [new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10)])).rows[0];
  const alvoV = (await consultaLocal("select codigo from sorelly.dm_venda v where removido_em is null and emissao >= $1 and exists (select 1 from sorelly.dm_venda_item i where i.venda = v.codigo) order by emissao desc limit 1", [new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10)])).rows[0];
  const antesIt = (await consultaLocal("select tes, valortotal from sorelly.dm_doc_item where filial = $1 and serie = $2 and numero = $3 order by dm_id limit 1", [alvo.filial, alvo.serie, alvo.numero])).rows[0];
  const antesItV = (await consultaLocal("select tes from sorelly.dm_venda_item where venda = $1 order by dm_id limit 1", [alvoV.codigo])).rows[0];
  await consultaLocal("update sorelly.dm_doc_item set tes = 'XXX', valortotal = valortotal + 1 where filial = $1 and serie = $2 and numero = $3", [alvo.filial, alvo.serie, alvo.numero]);
  await consultaLocal("update sorelly.dm_doc set itens_hash = 'velho', itens_em = now() - interval '2 days' where filial = $1 and serie = $2 and numero = $3", [alvo.filial, alvo.serie, alvo.numero]);
  await consultaLocal("update sorelly.dm_venda_item set tes = 'XXX' where venda = $1", [alvoV.codigo]);
  await consultaLocal("update sorelly.dm_venda set itens_hash = 'velho', itens_em = now() - interval '2 days' where codigo = $1", [alvoV.codigo]);
  const semVerif = await medir(() => sync({ agendador: true, orcamentoMs: 50000 }));   // rodada comum NÃO verifica itens
  const tesAntes = (await consultaLocal("select tes from sorelly.dm_doc_item where filial = $1 and serie = $2 and numero = $3 order by dm_id limit 1", [alvo.filial, alvo.serie, alvo.numero])).rows[0].tes;
  const verif = await medir(() => sync({ agendador: true, completa: true, orcamentoMs: 250000 }));
  const depoisIt = (await consultaLocal("select tes, valortotal from sorelly.dm_doc_item where filial = $1 and serie = $2 and numero = $3 order by dm_id limit 1", [alvo.filial, alvo.serie, alvo.numero])).rows[0];
  const depoisItV = (await consultaLocal("select tes from sorelly.dm_venda_item where venda = $1 order by dm_id limit 1", [alvoV.codigo])).rows[0];
  log("7. ITEM ALTERADO COM O CABEÇALHO IGUAL (cópia adulterada para simular a mudança na DevMaster)", { documento: alvo.filial + "|" + alvo.serie + "|" + alvo.numero, venda: alvoV.codigo, rodadaComumDetectou: tesAntes !== "XXX", antesDaAdulteracao: antesIt, aposAdulteracao: "XXX", aposVerificacaoDaMadrugada: depoisIt, vendaApos: { antes: antesItV, depois: depoisItV }, itensAlterados: verif.r.itensAlterados, restaurouDocumento: depoisIt.tes === antesIt.tes && Number(depoisIt.valortotal) === Number(antesIt.valortotal), restaurouVenda: depoisItV.tes === antesItV.tes, consultas: { rodadaComum: semVerif.consultasDevMaster, madrugada: verif.consultasDevMaster }, docsVerificados: verif.r.docsVerificados, vendasVerificadas: verif.r.vendasVerificadas });

  // P8. remoção segura
  const antesRem = (await consultaLocal("select count(*) filter (where removido_em is not null) as r, count(*) as t from sorelly.dm_doc")).rows[0];
  // 8a. falha da DevMaster no meio da conferência: nada é removido
  const urlOk = process.env.DEVMASTER_API_URL_V2; process.env.DEVMASTER_API_URL_V2 = "http://127.0.0.1:9";
  const queda = await medir(() => sync({ agendador: true, completa: true, totalAno: true, orcamentoMs: 250000 }));
  process.env.DEVMASTER_API_URL_V2 = urlOk;
  const aposQueda = (await consultaLocal("select count(*) filter (where removido_em is not null) as r, count(*) as t from sorelly.dm_doc")).rows[0];
  const leituraQueda = await vf.listaNotas("2026-12");
  // 8b. documento que não existe na DevMaster (candidato legítimo) é confirmado um a um e marcado como removido (nunca apagado)
  await consultaLocal("insert into sorelly.dm_doc (filial, serie, numero, dm_id, emissao, origem, codorigem, valortotal, assinatura, itens_assinatura, removido_em) select filial, serie, '9999991', 999999991, emissao, origem, codorigem, 1, 'x', 'x', null from sorelly.dm_doc where removido_em is null order by emissao desc limit 1");
  const remLegitima = await medir(() => sync({ agendador: true, completa: true, orcamentoMs: 250000 }));
  const fantasma = (await consultaLocal("select removido_em is not null as removido from sorelly.dm_doc where numero = '9999991'")).rows[0];
  // 8c. leitura "parcial": muitos ausentes de uma vez (mais de 2%) = suspeita; nada é marcado
  await consultaLocal("insert into sorelly.dm_doc (filial, serie, numero, dm_id, emissao, origem, codorigem, valortotal, assinatura, itens_assinatura) select '01', 'ORC', 'Z' || g, 900000 + g, to_char(now() - interval '2 days', 'YYYY-MM-DD\"T\"00:00:00'), 'X', '', 1, 'x', 'x' from generate_series(1, 700) g");
  const suspeita = await medir(() => sync({ agendador: true, completa: true, orcamentoMs: 250000 }));
  const aposSusp = (await consultaLocal("select count(*) filter (where removido_em is not null and numero like 'Z%') as marcados, count(*) filter (where numero like 'Z%') as total from sorelly.dm_doc")).rows[0];
  const remocoes = (await base.situacaoDocumentos()).remocoes;
  log("8. REMOÇÃO SEGURA", { queda: { erro: queda.r.erro, removidosAntes: Number(antesRem.r), removidosDepois: Number(aposQueda.r), docs: { antes: Number(antesRem.t), depois: Number(aposQueda.t) }, telaContinuaLendo: { fonte: leituraQueda.fonte, docs: leituraQueda.total } },
    removidoLegitimo: { documentoQueNaoExiste: fantasma, docsRemovidos: remLegitima.r.docsRemovidos, candidatos: remLegitima.r.remocao.candidatos, consultas: remLegitima.consultasDevMaster },
    leituraSuspeita: { inseridos: Number(aposSusp.total), marcadosComoRemovidos: Number(aposSusp.marcados), suspeitas: suspeita.r.remocao.suspeitas }, ultimasRemocoes: remocoes.slice(0, 3) });

  // P9. itens ainda pendentes com a cópia ativa: sem consulta ao vivo, com aviso
  await consultaLocal("update sorelly.dm_venda set itens_assinatura = null where codigo = (select codigo from sorelly.dm_venda where removido_em is null order by emissao desc limit 1)");
  await consultaLocal("update sorelly.dm_doc set itens_assinatura = null where (filial, serie, numero) in (select filial, serie, numero from sorelly.dm_doc where removido_em is null and origem = 'V' order by emissao desc limit 3)");
  const vPend = (await consultaLocal("select codigo from sorelly.dm_venda where removido_em is null and itens_assinatura is null limit 1")).rows[0].codigo;
  const dPend = (await consultaLocal("select codorigem from sorelly.dm_doc where removido_em is null and origem = 'V' and itens_assinatura is null limit 1")).rows[0].codorigem;
  base.baseDeDocumentos(true); limpaCache();
  const pv = await medir(() => vf.detalheVenda(vPend)), po = await medir(() => vf.detalheOperacao(dPend)), pl = await medir(() => vf.listaVendas("2026-12"));
  log("9. ITENS PENDENTES com a cópia ativa (sem fallback ao vivo)", { detalheVenda: { consultasDevMaster: pv.consultasDevMaster, itensPendentes: pv.r.itensPendentes, pendencias: pv.r.pendencias }, operacao: { consultasDevMaster: po.consultasDevMaster, docsComItensPendentes: po.r.docs.filter((d) => d.itensPendentes).length, de: po.r.docs.length }, lista: { consultasDevMaster: pl.consultasDevMaster, pendencias: pl.r.pendencias } });
  const recupera = await medir(() => sync({ agendador: true, orcamentoMs: 50000 }));
  log("9b. a rodada seguinte recupera os itens pendentes", { restantes: (await base.situacaoDocumentos()).documentosSemItens + (await base.situacaoDocumentos()).vendasSemItens, rodada: enxuto(recupera.r) });

  // P10. duas rodadas ao mesmo tempo
  const [r1, r2] = await Promise.all([sync({ agendador: true, orcamentoMs: 50000 }), sync({ agendador: true, orcamentoMs: 50000 })]);
  log("10. DUAS RODADAS AO MESMO TEMPO", { primeira: r1.pulou ? "pulou: " + r1.pulou : "rodou", segunda: r2.pulou ? "pulou: " + r2.pulou : "rodou" });
  // P11. desligar
  await base.ativarDocumentos(false, "teste"); const off = await base.baseDeDocumentos(true);
  const offAg = await medir(() => sync({ agendador: true }));
  log("11. DESLIGAR", { pronta: off.pronta, agendador: offAg.r, consultasDevMaster: offAg.consultasDevMaster });
} catch (e) { abortou = e; log("ERRO", { mensagem: e.message, pilha: String(e.stack).split("\n").slice(0, 4) }); }
log("FIM", { abortou: abortou ? abortou.message : null, bancoRealAberto: false });
process.exit(abortou ? 1 : 0);
