export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Condicionais ABERTAS de uma revendedora, com todas as peças (05/11/2026, Marcus: "tudo que é fake sai, puxa da DevMaster"). Só leitura, API 2.
//   GET /api/representante/condicionais?cod=010571  -> {cod, total, condicionais:[{numero, emissao, previsao, vendedor, pecas, valor, grupos:[{cod, nome, itens:[{codigo, desc, valor, qtd}]}]}]}
// Mesmo formato que o app já usa na conferência das peças (grupos → itens). Expositor (vendedor 04 / previsão no ano 3000) e Encomenda (91) ficam de fora: não entram na contagem do kit.
import { erro, json, rota } from "@/server/http";
import { consultarTabela, todasAsPaginas } from "@/server/devmaster2";
import { nomeNormal, vendedores } from "@/server/revendedoras";
import { codigosDe } from "@/server/rep-codigos";
import { consulta } from "@/server/db";
import { CAMPOS_CAB, baseDoCliente, gruposDaBase, itensDaBase, produtosDaBase, validasNaBase } from "@/server/condicionais-base";
// BASE PRÓPRIA (04/12/2026, Marcus): o cabeçalho das condicionais continua vindo AO VIVO da DevMaster (1 consulta rápida). As peças vêm da cópia sincronizada
// (src/server/condicionais-base.js) quando a assinatura da condicional bate com a da cópia; senão, da DevMaster. Com a DevMaster fora do ar, usa a cópia inteira e devolve daBase (horário).

const GRUPOS = { "01": "Anéis", "02": "Brincos", "04": "Colares", "06": "Pulseiras", "07": "Tornozeleiras", "08": "Suporte", "11": "Religiosos", "14": "Material de uso geral", "16": "Sorelly Premium", "19": "Brincos Select", "30": "Brinco Duo", "42": "Anéis Select", "45": "Bracelete", BD: "Collection" };
const sem = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const d10 = (v) => String(v || "").slice(0, 10);

export const GET = rota(async (req, { eu, url }) => {
  // A revendedora nova ainda não tem o código no sistema: a ligação com a DevMaster é pelo CPF (aam_cpfcnpj, só números). Também aceita ?cod=.
  let cod = url.searchParams.get("cod") || "";
  const cpf = String(url.searchParams.get("cpf") || "").replace(/\D/g, "");
  // ?nova=KNLK... (03/12/2026, kit novo chegava "zerado" na entrega): o kit novo ainda sem código/CPF no Admin usa o código gravado no cadastro dele em Kits novos (kndados r_<id>.dm.cod)
  const nova = String(url.searchParams.get("nova") || "").replace(/^KN/, "");
  if (!cod && !cpf && /^[A-Za-z0-9_-]{3,40}$/.test(nova)) {
    const r = await consulta("select conteudo->$1->'dm'->>'cod' as cod from sorelly.estado_modulo where modulo = 'kndados'", ["r_" + nova]);
    cod = String((r.rows[0] && r.rows[0].cod) || "").replace(/\D/g, "");
    if (!cod) return json({ cod: null, total: 0, condicionais: [], aviso: "Esse kit novo ainda não foi cadastrado na DevMaster: avise o setor Kits novos." });
  }
  if (!cod && cpf) {
    if (cpf.length !== 11) return erro("CPF inválido: precisa ter 11 números.", 400);
    const ach = await consultarTabela("dmaam", { registros: 5, filtro: { aam_cpfcnpj: cpf }, campos: ["aam_codigo", "aam_nome"] });
    if (!ach.itens.length) return json({ cpf: "***" + cpf.slice(-4), cod: null, total: 0, condicionais: [], aviso: "Nenhum cliente com esse CPF na DevMaster." });
    if (ach.itens.length > 1) return json({ cpf: "***" + cpf.slice(-4), cod: null, total: 0, condicionais: [], aviso: "Mais de um cliente com esse CPF na DevMaster: avise o Cadastro." });
    cod = String(ach.itens[0].aam_codigo).trim();
  }
  if (!/^\d{1,10}$/.test(cod)) return erro("Informe ?cpf=11 números ou ?cod=código da revendedora.", 400);
  let cods, daBase = null;
  try { cods = await todasAsPaginas("dmafi", { filtro: { afi_cliente: cod, afi_status: "A" }, campos: CAMPOS_CAB }); }
  catch (e) { const b = await baseDoCliente(cod).catch(() => null); if (!b || !b.em) throw e; cods = b.cabs; daBase = b.em; }
  // CONDICIONAL FECHADA NO MEIO DO ACERTO (07/12/2026, Anne: Tatiane 095845 e Luana 096243 fechadas na DevMaster antes de ela finalizar; a condicional sumia e o acerto travava):
  // a condicional escolhida num atendimento ainda ABERTO desta revendedora continua na lista, mesmo fechada (status F) na DevMaster. Só leitura.
  // 23/12/2026 (Lucas, Tamara 009772): só vale para atendimento mexido nos últimos 7 dias. Um rascunho de 27/11 nunca finalizado trazia de volta a 095529 (fechada
  // na DevMaster) com a bipagem velha. Rascunho parado há mais tempo: a fechada sai da lista e a tela limpa o acerto velho (condsDeOutra).
  // 24/12/2026 (Leonardo, Luzia 001509: "condicional antiga que já foi fechada na DevMaster nem deveria aparecer"): a fechada só fica se FECHOU durante o acerto,
  // ou seja, no dia em que o rascunho começou ou depois (afi_dtfechamento >= criado_em). 094845 e 095217 fecharam em 27/11 e voltavam no acerto de 24/12 porque
  // um rascunho de novembro, nunca finalizado, foi aberto de novo. ?kit=<id> (a tela do acerto manda): só conta o rascunho desse kit. Sem ?kit=, vale o rascunho mais novo.
  const kitQ = String(url.searchParams.get("kit") || "").trim(), kitOk = /^[A-Za-z0-9_-]{3,40}$/.test(kitQ) ? kitQ : "";
  const doAtend = (await consulta(`select x.n, to_char(max(x.desde), 'YYYY-MM-DD') as desde from (select jsonb_array_elements_text(coalesce(r.dados->'acertoForm'->'condicionaisSelecionadas', '[]'::jsonb)) as n,
    (r.criado_em at time zone 'America/Sao_Paulo')::date as desde from sorelly.rascunho_rep r join sorelly.estado_item k on k.modulo = 'rpo' and k.chave = 'k_' || r.kit_id
    where r.finalizado_em is null and r.atualizado_em > now() - interval '7 days' and k.valor->>'codRev' = $1 and ($2 = '' or r.kit_id = $2)) x group by x.n`, [cod, kitOk]).catch(() => ({ rows: [] }))).rows
    .map((x) => ({ n: String(x.n), desde: String(x.desde || "") })).filter((x) => /^\d{1,10}$/.test(x.n) && /^\d{4}-\d{2}-\d{2}$/.test(x.desde) && !cods.some((c) => String(c.afi_codigo).trim() === x.n));
  if (doAtend.length) {
    const fech = daBase ? [] : await todasAsPaginas("dmafi", { filtro: { afi_codigo: { in: doAtend.map((x) => x.n) } }, campos: CAMPOS_CAB }).catch(() => []);
    fech.filter((c) => { const a = doAtend.find((x) => x.n === String(c.afi_codigo).trim());
      return a && String(c.afi_cliente || "").trim() === cod && c.afi_status === "F" && d10(c.afi_dtfechamento) >= a.desde; }).forEach((c) => cods.push(c));
  }
  const kits = cods.filter((x) => x.afi_vendedor !== "04" && x.afi_vendedor !== "91" && Number(String(x.afi_prevdevol || "0").slice(0, 4)) < 2100);
  const mapa = await vendedores().catch((e) => { if (daBase) return new Map(); throw e; });
  // A representante só vê revendedora com condicional no vendedor dela; a Diretoria vê todas.
  if (eu.repCod ? (kits.length && !kits.some((x) => codigosDe(eu).includes(x.afi_vendedor))) : (eu.perfil !== "ADMIN" && kits.length && !kits.some((x) => sem(mapa.get(x.afi_vendedor)).split(" ")[0] === sem(eu.nome).split(" ")[0]))) return erro("Essa revendedora não é da sua carteira.", 403);
  // ?recente=1: só o kit mais novo (o que está sendo ENTREGUE). A revendedora costuma ter o kit anterior ainda aberto até o acerto; esse não entra na conferência do kit novo.
  // 17/12/2026 (Thalita, Lorayne 006413): o kit novo pode sair em MAIS DE UMA condicional (099785 com 103 peças e 099789 com 3, emitidas no mesmo dia, 8 minutos depois).
  // Só a mais nova entrava e a entrega mostrava 3 peças. Agora entram todas do mesmo kit: emitidas no mesmo dia, com a mesma devolução e o mesmo tipo (reposição ou não) da mais nova.
  if (url.searchParams.get("recente") === "1" && kits.length) {
    kits.sort((a, b) => String(b.afi_data).localeCompare(String(a.afi_data)));
    const n0 = kits[0], mesmoKit = (c) => d10(c.afi_data) === d10(n0.afi_data) && d10(c.afi_prevdevol) === d10(n0.afi_prevdevol) && String(c.afi_xreposicao || "") === String(n0.afi_xreposicao || "");
    const doKit = kits.filter(mesmoKit); kits.splice(0, kits.length, ...doKit);
  }
  const numeros = kits.map((x) => x.afi_codigo);
  const resumo = url.searchParams.get("resumo") === "1";   // ?resumo=1: só número, peças, valor e previsão (sem a lista de peças): é o que o acerto usa para saber quais condicionais voltam
  // peças: da cópia quando a condicional não mudou desde a última sincronização (ou com a DevMaster fora do ar); o resto, ao vivo
  const produto = String(url.searchParams.get("produto") || "").trim().toUpperCase(), querProduto = /^[A-Z0-9]{3,12}$/.test(produto) && numeros.length > 0;
  let itens = [];
  if (numeros.length && (!resumo || querProduto)) {
    const valida = daBase ? new Set(numeros) : await validasNaBase(kits).catch(() => new Set());
    const daCopia = numeros.filter((x) => valida.has(x)), aoVivo = numeros.filter((x) => !valida.has(x));
    const [ib, iv] = await Promise.all([itensDaBase(daCopia).catch(() => null),
      aoVivo.length ? todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: aoVivo } }, campos: ["dm_id", "afj_condicional", "afj_produto", "afj_descricao", "afj_quantidade", "afj_valorun"] }) : []]);
    const ib2 = ib || (daCopia.length ? await todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: daCopia } }, campos: ["dm_id", "afj_condicional", "afj_produto", "afj_descricao", "afj_quantidade", "afj_valorun"] }) : []);   // cópia indisponível: tudo ao vivo
    itens = ib2.concat(iv).sort((a, b) => (Number(a.dm_id) || 0) - (Number(b.dm_id) || 0));
  }
  // ?produto=MP0063: quantas unidades desse produto há em cada condicional aberta (kit apoio de Natal, 24/11/2026); só leitura
  const qtdProduto = new Map();
  if (querProduto) itens.filter((i) => String(i.afj_produto || "").trim().toUpperCase() === produto).forEach((i) => qtdProduto.set(i.afj_condicional, (qtdProduto.get(i.afj_condicional) || 0) + (Number(i.afj_quantidade) || 0)));
  if (resumo) itens = [];
  const prods = [...new Set(itens.map((i) => String(i.afj_produto || "").trim()))], grupoDe = new Map(), barrasDe = new Map();
  const pb = await produtosDaBase(prods).catch(() => new Map());
  pb.forEach((v, k) => { grupoDe.set(k, v.grupo); barrasDe.set(k, v.barras); });
  const semCopia = prods.filter((p) => !pb.has(p));
  for (let i = 0; i < semCopia.length; i += 100) {
    // aaa_codbarras = número do código de barras da etiqueta (24/11/2026, Marcus: a representante bipa a etiqueta e o sistema acha a peça; conferido em 7 peças)
    const r = await consultarTabela("dmaaa", { registros: 100, filtro: { aaa_codigo: { in: semCopia.slice(i, i + 100) } }, campos: ["aaa_codigo", "aaa_grupo", "aaa_codbarras"] }).catch((e) => { if (daBase) return { itens: [] }; throw e; });
    (r.itens || []).forEach((x) => { grupoDe.set(String(x.aaa_codigo).trim(), String(x.aaa_grupo || "").trim()); barrasDe.set(String(x.aaa_codigo).trim(), String(x.aaa_codbarras || "").trim()); });
  }
  // nome do grupo = descrição oficial da DevMaster (dmaad), guardada na cópia; ao vivo só se a cópia não tiver; o mapa fixo GRUPOS fica só de reserva (29/11/2026)
  const oficial = new Map(), bonito = (d) => d.toLowerCase().replace(/(^|\s)(?!de\s|do\s|da\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
  const gb = await gruposDaBase().catch(() => null);
  if (gb) Object.entries(gb).forEach(([k, d]) => { if (String(d || "").trim()) oficial.set(k, bonito(String(d).trim())); });
  else try {
    const gr = await consultarTabela("dmaad", { registros: 200, campos: ["aad_codigo", "aad_descricao"] });
    (gr.itens || []).forEach((x) => { const d = String(x.aad_descricao || "").trim(); if (d) oficial.set(String(x.aad_codigo).trim(), bonito(d)); });
  } catch { /* sem a tabela de grupos: usa o mapa de reserva */ }
  const condicionais = kits.sort((a, b) => String(b.afi_data).localeCompare(String(a.afi_data))).map((c) => {
    const por = new Map();
    itens.filter((i) => i.afj_condicional === c.afi_codigo).forEach((i) => {
      const codigo = String(i.afj_produto || "").trim(), g = grupoDe.get(codigo) || "00";
      if (!por.has(g)) por.set(g, { cod: g, nome: oficial.get(g) || GRUPOS[g] || "Grupo " + g, itens: [] });
      // a DevMaster grava uma linha por peça: o mesmo código em duas linhas da mesma condicional soma a quantidade (25/11/2026)
      const igual = por.get(g).itens.find((x) => x.codigo === codigo);
      if (igual) { igual.qtd += Number(i.afj_quantidade) || 0; return; }
      por.get(g).itens.push({ codigo, barras: barrasDe.get(codigo) || "", desc: nomeNormal(String(i.afj_descricao || "").trim()).toUpperCase(), valor: Number(i.afj_valorun) || 0, qtd: Number(i.afj_quantidade) || 0 });
    });
    return { numero: c.afi_codigo, emissao: d10(c.afi_data), previsao: d10(c.afi_prevdevol), vendedor: mapa.get(c.afi_vendedor) || c.afi_vendedor, pecas: Number(c.afi_qtditens) || 0, valor: Number(c.afi_valormerc) || 0, produtoQtd: qtdProduto.get(c.afi_codigo) || 0, grupos: [...por.values()].sort((a, b) => a.cod.localeCompare(b.cod)) };
  });
  return json({ cod, total: condicionais.length, condicionais, daBase: daBase ? new Date(daBase).toISOString() : null });
});
