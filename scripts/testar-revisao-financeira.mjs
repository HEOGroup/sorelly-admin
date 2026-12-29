// REVISÃO DO FINANCEIRO (29/12/2026): linhas da aba Revisão de Negociações, ações de resolução, desfazer, repetição, alvo alterado e permissão.
// Só memória, dados inventados: não abre banco, não grava. Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-revisao-financeira.mjs
globalThis.localStorage = globalThis.localStorage || { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location: { search: "" } };
const { pfReduz } = await import("@/apps/montagem/domain/pf");
const { linhasRevisao, resumoRevisao, podeRevisar, TIPO } = await import("@/apps/montagem/domain/revisao-financeira");
const { planoMaqUnica, REV } = await import("@/apps/montagem/domain/passada-identidade");
const { procurarMesmoPagamento, excecoesPix } = await import("@/apps/montagem/domain/pix-identidade");
const { DIRETORIA, BIPADORAS } = await import("@/apps/montagem/domain/equipe");

let ok = 0, falha = 0; const t = (n, c, x) => { if (c) { ok++; console.log("ok   ", n); } else { falha++; console.log("FALHA", n, x === undefined ? "" : JSON.stringify(x).slice(0, 500)); } };
const C = (x) => JSON.parse(JSON.stringify(x)), DIA = "2026-12-10", PODE = DIRETORIA[0].id, NAO = BIPADORAS[0].id || BIPADORAS[0];   // bipadora: sem o Financeiro
const passada = (id, v, o) => ({ id, data: DIA, rev: "Fulana Inventada", valor: v, band: "ELO", parc: "DÉBITO", maq: "Getnet", ...o });
const lanc = (id, fornId, v, o) => ({ id, chave: "", fornId, mes: "2026-12", limite: "2026-12-20", data: DIA, revendedora: "Beltrana Inventada", valor: v, conta: "Conta X", conferido: false, ...o });
const pf0 = () => ({ fornecedores: [{ id: 1, nome: "Fornecedor Um" }, { id: 2, nome: "Fornecedor Dois" }], pedidos: [], acertos: {}, pagamentos: [], tokensAcerto: {}, mqFech: { "2026-12": { bruto: 409, liquido: 380, parcelas: 3 } }, mqBaixas: [], mqDist: {}, ptSaldoIni: 0, ptBoleto: {}, ptAberto: {}, mqFornId: 1, seq: { L: 50, F: 3, P: 1, Pg: 1, mqP: 50, mqB: 1 },
  lancamentos: [lanc(10, 2, 300), lanc(11, 1, 300), lanc(12, 2, 80, { origemPix: "PINV9#0", vinculoPix: { origem: "PINV9#0", por: "arquivo", em: DIA, quem: "Robô" } })],
  pixRevisar: [{ origemPix: "PINV1#0", fornId: 2, valor: 300, data: DIA, revendedora: "Beltrana Inventada", motivo: "mesmo-valor-manual", lancs: [10], txt: "", em: DIA, por: "Fulano" }],
  mqPassadas: [passada(1, 109, { origemPix: "LF:LFI_INV_1#0" }), passada(2, 109, { origemPix: "LF:LFI_INV_1#2", revisar: REV.orfa }), passada(3, 70, { origemPix: "PINV2#0", maqPresumida: true }), passada(4, 121, { aviso: "Parecida com a passada nº 1 (mesmo nome, valor e data): conferir se não é a mesma" })],
  mqRetiradas: [passada(5, 55, { origemPix: "LF:LFI_INV_3#1", idt: "mu2:LFI_INV_3:d5500", retiradaEm: DIA, retiradaPor: "Automático", retiradaMotivo: REV.orfa })] });
const red = (pf, a, usuario) => pfReduz({ pf, usuario: usuario === undefined ? PODE : usuario }, { por: "Quem Revisa", ...a });
const acao = (pf, cod, n) => { const l = linhasRevisao(pf).filter((x) => x.cod === cod && x.acoes.length)[0], a = l.acoes[n || 0]; return { op: a.op, ...C(a.args) }; };
const bruto = (pf) => pf.mqPassadas.reduce((s, p) => s + Math.round(p.valor * 100), 0) / 100;

console.log("1) linhas");
let L = linhasRevisao(pf0()); const por = (c) => L.filter((x) => x.cod === c);
t("uma linha por caso: 6 no total", L.length === 6, L.map((x) => x.cod));
t("possível duplicidade de Pix: reservado, fornecedor certo, lançamento original", por("pixDup")[0].tipo === TIPO.pixDup && por("pixDup")[0].efeito === "Reservado, não abate" && por("pixDup")[0].fornecedor === "Fornecedor Dois" && por("pixDup")[0].lanc === "nº 10" && por("pixDup")[0].valor === 300 && /manual/.test(por("pixDup")[0].motivo));
t("Pix ligado a lançamento manual: já abate, uma vez", por("pixVinc")[0].efeito === "Já abate, uma vez" && por("pixVinc")[0].lanc === "nº 12" && por("pixVinc")[0].comp.tipo === "pf" && por("pixVinc")[0].acoes.length === 0);
t("passada para revisar: conta no bruto, com o motivo", por("mqRev")[0].motivo === REV.orfa && por("mqRev")[0].efeito === "Conta no bruto" && /nº 2/.test(por("mqRev")[0].lanc));
t("passada retirada: não conta no bruto", por("mqRet")[0].efeito === "Não conta no bruto" && por("mqRet")[0].valor === 55 && por("mqRet")[0].situacao === "Aberta");
t("adquirente presumida e aviso de parecida aparecem", por("mqPres").length === 1 && por("mqAviso").length === 1 && /Parecida/.test(por("mqAviso")[0].motivo));
t("comprovante só pela origem do próprio pagamento", por("pixDup")[0].comp.reg === "PINV1#0" && por("mqRev")[0].comp.reg === "LF:LFI_INV_1#2" && por("mqAviso")[0].comp === null);
t("resumo por tipo soma em centavos", resumoRevisao(pf0())[TIPO.pixDup].cent === 30000 && resumoRevisao(pf0())[TIPO.mqRet].n === 1);

console.log("2) permissão");
t("quem não é do Financeiro nem da direção não resolve", !podeRevisar(NAO) && podeRevisar(PODE));
let r = red(pf0(), acao(pf0(), "mqRev"), NAO); t("sem permissão: recusa e nada muda", !r.patch.pf && /Só o Financeiro/.test(r.msg), r.msg);

console.log("3) passada em revisão: conferida, manter");
r = red(pf0(), acao(pf0(), "mqRev")); let pfA = r.patch.pf, pA = pfA.mqPassadas.find((p) => p.id === 2);
t("limpa a marca, grava quem, quando, antes e depois", !pA.revisar && pA.revOk.revisar.por === "Quem Revisa" && !!pA.revOk.revisar.em && pA.hist[0].antes.indexOf(REV.orfa) > 0 && pA.hist[0].depois === "Conferida, mantida", pA);
t("o bruto não muda", bruto(pfA) === bruto(pf0()));
r = red(pfA, acao(pf0(), "mqRev")); t("repetir: recusa sem efeito", !r.patch.pf && /já foi conferida/.test(r.msg), r.msg);
const semMarcar = planoMaqUnica({ passadas: pfA.mqPassadas, lancFin: [{ id: "LFI_INV_1", internoId: "I1", nome: "Fulana Inventada", enviadoTs: 1, linhas: [{ tipo: "pagamento", forma: "debito", valor: 109, auto: "Maquininha única: já pago", enviada: true, partes: [{ descricao: "DÉBITO - GETNET - P", valor: 109 }] }] }], desde: "2026-11-01", dataDe: () => DIA });
t("a sincronização não marca de novo o que foi conferido", !semMarcar.reconc, semMarcar.reconc);
r = red(pfA, acao(pfA, "mqRev")); t("desfazer: volta para revisão", r.patch.pf.mqPassadas.find((p) => p.id === 2).revisar === REV.orfa && !r.patch.pf.mqPassadas.find((p) => p.id === 2).revOk);
{ const outro = pf0(); outro.mqPassadas[1].valor = 110; r = red(outro, acao(pf0(), "mqRev")); t("alvo alterado por outra pessoa (valor): recusa", !r.patch.pf && /mudou/.test(r.msg), r.msg); }
{ const outro = pf0(); outro.mqPassadas[1].revisar = REV.ambigua; r = red(outro, acao(pf0(), "mqRev")); t("alvo alterado por outra pessoa (motivo): recusa", !r.patch.pf && /mudou/.test(r.msg)); }
r = red(pf0(), acao(pf0(), "mqPres")); t("adquirente presumida conferida", !r.patch.pf.mqPassadas.find((p) => p.id === 3).maqPresumida && linhasRevisao(r.patch.pf).filter((x) => x.cod === "mqPres")[0].situacao === "Resolvida");
r = red(pf0(), acao(pf0(), "mqAviso")); t("aviso de parecida conferido: as duas passadas legítimas de mesmo valor continuam", r.patch.pf.mqPassadas.length === 4 && !r.patch.pf.mqPassadas.find((p) => p.id === 4).aviso && bruto(r.patch.pf) === 409);

console.log("4) passada retirada: restaurar");
r = red(pf0(), acao(pf0(), "mqRet")); let pfR = r.patch.pf, pR = pfR.mqPassadas.find((p) => p.id === 5);
t("volta para a lista com rastro e o bruto do mês acompanha", !!pR && !pR.retiradaEm && pR.restaurada.por === "Quem Revisa" && pfR.mqRetiradas.length === 0 && bruto(pfR) === 464 && pfR.mqFech["2026-12"].bruto === 464 && pfR.mqFech["2026-12"].liquido === 380, pfR.mqFech);
r = red(pfR, acao(pf0(), "mqRet")); t("repetir: recusa sem efeito", !r.patch.pf && /já foi restaurada/.test(r.msg), r.msg);
const semTirar = planoMaqUnica({ passadas: pfR.mqPassadas, lancFin: [{ id: "LFI_INV_3", internoId: "I3", nome: "Fulana Inventada", enviadoTs: 1, linhas: [] }], desde: "2026-11-01", dataDe: () => DIA });
t("a sincronização não retira de novo o que uma pessoa restaurou", !semTirar.reconc || !(semTirar.reconc.retirar || []).length, semTirar.reconc);
r = red(pfR, acao(pfR, "mqRet")); t("desfazer: sai de novo, bruto volta", r.patch.pf.mqPassadas.length === 4 && r.patch.pf.mqRetiradas.length === 1 && r.patch.pf.mqRetiradas[0].retiradaMotivo === REV.orfa && r.patch.pf.mqFech["2026-12"].bruto === 409);
{ const ja = pf0(); ja.mqPassadas.push(passada(9, 55, { origemPix: "LF:LFI_INV_3#1", idt: "x" })); r = red(ja, acao(pf0(), "mqRet")); t("a linha já recriou outra passada: não duplica", !r.patch.pf && /criaria uma cópia/.test(r.msg), r.msg); }
{ const leg = pf0(); leg.mqPassadas.push(passada(5, 77, {})); r = red(leg, acao(pf0(), "mqRet")); t("número já usado por outra: a restaurada ganha número novo, a legítima não some", r.patch.pf.mqPassadas.filter((p) => p.id === 5).length === 1 && r.patch.pf.mqPassadas.length === 6 && new Set(r.patch.pf.mqPassadas.map((p) => p.id)).size === 6); }
{ const outro = pf0(); outro.mqRetiradas[0].valor = 56; r = red(outro, acao(pf0(), "mqRet")); t("alvo alterado: recusa", !r.patch.pf); }

console.log("5) exceção de Pix");
r = red(pf0(), acao(pf0(), "pixDup", 0)); let pfM = r.patch.pf, l10 = pfM.lancamentos.find((x) => x.id === 10);
t("é o mesmo pagamento: liga ao lançamento, sem criar outro", pfM.lancamentos.length === 3 && l10.origemPix === "PINV1#0" && l10.vinculoPix.por === "revisao" && /É o mesmo pagamento/.test(l10.hist[l10.hist.length - 1].depois) && excecoesPix(pfM).length === 0, l10);
t("a linha fica resolvida e diz por qual lançamento abate", linhasRevisao(pfM).filter((x) => x.cod === "pixDup")[0].efeito === "Já abate pelo lançamento nº 10" && linhasRevisao(pfM).filter((x) => x.cod === "pixVinc").length === 1);
r = red(pfM, acao(pf0(), "pixDup", 0)); t("repetir: recusa sem efeito", !r.patch.pf && /já foi resolvida/.test(r.msg), r.msg);
r = red(pfM, acao(pfM, "pixDup", 0)); t("desfazer: o lançamento volta a ser manual e a exceção reabre", !r.patch.pf.lancamentos.find((x) => x.id === 10).origemPix && !r.patch.pf.lancamentos.find((x) => x.id === 10).vinculoPix && excecoesPix(r.patch.pf).length === 1);
r = red(pf0(), { ...acao(pf0(), "pixDup", 0), lancId: 11 }); t("nunca liga a lançamento de outro fornecedor", !r.patch.pf && /outro cadastro/.test(r.msg), r.msg);
{ const outro = pf0(); outro.lancamentos[0].retirado = true; r = red(outro, acao(pf0(), "pixDup", 0)); t("lançamento retirado por outra pessoa: recusa", !r.patch.pf && /retirado/.test(r.msg)); }
r = red(pf0(), acao(pf0(), "pixDup", 1)); let pfO = r.patch.pf;
t("é outro pagamento: libera, não lança nada agora", pfO.lancamentos.length === 3 && pfO.pixRevisar[0].liberado === true && pfO.pixRevisar[0].resolvido.como === "outro" && excecoesPix(pfO).length === 0);
const it = { origemPix: "PINV1#0", fornId: 2, valor: 300, data: DIA, revendedora: "Beltrana Inventada" };
t("antes de liberar a confirmação é segurada; depois de liberar passa", procurarMesmoPagamento(pf0(), it, { hoje: DIA }).tipo === "excecao" && procurarMesmoPagamento(pfO, it, { hoje: DIA }) === null);
r = red(pfO, acao(pf0(), "pixDup", 1)); t("repetir: recusa sem efeito", !r.patch.pf);
r = red(pfO, acao(pfO, "pixDup", 0)); t("desfazer a liberação: volta para revisão", !r.patch.pf.pixRevisar[0].liberado && excecoesPix(r.patch.pf).length === 1);
{ const ja = C(pfO); ja.lancamentos.push(lanc(13, 2, 300, { origemPix: "PINV1#0" })); r = red(ja, acao(pfO, "pixDup", 0)); t("liberação já usada (o Pix foi lançado): desfazer é recusado", !r.patch.pf && /já foi lançado/.test(r.msg), r.msg); }

console.log("6) fumaça da tela");
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { RevisaoTabela } = await import("@/apps/montagem/pages/pf/Revisao");
let html = ""; try { html = renderToStaticMarkup(React.createElement(RevisaoTabela, { s: { pf: pf0(), lancFin: [], dp: { pix: [] }, ff: {}, cp: { destinos: [] } }, pf: pf0(), edita: true, agir() {} })); } catch (err) { html = "ERRO " + (err && err.stack || err); }
t("a tela desenha sem quebrar", html.indexOf("<table") >= 0 && html.indexOf("ERRO") !== 0, html.slice(0, 600));
t("mostra R$ em todo valor e o motivo", /R\$\s?300,00/.test(html) && /R\$\s?55,00/.test(html) && html.indexOf(REV.orfa) >= 0 && html.indexOf("Reservado, não abate") >= 0);
t("mostra as ações de quem pode e o tipo de cada caso", html.indexOf("Restaurar") >= 0 && html.indexOf("Conferida, manter") >= 0 && html.indexOf("É o mesmo pagamento") >= 0 && html.indexOf(TIPO.mqPres) >= 0);
let html2 = ""; try { html2 = renderToStaticMarkup(React.createElement(RevisaoTabela, { s: { pf: pf0() }, pf: pf0(), edita: false, agir() {} })); } catch (err) { html2 = "ERRO " + err; }
t("sem permissão a tela não mostra botão de ação", html2.indexOf("<table") >= 0 && html2.indexOf("Restaurar") < 0);

console.log("\nresumo: " + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
