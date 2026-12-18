// Teste do DIRECIONAMENTO AUTOMÁTICO NA HORA DO PEDIDO (direção, 06/12/2026). Dados INVENTADOS, sem banco. Roda: node --import ./scripts/lib/alias-src.mjs scripts/testar-direcionamento-automatico.mjs
// Faz o que o servidor faz (src/server/robo-noturno.js, direcionarAoPedir): o pedido chega como a conta da representante grava (fila, sem conta), a rodada usa o reducer de verdade
// e a conta volta na linha do acerto (o que a rota /api/representante/pix-conta lê). Confere os 13 cenários da homologação e as travas.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const R = await jiti.import("@/apps/montagem/domain/robo-noturno");
const C = await jiti.import("@/apps/montagem/domain/direcionamento-cnpj");
const { dpAutoCfg } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const { contasPixDaLinha } = await jiti.import("@/server/rep-pix-conta");
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  OK   " + n); } else { falha++; console.log("  FALHA " + n + (x ? " -> " + x : "")); } };

const AGORA = Date.now(), CFG = Object.assign({}, R.roboCfg({}), { parado: 0 }), DIA = R.diaDoRobo(AGORA, CFG);
const base = (auto) => ({
  dp: { pix: [], regras: [], contasRep: {}, contasRepExtra: {}, auto: Object.assign({ servidor: true }, auto) }, lancFin: [], acertosConsignado: [],
  cp: { destinos: [{ id: "D34", nome: "CNPJ 34 · Sorelly Atacadista", tipo: "CNPJ", cnpjId: "34", ativo: true }, { id: "D46", nome: "CNPJ 46 · Mayz", tipo: "CNPJ", cnpjId: "46", ativo: true }, { id: "D59", nome: "CNPJ 59 · Serenity", tipo: "CNPJ", cnpjId: "59", ativo: true },
    { id: "DI", nome: "Itaú Marco PJ", tipo: "CONTA", ativo: true }, { id: "DP", nome: "Prestador Zé", tipo: "PRESTADOR", ativo: true }], orientacoes: [] },
  lp: { meios: [{ id: "MB", tipo: "MAQUININHA", nome: "Itaú Bruna", cnpjId: "59", ativo: true }, { id: "L59", tipo: "LINK", nome: "Link 59", cnpjId: "59", ativo: true }, { id: "MG", tipo: "MAQUININHA", nome: "Getnet", uso: "Sorelly", cnpjId: "", ativo: true }],
    vinculos: [{ id: "V1", representante: "Bruna Lima", maquininhaId: "MB" }], revendedoras: [], solicitacoes: [] },
  saldosContas: { blocos: [{ id: "59", nome: "CNPJ 59" }, { id: "34", nome: "CNPJ 34" }, { id: "46", nome: "CNPJ 46" }],
    contas: [{ id: "c1", nome: "Itaú 59", bloco: "59", tipo: "CC", numerario: "PXT", limite: 0, bloqueada: false }, { id: "c2", nome: "Sicredi Serenity", bloco: "59", tipo: "CC", numerario: "PXT", limite: 0, bloqueada: false }, { id: "c3", nome: "Safra 34", bloco: "34", tipo: "CC", numerario: "PXT", limite: 0, bloqueada: false },
      { id: "c4", nome: "Sicredi Shopping 46", bloco: "46", tipo: "CC", numerario: "PXT", limite: 0, bloqueada: false }, { id: "c5", nome: "Safra 46", bloco: "46", tipo: "CC", numerario: "PXT", limite: 0, bloqueada: true }],
    saldos: { [DIA]: { c1: -500, c2: -3000, c3: -90000, c4: -100, c5: -100 } } } });
// o pedido chega como src/server/rep-pag.js grava: fila, sem divisão, linha do acerto sem conta e não enviada
const chega = (s, o) => {
  const p = Object.assign({ kitId: "K1", pid: "p1", rep: "Letícia Moroz", rev: "Fulana", forma: "pix", valor: 600 }, o), fd = p.forma === "credito" || p.forma === "debito" ? "maquininha" : p.forma;
  const item = { id: "r" + p.pid, origem: "rep", quem: "Representante " + p.rep, repOrigem: p.rep, revendedora: p.rev, kitId: p.kitId, pid: p.pid, valor: p.valor, aPagar: p.valor, pagos: p.pagos || [], recebidoEm: AGORA - 1000, status: "fila", divisoes: [], forma: fd };
  const linha = { tipo: "pagamento", forma: p.forma, valor: p.valor, isento: false, pid: p.pid, parcelas: 1, enviada: false, partes: [{ descricao: "", valor: p.valor, comprovante: null, ok: false }] };
  const tem = s.lancFin.some((l) => l.id === "LFR_P" + p.kitId);
  const lancFin = tem ? s.lancFin.map((l) => (l.id === "LFR_P" + p.kitId ? Object.assign({}, l, { linhas: l.linhas.concat([linha]) }) : l)) : s.lancFin.concat([{ id: "LFR_P" + p.kitId, origem: "rep", pedidoRep: p.kitId, nome: p.rev, linhas: [linha] }]);
  return Object.assign({}, s, { dp: Object.assign({}, s.dp, { pix: s.dp.pix.concat([item]) }), lancFin });
};
// a rodada do servidor (só roda com a chave "servidor" ligada, como direcionarAoPedir)
const servidor = (s) => (dpAutoCfg(s.dp).servidor ? R.rodarRobo(s, { agora: AGORA, reducer, por: "Automático", cfg: CFG }) : { s, itens: [], fila: [], pulados: [], dif: { pix: [], lf: [], outros: [] } });
const ped = (s, pid) => s.dp.pix.find((x) => x.pid === (pid || "p1"));
const linha = (s, kit, pid) => ((s.lancFin.find((l) => l.id === "LFR_P" + (kit || "K1")) || {}).linhas || []).find((l) => l.pid === (pid || "p1"));
const exclusivo = (s, rep, destinoId, conta, mais) => { const x = JSON.parse(JSON.stringify(s)); x.dp.contasRepExtra[rep] = Object.assign({}, x.dp.contasRepExtra[rep], { temp: Object.assign({ destinoId, conta, duracao: "fixo", ate: "", ateTs: 0 }, mais) }); return x; };
const motivo = (r, pid) => ((r.fila.find((f) => f.pid === pid) || {}).motivo || "");

console.log("0. configuração");
t("servidor nasce desligado; Getnet fixa nasce desligada; maquininha única, Pix associado e Pix exclusivo nascem ligados", (() => { const c = dpAutoCfg({}); return c.servidor === false && c.getnetFixa === false && c.maqUnica && c.linkCnpj && c.pixExclusivo; })());
t("limite geral = R$ 1.500,00", C.LIMITE_PIX_AUTO === 1500);
let z = exclusivo(base({ servidor: false }), "Letícia Moroz", "D46", "Sicredi Shopping 46"); z = chega(z, {});
t("servidor desligado: o pedido fica na fila", servidor(z).itens.length === 0 && ped(servidor(z).s).status === "fila");

console.log("1. Pix exclusivo de R$ 600,00 (Letícia Moroz, sem maquininha e sem link)");
let s = chega(exclusivo(base(), "Letícia Moroz", "D46", "Sicredi Shopping 46"), {}), r = servidor(s);
t("direcionou sozinho para a conta do Pix exclusivo", r.itens.length === 1 && ped(r.s).status === "direcionado" && ped(r.s).divisoes[0].destinoId === "D46" && ped(r.s).divisoes[0].conta === "Sicredi Shopping 46", JSON.stringify(r.fila));
t("regra responsável gravada no pedido", ped(r.s).autoDirecionamento.regra === "pix-exclusivo" && /Pix exclusivo de Letícia Moroz/.test(ped(r.s).autoRegra) && ped(r.s).autoDirecionamento.origem === "exclusivo");
t("não confirma recebimento", !(ped(r.s).recebimentos || []).length && linha(r.s).partes[0].ok === false);
const sem = servidor(chega(base(), {}));
t("sem conta de Pix exclusivo: fila, com motivo", sem.itens.length === 0 && /Sem conta de Pix exclusivo/.test(motivo(sem, "p1")));
const venc = servidor(chega(exclusivo(base(), "Letícia Moroz", "D46", "Sicredi Shopping 46", { duracao: "dia8", ate: "2026-01-02", ateTs: Date.UTC(2026, 0, 2, 11) }), {}));
t("vigência vencida: fila", venc.itens.length === 0 && /venceu/.test(motivo(venc, "p1")));
const terc = servidor(chega(exclusivo(base(), "Letícia Moroz", "DP", ""), {}));
t("conta de terceiro nunca é automática", terc.itens.length === 0 && /terceiro/.test(motivo(terc, "p1")));

console.log("2. Pix complementar de maquininha Serenity (Bruna, CNPJ 59)");
s = chega(chega(base(), { kitId: "K2", pid: "c1", rep: "Bruna Lima", forma: "credito", valor: 1000 }), { kitId: "K2", pid: "p2", rep: "Bruna Lima", valor: 800 }); r = servidor(s);
t("cartão foi para a maquininha dela (CNPJ 59)", ped(r.s, "c1").status === "direcionado" && ped(r.s, "c1").divisoes[0].destinoId === "D59" && /maquininha única/.test(ped(r.s, "c1").autoRegra));
t("Pix de R$ 800,00 foi para a conta mais negativa do CNPJ 59", ped(r.s, "p2").status === "direcionado" && ped(r.s, "p2").divisoes[0].destinoId === "D59" && ped(r.s, "p2").divisoes[0].conta === "Sicredi Serenity", JSON.stringify(r.fila));
t("nunca outro CNPJ só por ser mais negativo (o 34 está em −R$ 90.000,00)", ped(r.s, "p2").autoDirecionamento.cnpj === "59" && ped(r.s, "p2").autoDirecionamento.regra === "maquininha-cnpj-59");
let sf = JSON.parse(JSON.stringify(s)); sf.dp.contasRep["Bruna Lima"] = "D59"; sf.dp.contasRepExtra["Bruna Lima"] = { conta: "Itaú 59", pixAssoc: "fixa" }; r = servidor(sf);
t("regra da representante = Conta fixa (mesmo CNPJ): vai para a conta fixa", ped(r.s, "p2").divisoes[0].conta === "Itaú 59" && ped(r.s, "p2").autoDirecionamento.regra === "conta-fixa-cnpj-59");
sf = JSON.parse(JSON.stringify(s)); sf.dp.contasRep["Bruna Lima"] = "D34"; sf.dp.contasRepExtra["Bruna Lima"] = { conta: "Safra 34", pixAssoc: "fixa" }; r = servidor(sf);
t("conta fixa de OUTRO CNPJ não vale: fica no CNPJ da maquininha", ped(r.s, "p2").divisoes[0].destinoId === "D59" && ped(r.s, "p2").divisoes[0].conta === "Sicredi Serenity");
let sp = JSON.parse(JSON.stringify(s)); sp.saldosContas.saldos[DIA].c2 = -900;
sp.dp.pix.push({ id: "x9", origem: "rep", repOrigem: "Outra", kitId: "K9", pid: "x9", valor: 700, status: "direcionado", forma: "pix", divisoes: [{ destinoId: "D59", valor: 700, conta: "Sicredi Serenity", via: "pix" }], recebidoEm: AGORA - 9e6 }); r = servidor(sp);
t("Pix já direcionado e ainda não recebido entra na conta (−900 + 700 = −200; Itaú −500 ganha)", ped(r.s, "p2").divisoes[0].conta === "Itaú 59", JSON.stringify(ped(r.s, "p2").divisoes));

console.log("3. Pix complementar de link do CNPJ 59");
s = base(); s.lp.solicitacoes = [{ id: "S1", status: "pago", revendedora: "Fulana", acertoId: "K3", meioId: "L59", valor: 500 }]; s = chega(s, { kitId: "K3", pid: "p3", rep: "Letícia Moroz", valor: 700 }); r = servidor(s);
t("Pix foi para a conta mais negativa do CNPJ 59, pela regra do link", ped(r.s, "p3").status === "direcionado" && ped(r.s, "p3").divisoes[0].conta === "Sicredi Serenity" && ped(r.s, "p3").autoDirecionamento.regra === "link-cnpj-59", JSON.stringify(r.fila));
t("com link no acerto, a conta do Pix exclusivo NÃO é usada", (() => { const q = servidor(exclusivo(s, "Letícia Moroz", "D46", "Sicredi Shopping 46")); return ped(q.s, "p3").divisoes[0].destinoId === "D59"; })());

console.log("4 e 5. Getnet da Sorelly (representante sem maquininha própria)");
const getnet = (auto) => chega(chega(base(auto), { kitId: "K4", pid: "c4", rep: "Carla Dias", forma: "debito", valor: 400 }), { kitId: "K4", pid: "p4", rep: "Carla Dias", valor: 300 });
r = servidor(getnet({ getnetFixa: true }));
t("conta fixa ligada: o Pix complementar vai para o Itaú Marco PJ", ped(r.s, "p4").status === "direcionado" && ped(r.s, "p4").divisoes[0].destinoId === "DI" && ped(r.s, "p4").autoDirecionamento.regra === "getnet-fixa", JSON.stringify(r.fila));
t("o cartão sem maquininha continua na fila (o Financeiro decide)", ped(r.s, "c4").status === "fila");
r = servidor(getnet({}));
t("conta fixa desligada: o Pix fica na fila, com motivo", ped(r.s, "p4").status === "fila" && /Getnet/.test(motivo(r, "p4")));
r = servidor(chega(base({ getnetFixa: true }), { kitId: "K5", pid: "p5", rep: "Carla Dias", valor: 300 }));
t("a conta fixa da Getnet NÃO vale para o Pix exclusivo", ped(r.s, "p5").status === "fila" && /Pix exclusivo/.test(motivo(r, "p5")));
let sg = getnet({ getnetFixa: true }); sg = reducer(sg, { type: "DP", op: "auto_getnet", destinoId: "D46", conta: "Sicredi Shopping 46", por: "Teste" }); r = servidor(sg);
t("conta fixa da Getnet escolhida na tela é a usada", ped(r.s, "p4").divisoes[0].destinoId === "D46" && ped(r.s, "p4").divisoes[0].conta === "Sicredi Shopping 46");

console.log("6. maquininha única");
r = servidor(chega(base(), { kitId: "K6", pid: "c6", rep: "Bruna Lima", forma: "credito", valor: 2500 }));
t("cartão sai sozinho para a maquininha (o limite de R$ 1.500,00 é só do Pix)", ped(r.s, "c6").status === "direcionado" && ped(r.s, "c6").divisoes[0].destinoId === "D59");

console.log("7 e 8. limite geral de R$ 1.500,00");
const lim = (v) => servidor(chega(exclusivo(base(), "Letícia Moroz", "D46", "Sicredi Shopping 46"), { valor: v }));
t("R$ 1.500,00: automático", ped(lim(1500).s).status === "direcionado");
r = lim(1500.01);
t("R$ 1.500,01: fila, mesmo com conta fixa ativa", ped(r.s).status === "fila" && /autorização humana/.test(motivo(r, "p1")));
r = servidor(chega(chega(exclusivo(base(), "Letícia Moroz", "D46", "Sicredi Shopping 46"), { valor: 800 }), { pid: "p1b", valor: 800 }));
t("dois Pix de R$ 800,00 no mesmo acerto (R$ 1.600,00): os dois ficam na fila", ped(r.s, "p1").status === "fila" && ped(r.s, "p1b").status === "fila" && /somam/.test(motivo(r, "p1")));
s = chega(chega(base(), { kitId: "K2", pid: "c1", rep: "Bruna Lima", forma: "credito", valor: 1000 }), { kitId: "K2", pid: "p2", rep: "Bruna Lima", valor: 1500.01 }); r = servidor(s);
t("limite vale também no Pix associado à maquininha", ped(r.s, "p2").status === "fila" && ped(r.s, "c1").status === "direcionado");

console.log("9. regra desligada");
const exc = () => chega(exclusivo(base(), "Letícia Moroz", "D46", "Sicredi Shopping 46"), {});
r = servidor(reducer(exc(), { type: "DP", op: "auto_cfg", chave: "pixExclusivo", valor: false, por: "Teste" }));
t("Pix exclusivo desligado: fila", ped(r.s).status === "fila" && /desligada/.test(motivo(r, "p1")));
let sd = reducer(exc(), { type: "DP", op: "rep_auto", rep: "Letícia Moroz", ligada: false, por: "Teste" }); r = servidor(sd);
t("representante desligada: fila; a conta do Pix exclusivo continua guardada", ped(r.s).status === "fila" && sd.dp.contasRepExtra["Letícia Moroz"].temp.destinoId === "D46" && /desligadas para/.test(motivo(r, "p1")));
r = servidor(reducer(sd, { type: "DP", op: "rep_auto", rep: "Letícia Moroz", ligada: true, por: "Teste" }));
t("religou: direciona", ped(r.s).status === "direcionado");
sd = reducer(chega(base(), { kitId: "K6", pid: "c6", rep: "Bruna Lima", forma: "credito", valor: 500 }), { type: "DP", op: "rep_auto", rep: "Bruna Lima", ligada: false, por: "Teste" });
t("representante desligada: nem a maquininha única roda", ped(servidor(sd).s, "c6").status === "fila");
s = chega(chega(base({ linkCnpj: false }), { kitId: "K2", pid: "c1", rep: "Bruna Lima", forma: "credito", valor: 1000 }), { kitId: "K2", pid: "p2", rep: "Bruna Lima", valor: 800 }); r = servidor(s);
t("Pix associado desligado: o Pix fica na fila e o cartão segue", ped(r.s, "p2").status === "fila" && ped(r.s, "c1").status === "direcionado");
t("op de regra desconhecida é recusada", reducer(base(), { type: "DP", op: "auto_cfg", chave: "qualquer", valor: true, por: "Teste" }).dp.auto.qualquer === undefined);

console.log("10. saldo não atualizado ou conta inelegível");
const bruna = () => chega(chega(base(), { kitId: "K2", pid: "c1", rep: "Bruna Lima", forma: "credito", valor: 1000 }), { kitId: "K2", pid: "p2", rep: "Bruna Lima", valor: 800 });
let sv = bruna(); sv.saldosContas.saldos = { "2020-01-01": sv.saldosContas.saldos[DIA] }; r = servidor(sv);
t("saldo que não é de hoje: o Pix fica na fila", ped(r.s, "p2").status === "fila" && r.saldoOk === false);
sv = bruna(); sv.saldosContas.saldos[DIA] = { c1: 10, c2: 20, c3: -5 }; r = servidor(sv);
t("nenhuma conta negativa no CNPJ: fila", ped(r.s, "p2").status === "fila" && /negativa/.test(motivo(r, "p2")));
sv = bruna(); sv.saldosContas.contas[1].bloqueada = true; r = servidor(sv);
t("conta bloqueada não entra: vai para a outra conta do mesmo CNPJ", ped(r.s, "p2").divisoes[0].conta === "Itaú 59");
r = servidor(chega(exclusivo(base(), "Letícia Moroz", "D46", "Safra 46"), {}));
t("conta de Pix exclusivo bloqueada: fila", ped(r.s).status === "fila" && /bloqueada ou inelegível/.test(motivo(r, "p1")));
sv = bruna(); sv.lp.meios.push({ id: "MB2", tipo: "MAQUININHA", nome: "Sicredi Bruna", cnpjId: "34", ativo: true }); sv.lp.vinculos.push({ id: "V2", representante: "Bruna Lima", maquininhaId: "MB2" }); r = servidor(sv);
t("duas maquininhas ativas (CNPJ em dúvida): tudo na fila", ped(r.s, "p2").status === "fila" && ped(r.s, "c1").status === "fila");

console.log("11. retorno da conta para o admin das representantes");
r = servidor(exc());
const ln = linha(r.s);
t("linha do acerto: conta definida e enviada", ln.enviada === true && ln.partes[0].descricao === "CNPJ 46 · Mayz · Sicredi Shopping 46", JSON.stringify(ln));
const pc = contasPixDaLinha(ln, { saldosContas: r.s.saldosContas, px: {}, cp: r.s.cp, ff: {}, pf: {} });
t("a rota da chave Pix deixa de responder \"aguardando\" e devolve a conta", pc.aguardando === false && pc.contas.length === 1 && pc.contas[0].rotulo === "CNPJ 46 · Mayz · Sicredi Shopping 46" && pc.contas[0].valor === 600);
t("antes do direcionamento a rota respondia \"aguardando\"", contasPixDaLinha(linha(exc()), {}).aguardando === true);
t("só mudaram o pedido e a linha do acerto dele", r.dif.outros.length === 0 && r.dif.pix.join() === "rp1" && r.dif.lf.join() === "LFR_PK1");

console.log("12 e 13. persistência e reenvio");
const salvo = JSON.parse(JSON.stringify(r.s)), r2 = servidor(salvo);
t("depois de gravar e ler de novo: continua direcionado, com a mesma conta e a mesma regra", ped(salvo).status === "direcionado" && ped(salvo).autoDirecionamento.regra === "pix-exclusivo" && linha(salvo).partes[0].descricao === ln.partes[0].descricao);
t("rodar de novo não direciona nada nem muda nada", r2.itens.length === 0 && r2.dif.pix.length === 0 && r2.dif.lf.length === 0);
t("um pedido só por pagamento (sem duplicar)", salvo.dp.pix.filter((x) => x.pid === "p1").length === 1 && linha(salvo).partes.length === 1);
const mexe = reducer(salvo, { type: "DP", op: "auto_pendentes", por: "Teste" });
t("\"Aplicar regras\" não mexe em Pix já direcionado", JSON.stringify(ped(mexe)) === JSON.stringify(ped(salvo)));

console.log("\n" + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
