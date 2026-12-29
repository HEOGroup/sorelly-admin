// COMISSÕES DAS REPRESENTANTES NA DEVMASTER (29/12/2026, Marcus). SÓ LEITURA. É a DevMaster que paga a comissão hoje: esta leitura mostra o que já foi pago, o que está em título e o que ainda não tem título.
//   dmadc = comissão por venda (adc_ctpagnum = número do título) · dmabe prefixo CMS = título a pagar · dmaao = vendedor e o fornecedor dele · dmafi = condicionais (ligam a venda ao atendimento do Admin).
// O título de previsão do mês não tem comissão ligada nem vendedor: não entra.
import { todasAsPaginas } from "@/server/devmaster2";
import { nomeNormal } from "@/server/revendedoras";
import { numero } from "@/apps/montagem/domain/acerto-condicionais";

const s = (v) => String(v ?? "").trim(), d10 = (v) => s(v).slice(0, 10), r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
export const menosDias = (d, n) => new Date(Date.parse(d + "T12:00:00Z") - n * 864e5).toISOString().slice(0, 10);
const partes = (l, n) => { const o = []; for (let i = 0; i < l.length; i += n) o.push(l.slice(i, i + n)); return o; }, par = async (ls, f) => { const o = []; for (const g of partes(ls, 5)) o.push(...(await Promise.all(g.map(f))).flat()); return o; };
const tipoDe = (x) => { const o = s(x.adc_obs).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase(), p = s(x.adc_prefixo); return p === "KM" || p === "EST" ? "combustivel" : /DEVOLUCAO SEM VENDA/.test(o) ? "minima" : /DIFERENCA TAXA MINIMA|COMISSAO MINIMA/.test(o) ? "diferenca" : p === "CND" || /KIT NOVO|RETORNANDO|REPOSICAO/.test(o) ? "kit" : p === "ORC" || p === "002" ? "venda" : "outro"; };
// Função pura: as tabelas lidas → o que a tela usa
// em = títulos a receber das vendas: a data da VENDA. A data da comissão de cartão e link é a da parcela, 30 dias depois, e ligaria a comissão da venda anterior ao atendimento de agora (29/12/2026).
export function agrupar({ dc, ti, ao, em }, data) {
  const titulos = {}, vendedores = {}, porForn = {}, g = {}, venda = em && {}; (em || []).forEach((x) => { const k = s(x.abg_prefixo) + "|" + numero(x.abg_numero), d = d10(x.abg_emissao); if (!venda[k] || d < venda[k]) venda[k] = d; });
  ao.forEach((x) => { const f = s(x.aao_fornecedor); vendedores[s(x.aao_codigo)] = f; if (f && !porForn[f]) porForn[f] = s(x.aao_codigo); });
  dc.forEach((x) => { const p = s(x.adc_prefixo), t = numero(x.adc_ctpagnum), k = [p, s(x.adc_titulo), s(x.adc_cliente), s(x.adc_vendedor)].join("|"), y = g[k] = g[k] || { cli: s(x.adc_cliente), doc: numero(x.adc_titulo), vend: s(x.adc_vendedor), data: d10(x.adc_datacomiss), um: false, base: 0, valor: 0, tipos: [], tits: {}, sem: 0, min: 0, depois: 0 };   // sem título: sem = devida até esta data · min = taxa mínima da DevMaster (o Admin não tem essa regra) · depois = parcela que ainda vai vencer
    if (d10(x.adc_datacomiss) < y.data) y.data = d10(x.adc_datacomiss); if (numero(x.adc_parcela) === "1" || !(p === "ORC" || p === "002")) y.um = true; const tp = tipoDe(x); if (!y.tipos.includes(tp)) y.tipos.push(tp);
    y.valor += +x.adc_comissao || 0; if (tp === "venda") y.base += +x.adc_valorbase || 0; if (t) y.tits[t] = (y.tits[t] || 0) + (+x.adc_comissao || 0); else if (tp === "minima" || tp === "diferenca") y.min += +x.adc_comissao || 0; else if (d10(x.adc_datacomiss) > data) y.depois += +x.adc_comissao || 0; else y.sem += +x.adc_comissao || 0; });
  if (venda) Object.keys(g).forEach((k) => { const p = k.split("|")[0]; if (p === "ORC" || p === "002") g[k].data = venda[p + "|" + g[k].doc] || "2000-01-01"; });   // venda fora da janela lida é antiga: não é deste atendimento
  const usados = new Set(); Object.values(g).forEach((y) => { y.valor = r2(y.valor); y.base = r2(y.base); y.sem = r2(y.sem); y.min = r2(y.min); y.depois = r2(y.depois); Object.keys(y.tits).forEach((t) => { y.tits[t] = r2(y.tits[t]); usados.add(t); }); });
  ti.forEach((x) => { const n = numero(x.abe_numero), v = porForn[s(x.abe_fornecedor)] || ""; if (!v && !usados.has(n)) return; const y = titulos[n] = titulos[n] || { venc: d10(x.abe_vencimento), valor: 0, saldo: 0, vend: v }; y.valor = r2(y.valor + (+x.abe_valor || 0)); y.saldo = r2(y.saldo + (+x.abe_saldo || 0)); });
  // título sem vendedor pelo fornecedor: vale o vendedor da comissão ligada a ele
  Object.values(g).forEach((y) => Object.keys(y.tits).forEach((t) => { if (titulos[t] && !titulos[t].vend) titulos[t].vend = y.vend; }));
  const grupos = Object.values(g).filter((y) => y.valor > 0.01 && (y.um || Object.keys(y.tits).some((t) => titulos[t] && titulos[t].venc >= data)));
  return { titulos, grupos };
}
const mem = new Map();
export async function comissoesDaDevmaster(data, forcar) {
  const m = mem.get(data); if (m && !forcar && Date.now() - m.ts < 300000) return m.p;
  const p = ler(data); mem.set(data, { ts: Date.now(), p }); if (mem.size > 6) mem.delete(mem.keys().next().value); p.catch(() => mem.delete(data)); return p;
}
async function ler(data) {
  const ini = menosDias(data, 45);
  // títulos: janela maior que a das comissões, porque a venda parcelada pode ter sido paga num título de meses antes (sem ele, a comissão já paga pareceria em aberto)
  const [dc, ti, ao, em] = await Promise.all([
    todasAsPaginas("dmadc", { filtro: { adc_datacomiss: { gte: ini } }, campos: ["adc_datacomiss", "adc_vendedor", "adc_prefixo", "adc_titulo", "adc_parcela", "adc_valorbase", "adc_comissao", "adc_cliente", "adc_ctpagnum", "adc_obs"] }),
    todasAsPaginas("dmabe", { filtro: { abe_prefixo: "CMS", abe_vencimento: { gte: menosDias(ini, 330) } }, campos: ["abe_numero", "abe_vencimento", "abe_valor", "abe_saldo", "abe_fornecedor"] }),
    todasAsPaginas("dmaao", { campos: ["aao_codigo", "aao_fornecedor"] }),
    todasAsPaginas("dmabg", { filtro: { abg_prefixo: { in: ["ORC", "002"] }, abg_emissao: { gte: menosDias(ini, 5) + "T00:00:00" } }, campos: ["abg_prefixo", "abg_numero", "abg_emissao"] })]);
  const a = agrupar({ dc, ti, ao, em }, data), cods = [...new Set(a.grupos.map((x) => x.cli))].filter(Boolean), clientes = {};
  const [cl, cd] = await Promise.all([par(partes(cods, 150), (l) => todasAsPaginas("dmaam", { filtro: { aam_codigo: { in: l } }, campos: ["aam_codigo", "aam_nome"] })), par(partes(cods, 100), (l) => todasAsPaginas("dmafi", { filtro: { afi_cliente: { in: l }, afi_data: { gte: menosDias(data, 160) } }, campos: ["afi_codigo", "afi_cliente"] }))]);
  cl.forEach((x) => { clientes[s(x.aam_codigo)] = { nome: nomeNormal(x.aam_nome), conds: [] }; }); cd.forEach((x) => { const c = clientes[s(x.afi_cliente)]; if (c) c.conds.push(numero(x.afi_codigo)); });
  return { data, em: new Date().toISOString(), ...a, clientes, baixas: await lerBaixas(data, a.titulos).catch(() => null) };
}
// Baixas dos títulos com este vencimento (dmabf): data efetiva, conta e quem baixou, para o histórico da tela. Só leitura; se falhar, a tela segue sem o histórico.
async function lerBaixas(data, titulos) {
  const nums = new Set(Object.keys(titulos).filter((n) => titulos[n].venc === data)); if (!nums.size) return [];
  const [bx, contas, usu] = await Promise.all([
    todasAsPaginas("dmabf", { filtro: { abf_prefixo: "CMS", abf_datapgto: { gte: menosDias(data, 20) + "T00:00:00" } }, campos: ["abf_tipo", "abf_tipodoc", "abf_numero", "abf_datapgto", "abf_valor", "abf_estornado", "abf_usumov", "abf_banco", "abf_agencia", "abf_conta"] }),
    todasAsPaginas("dmaap", { campos: ["aap_codigo", "aap_agencia", "aap_conta", "aap_nome"] }),
    todasAsPaginas("dmzzx", { campos: ["zzx_codigo", "zzx_nome"] }).catch(() => [])]);
  const conta = new Map(contas.map((x) => [[x.aap_codigo, x.aap_agencia, x.aap_conta].join("|"), s(x.aap_nome)])), nome = new Map(usu.map((u) => [u.zzx_codigo, s(u.zzx_nome)]));
  return bx.filter((b) => b.abf_tipo === "S" && b.abf_tipodoc === "PAG" && b.abf_estornado !== "S" && nums.has(numero(b.abf_numero))).map((b) => ({ titulo: numero(b.abf_numero), data: d10(b.abf_datapgto), valor: r2(b.abf_valor), conta: conta.get([b.abf_banco, b.abf_agencia, b.abf_conta].join("|")) || [s(b.abf_banco), s(b.abf_conta)].join(" "), por: nome.get(b.abf_usumov) || s(b.abf_usumov) }));
}
