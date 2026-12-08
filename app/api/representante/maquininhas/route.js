export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// MAQUININHAS E LINK DA REPRESENTANTE (Marcus, 08/12/2026: "exibir exclusivamente seus equipamentos autorizados"; "não oferecer equipamentos inexistentes").
// A conta de representante não abre o módulo lp. Esta rota entrega só o cadastro DELA (Link de pagamento › vínculos, a fonte única): máquinas ativas e o link. Só leitura.
//   GET /api/representante/maquininhas[?rep=Nome]  -> {achou, maquininhas:[{id, nome, cnpj, adquirente}], link:{id, nome, cnpj} | null}
// Representante: vale o código oficial da conta dela (o ?rep é ignorado). Equipe: informa o nome (?rep=).
import { consulta } from "@/server/db";
import { erro, json, rota } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { codigosDe } from "@/server/rep-codigos";
import { cadastroDaRep } from "@/apps/montagem/domain/maquininha-rep";

export const GET = rota(async (req, { eu, url }) => {
  if (!eu.repCod && !podeModulo(eu, "lp") && !podeModulo(eu, "rpo") && !podeModulo(eu, "pag")) return erro("Você não tem acesso ao cadastro de maquininhas.", 403);
  const rep = eu.repCod ? String(eu.nome || "") : String(url.searchParams.get("rep") || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!rep) return erro("Diga qual representante (?rep=nome).", 400);
  const r = await consulta("select conteudo->'meios' as meios, conteudo->'vinculos' as vinculos from sorelly.estado_modulo where modulo = 'lp'");
  const x = r.rows[0] || {}, c = cadastroDaRep({ meios: x.meios || [], vinculos: x.vinculos || [] }, rep, eu.repCod ? codigosDe(eu) : []);
  return json({ achou: c.achou, maquininhas: c.maquininhas.map((m) => ({ id: m.id, nome: m.nome, cnpj: m.cnpj, adquirente: m.adquirente })), link: c.link });
});
