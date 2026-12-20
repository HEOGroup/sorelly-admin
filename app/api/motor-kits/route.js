export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// SIMULAÇÃO INTELIGENTE DE KITS (15/12/2026, Marcus). SÓ LEITURA e só Diretoria: não muda kit, montagem, estoque, tabela de peças nem DevMaster.
//   GET /api/motor-kits?cod=012345&cenario=equilibrado&ciclos=3&suspender=1&destino=redistribuir&valor=8000
// cenario: conservador | equilibrado | agressivo · ciclos: 2, 3, 4 ou 0 (o do cenário) · destino: redistribuir | reduzir · valor: 0 = calculado pelo motor · reler=1 lê a DevMaster de novo
import { erro, json, rota } from "@/server/http";
import { simular } from "@/server/motor-kits";

export const GET = rota(async (req, { url }) => {
  const p = url.searchParams, cod = String(p.get("cod") || "").replace(/\D/g, "");
  if (!cod || cod.length > 6) return erro("Informe o código da revendedora.", 400);
  const valor = Number(p.get("valor") || 0); if (valor && !(valor >= 3000)) return erro("O valor do kit começa em R$ 3.000,00.", 400);   // acima do limite da faixa, o motor calcula no limite
  const ciclos = Number(p.get("ciclos") || 0);
  return json(await simular({ cod: cod.padStart(6, "0"), cenario: ["conservador", "agressivo"].includes(p.get("cenario")) ? p.get("cenario") : "equilibrado", ciclos: [2, 3, 4].includes(ciclos) ? ciclos : 0, suspender: p.get("suspender") !== "0", destino: p.get("destino") === "reduzir" ? "reduzir" : "redistribuir", valor, listagem: p.get("listagem") === "1", forcar: p.get("reler") === "1" }));
}, { diretoria: true });
