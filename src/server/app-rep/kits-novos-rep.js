// KITS NOVOS NA CONTA DA REPRESENTANTE (03/12/2026, Marcus: "não está indo os kits novos lá do setor de kits novos para o app delas").
// A tela Kits novos do app da representante (Admin) lê o módulo kn, mas a conta dela nunca recebia esse módulo (MODULOS_REP): a tela ficava vazia
// e os kits só chegavam ao app antigo das lojas, que elas não usam mais. Aqui:
//  - respostaKnRep: só os kits novos direcionados a ela, pelo mesmo código que o envio ao app antigo usa (sincronizar.js › repCodDe).
//    Kit que não é dela desce só como marca {id, status:"aguardando"} (sem nome nem dado), para sumir da tela dela quando a Michele redireciona ou o kit volta.
//  - responderKitNovoRep: Agendar (entra na listagem que ela escolheu) e Recusar, com a mesma regra das respostas do app antigo (sincronizar.js › aplicarResposta).
import { consulta } from "../db.js";
import { lerPrefixos } from "../estado-itens.js";
import { nomeDaRep } from "../rep-filtro.js";
import { lerModulo } from "./base.js";
import { aplicarResposta, codigosDasReps, repCodDe } from "./sincronizar.js";
import { montarListagens } from "../../apps/montagem/domain/app-rep.js";

const VIVOS = ["direcionada", "na listagem"];
const ehKit = (k, item) => k.startsWith("k_") && !!item && !!item.id && String(item.id).startsWith("KN");
const codigos = (repCod) => [].concat(repCod).map(String).filter(Boolean);   // conta com mais de um cadastro (Thalita: BI, CU, CV): kit de qualquer um deles
const dela = (item, reps, cods) => VIVOS.includes(item.status) && cods.includes(String(repCodDe(item, reps).cod || ""));

// leitura do módulo kn pela conta de representante. A versão é a do módulo kn (muda a cada direcionamento, resposta ou entrega).
export async function respostaKnRep(desde, repCod) {
  const v = await consulta("select versao from sorelly.estado_modulo where modulo = 'kn'");
  const versao = v.rows[0] ? Number(v.rows[0].versao) : 0;
  if (desde !== undefined && desde > 0 && versao > 0 && versao === desde) return { modulo: "kn", versao, igual: true };
  const cods = codigos(repCod);
  const [kn, ag] = await Promise.all([lerModulo("kn"), lerModulo("agend")]);
  const reps = codigosDasReps(ag), nome = (await nomeDaRep(cods[0])) || "";
  const conteudo = {};
  Object.entries(kn).forEach(([k, item]) => {
    if (!ehKit(k, item)) return;
    // a tela dela compara o nome do kit com o da listagem (o do Agendamento): o kit desce com esse nome; no banco nada muda
    conteudo[k] = dela(item, reps, cods) ? Object.assign({}, item, { rep: nome || item.rep }) : { id: item.id, status: "aguardando", rep: null, repCod: null };
  });
  return { modulo: "kn", versao, conteudo };
}

// POST /api/representante/kits-novos {id, acao:"agendar", lid} | {id, acao:"recusar", motivo}
export async function responderKitNovoRep(eu, b) {
  const cods = codigos(eu.repCods && eu.repCods.length ? eu.repCods : eu.repCod);
  const id = String((b && b.id) || ""), acao = b && b.acao;
  if (!/^KN[A-Za-z0-9_-]{1,60}$/.test(id) || (acao !== "agendar" && acao !== "recusar")) return { ok: false, erro: "Pedido inválido." };
  const [kn, ag] = await Promise.all([lerModulo("kn"), lerModulo("agend")]);
  const item = kn["k_" + id], reps = codigosDasReps(ag);
  if (!ehKit("k_" + id, item) || !dela(item, reps, cods)) return { ok: false, erro: "Esse kit novo não está mais com você. Atualize a página." };
  const resp = { externalId: id, representanteCod: repCodDe(item, reps).cod, status: acao === "agendar" ? "agendado" : "recusado", agendadoPara: null, periodo: null,
    motivo: acao === "recusar" ? String(b.motivo || "").trim().slice(0, 300) || "Recusou pelo app" : null, respondidoEm: new Date().toISOString() };
  let lid = null;
  if (acao === "agendar") {
    if (item.status !== "direcionada") return { ok: false, erro: "Esse kit novo já está em uma listagem." };
    const rpo = await lerPrefixos("rpo", ["l_", "lx_"]);
    const l = montarListagens(rpo).find((x) => x.id === String(b.lid || ""));
    if (!l || !cods.includes(String(l.repCod || "")) || l.fechada) return { ok: false, erro: "Essa listagem não está aberta. Atualize a página e escolha outra." };
    resp.agendadoPara = l.data; lid = l.id;
  }
  const a = await aplicarResposta(item, resp, lid);
  if (a.erro) return { ok: false, erro: a.erro };
  if (!a.novo) return { ok: false, erro: "Nada mudou nesse kit novo. Atualize a página." };
  return { ok: true, status: a.novo.status, lid: a.novo.lid || null };
}
