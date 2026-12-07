export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// NÚMERO DO ACERTO (07/12/2026). GET /api/acerto-numeros → { numeros: { <kitId ou internoId>: n } }. Só leitura; quem gera o número é o servidor (src/server/numero-acerto.js).
// O número não é dado sensível (não tem valor nem nome): qualquer usuário logado lê, para mostrar "Acerto nº 000125" no topo das telas.
import { json, rota } from "@/server/http";
import { mapaNumeros } from "@/server/numero-acerto";

export const GET = rota(async () => {
  const m = await mapaNumeros(), numeros = {};
  Object.keys(m).forEach((k) => { if (k !== "_max" && m[k] && Number(m[k].n) > 0) numeros[k] = Number(m[k].n); });
  return json({ numeros });
});
