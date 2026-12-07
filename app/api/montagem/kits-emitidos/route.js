export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// KIT EMITIDO NA DEVMASTER = KIT FEITO (07/12/2026). Chamada pela tela da montadora ao abrir e ao voltar para a aba.
//   POST /api/montagem/kits-emitidos  →  {ok, hoje, lidoEm, conferidos, achados:{kitId:{numero, emissao, valor, pecas}}, marcados} | {ok:false, erro}
// POST porque pode gravar a marca `emitidoDm` nos kits (src/server/kits-emitidos.js). Na DevMaster é só leitura. Quem chama: setor Montagem e Diretoria.
// A montadora não vê valor em dinheiro: para ela a resposta vai sem `valor`.
import { erro, json, rota } from "@/server/http";
import { podeMontagem } from "@/server/montagem-kit";
import { veValoresMontagem } from "@/server/composicao-kit";
import { conferirKitsEmitidos } from "@/server/kits-emitidos";

export const POST = rota(async (req, { eu }) => {
  if (!podeMontagem(eu)) return erro("Só o setor Montagem e a Diretoria conferem os kits emitidos.", 403);
  const r = await conferirKitsEmitidos();
  if (!r.ok || veValoresMontagem(eu)) return json(r);
  const achados = {};
  Object.keys(r.achados).forEach((id) => { const { valor, ...resto } = r.achados[id]; achados[id] = resto; });
  return json({ ...r, achados });
});
