export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// BUSCA GERAL DE REVENDEDORAS da tela da montadora (10/12/2026, Marcus). Só leitura.
//   GET /api/montagem/busca?q=ana   →  { total, parcial, itens:[{cod, nome, representante, repCod, ativa}] }  (no máximo 20)
// Quem é encontrada: TODO o cadastro de clientes da DevMaster (dmaam, API 2), com ou sem listagem. A representante é a do kit principal (mesma regra da aba
// Revendedoras); sem condicional aberto, a da última condicional dela. Cadastro fora do ar: busca só em quem tem condicional aberto e avisa (parcial).
// Nunca sai documento, telefone, e-mail nem venda. O valor do kit a tela calcula com a regra oficial.
import { erro, json, rota } from "@/server/http";
import { consultarTabela, todasAsPaginas } from "@/server/devmaster2";
import { listaRevendedorasBase, nomeNormal, vendedores } from "@/server/revendedoras";
import { podeTelaMontadora } from "@/server/permissoes";

const cod6 = (c) => String(c || "").replace(/\D/g, "").padStart(6, "0");
const norm = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export const GET = rota(async (req, { eu, url }) => {
  if (!podeTelaMontadora(eu)) return erro("Só o setor Montagem e a Diretoria buscam revendedoras aqui.", 403);
  const q = norm(url.searchParams.get("q")).replace(/[%_]/g, " ").replace(/\s+/g, " ").trim(), digitos = /^\d+$/.test(q);
  if (q.length < 3) return json({ total: 0, parcial: false, itens: [] });
  const palavras = q.split(" ");
  const casa = (nome, c) => digitos ? c.includes(q) : palavras.every((p) => norm(nome).includes(p));
  const [base, vend, cadastro] = await Promise.all([
    listaRevendedorasBase(), vendedores().catch(() => new Map()),
    consultarTabela("dmaam", { registros: 200, campos: ["aam_codigo", "aam_nome"], ordem: "aam_nome", filtro: digitos ? { aam_codigo: { like: "%" + q + "%" } } : { aam_nome: { like: "%" + palavras.join("%").toUpperCase() + "%" } } }).then((r) => r.itens, () => null),
  ]);
  const achadas = new Map();
  base.itens.forEach((i) => { const c = cod6(i.cod); if (casa(i.nome, c)) achadas.set(c, { cod: c, nome: i.nome, representante: i.representante, repCod: i.repCod || "", ativa: true }); });
  (cadastro || []).forEach((p) => { const c = cod6(p.aam_codigo); if (!achadas.has(c) && casa(p.aam_nome, c)) achadas.set(c, { cod: c, nome: nomeNormal(p.aam_nome), representante: "", repCod: "", ativa: false }); });
  // quem tem condicional aberto primeiro; depois quem começa pelo texto digitado
  const comeca = (x) => (digitos ? x.cod : norm(x.nome)).startsWith(q);
  const lista = [...achadas.values()].sort((a, b) => (b.ativa - a.ativa) || (comeca(b) - comeca(a)) || a.nome.localeCompare(b.nome, "pt-BR"));
  const itens = lista.slice(0, 20);
  const semRep = itens.filter((x) => !x.ativa).map((x) => x.cod);
  if (semRep.length) {
    const conds = await todasAsPaginas("dmafi", { filtro: { afi_cliente: { in: semRep } }, campos: ["afi_cliente", "afi_vendedor", "afi_data"] }, 4).catch(() => []);
    const ultima = new Map();
    conds.forEach((x) => { const v = String(x.afi_vendedor || "").trim(), c = cod6(x.afi_cliente), a = ultima.get(c); if (v && v !== "04" && v !== "91" && (!a || String(x.afi_data) > a.d)) ultima.set(c, { v, d: String(x.afi_data) }); });
    itens.forEach((x) => { if (x.ativa) return; const u = ultima.get(x.cod); x.repCod = u ? u.v : ""; x.representante = u ? (vend.get(u.v) || u.v) : "Sem representante"; });
  }
  return json({ total: lista.length, parcial: !cadastro, itens });
});
