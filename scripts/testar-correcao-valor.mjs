// Teste da correção de valor do pagamento (05/12/2026): aplicar, histórico, idempotência, guarda do servidor e os 4 casos reais (leitura guardada, nada grava).
// Uso: node scripts/testar-correcao-valor.mjs
import { createJiti } from "jiti";
import path from "node:path";
import fs from "node:fs";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true, fsCache: false, moduleCache: false });
const { aplicarCorrecao, avaliarAuto, protegerCorrecoes, resumoCorr, linhasTooltip, montarAuditoria, ehMarcus, cent } = await jiti.import("@/apps/montagem/domain/correcao-valor");
let ok = 0, falha = 0;
const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("  FALHA " + n + (x ? " -> " + x : "")); } };
const lfDe = (pid, valor, extra = {}) => ({ id: "LFR_P" + pid, por: "Letícia", nome: "Mirella", origem: "rep", repAcertoId: "AC1", pedidoRep: "U" + pid, enviada: true, conferido: false,
  linhas: [Object.assign({ pid, tipo: "pagamento", forma: "pix", valor, isento: false, enviada: true, parcelas: 1, partes: [{ ok: false, valor, descricao: "CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34", comprovante: { url: "/api/arquivo/ar_x.jpg", nome: "x" } }] }, extra)] });
const dpDe = (pid, valor) => ({ id: "r" + pid, pid, kitId: "U" + pid, valor, divisoes: [{ via: "pix", valor }], status: "direcionado", confirmadoEm: 1, repOrigem: "Leticia" });

// 1. IA corrige e preserva tudo o que não é valor
let lf = lfDe("p1", 682.5), dp = dpDe("p1", 682.5);
let r = aplicarCorrecao(lf, dp, { pid: "p1", paraCent: 68450, origem: "ia", por: "IA", lidoCent: 68450, comp: "ar_x.jpg", ts: 1000 });
t("ia ok", r.ok && !r.igual);
t("valor operacional", r.lf.linhas[0].valor === 684.5 && r.lf.linhas[0].partes[0].valor === 684.5 && r.dp.valor === 684.5 && r.dp.divisoes[0].valor === 684.5);
t("original guardado", r.lf.linhas[0].corr.orig === 68250 && r.lf.linhas[0].corr.atual === 68450 && r.aud.original === 68250 && r.aud.dif === 200);
t("nao confirma", r.lf.linhas[0].partes[0].ok === false && r.lf.conferido === false && r.dp.confirmadoEm === 1 && r.dp.status === "direcionado");
t("entrada IA", r.lf.linhas[0].corr.hist[0].origem === "ia" && r.lf.linhas[0].corr.hist[0].de === 68250 && r.lf.linhas[0].corr.hist[0].para === 68450 && !r.lf.linhas[0].corr.manual);
t("original intocado", lf.linhas[0].valor === 682.5 && !lf.linhas[0].corr, "não pode mudar o objeto de entrada");
t("auditoria", r.aud.informadoPor === "Letícia" && r.aud.acertoId === "AC1" && r.aud.comp === "ar_x.jpg" && r.aud.lido === 68450 && r.aud.origem === "ia");
// 2. idempotente
let r2 = aplicarCorrecao(r.lf, r.dp, { pid: "p1", paraCent: 68450, origem: "ia", por: "IA" }); t("mesmo valor = sem mudança", r2.ok && r2.igual);
// 3. segunda correção manual preserva histórico
let r3 = aplicarCorrecao(r.lf, r.dp, { pid: "p1", paraCent: 68000, origem: "manual", por: "Marcus Hess", motivo: "IA leu errado", ts: 2000 });
const c3 = r3.lf.linhas[0].corr;
t("manual segunda", r3.ok && c3.hist.length === 2 && c3.orig === 68250 && c3.manual && c3.revisadoPor === "Marcus Hess" && c3.hist[0].origem === "ia" && c3.hist[1].de === 68450 && c3.hist[1].para === 68000 && r3.lf.linhas[0].valor === 680);
const rs = resumoCorr(c3, "Letícia"); t("resumo", rs.titulo === "Corrigido por Marcus Hess" && rs.teveIA && !rs.porIA && rs.dif === -250);
t("tooltip", linhasTooltip(rs).some((l) => l === "Valor informado: R$ 682,50") && linhasTooltip(rs).some((l) => l === "Diferença: - R$ 2,50") && linhasTooltip(rs).some((l) => l.startsWith("Informado por: Letícia")));
const tipIA = linhasTooltip(resumoCorr(r.lf.linhas[0].corr, "Letícia")); t("tooltip IA", tipIA[0] === "Valor informado errado" && tipIA.includes("Valor anterior: R$ 682,50") && tipIA.includes("Valor corrigido: R$ 684,50") && tipIA[3] === "Editado pela IA" && tipIA[4].startsWith("Data e horário: "));
// 4. recusas
t("fracionado", !aplicarCorrecao(Object.assign({}, lf, { linhas: [Object.assign({}, lf.linhas[0], { partes: [lf.linhas[0].partes[0], lf.linhas[0].partes[0]] })] }), null, { pid: "p1", paraCent: 100, origem: "manual", por: "M" }).ok);
t("isento", !aplicarCorrecao(lfDe("p9", 10, { isento: true }), null, { pid: "p9", paraCent: 100, origem: "manual", por: "M" }).ok);
t("dividido", !aplicarCorrecao(lf, Object.assign(dpDe("p1", 682.5), { divisoes: [{ valor: 1 }, { valor: 2 }] }), { pid: "p1", paraCent: 100, origem: "manual", por: "M" }).ok);
t("valor invalido", !aplicarCorrecao(lf, dp, { pid: "p1", paraCent: 0, origem: "manual", por: "M" }).ok);
t("pid inexistente", !aplicarCorrecao(lf, dp, { pid: "zz", paraCent: 100, origem: "manual", por: "M" }).ok);
t("so Marcus", ehMarcus({ pessoaId: 16 }) && ehMarcus({ pessoaId: "16" }) && !ehMarcus({ pessoaId: 17 }) && !ehMarcus({ perfil: "ADMIN" }) && !ehMarcus(null));
// 5. guarda do servidor
const G = (x) => JSON.parse(JSON.stringify(x));
const guardado = { lf_a: G(r.lf), dp_a: G(r.dp), lf_b: lfDe("p2", 100) };
let nv = { lf_a: G(r.lf) }; nv.lf_a.linhas[0].valor = 682.5; nv.lf_a.linhas[0].partes[0].valor = 682.5; delete nv.lf_a.linhas[0].corr;
t("guarda: tela velha nao desfaz correcao", protegerCorrecoes(guardado, nv, false) === 1 && nv.lf_a.linhas[0].valor === 684.5 && nv.lf_a.linhas[0].partes[0].valor === 684.5 && nv.lf_a.linhas[0].corr.hist.length === 1);
nv = { lf_a: G(r.lf) }; nv.lf_a.linhas[0].valor = 1; nv.lf_a.linhas[0].partes[0].valor = 1;
t("guarda: valor corrigido nao muda", protegerCorrecoes(guardado, nv, false) === 1 && nv.lf_a.linhas[0].valor === 684.5);
nv = { lf_a: G(r3.lf) };
t("guarda: historico novo vindo da tela volta", protegerCorrecoes(guardado, nv, false) === 1 && nv.lf_a.linhas[0].corr.hist.length === 1 && nv.lf_a.linhas[0].valor === 684.5);
nv = { lf_a: G(r3.lf) }; t("guarda: rota do servidor passa", protegerCorrecoes(guardado, nv, true) === 0 && nv.lf_a.linhas[0].corr.hist.length === 2);
nv = { dp_a: G(r.dp) }; nv.dp_a.valor = 682.5; nv.dp_a.divisoes[0].valor = 682.5; delete nv.dp_a.corr;
t("guarda dp", protegerCorrecoes(guardado, nv, false) === 1 && nv.dp_a.valor === 684.5 && nv.dp_a.divisoes[0].valor === 684.5 && nv.dp_a.corr.hist.length === 1);
nv = { lf_b: G(guardado.lf_b) }; nv.lf_b.linhas[0].valor = 50; nv.lf_b.linhas[0].partes[0].valor = 50;
t("guarda: valor de pagamento enviado nao muda por gravacao comum", protegerCorrecoes(guardado, nv, false) === 1 && nv.lf_b.linhas[0].valor === 100 && nv.lf_b.linhas[0].partes[0].valor === 100);
nv = { lf_b: G(guardado.lf_b) }; nv.lf_b.linhas[0].corr = { orig: 1, atual: 2, hist: [{ ts: 1, origem: "ia", por: "IA", de: 1, para: 2 }] };
t("guarda: correcao inventada some", protegerCorrecoes(guardado, nv, false) === 1 && !nv.lf_b.linhas[0].corr);
nv = { lf_b: G(guardado.lf_b) }; nv.lf_b.linhas[0].partes[0].ok = true; nv.lf_b.conferido = true;
t("guarda: confirmar continua livre", protegerCorrecoes(guardado, nv, false) === 0 && nv.lf_b.linhas[0].partes[0].ok === true);
nv = { lf_novo: lfDe("p7", 5) }; t("guarda: pagamento novo livre", protegerCorrecoes(guardado, nv, false) === 0);
// auditoria: só o servidor grava ac_*
nv = { ac_p1: null }; t("guarda: tela nao apaga auditoria", protegerCorrecoes({ ac_p1: r.aud }, nv, false) === 1 && nv.ac_p1.original === 68250);
nv = { ac_novo: { x: 1 } }; t("guarda: tela nao cria auditoria", protegerCorrecoes({}, nv, false) === 1 && !("ac_novo" in nv));
nv = { ac_p1: r.aud }; t("guarda: servidor grava auditoria", protegerCorrecoes({}, nv, true) === 0 && !!nv.ac_p1);
t("auditoria refeita da linha = a gravada", JSON.stringify(montarAuditoria(r.lf, r.dp, "p1")) === JSON.stringify(r.aud) && r.aud.anterior === 68250);
// 6. os 4 casos reais com a leitura guardada (só leitura)
const L = JSON.parse(fs.readFileSync("C:/Sorelly/lote-comprovantes/leituras.json", "utf8"));
const caso = (arq, valor, forma, parc, desc) => { const l = lfDe("c", valor, { forma, parcelas: parc }); l.linhas[0].partes[0].descricao = desc; l.linhas[0].partes[0].comprovante.url = "/api/arquivo/" + arq; return { lf: l, pid: "c", dp: null, leitura: (L[arq] && (L[arq].leitura || L[arq])), arq, grupoQtd: 1, vistos: {} }; };
const Ran = caso("ar_f239f3c34a04014dd43169bf5ddeae35.jpg", 1200, "credito", 2, "CNPJ 59 · Serenity");
const Mir = caso("ar_0f904437bec9ce29e83498ae1dafcabb.jpg", 682.5, "pix", 1, "CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34");
const Tha = caso("ar_6a4b93fa812d0e895a79720b3b1f8ec2.jpg", 265.2, "pix", 1, "CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34");
const Mic = caso("ar_a974d1ce1a63e0e2c064eff41fa189b2.jpg", 849.6, "pix", 1, "CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46");
if (!Ran.leitura) console.log("  (sem leituras.json: casos reais pulados)"); else {
  let a = avaliarAuto(Ran); t("Ranielli corrige +4,00", a.ok && a.paraCent === 120400 && a.dif === 400, JSON.stringify(a));
  a = avaliarAuto(Mir); t("Mirella NAO corrige sozinha (conta divergente)", !a.ok && /conta|outra divergência|Só o valor/i.test(a.motivo), JSON.stringify(a));
  a = avaliarAuto(Tha); t("Thayse corrige +0,40", a.ok && a.paraCent === 26560 && a.dif === 40, JSON.stringify(a));
  a = avaliarAuto(Mic); t("Michely corrige +14,00", a.ok && a.paraCent === 86360 && a.dif === 1400, JSON.stringify(a));
  t("agrupado/repetido: nao", !avaliarAuto(Object.assign({}, Ran, { grupoQtd: 2 })).ok);
  t("txid em outro comprovante: nao", !avaliarAuto(Object.assign({}, Ran, { vistos: { [String(Ran.leitura.txid).replace(/\s/g, "")]: ["outro.jpg"] } })).ok);
  const conf = G(Ran); conf.lf.linhas[0].partes[0].ok = true; t("ja confirmado: nao", !avaliarAuto(conf).ok);
  const man = G(Ran); man.lf.linhas[0].corr = { orig: 120000, atual: 120000, manual: true, hist: [{ ts: 1, origem: "manual", por: "Marcus Hess", de: 1, para: 120000, comp: "x" }] }; t("revisado pelo Marcus: IA nao altera", !avaliarAuto(man).ok && /direção/.test(avaliarAuto(man).motivo));
  const grande = G(Ran); grande.lf.linhas[0].valor = 1000; grande.lf.linhas[0].partes[0].valor = 1000; t("diferenca grande: nao", !avaliarAuto(grande).ok);
  const frac = G(Tha); frac.dp = { divisoes: [{}, {}] }; t("dp dividido: nao", !avaliarAuto(frac).ok);
  const agr = G(Tha); agr.dp = { divisoes: [{}], recebimentos: [{ grupo: "g1" }] }; t("Pix agrupado: nao", !avaliarAuto(agr).ok);
  const sem = G(Tha); sem.leitura = null; t("sem leitura: nao", !avaliarAuto(sem).ok);
  const ja = G(Tha); ja.lf.linhas[0].corr = { orig: 26520, atual: 26560, hist: [{ ts: 1, origem: "ia", por: "IA", de: 26520, para: 26560, comp: Tha.arq }] }; ja.lf.linhas[0].valor = 265.6; ja.lf.linhas[0].partes[0].valor = 265.6; t("ja corrigido: nao repete", !avaliarAuto(ja).ok);
}
console.log(falha ? "FALHOU: " + falha + " (ok " + ok + ")" : "OK " + ok + " testes");
process.exit(falha ? 1 : 0);
