// BASE PRÓPRIA DOS DOCUMENTOS E VENDAS (05/12/2026, Marcus: "o PostgreSQL deve ser a fonte de leitura da interface"). Mesma arquitetura da base das condicionais
// (src/server/condicionais-base.js): a DevMaster continua sendo a fonte; aqui fica a cópia de 2026 das notas fiscais e ORC (dmabl + itens dmabm) e das vendas (dmach + itens dmaci).
// Tabelas: banco/migracoes/2026-12-05-documentos-base.sql. Agendador: /api/automatico/documentos (vercel.json). Carga de uma vez: scripts/carga-documentos.mjs.
//
// Como sabe o que mudou sem baixar tudo de novo (a DevMaster não tem "alterado em" e a data de emissão NÃO serve sozinha: uma nota antiga pode ser cancelada hoje):
//   1. NOVOS: documentos e vendas com dm_id maior que o maior já guardado (por filial). A primeira rodada é a carga de 2026: lê em ordem de dm_id e retoma de onde parou.
//   2. MUDARAM (rodada comum): notas com data de CANCELAMENTO ou de AUTORIZAÇÃO desde a última rodada boa (qualquer data de emissão), vendas com data de FATURAMENTO nova,
//      janela dos últimos 3 dias (documentos) e 10 dias (vendas) e tudo que está pendente na DevMaster (nota não autorizada ou em contingência, venda aberta).
//   3. CONFERÊNCIA (madrugada, ?completa=1): lê todos os documentos e vendas de 2026 e compara a assinatura de cada um. Muda, regrava; não veio mais, marca como removido.
//   4. Só grava o que tem assinatura nova. Itens (dmabm, dmaci) só são baixados de novo para o documento/venda novo ou com assinatura diferente (lotes de 40 e de 100).
//   5. Uma rodada por vez (trava 'trava_docs', a mesma peça das condicionais, solta sozinha em 15 min); resultado em dm_sync ('docs_ultima', 'docs_ultima_ok'); DevMaster fora do ar = a tela segue com a cópia.
// Quem lê (vendas-faturamento.js) recebe as linhas no MESMO formato da DevMaster (abl_*, abm_*, ach_*, aci_*), então a lógica das telas não muda. Cópia ainda não pronta = lê ao vivo, como antes.
import { createHash } from "node:crypto";
import { consulta, pool } from "@/server/db";
import { consultarTabela, todasAsPaginas } from "@/server/devmaster2";
import { CAMPOS_CLI, gravarClientes, pegarTrava, soltarTrava } from "@/server/condicionais-base";

const s = (v) => String(v == null ? "" : v).trim();
const n = (v) => Number(v) || 0;
export const DESDE_PADRAO = "2026-01-01";   // nesta etapa não entra nenhum ano antes de 2026
const TRAVA = "trava_docs";

// ── colunas (nome na tabela = nome na DevMaster sem o prefixo abl_/ach_/abm_/aci_) ──
const DOC_TXT = ["numero", "serie", "emissao", "hora", "cliente", "origem", "codorigem", "tipopag", "xformaspagtxt", "nfeautorizada", "ambiaut", "chavenfe", "nfeprotocolo", "nfedtproc", "nfedtcanc", "nfejustcanc", "nfemotivo", "finnfe", "tespadrao", "nfeversao"];
const DOC_NUM = ["valormerc", "valordesconto", "valfrete", "valseguro", "valdespesa", "valortotal", "qtdtotal", "valoricms", "baseicms", "valorpis", "valorcofins", "valoripi"];
export const CAMPOS_DOC = ["dm_id"].concat(DOC_TXT.concat(DOC_NUM).map((c) => "abl_" + c));
const ITEM_TXT = ["item", "produto", "descricao", "um", "tes", "cfop", "codncm", "cst", "itemorigem"];
const ITEM_NUM = ["quantidade", "valorun", "valdesc", "valortotal", "baseicms", "aliqicms", "valoricms", "valpis", "valcofins"];
export const CAMPOS_ITEM_DOC = ["dm_id", "abm_numero", "abm_serie"].concat(ITEM_TXT.concat(ITEM_NUM).map((c) => "abm_" + c));
const VENDA_TXT = ["codigo", "cliente", "emissao", "datafat", "situacao", "vendedor", "tipopag", "nota", "serie"];
const VENDA_NUM = ["valormerc", "valordesc", "valortotal"];
export const CAMPOS_VENDA = ["dm_id"].concat(VENDA_TXT.concat(VENDA_NUM).map((c) => "ach_" + c));
const VITEM_TXT = ["venda", "item", "produto", "descricao", "tes", "cancelado", "condicional"];
const VITEM_NUM = ["quantidade", "valortotal"];
export const CAMPOS_ITEM_VENDA = ["dm_id"].concat(VITEM_TXT.concat(VITEM_NUM).map((c) => "aci_" + c));

const sig = (x, campos) => campos.map((c) => s(x[c])).join("|");
const sigDoc = (x) => sig(x, CAMPOS_DOC.slice(1));
const sigVenda = (x) => sig(x, CAMPOS_VENDA.slice(1));

function objeto(x, pref, txt, num, extra) {
  const o = Object.assign({ dm_id: n(x.dm_id) }, extra || {});
  txt.forEach((c) => { o[c] = s(x[pref + c]); });
  num.forEach((c) => { o[c] = n(x[pref + c]); });
  return o;
}
const linhaDoc = (x, filial) => objeto(x, "abl_", DOC_TXT, DOC_NUM, { filial, assinatura: sigDoc(x) });
const linhaVenda = (x) => objeto(x, "ach_", VENDA_TXT, VENDA_NUM, { assinatura: sigVenda(x) });
const linhaItemDoc = (x, filial) => objeto(x, "abm_", ["numero", "serie"].concat(ITEM_TXT), ITEM_NUM, { filial });
const linhaItemVenda = (x) => objeto(x, "aci_", VITEM_TXT, VITEM_NUM);

// ── gravação (jsonb_populate_recordset: uma instrução por lote; só as colunas listadas) ──
const lista = (c) => c.join(", ");
const doConflito = (cols, chave) => cols.filter((c) => !chave.includes(c)).map((c) => c + " = excluded." + c).join(", ");
const COLS_DOC = ["filial", "dm_id"].concat(DOC_TXT, DOC_NUM, ["assinatura"]);
const COLS_VENDA = ["dm_id"].concat(VENDA_TXT, VENDA_NUM, ["assinatura"]);
async function gravar(tabela, cols, chave, linhas) {
  for (let i = 0; i < linhas.length; i += 400) {
    await consulta(`insert into sorelly.${tabela} (${lista(cols)}, atualizado_em, removido_em) select ${cols.map((c) => "v." + c).join(", ")}, now(), null from jsonb_populate_recordset(null::sorelly.${tabela}, $1::jsonb) v
      on conflict (${lista(chave)}) do update set ${doConflito(cols, chave)}, atualizado_em = now(), removido_em = null`, [JSON.stringify(linhas.slice(i, i + 400))]);
  }
}
const gravarDocs = (linhas) => gravar("dm_doc", COLS_DOC, ["filial", "serie", "numero"], linhas);
const gravarVendas = (linhas) => gravar("dm_venda", COLS_VENDA, ["codigo"], linhas);

// ── filiais (dmzzz): guardadas em dm_sync para quem lê sem a DevMaster ──
export async function filiaisDaBase() {
  try { const r = await consulta("select valor from sorelly.dm_sync where chave = 'filiais'"); return (r.rows[0] && r.rows[0].valor) || null; } catch (_) { return null; }
}
async function filiaisParaSincronizar() {
  const l = await todasAsPaginas("dmzzz", { campos: ["zzz_filial", "zzz_cnpj", "zzz_fantasia", "zzz_fildesc"] }, 2).catch(() => []);
  const f = l.map((x) => ({ filial: s(x.zzz_filial), cnpj: s(x.zzz_cnpj).replace(/\D/g, ""), fantasia: s(x.zzz_fantasia), fildesc: s(x.zzz_fildesc) })).filter((x) => x.filial && x.cnpj);
  if (f.length) await consulta("insert into sorelly.dm_sync (chave, valor, em) values ('filiais', $1::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = now()", [JSON.stringify(f)]);
  return f.length ? f : (await filiaisDaBase()) || [];
}

// ── aplica uma leitura da DevMaster: grava só o que é novo ou tem assinatura diferente ──
async function aplicarDocs(filial, linhas, res) {
  if (!linhas.length) return;
  const atuais = new Map();
  const numeros = [...new Set(linhas.map((x) => s(x.abl_numero)))];
  for (let i = 0; i < numeros.length; i += 2000) {
    const r = await consulta("select serie, numero, assinatura, removido_em is not null as rem from sorelly.dm_doc where filial = $1 and numero = any($2::text[])", [filial, numeros.slice(i, i + 2000)]);
    r.rows.forEach((x) => atuais.set(x.serie + "|" + x.numero, x));
  }
  const mud = linhas.filter((x) => { const a = atuais.get(s(x.abl_serie) + "|" + s(x.abl_numero)); return !a || a.rem || a.assinatura !== sigDoc(x); });
  res.docsNovos += mud.filter((x) => !atuais.has(s(x.abl_serie) + "|" + s(x.abl_numero))).length;
  res.docsMudaram += mud.filter((x) => atuais.has(s(x.abl_serie) + "|" + s(x.abl_numero))).length;
  await gravarDocs(mud.map((x) => linhaDoc(x, filial)));
}
async function aplicarVendas(linhas, res) {
  if (!linhas.length) return;
  const atuais = new Map();
  const cods = [...new Set(linhas.map((x) => s(x.ach_codigo)))];
  for (let i = 0; i < cods.length; i += 2000) {
    const r = await consulta("select codigo, assinatura, removido_em is not null as rem from sorelly.dm_venda where codigo = any($1::text[])", [cods.slice(i, i + 2000)]);
    r.rows.forEach((x) => atuais.set(x.codigo, x));
  }
  const mud = linhas.filter((x) => { const a = atuais.get(s(x.ach_codigo)); return !a || a.rem || a.assinatura !== sigVenda(x); });
  res.vendasNovas += mud.filter((x) => !atuais.has(s(x.ach_codigo))).length;
  res.vendasMudaram += mud.filter((x) => atuais.has(s(x.ach_codigo))).length;
  await gravarVendas(mud.map(linhaVenda));
}

const dia = (dias) => new Date(Date.now() - dias * 86400000).toISOString().slice(0, 10);

// 1. NOVOS por dm_id (a primeira rodada é a carga de 2026; retoma de onde parou). Devolve true quando chegou ao fim.
async function novosPorId(tabela, pref, campos, filtroBase, filial, maxSql, maxPar, aplicar, resto) {
  let max = Number((await consulta(maxSql, maxPar)).rows[0].m);
  for (;;) {
    if (resto() < 8000) return false;
    const r = await consultarTabela(tabela, Object.assign({ registros: 500, ordem: "dm_id", campos, filtro: Object.assign({}, filtroBase, { dm_id: { gt: max } }) }, filial ? { filial } : {}));
    const it = r.itens || [];
    if (it.length) { await aplicar(it); max = Math.max.apply(null, it.map((x) => n(x.dm_id))); }
    if (it.length < 500) return true;
  }
}

// 2 e 3. leituras de conferência (por filtro)
const leitura = (tabela, base, filtro, max) => todasAsPaginas(tabela, Object.assign({}, base, { filtro }), max || 40);

// LEITURA INTEGRAL (05/12/2026, exigência do Marcus): só vale como "li tudo" se chegou a uma página incompleta (fim natural), sem passar do limite de páginas
// e sem repetir registro (a paginação por deslocamento repete ou pula linha quando a DevMaster grava durante a leitura). Qualquer falha lança erro: nada é removido.
async function lerIntegro(tabela, base, filtro, maxPaginas = 600) {
  const tudo = [];
  for (let pagina = 0; ; pagina++) {
    const r = await consultarTabela(tabela, Object.assign({}, base, { filtro, pagina, registros: 500, ordem: "dm_id" }));
    for (const x of r.itens) tudo.push(x);
    if (r.registros < 500) break;
    if (pagina >= maxPaginas) throw new Error("A leitura de " + tabela + " passou de " + maxPaginas + " páginas e não foi tratada como integral.");
  }
  if (new Set(tudo.map((x) => x.dm_id)).size !== tudo.length) throw new Error("A leitura de " + tabela + " repetiu registros (a DevMaster mudou durante a leitura); a conferência fica para a próxima rodada.");
  return tudo;
}

// REMOÇÃO SEGURA: só candidatos de uma leitura integral, no máximo 2% (mín. 25) do que estava ativo, e cada candidato é conferido um a um na DevMaster antes de ser marcado.
// Nunca apaga linha: removido_em guarda o registro, os itens e os vínculos (rastreabilidade); a lista das últimas remoções fica em dm_sync ('docs_remocoes').
async function registrarRemocoes(tipo, chaves) {
  if (!chaves.length) return;
  const r = await consulta("select valor from sorelly.dm_sync where chave = 'docs_remocoes'");
  const antigas = (r.rows[0] && Array.isArray(r.rows[0].valor) ? r.rows[0].valor : []);
  const novas = chaves.map((c) => ({ tipo, chave: c, em: new Date().toISOString() }));
  await gravarStatus("docs_remocoes", novas.concat(antigas).slice(0, 300));
}
async function removerDocsAusentes(f, ini, vistas, res, resto) {
  const ativos = (await consulta("select serie, numero from sorelly.dm_doc where filial = $1 and removido_em is null and emissao >= $2", [f, ini])).rows;
  const cand = ativos.filter((x) => !vistas.has(x.serie + "|" + x.numero));
  res.remocao.candidatos += cand.length;
  if (!cand.length) return;
  if (cand.length > Math.max(25, Math.ceil(ativos.length * 0.02))) { res.remocao.suspeitas.push("filial " + f + ": " + cand.length + " de " + ativos.length + " documentos ausentes; nada foi marcado como removido"); return; }
  const achou = new Set(), porSerie = new Map();
  cand.forEach((x) => { if (!porSerie.has(x.serie)) porSerie.set(x.serie, []); porSerie.get(x.serie).push(x.numero); });
  for (const [serie, nums] of porSerie) for (let i = 0; i < nums.length; i += 100) {
    if (resto() < 6000) { res.remocao.suspeitas.push("filial " + f + ": sem tempo para conferir os ausentes um a um; ficam para a próxima conferência"); return; }
    const l = await todasAsPaginas("dmabl", { filial: f, filtro: { abl_serie: serie, abl_numero: { in: nums.slice(i, i + 100) } }, campos: CAMPOS_DOC }, 5);
    await aplicarDocs(f, l, res);
    l.forEach((x) => achou.add(s(x.abl_serie) + "|" + s(x.abl_numero)));
  }
  const sumiram = cand.filter((x) => !achou.has(x.serie + "|" + x.numero)).map((x) => x.serie + "|" + x.numero);
  if (!sumiram.length) return;
  const r = await consulta("update sorelly.dm_doc set removido_em = now() where filial = $1 and removido_em is null and (serie || '|' || numero) = any($2::text[])", [f, sumiram]);
  res.docsRemovidos += r.rowCount; await registrarRemocoes("documento filial " + f, sumiram);
}
async function removerVendasAusentes(ini, vistas, res, resto) {
  const ativos = (await consulta("select codigo from sorelly.dm_venda where removido_em is null and emissao >= $1", [ini])).rows;
  const cand = ativos.filter((x) => !vistas.has(x.codigo)).map((x) => x.codigo);
  res.remocao.candidatos += cand.length;
  if (!cand.length) return;
  if (cand.length > Math.max(25, Math.ceil(ativos.length * 0.02))) { res.remocao.suspeitas.push(cand.length + " de " + ativos.length + " vendas ausentes; nada foi marcado como removido"); return; }
  const achou = new Set();
  for (let i = 0; i < cand.length; i += 200) {
    if (resto() < 6000) { res.remocao.suspeitas.push("sem tempo para conferir as vendas ausentes uma a uma; ficam para a próxima conferência"); return; }
    const l = await todasAsPaginas("dmach", { filtro: { ach_codigo: { in: cand.slice(i, i + 200) } }, campos: CAMPOS_VENDA }, 5);
    await aplicarVendas(l, res);
    l.forEach((x) => achou.add(s(x.ach_codigo)));
  }
  const sumiram = cand.filter((c) => !achou.has(c));
  if (!sumiram.length) return;
  const r = await consulta("update sorelly.dm_venda set removido_em = now() where removido_em is null and codigo = any($1::text[])", [sumiram]);
  res.vendasRemovidas += r.rowCount; await registrarRemocoes("venda", sumiram);
}

async function conferirDocs(f, ini, desde, desdeSync, completa, res, resto) {
  const base = { filial: f, campos: CAMPOS_DOC };
  if (completa) {
    if (resto() < 20000) return;
    const todos = await lerIntegro("dmabl", base, { abl_emissao: { gte: ini + "T00:00:00" } });
    await aplicarDocs(f, todos, res);
    await removerDocsAusentes(f, ini, new Set(todos.map((x) => s(x.abl_serie) + "|" + s(x.abl_numero))), res, resto);
    return;
  }
  const filtros = [{ abl_emissao: { gte: dia(3) + "T00:00:00" } }, { abl_nfeautorizada: { in: ["N", "O"] }, abl_emissao: { gte: desde + "T00:00:00" } }];
  if (desdeSync) { filtros.push({ abl_nfedtcanc: { gte: desdeSync } }); filtros.push({ abl_nfedtproc: { gte: desdeSync } }); }
  for (const fl of filtros) { if (resto() < 8000) return; await aplicarDocs(f, await leitura("dmabl", base, fl), res); }
}
async function conferirVendas(ini, desde, desdeSync, completa, res, resto) {
  const base = { campos: CAMPOS_VENDA };
  if (completa) {
    if (resto() < 20000) return;
    const todas = await lerIntegro("dmach", base, { ach_emissao: { gte: ini + "T00:00:00" } });
    await aplicarVendas(todas, res);
    await removerVendasAusentes(ini, new Set(todas.map((x) => s(x.ach_codigo))), res, resto);
    return;
  }
  const filtros = [{ ach_emissao: { gte: dia(10) + "T00:00:00" } }, { ach_situacao: "A", ach_emissao: { gte: desde + "T00:00:00" } }];
  if (desdeSync) filtros.push({ ach_datafat: { gte: desdeSync } });
  for (const fl of filtros) { if (resto() < 8000) return; await aplicarVendas(await leitura("dmach", base, fl), res); }
}

// 4. itens: só do documento/venda novo ou com assinatura diferente; depois, a VERIFICAÇÃO periódica (item mudou com o cabeçalho igual)
// Cada documento/venda guarda o hash dos itens lidos (itens_hash). Ao reler: hash igual = só atualiza "verificado em" (itens_em); hash diferente = troca os itens.
// Lotes de 40 documentos / 100 vendas, cada um numa transação própria: o que já foi baixado nunca se repete, e a rodada seguinte retoma do ponto onde parou.
const hashItens = (linhas) => createHash("md5").update(JSON.stringify(linhas.map((l) => Object.keys(l).sort().map((k) => k + "=" + l[k]).join("|")).sort())).digest("hex");

async function trocarItens(tabela, apagarSql, apagarPar, linhas, marcarSql, marcarPar, cols, chave) {
  const cli = await pool().connect();
  try {
    await cli.query("begin");
    await cli.query(apagarSql, apagarPar);
    for (let i = 0; i < linhas.length; i += 2000) {
      await cli.query(`insert into sorelly.${tabela} (${lista(cols)}) select ${cols.map((c) => "v." + c).join(", ")} from jsonb_populate_recordset(null::sorelly.${tabela}, $1::jsonb) v
        on conflict (${lista(chave)}) do update set ${doConflito(cols, chave)}`, [JSON.stringify(linhas.slice(i, i + 2000))]);
    }
    await cli.query(marcarSql, marcarPar);
    await cli.query("commit");
  } catch (e) { await cli.query("rollback").catch(() => {}); throw e; } finally { cli.release(); }
}
const COLS_ITEM_DOC = ["filial", "dm_id", "serie", "numero"].concat(ITEM_TXT, ITEM_NUM);
const COLS_ITEM_VENDA = ["dm_id"].concat(VITEM_TXT, VITEM_NUM);

// guarda os itens lidos de um lote de documentos (mesma filial e série); devolve quantos itens mudaram de verdade
async function guardarItensDocs(filial, serie, lote, its, res) {
  const por = new Map(lote.map((d) => [d.numero, []]));
  its.forEach((x) => { const l = por.get(s(x.abm_numero)); if (l) l.push(linhaItemDoc(x, filial)); });
  const iguais = [], mudou = [];
  lote.forEach((d) => { const linhas = por.get(d.numero), h = hashItens(linhas); if (d.itens_hash === h) iguais.push(d); else { mudou.push({ d, h, linhas }); if (d.itens_hash) res.itensAlterados++; } });
  if (iguais.length) await consulta("update sorelly.dm_doc d set itens_assinatura = v.a, itens_em = now() from unnest($3::text[], $4::text[]) as v(n, a) where d.filial = $1 and d.serie = $2 and d.numero = v.n", [filial, serie, iguais.map((d) => d.numero), iguais.map((d) => d.assinatura)]);
  if (mudou.length) {
    const nums = mudou.map((m) => m.d.numero);
    await trocarItens("dm_doc_item", "delete from sorelly.dm_doc_item where filial = $1 and serie = $2 and numero = any($3::text[])", [filial, serie, nums], [].concat(...mudou.map((m) => m.linhas)),
      "update sorelly.dm_doc d set itens_assinatura = v.a, itens_hash = v.h, itens_em = now() from unnest($3::text[], $4::text[], $5::text[]) as v(n, a, h) where d.filial = $1 and d.serie = $2 and d.numero = v.n", [filial, serie, nums, mudou.map((m) => m.d.assinatura), mudou.map((m) => m.h)],
      COLS_ITEM_DOC, ["filial", "dm_id"]);
  }
  res.itensDocLinhas += its.length;
}
async function guardarItensVendas(lote, its, res) {
  const por = new Map(lote.map((v) => [v.codigo, []]));
  its.forEach((x) => { const l = por.get(s(x.aci_venda)); if (l) l.push(linhaItemVenda(x)); });
  const iguais = [], mudou = [];
  lote.forEach((v) => { const linhas = por.get(v.codigo), h = hashItens(linhas); if (v.itens_hash === h) iguais.push(v); else { mudou.push({ v, h, linhas }); if (v.itens_hash) res.itensAlterados++; } });
  if (iguais.length) await consulta("update sorelly.dm_venda d set itens_assinatura = v.a, itens_em = now() from unnest($1::text[], $2::text[]) as v(c, a) where d.codigo = v.c", [iguais.map((v) => v.codigo), iguais.map((v) => v.assinatura)]);
  if (mudou.length) {
    const cods = mudou.map((m) => m.v.codigo);
    await trocarItens("dm_venda_item", "delete from sorelly.dm_venda_item where venda = any($1::text[])", [cods], [].concat(...mudou.map((m) => m.linhas)),
      "update sorelly.dm_venda d set itens_assinatura = v.a, itens_hash = v.h, itens_em = now() from unnest($1::text[], $2::text[], $3::text[]) as v(c, a, h) where d.codigo = v.c", [cods, mudou.map((m) => m.v.assinatura), mudou.map((m) => m.h)],
      COLS_ITEM_VENDA, ["dm_id"]);
  }
  res.itensVendaLinhas += its.length;
}

const FALHAS_SEGUIDAS = 3;   // 3 lotes seguidos com erro = a DevMaster está instável: a rodada para e o que falta continua pendente
async function percorrerLotes(grupos, tamanho, res, resto, limite, trabalhar) {
  let feitas = 0, seguidas = 0;
  for (const [chave, itens] of grupos) {
    for (let i = 0; i < itens.length && resto() > 10000 && feitas < limite; i += tamanho) {
      const lote = itens.slice(i, i + tamanho);
      try { await trabalhar(chave, lote); seguidas = 0; feitas += lote.length; }
      catch (e) { res.lotesFalhos++; res.ultimoErroLote = (e && e.message) || String(e); if (++seguidas >= FALHAS_SEGUIDAS) return feitas; }
    }
  }
  return feitas;
}
const porFilialSerie = (linhas) => { const g = new Map(); linhas.forEach((x) => { const k = x.filial + "|" + x.serie; if (!g.has(k)) g.set(k, []); g.get(k).push(x); }); return g; };
const lerItensDocs = (filial, serie, lote) => todasAsPaginas("dmabm", { filial, filtro: { abm_serie: serie, abm_numero: { in: lote.map((d) => d.numero) } }, campos: CAMPOS_ITEM_DOC }, 60);
const lerItensVendas = (lote) => todasAsPaginas("dmaci", { filtro: { aci_venda: { in: lote.map((v) => v.codigo) } }, campos: CAMPOS_ITEM_VENDA }, 80);

async function itensDosDocs(res, resto, limite) {   // pendentes: documento novo ou de assinatura nova (a carga inicial e o que mudou no cabeçalho)
  const pend = (await consulta("select filial, serie, numero, assinatura, itens_hash from sorelly.dm_doc where removido_em is null and itens_assinatura is distinct from assinatura order by emissao desc, numero desc limit 4000")).rows;
  res.docsComItensNovos = await percorrerLotes(porFilialSerie(pend), 40, res, resto, limite, async (k, lote) => { const [filial, serie] = k.split("|"); await guardarItensDocs(filial, serie, lote, await lerItensDocs(filial, serie, lote), res); });
}
async function itensDasVendas(res, resto, limite) {
  const pend = (await consulta("select codigo, assinatura, itens_hash from sorelly.dm_venda where removido_em is null and itens_assinatura is distinct from assinatura order by emissao desc, codigo desc limit 4000")).rows;
  res.vendasComItensNovos = await percorrerLotes(new Map([["v", pend]]), 100, res, resto, limite, async (_, lote) => { await guardarItensVendas(lote, await lerItensVendas(lote), res); });
}

// VERIFICAÇÃO dos itens (só na conferência da madrugada): a DevMaster não avisa quando só o item muda (TES, preço, troca de peça com o mesmo total).
// Estratégia econômica e sem ponto cego: o que foi emitido nos últimos 45 dias é relido todo dia; o mais antigo é relido a cada 30 dias, do mais antigo verificado para o mais novo
// (a data da última verificação é o ponto de retomada). Quem estourar o tempo da noite continua na noite seguinte.
const RECENTE_DIAS = 45, REVERIFICAR_ANTIGO_DIAS = 30;
async function verificarItens(res, resto, limite) {
  const rec = dia(RECENTE_DIAS);
  const filtro = `removido_em is null and itens_assinatura = assinatura and ((emissao >= $1 and (itens_em is null or itens_em < now() - interval '20 hours')) or (emissao < $1 and (itens_em is null or itens_em < now() - interval '${REVERIFICAR_ANTIGO_DIAS} days')))`;
  const docs = (await consulta(`select filial, serie, numero, assinatura, itens_hash from sorelly.dm_doc where ${filtro} order by coalesce(itens_em, 'epoch') asc, emissao desc limit 6000`, [rec])).rows;
  res.docsVerificados = await percorrerLotes(porFilialSerie(docs), 40, res, resto, limite, async (k, lote) => { const [filial, serie] = k.split("|"); await guardarItensDocs(filial, serie, lote, await lerItensDocs(filial, serie, lote), res); });
  const vendas = (await consulta(`select codigo, assinatura, itens_hash from sorelly.dm_venda where ${filtro} order by coalesce(itens_em, 'epoch') asc, emissao desc limit 6000`, [rec])).rows;
  res.vendasVerificadas = await percorrerLotes(new Map([["v", vendas]]), 100, res, resto, limite, async (_, lote) => { await guardarItensVendas(lote, await lerItensVendas(lote), res); });
}

// 4b. vendas de origem anteriores ao período (documento de 2026 que veio de venda de 2025): só essas vendas entram na cópia, para o vínculo não depender da DevMaster
async function vendasDeOrigem(res, resto) {
  const falta = (await consulta(`select distinct d.codorigem from sorelly.dm_doc d left join sorelly.dm_venda v on v.codigo = d.codorigem
    where d.removido_em is null and d.origem = 'V' and d.codorigem <> '' and v.codigo is null limit 2000`)).rows.map((r) => r.codorigem);
  for (let i = 0; i < falta.length && resto() > 4000; i += 200) {
    const l = await todasAsPaginas("dmach", { filtro: { ach_codigo: { in: falta.slice(i, i + 200) } }, campos: CAMPOS_VENDA }, 5);
    await aplicarVendas(l, res); res.vendasDeOrigem += l.length;
  }
}

// 5. nomes dos clientes que aparecem nos documentos e vendas e ainda não estão na cópia (dm_cliente, a mesma das condicionais)
async function clientesQueFaltam(res, resto) {
  const falta = (await consulta(`select distinct x.c from (select cliente as c from sorelly.dm_doc where cliente <> '' union select cliente from sorelly.dm_venda where cliente <> '') x
    left join sorelly.dm_cliente k on k.codigo = x.c where k.codigo is null limit 3000`)).rows.map((r) => r.c);
  for (let i = 0; i < falta.length && resto() > 4000; i += 250) {
    const l = falta.slice(i, i + 250), r = await consultarTabela("dmaam", { registros: 500, filtro: { aam_codigo: { in: l } }, campos: CAMPOS_CLI });
    const achou = new Set((r.itens || []).map((p) => s(p.aam_codigo)));
    await gravarClientes((r.itens || []).concat(l.filter((c) => !achou.has(c)).map((c) => ({ aam_codigo: c, aam_nome: "" }))));
    res.clientes += l.length;
  }
}

const gravarStatus = (chave, v) => consulta("insert into sorelly.dm_sync (chave, valor, em) values ($1, $2::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = now()", [chave, JSON.stringify(v)]);

// PRÉ-CONDIÇÕES (05/12/2026): nenhuma consulta à DevMaster acontece antes de (1) a migração estar aplicada e (2), se quem chama é o AGENDADOR, a Diretoria ter ativado a cópia
// (scripts/ativar-documentos.mjs, só depois da carga inicial completa). A carga inicial roda por script ou pela Diretoria logada, nunca pelo agendador sozinho.
async function prerequisitos(agendador) {
  try {
    if (!(await consulta("select to_regclass('sorelly.dm_doc') as t, to_regclass('sorelly.dm_sync') as s")).rows[0].t) return "a migração das tabelas de documentos ainda não foi aplicada";
    if (agendador && !(await ativacaoAtual()).ativo) return "o agendador está desligado: falta a ativação depois da carga inicial";
  } catch (_) { return "o banco não respondeu às pré-condições"; }
  return null;
}
async function ativacaoAtual() {
  const r = await consulta("select valor from sorelly.dm_sync where chave = 'docs_ativacao'");
  return (r.rows[0] && r.rows[0].valor) || { ativo: false };
}

// completa = conferência de cabeçalhos + verificação de itens (madrugada). Por padrão olha só a janela dos últimos janelaDias dias (o resto do ano entra em totalAno, 1 vez por semana):
// o cancelamento de nota ANTIGA continua sendo visto todo dia pela data de cancelamento (rodada comum), então a janela só poupa a releitura de cabeçalhos que não mudam.
export async function sincronizarDocumentos({ completa = false, totalAno = false, janelaDias = 90, orcamentoMs = 50000, desde = DESDE_PADRAO, limiteItens = Infinity, agendador = false } = {}) {
  const t0 = Date.now(), resto = () => orcamentoMs - (Date.now() - t0), dm0 = globalThis.__sorellyContaDm || 0;
  const bloqueio = await prerequisitos(agendador);
  if (bloqueio) return { pulou: bloqueio };
  if (!(await pegarTrava(TRAVA, 15))) return { pulou: "outra sincronização de documentos em andamento" };
  const ini = completa && !totalAno && dia(janelaDias) > desde ? dia(janelaDias) : desde;   // início da conferência de cabeçalhos
  const res = { completa, totalAno: !!(completa && totalAno), desde, conferidoDesde: completa ? ini : null, docsNovos: 0, docsMudaram: 0, docsRemovidos: 0, vendasNovas: 0, vendasMudaram: 0, vendasRemovidas: 0, docsComItensNovos: 0, itensDocLinhas: 0, vendasComItensNovos: 0, itensVendaLinhas: 0,
    itensAlterados: 0, docsVerificados: 0, vendasVerificadas: 0, lotesFalhos: 0, remocao: { candidatos: 0, suspeitas: [] }, vendasDeOrigem: 0, clientes: 0, filiais: {}, consultasDevMaster: 0 };
  let carga = { desde, filiais: {}, vendas: false };
  try {
    const ok = await consulta("select em from sorelly.dm_sync where chave = 'docs_ultima_ok'");
    const desdeSync = ok.rows[0] ? new Date(new Date(ok.rows[0].em).getTime() - 36 * 3600000).toISOString().slice(0, 10) : null;   // sobra de 1,5 dia para trás
    const cargaAntes = (await consulta("select valor from sorelly.dm_sync where chave = 'docs_carga'")).rows[0];
    carga = Object.assign(carga, cargaAntes ? cargaAntes.valor : {});
    const fils = await filiaisParaSincronizar();
    // vendas primeiro (poucas): novas por dm_id, depois as que mudaram
    carga.vendas = await novosPorId("dmach", "ach_", CAMPOS_VENDA, { ach_emissao: { gte: desde + "T00:00:00" } }, null, "select coalesce(max(dm_id), 0) as m from sorelly.dm_venda", [], (it) => aplicarVendas(it, res), resto) || carga.vendas;
    if (carga.vendas) await conferirVendas(ini, desde, desdeSync, completa, res, resto);
    for (const f of fils) {
      const antes = { novos: res.docsNovos, mudaram: res.docsMudaram };
      const fim = await novosPorId("dmabl", "abl_", CAMPOS_DOC, { abl_emissao: { gte: desde + "T00:00:00" } }, f.filial, "select coalesce(max(dm_id), 0) as m from sorelly.dm_doc where filial = $1", [f.filial], (it) => aplicarDocs(f.filial, it, res), resto);
      carga.filiais[f.filial] = !!(fim || carga.filiais[f.filial]);
      // filial que ainda não tem nenhum documento na cópia (03, 04 e 05 em 2026) só é conferida na madrugada: a rodada comum gasta 1 consulta nela (os novos por dm_id), não 5
      const temDocs = completa || (await consulta("select 1 from sorelly.dm_doc where filial = $1 limit 1", [f.filial])).rowCount > 0;
      if (carga.filiais[f.filial] && temDocs) await conferirDocs(f.filial, ini, desde, desdeSync, completa, res, resto);
      res.filiais[f.filial] = { novos: res.docsNovos - antes.novos, mudaram: res.docsMudaram - antes.mudaram, cargaCompleta: carga.filiais[f.filial] };
    }
    await vendasDeOrigem(res, resto);
    await itensDosDocs(res, resto, limiteItens);
    await itensDasVendas(res, resto, limiteItens);
    if (completa) await verificarItens(res, resto, limiteItens);
    await clientesQueFaltam(res, resto);
  } catch (e) {
    res.erro = (e && e.message) || String(e);
  } finally {
    res.ms = Date.now() - t0; res.consultasDevMaster = (globalThis.__sorellyContaDm || 0) - dm0;
    carga.em = new Date().toISOString();
    await gravarStatus("docs_carga", carga).catch(() => {});   // os marcadores de carga só sobem; guarda mesmo se a rodada deu erro
    await gravarStatus("docs_ultima", res).catch(() => {});
    if (!res.erro) await gravarStatus("docs_ultima_ok", res).catch(() => {});
    if (res.erro || res.lotesFalhos || res.remocao.suspeitas.length) console.error("[documentos-base] rodada com aviso:", res.erro || "", res.lotesFalhos ? res.lotesFalhos + " lote(s) de itens falharam: " + res.ultimoErroLote : "", res.remocao.suspeitas.join("; "));
    await soltarTrava(TRAVA);
  }
  return res;
}

// ATIVAÇÃO: liga (ou desliga) a leitura das telas pela cópia e o agendador. Só liga com a carga completa, itens inclusive. Desligar volta a leitura ao vivo (como antes da cópia).
export async function ativarDocumentos(ativo = true, por = "script") {
  if (ativo) {
    const e = await estadoBruto();
    if (!e.cargaCompleta) throw new Error("A carga inicial dos cabeçalhos ainda não terminou.");
    if (!e.itensCompletos) throw new Error("Ainda faltam itens: " + e.pendentes + " documentos e vendas sem itens. Rode a carga de novo (ela retoma de onde parou).");
  }
  await gravarStatus("docs_ativacao", { ativo: !!ativo, em: new Date().toISOString(), por });
  memo = { em: 0, p: null };
  return { ativo: !!ativo };
}

// ── situação (sem sincronizar): usada pela rota e pelo aviso das telas ──
export async function situacaoDocumentos() {
  const r = await consulta("select chave, valor, em from sorelly.dm_sync where chave in ('docs_ultima', 'docs_ultima_ok', 'docs_carga', 'docs_ativacao', 'docs_remocoes')");
  const o = Object.fromEntries(r.rows.map((x) => [x.chave, Array.isArray(x.valor) ? x.valor : Object.assign({ em: x.em }, x.valor)]));
  const t = await consulta(`select count(*) filter (where removido_em is null) as docs, count(*) filter (where removido_em is not null) as removidos,
      count(*) filter (where removido_em is null and itens_assinatura is distinct from assinatura) as docs_sem_itens, min(emissao) filter (where removido_em is null) as de, max(emissao) filter (where removido_em is null) as ate,
      count(*) filter (where removido_em is null and serie = 'ORC') as orc, count(*) filter (where removido_em is null and origem = 'V' and codorigem <> '') as com_venda, count(*) filter (where removido_em is null and not (origem = 'V' and codorigem <> '')) as sem_venda from sorelly.dm_doc`);
  const v = await consulta("select count(*) filter (where removido_em is null) as vendas, count(*) filter (where removido_em is not null) as vendas_removidas, count(*) filter (where removido_em is null and itens_assinatura is distinct from assinatura) as vendas_sem_itens from sorelly.dm_venda");
  const i = await consulta("select (select count(*) from sorelly.dm_doc_item) as itens_doc, (select count(*) from sorelly.dm_venda_item) as itens_venda");
  const f = await consulta("select filial, count(*) as docs from sorelly.dm_doc where removido_em is null group by filial order by filial");
  const x = t.rows[0];
  return { ultima: o.docs_ultima || null, ultimaOk: o.docs_ultima_ok || null, carga: o.docs_carga || null, ativacao: o.docs_ativacao || { ativo: false }, remocoes: o.docs_remocoes || [],
    documentos: Number(x.docs), removidos: Number(x.removidos), documentosSemItens: Number(x.docs_sem_itens), notas: Number(x.docs) - Number(x.orc), orc: Number(x.orc), comVenda: Number(x.com_venda), semVenda: Number(x.sem_venda), de: x.de, ate: x.ate,
    vendas: Number(v.rows[0].vendas), vendasRemovidas: Number(v.rows[0].vendas_removidas), vendasSemItens: Number(v.rows[0].vendas_sem_itens), itensDocumentos: Number(i.rows[0].itens_doc), itensVendas: Number(i.rows[0].itens_venda), porFilial: Object.fromEntries(f.rows.map((y) => [y.filial, Number(y.docs)])) };
}

// ── LEITURA (quem usa a cópia) ──
// estadoBruto = o que a cópia tem, ligada ou não. pronta (o que as telas usam) = carga dos cabeçalhos completa E ativada pela Diretoria (ativarDocumentos).
// Depois de ativada, as telas NUNCA voltam à DevMaster por causa de item ausente: mostram o último dado da cópia e avisam o que falta (pendentes) e se a última rodada falhou.
async function estadoBruto() {
  const e = { cargaCompleta: false, itensCompletos: false, pendentes: 0, ativo: false, ultimaFalhou: false, ultimaErro: "", em: null, desde: null };
  try {
    const r = await consulta("select chave, valor, em from sorelly.dm_sync where chave in ('docs_carga', 'docs_ultima_ok', 'docs_ultima', 'docs_ativacao')");
    const o = Object.fromEntries(r.rows.map((x) => [x.chave, Object.assign({ em: x.em }, x.valor)]));
    const c = o.docs_carga, fils = (await filiaisDaBase()) || [];
    e.ativo = !!(o.docs_ativacao && o.docs_ativacao.ativo);
    e.ultimaFalhou = !!(o.docs_ultima && (o.docs_ultima.erro || o.docs_ultima.lotesFalhos)); e.ultimaErro = (o.docs_ultima && (o.docs_ultima.erro || o.docs_ultima.ultimoErroLote)) || "";
    if (c && c.vendas && fils.length && fils.every((f) => c.filiais && c.filiais[f.filial])) {
      const pend = await consulta("select (select count(*) from sorelly.dm_doc where removido_em is null and itens_assinatura is distinct from assinatura) + (select count(*) from sorelly.dm_venda where removido_em is null and itens_assinatura is distinct from assinatura) as n");
      e.cargaCompleta = true; e.pendentes = Number(pend.rows[0].n); e.itensCompletos = e.pendentes === 0; e.em = o.docs_ultima_ok ? o.docs_ultima_ok.em : c.em; e.desde = c.desde;
    }
  } catch (_) { /* tabelas ainda não criadas */ }
  return e;
}
let memo = { em: 0, p: null };
export async function baseDeDocumentos(forcar) {
  if (!forcar && memo.p && Date.now() - memo.em < 30000) return memo.p;
  const e = await estadoBruto();
  const p = { pronta: e.cargaCompleta && e.ativo, cargaCompleta: e.cargaCompleta, itensCompletos: e.itensCompletos, pendentes: e.pendentes, ultimaFalhou: e.ultimaFalhou, ultimaErro: e.ultimaErro, em: e.em, desde: e.desde };
  memo = { em: Date.now(), p };
  return p;
}

// colunas da cópia → nomes da DevMaster
const comoDm = (pref, x, tirar) => { const o = { dm_id: Number(x.dm_id) }; Object.keys(x).forEach((k) => { if (!tirar.includes(k) && k !== "dm_id") o[pref + k] = x[k]; }); return o; };
const INTERNAS = ["assinatura", "itens_assinatura", "itens_em", "removido_em", "atualizado_em", "filial"];
const docDm = (x) => Object.assign(comoDm("abl_", x, INTERNAS), { _filial: x.filial });

const SEL_DOC = "select * from sorelly.dm_doc where removido_em is null"; // performance-ok: tabela local sem colunas grandes (sem XML nem foto), recurso desligado até a migração
export async function docsDoPeriodo(de, ate, filial) {
  const r = await consulta(SEL_DOC + " and emissao >= $1 and emissao <= $2" + (filial ? " and filial = $3" : "") + " order by dm_id", filial ? [de, ate, filial] : [de, ate]);
  return r.rows.map(docDm);
}
export async function docsDaVenda(venda) {
  return (await consulta(SEL_DOC + " and origem = 'V' and codorigem = $1 order by emissao, numero", [s(venda)])).rows.map(docDm);
}
export async function docDaBase(filial, serie, numero) {
  return (await consulta(SEL_DOC + " and filial = $1 and serie = $2 and numero = $3", [s(filial), s(serie), s(numero)])).rows.map(docDm);
}
// itens dos documentos: só devolve a chave dos documentos cujos itens estão na cópia com a assinatura certa
export async function itensDosDocsBase(docs) {
  const out = new Map();
  if (!docs.length) return out;
  for (const d of docs) {
    const ok = await consulta("select 1 from sorelly.dm_doc where filial = $1 and serie = $2 and numero = $3 and itens_assinatura = assinatura", [d.filial, d.serie, d.numero]);
    if (!ok.rowCount) continue;
    const r = await consulta("select * from sorelly.dm_doc_item where filial = $1 and serie = $2 and numero = $3 order by dm_id", [d.filial, d.serie, d.numero]); // performance-ok: tabela local sem colunas grandes
    out.set(d.filial + "|" + d.serie + "|" + d.numero, r.rows.map((x) => comoDm("abm_", x, ["filial"])));
  }
  return out;
}
const vendaDm = (x) => comoDm("ach_", x, INTERNAS);
export async function vendasDoPeriodo(de, ate) {
  return (await consulta("select * from sorelly.dm_venda where removido_em is null and emissao >= $1 and emissao <= $2 order by dm_id", [de, ate])).rows.map(vendaDm); // performance-ok: tabela local sem colunas grandes
}
export async function vendasPorCodigos(cods) {
  if (!cods.length) return [];
  return (await consulta("select * from sorelly.dm_venda where removido_em is null and codigo = any($1::text[])", [cods])).rows.map(vendaDm); // performance-ok: tabela local sem colunas grandes
}
// itens de UMA venda; null = ainda não estão na cópia
export async function itensDaVendaBase(venda) {
  const ok = await consulta("select 1 from sorelly.dm_venda where codigo = $1 and itens_assinatura = assinatura", [s(venda)]);
  if (!ok.rowCount) return null;
  return (await consulta("select * from sorelly.dm_venda_item where venda = $1 order by dm_id", [s(venda)])).rows.map((x) => comoDm("aci_", x, [])); // performance-ok: tabela local sem colunas grandes
}
export async function vendasDasCondicionais(conds) {
  if (!conds.length) return [];
  return (await consulta("select venda, condicional from sorelly.dm_venda_item where condicional = any($1::text[]) order by dm_id", [conds])).rows.map((x) => ({ aci_venda: x.venda, aci_condicional: x.condicional }));
}
