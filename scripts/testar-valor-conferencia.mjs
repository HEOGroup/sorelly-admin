// VALOR DA CONFERÊNCIA = VALOR DO RESUMO (23/12/2026, Lucas, Office Graf). Dados INVENTADOS, sem banco real.
// 1) a linha nunca troca o valor lançado pelo lido na foto; a diferença é aviso. 2) o valor corrigido não volta por tela atrasada. 3) valor reduzido no atendimento depois de direcionado acompanha.
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-valor-conferencia.mjs
import { banco, semear, semearCadastro, semearModulo, criarConta, abrirAparelho, avancar } from "./lib/arnes-sync-pix.mjs";
import { createJiti } from "jiti";
import path from "node:path";
import fs from "node:fs";
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { avisosDeValor, arquivosDoLanc } = await jiti.import("@/apps/montagem/domain/auditoria-valor");
const { reduzirDirecionado, seguirAjusteAtend } = await jiti.import("@/apps/montagem/domain/valor-atendimento");
const { pfVazio } = await jiti.import("@/apps/montagem/domain/pf");
const { valorEditadoNaoVolta } = await jiti.import("@/apps/montagem/lib/estado-patch");
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  ok    " + n); } else { falha++; console.log("  FALHA " + n + (x === undefined ? "" : "  → " + JSON.stringify(x))); } };
const arq = (n) => "ar_" + Buffer.from(n).toString("hex").padEnd(32, "0") + ".jpg", url = (n) => "/api/arquivo/" + arq(n);
const forn = [{ id: 1, nome: "Fornecedor", tipo: "fornecedor" }, { id: 2, nome: "Prestador", tipo: "prestador" }];
const la = (id, valor, foto, m) => Object.assign({ id, fornId: 1, valor, data: "2026-12-22", conta: "—", chave: "1|2026-12-31", limite: "2026-12-31", mes: "2026-12", arqData: foto ? url(foto) : "", arqNome: "f.jpg", conferido: false }, m);
const pf = (...ls) => ({ fornecedores: forn, lancamentos: ls }), lei = (o) => (a) => { const k = Object.keys(o).find((n) => arq(n) === a); return k ? { legivel: true, valor: o[k] } : null; };
const av = (p, l, lf, o) => avisosDeValor(p, l, lf || [], lei(o || {}));
const lfR = (partes, m) => Object.assign({ id: "LFR_PU1", linhas: [{ pid: "p1", tipo: "pagamento", forma: "pix", valor: 768.8, partes }] }, m), vR = { lf: { repId: "LFR_PU1", pid: "p1" }, origemPix: "rp1#0" };

console.log("1) Foto com outro valor é aviso, nunca troca o número");
{ const l = la(1, 790.4, "a"), r = av(pf(l), l, [], { a: 750.4 }); t("foto lida com R$ 750,40: avisa com os dois valores", r.length === 1 && /750,40/.test(r[0].txt) && /790,40/.test(r[0].txt) && /40,00/.test(r[0].txt), r); t("o lançamento não muda", l.valor === 790.4);
  t("foto com o mesmo valor: sem aviso", !av(pf(l), l, [], { a: 790.4 }).length); t("foto ainda não lida: sem aviso", !av(pf(l), l).length); t("prestador: sem aviso da foto", !av(pf(la(1, 790.4, "a", { fornId: 2 })), la(1, 790.4, "a", { fornId: 2 }), [], { a: 750.4 }).length);
  const ret = la(1, 790.4, "a", { retirado: true }); t("retirado: sem aviso", !av(pf(ret), ret, [], { a: 1 }).length);
  const a = la(1, 700, "a"), b = la(2, 51.2, "a"); t("uma foto paga dois lançamentos: vale a soma", !av(pf(a, b), a, [], { a: 751.2 }).length); }
{ const l = la(1, 768.8, "a", vR), lf = [lfR([{ valor: 768.8, comprovante: { url: url("a"), nome: "a" }, extras: [{ url: url("b"), nome: "b" }] }])];
  t("dois Pix no mesmo pagamento (R$ 768,00 + R$ 0,80): sem aviso", !av(pf(l), l, lf, { a: 768, b: 0.8 }).length); t("a segunda foto ainda não foi lida: não afirma diferença", !av(pf(l), l, lf, { a: 768 }).length);
  t("as duas lidas e a soma não fecha: avisa", av(pf(l), l, lf, { a: 700, b: 0.8 }).length === 1); t("a tela pede a leitura das duas fotos", arquivosDoLanc(l, lf).join() === [arq("a"), arq("b")].join()); }
{ const lf = [lfR([{ valor: 1500, comprovante: { url: url("a"), nome: "a" } }])], l = la(1, 1665.6, "a", vR); t("acerto com outro valor: avisa", av(pf(l), l, lf).some((x) => /acerto R\$ 1\.500,00/.test(x.txt)), av(pf(l), l, lf));
  t("já conferido com o valor corrigido pelo Financeiro: sem aviso do acerto", !av(pf(Object.assign({}, l, { conferido: true })), Object.assign({}, l, { conferido: true }), lf).length);
  const p1 = la(1, 1000, "a", vR), p2 = la(2, 500, "a", Object.assign({}, vR, { origemPix: "rp1#0~2" })); t("dividido entre dois vencimentos: vale a soma", !av(pf(p1, p2), p1, lf).length); }
{ const src = fs.readFileSync("src/apps/montagem/pages/pf/Lancamentos.js", "utf8"), i = src.indexOf("var colEt = function"), trecho = src.slice(i, src.indexOf("var sitEtapa", i)); t("a coluna da etapa escreve o valor que o total soma", i > 0 && trecho.includes("brl(l.valor)") && !/lido|LEIT|leitura/i.test(trecho)); }

console.log("\n2) Valor corrigido não volta (regra do servidor)");
{ const g = { lancamentos: [la(1, 1000, "a", { valorAntesEdicao: 1050, hist: [{ antes: "edição" }] }), la(2, 50)] }, velho = la(1, 1050, "b"), n = { lancamentos: [velho, la(2, 60)] }, r = valorEditadoNaoVolta(g, n, "lancamentos");
  t("cópia antiga: fica R$ 1.000,00", r.length === 1 && n.lancamentos[0].valor === 1000 && n.lancamentos[0].valorAntesEdicao === 1050 && n.lancamentos[0].hist.length === 1, n.lancamentos[0]); t("o resto que a tela mandou entra (comprovante)", n.lancamentos[0].arqData === url("b")); t("outro lançamento segue normal", n.lancamentos[1].valor === 60);
  const p = { lancamentos: [Object.assign({}, g.lancamentos[0], { valor: 1050 })] }; t("mudança de propósito, com a marca, passa", !valorEditadoNaoVolta(g, p, "lancamentos").length && p.lancamentos[0].valor === 1050);
  const o = { lancamentos: [la(1, 900)] }; t("valor novo diferente do antigo passa", !valorEditadoNaoVolta(g, o, "lancamentos").length && o.lancamentos[0].valor === 900); }

console.log("\n3) Valor reduzido no atendimento depois de direcionado (regra)");
const dpI = (m) => Object.assign({ id: "PII1", origem: "interno", internoId: "I1", quem: "Revendedora A", forma: "pix", status: "direcionado", valor: 1665.6, partes: [{ forma: "pix", valor: 1665.6 }], linhas: [0], divisoes: [{ via: "pix", conta: "", valor: 1665.6, destinoId: "d1" }], confirmadoEm: 5 }, m);
const ab = (v, m) => [Object.assign({ forma: "pix", valor: v, linha: 0 }, m)];
{ const p = dpI(), r = reduzirDirecionado(p, ab(1500), "Atendente", 9); t("pedido acompanha: valor, parte e divisão", r.valor === 1500 && r.partes[0].valor === 1500 && r.divisoes[0].valor === 1500 && r.divisoes[0].destinoId === "d1" && r.status === "direcionado" && r.historico.length === 1, r);
  const igual = (n, q, a) => t(n, reduzirDirecionado(q, a, "x", 9) === q); igual("mesmo valor: nada muda", p, ab(1665.6)); igual("aumento não entra sozinho", p, ab(1700)); igual("Pix dividido em duas contas: não mexe", dpI({ divisoes: [{ valor: 1000 }, { valor: 665.6 }] }), ab(1500));
  igual("corrigido pela direção: não mexe", dpI({ corr: {} }), ab(1500)); igual("com recebimento baixado: não mexe", dpI({ recebimentos: [{}] }), ab(1500)); igual("na fila: segue a regra de sempre", dpI({ status: "fila" }), ab(1500)); igual("virou cartão: não mexe", p, ab(1500, { forma: "maquininha" }));
  const L = la(7, 1665.6, "", { origemPix: "PII1#0", lf: { internoId: "I1", li: 0, k: 0 } }), s = seguirAjusteAtend(pf(L), [r], "2026-12-23").lancamentos[0]; t("Negociações segue o pedido e guarda o valor anterior", s.valor === 1500 && s.valorAntesEdicao === 1665.6 && s.hist.length === 1, s);
  const nao = (n, l, ds) => { const q = pf(l); t(n, seguirAjusteAtend(q, ds || [r], "2026-12-23") === q); }; nao("já conferido: não muda", Object.assign({}, L, { conferido: true })); nao("retirado: não muda", Object.assign({}, L, { retirado: true })); nao("Financeiro já pôs outro valor: não muda", Object.assign({}, L, { valor: 1600 })); nao("pedido sem a marca: não muda", L, [dpI({ valor: 1500 })]); nao("já acompanhou: não repete", s); }

console.log("\n4) Telas abertas, com o servidor de verdade");
semear(31); semearCadastro();
const cpD = { id: "d1", nome: "Fornecedor", tipo: "FORNECEDOR", ativo: true, fornId: 1 }, cp0 = (banco.modulos.cp || { conteudo: {} }).conteudo;
semearModulo("cp", Object.assign({}, cp0, { destinos: (cp0.destinos || []).concat([cpD]) }), 1);
const linhaI = (v, foto) => ({ tipo: "pagamento", forma: "pix", valor: v, isento: false, partes: [{ ok: false, valor: v, descricao: "", comprovante: foto ? { url: url(foto), nome: "f.jpg" } : null }] });
semearModulo("int", { i_I1: { id: "I1", nome: "Revendedora A" } }, 1);
semearModulo("pag", { lf_LFI1: { id: "LFI1", internoId: "I1", nome: "Revendedora A", enviadoTs: 1, finalizado: false, etapaComprovantes: false, conferido: false, linhas: [linhaI(1665.6)] }, dp_PII1: dpI() }, 1);
semearModulo("pf", Object.assign(JSON.parse(JSON.stringify(pfVazio())), { fornecedores: forn, pedidos: [], lancamentos: [la(7, 1665.6, "", { origemPix: "PII1#0", lf: { internoId: "I1", li: 0, k: 0 }, aguardaComp: true }), la(8, 1000, "a", { valorAntesEdicao: 1050, hist: [{ em: "2026-12-22", antes: "edição" }] })], mqPassadas: [], mqBaixas: [], seq: { L: 9, F: 3, P: 1, mqP: 1, mqB: 1 } }), 1);
const conta = await criarConta({ setores: ["financeiro"], nome: "Financeiro" }), F = await abrirAparelho({ nome: "Financeiro", login: conta, modulos: ["cp", "sc", "px", "pf", "pag"] }), A = await abrirAparelho({ nome: "Atendimento", login: conta, modulos: ["pag"] }); await avancar(5000);
const doBanco = (id) => banco.modulos.pf.conteudo.lancamentos.find((x) => x.id === id), pg = () => banco.modulos.pag.conteudo, ler = async (T) => { T.dentro(() => T.sm.recarregarModulos(["pag", "pf"])); await avancar(6000); };
t("antes: pedido e Conferência com R$ 1.665,60", pg().dp_PII1.valor === 1665.6 && doBanco(7).valor === 1665.6);
A.d({ type: "FIN_ENVIAR", internoId: "I1", nome: "Revendedora A", por: "Atendimento", vendas: 2776, aPagar: 1665.6, linhas: [{ tipo: "pagamento", forma: "pix", valor: 1500, partes: [{ valor: 1500, ok: false, descricao: "", comprovante: null }] }, { tipo: "pagamento", forma: "pix", valor: 165.6, partes: [{ valor: 165.6, ok: false, descricao: "", comprovante: null }] }] });
await avancar(8000); await ler(F); await avancar(6000);
const p2 = pg()["dp_PII1~2"], p1 = pg().dp_PII1;
t("o pedido direcionado fica com R$ 1.500,00 no mesmo destino", p1.valor === 1500 && p1.status === "direcionado" && p1.divisoes[0].valor === 1500 && p1.divisoes[0].destinoId === "d1", p1); t("a parte nova (R$ 165,60) vai para a fila", p2 && p2.status === "fila" && p2.valor === 165.6, p2);
t("os dois pedidos somam o acerto", p2 && Math.round((p1.valor + p2.valor) * 100) === 166560); t("a Conferência acompanha no banco", doBanco(7).valor === 1500, doBanco(7)); t("e na tela do Financeiro", F.s.pf.lancamentos.find((x) => x.id === 7).valor === 1500); t("continua um lançamento só", banco.modulos.pf.conteudo.lancamentos.length === 2);
const v = banco.modulos.pf.versao; await ler(F); await ler(F); t("as telas param de gravar", banco.modulos.pf.versao === v, [v, banco.modulos.pf.versao]);
const em = await jiti.import("@/server/estado-modulo"); if (typeof em.gravarModulo === "function") { await Promise.all([em.gravarModulo("pf", { lancamentos: { $a: { u: [la(8, 1050, "b")], n: [] } } }, "patch", "tela-atrasada"), avancar(3000)]); t("tela atrasada grava R$ 1.050,00: o servidor mantém R$ 1.000,00", doBanco(8).valor === 1000 && doBanco(8).valorAntesEdicao === 1050 && doBanco(8).arqData === url("b"), doBanco(8)); }
console.log(`valor da Conferência: ${ok} ok, ${falha} falha(s)`); process.exit(falha ? 1 : 0);
