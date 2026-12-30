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
  [4, 706.6, "credito", "", 6, 706.6, "credito", 6, "59", "Cielo", "", "conta_sugerida"]   /* 20/12/2026 (rodada 3): Cielo com o CNPJ 59 é a maquininha do Bradesco 59 (decisão de 19/10/2026); antes ficava em revisão por falta da conta no motor */,
  [5, 137, "credito", "Link 59", 1, 137, "credito", 1, "59", "Laranjinha Itaú", "", "compativel"]   /* revisto pelo Marcus em 05/12/2026: crédito do CNPJ 59; link x maquininha é só nomenclatura */,
  [6, 433, "credito", "", 3, 433, "credito", 3, "59", "Safrapay", "", "conta_sugerida"],
  [7, 561.6, "credito", "Link 59", 6, 561.6, "credito", 6, "59", "e-SiTef Fiserv", "", "compativel"],
  [8, 904.8, "credito", "Link 59", 3, 904.8, "credito", 3, "59", "e-SiTef Fiserv", "", "compativel"],
  [9, 586.6, "credito", "Link 59", 3, 586.6, "credito", 3, "59", "e-SiTef Fiserv", "", "compativel"],
  [10, 519, "credito", "", 6, 519, "credito", 6, "59", "e-SiTef Fiserv", "", "conta_sugerida"],
  [11, 194, "credito", "CNPJ 59 Serenity", 3, 194, "credito", 3, "59", "e-SiTef Fiserv", "", "compativel"],
  [12, 297.5, "pix", "Ana Beatriz (Pix rev.)", 0, 297.5, "pix", 1, "34", "Sicredi", "", "conta_divergente"],
  [13, 804.7, "pix", "Conta Greicy Anamaria", 0, 804.7, "pix", 1, "43.996.681/0001-41", "Nubank", "Greicy Schereder Estética", "compativel"],   // 21/12/2026: era "revisao" (teste de 05/12). A direção aprovou este beneficiário em 06/12/2026 (vínculo do LEGADO, força mínima "nome", com o destino escrito no Admin): o motor confere desde então. Fora dessa exceção aprovada, só o nome nunca confere (scripts/testar-robo-reconhecimento.mjs, testes 10 a 12)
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
// 29/12/2026: cooperativa nunca é o Safra. CNPJ 34 + "Cooperativa de Crédito" + conta vazia sugere o Sicredi Sorelly 34
const coop = conferir({ id: "k", valorCent: 10000, forma: "pix", descricao: "" }, { valor: 100, modalidade: "pix", situacao: "aprovado", beneficiario: { doc: D["34"], nome: "Sorelly", banco: "Coop de Cred, Poup e Inv Campos Gerais" } }, null, {});
t("cooperativa no CNPJ 34 sugere o Sicredi, não o Safra", coop.estado === "conta_sugerida" && coop.contaSug === "PIX", JSON.stringify([coop.estado, coop.contaSug]));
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
t("Getnet no estabelecimento validado (29/12) = compatível, canal pontual", (() => { const r = conferir({ id: "g", valorCent: 50000, forma: "credito", descricao: "CRÉDITO - GETNET - Pontual", parcelas: 2 }, S({ valor: 500, modalidade: "credito", parcelas: 2, adquirente: "Getnet", beneficiario: { nome: "FULL ACESSORIOS DA MODA LTDA", doc: "57771337000110" } }), null, {}); return r.estado === "compativel" && r.canal === "pontual" && /abate o que se deve à Pontual/.test(r.achados.map((x) => x.t).join(" ")); })());
t("Getnet com estabelecimento desconhecido = revisão", conferir({ id: "g", valorCent: 50000, forma: "credito", descricao: "CRÉDITO - GETNET - Pontual", parcelas: 2 }, S({ valor: 500, modalidade: "credito", parcelas: 2, adquirente: "Getnet", beneficiario: { nome: "OUTRA LTDA", doc: "11111111000111" } }), null, {}).estado === "revisao");
// 21/12/2026: o teste de 05/12 esperava "revisão" para este beneficiário no banco dele. A direção aprovou o vínculo em 06/12/2026 (nome completo + banco + destino escrito no Admin): hoje confere.
// A intenção original fica mais forte em três provas: (1) o vínculo aprovado confere no banco dele; (2) o MESMO nome em outro banco não confere; (3) o mesmo comprovante com o Admin em conta da empresa é conta divergente.
{ const adm = (descricao) => ({ id: "n", valorCent: 10000, forma: "pix", descricao, parcelas: 0 }), lido = (banco) => S({ valor: 100, modalidade: "pix", beneficiario: { nome: "Davila Aline Freire", doc: "", banco } }), txt = (r) => r.achados.map((x) => x.t).join(" ");
  const noBanco = conferir(adm("Dávila (produção externa)"), lido("NU PAGAMENTOS"), null, {}), outroBanco = conferir(adm("Dávila (produção externa)"), lido("ITAU UNIBANCO S.A."), null, {}), semBanco = conferir(adm("Dávila (produção externa)"), lido(""), null, {}), naEmpresa = conferir(adm("CNPJ 59 · Serenity · Itaú 59"), lido("NU PAGAMENTOS"), null, {});
  t("beneficiário aprovado, no banco do vínculo e com o destino dele no Admin: compatível (nome e banco conferem)", noBanco.estado === "compativel" && /nome e banco conferem/.test(txt(noBanco)), noBanco.estado + " " + txt(noBanco));
  t("o mesmo nome em OUTRO banco não prova a conta: revisão (banco diferente do cadastro)", outroBanco.estado === "revisao" && /diferente do banco do cadastro/.test(txt(outroBanco)), outroBanco.estado + " " + txt(outroBanco));
  t("o mesmo nome sem banco no comprovante: revisão (só o nome não confere) e o resultado diz o que falta", semBanco.estado === "revisao" && /só pelo nome/.test(txt(semBanco)) && semBanco.falta.indexOf("banco de quem recebeu") >= 0, semBanco.estado + " " + txt(semBanco));
  t("beneficiário de fora com o Admin em conta da empresa: conta divergente, nunca compatível", naEmpresa.estado === "conta_divergente", naEmpresa.estado + " " + txt(naEmpresa)); }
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

// RODADA 3 (20/12/2026): contas e maquininhas que faltavam no motor. Só com o CNPJ da empresa + banco ou adquirente nomeado. Nomes de pessoa fictícios.
const MQ = (adq, cnpj, mod, parc) => S({ valor: 100, modalidade: mod || "credito", parcelas: parc || 1, adquirente: adq, beneficiario: { nome: "Estabelecimento", doc: D[cnpj] || cnpj || "" } });
const cfm = (forma, desc, leit) => conferir({ id: "r3", valorCent: 10000, forma, descricao: desc, parcelas: 0 }, leit, null, {});
t("R3 maquininha Itaú Empresa escrita só com a representante = Maquininha Itaú do CNPJ 59", (() => { const r = cfm("credito", "Itaú Empresa · Fulana", MQ("Laranjinha Itaú", "59")); return r.estado === "compativel" && r.contaSug === "CCI"; })());
t("R3 maquininha Safra no débito, escrita só com a representante", (() => { const r = cfm("debito", "Safra · Fulana", MQ("Safrapay", "59", "debito")); return r.estado === "compativel" && r.contaSug === "DS"; })());
// 29/12/2026: leitura que perde o primeiro dígito do CNPJ (13 dígitos) na maquininha. O número do teste é montado da raiz, com os dígitos verificadores calculados aqui.
const dvCnpj = (b) => { const c = (s) => { let p = s.length - 7, t = 0; for (const x of s) { t += Number(x) * p--; if (p < 2) p = 9; } const r = t % 11; return r < 2 ? 0 : 11 - r; }; const d1 = c(b); return b + d1 + c(b + d1); };
const C67 = dvCnpj("677024610001");
t("maquininha com CNPJ sem o primeiro dígito = recompõe e acha a Sicredi 67 crédito", (() => { const r = cfm("credito", "CNPJ 67 · Axis · Maquininha · Sicredi 67 (Axis) · Fulana", MQ("Sicredi", C67.slice(1), "credito", 6)); return r.contaSug === "CSA" || (r.contas || []).some((c) => c.n === "CSA"); })());
t("maquininha com 13 dígitos que não fecham os verificadores = não recompõe", (() => { const ruim = C67.slice(1, 12) + String((Number(C67[12]) + 1) % 10) + C67[13]; const r = cfm("credito", "CNPJ 67 · Axis · Maquininha · Sicredi 67 (Axis) · Fulana", MQ("Sicredi", ruim, "credito", 6)); return r.contaSug !== "CSA"; })());
t("Pix com 13 dígitos não recompõe (só maquininha)", (() => { const r = conferir({ id: "px", valorCent: 10000, forma: "pix", descricao: "CNPJ 67 · Axis · Sicredi Axis", parcelas: 0 }, S({ valor: 100, modalidade: "pix", beneficiario: { nome: "Estabelecimento", doc: C67.slice(1), banco: "Sicredi" } }), null, {}); return r.estado !== "compativel"; })());
t("R3 Cielo com o CNPJ 59 = maquininha Bradesco 59 (a Cielo é só a adquirente)", (() => { const r = cfm("credito", "Bradesco · Fulana", MQ("Cielo", "59")); return r.estado === "compativel" && r.contaSug === "CBS"; })());
t("R3 Cielo com CNPJ de fora não vira conta da empresa", cfm("credito", "Bradesco · Fulana", MQ("Cielo", "11111111000111")).estado !== "compativel");
t("R3 Cielo sem CNPJ legível continua sem conta para comparar (revisão)", (() => { const r = cfm("credito", "Bradesco · Fulana", MQ("Cielo", "")); return r.estado === "revisao" && r.contaSug === ""; })());
t("R3 crédito Sicredi do CNPJ 67 = maquininha Sicredi 67", (() => { const r = cfm("credito", "Sicredi 67 (Axis) · Fulana", MQ("Sicredi", "67702461000100")); return r.estado === "compativel" && r.contaSug === "CSA"; })());
t("R3 Pix Sicredi 67 continua na conta Pix (a maquininha nova não deixa a conta ambígua)", (() => { const r = cfm("pix", "", S({ valor: 100, modalidade: "pix", beneficiario: { nome: "Axis", doc: "67702461000100", banco: "Sicredi" } })); return r.estado === "conta_sugerida" && r.contaSug === "PSA"; })());
const PX = (cnpj, banco, extra) => S(Object.assign({ valor: 100, modalidade: "pix", beneficiario: { nome: "Sorelly", doc: D[cnpj], banco } }, extra || {}));
t("R3 Unicred 46: conta própria, não é a Sicredi Shopping 46", (() => { const a = cfm("pix", "CNPJ 46 · Mayz Comércio de Moda · Unicred 46", PX("46", "CC UNICRED UNIAO")), b = cfm("pix", "CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46", PX("46", "CC UNICRED UNIAO")); return a.estado === "compativel" && a.contaSug === "PU4" && b.estado === "conta_divergente"; })());
t("R3 Safra 46 e Itaú Empresas 34 no Pix", cfm("pix", "CNPJ 46 · Mayz Comércio de Moda · Safra 46", PX("46", "Banco Safra S.A.")).contaSug === "PSC" && cfm("pix", "CNPJ 46 · Mayz Comércio de Moda · Safra 46", PX("46", "Banco Safra S.A.")).estado === "compativel" && cfm("pix", "CNPJ 34 · Sorelly Atacadista · Itaú Empresas 34", PX("34", "Itaú Unibanco S.A.")).estado === "compativel");
t("R3 conta de vínculo exato nunca entra sem o CNPJ da empresa", (() => { const r = cfm("pix", "CNPJ 46 · Mayz Comércio de Moda · Unicred 46", S({ valor: 100, modalidade: "pix", beneficiario: { nome: "Sorelly", doc: "", banco: "CC UNICRED UNIAO" } })); return r.estado !== "compativel" && r.contaSug === ""; })());
t("R3 cooperativa sem nome + CNPJ 46 continua Sicredi Shopping 46 (regra de 05/12 intacta)", cfm("pix", "", PX("46", "COOPERATIVA DE CREDITO POUPANCA E INVESTIMENTO")).contaSug === "PXS");
t("R3 aplicativo de quem pagou (InfinitePay) em Pix não é conta de destino", (() => { const r = cfm("pix", "Sicredi Sorelly 34", PX("34", "Sicredi", { adquirente: "InfinitePay", banco_origem: "CloudWalk IP" })); return r.estado === "compativel" && r.leitura.adquirente === null && r.leitura.appPagador === "INFINITEPAY"; })());
t("R3 InfinitePay como maquininha de cartão continua sem conta cadastrada", cfm("credito", "Link 59", MQ("InfinitePay", "59")).estado === "revisao");
t("R3 razão social da empresa sem CNPJ, em cooperativa abreviada: o nome sozinho não escolhe a conta (revisão com motivo)", (() => { const r = cfm("pix", "CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46", S({ valor: 100, modalidade: "pix", beneficiario: { nome: "SORELLY COMERCIO DE SEMIJOIAS LTDA", doc: "", banco: "CC POUP INV CAMPOS GERAIS" } })); return r.estado === "revisao" && /nome sozinho não identifica a conta/.test(r.achados.map((x) => x.t).join(" ")); })());
t("R3 nome de pessoa no Itaú, sem CNPJ e Admin sem conta: nunca sugere a Itaú 59", (() => { const r = cfm("pix", "", S({ valor: 100, modalidade: "pix", beneficiario: { nome: "Fulana Exemplo da Silva", doc: "", banco: "ITAU UNIBANCO S.A." } })); return r.estado === "revisao" && r.contaSug === "" && !r.contas.length; })());
t("R3 nome de pessoa no Itaú, sem CNPJ, com o Admin na Itaú 59: o banco sozinho não confirma", cfm("pix", "CNPJ 59 · Serenity · Itaú 59", S({ valor: 100, modalidade: "pix", beneficiario: { nome: "Fulana Exemplo da Silva", doc: "", banco: "ITAU UNIBANCO S.A." } })).estado === "revisao");
t("R3 titular com o nome abreviado no Itaú: revisão, nunca Itaú 59 nem escolha de PJ ou PF", (() => { const lt = S({ valor: 100, modalidade: "pix", adquirente: "InfinitePay", beneficiario: { nome: "MARCO A. D. O.", doc: "***.000.000-**", banco: "ITAÚ UNIBANCO S.A." } }), a = cfm("pix", "", lt), b = cfm("pix", "Itaú Marco PJ · Itaú Marco PJ", lt), c = cfm("pix", "PF · Marco Antonio", lt); return [a, b, c].every((r) => r.estado === "revisao" && r.contaSug === "" && /chave Pix/.test(r.achados.map((x) => x.t).join(" "))); })());

console.log(falha ? "FALHOU: " + falha + " de " + (ok + falha) : "TUDO OK: " + ok + " verificações");
process.exit(falha ? 1 : 0);
