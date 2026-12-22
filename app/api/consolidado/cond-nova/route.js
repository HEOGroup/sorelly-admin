export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// CONFERE UM NÚMERO DE CONDICIONAL NOVA NA HORA (22/12/2026). SÓ LEITURA, sem cache. POST {id, numero} -> {ok, estado, motivo, pecas, valor}.
// ok só com titularidade (mesma cliente), mesmas peças e mesmos valores em centavos; o número não pode ser de outro acerto.
import { json, erro, rota, corpo } from "@/server/http";
import { validarCondNova } from "@/server/conciliacao-retornos";

export const POST = rota(async (req) => {
  const b = await corpo(req);
  const id = String((b && b.id) || ""), numero = String((b && b.numero) || "").trim();
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(id) || !numero) return erro("Informe o acerto e o número da condicional.", 400);
  return json(await validarCondNova(id, numero));
});
