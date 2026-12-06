// Teste do motor de conferência de comprovantes (05/12/2026). Os 30 casos do piloto (leituras que a IA devolveria) + regras de grupo, duplicidade e CNPJ. Nada grava. Uso: node scripts/testar-comprovante-conferir.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true, fsCache: false, moduleCache: false });
const { conferir, normalizar } = await jiti.import("@/apps/montagem/domain/comprovante-conferir");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };
const D = { "34":"34.753.252/0001-03", "46":"46.873.285/0001-76", "59":"59.146.403/0001-96" };
// [n, valorAdmin, forma, descAdmin, parcAdmin, valorLido, modalidade, parcLidas, docDest, bancoDest|adquirente, nomeDest, esperado]
const pix = (cnpj, banco, nome) => ({ doc:D[cnpj], banco, nome: nome || "Sorelly" });
const C = [
  [1, 1200, "credito", "CNPJ 59 Serenity", 2, 1204, "credito", 2, "59", "Safrapay", "", "valor_divergente"],
  [2, 1017.6, "pix", "Sicredi Sorelly 34", 0, 1506, "pix", 1, "34", "Sicredi", "", "valor_divergente"],
  [3, 412.5, "credito", "Sicredi 59 Mayara", 5, 412.5, "credito", 5, "59", "Sicredi", "", "compativel"],
  [4, 706.6, "credito", "", 6, 706.6, "credito", 6, "59", "Cielo", "", "revisao"],
  [5, 137, "credito", "Link 59", 1, 137, "credito", 1, "59", "Laranjinha Itaú", "", "compativel"]   /* revisto pelo Marcus em 05/12/2026: crédito do CNPJ 59; link x maquininha é só nomenclatura */,
  [6, 433, "credito", "", 3, 433, "credito", 3, "59", "Safrapay", "", "conta_sugerida"],
  [7, 561.6, "credito", "Link 59", 6, 561.6, "credito", 6, "59", "e-SiTef Fiserv", "", "compativel"],
  [8, 904.8, "credito", "Link 59", 3, 904.8, "credito", 3, "59", "e-SiTef Fiserv", "", "compativel"],
  [9, 586.6, "credito", "Link 59", 3, 586.6, "credito", 3, "59", "e-SiTef Fiserv", "", "compativel"],
  [10, 519, "credito", "", 6, 519, "credito", 6, "59", "e-SiTef Fiserv", "", "conta_sugerida"],
  [11, 194, "credito", "CNPJ 59 Serenity", 3, 194, "credito", 3, "59", "e-SiTef Fiserv", "", "compativel"],
  [12, 297.5, "pix", "Ana Beatriz (Pix rev.)", 0, 297.5, "pix", 1, "34", "Sicredi", "", "conta_divergente"],
  [13, 804.7, "pix", "Conta Greicy Anamaria", 0, 804.7, "pix", 1, "43.996.681/0001-41", "Nubank", "Greicy Schereder Estética", "revisao"],
  [14, 261, "pix", "Sicredi Sorelly 34", 0, 261, "pix", 1, "34", "Sicredi", "", "compativel"],
  [15, 348.5, "pix", "Sicredi Serenity", 0, 348.5, "pix", 1, "59", "Sicredi", "", "compativel"],
  [16, 1324.8, "pix", "Safra 34", 0, 1324.8, "pix", 1, "34", "Safra", "", "compativel"],
  [17, 817.7, "pix", "Sicredi Serenity (59)", 0, 817.7, "pix", 1, "34", "Sicredi", "", "conta_divergente"],
  [18, 265.2, "pix", "Sicredi Sorelly 34", 0, 265.6, "pix", 1, "34", "Sicredi", "", "valor_divergente"],
  [19, 271.3, "pix", "Sicredi Sorelly 34", 0, 271.3, "pix", 1, "59", "Sicredi", "", "conta_divergente"],
  [20, 520.8, "pix", "Sicredi Sorelly 34", 0, 520.8, "pix", 1, "34", "Sicredi", "", "compativel"],
  [21, 280.2, "pix", "Sicredi Serenity (59)", 0, 280, "pix", 1, "34", "Sicredi", "", "valor_divergente"],
  [22, 2051.2, "pix", "Sicredi Shopping 46", 0, 2051.2, "pix", 1, "46", "Sicredi", "", "compativel"],
  [23, 842.1, "pix", "", 0, 842.1, "pix", 1, "59", "Sicredi", "", "conta_sugerida"],
  [24, 379.5, "pix", "Sicredi Sorelly 34", 0, 379.5, "pix", 1, "34", "Sicredi", "", "compativel"],
  [25, 441, "pix", "Sicredi Shopping 46", 0, 441, "pix", 1, "46", "Sicredi", "", "compativel"],
  [26, 35, "pix", "Itaú Marco PJ", 0, 35, "pix", 1, "12345678901", "Itaú", "Marco Antonio", "revisao"],
  [27, 335.2, "pix", "Sicredi Serenity", 0, 339.2, "pix", 1, "59", "Sicredi", "", "valor_divergente"],
  [28, 568.4, "pix", "", 0, 568.4, "pix", 1, "34", "Sicredi", "", "conta_sugerida"],
  [29, 749.4, "pix", "Safra 34", 0, 749.4, "pix", 1, "34", "Sicredi", "", "conta_divergente"],
  [30, 300.9, "pix", "Sicredi Shopping 46", 0, 300.5, "pix", 1, "46", "Sicredi", "", "valor_divergente"]];
const leitura = (c) => { const adq = ["credito", "debito"].includes(c[6]); const doc = D[c[8]] || c[8]; return { valor: c[5], modalidade: c[6], parcelas: c[7], beneficiario: { doc, nome: c[10], banco: adq ? "" : c[9] }, adquirente: adq ? c[9] : "", situacao: "aprovado", legivel: true }; };
let certos = 0;
for (const c of C) {
  const r = conferir({ id: "p" + c[0], valorCent: Math.round(c[1] * 100), forma: c[2], descricao: c[3], parcelas: c[4] }, leitura(c), null, {});
  if (r.estado === c[11]) certos++; t("caso " + c[0], r.estado === c[11], "esperado " + c[11] + ", saiu " + r.estado + " " + JSON.stringify(r.achados.map(a => a.t)));
}
t("30 casos do piloto: 30 de 30", certos === 30, certos + " de 30");
const base = { valor: 100, modalidade: "pix", parcelas: 1, beneficiario: { doc: D["59"], banco: "Sicredi" }, situacao: "aprovado" };
const adm = { id: "a", arq: "a.jpg", valorCent: 10000, forma: "pix", descricao: "Sicredi Serenity" };
// CNPJ sozinho não escolhe conta: 59 tem várias contas
const so = conferir({ id: "a", valorCent: 10000, forma: "pix", descricao: "" }, { valor: 100, beneficiario: { doc: D["59"] }, situacao: "aprovado" }, null, {});
t("CNPJ 59 sem banco nem modalidade = revisão, sem conta sugerida", so.estado === "revisao" && !so.contaSug && so.contas.length > 3, so.estado + " " + so.contas.length);
t("situação agendada = revisão", conferir(adm, { ...base, situacao: "agendado" }, null, {}).estado === "revisao");
t("comprovante ilegível = revisão", conferir(adm, { legivel: false }, null, {}).estado === "revisao");
t("valor em texto brasileiro vira centavos", normalizar({ valor: "1.506,00" }).valorCent === 150600);
t("mesmo txid em outro pagamento = duplicidade", conferir(adm, { ...base, txid: "E123" }, null, { E123: ["outro.jpg"] }).estado === "duplicidade");
t("mesmo txid no próprio pagamento não é duplicidade", conferir(adm, { ...base, txid: "E123" }, null, { E123: ["a.jpg"] }).estado === "compativel");
const g = (v) => v.map((x, i) => ({ id: "g" + i, valorCent: Math.round(x * 100) }));
t("Pix agrupado: soma das partes = compatível", conferir({ ...adm, id: "g0", valorCent: 4000 }, { ...base, valor: 100 }, g([40, 60]), {}).estado === "compativel");
const d1 = conferir({ ...adm, id: "g0", valorCent: 10000 }, base, g([100, 100]), {}), d2 = conferir({ ...adm, id: "g1", valorCent: 10000 }, base, g([100, 100]), {});
t("duas partes de valor igual no mesmo comprovante: a primeira cobre, a segunda é duplicidade", d1.estado === "compativel" && d2.estado === "duplicidade", d1.estado + "/" + d2.estado);
t("crédito com parcelas diferentes = parcelamento divergente (não é valor)", conferir({ id: "a", valorCent: 10000, forma: "credito", descricao: "Link 59", parcelas: 3 }, { valor: 100, modalidade: "credito", parcelas: 6, beneficiario: { doc: D["59"] }, adquirente: "e-SiTef", situacao: "aprovado" }, null, {}).estado === "parcelas_divergente");

// Decisões de 05/12/2026: Getnet = Pontual; banco de origem/destino não vira conta; Itaú Marco ≠ Itaú 59; parcela não informada não é 1x
const S = (o) => ({ situacao: "aprovado", ...o });
t("Getnet com estabelecimento deduzido (não validado) = revisão, canal pontual", (() => { const r = conferir({ id: "g", valorCent: 50000, forma: "credito", descricao: "CRÉDITO - GETNET - Pontual", parcelas: 2 }, S({ valor: 500, modalidade: "credito", parcelas: 2, adquirente: "Getnet", beneficiario: { nome: "FULL ACESSORIOS DA MODA LTDA", doc: "57771337000110" } }), null, {}); return r.estado === "revisao" && r.canal === "pontual" && /NÃO validado/.test(r.achados.map((x) => x.t).join(" ")); })());
t("Getnet com estabelecimento desconhecido = revisão", conferir({ id: "g", valorCent: 50000, forma: "credito", descricao: "CRÉDITO - GETNET - Pontual", parcelas: 2 }, S({ valor: 500, modalidade: "credito", parcelas: 2, adquirente: "Getnet", beneficiario: { nome: "OUTRA LTDA", doc: "11111111000111" } }), null, {}).estado === "revisao");
t("Nubank como banco do beneficiário = destino externo; nome igual não prova a conta (revisão)", (() => { const r = conferir({ id: "n", valorCent: 10000, forma: "pix", descricao: "Dávila (produção externa)", parcelas: 0 }, S({ valor: 100, modalidade: "pix", beneficiario: { nome: "Davila Aline Freire", doc: "", banco: "NU PAGAMENTOS" } }), null, {}); return r.estado === "revisao" && /outro banco/.test(r.achados.map((x) => x.t).join(" ")); })());
t("Cooperativa (nome legal do Sicredi) com CNPJ 46 e Pix = conta Sicredi 46, compatível", (() => { const r = conferir({ id: "c46", valorCent: 10000, forma: "pix", descricao: "CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46", parcelas: 0 }, S({ valor: 100, modalidade: "pix", beneficiario: { nome: "Sorelly", doc: D["46"], banco: "COOPERATIVA DE CRÉDITO, POUPANÇA E INVESTIME" } }), null, {}); return r.estado === "compativel" && r.contaSug === "PXS"; })())
t("Titular Marco Antonio de Oliveira no Itaú (documento mascarado) = revisão, nunca divergente nem Itaú 59", (() => { const r = conferir({ id: "mp", valorCent: 3500, forma: "pix", descricao: "Itaú Marco PJ · Itaú Marco PJ", parcelas: 0 }, S({ valor: 35, modalidade: "pix", beneficiario: { nome: "MARCO ANTONIO DE OLIVEIRA", doc: "792189", banco: "ITAU UNIBANCO S.A." } }), null, {}); return r.estado === "revisao" && r.contaSug === ""; })())
t("Itaú Marco PJ x comprovante Itaú CNPJ 59 = conta divergente, conta correta Itaú 59", (() => { const r = conferir({ id: "m", valorCent: 10000, forma: "pix", descricao: "Itaú Marco PJ · Itaú Marco PJ", parcelas: 0 }, S({ valor: 100, modalidade: "pix", beneficiario: { nome: "Serenety", doc: D["59"], banco: "Itaú Unibanco" } }), null, {}); return r.estado === "conta_divergente" && r.contaSug === "PIS"; })());
t("Admin sem parcela informada (0) não conta como 1x", conferir({ id: "p", valorCent: 10000, forma: "credito", descricao: "Link 59", parcelas: 0 }, S({ valor: 100, modalidade: "credito", parcelas: 4, beneficiario: { doc: D["59"] }, adquirente: "e-SiTef" }), null, {}).estado === "compativel");
t("link e-SiTef sem CNPJ no comprovante (3 contas possíveis) = revisão, não compatível", (() => { const r = conferir({ id: "l", valorCent: 10000, forma: "link", descricao: "CNPJ 59 · Serenity · Link · Link 59", parcelas: 0 }, S({ valor: 100, modalidade: "credito", parcelas: 2, adquirente: "e-SiTef" }), null, {}); return r.estado === "revisao" && /não identificável/.test(r.achados.map((x) => x.t).join(" ")); })());
// Nisis Joias = beneficiário da Pontual (aprovado pela direção, 05/12/2026): só o CNPJ decide
const NIS = (doc, nome) => S({ valor: 841.1, modalidade: "pix", beneficiario: { nome, doc, banco: "Itaú Unibanco S.A." } });
t("Nisis Joias (CNPJ 67142988000102) com Admin Pontual = compatível, canal pontual", (() => { const r = conferir({ id: "n1", valorCent: 84110, forma: "pix", descricao: "Pontual", parcelas: 0 }, NIS("67142988000102", "Nisis Joias Ltda"), [], {}); return r.estado === "compativel" && r.canal === "pontual"; })());
t("Nisis Joias com documento ilegível = revisão (nome sozinho não cria vínculo)", conferir({ id: "n2", valorCent: 84110, forma: "pix", descricao: "Pontual", parcelas: 0 }, NIS("429880", "NISIS JOIAS LTDA"), [], {}).estado === "revisao");
t("Nisis Joias com Admin em conta da empresa = não compatível", conferir({ id: "n3", valorCent: 84110, forma: "pix", descricao: "Sicredi Sorelly 34", parcelas: 0 }, NIS("67142988000102", "Nisis Joias Ltda"), [], {}).estado !== "compativel");
console.log(falha ? "FALHOU: " + falha + " de " + (ok + falha) : "TUDO OK: " + ok + " verificações");
process.exit(falha ? 1 : 0);
