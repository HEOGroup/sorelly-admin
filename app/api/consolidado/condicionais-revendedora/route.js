export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
// TODAS AS CONDICIONAIS DA REVENDEDORA, para a tabela "Condicionais" da ficha do Consolidado (01/12/2026, Marcus). SÓ LEITURA, API 2 (tabela dmafi): nada é gravado.
//   GET /api/consolidado/condicionais-revendedora?cod=010529&conds=095245,095670&rev=Nome  ->  {cliente:"009412", lista:[{numero, qtd, valor, status, data, fechamento, reposicao}], foraDoCliente:["095245"]}
// A cliente vem do código de cliente (afi_cliente) das condicionais do atendimento. Se elas são de clientes diferentes (acerto misturado), vale o cliente cujo NOME na DevMaster (dmaam) é igual ao da revendedora (?rev=) e as condicionais dos outros clientes vão em "foraDoCliente". Sem nome igual, não mostra lista (nunca mistura).
// Quantidade = afi_qtditens (peças enviadas). Status: A aberta, F fechada, R resíduo, J jurídico. Cache de 30 min. Máximo 200 condicionais.
import { erro, json, rota } from "@/server/http";
import { todasAsPaginas } from "@/server/devmaster2";

const TTL = 30 * 60 * 1000;
const G = globalThis;
const cache = (G.__condsRevendedora2 = G.__condsRevendedora2 || new Map());   // código do cliente → {em, lista}

const semAc = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/s+/g, " ").trim();
const dia = (x) => String(x || "").slice(0, 10);

export const GET = rota(async (req, { url }) => {
  const nums = [...new Set(String(url.searchParams.get("conds") || "").split(",").map((x) => x.trim()).filter((x) => /^\d{1,10}$/.test(x)))].slice(0, 20);
  const codParam = String(url.searchParams.get("cod") || "").trim();
  if (!nums.length && !codParam) return erro("Informe ?cod=código da cliente e/ou ?conds=número,número (só números).", 400);
  const base = nums.length ? await todasAsPaginas("dmafi", { filtro: { afi_codigo: { in: nums } }, campos: ["afi_codigo", "afi_cliente"] }) : [];
  const clientes = [...new Set(base.map((l) => String(l.afi_cliente || "").trim()).filter(Boolean))];
  // CLIENTE OFICIAL (01/12/2026): o código da cliente na DevMaster (afi_cliente = aam_codigo) gravado no kit do atendimento (?cod=). Sem ele (registro antigo), vale o código das condicionais quando é um só; com vários, o cliente de mesmo nome (?rev=). Nunca mistura.
  let cli = /^\d{1,10}$/.test(codParam) ? codParam : clientes.length === 1 ? clientes[0] : "";
  if (!cli && clientes.length > 1) {
    const nome = semAc(url.searchParams.get("rev"));
    const cad = nome ? await todasAsPaginas("dmaam", { filtro: { aam_codigo: { in: clientes } }, campos: ["aam_codigo", "aam_nome"] }) : [];
    const achou = cad.filter((x) => semAc(x.aam_nome) === nome);
    cli = achou.length === 1 ? String(achou[0].aam_codigo).trim() : "";
  }
  if (!cli) return json({ cliente: "", lista: [], foraDoCliente: [], ambiguo: clientes.length > 1 });
  const fora = base.filter((l) => String(l.afi_cliente || "").trim() !== cli).map((l) => String(l.afi_codigo).trim());   // do acerto, mas de OUTRA cliente na DevMaster
  const agora = Date.now(); let c = cache.get(cli);
  if (!c || agora - c.em >= TTL) {
    const linhas = await todasAsPaginas("dmafi", { filtro: { afi_cliente: cli }, campos: ["afi_codigo", "afi_data", "afi_status", "afi_qtditens", "afi_valortotal", "afi_xreposicao", "afi_dtfechamento"] });
    const lista = linhas.map((l) => ({ numero: String(l.afi_codigo || "").trim(), qtd: Number(l.afi_qtditens) || 0, valor: Math.round((Number(l.afi_valortotal) || 0) * 100) / 100, status: String(l.afi_status || "").trim(), data: dia(l.afi_data), fechamento: dia(l.afi_dtfechamento), reposicao: String(l.afi_xreposicao || "").trim() === "S" }))
      .filter((x) => x.numero).sort((x, y) => (y.data || "").localeCompare(x.data || "")).slice(0, 200);
    c = { em: agora, lista }; cache.set(cli, c);
  }
  // só o que interessa: as do acerto (da própria cliente) e as que continuam ABERTAS na DevMaster; as encerradas e não usadas não saem do servidor
  const lista = c.lista.filter((x) => x.status === "A" || (nums.includes(x.numero) && !fora.includes(x.numero)));
  return json({ cliente: cli, lista, foraDoCliente: fora });
});
