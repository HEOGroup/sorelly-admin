// Setor "Condicionais e estoque" (04/12/2026, Marcus: "controle geral das condicionais, tanto do atendimento interno quanto das representantes,
// assim paramos de puxar as condicionais para consultas e cobranças direto da DevMaster"; e o estoque de todos os almoxarifados, "em paralelo").
// Lê SÓ a base própria (src/server/condicionais-base.js, sincronizada com a DevMaster a cada 2 minutos em horário comercial). Nenhuma chamada à DevMaster aqui.
import { consulta } from "@/server/db";
import { VENDEDORES_SORELLY, representanteDe, tiposDasCondicionais } from "@/server/revendedoras";

const s = (v) => String(v == null ? "" : v).trim();
const n = (v) => Number(v) || 0;
const d10 = (v) => s(v).slice(0, 10);
const bonito = (d) => s(d).toLowerCase().replace(/(^|\s)(?!de\s|do\s|da\s)(\S)/g, (m, a, b) => a + b.toUpperCase());

async function lerSync(chaves) {
  const r = await consulta("select chave, valor, em from sorelly.dm_sync where chave = any($1::text[])", [chaves]);
  return Object.fromEntries(r.rows.map((x) => [x.chave, { valor: x.valor, em: x.em }]));
}
const origemDe = (vend) => VENDEDORES_SORELLY.includes(vend) ? "Atendimento interno" : vend === "91" ? "Encomenda" : vend === "04" ? "Expositor" : "Representante";

// todas as condicionais abertas, com o cliente, o vendedor, a origem (interno ou representante) e o tipo (kit principal, kit novo, reposição, expositor, encomenda)
export async function listaCondicionais() {
  const [r, sy] = await Promise.all([
    consulta(`select c.codigo, c.cliente, c.vendedor, c.data, c.prevdevol, c.qtditens, c.valormerc, c.valorsaldo, c.xreposicao, c.obs,
      k.nome, k.celular, k.cidade, k.uf, k.situacao from sorelly.dm_cond c left join sorelly.dm_cliente k on k.codigo = c.cliente where c.status = 'A'`),
    lerSync(["ultima_ok", "vendedores"]),
  ]);
  const vend = (sy.vendedores && sy.vendedores.valor) || {};
  const porCli = new Map();
  r.rows.forEach((x) => { const o = { afi_codigo: x.codigo, afi_cliente: x.cliente, afi_vendedor: x.vendedor, afi_data: x.data, afi_prevdevol: x.prevdevol, afi_qtditens: n(x.qtditens), afi_xreposicao: x.xreposicao || "", x };
    (porCli.get(x.cliente) || porCli.set(x.cliente, []).get(x.cliente)).push(o); });
  const itens = [];
  porCli.forEach((lista) => {
    const tipos = tiposDasCondicionais(lista), rep = representanteDe(lista);
    lista.forEach(({ x }) => {
      const prev = d10(x.prevdevol), semPrev = !prev || Number(prev.slice(0, 4)) >= 2100;
      itens.push({ id: x.codigo, cliente: x.cliente, nome: x.nome || "", celular: x.celular || "", cidade: x.cidade ? x.cidade + (x.uf ? " / " + x.uf : "") : "", situacao: x.situacao || "",
        vendedor: vend[x.vendedor] || x.vendedor, origem: origemDe(x.vendedor), tipo: tipos.get(x.codigo) || "", representante: rep ? (vend[rep] || rep) : "",
        emissao: d10(x.data), previsao: semPrev ? "" : prev, pecas: n(x.qtditens), valor: n(x.valormerc), saldo: n(x.valorsaldo), obs: s(x.obs) });
    });
  });
  itens.sort((a, b) => (b.emissao || "").localeCompare(a.emissao || "") || a.id.localeCompare(b.id));
  return { em: sy.ultima_ok ? sy.ultima_ok.em : null, total: itens.length, itens };
}

// peças de UMA condicional (da cópia), com o nome do grupo
export async function pecasDaCondicional(codigo) {
  const [r, sy] = await Promise.all([
    consulta(`select i.dm_id, i.produto, coalesce(nullif(p.descricao, ''), i.descricao) as descricao, p.grupo, p.codbarras, i.quantidade, i.valorun, i.qtdretorno, i.qtdvendido
      from sorelly.dm_cond_item i left join sorelly.dm_produto p on p.codigo = i.produto where i.condicional = $1 order by i.dm_id`, [s(codigo)]),
    lerSync(["grupos"]),
  ]);
  const gr = (sy.grupos && sy.grupos.valor) || {};
  return { codigo: s(codigo), itens: r.rows.map((x) => ({ id: String(x.dm_id), codigo: x.produto, barras: x.codbarras || "", descricao: s(x.descricao), grupo: x.grupo ? bonito(gr[x.grupo] || "Grupo " + x.grupo) : "",
    qtd: n(x.quantidade), valor: n(x.valorun), total: n(x.quantidade) * n(x.valorun), voltou: n(x.qtdretorno), vendido: n(x.qtdvendido) })) };
}

// ESTOQUE de todos os almoxarifados + o que está fora em condicional (interno e representantes), por produto.
// Linha compacta (lista, não objeto) para a resposta caber: [código, descrição, grupo, preço, custo, referência do fornecedor, saldos por almoxarifado (na ordem de "almox"), interno, representantes]
export async function estoqueGeral() {
  const [est, cond, prod, sy] = await Promise.all([
    consulta("select produto, almox, sum(saldo) as saldo from sorelly.dm_estoque group by 1, 2"),
    consulta(`select i.produto, sum(case when c.vendedor = any($1::text[]) then greatest(i.quantidade - i.qtdretorno - i.qtdvendido, 0) else 0 end) as interno,
      sum(case when c.vendedor = any($1::text[]) then 0 else greatest(i.quantidade - i.qtdretorno - i.qtdvendido, 0) end) as rep
      from sorelly.dm_cond_item i join sorelly.dm_cond c on c.codigo = i.condicional where c.status = 'A' group by 1`, [VENDEDORES_SORELLY]),
    consulta(`select codigo, descricao, grupo, precobase, precovenda, custopadrao, codrefforn from sorelly.dm_produto
      where codigo in (select produto from sorelly.dm_estoque union select produto from sorelly.dm_cond_item)`),
    lerSync(["estoque_ok", "almox", "grupos"]),
  ]);
  const nomesAlmox = (sy.almox && sy.almox.valor) || {}, gr = (sy.grupos && sy.grupos.valor) || {};
  const almox = [...new Set(est.rows.map((x) => x.almox).concat(Object.keys(nomesAlmox)))].sort();
  const ia = new Map(almox.map((a, i) => [a, i]));
  const mapa = new Map();
  const linha = (cod) => mapa.get(cod) || mapa.set(cod, { saldos: almox.map(() => 0), interno: 0, rep: 0 }).get(cod);
  est.rows.forEach((x) => { linha(x.produto).saldos[ia.get(x.almox)] += n(x.saldo); });
  cond.rows.forEach((x) => { const l = linha(x.produto); l.interno = n(x.interno); l.rep = n(x.rep); });
  const pr = new Map(prod.rows.map((x) => [x.codigo, x]));
  const linhas = [];
  mapa.forEach((l, cod) => {
    if (!l.interno && !l.rep && l.saldos.every((v) => !v)) return;
    const p = pr.get(cod) || {};
    linhas.push([cod, s(p.descricao), p.grupo ? bonito(gr[p.grupo] || "Grupo " + p.grupo) : "", n(p.precovenda) || n(p.precobase), n(p.custopadrao), s(p.codrefforn)].concat(l.saldos, [l.interno, l.rep]));
  });
  linhas.sort((a, b) => a[0].localeCompare(b[0]));
  return { em: sy.estoque_ok ? sy.estoque_ok.em : null, almox: almox.map((a) => ({ cod: a, nome: bonito(nomesAlmox[a] || "Almoxarifado " + a) })), total: linhas.length, linhas };
}
