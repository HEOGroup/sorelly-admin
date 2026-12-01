// Teste do FECHAMENTO DA PRODUÇÃO POR PESSOA (domain/producao-fechamento.js) e das ações de conferência/nota (domain/producao.js), 28/11/2026.
//   node --import ./scripts/registrar-carregador.mjs scripts/testar-producao-fechamento.mjs
import { EXEMPLO, chaveLote, fechamentoDoMes, prExemplo } from "../src/apps/montagem/domain/producao-fechamento.js";
import { prReduz, resumoExterna, premiacaoDoMes, pagamentosDaProducao } from "../src/apps/montagem/domain/producao.js";

let ok = 0, mal = 0;
const confere = (nome, cond) => { if (cond) ok++; else { mal++; console.log("FALHOU:", nome); } };
const R = (n) => Math.round(n * 100) / 100;
const DV = "Dávila (exemplo)", CA = "Carla (exemplo)", CR = "Crisbele (exemplo)", MA = "Marta (exemplo)", BR = "Bruna (exemplo)", PA = "Paula (exemplo)";
const { ano, mes, hoje } = EXEMPLO;
const fech = (pr) => fechamentoDoMes(pr, ano, mes, hoje);
const pessoa = (f, n) => f.pessoas.find((p) => p.nome === n);
const frente = (p, t) => p.frentes.find((x) => x.tipo === t);
// aplica uma ação de verdade (como a tela faz): devolve {pr, msg, aceitou}
const aplica = (pr, a) => { const r = prReduz({ pr }, Object.assign({ type: "PR", agora: hoje, por: "Teste", admin: true }, a)); return { pr: r.patch && r.patch.pr ? r.patch.pr : pr, msg: r.msg, aceitou: !!(r.patch && r.patch.pr) }; };

const pr0 = prExemplo(), f0 = fech(pr0);

// 1) quem aparece e quanto cada um tem a receber (contas feitas à mão)
confere("6 pessoas no exemplo", f0.pessoas.length === 6);
const dv = pessoa(f0, DV), dvE = frente(dv, "externa");
confere("Dávila: aprovada 555 (285 + 150 + 120)", dvE.aprovada === 555);
confere("Dávila: entregue 625 (aprovada 555 + 70 sem produzir)", dvE.entregue === 625);
confere("Dávila: devido 555 x 0,45 = 249,75", dvE.devido === 249.75);
confere("Dávila: pago 195,75 (dois dias do ciclo 1)", dvE.pago === 195.75);
confere("Dávila: saldo 54,00 (só o ciclo seguinte)", dvE.saldo === 54);
confere("Dávila: tudo conferido por nota", dvE.semConferencia === 0 && dvE.linhas.every((l) => l.conferiu === "Deysiane (exemplo)"));
const ca = frente(pessoa(f0, CA), "externa");
confere("Carla: R$ 0,30 por peça (regra de dezembro)", ca.linhas.every((l) => l.unitario === 0.3));
confere("Carla: bruto 300 x 0,30 = 90,00", ca.bruto === 90);
confere("Carla: ajuste de -5,00 (pagamos a mais antes)", ca.ajuste === -5 && ca.devido === 85);
confere("Carla: R$ 60,00 sem conferência, o dia conferido não entra", ca.semConferencia === 60);
const cr = pessoa(f0, CR);
confere("Crisbele tem 2 frentes (Serenity e externa)", cr.frentes.length === 2);
confere("Crisbele Serenity: faixas 200/250/300 = 15+20+25 = 60", frente(cr, "serenity").devido === 60);
confere("Crisbele externa: 100 x 0,30 = 30", frente(cr, "externa").devido === 30);
confere("Crisbele: total 90", cr.devido === 90);
const ma = frente(pessoa(f0, MA), "serenity");
confere("Marta: 320=15, 360=20, 410=25, 280=0, 90 não conta = 60", ma.devido === 60 && ma.linhas.length === 5);
confere("Marta: dia de 90 peças explica que não conta", ma.linhas.find((l) => l.entregue === 90).motivo.includes("não conta"));
confere("Marta: dois dias conferidos pela supervisora", ma.linhas.filter((l) => l.conferiu === CR).length === 2);
const br = frente(pessoa(f0, BR), "serenity");
confere("Bruna: calculado 30, ajuste +20, devido 50", br.bruto === 30 && br.ajuste === 20 && br.devido === 50);
const pa = frente(pessoa(f0, PA), "sorelly");
confere("Paula (Sorelly): peças 490, devido 0, não paga", pa.aprovada === 490 && pa.devido === 0 && pa.pagaEm === "Não paga");

// 2) o fechamento BATE com as telas e funções que já existiam
confere("externa = resumoExterna (Dávila)", R(resumoExterna(pr0, ano, mes, DV).valor) === dvE.bruto);
confere("externa = resumoExterna (Carla)", R(resumoExterna(pr0, ano, mes, CA).valor) === ca.bruto);
const pm = premiacaoDoMes(pr0, ano, mes);
confere("Serenity = premiacaoDoMes (Marta)", pm.linhas.find((l) => l.nome === MA).valor === ma.devido);
confere("Serenity = premiacaoDoMes (Bruna, com ajuste)", pm.linhas.find((l) => l.nome === BR).valor === br.devido);
const pagtos = pagamentosDaProducao(pr0, hoje).filter((p) => p.func === DV);
confere("lista de pagamentos soma o mesmo total da Dávila", R(pagtos.reduce((t, p) => t + p.total, 0)) === dvE.bruto);

// 3) conferir DUAS vezes não soma nada
const k = chaveLote("externa", CA, "2026-12-03");
let a1 = aplica(pr0, { op: "lote_conferir", chave: k, por: "Deysiane (exemplo)" });
confere("1ª conferência aceita", a1.aceitou && a1.pr.conferidos[k].por === "Deysiane (exemplo)");
let a2 = aplica(a1.pr, { op: "lote_conferir", chave: k, por: "Outra pessoa" });
confere("2ª conferência recusada, sem mudar nada", !a2.aceitou && JSON.stringify(a2.pr) === JSON.stringify(a1.pr));
const f1 = fech(a1.pr), f2 = fech(a2.pr);
confere("conferir não muda o devido", frente(pessoa(f1, CA), "externa").devido === ca.devido && f1.totais.devido === f0.totais.devido);
confere("conferir tira o valor de 'sem conferência'", frente(pessoa(f1, CA), "externa").semConferencia === 0);
confere("2ª conferência não muda o fechamento", JSON.stringify(f1) === JSON.stringify(f2));
// 4) reabrir DUAS vezes também não soma nada
let r1 = aplica(a1.pr, { op: "lote_reabrir", chave: k });
let r2 = aplica(r1.pr, { op: "lote_reabrir", chave: k });
confere("reabrir volta ao que era", r1.aceitou && JSON.stringify(fech(r1.pr)) === JSON.stringify(f0));
confere("reabrir de novo é recusado e não muda nada", !r2.aceitou && JSON.stringify(fech(r2.pr)) === JSON.stringify(f0));
// ciclo completo: conferir, reabrir, conferir de novo = mesmo valor
let c3 = aplica(aplica(aplica(pr0, { op: "lote_conferir", chave: k, por: "A" }).pr, { op: "lote_reabrir", chave: k }).pr, { op: "lote_conferir", chave: k, por: "B" });
confere("conferir, reabrir, conferir: devido igual", c3.aceitou && fech(c3.pr).totais.devido === f0.totais.devido);
// reabrir lote já pago é recusado
const kPago = chaveLote("externa", DV, "2026-12-02");
let rp = aplica(pr0, { op: "lote_conferir", chave: kPago, por: "A" }); // dia 02 tem lançamento da Dávila
confere("lote de dia pago pode ser conferido (só marca)", rp.aceitou);
confere("mas não pode ser reaberto depois de pago", !aplica(rp.pr, { op: "lote_reabrir", chave: kPago }).aceitou);
confere("lote inválido é recusado", !aplica(pr0, { op: "lote_conferir", chave: "x|y", por: "A" }).aceitou);
confere("lote sem produção é recusado", !aplica(pr0, { op: "lote_conferir", chave: chaveLote("externa", CA, "2026-12-09"), por: "A" }).aceitou);

// 5) nota de devolução: lançar duas vezes não duplica; apagar e refazer não duplica; numeração não repete
const nota = { op: "nota_devolucao", dia: "2026-12-09", func: "Elisa (exemplo)", resp: "Deysiane (exemplo)", itens: [{ codigo: "BB2000", produzidas: 100, sem: 10, defeito: 0 }] };
const n1 = aplica(pr0, nota), n2 = aplica(n1.pr, nota);
confere("1ª nota aceita: R$ 0,30 x 100 = 30,00", n1.aceitou && frente(pessoa(fech(n1.pr), "Elisa (exemplo)"), "externa").devido === 30);
confere("mesma nota de novo é recusada", !n2.aceitou && n2.msg.includes("já foi lançada"));
confere("valor continua 30,00 depois do clique duplo", frente(pessoa(fech(n2.pr), "Elisa (exemplo)"), "externa").devido === 30);
const nPago = aplica(pr0, { op: "nota_apagar", id: "ND-0001" });   // dia 02 da Dávila está pago
confere("nota de dia pago não pode ser apagada", !nPago.aceitou && nPago.msg.includes("dia pago"));
const antes = pr0.notas.length;
const n4 = aplica(pr0, { op: "nota_apagar", id: "ND-0003" });   // dia 08 não está pago
confere("nota sem dia pago pode ser apagada: peças saem do valor", n4.aceitou && n4.pr.notas.length === antes - 1 && frente(pessoa(fech(n4.pr), DV), "externa").aprovada === 435);
const n5 = aplica(n4.pr, Object.assign({}, nota, { func: DV, dia: "2026-12-08", itens: [{ codigo: "BB1517", produzidas: 120, sem: 0, defeito: 0 }] }));
confere("refazer a nota apagada: número novo, sem repetir", n5.aceitou && new Set(n5.pr.notas.map((x) => x.numero)).size === n5.pr.notas.length && n5.pr.notas.some((x) => x.numero === "ND-0005"));
confere("refazer a nota apagada: mesmo valor de antes (sem dobrar)", frente(pessoa(fech(n5.pr), DV), "externa").devido === dvE.devido);

// 6) corrigir o dia na grade NÃO solta a peça da nota (vínculo preservado)
const dia = pr0.lancamentos["2026-12-08"];
const sv = aplica(pr0, { op: "dia_salvar", dia: "2026-12-08", linhas: dia });
confere("dia_salvar mantém o vínculo com a nota", sv.pr.lancamentos["2026-12-08"].some((l) => l.nota === "ND-0003"));
const sv2 = aplica(sv.pr, { op: "dia_salvar", dia: "2026-12-08", linhas: sv.pr.lancamentos["2026-12-08"] });
confere("salvar o dia duas vezes não duplica", JSON.stringify(fech(sv2.pr)) === JSON.stringify(f0));
const ap = aplica(sv.pr, { op: "nota_apagar", id: "ND-0003" });
confere("apagar a nota depois de salvar o dia leva as peças junto", ap.aceitou && !(ap.pr.lancamentos["2026-12-08"] || []).some((l) => l.func === DV));

// 7) pagar duas vezes não duplica o pago
const pg = pagamentosDaProducao(pr0, hoje).find((p) => p.func === DV && !p.pago);
const g1 = aplica(pr0, { op: "pag_marcar", id: pg.id }), g2 = aplica(g1.pr, { op: "pag_marcar", id: pg.id });
confere("pagar marca o ciclo", g1.aceitou && frente(pessoa(fech(g1.pr), DV), "externa").saldo === 0);
confere("pagar de novo é recusado", !g2.aceitou && frente(pessoa(fech(g2.pr), DV), "externa").pago === dvE.bruto);

console.log(ok + " ok, " + mal + " falharam");
process.exit(mal ? 1 : 0);
