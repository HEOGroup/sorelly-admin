// DIRECIONAR · ETAPA MANUAL E ISENÇÃO (Marcus, 08/12/2026, acerto 000485 Karolayne)
// Roda na gravação do módulo pag (src/server/estado-modulo.js). Duas travas, cada pedido (dp_) é conferido sozinho:
//  1. Etapa manual (etapaManual): só a conta do Marcus põe, troca ou tira. Gravação de outra conta (saida.naoMarcus, posto pela rota /api/estado/pag) volta ao que estava guardado.
//  2. Isenção ("Isentar - Vender como Brinde"): isenção NOVA só em parte marcada como diferença do brinde (parte.brinde). Pix, crédito, débito ou maquininha comum
//     nunca recebe isenção, de qualquer valor (R$ 9,00 não é brinde só por ser menor que R$ 10,00). Isenção nova em parte comum: o pedido inteiro volta ao que estava guardado.
//  3. Tipo e parcelas corrigidos (edPag, Marcus, 08/12/2026): só a conta do Marcus. No pedido (dp_) e na linha do lançamento (lf_, pelo código pid), gravação de outra conta volta
//     forma, modo, parcelas e o histórico ao que estava guardado.
// Não mexe em isenção que já existia nem em desfazer isenção. Devolve as chaves devolvidas.
const objeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const vivas = (l) => (Array.isArray(l) ? l : []).filter((z) => objeto(z) && !z.desfeitaEm);
const mesmo = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
const volta = (v, g, campos) => { campos.forEach((c) => { if (objeto(g) && c in g) v[c] = g[c]; else delete v[c]; }); return v; };
const partesDo = (p) => (Array.isArray(p.partes) && p.partes.length ? p.partes : [{ forma: p.forma || "pix", valor: p.valor }]);

export function isencaoForaDoBrinde(g, n) {
  if (!objeto(n)) return false;
  const ja = new Set(vivas(g && g.isencoes).map((z) => z.id));
  const ps = partesDo(n);
  return vivas(n.isencoes).some((z) => !ja.has(z.id) && !(objeto(ps[Number(z.n) || 0]) && ps[Number(z.n) || 0].brinde));
}

export function travarEtapaEIsencao(guardado, novo, chaves, op) {
  const naoMarcus = !!(op && op.naoMarcus), devolvidas = [];
  (chaves || Object.keys(novo || {})).forEach((k) => {
    const g = guardado && guardado[k], n = novo && novo[k];
    if (/^lf_/.test(k)) {
      if (!naoMarcus || !objeto(n) || !Array.isArray(n.linhas)) return;
      const gl = {}; ((objeto(g) && Array.isArray(g.linhas)) ? g.linhas : []).forEach((l) => { if (objeto(l) && l.pid) gl[l.pid] = l; });
      let mud = false;
      const ls = n.linhas.map((l) => { if (!objeto(l) || !l.pid || mesmo(gl[l.pid] && gl[l.pid].edPag, l.edPag)) return l; mud = true; return volta(Object.assign({}, l), gl[l.pid], ["forma", "parcelas", "edPag"]); });
      if (mud) { novo[k] = Object.assign({}, n, { linhas: ls }); devolvidas.push(k + " (tipo e parcelas: só o Marcus)"); }
      return;
    }
    if (!/^dp_/.test(k)) return;
    if (!objeto(n) || n._apagado) return;
    if (isencaoForaDoBrinde(g, n)) {
      if (objeto(g)) novo[k] = g; else delete novo[k];
      devolvidas.push(k + " (isenção fora da diferença do brinde)");
      return;
    }
    if (naoMarcus && JSON.stringify((g && g.etapaManual) || null) !== JSON.stringify(n.etapaManual || null)) {
      const v = Object.assign({}, n);
      if (objeto(g) && g.etapaManual) v.etapaManual = g.etapaManual; else delete v.etapaManual;
      novo[k] = v;
      devolvidas.push(k + " (etapa manual: só o Marcus)");
    }
    if (naoMarcus && !mesmo(g && g.edPag, novo[k] && novo[k].edPag)) {
      novo[k] = volta(Object.assign({}, novo[k]), g, ["forma", "modo", "parcelas", "edPag"]);
      devolvidas.push(k + " (tipo e parcelas: só o Marcus)");
    }
  });
  return devolvidas;
}
