// COMPROVANTE TROCADO NO ATENDIMENTO INTERNO (23/12/2026, Lucas, acerto 001361): a foto trocada no acerto chega a Negociações e à Conferência. Dados INVENTADOS, sem banco real.
// Parte 1 = regra pura (domain/comprovante-trocado-interno.js). Parte 2 = duas telas, reducer e rota /api/estado de verdade, com rede e relógio virtuais (scripts/lib/arnes-sync-pix.mjs).
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-comprovante-trocado-interno.mjs
import { banco, semear, semearCadastro, semearModulo, criarConta, abrirAparelho, avancar, ate } from "./lib/arnes-sync-pix.mjs";
import { createJiti } from "jiti";
import path from "node:path";
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { acompanharCompInterno: segue } = await jiti.import("@/apps/montagem/domain/comprovante-trocado-interno");
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  ok    " + n); } else { falha++; console.log("  FALHA " + n + (x === undefined ? "" : "  → " + JSON.stringify(x))); } };
const u = (n) => "/api/arquivo/ar_" + Buffer.from(n).toString("hex").padEnd(32, "0") + ".jpg", J = JSON.stringify;
const lf = (foto, valor, extra) => Object.assign({ id: "LFI1", internoId: "I1", nome: "Revendedora A", enviadoTs: 1, finalizado: true, etapaComprovantes: true, conferido: false,
  linhas: [{ tipo: "pagamento", forma: "pix", valor: valor || 1081.3, enviada: true, manual: true, partes: [{ ok: false, valor: valor || 1081.3, descricao: "Fornecedor", comprovante: foto ? { url: foto, nome: "foto.jpg" } : null }] }] }, extra);
const lc = (foto, m) => Object.assign({ id: 7, fornId: 1, valor: 1081.3, data: "2026-12-23", conta: "—", chave: "1|2026-12-31", limite: "2026-12-31", mes: "2026-12", lf: { internoId: "I1", li: 0, k: 0 }, origemPix: "PII1#0", arqData: foto, arqNome: "velha.jpg", arqKey: "", arqTipo: "", conferido: false, aguardaComp: false, revendedora: "Revendedora A" }, m);
const pf = (...ls) => ({ lancamentos: ls, seq: { L: 9 } }), V = u("velha"), N = u("nova");
const muda = (l, f, antes) => segue(pf(l), [f || lf(N)], antes).lancamentos[0];
console.log("\n1) A regra");
{ const r = muda(lc(V)); t("a foto trocada no acerto vai para o lançamento", r.arqData === N && r.arqNome === "foto.jpg", r);
  const so = Object.assign({}, r, { arqData: V, arqNome: "velha.jpg" }); delete so.compAntes; t("muda só a foto: valor, conta, data, fornecedor e situação ficam", J(so) === J(lc(V)), so);
  t("guarda a foto que saiu", J(r.compAntes) === J([V])); }
{ const p = pf(lc(N)); t("foto igual: nada muda", segue(p, [lf(N)]) === p); }
{ const igual = (n, l, f) => { const p = pf(l); t(n, segue(p, [f || lf(N)]) === p); };
  igual("já conferido: fica como está", lc(V, { conferido: true })); igual("retirado: fica como está", lc(V, { retirado: true }));
  igual("foto anexada direto na Conferência: fica a do Financeiro", lc("2026-12-23", { arqKey: "an_1" })); igual("foto do Financeiro por cima de uma do acerto: fica", lc(V, { arqKey: "an_1" }));
  igual("foto apagada do acerto: mantém a última", lc(V), lf(null)); igual("foto ainda subindo (sem link): espera", lc(V), lf("data:image/jpeg;base64,AAAA"));
  igual("valor da parte diferente do lançamento: não mexe", lc(V), lf(N, 500)); igual("representante: tem regra própria", lc(V, { lf: { repId: "LFI1", pid: "p1" } }));
  igual("lançamento sem acerto (digitado à mão): não mexe", lc(V, { lf: undefined })); igual("ainda sem foto: segue o caminho de sempre", lc("", { aguardaComp: true })); }
{ const r = segue(pf(lc(V, { id: 7, valor: 1000 }), lc(V, { id: 8, valor: 81.3, origemPix: "PII1#0~2", chave: "1|2027-01-10" })), [lf(N)]).lancamentos; t("pagamento dividido entre dois vencimentos: os dois acompanham", r.every((x) => x.arqData === N), r); }
{ const dois = lf(N); dois.linhas[0].partes = [{ valor: 100, comprovante: { url: u("a"), nome: "a" } }, { valor: 200, comprovante: { url: u("b2"), nome: "b2" } }];
  const r = segue(pf(lc(u("a"), { id: 1, valor: 100 }), lc(u("b"), { id: 2, valor: 200, lf: { internoId: "I1", li: 0, k: 1 } })), [dois]).lancamentos; t("duas contas no mesmo acerto: só a trocada muda", r[0].arqData === u("a") && r[1].arqData === u("b2"), r); }
{ const r = muda(lc(V)); t("tela atrasada, com a foto antiga: não desfaz a troca", segue(pf(r), [lf(V)]).lancamentos[0] === r);
  t("voltou de propósito para a primeira foto: acompanha", muda(r, lf(V), [lf(N)]).arqData === V); }
console.log("\n2) Duas telas abertas (a do atendimento não lê Negociações)");
semear(23); semearCadastro(); semearModulo("pag", { lf_LFI1: lf(V) }, 1);
semearModulo("pf", { fornecedores: [{ id: 1, nome: "Fornecedor", tipo: "fornecedor" }], pedidos: [], lancamentos: [lc(V)], mqPassadas: [], mqBaixas: [], seq: { L: 9, F: 2, P: 1, mqP: 1, mqB: 1 } }, 1);
const conta = await criarConta({ setores: ["financeiro"], nome: "Financeiro" }), abre = (nome, modulos) => abrirAparelho({ nome, login: conta, modulos });
const noBanco = () => banco.modulos.pf.conteudo.lancamentos[0], naTela = (T) => T.s.pf.lancamentos.find((x) => x.id === 7);
const A = await abre("Atendimento", ["pag"]), F = await abre("Financeiro", ["cp", "sc", "px", "pf", "pag"]); await avancar(5000);
const troca = (T, foto) => { const x = T.s.lancFin.find((z) => z.id === "LFI1"); T.d({ type: "FIN_LINHA", id: "LFI1", i: 0, por: "Atendimento", patch: { partes: x.linhas[0].partes.map((q) => Object.assign({}, q, { comprovante: { url: foto, nome: "foto.jpg" } })) } }); };
const ler = async (T) => { T.dentro(() => T.sm.recarregarModulos(["pag", "pf"])); await avancar(6000); };
t("antes da troca, as telas têm a foto antiga", naTela(F) && naTela(F).arqData === V, naTela(F));
troca(A, N); await avancar(8000); await ler(F);
t("depois da troca, o banco tem a foto nova", noBanco().arqData === N, noBanco()); t("a tela do Financeiro mostra a foto nova", naTela(F).arqData === N, naTela(F));
t("continua um lançamento só, com o mesmo valor", banco.modulos.pf.conteudo.lancamentos.length === 1 && noBanco().valor === 1081.3 && !noBanco().conferido);
const v = banco.modulos.pf.versao; await ler(F); await ler(F); await ler(F); t("as telas param de gravar depois da troca", banco.modulos.pf.versao === v, [v, banco.modulos.pf.versao]);
F.d({ type: "SYNC_MODULO", chave: "pf", conteudo: { lancamentos: F.s.pf.lancamentos.map((x) => Object.assign({}, x, { conferido: true })) } }); await avancar(4000); const conf = !!noBanco().conferido; if (conf) { troca(A, u("terceira")); await avancar(8000); await ler(F); }
t("conferido pelo Financeiro: a troca seguinte não mexe", conf && noBanco().arqData === N && noBanco().conferido, { conf, l: noBanco() });
console.log(`comprovante trocado no atendimento interno: ${ok} ok, ${falha} falha(s)`); process.exit(falha ? 1 : 0);
