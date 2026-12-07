export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// 60 s (23/11/2026): a carteira grande (Veridiana, 202 revendedoras) leva ~25 s com a base da DevMaster fria; com o limite padrão da Vercel a rota estourava e o app mostrava só 1 revendedora.
export const maxDuration = 60;
// Revendedoras de UMA representante, para o app dela (01/11/2026, Marcus). Só leitura, da DevMaster API 2.
//   GET /api/representante/revendedoras?rep=Dayanne   -> {rep, vendedor, total, itens:[{cod, nome, celular, cidade, prevDevol, vendas:[{d,v}] (3 últimas, sem brinde, mais nova primeiro)}]}
// O código do vendedor sai do NOME da representante (tabela de vendedores da DevMaster). Hoje a Diretoria vê qualquer representante; a representante só vê a si mesma (nome da conta).
import { erro, json, rota } from "@/server/http";
import { listaAgenda, listaRevendedoras, vendedores } from "@/server/revendedoras";
import { codigosDe } from "@/server/rep-codigos";
import { vendasDoApp, vendasDoCiclo } from "@/server/venda-app";

// Venda do app (do mês e do ciclo): src/server/venda-app.js (02/12/2026, a mesma leitura da ficha e do valor automático do kit).

const sem = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export const GET = rota(async (req, { eu, url }) => {
  // CONTA DE REPRESENTANTE (rep_cod = código do vendedor na DevMaster, 23/11/2026): vale SEMPRE o código da conta; o que vier no endereço é ignorado. Há 3 Vanessas na DevMaster: pelo nome não dá.
  const pedida = url.searchParams.get("rep") || (eu.repCod ? eu.nome : "");
  if (!pedida) return erro("Diga qual representante (?rep=nome).", 400);
  if (!eu.repCod && eu.perfil !== "ADMIN" && sem(eu.nome).split(" ")[0] !== sem(pedida).split(" ")[0]) return erro("A representante só vê as próprias revendedoras.", 403);
  const mapa = await vendedores();
  const alvo = sem(pedida).split(" ")[0];
  // MAIS DE UM CADASTRO (24/11/2026): a conta da Thalita traz BI, CU e CV; a carteira é a soma dos três.
  const meus = eu.repCod ? codigosDe(eu).filter((c) => mapa.has(c)) : [];
  const forcado = eu.repCod ? null : url.searchParams.get("vendedor");   // quando há vários vendedores com o mesmo primeiro nome (Jessica, Thalita), a Diretoria diz o código
  const achados = eu.repCod ? meus.map((c) => [c, mapa.get(c)]) : [...mapa.entries()].filter(([c, nome]) => forcado ? c === forcado : sem(nome).split(" ")[0] === alvo);
  if (eu.repCod ? !achados.length : achados.length !== 1) return json({ rep: pedida, vendedor: null, total: 0, itens: [], candidatos: achados.map(([c, n]) => ({ cod: c, nome: n })), aviso: achados.length ? "Mais de um vendedor com esse nome na DevMaster: passe ?vendedor=código." : "Nenhum vendedor da DevMaster com esse nome." });
  const cod = achados[0][0], codigos = achados.map(([c]) => c);
  const [dados, apps, ciclos] = await Promise.all([listaRevendedoras(), vendasDoApp().then((m) => [m], () => [null]),
    Promise.all(codigos.map((c) => vendasDoCiclo(c).catch(() => null)))]);   // a venda do app corre junto com a DevMaster (antes uma esperava a outra)
  // vale a venda do CICLO (tela inicial do app); a do mês só entra para quem não tem cartão no ciclo (ver vendasDoCiclo)
  const app = apps.some(Boolean) || ciclos.some(Boolean) ? new Map(apps.concat(ciclos).flatMap((m) => (m ? [...m.entries()] : []))) : null;
  // Data do acerto (05/11/2026, Marcus): a lista de revendedoras não traz a data; ela vem da AGENDA: a atividade ACERTOS marcada na DevMaster (vale a data dela) ou, sem atividade, a devolução prevista do kit (afi_prevdevol).
  const agenda = await listaAgenda().catch(() => null), quando = new Map(((agenda && agenda.itens) || []).map((a) => [a.cod, a.agendaEm || a.prev || null]));
  const itens = dados.itens.filter((i) => i.conds.some((c) => codigos.includes(c.vd) && c.d)).map((i) => ({ cod: i.cod, nome: i.nome, celular: i.celular || "", cidade: i.cidade || "", bairro: i.bairro || "", prevDevol: quando.get(i.cod) || i.prevDevol || null, vendas: i.vendas || [], vendas4: i.vendas4 || i.vendas || [], vm: i.vm || {} }));   // vm = vendido líquido por mês calendário {"2026-11": valor}: o app mostra o mês atual de verdade
  if (app) itens.forEach((i) => { const a = app.get(String(i.cod).padStart(6, "0")); if (a) { i.vendaApp = a.venda; i.pecasApp = a.pecas; i.vendaAppEm = a.em; if (a.acerto) { i.prevDevolDm = i.prevDevol; i.prevDevol = a.acerto; } } });   // data do acerto: a do APP vale primeiro (a mesma do app da representante); sem ela, a da DevMaster
  return json({ rep: pedida, vendedor: cod, total: itens.length, comVendaDoApp: !!app, itens });
});
