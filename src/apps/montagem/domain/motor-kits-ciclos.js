// Sorelly Admin · montagem — domain/motor-kits-ciclos.js
// CICLOS DE CONSIGNAÇÃO para a Simulação inteligente de kits (15/12/2026). Conta pura: não lê banco, não grava, não importa tela.
// Um CICLO = do envio do kit até o acerto. Junta kit, reposições e condicionais da mesma revendedora pelo ID, e separa enviada, vendida, devolvida, brinde, troca.
// Usado pelo servidor (src/server/motor-kits.js, uma revendedora) e pelo teste histórico (scripts/simulador-kits, todas): a mesma conta nos dois.
// Nada é corrigido no dado oficial: o que não fecha sai da conta e fica escrito em `trilha`.
import { classificarItem } from "@/apps/montagem/domain/composicao-kit";

// CLASSIFICAÇÃO = grupo do produto na DevMaster (dmaad). Trio de argolas não tem grupo: sai da descrição. Grupo sem tipo usa a descrição.
const GRUPO = {"01":"aneis","15":"aneis","42":"aneis","02":"brincos","28":"brincos","30":"brincos","66":"brincos","65":"brincos","19":"select","40":"select","06":"pulseiras","43":"pulseiras","45":"pulseiras","63":"pulseiras","03":"conjuntos","61":"conjuntos","04":"colares","41":"colares","34":"colares","64":"colares","05":"infantil","60":"infantil","07":"tornozeleiras","62":"tornozeleiras","10":"masculino","13":"pingentes"};
const APOIO = ["08", "14", "27", "31", "35", "37", "32", "44"];   // maleta, flanela, panfleto: não é peça de venda
export const TES = {S001:"venda",S002:"venda",S008:"venda",S501:"venda",S502:"venda",S009:"brinde",S503:"brinde",S006:"troca",S504:"troca",S007:"indicacao",S505:"indicacao",S011:"premiacao"};
export const LIMITES_CICLO = {diasMin:15, diasMax:75, pecasMin:30, juntaDias:3, reemissaoDias:10, reemissaoIgual:0.6};

const r2 = (n) => Math.round(n * 100) / 100;
const ok = (d) => !!d && !/^(0001|18|19)/.test(String(d));
const dia = (d) => String(d || "").slice(0, 10);
export const difDias = (a, b) => Math.round((Date.parse(dia(b)) - Date.parse(dia(a))) / 864e5);
// peças disponíveis para venda = enviadas − brinde − troca, indicação e premiação
export const disponivel = (t) => (t ? Math.max(t.e - t.b - t.o, t.s) : 0);

/** Tipo, subcategoria e metal de um produto. prod = {grupo, descricao} ou vazio. */
export function tipoDoProduto(codigo, prod) {
  if (!prod) return { t: "sem_cadastro", sub: "", metal: "" };
  const g = String(prod.grupo || "").trim(), d = String(prod.descricao || "").toUpperCase(), k = classificarItem(codigo, prod.descricao);
  let t = APOIO.includes(g) || k.tipo === "flanela" ? "apoio" : GRUPO[g] || k.tipo || "outros";
  if (t === "brincos" && k.tipo === "trios") t = "trios";
  const sub = t === "colares" ? (g === "34" || g === "64" || /CHOKER/.test(d) ? "Chokers" : "Colares") : t === "pulseiras" ? (g === "45" || g === "63" || /BRACELETE/.test(d) ? "Braceletes" : "Pulseiras") : t === "brincos" ? (/ARGOLA/.test(d) ? "Argolas" : "Outros brincos") : "";
  return { t, sub, metal: k.metal || "" };
}

/**
 * Condicionais de UMA revendedora → ciclos, do mais antigo para o mais novo.
 * en.conds = dmafi · en.itens = Map(condicional → linhas dmafj [cond,item,produto,qtd,valorun,vendido,retorno]) · en.vendas = Map(condicional → linhas dmaci [venda,item,produto,qtd,valorun,valorbase,tes,cancelado,cond,itemcond])
 * en.tipo = função(código) → {t, sub, metal}. Devolve {ciclos, trilha:[{id, motivo}]}; cada ciclo traz `mot` quando não entra na conta.
 */
export function ciclosDaRevendedora(en) {
  const trilha = [], conds = [], L = LIMITES_CICLO;
  for (const x of en.conds) {
    if (x.afi_status !== "F") continue;
    if (!ok(x.afi_dtfechamento)) { trilha.push({ id: x.afi_codigo, motivo: "Fechada sem data de fechamento" }); continue; }
    const l = en.itens.get(x.afi_codigo); if (!l || !l.length) { trilha.push({ id: x.afi_codigo, motivo: "Condicional sem peças" }); continue; }
    const vs = en.vendas.get(x.afi_codigo) || [], tes = new Map();
    vs.forEach((v) => { if (v[7] === "S") return; const o = tes.get(v[9]) || {}, t = TES[v[6]] || "outros"; o[t] = (o[t] || 0) + (+v[3] || 0); tes.set(v[9], o); });
    const c = { id: x.afi_codigo, cli: x.afi_cliente, rep: x.afi_vendedor, env: dia(x.afi_data), fech: dia(x.afi_dtfechamento), prev: dia(x.afi_prevdevol), repos: x.afi_xreposicao === "S", T: {}, prods: new Map(), pt: {}, q: 0, v: 0, apoioV: 0, sold: 0, div: 0, nf: 0, vendas: [...new Set(vs.map((v) => v[0]))] };
    for (const a of l) {
      const q = +a[3] || 0, p = +a[4] || 0, s = +a[5] || 0, r = +a[6] || 0, cod = String(a[2] || "").trim(), k = en.tipo(cod), ts = tes.get(a[1]) || {};
      const vd = ts.venda || 0, br = ts.brinde || 0, ot = (ts.troca || 0) + (ts.indicacao || 0) + (ts.premiacao || 0) + (ts.outros || 0);
      c.q += q; c.v += q * p; c.sold += s; c.div += Math.abs(vd + br + ot - s); c.nf += Math.abs(q - s - r);
      c.prods.set(cod, (c.prods.get(cod) || 0) + q);
      if (k.t === "apoio") { c.apoioV += vd * p; continue; }
      const g = c.T[k.t] || (c.T[k.t] = { e: 0, vE: 0, s: 0, vS: 0, b: 0, o: 0, r: 0, x: {} });
      g.e += q; g.vE += q * p; g.s += vd; g.vS += vd * p; g.b += br; g.o += ot; g.r += r; if (s > vd + br + ot) g.u = (g.u || 0) + s - vd - br - ot;   // u = saiu do kit como vendida e não achei a venda: resultado desconhecido, não é zero
      [k.sub, k.metal].forEach((n) => { if (!n) return; const y = g.x[n] || (g.x[n] = [0, 0]); y[0] += Math.max(q - br - ot, vd); y[1] += vd; });
      const pt = c.pt[k.t] || (c.pt[k.t] = new Map()); pt.set(cod, (pt.get(cod) || 0) + q);
    }
    conds.push(c);
  }
  conds.sort((a, b) => (a.fech < b.fech ? -1 : a.fech > b.fech ? 1 : a.id < b.id ? -1 : 1));
  // fechada sem venda cujas peças saem de novo em outra condicional = reemissão: não é oportunidade perdida; a data de envio passa para a outra
  const igual = (a, b) => { let i = 0; a.prods.forEach((q, p) => { i += Math.min(q, b.prods.get(p) || 0); }); return i / Math.max(1, a.q); };
  const valem = [];
  for (const c of conds) {
    if (c.sold === 0) {
      const n = conds.find((y) => y !== c && Math.abs(difDias(c.fech, y.env)) <= 5 && y.env >= c.env && y.fech >= c.fech && igual(c, y) >= L.reemissaoIgual);
      if (n) { n.envReal = [n.envReal || n.env, c.envReal || c.env].sort()[0]; trilha.push({ id: c.id, motivo: "Reemitida na condicional " + n.id + ": contada uma vez só" }); continue; }
      if (difDias(c.env, c.fech) <= L.reemissaoDias) { trilha.push({ id: c.id, motivo: "Fechada sem venda em até " + L.reemissaoDias + " dias: não foi exposição" }); continue; }
    }
    valem.push(c);
  }
  const grupos = []; let g = null;
  for (const c of valem) { if (g && difDias(g.fech, c.fech) <= L.juntaDias) { g.cs.push(c); g.fech = c.fech; } else { g = { cs: [c], fech: c.fech }; grupos.push(g); } }
  const ciclos = grupos.map((gr) => {
    const T = {}, pt = {}; let q = 0, v = 0, vS = 0, s = 0;
    gr.cs.forEach((c) => {
      for (const k in c.T) { const a = T[k] || (T[k] = { e: 0, vE: 0, s: 0, vS: 0, b: 0, o: 0, r: 0, x: {} }), z = c.T[k]; ["e", "vE", "s", "vS", "b", "o", "r"].forEach((n) => { a[n] += z[n]; }); for (const n in z.x) { const y = a.x[n] || (a.x[n] = [0, 0]); y[0] += z.x[n][0]; y[1] += z.x[n][1]; } if (z.u) a.u = (a.u || 0) + z.u; }
      for (const k in c.pt) { const m = pt[k] || (pt[k] = new Map()); c.pt[k].forEach((n, p) => m.set(p, (m.get(p) || 0) + n)); }
    });
    for (const k in T) { q += T[k].e; v += T[k].vE; vS += T[k].vS; s += T[k].s; T[k].vE = r2(T[k].vE); T[k].vS = r2(T[k].vS); }
    const env = gr.cs.map((c) => c.envReal || c.env).sort()[0], maior = gr.cs.slice().sort((a, b) => b.v - a.v)[0];
    const dias = difDias(env, gr.fech); let plan = Math.max(1, difDias(env, maior.prev)); if (!(plan < 200)) plan = dias;
    const E = Object.keys(T).reduce((t, k) => (k === "outros" || k === "pingentes" || k === "sem_cadastro" ? t : t + disponivel(T[k])), 0), sold = gr.cs.reduce((t, c) => t + c.sold, 0), div = gr.cs.reduce((t, c) => t + c.div, 0), nf = gr.cs.reduce((t, c) => t + c.nf, 0);
    const mot = div > Math.max(2, 0.1 * sold) ? "A venda não bate com o kit" : dias < L.diasMin ? "Menos de " + L.diasMin + " dias com as peças" : dias > L.diasMax ? "Mais de " + L.diasMax + " dias com as peças" : E < L.pecasMin ? "Menos de " + L.pecasMin + " peças" : null;
    return { cli: maior.cli, rep: maior.rep, env, fech: gr.fech, dias, plan, q, v: r2(v), s, vS: r2(vS), apoioV: r2(gr.cs.reduce((t, c) => t + c.apoioV, 0)), T, div, nf, mot, pt, conds: gr.cs.map((c) => ({ id: c.id, repos: c.repos, vendas: c.vendas })) };
  });
  // modelos repetidos: fatia das peças do tipo cujo código já foi em um dos 2 ciclos anteriores dela
  ciclos.forEach((c, i) => { for (const k in c.pt) { let rep = 0, tot = 0; c.pt[k].forEach((n, p) => { tot += n; if (ciclos.slice(Math.max(0, i - 2), i).some((a) => a.pt[k] && a.pt[k].has(p))) rep += n; }); c.T[k].rep = tot ? r2(rep / tot) : 0; } });
  ciclos.forEach((c) => { delete c.pt; if (c.mot) trilha.push({ id: c.conds.map((x) => x.id).join(" + "), motivo: "Acerto de " + c.fech.split("-").reverse().join("/") + " fora da conta. " + c.mot }); });
  return { ciclos, trilha };
}
