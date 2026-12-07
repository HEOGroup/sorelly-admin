// Teste do lote dos acertos internos sem registro (06/12/2026 · Pagamentos 2.0). Funções puras de src/server/lote-aci.js, sem banco. Nomes inventados.
// Roda: node --import ./scripts/lib/alias-src.mjs scripts/testar-lote-aci.mjs
import { acertoDoAtendimento, provaDoVinculo, planoLoteAci, chaveDoRecriado, canon, SEM_CAMPOS } from "@/server/lote-aci";

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra ? " -> " + extra : "")); } };
const copia = (v) => JSON.parse(JSON.stringify(v));
const LOTE = { id: "aci-teste", criadoEm: "2026-12-06" };
// atendimento acertado como o módulo int guarda (caso real de 01/12: venda R$ 3.722,00, 40%, a pagar R$ 2.233,20 no Pix)
const atendimento = (o) => Object.assign({ id: "IRVRD1", nome: "Revendedora Um", data: "2026-12-01", hora: "09:00", tipo: "acerto", status: "acertado", atendeu: "Atendente", bipou: "Atendente", kitNovo: true, acertoAssinado: true, regraAntiga: false,
  inicioTs: 1796127458259, vendidasTotal: 48, vendaApp: 3722, regrasVersaoId: "rv1", remarcacoesLista: [], condicionais: [{ numero: "095740", cobrar: true }, { numero: "095741", cobrar: false }],
  acerto: { faixa: { bb: 188, bn: 312, min: 2500, pct: 40 }, multas: 0, comissao: 1488.8, pendente: 0, baseAcerto: 2233.2, valorFinal: 2233.2, comissaoPct: 40, valorAcerto: 2233.2, valorDevido: 2233.2, brindeNormal: 312, brindeSelect: 188, vendaLiquida: 3722, comissaoFinal: 1488.8, fatorPagamento: 1 },
  formSnapshot: { vendaBruta: 3722, garantia: 0, atrasoDias: 0, diasQuitacao: 0, recusouNegociar: false, brindes: [{ cat: "normal", codigo: "CL2805", origem: "nova", valor: 168 }], pagamentos: [{ data: "2026-12-01", anexo: null, forma: "pix", valor: 2233.2, bandeira: "", parcelas: 1, descricao: "" }, { forma: "", valor: 0 }], pecasBrinde: null, pecasTrocas: null, pecasProxCodigos: [], expositoresMarcados: [] } }, o || {});
const lancamento = (o) => Object.assign({ id: "LFIRVRD1", nome: "Revendedora Um", internoId: "IRVRD1", por: "Atendente", conferido: false, linhas: [{ tipo: "pagamento", forma: "pix", valor: 2233.2, isento: false, partes: [{ valor: 2233.2, descricao: "Conta" }] }, { tipo: "brinde", forma: "", valor: 32, isento: false, partes: [] }] }, o || {});
const item = (it) => ({ chave: chaveDoRecriado(it.id), internoId: it.id, chaveLf: "lf_LF" + it.id, nome: it.nome, valor: copia(acertoDoAtendimento(it, LOTE)) });
const base = () => { const it = atendimento(); return { aci: {}, int: { i_IRVRD1: it }, pag: { lf_LFIRVRD1: lancamento() }, lote: Object.assign({}, LOTE, { itens: [item(it)] }) }; };
const plano = (b) => planoLoteAci(b.aci, b.int, b.pag, b.lote);
const conta = (p) => p.aplicar.length + "/" + p.pular.length + "/" + p.conflito.length;

console.log("\n1) O registro recriado só tem o que o atendimento guarda");
const it0 = atendimento(), antes0 = canon(it0), r0 = acertoDoAtendimento(it0, LOTE);
t("código próprio e atendimento ligado", r0.id === "ACRIRVRD1" && r0.internoId === "IRVRD1" && chaveDoRecriado("IRVRD1") === "a_ACRIRVRD1");
t("revendedora, dia, origem e tipo vêm do atendimento", r0.rev === "Revendedora Um" && r0.data === "2026-12-01" && r0.origem === "interno" && r0.tipo === "acerto" && r0.rep === "Atendimento interno");
t("cálculo igual ao guardado (venda, %, valor do acerto)", r0.vendaLiquida === 3722 && r0.comissaoPct === 40 && r0.valorAcerto === 2233.2 && r0.valorDevido === 2233.2 && r0.pendente === 0 && r0.comissao === 1488.8);
t("venda bruta e brindes vêm do formulário", r0.vendaBruta === 3722 && r0.brindesLancados.length === 1 && r0.brindesLancados[0].codigo === "CL2805");
t("pagamentos do formulário, sem a linha vazia", r0.pagamentos.length === 1 && r0.pagamentos[0].forma === "pix" && r0.pagamentos[0].valor === 2233.2);
t("peças vendidas e condicionais cobradas", r0.pecasVendidas === 48 && r0.condicionaisSelecionadas.join(",") === "095740");
t("nenhum campo recalculado entra (total a pagar, excedente, abatimento, memória...)", SEM_CAMPOS.filter((c) => c !== "hora" && c !== "assinatura").every((c) => !(c in r0)), SEM_CAMPOS.filter((c) => c in r0).join(","));
t("hora vazia e assinatura nula (o atendimento não guarda); a marca de assinado fica", r0.hora === "" && r0.assinatura === null && r0.recriado.assinadoNoAtendimento === true);
t("marca de recriado com lote, fonte e campos que faltam", r0.recriado.lote === "aci-teste" && r0.recriado.fonte === "int:i_IRVRD1" && r0.recriado.semCampos.indexOf("totalAPagar") >= 0);
t("o atendimento não é alterado", canon(it0) === antes0);
t("montar duas vezes dá o mesmo registro", canon(acertoDoAtendimento(it0, LOTE)) === canon(r0));

console.log("\n2) Prova do vínculo");
t("mesmo atendimento, mesma revendedora, valores que fecham: provado", provaDoVinculo(atendimento(), lancamento()).ok);
t("brinde cobrado à parte no lançamento não atrapalha a prova", provaDoVinculo(atendimento(), lancamento()).motivos.length === 0);
t("atendimento não acertado: não provado", !provaDoVinculo(atendimento({ status: "agendado" }), lancamento()).ok);
t("atendimento que não é acerto (kit novo): não provado", !provaDoVinculo(atendimento({ tipo: "kit_novo" }), lancamento()).ok);
t("sem cálculo guardado: não provado", !provaDoVinculo(atendimento({ acerto: null }), lancamento()).ok);
t("sem formulário guardado: não provado", !provaDoVinculo(atendimento({ formSnapshot: null }), lancamento()).ok);
t("acerto com valor pendente: não provado (precisa do registro original)", !provaDoVinculo(atendimento({ acerto: Object.assign({}, atendimento().acerto, { pendente: 100 }) }), lancamento()).ok);
t("lançamento de outro atendimento: não provado", !provaDoVinculo(atendimento(), lancamento({ internoId: "IRVRD2" })).ok);
t("lançamento de outra revendedora: não provado", !provaDoVinculo(atendimento(), lancamento({ nome: "Outra Pessoa" })).ok);
t("nome com acento e caixa diferentes é a mesma revendedora", provaDoVinculo(atendimento({ nome: "Revendedôra  UM" }), lancamento()).ok);
t("valor do lançamento diferente em 1 centavo: não provado", !provaDoVinculo(atendimento(), lancamento({ linhas: [{ tipo: "pagamento", forma: "pix", valor: 2233.21, isento: false }] })).ok);
t("forma diferente (pix x crédito): não provado", !provaDoVinculo(atendimento(), lancamento({ linhas: [{ tipo: "pagamento", forma: "credito", valor: 2233.2, isento: false }] })).ok);
t("pagamento que não fecha com o valor do acerto: não provado", (() => { const a = atendimento(); a.formSnapshot = Object.assign({}, a.formSnapshot, { pagamentos: [{ forma: "pix", valor: 2000, parcelas: 1 }] }); return !provaDoVinculo(a, lancamento({ linhas: [{ tipo: "pagamento", forma: "pix", valor: 2000, isento: false }] })).ok; })());
t("lançamento apagado ou que não existe: não provado", !provaDoVinculo(atendimento(), lancamento({ _apagado: true })).ok && !provaDoVinculo(atendimento(), undefined).ok);
t("atendimento que não existe: não provado", !provaDoVinculo(undefined, lancamento()).ok);

console.log("\n3) Plano do lote: aplicar, pular, conflito");
const b1 = base(), p1 = plano(b1);
t("atendimento sem acerto no oficial: aplicar", conta(p1) === "1/0/0" && p1.aplicar[0].chave === "a_ACRIRVRD1" && p1.aplicar[0].valor.valorAcerto === 2233.2, conta(p1));
const b2 = base(); b2.aci[b2.lote.itens[0].chave] = copia(b2.lote.itens[0].valor);
t("rodar de novo depois de aplicado: pular (já aplicado)", conta(plano(b2)) === "0/1/0" && plano(b2).pular[0].motivo === "já aplicado", conta(plano(b2)));
const b3 = base(); b3.aci[b3.lote.itens[0].chave] = Object.assign(copia(b3.lote.itens[0].valor), { recebimento: { ok: true } });
t("registro do lote mexido depois na produção: pular e não tocar", conta(plano(b3)) === "0/1/0" && /mexido depois/.test(plano(b3).pular[0].motivo));
const b4 = base(); b4.aci.a_AC1796130000000 = { id: "AC1796130000000", internoId: "IRVRD1", tipo: "acerto", data: "2026-12-01", rev: "Revendedora Um", valorAcerto: 2233.2 };
t("o original chegou ao oficial (mesmo atendimento, mesmo dia): pular", conta(plano(b4)) === "0/1/0" && /já tem acerto gravado/.test(plano(b4).pular[0].motivo));
const b5 = base(); b5.aci.a_AC1790000000000 = { id: "AC1790000000000", internoId: "IRVRD1", tipo: "acerto", data: "2026-11-03", rev: "Revendedora Um" };
t("mesmo código de atendimento com acerto de outro dia: conflito", conta(plano(b5)) === "0/0/1");
const b6 = base(); b6.aci.a_AC1796130000000 = { id: "AC1796130000000", internoId: "IRVRD1", tipo: "acerto", data: "2026-12-01", cancelado: true };
t("acerto cancelado do mesmo atendimento não segura o lote: aplicar", conta(plano(b6)) === "1/0/0");
const b7 = base(); b7.int.i_IRVRD1 = atendimento({ status: "agendado" });
t("atendimento voltou para agendado no oficial: conflito", conta(plano(b7)) === "0/0/1");
const b8 = base(); b8.int.i_IRVRD1 = atendimento({ acerto: Object.assign({}, atendimento().acerto, { valorAcerto: 2300, valorDevido: 2300 }) });
t("cálculo do atendimento mudou no oficial: conflito", conta(plano(b8)) === "0/0/1");
const b9 = base(); b9.int.i_IRVRD1 = atendimento({ atendeu: "Outra" });
t("campo do atendimento mudou depois da preparação: conflito, com o campo", conta(plano(b9)) === "0/0/1" && /campos: por/.test(plano(b9).conflito[0].motivos[0]), JSON.stringify(plano(b9).conflito));
const b10 = base(); b10.pag.lf_LFIRVRD1 = lancamento({ _apagado: true });
t("lançamento apagado no oficial: conflito", conta(plano(b10)) === "0/0/1");
const b11 = base(); delete b11.int.i_IRVRD1;
t("atendimento sumiu do oficial: conflito", conta(plano(b11)) === "0/0/1");
const b12 = base(); b12.aci[b12.lote.itens[0].chave] = Object.assign(copia(b12.lote.itens[0].valor), { _apagado: true });
t("registro recriado foi apagado no oficial: conflito (não recria)", conta(plano(b12)) === "0/0/1");
const b13 = base(); b13.pag.lf_LFIRVRD1 = lancamento({ conferido: true, linhas: [{ tipo: "pagamento", forma: "pix", valor: 2233.2, isento: false, partes: [{ valor: 2233.2, descricao: "Outra conta", ok: true, comprovante: { url: "/api/arquivo/ar_x" } }] }] });
t("lançamento conferido depois (conta e comprovante mudaram, valor igual): aplicar", conta(plano(b13)) === "1/0/0");
const b14 = base(); b14.lote.itens.push(copia(b14.lote.itens[0]));
t("item repetido no lote: o segundo vira conflito", conta(plano(b14)) === "1/0/1");
const b15 = base(); b15.lote.itens[0].chave = "a_OUTRA";
t("item com chave que não é a do atendimento: conflito", conta(plano(b15)) === "0/0/1");
const b16 = base(), antes16 = canon(b16);
plano(b16);
t("o plano não altera o que recebeu", canon(b16) === antes16);
t("lote vazio ou nulo não quebra", conta(planoLoteAci({}, {}, {}, { itens: [] })) === "0/0/0" && conta(planoLoteAci(null, null, null, null)) === "0/0/0");

console.log("\n" + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
