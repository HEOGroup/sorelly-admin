// TESTE: crédito UTILIZADO da conta corrente da Point dentro do disponível do fornecedor (29/12/2026). Dados FICTÍCIOS.
// A tela (coluna Disponível do Direcionar e painel da Point) e o servidor (aplicarLimite, usado pela trava) leem a MESMA posição (domain/posicao-estado.js).
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-point-disponivel.mjs
import path from "node:path";
import { createJiti } from "jiti";
// relógio fixo em 05/01/2027 (a parcela de janeiro fica dentro do horizonte do Direcionar em qualquer dia em que o teste rodar)
const REAL = Date, AGORA = new REAL("2027-01-05T15:00:00Z").getTime();
globalThis.Date = class extends REAL { constructor(...a){ if(a.length) super(...a); else super(AGORA); } static now(){ return AGORA; } };
let ok = 0, falha = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  ok    "+n); } else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+JSON.stringify(x) : "")); } };
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { pfReduz, pfVazio, ptDados, PT_FORN } = await jiti.import("@/apps/montagem/domain/pf");
const { contaPoint, creditoAplicado, resumoPoint, divergenciaNegociacao, MESES_CREDITO_AUDITADO } = await jiti.import("@/apps/montagem/domain/point-conta");
const { posicaoCiclo } = await jiti.import("@/apps/montagem/domain/posicao-fornecedor");
const { posicoesPorChave, posicaoPoint, disponivelDoDestino, dispDasLinhas, creditoPorChave } = await jiti.import("@/apps/montagem/domain/posicao-estado");
const { aplicarLimite } = await jiti.import("@/apps/montagem/domain/limite-fornecedor");
const { fornecedoresDoMesPf, DIAS_FORN } = await jiti.import("@/apps/montagem/domain/pf-mes");
const copia = (v) => JSON.parse(JSON.stringify(v)), cent = (v) => Math.round((Number(v) || 0)*100), OUTRO = 950, DEST = "dest-cc", JAN = PT_FORN+"|2027-01-31";

// novembro (parcela 45.000,00; pago 45.098,05 = crédito 98,05), dezembro (43.000,00; pago 42.000,00), janeiro (45.000,00; nada pago)
function mundo(extra){
  const pf = copia(pfVazio());
  pf.fornecedores = [{ id: PT_FORN, nome: "Conta Corrente Teste" }, { id: OUTRO, nome: "Fornecedor Comum Teste" }].map((f) => Object.assign({ cat: "Bruto", tipo: "fornecedor", ciclo: { cortes: [31], prazoDias: 0, periodicidade: "mensal" }, formas: ["pix_revendedora"] }, f));
  const mesPt = (id, mes, ult, pix, itens) => ({ id, fornId: PT_FORN, numero: "PT"+id, data: mes+"-01", nfTipo: "sem", comNF: 0, semNF: pix, total: pix, cnpj: "Sem NF", nfNum: "", itens, parcelas: [{ forma: "pix_revendedora", venc: mes+"-"+ult, valor: pix, conta: "Pix revendedora", status: "Pendente" }] });
  pf.pedidos = [mesPt(1, "2026-11", "30", 45000, [{ cod: "T1", data: "2026-11-05", valor: 60000 }]), mesPt(2, "2026-12", "31", 43000, []), mesPt(3, "2027-01", "31", 45000, []),
    { id: 4, fornId: OUTRO, numero: "C1", data: "2027-01-01", nfTipo: "sem", comNF: 0, semNF: 1000, total: 1000, cnpj: "Sem NF", nfNum: "", parcelas: [{ venc: "2027-01-31", valor: 1000, forma: "pix_revendedora", conta: "—", status: "Pendente" }] }];
  pf.ptSaldoIni = 100000; pf.ptBoleto = { "2026-11": 8000, "2026-12": 13000, "2027-01": 11000 };
  const L = (id, fornId, lim, valor, o) => Object.assign({ id, chave: fornId+"|"+lim, fornId, mes: lim.slice(0, 7), limite: lim, data: lim, revendedora: "Pessoa Teste "+id, valor, conta: "—", arqNome: "c.jpg", arqTipo: "", arqData: "/api/arquivo/ar_"+String(id).padStart(16, "0")+".jpg", arqKey: "", chavePix: "", conferido: true, conferidoEm: lim }, o || {});
  pf.lancamentos = [L(10, PT_FORN, "2026-11-30", 44000), L(11, PT_FORN, "2026-11-30", 1092.05), L(12, PT_FORN, "2026-11-30", 6), L(20, PT_FORN, "2026-12-31", 42000)].concat((extra || []).map((x) => L(x[0], PT_FORN, x[1], x[2])));
  pf.seq = Object.assign({}, pf.seq, { L: 500, P: 50 });
  return pfReduz({ pf }, { op: "mut", fn: function(){ return ""; } }).patch.pf;
}
const cp = { destinos: [{ id: DEST, tipo: "FORNECEDOR", nome: "Conta Corrente Teste", fornId: PT_FORN }, { id: "dest-outro", tipo: "FORNECEDOR", nome: "Fornecedor Comum Teste", fornId: OUTRO }] };
const est = (pf, dp) => ({ pf, cp, dp: dp || [], lancFin: [], meios: [], contas: [] });
const usar = (pf, a) => { const r = pfReduz({ pf }, Object.assign({ op: "pt_credito_usar", por: "Direção" }, a)); return { pf: (r.patch && r.patch.pf) || pf, mudou: !!(r.patch && r.patch.pf), msg: r.msg }; };
const desfaz = (pf, chave) => { const r = pfReduz({ pf }, { op: "pt_credito_desfaz", chave, por: "Direção" }); return (r.patch && r.patch.pf) || pf; };
// os três leitores do disponível: painel da Point, coluna do Direcionar (tela) e a conta que a trava do servidor aplica
const painel = (pf) => posicaoPoint(est(pf), "2027-01", { hoje: "2027-01-05" });
const linhas = (pf) => fornecedoresDoMesPf(pf, cp, false, DIAS_FORN).filter((x) => new RegExp("^fp"+PT_FORN+"-").test(x.id));   // as linhas da Point no bloco Fornecedores do Direcionar
const coluna = (pf) => { const ls = linhas(pf), d = dispDasLinhas(est(pf), ls), j = ls.find((x) => /2027-01-31$/.test(x.id)); return j ? d[j.id] : null; };
const servidor = (pf) => disponivelDoDestino(est(pf), DEST).disponivel;
// o servidor aceita este Pix? (pedido novo para o cadastro; o limite do servidor é do cadastro: janeiro + o que falta de dezembro)
const pede = (pf, valor) => { const novo = { dp_p1: { id: "p1", status: "direcionado", forma: "pix", divisoes: [{ destinoId: DEST, valor, via: "pix", janela: JAN }] } }; return aplicarLimite(est(pf), {}, novo, ["dp_p1"], {}).length === 0; };

const pf0 = mundo(), b0 = painel(pf0), s0 = servidor(pf0), c0 = coluna(pf0), pos0 = JSON.stringify(posicoesPorChave(est(pf0), linhas(pf0)));
console.log("1) base: crédito gerado e não utilizado não muda nada");
t("crédito disponível 98,05, utilizado 0,00, janeiro ainda direcionável 45.000,00", cent(b0.creditoDisponivel) === 9805 && cent(b0.creditoUtilizado) === 0 && cent(b0.aindaDirecionavel) === 4500000, b0);
t("nomes distintos no retorno: dívida acumulada, negociação mensal, pago no mês, crédito disponível, crédito utilizado, ainda direcionável", ["dividaAcumulada", "negociacaoMensal", "pagoNoMes", "creditoDisponivel", "creditoUtilizado", "aindaDirecionavel"].every((k) => typeof b0[k] === "number"), Object.keys(b0));
t("negociação mensal 45.000,00, pago no mês 0,00, dívida acumulada = conta real", cent(b0.negociacaoMensal) === 4500000 && cent(b0.pagoNoMes) === 0 && cent(b0.dividaAcumulada) === cent(contaPoint(pf0, PT_FORN).total.dividaEfetiva), b0);
t("coluna do Direcionar = painel (45.000,00) e servidor = janeiro + o que falta de dezembro (46.000,00)", cent(c0) === 4500000 && cent(s0) === 4600000, [c0, s0]);
t("sem a lista, com a lista vazia e com a lista só de usos desfeitos: a posição é idêntica", (() => { const a = copia(pf0); delete a.ptCreditoUsos; const b = copia(pf0); b.ptCreditoUsos = []; const c = copia(pf0); c.ptCreditoUsos = [{ chave: "z", deMes: "2026-11", paraMes: "2027-01", valor: 98.05, por: "x", em: "2027-01-02", desfeito: true }];
  return [a, b, c].every((p) => JSON.stringify(posicoesPorChave(est(p), linhas(p))) === pos0 && cent(servidor(p)) === cent(s0)); })());
t("posicaoCiclo sem crédito utilizado = a conta de sempre (dívida 1.000, confirmados 300, conferência 200, direcionados 150 → 350)", (() => { const p = posicaoCiclo({ negociado: 1000, confirmados: 300, conferencia: 200, direcionados: 150 }); return p.disponivel === 350 && p.saldoDevedor === 700 && p.creditoUsado === 0; })());
t("servidor aceita 46.000,00 e recusa 46.000,01", pede(pf0, 46000) && !pede(pf0, 46000.01));

console.log("2) uso do crédito reduz a obrigação de janeiro UMA vez");
const u1 = usar(pf0, { chave: "uso-1", deMes: "2026-11", paraMes: "2027-01", valor: 98.05 }), b1 = painel(u1.pf);
t("uso aceito", u1.mudou, u1.msg);
t("janeiro ainda direcionável 44.901,95; crédito utilizado 98,05; disponível 0,00", cent(b1.aindaDirecionavel) === 4490195 && cent(b1.creditoUtilizado) === 9805 && cent(b1.creditoDisponivel) === 0, b1);
t("tela e servidor dão o mesmo número: painel = coluna do Direcionar = posição da janela", cent(coluna(u1.pf)) === 4490195 && cent(b1.posicao.disponivel) === 4490195 && cent(posicoesPorChave(est(u1.pf), linhas(u1.pf))[JAN].disponivel) === 4490195, coluna(u1.pf));
t("o servidor cai exatamente 98,05 (46.000,00 → 45.901,95)", cent(s0)-cent(servidor(u1.pf)) === 9805, servidor(u1.pf));
t("servidor aceita 45.901,95 e recusa 45.901,96", pede(u1.pf, 45901.95) && !pede(u1.pf, 45901.96));
t("a dívida acumulada não muda com o uso (o pago a mais já estava nela)", cent(b1.dividaAcumulada) === cent(b0.dividaAcumulada));
t("dezembro e o outro fornecedor não mudam", (() => { const a = posicoesPorChave(est(pf0), [{ id: "fp"+PT_FORN+"-2026-12-31" }, { id: "fp"+OUTRO+"-2027-01-31" }]), b = posicoesPorChave(est(u1.pf), [{ id: "fp"+PT_FORN+"-2026-12-31" }, { id: "fp"+OUTRO+"-2027-01-31" }]);
  return JSON.stringify(a[PT_FORN+"|2026-12-31"]) === JSON.stringify(b[PT_FORN+"|2026-12-31"]) && JSON.stringify(a[OUTRO+"|2027-01-31"]) === JSON.stringify(b[OUTRO+"|2027-01-31"]); })());
const u1b = usar(u1.pf, { chave: "uso-1", deMes: "2026-11", paraMes: "2027-01", valor: 98.05 });
t("repetir a mesma chave não reduz de novo", !u1b.mudou && cent(painel(u1b.pf).aindaDirecionavel) === 4490195);
t("o mesmo registro duas vezes na lista (gravações juntadas) conta uma vez", (() => { const d = copia(u1.pf); d.ptCreditoUsos.push(copia(d.ptCreditoUsos[0])); return cent(painel(d).aindaDirecionavel) === 4490195 && cent(creditoAplicado(d, PT_FORN).total) === 9805; })());
t("uso direto no saldo da conta corrente não mexe na parcela de janeiro", (() => { const s = usar(pf0, { chave: "sal-1", deMes: "2026-11", paraMes: "saldo", valor: 98.05 }); const r = painel(s.pf); return s.mudou && cent(r.aindaDirecionavel) === 4500000 && cent(r.creditoUtilizado) === 9805 && cent(r.creditoNoSaldo) === 9805; })());

console.log("3) desfazer restaura ao centavo");
const d1 = desfaz(u1.pf, "uso-1"), bd = painel(d1);
t("posição idêntica à base depois de desfazer", JSON.stringify(posicoesPorChave(est(d1), linhas(d1))) === pos0 && cent(servidor(d1)) === cent(s0));
t("crédito volta a 98,05 disponível e 0,00 utilizado", cent(bd.creditoDisponivel) === 9805 && cent(bd.creditoUtilizado) === 0 && cent(bd.aindaDirecionavel) === 4500000, bd);
t("usar de novo depois de desfazer (chave nova) reduz uma vez só", (() => { const n = usar(d1, { chave: "uso-2", deMes: "2026-11", paraMes: "2027-01", valor: 98.05 }); return n.mudou && cent(painel(n.pf).aindaDirecionavel) === 4490195; })());

console.log("4) limites do uso");
t("usar acima do crédito (98,06): recusado", !usar(pf0, { chave: "ac-1", deMes: "2026-11", paraMes: "2027-01", valor: 98.06 }).mudou);
t("segundo uso depois do crédito gasto: recusado", !usar(u1.pf, { chave: "ac-2", deMes: "2026-11", paraMes: "saldo", valor: 0.01 }).mudou);
const pfD = mundo([[21, "2026-12-31", 2000]]), cD = contaPoint(pfD, PT_FORN).meses.find((m) => m.mes === "2026-12");
t("dezembro com pago a mais de 1.000,00 no cenário (mês sem auditoria)", cent(cD.creditoGerado) === 100000 && MESES_CREDITO_AUDITADO.indexOf("2026-12") < 0, cD);
const nd = usar(pfD, { chave: "na-1", deMes: "2026-12", paraMes: "2027-01", valor: 100 });
t("mês não auditado: recusado, com motivo claro", !nd.mudou && /auditad/i.test(nd.msg || ""), nd.msg);
t("o crédito sem auditoria aparece como bloqueado, fora do disponível", (() => { const r = posicaoPoint(est(pfD), "2027-01"); return cent(r.creditoBloqueado) === 100000 && cent(r.creditoDisponivel) === 9805; })());
t("registro de mês não auditado posto à força na lista não abate e fica listado como ignorado", (() => { const f = copia(pfD); f.ptCreditoUsos = [{ chave: "f1", deMes: "2026-12", paraMes: "2027-01", valor: 100, por: "x", em: "2027-01-02" }]; const a = creditoAplicado(f, PT_FORN), r = posicaoPoint(est(f), "2027-01");
  return cent(a.total) === 0 && a.ignorados.length === 1 && a.ignorados[0].motivo === "mes-nao-auditado" && cent(r.aindaDirecionavel) === 4500000 && Object.keys(creditoPorChave(f)).length === 0; })());

console.log("5) concorrência: dois operadores usam o mesmo crédito em cópias da mesma base");
const A = usar(copia(pf0), { chave: "op-a", deMes: "2026-11", paraMes: "2027-01", valor: 98.05 }), B = usar(copia(pf0), { chave: "op-b", deMes: "2026-11", paraMes: "2027-01", valor: 98.05 });
const junto = copia(A.pf); junto.ptCreditoUsos = A.pf.ptCreditoUsos.concat(B.pf.ptCreditoUsos); const inverso = copia(A.pf); inverso.ptCreditoUsos = B.pf.ptCreditoUsos.concat(A.pf.ptCreditoUsos);
const aj = creditoAplicado(junto, PT_FORN), ai = creditoAplicado(inverso, PT_FORN);
t("os dois foram aceitos cada um na sua cópia", A.mudou && B.mudou);
t("juntados: a soma aplicada não passa do crédito (98,05) e o excedente fica listado", cent(aj.total) === 9805 && aj.ignorados.length === 1 && aj.ignorados[0].motivo === "acima-do-credito", aj.ignorados);
t("o resultado não depende da ordem da lista", JSON.stringify(aj.aplicados) === JSON.stringify(ai.aplicados) && cent(painel(junto).aindaDirecionavel) === 4490195 && cent(painel(inverso).aindaDirecionavel) === 4490195);
t("servidor com os dois juntados: cai 98,05, não 196,10", cent(s0)-cent(servidor(junto)) === 9805, servidor(junto));
t("a conta mostra a pendência do crédito usado duas vezes", contaPoint(junto, PT_FORN).pendencias.some((p) => p.tipo === "credito-negativo"));
t("um terceiro uso depois da junção: recusado", !usar(junto, { chave: "op-c", deMes: "2026-11", paraMes: "saldo", valor: 0.01 }).mudou);
t("usos parciais em paralelo que cabem (40,00 + 58,05) valem os dois", (() => { const x = usar(copia(pf0), { chave: "pa", deMes: "2026-11", paraMes: "2027-01", valor: 40 }), y = usar(copia(pf0), { chave: "pb", deMes: "2026-11", paraMes: "2027-01", valor: 58.05 }); const j = copia(x.pf); j.ptCreditoUsos = x.pf.ptCreditoUsos.concat(y.pf.ptCreditoUsos); return cent(creditoAplicado(j, PT_FORN).total) === 9805 && cent(painel(j).aindaDirecionavel) === 4490195; })());

console.log("6) reserva do Direcionar e crédito juntos");
t("Pix direcionado de 10.000,00 sem lançamento + crédito 98,05: servidor 35.901,95", (() => { const dp = [{ id: "p9", status: "direcionado", forma: "pix", divisoes: [{ destinoId: DEST, valor: 10000, via: "pix" }] }]; return cent(disponivelDoDestino(est(u1.pf, dp), DEST).disponivel) === 4590195-1000000; })());

console.log("7) divergência entre o Admin e o título (só sinal)");
const dv = divergenciaNegociacao(1000, 600.5), ds = divergenciaNegociacao(1000, null);
t("com título: diferença 399,50, diverge, composição com as três linhas", dv.diverge && cent(dv.diferenca) === 39950 && dv.composicao.length === 3 && dv.temTitulo);
t("sem título: nada presumido (título nulo, sem diferença, não diverge)", ds.titulo === null && ds.diferenca === null && !ds.diverge && ds.composicao.length === 1);
t("valores iguais: não diverge", !divergenciaNegociacao(1000, 1000).diverge);
t("a divergência não muda o limite: ptDados e a posição não leem o título", cent(painel(pf0).negociacaoMensal) === 4500000 && typeof ptDados(pf0).conta === "object");
t("resumoPoint sem posição: negociação − crédito utilizado − pago", cent(resumoPoint(u1.pf, PT_FORN, { mes: "2027-01" }).aindaDirecionavel) === 4490195);

console.log("\n" + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
