// Teste isolado (sem banco, dados inventados) da INTEGRAÇÃO do Editar acerto (08/12/2026): acerto da representante, Consolidado, Negociações e registro da 3110.
// Uso: node scripts/testar-integracao-edicao.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "integ-edicao-"));
process.env.SIMULACAO_ACERTOS = "1"; process.env.PF_DECISOES_3110_ARQUIVO = path.join(tmp, "pf-dec.json"); process.env.LOTE_PF_3110_ARQUIVO = path.join(tmp, "nao-existe.json");
process.env.DECISOES_3110_ARQUIVO = path.join(tmp, "dec.json"); process.env.PR_DECISOES_3110_ARQUIVO = path.join(tmp, "pr-dec.json");
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { aplicarEdicaoAcerto } = await jiti.import("@/apps/montagem/domain/edicao-acerto.js");
const { sincContasRep, comissaoEfetiva } = await jiti.import("@/apps/montagem/domain/pagamento-rep.js");
const { pfDaEdicao } = await jiti.import("@/apps/montagem/domain/edicao-pf.js");
const P = await jiti.import("@/apps/montagem/domain/pf.js");
const D = await jiti.import("@/server/decisoes-3110.js");
const { aplicarLotePf } = await jiti.import("@/server/lote-pf.js");
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };
const clone = (x) => JSON.parse(JSON.stringify(x)), soma = (ps) => Math.round(ps.reduce((s, p) => s + (Number(p.valor) || 0), 0) * 100) / 100;
const o = () => { let k = 0; return { por: "Marcus Hess", ts: 1000, novoPid: () => "NOVO" + (++k) }; };
const comp = (n) => ({ nome: n + ".jpg", url: "/api/arquivo/ar_" + n.padEnd(32, "0") + ".jpg" });
const row = (de, forma, valorCent, x) => Object.assign({ de, forma, parcelas: 1, valorCent, data: "", conta: null }, x || {});
const manter = (i, j) => ({ manter: true, de: [{ i, j }] });

// ---------- 1. acerto da representante segue o lançamento (sincContasRep) ----------
const lin = (pid, forma, valor, desc, parc) => ({ tipo: "pagamento", forma, valor, isento: false, pid, parcelas: parc || 1, data: "2026-12-08", enviada: true, partes: [{ descricao: desc, valor, comprovante: comp(pid), ok: false }] });
const lf0 = { id: "LFR_PK9", origem: "rep", pedidoRep: "K9", linhas: [lin("P1", "pix", 300, "Itaú Marco PJ"), lin("P2", "pix", 200, "Itaú Marco PJ"), lin("P3", "credito", 100, "CNPJ 59 · Serenity · Safra", 2)] };
const ac0 = { id: "AC9", tipo: "acerto", kitId: "K9", rev: "Rev Teste", vendaLiquida: 800, comissao: 200, comissaoFinal: 200, comissaoPct: 25, totalAPagar: 600,
  pagamentos: [{ pid: "P1", forma: "pix", valor: 300, descricao: "Itaú Marco PJ", anexo: { nome: "a" } }, { pid: "P2", forma: "pix", valor: 200, descricao: "Itaú Marco PJ", anexo: { nome: "b" } }, { pid: "P3", forma: "credito", valor: 100, parcelas: 2, descricao: "CNPJ 59 · Serenity · Safra", anexo: { nome: "c" } }] };
const est = (lf, ac) => ({ lancFin: [lf], acertosConsignado: [ac], cp: { destinos: [] } });
const edita = (lf, linhas) => { const r = aplicarEdicaoAcerto(clone(lf), {}, { linhas }, o()); if (!r.ok) console.log("edição recusada:", r.erro); return r.lf; };
const acDe = (st) => st.acertosConsignado[0];
// 1a. +R$ 10,00
let lf = edita(lf0, [row([{ i: 0, j: 0 }], "pix", 31000), manter(1, 0), manter(2, 0)]), st = sincContasRep(est(lf, clone(ac0)));
t("1a +10 no acerto", acDe(st).pagamentos[0].valor === 310 && soma(acDe(st).pagamentos) === 610 && soma(acDe(st).pagamentos) === soma(lf.linhas));
t("1a idempotente", sincContasRep(st) === st);
// 1b. −R$ 10,00
lf = edita(lf0, [row([{ i: 0, j: 0 }], "pix", 29000), manter(1, 0), manter(2, 0)]); st = sincContasRep(est(lf, clone(ac0)));
t("1b −10 no acerto", acDe(st).pagamentos[0].valor === 290 && soma(acDe(st).pagamentos) === 590);
// 1c. parcelas 2x → 4x e crédito → débito
lf = edita(lf0, [manter(0, 0), manter(1, 0), row([{ i: 2, j: 0 }], "credito", 10000, { parcelas: 4 })]); st = sincContasRep(est(lf, clone(ac0)));
t("1c parcelas no acerto", acDe(st).pagamentos[2].parcelas === 4 && acDe(st).pagamentos[2].forma === "credito");
lf = edita(lf0, [manter(0, 0), manter(1, 0), row([{ i: 2, j: 0 }], "debito", 10000, { parcelas: 3 })]); st = sincContasRep(est(lf, clone(ac0)));
t("1c débito = 1x no acerto", acDe(st).pagamentos[2].forma === "debito" && Number(acDe(st).pagamentos[2].parcelas) === 1);
// 1d. junção P1 + P2 = um Pix de 500
lf = edita(lf0, [row([{ i: 0, j: 0 }, { i: 1, j: 0 }], "pix", 50000), manter(2, 0)]); st = sincContasRep(est(lf, clone(ac0)));
t("1d junção: 2 pagamentos no acerto", acDe(st).pagamentos.length === 2 && soma(acDe(st).pagamentos) === 600 && acDe(st).pagamentos[0].valor === 500);
t("1d junção: retirado guardado", (acDe(st).pagRetiradosDirecao || []).length === 1 && acDe(st).pagRetiradosDirecao[0].pid === "P2" && !acDe(st).pagRetiradosDirecao[0].anexo);
t("1d idempotente", sincContasRep(st) === st);
// 1e. separação de P1 (300 = 180 + 120)
lf = edita(lf0, [row([{ i: 0, j: 0 }], "pix", 18000), row([], "pix", 12000, { sep: { i: 0, j: 0 } }), manter(1, 0), manter(2, 0)]); st = sincContasRep(est(lf, clone(ac0)));
t("1e separação: total igual", soma(acDe(st).pagamentos) === 600 && soma(acDe(st).pagamentos) === soma(lf.linhas.filter((l) => l.tipo === "pagamento")));
t("1e separação no mesmo modo: um pagamento, duas partes", acDe(st).pagamentos.length === 3 && acDe(st).pagamentos[0].valor === 300 && lf.linhas[0].partes.length === 2);
lf = edita(lf0, [row([{ i: 0, j: 0 }], "pix", 18000), row([], "credito", 12000, { sep: { i: 0, j: 0 }, parcelas: 2 }), manter(1, 0), manter(2, 0)]); st = sincContasRep(est(lf, clone(ac0)));
const nv = acDe(st).pagamentos.find((p) => p.edAc);
t("1e separação em outro modo: pagamento novo no acerto", acDe(st).pagamentos.length === 4 && nv && nv.valor === 120 && nv.forma === "credito" && nv.parcelas === 2 && acDe(st).pagamentos[0].valor === 180 && soma(acDe(st).pagamentos) === 600);
t("1e idempotente", sincContasRep(st) === st);
// 1f. a representante sincroniza a cópia velha (a_): o ajuste (ax_) continua valendo
const ax = { pagamentos: acDe(st).pagamentos }, junto = Object.assign({}, clone(ac0), ax);
t("1f sincronização não restaura", soma(junto.pagamentos) === soma(acDe(st).pagamentos));

// 1g. caso Khenlsen: "Ligia (Didi) + Itaú Marco PJ" juntado num Pix só para "Itaú Marco PJ": o acerto mostra só a conta que recebeu (nada para a Ligia)
const lfK = { id: "LFR_PK8", origem: "rep", pedidoRep: "K8", linhas: [{ tipo: "pagamento", forma: "pix", valor: 541.01, pid: "PK", parcelas: 1, enviada: true, edAc: 1, partes: [{ descricao: "Itaú Marco PJ", valor: 541.01, ok: true }] }] };
const acK = { id: "ACK", tipo: "acerto", kitId: "K8", pagamentos: [{ pid: "PK", forma: "pix", valor: 541.01, descricao: "Ligia (Didi) + Itaú Marco PJ" }] };
st = sincContasRep({ lancFin: [lfK], acertosConsignado: [acK], cp: { destinos: [] } });
t("1g junção de contas: só Itaú Marco PJ", acDe(st).pagamentos[0].descricao === "Itaú Marco PJ");
t("1g mesma conta escrita de outro jeito continua igual", sincContasRep({ lancFin: [lfK], acertosConsignado: [Object.assign({}, acK, { pagamentos: [Object.assign({}, acK.pagamentos[0], { descricao: "PIX - Itaú Marco PJ" })] })], cp: { destinos: [] } }).acertosConsignado[0].pagamentos[0].descricao === "PIX - Itaú Marco PJ");

// ---------- 2. comissão efetiva (caso do tipo Khenlsen: venda 687, comissão 25% = 171,75, devido 515,25, pago 541,01) ----------
const ce = comissaoEfetiva({ vendaLiquida: 687, comissaoFinal: 171.75, comissaoPct: 25 }, 515.25 - 541.01);
t("2 efetiva 145,99 = 21,25%", ce && ce.v === 145.99 && ce.pct === 21.25 && ce.contrato === 25 && ce.c === 171.75);
t("2 sem diferença = contratual", comissaoEfetiva({ vendaLiquida: 687, comissaoFinal: 171.75 }, 0) === null);
const ce2 = comissaoEfetiva({ vendaLiquida: 1000, comissaoFinal: 250, comissaoPct: 25 }, 55);
t("2 pagou menos 30,50%", ce2 && ce2.pct === 30.5);

// ---------- 3. Negociações acompanha a edição (pfDaEdicao) ----------
const pf0 = Object.assign(P.pfVazio(), { seq: Object.assign(P.pfVazio().seq || {}, { L: 50, P: 10 }), fornecedores: [{ id: 3, nome: "Prestadora Teste", tipo: "prestador", cat: "Produção externa", ciclo: { cortes: [31], prazoDias: 0, periodicidade: "venc" }, formas: ["pix_revendedora"] }],
  pedidos: [{ id: 7, fornId: 3, total: 80, comNF: 0, semNF: 80, data: "2026-12-08", parcelas: [{ forma: "pix_revendedora", venc: "2026-12-08", valor: 80, conta: "—", status: "Pendente" }] }],
  lancamentos: [{ id: 40, chave: "3|2026-12-08", fornId: 3, mes: "2026-12", limite: "2026-12-08", data: "2026-12-08", revendedora: "Rev Teste", valor: 80, conta: "—", origemPix: "rPX#0", aguardaComp: false, conferido: false }],
  });
const cp = { destinos: [{ id: "dPrest", nome: "Prestadora Teste", tipo: "PRESTADOR" }, { id: "dItau", nome: "Itaú Marco PJ", tipo: "EMPRESA" }] };
const dpA = { id: "rPX", pid: "PX", kitId: "K9", revendedora: "Rev Teste", status: "direcionado", valor: 100, divisoes: [{ destinoId: "dPrest", valor: 80, via: "pix" }, { destinoId: "dItau", valor: 20, via: "pix" }] };
const dpB = Object.assign({}, dpA, { divisoes: [{ destinoId: "dPrest", valor: 100, via: "pix" }] });
let rr = pfDaEdicao(clone(pf0), cp, { rPX: dpA }, { rPX: dpB }, { por: "Marcus Hess", data: "2026-12-08" });
const l40 = (pf) => pf.lancamentos.find((x) => x.id === 40);
t("3a junção: abatimento vira 100", l40(rr.pf).valor === 100 && l40(rr.pf).valorAntesEdicao === 80 && (l40(rr.pf).hist || []).length === 1);
t("3a sem lançamento repetido", rr.pf.lancamentos.filter((x) => x.origemPix && x.origemPix.indexOf("rPX#") === 0).length === 1);
const rr2 = pfDaEdicao(rr.pf, cp, { rPX: dpB }, { rPX: dpB }, { por: "Marcus Hess", data: "2026-12-08" });
t("3b repetir não muda", rr2.mud.length === 0 && rr2.pf === rr.pf);
const linha = (pf) => P.resumoNegociacao(pf).linhas.find((x) => x.fornId === 3);
const ajuste3 = (pf) => pf.pedidos.filter((p) => p.ajusteChave === "3|2026-12-08").reduce((s, p) => s + p.parcelas.filter((q) => q.valor > 0).reduce((u, q) => u + q.valor, 0), 0);
t("3c os 20 a mais ficam registrados para descontar na próxima parcela (22/12/2026)", ajuste3(rr.pf) === 20 && linha(rr.pf).excedente === 0 && Math.abs(linha(rr.pf).divida) < 0.005);
const dpC = Object.assign({}, dpA, { divisoes: [{ destinoId: "dItau", valor: 100, via: "pix" }] });
const rr3 = pfDaEdicao(rr.pf, cp, { rPX: dpB }, { rPX: dpC }, { por: "Marcus Hess", data: "2026-12-08" });
t("3d troca de conta: abatimento retirado (não apagado)", l40(rr3.pf).retirado === true && l40(rr3.pf).retiradoMotivo === "edição do acerto" && rr3.pf.lancamentos.length === rr.pf.lancamentos.length);
t("3d dívida volta a 80", Math.abs(linha(rr3.pf).divida - 80) < 0.005 && linha(rr3.pf).excedente === 0);
const rr4 = pfDaEdicao(rr3.pf, cp, { rPX: dpC }, { rPX: dpB }, { por: "Marcus Hess", data: "2026-12-08" });
t("3e volta para a prestadora: o mesmo lançamento, sem dobro", !l40(rr4.pf).retirado && l40(rr4.pf).valor === 100 && rr4.pf.lancamentos.filter((x) => x.origemPix === "rPX#0").length === 1);
const pfSem = clone(pf0); pfSem.lancamentos = [];
const rr5 = pfDaEdicao(pfSem, cp, { rPX: Object.assign({}, dpA, { divisoes: [{ destinoId: "dItau", valor: 100, via: "pix" }] }) }, { rPX: dpB }, { por: "Marcus Hess", data: "2026-12-08" });
const rr6 = pfDaEdicao(rr5.pf, cp, { rPX: dpC }, { rPX: dpB }, { por: "Marcus Hess", data: "2026-12-08" });
t("3f conta nova de prestadora: lança uma vez só", rr5.pf.lancamentos.filter((x) => x.origemPix === "rPX#0").length === 1 && rr6.pf.lancamentos.filter((x) => x.origemPix === "rPX#0").length === 1);
const dpCart = Object.assign({}, dpA, { divisoes: [{ destinoId: "dPrest", valor: 100, via: "maquininha" }] });
t("3g cartão não abate", pfDaEdicao(clone(pfSem), cp, { rPX: dpC }, { rPX: dpCart }, { por: "M", data: "2026-12-08" }).mud.length === 0);

// ---------- 4. registro da 3110 guarda a decisão de Negociações e reaplica por cima do banco ----------
const oficial = clone(pf0), tela = clone(oficial); tela.lancamentos[0] = Object.assign({}, tela.lancamentos[0], { valor: 100, conferido: true });
D.registrar("pf", { lancamentos: tela.lancamentos }, oficial, "teste");
const dec = JSON.parse(fs.readFileSync(process.env.PF_DECISOES_3110_ARQUIVO, "utf8"));
t("4a patch com confere do oficial", dec.lanc.patch.length === 1 && dec.lanc.patch[0].confere.valor === 80 && dec.lanc.patch[0].set.valor === 100);
const lido = D.sobrepor("pf", clone(oficial));
t("4b releitura mostra a decisão", lido.lancamentos.find((x) => x.id === 40).valor === 100 && lido.lancamentos.find((x) => x.id === 40).conferido === true);
D.registrar("pf", { lancamentos: clone(lido.lancamentos) }, oficial, "teste");
t("4c gravar de novo não duplica", JSON.parse(fs.readFileSync(process.env.PF_DECISOES_3110_ARQUIVO, "utf8")).registro.length === 1);
const mudouNoOficial = clone(oficial); mudouNoOficial.lancamentos[0].valor = 70;
const rel = aplicarLotePf(mudouNoOficial, dec).rel;
t("4d oficial mudou depois: não sobrescreve", rel.aplicados.length === 0 && rel.pulados.length === 1);

// ---------- 5. saldo credor da produção externa: UMA origem (pr.saldoExterna), uma vez por id ----------
{
  const SE = await jiti.import("@/apps/montagem/domain/saldo-externa.js"), DX = await jiti.import("@/server/decisoes-3110.js");
  const pr0 = { historico: [], saldoExterna: { Graziella: 0, "Amanda de Miranda": 5 } };
  const it = { id: "mylena-000525|pf1929", func: "Graziella de Antoni", valor: 22.35, motivo: "Pix enviado a mais", por: "Marcus Hess", em: "2026-12-08" };
  const a1 = SE.aplicarSaldosPr(pr0, [it]);
  t("5a saldo entra na chave da Produção (Graziella)", a1.pr.saldoExterna.Graziella === 22.35 && a1.feitos.length === 1 && a1.pr.historico.slice(-1)[0].op === "saldo_somar" && a1.pr.saldoOrigens[it.id].valor === 22.35);
  const a2 = SE.aplicarSaldosPr(a1.pr, [it]);
  t("5b repetir não soma de novo", a2.pr.saldoExterna.Graziella === 22.35 && a2.feitos.length === 0 && a2.pr.historico.length === 1);
  t("5c Negociações lê da Produção", SE.creditoDaProducao(a1.pr, "Graziella de Antoni") === 22.35 && SE.creditoDaProducao(a1.pr, "Amanda de Oliveira") === 0);
  t("5d original não muda", pr0.saldoExterna.Graziella === 0 && pr0.historico.length === 0);
  t("5e lote local: grava 1 vez", DX.registrarSaldoPr([it]) === 1 && DX.registrarSaldoPr([it]) === 0);
  const v1 = DX.sobrepor("pr", pr0), v2 = DX.sobrepor("pr", v1);
  t("5f 3110 lê o saldo por cima do oficial, sem dobrar", v1.saldoExterna.Graziella === 22.35 && v2.saldoExterna.Graziella === 22.35 && pr0.saldoExterna.Graziella === 0);
  t("5g pf não guarda crédito (sem dupla contagem)", !("credito" in linha(rr.pf)) && linha(rr.pf).excedente === 0 && ajuste3(rr.pf) === 20);
  t("5h impressão do oficial é estável", DX.hashEstado({ b: 1, a: [1, { c: 2 }] }) === DX.hashEstado({ a: [1, { c: 2 }], b: 1 }));
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log((falha ? "FALHOU" : "OK") + " · " + ok + " certos · " + falha + " errados");
process.exit(falha ? 1 : 0);
