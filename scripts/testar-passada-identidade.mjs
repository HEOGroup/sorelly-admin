// IDENTIDADE DA PASSADA DA MAQUININHA (29/12/2026): mover, apagar ou editar linha do acerto não cria outra passada; só destino da Pontual gera passada.
// Só memória, dados inventados: não abre banco, não grava. Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-passada-identidade.mjs
import { sincMaqUnica } from "@/apps/montagem/state/reducer";
import { pfReduz } from "@/apps/montagem/domain/pf";
import { destinoPontual, planoMaqUnica, REV } from "@/apps/montagem/domain/passada-identidade";

let ok = 0, falha = 0; const t = (n, c, x) => { if (c) { ok++; console.log("ok   ", n); } else { falha++; console.log("FALHA", n, x === undefined ? "" : JSON.stringify(x).slice(0, 400)); } };
const C = (x) => JSON.parse(JSON.stringify(x));
const pfVazio = () => ({ fornecedores: [], pedidos: [], acertos: {}, pagamentos: [], lancamentos: [], tokensAcerto: {}, mqPassadas: [], mqFech: {}, mqBaixas: [], mqDist: {}, ptSaldoIni: 0, ptBoleto: {}, ptAberto: {}, mqFornId: 1, seq: { L: 1, F: 1, P: 1, Pg: 1, mqP: 1, mqB: 1 } });
const TS = Date.parse("2026-12-10T15:00:00Z"), DIA = "2026-12-10";
const pix = (v) => ({ tipo: "pagamento", forma: "pix", valor: v, auto: "", partes: [{ descricao: "Conta X", valor: v }], enviada: true });
const din = (v) => ({ tipo: "pagamento", forma: "dinheiro", valor: v, auto: "Dinheiro: já pago", partes: [{ descricao: "DINHEIRO", valor: v, ok: true }], enviada: true });
const car = (v, o) => ({ tipo: "pagamento", forma: "debito", valor: v, auto: "Maquininha única: já pago", bandeira: "Elo", parcelas: 1, partes: [{ descricao: "DÉBITO - GETNET - P", valor: v, ok: true }], enviada: true, ...o });
const ac = (linhas, o) => ({ id: "LFI_INV_1", internoId: "I_INV_1", nome: "Fulana Inventada", enviadoTs: TS, finalizadoTs: 0, linhas, ...o });
const sinc = (s, linhas, o, a) => sincMaqUnica({ ...s, lancFin: [ac(linhas, o)] }, a);
const P = (s) => s.pf.mqPassadas, bruto = (s) => P(s).reduce((x, p) => x + Math.round(p.valor * 100), 0) / 100;
const ini = () => ({ pf: pfVazio(), lancFin: [] });
const MEIOS = [{ id: "MGETNET", tipo: "MAQUININHA", dono: "Pontual", nome: "Getnet", adquirente: "Getnet", ativo: true }, { id: "MCIELO", tipo: "MAQUININHA", dono: "Pontual", nome: "Cielo", adquirente: "Cielo", ativo: true }, { id: "L99", tipo: "LINK", dono: "", nome: "Link 99", ativo: true }, { id: "MQX", tipo: "MAQUININHA", dono: "", nome: "Banco Inventado · Rep", ativo: true }];

console.log("1) reordenar, apagar linha acima, reenvio e três sincronizações");
let s = sinc(ini(), [pix(350.5), din(518.5), car(109)]);
t("nasce 1 passada Getnet na posição 2", P(s).length === 1 && P(s)[0].maq === "Getnet" && P(s)[0].origemPix === "LF:LFI_INV_1#2" && !!P(s)[0].idt, P(s));
const id1 = P(s)[0].id;
s = sinc(s, [car(109), pix(350.5), din(518.5)]);
t("reordenar: continua 1, a origem acompanha a linha", P(s).length === 1 && P(s)[0].id === id1 && P(s)[0].origemPix === "LF:LFI_INV_1#0" && P(s)[0].lf.li === 0 && (P(s)[0].hist || []).length === 1, P(s));
s = sinc(s, [pix(350.5), din(518.5), car(109)]); s = sinc(s, [din(518.5), car(109)]);
t("apagar a linha de cima: continua 1", P(s).length === 1 && P(s)[0].id === id1 && P(s)[0].origemPix === "LF:LFI_INV_1#1", P(s));
s = sinc(s, [car(109)]);
t("apagar outra: continua 1, sem nada retirado", P(s).length === 1 && P(s)[0].origemPix === "LF:LFI_INV_1#0" && !(s.pf.mqRetiradas || []).length, P(s));
const antes3 = JSON.stringify(s.pf); let s3 = sinc(s, [car(109)]); s3 = sinc(s3, [car(109)]); s3 = sinc(s3, [car(109)]);
t("sincronizar 3 vezes não muda nada", JSON.stringify(s3.pf) === antes3);
const sR = sinc(s, [car(109)], { enviadoTs: TS + 5 * 864e5, finalizadoTs: TS + 6 * 864e5 });
t("reenvio (outra data de envio, linhas recriadas): continua 1 e a data não muda", P(sR).length === 1 && P(sR)[0].data === DIA && JSON.stringify(sR.pf) === antes3, P(sR));

console.log("2) editar o valor");
let sE = sinc(s, [car(119)]);
t("valor acompanha a linha, com rastro", P(sE).length === 1 && P(sE)[0].id === id1 && P(sE)[0].valor === 119 && /109,00 → R\$ 119,00/.test(JSON.stringify(P(sE)[0].hist)), P(sE));
sE = sinc(sE, [pix(10), car(125)]);
t("editada e movida ao mesmo tempo: continua 1", P(sE).length === 1 && P(sE)[0].valor === 125 && P(sE)[0].origemPix === "LF:LFI_INV_1#1", P(sE));
const sF = sinc({ ...s, pf: { ...C(s.pf), mqFech: { "2026-12": { bruto: 109, liquido: 100, parcelas: 3 } } } }, [car(119)]);
t("mês fechado: o valor não muda sozinho, fica para revisar", P(sF)[0].valor === 109 && P(sF)[0].revisar === REV.fechado && sF.pf.mqFech["2026-12"].liquido === 100, P(sF));

console.log("3) duas transações iguais e legítimas");
let s2 = sinc(ini(), [car(50), car(50), pix(10)]);
t("duas linhas iguais = duas passadas", P(s2).length === 2 && bruto(s2) === 100, P(s2));
const j2 = JSON.stringify(s2.pf); s2 = sinc(sinc(s2, [car(50), car(50), pix(10)]), [car(50), car(50), pix(10)]);
t("sincronizar de novo: continuam duas", JSON.stringify(s2.pf) === j2);
s2 = sinc(s2, [pix(10), car(50), car(50)]);
t("mover as duas: continuam duas, sem cópia", P(s2).length === 2 && P(s2).map((p) => p.origemPix).sort().join() === "LF:LFI_INV_1#1,LF:LFI_INV_1#2", P(s2));
s2 = sinc(s2, [pix(10), car(50)]);
t("apagar uma das duas: fica 1 e a outra sai com rastro", P(s2).length === 1 && bruto(s2) === 50 && (s2.pf.mqRetiradas || []).length === 1 && s2.pf.mqRetiradas[0].retiradaMotivo === REV.orfa, s2.pf.mqRetiradas);
s2 = sinc(s2, [pix(10)]);
t("apagar a última linha de cartão: nenhuma passada conta crédito", P(s2).length === 0 && s2.pf.mqRetiradas.length === 2);

console.log("4) destino: só maquininha da Pontual");
const ser = { id: "LFR_INV_2", origem: "rep", nome: "Beltrana Inventada", enviadoTs: TS, linhas: [{ pid: "pinv9", tipo: "pagamento", forma: "credito", valor: 2625.2, data: DIA, auto: "Maquininha única: já pago", enviada: true, partes: [{ descricao: "CNPJ 99 · Serenity · Maquininha · Sicredi 99 · Rep", valor: 2625.2, ok: true }] }] };
t("linha da Serenity não vira passada da Pontual", P(sincMaqUnica({ pf: pfVazio(), lancFin: [ser] })).length === 0);
t("com o cadastro de meios: outra maquininha não entra", !destinoPontual("Banco Inventado · Rep", MEIOS).ok && !destinoPontual("Link 99", MEIOS).ok && !destinoPontual("CRÉDITO - OUTRA - P", MEIOS).ok);
t("Getnet e Cielo da Pontual entram com a marca certa", destinoPontual("DÉBITO - GETNET - P", MEIOS).marca === "Getnet" && destinoPontual("Crédito - Cielo - P", MEIOS).marca === "Cielo" && destinoPontual("CRÉDITO - GETNET - P", null).marca === "Getnet");
t("maquininha da Pontual desativada no cadastro não gera passada", !destinoPontual("DÉBITO - GETNET - P", MEIOS.map((m) => (m.id === "MGETNET" ? { ...m, ativo: false } : m))).ok);
const sC = sinc({ ...ini(), lp: { meios: MEIOS } }, [car(80, { partes: [{ descricao: "DÉBITO - CIELO - P", valor: 80, ok: true }] })]);
t("linha Cielo grava Cielo (antes: tudo que não dizia cielo virava Getnet)", P(sC).length === 1 && P(sC)[0].maq === "Cielo", P(sC));
const dirS = pfReduz({ pf: pfVazio() }, { op: "pix_dir", itens: [], mq: [{ origemPix: "PINV#0", rev: "Ciclana Inventada", valor: 30, data: DIA, via: "maquininha", conta: "CNPJ 99 · Serenity · Maquininha" }] });
t("cartão do Direcionar com destino de outra empresa não entra", !(dirS.patch && dirS.patch.pf));
const dirP = pfReduz({ pf: pfVazio() }, { op: "pix_dir", itens: [], mq: [{ origemPix: "PINV#0", rev: "Ciclana Inventada", valor: 30, data: DIA, via: "maquininha", conta: "" }] }).patch.pf;
t("cartão do Direcionar para o fornecedor da maquininha segue entrando (Getnet presumida, marcada)", dirP.mqPassadas.length === 1 && dirP.mqPassadas[0].maq === "Getnet" && dirP.mqPassadas[0].maqPresumida === true);

console.log("5) migração das passadas antigas (origem por posição, sem identidade)");
const leg = (id, pos, v, o) => ({ id, data: DIA, rev: "Fulana Inventada", valor: v, band: "ELO", parc: "DÉBITO", maq: "Getnet", origemPix: "LF:LFI_INV_1#" + pos, lf: { internoId: "I_INV_1", li: pos, k: 0 }, ...o });
const comLeg = (l) => ({ pf: { ...pfVazio(), mqPassadas: l, seq: { ...pfVazio().seq, mqP: 50 } }, lancFin: [] });
let sM = sinc(comLeg([leg(7, 2, 109)]), [car(109)]);
t("uma antiga e uma linha (movida): vínculo preservado, sem criar outra", P(sM).length === 1 && P(sM)[0].id === 7 && P(sM)[0].origemPix === "LF:LFI_INV_1#0" && !P(sM)[0].revisar, P(sM));
sM = sinc(comLeg([leg(7, 2, 109), leg(8, 1, 109), leg(9, 0, 109)]), [car(109)]);
t("caso real (3 cópias, a linha na posição 0): a certa fica, as outras são marcadas, nada é apagado nem criado", P(sM).length === 3 && !P(sM).find((p) => p.id === 9).revisar && P(sM).filter((p) => p.revisar === REV.orfa).map((p) => p.id).join() === "7,8" && bruto(sM) === 327, P(sM));
const jM = JSON.stringify(sM.pf); t("marcar de novo não repete o rastro", JSON.stringify(sinc(sM, [car(109)]).pf) === jM);
sM = sinc(comLeg([leg(7, 4, 109), leg(8, 5, 109)]), [pix(1), car(109)]);
t("ambíguo (2 antigas, 1 linha em outra posição): não cria, não apaga, marca as duas", P(sM).length === 2 && P(sM).every((p) => p.revisar === REV.ambigua), P(sM));
sM = sinc(comLeg([leg(7, 0, 300)]), [pix(300), din(5)]);
t("antiga sem linha de cartão: fica e é marcada (nunca apagada sozinha)", P(sM).length === 1 && P(sM)[0].revisar === REV.orfa);
sM = sincMaqUnica({ ...comLeg([{ ...leg(7, 0, 2625.2), origemPix: "LF:LFR_INV_2#pinv9", lf: { repId: "LFR_INV_2", pid: "pinv9" } }]), lancFin: [ser] });
t("antiga de linha de outra empresa: marcada com o motivo certo", P(sM).length === 1 && P(sM)[0].revisar === REV.outra);
const man = { id: 3, data: DIA, rev: "Fulana Inventada", valor: 109, band: "ELO", parc: "DÉBITO", maq: "Getnet" };
sM = sinc(comLeg([man]), [car(109)]);
t("já lançada à mão (mesmo nome, valor e até 3 dias): não cria a automática", P(sM).length === 1 && P(sM)[0].id === 3);
sM = sinc(sM, [pix(109)]);
t("passada lançada à mão nunca é apagada nem marcada", P(sM).length === 1 && JSON.stringify(P(sM)[0]) === JSON.stringify(man));

console.log("6) tela atrasada, linha pendente, acerto cancelado, concorrência");
const base6 = sinc(ini(), [pix(1), car(70)]);
const atras = sinc(base6, [pix(1)], null, { type: "SYNC_MODULO" });
t("chegada de dados do servidor não retira nem move (só quem mexeu reconcilia)", JSON.stringify(atras.pf) === JSON.stringify(base6.pf));
t("chegada de dados do servidor ainda cria o que falta, uma vez", P(sinc(sinc(ini(), [car(70)], null, { type: "SYNC_MODULO" }), [car(70)], null, { type: "SYNC_MODULO" })).length === 1);
const pend = sinc(base6, [pix(1), car(90, { enviada: false })]);
t("linha em edição (não enviada) espera: nada muda", JSON.stringify(pend.pf) === JSON.stringify(base6.pf));
const canc = sinc({ ...base6, pf: { ...C(base6.pf), mqFech: {} } }, [pix(1), car(70)], { cancelado: true });
t("acerto cancelado: a passada automática sai com rastro", P(canc).length === 0 && canc.pf.mqRetiradas[0].retiradaMotivo === REV.cancelado);
const a1 = sinc(ini(), [car(70)]), a2 = sinc(ini(), [car(70)]);
t("duas sincronizações com o mesmo estado dão o mesmo resultado", JSON.stringify(a1.pf) === JSON.stringify(a2.pf));
const plano = planoMaqUnica({ passadas: [], lancFin: [ac([car(70)])], meios: null, desde: "2026-11-01", dataDe: () => DIA });
const duas = pfReduz({ pf: a1.pf }, { op: "pix_dir", itens: [], mq: plano.criar });
t("a segunda gravação da mesma passada não entra", !(duas.patch && duas.patch.pf));

console.log("7) lançamento à mão (mq_passada_add)");
const add = (pf, o) => pfReduz({ pf }, { op: "mq_passada_add", data: DIA, rev: "Ciclana Inventada", valor: 200, band: "VISA", parc: "2x", maq: "Getnet", ...o });
let r = add(pfVazio(), { aut: "012345" }), pfA = r.patch.pf;
t("primeira com autorização entra", pfA.mqPassadas.length === 1 && pfA.mqPassadas[0].idf[0] === "aut:getnet:" + DIA + ":012345", pfA.mqPassadas);
r = add(pfA, { aut: "012345", valor: 200 }); t("mesma autorização + adquirente + data: recusada", !r.patch.pf && /já está na passada/.test(r.msg) && !r.confirmar, r);
r = add(pfA, { aut: "012345", maq: "Cielo" }); t("mesma autorização em outra adquirente: entra", !!r.patch.pf && r.patch.pf.mqPassadas.length === 2);
r = add(pfA, { aut: "012345", data: "2026-12-11" }); t("mesma autorização em outro dia: entra", !!r.patch.pf && r.patch.pf.mqPassadas.length === 2);
r = add(pfA, { aut: "999888" }); t("duas legítimas de mesmo nome, valor e data com autorizações diferentes: entram as duas, com aviso", !!r.patch.pf && r.patch.pf.mqPassadas.length === 2 && /Parecida/.test(r.patch.pf.mqPassadas[1].aviso || "") && /atenção/.test(r.msg), r.msg);
r = add(pfA, {}); t("sem identidade forte: não bloqueia, só avisa", !!r.patch.pf && r.patch.pf.mqPassadas.length === 2 && !!r.patch.pf.mqPassadas[1].aviso);
r = add(pfVazio(), { arqNome: "ar_0123456789abcdef.jpg" }); const pfB = r.patch.pf;
r = add(pfB, { arqNome: "ar_0123456789abcdef.jpg", valor: 90 }); t("mesmo comprovante: pede confirmação", !r.patch.pf && r.confirmar === true, r);
r = add(pfB, { arqNome: "ar_0123456789abcdef.jpg", valor: 90, forcar: true }); t("mesmo comprovante confirmado (dois cupons no mesmo arquivo): entra", !!r.patch.pf && r.patch.pf.mqPassadas.length === 2);
r = pfReduz({ pf: pfA }, { op: "mq_passada_set", id: pfA.mqPassadas[0].id, patch: { valor: 210 } }); t("editar passada continua funcionando", r.patch.pf.mqPassadas[0].valor === 210 && r.patch.pf.mqPassadas.length === 1);

// acerto que esta ação NÃO mexeu: a passada sem linha não sai da lista, fica para revisão (tela atrasada não apaga passada verdadeira)
const acV = ac([pix(1)]), sV = { ...base6, lancFin: [acV] };
const naoMexeu = sincMaqUnica(sV, { type: "FIN_LINHA" }, [acV]), mexeu = sincMaqUnica(sV, { type: "FIN_LINHA" }, []);
t("acerto não mexido: passada sem linha fica na lista, marcada para revisão", P(naoMexeu).length === 1 && P(naoMexeu)[0].revisar === REV.orfa && !(naoMexeu.pf.mqRetiradas || []).length && bruto(naoMexeu) === 70);
t("acerto mexido: a mesma passada sai da lista e fica guardada nas retiradas", P(mexeu).length === 0 && (mexeu.pf.mqRetiradas || []).length === 1);

console.log("\nresumo: " + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
