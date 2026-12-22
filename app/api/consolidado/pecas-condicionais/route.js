export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// PEÇAS DAS CONDICIONAIS DO ACERTO, para o Consolidado (30/11/2026, Marcus: peças vendidas de cada acerto). SÓ LEITURA, API 2 (tabela dmafj): nada é gravado.
//   GET /api/consolidado/pecas-condicionais?conds=095400,095573  ->  {conds:{"095400":[{codigo, desc, valor, qtd}]}, vazias:["..."]}
// Diferente de /api/representante/condicionais, aqui NÃO filtra por condicional aberta: o acerto já fechou e a condicional pode estar baixada (a lista de peças continua na DevMaster).
// O mesmo código em duas linhas da mesma condicional soma a quantidade (a DevMaster grava uma linha por peça). Cache de 6 h por condicional (a lista de uma condicional emitida não muda).
// Conta de representante não passa: o rota() só libera as rotas de ROTAS_REP.
import { erro, json, rota } from "@/server/http";
import { todasAsPaginas } from "@/server/devmaster2";

const TTL = 5 * 60 * 1000;   // 22/12/2026: era 6 h (podia mostrar condicional desatualizada); agora 5 min e ?fresh=1 ignora o cache
const G = globalThis;
const cache = (G.__pecasCondicionais = G.__pecasCondicionais || new Map());   // número → {em, itens}

export const GET = rota(async (req, { url }) => {
  const nums = [...new Set(String(url.searchParams.get("conds") || "").split(",").map((x) => x.trim()).filter((x) => /^\d{1,10}$/.test(x)))];
  if (!nums.length) return erro("Informe ?conds=número,número (só números).", 400);
  if (nums.length > 40) return erro("No máximo 40 condicionais por chamada.", 400);
  const agora = Date.now();
  const fresh = url.searchParams.get("fresh") === "1";
  const faltam = nums.filter((n) => { const c = cache.get(n); return fresh || !c || agora - c.em > TTL; });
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
  const saida = {}, vazias = [];
  nums.forEach((n) => { const it = (cache.get(n) || {}).itens || []; saida[n] = it; if (!it.length) vazias.push(n); });
  return json({ conds: saida, vazias });
});
