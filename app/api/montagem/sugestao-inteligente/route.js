export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// MONTADORA · SUGESTÃO INTELIGENTE (15/12/2026, Marcus). O motor de domain/motor-kits.js dentro da montagem de todas as montadoras. SÓ LEITURA: não muda kit, estoque, tabela de peças nem DevMaster.
//   GET /api/montagem/sugestao-inteligente?cod=012345&valor=8000   (valor = o do kit que a tela está usando; 0 = o motor calcula. Acima do limite comercial da faixa, as peças saem no limite)
// Abre para quem abre a tela de montar (a conta de cada montadora, o setor Montagem e a Diretoria). Sai SEM venda, preço nem percentual de venda: só valor do kit, quantidades e motivo curto (paraMontadora).
// Cenário, suspensão, destino, média e limite são do servidor (REGRA_MONTADORA e média por ciclo): nada disso vem do navegador.
// Erro aqui não para ninguém: a tela volta sozinha para a tabela "Peças por kit".
import { paraMontadora, REGRA_MONTADORA } from "@/apps/montagem/domain/sugestao-inteligente";
import { erro, json, rota } from "@/server/http";
import { simular, temReferencia } from "@/server/motor-kits";
import { podeTelaMontadora } from "@/server/permissoes";

export const GET = rota(async (req, { eu, url }) => {
  if (!podeTelaMontadora(eu)) return erro("Só o setor Montagem e a Diretoria abrem a sugestão de peças.", 403);
  const cod = String(url.searchParams.get("cod") || "").replace(/\D/g, ""), valor = Number(url.searchParams.get("valor") || 0);
  if (!cod || cod.length > 6) return erro("Informe o código da revendedora.", 400);
  if (valor && !(valor >= 3000)) return erro("Valor de kit fora da faixa do motor.", 400);
  if (!(await temReferencia())) return json({ desligado: true, cod: cod.padStart(6, "0"), valor });
  return json(paraMontadora(await simular({ cod: cod.padStart(6, "0"), ...REGRA_MONTADORA, valor })));
});
