// Sincronização admin → app da representante (05/11/2026; contrato, seção 3). Roda a cada 60 s pelo agendador da Vercel (vercel.json; o relógio do
// instrumentation.js saiu em 30/11/2026, nunca era ligado) e sob demanda (POST /api/app-rep/sincronizar, Diretoria). Três passos, cada um independente (erro num não para os outros):
//  1) Kits novos: o que a Michele direcionou (módulo kn, status "direcionada") vai para o app da representante (PUT /admin/kits-novos/:id);
//     o que voltou para ela (status "aguardando", sem representante) sai do app (DELETE). Guarda o que já foi enviado em ks_<id> (módulo rpo).
//  2) Respostas: puxa quem agendou ou recusou (GET /admin/kits-novos/respostas?desde=). Agendou e tem listagem aberta naquele dia: o kit novo
//     entra na listagem (como NOVA_INCLUIR); sem listagem, fica "agendado para dd/mm" para a Michele incluir. Recusou: o kit volta para a Michele,
//     com a recusa registrada (conta para o bloqueio de 2 recusas).
//  3) Kit pronto: kit do app bipado = aviso no celular da representante (POST /admin/listagens/avisos), uma vez por kit.
import { pool } from "../db.js";
import { emTransacao, gravarItens, lerPrefixos, lerPrefixosCli } from "../estado-itens.js";
import { gravarCache, lerCache, mesmoValor } from "../cache-servidor.js";
import { gravarModulo, lerModulo, sem } from "./base.js";
import { gravarModulo as gravarModuloSeguro } from "../estado-modulo.js";
import { publicarFichas } from "./fichas-admin-rep.js";
import { chamarApp, configurado, podeGravar } from "./cliente-app.js";
import { MAX_LISTAGEM, PRAZO_PEDIDO_HORAS, capacidade, horasAteRetirada, montarKits, montarListagens, vivo } from "../../apps/montagem/domain/app-rep.js";
import { PERFIS0 } from "../../apps/kits-novos/domain/regioes-rep.js";
import { enderecoDe, foneContato, primeiroNome, trabalhoDe } from "../../apps/kits-novos/domain/padroniza.js";

// Código da representante do kit: o código gravado no kit (repCod) vale mais; sem ele, só o nome que bate com UMA representante. Nome ambíguo = sem código e aviso claro.
export function repCodDe(item, reps) {
  if (item.repCod) { const c = reps.valido(item.repCod); return c ? { cod: c } : { erro: `código "${item.repCod}" não é de uma representante ativa no Agendamento` }; }
  if (!item.rep) return {};
  const cod = reps.get(sem(item.rep));
  if (cod) return { cod };
  return { erro: reps.ambiguo(item.rep) ? `representante "${item.rep}" é ambígua (há mais de uma ativa com esse nome): direcione de novo escolhendo o nome completo` : `representante "${item.rep}" sem código no Agendamento (Configurador)` };
}
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const hash = (t) => { let h = 7; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 1000003; return String(h); };
const texto = (v, max) => (v == null ? null : String(v).trim().slice(0, max) || null);

// Nome da representante no quadro dos kits novos ("Thalita") → código do vendedor (Agendamento: "BI" = "Thalita Torazzi").
// Ordem: nome ou apelido igual ao do Agendamento; nome completo do mapa das representantes (PERFIS0.completo, "Thalita Torazzi Arndt",
// que começa com o nome do Agendamento); primeiro nome, só se for de UMA representante ativa (há 3 Thalitas: BI, CV e CU).
function codigosDasReps(ag) {
  const ativos = ((ag.config && ag.config.representantes) || []).filter((r) => r && r.nome && r.codigo && r.ativo !== false);
  const porNome = new Map();
  ativos.forEach((r) => [r.nome].concat(r.apelidos || []).forEach((n) => { if (n) porNome.set(sem(n), String(r.codigo)); }));
  const cache = new Map();
  return {
    // 30/11/2026: o kit guarda o CÓDIGO da representante (repCod); o nome é só para mostrar. valido() confere o código no Agendamento (ativas).
    valido(cod) { const c = String(cod || "").trim(); return c && ativos.some((r) => String(r.codigo) === c) ? c : undefined; },
    // nome de quadro que bate com mais de uma ativa pelo primeiro nome (Jessica, Leticia): nunca recebe código sozinho
    ambiguo(nomeQuadro) {
      const n = sem(nomeQuadro); if (!n || porNome.has(n)) return false;
      const primeiro = n.split(" ")[0];
      return ativos.filter((r) => sem(r.nome).split(" ")[0] === primeiro).length > 1 && this.get(nomeQuadro) === undefined;
    },
    get(nomeQuadro) {
      const n = sem(nomeQuadro);
      if (!n) return undefined;
      if (cache.has(n)) return cache.get(n);
      let cod = porNome.get(n);
      if (!cod) {
        const chave = Object.keys(PERFIS0).find((k) => sem(k) === n);
        const completo = sem((chave && PERFIS0[chave].completo) || nomeQuadro);
        const pelaFrente = ativos.filter((r) => completo === sem(r.nome) || completo.startsWith(sem(r.nome) + " "));
        if (pelaFrente.length === 1) cod = String(pelaFrente[0].codigo);
      }
      if (!cod) {
        const primeiro = n.split(" ")[0];
        const mesmos = ativos.filter((r) => sem(r.nome).split(" ")[0] === primeiro);
        if (mesmos.length === 1) cod = String(mesmos[0].codigo);
      }
      cache.set(n, cod);
      return cod;
    },
  };
}
// Endereço da casa que veio do cadastro da DevMaster (dm), se o kit não tem o campo end (Marcus, 26/11/2026: o endereço da casa também vai para o app)
function casaDevMaster(d) { const m = (d && d.dm) || {}; return [enderecoDe(m.end), m.bai, m.cep ? String(m.cep).replace(/^(d{5})(d{3})$/, "$1-$2") : ""].filter(Boolean).join(" · "); }
// Observação da Michele que ajuda a representante (sem as marcas internas: expositor já vai no tipo do kit; "falta ligar/CRM" é da Michele)
export function obsOperacional(d) {
  const partes = String((d && d.obs) || "").split("|").map((x) => x.trim()).filter((x) => x && !/falta ligar|expositor|crm/i.test(x));
  return partes.length ? "Obs.: " + partes.join(" · ") : "";
}
// corpo do PUT /admin/kits-novos/:externalId (validação do backend: kits-novos.validation.ts)
export function payloadKit(item, dados, repCod) {
  const d = dados || {};
  // contatos de referência: no kndados ficam em c1n/c1t/c1r, c2…, c3… (25/11/2026: antes o app recebia a lista vazia)
  const doKit = [1, 2, 3].map((n) => ({ nome: d["c" + n + "n"], fone: d["c" + n + "t"], rel: d["c" + n + "r"] }));
  const refs = (Array.isArray(d.refs) ? d.refs : Array.isArray(d.contatos) ? d.contatos : doKit)
    .map((c) => ({ nome: texto(primeiroNome(c.nome), 255) || "", telefone: texto(foneContato(c.fone || c.telefone), 40) || "", relacao: texto(c.rel || c.relacao, 120) || "" }))
    .filter((c) => c.nome || c.telefone).slice(0, 10);
  const prata = /prata/i.test(String(d.mod || item.mod || ""));
  const tr = trabalhoDe({ prof: d.prof || item.profissao, trab: d.trab || item.trab, trabEnd: d.trabEnd || item.trabEnd });   // Marcus, 26/11/2026: profissão, local e endereço do trabalho padronizados também para o app
  return {
    representanteCod: repCod, nome: texto(item.nome || d.nome, 255) || "Revendedora nova", telefone: texto(foneContato(d.tel || d.fone || d.celular || d.whats || item.fone), 40),
    cidade: texto(item.cidade || d.cid, 255) || "Curitiba", bairro: texto(item.bairro || d.bai, 255),
    tipoKit: (prata ? "Kit Prata" : "Kit Misto") + (item.expositor || /EXPOSITOR/i.test(String(d.obs || "")) ? " + expositor" : ""), valor: r2(item.valor || d.val || 0),
    profissao: texto(tr.prof, 255), enderecoResidencial: texto(d.end || d.endereco || item.endereco || casaDevMaster(d), 500),
    enderecoTrabalho: texto([tr.local, tr.end].filter(Boolean).join(" · "), 500), disponibilidade: texto([d.disp || item.disp, obsOperacional(d)].filter(Boolean).join(" · "), 500),
    contatos: refs,
  };
}

async function enviarKitsNovos(r) {
  const [kn, dados, ag, ks] = await Promise.all([lerModulo("kn"), lerModulo("kndados").catch(() => ({})), lerModulo("agend"), lerPrefixos("rpo", ["ks_"])]);
  const reps = codigosDasReps(ag);
  for (const [chave, item] of Object.entries(kn)) {
    if (!chave.startsWith("k_") || !item || !item.id || !String(item.id).startsWith("KN")) continue;
    const id = String(item.id), st = ks["ks_" + id];
    const ehDirecionada = item.status === "direcionada" && (item.rep || item.repCod), rc = ehDirecionada ? repCodDe(item, reps) : {}, repCod = rc.cod || null;
    try {
      if (repCod) {
        const p = payloadKit(item, dados["r_" + id.slice(2)], repCod), h = hash(JSON.stringify(p));
        if (st && st.hash === h && !st.retirado) continue;
        const res = await chamarApp("PUT", "/admin/kits-novos/" + encodeURIComponent(id), p);
        if (!res.ok) { r.erros.push(`kit ${id}: ${res.erro}`); continue; }
        await gravarItens("rpo", { ["ks_" + id]: { repCod, rep: item.rep, hash: h, enviadoEm: new Date().toISOString(), retirado: false } }, "app", "sincronizar");
        r.enviados++;
        await marcarAtend(id, "recebido", !!(st && st.repCod && st.repCod !== repCod)).catch(() => {});   // redirecionado para outra representante: o atendimento recomeça em Recebido
      } else if (st && !st.retirado && (!item.rep || !["direcionada", "na listagem"].includes(item.status))) {   // voltou para a Michele, entregue, cancelado ou excluído no quadro
        const res = await chamarApp("DELETE", "/admin/kits-novos/" + encodeURIComponent(id));
        if (!res.ok && res.status !== 404) { r.erros.push(`retirar ${id}: ${res.erro}`); continue; }
        await gravarItens("rpo", { ["ks_" + id]: Object.assign({}, st, { retirado: true, retiradoEm: new Date().toISOString() }) }, "app", "sincronizar");
        r.retirados++;
      } else if (ehDirecionada && !repCod) {
        r.erros.push(`kit ${id}: ${rc.erro}`);
      }
    } catch (e) { r.erros.push(`kit ${id}: ${e.message}`); }
  }
}

// Muda UM kit no quadro (kndados, chave r_<id>) com a mesma trava de gravação da resposta do app. fn(kit) devolve o kit novo, ou null se não há o que mudar.
async function patchKit(idSemKN, fn) {
  const chave = "r_" + idSemKN, kn = await lerModulo("kndados"), novo = fn(kn[chave]);
  if (!novo) return false;
  await gravarModuloSeguro("kndados", { [chave]: novo }, "chaves", "app-rep", (guardado) => { const n = fn(guardado[chave]); return n ? Object.assign({}, guardado, { [chave]: n }) : guardado; });
  return true;
}
const semKN = (id) => String(id || "").replace(/^KN/, "");
const valido = (k) => !!k && !!k.id && !k.excluido;
// STATUS DE ATENDIMENTO (30/11/2026): campo atend = {st, em}, SEPARADO da etapa (st: liberado, solicitado, bipado, entregue) e da preparação do kit (status do kit na listagem).
// Valores que o app já dá hoje: recebido (enviado ao app), agendado, reagendado, recusado, entregue. "Aguardando contato" = recebido sem resposta (derivado na tela).
// "Contato realizado" e "Não atendeu" dependem do backend do app (hoje só devolve agendado e recusado): ficam pendentes, não são inventados aqui.
async function marcarAtend(id, st, sobrescreve) {
  const em = new Date().toISOString();
  return patchKit(semKN(id), (k) => (!valido(k) || (k.atend && (!sobrescreve || k.atend.st === st)) ? null : Object.assign({}, k, { atend: { st, em } })));
}
async function marcarDivergencia(id, texto) {
  return patchKit(semKN(id), (k) => (!valido(k) || k.divergencia === texto ? null : Object.assign({}, k, { divergencia: texto, hist: (k.hist || []).concat([{ em: Date.now(), quem: "App da representante", txt: texto }]) })));
}

// KIT NOVO ENTREGUE PELA REPRESENTANTE (09/12/2026, Michele via Leonardo: "condicional entregue = kit entregue").
// 1) Ela toca em Entreguei no app do Admin: o quadro da Michele ganha o atendimento "entregue" e a linha no histórico; a ETAPA não muda (falta o agendamento conferir a condicional).
// 2) O agendamento confere a condicional no Consolidado (src/server/kn-condicional.js): a etapa vira Entregue, com a data que a representante informou.
// Kit já Entregue, Devolvido ou Cancelado no quadro não muda (a Michele pode ter avançado à mão antes).
const FECHADO = ["entregue", "devolvido", "cancelado"];
const diaBR = (iso) => String(iso || "").split("-").reverse().slice(0, 2).join("/");
export async function kitNovoMarcadoEntregue(knId, data, repNome) {
  return patchKit(semKN(knId), (k) => (!valido(k) || FECHADO.includes(k.st) || (k.atend && k.atend.st === "entregue" && k.atend.dia === data) ? null
    : Object.assign({}, k, { atend: { st: "entregue", em: new Date().toISOString(), dia: data }, hist: (k.hist || []).concat([{ em: Date.now(), quem: repNome || "App da representante", txt: "Representante marcou o kit como entregue em " + diaBR(data) + " (falta o agendamento conferir a condicional)" }]) })));
}
export async function kitNovoConferido(knId, data, quem) {
  return patchKit(semKN(knId), (k) => (!valido(k) || FECHADO.includes(k.st) ? null
    : Object.assign({}, k, { st: "entregue", ret: data, ap: false, apEm: null, atend: { st: "entregue", em: new Date().toISOString(), dia: data },
      hist: (k.hist || []).concat([{ em: Date.now(), quem: quem || "Agendamento", txt: "Condicional conferida pelo agendamento: kit entregue em " + diaBR(data) }]) })));
}

// DECISÃO PURA da resposta do app (testável sem banco): devolve {novo, listagem, atend} ou null. listagem: "incluir" (1ª vez), "mover" (reagendou), "remover" (recusou com o kit já na listagem).
export function decidirResposta(item, resp) {
  const ag = { data: resp.agendadoPara || null, periodo: resp.periodo || null, em: resp.respondidoEm };
  if (resp.status === "agendado") {
    if (item.status === "direcionada") return { novo: Object.assign({}, item, { agendamentoApp: ag }), listagem: ag.data ? "incluir" : null, atend: "agendado" };
    if (item.status === "na listagem") {
      const a = item.agendamentoApp || {};
      if (a.data === ag.data && (a.periodo || null) === ag.periodo) return null;   // mesma resposta de novo: nada a fazer (sem duplicar)
      return { novo: Object.assign({}, item, { agendamentoApp: ag, reagendamentos: (item.reagendamentos || 0) + 1 }), listagem: ag.data ? "mover" : null, atend: "reagendado" };
    }
    return null;
  }
  if (resp.status === "recusado" && (item.status === "direcionada" || item.status === "na listagem")) {
    const iso = String(resp.respondidoEm || "").slice(0, 10), data = iso.split("-").reverse().slice(0, 2).join("/");
    const rec = { rep: item.rep, rev: item.nome, data, iso, motivo: resp.motivo || "Recusou pelo app" };
    const novo = Object.assign({}, item, { status: "aguardando", rep: null, repCod: null, agendamentoApp: null, lid: null, kitId: null, recusadaPor: (item.recusadaPor || []).concat([item.rep]), recusasApp: (item.recusasApp || []).concat([rec]) });
    return { novo, listagem: item.status === "na listagem" ? "remover" : null, atend: "recusado" };
  }
  return null;
}
// DECISÃO PURA da entrega: só vale com a entrega ASSINADA (kitNovoEntregue). Bipado, pronto ou retirado NÃO é entrega.
export function entregaConfirmada(kitMontagem) { return !!kitMontagem && !!kitMontagem.origemNova && !!kitMontagem.kitNovoEntregue; }

// reagendou ou recusou depois de agendar: mexe no kit da listagem só se ele ainda não foi montado (status pendente); senão devolve o motivo para a Michele resolver
async function ajustarListagem(acao, item, resp) {
  return emTransacao("rpo", async (cli) => {
    const rpo = await lerPrefixosCli(cli, "rpo", ["l_", "lx_", "k_", "kx_", "ke_"]), kits = montarKits(rpo), k = kits.find((x) => x.id === item.kitId);
    if (!k) return { ok: false, motivo: "o kit não está mais na listagem da representante" };
    if (k.status !== "pendente") return { ok: false, motivo: "o kit já está em preparação (" + k.status + "): ajustar à mão na Montagem" };
    if (acao === "remover") { await gravarItens("rpo", { ["kx_" + k.id]: { _apagado: true, em: new Date().toISOString(), motivo: "recusa pelo app" } }, "app", "sincronizar", cli); return { ok: true }; }
    const l = montarListagens(rpo).filter((x) => String(x.repCod) === String(resp.representanteCod) && !x.fechada && x.data === resp.agendadoPara).find((x) => kits.filter((q) => q.lid === x.id).length < capacidade(x));
    if (!l) return { ok: false, motivo: "não há listagem aberta com vaga em " + String(resp.agendadoPara).split("-").reverse().slice(0, 2).join("/") + ": criar a listagem ou ajustar à mão" };
    if (l.id !== k.lid) await gravarItens("rpo", { ["kx_" + k.id]: Object.assign({}, rpo["kx_" + k.id] || {}, { lid: l.id, atrasado: horasAteRetirada(l) < PRAZO_PEDIDO_HORAS, periodoAtend: resp.periodo || null }) }, "app", "sincronizar", cli);
    return { ok: true, lid: l.id };
  });
}

// agendou: põe o kit novo na listagem aberta da representante naquele dia (se houver e couber)
// lid (03/12/2026): a representante escolheu a listagem no app do Admin (kits-novos-rep.js); vale só essa listagem, se for dela, aberta e com vaga
async function incluirNaListagem(item, resp, repNome, lid) {
  // 03/12/2026 (kit novo chegava "zerado" na entrega): a entrega acha as peças pela condicional aberta da revendedora na DevMaster, pelo código dela (codRev).
  // O kit novo nascia sem esse código; ele está no quadro de Kits novos (kndados r_<id>.dm.cod, gravado quando o kit é cadastrado na DevMaster).
  const dmK = await pool().query("select conteudo->$1->'dm'->>'cod' as cod from sorelly.estado_modulo where modulo = 'kndados'", ["r_" + semKN(item.id)]).catch(() => null);
  const codRevK = String((dmK && dmK.rows[0] && dmK.rows[0].cod) || "").replace(/\D/g, "");
  return emTransacao("rpo", async (cli) => {
    const rpo = await lerPrefixosCli(cli, "rpo", ["l_", "lx_", "k_", "kx_", "ke_"]);
    const ls = montarListagens(rpo).filter((l) => String(l.repCod) === String(resp.representanteCod) && !l.fechada && (lid ? l.id === lid : l.data === resp.agendadoPara));
    const kits = montarKits(rpo);
    // 03/12/2026 (Jaqueline, da Jessica Castro, entrou 5 vezes na mesma listagem com toques repetidos): o mesmo kit novo nunca entra duas vezes.
    // A transação trava o rpo, então o 2º pedido já enxerga o kit criado pelo 1º e devolve esse mesmo.
    const ja = kits.find((k) => k.origemNova === item.id);
    if (ja) return { lid: ja.lid, kitId: ja.id };
    const l = ls.find((x) => kits.filter((k) => k.lid === x.id).length < capacidade(x));
    if (!l) return null;
    const id = "KN" + Date.now().toString(36);
    const k = {
      id, lid: l.id, rev: item.nome, bairro: item.bairro || "—", endereco: null, prio: false, tipo: "ac_kit", vendas: [], valor: item.valor || 0, manual: false, defPor: null, defEm: Date.now(),
      pref: { aro: "", ouro: 0, evitar: null, enc: 0 }, status: "pendente", designada: null, motivo: null, ajustes: 0, montId: null, iniM: null, fimM: null, pausaMs: 0, pausadoEm: null, tempoM: null,
      supId: null, supEm: null, bipId: null, iniB: null, fimB: null, valorReal: null, divReg: false, corrigido: false, retEm: null, retPor: null, ultimaHora: false,
      atrasado: horasAteRetirada(l) < PRAZO_PEDIDO_HORAS, aval: null, ordem: kits.filter((x) => x.lid === l.id).length + 1,
      tipoKit: item.expositor ? "kit_novo_exp" : "kit_novo", cond: { nums: [], pegas: false, nova: "" }, origemNova: item.id, porApp: true, fone: "", codRev: codRevK ? codRevK.padStart(6, "0") : null,
      horaAtend: null, periodoAtend: resp.periodo || null, regrasVersaoId: null, remarcacoes: 0, remarcacoesLista: [], origem: "app", repCod: String(resp.representanteCod), rep: l.rep || repNome, criadoEm: new Date().toISOString(),   // 03/12/2026: o nome da listagem (o do Agendamento, "Anne Asley"), não o do quadro ("Anne")
    };
    await gravarItens("rpo", { ["k_" + id]: k }, "app", "sincronizar", cli);
    return { lid: l.id, kitId: id };
  });
}

// A resposta do app também fica no próprio kit novo (kndados), para todo mundo ver no quadro e no detalhe (25/11/2026; antes só no módulo kn,
// lido do navegador de quem tinha a Montagem aberta). Recusa: tira a representante do kit e grava a recusa (recs), que conta no bloqueio.
async function respostaNoKit(resp, item) {
  const id = String(resp.externalId || "").replace(/^KN/, ""), chave = "r_" + id;
  const quando = String(resp.respondidoEm || new Date().toISOString());
  const app = { tipo: resp.status, data: resp.agendadoPara || null, periodo: resp.periodo || null, motivo: resp.motivo || null, rep: item.rep || null, em: quando };
  const muda = (k) => {
    if (!k || !k.id || k.excluido) return null;
    if (k.app && k.app.em === quando && k.app.tipo === resp.status) return null;   // já gravada
    const n = Object.assign({}, k, { app });
    if (resp.status === "agendado") {
      const reag = !!(k.app && k.app.tipo === "agendado" && (k.app.data !== app.data || k.app.periodo !== app.periodo));
      n.agDia = app.data; n.agPer = app.periodo; n.atend = { st: reag ? "reagendado" : "agendado", em: quando }; n.divergencia = null;
      n.hist = (k.hist || []).concat([{ em: Date.now(), quem: "App da representante", txt: item.rep + (reag ? " reagendou pelo app" : " agendou pelo app") + (app.data ? " para " + app.data.split("-").reverse().join("/") : "") + (app.periodo ? " (" + app.periodo + ")" : "") }]);
    } else if (resp.status === "recusado") {
      if (k.rep && sem(k.rep) === sem(item.rep)) { n.rep = ""; n.repCod = null; }
      n.atend = { st: "recusado", em: quando }; n.divergencia = null;
      n.recs = (k.recs || []).concat([{ rep: item.rep, iso: quando.slice(0, 10), motivo: app.motivo || "Recusou pelo app", via: "app" }]);
      n.hist = (k.hist || []).concat([{ em: Date.now(), quem: "App da representante", txt: item.rep + " recusou pelo app: " + (app.motivo || "sem motivo") }]);
    } else return null;
    return n;
  };
  const kn = await lerModulo("kndados");
  if (!muda(kn[chave])) return;
  await gravarModuloSeguro("kndados", { [chave]: muda(kn[chave]) }, "chaves", "app-rep", (guardado, novo) => {
    const n = muda(guardado[chave]);
    return n ? Object.assign({}, guardado, { [chave]: n }) : guardado;
  });
}

async function puxarRespostas(r) {
  const ks = await lerPrefixos("rpo", ["ks_"]);
  const cursor = ks.ks_cursor && ks.ks_cursor.desde;
  const res = await chamarApp("GET", "/admin/kits-novos/respostas" + (cursor ? "?desde=" + encodeURIComponent(cursor) : ""));
  if (!res.ok) { r.erros.push("respostas: " + res.erro); return; }
  const lista = (res.corpo && Array.isArray(res.corpo.data)) ? res.corpo.data : [];
  if (!lista.length) return;
  const [kn, ag] = await Promise.all([lerModulo("kn"), lerModulo("agend")]);
  const reps = codigosDasReps(ag);
  let maior = cursor || null;
  for (const resp of lista) {
    if (!maior || String(resp.respondidoEm) > maior) maior = resp.respondidoEm;
    const item = kn["k_" + resp.externalId];
    if (!item || (!item.rep && !item.repCod) || repCodDe(item, reps).cod !== String(resp.representanteCod)) continue;   // kit já é de outra representante (redirecionado) ou já voltou: ignora
    try {
      const a = await aplicarResposta(item, resp);
      if (a.erro) r.erros.push("resposta " + resp.externalId + ": " + a.erro);
      if (a.novo) r.respostas++;
      if (a.erroKit) r.erros.push("resposta no kit " + resp.externalId + ": " + a.erroKit);
    } catch (e) { r.erros.push("resposta " + resp.externalId + ": " + e.message); }
  }
  if (maior && maior !== cursor) await gravarItens("rpo", { ks_cursor: { desde: maior, em: new Date().toISOString() } }, "app", "sincronizar");
}

// UMA resposta (agendou/recusou) aplicada no kit novo: listagem, módulo kn e quadro da Michele. Usada pelas respostas do app antigo (puxarRespostas)
// e, desde 03/12/2026, pela representante no app do Admin (kits-novos-rep.js › responderKitNovoRep), com a listagem que ela escolheu (lid).
// Devolve {novo} (gravado), {} (nada a fazer) ou {erro}. Com lid e sem vaga: erro, e nada é gravado (a tela dela avisa na hora).
// semListagem (03/12/2026, Leonardo: "só marcar a data"): o kit novo chega à representante já montado pelo setor de Kits novos; pôr na listagem fazia a Montagem
// montar outro. Então o Agendar do app do Admin só grava a data da entrega (kn e quadro da Michele); o kit fica "direcionada" e nenhuma listagem muda.
export async function aplicarResposta(item, resp, lid, semListagem) {
  const dec = decidirResposta(item, resp);
  if (!dec) return {};
  if (semListagem && dec.listagem === "incluir") dec.listagem = null;
  let lis = null, novo = dec.novo;
  if (dec.listagem === "incluir") {
    lis = await incluirNaListagem(item, resp, item.rep, lid);
    if (lis) novo = Object.assign({}, novo, { status: "na listagem", lid: lis.lid, kitId: lis.kitId });
    else if (lid) return { erro: "Essa listagem está cheia ou fechada: escolha outra listagem." };
  } else if (dec.listagem) lis = await ajustarListagem(dec.listagem, item, resp);
  if (dec.listagem && dec.listagem !== "incluir" && lis && !lis.ok) {   // não deu para mexer na listagem: o kit fica como está e a Michele vê o motivo no kit
    const texto = (dec.atend === "recusado" ? "Recusou pelo app, mas " : "Reagendou pelo app, mas ") + lis.motivo;
    await marcarDivergencia(item.id, texto); return { erro: texto };
  }
  await gravarModulo("kn", { ["k_" + item.id]: novo }, "app-rep");
  let erroKit = null;
  await respostaNoKit(resp, item).catch((e) => { erroKit = e.message; });
  return { novo, erroKit };
}

// ENTREGA (30/11/2026): o kit novo só vira Entregue em Kits novos quando a representante entregou e a revendedora ASSINOU (kitNovoEntregue no kit da listagem).
// Bipado, pronto para retirar ou retirado NÃO são entrega. Atualiza o quadro (etapa Entregue + data) e o kn (sai do app da representante). Não repete: kit já entregue é ignorado.
async function confirmarEntregas(r) {
  const rpo = await lerPrefixos("rpo", ["k_", "kx_", "ke_"]), entregues = montarKits(rpo).filter(entregaConfirmada);
  if (!entregues.length) return;
  const kn = await lerModulo("kn");
  for (const k of entregues) {
    const id = String(k.origemNova), dia = new Date(Date.parse((k.kitNovoEntregue && k.kitNovoEntregue.em) || k.criadoEm || new Date()) - 3 * 3600000).toISOString().slice(0, 10);
    try {
      const mudou = await patchKit(semKN(id), (c) => (!valido(c) || c.st === "entregue" || c.st === "devolvido" || c.st === "cancelado" ? null
        : Object.assign({}, c, { st: "entregue", ret: dia, ap: false, apEm: null, atend: { st: "entregue", em: new Date().toISOString() }, hist: (c.hist || []).concat([{ em: Date.now(), quem: "App da representante", txt: "Entrega confirmada e assinada pela representante" }]) })));
      const item = kn["k_" + id];
      if (item && item.status !== "entregue") await gravarModulo("kn", { ["k_" + id]: Object.assign({}, item, { status: "entregue" }) }, "app-rep");
      if (mudou) r.entregues = (r.entregues || 0) + 1;
    } catch (e) { r.erros.push("entrega " + id + ": " + e.message); }
  }
}

async function avisarProntos(r) {
  const rpo = await lerPrefixos("rpo", ["l_", "lx_", "k_", "kx_", "ke_", "ks_"]);
  const ls = new Map(montarListagens(rpo).map((l) => [l.id, l]));
  // 30/11/2026 (desempenho): os kits são montados UMA vez (antes, de novo para cada kit bipado: conta quadrática). O rpo não muda dentro do laço.
  const kits = montarKits(rpo), porLista = new Map();
  kits.forEach((x) => { (porLista.get(x.lid) || porLista.set(x.lid, []).get(x.lid)).push(x); });
  for (const k of kits) {
    if (k.status !== "bipado" || rpo["ks_aviso_" + k.id] || !k.repCod) continue;
    const l = ls.get(k.lid); if (!l) continue;
    const naLista = porLista.get(l.id) || [], prontos = naLista.filter((x) => x.status === "bipado" || x.status === "retirado").length;
    const res = await chamarApp("POST", "/admin/listagens/avisos", {
      representanteCod: String(k.repCod), tipo: "kit_pronto", listagemId: l.id, titulo: "Kit pronto para retirar",
      mensagem: `${k.rev} está pronto · ${prontos} de ${naLista.length} da listagem das ${l.horario}.`.slice(0, 240),
    }).catch((e) => ({ ok: false, erro: e.message }));
    if (res.ok) { await gravarItens("rpo", { ["ks_aviso_" + k.id]: { em: new Date().toISOString() } }, "app", "sincronizar"); r.avisos++; }
  }
}

// Resultado da última rodada guardado no banco (módulo knkommo, chave appsinc), para a equipe e o Claude verem o que o servidor publicado fez (26/11/2026).
// A hora da última rodada (em) também serve de trava para a rodada puxada pela tela (app/api/app-rep/sincronizar, ?rodar=1).
// 30/11/2026 (desempenho): a rodada a cada minuto regravava o knkommo SEMPRE (versão nova do módulo + linha no histórico), mesmo sem nada novo.
// Agora a hora e o resumo de TODA rodada ficam em sorelly.cache_servidor (não muda módulo nenhum) e o knkommo só é gravado quando o resumo muda.
const CHAVE_SINC = "sinc:appsinc";
const semEm = (o) => { const c = Object.assign({}, o); delete c.em; return c; };
async function guardarResultado(r) {
  try {
    const resumo = { enviados: r.enviados, retirados: r.retirados, respostas: r.respostas, avisos: r.avisos, fichas: r.fichas || null, erros: r.erros.slice(0, 5) };
    const atual = Object.assign({ em: r.em }, resumo);
    const noCache = await gravarCache(CHAVE_SINC, atual).then(() => true, () => false);   // sem o cache (falha), a hora vai para o knkommo como antes
    const ant = (await lerModulo("knkommo")).appsinc;
    if (!noCache || !ant || !mesmoValor(semEm(ant), resumo)) await gravarModuloSeguro("knkommo", { appsinc: atual }, "chaves", "app-rep");
  } catch (e) { /* guardar o resultado nunca derruba a sincronização */ }
}
// última rodada guardada (a mais nova entre a linha do cache e o knkommo): trava da rodada puxada pela tela e "última rodada" da tela
export async function rodadaGuardada() {
  const [c, m] = await Promise.all([lerCache(CHAVE_SINC).catch(() => null), lerModulo("knkommo").then((x) => x.appsinc || null)]);
  const v = c && c.valor && c.valor.em ? c.valor : null;
  if (!v) return m;
  if (!m || !m.em) return v;
  return Date.parse(v.em) >= Date.parse(m.em) ? v : m;
}

// TRAVA ENTRE SERVIDORES (30/11/2026): a Vercel abre vários servidores e o agendador chama a cada minuto; uma rodada lenta (fichas, DevMaster) se sobrepunha
// à seguinte (o "rodando" abaixo só vale dentro de um servidor). A trava é do banco (pg_try_advisory_xact_lock), numa conexão só dela, com uma transação
// aberta durante a rodada: assim funciona também pela conexão "pooled" do Neon (PgBouncer em modo transação). Conexão que cai solta a trava sozinha;
// transação parada por mais de 5 minutos (servidor congelado) é encerrada pelo banco e também solta.
const TRAVA_SINC = "3011202601";   // número fixo, maior que 2^31: não colide com as travas hashtext() de emTransacao (estado-itens.js)
async function pegarTrava() {
  const cli = await pool().connect();
  const aoErro = (e) => console.error("[app-rep] conexão da trava caiu:", (e && e.message) || e);
  cli.on("error", aoErro);
  const largar = (ruim) => { cli.removeListener("error", aoErro); cli.release(ruim ? true : undefined); };
  let ok = false;
  try {
    await cli.query("begin");
    await cli.query("set local idle_in_transaction_session_timeout = '5min'");
    ok = (await cli.query("select pg_try_advisory_xact_lock(" + TRAVA_SINC + ") as ok")).rows[0].ok === true;
  } catch (e) {
    await cli.query("rollback").catch(() => {});
    largar(true);
    throw e;
  }
  if (!ok) { await cli.query("rollback").catch(() => {}); largar(false); return null; }
  return {
    async soltar() {
      let ruim = false;
      try { await cli.query("commit"); } catch (e) { ruim = true; }   // conexão com problema sai do pool (fechar a conexão também solta a trava)
      largar(ruim);
    },
  };
}

let rodando = false;
export async function sincronizarApp() {
  const r = { enviados: 0, retirados: 0, respostas: 0, avisos: 0, erros: [], em: new Date().toISOString() };
  if (rodando) { r.erros.push("Já está sincronizando."); return r; }
  rodando = true;
  let trava = null;
  try {
    try { trava = await pegarTrava(); } catch (e) { r.erros.push("trava: " + e.message); return r; }
    if (!trava) { r.erros.push("Já está sincronizando (outra rodada em andamento)."); return r; }
    try { r.fichas = await publicarFichas(); if (r.fichas.erros.length) r.erros.push(...r.fichas.erros); } catch (e) { r.erros.push("fichas: " + e.message); }   // ficha das revendedoras no admin das representantes (endereço da casa, trabalho, referências)
    if (!podeGravar()) { r.erros.push("Sincronização desligada (MOBILE_API_URL, MOBILE_API_KEY e APP_REP_SINCRONIZAR=1). configurado=" + configurado() + ", VERCEL_ENV=" + (process.env.VERCEL_ENV || "vazio") + ", NODE_ENV=" + (process.env.NODE_ENV || "vazio") + ", flag=" + (process.env.APP_REP_SINCRONIZAR || "vazio") + ", versao=1033a8c4"); await guardarResultado(r); return r; }
    for (const passo of [enviarKitsNovos, puxarRespostas, avisarProntos]) {
      try { await passo(r); } catch (e) { r.erros.push(passo.name + ": " + e.message); }
    }
  } finally {
    if (trava) await trava.soltar();
    rodando = false;
  }
  globalThis.__appRepUltimaSinc = r;
  await guardarResultado(r);
  return r;
}
export function ultimaSincronizacao() { return globalThis.__appRepUltimaSinc || null; }

export { MAX_LISTAGEM, vivo, codigosDasReps };
