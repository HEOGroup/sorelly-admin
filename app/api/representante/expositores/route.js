export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Expositores CEDIDOS que estão com uma revendedora (07/12/2026, diretoria: "Retirada de expositores" quando a representante não entrega o novo kit). Só leitura, API 2.
//   GET /api/representante/expositores?cod=010571 -> {cod, total, itens:[{condicional, material, codigo, qtd}]}
// Expositor = condicional aberta do vendedor 04 ou sem previsão (ano 2100 em diante), a MESMA regra que tira essas condicionais da conferência do kit (api/representante/condicionais).
// Entra só o que volta para a empresa (expositor, busto, display, bandeja, maleta). Fica de fora: peça de joia, material de apoio vendido (kit apoio, MP)
// e equipamento de trabalho da representante (leitor, notebook, celular, medidor de dedo).
import { erro, json, rota } from "@/server/http";
import { todasAsPaginas } from "@/server/devmaster2";
import { nomeNormal } from "@/server/revendedoras";

const VOLTA = /EXPOSITOR|BUSTO|DISPLAY|BANDEJA|MALETA|CUBO|SUPORTE/i;
const FICA = /LEITOR|NOTEBOOK|IPHONE|CELULAR|SMARTPHONE|MEDIDOR DE DEDO|KIT APOIO/i;
const ehExpositor = (x) => String(x.afi_vendedor || "").trim() === "04" || Number(String(x.afi_prevdevol || "0").slice(0, 4)) >= 2100;

export const GET = rota(async (req, { url }) => {
  const cod = String(url.searchParams.get("cod") || "").trim();
  if (!/^\d{1,10}$/.test(cod)) return erro("Informe ?cod=código da revendedora.", 400);
  const cabs = (await todasAsPaginas("dmafi", { filtro: { afi_cliente: cod, afi_status: "A" }, campos: ["afi_codigo", "afi_vendedor", "afi_prevdevol"] })).filter(ehExpositor);
  const numeros = cabs.map((x) => x.afi_codigo);
  const linhas = numeros.length ? await todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: numeros } }, campos: ["dm_id", "afj_condicional", "afj_produto", "afj_descricao", "afj_quantidade"] }) : [];
  const por = new Map();
  linhas.sort((a, b) => (Number(a.dm_id) || 0) - (Number(b.dm_id) || 0)).forEach((l) => {
    const codigo = String(l.afj_produto || "").trim(), desc = nomeNormal(String(l.afj_descricao || "").trim());
    if (FICA.test(desc) || (!/^EX/i.test(codigo) && !VOLTA.test(desc))) return;
    const k = String(l.afj_condicional).trim() + "|" + codigo;   // a DevMaster grava uma linha por peça: o mesmo código na mesma condicional soma
    const it = por.get(k) || { condicional: String(l.afj_condicional).trim(), material: desc, codigo, qtd: 0 };
    it.qtd += Number(l.afj_quantidade) || 0; por.set(k, it);
  });
  const itens = [...por.values()].filter((x) => x.qtd > 0);
  return json({ cod, total: itens.length, itens });
});
