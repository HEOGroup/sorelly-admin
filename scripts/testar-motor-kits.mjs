// Testes do motor inteligente de kits com dados INVENTADOS (nenhum banco, nenhuma rede). Rodar: node scripts/testar-motor-kits.mjs
import { createJiti } from "jiti"; import path from "node:path"; import { fileURLToPath } from "node:url";
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), jiti = createJiti(import.meta.url, { alias: { "@": path.join(raiz, "src") } });
const M = await jiti.import(path.join(raiz, "src/apps/montagem/domain/motor-kits.js")), C = await jiti.import(path.join(raiz, "src/apps/montagem/domain/motor-kits-ciclos.js")), { CFG0 } = await jiti.import(path.join(raiz, "src/apps/montagem/domain/config.js"));
let ok = 0, ruim = 0; const certo = (n, v, x) => { if (v) ok++; else { ruim++; console.log("FALHOU:", n, x === undefined ? "" : JSON.stringify(x)); } };
const cfg = CFG0, PRECO = { aneis: 60, brincos: 80, select: 75, trios: 120, pulseiras: 100, conjuntos: 160, colares: 130, infantil: 60, masculino: 120, tornozeleiras: 90 };
const dia = (n) => new Date(Date.parse("2026-01-05") + n * 864e5).toISOString().slice(0, 10);
const ciclo = (n, env, vend, v = 8000, cli = "T") => ({ cli, env: dia(n), fech: dia(n + 30), dias: 30, plan: 30, v, q: 90, s: 0, vS: M.CATS.reduce((s, t) => s + (vend[t] || 0) * PRECO[t], 0), mot: null, T: Object.fromEntries(M.CATS.filter((t) => env[t] > 0).map((t) => [t, { e: env[t], vE: env[t] * PRECO[t], s: vend[t] || 0, vS: (vend[t] || 0) * PRECO[t], b: 0, o: 0, r: env[t] - (vend[t] || 0), x: {}, rep: 0 }])), conds: [{ id: "x" }] });
const ENV = { aneis: 14, brincos: 20, select: 12, trios: 2, pulseiras: 12, conjuntos: 3, colares: 16, infantil: 5, masculino: 5, tornozeleiras: 2 }, VEND = Object.fromEntries(M.CATS.map((t) => [t, Math.round(ENV[t] * 0.2)]));
const outras = Array.from({ length: 400 }, (_, i) => ciclo(200 + (i % 60), ENV, VEND, [8000, 10000, 15000][i % 3], "o" + i)), ref = M.montarReferencia(outras, "2026-12-01");
const roda = (ciclos, o = {}) => M.recomendarKit({ ciclos, referencia: ref, cfg, prefs: {}, atual: ciclos.length ? { valor: ciclos[ciclos.length - 1].v, q: {} } : null, motorAtual: null, ...o });
const fecha = (n, r) => { certo(n + ": soma das peças", r.tipos.reduce((s, t) => s + t.robo, 0) === r.pecas); certo(n + ": soma em reais", Math.abs(r.tipos.reduce((s, t) => s + t.robo * t.preco, 0) - r.total) < 0.05); certo(n + ": dentro do orçamento", r.total <= r.orcamento + 0.01, [r.total, r.orcamento]); certo(n + ": inteiras e sem negativo", r.tipos.every((t) => Number.isInteger(t.robo) && t.robo >= 0)); certo(n + ": motivo em todos", r.tipos.every((t) => t.motivo.length > 5)); certo(n + ": sem número quebrado", !/NaN|undefined|Infinity/.test(JSON.stringify(r))); };
const tipo = (r, t) => r.tipos.find((x) => x.id === t), sem = (...l) => Object.assign({}, VEND, Object.fromEntries(l.map((t) => [t, 0])));
const serie = (n, f) => Array.from({ length: n }, (_, i) => f(i, i * 35));
for (const cen of Object.keys(M.CENARIOS)) {
  const normal = serie(5, (i, d) => ciclo(d, ENV, VEND));
  let r = roda([], { cenario: cen }); fecha(cen + " sem histórico", r); certo("sem histórico: confiança baixa", r.confianca.nome === "Baixa"); certo("sem histórico: valor oficial", r.valor === (cfg.kitSemVendas || 6000)); certo("sem histórico: nada suspenso", r.tipos.every((t) => t.robo > 0 && t.decisao === "dados"));
  r = roda(normal, { cenario: cen }); fecha(cen + " normal", r); certo("normal: nada suspenso", r.tipos.every((t) => t.robo > 0)); certo("normal: igual de novo", JSON.stringify(r) === JSON.stringify(roda(normal, { cenario: cen })));
  fecha(cen + " tudo zero", roda(serie(5, (i, d) => ciclo(d, ENV, {})), { cenario: cen }));
  fecha(cen + " um acerto", roda([ciclo(0, ENV, VEND)], { cenario: cen })); certo(cen + ": um acerto só mantém o valor", roda([ciclo(0, ENV, VEND)], { cenario: cen }).valor === 8000);
  for (const V of [5000, 7000, 12500, 25000]) fecha(cen + " valor " + V, roda(normal, { cenario: cen, valor: V }));
  // só um acerto alto não sobe o kit; e um só acerto baixo não desce
  const POUCO = Object.fromEntries(M.CATS.map((t) => [t, Math.floor(ENV[t] * 0.17)])), calmo = serie(5, (i, d) => ciclo(d, ENV, POUCO)), alto = calmo.slice(); alto[4] = ciclo(140, ENV, Object.fromEntries(M.CATS.map((t) => [t, ENV[t]]))); certo(cen + ": um acerto alto não sobe", roda(alto, { cenario: cen }).valor <= 8000, roda(alto, { cenario: cen }).valor);
  const baixo = calmo.slice(); baixo[4] = ciclo(140, ENV, {}); certo(cen + ": um acerto zero não desce", roda(baixo, { cenario: cen }).valor === roda(calmo, { cenario: cen }).valor, [roda(baixo, { cenario: cen }).valor, roda(calmo, { cenario: cen }).valor]);
  r = roda(normal, { cenario: cen, prefs: { infantil: { vende: false } } }); certo("não vende, mas vendeu: não zera", tipo(r, "infantil").robo > 0 && /conferir/.test(tipo(r, "infantil").motivo));
  r = roda(serie(5, (i, d) => ciclo(d, ENV, sem("infantil"))), { cenario: cen, prefs: { infantil: { vende: false } } }); certo("não vende e não vendeu: zero", tipo(r, "infantil").robo === 0 && tipo(r, "infantil").decisao === "suspender"); fecha(cen + " restrição", r);
}
// suspensão: pouca peça nunca suspende; muita chance sem venda suspende; anéis também podem chegar a zero
let r = roda(serie(6, (i, d) => ciclo(d, ENV, sem("aneis")))); certo("anéis suspensos", tipo(r, "aneis").robo === 0 && tipo(r, "aneis").decisao === "suspender", tipo(r, "aneis")); fecha("anéis suspensos", r);
const dois = roda(serie(6, (i, d) => ciclo(d, ENV, sem("aneis"))), { destino: "reduzir" }); certo("reduzir: kit menor", dois.orcamento < dois.valor && Math.abs(dois.valor - dois.liberado - dois.orcamento) < 0.02, [dois.valor, dois.liberado, dois.orcamento]); fecha("reduzir", dois);
certo("sem suspensão: volta a ter", tipo(roda(serie(6, (i, d) => ciclo(d, ENV, sem("aneis"))), { suspender: false }), "aneis").robo > 0);
r = roda(serie(6, (i, d) => ciclo(d, { ...ENV, trios: 1 }, sem("trios")))); certo("pouco enviada não suspende", tipo(r, "trios").robo > 0, tipo(r, "trios"));
r = roda(serie(6, (i, d) => ciclo(d, { ...ENV, masculino: 0 }, sem("masculino")))); certo("nunca enviada: falta informação", tipo(r, "masculino").situacao === "nunca" && tipo(r, "masculino").robo > 0);
r = roda(serie(8, (i, d) => ciclo(d, i >= 5 ? { ...ENV, aneis: 0 } : ENV, sem("aneis")))); certo("fora há 3 kits: reteste pequeno", tipo(r, "aneis").decisao === "retestar" && tipo(r, "aneis").robo >= 2 && tipo(r, "aneis").robo < 12, tipo(r, "aneis"));
r = roda(serie(8, (i, d) => ciclo(d, i >= 7 ? { ...ENV, aneis: 0 } : ENV, sem("aneis")))); certo("fora há 1 kit: segue suspensa", tipo(r, "aneis").situacao === "suspensa" && tipo(r, "aneis").robo === 0, tipo(r, "aneis"));
r = roda(serie(7, (i, d) => ciclo(d, ENV, i === 6 ? VEND : sem("aneis")))); certo("voltou a vender: recuperada", tipo(r, "aneis").situacao === "recuperada" && tipo(r, "aneis").robo > 0, tipo(r, "aneis"));
const rep = serie(6, (i, d) => ciclo(d, ENV, sem("aneis"))); rep.forEach((c) => { c.T.aneis.rep = 0.9; }); r = roda(rep); certo("modelos repetidos: testa antes", tipo(r, "aneis").decisao === "retestar" && /modelos/.test(tipo(r, "aneis").motivo), tipo(r, "aneis"));
// sem vazamento: ciclo futuro não muda a referência
certo("referência ignora o futuro", JSON.stringify(M.montarReferencia(outras, "2026-08-25").R) === JSON.stringify(M.montarReferencia(outras.filter((c) => c.fech < "2026-08-25"), "2026-08-25").R));
// ciclos: reposição junta, reemissão não conta duas vezes, troca e brinde fora da venda, não fecha sai com motivo
const prod = { A: { grupo: "01", descricao: "ANEL OURO" }, B: { grupo: "02", descricao: "BRINCO OURO" } }, tp = (c) => C.tipoDoProduto(c, prod[c]);
const cd = (id, a, b, x = {}) => ({ afi_codigo: id, afi_cliente: "T", afi_vendedor: "1", afi_status: "F", afi_data: dia(a), afi_dtfechamento: dia(b), afi_prevdevol: dia(a + 30), ...x });
const monta = (conds, it, vd) => C.ciclosDaRevendedora({ conds, itens: new Map(Object.entries(it)), vendas: new Map(Object.entries(vd)), tipo: tp });
let z = monta([cd("1", 0, 30), cd("2", 10, 31, { afi_xreposicao: "S" })], { 1: [["1", 1, "A", 40, 50, 6, 34]], 2: [["2", 1, "B", 10, 50, 2, 8]] }, { 1: [["v", 1, "A", 4, 50, 50, "S001", "N", "1", 1], ["v", 2, "A", 1, 50, 50, "S009", "N", "1", 1], ["v", 3, "A", 1, 50, 50, "S006", "N", "1", 1]], 2: [["v", 4, "B", 2, 50, 50, "S001", "N", "2", 1]] });
certo("reposição junta em um ciclo", z.ciclos.length === 1 && z.ciclos[0].q === 50 && z.ciclos[0].s === 6, z.ciclos); certo("brinde e troca não são venda", z.ciclos[0].T.aneis.s === 4 && z.ciclos[0].T.aneis.b === 1 && z.ciclos[0].T.aneis.o === 1 && C.disponivel(z.ciclos[0].T.aneis) === 38);
z = monta([cd("1", 0, 20), cd("2", 20, 50)], { 1: [["1", 1, "A", 40, 50, 0, 40]], 2: [["2", 1, "A", 40, 50, 3, 37]] }, { 2: [["v", 1, "A", 3, 50, 50, "S001", "N", "2", 1]] }); certo("reemissão conta uma vez", z.ciclos.length === 1 && z.ciclos[0].q === 40 && z.ciclos[0].env === dia(0) && z.trilha.length === 1, z);
z = monta([cd("1", 0, 30)], { 1: [["1", 1, "A", 40, 50, 9, 31]] }, {}); certo("venda que não bate sai com motivo", !!z.ciclos[0].mot && z.trilha.length === 1);
certo("produto sem cadastro não some", C.tipoDoProduto("ZZZ", null).t === "sem_cadastro");
r = roda(serie(5, (i, d) => ciclo(d, ENV, VEND, 12000)), { atual: { valor: 23000, q: {} } }); certo("kit aberto inchado não vira base", r.base === 12000 && r.valor <= 12500, [r.base, r.valor]);
r = roda(serie(5, (i, d) => ciclo(d, ENV, {}, 23000))); certo("kit acima do limite da faixa volta para o limite (15/12/2026)", r.valor === r.limite.teto && r.valor < 20000 && /limite/.test(r.valorMotivo), [r.valor, r.limite]);
r = roda(serie(5, (i, d) => ciclo(d, ENV, sem("infantil", "aneis"))), { suspender: false, prefs: { infantil: { vende: false } } }); certo("não vende vale com a suspensão desligada", tipo(r, "infantil").robo === 0 && tipo(r, "aneis").robo > 0 && /desligada/.test(tipo(r, "aneis").motivo), tipo(r, "aneis").motivo);
certo("reduzir: o motivo diz quanto saiu", /tiram R\$/.test(dois.valorMotivo), dois.valorMotivo);
console.log(ruim ? ruim + " falharam, " + ok + " certos" : "TUDO CERTO: " + ok + " verificações"); process.exitCode = ruim ? 1 : 0;
