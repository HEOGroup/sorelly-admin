// CONFIRMAR EXIGE COMPROVANTE (Marcus, 20/12/2026, caso Bruna 000642): "Pix, maquininha (Getnet, Cielo, Pontual...) e link exigem comprovante válido, mesmo quando o setor de links já confirmou. Dinheiro e isenção ficam de fora."
// Roda na gravação do módulo pag (src/server/estado-modulo.js) para QUALQUER quem grava (tela, robô, script, lote). A tela já avisa; aqui o servidor garante.
// O que volta ao que estava guardado:
//  · parte de pagamento JÁ EXISTENTE sem confirmar (ok != true) que chegou confirmada (ok = true) sem comprovante válido, em Pix, cartão, link ou outra forma que não seja dinheiro/isenção;
//  · lançamento que não estava conferido e chegou conferido, se sobrou parte sem confirmar.
// Não mexe em: parte confirmada por conciliação, extrato ou lote (marca conc/extrato/lote/verificacaoBancaria), parte ou linha NOVA (o atendimento interno cria o link já pago do setor de links e o crédito da cliente na origem; a tela mostra
// "Sem comprovante" até o arquivo chegar), desfazer confirmação (true → false) nem o que já estava confirmado. Devolve [{chave, linha, parte}].
const objeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const cent = (v) => Math.round((Number(v) || 0) * 100);
const exige = (forma) => !/^(dinheiro|especie|espécie|isencao|isenção|desconto)$/.test(String(forma || "").toLowerCase());
const compValido = (c) => objeto(c) && !!(String(c.nome || "").trim() || String(c.url || c.key || c.anexoKey || "").trim());
const conciliada = (p) => !!(p.conc || p.extrato || p.lote || p.verificacaoBancaria);

export function travarConfirmacaoSemComprovante(guardado, novo, chaves) {
  const mexidas = [];
  (chaves || Object.keys(novo || {})).forEach((k) => {
    const g = guardado && guardado[k], n = novo && novo[k];
    if (!/^lf_/.test(k) || !objeto(g) || !objeto(n) || n._apagado || !Array.isArray(g.linhas) || !Array.isArray(n.linhas)) return;
    let mudou = false;
    const linhas = n.linhas.map((nl, j) => {
      if (!objeto(nl) || nl.isento || !exige(nl.forma) || !Array.isArray(nl.partes)) return nl;
      const gl = nl.pid ? g.linhas.find((x) => objeto(x) && x.pid === nl.pid) : g.linhas[j];
      if (!objeto(gl) || !Array.isArray(gl.partes) || (!nl.pid && gl.tipo !== nl.tipo)) return nl;   // linha nova: fica como chegou
      let trocou = false;
      const partes = nl.partes.map((q, x) => {
        const gq = gl.partes[x];
        if (!objeto(q) || q.ok !== true || !objeto(gq) || gq.ok === true || cent(gq.valor) !== cent(q.valor)) return q;
        if (compValido(q.comprovante) || conciliada(q)) return q;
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
