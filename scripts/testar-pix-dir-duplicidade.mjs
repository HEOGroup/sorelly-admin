// TESTE: o Pix confirmado no Direcionar não vira segundo lançamento quando o pagamento já está em Negociações (29/12/2026).
// Dados FICTÍCIOS, só o motor (domain/pf.js + domain/pix-identidade.js): nada toca banco nem rede.
// Uso: node scripts/testar-pix-dir-duplicidade.mjs
import path from "node:path";
import { createJiti } from "jiti";
let ok = 0, falha = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  ok    "+n); } else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+JSON.stringify(x) : "")); } };
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { pfReduz, pfVazio } = await jiti.import("@/apps/montagem/domain/pf");
const { excecoesPix, e2eDe, identidadeDe } = await jiti.import("@/apps/montagem/domain/pix-identidade");
const copia = (v) => JSON.parse(JSON.stringify(v));
const F1 = 901, F2 = 902, J = "2026-12-31";
const E_A = "E00000001202612111428AAAAAAAAAAA", E_B = "E00000002202612211308BBBBBBBBBBB", E_C = "E00000003202612150900CCCCCCCCCCC";
function mundo(lancs){
  const pf = copia(pfVazio());
  pf.fornecedores = [[F1, "Fornecedor Alfa Teste"], [F2, "Fornecedor Beta Teste"]].map(([id, nome]) => ({ id, nome, cat: "Banho", tipo: "fornecedor", ciclo: { cortes: [31], prazoDias: 0, periodicidade: "mensal" }, formas: ["pix_revendedora"] }));
  pf.pedidos = [F1, F2].map((id, i) => ({ id: 1+i, fornId: id, numero: "T"+id, data: "2026-12-01", nfTipo: "sem", comNF: 0, semNF: 50000, total: 50000, cnpj: "Sem NF", nfNum: "", parcelas: [{ venc: J, valor: 50000, forma: "pix_revendedora", conta: "—", status: "Pendente" }] }));
  pf.lancamentos = (lancs || []).map((l, i) => Object.assign({ id: 100+i, chave: l.fornId+"|"+J, mes: "2026-12", limite: J, conta: "Conta Teste", arqNome: "", arqTipo: "", arqData: "", arqKey: "", chavePix: "", conferido: false, conferidoEm: "" }, l));
  pf.seq = Object.assign({}, pf.seq, { L: 500, P: 50 });
  return pf;
}
const manual = (o) => Object.assign({ fornId: F1, data: "2026-12-14", revendedora: "Fulana Exemplo da Silva", valor: 2972.2, conferido: true, conferidoEm: "2026-12-14", arqKey: "an_manualteste0001", arqNome: "foto.jpeg", hist: [{ em: "2026-12-14", por: "Financeiro", antes: "Conferido" }] }, o);
const item = (o) => Object.assign({ origemPix: "rped1#0", fornId: F1, chave: "", valor: 2972.2, data: "2026-12-30", revendedora: "Fulana Exemplo da Silva", conta: "Conta Teste", por: "Financeiro" }, o);
const roda = (pf, itens, extra) => { const r = pfReduz({ pf }, Object.assign({ op: "pix_dir", itens, mq: [] }, extra || {})); return { pf: (r.patch && r.patch.pf) || pf, mudou: !!(r.patch && r.patch.pf), msg: r.msg }; };
const vivos = (pf, f) => pf.lancamentos.filter((l) => !l.retirado && (f == null || l.fornId === f));

console.log("0) apoio");
t("o E2E é limpo de espaço e caractere invisível", e2eDe("E0000 0001-2026\u200b12111428AAAAAAAAAAA") === E_A, e2eDe("E0000 0001-2026\u200b12111428AAAAAAAAAAA"));
t("a identidade lê o arquivo do link e o E2E da leitura", (() => { const i = identidadeDe({ arqData: "/api/arquivo/ar_0123456789abcdef.jpg" }, { "ar_0123456789abcdef.jpg": { txid: E_A } }); return i.arqs[0] === "ar_0123456789abcdef" && i.e2e === E_A; })());

console.log("1) manual conferido + divisão nova do mesmo E2E (confirmada 16 dias depois): vincula");
{ const pf0 = mundo([manual({ e2e: E_A })]), r = roda(pf0, [item({ e2e: E_A })]), l = r.pf.lancamentos[0];
  t("continua um lançamento só", vivos(r.pf, F1).length === 1, vivos(r.pf, F1).length);
  t("a origem do Direcionar ficou no lançamento manual", l.origemPix === "rped1#0" && l.vinculoPix && l.vinculoPix.por === "e2e", l);
  t("conferência, valor, anexo e histórico antigo preservados", l.conferido === true && l.conferidoEm === "2026-12-14" && l.valor === 2972.2 && l.arqKey === "an_manualteste0001" && l.hist.length === 2 && l.hist[0].antes === "Conferido", l);
  t("nenhuma exceção aberta", excecoesPix(r.pf).length === 0);
  const r2 = roda(r.pf, [item({ e2e: E_A })]);
  t("reenvio: nada muda", !r2.mudou && vivos(r2.pf, F1).length === 1);
  const semE2E = roda(mundo([manual({})]), [item({})]);
  t("[controle] sem identidade e fora dos 5 dias, o nome inteiro e o valor iguais seguram: exceção, não cria", vivos(semE2E.pf, F1).length === 1 && excecoesPix(semE2E.pf).length === 1, [vivos(semE2E.pf, F1).length, excecoesPix(semE2E.pf)]);
  const leit = roda(mundo([manual({ arqKey: "", arqData: "/api/arquivo/ar_aaaa1111bbbb2222.jpg" })]), [item({ arqData: "/api/arquivo/ar_cccc3333dddd4444.jpg" })], { leituras: { "ar_aaaa1111bbbb2222.jpg": { txid: E_A }, "ar_cccc3333dddd4444.jpg": { txid: E_A } } });
  t("o E2E também vem das leituras passadas na ação (arquivos diferentes, mesmo Pix): vincula", vivos(leit.pf, F1).length === 1 && leit.pf.lancamentos[0].origemPix === "rped1#0" && leit.pf.lancamentos[0].vinculoPix.por === "e2e", leit.pf.lancamentos[0]); }

console.log("2) mesmo arquivo de comprovante: vincula");
{ const r = roda(mundo([manual({ arqKey: "", arqData: "/api/arquivo/ar_aaaa1111bbbb2222.jpg", revendedora: "Representante Outra Pessoa" })]), [item({ arqData: "/api/arquivo/ar_aaaa1111bbbb2222.jpg", arqNome: "comprovante" })]);
  t("um lançamento, ligado pelo arquivo", vivos(r.pf, F1).length === 1 && r.pf.lancamentos[0].vinculoPix.por === "arquivo" && r.pf.lancamentos[0].origemPix === "rped1#0", r.pf.lancamentos[0]);
  const outraOrigem = roda(mundo([manual({ arqKey: "", arqData: "/api/arquivo/ar_aaaa1111bbbb2222.jpg", origemPix: "rped1#p0.0", conferido: false })]), [item({ arqData: "/api/arquivo/ar_aaaa1111bbbb2222.jpg" })]);
  t("lançamento que já veio de outra origem com o mesmo arquivo: não cria outro e guarda a referência", vivos(outraOrigem.pf, F1).length === 1 && outraOrigem.pf.lancamentos[0].origemPix === "rped1#p0.0" && (outraOrigem.pf.lancamentos[0].origensVinculadas || [])[0] === "rped1#0", outraOrigem.pf.lancamentos[0]);
  const outroValor = roda(mundo([manual({ arqKey: "", arqData: "/api/arquivo/ar_aaaa1111bbbb2222.jpg", valor: 3326, revendedora: "Outra Pessoa" })]), [item({ arqData: "/api/arquivo/ar_aaaa1111bbbb2222.jpg", valor: 1700 })]);
  t("mesmo arquivo com outro valor: exceção, não cria e não vincula", vivos(outroValor.pf, F1).length === 1 && !outroValor.pf.lancamentos[0].origemPix && excecoesPix(outroValor.pf)[0].motivo === "mesmo-comprovante-outro-valor", excecoesPix(outroValor.pf)); }

console.log("3) mesmo valor e mesma revendedora, sem identidade forte: exceção");
{ const r = roda(mundo([manual({ arqKey: "", data: "2026-12-28" })]), [item({})]), ex = excecoesPix(r.pf);
  t("não cria e não vincula", vivos(r.pf, F1).length === 1 && !r.pf.lancamentos[0].origemPix, r.pf.lancamentos[0]);
  t("a exceção fica registrada para revisão, com o lançamento suspeito", ex.length === 1 && ex[0].motivo === "mesmo-valor-manual" && ex[0].lancs[0] === 100 && ex[0].origemPix === "rped1#0", ex);
  t("reenvio não repete a exceção", !roda(r.pf, [item({})]).mudou);
  const lib = roda(r.pf, [item({ liberado: "Direção" })]);
  t("revisado por uma pessoa (liberado): entra, e a exceção fecha sozinha", vivos(lib.pf, F1).length === 2 && excecoesPix(lib.pf).length === 0, [vivos(lib.pf, F1).length, excecoesPix(lib.pf)]); }

console.log("4) diferença de 5 centavos entre o comprovante e o Admin: exceção");
{ const r = roda(mundo([manual({ valor: 995.15, data: "2026-12-29", e2e: E_A })]), [item({ valor: 995.1, e2e: E_A })]);
  t("mesmo E2E com 5 centavos de diferença: não vincula sozinho e não cria", vivos(r.pf, F1).length === 1 && !r.pf.lancamentos[0].origemPix && excecoesPix(r.pf)[0].motivo === "mesmo-comprovante-outro-valor", excecoesPix(r.pf));
  const s = roda(mundo([manual({ valor: 995.15, data: "2026-12-29", arqKey: "" })]), [item({ valor: 995.1 })]);
  t("sem nenhuma identidade, valor diferente por centavos é outro Pix: vira lançamento (regra vigente, caso F4 dos casos obrigatórios)", vivos(s.pf, F1).length === 2 && excecoesPix(s.pf).length === 0, [vivos(s.pf, F1).length, excecoesPix(s.pf)]);
  const arq = roda(mundo([manual({ valor: 995.15, data: "2026-12-29", arqKey: "", arqData: "/api/arquivo/ar_eeee5555ffff6666.jpg" })]), [item({ valor: 995.1, arqData: "/api/arquivo/ar_eeee5555ffff6666.jpg" })]);
  t("mesmo arquivo com 5 centavos de diferença: exceção", vivos(arq.pf, F1).length === 1 && excecoesPix(arq.pf).length === 1 && !arq.pf.lancamentos[0].origemPix, excecoesPix(arq.pf)); }

console.log("5) destino que não é cadastro de Negociações (repasse da família)");
{ const pf0 = mundo([]), r = roda(pf0, [item({ fornId: 7777 }), item({ origemPix: "rped1#1", fornId: null })]);
  t("nenhum lançamento de fornecedor nasce", !r.mudou && r.pf.lancamentos.length === 0, r.pf.lancamentos); }

console.log("6) linha de R$ 2.548,00 já coberta por quatro lançamentos manuais");
{ const q = [1000, 1000, 500, 48].map((v, i) => manual({ valor: v, data: "2026-12-2"+(6+i), arqKey: "an_manualquatro000"+i }));
  const r = roda(mundo(q), [item({ valor: 2548, valorComprovante: 1000 })]), ex = excecoesPix(r.pf);
  t("não cria o quinto lançamento", vivos(r.pf, F1).length === 4, vivos(r.pf, F1).length);
  t("exceção: coberto por manuais (os quatro listados)", ex.length === 1 && ex[0].motivo === "coberto-por-manuais" && ex[0].lancs.length === 4, ex); }

console.log("7) acerto com várias partes: uma já lançada pela origem, outra nova");
{ const pf0 = mundo([{ fornId: F1, data: "2026-12-29", revendedora: "Fulana Exemplo da Silva", valor: 800, origemPix: "rped1#0", aguardaComp: true }]);
  const r = roda(pf0, [item({ valor: 800 }), item({ origemPix: "rped1#1", valor: 450 }), item({ origemPix: "rped1#2", valor: 300, fornId: F2 })]);
  t("cria só as partes novas (uma em cada cadastro)", vivos(r.pf, F1).length === 2 && vivos(r.pf, F2).length === 1 && vivos(r.pf, F1).some((l) => l.origemPix === "rped1#1" && l.valor === 450), vivos(r.pf).map((l) => [l.fornId, l.origemPix, l.valor]));
  t("o restante do pedido segue quando uma parte vira exceção", (() => { const p = mundo([manual({ arqKey: "", data: "2026-12-29", valor: 450 })]); const x = roda(p, [item({ valor: 450, origemPix: "rped2#0" }), item({ valor: 300, origemPix: "rped2#1", fornId: F2 })]); return vivos(x.pf, F1).length === 1 && vivos(x.pf, F2).length === 1 && excecoesPix(x.pf).length === 1; })()); }

console.log("8) reenvio da mesma divisão");
{ const a = roda(mundo([]), [item({ valor: 1234.56 })]), b = roda(a.pf, [item({ valor: 1234.56 })]);
  t("primeira vez cria um; segunda vez não muda nada", vivos(a.pf, F1).length === 1 && !b.mudou && vivos(b.pf, F1).length === 1, [vivos(a.pf, F1).length, b.mudou]); }

console.log("9) dois Pix legítimos de mesmo valor no mesmo dia, com E2E diferentes");
{ const r = roda(mundo([manual({ data: "2026-12-30", valor: 500, e2e: E_B })]), [item({ valor: 500, e2e: E_C })]);
  t("dois lançamentos, sem exceção", vivos(r.pf, F1).length === 2 && excecoesPix(r.pf).length === 0, [vivos(r.pf, F1).length, excecoesPix(r.pf)]);
  const dois = roda(mundo([]), [item({ valor: 500, e2e: E_B }), item({ origemPix: "rped9#0", valor: 500, e2e: E_C })]);
  t("os dois vindos do Direcionar no mesmo envio: dois lançamentos", vivos(dois.pf, F1).length === 2, vivos(dois.pf, F1).length); }

console.log("10) regra antiga preservada");
{ const r = roda(mundo([manual({ arqKey: "", data: "2026-12-28", retirado: true })]), [item({})]);
  t("manual RETIRADO de mesmo valor em até 5 dias continua segurando o Pix em silêncio (regra de 26/11/2026, sem mudança)", vivos(r.pf, F1).length === 0 && r.pf.lancamentos.length === 1, r.pf.lancamentos.length); }

console.log("\n"+ok+" ok · "+falha+" falha(s)");
process.exit(falha ? 1 : 0);
