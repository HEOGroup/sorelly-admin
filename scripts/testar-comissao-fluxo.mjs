// REGRA PROPOSTA de comissão pelo fluxo (23/12/2026): acerto + retorno + faturamento, proporcional ao recebido. Dados fictícios, em memória.
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-comissao-fluxo.mjs
const { comisEfetiva, analisar } = await import("@/apps/montagem/domain/comissoes"), { comissaoPeloFluxo, impactoPeloFluxo } = await import("@/apps/montagem/domain/comissao-fluxo");
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("FALHOU: " + n, x === undefined ? "" : JSON.stringify(x)); } };
const c = comisEfetiva({ comis: { pctPadrao: 8, reps: [{ nome: "Rep Teste", pct: 8, grupo: "A" }], exigirProm: true }, agend: {}, acertosConsignado: [] });
const AG = new Date("2026-12-23T12:00:00-03:00").getTime(), fin = { 0: { por: 27, ts: "2026-12-22T15:00:00Z", conta: "PIX" } };
const r = (o) => ({ id: "A1", tipo: "acerto", rep: "Rep Teste", rev: "Rev Teste", data: "2026-12-22", hora: "10:00", valorAcerto: 1000, valorDevido: 1000, vendaBruta: 1600, comissaoRepPct: 8, pagamentos: [{ forma: "pix", descricao: "PIX", valor: 1000 }], recebimento: { ok: true, em: "2026-12-22T14:00:00Z", prom: { ok: true, em: "2026-12-22T14:00:00Z" } }, fin, ...o });
const K = (ret, fat, prox) => ({ ret: { estado: ret }, fat: { estado: fat }, prox: { estado: prox || "nao-aplica" } }), f = (o, k) => comissaoPeloFluxo(c, r(o), k, AG);
let x = f({}, K("comprovado", "faturado")); t("tudo certo: libera 8% = 80,00, igual ao oficial", x.sit === "liberada" && x.proposta === 80 && x.oficial === 80 && x.diferenca === 0, x);
x = f({}, K("nao", "faturado")); t("sem retorno: bloqueada", x.sit === "bloqueada" && x.proposta === 0 && x.falta.join() === "Retorno" && x.oficial === 80, x);
x = f({}, K("comprovado", "aberto")); t("venda em aberto: bloqueada por faturamento", x.falta.join() === "Faturamento" && x.proposta === 0, x);
x = f({}, K("comprovado", "estornado")); t("venda estornada: bloqueada", x.proposta === 0 && x.falta.join() === "Faturamento");
x = f({}, null); t("sem consulta à DevMaster: não libera", x.proposta === 0 && x.falta.length === 2);
x = f({ pagamentos: [{ forma: "pix", valor: 333.33 }] }, K("comprovado", "faturado")); t("parcial: proporcional ao recebido (333,33 = 26,67)", x.proposta === 26.67 && x.retida === 53.33, x);
x = f({ fin: undefined }, K("comprovado", "faturado")); t("sem OK do Financeiro: nada libera, potencial 80,00", x.sit === "sem-recebimento" && x.proposta === 0 && x.potencial === 80, x);
x = f({ recebimento: { ok: true, em: "2026-12-22T14:00:00Z" } }, K("comprovado", "faturado")); t("promissória não assinada: só aviso", x.proposta === 80 && x.avisos.includes("Promissória não assinada") && x.oficial === 0, x);
x = f({ recebimento: {} }, K("comprovado", "faturado", "pendente")); t("pendência interna e Próximo mês: só aviso", x.proposta === 80 && x.avisos.length === 3, x);
x = f({ data: "2026-11-20" }, K("comprovado", "faturado")); t("novembro: pago no sistema anterior", x.sit === "anterior" && x.proposta === 0 && x.potencial === 0);
x = f({ data: "2026-12-03", recebimento: { ok: true, em: "2026-12-04T10:00:00Z" } }, K("comprovado", "faturado")); t("dezembro com data já passada: separado como retroativo", x.sit === "retroativa" && x.remessa === "2026-12-11", x);
x = f({ cancelado: true }, K("comprovado", "faturado")); t("cancelado não libera", x.sit === "cancelado" && x.proposta === 0);
x = f({ pagamentos: [{ forma: "acerto_loja", valor: 1000 }] }, K("comprovado", "faturado")); t("acerto com loja não é recebimento", x.proposta === 0 && x.potencial === 0);
x = f({ pagamentos: [{ forma: "pix", valor: 1500 }] }, K("comprovado", "faturado")); t("pagamento a mais não aumenta a comissão", x.proposta === 80);
const im = impactoPeloFluxo(c, [r({}), r({ id: "A2" }), r({ id: "A3", data: "2026-11-02" })], { A1: K("comprovado", "faturado"), A2: K("nao", "nao"), A3: K("comprovado", "faturado") }, AG); t("impacto soma só dezembro", im.total.n === 2 && im.total.total === 160 && im.total.proposta === 80 && im.total.oficial === 160, im.total);
const antes = JSON.stringify(r({})); const q = r({}); comissaoPeloFluxo(c, q, K("comprovado", "faturado"), AG); t("não altera o acerto nem o motor oficial", JSON.stringify(q) === antes && analisar(c, q).liberada === 80);
console.log(falha ? `${falha} FALHA(S), ${ok} ok` : `TUDO OK: ${ok} verificações`); process.exit(falha ? 1 : 0);
