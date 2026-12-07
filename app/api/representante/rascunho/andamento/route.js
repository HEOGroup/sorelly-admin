export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// ATENDIMENTOS EM ANDAMENTO (05/12/2026, Marcus): o Consolidado enxerga o que a representante já fez antes de finalizar.
// Só LEITURA do rascunho que o app já grava a cada mudança (sorelly.rascunho_rep). Devolve um resumo por atendimento, sem os anexos.
//   GET /api/representante/rascunho/andamento -> {itens:[{rep, por, kitId, rev, tela, inicio, em, venda, garantia, pecasLidas, trocas, proximoMes, condicionais, brindes, brindesValor, pagamentos:[{forma, valor, comp}]}]}
// Nada aqui é recebimento: são lançamentos provisórios. Conta de representante só vê os dela.
import { consulta } from "@/server/db";
import { json, rota } from "@/server/http";

const lista = (campo) => `case when jsonb_typeof(dados->'acertoForm'->'${campo}') = 'array' then dados->'acertoForm'->'${campo}' else '[]'::jsonb end`;
const numero = (expr) => `case when (${expr}) ~ '^-?[0-9]+(\\.[0-9]+)?$' then (${expr})::numeric else 0 end`;

export const GET = rota(async (req, { eu }) => {
  const existe = (await consulta("select to_regclass('sorelly.rascunho_rep') as t")).rows[0];
  if (!existe || !existe.t) return json({ itens: [] });
  const filtro = eu.repCod ? "and rep = $1" : "", args = eu.repCod ? [String(eu.repCod)] : [];
  const r = await consulta(`select rep, por, kit_id, rev, criado_em, atualizado_em,
      dados->>'tela' as tela,
      ${numero("dados->'acertoForm'->>'vendaBruta'")} as venda,
      ${numero("dados->'acertoForm'->>'garantia'")} as garantia,
      (select count(*) from jsonb_object_keys(case when jsonb_typeof(dados->'acertoForm'->'devolucaoBip'->'lidos') = 'object' then dados->'acertoForm'->'devolucaoBip'->'lidos' else '{}'::jsonb end)) as pecas_lidas,
      jsonb_array_length(${lista("trocas")}) as trocas,
      jsonb_array_length(${lista("pecasProxCodigos")}) as proximo_mes,
      jsonb_array_length(${lista("condicionaisSelecionadas")}) as condicionais,
      jsonb_array_length(${lista("brindes")}) as brindes,
      (select coalesce(sum(${numero("b->>'valor'")}), 0) from jsonb_array_elements(${lista("brindes")}) b) as brindes_valor,
      (select coalesce(jsonb_agg(jsonb_build_object('forma', p->>'forma', 'valor', ${numero("p->>'valor'")}, 'comp', (p->'anexo'->>'nome') is not null)), '[]'::jsonb) from jsonb_array_elements(${lista("pagamentos")}) p) as pagamentos
    from sorelly.rascunho_rep
    where finalizado_em is null and atualizado_em > now() - interval '7 days' ${filtro}
    order by atualizado_em desc limit 600`, args);
  // ficha só aberta, sem nada lançado, não é atendimento em andamento
  const temAlgo = (x) => x.tela !== "rev" || Number(x.venda) > 0 || Number(x.pecas_lidas) > 0 || x.brindes > 0 || x.trocas > 0 || (x.pagamentos || []).length > 0;
  return json({ itens: r.rows.filter(temAlgo).slice(0, 200).map((x) => ({ rep: x.rep, por: x.por || "", kitId: x.kit_id, rev: x.rev || "", tela: x.tela || "", inicio: new Date(x.criado_em).getTime(), em: new Date(x.atualizado_em).getTime(),
    venda: Number(x.venda) || 0, garantia: Number(x.garantia) || 0, pecasLidas: Number(x.pecas_lidas) || 0, trocas: x.trocas || 0, proximoMes: x.proximo_mes || 0, condicionais: x.condicionais || 0,
    brindes: x.brindes || 0, brindesValor: Number(x.brindes_valor) || 0, pagamentos: x.pagamentos || [] })) });
});
