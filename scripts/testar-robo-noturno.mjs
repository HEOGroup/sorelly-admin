// Teste do ROBÔ NOTURNO do Direcionar (05/12/2026). Dados INVENTADOS. Roda: node scripts/testar-robo-noturno.mjs
// Confere a peça pura (domain/robo-noturno.js) com o reducer de verdade: janela, barreiras, maquininha única, Link CNPJ 59, saldo do dia, idempotência e o que NÃO pode mudar.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const R = await jiti.import("@/apps/montagem/domain/robo-noturno");
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  OK   " + n); } else { falha++; console.log("  FALHA " + n + (x ? " -> " + x : "")); } };

// 1 hora depois de agora: o pedido recém-criado já "parou" (a barreira de 10 minutos não segura)
const AGORA = Date.now() + 3600e3, DIA = R.diaDoRobo(AGORA, R.roboCfg({}));
const base = () => ({
  dp: { pix: [], regras: [], contasRep: {}, contasRepExtra: {}, auto: { noite: { ligada: true } } }, lancFin: [], acertosConsignado: [],
  cp: { destinos: [{ id: "D34", nome: "CNPJ 34 · Atacadista", tipo: "CNPJ", cnpjId: "34", ativo: true }, { id: "D59", nome: "CNPJ 59 · Serenity", tipo: "CNPJ", cnpjId: "59", ativo: true }], orientacoes: [] },
  lp: { meios: [{ id: "M1", tipo: "MAQUININHA", nome: "Getnet Ana", cnpjId: "34", ativo: true }, { id: "L59", tipo: "LINK", nome: "Link 59", cnpjId: "59", ativo: true }, { id: "L34", tipo: "LINK", nome: "Link 34", cnpjId: "34", ativo: true }],
    vinculos: [{ id: "V1", representante: "Ana Souza", maquininhaId: "M1" }], revendedoras: [], solicitacoes: [] },
  saldosContas: { blocos: [{ id: "59", nome: "CNPJ 59" }], contas: [{ id: "c1", nome: "Itaú 59", bloco: "59", tipo: "CC", limite: 0, bloqueada: false, numerario: "PIS" }, { id: "c2", nome: "Sicredi 59", bloco: "59", tipo: "CC", limite: 0, bloqueada: false, numerario: "PSS" }], saldos: { [DIA]: { c1: -500, c2: -3000 } } } });
// desliga a maquininha única na criação para o pedido ficar na FILA (o robô é quem decide depois)
const semAuto = (s) => reducer(s, { type: "DP", op: "auto_cfg", chave: "maqUnica", valor: false, por: "Teste" });
const ligaAuto = (s) => reducer(s, { type: "DP", op: "auto_cfg", chave: "maqUnica", valor: true, por: "Teste" });
const pedirJa = (s, o) => reducer(s, Object.assign({ type: "REP_PAG", op: "pedir", kitId: "K1", pid: "p1", rev: "Fulana", rep: "Ana Souza", forma: "credito", valor: 500, ctx: { aPagar: 500 } }, o));
// 07/12/2026 (Marcus): cartão pago na maquininha nasce DIRECIONADO, sem fila ("Automático · maquininha já paga", domain/direcionar-pix.js, rep_pedir). A regra da maquininha única do robô continua valendo
// para o cartão que ESTÁ na fila (pedido antigo, ou devolvido à fila). Por isso o cenário monta esse estado à mão: o pedido volta à fila sem as marcas do caminho novo. O Pix continua nascendo na fila.
const pedir = (s, o) => { const x = JSON.parse(JSON.stringify(pedirJa(s, o))), p = x.dp.pix.find((q) => q.pid === ((o && o.pid) || "p1")); if (p && p.semDirecionamento) { p.status = "fila"; delete p.semDirecionamento; delete p.confirmadoPor; delete p.confirmadoEm; } return x; };
const ped = (s, pid) => s.dp.pix.find(x => x.pid === (pid || "p1"));
const roda = (s, o) => R.rodarRobo(s, Object.assign({ agora: AGORA, reducer, por: "Automático (noturno)" }, o));

console.log("1. janela e configuração");
t("padrão: desligado, 20h às 6h, 10 minutos", JSON.stringify(R.roboCfg({})) === JSON.stringify({ ligada: false, inicio: 20, fim: 6, parado: 10 }));
const c = R.roboCfg({ auto: { noite: { ligada: true, inicio: 22, fim: 5 } } });
t("22h às 5h: 23h e 3h dentro; 5h, 12h e 21h fora", [23, 3, 22, 4].every(h => R.horaNaJanela(c, h)) && [5, 12, 21, 0 + 6].every(h => !R.horaNaJanela(c, h)));
t("janela no mesmo dia (8h às 12h)", R.horaNaJanela({ inicio: 8, fim: 12 }, 9) && !R.horaNaJanela({ inicio: 8, fim: 12 }, 12) && !R.horaNaJanela({ inicio: 8, fim: 12 }, 7));
t("valor ruim volta ao padrão", R.roboCfg({ auto: { noite: { inicio: 99, fim: "x", parado: -5 } } }).inicio === 20 && R.roboCfg({ auto: { noite: { inicio: 99, fim: "x", parado: -5 } } }).fim === 6 && R.roboCfg({ auto: { noite: { parado: -5 } } }).parado === 10);
t("dia do robô: 3h da manhã vale o dia que fechou (UTC-3)", R.diaDoRobo(Date.UTC(2026, 11, 6, 6, 0), { fim: 6 }) === "2026-12-05" && R.diaDoRobo(Date.UTC(2026, 11, 6, 2, 0), { fim: 6 }) === "2026-12-05" && R.diaDoRobo(Date.UTC(2026, 11, 6, 10, 0), { fim: 6 }) === "2026-12-06");

console.log("2. maquininha única: cartão na fila sai sozinho");
const nasce = pedirJa(semAuto(base()), {});
t("cartão pago na maquininha nasce direcionado, sem fila (regra de 07/12/2026)", ped(nasce).status === "direcionado" && ped(nasce).semDirecionamento === true && /maquininha já paga/.test(ped(nasce).confirmadoPor));
t("o robô não mexe no cartão que nasceu direcionado", (() => { const rr = roda(ligaAuto(nasce)); return rr.itens.length === 0 && rr.fila.length === 0 && JSON.stringify(rr.s.dp.pix) === JSON.stringify(ligaAuto(nasce).dp.pix); })());
let s = pedir(semAuto(base()), {});
t("antes: cartão na fila", ped(s).status === "fila");
s = ligaAuto(s);
let r = roda(s);
t("robô direcionou 1 pedido pela maquininha única", r.itens.length === 1 && r.itens[0].regra.indexOf("maquininha única") === 0 && r.itens[0].cnpj === "34", JSON.stringify(r.itens));
t("pedido ficou direcionado e marcado como automático", ped(r.s).status === "direcionado" && ped(r.s).confirmadoPor === "Automático" && /maquininha/.test(ped(r.s).autoRegra));
t("o histórico guarda destino e valor", r.itens[0].destino === "CNPJ 34 · Atacadista" && r.itens[0].valorDirecionado === 500);
t("diferenças: só o pedido e o lançamento dele mudaram", r.dif.pix.length === 1 && r.dif.lf.length <= 1, JSON.stringify(r.dif));
const r2 = roda(r.s);
t("rodar de novo não faz nada (idempotente)", r2.itens.length === 0 && r2.fila.length === 0 && JSON.stringify(r2.s.dp.pix) === JSON.stringify(r.s.dp.pix));

console.log("3. barreiras");
let sb = semAuto(base()); sb = pedir(sb, {}); sb = ligaAuto(sb);
const feito = roda(sb).s;
const comRec = JSON.parse(JSON.stringify(feito)); comRec.dp.pix[0].status = "fila"; comRec.dp.pix[0].recebimentos = [{ id: "r1", valor: 100 }];
t("pedido com pagamento recebido: pulado", roda(comRec).pulados.length === 1 && /recebido/.test(roda(comRec).pulados[0].motivo));
const recente = JSON.parse(JSON.stringify(sb)); recente.dp.pix[0].recebidoEm = AGORA - 2 * 60000;
t("pedido mexido há 2 minutos: pulado", roda(recente).pulados.length === 1 && /menos de 10 minutos/.test(roda(recente).pulados[0].motivo) && ped(roda(recente).s).status === "fila");
t("com 'parado' = 0, o mesmo pedido entra", roda(recente, { cfg: { ligada: true, inicio: 20, fim: 6, parado: 0 } }).itens.length === 1);
const alto = JSON.parse(JSON.stringify(sb)); alto.dp.pix[0].valor = 3500;
t("acima de R$ 3.000: pulado (o Financeiro liga)", roda(alto).pulados.length === 1 && /3\.000,00/.test(roda(alto).pulados[0].motivo) && ped(roda(alto).s).status === "fila");
const canc = JSON.parse(JSON.stringify(sb)); canc.dp.pix[0].status = "cancelado";
t("pedido cancelado: ignorado em silêncio", roda(canc).itens.length === 0 && roda(canc).pulados.length === 0 && roda(canc).fila.length === 0);
const simu = JSON.parse(JSON.stringify(sb)); simu.dp.pix[0].revendedora = "Fulana (simulação)";
t("pedido de simulação: ignorado", roda(simu).itens.length === 0 && roda(simu).pulados.length === 0 && ped(roda(simu).s).status === "fila");
const interno = JSON.parse(JSON.stringify(sb)); interno.dp.pix[0].origem = "interno";
t("pedido que não é de representante: ignorado", roda(interno).itens.length === 0 && roda(interno).pulados.length === 0);
const dir = JSON.parse(JSON.stringify(feito));
t("pedido já direcionado nunca é alterado", JSON.stringify(roda(dir).s.dp.pix) === JSON.stringify(dir.dp.pix));
const dup = JSON.parse(JSON.stringify(feito)); const copia = Object.assign({}, dup.dp.pix[0], {id:"rCOPIA", pid:"pCOPIA", status:"fila", divisoes:[], autoRegra:undefined, confirmadoPor:undefined, historico:[]}); dup.dp.pix.push(copia);
t("pedido igual a outro já direcionado do mesmo acerto (até 10 min): possível duplicado, pulado", roda(dup).pulados.some(p => /duplicado/.test(p.motivo)));

console.log("4. exceções ficam na fila com motivo");
let se = pedir(semAuto(base()), { rep: "Dora Sem" }); se = ligaAuto(se);
r = roda(se);
t("representante sem maquininha: continua na fila, com motivo", r.itens.length === 0 && r.fila.length === 1 && /sem maquininha/i.test(r.fila[0].motivo), JSON.stringify(r.fila));
let sd2 = semAuto(base()); sd2 = pedir(sd2, { rep: "Ana Souza" }); sd2.dp.auto = { maqUnica: false, noite: { ligada: true } };
t("regra da maquininha única desligada: não direciona", roda(sd2).itens.length === 0 && roda(sd2).fila.length === 1);

console.log("5. Pix com Link no CNPJ 59");
const com59 = (rep) => { let x = pedir(semAuto(base()), { forma: "pix", rep: rep || "Dora Sem" }); x.lp.solicitacoes = [{ id: "S1", status: "pago", revendedora: "Fulana", acertoId: "K1", meioId: "L59", valor: 300 }]; return ligaAuto(x); };
r = roda(com59());
t("Pix do acerto com link do CNPJ 59 vai para a conta mais negativa", r.itens.length === 1 && r.itens[0].cnpj === "59" && r.itens[0].conta === "Sicredi 59" && r.itens[0].saldo === -3000, JSON.stringify(r.itens[0]));
t("registra regra, conta e saldo considerado", /link-cnpj-59/.test((ped(r.s).autoDirecionamento || {}).regra || "") && ped(r.s).status === "direcionado");
const velho = com59(); velho.saldosContas.saldos = { "2026-11-30": { c1: -500, c2: -3000 } };
r = roda(velho);
t("saldo que não é do dia: o Pix fica na fila e o robô avisa", r.saldoOk === false && r.itens.length === 0 && r.fila.length === 1, JSON.stringify({ ok: r.saldoOk, f: r.fila }));
const semNum = com59(); semNum.saldosContas.contas.forEach((c) => { delete c.numerario; });
t("conta sem numerário da DevMaster não recebe Pix automático (elegibilidade de 17/12/2026): fica na fila", roda(semNum).itens.length === 0 && roda(semNum).fila.length === 1 && /Sem conta elegível do CNPJ 59/.test(roda(semNum).fila[0].motivo), JSON.stringify(roda(semNum).fila));
const semSaldo = com59(); delete semSaldo.saldosContas;
t("sem saldo nenhum: fica na fila", roda(semSaldo).itens.length === 0 && roda(semSaldo).fila.length === 1);
const dois = com59(); dois.lp.solicitacoes.push({ id: "S2", status: "pago", revendedora: "Fulana", acertoId: "K1", meioId: "L34", valor: 200 });
t("links de CNPJs diferentes no mesmo acerto: manual", roda(dois).itens.length === 0 && /diferentes/.test(roda(dois).fila[0].motivo), JSON.stringify(roda(dois).fila));
const so34 = com59(); so34.lp.solicitacoes = [{ id: "S1", status: "pago", revendedora: "Fulana", acertoId: "K1", meioId: "L34", valor: 300 }];
t("link do CNPJ 34 (regra desligada): manual", roda(so34).itens.length === 0 && /ainda não aprovada|Sem conta elegível do CNPJ 34/.test(roda(so34).fila[0].motivo), JSON.stringify(roda(so34).fila));

console.log("6. o robô não mexe no que não é dele");
r = roda(com59());
t("nenhuma chave de primeiro nível mudou além do pedido e do lançamento", r.dif.outros.length === 0, JSON.stringify(r.dif));
t("cartão da maquininha e Pix do 59 na mesma rodada", (() => { let x = pedir(semAuto(base()), {}); x = pedir(x, { pid: "p9", kitId: "K9", rev: "Beltrana", rep: "Dora Sem", forma: "pix" }); x.lp.solicitacoes = [{ id: "S9", status: "pago", revendedora: "Beltrana", acertoId: "K9", meioId: "L59", valor: 100 }]; x = ligaAuto(x); const rr = roda(x); return rr.itens.length === 2 && rr.dif.pix.length === 2; })());

console.log("7. configuração pela tela e pelo servidor");
let sc = reducer(base(), { type: "DP", op: "auto_noite", patch: { ligada: true, inicio: 22, fim: 5 }, por: "Teste" });
t("auto_noite grava ligada, início e fim", JSON.stringify(R.roboCfg(sc.dp)) === JSON.stringify({ ligada: true, inicio: 22, fim: 5, parado: 10 }), JSON.stringify(sc.dp.auto));
sc = reducer(sc, { type: "DP", op: "auto_noite", patch: { inicio: 30, fim: -1 }, por: "Teste" });
t("hora inválida é ignorada", R.roboCfg(sc.dp).inicio === 22 && R.roboCfg(sc.dp).fim === 5);
t("fica no histórico das regras", sc.dp.autoHist.length === 2 && sc.dp.autoHist[0].chave === "noite");
t("desligar mantém as regras (maquininha única continua ligada)", reducer(sc, { type: "DP", op: "auto_noite", patch: { ligada: false }, por: "T" }).dp.auto.maqUnica !== false);
const sv = reducer(base(), { type: "SYNC_MODULO", chave: "dpc", conteudo: { auto: { noite: { ligada: true, inicio: 21, fim: 7 } } } });
t("a configuração que vem do servidor (dpc.auto) chega ao estado", R.roboCfg(sv.dp).ligada === true && R.roboCfg(sv.dp).inicio === 21 && R.roboCfg(sv.dp).fim === 7, JSON.stringify(sv.dp && sv.dp.auto));


console.log("\n" + ok + " ok, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
