// CONFERÊNCIA → CONFIRMADOS SÓ NA CONTA DO MARCUS (Marcus, 08/12/2026): "Somente a conta autenticada de Marcus pode executar essa transição, independentemente de quem direcionou o pagamento.
// Outros funcionários podem direcionar e enviar normalmente, mas não podem mover acertos de Conferência para Confirmados. Validar essa autorização também no servidor."
// Roda na gravação do módulo pag (src/server/estado-modulo.js) quando quem grava NÃO é o Marcus (saida.soMarcusConfirma, posto pela rota /api/estado/pag).
// O que volta ao que estava guardado:
//  · parte de pagamento JÁ EXISTENTE que estava sem confirmar (ok != true) e chegou confirmada (ok = true): volta a ok:false, sem carimbo novo;
//  · lançamento que não estava conferido e chegou conferido, se alguma parte dele continua sem confirmar.
// Não mexe em: linha ou parte NOVA (o atendimento interno cria o link já pago, o crédito da cliente e o Pix já pago com ok:true na origem), parte com marca de conciliação nova (baixa automática),
// desfazer confirmação (ok true → false), nem gravação do servidor (lote autorizado, robô: não passam pela rota). Devolve [{chave, linha, parte}].
const objeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const cent = (v) => Math.round((Number(v) || 0) * 100);
const marcaConc = (q) => (objeto(q.conc) ? q.conc.em || q.conc.titulo || "" : "");

export function travarConfirmacaoSoMarcus(guardado, novo, chaves) {
  const mexidas = [];
  (chaves || Object.keys(novo || {})).forEach((k) => {
    const g = guardado && guardado[k], n = novo && novo[k];
    if (!/^lf_/.test(k) || !objeto(g) || !objeto(n) || n._apagado || !Array.isArray(g.linhas) || !Array.isArray(n.linhas)) return;
    let mudou = false;
    const linhas = n.linhas.map((nl, j) => {
      if (!objeto(nl) || !Array.isArray(nl.partes)) return nl;
      const gl = nl.pid ? g.linhas.find((x) => objeto(x) && x.pid === nl.pid) : g.linhas[j];
      if (!objeto(gl) || !Array.isArray(gl.partes) || (!nl.pid && gl.tipo !== nl.tipo)) return nl;   // linha nova: fica como chegou
      let trocou = false;
      const partes = nl.partes.map((q, x) => {
        const gq = gl.partes[x];
        if (!objeto(q) || q.ok !== true || !objeto(gq) || gq.ok === true || cent(gq.valor) !== cent(q.valor)) return q;
        if (marcaConc(q) && marcaConc(q) !== marcaConc(gq)) return q;   // baixa automática da conciliação
        trocou = true; mexidas.push({ chave: k, linha: j, parte: x });
        const v = Object.assign({}, q, { ok: gq.ok === undefined ? false : gq.ok });
        ["confPor", "confEm", "confTs", "confOrigem"].forEach((f) => { if (gq[f] === undefined) delete v[f]; else v[f] = gq[f]; });
        return v;
      });
      if (!trocou) return nl;
      mudou = true; return Object.assign({}, nl, { partes });
    });
    const pendente = linhas.some((l) => objeto(l) && !l.isento && Array.isArray(l.partes) && l.partes.some((p) => objeto(p) && p.ok !== true));
    const conf = g.conferido !== true && n.conferido === true && pendente;
    if (!mudou && !conf) return;
    const v = Object.assign({}, n, { linhas });
    if (conf) { v.conferido = g.conferido === undefined ? false : g.conferido; if (g.conferidoPor === undefined) delete v.conferidoPor; else v.conferidoPor = g.conferidoPor; mexidas.push({ chave: k, conferido: true }); }
    novo[k] = v;
  });
  return mexidas;
}
