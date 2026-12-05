// KITS NOVOS NA CONTA DA REPRESENTANTE (03/12/2026, Marcus: "não está indo os kits novos lá do setor de kits novos para o app delas").
// A tela Kits novos do app da representante (Admin) lê o módulo kn, mas a conta dela nunca recebia esse módulo (MODULOS_REP): a tela ficava vazia
// e os kits só chegavam ao app antigo das lojas, que elas não usam mais. Aqui:
//  - respostaKnRep: só os kits novos direcionados a ela, pelo mesmo código que o envio ao app antigo usa (sincronizar.js › repCodDe).
//    Kit que não é dela desce só como marca {id, status:"aguardando"} (sem nome nem dado), para sumir da tela dela quando a Michele redireciona ou o kit volta.
//  - responderKitNovoRep: Agendar (marca o dia da entrega; não entra em listagem) e Recusar, com a mesma regra das respostas do app antigo (sincronizar.js › aplicarResposta).
import { consulta } from "../db.js";
import { nomeDaRep } from "../rep-filtro.js";
import { lerModulo } from "./base.js";
import { aplicarResposta, codigosDasReps, repCodDe } from "./sincronizar.js";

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

const DIA_MS = 86400000;
const isoLocal = (t) => new Date(t - 3 * 3600000).toISOString().slice(0, 10);   // dia em Brasília (UTC-3, sem horário de verão)
// POST /api/representante/kits-novos {id, acao:"agendar", data:"AAAA-MM-DD"} | {id, acao:"recusar", motivo}
// Agendar (03/12/2026, Leonardo: "só marcar a data"; Mayara não conseguia marcar a entrega de hoje): grava só o dia da entrega, de hoje até 60 dias.
// O kit novo já vem montado pelo setor de Kits novos, então não entra em listagem nenhuma (antes entrava e a Montagem montava outro).
export async function responderKitNovoRep(eu, b) {
  const cods = codigos(eu.repCods && eu.repCods.length ? eu.repCods : eu.repCod);
  const id = String((b && b.id) || ""), acao = b && b.acao;
  if (!/^KN[A-Za-z0-9_-]{1,60}$/.test(id) || (acao !== "agendar" && acao !== "recusar")) return { ok: false, erro: "Pedido inválido." };
  const [kn, ag] = await Promise.all([lerModulo("kn"), lerModulo("agend")]);
  const item = kn["k_" + id], reps = codigosDasReps(ag);
  if (!ehKit("k_" + id, item) || !dela(item, reps, cods)) return { ok: false, erro: "Esse kit novo não está mais com você. Atualize a página." };
  const resp = { externalId: id, representanteCod: repCodDe(item, reps).cod, status: acao === "agendar" ? "agendado" : "recusado", agendadoPara: null, periodo: null,
    motivo: acao === "recusar" ? String(b.motivo || "").trim().slice(0, 300) || "Recusou pelo app" : null, respondidoEm: new Date().toISOString() };
  if (acao === "agendar") {
    if (item.status !== "direcionada") return { ok: false, erro: "Esse kit novo já está em uma listagem." };
    const data = String((b && b.data) || ""), agora = Date.now();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || isNaN(Date.parse(data + "T12:00:00Z"))) return { ok: false, erro: "Escolha o dia da entrega." };
    if (data < isoLocal(agora)) return { ok: false, erro: "Escolha hoje ou um dia depois de hoje." };
    if (data > isoLocal(agora + 60 * DIA_MS)) return { ok: false, erro: "Escolha um dia dentro dos próximos 60 dias." };
    if (item.agendamentoApp && item.agendamentoApp.data === data) return { ok: true, status: item.status, data };   // mesmo dia de novo (toque repetido): nada muda
    resp.agendadoPara = data;
  }
  const a = await aplicarResposta(item, resp, null, true);
  if (a.erro) return { ok: false, erro: a.erro };
  if (!a.novo) return { ok: false, erro: "Nada mudou nesse kit novo. Atualize a página." };
  return { ok: true, status: a.novo.status, data: resp.agendadoPara || null };
}
