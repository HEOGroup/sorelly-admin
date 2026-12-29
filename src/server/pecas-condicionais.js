// PEÇAS DAS CONDICIONAIS (30/11/2026; saiu da rota em 23/12/2026 para a trava do servidor usar a MESMA lista da tela). SÓ LEITURA, API 2 (dmafj).
//   lerPecasCondicionais(["095400"]) → {"095400": [{codigo, desc, valor, qtd}]}
// 22/12/2026: cache de 5 min (era 6 h e podia mostrar condicional desatualizada); fresh ignora o cache.
import { todasAsPaginas } from "@/server/devmaster2";

const TTL = 5 * 60 * 1000;
const G = globalThis;
const cache = (G.__pecasCondicionais = G.__pecasCondicionais || new Map());   // número → {em, itens}

export async function lerPecasCondicionais(nums, fresh = false) {
  const agora = Date.now(), faltam = nums.filter((n) => { const c = cache.get(n); return fresh || !c || agora - c.em > TTL; });
  for (let i = 0; i < faltam.length; i += 20) {
    const lote = faltam.slice(i, i + 20);
    const linhas = await todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: lote } }, campos: ["afj_condicional", "afj_produto", "afj_descricao", "afj_quantidade", "afj_valorun"] });
    const por = new Map(lote.map((n) => [n, new Map()]));
    linhas.forEach((l) => {
      const num = String(l.afj_condicional || "").trim(), m = por.get(num);
      if (!m) return;
      const codigo = String(l.afj_produto || "").trim(), q = Number(l.afj_quantidade) || 0;
      const chaveL = codigo.toUpperCase() + "|" + Math.round((Number(l.afj_valorun) || 0) * 100), igual = m.get(chaveL);   // 22/12/2026: mesmo código com preço diferente não junta (antes ficava só o primeiro preço)
      if (igual) igual.qtd += q;
      else m.set(chaveL, { codigo, desc: String(l.afj_descricao || "").trim(), valor: Number(l.afj_valorun) || 0, qtd: q });
    });
    // 22/12/2026: condicional sem peças (recém-emitida ainda não vista) não fica guardada, para a conferência da condicional nova achar na hora
    lote.forEach((n) => { const itens = [...por.get(n).values()]; if (itens.length) cache.set(n, { em: agora, itens }); else cache.delete(n); });
  }
  const saida = {}; nums.forEach((n) => { saida[n] = (cache.get(n) || {}).itens || []; });
  return saida;
}
