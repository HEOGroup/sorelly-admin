// Teste do acerto repetido do atendimento interno contado uma vez só na leitura (06/12/2026 · Pagamentos 2.0).
// Função testada: src/apps/montagem/domain/acertos-internos-unicos.js (pura, sem banco). Os casos copiam o formato real do módulo aci, com nomes inventados.
// Roda: node --import ./scripts/lib/alias-src.mjs scripts/testar-consolidado-interno-repetidos.mjs
import { acertosInternosUnicos, semAcertosRepetidos } from "@/apps/montagem/domain/acertos-internos-unicos";

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra ? " -> " + extra : "")); } };
const r2 = (n) => Math.round(n * 100) / 100;
const pg = (forma, valor, descricao) => ({ data: "2026-11-30", anexo: null, forma, valor, bandeira: "", parcelas: 1, descricao: descricao || "" });
// acerto do atendimento interno, como a tela grava (state/reducer.js, INT_ACERTO_REGISTRAR)
const ac = (id, o) => Object.assign({ id, internoId: "IRVRD1", rev: "Revendedora Um", rep: "Atendimento interno", origem: "interno", tipo: "acerto", data: "2026-11-30", hora: "15:37",
  vendaBruta: 3594, vendaLiquida: 3594, comissaoPct: 40, comissao: 1437.6, valorAcerto: 2156.4, valorDevido: 2156.4, valorFinal: 2156.4, totalAPagar: 2156.4, pendente: 0, multas: 0, abatidoDivida: 0, excedenteBrinde: 0,
  brindeNormal: 312, brindeSelect: 188, fatorPagamento: 1, faixa: { bb: 188, bn: 312, min: 2500, pct: 40 }, pagamentos: [pg("pix", 2156.4)], brindesLancados: [{ cat: "normal", codigo: "CL2805", origem: "nova", valor: 168 }],
  assinatura: "/api/arquivo/ar_x.png", formSnapshot: { vendaBruta: 3594 }, inicioTs: 1796060000000, fimTs: null, kitNovoOk: true }, o || {});
// as somas que a Visão geral faz por registro (components/interno-resumo.js › resumoInterno)
const somas = (l) => { const a = l.filter((r) => r.origem === "interno" && r.tipo === "acerto"); return { n: a.length, vendido: r2(a.reduce((s, r) => s + (r.vendaLiquida != null ? r.vendaLiquida : r.vendaBruta), 0)), faturado: r2(a.reduce((s, r) => s + (r.valorDevido != null ? r.valorDevido : r.valorAcerto), 0)),
  pago: r2(a.reduce((s, r) => s + (r.pagamentos || []).filter((p) => p.forma !== "acerto_loja").reduce((x, p) => x + (p.valor || 0), 0), 0)) }; };

console.log("\n1) REPETIDO: o mesmo atendimento gravado 5 vezes (caso real de 30/11: só mudam hora, assinatura, nome da conta e formulário)");
const cinco = [ac("AC1796064103228", { hora: "15:41", assinatura: null, pagamentos: [pg("pix", 2156.4, "CNPJ 34 · Sorelly Atacadista · Safra 34")], formSnapshot: { vendaBruta: 3594, x: 1 } }),
  ac("AC1796064071892", { hora: "15:41", assinatura: null, fimTs: 1796064072000 }), ac("AC1796064069083", { hora: "15:41" }), ac("AC1796063911723", { hora: "15:38" }), ac("AC1796063854780")];
const c5 = acertosInternosUnicos(cinco), antes5 = somas(cinco), depois5 = somas(c5.lista);
t("5 registros viram 1 na lista que conta", c5.lista.length === 1, String(c5.lista.length));
t("fica o primeiro registro gravado", c5.lista[0].id === "AC1796063854780" && c5.repetidos[0].fica === "AC1796063854780", c5.lista[0].id);
t("os outros 4 saem em repetidos (nada some sem aviso)", c5.repetidos.length === 1 && c5.repetidos[0].saem.length === 4 && c5.repetidos[0].internoId === "IRVRD1");
t("não é caso de valores diferentes", c5.diferentes.length === 0);
t("antes somava 5 vezes: venda R$ 17.970,00 e acerto R$ 10.782,00", antes5.n === 5 && antes5.vendido === 17970 && antes5.faturado === 10782 && antes5.pago === 10782, JSON.stringify(antes5));
t("depois soma uma vez: venda R$ 3.594,00 e acerto R$ 2.156,40", depois5.n === 1 && depois5.vendido === 3594 && depois5.faturado === 2156.4 && depois5.pago === 2156.4, JSON.stringify(depois5));
t("a lista recebida não muda (nada é apagado)", cinco.length === 5 && cinco[0].id === "AC1796064103228");
t("o registro que fica é o mesmo objeto (não é cópia alterada)", c5.lista[0] === cinco[4]);
const dois = [ac("AC2", { internoId: "IRVRD2", rev: "Revendedora Dois" }), ac("AC1", { internoId: "IRVRD2", rev: "Revendedora Dois" })];
t("2 registros idênticos (só o código muda) viram 1", semAcertosRepetidos(dois).length === 1 && semAcertosRepetidos(dois)[0].id === "AC1");
t("pagamentos na ordem trocada continuam iguais", semAcertosRepetidos([ac("AC1", { pagamentos: [pg("pix", 485), pg("pix", 429)], valorAcerto: 914 }), ac("AC2", { pagamentos: [pg("pix", 429), pg("pix", 485)], valorAcerto: 914 })]).length === 1);

console.log("\n2) PARECIDO, MAS DIFERENTE: mesmo atendimento com diferença real de valor (não é repetido, os dois continuam contando)");
// caso real de 13/11: o segundo registro não tem o pagamento de R$ 8,00 em dinheiro e ficou com pendente de R$ 8,00
const s1 = ac("AC1794593627897", { internoId: "IRVRD3", rev: "Revendedora Tres", data: "2026-11-13", vendaBruta: 1271, vendaLiquida: 1271, comissaoPct: 35, valorAcerto: 826.15, valorDevido: 826.15, valorFinal: 826.15, totalAPagar: undefined, pendente: 0, excedenteBrinde: 8, pagamentos: [pg("dinheiro", 180), pg("pix", 646.15), pg("dinheiro", 8)] });
const s2 = ac("AC1794595310032", { internoId: "IRVRD3", rev: "Revendedora Tres", data: "2026-11-13", vendaBruta: 1271, vendaLiquida: 1271, comissaoPct: 35, valorAcerto: 826.15, valorDevido: 826.15, valorFinal: 826.95, totalAPagar: undefined, pendente: 8, multas: 0.8, abatidoDivida: 8, excedenteBrinde: 45, pagamentos: [pg("dinheiro", 180), pg("pix", 646.15)] });
const cs = acertosInternosUnicos([s2, s1]);
t("pagamento a menos e pendente diferente: os 2 ficam", cs.lista.length === 2 && cs.repetidos.length === 0);
t("o caso sai em diferentes, com os dois códigos, para decisão", cs.diferentes.length === 1 && cs.diferentes[0].ids.length === 2 && cs.diferentes[0].ids.indexOf("AC1794593627897") >= 0 && cs.diferentes[0].ids.indexOf("AC1794595310032") >= 0);
// caso real de 30/11: mesmos pagamentos, total a pagar diferente (R$ 936,00 x R$ 977,20)
const cm = acertosInternosUnicos([ac("AC1", { totalAPagar: 936 }), ac("AC2", { totalAPagar: 977.2 })]);
t("só o total a pagar muda: não é repetido", cm.lista.length === 2 && cm.diferentes.length === 1);
t("diferença de 1 centavo no valor do acerto: não é repetido", semAcertosRepetidos([ac("AC1"), ac("AC2", { valorAcerto: 2156.41 })]).length === 2);
t("mesmo valor, forma diferente (pix x crédito): não é repetido", semAcertosRepetidos([ac("AC1"), ac("AC2", { pagamentos: [pg("credito", 2156.4)] })]).length === 2);
t("mesmo valor e forma, parcelas diferentes: não é repetido", semAcertosRepetidos([ac("AC1", { pagamentos: [Object.assign(pg("credito", 2156.4), { parcelas: 1 })] }), ac("AC2", { pagamentos: [Object.assign(pg("credito", 2156.4), { parcelas: 3 })] })]).length === 2);
t("campo de valor que só um dos dois tem: não é repetido", semAcertosRepetidos([ac("AC1"), ac("AC2", { cobrancasAParte: 22 })]).length === 2);
t("brinde lançado diferente: não é repetido", semAcertosRepetidos([ac("AC1"), ac("AC2", { brindesLancados: [{ cat: "normal", codigo: "CL2805", origem: "nova", valor: 96 }] })]).length === 2);
t("faixa de comissão diferente: não é repetido", semAcertosRepetidos([ac("AC1"), ac("AC2", { faixa: { bb: 144, bn: 196, min: 1500, pct: 40 } })]).length === 2);
t("mesmo código de atendimento em outro dia (código reaproveitado no mês seguinte): não é repetido", semAcertosRepetidos([ac("AC1"), ac("AC2", { data: "2026-12-30" })]).length === 2);
t("mesmo código de atendimento com outra revendedora: não é repetido", semAcertosRepetidos([ac("AC1"), ac("AC2", { rev: "Outra Pessoa" })]).length === 2);
t("3 registros, 2 iguais e 1 diferente: ficam 2 e o caso vai para decisão", (() => { const r = acertosInternosUnicos([ac("AC3", { totalAPagar: 2200 }), ac("AC2"), ac("AC1")]); return r.lista.length === 2 && r.repetidos.length === 1 && r.repetidos[0].fica === "AC1" && r.diferentes.length === 1; })());

console.log("\n3) NORMAL: lista sem repetição passa como está");
const normal = [ac("AC9", { internoId: "IRVRD9", rev: "Nove" }), ac("AC8", { internoId: "IRVRD8", rev: "Oito" }), { id: "acerto-rep-1", tipo: "acerto", origem: "app", rep: "Bruna", rev: "Sete", kitId: "K1", valorAcerto: 500, pagamentos: [pg("pix", 500)] },
  { id: "acerto-rep-2", tipo: "acerto", origem: "app", rep: "Bruna", rev: "Sete", kitId: "K1", valorAcerto: 500, pagamentos: [pg("pix", 500)] }, { id: "E1", tipo: "entrega", internoId: "IRVRD9", rev: "Nove" }];
const cn = acertosInternosUnicos(normal);
t("nada sai e a ordem é a mesma", cn.lista.length === 5 && cn.lista.every((r, i) => r === normal[i]) && cn.repetidos.length === 0 && cn.diferentes.length === 0);
t("sem repetição devolve a própria lista (não cria outra)", cn.lista === normal);
t("acerto de representante nunca entra na comparação (mesmo kit e mesmos valores ficam os 2)", cn.lista.filter((r) => r.origem === "app").length === 2);
t("registro que não é acerto, com o mesmo atendimento, fica", cn.lista.some((r) => r.id === "E1"));
t("acerto cancelado ou apagado não disputa com o que vale", (() => { const l = [ac("AC1", { cancelado: true }), ac("AC2"), ac("AC3", { _apagado: true })]; const r = acertosInternosUnicos(l); return r.lista.length === 3 && r.repetidos.length === 0; })());
t("lista vazia, nula ou com item nulo não quebra", acertosInternosUnicos([]).lista.length === 0 && acertosInternosUnicos(null).lista.length === 0 && semAcertosRepetidos([null, ac("AC1")]).length === 2);
t("ordem dos que ficam é a da lista recebida", (() => { const l = [ac("AC5", { internoId: "B", rev: "B" }), ac("AC2"), ac("AC4", { internoId: "C", rev: "C" }), ac("AC1")]; return semAcertosRepetidos(l).map((r) => r.id).join(",") === "AC5,AC4,AC1"; })());
t("chamar duas vezes dá o mesmo resultado", (() => { const a = semAcertosRepetidos(cinco), b = semAcertosRepetidos(a); return a.length === 1 && b.length === 1 && a[0] === b[0]; })());

console.log("\n4) RECRIADO pelo lote (scripts/aplicar-lote-aci.mjs) junto com o original que ficou no navegador de quem atendeu");
// o recriado traz só o que estava guardado no atendimento: não tem total a pagar, excedente, abatimento, memória nem assinatura
const original = ac("AC1796130000000", { internoId: "IRVRD4", rev: "Quatro", data: "2026-12-01", totalAPagar: 2188.4, excedenteBrinde: 32, cobrancasAParte: 0 });
const recriado = (o) => { const r = ac("ACRIRVRD4", Object.assign({ internoId: "IRVRD4", rev: "Quatro", data: "2026-12-01", hora: "", assinatura: null, recriado: { lote: "aci-teste", fonte: "int:i_IRVRD4" } }, o || {})); delete r.totalAPagar; delete r.excedenteBrinde; delete r.abatidoDivida; return r; };
const cr = acertosInternosUnicos([recriado(), original]);
t("original + recriado com os mesmos valores: conta só o original", cr.lista.length === 1 && cr.lista[0].id === "AC1796130000000" && cr.repetidos[0].saem[0] === "ACRIRVRD4");
t("recriado sozinho fica (é o único registro do atendimento)", semAcertosRepetidos([recriado()]).length === 1);
const cd = acertosInternosUnicos([recriado({ valorAcerto: 2000 }), original]);
t("recriado com valor diferente do original: os 2 ficam e o caso vai para decisão", cd.lista.length === 2 && cd.diferentes.length === 1);
t("recriado com pagamento diferente do original: os 2 ficam", semAcertosRepetidos([recriado({ pagamentos: [pg("credito", 2156.4)] }), original]).length === 2);

console.log("\n" + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
