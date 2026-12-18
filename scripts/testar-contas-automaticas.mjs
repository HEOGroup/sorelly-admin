// Teste das CONTAS AUTOMÁTICAS 2.0 (direção, 07/12/2026). Dados INVENTADOS, sem banco e sem envio a ninguém. Roda: node --import ./scripts/lib/alias-src.mjs scripts/testar-contas-automaticas.mjs
// Usa o motor de verdade (domain/contas-automaticas.js), o reducer de verdade e a rodada de verdade do servidor (src/server/robo-noturno.js, rodarContasAutomaticas) com um banco de MEMÓRIA
// que imita a linha travada do módulo (uma gravação por vez). Segue a matriz da especificação: grupos A a I. Nada aqui lê ou grava o banco real.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const CA = await jiti.import("@/apps/montagem/domain/contas-automaticas");
const PF = await jiti.import("@/apps/montagem/domain/pf");
const { dpReduz } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const SRV = await jiti.import("@/server/robo-noturno");
const { protegerDirecionamentoAuto } = await jiti.import("@/server/trava-direcionamento");
const { diff } = await jiti.import("@/apps/montagem/lib/estado-patch");
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  OK   " + n); } else { falha++; console.log("  FALHA " + n + (x !== undefined ? " -> " + (typeof x === "string" ? x : JSON.stringify(x)) : "")); } };
const clone = (v) => JSON.parse(JSON.stringify(v)), tick = () => new Promise((r) => setTimeout(r, 1));
const MIN = 60000, AGORA = CA.msSP(2026, 12, 9, 14, 0), HOJE = "2026-12-09", ONTEM = "2026-12-08";   // quarta-feira, 14h de São Paulo; último saldo informado = dia anterior

// ── cadastros inventados
const destinos = () => [
  { id: "D34", nome: "CNPJ 34 · Sorelly", tipo: "CNPJ", cnpjId: "34", ativo: true }, { id: "D46", nome: "CNPJ 46 · Mayz", tipo: "CNPJ", cnpjId: "46", ativo: true },
  { id: "D59", nome: "CNPJ 59 · Serenity", tipo: "CNPJ", cnpjId: "59", ativo: true }, { id: "D67", nome: "CNPJ 67 · Axis", tipo: "CNPJ", cnpjId: "67", ativo: true },
  { id: "DI", nome: "Itaú Marco PJ", tipo: "CONTA", ativo: true, chavePix: "itau-marco@teste.com" },
  { id: "DP1", nome: "Pontual Teste", tipo: "PRESTADOR", ativo: true }, { id: "DP2", nome: "Banho Teste", tipo: "PRESTADOR", ativo: true }, { id: "DF1", nome: "Fornecedor Teste", tipo: "FORNECEDOR", ativo: true }];
const CONTAS = [["s34", "Sicredi 34", "34"], ["f34", "Safra 34", "34"], ["s46", "Sicredi 46", "46"], ["f46", "Safra 46", "46"], ["i59", "Itaú 59", "59"], ["x67", "Conta 67", "67"]];
const saldos = (m) => ({ blocos: ["34", "46", "59", "67"].map((id) => ({ id, nome: "CNPJ " + id })), contas: CONTAS.map((c) => ({ id: c[0], nome: c[1], bloco: c[2], tipo: "PJ", numerario: "N" + c[0], limite: 0, bloqueada: false })),
  saldos: { [ONTEM]: Object.assign({ s34: -45000, f34: -30000, s46: -20000, f46: -60000, i59: -20000.5, x67: 10000 }, m) } });
const px = () => ({ contas: CONTAS.map((c) => ({ caixaId: c[0], label: "PIX - " + c[1], chave: c[0] + "@teste.com" })) });
const pfBase = () => { const pf = PF.pfVazio(); pf.mqFornId = 99; const cic = { periodicidade: "venc", cortes: [31], prazoDias: 0 };
  pf.fornecedores = [{ id: 1, nome: "Pontual Teste", tipo: "prestador", cat: "Prestador de serviço", ciclo: cic }, { id: 2, nome: "Banho Teste", tipo: "prestador", cat: "Prestador de serviço", ciclo: cic }]; pf.seq.F = 3; return pf; };
const titulo = (pf, fornId, venc, valor) => { pf.pedidos.push({ id: pf.seq.P++, fornId, numero: "T" + pf.seq.P, data: "2026-10-01", total: valor, nfTipo: "sem", comNF: 0, semNF: valor, parcelas: [{ forma: "pix_revendedora", venc, valor, conta: "", status: "Pendente" }] }); return fornId + "|" + venc; };
let nRes = 0; const reservado = (pf, chave, valor) => { pf.lancamentos.push({ id: pf.seq.L++, chave, fornId: Number(chave.split("|")[0]), mes: chave.split("|")[1].slice(0, 7), limite: chave.split("|")[1], data: "2026-12-01", revendedora: "Reserva antiga", valor, conta: "—", origemPix: "antigo" + (++nRes) + "#0", aguardaComp: true }); };   // Pix já direcionado e ainda sem comprovante
const cfgRep = (f1, f2) => ({ f1: f1 ? Object.assign({ hora: "24h", ativa: true }, f1) : undefined, f2: f2 ? Object.assign({ hora: "24h", ativa: true }, f2) : undefined });
const CONTA46 = { destino: { tipo: "conta", destinoId: "D46", conta: "Sicredi 46" } }, CNPJ59 = { destino: { tipo: "cnpj", cnpj: "59" } }, AUTO = { destino: { tipo: "auto" } }, PREST1 = { destino: { tipo: "prestador", destinoId: "DP1" } }, PRESTA = { destino: { tipo: "prestAuto" } };
const base = (reps, mais) => Object.assign({
  dp: { pix: [], regras: [], contasRep: {}, contasRepExtra: {}, auto: {}, ca2: Object.assign({ ativa: true, reps: reps || {} }, (mais || {}).ca2) }, lancFin: [], acertosConsignado: [],
  cp: { destinos: destinos(), orientacoes: [], chaves: { k1: { nome: "Pontual Teste", chave: "pontual@teste.com" }, k2: { nome: "Banho Teste", chave: "banho@teste.com" } } },
  lp: { meios: [{ id: "L59", tipo: "LINK", nome: "Link 59", cnpjId: "59", ativo: true }, { id: "L46", tipo: "LINK", nome: "Link 46", cnpjId: "46", ativo: true }, { id: "M34", tipo: "MAQUININHA", nome: "Maq 34", cnpjId: "34", ativo: true }], vinculos: [], revendedoras: [], solicitacoes: [] },
  saldosContas: saldos((mais || {}).saldos), px: px(), pf: (mais || {}).pf || pfBase(), ca2Servidor: true, ca2r: {}, ca2p: {} }, (mais || {}).extra);
let nPed = 0;
const chega = (s, o) => {
  const p = Object.assign({ kitId: "K" + (++nPed), pid: "p" + nPed, rep: "Letícia Moroz", rev: "Fulana " + nPed, forma: "pix", valor: 600, ha: 1 }, o);
  const item = { id: "r" + p.pid, origem: "rep", quem: "Representante " + p.rep, repOrigem: p.rep, revendedora: p.rev, kitId: p.kitId, pid: p.pid, valor: p.valor, aPagar: p.valor, pagos: [], recebidoEm: AGORA - p.ha * MIN, status: "fila", divisoes: [], forma: p.forma };
  if (p.partes) item.partes = p.partes;
  const linha = { tipo: "pagamento", forma: p.forma, valor: p.valor, isento: false, pid: p.pid, parcelas: 1, enviada: false, partes: [{ descricao: "", valor: p.valor, comprovante: null, ok: false }] };
  const tem = s.lancFin.some((l) => l.id === "LFR_P" + p.kitId);
  const lancFin = tem ? s.lancFin.map((l) => (l.id === "LFR_P" + p.kitId ? Object.assign({}, l, { linhas: l.linhas.concat([linha]) }) : l)) : s.lancFin.concat([{ id: "LFR_P" + p.kitId, origem: "rep", pedidoRep: p.kitId, nome: p.rev, linhas: [linha] }]);
  return Object.assign({}, s, { dp: Object.assign({}, s.dp, { pix: s.dp.pix.concat([item]) }), lancFin });
};
const ult = (s) => s.dp.pix[s.dp.pix.length - 1];
const plano = (s, id, agora) => CA.ca2Plano(s, id || ult(s).id, HOJE, agora || AGORA);
const linkPago = (s, cnpjMeio, valor) => { const p = ult(s), x = clone(s); x.lp.solicitacoes.push({ id: "S" + x.lp.solicitacoes.length, status: "pago", revendedora: p.revendedora, acertoId: p.kitId, meioId: cnpjMeio, valor }); return x; };
// rodada pura (o que o servidor faz por dentro), para os cenários sem gravação
const R = await jiti.import("@/apps/montagem/domain/robo-noturno");
const rodada = (s, agora) => R.rodarRobo(s, { agora: agora || AGORA, reducer, por: "Automático", v2: true, hojeIso: HOJE, cfg: Object.assign({}, R.roboCfg({}), { parado: 0 }) });
const ped = (s, pid) => s.dp.pix.find((x) => x.pid === pid);
// banco de memória: módulos e a linha travada (uma gravação por vez, como o FOR UPDATE do servidor)
function banco(s, mais) {
  const st = Object.assign({ dpc: { ca2: clone(s.dp.ca2), auto: s.dp.auto, contasRepExtra: s.dp.contasRepExtra, contasRep: s.dp.contasRep }, cp: clone(s.cp), lp: clone(s.lp), sc: { saldosContas: clone(s.saldosContas) }, px: clone(s.px), pf: clone(s.pf), pag: {}, gravacoes: 0, falharPf: false }, mais);
  s.dp.pix.forEach((p) => { st.pag["dp_" + p.id] = clone(p); }); s.lancFin.forEach((l) => { st.pag["lf_" + l.id] = clone(l); });
  let trava = Promise.resolve();
  const io = {
    lerModulo: async (m) => { await tick(); return clone(st[m] || {}); },
    lerPag: async (kits) => { await tick(); const out = {}; Object.keys(st.pag).forEach((k) => { const v = st.pag[k]; if (!(k.startsWith("dp_") || k.startsWith("lf_"))) return; const kit = String(v.kitId || v.pedidoRep || ""); if (!kits || kits.includes(kit)) out[k] = clone(v); }); return out; },
    lerChaves: async (ks) => { await tick(); const o = {}; ks.forEach((k) => { if (k in st.pag) o[k] = clone(st.pag[k]); }); return o; },
    gravarModulo: async (modulo, chegou, modo, por, ajustar) => {
      const antes = trava; let solta; trava = new Promise((r) => { solta = r; }); await antes;
      try { await tick(); if (modulo === "pf" && st.falharPf) throw new Error("queda simulada ao lançar em Negociações");
        const guardado = clone(st[modulo] || {}); let novo = Object.assign({}, guardado, clone(chegou)); if (ajustar) novo = ajustar(guardado, novo); st[modulo] = clone(novo); st.gravacoes++; return st.gravacoes; }
      finally { solta(); } } };
  return { st, io };
}
const roda = (b, o) => SRV.rodarContasAutomaticas(Object.assign({ io: b.io, agora: AGORA }, o));
const tit = (st, chave) => CA.titulosPrestadores({ dp: st.dpc, cp: st.cp, px: st.px, saldosContas: st.sc.saldosContas, pf: st.pf, ca2r: st.pag.ca2r || {} }, HOJE).find((x) => x.chave === chave);

console.log("\nA · Configurações");
{ const reps = { "Letícia Moroz": cfgRep(CONTA46, CNPJ59) };
  let s = chega(base(reps), { valor: 1000 }), a = plano(s);
  t("A01 Pix de R$ 1.000,00 usa a primeira faixa (conta fixa Sicredi 46)", a.ok && a.tipo === "fixa" && a.divisoes[0].destinoId === "D46" && a.divisoes[0].conta === "Sicredi 46", a);
  s = chega(base(reps), { valor: 1000.01 }); a = plano(s);
  t("A02 Pix de R$ 1.000,01 usa a segunda faixa (CNPJ 59)", a.ok && a.tipo === "cnpj" && a.divisoes[0].destinoId === "D59" && a.divisoes[0].conta === "Itaú 59", a);
  const so1 = { "Letícia Moroz": cfgRep(CONTA46, Object.assign({}, CNPJ59, { ativa: false })) }, so2 = { "Letícia Moroz": cfgRep(Object.assign({}, CONTA46, { ativa: false }), CNPJ59) };
  t("A03 primeira faixa ativa e segunda desativada", plano(chega(base(so1), { valor: 600 })).ok && !plano(chega(base(so1), { valor: 2000 })).ok);
  t("A04 segunda faixa ativa e primeira desativada", !plano(chega(base(so2), { valor: 600 })).ok && plano(chega(base(so2), { valor: 2000 })).ok);
  t("A05 configuração de 24 horas vale durante o expediente", plano(chega(base(reps), { valor: 300 })).ok);
  const hor = { "Letícia Moroz": cfgRep(Object.assign({}, CONTA46, { hora: "horario" }), CNPJ59) };
  const fora = plano(chega(base(hor), { valor: 300 })), dentro = plano(chega(base(hor, { ca2: { vig: { modo: "personalizado", ini: AGORA - 60 * MIN, fim: AGORA + 60 * MIN } } }), { valor: 300 }));
  t("A06 por horário: fora da vigência fica manual, dentro direciona", !fora.ok && /vigência/.test(fora.motivo) && dentro.ok, fora.motivo);
  a = plano(chega(base({ "Letícia Moroz": cfgRep(null, CONTA46) }), { valor: 5000 }));
  t("A07 Pix acima de R$ 1.000 para conta da empresa", a.ok && a.divisoes[0].conta === "Sicredi 46" && a.divisoes[0].valor === 5000, a);
  a = plano(chega(base({ "Letícia Moroz": cfgRep(null, { destino: { tipo: "cnpj", cnpj: "46" } }) }), { valor: 5000 }));
  t("A08 Pix acima de R$ 1.000 para CNPJ específico (menor saldo do CNPJ 46 = Safra 46)", a.ok && a.divisoes[0].destinoId === "D46" && a.divisoes[0].conta === "Safra 46", a);
  s = chega(base(reps), { valor: 400 }); const r1 = rodada(s); let s2 = r1.s; const antes = clone(ped(s2, ult(s).pid));
  s2 = Object.assign({}, s2, { dp: Object.assign({}, s2.dp, { ca2: Object.assign({}, s2.dp.ca2, { reps: { "Letícia Moroz": cfgRep(CNPJ59, CNPJ59) } }) }) }); s2 = chega(s2, { valor: 410 }); const r2 = rodada(s2);
  t("A09 mudar a configuração afeta só os pedidos novos", JSON.stringify(ped(r2.s, antes.pid).divisoes) === JSON.stringify(antes.divisoes) && ult(r2.s).divisoes[0].destinoId === "D59", ult(r2.s).divisoes); }

console.log("\nB · Horários");
{ const hor = { "Letícia Moroz": cfgRep(Object.assign({}, AUTO, { hora: "horario" }), Object.assign({}, AUTO, { hora: "horario" })), "Bruna Lima": cfgRep(AUTO, AUTO) };
  const not = CA.janelaAtalho("noturno", AGORA), fds = CA.janelaAtalho("fimsemana", AGORA), fer = CA.janelaAtalho("feriado", CA.msSP(2026, 12, 21, 10, 0));
  t("B01 atalho noturno: hoje 18h até amanhã 8h, e direciona dentro da janela", CA.campoSP(not.ini) === "2026-12-09T18:00" && CA.campoSP(not.fim) === "2026-12-10T08:00" && plano(chega(base(hor, { ca2: { vig: not } }), { valor: 300, ha: -300 }), null, not.ini + 5 * MIN).ok, [CA.campoSP(not.ini), CA.campoSP(not.fim)]);
  t("B02 atalho de final de semana: sexta 18h até segunda 8h", CA.campoSP(fds.ini) === "2026-12-11T18:00" && CA.campoSP(fds.fim) === "2026-12-14T08:00", [CA.campoSP(fds.ini), CA.campoSP(fds.fim)]);
  t("B03 feriado na sexta (25/12): de quinta 18h a segunda 8h", fer && CA.campoSP(fer.ini) === "2026-12-24T18:00" && CA.campoSP(fer.fim) === "2026-12-28T08:00", fer && [CA.campoSP(fer.ini), CA.campoSP(fer.fim)]);
  const vig = { modo: "personalizado", ini: AGORA - 30 * MIN, fim: AGORA + 30 * MIN };
  const sA = chega(base(hor, { ca2: { vig } }), { valor: 300 });
  t("B04 término da vigência tem efeito na hora (1 minuto antes direciona, no minuto do término não)", plano(sA, null, vig.fim - MIN).ok && !CA.ca2Plano(chega(base(hor, { ca2: { vig } }), { valor: 300, ha: -29 }), "r" + "p" + nPed, HOJE, vig.fim).ok);
  let dp = dpReduz({ dp: base(hor, { ca2: { vig } }).dp }, { op: "ca2_faixa", rep: "Letícia Moroz", faixa: "f1", patch: { ativa: false }, por: "Teste" }).patch.dp;
  const sB = chega(Object.assign(base(hor), { dp }), { valor: 300 });
  t("B05 desativação individual vale para o próximo pedido", !plano(sB).ok && /desativada/.test(plano(sB).motivo), plano(sB).motivo);
  let sC = chega(chega(base(hor), { valor: 300, ha: 5 }), { valor: 320, ha: 4 }); const antesVig = rodada(sC); sC = Object.assign({}, sC, { dp: Object.assign({}, sC.dp, { ca2: Object.assign({}, sC.dp.ca2, { vig }) }) }); const comVig = rodada(sC);
  t("B06 ao ativar o período, os pedidos elegíveis já acumulados são processados (sem contar como 10 minutos)", antesVig.itens.length === 0 && comVig.itens.length === 2 && comVig.itens.every((i) => i.tipo === "cnpj"), comVig.itens.map((i) => i.tipo));
  const s24 = chega(base(hor, { ca2: { vig: { modo: "personalizado", ini: AGORA - 120 * MIN, fim: AGORA - 60 * MIN } } }), { valor: 300, rep: "Bruna Lima" });
  t("B08 vigência encerrada: 24 horas direciona e por horário não", plano(s24).ok && !plano(chega(base(hor, { ca2: { vig: { modo: "personalizado", ini: AGORA - 120 * MIN, fim: AGORA - 60 * MIN } } }), { valor: 300 })).ok); }
{ // B07: reinicialização. A rodada não guarda nada na memória do servidor: outra instância lê a mesma fila e continua
  const s = chega(chega(base({}), { valor: 300, ha: 3 }), { valor: 310, ha: 25 }), b = banco(s);
  const r1 = await roda(b), b2 = banco(Object.assign({}, s, { dp: Object.assign({}, s.dp, { pix: [] }), lancFin: [] })); b2.st.pag = b.st.pag; const r2 = await SRV.rodarContasAutomaticas({ io: b2.io, agora: AGORA + 8 * MIN });
  t("B07 reinício do serviço: o pedido que passou do prazo é atendido na volta e nada é refeito", r1.direcionados === 1 && r1.dezMin === 1 && r2.direcionados === 1 && Object.values(b2.st.pag).filter((v) => v && v.status === "direcionado").length === 2, [r1.direcionados, r1.dezMin, r2.direcionados, Object.values(b2.st.pag).map((v) => v && v.status)]); }

console.log("\nC · Contingência de 10 minutos");
{ const sem = {};   // representante sem configuração: tudo manual
  const s959 = chega(base(sem), { valor: 700, ha: 0 }); const id959 = ult(s959).id, chegou = ult(s959).recebidoEm;
  t("C01 com 9 min 59 s continua aguardando o atendimento manual", !CA.ca2Plano(s959, id959, HOJE, chegou + 10 * MIN - 1000).ok);
  const c2 = CA.ca2Plano(s959, id959, HOJE, chegou + 10 * MIN);
  t("C02 aos 10 minutos recebe conta da empresa, origem Automático — 10 minutos", c2.ok && c2.tipo === "10min" && c2.rotulo === "Automático — 10 minutos", c2);
  t("C03 contingência com a automação geral desativada (sem vigência)", plano(chega(base({ "Letícia Moroz": cfgRep(Object.assign({}, AUTO, { hora: "horario" }), null) }), { valor: 700, ha: 11 })).tipo === "10min");
  const des = base({ "Letícia Moroz": cfgRep(Object.assign({}, AUTO, { ativa: false }), null) }); des.dp.contasRepExtra["Letícia Moroz"] = { desligada: true };
  const rD = rodada(chega(des, { valor: 700, ha: 11 }));
  t("C04 contingência com a automação individual desativada (faixa e representante desligadas)", rD.itens.length === 1 && rD.itens[0].tipo === "10min", rD.fila);
  t("C05 escolhe a conta de menor saldo entre os quatro CNPJs (Safra 46, −R$ 60.000,00)", c2.divisoes[0].conta === "Safra 46" && c2.divisoes[0].destinoId === "D46" && c2.saldo === -60000 && /menor saldo/.test(c2.texto), c2.texto);
  const comLink = linkPago(chega(base({ "Letícia Moroz": cfgRep(AUTO, AUTO) }), { valor: 700, ha: 12 }), "L59", 900), cL = plano(comLink);
  t("C06 a contingência ignora a maquininha ou o link do acerto", cL.ok && cL.tipo === "10min" && cL.divisoes[0].conta === "Safra 46", cL);
  const pos = plano(chega(base(sem, { saldos: { s34: 500, f34: 900, s46: 300, f46: 250, i59: 800, x67: 10000 } }), { valor: 700, ha: 15 }));
  t("C07 todas as contas positivas: a de menor saldo positivo", pos.ok && pos.divisoes[0].conta === "Safra 46" && pos.saldo === 250, pos);
  const semConta = base(sem); semConta.saldosContas.contas.forEach((c) => { c.bloqueada = true; }); const sSC = chega(semConta, { valor: 700, ha: 15 }), pSC = plano(sSC), bSC = banco(sSC), rSC = await roda(bSC);
  t("C08 nenhuma conta elegível: falha operacional, pedido preservado na fila e marcado", !pSC.ok && pSC.falha === true && rSC.direcionados === 0 && rSC.falhas === 1 && bSC.st.pag["dp_" + ult(sSC).id].status === "fila" && !!bSC.st.pag["dp_" + ult(sSC).id].ca2Falha, rSC);
  // C09: funcionário e motor ao mesmo tempo
  const sF = chega(base(sem), { valor: 700, ha: 12 }), idF = ult(sF).id, bF = banco(sF);
  const lerOriginal = bF.io.lerPag; let primeiro = true;
  bF.io.lerPag = async (k) => { const r = await lerOriginal(k); if (primeiro) { primeiro = false; const p = bF.st.pag["dp_" + idF]; bF.st.pag["dp_" + idF] = Object.assign({}, p, { status: "direcionado", divisoes: [{ destinoId: "D34", valor: 700, conta: "Sicredi 34", via: "pix" }], confirmadoPor: "Funcionária", confirmadoEm: AGORA }); } return r; };
  const rF = await roda(bF), pF = bF.st.pag["dp_" + idF];
  t("C09a funcionário gravou primeiro: o motor reconhece e não envia outro destino", pF.confirmadoPor === "Funcionária" && pF.divisoes.length === 1 && pF.divisoes[0].conta === "Sicredi 34" && !pF.ca2 && rF.direcionados === 0, rF);
  const sM = chega(base(sem), { valor: 700, ha: 12 }), idM = ult(sM).id, bM = banco(sM); await roda(bM);
  const guardado = { ["dp_" + idM]: bM.st.pag["dp_" + idM] }, telaAntes = clone(sM.dp.pix[0]), telaDepois = Object.assign({}, telaAntes, { status: "direcionado", divisoes: [{ destinoId: "D34", valor: 700, conta: "Sicredi 34", via: "pix" }], confirmadoPor: "Funcionária" });
  const chegouPatch = { ["dp_" + idM]: diff(telaAntes, telaDepois) }, novoP = { ["dp_" + idM]: telaDepois }, dv1 = protegerDirecionamentoAuto(guardado, novoP, chegouPatch, "patch");
  const novoC = { ["dp_" + idM]: telaDepois }, dv2 = protegerDirecionamentoAuto(guardado, novoC, { ["dp_" + idM]: telaDepois }, "chaves");
  const viu = Object.assign({}, guardado["dp_" + idM], { comprovante: { nome: "c.pdf" } }), novoV = { ["dp_" + idM]: viu }, dv3 = protegerDirecionamentoAuto(guardado, novoV, { ["dp_" + idM]: diff(guardado["dp_" + idM], viu) }, "patch");
  t("C09b motor gravou primeiro: a gravação atrasada da tela não troca o destino (vale a primeira transição)", dv1.length === 1 && novoP["dp_" + idM].divisoes[0].conta === "Safra 46" && dv2.length === 1 && novoC["dp_" + idM].ca2 && dv3.length === 0 && novoV["dp_" + idM].comprovante.nome === "c.pdf");
  const r2 = await roda(bM, { agora: AGORA + 5 * MIN });
  t("C10 pedido já direcionado não é processado de novo", r2.rodou === false && /Nada na fila/.test(r2.motivo), r2); }

console.log("\nD · Contas bancárias");
{ const reps = { "Letícia Moroz": cfgRep({ destino: { tipo: "cnpj", cnpj: "34" } }, AUTO) };
  let a = plano(chega(base(reps), { valor: 500 }));
  t("D01 CNPJ com duas contas negativas: a mais negativa (Sicredi 34)", a.ok && a.divisoes[0].conta === "Sicredi 34", a);
  a = plano(chega(base(reps, { saldos: { s34: 900, f34: 400 } }), { valor: 500 }));
  t("D02 CNPJ com todas as contas positivas: a de menor saldo (Safra 34)", a.ok && a.divisoes[0].conta === "Safra 34", a);
  const bl = base(reps); bl.saldosContas.contas.find((c) => c.id === "s34").bloqueada = true; a = plano(chega(bl, { valor: 500 }));
  t("D03 conta bancária desativada (bloqueada) não é escolhida", a.ok && a.divisoes[0].conta === "Safra 34", a);
  const sk = base(reps); sk.px.contas = sk.px.contas.filter((c) => c.caixaId !== "s34"); a = plano(chega(sk, { valor: 500 }));
  const sd = base(reps); sd.cp.destinos.find((d) => d.id === "D34").ativo = false; const a2 = plano(chega(sd, { valor: 500 }));
  t("D04 conta sem chave Pix não é escolhida; CNPJ sem destino ativo não direciona", a.ok && a.divisoes[0].conta === "Safra 34" && !a2.ok, [a.divisoes, a2.motivo]);
  a = plano(chega(base(reps), { valor: 10000 }));
  t("D05 Pix de R$ 10.000,00 sem bloqueio por valor máximo", a.ok && a.divisoes[0].valor === 10000 && a.divisoes[0].conta === "Safra 46", a);
  let s = chega(base(reps), { valor: 20000 }); s = rodada(s).s; const dir = ult(s); a = plano(chega(s, { valor: 3000 }));
  t("D06 Pix direcionado e não confirmado não muda o saldo usado no ranking", dir.status === "direcionado" && dir.divisoes[0].conta === "Safra 46" && a.ok && a.divisoes[0].conta === "Safra 46" && a.saldo === -60000, a);
  a = plano(linkPago(chega(base({ "Letícia Moroz": cfgRep(CONTA46, CONTA46) }), { valor: 500 }), "L59", 800));
  t("D07 maquininha ou link do acerto vale antes da conta fixa", a.ok && a.tipo === "equipamento" && a.divisoes[0].destinoId === "D59" && a.rotulo === "Automático — maquininha/link", a);
  const dois = linkPago(linkPago(chega(base({ "Letícia Moroz": cfgRep(CONTA46, CONTA46) }), { valor: 500 }), "L59", 800), "L46", 800), aD = plano(dois);
  const maior = linkPago(linkPago(chega(base({ "Letícia Moroz": cfgRep(CONTA46, CONTA46) }), { valor: 500 }), "L59", 800), "L46", 1200), aM = plano(maior);
  t("D08 conflito sem informação suficiente fica com o Financeiro; com link maior, vale o CNPJ do maior link", !aD.ok && aD.conflito === true && aM.ok && aM.divisoes[0].destinoId === "D46", [aD.motivo, aM.divisoes]); }

console.log("\nE · Prestadores e F · Vencimentos");
{ const comTit = (fn) => { const pf = pfBase(); fn(pf); return pf; };
  let pf = comTit((p) => { titulo(p, 1, "2026-12-15", 35000); });
  let a = plano(chega(base({ "Letícia Moroz": cfgRep(null, PREST1) }, { pf }), { valor: 5000 }));
  t("E01 prestador fixo elegível", a.ok && a.tipo === "prestador" && a.divisoes[0].destinoId === "DP1" && a.divisoes[0].janela === "1|2026-12-15" && a.reservas.length === 1 && a.reservas[0].valor === 5000, a);
  pf = comTit((p) => { titulo(p, 1, "2026-12-15", 35000); titulo(p, 2, "2026-12-20", 30000); });
  const blq = base({ "Letícia Moroz": cfgRep(null, PREST1) }, { pf, ca2: { titulosBloq: { "1|2026-12-15": { por: "Teste" } } } }); a = plano(chega(blq, { valor: 5000 }));
  t("E02/E03 prestador fixo indisponível: vai para o prestador alternativo elegível", a.ok && a.divisoes[0].destinoId === "DP2" && a.divisoes[0].janela === "2|2026-12-20", a);
  pf = comTit((p) => { titulo(p, 1, "2026-12-10", 15000); titulo(p, 1, "2026-11-20", 20000); });
  a = plano(chega(base({ "Letícia Moroz": cfgRep(null, PREST1) }, { pf }), { valor: 5000 }));
  t("E04/E05/F05 dois títulos do mesmo prestador: o vencido do mês anterior primeiro", a.ok && a.divisoes[0].janela === "1|2026-11-20" && /vencido/.test(a.texto), a.texto);
  pf = comTit((p) => { titulo(p, 1, "2026-12-15", 5000); }); a = plano(chega(base({ "Letícia Moroz": cfgRep(null, PREST1) }, { pf }), { valor: 3000 }));
  const m6 = CA.motivoTitulo(CA.titulosPrestadores(base({}, { pf }), HOJE)[0], 5000, true);
  t("E06 título de exatamente R$ 5.000,00 não entra como novo destino escolhido pelo motor (vai para a conta de menor saldo)", a.ok && a.tipo === "cnpj" && /5\.000,00/.test(m6), [a.tipo, m6]);
  pf = comTit((p) => { titulo(p, 1, "2026-12-15", 5000.01); }); a = plano(chega(base({ "Letícia Moroz": cfgRep(null, PREST1) }, { pf }), { valor: 3000 }));
  t("E07 título acima de R$ 5.000,00 entra", a.ok && a.tipo === "prestador", a);
  pf = comTit((p) => { titulo(p, 1, "2026-12-15", 35000); });
  a = plano(chega(base({ "Letícia Moroz": cfgRep(null, PRESTA) }, { pf, ca2: { titulosBloq: { "1|2026-12-15": { por: "Teste" } } } }), { valor: 3000 }));
  t("E08/E09 título bloqueado pelo Financeiro; sem prestador elegível vai para a conta de menor saldo dos quatro CNPJs", a.ok && a.tipo === "cnpj" && a.divisoes[0].conta === "Safra 46" && /Sem prestador elegível/.test(a.texto), a.texto);
  pf = comTit((p) => { titulo(p, 1, "2026-12-20", 35000); titulo(p, 2, "2026-12-10", 30000); });
  const sPref = base({ "Letícia Moroz": cfgRep(null, PRESTA) }, { pf, extra: { ca2p: { "Letícia Moroz": { destinoId: "DP1", chave: "1|2026-12-20" } } } });
  a = plano(chega(sPref, { valor: 3000 })); const semPref = plano(chega(base({ "Letícia Moroz": cfgRep(null, PRESTA) }, { pf }), { valor: 3000 }));
  t("E10 preferência dinâmica: a representante continua no mesmo prestador (sem rodízio a cada Pix)", a.ok && a.divisoes[0].destinoId === "DP1" && semPref.divisoes[0].destinoId === "DP2", [a.divisoes[0].destinoId, semPref.divisoes[0].destinoId]);
  const peq = comTit((p) => { titulo(p, 1, "2026-12-15", 4500); }); const sCont = base({ "Letícia Moroz": cfgRep(null, PRESTA) }, { pf: peq, extra: { ca2p: { "Letícia Moroz": { destinoId: "DP1", chave: "1|2026-12-15" } } } });
  t("E10b o critério de entrada de R$ 5.000,00 não tira o título que a representante já usa", plano(chega(sCont, { valor: 3000 })).tipo === "prestador");
  pf = comTit((p) => { titulo(p, 1, "2026-12-15", 35000); });
  { const reps5 = {}; ["Rep A", "Rep B", "Rep C", "Rep D", "Rep E"].forEach((r) => { reps5[r] = cfgRep(null, PREST1); }); let s5 = base(reps5, { pf }); ["Rep A", "Rep B", "Rep C", "Rep D", "Rep E"].forEach((r, i) => { s5 = chega(s5, { valor: 8000 + i, rep: r }); });
    const b5 = banco(s5), r5 = await roda(b5), tt = tit(b5.st, "1|2026-12-15"), noPrest = Object.values(b5.st.pag).filter((v) => v && v.status === "direcionado" && v.divisoes.some((d) => d.destinoId === "DP1"));
    t("E11 cinco representantes no mesmo prestador dividem a mesma reserva sem passar da obrigação", r5.direcionados === 5 && noPrest.length === 5 && tt.reservado === 34000 && tt.disponivel === 1000 && tt.reservado < tt.valor, [r5.direcionados, noPrest.length, tt]); }
  const antesN = CA.titulosPrestadores(base({}, { pf: pfBase() }), HOJE).length; pf = comTit((p) => { titulo(p, 2, "2026-12-18", 22000); });
  t("E12 negociação nova aparece sozinha entre as opções (sem cadastro duplicado)", antesN === 0 && CA.titulosPrestadores(base({}, { pf }), HOJE).filter((x) => x.chave === "2|2026-12-18" && x.destinoId === "DP2").length === 1);
  pf = comTit((p) => { titulo(p, 1, "2027-01-05", 30000); titulo(p, 1, "2027-01-10", 30000); titulo(p, 1, "2027-01-11", 30000); });
  const em = (dia) => { const m = {}; CA.titulosPrestadores(base({}, { pf }), dia).forEach((x) => { m[x.venc] = x.naJanela; }); return m; };
  t("F01 dia 24: título do próximo mês fora", em("2026-12-24")["2027-01-05"] === false && CA.limiteJanela("2026-12-24") === "2026-12-31");
  t("F02 dia 25: título do dia 10 do próximo mês entra", em("2026-12-25")["2027-01-10"] === true && em("2026-12-25")["2027-01-05"] === true);
  t("F03 dia 25: título do dia 11 do próximo mês fora", em("2026-12-25")["2027-01-11"] === false);
  t("F04 virada de dezembro para janeiro (e de mês comum)", CA.limiteJanela("2026-12-25") === "2027-01-10" && CA.limiteJanela("2026-12-31") === "2027-01-10" && CA.limiteJanela("2027-01-01") === "2027-01-31" && CA.limiteJanela("2027-02-25") === "2027-03-10" && CA.limiteJanela("2028-02-10") === "2028-02-29"); }

console.log("\nG · Reservas");
{ const repsG = {}; ["R1", "R2", "R3", "R4", "R5", "R6"].forEach((r) => { repsG[r] = cfgRep(AUTO, PREST1); /* 07/12/2026: faixa 1 só conta da empresa */ });
  const pf = pfBase(), CH = titulo(pf, 1, "2026-12-15", 20000);
  // exemplo obrigatório da especificação (10.2), um pedido por rodada
  let s = base(repsG, { pf }), b = banco(s); const seq = [[8000, true, 12000], [5000, true, 7000], [3000, true, 4000], [4000, false, 4000], [3500, true, 500], [500, false, 500]], res = [];
  for (let i = 0; i < seq.length; i++) { const sN = chega({ dp: { pix: [] }, lancFin: [] }, { valor: seq[i][0], rep: "R" + (i + 1) }), p = sN.dp.pix[0]; b.st.pag["dp_" + p.id] = p; b.st.pag["lf_" + sN.lancFin[0].id] = sN.lancFin[0];
    await roda(b); const d = b.st.pag["dp_" + p.id], noTit = d.status === "direcionado" && d.divisoes.some((x) => x.janela === CH); res.push([noTit, tit(b.st, CH).disponivel, d.status]); }
  t("G01/G06/G05/G07 exemplo de R$ 20.000,00: 8.000, 5.000, 3.000 e 3.500 entram; 4.000 (liquidaria) e 500 (saldo até R$ 1.000) não", res.every((x, i) => x[0] === seq[i][1] && Math.abs(x[1] - seq[i][2]) < 0.01), res);
  const tG = tit(b.st, CH), lancs = b.st.pf.lancamentos.filter((l) => l.chave === CH);
  t("G01b total direcionado R$ 19.500,00, saldo R$ 500,00, e cada reserva virou lançamento aguardando comprovante em Negociações", tG.reservado === 19500 && tG.disponivel === 500 && lancs.length === 4 && lancs.every((l) => l.aguardaComp && !l.conferido) && Object.keys(b.st.pag.ca2r).length === 4, [tG, lancs.length]);
  t("G02 sem nenhum comprovante os R$ 19.500,00 continuam comprometidos", tit(b.st, CH).reservado === 19500 && Object.values(b.st.pag).filter((v) => v && v.comprovante).length === 0);
  const todos = Object.values(b.st.pag).filter((v) => v && v.status === "direcionado");
  t("H07/H08 o motor só direciona: nenhum recebimento, nenhuma conferência e nenhuma confirmação automática", todos.length === 6 && todos.every((v) => !(v.recebimentos || []).length) && lancs.every((l) => !l.conferido && !l.arqNome));
  // G03: o comprovante chega e o Financeiro confirma: a reserva vira pagamento, sem descontar duas vezes
  const l0 = b.st.pf.lancamentos.find((l) => l.chave === CH && l.valor === 8000); l0.aguardaComp = false; l0.arqNome = "comprovante.pdf"; l0.conferido = true;
  const tC = tit(b.st, CH);
  t("G03 confirmação converte a reserva em pagamento sem duplicar o desconto", tC.divida === 12000 && tC.reservado === 11500 && tC.disponivel === 500, tC);
  // G09: reexecução
  const antesG = JSON.stringify([b.st.pag.ca2r, b.st.pf.lancamentos.length]); await roda(b); await roda(b, { agora: AGORA + 30 * MIN });
  t("G09 reexecutar não cria reserva nova, outro pagamento nem outro lançamento", JSON.stringify([b.st.pag.ca2r, b.st.pf.lancamentos.length]) === antesG);
  // G04: saldo exatamente R$ 1.000
  const pf4 = pfBase(), C4 = titulo(pf4, 1, "2026-12-15", 20000); reservado(pf4, C4, 19000);
  const a4 = plano(chega(base(repsG, { pf: pf4 }), { valor: 300, rep: "R1" })), a4b = plano(chega(base({ R1: cfgRep(null, PREST1) }, { pf: pf4 }), { valor: 1500, rep: "R1" }));
  t("G04 saldo disponível de exatamente R$ 1.000,00 bloqueia o título", a4b.ok && a4b.tipo === "cnpj" && CA.titulosPrestadores(base({}, { pf: pf4 }), HOJE)[0].disponivel === 1000 && a4.ok && a4.tipo === "cnpj" && !a4.reservas.length && !a4b.reservas.length, [a4.tipo, a4b.tipo]);
  // G08: duas rodadas REALMENTE ao mesmo tempo disputando R$ 4.000,00
  const pf8 = pfBase(), C8 = titulo(pf8, 1, "2026-12-15", 20000); reservado(pf8, C8, 16000);
  let s8 = chega(chega(base(repsG, { pf: pf8 }), { valor: 3500, rep: "R1", kitId: "KA" }), { valor: 3500, rep: "R2", kitId: "KB" }); const b8 = banco(s8);
  const [x1, x2] = await Promise.all([roda(b8, { kits: ["KA"] }), roda(b8, { kits: ["KB"] })]);
  const dirs = Object.values(b8.st.pag).filter((v) => v && v.status === "direcionado"), noT = dirs.filter((v) => v.divisoes.some((d) => d.janela === C8)), t8 = tit(b8.st, C8);
  t("G08 pedidos simultâneos no mesmo saldo: só um usa o título, o outro recalcula e vai para outro destino", x1.direcionados === 1 && x2.direcionados === 1 && dirs.length === 2 && noT.length === 1 && t8.reservado === 19500 && t8.disponivel === 500 && Math.max(x1.tentativa, x2.tentativa) >= 1, [x1.tentativa, x2.tentativa, noT.length, t8]);
  // G10: queda ao lançar em Negociações: a reserva continua valendo pelo registro
  const pf10 = pfBase(), C10 = titulo(pf10, 1, "2026-12-15", 20000); const b10 = banco(chega(base(repsG, { pf: pf10 }), { valor: 6000, rep: "R1" }), { falharPf: true }); const r10 = await roda(b10), t10 = tit(b10.st, C10);
  t("G10 falha ao lançar em Negociações: nada é reservado de novo e o valor segue comprometido", r10.direcionados === 1 && r10.negociacoesOk === false && b10.st.pf.lancamentos.length === 0 && t10.reservado === 6000 && t10.disponivel === 14000, [r10.negociacoesOk, t10]);
  // G11: correção de conta (o Financeiro reabre): o lançamento sai de Negociações, mas a reserva antiga fica até uma pessoa liberar
  const pf11 = pfBase(), C11 = titulo(pf11, 1, "2026-12-15", 20000); const s11 = chega(base(repsG, { pf: pf11 }), { valor: 6000, rep: "R1" }), b11 = banco(s11); await roda(b11);
  const id11 = ult(s11).id, tela = { dp: Object.assign({ pix: [b11.st.pag["dp_" + id11]] }, b11.st.dpc), lancFin: [b11.st.pag["lf_LFR_P" + ult(s11).kitId]], cp: b11.st.cp, lp: b11.st.lp, pf: b11.st.pf, acertosConsignado: [] };
  const reab = reducer(tela, { type: "DP", op: "reabre", id: id11, por: "Financeiro" }); b11.st.pf = reab.pf; b11.st.pag["dp_" + id11] = reab.dp.pix[0];
  const tAntes = tit(b11.st, C11), imediato = await roda(b11, { agora: AGORA + 2 * MIN }); const lib = await SRV.liberarReservaCa2(id11 + "#0", "Financeiro", { io: b11.io }), tDepois = tit(b11.st, C11);
  t("G11 corrigir a conta não libera a reserva sozinha; só a liberação manual devolve o saldo, e o pedido reaberto espera o atendimento", reab.pf.lancamentos.length === 0 && tAntes.reservado === 6000 && imediato.direcionados === 0 && lib.ok && tDepois.reservado === 0 && (b11.st.pag.ca2rHist || []).length === 1, [tAntes, imediato.direcionados, tDepois]);
  // G12: a obrigação diminui com reservas já feitas
  const pf12 = pfBase(), C12 = titulo(pf12, 1, "2026-12-15", 20000); const b12 = banco(chega(base(repsG, { pf: pf12 }), { valor: 15000, rep: "R1" })); await roda(b12);
  b12.st.pf.pedidos[0].parcelas[0].valor = 12000; b12.st.pf.pedidos[0].total = 12000; const t12 = tit(b12.st, C12); const sN = chega({ dp: { pix: [] }, lancFin: [] }, { valor: 2000, rep: "R2" }); b12.st.pag["dp_" + sN.dp.pix[0].id] = sN.dp.pix[0]; b12.st.pag["lf_" + sN.lancFin[0].id] = sN.lancFin[0]; await roda(b12);
  t("G12 obrigação reduzida abaixo do reservado: saldo negativo aparece e o título fecha para o automático (sem excesso silencioso)", t12.disponivel === -3000 && b12.st.pag["dp_" + sN.dp.pix[0].id].divisoes.every((d) => d.janela !== C12), t12); }

console.log("\nH · Divisão e pagamentos");
{ const pf = pfBase(), C1 = titulo(pf, 1, "2026-12-15", 20000); reservado(pf, C1, 16000);
  const s = chega(base({ "Letícia Moroz": cfgRep(null, PREST1) }, { pf }), { valor: 6000 }), a = plano(s);
  t("H01 divisão em dois Pix: R$ 3.000,00 no prestador (preserva R$ 1.000,00) e R$ 3.000,00 no Itaú Marco PJ", a.ok && a.divisoes.length === 2 && a.divisoes[0].destinoId === "DP1" && a.divisoes[0].valor === 3000 && a.divisoes[1].destinoId === "DI" && a.divisoes[1].valor === 3000, a.divisoes);
  const r = rodada(s), p = ult(r.s), linha = r.s.lancFin[0].linhas[0];
  t("H02 a soma das parcelas é exatamente o valor pedido", p.status === "direcionado" && Math.abs(p.divisoes.reduce((x, d) => x + d.valor, 0) - 6000) < 0.001 && p.valor === 6000);
  t("H09 vínculos preservados: mesmo acerto, mesmo pedido, linha do acerto com as duas contas e o mesmo valor", p.kitId === ult(s).kitId && p.pid === ult(s).pid && linha.pid === p.pid && linha.valor === 6000 && (linha.partes || []).length === 1 && /Pontual Teste/.test(linha.partes[0].descricao) && /Itaú Marco PJ/.test(linha.partes[0].descricao) && linha.partes[0].valor === 6000 && r.s.lancFin.length === 1 && r.dif.outros.filter((k) => k !== "pf").length === 0, linha.partes);
  const pf2 = pfBase(); titulo(pf2, 2, "2026-12-18", 30000); const C1b = titulo(pf2, 1, "2026-12-15", 20000); reservado(pf2, C1b, 16000);
  const a2 = plano(chega(base({ "Letícia Moroz": cfgRep(null, PREST1) }, { pf: pf2 }), { valor: 6000 }));
  t("H01b a sobra da divisão vai para outro prestador elegível quando existe", a2.ok && a2.divisoes.length === 2 && a2.divisoes[1].destinoId === "DP2" && a2.reservas.length === 2, a2.divisoes);
  // H03: terceira conta no mesmo acerto
  let s3 = chega(base({ "Letícia Moroz": cfgRep(CONTA46, PREST1) }, { pf }), { valor: 6000, kitId: "KH3" }); s3 = rodada(s3).s; s3 = chega(s3, { valor: 400, kitId: "KH3" }); const a3 = plano(s3);
  t("H03 terceira conta distinta no mesmo acerto fica com o Financeiro (política provisória)", ult(rodada(s3).s).status === "fila" && !a3.ok && a3.limiteContas === true, a3.motivo);
  const s3c = Object.assign({}, s3, { dp: Object.assign({}, s3.dp, { pix: s3.dp.pix.map((x) => (x.status === "fila" ? Object.assign({}, x, { recebidoEm: AGORA - 20 * MIN }) : x)) }) }), a3c = plano(s3c);
  t("H03b na contingência o acerto com duas contas não ganha a terceira (prestador e Itaú Marco PJ não são contas dos quatro CNPJs: falha sinalizada)", !a3c.ok && a3c.falha === true, a3c);
  const doisPix = plano(chega(base({ "Letícia Moroz": cfgRep(CONTA46, CNPJ59) }), { valor: 2600, partes: [{ id: "a", forma: "pix", valor: 600 }, { id: "b", forma: "pix", valor: 2000 }] }));
  t("A · cada Pix do pedido é avaliado na sua faixa (R$ 600,00 na faixa 1 e R$ 2.000,00 na faixa 2)", doisPix.ok && doisPix.divisoes.length === 2 && doisPix.divisoes[0].conta === "Sicredi 46" && doisPix.divisoes[1].destinoId === "D59", doisPix.divisoes);
  const peq = plano(chega(base({ "Letícia Moroz": cfgRep(PREST1, PREST1) }, { pf: (() => { const q = pfBase(); titulo(q, 1, "2026-12-15", 20000); return q; })() }), { valor: 150 }));
  t("faixa 1 configurada com prestador (regra antiga): não vai para prestador nem reserva; fica para corrigir (07/12/2026)", !peq.ok && /corrigir a configuração/.test(peq.motivo), peq.motivo);
  const forn = plano(chega(base({ "Letícia Moroz": cfgRep(null, { destino: { tipo: "fornecedor", destinoId: "DF1" } }) }), { valor: 1500 }));
  t("fornecedor: categoria preservada, sem elegibilidade automática inventada", !forn.ok && /Fornecedor/.test(forn.motivo)); }

console.log("\nNível 0 · segurança, idempotência e porta única");
{ const reps = { "Letícia Moroz": cfgRep(AUTO, AUTO) };
  let s = chega(base(reps), { valor: 500 }); const p = ult(s);
  const com = (m) => Object.assign({}, s, { dp: Object.assign({}, s.dp, { pix: [Object.assign({}, p, m)] }) });
  t("pedido com comprovante, com recebimento, sem acerto ou sem valor nunca é direcionado sozinho", !plano(com({ comprovante: { nome: "c.pdf" } })).ok && !plano(com({ recebimentos: [{ id: 1, valor: 500 }] })).ok && !plano(com({ kitId: "" })).ok && !plano(com({ valor: 0 })).ok && !plano(com({ status: "direcionado" })).ok && !plano(com({ forma: "maquininha" })).ok);
  const tela = Object.assign({}, s, { ca2Servidor: false });
  t("motor 2.0 ligado: a tela não direciona Pix sozinha (só o servidor)", !CA.planoPixRep(tela, p.id, HOJE, AGORA).ok && reducer(tela, { type: "DP", op: "auto_pendentes", por: "Teste" }).dp.pix[0].status === "fila");
  const v1 = Object.assign({}, s, { dp: Object.assign({}, s.dp, { ca2: Object.assign({}, s.dp.ca2, { ativa: false }) }) });
  t("motor 2.0 desligado: vale o motor anterior, sem mudança (mecanismo reversível)", CA.planoPixRep(v1, p.id, HOJE, AGORA).v === undefined && (await SRV.rodarContasAutomaticas({ io: banco(v1).io, agora: AGORA })).rodou === false);
  const b = banco(chega(chega(base(reps), { valor: 500 }), { valor: 800 })), r1 = await roda(b), copia = JSON.stringify(b.st.pag), r2 = await roda(b), r3 = await roda(b, { agora: AGORA + 60 * MIN });
  const dirs = Object.keys(b.st.pag).filter((k) => k.startsWith("dp_")), lfs = Object.keys(b.st.pag).filter((k) => k.startsWith("lf_"));
  t("idempotência: rodar três vezes não cria pagamento, venda, acerto nem conta em dobro", r1.direcionados === 2 && r2.rodou === false && r3.rodou === false && JSON.stringify(b.st.pag) === copia && dirs.length === 2 && lfs.length === 2 && dirs.every((k) => b.st.pag[k].divisoes.length === 1 && b.st.pag[k].ca2.v === CA.VERSAO_CA2));
  const seco = await roda(banco(chega(base(reps), { valor: 500 })), { seco: true });
  t("simulação (seco) mostra o que faria e não grava nada", seco.rodou && seco.seco && seco.itensLista.length === 1 && Object.keys(seco.chaves).length === 0);
  const pd = b.st.pag[dirs[0]].autoDirecionamento;
  t("I07 origem, motivo, saldo usado e versão da regra ficam no pedido", pd.tipo === "cnpj" && CA.ROTULO_ORIGEM[pd.tipo] === "Automático — CNPJ" && /menor saldo informado/.test(pd.motivo) && pd.saldo === -60000 && pd.v === CA.VERSAO_CA2 && Array.isArray(pd.contasConsideradas), pd); }

console.log("\nI · Configuração gravada e relatório");
{ let dp = { pix: [] }; const d = (a) => { dp = dpReduz({ dp }, Object.assign({ por: "Teste" }, a)).patch.dp || dp; };
  d({ op: "ca2_faixa", rep: "Ana", faixa: "f1", patch: { destino: { tipo: "conta", destinoId: "D46", conta: "Sicredi 46" }, hora: "24h", ativa: true } }); d({ op: "ca2_faixa", rep: "Ana", faixa: "f2", patch: { destino: { tipo: "cnpj", cnpj: "59" }, hora: "horario" } });
  t("I03 ativações independentes: ligar a faixa 1 não liga a faixa 2", dp.ca2.reps.Ana.f1.ativa === true && !dp.ca2.reps.Ana.f2.ativa && dp.ca2.reps.Ana.f2.hora === "horario");
  d({ op: "ca2_faixa", rep: "Ana", faixa: "f2", patch: { ativa: true } }); d({ op: "ca2_faixa", rep: "Ana", faixa: "f1", patch: { ativa: false } });
  t("I03b desligar a faixa 1 não mexe na faixa 2", dp.ca2.reps.Ana.f1.ativa === false && dp.ca2.reps.Ana.f2.ativa === true && dp.ca2.reps.Ana.f1.destino.conta === "Sicredi 46");
  const ruim = dpReduz({ dp }, { op: "ca2_vig", modo: "noturno", ini: 5, fim: 5 }); d({ op: "ca2_vig", modo: "noturno", ini: AGORA, fim: AGORA + 60 * MIN }); const vigOk = CA.vigenciaAtiva(dp.ca2.vig, AGORA + MIN); d({ op: "ca2_vig", modo: "desativar" });
  t("vigência exige início e término; desativar encerra na hora", !ruim.patch.dp && vigOk && !CA.vigenciaAtiva(dp.ca2.vig, AGORA + MIN));
  d({ op: "ca2_ativa", valor: true }); d({ op: "ca2_titulo", tituloId: "1|2026-12-15", bloqueado: true });
  const sync = await jiti.import("@/apps/montagem/lib/sync-modulos"); const fonte = (await import("node:fs")).readFileSync(path.join(raiz, "src/apps/montagem/lib/sync-modulos.js"), "utf8");
  t("I04 a configuração 2.0 (chave ca2) entra na gravação do módulo de configuração do Direcionar", /CHAVES_DPC = \[[^\]]*"ca2"\]/.test(fonte) && dp.ca2.ativa === true && !!dp.ca2.titulosBloq["1|2026-12-15"] && dp.ca2.hist.length >= 6 && !!sync);
  // relatório: um manual, um automático dividido, um de 10 minutos
  const pf = pfBase(), C1 = titulo(pf, 1, "2026-12-15", 20000); reservado(pf, C1, 16000);
  let s = chega(chega(base({ "Letícia Moroz": cfgRep(null, PREST1) }, { pf }), { valor: 6000 }), { valor: 700, rep: "Sem Config", ha: 12 }); s = rodada(s).s;
  s = chega(s, { valor: 900, rep: "Manual da Silva", ha: 3 }); s = reducer(reducer(s, { type: "DP", op: "divisao", id: ult(s).id, divisoes: [{ destinoId: "D34", valor: 900, conta: "Sicredi 34", via: "pix" }] }), { type: "DP", op: "confirma", id: ult(s).id, por: "Funcionária" });
  s = chega(s, { valor: 250, rep: "Na Fila", ha: 2 });
  const rel = CA.ca2Relatorio(s, { agora: AGORA });
  t("I06 totais sem duplicidade: pedido dividido conta pelas parcelas (6.000 + 700 + 900 = 7.600)", rel.total === 7600 && rel.linhas.length === 4 && rel.manual === 900 && rel.automatico === 6700 && rel.dezMin === 700 && rel.solicitacoes === 4 && rel.direcionados === 3 && rel.aguardando === 7600 && rel.confirmado === 0, rel);
  const g = CA.ca2Agrupar(rel.linhas, "origem"), soma = g.reduce((x, y) => x + y.valor, 0);
  t("I06b agrupamento por tipo de direcionamento fecha com o total", Math.abs(soma - rel.total) < 0.001 && g.some((x) => x.grupo === "Manual") && g.some((x) => x.grupo === "Automático — prestador") && g.some((x) => x.grupo === "Automático — 10 minutos"), g);
  { const s2 = clone(s), pm = s2.dp.pix.find((x) => x.repOrigem === "Manual da Silva"), lf = s2.lancFin.find((l) => l.pedidoRep === pm.kitId); lf.linhas.forEach((q) => { if (q.pid === pm.pid) q.partes.forEach((z) => { z.ok = true; }); });
    const rel2 = CA.ca2Relatorio(s2, { agora: AGORA });
    t("I06c confirmação do Financeiro no acerto conta como pagamento confirmado (sem mexer no total)", rel2.confirmado === 900 && rel2.aguardando === 6700 && rel2.total === 7600 && rel2.linhas.find((l) => l.rep === "Manual da Silva").estado === "Confirmado", [rel2.confirmado, rel2.aguardando]); }
  t("I05/I07 cada linha traz origem, regra, motivo, estado e tempo de atendimento", rel.linhas.every((l) => l.origem && l.estado === "Aguardando pagamento" && l.rep && l.acerto && l.destino !== "—") && rel.linhas.filter((l) => l.tipo === "10min")[0].min >= 10); }

console.log("\nJ · Destino escolhido ou ativado precisa ser elegível agora (07/12/2026)");
{ const V = (s, dt) => CA.ca2DestinoValido(s, dt, HOJE), comTit = (fn) => { const pf = pfBase(); fn(pf); return pf; };
  const pago = (pf, chave, valor) => { reservado(pf, chave, valor); pf.lancamentos[pf.lancamentos.length - 1].aguardaComp = false; pf.lancamentos[pf.lancamentos.length - 1].origemPix = ""; };
  t("J01 fornecedor não é destino automático", /sem regra automática/.test(V(base({}), { tipo: "fornecedor", destinoId: "DF1" })));
  t("J02 prestador quitado não entra", /sem título elegível/.test(V(base({}, { pf: comTit((p) => { pago(p, titulo(p, 1, "2026-12-15", 35000), 35000); }) }), PREST1.destino)));
  t("J03 prestador com saldo disponível até R$ 1.000,00 não entra", /sem título elegível/.test(V(base({}, { pf: comTit((p) => { reservado(p, titulo(p, 1, "2026-12-15", 35000), 34500); }) }), PREST1.destino)));
  t("J04 prestador com título bloqueado não entra", /sem título elegível/.test(V(base({}, { pf: comTit((p) => { titulo(p, 1, "2026-12-15", 35000); }), ca2: { titulosBloq: { "1|2026-12-15": { por: "Teste" } } } }), PREST1.destino)));
  t("J05 prestador com dívida até R$ 5.000,00 não entra como novo destino", /sem título elegível/.test(V(base({}, { pf: comTit((p) => { titulo(p, 1, "2026-12-15", 4000); }) }), PREST1.destino)));
  const pfOk = comTit((p) => { titulo(p, 1, "2026-12-15", 35000); }), sOk = base({}, { pf: pfOk }), tOk = CA.titulosPrestadores(sOk, HOJE).filter((x) => x.destinoId === "DP1" && !CA.motivoTitulo(x, x.disponivel, true));
  t("J06 prestador com obrigação elegível entra, com o valor disponível", V(sOk, PREST1.destino) === "" && tOk.length === 1 && tOk[0].disponivel === 35000, tOk);
  const pfPerde = clone(pfOk); reservado(pfPerde, "1|2026-12-15", 34200); const sPerde = base({ "Letícia Moroz": cfgRep(null, PREST1) }, { pf: pfPerde }), aP = plano(chega(sPerde, { valor: 5000 }));
  t("J07 obrigação que perde a elegibilidade depois de configurada: novo Pix não vai para ela (fallback aprovado)", /sem título elegível/.test(V(sPerde, PREST1.destino)) && aP.ok && !aP.divisoes.some((x) => x.destinoId === "DP1"), aP.divisoes);
  const sRed = Object.assign({}, sPerde, { usuario: { perfil: "admin" } }), antes = JSON.stringify(sRed.dp.ca2);
  const r1 = reducer(sRed, { type: "DP", op: "ca2_faixa", rep: "Letícia Moroz", faixa: "f2", patch: { ativa: true }, por: "Teste" }), r2 = reducer(sRed, { type: "DP", op: "ca2_faixa", rep: "Letícia Moroz", faixa: "f1", patch: { destino: { tipo: "fornecedor", destinoId: "DF1" } }, por: "Teste" });
  t("J08 o reducer recusa ativar destino que ficou inelegível e gravar fornecedor (lista velha na tela não passa)", JSON.stringify(r1.dp.ca2) === antes && JSON.stringify(r2.dp.ca2) === antes);
  const r3 = reducer(sRed, { type: "DP", op: "ca2_faixa", rep: "Letícia Moroz", faixa: "f1", patch: { destino: { tipo: "auto" } }, por: "Teste" });
  t("J09 destino Automática continua gravando", r3.dp.ca2.reps["Letícia Moroz"].f1.destino.tipo === "auto");
  t("J10 conta bancária elegível entra; conta bloqueada e conta que não é da empresa não entram", V(base({}), CONTA46.destino) === "" && /bloqueada/.test(V((() => { const b = base({}); b.saldosContas.contas.find((c) => c.id === "s46").bloqueada = true; return b; })(), CONTA46.destino)) && /empresa/.test(V(base({}), { tipo: "conta", destinoId: "DI" })));
  t("J11 conta elegível traz o saldo registrado", CA.contasEmpresa(base({}), ["46"], HOJE).some((c) => c.nome === "Sicredi 46" && c.saldo === -20000)); }
console.log("K · Faixa até R$ 1.000,00 só conta da empresa; acima, empresa e prestador elegível (07/12/2026)");
{ const pfK = pfBase(); titulo(pfK, 1, "2026-12-15", 35000); const V = (dt, f) => CA.ca2DestinoValido(base({}, { pf: pfK }), dt, HOJE, f);
  t("K01 faixa 1 aceita Automática, menor saldo do CNPJ e conta da empresa", V({ tipo: "auto" }, "f1") === "" && V(CNPJ59.destino, "f1") === "" && V(CONTA46.destino, "f1") === "");
  t("K02 faixa 1 recusa prestador, seleção automática de prestador e fornecedor", /conta bancária da empresa/.test(V(PREST1.destino, "f1")) && /conta bancária da empresa/.test(V({ tipo: "prestAuto" }, "f1")) && /conta bancária da empresa/.test(V({ tipo: "fornecedor", destinoId: "DF1" }, "f1")));
  t("K03 faixa 2 aceita prestador elegível e conta da empresa", V(PREST1.destino, "f2") === "" && V(CONTA46.destino, "f2") === "" && V({ tipo: "prestAuto" }, "f2") === "");
  const sK = Object.assign(base({}, { pf: pfK }), { usuario: { perfil: "admin" } }), antes = JSON.stringify(sK.dp.ca2);
  const rK = reducer(sK, { type: "DP", op: "ca2_faixa", rep: "Letícia Moroz", faixa: "f1", patch: { destino: PREST1.destino }, por: "Teste" }), rK2 = reducer(sK, { type: "DP", op: "ca2_faixa", rep: "Letícia Moroz", faixa: "f2", patch: { destino: PREST1.destino }, por: "Teste" });
  t("K04 o reducer recusa prestador na faixa 1 e grava na faixa 2", JSON.stringify(rK.dp.ca2) === antes && rK2.dp.ca2.reps["Letícia Moroz"].f2.destino.tipo === "prestador");
  const aK = plano(chega(base({ "Letícia Moroz": cfgRep(PREST1, null) }, { pf: pfK }), { valor: 800 }));
  t("K05 motor no servidor: Pix de R$ 800,00 com faixa 1 antiga em prestador não reserva título", !aK.ok && (aK.reservas || []).length === 0, aK.motivo);
  const aK2 = plano(chega(base({ "Letícia Moroz": cfgRep(AUTO, PREST1) }, { pf: pfK }), { valor: 800 }));
  t("K06 faixa 1 em Automática continua indo para a conta de menor saldo", aK2.ok && aK2.tipo === "cnpj", aK2.divisoes); }
console.log("L · Obrigações de Negociações: fornecedor, escolha expressa e trava do servidor (07/12/2026)");
{ const comForn = (formas) => { const pf = pfBase(); pf.fornecedores.push({ id: 3, nome: "Fornecedor Teste", tipo: "fornecedor", cat: "Fornecedor de peças", ciclo: { periodicidade: "venc", cortes: [31], prazoDias: 0 }, formas }); pf.seq.F = 4; return pf; };
  const comChaveF = (s) => { s.cp.chaves.k3 = { nome: "Fornecedor Teste", chave: "fornecedor@teste.com" }; return s; };
  const pfF = comForn(["boleto", "pix_revendedora"]); titulo(pfF, 3, "2026-12-20", 18000); const sF = comChaveF(base({}, { pf: pfF })), tF = CA.titulosPrestadores(sF, HOJE).filter((x) => x.fornId === 3);
  t("L01 fornecedor de Negociações que aceita Pix revendedora vira obrigação (vínculo pelo destino FORNECEDOR)", tF.length === 1 && tF[0].fornecedor === true && tF[0].destinoId === "DF1" && tF[0].divida === 18000 && !CA.motivoTitulo(tF[0], tF[0].disponivel, true), tF);
  const pfB = comForn(["boleto"]); titulo(pfB, 3, "2026-12-20", 18000);
  t("L02 fornecedor que não aceita Pix revendedora fica fora", !CA.titulosPrestadores(comChaveF(base({}, { pf: pfB })), HOJE).some((x) => x.fornId === 3));
  const pfE = pfBase(); titulo(pfE, 1, "2026-12-05", 30000); const chE = titulo(pfE, 1, "2026-12-20", 3000), sE = base({}, { pf: pfE });
  const EXP = { tipo: "prestador", destinoId: "DP1", titulo: chE }, V = (s, dt, f) => CA.ca2DestinoValido(s, dt, HOJE, f || "f2");
  t("L03 escolha expressa: obrigação de R$ 3.000,00 aceita (saldo acima de R$ 1.000,00); a entrada de R$ 5.000,00 vale só para o motor", V(sE, EXP) === "" && /5\.000,00/.test(CA.motivoTitulo(CA.titulosPrestadores(sE, HOJE).find((x) => x.chave === chE), 3000, true)));
  const aE = plano(chega(base({ "Letícia Moroz": cfgRep(null, { destino: EXP }) }, { pf: pfE }), { valor: 1500 }));
  t("L04 o motor manda o Pix para a obrigação escolhida, não para o título mais antigo do mesmo prestador", aE.ok && aE.divisoes[0].janela === chE && aE.reservas[0].chave === chE, aE.divisoes);
  const pfM = clone(pfE); reservado(pfM, chE, 2200); const sM = base({ "Letícia Moroz": cfgRep(null, { destino: EXP }) }, { pf: pfM }), aM = plano(chega(sM, { valor: 1500 }));
  t("L05 obrigação escolhida com saldo até R$ 1.000,00: recusada na escolha e o motor não reserva nela", /1\.000,00/.test(V(sM, EXP)) && aM.ok && !aM.divisoes.some((x) => x.janela === chE), aM.divisoes);
  const sR = Object.assign({}, sE, { usuario: { perfil: "admin" } }), rR = reducer(sR, { type: "DP", op: "ca2_faixa", rep: "Letícia Moroz", faixa: "f2", patch: { destino: EXP }, por: "Teste" });
  t("L06 o reducer grava o vínculo com a obrigação escolhida", rR.dp.ca2.reps["Letícia Moroz"].f2.destino.titulo === chE);
  const { protegerCa2 } = await jiti.import("@/server/trava-ca2");
  const baseS = { cp: sE.cp, saldosContas: sE.saldosContas, px: sE.px, pf: pfE, ca2r: {} }, velho = { destino: CNPJ59.destino, hora: "24h", ativa: true };
  const gu = { ca2: { ativa: true, reps: { "Letícia Moroz": { f1: velho, f2: velho }, "Bruna Lima": { f1: { destino: { tipo: "fornecedor", destinoId: "DF1" }, ativa: true } } } } };
  const nv = clone(gu); nv.ca2.reps["Letícia Moroz"].f1 = { destino: PREST1.destino, hora: "24h", ativa: true }; nv.ca2.reps["Letícia Moroz"].f2 = { destino: EXP, hora: "24h", ativa: true }; nv.ca2.reps["Nova Rep"] = { f2: { destino: { tipo: "prestador", destinoId: "DP1", titulo: "1|2027-05-01" }, ativa: true } };
  const rc = protegerCa2(gu, nv, baseS, AGORA);
  t("L07 servidor: prestador na faixa 1 volta ao que estava; obrigação válida grava; obrigação inexistente não entra", rc.length === 2 && JSON.stringify(nv.ca2.reps["Letícia Moroz"].f1) === JSON.stringify(velho) && nv.ca2.reps["Letícia Moroz"].f2.destino.titulo === chE && !nv.ca2.reps["Nova Rep"].f2, rc);
  t("L08 servidor: configuração antiga que não mudou fica como está (sinalizada na tela, nunca trocada em silêncio)", nv.ca2.reps["Bruna Lima"].f1.destino.tipo === "fornecedor"); }



console.log("\n" + ok + " passaram, " + falha + " falharam");
process.exit(falha ? 1 : 0);
