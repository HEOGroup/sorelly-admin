export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Preferências de UMA revendedora, lidas agora do app (tela de montar), com as montagens já registradas dela.
import { erro, json, rota } from "@/server/http";
import { detalheRevendedora } from "@/server/montagem-kit";
import { registrosSemValor, veValoresMontagem } from "@/server/valores-montagem";
import { podeTelaMontadora } from "@/server/permissoes";

export const GET = rota(async (req, { eu, params }) => {
  if (!podeTelaMontadora(eu)) return erro("Só o setor Montagem e a Diretoria abrem a Fila de montagem.", 403);
  const id = Number(params.id);
  if (!Number.isInteger(id)) return erro("Revendedora inválida.", 400);
  try {
    const d = await detalheRevendedora(id);
    // 04/12/2026: os registros de montagem trazem o valor do kit; quem não vê dinheiro recebe 0 no lugar (montadora e bipadora)
    return json(veValoresMontagem(eu) ? d : { ...d, registros: registrosSemValor(d.registros) });
  }
  catch (e) { if (e && e.statusCode === 404) return erro(e.message, 404); throw e; }
});
