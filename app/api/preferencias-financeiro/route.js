export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Preferências › Listagem: Venda no app, Comissão e Acerto do ciclo de cada revendedora (04/12/2026; só leitura).
//   GET /api/preferencias-financeiro  ->  {em, lidas, falhas, itens:{"005273":{v, c, a, d}}}   v = vendido no ciclo, c = comissão da revendedora, a = valor do acerto, d = data do acerto (aaaa-mm-dd)
// DINHEIRO: só a Diretoria e a supervisão da montagem (regra do CLAUDE.md: montadora e bipadora nunca veem valor). A conferência é AQUI, no servidor, pela conta de quem pede:
// o "Atuar como" só existe no navegador, então nunca abre nem fecha nada nesta rota. Fonte e regras: src/server/preferencias-financeiro.js.
import { erro, json, rota } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { financeiroPreferencias } from "@/server/preferencias-financeiro";

const SUPERVISAO_MONTAGEM = 11;   // Deysiane (SUPERVISORA em src/apps/montagem/domain/equipe.js)
const GRUPOS_COM_VALOR = ["supervisora", "supervisao", "familia"];
const veValores = (eu) => eu?.perfil === "ADMIN" || (!eu?.repCod && (GRUPOS_COM_VALOR.includes(eu?.grupo) || Number(eu?.pessoaId) === SUPERVISAO_MONTAGEM));

export const GET = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pk")) return erro("Seu acesso não abre as Preferências do kit.", 403);
  if (!veValores(eu)) return erro("Seu acesso não mostra valores em dinheiro.", 403);
  return json(await financeiroPreferencias());
});
