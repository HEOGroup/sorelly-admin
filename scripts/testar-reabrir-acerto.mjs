// Teste da REABERTURA DO ACERTO (05/12/2026; 07/12/2026: reabertura completa por 60 minutos). Uso: node scripts/testar-reabrir-acerto.mjs   (saída 1 = alguma conferência falhou)
// Não toca no banco: regras puras (domain/reabrir-acerto.js, server/rep-reabrir.js, server/rep-gravar.js) e o reducer da tela com o estado de exemplo, em memória.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { motivoDeNaoReabrir } = await jiti.import("@/server/rep-reabrir");
const { consumirCreditos } = await jiti.import("@/server/rep-gravar");
const R = await jiti.import("@/apps/montagem/domain/reabrir-acerto");
const { usarLinksNoAcerto } = await jiti.import("@/apps/montagem/domain/link-pagamento");
const { faltaDe } = await jiti.import("@/apps/montagem/domain/comissoes");
const { FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer"); const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");

let falhas = 0;
const confere = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? "OK    " : "FALHOU") + " · " + nome + (ok ? "" : "  → obtido " + JSON.stringify(obtido) + ", esperado " + JSON.stringify(esperado)));
};
const status = (r) => (r ? r.status : null);
const MIN = 60000, T0 = Date.parse("2026-12-07T16:14:34.000Z"), iso = (t) => new Date(t).toISOString();

console.log("\n1. Regra de quem pode reabrir e do prazo de 60 minutos");
const bianca = { rep: "Edlaine", rev: "Bianca Canute de Souza", repCod: "CX", tipo: "acerto", kitId: "U1796171096734", pagamentos: [], pendente: 2273.4, recusouNegociar: true, abatidoDivida: 0, garantiaUsada: 0, creditosGarantiaUsados: [], recebimento: null, recebidoEm: iso(T0) };
const cods = ["CX"], comPag = Object.assign({}, bianca, { pagamentos: [{ pid: "p1", forma: "pix", valor: 100 }], abatidoDivida: 50, garantiaUsada: 30, creditosGarantiaUsados: ["CG1"] });
confere("5 minutos depois, sem pagamento: pode", motivoDeNaoReabrir(bianca, {}, { status: "acertado" }, cods, false, T0 + 5 * MIN), null);
confere("5 minutos depois, com pagamento, dívida abatida e crédito de garantia: pode", motivoDeNaoReabrir(comPag, {}, {}, cods, false, T0 + 5 * MIN), null);
confere("59 minutos depois: pode", motivoDeNaoReabrir(comPag, {}, {}, cods, false, T0 + 59 * MIN), null);
confere("60 minutos depois: recusa 409", status(motivoDeNaoReabrir(comPag, {}, {}, cods, false, T0 + 60 * MIN)), 409);
confere("61 minutos depois: recusa 409", status(motivoDeNaoReabrir(bianca, {}, {}, cods, false, T0 + 61 * MIN)), 409);
confere("faltam 55 minutos aos 5 minutos", R.minutosParaReabrir(bianca, T0 + 5 * MIN), 55);
confere("falta 1 minuto aos 59 minutos", R.minutosParaReabrir(bianca, T0 + 59 * MIN), 1);
confere("aos 60 minutos o prazo acabou", R.minutosParaReabrir(bianca, T0 + 60 * MIN), -1);
confere("registro antigo sem carimbo: a hora vem do código do acerto", R.minutosParaReabrir({ id: "AC" + T0 }, T0 + 10 * MIN), 50);
confere("de outra representante: recusa 403", status(motivoDeNaoReabrir(bianca, {}, {}, ["FX"], false, T0 + MIN)), 403);
confere("Diretoria, fora do prazo: pode", motivoDeNaoReabrir(bianca, {}, {}, [], true, T0 + 600 * MIN), null);
confere("agendamento já conferiu: recusa 409", status(motivoDeNaoReabrir(bianca, { recebimento: { ok: true } }, {}, cods, false, T0 + MIN)), 409);
confere("agendamento começou a conferir: recusa 409", status(motivoDeNaoReabrir(bianca, { recebimento: { inicioTs: 1 } }, {}, cods, false, T0 + MIN)), 409);
confere("financeiro já conferiu: recusa 409", status(motivoDeNaoReabrir(bianca, { fin: { ok: 1 } }, {}, cods, false, T0 + MIN)), 409);
confere("kit novo já entregue: recusa 409", status(motivoDeNaoReabrir(bianca, {}, { kitNovoEntregue: true }, cods, false, T0 + MIN)), 409);
confere("reposição já entregue: recusa 409", status(motivoDeNaoReabrir(bianca, {}, { reposicaoEntregue: true }, cods, false, T0 + MIN)), 409);

console.log("\n2. A janela não reinicia e o registro é o mesmo");
const cancelado = Object.assign({}, comPag, { primeiraFinalizacaoEm: iso(T0), cancelado: { em: iso(T0 + 10 * MIN), reaberto: true }, reaberturas: [{ em: iso(T0 + 10 * MIN), por: "Edlaine", antes: R.resumoParaHistorico(comPag) }] });
const refeito = R.carimbarRefinalizacao(Object.assign({}, comPag, { pendente: 0, pagamentos: [{ pid: "p1", forma: "pix", valor: 99.8 }, { pid: "p2", forma: "dinheiro", valor: 0.2 }], primeiraFinalizacaoEm: iso(T0 + 30 * MIN), reaberturas: [] }), cancelado, iso(T0 + 30 * MIN));
confere("finalizado de novo: o registro volta a valer (sem cancelado)", refeito.cancelado, undefined);
confere("a primeira finalização não muda (a tela não consegue trocar)", refeito.primeiraFinalizacaoEm, iso(T0));
confere("o histórico guarda antes e depois", [refeito.reaberturas.length, refeito.reaberturas[0].antes.pagamentos.length, refeito.reaberturas[0].depois.pagamentos.length, refeito.reaberturas[0].refinalizadoEm], [1, 1, 2, iso(T0 + 30 * MIN)]);
confere("reaberto de novo aos 45 minutos: pode", motivoDeNaoReabrir(refeito, {}, {}, cods, false, T0 + 45 * MIN), null);
confere("reaberto de novo aos 61 minutos (31 depois da 2ª finalização): recusa 409", status(motivoDeNaoReabrir(refeito, {}, {}, cods, false, T0 + 61 * MIN)), 409);

console.log("\n3. Dívida anterior abatida: sai do acerto antigo ao reabrir");
const antigo = { id: "ACANT", tipo: "acerto", rev: "X", pagamentos: [{ forma: "pix", valor: 300 }, { forma: "pix", valor: 50, extra: true, deAcerto: "ACNOVO" }, { forma: "pix", valor: 20, extra: true, deAcerto: "ACOUTRO" }],
  dividaManual: { valor: 100, pago: 70, pagamentos: [{ valor: 40, deAcerto: "ACNOVO" }, { valor: 30, deAcerto: "ACOUTRO" }] } };
const limpo = R.semAbatimentoDe(antigo, "ACNOVO");
confere("só o abatimento deste acerto sai", limpo.pagamentos.map((p) => p.valor), [300, 20]);
confere("dívida manual: baixa deste acerto desfeita", [limpo.dividaManual.pago, limpo.dividaManual.pagamentos.length], [30, 1]);
confere("acerto sem abatimento deste código não muda", R.semAbatimentoDe(antigo, "ACZZZ") === antigo, true);

console.log("\n4. Crédito de garantia: consome uma vez só");
const creds0 = [{ id: "CG1", em: 1, revendedora: "X", valor: 100, usado: null }, { id: "CG2", em: 2, revendedora: "X", valor: 40, usado: null }];
const soma = (l) => Math.round(l.reduce((t, c) => t + c.valor, 0) * 100) / 100, livres = (l) => Math.round(l.filter((c) => !c.usado).reduce((t, c) => t + c.valor, 0) * 100) / 100;
const c1 = consumirCreditos(creds0, ["CG1", "CG2"], 60, { em: 1, kitId: "K1", acertoId: "AC1", por: "t" }, 10);
confere("1ª finalização usa R$ 60,00 e sobram R$ 80,00 livres", [soma(c1.creditos), livres(c1.creditos)], [140, 80]);
confere("finalizar de novo SEM reabrir não consome outra vez", consumirCreditos(c1.creditos, ["CG1", "CG2"], 60, { em: 2, kitId: "K1", acertoId: "AC1", por: "t" }, c1.seq), null);
const lib = R.liberarCreditosDoAcerto(c1.creditos, "AC1", "K1", 5);
confere("reabrir devolve os R$ 140,00 livres", [lib.mudou, soma(lib.creditos), livres(lib.creditos)], [true, 140, 140]);
const c2 = consumirCreditos(lib.creditos, lib.creditos.map((c) => String(c.id)), 90, { em: 3, kitId: "K1", acertoId: "AC1", por: "t" }, c1.seq);
confere("acerto corrigido usa R$ 90,00: total continua R$ 140,00 e sobram R$ 50,00", [soma(c2.creditos), livres(c2.creditos)], [140, 50]);
confere("crédito de outro acerto não é liberado", R.liberarCreditosDoAcerto(c1.creditos, "ACX", "KX", 5).mudou, false);

console.log("\n5. Link de pagamento: volta a ficar disponível e é usado uma vez");
const lp0 = { solicitacoes: [{ id: "L1", status: "pago", valor: 300, pagoEm: "2026-12-07", historico: [] }, { id: "L2", status: "pago", valor: 100, acertoId: "ACOUTRO", historico: [] }] };
const lp1 = usarLinksNoAcerto(lp0, [{ linkSolId: "L1", valor: 300 }], "AC1", "2026-12-07 13:00", "X");
confere("1ª finalização marca o link", lp1 && lp1.solicitacoes[0].acertoId, "AC1");
const lp2 = R.liberarLinksDoAcerto(lp1, "AC1", 1, "X");
confere("reabrir libera só o link deste acerto", [lp2.solicitacoes[0].acertoId, lp2.solicitacoes[1].acertoId], [undefined, "ACOUTRO"]);
const lp3 = usarLinksNoAcerto(lp2, [{ linkSolId: "L1", valor: 250 }], "AC1", "2026-12-07 13:30", "X");
confere("acerto corrigido marca de novo, com o valor novo", lp3 && [lp3.solicitacoes[0].acertoId, lp3.solicitacoes[0].usadoValor], ["AC1", 250]);

console.log("\n6. Tela (reducer): finalizar, reabrir e finalizar de novo = o MESMO acerto, sem duplicar");
const pg = (pid, valor) => ({ pid, forma: "pix", valor, parcelas: 1, data: "2026-12-07", descricao: "", anexo: { nome: "c.jpg", tipo: "image/jpeg", dados: "/api/arquivo/x.jpg", tamanho: 1 } });
const REV = "Revendedora de teste";
let s = inicial(); s = Object.assign({}, s, { kits: [{ id: "KT-A", rev: REV, status: "entregue", remarcacoesLista: [], vendas: [] }, { id: "KT-B", rev: REV, status: "entregue", remarcacoesLista: [], vendas: [] }].concat(s.kits || []) });
const fA = Object.assign({}, FORM_ACERTO_VAZIO, { vendaBruta: 2000, pagamentos: [pg("pA", 500)], recusouNegociar: true });
s = reducer(s, { type: "ACERTO_REGISTRAR", id: "KT-A", vendaBruta: 2000, pagamentos: fA.pagamentos, formSnapshot: fA, recusouNegociar: true });
const regA0 = (s.acertosConsignado || []).find((x) => x.kitId === "KT-A");
if (!regA0 || !(faltaDe(regA0) > 0)) { falhas++; console.log("FALHOU · preparo: o acerto antigo deveria ficar com dívida"); }
else {
  const dividaA = faltaDe(regA0), total0 = s.acertosConsignado.length;
  const fB = Object.assign({}, FORM_ACERTO_VAZIO, { vendaBruta: 2000, pagamentos: [pg("pB", 1500)], recusouNegociar: true });
  s = reducer(s, { type: "ACERTO_REGISTRAR", id: "KT-B", vendaBruta: 2000, pagamentos: fB.pagamentos, formSnapshot: fB, recusouNegociar: true });
  const regB1 = s.acertosConsignado.find((x) => x.kitId === "KT-B"), regA1 = s.acertosConsignado.find((x) => x.kitId === "KT-A");
  if (!regB1) { falhas++; console.log("FALHOU · preparo: o segundo acerto não foi gravado"); }
  else {
    const abat = (r) => (r.pagamentos || []).filter((p) => p.deAcerto === regB1.id);
    confere("1ª finalização: um acerto novo", s.acertosConsignado.length - total0, 1);
    console.log("       (dívida antiga R$ " + dividaA + " · abatido na 1ª finalização R$ " + regB1.abatidoDivida + ")");
    // o servidor reabre: o registro sai da lista (cancelado), o kit volta a "não atendido" com a marca do acerto em edição. A cópia da tela AINDA traz o abatimento antigo (pior caso).
    s = Object.assign({}, s, { acertosConsignado: s.acertosConsignado.filter((x) => x.kitId !== "KT-B"),
      kits: s.kits.map((k) => { if (k.id !== "KT-B") return k; const n = Object.assign({}, k, { acertoReaberto: { id: regB1.id } }); delete n.status; delete n.acerto; delete n.acertoAssinado; return n; }) });
    const fB2 = Object.assign({}, fB, { pagamentos: [pg("pB", 1499.8), pg("pB2", 0.2)] });
    s = reducer(s, { type: "ACERTO_REGISTRAR", id: "KT-B", vendaBruta: 2000, pagamentos: fB2.pagamentos, formSnapshot: fB2, recusouNegociar: true });
    const regsB = s.acertosConsignado.filter((x) => x.kitId === "KT-B"), regB2 = regsB[0] || {}, regA2 = s.acertosConsignado.find((x) => x.kitId === "KT-A"), kB = s.kits.find((k) => k.id === "KT-B");
    confere("finalizado de novo: continua um acerto só para o kit", regsB.length, 1);
    confere("mesmo código do acerto", regB2.id, regB1.id);
    confere("total de acertos não cresceu", s.acertosConsignado.length - total0, 1);
    confere("pagamentos corrigidos (R$ 1.499,80 Pix + R$ 0,20)", (regB2.pagamentos || []).map((p) => [p.pid, p.valor]), [["pB", 1499.8], ["pB2", 0.2]]);
    confere("dívida antiga abatida no máximo UMA vez (sem duplicar)", abat(regA2).length, abat(regA1).length);
    confere("mesmo valor abatido e mesma dívida restante de antes", [regB2.abatidoDivida, faltaDe(regA2)], [regB1.abatidoDivida, faltaDe(regA1)]);
    confere("kit acertado e sem a marca de edição", [kB.status, kB.acertoReaberto], ["acertado", null]);
    s = reducer(s, { type: "ACERTO_REGISTRAR", id: "KT-B", vendaBruta: 2000, pagamentos: fB2.pagamentos, formSnapshot: fB2, recusouNegociar: true });
    confere("dois toques em Finalizar depois da correção: nada muda", s.acertosConsignado.filter((x) => x.kitId === "KT-B").length, 1);
  }
}

console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTUDO CERTO");
process.exit(falhas ? 1 : 0);
