// TESTE: conta corrente da Point com o pagamento real, o pago a mais e o crédito (29/12/2026). Dados FICTÍCIOS, só o motor (domain/pf.js + domain/point-conta.js).
// Uso: node scripts/testar-point-conta.mjs
import path from "node:path";
import { createJiti } from "jiti";
let ok = 0, falha = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  ok    "+n); } else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+JSON.stringify(x) : "")); } };
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { pfReduz, pfVazio, ptDados, PT_FORN, janelasDoForn, pagoJanela } = await jiti.import("@/apps/montagem/domain/pf");
const { contaPoint, validarUsoCredito, comprasSemContaCorrente } = await jiti.import("@/apps/montagem/domain/point-conta");
const copia = (v) => JSON.parse(JSON.stringify(v)), OUTRO = 950, HOJE = "2026-12-29";
// três meses: novembro (parcela 45.000,00; pago 45.098,05), dezembro (43.000,00; pago 42.000,00), janeiro (45.000,00; nada pago)
function mundo(){
  const pf = copia(pfVazio());
  pf.fornecedores = [{ id: PT_FORN, nome: "Conta Corrente Teste" }, { id: OUTRO, nome: "Fornecedor Comum Teste" }].map((f) => Object.assign({ cat: "Bruto", tipo: "fornecedor", ciclo: { cortes: [31], prazoDias: 0, periodicidade: "mensal" }, formas: ["pix_revendedora"] }, f));
  const mesPt = (id, mes, ult, pix, itens) => ({ id, fornId: PT_FORN, numero: "PT"+id, data: mes+"-01", nfTipo: "sem", comNF: 0, semNF: pix, total: pix, cnpj: "Sem NF", nfNum: "", itens, parcelas: [{ forma: "pix_revendedora", venc: mes+"-"+ult, valor: pix, conta: "Pix revendedora", status: "Pendente" }] });
  pf.pedidos = [mesPt(1, "2026-11", "30", 45000, [{ cod: "T1", data: "2026-11-05", valor: 60000 }]), mesPt(2, "2026-12", "31", 43000, []), mesPt(3, "2027-01", "31", 45000, []),
    { id: 4, fornId: OUTRO, numero: "C1", data: "2026-11-01", nfTipo: "sem", comNF: 0, semNF: 1000, total: 1000, cnpj: "Sem NF", nfNum: "", parcelas: [{ venc: "2026-11-30", valor: 1000, forma: "pix_revendedora", conta: "—", status: "Pendente" }] },
    { id: 5, fornId: OUTRO, numero: "C2", data: "2026-12-01", nfTipo: "sem", comNF: 0, semNF: 1000, total: 1000, cnpj: "Sem NF", nfNum: "", parcelas: [{ venc: "2026-12-31", valor: 1000, forma: "pix_revendedora", conta: "—", status: "Pendente" }] }];
  pf.ptSaldoIni = 100000; pf.ptBoleto = { "2026-11": 8000, "2026-12": 13000, "2027-01": 11000 };
  const L = (id, fornId, lim, valor, o) => Object.assign({ id, chave: fornId+"|"+lim, fornId, mes: lim.slice(0, 7), limite: lim, data: lim, revendedora: "Pessoa Teste "+id, valor, conta: "—", arqNome: "c.jpg", arqTipo: "", arqData: "/api/arquivo/ar_"+String(id).padStart(16, "0")+".jpg", arqKey: "", chavePix: "", conferido: true, conferidoEm: lim }, o || {});
  pf.lancamentos = [L(10, PT_FORN, "2026-11-30", 44000), L(11, PT_FORN, "2026-11-30", 1092.05), L(12, PT_FORN, "2026-11-30", 6, { conferido: false, conferidoEm: "" }), L(20, PT_FORN, "2026-12-31", 42000),
    L(30, OUTRO, "2026-11-30", 1100)];   // o fornecedor comum pagou 100,00 a mais em novembro: a regra dele (ajuste automático) continua igual
  pf.seq = Object.assign({}, pf.seq, { L: 500, P: 50 });
  return pfReduz({ pf }, { op: "mut", fn: function(){ return ""; } }).patch.pf;
}
const usar = (pf, a) => { const r = pfReduz({ pf }, Object.assign({ op: "pt_credito_usar", por: "Direção" }, a)); return { pf: (r.patch && r.patch.pf) || pf, mudou: !!(r.patch && r.patch.pf), msg: r.msg }; };
const mes = (c, m) => c.meses.find((x) => x.mes === m), conta = (pf) => contaPoint(pf, PT_FORN, { hoje: HOJE });
const pf0 = mundo(), c0 = conta(pf0), d0 = ptDados(pf0);

console.log("1) conta por mês");
t("novembro: negociado 45.000,00, pago 45.098,05, pago a mais 98,05, crédito disponível 98,05", mes(c0, "2026-11").negociado === 45000 && mes(c0, "2026-11").pago === 45098.05 && mes(c0, "2026-11").pagoAMais === 98.05 && mes(c0, "2026-11").creditoDisponivel === 98.05, mes(c0, "2026-11"));
t("novembro: comprovado (anexo + conferido) 45.092,05; os 6,00 sem conferência ficam de fora", mes(c0, "2026-11").comprovado === 45092.05 && mes(c0, "2026-11").conferido === 45092.05, mes(c0, "2026-11"));
t("dezembro (mês passado no teste de janeiro): pago a menos 1.000,00 e crédito 0,00", (() => { const c = contaPoint(pf0, PT_FORN, { hoje: "2027-01-05" }); return mes(c, "2026-12").pagoAMenos === 1000 && mes(c, "2026-12").creditoGerado === 0; })(), mes(c0, "2026-12"));
t("janeiro sem lançamento: pago 0,00, falta a parcela inteira, nenhum crédito", mes(c0, "2027-01").pago === 0 && mes(c0, "2027-01").faltaParcela === 45000 && mes(c0, "2027-01").creditoGerado === 0, mes(c0, "2027-01"));
t("acumulado: negociado 133.000,00, pago 87.098,05, crédito gerado e disponível 98,05", c0.total.negociado === 133000 && c0.total.pago === 87098.05 && c0.total.creditoGerado === 98.05 && c0.total.creditoDisponivel === 98.05, c0.total);
t("saldo registrado (painel antigo) = abertura + pedidos − Pix negociado − boleto, igual ao ptDados", c0.total.saldoRegistrado === d0.totaisPix.saldo && d0.totaisPix.saldo === 100000+60000-133000-32000, [c0.total.saldoRegistrado, d0.totaisPix.saldo]);
t("dívida efetiva = abertura + pedidos − pago real − boleto", c0.total.dividaEfetiva === Math.round((100000+60000-87098.05-32000)*100)/100, c0.total.dividaEfetiva);
t("o ptDados entrega a conta nova sem mudar os campos antigos", d0.conta && d0.conta.total.creditoDisponivel === 98.05 && d0.pix.length === 3 && d0.saldoIni === 100000 && d0.totaisPix.pix === 133000, d0.totaisPix);

console.log("2) uso explícito do crédito");
const u1 = usar(pf0, { chave: "uso-1", deMes: "2026-11", paraMes: "2027-01", valor: 98.05 }), c1 = conta(u1.pf);
t("usar 98,05 uma vez: disponível 0,00 e janeiro fica com 44.901,95 a pagar", u1.mudou && mes(c1, "2026-11").creditoDisponivel === 0 && mes(c1, "2026-11").creditoUsado === 98.05 && mes(c1, "2027-01").faltaParcela === 44901.95 && mes(c1, "2027-01").creditoRecebido === 98.05, [mes(c1, "2026-11"), mes(c1, "2027-01")]);
t("o registro é rastreável: quem, quando, de qual mês, para qual parcela", (() => { const u = u1.pf.ptCreditoUsos[0]; return u.chave === "uso-1" && u.por === "Direção" && /^\d{4}-\d{2}-\d{2}$/.test(u.em) && u.deMes === "2026-11" && u.paraMes === "2027-01" && u.valor === 98.05; })(), u1.pf.ptCreditoUsos);
t("a dívida total não muda com o uso (o pago a mais já tinha reduzido a dívida)", c1.total.dividaEfetiva === c0.total.dividaEfetiva, [c1.total.dividaEfetiva, c0.total.dividaEfetiva]);
const u1b = usar(u1.pf, { chave: "uso-1", deMes: "2026-11", paraMes: "2027-01", valor: 98.05 });
t("mesma chave de novo: nada muda (idempotente)", !u1b.mudou && u1b.pf.ptCreditoUsos.length === 1);
const u2 = usar(u1.pf, { chave: "uso-2", deMes: "2026-11", paraMes: "2027-01", valor: 98.05 });
t("tentar usar o mesmo crédito com outra chave: recusado", !u2.mudou && /insuficiente/i.test(u2.msg), u2.msg);
const u2s = usar(u1.pf, { chave: "uso-2s", deMes: "2026-11", paraMes: "saldo", valor: 0.01 });
t("nem um centavo a mais, nem no saldo", !u2s.mudou, u2s.msg);
t("mesma chave com outro valor: recusado", !usar(u1.pf, { chave: "uso-1", deMes: "2026-11", paraMes: "2027-01", valor: 10 }).mudou);

console.log("3) uso parcial, destinos e recusas");
const p1 = usar(pf0, { chave: "par-1", deMes: "2026-11", paraMes: "2027-01", valor: 40 }), p2 = usar(p1.pf, { chave: "par-2", deMes: "2026-11", paraMes: "saldo", valor: 50 }), cp = conta(p2.pf);
t("40,00 na parcela + 50,00 no saldo: disponível 8,05", p2.mudou && mes(cp, "2026-11").creditoDisponivel === 8.05 && cp.total.creditoUsado === 90 && cp.total.creditoNoSaldo === 50 && mes(cp, "2027-01").faltaParcela === 44960, [mes(cp, "2026-11"), cp.total]);
t("passar do que sobrou (8,06): recusado; o exato (8,05): aceito", !usar(p2.pf, { chave: "par-3", deMes: "2026-11", paraMes: "saldo", valor: 8.06 }).mudou && usar(p2.pf, { chave: "par-3", deMes: "2026-11", paraMes: "saldo", valor: 8.05 }).mudou);
t("mês sem pagamento a mais (dezembro) não gera crédito para usar", !usar(pf0, { chave: "x1", deMes: "2026-12", paraMes: "2027-01", valor: 1 }).mudou);
t("destino inexistente, mesmo mês, sem autor ou sem chave: recusado", !usar(pf0, { chave: "x2", deMes: "2026-11", paraMes: "2027-09", valor: 1 }).mudou && !usar(pf0, { chave: "x3", deMes: "2026-11", paraMes: "2026-11", valor: 1 }).mudou && !usar(pf0, { chave: "x4", deMes: "2026-11", paraMes: "saldo", valor: 1, por: "" }).mudou && !validarUsoCredito(pf0, PT_FORN, { deMes: "2026-11", paraMes: "saldo", valor: 1, por: "X" }).ok);
const des = pfReduz({ pf: u1.pf }, { op: "pt_credito_desfaz", chave: "uso-1", por: "Direção" }).patch.pf;
t("desfazer o uso devolve o crédito e guarda quem desfez", mes(conta(des), "2026-11").creditoDisponivel === 98.05 && des.ptCreditoUsos[0].desfeito === true && des.ptCreditoUsos[0].desfeitoPor === "Direção", des.ptCreditoUsos);

console.log("4) lançamento retirado depois do uso");
const ret = copia(u1.pf); ret.lancamentos.find((l) => l.id === 11).retirado = true; const cr = conta(ret);
t("o crédito fica negativo e vira pendência (não some)", mes(cr, "2026-11").creditoDisponivel < 0 && cr.pendencias.some((p) => p.tipo === "credito-negativo" && p.mes === "2026-11"), [mes(cr, "2026-11"), cr.pendencias]);
t("valor da pendência = usado − gerado", cr.pendencias.find((p) => p.tipo === "credito-negativo").valor === 98.05, cr.pendencias);

console.log("5) os outros fornecedores não mudam");
const jO = janelasDoForn(pf0, OUTRO);
t("o fornecedor comum continua com o ajuste automático do excedente (100,00 de novembro descontados em dezembro)", pf0.pedidos.some((p) => p.ajusteChave === OUTRO+"|2026-11-30") && Math.abs(jO.find((j) => j.limite === "2026-12-31").total-900) < 0.005, jO.map((j) => [j.limite, j.total]));
t("a conta corrente continua SEM ajuste automático (o crédito só sai por registro)", !pf0.pedidos.some((p) => String(p.ajusteChave || "").indexOf(PT_FORN+"|") === 0) && !pf0.lancamentos.some((l) => l.fornId === PT_FORN && l.auto));
t("o uso do crédito não mexe em pedido, lançamento nem janela de ninguém", JSON.stringify(u1.pf.pedidos) === JSON.stringify(pf0.pedidos) && JSON.stringify(u1.pf.lancamentos) === JSON.stringify(pf0.lancamentos) && pagoJanela(u1.pf, OUTRO+"|2026-11-30") === pagoJanela(pf0, OUTRO+"|2026-11-30"));
t("contaPoint de um fornecedor sem lançamento devolve zeros, sem erro", contaPoint(pf0, 12345, {}).total.pago === 0);

console.log("6) compra do Cadastro de peças fora da conta corrente (só aviso)");
{ const C = (id, o) => Object.assign({ id, forn: "Conta Corrente Teste", data: "2026-12-02", romaneio: "0"+(35000+Number(id.slice(1))), valor: 1000, desc: 0.25, pagar: 750, nota: "", status: "Cadastrando", chegPontual: "2026-12-02", chegSorelly: "" }, o || {});
  const cpc = { pedidos: [C("o1"), C("o2", { pagar: 900, valor: 1000, desc: 0.1 }), C("o3", { status: "Cancelado" }), C("o4", { romaneio: "" }), C("o5", { chegPontual: "" }), C("o6", { forn: "Outro Fornecedor" }), C("o7", { data: "2026-12-27" }), C("o8", { data: "2026-11-05", romaneio: "T1", pagar: 60000 }), C("o9", { pagar: 0 })] };
  const av = comprasSemContaCorrente(pf0, cpc, PT_FORN, { hoje: HOJE });
  t("avisa só a compra recebida, com romaneio e valor, há 7 dias ou mais (o1 e o2)", av.map((a) => a.id).join(",") === "o1,o2", av.map((a) => a.id));
  t("cancelada, sem romaneio, sem chegada, de outro fornecedor, recente e sem valor ficam de fora", !av.some((a) => ["o3", "o4", "o5", "o6", "o7", "o9"].includes(a.id)));
  t("compra de novembro com o mesmo valor de um item do mês não é avisada (já está na conta)", !av.some((a) => a.id === "o8"));
  t("referência estável = id do Cadastro de peças + romaneio sem zero à esquerda", av[0].ref === "cpc:o1:35001" && av[0].pagar === 750 && av[0].dias === 27, av[0]);
  const lan = pfReduz({ pf: pf0 }, { op: "pt_item_add", id: 2, cod: "35001", data: "2026-12-02", valor: 750 }).patch.pf;
  t("depois que o Financeiro lança o pedido (romaneio no código), o aviso some; nada foi lançado sozinho", comprasSemContaCorrente(lan, cpc, PT_FORN, { hoje: HOJE }).map((a) => a.id).join(",") === "o2" && pf0.pedidos.find((p) => p.id === 2).itens.length === 0); }

console.log("\n"+ok+" ok · "+falha+" falha(s)");
process.exit(falha ? 1 : 0);
