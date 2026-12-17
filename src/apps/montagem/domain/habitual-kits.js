// Sorelly Admin · montagem — domain/habitual-kits.js
// PADRÃO HABITUAL (15/12/2026, Marcus): quantas peças de cada categoria saem DE VERDADE em cada valor de kit, lidas das condicionais enviadas. Não é a tabela "Peças por kit", que é a referência teórica.
// Conta pura, sem banco. Só totais por valor: nenhum nome nem código de revendedora. Quem gera: scripts/simulador-kits/10-ciclos-motor.cjs.
// Um kit = a condicional principal (30 peças ou mais, sem reposição, sem loja, leilão e e-commerce, sem material de apoio). Somar reposição inflaria a quantidade.
export const ANCORAS = [4000, 5000, 6000, 7000, 8000, 9000, 10000, 12000, 15000, 17000, 20000, 25000];
export const HABITUAL = { janela: 120, minKits: 30, folgas: [0.1, 0.15, 0.2, 0.25], escala: 0.8 };   // escala: com kit 2,5 vezes maior (8 para 20 mil) saem 2 vezes mais peças, porque as peças são mais caras. Só usada quando a faixa tem poucos kits

const r2 = (n) => Math.round(n * 100) / 100;
export const quantil = (v, p) => { const s = v.slice().sort((a, b) => a - b), i = (s.length - 1) * p, l = Math.floor(i); return s.length ? s[l] + (s[Math.min(l + 1, s.length - 1)] - s[l]) * (i - l) : 0; };
const media = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

/**
 * KITS COMO SAÍRAM. conds = condicionais de UMA revendedora (dmafi, abertas e fechadas) · itens = Map(condicional → linhas dmafj) · tipo = função(código) → {t}.
 * Devolve só a condicional principal de cada envio. Reemissão (fechada sem venda e outra igual em até 10 dias) conta uma vez: fica a última.
 */
export function kitsEnviados(conds, itens, tipo, tipos) {
  const dia = (d) => String(d || "").slice(0, 10), L = [];
  conds.forEach((x) => { if (!["A", "F"].includes(x.afi_status) || x.afi_xreposicao === "S") return; const l = itens.get(x.afi_codigo); if (!l) return; const k = { id: x.afi_codigo, cli: x.afi_cliente, env: dia(x.afi_data), st: x.afi_status, v: 0, n: 0, sold: 0, q: {}, vq: {}, s: {} };
    l.forEach((a) => { const t = tipo(String(a[2] || "").trim()).t, q = +a[3] || 0, p = +a[4] || 0; if (t === "apoio") return; k.v += q * p; k.n += q; k.sold += +a[5] || 0; if (!tipos.includes(t)) return; k.q[t] = (k.q[t] || 0) + q; k.vq[t] = r2((k.vq[t] || 0) + q * p); k.s[t] = (k.s[t] || 0) + (+a[5] || 0); });
    k.v = r2(k.v); if (k.n >= 30) L.push(k); });
  L.sort((a, b) => (a.env < b.env ? -1 : 1));
  return L.filter((a, i) => { const b = L[i + 1]; return !(b && a.st === "F" && a.sold === 0 && Date.parse(b.env) - Date.parse(a.env) <= 10 * 864e5); });
}

/** kits = [{env, v, q:{tipo:peças}, vq:{tipo:reais}}]. Usa só os enviados em [corte − janela, corte): nada do futuro. */
export function montarHabitual(kits, corte, tipos, m = HABITUAL) {
  const de = new Date(Date.parse(corte) - m.janela * 864e5).toISOString().slice(0, 10), L = kits.filter((k) => k.env >= de && k.env < corte && k.v > 0), V = [];
  ANCORAS.forEach((v) => {
    let g = [], folga = 0; for (const f of m.folgas) { folga = f; g = L.filter((k) => Math.abs(k.v - v) <= v * f); if (g.length >= m.minKits) break; }
    if (g.length < 8) return;
    const esc = (k) => (folga > m.folgas[0] ? Math.pow(v / k.v, m.escala) : 1), o = { v, n: g.length, folga, q: {}, preco: {} };
    tipos.forEach((t) => { const q = g.map((k) => (k.q[t] || 0) * esc(k)), n = g.reduce((s, k) => s + (k.q[t] || 0), 0), x = g.reduce((s, k) => s + ((k.vq || {})[t] || 0), 0), med = quantil(q, 0.5);
      // categoria pequena (menos de 3 peças): a mediana pula de 0 para 1 e de 1 para 2; a média representa melhor
      o.q[t] = { base: r2(med >= 3 ? med : media(q)), de: r2(quantil(q, 0.25)), ate: r2(quantil(q, 0.75)), min: r2(quantil(q, 0.1)), max: r2(quantil(q, 0.9)) }; o.preco[t] = n ? r2(x / n) : 0; });
    V.push(o);
  });
  return V.length ? { de, corte, kits: L.length, V } : null;
}
/** Padrão de um valor qualquer: entre duas faixas medidas, na proporção. Fora delas, a ponta (abaixo da menor, proporcional). */
export function habitualDe(hab, valor) {
  if (!hab || !hab.V || !hab.V.length || !(valor > 0)) return null;
  const V = hab.V, a = V.filter((x) => x.v <= valor).pop(), b = V.find((x) => x.v >= valor);
  if (!a) { const f = valor / b.v, q = {}; Object.keys(b.q).forEach((t) => { q[t] = Object.fromEntries(Object.entries(b.q[t]).map(([k, n]) => [k, n * f])); }); return { q, preco: b.preco, kits: b.n }; }
  if (!b || a === b) return { q: a.q, preco: a.preco, kits: a.n };
  const f = (valor - a.v) / (b.v - a.v), mix = (x, y) => x + (y - x) * f, q = {}, preco = {};
  Object.keys(a.q).forEach((t) => { q[t] = {}; Object.keys(a.q[t]).forEach((k) => { q[t][k] = mix(a.q[t][k], b.q[t][k]); }); preco[t] = mix(a.preco[t] || b.preco[t], b.preco[t] || a.preco[t]); });
  return { q, preco, kits: Math.min(a.n, b.n) };
}
