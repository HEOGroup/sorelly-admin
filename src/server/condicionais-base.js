// BASE PRÓPRIA DAS CONDICIONAIS (04/12/2026, Marcus: "manter uma base centralizada de todas as condicionais no nosso banco, com sincronização automática").
// A DevMaster continua sendo a fonte; aqui fica uma cópia das condicionais ABERTAS (dmafi) e das peças delas (dmafj), atualizada a cada 2 minutos em horário comercial
// (vercel.json → /api/automatico/condicionais) e conferida por inteiro de madrugada (?completa=1).
//
// Como sabe o que mudou sem baixar tudo de novo (a API não tem "alterado em"):
//   1. lê só o CABEÇALHO de todas as condicionais abertas (~3.000, ~2 s) e compara a assinatura (situação, cliente, vendedor, previsão, peças, valores);
//   2. condicional nova ou com assinatura diferente: baixa de novo só as peças dela;
//   3. condicional que saiu da lista de abertas: confere a situação na DevMaster e apaga as peças da cópia;
//   4. ESTOQUE (dmabq, todos os almoxarifados, só saldo diferente de zero, ~28 mil linhas, ~5 s): compara um resumo por faixa de 1.000 linhas e regrava só as faixas que mudaram;
//   5. produtos (dmaaa): os novos (dm_id maior que o último guardado) e os que aparecem nas peças ou no estoque; de madrugada, o cadastro inteiro;
//   6. nomes dos grupos, dos vendedores e dos clientes das condicionais abertas (nome, celular, cidade; sem CPF).
// Quem usa a cópia (ex.: /api/representante/condicionais) compara a assinatura ao vivo com a da cópia e só usa as peças da cópia quando batem; com a DevMaster fora do ar, usa a cópia e avisa o horário.
// Setor "Condicionais e estoque" (04/12/2026, Marcus): app/api/condicionais-estoque lê só daqui.
import { createHash } from "node:crypto";
import { consulta, pool } from "@/server/db";
import { consultarTabela, todasAsPaginas } from "@/server/devmaster2";
import { municipios, nomeNormal, vendedores } from "@/server/revendedoras";

export const CAMPOS_CAB = ["dm_id", "afi_codigo", "afi_cliente", "afi_vendedor", "afi_status", "afi_data", "afi_prevdevol", "afi_qtditens", "afi_valormerc", "afi_qtdvendido", "afi_qtdretitens", "afi_valorsaldo", "afi_dtfechamento", "afi_xreposicao", "afi_obs"];
const CAMPOS_PROD = ["dm_id", "aaa_codigo", "aaa_descricao", "aaa_grupo", "aaa_subgrupo", "aaa_codbarras", "aaa_precobase", "aaa_precovenda", "aaa_custopadrao", "aaa_status", "aaa_datacadastro", "aaa_fornecedor", "aaa_codrefforn"];
const CAMPOS_EST = ["dm_id", "abq_produto", "abq_almox", "abq_saldoatual", "abq_customedio", "abq_custo", "abq_prevent", "abq_prevsai", "abq_qtdemp", "abq_qtdped"];
export const CAMPOS_CLI = ["aam_codigo", "aam_nome", "aam_municipio", "aam_estado", "aam_celular", "aam_whatsapp", "aam_situacao"];
const CAMPOS_ITEM = ["dm_id", "afj_condicional", "afj_item", "afj_produto", "afj_descricao", "afj_quantidade", "afj_valorun", "afj_qtdretorno", "afj_qtdvendido"];
const LOTE_ITENS = 40;   // condicionais por consulta de peças (~4.000 linhas)
const s = (v) => String(v == null ? "" : v).trim();
const n = (v) => Number(v) || 0;

// assinatura do cabeçalho: se qualquer um destes muda, as peças da condicional são baixadas de novo
export function assinaturaCab(x) {
  return [s(x.afi_status), s(x.afi_cliente), s(x.afi_vendedor), s(x.afi_prevdevol).slice(0, 10), n(x.afi_qtditens), n(x.afi_valormerc), n(x.afi_qtdvendido), n(x.afi_qtdretitens), n(x.afi_valorsaldo)].join("|");
}

// tipo (reposição) e observação: mudam o que a tela mostra, mas não as peças (não entram na assinatura, para não baixar as peças de novo)
const extraCab = (x) => s(x.afi_xreposicao) + "|" + s(x.afi_obs);

// As tabelas estão em banco/migracoes/2026-12-04-condicionais-base.sql e 2026-12-04-condicionais-estoque.sql (já aplicadas na produção).

async function gravarCabecalhos(lista) {
  for (let i = 0; i < lista.length; i += 500) {
    const l = lista.slice(i, i + 500), col = (f) => l.map(f);
    await consulta(`insert into sorelly.dm_cond (codigo, dm_id, cliente, vendedor, status, data, prevdevol, qtditens, valormerc, qtdvendido, qtdretitens, valorsaldo, dtfechamento, assinatura, xreposicao, obs, atualizado_em)
      select v.codigo, v.dm_id, v.cliente, v.vendedor, v.status, v.data, v.prevdevol, v.qtditens, v.valormerc, v.qtdvendido, v.qtdretitens, v.valorsaldo, v.dtfechamento, v.assinatura, v.xreposicao, v.obs, now()
      from unnest($1::text[], $2::bigint[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::numeric[], $9::numeric[], $10::numeric[], $11::numeric[], $12::numeric[], $13::text[], $14::text[], $15::text[], $16::text[])
        as v(codigo, dm_id, cliente, vendedor, status, data, prevdevol, qtditens, valormerc, qtdvendido, qtdretitens, valorsaldo, dtfechamento, assinatura, xreposicao, obs)
      on conflict (codigo) do update set dm_id = excluded.dm_id, cliente = excluded.cliente, vendedor = excluded.vendedor, status = excluded.status, data = excluded.data, prevdevol = excluded.prevdevol,
        qtditens = excluded.qtditens, valormerc = excluded.valormerc, qtdvendido = excluded.qtdvendido, qtdretitens = excluded.qtdretitens, valorsaldo = excluded.valorsaldo,
        dtfechamento = excluded.dtfechamento, assinatura = excluded.assinatura, xreposicao = excluded.xreposicao, obs = excluded.obs, atualizado_em = now()`,
    [col((x) => s(x.afi_codigo)), col((x) => n(x.dm_id)), col((x) => s(x.afi_cliente)), col((x) => s(x.afi_vendedor)), col((x) => s(x.afi_status)), col((x) => s(x.afi_data)), col((x) => s(x.afi_prevdevol)),
      col((x) => n(x.afi_qtditens)), col((x) => n(x.afi_valormerc)), col((x) => n(x.afi_qtdvendido)), col((x) => n(x.afi_qtdretitens)), col((x) => n(x.afi_valorsaldo)), col((x) => s(x.afi_dtfechamento)), col(assinaturaCab),
      col((x) => s(x.afi_xreposicao)), col((x) => s(x.afi_obs))]);
  }
}

async function gravarProdutos(lista) {
  for (let i = 0; i < lista.length; i += 1000) {
    const l = lista.slice(i, i + 1000), col = (f) => l.map(f);
    await consulta(`insert into sorelly.dm_produto (codigo, dm_id, descricao, grupo, subgrupo, codbarras, precobase, precovenda, custopadrao, status, datacadastro, fornecedor, codrefforn, atualizado_em)
      select v.codigo, v.dm_id, v.descricao, v.grupo, v.subgrupo, v.codbarras, v.precobase, v.precovenda, v.custopadrao, v.status, v.datacadastro, v.fornecedor, v.codrefforn, now()
      from unnest($1::text[], $2::bigint[], $3::text[], $4::text[], $5::text[], $6::text[], $7::numeric[], $8::numeric[], $9::numeric[], $10::text[], $11::text[], $12::text[], $13::text[])
        as v(codigo, dm_id, descricao, grupo, subgrupo, codbarras, precobase, precovenda, custopadrao, status, datacadastro, fornecedor, codrefforn)
      on conflict (codigo) do update set dm_id = excluded.dm_id, descricao = excluded.descricao, grupo = excluded.grupo, subgrupo = excluded.subgrupo, codbarras = excluded.codbarras,
        precobase = excluded.precobase, precovenda = excluded.precovenda, custopadrao = excluded.custopadrao, status = excluded.status, datacadastro = excluded.datacadastro,
        fornecedor = excluded.fornecedor, codrefforn = excluded.codrefforn, atualizado_em = now()`,
    [col((x) => s(x.aaa_codigo)), col((x) => n(x.dm_id)), col((x) => s(x.aaa_descricao)), col((x) => s(x.aaa_grupo)), col((x) => s(x.aaa_subgrupo)), col((x) => s(x.aaa_codbarras)),
      col((x) => n(x.aaa_precobase)), col((x) => n(x.aaa_precovenda)), col((x) => n(x.aaa_custopadrao)), col((x) => s(x.aaa_status)), col((x) => s(x.aaa_datacadastro).slice(0, 10)), col((x) => s(x.aaa_fornecedor)), col((x) => s(x.aaa_codrefforn))]);
  }
}
// código que a DevMaster não achou: fica só com o código, para não ser procurado de novo a cada rodada (o cadastro inteiro de madrugada corrige)
const marcarSemCadastro = (cods) => cods.length ? consulta("insert into sorelly.dm_produto (codigo, atualizado_em) select unnest($1::text[]), now() on conflict (codigo) do nothing", [cods]) : null;
async function produtosPorCodigo(cods, res, resto) {
  for (let i = 0; i < cods.length && resto() > 4000; i += 100) {
    const l = cods.slice(i, i + 100), r = await consultarTabela("dmaaa", { registros: 100, filtro: { aaa_codigo: { in: l } }, campos: CAMPOS_PROD });
    await gravarProdutos(r.itens || []);
    const achou = new Set((r.itens || []).map((x) => s(x.aaa_codigo)));
    await marcarSemCadastro(l.filter((c) => !achou.has(c)));
    res.produtosNovos += l.length;
  }
}

// ESTOQUE: resumo (md5) de cada faixa de 1.000 dm_id; só as faixas com resumo diferente são apagadas e regravadas, numa transação só
const FAIXA = 1000;
const linhaEst = (x) => [n(x.dm_id), s(x.abq_produto), s(x.abq_almox), n(x.abq_saldoatual), n(x.abq_customedio), n(x.abq_custo), n(x.abq_prevent), n(x.abq_prevsai), n(x.abq_qtdemp), n(x.abq_qtdped)].join("|");
async function sincronizarEstoque(completa) {
  const linhas = await todasAsPaginas("dmabq", { filtro: { abq_saldoatual: { ne: 0 } }, campos: CAMPOS_EST }, 200);
  if (!linhas.length) throw new Error("A DevMaster não devolveu o estoque.");
  const porFaixa = new Map();
  linhas.forEach((x) => { const k = String(Math.floor(n(x.dm_id) / FAIXA)); (porFaixa.get(k) || porFaixa.set(k, []).get(k)).push(x); });
  const novo = {};
  porFaixa.forEach((l, k) => { l.sort((a, b) => n(a.dm_id) - n(b.dm_id)); novo[k] = createHash("md5").update(l.map(linhaEst).join("\n")).digest("hex"); });
  const r = await consulta("select valor from sorelly.dm_sync where chave = 'estoque_faixas'");
  const antigo = (r.rows[0] && r.rows[0].valor) || {};
  const mudaram = [...new Set(Object.keys(novo).concat(Object.keys(antigo)))].filter((k) => completa || novo[k] !== antigo[k]);
  if (mudaram.length) {
    const its = [].concat(...mudaram.map((k) => porFaixa.get(k) || [])), col = (f) => its.map(f);
    const cli = await pool().connect();
    try {
      await cli.query("begin");
      await cli.query("delete from sorelly.dm_estoque where floor(dm_id / $2::numeric)::text = any($1::text[])", [mudaram, FAIXA]);
      for (let i = 0; i < its.length; i += 5000) {
        const c = (f) => col(f).slice(i, i + 5000);
        await cli.query(`insert into sorelly.dm_estoque (dm_id, produto, almox, saldo, customedio, custo, prevent, prevsai, qtdemp, qtdped, atualizado_em)
          select v.dm_id, v.produto, v.almox, v.saldo, v.customedio, v.custo, v.prevent, v.prevsai, v.qtdemp, v.qtdped, now()
          from unnest($1::bigint[], $2::text[], $3::text[], $4::numeric[], $5::numeric[], $6::numeric[], $7::numeric[], $8::numeric[], $9::numeric[], $10::numeric[])
            as v(dm_id, produto, almox, saldo, customedio, custo, prevent, prevsai, qtdemp, qtdped)`,
        [c((x) => n(x.dm_id)), c((x) => s(x.abq_produto)), c((x) => s(x.abq_almox)), c((x) => n(x.abq_saldoatual)), c((x) => n(x.abq_customedio)), c((x) => n(x.abq_custo)),
          c((x) => n(x.abq_prevent)), c((x) => n(x.abq_prevsai)), c((x) => n(x.abq_qtdemp)), c((x) => n(x.abq_qtdped))]);
      }
      await cli.query("insert into sorelly.dm_sync (chave, valor, em) values ('estoque_faixas', $1::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = now()", [JSON.stringify(novo)]);
      await cli.query("commit");
    } catch (e) { await cli.query("rollback").catch(() => {}); throw e; } finally { cli.release(); }
  }
  await consulta("insert into sorelly.dm_sync (chave, valor, em) values ('estoque_ok', $1::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = now()", [JSON.stringify({ linhas: linhas.length, faixas: mudaram.length })]);
  return { linhas: linhas.length, faixasRegravadas: mudaram.length };
}

export async function gravarClientes(lista) {
  const mun = await municipios(lista.map((p) => String(p.aam_municipio || "")));
  const col = (f) => lista.map(f), m = (p) => mun.get(String(p.aam_municipio || "")) || {};
  await consulta(`insert into sorelly.dm_cliente (codigo, nome, celular, cidade, uf, situacao, atualizado_em)
    select v.codigo, v.nome, v.celular, v.cidade, v.uf, v.situacao, now() from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[]) as v(codigo, nome, celular, cidade, uf, situacao)
    on conflict (codigo) do update set nome = excluded.nome, celular = excluded.celular, cidade = excluded.cidade, uf = excluded.uf, situacao = excluded.situacao, atualizado_em = now()`,
  [col((p) => s(p.aam_codigo)), col((p) => nomeNormal(p.aam_nome)), col((p) => s(p.aam_celular || p.aam_whatsapp)), col((p) => m(p).nome || ""), col((p) => m(p).uf || s(p.aam_estado).toUpperCase()),
    col((p) => p.aam_situacao === "A" ? "Ativa" : p.aam_situacao === "B" ? "Bloqueada" : "Inativa")]);
}

// troca as peças de um lote de condicionais numa transação só e marca a assinatura com que foram baixadas
async function trocarItens(lote, itens) {
  const cli = await pool().connect();
  try {
    await cli.query("begin");
    const cods = lote.map((x) => x.codigo);
    await cli.query("delete from sorelly.dm_cond_item where condicional = any($1::text[])", [cods]);
    for (let i = 0; i < itens.length; i += 2000) {
      const l = itens.slice(i, i + 2000), col = (f) => l.map(f);
      await cli.query(`insert into sorelly.dm_cond_item (dm_id, condicional, item, produto, descricao, quantidade, valorun, qtdretorno, qtdvendido)
        select v.dm_id, v.condicional, v.item, v.produto, v.descricao, v.quantidade, v.valorun, v.qtdretorno, v.qtdvendido
        from unnest($1::bigint[], $2::text[], $3::text[], $4::text[], $5::text[], $6::numeric[], $7::numeric[], $8::numeric[], $9::numeric[])
          as v(dm_id, condicional, item, produto, descricao, quantidade, valorun, qtdretorno, qtdvendido)
        on conflict (dm_id) do update set condicional = excluded.condicional, item = excluded.item, produto = excluded.produto, descricao = excluded.descricao,
          quantidade = excluded.quantidade, valorun = excluded.valorun, qtdretorno = excluded.qtdretorno, qtdvendido = excluded.qtdvendido`,
      [col((x) => n(x.dm_id)), col((x) => s(x.afj_condicional)), col((x) => s(x.afj_item)), col((x) => s(x.afj_produto)), col((x) => s(x.afj_descricao)),
        col((x) => n(x.afj_quantidade)), col((x) => n(x.afj_valorun)), col((x) => n(x.afj_qtdretorno)), col((x) => n(x.afj_qtdvendido))]);
    }
    await cli.query("update sorelly.dm_cond c set itens_assinatura = v.a, itens_em = now() from unnest($1::text[], $2::text[]) as v(c, a) where c.codigo = v.c", [cods, lote.map((x) => x.assinatura)]);
    await cli.query("commit");
  } catch (e) { await cli.query("rollback").catch(() => {}); throw e; } finally { cli.release(); }
}

// trava simples: uma sincronização por vez (uma rodada que ficou presa libera sozinha em 6 minutos)
// (05/12/2026: aceita o nome da trava, para a base dos documentos usar a mesma peça com a chave 'trava_docs'; sem argumento, é a 'trava' de sempre)
export async function pegarTrava(chave = "trava", minutos = 6) {
  await consulta("insert into sorelly.dm_sync (chave, valor, em) values ($1, '{\"livre\":true}', now() - interval '1 hour') on conflict (chave) do nothing", [chave]);
  const r = await consulta("update sorelly.dm_sync set valor = '{\"livre\":false}', em = now() where chave = $1 and (valor->>'livre' = 'true' or em < now() - ($2::int * interval '1 minute')) returning chave", [chave, minutos]);
  return r.rowCount > 0;
}
export const soltarTrava = (chave = "trava") => consulta("update sorelly.dm_sync set valor = '{\"livre\":true}' where chave = $1", [chave]).catch(() => {});

export async function sincronizarCondicionais({ completa = false, orcamentoMs = 50000 } = {}) {
  const t0 = Date.now(), resto = () => orcamentoMs - (Date.now() - t0);
  if (!(await pegarTrava())) return { pulou: "outra sincronização em andamento" };
  const res = { completa, abertas: 0, novas: 0, mudaram: 0, fecharam: 0, condicionaisRecarregadas: 0, linhasDePecas: 0, pendentes: 0, produtosNovos: 0 };
  try {
    // 1. cabeçalhos de todas as abertas
    const abertas = await todasAsPaginas("dmafi", { filtro: { afi_status: "A" }, campos: CAMPOS_CAB }, 200);
    res.abertas = abertas.length;
    const atuais = new Map((await consulta("select codigo, assinatura, coalesce(xreposicao, '') || '|' || coalesce(obs, '') as extra from sorelly.dm_cond where status = 'A'")).rows.map((r) => [r.codigo, r]));
    const mudou = abertas.filter((x) => { const a = atuais.get(s(x.afi_codigo)); return !a || a.assinatura !== assinaturaCab(x) || a.extra !== extraCab(x); });
    res.novas = mudou.filter((x) => !atuais.has(s(x.afi_codigo))).length; res.mudaram = mudou.length - res.novas;
    await gravarCabecalhos(mudou);
    // 2. as que deixaram de estar abertas: situação real na DevMaster e peças fora da cópia
    const vivas = new Set(abertas.map((x) => s(x.afi_codigo))), sumiram = [...atuais.keys()].filter((c) => !vivas.has(c));
    for (let i = 0; i < sumiram.length; i += 100) {
      const l = sumiram.slice(i, i + 100), r = await consultarTabela("dmafi", { registros: 100, filtro: { afi_codigo: { in: l } }, campos: CAMPOS_CAB });
      await gravarCabecalhos(r.itens || []);
      const achou = new Set((r.itens || []).map((x) => s(x.afi_codigo)));
      const apagadas = l.filter((c) => !achou.has(c));
      if (apagadas.length) await consulta("update sorelly.dm_cond set status = 'X', atualizado_em = now() where codigo = any($1::text[])", [apagadas]);
      await consulta("delete from sorelly.dm_cond_item where condicional = any($1::text[])", [l]);
      await consulta("update sorelly.dm_cond set itens_assinatura = null, itens_em = null where codigo = any($1::text[])", [l]);
    }
    res.fecharam = sumiram.length;
    // 3. peças das condicionais novas ou alteradas (as mais novas primeiro); na conferência completa, também as baixadas há mais de 20 h
    const pend = (await consulta(`select codigo, assinatura from sorelly.dm_cond where status = 'A' and (itens_assinatura is distinct from assinatura`
      + (completa ? " or itens_em is null or itens_em < now() - interval '20 hours'" : "") + ") order by data desc nulls last")).rows;
    let feitas = 0;
    for (let i = 0; i < pend.length && resto() > 10000; i += LOTE_ITENS) {
      const lote = pend.slice(i, i + LOTE_ITENS);
      const its = await todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: lote.map((x) => x.codigo) } }, campos: CAMPOS_ITEM }, 400);
      await trocarItens(lote, its);
      feitas += lote.length; res.linhasDePecas += its.length;
    }
    res.condicionaisRecarregadas = feitas; res.pendentes = pend.length - feitas;
    // 4. estoque de todos os almoxarifados (só as faixas que mudaram)
    if (resto() > 15000) res.estoque = await sincronizarEstoque(completa);
    // 5. produtos: de madrugada o cadastro inteiro; nas outras rodadas, os cadastrados depois do último guardado e os que faltam para as peças e o estoque
    if (completa && resto() > 60000) { const todos = await todasAsPaginas("dmaaa", { campos: CAMPOS_PROD }, 200); await gravarProdutos(todos); res.produtosNovos += todos.length; }
    else {
      const ult = Number((await consulta("select coalesce(max(dm_id), 0) as m from sorelly.dm_produto")).rows[0].m);
      if (ult > 0 && resto() > 8000) { const r = await consultarTabela("dmaaa", { registros: 500, filtro: { dm_id: { gt: ult } }, campos: CAMPOS_PROD, ordem: "dm_id" }); await gravarProdutos(r.itens || []); res.produtosNovos += (r.itens || []).length; }
    }
    const faltam = (await consulta(`select x.produto from (select distinct produto from sorelly.dm_cond_item union select distinct produto from sorelly.dm_estoque) x
      left join sorelly.dm_produto p on p.codigo = x.produto where p.codigo is null and x.produto <> '' limit 5000`)).rows.map((r) => r.produto);
    await produtosPorCodigo(faltam, res, resto);
    // 6. clientes das condicionais abertas (nome, celular, cidade): os que faltam; de madrugada, todos
    const cliFaltam = (await consulta(`select distinct c.cliente from sorelly.dm_cond c left join sorelly.dm_cliente k on k.codigo = c.cliente
      where c.status = 'A' and c.cliente <> ''` + (completa ? "" : " and k.codigo is null"))).rows.map((r) => r.cliente);
    for (let i = 0; i < cliFaltam.length && resto() > 4000; i += 250) {
      const l = cliFaltam.slice(i, i + 250), r = await consultarTabela("dmaam", { registros: 500, filtro: { aam_codigo: { in: l } }, campos: CAMPOS_CLI });
      const achou = new Set((r.itens || []).map((p) => s(p.aam_codigo)));
      await gravarClientes((r.itens || []).concat(l.filter((c) => !achou.has(c)).map((c) => ({ aam_codigo: c, aam_nome: "" }))));
      res.clientes = (res.clientes || 0) + l.length;
    }
    // 7. nomes dos vendedores (dmaao)
    if (completa || !(await consulta("select 1 from sorelly.dm_sync where chave = 'vendedores'")).rowCount) {
      const mapa = await vendedores().catch(() => null);
      if (mapa && mapa.size) await consulta("insert into sorelly.dm_sync (chave, valor, em) values ('vendedores', $1::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = now()", [JSON.stringify(Object.fromEntries(mapa))]);
    }
    // 8. nomes dos almoxarifados (dmaae) e dos grupos (dmaad), uma consulta cada, para quem lê a cópia sem a DevMaster
    if (completa || !(await consulta("select 1 from sorelly.dm_sync where chave = 'almox'")).rowCount) {
      const al = await consultarTabela("dmaae", { registros: 100, campos: ["aae_codigo", "aae_descricao"] }).catch(() => null);
      if (al && al.itens && al.itens.length) await consulta("insert into sorelly.dm_sync (chave, valor, em) values ('almox', $1::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = now()",
        [JSON.stringify(Object.fromEntries(al.itens.map((x) => [s(x.aae_codigo), s(x.aae_descricao)])))]);
    }
    if (completa || !(await consulta("select 1 from sorelly.dm_sync where chave = 'grupos'")).rowCount) {
      const gr = await consultarTabela("dmaad", { registros: 200, campos: ["aad_codigo", "aad_descricao"] }).catch(() => null);
      if (gr && gr.itens && gr.itens.length) await consulta("insert into sorelly.dm_sync (chave, valor, em) values ('grupos', $1::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = now()",
        [JSON.stringify(Object.fromEntries(gr.itens.map((x) => [s(x.aad_codigo), s(x.aad_descricao)])))]);
    }
  } catch (e) {
    res.erro = (e && e.message) || String(e);
  } finally {
    res.ms = Date.now() - t0;
    await consulta("insert into sorelly.dm_sync (chave, valor, em) values ('ultima', $1::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = now()", [JSON.stringify(res)]).catch(() => {});
    if (!res.erro) await consulta("insert into sorelly.dm_sync (chave, valor, em) values ('ultima_ok', $1::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = now()", [JSON.stringify(res)]).catch(() => {});
    await soltarTrava();
  }
  return res;
}

export async function situacaoSincronizacao() {
  const r = await consulta("select chave, valor, em from sorelly.dm_sync where chave in ('ultima', 'ultima_ok')");
  const t = await consulta("select count(*) filter (where status = 'A') as abertas, count(*) filter (where status = 'A' and itens_assinatura is distinct from assinatura) as pendentes from sorelly.dm_cond");
  const o = Object.fromEntries(r.rows.map((x) => [x.chave, { em: x.em, ...x.valor }]));
  return { ultima: o.ultima || null, ultimaOk: o.ultima_ok || null, abertas: Number(t.rows[0].abertas), pendentes: Number(t.rows[0].pendentes),
    pecas: Number((await consulta("select count(*) as n from sorelly.dm_cond_item")).rows[0].n) };
}

// ── LEITURA (quem usa a cópia) ──
// cabeçalhos abertos de um cliente, no mesmo formato da DevMaster, e o horário da última sincronização que deu certo
export async function baseDoCliente(cliente) {
  const r = await consulta("select codigo, dm_id, cliente, vendedor, status, data, prevdevol, qtditens, valormerc, qtdvendido, qtdretitens, valorsaldo, dtfechamento, xreposicao, obs from sorelly.dm_cond where cliente = $1 and status = 'A'", [s(cliente)]);
  const ok = await consulta("select em from sorelly.dm_sync where chave = 'ultima_ok'");
  return { em: ok.rows[0] ? ok.rows[0].em : null, cabs: r.rows.map((x) => ({ dm_id: Number(x.dm_id), afi_codigo: x.codigo, afi_cliente: x.cliente, afi_vendedor: x.vendedor, afi_status: x.status, afi_data: x.data,
    afi_prevdevol: x.prevdevol, afi_qtditens: n(x.qtditens), afi_valormerc: n(x.valormerc), afi_qtdvendido: n(x.qtdvendido), afi_qtdretitens: n(x.qtdretitens), afi_valorsaldo: n(x.valorsaldo), afi_dtfechamento: x.dtfechamento,
    afi_xreposicao: x.xreposicao || "", afi_obs: x.obs || "" })) };
}
// das condicionais lidas ao vivo, quais têm as peças na cópia com a MESMA assinatura (podem ser lidas da cópia)
export async function validasNaBase(cabsAoVivo) {
  if (!cabsAoVivo.length) return new Set();
  const r = await consulta("select codigo, assinatura, itens_assinatura from sorelly.dm_cond where codigo = any($1::text[])", [cabsAoVivo.map((x) => s(x.afi_codigo))]);
  const m = new Map(r.rows.map((x) => [x.codigo, x]));
  return new Set(cabsAoVivo.filter((x) => { const b = m.get(s(x.afi_codigo)); return b && b.assinatura === assinaturaCab(x) && b.itens_assinatura === b.assinatura; }).map((x) => s(x.afi_codigo)));
}
// peças da cópia, no mesmo formato e na mesma ordem (dm_id) da DevMaster
export async function itensDaBase(codigos) {
  if (!codigos.length) return [];
  const r = await consulta("select dm_id, condicional, item, produto, descricao, quantidade, valorun, qtdretorno, qtdvendido from sorelly.dm_cond_item where condicional = any($1::text[]) order by dm_id", [codigos]);
  return r.rows.map((x) => ({ dm_id: Number(x.dm_id), afj_condicional: x.condicional, afj_item: x.item, afj_produto: x.produto, afj_descricao: x.descricao, afj_quantidade: n(x.quantidade), afj_valorun: n(x.valorun), afj_qtdretorno: n(x.qtdretorno), afj_qtdvendido: n(x.qtdvendido) }));
}
export async function produtosDaBase(codigos) {
  if (!codigos.length) return new Map();
  const r = await consulta("select codigo, grupo, codbarras from sorelly.dm_produto where codigo = any($1::text[])", [codigos]);
  return new Map(r.rows.map((x) => [x.codigo, { grupo: x.grupo || "", barras: x.codbarras || "" }]));
}
export async function gruposDaBase() {
  const r = await consulta("select valor from sorelly.dm_sync where chave = 'grupos'").catch(() => ({ rows: [] }));
  return r.rows[0] ? r.rows[0].valor : null;
}
