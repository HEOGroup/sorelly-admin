export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// BASE DA MÉDIA DO KIT (02/12/2026, Marcus: "o cálculo automático do valor do kit deve seguir a mesma regra da ficha"). Só leitura.
//   GET /api/media-kit?cods=005273,010571&reps=BI  ->  {itens:{"005273":{acertos:[{d,v}], app:{venda, acerto, em}|null}}, hist:{desde, corte, completo}}
// acertos = os 4 últimos acertos elegíveis (ultimasVendasDaMedia: sem Leilão, 12 meses, mesmo dia junto, dia zerado fora), do mais novo para o mais antigo.
// app = venda do app juntada como no admin das representantes (src/server/venda-app.js). A conta (calculoMediaKit) é feita na tela, a mesma para a
// Ficha da revendedora e para o valor automático do kit: as duas leem ESTA rota, então mostram e gravam o mesmo número.
// Serve à equipe (supervisão, montagem, condicionais); a conta de representante não chega aqui (ROTAS_REP).
import { erro, json, rota } from "@/server/http";
import { historicoMedia, ultimasVendasDeClientes } from "@/server/vendas-brinde";
import { vendaAppMapa } from "@/server/venda-app";

const cod6 = (c) => String(c).padStart(6, "0");

export const GET = rota(async (req, { url }) => {
  const cods = [...new Set(String(url.searchParams.get("cods") || "").split(",").map((x) => x.replace(/\D/g, "")).filter(Boolean))];
  const reps = [...new Set(String(url.searchParams.get("reps") || "").split(",").map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z0-9]{1,4}$/.test(x)))];
  if (!cods.length) return erro("Informe ?cods=código,código (só números).", 400);
  if (cods.length > 120) return erro("No máximo 120 revendedoras por chamada.", 400);
  // a base guarda o código como veio da DevMaster (6 dígitos): procura pelas duas formas
  const formas = [...new Set(cods.flatMap((c) => [c, cod6(c)]))];
  const [u, app, hist] = await Promise.all([ultimasVendasDeClientes(formas, 4), vendaAppMapa(reps).catch(() => null), historicoMedia()]);
  const itens = {};
  cods.forEach((c) => {
    const l = (u[cod6(c)] && u[cod6(c)].length ? u[cod6(c)] : u[c]) || [];
    const a = app ? app.get(cod6(c)) : null;
    itens[c] = { acertos: l.map((x) => ({ d: x.d, v: x.v })), app: a ? { venda: a.venda, acerto: a.acerto || null, em: a.em || null } : null };
  });
  return json({ itens, hist, appLido: !!app });
});
