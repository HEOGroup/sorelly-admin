// Teste da regularização em lote e do direcionamento automático pelo CNPJ do link (05/12/2026). Só funções puras, sem banco. Uso: node scripts/testar-regularizacao-lote.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true, fsCache: false, moduleCache: false });
const R = await jiti.import("@/apps/montagem/domain/regularizacao-lote");
const { dpPlanoLinkCnpj, REGRAS_CNPJ } = await jiti.import("@/apps/montagem/domain/direcionamento-cnpj");
const { pfReduz } = await jiti.import("@/apps/montagem/domain/pf");
let ok = 0, falha = 0;
const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("  FALHA " + n + (x ? " -> " + x : "")); } };
const comp = { url: "/api/arquivo/ar_aaa.jpg", nome: "a.jpg" };
// ── solicitação repetida
const lf = { id: "LFR_PUK1", repAcertoId: "AC1", pedidoRep: "K1", linhas: [{ pid: "p1", tipo: "pagamento", forma: "pix", valor: 100, partes: [{ ok: false, valor: 100, descricao: "Pontual", comprovante: null }] }, { pid: "p2", tipo: "pagamento", forma: "pix", valor: 100, partes: [{ ok: false, valor: 100, descricao: "Pontual", comprovante: comp }] }] };
const dpA = { id: "dA", pid: "p1", kitId: "K1", status: "direcionado", divisoes: [{ destinoId: "x", valor: 100 }], comprovante: null };
const dpB = { id: "dB", pid: "p2", kitId: "K1", status: "direcionado", divisoes: [{ destinoId: "x", valor: 100 }], comprovante: { nome: "a.jpg" } };
const lfK = { ...lf, id: "LFR_PK1" };
const r = R.cancelarSolicitacaoRepetida(lfK, dpB, dpA, { ts: 1, motivo: "repetido" });
t("cancela o pedido repetido", r.ok && r.dp.status === "cancelado" && r.dp.duplicadoDe === "dA" && r.dp.tipoDuplicidade === "solicitacao");
t("guarda as divisões antigas", r.dp.divisoesAntes.length === 1 && r.dp.divisoes.length === 0);
t("comprovante passa para o pedido mantido", r.dpMantido.comprovante && r.dpMantido.comprovante.nome === "a.jpg" && r.dp.comprovanteMovidoPara === "dA");
t("a linha sai das contas e fica em cancelados", r.lf.linhas.length === 1 && r.lf.cancelados.length === 1 && r.lf.cancelados[0].pid === "p2" && r.lf.linhas[0].partes[0].comprovante);
t("não mexe no original", dpB.status === "direcionado" && lfK.linhas.length === 2);
const r2_ = R.cancelarSolicitacaoRepetida(r.lf, r.dp, r.dpMantido, { ts: 2, motivo: "repetido" });
t("repetir não faz nada (idempotente)", r2_.ok && r2_.igual);
t("recusa pedidos de acertos diferentes", !R.cancelarSolicitacaoRepetida(lfK, { ...dpB, kitId: "K2" }, dpA, { motivo: "x" }).ok);
// ── linha interna repetida
const lfI = { id: "LFI1", linhas: [{ tipo: "pagamento", valor: 10, partes: [{ ok: false, valor: 10 }] }, { tipo: "pagamento", valor: 10, partes: [{ ok: false, valor: 10 }] }, { tipo: "brinde", valor: 3, partes: [{ ok: false, valor: 3 }] }] };
const dpI = { id: "PI1", valor: 23, linhas: [0, 1, 2], partes: [{ valor: 10 }, { valor: 10 }, { valor: 3, brinde: true }], divisoes: [{ valor: 10 }, { valor: 10 }, { valor: 3 }] };
const ri = R.removerLinhaInternaRepetida(lfI, dpI, 1, { ts: 1, mantida: 0, motivo: "mesma linha" });
t("tira a linha repetida e refaz os índices", ri.ok && ri.lf.linhas.length === 2 && ri.dp.linhas.join() === "0,1" && ri.dp.valor === 13 && ri.dp.divisoes.length === 2 && ri.lf.cancelados.length === 1);
t("linha interna: idempotente", R.removerLinhaInternaRepetida(ri.lf, ri.dp, 1, { ts: 2, mantida: 0, motivo: "x" }).igual);
t("linha confirmada não sai", !R.removerLinhaInternaRepetida({ ...lfI, linhas: [{ ...lfI.linhas[0], partes: [{ ok: true, valor: 10 }] }, lfI.linhas[1]] }, dpI, 0, { motivo: "x" }).ok);
// ── comprovante de outra pessoa, espelho, conferido, confirmação
const rc = R.desvincularComprovante(lf, 1, 0, { ts: 1, pertenceA: "Outra", motivo: "valor da outra" });
t("tira o comprovante e guarda quem era", rc.ok && !rc.lf.linhas[1].partes[0].comprovante && rc.lf.linhas[1].partes[0].comprovanteRemovido[0].nome === "a.jpg");
t("sem comprovante: recusa", !R.desvincularComprovante(lf, 0, 0, { motivo: "x" }).ok);
const re = R.marcarEspelho({ id: "LFR_AC1" }, "LFR_PUK1", 1); t("espelho AC marcado", re.ok && re.lf.espelhoDe === "LFR_PUK1" && R.marcarEspelho(re.lf, "x", 2).igual);
const okLinha = (q) => (q.partes || []).every((p) => p.ok);
const rf = R.fecharConferido({ id: "L", finalizado: false, linhas: [{ partes: [{ ok: true }] }] }, okLinha, { ts: 5 });
t("fecha como o botão Conferir (finaliza + viaConfere)", rf.ok && rf.lf.conferido && rf.lf.finalizado && rf.lf.viaConfere && rf.lf.etapaComprovantes);
t("não fecha com linha pendente", !R.fecharConferido({ id: "L", linhas: [{ partes: [{ ok: false }] }] }, okLinha, {}).ok);
const rk = R.confirmarParteCompativel(lf, 1, 0, { estado: "compativel", achados: [{ t: "Valor confere" }], leitura: { valorCent: 10000, txid: "T" } }, { ts: 9 });
t("confirma só a parte e guarda a análise da IA", rk.ok && rk.lf.linhas[1].partes[0].ok && rk.lf.linhas[1].partes[0].confIa.estado === "compativel" && rk.lf.linhas[1].partes[0].confOrigem === "lote-autorizado" && !rk.lf.linhas[0].partes[0].ok);
t("confirmar: sem comprovante recusa; repetir é igual", !R.confirmarParteCompativel(lf, 0, 0, {}, {}).ok && R.confirmarParteCompativel(rk.lf, 1, 0, {}, {}).igual);

// ── conta do Pix corrigida (05/12/2026)
const lfC = { id: "LC", linhas: [{ tipo: "pagamento", valor: 10, partes: [{ ok: false, valor: 10, descricao: "CNPJ 34 · Sorelly Atacadista · Safra 34", comprovante: { url: "/x" } }] }] };
const dpC = { id: "DC", divisoes: [{ conta: "Safra 34", destinoId: "dmvpd070tudl", valor: 10 }] };
const rcc = R.corrigirContaPix(lfC, 0, 0, dpC, { ts: 1, descricao: "CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46", conta: "Sicredi Shopping 46", destinoId: "dmvpd070tmjg", motivo: "comprovante no CNPJ 46" });
t("corrige a conta na parte e no pedido", rcc.ok && rcc.lf.linhas[0].partes[0].descricao.includes("Shopping 46") && rcc.dp.divisoes[0].conta === "Sicredi Shopping 46" && rcc.dp.divisoes[0].destinoId === "dmvpd070tmjg");
t("guarda o histórico e não confirma", rcc.lf.linhas[0].partes[0].contaHist.length === 1 && rcc.lf.linhas[0].partes[0].contaHist[0].de.includes("Safra 34") && !rcc.lf.linhas[0].partes[0].ok);
t("conta: repetir não muda de novo", R.corrigirContaPix(rcc.lf, 0, 0, rcc.dp, { ts: 2, descricao: "CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46", conta: "Sicredi Shopping 46", destinoId: "dmvpd070tmjg" }).igual);
t("conta: parte inexistente recusa", !R.corrigirContaPix(lfC, 0, 5, dpC, { descricao: "x" }).ok);
// CNPJ mascarado do Sicredi (732850 = 46.873.285) vira conta do CNPJ 46
const { conferir } = await jiti.import("@/apps/montagem/domain/comprovante-conferir");
const L46 = { legivel: true, valor: 161, data: "2026-12-03", modalidade: "Pix", parcelas: 1, beneficiario: { doc: "***.732.850-**", nome: "SORELLY", banco: "Cooperativa de Crédito" }, banco_origem: "Itaú", txid: "E1", situacao: "Concluído" };
const c46 = conferir({ id: "a|0.0", arq: "a", valorCent: 16100, forma: "pix", descricao: "CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46", parcelas: 1 }, L46, [], {});
const c34 = conferir({ id: "a|0.0", arq: "a", valorCent: 16100, forma: "pix", descricao: "CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34", parcelas: 1 }, L46, [], {});
t("CNPJ mascarado 732850: bate com CNPJ 46", c46.estado === "compativel");
t("CNPJ mascarado 732850: não bate com CNPJ 34", c34.estado !== "compativel");
// CNPJ com posições conhecidas (05/12/2026: Amanda Aguiar, "34.***.***/0001-0*"): dígitos visíveis + Sicredi + modalidade escolhem a conta
const mkL = (doc, nome, banco) => ({ legivel: true, valor: 100, data: "2026-12-05", modalidade: "Pix", parcelas: 1, beneficiario: { doc, nome, banco }, banco_origem: "Nubank", txid: "E2", situacao: "Concluído" });
const cf = (L, desc) => conferir({ id: "a|0.0", arq: "a", valorCent: 10000, forma: "pix", descricao: desc, parcelas: 1 }, L, [], {});
const D34 = "CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34", D46 = "CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46", D59 = "CNPJ 59 · Serenity · Sicredi Serenity 59", D67 = "CNPJ 67 · Axis · Sicredi Axis 67";
const SIC = "COOP SICREDI CAMPOS GERAIS E GRANDE CURITIBA PR/SP";
t("máscara 34: bate com Sicredi 34", cf(mkL("34.***.***/0001-0*", "Sorelly", SIC), D34).estado === "compativel");
t("máscara 34: não bate com Sicredi 46", cf(mkL("34.***.***/0001-0*", "Sorelly", SIC), D46).estado !== "compativel");
t("máscara 34: não bate com Safra 34 (banco diferente)", cf(mkL("34.***.***/0001-0*", "Sorelly", SIC), "CNPJ 34 · Sorelly Atacadista · Safra 34").estado !== "compativel");
t("máscara 46: bate com Sicredi Shopping 46", cf(mkL("46.***.***/0001-**", "Sorelly", SIC), D46).estado === "compativel");
t("máscara 59: bate com Sicredi Serenity 59", cf(mkL("59.***.***/0001-**", "Sorelly", SIC), D59).estado === "compativel");
t("máscara 67: bate com Sicredi Axis 67", cf(mkL("67.***.***/0001-**", "Sorelly", SIC), D67).estado === "compativel");
t("máscara de outro CNPJ (99) vira destino externo", cf(mkL("99.***.***/0001-**", "Sorelly", SIC), D34).estado !== "compativel");
t("só 2 dígitos visíveis não identificam a conta", cf(mkL("34.***.***/****-**", "Sorelly", SIC), D34).estado !== "compativel");
t("filial diferente de 0001 não bate", cf(mkL("34.***.***/0002-**", "Sorelly", SIC), D34).estado !== "compativel");
// ── regra do link por CNPJ
const destinos = [{ id: "d59", ativo: true, tipo: "CNPJ", cnpjId: "59", nome: "CNPJ 59" }, { id: "d46", ativo: true, tipo: "CNPJ", cnpjId: "46", nome: "CNPJ 46" }];
const conta = (nome, saldo) => ({ conta: { nome, tipo: "PJ", bloqueada: false }, saldo });
const mkSc = (c59) => ({ saldosContas: { __teste: true, c59 } });
// a posição vem de saldos-contas; aqui trocamos por um sc mínimo compatível
const sc = await jiti.import("@/apps/montagem/domain/saldos-contas");
const base = sc.saldosContas0 ? sc.saldosContas0() : null;
t("regras: 34, 46, 59 e 67 ligados", ["34", "46", "59", "67"].every(c => REGRAS_CNPJ[c].ativa));
const pedido = { id: "r1", origem: "rep", status: "fila", forma: "pix", valor: 500, kitId: "K9", pid: "q1", revendedora: "Ana Teste", recebidoEm: Date.parse("2026-12-02T15:00:00"), partes: [{ forma: "pix", valor: 500 }], recebimentos: [] };
const lp = { meios: [{ id: "L59", cnpjId: "59" }, { id: "L46", cnpjId: "46" }], solicitacoes: [{ id: "S1", status: "pago", revendedora: "Ana Teste", meioId: "L59", valor: 100, dataAcerto: "2026-12-02", acertoId: "" }] };
const s0 = { dp: { pix: [pedido], auto: {} }, lancFin: [], lp, cp: { destinos }, saldosContas: null };
t("sem saldos: manual", !dpPlanoLinkCnpj(s0, "r1", "2026-12-04").ok);
t("regra desligada no painel: manual", !dpPlanoLinkCnpj({ ...s0, dp: { pix: [pedido], auto: { linkCnpj: false } } }, "r1", "2026-12-04").ok);
t("acerto sem link: manual", /sem link/i.test(dpPlanoLinkCnpj({ ...s0, lp: { ...lp, solicitacoes: [] } }, "r1", "2026-12-04").motivo));
t("link do CNPJ 46 (ligado): sem saldos continua manual, sem dizer \"não aprovada\"", (() => { const x = dpPlanoLinkCnpj({ ...s0, lp: { ...lp, solicitacoes: [{ ...lp.solicitacoes[0], meioId: "L46" }] } }, "r1", "2026-12-04"); return !x.ok && !/não aprovada/.test(x.motivo); })());
t("dois CNPJs nos links: manual", /diferentes/.test(dpPlanoLinkCnpj({ ...s0, lp: { ...lp, solicitacoes: [lp.solicitacoes[0], { ...lp.solicitacoes[0], id: "S2", meioId: "L46", valor: 50 }] } }, "r1", "2026-12-04").motivo));
t("pedido já direcionado: nada", !dpPlanoLinkCnpj({ ...s0, dp: { pix: [{ ...pedido, status: "direcionado" }], auto: {} } }, "r1", "2026-12-04").ok);
t("Pix com cartão junto: nada", !dpPlanoLinkCnpj({ ...s0, dp: { pix: [{ ...pedido, partes: [{ forma: "pix", valor: 400 }, { forma: "maquininha", valor: 100 }] }], auto: {} } }, "r1", "2026-12-04").ok);
// ── Negociações: reabrir tira o abatimento com comprovante e reconfirmar não duplica
const pf = { seq: { L: 10, mqP: 1 }, lancamentos: [{ id: 1, origemPix: "dX#0", fornId: 1, valor: 100, aguardaComp: false, arqNome: "c.jpg", chave: "1|2026-12-10", data: "2026-12-01" }, { id: 2, origemPix: "dX#1", fornId: 1, valor: 50, aguardaComp: true, chave: "1|2026-12-10", data: "2026-12-01" }, { id: 3, fornId: 1, valor: 7, chave: "1|2026-12-10", data: "2026-12-01", revendedora: "Manual" }], mqPassadas: [], pedidos: [], pagamentos: [], acertos: [], fornecedores: [{ id: 1, nome: "F" }], janelas: [] };
try {
  const sd = { pf: JSON.parse(JSON.stringify(pf)) };
  const d1 = pfReduz(sd, { op: "pix_dir_desfaz", id: "dX", por: "teste" });
  const l = (d1.patch && d1.patch.pf ? d1.patch.pf : sd.pf).lancamentos;
  t("reabrir: com comprovante vira retirado (não apaga)", l.find((x) => x.id === 1).retirado === true && l.find((x) => x.id === 1).retiradoMotivo === "reabertura" && l.find((x) => x.id === 1).hist.length === 1);
  t("reabrir: sem comprovante sai da lista; manual fica", !l.find((x) => x.id === 2) && !!l.find((x) => x.id === 3));
  const sd2 = { pf: d1.patch && d1.patch.pf ? d1.patch.pf : sd.pf };
  const d2 = pfReduz(sd2, { op: "pix_dir", itens: [{ origemPix: "dX#0", fornId: 1, valor: 100, data: "2026-12-01", revendedora: "Y", por: "teste" }] });
  const l2 = (d2.patch && d2.patch.pf ? d2.patch.pf : sd2.pf).lancamentos;
  t("confirmar de novo: o mesmo lançamento volta a abater, sem duplicar", l2.filter((x) => x.origemPix === "dX#0").length === 1 && !l2.find((x) => x.id === 1).retirado, JSON.stringify(l2.filter((x) => x.origemPix === "dX#0")).slice(0, 160));
} catch (e) { t("pf: execução", false, String(e.stack).split(String.fromCharCode(10)).slice(0, 4).join(" | ").slice(0, 500)); }
console.log(falha ? "FALHOU: " + falha + " (ok " + ok + ")" : "OK " + ok);
process.exit(falha ? 1 : 0);
