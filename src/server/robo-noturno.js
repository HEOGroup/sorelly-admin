// ROBÔ NOTURNO DO DIRECIONAR, lado do SERVIDOR (Marcus, 05/12/2026). A decisão mora em apps/montagem/domain/robo-noturno.js e no reducer (o MESMO caminho do botão "Aplicar regras");
// aqui só se lê o que o Financeiro já gravou, roda a rodada e se grava de volta o que mudou, numa transação só (se alguém mexeu num pedido durante a rodada, nada é gravado e a próxima rodada tenta de novo).
// Quem chama: o agendador da Vercel (hora em hora; fora da janela configurada não faz nada), ou a tela Regras automáticas (botão "Rodar agora", pessoa do Financeiro).
// Fica DESLIGADO até alguém ligar em dp.auto.noite.ligada (módulo dpc). Nunca confirma recebimento, nunca altera Pix já direcionado ou pago, não envia mensagem a ninguém.
// Gravação: módulo pag, chaves dp_<pedido> e lf_<lançamento> (como a tela grava) e rb_<rodada> (histórico do robô) / rb_ultima (última rodada, sobrescreve). Na 3110 vai para o registro de decisões, nunca para o banco real.
import { consulta } from "@/server/db";
import { gravarModulo } from "@/server/estado-modulo";
import { ativo as simulacaoAtiva, overlayDe, sobrepor } from "@/server/decisoes-3110";
import { VERSAO_CA2, diaSP, reservasValem } from "@/apps/montagem/domain/contas-automaticas";
import { pfReduz } from "@/apps/montagem/domain/pf";
import { roboCfg, horaNaJanela, rodarRobo, diferencas } from "@/apps/montagem/domain/robo-noturno";
import { dpPlanoChegada } from "@/apps/montagem/domain/direcionamento-cnpj";
import { duplicadosNaFila } from "@/apps/montagem/domain/direcionar-pix";

const lerModulo = async (m) => { const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = $1", [m]); return (r.rows[0] && r.rows[0].conteudo) || {}; };
const horaBR = (ms) => Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }).format(new Date(ms))) % 24;
const guarda = (v) => JSON.stringify(v === undefined ? null : v);
const MAX_LISTA = 50;
export const LIMITE_LOCK_MS = 10 * 60000;

// o reducer do navegador roda aqui sem tela: alguns módulos olham window/localStorage ao carregar. O apoio existe só durante a chamada (síncrona), nunca fica no servidor.
async function comApoio(fn) {
  const g = globalThis, tinhaW = "window" in g, tinhaL = "localStorage" in g;
  const mem = { getItem() { return null; }, setItem() {}, removeItem() {} };
  if (!tinhaL) g.localStorage = mem;
  if (!tinhaW) g.window = { localStorage: mem, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
  try { return await fn(); } finally { if (!tinhaW) delete g.window; if (!tinhaL) delete g.localStorage; }
}
let reducerCache = null;
async function carregarReducer() { if (!reducerCache) reducerCache = (await comApoio(() => import("@/apps/montagem/state/reducer"))).reducer; return reducerCache; }
const rodaReducer = (red) => (s, a) => { const g = globalThis, tinhaW = "window" in g, tinhaL = "localStorage" in g; const mem = { getItem() { return null; }, setItem() {}, removeItem() {} };
  if (!tinhaL) g.localStorage = mem; if (!tinhaW) g.window = { localStorage: mem, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
  try { return red(s, a); } finally { if (!tinhaW) delete g.window; if (!tinhaL) delete g.localStorage; } };

// pedidos da fila de representantes + tudo do mesmo acerto (para duplicado e para as linhas do acerto) + o lançamento de cada acerto; as decisões da 3110 entram por cima
// soKits (lista de acertos): só a fila desses acertos (direcionamento na hora do pedido); sem ela, a fila inteira (rodada do robô)
async function lerPag(soKits) {
  const ov = overlayDe("pag"), itens = {}, doKit = (v) => !soKits || soKits.includes(String((v || {}).kitId || ""));
  const fila = soKits
    ? await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'dp\\_%' and e.value->>'origem' = 'rep' and e.value->>'status' = 'fila' and e.value->>'kitId' = any($1::text[])", [soKits])
    : await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'dp\\_%' and e.value->>'origem' = 'rep' and e.value->>'status' = 'fila'");
  fila.rows.forEach((x) => { itens[x.key] = x.value; });
  Object.keys(ov).forEach((k) => { if (!k.startsWith("dp_") || !doKit(ov[k])) return; if (ov[k] && ov[k].origem === "rep" && ov[k].status === "fila") itens[k] = ov[k]; else delete itens[k]; });   // a decisão da 3110 vale por cima: pedido que lá já saiu da fila não entra
  const kits = [...new Set(Object.values(itens).map((p) => String(p.kitId || "")).filter(Boolean))];
  if (kits.length) {
    const mesmo = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'dp\\_%' and e.value->>'kitId' = any($1::text[])", [kits]);
    mesmo.rows.forEach((x) => { if (!(x.key in itens)) itens[x.key] = x.value; });
    const lfs = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key = any($1::text[])", [kits.map((k) => "lf_LFR_P" + k)]);
    lfs.rows.forEach((x) => { itens[x.key] = x.value; });
  }
  Object.keys(ov).forEach((k) => { if (k in itens || (k.startsWith("dp_") && kits.includes(String((ov[k] || {}).kitId || ""))) || kits.some((q) => k === "lf_LFR_P" + q)) itens[k] = ov[k]; });
  Object.keys(itens).forEach((k) => { if (!itens[k] || itens[k]._apagado) delete itens[k]; });
  return itens;
}
async function lerRegistros() {
  const r = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'rb\\_%'");
  const out = {}; r.rows.forEach((x) => { out[x.key] = x.value; });
  const ov = overlayDe("pag"); Object.keys(ov).forEach((k) => { if (k.startsWith("rb_")) out[k] = ov[k]; });
  return out;
}

// estado que o reducer entende, montado dos módulos
function montarEstado(itens, dpc, cp, lp, sc) {
  const pix = [], lancFin = [];
  Object.keys(itens).sort().forEach((k) => { if (k.startsWith("dp_")) pix.push(itens[k]); else if (k.startsWith("lf_")) lancFin.push(itens[k]); });
  return { dp: Object.assign({ pix: [], regras: [], contasRep: {}, contasRepExtra: {} }, dpc, { pix }), lancFin, acertosConsignado: [], cp, lp, saldosContas: sc && sc.saldosContas };
}

export async function rodarRoboNoturno({ forcar = false, por = "Robô noturno", seco = false } = {}) {
  const agora = Date.now(), dpc = await lerModulo("dpc"), cfg = roboCfg({ auto: dpc.auto });
  if (!forcar) {
    if (!cfg.ligada) return { rodou: false, motivo: "Robô desligado" };
    if (!horaNaJanela(cfg, horaBR(agora))) return { rodou: false, motivo: "Fora da janela" };
  }
  const registros = await lerRegistros(), trava = registros.rb_lock;
  if (trava && trava.ts && agora - trava.ts < LIMITE_LOCK_MS) return { rodou: false, motivo: "Outra rodada em andamento" };
  const red = rodaReducer(await carregarReducer());
  const itens = await lerPag();
  const [cp, lp, sc] = await Promise.all([lerModulo("cp"), lerModulo("lp"), lerModulo("sc")]);
  const s = montarEstado(itens, dpc, cp, lp, sc);
  const r = rodarRobo(s, { agora, reducer: red, por: "Automático", cfg });
  if (r.dif.outros.length) return { rodou: false, motivo: "A rodada mudaria algo fora do previsto (" + r.dif.outros.join(", ") + "): nada foi gravado", direcionados: 0 };
  const id = "rb_" + new Date(agora).toISOString().replace(/[-:T.Z]/g, "").slice(0, 14) + "_" + Math.random().toString(36).slice(2, 6);
  const resumo = { id, ts: agora, dia: r.dia, forcado: !!forcar, seco: !!seco, por, saldoOk: r.saldoOk, saldoRef: r.saldoRef, direcionados: r.itens.length, naFila: r.fila.length, pulados: r.pulados.length };
  const registro = Object.assign({}, resumo, { itens: r.itens.slice(0, MAX_LISTA), fila: r.fila.slice(0, MAX_LISTA), pulados: r.pulados.slice(0, MAX_LISTA) });
  if (seco) return Object.assign({ rodou: true }, resumo, { itensLista: r.itens, filaLista: r.fila, puladosLista: r.pulados });
  const chegou = { rb_ultima: Object.assign({}, resumo, { fila: r.fila.slice(0, MAX_LISTA), pulados: r.pulados.slice(0, MAX_LISTA) }) };
  if (r.itens.length) {
    const novoPix = {}; ((r.s.dp && r.s.dp.pix) || []).forEach((p) => { novoPix[p.id] = p; }); const novoLf = {}; (r.s.lancFin || []).forEach((l) => { novoLf[l.id] = l; });
    const vistos = {}; r.itens.forEach((i) => { vistos["dp_" + i.id] = guarda(itens["dp_" + i.id]); });
    r.dif.pix.forEach((pid) => { if (!r.itens.some((i) => i.id === pid)) return; chegou["dp_" + pid] = Object.assign({}, novoPix[pid], { autoNoturno: { rodada: id, em: agora } }); });
    r.dif.lf.forEach((lid) => { chegou["lf_" + lid] = novoLf[lid]; vistos["lf_" + lid] = guarda(itens["lf_" + lid]); });
    chegou[id] = registro;
    const ajustar = (guardado, novo) => {   // dentro da transação: se alguém mexeu num dos itens depois da leitura, não grava nada
      Object.keys(vistos).forEach((k) => { if (guarda(guardado[k]) !== vistos[k]) throw Object.assign(new Error("Pedido mexido durante a rodada"), { conflito: true }); });
      return novo; };
    try { await gravarModulo("pag", { rb_lock: { ts: agora, por }, }, "chaves", por); await gravarModulo("pag", chegou, "chaves", por, ajustar); }
    catch (e) { await gravarModulo("pag", { rb_lock: { ts: 0, por } }, "chaves", por).catch(() => {}); if (e && e.conflito) return Object.assign({ rodou: false, motivo: "Um pedido foi mexido durante a rodada: nada foi gravado, a próxima rodada tenta de novo" }, resumo, { direcionados: 0 }); throw e; }
    await gravarModulo("pag", { rb_lock: { ts: 0, por } }, "chaves", por).catch(() => {});
  } else await gravarModulo("pag", chegou, "chaves", por);
  return Object.assign({ rodou: true }, resumo);
}

// DIRECIONAMENTO NA HORA DO PEDIDO (direção, 06/12/2026): a representante pede a conta à noite ou no fim de semana e o SERVIDOR decide na hora, sem ninguém abrir o Direcionar.
// É a MESMA rodada do robô (mesmas regras, mesmo reducer, mesma gravação com trava de conflito), só que restrita aos acertos que acabaram de chegar e sem a espera de "mexido há pouco".
// Liga em dp.auto.servidor (Regras automáticas). Desligado, sem regra válida ou com qualquer dúvida: o pedido fica na fila do Direcionar, como sempre.
// Nunca confirma recebimento, nunca mexe em pedido já direcionado ou pago. Devolve {rodou, direcionados, chaves:{dp_..., lf_...}, versao} (chaves = o que mudou, para a tela da representante).
export async function direcionarAoPedir(kits, { por = "Automático (servidor)", dpc: dpcTeste, sc: scTeste } = {}) {
  const lista = [...new Set((kits || []).map(String).filter(Boolean))];
  if (!lista.length) return { rodou: false, motivo: "Sem acerto" };
  const agora = Date.now(), dpc = dpcTeste || sobrepor("dpc", await lerModulo("dpc"));   // dpcTeste: só teste e homologação (a rota lê sempre o módulo gravado)
  if (dpc.ca2 && dpc.ca2.ativa === true) return rodarContasAutomaticas({ kits: lista, por: "Contas Automáticas 2.0 (na hora do pedido)" });   // 07/12/2026: motor 2.0 ligado = a mesma rodada do 2.0, só para os acertos deste envio
  if (!(dpc.auto && dpc.auto.servidor === true)) return regrasNaChegada({ kits: lista }, { por, dpc, sc: scTeste });   // 07/12/2026 (1ª etapa): com o direcionamento completo desligado, valem só as regras na chegada
  const itens = await lerPag(lista);
  if (!Object.keys(itens).some((k) => k.startsWith("dp_") && itens[k].status === "fila" && itens[k].origem === "rep")) return { rodou: false, motivo: "Nada na fila" };
  const red = rodaReducer(await carregarReducer());
  const [cp, lp, sc] = await Promise.all([lerModulo("cp"), lerModulo("lp"), scTeste || lerModulo("sc")]);   // scTeste: só homologação (saldo com data simulada)
  const s = montarEstado(itens, dpc, cp, lp, sc), cfg = Object.assign({}, roboCfg({ auto: dpc.auto }), { parado: 0 });
  const r = rodarRobo(s, { agora, reducer: red, por: "Automático", cfg });
  if (r.dif.outros.length) return { rodou: false, motivo: "A rodada mudaria algo fora do previsto (" + r.dif.outros.join(", ") + "): nada foi gravado", direcionados: 0 };
  const resumo = { ts: agora, dia: r.dia, por, naHora: true, kits: lista, saldoOk: r.saldoOk, saldoRef: r.saldoRef, direcionados: r.itens.length, naFila: r.fila.length, pulados: r.pulados.length };
  if (!r.itens.length) return Object.assign({ rodou: true, chaves: {}, fila: r.fila, puladosLista: r.pulados }, resumo);
  const id = "rb_" + new Date(agora).toISOString().replace(/[-:T.Z]/g, "").slice(0, 14) + "_" + Math.random().toString(36).slice(2, 6);
  const novoPix = {}; ((r.s.dp && r.s.dp.pix) || []).forEach((p) => { novoPix[p.id] = p; }); const novoLf = {}; (r.s.lancFin || []).forEach((l) => { novoLf[l.id] = l; });
  const chaves = {}, vistos = {};
  r.dif.pix.forEach((pid) => { if (!r.itens.some((i) => i.id === pid)) return; chaves["dp_" + pid] = Object.assign({}, novoPix[pid], { autoServidor: { rodada: id, em: agora } }); vistos["dp_" + pid] = guarda(itens["dp_" + pid]); });
  r.dif.lf.forEach((lid) => { chaves["lf_" + lid] = novoLf[lid]; vistos["lf_" + lid] = guarda(itens["lf_" + lid]); });
  const chegou = Object.assign({}, chaves, { [id]: Object.assign({ id }, resumo, { itens: r.itens.slice(0, MAX_LISTA), fila: r.fila.slice(0, MAX_LISTA), pulados: r.pulados.slice(0, MAX_LISTA) }) });
  const ajustar = (guardado, novo) => { Object.keys(vistos).forEach((k) => { if (guarda(guardado[k]) !== vistos[k]) throw Object.assign(new Error("Pedido mexido durante o direcionamento"), { conflito: true }); }); return novo; };
  let versao = 0;
  try { versao = await gravarModulo("pag", chegou, "chaves", por, ajustar); }
  catch (e) { if (e && e.conflito) return Object.assign({ rodou: false, motivo: "O pedido foi mexido durante o direcionamento: nada foi gravado", chaves: {} }, resumo, { direcionados: 0 }); throw e; }
  return Object.assign({ rodou: true, id, chaves, versao, itens: r.itens, fila: r.fila }, resumo);
}

// o que a tela mostra: configuração, última rodada e as rodadas com pedido direcionado (mais novas primeiro)
// REGRAS NA CHEGADA, 1ª ETAPA (direção, 07/12/2026). Roda no SERVIDOR logo depois que o pedido chega ao Direcionar (envio da representante em rep-pag.js e envio do atendimento interno
// em /api/estado/pag), sem ninguém abrir a tela e sem depender de conta "padrão", sugestão da tela ou clique. Só duas regras, pelo MESMO reducer da tela:
//   (1) Pix de acerto com link ou maquininha de UM CNPJ = conta desse CNPJ com o saldo mais negativo (domain/direcionamento-cnpj.js, dpPlanoChegada; complemento herda a conta do Pix anterior);
//   (2) diferença de BRINDE até R$ 10,00 = isenta automática (op isenta_brinde_auto), com histórico e volta ao acerto.
// Não liga o robô noturno nem o Contas Automáticas 2.0 (com o 2.0 ligado, quem decide é ele). Sem regra válida o pedido fica na fila, com o motivo. Grava com a trava de conflito; reenvio não duplica
// (só pedido ainda na fila entra; o que já foi direcionado ou isentado não muda). Devolve {rodou, direcionados, isentados, chaves:{dp_..., lf_...}, fila, versao}.
const naFilaDaChegada = (v) => v && v.status === "fila" && (v.origem === "rep" || v.origem === "interno") && !v.demo && !/simula[cç][aã]o/i.test(String(v.revendedora || "") + " " + String(v.quem || ""));
async function lerPagDaChegada(kits, internos) {
  const ov = overlayDe("pag"), itens = {};
  const dps = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'dp\\_%' and (e.value->>'kitId' = any($1::text[]) or e.value->>'internoId' = any($2::text[]))", [kits, internos]);
  dps.rows.forEach((x) => { itens[x.key] = x.value; });
  const lfChaves = kits.map((k) => "lf_LFR_P" + k).concat(internos.map((i) => "lf_LF" + i));
  const lfs = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key = any($1::text[])", [lfChaves]);
  lfs.rows.forEach((x) => { itens[x.key] = x.value; });
  Object.keys(ov).forEach((k) => { const v = ov[k] || {}; if (lfChaves.includes(k) || (k.startsWith("dp_") && (kits.includes(String(v.kitId || "")) || internos.includes(String(v.internoId || ""))))) itens[k] = ov[k]; });   // 3110: decisões por cima
  Object.keys(itens).forEach((k) => { if (!itens[k] || itens[k]._apagado) delete itens[k]; });
  return itens;
}
export async function regrasNaChegada({ kits = [], internos = [], ids = null } = {}, { por = "Automático (servidor)", dpc: dpcTeste, sc: scTeste, agora = Date.now(), seco = false } = {}) {
  const K = [...new Set(kits.map(String).filter(Boolean))], I = [...new Set(internos.map(String).filter(Boolean))];
  if (!K.length && !I.length) return { rodou: false, motivo: "Sem acerto" };
  const dpc = dpcTeste || sobrepor("dpc", await lerModulo("dpc"));
  if (dpc.ca2 && dpc.ca2.ativa === true) return { rodou: false, motivo: "Contas Automáticas 2.0 ligado: quem decide é o motor 2.0" };
  const itens = await lerPagDaChegada(K, I);
  const alvo = Object.keys(itens).filter((k) => k.startsWith("dp_") && naFilaDaChegada(itens[k]) && (!ids || ids.includes(itens[k].id))).map((k) => itens[k].id);   // ids: só os pedidos que acabaram de chegar
  if (!alvo.length) return { rodou: false, motivo: "Nada na fila" };
  const red = rodaReducer(await carregarReducer());
  const [cp, lp, sc] = await Promise.all([lerModulo("cp"), lerModulo("lp"), scTeste || lerModulo("sc")]);
  const hoje = diaSP(agora);
  const s0 = Object.assign(montarEstado(itens, dpc, cp, lp, sc), { ca2Hoje: hoje, ca2Agora: agora });
  const dups = {}; duplicadosNaFila(s0.dp).forEach((x) => { dups[x.id] = 1; });
  let s = s0; const isentados = [], direcionados = [], fila = [];
  const pedido = (id) => ((s.dp && s.dp.pix) || []).find((x) => x.id === id);
  for (const id of alvo) {
    const a = pedido(id), rot = { id, kitId: a.kitId || "", internoId: a.internoId || "", origem: a.origem, quem: a.quem || a.revendedora || "", valor: a.valor };
    if (dups[id]) { fila.push(Object.assign(rot, { motivo: "Possível pedido repetido: fica para uma pessoa" })); continue; }
    // (2) brinde até R$ 10,00
    if ((a.partes || []).some((z) => z.brinde && z.forma !== "desconto")) {
      const sb = red(s, { type: "DP", op: "isenta_brinde_auto", id, por: "Automático" }), pb = ((sb.dp && sb.dp.pix) || []).find((x) => x.id === id);
      if (pb && JSON.stringify(pb.isencoes || []) !== JSON.stringify(a.isencoes || [])) { s = Object.assign({}, sb, { aviso: s.aviso }); isentados.push(Object.assign({}, rot, { valor: (pb.isencoes || []).filter((z) => z.auto).reduce((t, z) => t + z.valor, 0), saiu: pb.status !== "fila" })); }
    }
    const p = pedido(id); if (!p || p.status !== "fila") continue;
    // (1) Pix do link ou da maquininha de um CNPJ
    const pl = dpPlanoChegada(s, id, hoje, agora);
    if (!pl.ok) { if (pl.motivo) fila.push(Object.assign(rot, { motivo: pl.motivo })); continue; }
    const s1 = red(s, { type: "DP", op: "divisao", id, divisoes: pl.divisoes, por: "Automático" }), s2 = red(s1, { type: "DP", op: "confirma", id, por: "Automático", auto: pl.texto });
    const p2 = ((s2.dp && s2.dp.pix) || []).find((x) => x.id === id);
    if (!p2 || p2.status !== "direcionado") { fila.push(Object.assign(rot, { motivo: (s1.aviso && s1.aviso.txt) || (s2.aviso && s2.aviso.txt) || "A regra não fechou o pedido" })); continue; }
    const reg = { acertoId: p2.kitId || p2.internoId || "", pixId: id, origem: pl.origemRegra || "", cnpj: pl.cnpj || "", conta: pl.conta, saldo: pl.saldo, regra: pl.regra, herdada: !!pl.herdada, etapa: "chegada-1", em: agora };
    if (pl.link) { reg.link = pl.link.ref; reg.linkOrigem = pl.link.origem; } if (pl.contasConsideradas) reg.contasConsideradas = pl.contasConsideradas;
    s = Object.assign({}, s2, { aviso: s.aviso, dp: Object.assign({}, s2.dp, { pix: s2.dp.pix.map((x) => (x.id === id ? Object.assign({}, x, { autoDirecionamento: reg }) : x)) }) });
    direcionados.push(Object.assign(rot, { regra: pl.regra, conta: pl.conta, cnpj: pl.cnpj, texto: pl.texto }));
  }
  const dif = diferencas(s0, s);
  if (dif.outros.length) return { rodou: false, motivo: "As regras mudariam algo fora do previsto (" + dif.outros.join(", ") + "): nada foi gravado", direcionados: 0, isentados: 0, fila };
  const chaves = {}, vistos = {};
  const novoPix = {}; ((s.dp && s.dp.pix) || []).forEach((p) => { novoPix[p.id] = p; }); const novoLf = {}; (s.lancFin || []).forEach((l) => { novoLf[l.id] = l; });
  dif.pix.forEach((pid) => { chaves["dp_" + pid] = Object.assign({}, novoPix[pid], { autoServidor: { etapa: "chegada-1", em: agora } }); vistos["dp_" + pid] = guarda(itens["dp_" + pid]); });
  dif.lf.forEach((lid) => { chaves["lf_" + lid] = novoLf[lid]; vistos["lf_" + lid] = guarda(itens["lf_" + lid]); });
  const resumo = { ts: agora, dia: hoje, por, naChegada: true, kits: K, internos: I, direcionados: direcionados.length, isentados: isentados.length, naFila: fila.length };
  if (seco || !Object.keys(chaves).length) return Object.assign({ rodou: true, chaves: seco ? chaves : {}, itens: direcionados, isencoes: isentados, fila }, resumo);
  const ajustar = (guardado, novo) => { Object.keys(vistos).forEach((k) => { if (guarda(guardado[k]) !== vistos[k]) throw Object.assign(new Error("Pedido mexido durante as regras na chegada"), { conflito: true }); }); return novo; };
  let versao = 0;
  try { versao = await gravarModulo("pag", chaves, "chaves", por, ajustar); }
  catch (e) { if (e && e.conflito) return Object.assign({ rodou: false, motivo: "O pedido foi mexido durante as regras: nada foi gravado", chaves: {} }, resumo, { direcionados: 0, isentados: 0 }); throw e; }
  return Object.assign({ rodou: true, chaves, versao, itens: direcionados, isencoes: isentados, fila }, resumo);
}

export async function estadoDoRobo() {
  const dpc = await lerModulo("dpc"), reg = await lerRegistros();
  const rodadas = Object.keys(reg).filter((k) => k !== "rb_ultima" && k !== "rb_lock" && reg[k] && Array.isArray(reg[k].itens)).map((k) => reg[k]).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 30);
  return { cfg: roboCfg({ auto: dpc.auto }), ultima: reg.rb_ultima || null, rodadas };
}

// ── CONTAS AUTOMÁTICAS 2.0 (direção, 07/12/2026). A decisão mora em apps/montagem/domain/contas-automaticas.js (ca2Plano) e passa pelo MESMO reducer do Direcionar; aqui só se lê, roda e grava.
// Quem chama: o envio do pedido da representante (direcionarAoPedir, na hora) e o agendador da Vercel de minuto em minuto (rota /api/automatico/direcionar?ca2=1): é ele que cumpre a contingência de
// 10 minutos e pega o que ficou acumulado na fila, sem depender de navegador aberto. Depois de uma queda, a rodada seguinte lê a fila de novo e atende o que passou do prazo.
// Liga em dp.ca2.ativa (módulo dpc). Desligado, nada aqui roda e o motor anterior continua valendo. Na 3110 (SIMULACAO_ACERTOS=1) nenhum agendador chama esta rota.
// GRAVAÇÃO (uma transação no módulo pag, com a linha travada):
//   dp_<pedido> e lf_<lançamento>: como a tela grava, com a marca ca2 {rodada, em, v}. Só entra se o pedido estiver igual ao que foi lido (alguém mexeu = nada é gravado e a rodada refaz o plano).
//   ca2r: REGISTRO DE RESERVAS de títulos de prestador {"<pedido>#<divisão>": {chave do título, valor, representante...}}. Dentro da transação o saldo disponível é recalculado com o registro
//         recém-lido: duas rodadas ao mesmo tempo passam uma de cada vez e a segunda vê a reserva da primeira (reserva atômica). Reexecutar o mesmo pedido não reserva de novo (mesma identidade).
//   ca2p: preferência dinâmica de prestador por representante (não é a configuração fixa da tela).
//   rb_<rodada> / ca2_ultima: histórico da rodada.
// Depois, em outra transação, a reserva vira o lançamento "aguardando comprovante" em Negociações (ponte pix_dir, idempotente). Se essa parte falhar, a reserva continua valendo pelo registro
// e a rodada seguinte tenta de novo. O motor NUNCA libera reserva sozinho: quem libera é a confirmação do pagamento ou uma pessoa do Financeiro (liberarReservaCa2).
async function lerChavesPag(chaves) {
  const r = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key = any($1::text[])", [chaves]);
  const out = {}; r.rows.forEach((x) => { out[x.key] = x.value; });
  const ov = overlayDe("pag"); chaves.forEach((k) => { if (k in ov) out[k] = ov[k]; });
  return out;
}
const IO = {
  lerModulo: async (m) => (m === "dpc" || m === "pf" ? sobrepor(m, await lerModulo(m)) : lerModulo(m)),
  lerPag, lerChaves: lerChavesPag, gravarModulo,
};
const pfValido = (pf) => (pf && Array.isArray(pf.pedidos) && Array.isArray(pf.lancamentos) && Array.isArray(pf.fornecedores) ? pf : null);
// reservas do registro que o lançamento de Negociações já representa com comprovante (pagamento confirmado) saem do registro: a partir daí quem abate é só o lançamento
function limparRegistro(ledger, pf) {
  const conf = {}; ((pf && pf.lancamentos) || []).forEach((l) => { if (l.origemPix && !l.retirado && !l.aguardaComp) conf[l.origemPix] = 1; });
  const out = {}; Object.keys(ledger || {}).forEach((k) => { if (!conf[k]) out[k] = ledger[k]; });
  return out;
}
// a reserva vira lançamento em Negociações (aguardando comprovante). Idempotente: o mesmo pedido#divisão nunca entra duas vezes. Falha aqui não desfaz nada: a reserva segue no registro.
async function conciliarPf(io, itensPf, por) {
  if (!itensPf.length) return { ok: true, n: 0 };
  try {
    let n = 0;
    await io.gravarModulo("pf", {}, "chaves", por, (guardado, novo) => {
      if (!pfValido(guardado)) return novo;
      const r = pfReduz({ pf: guardado }, { op: "pix_dir", itens: itensPf });
      if (!r.patch || !r.patch.pf) return novo;
      n = itensPf.length; return Object.assign({}, novo, { lancamentos: r.patch.pf.lancamentos, seq: r.patch.pf.seq });
    });
    return { ok: true, n };
  } catch (e) { console.warn("[contas automáticas] reserva ainda não lançada em Negociações (segue no registro de reservas): " + ((e && e.message) || e)); return { ok: false, n: 0 }; }
}
export async function rodarContasAutomaticas({ kits = null, por = "Contas Automáticas 2.0", seco = false, simular = false, agora = Date.now(), io = IO } = {}) {
  // HOMOLOGAÇÃO (ambiente de edição, SIMULACAO_ACERTOS=1): a fila lida é a REAL. O motor só SIMULA: nada é direcionado, nenhuma reserva é criada e nada entra no lote que vai para a produção.
  const homologacao = io === IO && simulacaoAtiva("pag");
  if (homologacao) seco = true;
  let dpc = await io.lerModulo("dpc");
  const ligado = !!(dpc.ca2 && dpc.ca2.ativa === true);
  if (!ligado && !(seco && simular)) return { rodou: false, motivo: "Contas Automáticas 2.0 desligadas" };
  if (!ligado) dpc = Object.assign({}, dpc, { ca2: Object.assign({}, dpc.ca2, { ativa: true }) });   // simulação (nada grava): mostra o que o motor faria se estivesse ligado
  const lista = kits ? [...new Set(kits.map(String).filter(Boolean))] : null;
  if (kits && !lista.length) return { rodou: false, motivo: "Sem acerto" };
  const red = rodaReducer(await carregarReducer()), hojeIso = diaSP(agora);
  let ultimoConflito = "";
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const itens = await io.lerPag(lista);
    if (!Object.keys(itens).some((k) => k.startsWith("dp_") && itens[k].status === "fila" && itens[k].origem === "rep")) return { rodou: false, motivo: "Nada na fila", direcionados: 0, chaves: {} };
    const [cp, lp, sc, px, pfLido, reg] = await Promise.all([io.lerModulo("cp"), io.lerModulo("lp"), io.lerModulo("sc"), io.lerModulo("px"), io.lerModulo("pf"), io.lerChaves(["ca2r", "ca2p"])]);
    const pf = pfValido(pfLido);
    const s = Object.assign(montarEstado(itens, dpc, cp, lp, sc), { px, ca2Servidor: true, ca2r: reg.ca2r || {}, ca2p: reg.ca2p || {} }, pf ? { pf } : null);
    const r = rodarRobo(s, { agora, reducer: red, por: "Automático", v2: true, hojeIso, cfg: Object.assign({}, roboCfg({ auto: dpc.auto }), { parado: 0 }) });
    const fora = r.dif.outros.filter((k) => k !== "pf");
    if (fora.length) return { rodou: false, motivo: "A rodada mudaria algo fora do previsto (" + fora.join(", ") + "): nada foi gravado", direcionados: 0, chaves: {} };
    const falhas = r.fila.filter((x) => /^Contingência de 10 minutos sem conta/.test(x.motivo || ""));
    const resumo = { ts: agora, dia: hojeIso, por, v: VERSAO_CA2, ca2: true, kits: lista || undefined, saldoRef: r.saldoRef, direcionados: r.itens.length, naFila: r.fila.length, falhas: falhas.length,
      dezMin: r.itens.filter((i) => i.tipo === "10min").length, tentativa };
    if (seco) return Object.assign({ rodou: true, seco: true, homologacao, ligado, itensLista: r.itens, filaLista: r.fila, chaves: {} }, resumo);
    const novoPix = {}; ((r.s.dp && r.s.dp.pix) || []).forEach((p) => { novoPix[p.id] = p; }); const novoLf = {}; (r.s.lancFin || []).forEach((l) => { novoLf[l.id] = l; });
    const chaves = {}, vistos = {}, id = "rb_" + new Date(agora).toISOString().replace(/[-:T.Z]/g, "").slice(0, 14) + "_" + Math.random().toString(36).slice(2, 6);
    const reservas = [], prefs = {};
    let planoRuim = "";
    r.itens.forEach((i) => {
      const p = novoPix[i.id]; if (!p || !r.dif.pix.includes(i.id)) return;
      (i.reservas || []).forEach((rv) => { const d = (p.divisoes || [])[rv.n]; if (!d || d.janela !== rv.chave || Math.abs((d.valor || 0) - rv.valor) > 0.009) planoRuim = "Reserva do pedido " + i.id + " não confere com o destino gravado"; else { reservas.push(Object.assign({}, rv, { pixId: i.id, kitId: i.kitId })); prefs[String(rv.rep || i.rep || "")] = { destinoId: rv.destinoId, fornId: rv.fornId, chave: rv.chave, em: agora }; } });
      chaves["dp_" + i.id] = Object.assign({}, p, { ca2: { rodada: id, em: agora, v: VERSAO_CA2 } }); vistos["dp_" + i.id] = guarda(itens["dp_" + i.id]);
    });
    if (planoRuim) return { rodou: false, motivo: planoRuim + ": nada foi gravado", direcionados: 0, chaves: {} };
    r.dif.lf.forEach((lid) => { chaves["lf_" + lid] = novoLf[lid]; vistos["lf_" + lid] = guarda(itens["lf_" + lid]); });
    falhas.forEach((x) => { const a = itens["dp_" + x.id]; if (!a || (a.ca2Falha && a.ca2Falha.motivo === x.motivo)) return; chaves["dp_" + x.id] = Object.assign({}, a, { ca2Falha: { em: agora, motivo: x.motivo } }); vistos["dp_" + x.id] = guarda(a); });   // falha operacional fica visível no pedido, que continua na fila
    if (!Object.keys(chaves).length) return Object.assign({ rodou: true, chaves: {}, fila: r.fila }, resumo);
    const registro = Object.assign({ id }, resumo, { itens: r.itens.slice(0, MAX_LISTA), fila: r.fila.slice(0, MAX_LISTA) });
    const chegou = Object.assign({}, chaves, { [id]: registro, ca2_ultima: Object.assign({}, resumo, { id, fila: r.fila.slice(0, MAX_LISTA) }) });
    const ajustar = (guardado, novo) => {
      Object.keys(vistos).forEach((k) => { if (guarda(guardado[k]) !== vistos[k]) throw Object.assign(new Error("Pedido mexido durante a rodada"), { conflito: true }); });   // primeira transição gravada vence
      const ledger = limparRegistro(guardado.ca2r || {}, pf);
      if (reservas.length) {
        if (!reservasValem(Object.assign({}, s, { ca2r: ledger }), reservas, hojeIso)) throw Object.assign(new Error("Saldo disponível de um título mudou durante a rodada"), { conflito: true });   // outra rodada reservou antes: refaz o plano
        reservas.forEach((rv) => { ledger[rv.origem] = { chave: rv.chave, fornId: rv.fornId, destinoId: rv.destinoId, prestador: rv.prestador, venc: rv.venc, valor: rv.valor, rep: rv.rep, pixId: rv.pixId, kitId: rv.kitId, em: agora, rodada: id }; });
        novo.ca2p = Object.assign({}, guardado.ca2p, prefs);
      }
      if (reservas.length || guarda(ledger) !== guarda(guardado.ca2r || {})) novo.ca2r = ledger;
      return novo; };
    let versao = 0;
    try { versao = await io.gravarModulo("pag", chegou, "chaves", por, ajustar, { motorCa2: true }); }
    catch (e) { if (e && e.conflito) { ultimoConflito = e.message; continue; } throw e; }
    // a reserva vira lançamento em Negociações: os itens saem do que o próprio reducer montou nesta rodada (mesma ponte do Direcionar manual)
    let pfOk = true;
    if (reservas.length && pf && r.s.pf) {
      const antes = {}; pf.lancamentos.forEach((l) => { if (l.origemPix) antes[l.origemPix] = 1; });
      const itensPf = (r.s.pf.lancamentos || []).filter((l) => l.origemPix && !antes[l.origemPix] && reservas.some((rv) => rv.origem === l.origemPix)).map((l) => ({ origemPix: l.origemPix, lf: l.lf || null, fornId: l.fornId, chave: l.chave, valor: l.valor, data: l.data, revendedora: l.revendedora, conta: l.conta, por: l.direcionadoPor || "Automático" }));
      pfOk = (await conciliarPf(io, itensPf, por)).ok;
    }
    return Object.assign({ rodou: true, id, chaves, versao, itens: r.itens, fila: r.fila, reservas: reservas.length, negociacoesOk: pfOk }, resumo);
  }
  return { rodou: false, motivo: "Fila disputada com outra gravação (" + ultimoConflito + "): nada foi gravado, a próxima rodada tenta de novo", direcionados: 0, chaves: {} };
}
// o que a tela mostra do motor 2.0: se está ligado, a última rodada, as reservas em aberto e os títulos de prestador com o saldo disponível
export async function estadoContasAutomaticas({ io = IO, agora = Date.now() } = {}) {
  const [dpc, reg, pfLido, cp, sc, px] = await Promise.all([io.lerModulo("dpc"), io.lerChaves(["ca2r", "ca2p", "ca2_ultima"]), io.lerModulo("pf"), io.lerModulo("cp"), io.lerModulo("sc"), io.lerModulo("px")]);
  const { titulosPrestadores } = await import("@/apps/montagem/domain/contas-automaticas");
  const pf = pfValido(pfLido), s = { dp: Object.assign({ pix: [] }, dpc), cp, px, saldosContas: sc && sc.saldosContas, ca2r: reg.ca2r || {}, ...(pf ? { pf } : {}) };
  return { ligado: !!(dpc.ca2 && dpc.ca2.ativa === true), ultima: reg.ca2_ultima || null, reservas: reg.ca2r || {}, preferencias: reg.ca2p || {}, titulos: pf ? titulosPrestadores(s, diaSP(agora)) : [] };
}
// LIBERAÇÃO MANUAL de uma reserva do registro (pessoa do Financeiro, depois de conferir que a conta antiga não será paga). O motor nunca chama isto.
export async function liberarReservaCa2(origem, por, { io = IO } = {}) {
  if (io === IO && simulacaoAtiva("pag")) return { ok: false, motivo: "Ambiente de homologação: nenhuma reserva real é alterada aqui" };
  let achou = false;
  await io.gravarModulo("pag", {}, "chaves", por, (guardado, novo) => { const l = Object.assign({}, guardado.ca2r); if (!(origem in l)) return novo; achou = true; delete l[origem];
    const hist = (guardado.ca2rHist || []).concat([{ em: Date.now(), por, origem, reserva: guardado.ca2r[origem] }]).slice(-200); return Object.assign({}, novo, { ca2r: l, ca2rHist: hist }); });
  return { ok: achou };
}
