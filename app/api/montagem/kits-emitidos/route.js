export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// KIT EMITIDO NA DEVMASTER = KIT FEITO (07/12/2026). Chamada pela tela da montadora ao abrir e ao voltar para a aba.
//   POST /api/montagem/kits-emitidos  →  {ok, hoje, lidoEm, conferidos, achados:{kitId:{numero, emissao, valor, pecas}}, marcados} | {ok:false, erro}
// POST porque pode gravar a marca `emitidoDm` nos kits (src/server/kits-emitidos.js). Na DevMaster é só leitura. Quem chama: setor Montagem e Diretoria.
// A montadora não vê valor em dinheiro: para ela a resposta vai sem `valor`.
import { erro, json, rota } from "@/server/http";
import { veValoresMontagem } from "@/server/composicao-kit";
import { auditarKitsEmitidos, conferirKitsEmitidos } from "@/server/kits-emitidos";
import { podeTelaMontadora } from "@/server/permissoes";

export const POST = rota(async (req, { eu }) => {
  if (!podeTelaMontadora(eu)) return erro("Só o setor Montagem e a Diretoria conferem os kits emitidos.", 403);
  const r = await conferirKitsEmitidos();
  if (!r.ok || veValoresMontagem(eu)) return json(r);
  const achados = {};
  Object.keys(r.achados).forEach((id) => { const { valor, ...resto } = r.achados[id]; achados[id] = resto; });
  return json({ ...r, achados });
});

// AUDITORIA só leitura (07/12/2026): GET /api/montagem/kits-emitidos?de=2026-12-01&ate=2026-12-10 → {ok, linhas:[{nome, codigo, data, admin, situacao, anterior, nova, ...}]}.
// Nada é gravado. Só quem vê valor da montagem (supervisão e Diretoria), porque a linha traz o valor da condicional.
export const GET = rota(async (req, { eu }) => {
  if (!veValoresMontagem(eu)) return erro("Só a supervisão da montagem e a Diretoria veem a auditoria dos kits emitidos.", 403);
  const u = new URL(req.url), de = u.searchParams.get("de") || "", ate = u.searchParams.get("ate") || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(de) || !/^\d{4}-\d{2}-\d{2}$/.test(ate) || de > ate) return erro("Informe de e ate no formato AAAA-MM-DD.", 400);
  return json(await auditarKitsEmitidos({ de, ate }));
});
