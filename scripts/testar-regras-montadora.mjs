// DECISÕES DE 15/12/2026 (Marcus): média por ciclo, Equilibrado, suspensão após 3 ciclos e repartição. Dados INVENTADOS, sem banco e sem rede. Rodar: node scripts/testar-regras-montadora.mjs
import { createJiti } from "jiti"; import path from "node:path"; import { fileURLToPath } from "node:url";
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), jiti = createJiti(import.meta.url, { alias: { "@": path.join(raiz, "src") } }), de = (p) => jiti.import(path.join(raiz, "src/apps/montagem/domain/" + p));
const M = await de("motor-kits.js"), C = await de("motor-kits-ciclos.js"), A = await de("media-ciclos.js"), S = await de("sugestao-inteligente.js"), V = await de("vendas.js"), MA = await de("montagem-avulsa.js"), { CFG0 } = await de("config.js");
let ok = 0, ruim = 0; const certo = (n, v, x) => { if (v) ok++; else { ruim++; console.log("FALHOU:", n, x === undefined ? "" : JSON.stringify(x)); } };
// ---------- 1. MÉDIA POR CICLO ----------
const cic = (env, fech, vS, o = {}) => ({ env, fech, vS, apoioV: 0, mot: null, conds: [{ id: "C" + fech, vendas: vS > 0 ? ["V" + fech] : [] }], ...o });
const ven = (c) => ({ id: "V" + c.fech, d: c.fech, valor: c.vS + c.apoioV, conds: ["C" + c.fech] });
const cs = [cic("2026-06-23", "2026-07-24", 5830), cic("2026-07-24", "2026-08-31", 8242), cic("2026-08-31", "2026-10-30", 14006), cic("2026-10-30", "2026-12-10", 12758, { apoioV: 1630 })];
let m = A.acertosPorCiclo({ ciclos: cs, abertas: [{ id: "AB", env: "2026-12-10" }], vendas: [...cs.map(ven), { id: "R20", d: "2026-08-04", valor: 20, conds: [] }, { id: "BONUS", d: "2026-09-22", valor: 0, conds: [] }, { id: "HOJE", d: "2026-12-15", valor: 834, conds: [] }], corte: "2025-12-15" });
const med = (l) => V.calculoMediaKit(l, null, CFG0, { histCompleto: true, comZero: true });
certo("complemento soma no ciclo e não vira acerto", m.acertos.length === 4 && m.acertos[2].v === 8262 && m.acertos[2].complementos[0].id === "R20", m.acertos);
certo("porta-joias vendido é venda", m.acertos[0].v === 14388); certo("média 10.621,50", med(m.acertos).media === 10621.5, med(m.acertos).media);
certo("compra com kit aberto espera o fechamento", !m.acertos.some((x) => x.vendas.includes("HOJE")) && m.trilha.some((x) => /HOJE/.test(x.id) && /aberto/.test(x.motivo)));
certo("nenhuma receita some", Math.abs(m.acertos.reduce((s, x) => s + x.v, 0) - (5830 + 8242 + 14006 + 14388 + 20)) < 0.01);
m = A.acertosPorCiclo({ ciclos: [cic("2026-07-01", "2026-08-01", 900), cic("2026-08-01", "2026-09-01", 0), cic("2026-09-01", "2026-10-01", 35)], vendas: [{ id: "V2026-08-01", d: "2026-08-01", valor: 900, conds: ["C2026-08-01"] }, { id: "V2026-10-01", d: "2026-10-01", valor: 35, conds: ["C2026-10-01"] }] });
certo("ciclo completo com zero e ciclo baixo contam", m.acertos.length === 3 && med(m.acertos).media === 311.67 || Math.abs(med(m.acertos).media - 935 / 3) < 0.01, med(m.acertos).media);
certo("sem comZero a conta antiga não muda", V.calculoMediaKit(m.acertos, null, CFG0, { histCompleto: true }).n === 2);
m = A.acertosPorCiclo({ ciclos: [cic("2026-08-01", "2026-08-08", 0, { mot: "Menos de 15 dias com as peças" }), cic("2026-08-08", "2026-09-10", 0, { mot: "A venda não bate com o kit" }), cic("2026-09-10", "2026-12-01", 0, { mot: "Mais de 75 dias com as peças" })], vendas: [] });
certo("zero sem ciclo completo ou sem registro não conta; zero de ciclo longo conta", m.acertos.length === 1 && m.acertos[0].d === "2026-12-01" && m.trilha.length === 2, m);
m = A.acertosPorCiclo({ ciclos: [cic("2026-08-01", "2026-09-01", 700)], vendas: [{ id: "V2026-09-01", d: "2026-09-01", valor: 700, conds: ["C2026-09-01"] }, { id: "SOLTA", d: "2026-05-01", valor: 12, conds: [] }] });
certo("sem prova para tirar: mantém e sinaliza", m.acertos.length === 2 && m.acertos[1].duvida && m.trilha.some((x) => /Conferir/.test(x.motivo)));
m = A.acertosPorCiclo({ ciclos: [cic("2026-08-01", "2026-09-01", 700)], vendas: [] }); certo("venda fora da base: usa as peças vendidas, não zero", m.acertos[0].v === 700 && /fora da base/.test(m.trilha[0].motivo));
m = A.acertosPorCiclo({ ciclos: [cic("2026-08-01", "2026-09-01", 700)], vendas: [{ id: "V2026-09-01", d: "2026-09-01", valor: 400, conds: ["C2026-09-01"] }, { id: "B", d: "2026-09-03", valor: 300, conds: ["C2026-09-01"] }] }); certo("duas vendas do mesmo ciclo = um acerto", m.acertos.length === 1 && m.acertos[0].v === 700);
// ---------- 2. EQUILIBRADO ----------
certo("regra das montadoras", JSON.stringify(S.REGRA_MONTADORA) === '{"cenario":"equilibrado","ciclos":3,"suspender":true,"destino":"redistribuir"}' && Object.isFrozen(S.REGRA_MONTADORA));
// ---------- 3 e 4. SUSPENSÃO E REPARTIÇÃO ----------
const PRECO = { aneis: 60, brincos: 80, select: 75, trios: 120, pulseiras: 100, conjuntos: 160, colares: 130, infantil: 60, masculino: 120, tornozeleiras: 90 }, ENV = { aneis: 14, brincos: 20, select: 12, trios: 4, pulseiras: 12, conjuntos: 4, colares: 16, infantil: 8, masculino: 8, tornozeleiras: 4 };
const dia = (n) => new Date(Date.parse("2026-01-05") + n * 864e5).toISOString().slice(0, 10);
const ciclo = (n, muda = {}, cli = "T") => ({ cli, env: dia(n), fech: dia(n + 30), dias: 30, plan: 30, v: 8000, q: 100, s: 20, mot: null, vS: 900, apoioV: 0, conds: [{ id: "c" + n, vendas: [] }], T: Object.fromEntries(M.CATS.map((t) => { const e = ENV[t], s = Math.round(e * 0.22), z = { e, s, r: e - s, d: 0, b: 0, o: 0, vE: e * PRECO[t], vS: s * PRECO[t], ...(muda[t] || {}) }; return [t, z]; })) });
// aneis giram menos nas semelhantes (senão a regra do giro segura a suspensão)
const ref = M.montarReferencia(Array.from({ length: 500 }, (_, i) => ciclo(200 + (i % 60), { aneis: { s: 2 }, masculino: { s: i % 2 ? 1 : 2 } }, "o" + i)), "2026-12-01");
const Z = { s: 0, vS: 0 }, roda = (l, o = {}) => M.recomendarKit({ ciclos: l, referencia: ref, cfg: CFG0, prefs: {}, cenario: "equilibrado", susp: { ciclos: 3 }, destino: "redistribuir", atual: { valor: 8000, q: {} }, motorAtual: null, mediaVenda: 900, ...o });
const serie = (f) => Array.from({ length: 6 }, (_, i) => ciclo(i * 35, f(i))), T = (r, t) => r.tipos.find((x) => x.id === t), conta = (r) => Math.round(r.tipos.reduce((s, t) => s + t.robo * t.preco, 0) * 100) / 100;
const normal = roda(serie(() => ({})));
let r = roda(serie((i) => (i >= 3 ? { aneis: Z } : {}))), a = T(r, "aneis");
certo("3 ciclos sem venda e critérios atendidos: anéis em zero", a.robo === 0 && a.decisao === "suspender" && a.seca.ciclos === 3, a); certo("valor liberado", r.liberado > 0);
certo("repartiu sem aumentar o orçamento", r.valor === 8000 && conta(r) <= 8000.01 && conta(r) > 7800 && Math.abs(conta(r) - r.total) < 0.05, [conta(r), r.total]);
// 3.3: só recebe quem tem venda comprovada dela. Orçamento folgado para o valor liberado ter para onde ir
certo("sem categoria comprovada ninguém recebe", r.tipos.every((t) => !t.recebeu));
r = roda(serie((i) => ({ select: { s: 8, vS: 600 }, ...(i >= 3 ? { aneis: Z } : {}) })), { mediaVenda: 900, valor: 8000, cfg: { ...CFG0, pecasKit: CFG0.pecasKit.map((l) => ({ ...l, q: l.q.map((n) => Math.max(1, Math.round(n * 0.7))) })) } });
const rec = r.tipos.filter((t) => t.recebeu > 0); certo("quem recebeu não está suspensa nem fraca", rec.length > 0 && rec.every((t) => t.robo > 0 && !["semvenda", "suspensa", "reteste", "restricao", "baixo"].includes(t.situacao)), rec.map((t) => t.id));
certo("só a categoria que ela vende bem recebeu", rec.every((t) => t.gosto >= 1) && rec.some((t) => t.id === "select"), rec.map((t) => [t.id, t.gosto]));
certo("recebido + sem destino fecha com o liberado", Math.abs(rec.reduce((s, t) => s + t.recebeu, 0) + r.semDestino - r.liberado) < 2, [rec.map((t) => [t.id, t.recebeu]), r.semDestino, r.liberado]);
certo("nenhuma categoria passa do afastamento do cenário", r.tipos.every((t) => t.robo <= Math.ceil(t.tabela * 1.6) + 2), r.tipos.map((t) => [t.id, t.robo, t.tabela]));
certo("peças inteiras", r.tipos.every((t) => Number.isInteger(t.robo) && t.robo >= 0));
r = roda(serie((i) => (i >= 4 ? { aneis: Z } : {}))); certo("2 ciclos sem venda não suspende", T(r, "aneis").robo > 0 && T(r, "aneis").seca.ciclos === 2);
r = roda(serie((i) => (i === 4 ? {} : i >= 2 ? { aneis: Z } : {}))); certo("venda no meio interrompe", T(r, "aneis").robo > 0 && T(r, "aneis").seca.ciclos === 1);
r = roda(serie((i) => (i >= 3 ? { aneis: { ...Z, e: 1, r: 1, vE: 60 } } : {}))); certo("pouco enviada não suspende com 3 registros zerados", T(r, "aneis").robo > 0 && T(r, "aneis").seca.ciclos === 3, T(r, "aneis"));
r = roda(serie((i) => (i === 4 ? { aneis: { e: 10, s: 0, r: 0, b: 6, o: 4, vE: 600, vS: 0 } } : i >= 3 ? { aneis: Z } : {}))); certo("ciclo só com brinde e troca não é exposição", T(r, "aneis").seca.ciclos === 2 && T(r, "aneis").robo > 0);
r = roda(serie((i) => (i === 4 ? { aneis: { ...Z, u: 3 } } : i >= 3 ? { aneis: Z } : {}))); certo("venda sem registro não vira zero", T(r, "aneis").seca.ciclos === 2 && T(r, "aneis").robo > 0);
{ const l = serie((i) => (i >= 3 ? { aneis: Z } : {})); l.push({ ...ciclo(4 * 35 + 1), env: dia(4 * 35 + 1), fech: dia(4 * 35 + 32), mot: "Mais de 75 dias com as peças" }); r = roda(l); certo("venda em ciclo fora da conta interrompe", T(r, "aneis").robo > 0, T(r, "aneis").seca); }
r = roda(serie((i) => (i >= 3 ? { aneis: Z } : {})), { avulsas: [{ d: dia(5 * 35 + 10), t: "aneis" }] }); certo("compra sem condicional interrompe", T(r, "aneis").robo > 0 && T(r, "aneis").seca.ciclos === 0);
{ const tira = (l, n) => { l.slice(-n).forEach((c) => { delete c.T.aneis; }); return l; }, base = () => Array.from({ length: 8 }, (_, i) => ciclo(i * 35, i >= 2 ? { aneis: Z } : {}));
  r = roda(tira(base(), 1)); certo("fora há 1 kit: continua zerada", T(r, "aneis").robo === 0 && T(r, "aneis").situacao === "suspensa", T(r, "aneis"));
  r = roda(tira(base(), 2)); a = T(r, "aneis"); certo("fora há 2 kits: reteste com poucas peças", a.situacao === "reteste" && a.robo >= 2 && a.robo < a.tabela && a.decisao === "retestar" && !a.recebeu, a); }
for (const t of M.CATS) { const lp = M.montarReferencia(Array.from({ length: 500 }, (_, i) => ciclo(200 + (i % 60), { [t]: { s: Math.max(1, Math.round(ENV[t] * 0.13)) } }, "o" + i)), "2026-12-01"), x = roda(Array.from({ length: 8 }, (_, i) => ciclo(i * 35, i >= 1 ? { [t]: { ...Z, e: Math.max(ENV[t], 10) } } : {})), { referencia: lp }); certo("a regra vale para " + t, T(x, t).robo === 0 && conta(x) <= 8000.01, [T(x, t).situacao, T(x, t).robo, T(x, t).seca]); }
r = roda(serie((i) => (i >= 3 ? Object.fromEntries(["aneis", "masculino", "infantil", "brincos", "colares", "pulseiras"].map((t) => [t, Z])) : {}))); certo("muitas suspensas: pode sobrar saldo, nunca passar", conta(r) <= 8000.01 && r.total + r.sobra <= 8000.01, [conta(r), r.sobra]);
r = roda(serie((i) => (i >= 3 ? { aneis: Z, trios: { ...Z, e: 1, r: 1, vE: 120 } } : {}))); certo("categoria com 3 acertos sem venda não recebe o valor liberado, mesmo sem atingir a suspensão", T(r, "aneis").robo === 0 && T(r, "trios").robo > 0 && T(r, "trios").seca.ciclos === 3 && !T(r, "trios").recebeu, T(r, "trios"));
certo("sem suspensão nada é repartido", normal.liberado === 0 && normal.tipos.every((t) => !t.recebeu));
r = roda(serie((i) => (i >= 3 ? { aneis: Z } : {})), { prefs: { colares: { vende: false } } }); certo("quem ela disse que não vende não recebe", !T(r, "colares").recebeu);
// ciclos: condicional com peça marcada como vendida e sem a venda = desconhecido
{ const x = C.ciclosDaRevendedora({ conds: [{ afi_codigo: "1", afi_cliente: "T", afi_vendedor: "02", afi_data: "2026-05-01", afi_status: "F", afi_dtfechamento: "2026-06-01", afi_prevdevol: "2026-06-01", afi_xreposicao: "N" }], itens: new Map([["1", [["1", "1", "A1", 40, 50, 5, 35], ["1", "2", "B1", 40, 50, 1, 39]]]]), vendas: new Map([["1", [["9", "1", "A1", 5, 50, 50, "S001", "N", "1", "1"]]]]), tipo: (c) => ({ t: c[0] === "A" ? "aneis" : "brincos", sub: "", metal: "" }) }); certo("venda sem registro fica marcada", x.ciclos[0].T.brincos.u === 1 && !x.ciclos[0].T.aneis.u && !x.ciclos[0].mot, x.ciclos[0].T); }
// ---------- valor na tela ----------
const en = { kits: [], ativa: true, cfg: CFG0, m: { acertos: [{ d: "2026-12-10", v: 900 }], vendaApp: null, robo: { valor: 7000, teto: 8000 }, info: { histCompleto: true, comZero: true } } };
let g = MA.sugestaoDeValor(en); certo("valor do motor vem antes da tabela, com reserva", g.valor === 7000 && g.reserva.valor === 8000 && g.media === 900, g);
g = MA.sugestaoDeValor({ ...en, m: { ...en.m, robo: null } }); certo("motor fora: valor da tabela", g.valor === 8000 && !g.reserva);
g = MA.sugestaoDeValor({ ...en, m: { acertos: [], vendaApp: null, robo: null, info: { histCompleto: true, comZero: true } } }); certo("sem histórico: entrada de 6 mil", g.valor === 6000 && g.fonte === "padrao");
console.log(ruim ? ruim + " FALHARAM, " + ok + " certos" : "TUDO CERTO: " + ok + " verificações"); process.exit(ruim ? 1 : 0);
