// Teste da tolerância de R$ 10,00 no acerto e do Pix para representante MEI (05/12/2026). Nada grava: usa só funções puras e a leitura guardada.
// Uso: node scripts/testar-rep-mei.mjs
import { createJiti } from "jiti";
import path from "node:path";
import fs from "node:fs";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true, fsCache: false, moduleCache: false });
const { toleranciaDe, faltaOperacional, fmtDifTol } = await jiti.import("@/apps/montagem/domain/tolerancia-acerto");
const M = await jiti.import("@/apps/montagem/domain/rep-mei");
const { protegerCorrecoes } = await jiti.import("@/apps/montagem/domain/correcao-valor");
let ok = 0, falha = 0;
const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("  FALHA " + n + (x ? " -> " + x : "")); } };

// ---------- tolerância ----------
const ac = (devido, pagos, extra = {}) => Object.assign({ id: "A1", tipo: "acerto", rev: "X", data: "2026-12-02", valorDevido: devido, pagamentos: pagos.map((v) => ({ forma: "pix", valor: v })) }, extra);
const casos = [[1200, 1204, true, 400], [265.2, 265.6, true, 40], [500, 495, true, -500], [500, 510, true, 1000], [500, 490, true, -1000], [500, 514, false, 1400], [500, 500, false, 0]];
casos.forEach(([d, p, aplica, dif]) => { const r = toleranciaDe(ac(d, [p])); t("tol " + d + "/" + p, r.aplica === aplica && r.dif === dif, JSON.stringify(r)); });
t("falta com tolerância = 0 (a mais e a menos)", faltaOperacional(ac(500, [495])) === 0 && faltaOperacional(ac(1200, [1204])) === 0);
t("acima do limite: falta é a conta de sempre", faltaOperacional(ac(500, [486])) === 14 && faltaOperacional(ac(500, [514])) === 0);
t("diferença é do acerto completo (dois pagamentos)", toleranciaDe(ac(1000, [600, 408])).aplica === true && toleranciaDe(ac(1000, [600, 412])).aplica === false);
t("pagamento a menos de R$ 10,01 não passa", toleranciaDe(ac(500, [489.99])).aplica === false);
t("fora da vigência: antes", toleranciaDe(ac(500, [495], { data: "2026-11-30" })).aplica === false);
t("fora da vigência: depois", toleranciaDe(ac(500, [495], { data: "2027-01-02" })).aplica === false);
t("encerrado na DevMaster fica como era", toleranciaDe(ac(500, [495], { recebimento: { encDm: { fechamento: "2026-12-03" } } })).aplica === false);
t("pagamento em revisão bloqueia", toleranciaDe(ac(500, [495], { pagamentos: [{ forma: "pix", valor: 495, contaDivergente: true }] })).aplica === false);
t("duplicidade bloqueia", toleranciaDe(ac(500, [495], { pagamentos: [{ forma: "pix", valor: 495, duplicado: true }] })).aplica === false);
t("sem pagamento não fecha", toleranciaDe(ac(500, [])).aplica === false);
t("não é acerto", toleranciaDe(ac(500, [495], { tipo: "reposicao" })).aplica === false);
t("sinal escrito", fmtDifTol(400) === "+ R$ 4,00" && fmtDifTol(-500) === "- R$ 5,00");
t("devido e pago ficam intactos", (() => { const r = toleranciaDe(ac(500, [495])); return r.devido === 500 && r.pago === 495; })());

// ---------- mapa das representantes ----------
const chaves = {
  "rep|Veridiana da Rosa Lemke Fausto": { banco: "", chave: "111.222.333-44", chaveTipo: "CPF" },
  "rep|Thalita Torazzi Arndt": { banco: "Bradesco", chave: "thalita@x.com", chaveTipo: "EMAIL" },
  "rep|Jessica Tobias da Silva": { banco: "Nubank", chave: "12345678000199", chaveTipo: "CNPJ" },
  "rep|Jessica Castro Reis": { banco: "C6 Bank", chave: "98765432000100", chaveTipo: "CNPJ" },
  "rep|Maria Eduarda Antunes": { banco: "", chave: "41999990000", chaveTipo: "TELEFONE" },
  "rep|Ana Maria Divino da Silva": { banco: "Itaú", chave: "555.666.777-88", chaveTipo: "CPF" },
  "rep|Ana Claudia Adriano": { banco: "PicPay", chave: "11222333000144", chaveTipo: "CNPJ" } };
const destinos = [{ id: "d-ver", nome: "Veridiana da Rosa", tipo: "PRESTADOR", ativo: true }, { id: "d-tha", nome: "Thalita Torazzi", tipo: "PRESTADOR", ativo: true }, { id: "d-thaRP", nome: "Thalita", tipo: "REPRESENTANTE", ativo: true },
  { id: "d-jes", nome: "Jessica Tobias", tipo: "PRESTADOR", ativo: true }, { id: "d-me", nome: "Maria Eduarda", tipo: "REPRESENTANTE", ativo: true }, { id: "d-fam", nome: "Veridiana da Rosa", tipo: "PRESTADOR", ativo: true, prestFamId: "x" }, { id: "d-ana", nome: "Ana", tipo: "PRESTADOR", ativo: true }];
const forns = [{ id: 42, nome: "Veridiana da Rosa", tipo: "prestador", cat: "Representante" }, { id: 41, nome: "Thalita Torazzi", tipo: "prestador", cat: "Representante" }, { id: 45, nome: "Jessica Tobias", tipo: "prestador", cat: "Representante" }, { id: 99, nome: "Veridiana Fornecedora", tipo: "fornecedor", cat: "Outros" }];
const mapa = M.montarMapaRep({ chaves, destinos, forns });
const ver = mapa.find((e) => e.nome.startsWith("Veridiana")), tha = mapa.find((e) => e.nome.startsWith("Thalita")), me = mapa.find((e) => e.nome.startsWith("Maria Eduarda"));
t("mapa: 7 representantes", mapa.length === 7);
t("mapa: Veridiana liga destino de prestador e fornecedor 42", ver.destinoId === "d-ver" && ver.fornId === 42 && ver.numerario === "RP", JSON.stringify(ver));
t("mapa: destino de família não entra", ver.destinoId !== "d-fam");
t("mapa: destino de prestador vale mais que o de representante", tha.destinoId === "d-tha" && tha.destinoTipo === "PRESTADOR");
t("mapa: sem cadastro em Negociações avisa", me.destinoId === "d-me" && me.fornId === null && me.avisos.some((a) => /Negocia/.test(a)));
t("mapa: Jessica Tobias não liga à Jessica Castro", mapa.find((e) => e.nome.startsWith("Jessica Tobias")).fornId === 45 && mapa.find((e) => e.nome.startsWith("Jessica Castro")).fornId === null);
t("mapa: nome curto ambíguo não liga", M.ligarNome("Ana", Object.keys(chaves).map((k) => k.slice(4))) === null && M.ligarNome("Ana Maria", Object.keys(chaves).map((k) => k.slice(4))) === "Ana Maria Divino da Silva");
t("mapa: documento só mascarado", ver.docMascarado === "111…44" && !JSON.stringify(ver).includes("222.333"));
t("mapa: DevMaster tem um numerário só", M.NUMERARIO_REP.codigo === "RP");

// ---------- identificação ----------
const leit = (nome, doc, banco) => ({ legivel: true, valor: 312.8, beneficiario: { nome, doc, banco } });
const i1 = M.identificarBeneficiario(leit("Veridiana da Rosa Lemke Fausto", null, "NU PAGAMENTOS - IP"), mapa);
t("identifica: nome completo igual e cadastro sem banco = provável", i1.estado === "provavel" && i1.rep.nome.startsWith("Veridiana"), JSON.stringify(i1.estado));
t("identifica: documento igual = confirmada", M.identificarBeneficiario(leit("VERIDIANA R LEMKE", "111.222.333-44", ""), mapa).estado === "confirmada");
t("identifica: nome parecido NÃO identifica", M.identificarBeneficiario(leit("Veridiana Rosa", null, ""), mapa).estado === "nenhuma" && M.identificarBeneficiario(leit("Veridiana da Rosa", null, ""), mapa).estado === "nenhuma");
t("identifica: banco diferente vai para revisão", M.identificarBeneficiario(leit("Jessica Tobias da Silva", null, "Banco Inter"), mapa).estado === "revisao");
t("identifica: banco igual com apelido (NU Pagamentos = Nubank)", M.identificarBeneficiario(leit("Jessica Tobias da Silva", null, "NU PAGAMENTOS - IP"), mapa).estado === "provavel");
t("identifica: CNPJ da Sorelly não é representante", M.identificarBeneficiario(leit("Mayz Comércio de Moda Ltda", "46.123.456/0001-00", "Sicredi"), mapa).estado === "nenhuma");
t("identifica: sem beneficiário legível", M.identificarBeneficiario({ legivel: true }, mapa).estado === "nenhuma");
t("identifica: fragmento do documento confere com o nome igual", (() => { const r = M.identificarBeneficiario(leit("Veridiana da Rosa Lemke Fausto", "***.222.333-**", ""), mapa); return r.estado === "provavel" && r.docParcial === true; })());
t("identifica: fragmento diferente vai para revisão", M.identificarBeneficiario(leit("Veridiana da Rosa Lemke Fausto", "***.999.888-**", ""), mapa).estado === "revisao");
t("identifica: documento mascarado não serve sozinho", M.identificarBeneficiario(leit("Fulana", "***.222.333-**", ""), mapa).estado === "nenhuma");

// ---------- abatimento em Negociações ----------
const lancs = [{ id: 1887, fornId: 42, chave: "42|2026-12-03", data: "2026-12-02", revendedora: "Karoline de Almeida Silva", valor: 312.8 }, { id: 1886, fornId: 41, chave: "41|2026-12-03", data: "2026-12-03", revendedora: "Suelen", valor: 1299.2, origemPix: "rpmx6mixp8dnr#0" }, { id: 1500, fornId: 42, data: "2026-11-01", revendedora: "Karoline X", valor: 312.8 }];
const dp = { id: "rpmx6q8kjw5qq", pid: "pmx6q8kjw5qq", valor: 312.8, status: "direcionado", revendedora: "Karoline de Almeida Silva", divisoes: [{ via: "pix", conta: "Sicredi Shopping 46", parte: "pix#0", valor: 312.8, destinoId: "dmvpd070tmjg" }] };
const p1 = M.planoNegociacao(dp, ver, lancs, "2026-12-03");
t("negociações: lançamento manual igual = já abatido, sem duplicar", p1.situacao === "ja-abatido-manual" && p1.lancId === 1887 && p1.chave === "42|2026-12-03", JSON.stringify(p1));
t("negociações: vinculado pelo Direcionar", M.planoNegociacao({ id: "rpmx6mixp8dnr", valor: 1299.2, status: "direcionado", revendedora: "Suelen de Morais" }, tha, lancs, "2026-12-03").situacao === "ja-abatido");
t("negociações: outro valor não casa", M.planoNegociacao(Object.assign({}, dp, { valor: 312.81 }), ver, lancs, "2026-12-03").situacao === "a-abater");
t("negociações: lançamento de 33 dias antes não casa", M.acharAbatimento([lancs[2]], 42, { valor: 312.8, data: "2026-12-03", revendedora: "Karoline" }) === null);
t("negociações: lançamento retirado não conta", M.acharAbatimento([Object.assign({}, lancs[0], { retirado: true })], 42, { valor: 312.8, data: "2026-12-03", revendedora: "Karoline" }) === null);
t("negociações: antes da confirmação aguarda", M.planoNegociacao(Object.assign({}, dp, { status: "fila" }), ver, [], "").situacao === "aguarda-confirmacao");
t("negociações: sem cadastro da representante vai para revisão", M.planoNegociacao(dp, me, lancs, "2026-12-03").situacao === "sem-cadastro-em-negociacoes");
t("negociações: outra representante não é abatida", M.acharAbatimento(lancs, 41, { valor: 312.8, data: "2026-12-02", revendedora: "Karoline" }) === null);

// ---------- troca de conta ----------
const lf = { id: "LFR_PU1796251418682", origem: "rep", conferido: false, linhas: [{ pid: "pmx6q8kjw5qq", valor: 312.8, forma: "pix", partes: [{ ok: false, valor: 312.8, descricao: "CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46", comprovante: { url: "/api/arquivo/ar_05a72b2eb6192f0de21feab08745bbb7.jpg" } }] }] };
const c1 = M.corrigirContaRep(lf, dp, { pid: "pmx6q8kjw5qq", rep: ver, por: "Direção", motivo: "teste", plano: p1 });
t("troca: ok", c1.ok && !c1.igual && c1.dp.divisoes[0].destinoId === "d-ver" && c1.lf.linhas[0].partes[0].descricao === "Veridiana da Rosa", JSON.stringify(c1).slice(0, 200));
t("troca: valor, ok, comprovante, status e confirmação intactos", c1.dp.valor === 312.8 && c1.dp.status === "direcionado" && c1.lf.linhas[0].partes[0].ok === false && c1.lf.linhas[0].partes[0].comprovante.url.includes("ar_05a7") && c1.lf.conferido === false);
t("troca: guarda a conta antiga e a janela do abatimento", c1.dp.repBenef.hist[0].de.destinoId === "dmvpd070tmjg" && c1.dp.divisoes[0].janela === "42|2026-12-03" && c1.dp.repBenef.fornId === 42);
t("troca: entrada não é da Mayz (destino não é CNPJ)", !/CNPJ/.test(c1.lf.linhas[0].partes[0].descricao) && c1.dp.divisoes[0].destinoId !== "dmvpd070tmjg");
t("troca: original não muda", dp.divisoes[0].destinoId === "dmvpd070tmjg" && lf.linhas[0].partes[0].descricao.includes("CNPJ 46"));
const c2 = M.corrigirContaRep(c1.lf, c1.dp, { pid: "pmx6q8kjw5qq", rep: ver, por: "Direção", motivo: "de novo" });
t("troca: repetir não duplica (idempotente)", c2.ok && c2.igual === true);
t("troca: dividido recusa", M.corrigirContaRep(lf, Object.assign({}, dp, { divisoes: [dp.divisoes[0], dp.divisoes[0]] }), { pid: "pmx6q8kjw5qq", rep: ver }).ok === false);
t("troca: sem destino da representante recusa", M.corrigirContaRep(lf, dp, { pid: "pmx6q8kjw5qq", rep: me && Object.assign({}, me, { destinoId: "" }) }).ok === false);
t("troca: cartão recusa", M.corrigirContaRep(lf, Object.assign({}, dp, { divisoes: [Object.assign({}, dp.divisoes[0], { via: "maquininha" })] }), { pid: "pmx6q8kjw5qq", rep: ver }).ok === false);
const c3 = M.corrigirContaRep(c1.lf, c1.dp, { pid: "pmx6q8kjw5qq", rep: tha, por: "Direção", motivo: "segunda troca" });
t("troca: segunda troca mantém o histórico", c3.ok && c3.dp.repBenef.hist.length === 2 && c3.dp.repBenef.hist[1].de.destinoId === "d-ver");

// ---------- trava do servidor ----------
const guard = { ["dp_" + dp.id]: c1.dp }, velho = { ["dp_" + dp.id]: JSON.parse(JSON.stringify(dp)) };
const n1 = protegerCorrecoes(guard, velho, false);
t("trava: tela velha não devolve a conta antiga", n1 === 1 && velho["dp_" + dp.id].divisoes[0].destinoId === "d-ver" && velho["dp_" + dp.id].repBenef.hist.length === 1, JSON.stringify(n1));
const velho2 = { ["dp_" + dp.id]: JSON.parse(JSON.stringify(dp)) };
t("trava: gravação do servidor passa", protegerCorrecoes(guard, velho2, true) === 0 && velho2["dp_" + dp.id].divisoes[0].destinoId === "dmvpd070tmjg");
const reaberto = { ["dp_" + dp.id]: Object.assign({}, JSON.parse(JSON.stringify(dp)), { status: "fila" }) };
t("trava: Pix reaberto na fila pode mudar de conta", protegerCorrecoes({ ["dp_" + dp.id]: Object.assign({}, c1.dp, { status: "fila" }) }, reaberto, false) === 0);

// ---------- caso real: Karoline, leitura guardada ----------
try {
  const L = JSON.parse(fs.readFileSync("C:/Sorelly/lote-comprovantes/leituras.json", "utf8"))["ar_05a72b2eb6192f0de21feab08745bbb7.jpg"];
  t("real: leitura da Karoline = R$ 312,80 para Veridiana da Rosa Lemke Fausto", L && L.valor === 312.8 && L.beneficiario.nome === "Veridiana da Rosa Lemke Fausto");
  t("real: identifica como provável (sem documento no comprovante)", M.identificarBeneficiario(L, mapa).estado === "provavel");
} catch (e) { t("real: leitura guardada disponível", false, String(e.message)); }
console.log(falha ? "FALHOU: " + falha + " (ok " + ok + ")" : "OK " + ok);
process.exit(falha ? 1 : 0);
