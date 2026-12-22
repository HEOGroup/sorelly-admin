// Pix a mais na Produção de peças desconta na próxima parcela, de dezembro/2026 em diante (Lucas, 22/12/2026).
// Rodar: node --import ./scripts/lib/alias-src.mjs scripts/testar-pix-a-mais-producao.mjs
import * as M from "@/apps/montagem/domain/pf";
import { linhasProducaoPf, consolidarProducaoPf } from "@/apps/montagem/domain/pf-mes";
const P = M.pfVazio ? M : M.default;
let ok = 0, ruim = 0; const t = (n, c, x) => { if (c) ok++; else { ruim++; console.log("FALHOU: " + n + (x !== undefined ? " · " + JSON.stringify(x) : "")); } };
const r2 = (v) => Math.round(v * 100) / 100, igual = (a, b) => Math.abs(a - b) < 0.005;
const ped = (id, venc, valor) => ({ id, fornId: 3, numero: "Conta " + id, ref: "", cnpj: "Sem NF", nfTipo: "sem", total: valor, comNF: 0, semNF: valor, data: venc, parcelas: [{ forma: "pix_revendedora", venc, valor, conta: "—", status: "Pendente" }] });
const pix = (id, venc, valor) => ({ id, chave: "3|" + venc, fornId: 3, mes: venc.slice(0, 7), limite: venc, data: venc, revendedora: "Revendedora Teste", valor, conta: "—", conferido: true });
const mundo = (cat, pedidos, lancamentos) => { const v = P.pfVazio(); return { ...v, seq: { ...(v.seq || {}), L: 500, P: 500 }, fornecedores: [{ id: 3, nome: "Prestadora Teste", tipo: "prestador", cat, ciclo: { cortes: [31], prazoDias: 0, periodicidade: "venc" }, formas: ["pix_revendedora"] }], pedidos, lancamentos }; };
const salvar = (pf) => P.pfReduz({ pf }, { type: "PF", op: "mut", por: "teste", fn: () => {} }).patch.pf;
const datas = (pf) => { const o = {}; P.janelasDoForn(pf, 3).forEach((j) => { const p = P.pagoJanela(pf, j.chave); o[j.limite] = { devido: r2(j.total), pago: r2(p), falta: r2(j.total - p) }; }); return o; };
const direcionar = (pf) => r2(consolidarProducaoPf(linhasProducaoPf(pf, null)).reduce((t, g) => t + g.saldo, 0));
const credito = (pf) => P.creditoExterna(pf, pf.fornecedores[0]);

for (const cat of ["Produção de peças", "Produção externa"]) {
  // 1. mesmo mês: 376,50 pago em 08/12 para 354,15; conta de 741,30 em 30/12
  const a = salvar(mundo(cat, [ped(1, "2026-12-08", 354.15), ped(2, "2026-12-30", 741.3)], [pix(10, "2026-12-08", 376.5)])), da = datas(a);
  t(cat + " 1a a data paga a mais fica quitada, sem sobra", igual(da["2026-12-08"].falta, 0), da);
  t(cat + " 1b os 22,35 saem da próxima parcela", igual(da["2026-12-30"].falta, 718.95), da);
  t(cat + " 1b2 a data de 08/12 mostra o Pix inteiro", igual(da["2026-12-08"].devido, 376.5) && igual(da["2026-12-08"].pago, 376.5), da);
  t(cat + " 1b3 o Direcionar mostra 718,95 para pagar, não 741,30", igual(direcionar(a), 718.95), direcionar(a));
  t(cat + " 1c nenhum crédito fica aberto (não desconta duas vezes)", credito(a) === 0, credito(a));
  t(cat + " 1d o Pix e as parcelas cadastradas não mudam", a.lancamentos.find((l) => l.id === 10).valor === 376.5 && a.pedidos.find((p) => p.id === 1).total === 354.15 && a.pedidos.find((p) => p.id === 2).total === 741.3);
  t(cat + " 1e o total pago no mês continua o dos Pix", igual(da["2026-12-08"].pago + da["2026-12-30"].pago, 376.5), da);
  const a2 = salvar(a); t(cat + " 1f salvar de novo não muda nada", JSON.stringify(datas(a2)) === JSON.stringify(da) && a2.lancamentos.length === a.lancamentos.length && a2.pedidos.length === a.pedidos.length);
  // 2. mês seguinte
  const b = salvar(mundo(cat, [ped(1, "2026-12-30", 100), ped(2, "2027-01-29", 300)], [pix(10, "2026-12-30", 130)])), db = datas(b);
  t(cat + " 2a dezembro mostra o Pix inteiro", igual(db["2026-12-30"].devido, 130) && igual(db["2026-12-30"].pago, 130), db);
  t(cat + " 2b janeiro desce 30,00", igual(db["2027-01-29"].devido, 270), db);
  t(cat + " 2b2 Direcionar mostra 270,00", igual(direcionar(b), 270), direcionar(b));
  t(cat + " 2c fica registrado como Diferença enviada a mais", b.pedidos.filter((p) => p.ajusteChave === "3|2026-12-30").length === 1);
  // 3. sem próxima parcela: registra e desconta quando a parcela entrar
  const c = salvar(mundo(cat, [ped(1, "2026-12-31", 43.2)], [pix(10, "2026-12-31", 72)])), dc = datas(c);
  t(cat + " 3a sobra registrada", igual(dc["2026-12-31"].devido, 72) && igual(dc["2026-12-31"].falta, 0), dc);
  const c2 = salvar({ ...c, pedidos: c.pedidos.concat([ped(2, "2027-01-29", 200)]) }), dc2 = datas(c2);
  t(cat + " 3b parcela nova já entra com o desconto", igual(dc2["2027-01-29"].devido, 171.2), dc2);
  // 4. Pix corrigido para o valor certo: o desconto sai sozinho
  const d = salvar({ ...b, lancamentos: b.lancamentos.map((l) => (l.id === 10 ? { ...l, valor: 100 } : l)) }), dd = datas(d);
  t(cat + " 4 Pix corrigido desfaz o desconto", igual(dd["2027-01-29"].devido, 300) && igual(dd["2026-12-30"].devido, 100), dd);
  // 4b. conta de 31/12 paga certa e conta de 29/12 aberta: a paga NÃO reabre
  const p1 = salvar(mundo(cat, [ped(1, "2026-12-29", 30), ped(2, "2026-12-31", 43.2)], [pix(10, "2026-12-31", 43.2)])), dp1 = datas(p1);
  t(cat + " 4b conta paga não reabre por causa de outra data", igual(dp1["2026-12-31"].falta, 0) && igual(dp1["2026-12-31"].pago, 43.2) && igual(dp1["2026-12-29"].falta, 30) && p1.lancamentos.length === 1, dp1);
  // 4c. a sobra de 31/12 cobre a conta aberta de 29/12 do mesmo mês
  const p2 = salvar(mundo(cat, [ped(1, "2026-12-29", 30), ped(2, "2026-12-31", 43.2)], [pix(10, "2026-12-31", 72)])), dp2 = datas(p2);
  t(cat + " 4c sobra de 31/12 desconta em 29/12", igual(dp2["2026-12-29"].falta, 1.2) && igual(dp2["2026-12-31"].falta, 0) && igual(direcionar(p2), 1.2), { dp2, d: direcionar(p2) });
  // 5. novembro/2026 não muda
  const n = salvar(mundo(cat, [ped(1, "2026-11-26", 409.05), ped(2, "2026-12-08", 369.45)], [pix(10, "2026-11-26", 493.5)])), dn = datas(n);
  t(cat + " 5a novembro fica como está", igual(dn["2026-11-26"].devido, 409.05) && igual(dn["2026-12-08"].devido, 369.45) && !n.pedidos.some((p) => p.ajusteChave), dn);
  t(cat + " 5b a sobra de novembro continua como crédito informado", igual(credito(n), 84.45), credito(n));
}
// 6. os outros continuam iguais: fornecedor de peças em novembro e dezembro
const o = datas(salvar(mundo("Prestador", [ped(1, "2026-11-30", 100), ped(2, "2026-12-30", 300)], [pix(10, "2026-11-30", 130)])));
t("6 outro prestador: novembro já valia e continua", igual(o["2026-11-30"].devido, 130) && igual(o["2026-12-30"].devido, 270), o);
console.log((ruim ? "FALHOU " + ruim + " · " : "") + ok + " ok"); process.exit(ruim ? 1 : 0);
