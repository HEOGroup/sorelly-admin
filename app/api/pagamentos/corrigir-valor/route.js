export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Correção de valor do pagamento (Marcus, 05/12/2026). POST {modo:"manual", pid, valor|valorCent, motivo}  = só a conta do Marcus (conferida no servidor).
//                                                      POST {modo:"auto", pids?}                         = a IA corrige só erro de valor, com autorização do servidor.
// GET = estado da automação ({auto:true/false, marcus:true/false}) para a tela. Regras: src/server/correcao-valor.js e domain/correcao-valor.js.
import { json, erro, rota, corpo } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { corrigirManual, corrigirAuto, refazerAuditoria, autoLigada } from "@/server/correcao-valor";
import { ehMarcus } from "@/apps/montagem/domain/correcao-valor";

export const GET = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag")) return erro("Você não tem acesso a este módulo.", 403);
  return json({ auto: autoLigada(), marcus: ehMarcus(eu) });
});
export const POST = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag") || eu.repCod) return erro("Você não tem acesso a este módulo.", 403);
  const b = await corpo(req, 64 * 1024);
  try {
    if (b.modo === "manual") return json(await corrigirManual(eu, b));
    if (b.modo === "auto") return json(await corrigirAuto(eu, b));
    if (b.modo === "auditoria") return json(await refazerAuditoria(eu, b));
    return erro("Modo inválido.", 400);
  } catch (e) {
    if (e && e.statusCode && e.statusCode < 500) return erro(e.message, e.statusCode);
    throw e;
  }
});
