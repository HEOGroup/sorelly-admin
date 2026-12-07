// TESTE DA AUDITORIA PERMANENTE DOS ACERTOS (domain/auditoria-acertos.js; diretoria, 05/12/2026).
// Os casos repetem, com nomes inventados, o que a auditoria achou nos dados reais em 05/12/2026 (acerto repetido, Pix da diferença de brinde à parte,
// diferença não cobrada, pagamento a mais, registro de teste, comissão sem OK do financeiro). Só memória: sem navegador, sem banco e sem registro real.
// Uso: node scripts/testar-auditoria-acertos.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const A = await jiti.import("@/apps/montagem/domain/auditoria-acertos");
const { comisEfetiva, faltaDe, devidoDe } = await jiti.import("@/apps/montagem/domain/comissoes");

let ok = 0, erro = 0; const falhas = [];
const confere = (nome, obtido, esperado) => { const igual = typeof esperado === "number" ? Math.abs(obtido - esperado) < 0.005 : obtido === esperado; if (igual) ok++; else { erro++; falhas.push(nome + ": obtido " + obtido + ", esperado " + esperado); } };
const titulo = (t) => console.log(t);

// acerto como o sistema grava (campos da conta). devido = valorDevido + excedenteBrinde + multas.
const interno = (id, interno, rev, data, x) => Object.assign({ id, internoId: interno, origem: "interno", tipo: "acerto", rev, rep: "Atendimento interno", por: "Atendente", data, hora: "10:00", vendaBruta: 1000, valorAcerto: 650, valorDevido: 650, excedenteBrinde: 0, multas: 0, pendente: 0, contaUnica: true, cobrancasAParte: 0, abatidoDivida: 0, pagamentos: [{ forma: "pix", valor: 650 }], brindesLancados: [], memoria: { brindeNormal: 118, brindeSelect: 122 } }, x);
const rep = (id, kit, repNome, rev, data, x) => Object.assign(interno(id, null, rev, data, x), { internoId: undefined, kitId: kit, origem: "app", rep: repNome }, x);

titulo("1. Acerto repetido do mesmo atendimento");
const m1 = interno("AC10", "IRV1", "Marta Souza", "2026-11-30", { excedenteBrinde: 22, pagamentos: [{ forma: "pix", valor: 650 }] });
const m2 = interno("AC11", "IRV1", "Marta Souza", "2026-11-30", { hora: "10:03", excedenteBrinde: 61, multas: 2.2, abatidoDivida: 22, pagamentos: [{ forma: "pix", valor: 650 }] });
const s1 = interno("AC12", "IRV2", "Sara Lima", "2026-11-30"), s2 = interno("AC13", "IRV2", "Sara Lima", "2026-11-30", { hora: "10:01" }), s3 = interno("AC14", "IRV2", "Sara Lima", "2026-11-30", { hora: "10:02" });
let rp = A.acertosRepetidos([m1, m2, s1, s2, s3, interno("AC15", "IRV3", "Outra", "2026-11-30")]);
confere("linhas (2 + 3)", rp.length, 5); confere("atendimentos repetidos", rp.filter((x) => x.primeiro).length, 2); confere("registros a mais", rp.filter((x) => !x.primeiro).length, 3);
confere("o primeiro é o mais antigo", rp.find((x) => x.atendimento === "IRV1" && x.primeiro).id, "AC10");
confere("repetido igual ao primeiro (clique repetido)", rp.find((x) => x.id === "AC13").igualAoPrimeiro, true);
confere("repetido DIFERENTE do primeiro (acerto refeito com mais brinde)", rp.find((x) => x.id === "AC11").igualAoPrimeiro, false);
confere("kit da representante repetido", A.acertosRepetidos([rep("R1", "K1", "Bia", "Ana", "2026-12-01"), rep("R2", "K1", "Bia", "Ana", "2026-12-01", { hora: "11:00" })]).length, 2);
confere("acerto reaberto (cancelado) não conta", A.acertosRepetidos([rep("R1", "K1", "Bia", "Ana", "2026-12-01", { cancelado: { reaberto: true } }), rep("R2", "K1", "Bia", "Ana", "2026-12-01")]).length, 0);
confere("mesmo código em duas bases", A.copiasDoMesmoCodigo([rep("R9", "K9", "Bia", "Ana", "2026-12-01"), Object.assign(rep("R9", "K9", "Bia", "Ana", "2026-12-01"), { origem: "interno" })])[0].copias, 2);
confere("mesmo código em duas bases não é 'atendimento repetido'", A.acertosRepetidos([rep("R9", "K9", "Bia", "Ana", "2026-12-01"), rep("R9", "K9", "Bia", "Ana", "2026-12-01")]).length, 0);

titulo("2. Dívidas da Inadimplência: causa de cada uma");
const val = interno("AC20", "IRV20", "Valeria Lara", "2026-11-13", { excedenteBrinde: 58 });            // pagou o acerto; a diferença veio num Pix à parte
const isa = interno("AC21", "IRV21", "Isabela Souza", "2026-11-28", { excedenteBrinde: 12 });           // diferença de R$ 12,00 sem pedido
const bru = interno("AC22", "IRV22", "Bruna Santos", "2026-11-16", { excedenteBrinde: 4 });             // diferença de R$ 4,00 sem pedido
const gio = interno("AC23", "IRV23", "Giovanna Costa", "2026-12-05", { excedenteBrinde: 58 });          // um pedido só, já com a diferença
const fab = interno("AC24", "IRV24", "Fabiana Vaz", "2026-11-28", { excedenteBrinde: 4 });              // pedido com a diferença, ainda no agendamento
const gab = rep("AC25", "K25", "Bia", "Gabrieli Silva", "2026-11-25", { valorDevido: 416.5, multas: 10.45, pagamentos: [{ forma: "pix", valor: 312 }] });   // falta de verdade
const ise = interno("AC26", "IRV26", "Ines Prado", "2026-12-02", { excedenteBrinde: 8, isencaoBrinde: { valor: 8, por: "Financeiro" } });
confere("falta da Valeria = só a diferença", faltaDe(val), 58); confere("isenta não deve nada", faltaDe(ise), 0); confere("devido com isenção", devidoDe(ise), 650);
const pedidos = [{ internoId: "IRV20", status: "direcionado", valor: 58, aPagar: 708 }, { internoId: "IRV23", status: "direcionado", valor: 708, aPagar: 708 }, { internoId: "IRV24", status: "agendamento", valor: 654, aPagar: 654 },
  { internoId: "IRV21", status: "agendamento", valor: 650, aPagar: 650 }, { internoId: "IRV22", status: "direcionado", valor: 200, aPagar: 650 }, { internoId: "IRV1", status: "direcionado", valor: 22, aPagar: 672 }];
const div = (r, valor, sit) => ({ id: "ac_" + r.id, acertoId: r.id, nome: r.rev.toUpperCase(), data: r.data, valor, sit: sit || "Verificar" });
const todos = [m1, m2, val, isa, bru, gio, fab, gab, ise];
const dv = A.dividasDosAcertos(todos, [div(m1, 22), div(m2, 85.2), div(val, 58), div(isa, 12), div(bru, 4), div(gio, 58), div(fab, 4), div(gab, 114.95), div(ise, 8), div(val, 58, "Quitada"), { id: "d2024_5", nome: "ANTIGA", valor: 900, sit: "Verificar" }, div({ id: "SUMIU", rev: "x", data: "2026-12-01" }, 10)], pedidos);
const causa = (id) => dv.find((x) => x.acertoId === id).causa;
confere("dívidas ligadas a acerto e abertas", dv.length, 10);
confere("Pix da diferença direcionado à parte", causa("AC20"), "pix_da_diferenca"); confere("primeiro registro do repetido também tem Pix da diferença", causa("AC10"), "pix_da_diferenca");
confere("nasceu de acerto repetido", causa("AC11"), "repetido");
confere("diferença acima de R$ 10,00 sem cobrança", causa("AC21"), "nao_cobrada"); confere("diferença até R$ 10,00 sem cobrança", causa("AC22"), "isencao_possivel");
confere("pedido direcionado já inclui a diferença", causa("AC23"), "pedido_com_diferenca"); confere("pedido com a diferença aguardando", causa("AC24"), "pedido_aguardando");
confere("falta de verdade não é suspeita", causa("AC25"), "falta_do_acerto"); confere("isenta com dívida aberta", causa("AC26"), "isenta"); confere("acerto que não existe mais", causa("SUMIU"), "sem_acerto");
confere("suspeitas", dv.filter((x) => x.suspeita).length, 7); confere("valor das suspeitas", dv.filter((x) => x.suspeita).reduce((t, x) => t + x.valor, 0), 22 + 85.2 + 58 + 4 + 58 + 4 + 8);
const risco = A.riscoDeCobrancaDupla(dv);
confere("risco de cobrar de novo no próximo acerto (sem o pedido que ainda aguarda)", risco.quantidade, 6); confere("valor do risco", risco.valor, 22 + 85.2 + 58 + 4 + 58 + 8);
confere("pedido cancelado não conta", A.causaDaDivida(val, [{ internoId: "IRV20", status: "cancelado", valor: 58, aPagar: 708 }], {}, 58), "nao_cobrada");

titulo("3. Pagamento a mais: confirmado, aguardando, usado e saldo (sem conceder nada)");
const p1 = rep("AC30", "K30", "Leticia", "Alessandra Ramos", "2026-11-30", { valorDevido: 409.6, valorAcerto: 409.6, pagamentos: [{ forma: "pix", valor: 1015.2 }, { forma: "pix", valor: 409.6 }] });
const p2 = rep("AC31", "K31", "Jessica", "Monica Ferreira", "2026-11-28", { valorDevido: 2400, valorAcerto: 2400, pagamentos: [{ forma: "link", valor: 330 }, { forma: "link", valor: 330 }, { forma: "dinheiro", valor: 253 }, { forma: "pix", valor: 1817 }], fin: { 0: { ts: 1 }, 1: { ts: 1 }, 3: { ts: 1 } }, recebimento: { ok: true } });
const p3 = rep("AC32", "K32", "Jessica", "Monica Ferreira", "2026-12-20", { creditoPagamento: { usado: 100, itens: [{ origemId: "AC31", valor: 100 }] }, pagamentos: [{ forma: "pix", valor: 550 }] });
let am = A.pagamentosAMais([p1, p2, p3, s1, s2, s3]);
confere("dois acertos com pagamento a mais", am.length, 2);
confere("sem confirmação: tudo aguardando", am.find((x) => x.id === "AC30").aguardando, 1015.2); confere("sem confirmação: crédito zero", am.find((x) => x.id === "AC30").confirmado, 0);
confere("confirmado vira crédito", am.find((x) => x.id === "AC31").confirmado, 330); confere("usado", am.find((x) => x.id === "AC31").usado, 100); confere("saldo", am.find((x) => x.id === "AC31").saldo, 230);
confere("formas sem repetir", am.find((x) => x.id === "AC31").formas, "link + dinheiro + pix");
const sobraDup = interno("AC33", "IRV33", "Camila Dup", "2026-11-30", { pagamentos: [{ forma: "pix", valor: 690 }] });
confere("repetido não gera segundo crédito", A.pagamentosAMais([sobraDup, Object.assign({}, sobraDup, { id: "AC34", hora: "10:04" })]).length, 1);

titulo("4. Registros de teste e de antes do lançamento");
const t = A.registrosDeTeste([interno("AC19_3", "IX", "Fulana", "2026-10-19", { teste19: true }), interno("AC40", "IY", "Usuário Teste", "2026-11-16"), rep("uuid-1", "K0", "THALITA", "Piloto", "2026-09-22"), val, { id: "AC41", tipo: "kit_novo_entrega", data: "2026-10-23", rev: "Kit piloto" }, interno("AC42", "IZ", "Maria Testemunha", "2026-11-20")]);
confere("quatro registros", t.length, 4); confere("marcado", t.find((x) => x.id === "AC19_3").motivo, "marcado"); confere("nome com teste", t.find((x) => x.id === "AC40").motivo, "nome"); confere("piloto", t.find((x) => x.id === "uuid-1").motivo, "piloto");
confere("'Testemunha' não é teste", A.motivoTeste(interno("AC42", "IZ", "Maria Testemunha", "2026-11-20")), "");
confere("teste fica fora do pagamento a mais", A.pagamentosAMais([interno("AC43", "IW", "Cris Teste", "2026-11-16", { pagamentos: [{ forma: "pix", valor: 900 }] })]).length, 0);

titulo("5. Brindes e assinatura");
const b1 = rep("AC50", "K50", "Bia", "Sem Direito", "2026-11-27", { memoria: { brindeNormal: 0, brindeSelect: 0 }, brindesLancados: [{ valor: 100 }, { valor: 84 }] });
const b2 = Object.assign({}, b1, { id: "AC51", kitId: "K51", perdaoBrinde: { valor: 184, por: "Diretoria", em: "2026-12-05" } });
const br = A.brindesParaConferir([b1, b2, ise, val]);
confere("brinde sem direito e sem cobrança: R$ 184,00", br.find((x) => x.id === "AC50").semCobrar, 184); confere("perdoado continua na lista, marcado", br.find((x) => x.id === "AC51").perdoado, true);
confere("isenção: direito efetivo = direito + isenção", br.find((x) => x.id === "AC26").direitoEfetivo, 248); confere("isenção: a pagar zero", br.find((x) => x.id === "AC26").aPagar, 0);
confere("diferença cobrada não entra", br.some((x) => x.id === "AC20"), false);
const sm = A.acertosSemMarcaDeAssinatura([val, Object.assign({}, isa, { assinatura: "data:x" }), Object.assign({}, bru, { semAssinatura: { em: "2026-12-05", autorizadoPor: "Fluxo" } })]);
confere("sem assinatura e sem a marca", sm.length, 1); confere("qual", sm[0].id, "AC20");

titulo("6. Comissão das representantes (8% padrão, 10% de quem tem % própria)");
const comis = comisEfetiva({ comis: { pctPadrao: 8, reps: [{ nome: "Dayanne", pct: 10, grupo: "A" }], exigirProm: false } });
const c1 = rep("AC60", "K60", "Bia", "Rev A", "2026-11-12", { valorAcerto: 1000, valorDevido: 1000, pagamentos: [{ forma: "pix", valor: 1000 }], fin: { 0: { ts: "2026-11-13T10:00:00Z", conta: "Sicredi" } }, recebimento: { ok: true, em: "2026-11-13T09:00:00Z" } });
const c2 = rep("AC61", "K61", "Bia", "Rev B", "2026-11-13", { valorAcerto: 500, valorDevido: 500, pagamentos: [{ forma: "pix", valor: 300 }] });                        // sem OK do financeiro, pagou parte
const c3 = rep("AC62", "K62", "Dayanne", "Rev C", "2026-11-12", { valorAcerto: 2000, valorDevido: 2000, pagamentos: [{ forma: "pix", valor: 2100 }] });                    // pagou a mais: a base não passa do acerto
const cm = A.comissoesPorRepresentante(comis, [c1, c2, c3, interno("AC63", "IRV63", "Interna", "2026-11-12"), rep("uuid-2", "K0", "Bia", "Piloto", "2026-10-21", { valorAcerto: 900, pagamentos: [{ forma: "pix", valor: 900 }] })], Date.parse("2026-12-05T12:00:00Z"));
const bia = cm.find((x) => x.rep === "Bia"), day = cm.find((x) => x.rep === "Dayanne");
confere("uma linha por representante e data", cm.length, 2); confere("data de pagamento do grupo A depois de 12 e 13/11", bia.data, "2026-11-21");
confere("Bia esperado: 8% de 1.000 + 8% de 300", bia.esperado, 80 + 24); confere("Bia liberado: só o que tem OK do financeiro e conferência", bia.liberado, 80); confere("Bia pendente", bia.pendente, 24);
confere("Bia sem OK do financeiro", bia.semOkFinanceiro, 1); confere("pago registrado", bia.pagoRegistrado, 0); confere("diferença (pago − a pagar)", bia.diferenca, -80);
confere("Dayanne 10% só sobre o valor do acerto (não sobre o pago a mais)", day.esperado, 200); confere("Dayanne nada liberado", day.liberado, 0);
confere("atendimento interno e piloto ficam fora", cm.reduce((t2, x) => t2 + x.atendimentos, 0), 3);

titulo("7. Os três saldos e o resumo");
const sd = rep("AC70", "K70", "Bia", "Saldo", "2026-12-01", { valorAcerto: 1000, valorDevido: 1000, excedenteBrinde: 30, multas: 20, pendente: 200, pagamentos: [{ forma: "pix", valor: 800 }], memoria: { restante: 250, brindeNormal: 0, brindeSelect: 0 } });
const sl = A.saldosDivergentes([sd, c1]);
confere("só o acerto com saldos diferentes", sl.length, 1); confere("saldo de joias", sl[0].saldoJoias, 200); confere("saldo do acerto (joias + brinde + multa)", sl[0].saldoAcerto, 250); confere("igual ao que a tela gravou", sl[0].telaGravada, 250);
confere("saldo financeiro: nada confirmado ainda", sl[0].saldoFinanceiro, 1050);
const au = A.auditarAcertos({ acertos: todos.concat([s1, s2, s3, p1, p2, p3, b1]), dividas: [div(val, 58), div(isa, 12), div(m2, 85.2)], pedidos, comis, agora: Date.parse("2026-12-05T12:00:00Z") });
confere("resumo: atendimentos repetidos", au.resumo.repetidosAtendimentos, 2); confere("resumo: registros a mais", au.resumo.repetidosRegistros, 3); confere("resumo: dívidas suspeitas", au.resumo.dividasSuspeitas, 2);
confere("resumo: valor suspeito", au.resumo.dividasSuspeitasValor, 143.2); confere("resumo: pagamento a mais", au.resumo.aMais, 2); confere("resumo: crédito confirmado", au.resumo.creditoConfirmado, 330);
confere("resumo: brinde sem cobrar", au.resumo.brindeSemCobrar, 184); confere("resumo: isenções", au.resumo.isencoes, 1); confere("resumo: comissão paga registrada", au.resumo.comissaoPaga, 0);
confere("sem dados não quebra", A.auditarAcertos({}).resumo.repetidosRegistros, 0);

if (falhas.length) { console.log("\nFALHAS:"); falhas.forEach((f) => console.log(" - " + f)); }
console.log("\nRESUMO: " + ok + " certos, " + erro + " errados"); if (erro) process.exit(1);
