// DIRECIONAR · ETAPA MANUAL E ISENÇÃO (Marcus, 08/12/2026, acerto 000485 Karolayne)
// Roda na gravação do módulo pag (src/server/estado-modulo.js). Duas travas, cada pedido (dp_) é conferido sozinho:
//  1. Etapa manual (etapaManual): só a conta do Marcus põe, troca ou tira. Gravação de outra conta (saida.naoMarcus, posto pela rota /api/estado/pag) volta ao que estava guardado.
//  2. Isenção ("Isentar - Vender como Brinde"): isenção NOVA só em parte marcada como diferença do brinde (parte.brinde). Pix, crédito, débito ou maquininha comum
//     nunca recebe isenção, de qualquer valor (R$ 9,00 não é brinde só por ser menor que R$ 10,00). Isenção nova em parte comum: o pedido inteiro volta ao que estava guardado.
// Não mexe em isenção que já existia nem em desfazer isenção. Devolve as chaves devolvidas.
const objeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const vivas = (l) => (Array.isArray(l) ? l : []).filter((z) => objeto(z) && !z.desfeitaEm);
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
    if (!/^dp_/.test(k)) return;
    const g = guardado && guardado[k], n = novo && novo[k];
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
  });
  return devolvidas;
}
