export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// QUANTIDADE DE PEÇAS DE CADA CONDICIONAL, para a coluna "Qtd. de peças" da ficha do Consolidado (01/12/2026, Marcus). SÓ LEITURA, API 2 (tabela dmafi): nada é gravado.
//   GET /api/consolidado/qtd-condicionais?conds=095670,095436  ->  {conds:{"095670":{qtd:1, vendidas:1, retornadas:0, status:"F"}}, faltam:["..."]}
// Fonte oficial: afi_qtditens = total de peças ENVIADAS na condicional (soma das quantidades, não códigos distintos). Vendidas e retornadas vêm junto só para consulta.
// Número que a DevMaster não achou NÃO vira zero: vai em "faltam" e a tela mostra "—". Busca em lote (até 40 por chamada), cache de 30 min.
import { erro, json, rota } from "@/server/http";
import { todasAsPaginas } from "@/server/devmaster2";

const TTL = 30 * 60 * 1000;
const G = globalThis;
const cache = (G.__qtdCondicionais = G.__qtdCondicionais || new Map());   // número → {em, dado}

export const GET = rota(async (req, { url }) => {
  const nums = [...new Set(String(url.searchParams.get("conds") || "").split(",").map((x) => x.trim()).filter((x) => /^\d{1,10}$/.test(x)))];
  if (!nums.length) return erro("Informe ?conds=número,número (só números).", 400);
  if (nums.length > 40) return erro("No máximo 40 condicionais por chamada.", 400);
  const agora = Date.now();
  const faltamBuscar = nums.filter((n) => { const c = cache.get(n); return !c || agora - c.em > TTL; });
  for (let i = 0; i < faltamBuscar.length; i += 20) {
    const lote = faltamBuscar.slice(i, i + 20);
    const linhas = await todasAsPaginas("dmafi", { filtro: { afi_codigo: { in: lote } }, campos: ["afi_codigo", "afi_status", "afi_qtditens", "afi_qtdvendido", "afi_qtdretitens"] });
    const achou = new Map(linhas.map((l) => [String(l.afi_codigo || "").trim(), l]));
    lote.forEach((n) => {
      const l = achou.get(n);
      if (l) cache.set(n, { em: agora, dado: { qtd: Number(l.afi_qtditens) || 0, vendidas: Number(l.afi_qtdvendido) || 0, retornadas: Number(l.afi_qtdretitens) || 0, status: String(l.afi_status || "").trim() } });
    });
  }
  const saida = {}, faltam = [];
  nums.forEach((n) => { const c = cache.get(n); if (c && c.dado) saida[n] = c.dado; else faltam.push(n); });
  return json({ conds: saida, faltam });
});
