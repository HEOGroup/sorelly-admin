// Montar kit › Recomendação de composição (04/12/2026, Marcus): o que a revendedora realmente VENDEU, por tipo de peça, nos últimos até 4 acertos (DevMaster, só leitura).
// Fonte: vendas (dmach, por cliente) e itens das vendas (dmaci). Venda cancelada, item cancelado, brinde (S009), premiação (S011), indicação (S007) e remessa de troca (S006) ficam de fora,
// a mesma regra de aneisVendidos (encomendas-vendas.js). Vendas do mesmo dia contam como um acerto. A classificação por tipo e a conta ficam em domain/composicao-kit.js (testável à parte).
// Duas leituras na DevMaster por revendedora (vendas e itens), guardadas por 10 minutos. O preço de referência por tipo vem de uma amostra das últimas vendas, relida uma vez por dia.
import { consultarTabela, todasAsPaginas } from "./devmaster2.js";
import { classificarItem, resumoVendas } from "../apps/montagem/domain/composicao-kit.js";

const G = globalThis;
const TTL = 10 * 60 * 1000, TTL_PRECO = 24 * 60 * 60 * 1000, MESES = 8, MAX_ACERTOS = 4, MAX_GUARDADAS = 300;
const NAO_VENDA = new Set(["S009", "S011", "S007", "S006"]);
const CAMPOS_ITEM = ["aci_venda", "aci_produto", "aci_descricao", "aci_quantidade", "aci_valorun", "aci_cancelado", "aci_tes"];
const codigo = (c) => { const d = String(c == null ? "" : c).replace(/\D/g, ""); return d ? d.padStart(6, "0") : ""; };
const vendido = (it) => it.aci_cancelado !== "S" && !NAO_VENDA.has(String(it.aci_tes || "").trim()) && Number(it.aci_quantidade) > 0;

// Dinheiro (preço e valor): só a Diretoria e a supervisão da montagem (regra em valores-montagem.js). A conta de quem pede decide; o "Atuar como" não existe no servidor.
export { veValoresMontagem } from "./valores-montagem.js";

// preço médio de venda por tipo, numa amostra das 1.500 últimas peças vendidas (só para o valor estimado do kit; não muda preço de nada)
async function precosDeReferencia() {
  const c = G.__sorellyCompPrecos;
  if (c && Date.now() - c.em < TTL_PRECO) return c.dados;
  if (c && c.lendo) return c.lendo;
  const lendo = (async () => {
    const soma = {}, n = {};
    for (let pagina = 0; pagina < 3; pagina++) {
      const r = await consultarTabela("dmaci", { pagina, registros: 500, ordem: "dm_id desc", campos: CAMPOS_ITEM, filtro: { aci_tes: "S001", aci_cancelado: "N" } });
      r.itens.forEach((it) => { const k = classificarItem(it.aci_produto, it.aci_descricao).tipo, v = Number(it.aci_valorun) || 0, q = Number(it.aci_quantidade) || 0; if (!k || v <= 0 || q <= 0) return; soma[k] = (soma[k] || 0) + v * q; n[k] = (n[k] || 0) + q; });
      if (r.registros < 500) break;
    }
    const dados = {};
    Object.keys(soma).forEach((k) => { if (n[k] >= 10) dados[k] = Math.round(soma[k] / n[k] * 100) / 100; });
    G.__sorellyCompPrecos = { em: Date.now(), dados };
    return dados;
  })().catch(() => { G.__sorellyCompPrecos = c && c.dados ? { em: c.em, dados: c.dados } : null; return (c && c.dados) || null; });
  G.__sorellyCompPrecos = { em: c ? c.em : 0, dados: c ? c.dados : null, lendo };
  return lendo;
}

// PREÇO DE LISTA E CUSTO POR TIPO (03/12/2026, Marcus: o valor aprovado do kit é teto absoluto). Fonte: itens das condicionais (dmafj), onde afj_valorun = preço de VENDA de lista
// e afj_custoprod = CUSTO de aquisição. (O aci_valorun das vendas vem líquido da comissão e não serve como preço de lista.)
// "dela" = peças que a empresa mandou para ESTA revendedora nas últimas condicionais (o nível de preço do kit dela); com menos de MIN_DELA peças do tipo vale a "rede" (amostra das últimas peças enviadas).
const CAMPOS_COND = ["afj_condicional", "afj_produto", "afj_descricao", "afj_quantidade", "afj_valorun", "afj_custoprod"], MIN_DELA = 5, MIN_REDE = 10, MAX_COND = 6;
function porTipo(itens) {
  const a = {};
  itens.forEach((it) => { const k = classificarItem(it.afj_produto, it.afj_descricao).tipo, v = Number(it.afj_valorun) || 0, q = Number(it.afj_quantidade) || 0, c = Number(it.afj_custoprod) || 0; if (!k || v <= 0 || q <= 0) return;
    const g = a[k] || (a[k] = { lista: 0, custo: 0, n: 0, nCusto: 0 }); g.lista += v * q; g.n += q; if (c > 0) { g.custo += c * q; g.nCusto += q; } });
  return a;
}
async function precosDaRede() {
  const c = G.__sorellyCompLista;
  if (c && c.dados && Date.now() - c.em < TTL_PRECO) return c.dados;
  if (c && c.lendo) return c.lendo;
  const lendo = (async () => {
    let itens = [];
    for (let pagina = 0; pagina < 4; pagina++) { const r = await consultarTabela("dmafj", { pagina, registros: 500, ordem: "dm_id desc", campos: CAMPOS_COND }); itens = itens.concat(r.itens); if (r.registros < 500) break; }
    const dados = porTipo(itens);
    G.__sorellyCompLista = { em: Date.now(), dados };
    return dados;
  })().catch((e) => { G.__sorellyCompLista = c && c.dados ? { em: c.em, dados: c.dados } : null; if (c && c.dados) return c.dados; throw e; });
  G.__sorellyCompLista = { em: c ? c.em : 0, dados: c ? c.dados : null, lendo };
  return lendo;
}
async function precosDeLista(c) {
  const de = new Date(); de.setMonth(de.getMonth() - MESES);
  const conds = await todasAsPaginas("dmafi", { filtro: { afi_cliente: c, afi_data: { gte: `${de.toISOString().slice(0, 10)}T00:00:00` } }, campos: ["afi_codigo", "afi_data"] }, 2);
  const codigos = conds.sort((a, b) => String(b.afi_data || "").localeCompare(String(a.afi_data || ""))).slice(0, MAX_COND).map((x) => String(x.afi_codigo));
  const dela = codigos.length ? porTipo(await todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: codigos } }, campos: CAMPOS_COND }, 4)) : {};
  const rede = await precosDaRede(), lista = {}, custo = {};
  new Set([...Object.keys(dela), ...Object.keys(rede)]).forEach((k) => {
    const d = dela[k], r = rede[k], g = d && d.n >= MIN_DELA ? d : r && r.n >= MIN_REDE ? r : null; if (!g) return;
    lista[k] = { v: Math.round(g.lista / g.n * 100) / 100, n: g.n, fonte: g === d ? "dela" : "rede" };
    if (g.nCusto > 0) custo[k] = Math.round(g.custo / g.nCusto * 100) / 100;
  });
  return { lista, custo, condicionais: codigos.length };
}

// vendas da revendedora por tipo de peça (resumoVendas) + preços de referência. comValores=false tira todo dinheiro da resposta.
export async function vendasPorTipo(cod, { comValores = false } = {}) {
  const c = codigo(cod);
  if (!c) throw Object.assign(new Error("Informe o código da revendedora."), { statusCode: 400 });
  const mapa = G.__sorellyCompVendas || (G.__sorellyCompVendas = new Map());
  let g = mapa.get(c);
  if (!g || !g.pl || !g.v3 || Date.now() - g.em > TTL) {   // sem preço de lista guardado (leitura falhou): lê de novo no próximo pedido
    const de = new Date(); de.setMonth(de.getMonth() - MESES);
    const vendas = await todasAsPaginas("dmach", { filtro: { ach_cliente: c, ach_emissao: { gte: `${de.toISOString().slice(0, 10)}T00:00:00` } }, campos: ["ach_codigo", "ach_emissao", "ach_datacanc"] }, 2);
    const dia = new Map();
    vendas.forEach((v) => { const d = String(v.ach_datacanc || ""); if (d && !/^(0001|1899|1900)/.test(d)) return; dia.set(String(v.ach_codigo), String(v.ach_emissao || "").slice(0, 10)); });
    const codigos = [...dia.keys()].slice(-100);
    const itens = codigos.length ? await todasAsPaginas("dmaci", { filtro: { aci_venda: { in: codigos } }, campos: CAMPOS_ITEM }, 6) : [];
    const lista = itens.filter(vendido).map((it) => ({ d: dia.get(String(it.aci_venda)) || "", c: String(it.aci_produto || ""), t: String(it.aci_descricao || ""), q: Number(it.aci_quantidade) || 0, v: Number(it.aci_valorun) || 0 }));
    let pl = null; try { pl = await precosDeLista(c); } catch (e) { pl = null; }   // sem preço de lista a tela não libera a montagem; as vendas continuam lidas
    g = { em: Date.now(), resumo: resumoVendas(lista, MAX_ACERTOS), vendasLidas: codigos.length, pl, v3: true };
    if (mapa.size >= MAX_GUARDADAS) mapa.delete(mapa.keys().next().value);
    mapa.set(c, g);
  }
  const resumo = JSON.parse(JSON.stringify(g.resumo));
  Object.keys(resumo.tipos).forEach((k) => { const t = resumo.tipos[k]; t.itens = t.itens.slice(0, 6); if (!comValores) { delete t.valor; delete t.pecasComValor; } });
  resumo.semLinha.itens = resumo.semLinha.itens.slice(0, 6);
  return { cod: c, lidoEm: new Date(g.em).toISOString(), meses: MESES, vendasLidas: g.vendasLidas, vendas: resumo, precos: comValores ? await precosDeReferencia() : null, comValores,
    // preço de lista por tipo: vai para toda a montagem (a montadora vê o valor do kit desde 03/12/2026). Custo de aquisição: só Diretoria e supervisão.
    precoLista: g.pl ? g.pl.lista : null, custoTipo: comValores && g.pl ? g.pl.custo : null };
}
