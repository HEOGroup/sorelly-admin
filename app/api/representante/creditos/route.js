export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// CRÉDITOS DE GARANTIA DA REVENDEDORA NO ACERTO DO ADMIN DAS REPRESENTANTES (03/12/2026, Leonardo: "6 de 7 representantes disseram que o crédito não aparece no app para descontar no acerto").
// O setor Garantia lança o crédito em Garantia › Créditos (módulo gr). A conta de representante não abre o módulo gr (MODULOS_REP), então o acerto dela via sempre "Nenhum crédito".
// Esta rota entrega só os créditos de UMA revendedora (mesmo molde de /api/representante/links). Só leitura: o consumo é feito pelo servidor quando o acerto chega (rep-gravar.js).
//   GET /api/representante/creditos?rev=Nome&cod=010797  -> {itens:[{id, cod, valor, obs, origem, em, usado:{em, kitId} | null}]}
// Revendedora: pelo código da DevMaster quando o crédito e o kit têm código; sem código, pelo nome (mesma regra de nome parecido dos links).
// Representante: só revendedora de um kit dela. Equipe: quem abre a Garantia ou a operação das representantes.
import { erro, json, rota } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { codigosDe } from "@/server/rep-codigos";
import { revendedorasDaRep } from "@/server/rep-pag";
import { consulta } from "@/server/db";
import { nomeParecido } from "@/apps/montagem/domain/link-pagamento";

const cod6 = (c) => { const d = String(c || "").replace(/\D/g, ""); return d ? d.padStart(6, "0") : ""; };

export const GET = rota(async (req, { eu, url }) => {
  const rev = String(url.searchParams.get("rev") || "").replace(/\s+/g, " ").trim().slice(0, 120);
  const cod = cod6(url.searchParams.get("cod"));
  if (!rev) return erro("Diga qual revendedora (?rev=nome).", 400);
  if (eu.repCod) {
    const nomes = await revendedorasDaRep(codigosDe(eu));
    if (!nomes.some((n) => nomeParecido(n, rev))) return erro("Esta revendedora não está nos seus kits.", 403);
  } else if (!podeModulo(eu, "gr") && !podeModulo(eu, "rpo")) return erro("Você não tem acesso aos créditos de garantia.", 403);
  const r = await consulta(`select jsonb_build_object('id', c->'id', 'cod', c->'cod', 'valor', c->'valor', 'obs', c->'obs', 'origem', c->'origem', 'em', c->'em', 'revendedora', c->'revendedora', 'usado', c->'usado') as x
    from sorelly.estado_modulo, jsonb_array_elements(case when jsonb_typeof(conteudo->'creditos') = 'array' then conteudo->'creditos' else '[]'::jsonb end) c
    where modulo = 'gr'`);
  const itens = r.rows.map((l) => l.x).filter((c) => {
    const cc = cod6(c.cod);
    return cod && cc ? cc === cod : nomeParecido(c.revendedora, rev);
  }).map((c) => ({ id: String(c.id), cod: c.cod || "", valor: Math.round((Number(c.valor) || 0) * 100) / 100, obs: c.obs || "", origem: c.origem || "Garantias", em: c.em || null,
    usado: c.usado ? { em: c.usado.em || null, kitId: c.usado.kitId || "" } : null }));
  return json({ itens });
});
