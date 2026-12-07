export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// BASE DA MÉDIA DO KIT PARA A CONTA DE REPRESENTANTE (07/12/2026, diretoria: "a ficha usa exatamente o histórico da Listagem"). Só leitura.
//   GET /api/representante/media-kit?cod=010571  ->  o MESMO formato de /api/media-kit: {itens:{"010571":{acertos:[{d,v}], app:{venda, acerto, em}|null}}, hist, appLido}
// Mesmas leituras de /api/media-kit (ultimasVendasDeClientes, vendaAppMapa, historicoMedia): a ficha da revendedora e a Listagem mostram o mesmo número.
// A conta de representante não abre /api/media-kit (ROTAS_REP); aqui ela só lê UMA revendedora e só se for da carteira dela
// (condicional aberta com um dos códigos da conta na DevMaster, a mesma regra de /api/representante/revendedoras). A equipe continua em /api/media-kit.
import { erro, json, rota } from "@/server/http";
import { listaRevendedorasBase } from "@/server/revendedoras";
import { codigosDe } from "@/server/rep-codigos";
import { historicoMedia, ultimasVendasDeClientes } from "@/server/vendas-brinde";
import { vendaAppMapa } from "@/server/venda-app";

const cod6 = (c) => String(c).padStart(6, "0");

export const GET = rota(async (req, { eu, url }) => {
  if (!eu.repCod) return erro("Esta leitura é da conta de representante. A equipe usa /api/media-kit.", 403);
  const cod = String(url.searchParams.get("cod") || "").replace(/\D/g, "");
  if (!cod) return erro("Informe ?cod=código da revendedora (só números).", 400);
  const meus = codigosDe(eu);
  // 07/12/2026 (cache de vendas): a carteira se confere pela lista BASE (memória ou cópia do banco), sem a junção das vendas e sem disparar leitura na DevMaster
  const dados = await listaRevendedorasBase();
  const dela = (dados.itens || []).some((i) => cod6(String(i.cod).replace(/\D/g, "")) === cod6(cod) && (i.conds || []).some((c) => meus.includes(c.vd) && c.d));
  if (!dela) return erro("Essa revendedora não é da sua carteira.", 403);
  const [u, app, hist] = await Promise.all([ultimasVendasDeClientes([cod, cod6(cod)], 4), vendaAppMapa(meus).catch(() => null), historicoMedia()]);
  const l = (u[cod6(cod)] && u[cod6(cod)].length ? u[cod6(cod)] : u[cod]) || [];
  const a = app ? app.get(cod6(cod)) : null;
  const itens = { [cod]: { acertos: l.map((x) => ({ d: x.d, v: x.v })), app: a ? { venda: a.venda, acerto: a.acerto || null, em: a.em || null } : null } };
  return json({ itens, hist, appLido: !!app });
});
