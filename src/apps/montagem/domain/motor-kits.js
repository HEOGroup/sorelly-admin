// Sorelly Admin · montagem — domain/motor-kits.js
// MOTOR INTELIGENTE DE KITS (15/12/2026, pedido do Marcus). SÓ CONSULTA: não muda kit, montagem, estoque, tabela "Peças por kit" nem DevMaster.
// Conta pura e fixa: mesma entrada + mesma VERSAO = mesma saída. O servidor, a tela e o teste histórico usam ESTE arquivo. O motor em uso continua em composicao-kit.js (ordemSeparacao).
// APROVADO pelo Marcus em 15/12/2026: cenário Equilibrado, suspensão após 3 ciclos, repartir o valor suspenso e os limites por faixa de venda. Os outros parâmetros continuam provisórios.
//
// DUAS DECISÕES SEPARADAS
//   A) valor do kit: recomendarValor  ·  B) peças por tipo: comporKit
// PREVISÃO (o que deve vender) x DECISÃO (o que mandar): a previsão sai de perfilDela; a decisão parte da tabela oficial e só se afasta dela dentro de um limite (variedade e risco de peça parada).
//
// FÓRMULAS
//   esperado de um tipo:  mu = a * E^BETA         a = vendidas das OUTRAS ÷ soma de E^BETA delas, em kits de valor e prazo parecidos
//   nível dela:           T  = (soma w*S + kT) / (soma w*mu + kT)            w = rho^(ciclos atrás)
//   gosto pelo tipo:      D  = (soma w*S_c + kD) / (T * soma w*mu_c + kD)    1 = igual às outras
//   confiança do tipo:    C  = T*soma w*mu_c / (T*soma w*mu_c + kD)
//   peças do tipo (3.3):  q = habitual(valor do kit) * giro^gama * D^(queda ou alta), preso em 1 ± limite e no maior envio habitual da faixa
//   3.3 (15/12/2026): a partida é o que SAI de verdade em cada valor de kit (domain/habitual-kits.js), não a tabela teórica; preço da peça é o da faixa do kit, não o dos kits antigos dela;
//   o orçamento virou só TETO: o que sai de uma categoria não é empurrado para as outras. Sem o padrão habitual na referência, a partida volta a ser a tabela oficial.
import { TETO_ABSOLUTO, VENDA_DO_TETO_ABSOLUTO, tetoComercial } from "@/apps/montagem/domain/teto-kit";
import { habitualDe, montarHabitual } from "@/apps/montagem/domain/habitual-kits";
import { disponivel } from "@/apps/montagem/domain/motor-kits-ciclos";
import { TIPOS } from "@/apps/montagem/domain/composicao-kit";
import { pecasPara } from "@/apps/montagem/domain/regras";

export const VERSAO = "3.4.0";   // 3.4 (19/12/2026, Marcus, calibração por casos reais): a quantidade de cada categoria vem da MATRIZ comercial (pouco, normal, muito) pela classificação do giro dela contra revendedoras comparáveis; restrição, suspensão e teto continuam; en.regra = "habitual" volta à conta 3.3   // 3.3 (15/12/2026): dimensionamento pelo padrão habitual de cada valor de kit, peso do histórico por categoria e orçamento como teto   // 3.2.1 (15/12/2026): mesma conta; justificativa diz o motivo real e cada frase fala de um assunto só   // 3.2 (15/12/2026, decisões do Marcus): média por ciclo (domain/media-ciclos.js), Equilibrado, suspensão após 3 ciclos e valor suspenso para as categorias de melhor potencial · 3.1 (15/12/2026): limite comercial por faixa de venda (domain/teto-kit.js)
export const CATS = TIPOS.filter((t) => !t.fixo).map((t) => t.id);
export const NOMES = Object.fromEntries(TIPOS.map((t) => [t.id, t.nome]));
// kD = quantas vendas esperadas a categoria precisa para o histórico dela pesar metade. Medido por categoria (scripts/simulador-kits/15-causas.cjs), com 4.469 acertos e conferido em outros 2.243.
// Número alto = vender bem uma vez quase não se repete (colares). Número baixo = o gosto se repete e já aparece com poucas peças (masculinas). Antes era 20 para todas: masculinas e tornozeleiras quase não reagiam.
const KD = { colares: 60, brincos: 35, pulseiras: 20, select: 20, aneis: 20, infantil: 20, conjuntos: 12, trios: 8, masculino: 8, tornozeleiras: 8 };
export const MODELO = { beta: 0.85, kT: 10, kD: KD, kC: 20, rho: 0.8, janela: 120, maxCiclos: 10, recentes: 6, minRef: 100, pesosVenda: [0.4, 0.3, 0.2, 0.1], pesoGrupo: 0.1, elasticidade: 0.4 };   // elasticidade: kit 10% maior vende cerca de 4% mais (medido entre 2,7% e 4,9% no estudo de 15/12/2026)
// suspensão: N ciclos seguidos sem venda + peças + dias + o que as semelhantes teriam vendido com as mesmas peças (esperado).
// giro: só zera se o giro previsto do tipo (semelhantes x gosto dela) também fica abaixo desta fatia do giro do kit. Sem isso, a regra errava como o acaso (scripts/simulador-kits/11-suspensao.cjs).
// queda: força para DIMINUIR quem vende pouco (experimental). alta: força para AUMENTAR quem vende muito = elasticidade medida (kit 10% maior vende 4% mais): mandar muito mais peças do que ela já vende bem traz pouca venda a mais.
export const CENARIOS = {
  conservador: { nome: "Conservador", gama: 0.35, queda: 1.5, alta: 0.4, limite: 0.35, degraus: 1, folga: 0.15, susp: { ciclos: 4, pecas: 8, dias: 90, esperado: 2.5, giro: 0.9 }, reteste: 2 },
  equilibrado: { nome: "Equilibrado", gama: 0.5, queda: 2, alta: 0.4, limite: 0.6, degraus: 1, folga: 0.1, susp: { ciclos: 3, pecas: 6, dias: 60, esperado: 2, giro: 0.9 }, reteste: 2 },
  agressivo: { nome: "Agressivo", gama: 1, queda: 3, alta: 1, limite: 1, degraus: 2, folga: 0.05, susp: { ciclos: 2, pecas: 4, dias: 40, esperado: 1.5, giro: 1 }, reteste: 3 },
};
// ---------- MATRIZ COMERCIAL (3.4, decisão do Marcus em 19/12/2026) ----------
// Três camadas separadas: (1) CLASSIFICAR o desempenho (classificarDesempenho) · (2) QUANTIDADE comercial da classe (qComercial) · (3) RESTRIÇÕES e orçamento (comporKit: restrição declarada, suspensão, teto do kit).
// Peças por categoria: pouco, normal e muito. Brincos Select = id "select" (Brincos BB); colares inclui chokers; pulseiras inclui braceletes.
export const MATRIZ = {
  brincos: { pouco: 20, normal: 30, muito: 40 }, select: { pouco: 10, normal: 20, muito: 30 }, colares: { pouco: 8, normal: 12, muito: 20 }, pulseiras: { pouco: 6, normal: 12, muito: 20 }, aneis: { pouco: 5, normal: 12, muito: 20 },
  conjuntos: { pouco: 0, normal: 2, muito: 5 }, trios: { pouco: 0, normal: 2, muito: 5 }, infantil: { pouco: 2, normal: 5, muito: 10 }, masculino: { pouco: 2, normal: 4, muito: 8 }, tornozeleiras: { pouco: 0, normal: 1, muito: 5 },
};
// PARÂMETROS. Status: "aprovado" = decisão do Marcus · "hipótese" = em teste, vale só até o próximo caso real (editar aqui).
export const REGRA = {
  valorRef: 7000,       // hipótese: a matriz vale para o kit de R$ 7.000,00 (resultado esperado da ficha da Ana Paula, kit de R$ 7.000,00)
  escala: 0.8,          // hipótese: kit maior leva mais peças na proporção (valor/valorRef)^0,8; mesmo expoente de habitual-kits.js (HABITUAL.escala)
  escalaSoMuito: true,  // 21/12/2026: o valor do kit só multiplica a classe Muito (false = regra anterior, usada para recuperar fichas já aprovadas)
  expAltaPouco: 80,     // hipótese (21/12/2026): com 80 peças ou mais enviadas, giro de até 12% e razão abaixo de 0,9 já é "pouco" (não precisa chegar a 0,65): muita exposição e pouca venda
  giroAltaPouco: 0.12,
  razaoAltaPouco: 0.9,
  razaoPouco: 0.65,     // hipótese: giro dela ÷ giro das comparáveis até 0,65 = pouco
  razaoMuito: 1.15,     // hipótese: giro dela ÷ giro das comparáveis a partir de 1,15 = muito
  expPouco: 12,         // hipótese (21/12/2026, antes 30): "pouco" com pelo menos 12 peças enviadas. Entre 1 e 5 peças há pouca exposição; com 8 já se avalia, mas só 12 sem venda sustentam "pouco" (8 sem venda continua Normal: caso permanente "Pouca exposição")
  expMuito: 8,          // hipótese (21/12/2026, antes 20): 8 peças enviadas já bastam para reconhecer um bom resultado e ele passa a influenciar a quantidade
  vendasMuito: 3,       // hipótese (21/12/2026, antes 5): e pelo menos 3 vendidas
};
// BAIXO VOLUME (21/12/2026, Marcus): trios, conjuntos e tornozeleiras têm exposição menor que brincos. Exemplo Dayana: trios 5 de 8 = vende bem; tornozeleiras 1 de 10 = vende pouco. Sinal inicial de bom desempenho: 3 vendidas em 5 enviadas. A confiança estatística continua separada (peso pela amostra na ficha). Hipótese até o próximo caso real.
export const BAIXO_VOLUME = { conjuntos: true, trios: true, tornozeleiras: true };
export const REGRA_BAIXO = { expPouco: 10, expMuito: 5, vendasMuito: 3 };
export const regraDe = (t, R = REGRA) => (BAIXO_VOLUME[t] ? { ...R, ...REGRA_BAIXO } : R);
/** CAMADA 1: classifica o desempenho da categoria. Entrada: histórico dela, referência das semelhantes. Sem nome nem código de revendedora. */
export function classificarDesempenho(t, hist, ref, k, R0 = REGRA) {
  // PRINCIPAL = últimas 6 vendas/acertos válidos (MODELO.recentes); `longo` = até 10 ciclos, só para comparar. O giro vem SEMPRE do recente; o longo só completa a exposição mínima (peças enviadas e vendidas) quando os 6 recentes não bastam. O longo não troca o recente.
  const R = regraDe(t, R0), h = hist.slice(0, MODELO.recentes); let E = 0, S = 0, chances = 0, EL = 0, SL = 0;
  hist.slice(0, MODELO.maxCiclos).forEach((c) => { const z = c.T[t], e = disponivel(z); if (e > 0) { EL += e; SL += z.s; } });
  h.forEach((c) => { const z = c.T[t], e = disponivel(z); if (e > 0) { E += e; S += z.s; chances++; } });
  const EX = Math.max(E, EL), SX = Math.max(S, SL), r = ref(k, t), giro = E > 0 ? S / E : null, giroRef = r ? r.giro : null, razao = giro != null && giroRef > 0 ? giro / giroRef : null;
  let classe = "normal", motivo = E > 0 ? "giro dentro do esperado" : "sem envio nos ciclos lidos";
  if (razao != null) {
    if (razao <= R.razaoPouco || (EX >= R.expAltaPouco && giro <= R.giroAltaPouco && razao < R.razaoAltaPouco)) { if (EX >= R.expPouco) { classe = "pouco"; motivo = "giro muito abaixo das comparáveis"; } else motivo = "giro baixo, mas só " + E + " peças enviadas: pouco para decidir"; }
    else if (razao >= R.razaoMuito) { if (EX >= R.expMuito && SX >= R.vendasMuito) { classe = "muito"; motivo = "giro acima das comparáveis"; } else motivo = "giro alto, mas poucas peças enviadas ou vendidas: pouco para decidir"; }
  }
  return { classe, motivo, enviadas: E, vendidas: S, chances, giro, giroRef, razao, longo: { enviadas: EL, vendidas: SL } };
}
/** CAMADA 2: quantidade comercial da classe, ajustada ao valor do kit (matriz vale em REGRA.valorRef). */
/** LIMITE COMERCIAL por categoria, faixa de valor do kit e exposição (21/12/2026). TODAS são HIPÓTESES calibradas nos casos aprovados pelo Marcus (Rafaelle, Alanis, Thayse), sem nome nem código. Só limita a classe "muito" (o limite não sobe nada). de = exclusivo, ate = inclusivo; ciclosAte = ciclos com envio da categoria; expAte = peças enviadas nos ciclos lidos. A quantidade final já sai limitada: não se multiplica de novo pela escala do kit. */
export const LIMITE_COMERCIAL = [
  { t: "pulseiras", de: 10000, ate: 12000, ciclosAte: 3, max: 20 },   // kit de R$ 12.000,00 com 3 ciclos: 12 de 42 = 20 pulseiras (a escala levava a 30)
  { t: "masculino", de: 7000, ate: 12000, expAte: 10, max: 8 },     // 3 de 8 enviadas = 8 masculinos
  { t: "infantil", de: 7000, ate: 12000, expAte: 10, max: 7 },       // 3 de 8 enviadas = 7 infantis (política da categoria, não é regra de masculino)
  { t: "infantil", de: 10000, ate: 12000, expAte: 20, max: 12 },     // 7 de 14 enviadas = 12 infantis (kit de R$ 12.000,00)
  { t: "aneis", de: 8500, ate: 10000, ciclosAte: 4, max: 15 },       // kit de R$ 9.000,00 com até 4 ciclos: teto de 15 anéis (quem tem 10 ciclos de história segue a matriz)
];
export const limiteComercial = (t, valor, ciclos, exp) => { const l = LIMITE_COMERCIAL.find((x) => x.t === t && valor > x.de && valor <= x.ate && (x.ciclosAte == null || ciclos <= x.ciclosAte) && (x.expAte == null || exp <= x.expAte)); return l ? l.max : Infinity; };
/** Quantidade comercial = matriz da classe. O valor do kit só multiplica a classe "muito" (kit maior pode levar mais do que vende bem); "pouco" e "normal" não crescem só porque o kit é maior (21/12/2026, Marcus). */
export const qComercial = (t, classe, valor, ciclos = 99, exp = 999, R = REGRA) => (MATRIZ[t] ? Math.min(MATRIZ[t][classe] * (classe === "muito" || !R.escalaSoMuito ? Math.pow(Math.max(valor, 1) / R.valorRef, R.escala) : 1), limiteComercial(t, valor, ciclos, exp)) : 0);

export const SITUACOES = { nunca: "Nunca testada", pouco: "Pouco enviada", baixo: "Desempenho baixo", semvenda: "Várias chances e nenhuma venda", suspensa: "Suspensa por enquanto", reteste: "Em reteste", recuperada: "Recuperada", normal: "Normal", restricao: "Ela disse que não vende" };
export const DECISOES = { aumentar: "Aumentar", manter: "Manter", reduzir: "Reduzir", suspender: "Suspender", retestar: "Retestar", dados: "Dados insuficientes" };

const r2 = (n) => Math.round(n * 100) / 100;
const somaDias = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const media = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
export const estrato = (valor, prazo) => (valor <= 8500 ? 0 : valor <= 12500 ? 1 : 2) + "|" + (prazo <= 40 ? 0 : 1);

// ---------- REFERÊNCIA DAS SEMELHANTES ----------
const novo = () => ({ S: 0, M: 0, E: 0, V: 0, n: 0, x: {} });
function somaNoGrupo(R, chave, ciclo, beta, sinal) {
  const r = R[chave] || (R[chave] = {});
  CATS.forEach((t) => {
    const z = ciclo.T[t], E = disponivel(z); if (!(E > 0)) return;
    const g = r[t] || (r[t] = novo());
    g.S += sinal * z.s; g.M += sinal * Math.pow(E, beta); g.E += sinal * E; g.V += sinal * (z.vE / z.e) * E; g.n += sinal;
    for (const n in z.x || {}) { const y = g.x[n] || (g.x[n] = [0, 0]); y[0] += sinal * z.x[n][0]; y[1] += sinal * z.x[n][1]; }
  });
}
const valeNaJanela = (c, de, corte) => !c.mot && c.fech < corte && c.fech >= de;
/** Soma dos acertos de TODAS fechados em [corte − janela, corte). Só totais: nenhum nome nem código de revendedora. */
export function montarReferencia(ciclos, corte, m = MODELO, kits = null) {
  const de = somaDias(corte, -m.janela), R = {}; let n = 0;
  ciclos.forEach((c) => { if (!valeNaJanela(c, de, corte)) return; somaNoGrupo(R, estrato(c.v, c.plan), c, m.beta, 1); somaNoGrupo(R, "todas", c, m.beta, 1); n++; });
  return { versao: VERSAO, corte, de, beta: m.beta, ciclos: n, R, ...(kits ? { habitual: montarHabitual(kits, corte, CATS) } : null) };
}
/** Leitura da referência SEM ela mesma: tira os ciclos dela que estão dentro da janela. */
export function leitorReferencia(ref, dela = []) {
  const X = {}; dela.forEach((c) => { if (!valeNaJanela(c, ref.de, ref.corte)) return; somaNoGrupo(X, estrato(c.v, c.plan), c, ref.beta, 1); somaNoGrupo(X, "todas", c, ref.beta, 1); });
  const le = (k, t) => { const g = ref.R[k] && ref.R[k][t]; if (!g) return null; const x = (X[k] && X[k][t]) || novo(); return { S: g.S - x.S, M: g.M - x.M, E: g.E - x.E, V: g.V - x.V, n: g.n - x.n, x: g.x }; };
  const memo = {};
  return Object.assign((k, t) => {
    const c = k + t; if (c in memo) return memo[c];
    let g = le(k, t), base = "semelhantes"; if (!g || g.S < MODELO.minRef) { g = le("todas", t); base = "todas"; }
    return (memo[c] = g && g.M > 0 && g.E > 0 ? { a: g.S / g.M, giro: g.S / g.E, preco: g.V / g.E, n: g.n, base, x: g.x } : null);
  }, { habitual: ref.habitual || null });
}

// ---------- PREVISÃO ----------
/** hist = ciclos que valem, do mais novo para o mais antigo. */
export function perfilDela(hist, ref, m = MODELO) {
  const h = hist.slice(0, m.maxCiclos), mu = {}, S = {}, E = {}, puro = {}; let sS = 0, sM = 0;
  CATS.forEach((t) => { mu[t] = S[t] = E[t] = puro[t] = 0; });
  h.forEach((c, i) => { const w = Math.pow(m.rho, i), k = estrato(c.v, c.plan); CATS.forEach((t) => { const e = disponivel(c.T[t]), r = e > 0 ? ref(k, t) : null; if (!r) return; const x = r.a * Math.pow(e, m.beta); mu[t] += w * x; puro[t] += x; S[t] += w * c.T[t].s; E[t] += e; sS += w * c.T[t].s; sM += w * x; }); });
  const T = (sS + m.kT) / (sM + m.kT), D = {}, C = {}, kd = (t) => (typeof m.kD === "object" ? m.kD[t] : m.kD), kc = m.kC || 20;   // C = quanto dado existe, com a mesma régua em todas
  CATS.forEach((t) => { const x = T * mu[t]; D[t] = (S[t] + kd(t)) / (x + kd(t)); C[t] = x / (x + kc); });
  return { T, D, C, E, esperado: puro };
}

// ---------- SUSPENSÃO ----------
/** ultVenda = data da última venda do tipo fora dos ciclos da conta (ciclo excluído ou compra sem condicional): ciclo enviado antes dela não entra na sequência. Ciclo sem peça disponível ou com venda sem registro não avança a contagem. */
/** Situação de um tipo só pelo histórico (nada guardado): chances seguidas sem venda, há quantos ciclos não vai, se voltou a vender. */
export function situacaoDoTipo(t, hist, ref, perfil, susp, retesteApos, ultVenda) {
  const h = hist.slice(0, MODELO.maxCiclos), T = Math.min(1, perfil.T);   // quem vende pouco de tudo precisa de mais chances para provar que o problema é o tipo
  let fora = 0, i = 0; while (i < h.length && !(disponivel(h[i].T[t]) > 0)) { fora++; i++; }
  const conta = (de) => { const o = { ciclos: 0, pecas: 0, dias: 0, esperado: 0, repetidas: 0 }; for (let j = de; j < h.length; j++) { const z = h[j].T[t], e = disponivel(z); if (!(e > 0)) continue; if (z.s > 0 || (ultVenda && h[j].env < ultVenda)) break; if (z.u > 0) continue; const r = ref(estrato(h[j].v, h[j].plan), t); o.ciclos++; o.pecas += e; o.dias += h[j].dias; o.esperado += r ? T * r.a * Math.pow(e, MODELO.beta) : 0; o.repetidas += (z.rep || 0) * e; } return o; };
  const atinge = (s) => s.ciclos >= susp.ciclos && s.pecas >= susp.pecas && s.dias >= susp.dias && s.esperado >= susp.esperado;
  const seca = conta(i), E = perfil.E[t], vendidas = h.reduce((n, c) => n + (c.T[t] ? c.T[t].s : 0), 0), chances = h.filter((c) => disponivel(c.T[t]) > 0).length;
  const o = { fora, seca, enviadas: E, vendidas, chances, esperado: perfil.esperado[t] };
  if (!(E > 0)) return { ...o, sit: "nunca" };
  if (atinge(seca)) {
    if (fora > 0) return { ...o, sit: fora >= retesteApos ? "reteste" : "suspensa" };
    if (seca.pecas > 0 && seca.repetidas / seca.pecas >= 0.6) return { ...o, sit: "semvenda", mesmos: true };
    return { ...o, sit: "semvenda" };
  }
  if (fora === 0 && h[i] && h[i].T[t].s > 0) { const antes = conta(i + 1); if (atinge(antes)) return { ...o, antes, sit: "recuperada" }; }
  if (E < 6 || T * perfil.esperado[t] < 1) return { ...o, sit: "pouco" };
  return { ...o, sit: perfil.D[t] <= 0.88 ? "baixo" : "normal" };
}

// ---------- A) VALOR DO KIT ----------
const degrausDe = (cfg) => cfg.tabelaKit.slice().sort((a, b) => a.min - b.min);
const linhaDa = (d, venda) => { let i = 0; d.forEach((l, j) => { if (venda >= l.min) i = j; }); return i; };
/** Venda prevista do próximo ciclo: pesos 40, 30, 20 e 10 (o mais novo pesa mais), zero real conta, e um pequeno peso das semelhantes segura quem tem pouca informação. */
export function vendaPrevista(hist, ref, m = MODELO) {
  const h = hist.slice(0, m.pesosVenda.length); if (!h.length) return null;
  const k = estrato(h[0].v, h[0].plan), grupo = CATS.reduce((s, t) => { const e = disponivel(h[0].T[t]), r = e > 0 ? ref(k, t) : null; return r ? s + r.a * Math.pow(e, m.beta) * r.preco : s; }, 0);
  let a = 0, b = 0; h.forEach((c, i) => { a += m.pesosVenda[i] * c.vS; b += m.pesosVenda[i]; });
  return { valor: r2((a + m.pesoGrupo * grupo) / (b + m.pesoGrupo)), propria: r2(a / b), grupo: r2(grupo) };
}
export function tendenciaDe(hist) {
  const v = hist.slice(0, 4).map((c) => c.vS);
  if (v.length < 4) return { nome: "Pouco histórico", pct: null };
  if (!(v[2] + v[3] > 0)) return { nome: v[0] + v[1] > 0 ? "Crescimento" : "Sem venda", pct: null };
  const p = (v[0] + v[1]) / (v[2] + v[3]) - 1; return { nome: p > 0.2 ? "Crescimento" : p < -0.2 ? "Queda" : "Estável", pct: Math.round(p * 1000) / 10 };
}
/** atual = valor do último kit. Sobe ou desce no máximo `degraus` linhas da tabela oficial e só quando 2 dos 3 últimos acertos confirmam. */
const mediaDe = (hist) => (hist.length ? media(hist.slice(0, 4).map((c) => c.vS)) : null);
/** teto = limite comercial da faixa dela. Sem ele, sai da média dos últimos 4 acertos: nenhum caminho fica sem limite. */
export function recomendarValor(hist, ref, cfg, cen, atual, teto = tetoComercial(mediaDe(hist), cfg).teto) {
  const r = valorSemTeto(hist, ref, cfg, cen, atual), topo = Math.max(...cfg.tabelaKit.map((l) => l.kit));
  // ter direito a R$ 25.000,00 não basta: acima da última linha da tabela, a venda prevista também precisa passar de R$ 10.000,00
  if (teto > topo && r.valor > topo && !(r.prev && r.prev.valor > VENDA_DO_TETO_ABSOLUTO)) return { ...r, valor: topo, semTeto: r.valor, motivo: "A média permite mais, mas a venda prevista não passa de R$ 10.000,00: fica na última linha da tabela." };
  if (r.valor <= teto) return r;
  return { ...r, valor: teto, semTeto: r.valor, motivo: r.atual > teto ? "O kit dela está acima do limite da faixa de venda: volta para o limite." : "A venda recente pede mais, mas o limite da faixa de venda segura o kit." };
}
function valorSemTeto(hist, ref, cfg, cen, atual) {
  const d = degrausDe(cfg), prev = vendaPrevista(hist, ref);
  if (!prev) { const v = cfg.kitSemVendas || 6000; return { valor: v, prev: null, alvo: v, motivo: "Sem acerto lido: valor oficial de quem não tem venda." }; }
  const ult = hist.slice(0, 3).map((c) => c.vS), alvo = linhaDa(d, prev.valor), topo = d[d.length - 1].kit;
  const base = atual > 0 ? atual : d[alvo].kit;
  let i = 0; d.forEach((l, j) => { if (l.kit <= base + 500) i = j; });   // degrau em que o kit atual já está (folga de R$ 500)
  const fica = Math.max(d[0].kit, Math.floor((base + 100) / 500) * 500); let valor = fica, motivo;   // manter = o valor que ela já tem, em múltiplos de R$ 500
  if (base > topo * 1.1 && prev.valor >= d[d.length - 1].min) { motivo = "Kit acima da tabela oficial e venda alta: mantém o valor atual."; }
  else if (alvo > i) {
    let j = i; const precisa = 2;   // um acerto sozinho nunca sobe nem desce o kit
    for (let n = 1; n <= cen.degraus && i + n <= alvo; n++) { const min = d[i + n].min; if (prev.valor >= min * (1 + cen.folga) && ult.filter((x) => x >= min).length >= precisa) j = i + n; else break; }
    valor = j > i ? Math.max(fica, d[j].kit) : fica; motivo = j > i ? "A venda prevista e 2 dos 3 últimos acertos pedem um kit maior." : "A venda prevista subiu, mas ainda não há acertos suficientes para confirmar: mantém.";
  } else if (alvo < i) {
    // kit entre dois degraus (ou acima da tabela): a primeira descida é para o degrau logo abaixo dele
    const meio = fica > d[i].kit + 500 ? 1 : 0, precisa = 2; let j = i, desceu = false;
    for (let n = 0; n < cen.degraus && i - n + meio > alvo; n++) { const min = d[i - n].min; if (prev.valor < min * (1 - cen.folga) && ult.filter((x) => x < min).length >= precisa) { j = i - n - 1 + meio; desceu = true; } else break; }
    valor = desceu ? d[j].kit : fica; motivo = desceu ? "A venda prevista e 2 dos 3 últimos acertos ficaram abaixo do que o kit pede." : "A venda prevista caiu, mas um acerto só não confirma a queda: mantém.";
  } else motivo = "A venda prevista está na faixa do kit: mantém.";
  return { valor, prev, alvo: d[alvo].kit, atual: base, motivo };
}

// ---------- B) PEÇAS POR TIPO ----------
const qTabela = (valor, cfg) => { const tb = pecasPara(valor, cfg), q = {}; TIPOS.forEach((t) => { if (!t.fixo) q[t.id] = tb ? t.linhas.reduce((s, n) => { const x = tb.itens.find((i) => i.nome === n); return s + (x ? Number(x.q) || 0 : 0); }, 0) : 0; }); return q; };
/**
 * PARTIDA de cada categoria naquele valor de kit: o habitual (o que sai de verdade). Duas referências, cada uma no seu papel:
 * · habitual menor que a tabela "Peças por kit" → vale o habitual (pulseiras e anéis no kit de R$ 12.000,00);
 * · habitual MAIOR que a tabela → só vale se a categoria gira acima da média do kit nas semelhantes; senão o excesso não tem apoio na venda e vale a tabela aprovada (colares: saem 29, a tabela diz 24 e o giro é menor que o do kit).
 */
export function partidaDe(valor, ref, cfg, prazo, preco) {
  const H = habitualDe(ref.habitual, valor), q0 = qTabela(valor, cfg), k = estrato(valor, prazo || 35), q = {}, giroRel = {}, gr = {}, p = (t) => preco[t] || 0, L = CATS.filter((t) => (H ? H.q[t].base : q0[t]) > 0 && p(t) > 0); let G = 0, V = 0;
  L.forEach((t) => { q[t] = H ? H.q[t].base : q0[t]; const r = ref(k, t); gr[t] = r ? r.a * Math.pow(q[t], MODELO.beta - 1) : 0; G += gr[t] * q[t] * p(t); V += q[t] * p(t); }); G = V > 0 ? G / V : 0;
  const segurou = {}; L.forEach((t) => { giroRel[t] = G > 0 ? gr[t] / G : 1; if (H && q0[t] > 0 && q[t] > q0[t] && giroRel[t] < 1) { q[t] = q0[t]; segurou[t] = true; } });
  return { H, oficial: q0, q, giroRel, segurou };
}
/** Arredonda cada categoria para a peça inteira mais próxima. Só TIRA peça, quando a soma passa do orçamento: nunca completa kit. */
export function arredondar(alvo, preco, orc, min = {}) {
  const q = {}, L = Object.keys(alvo).filter((t) => alvo[t] > 0 && preco[t] > 0); let usado = 0;
  L.forEach((t) => { q[t] = Math.max(min[t] || 0, Math.round(alvo[t])); usado += q[t] * preco[t]; });
  for (let g = 0; g < 5000 && usado > orc + 1e-6; g++) { let m = null; L.forEach((t) => { if (q[t] <= Math.max(min[t] || 0, 1)) return; const f = (q[t] - alvo[t]) / Math.sqrt(alvo[t]); if (!m || f > m.f) m = { t, f }; }); if (!m) break; q[m.t]--; usado -= preco[m.t]; }
  return q;
}
/** PREÇO MÉDIO da peça no kit que vai sair = preço habitual naquele valor de kit × quanto as peças dela custavam a mais ou a menos que o habitual dos kits dela. Kit maior leva peça mais cara: usar o preço do kit antigo fazia caber (e entrar) peça a mais. */
export function precosDela(hist, ref, k, valor) {
  const p = {}, f = {}, H = habitualDe(ref.habitual, valor);
  CATS.forEach((t) => {
    let e = 0, v = 0, h = 0; hist.slice(0, 6).forEach((c) => { const z = c.T[t]; if (!z) return; e += z.e; v += z.vE; if (H) h += z.e * ((habitualDe(ref.habitual, c.v) || H).preco[t] || 0); });
    const g = ref(k, t), hv = H ? H.preco[t] : 0;
    if (hv > 0) { p[t] = r2(hv * ((v + 5 * hv) / (h + 5 * hv))); f[t] = e >= 5 ? "dela" : "semelhantes"; return; }
    if (e >= 5) { p[t] = r2(v / e); f[t] = "dela"; } else { p[t] = r2(g ? g.preco : 0); f[t] = "semelhantes"; }
  });
  return { preco: p, fonte: f };
}
/**
 * en = {valor, hist, ref, perfil, cfg, cen, prazo, prefs:{tipo:{vende}}, suspender:bool, destino:"redistribuir"|"reduzir", orcamento?, preco?}
 * Devolve {tipos:{id:{q, base, fator, giroRel, sit, zero…}}, valor, orcamento, pecas, preco, fonte, liberado}
 */
export function comporKit(en) {
  const { valor, hist, ref, perfil, cfg, cen } = en, k = estrato(valor, en.prazo || 35), pr = en.preco ? { preco: en.preco, fonte: {} } : precosDela(hist, ref, k, valor), PA = partidaDe(valor, ref, cfg, en.prazo, pr.preco), H = PA.H, q0 = PA.oficial, q1 = PA.q, tipos = {};
  const MX = en.regra !== "habitual", L = CATS.filter((t) => (MX ? MATRIZ[t].muito > 0 : q1[t] > 0) && pr.preco[t] > 0), orc = Math.min(TETO_ABSOLUTO, en.orcamento || valor), queda = cen.queda || cen.delta || 1, alta = cen.alta || cen.delta || 1;
  const alvo = {}, min = {}; let liberado = 0;
  L.forEach((t) => {
    const s = situacaoDoTipo(t, hist, ref, perfil, cen.susp, cen.reteste, (en.ultVenda || {})[t]), cls = MX ? classificarDesempenho(t, hist, ref, k) : null, base = MX ? qComercial(t, cls.classe, valor, cls.chances, cls.enviadas) : q1[t], giroRel = PA.giroRel[t] || 1, p = (en.prefs || {})[t] || {};
    const fGrupo = Math.pow(giroRel, cen.gama), fDela = Math.pow(perfil.D[t], perfil.D[t] < 1 ? queda : alta), topo = Math.min(1 + cen.limite, H && base > 0 ? Math.max(1, H.q[t].max / base) : 9);   // topo: nunca acima do maior envio habitual (9 em cada 10 kits da faixa levam até ali)
    let f = MX ? 1 : fGrupo * fDela, sit = s.sit, zero = false, conflito = false;   // 3.4: a quantidade já vem da classe; o orçamento e as restrições ajustam depois
    if (!MX) f = Math.max(Math.max(0, 1 - cen.limite), Math.min(topo, f));
    if (!MX && (sit === "nunca" || sit === "pouco")) f = Math.max(1, f);
    // preferência declarada (vale mesmo com a suspensão por histórico desligada): "não vende" só zera quando as últimas chances também não venderam; vendeu = conflito, e quem decide é a supervisão
    if (p.vende === false) { const ult = hist.slice(0, 3).reduce((n, c) => n + (c.T[t] ? c.T[t].s : 0), 0); if (ult === 0) { sit = "restricao"; zero = true; } else { conflito = true; f = Math.min(1, f); } }
    const pot = giroRel * perfil.D[t]; let amostra = 0; const fraco = pot < cen.susp.giro;
    if (sit === "semvenda" && en.suspender !== false) { if (s.mesmos) amostra = 1; else if (fraco) zero = true; else f = Math.min(1, f); }
    if (sit === "suspensa" && en.suspender !== false) { if (fraco) zero = true; else amostra = 1; }
    if (sit === "reteste" && en.suspender !== false) amostra = 1;
    let a = base * f; if (amostra) a = Math.min(base, Math.max(2, Math.round(base * 0.4)));
    if (zero) { a = 0; liberado += base * pr.preco[t]; }
    // AJUSTE COMERCIAL APROVADO (21/12/2026): intervenção explícita do Marcus por revendedora, lida de dados/motor-kits/ajustes-aprovados.local.json. NÃO é aprendizado do motor: fica marcada em tipos[t].ajuste. fixo = quantidade exata; max = teto. O valor que sobra volta para o saldo e é repartido pela regra normal (só para categoria que vende bem), sem obrigar a completar o teto.
    const aj = !zero && en.ajustes && en.ajustes[t]; let ajuste = null;
    if (aj && aj.fixo != null) { ajuste = { fixo: aj.fixo, antes: r2(a), semRepasse: !!aj.semRepasse }; a = aj.fixo; } else if (aj && aj.max != null && a > aj.max) { ajuste = { max: aj.max, antes: r2(a), semRepasse: !!aj.semRepasse }; a = aj.max; }
    alvo[t] = a; min[t] = zero ? 0 : ajuste && ajuste.fixo != null ? ajuste.fixo : amostra ? Math.min(2, Math.ceil(base)) : MX ? (base >= 1 ? 1 : 0) : 1;
    tipos[t] = { ...s, ajuste, ...(cls ? { classe: cls.classe, classeMotivo: cls.motivo, giroDela: cls.giro, giroComparavel: cls.giroRef, razao: cls.razao, chancesN: cls.chances, expEnviadas: cls.enviadas, expVendidas: cls.vendidas, qClasse: r2(base) } : null), sit, base: r2(base), oficial: q0[t], habitual: H ? H.q[t].base : null, faixa: H ? [r2(H.q[t].de), r2(H.q[t].ate)] : null, segurou: !!PA.segurou[t], fDela: r2(fDela), fGrupo: r2(fGrupo), fator: r2(f), giroRel: r2(giroRel), gosto: r2(perfil.D[t]), confianca: r2(perfil.C[t]), zero, amostra: !!amostra, fraco, conflito, pot };
  });
  const total = en.destino === "reduzir" ? Math.max(0, orc - liberado) : orc;
  // ORÇAMENTO = TETO. Passou: todas as livres diminuem na mesma proporção. Sobrou: fica como saldo. Uma categoria que diminui não empurra peça para outra.
  const livres = L.filter((t) => !tipos[t].amostra && !tipos[t].zero), custo = (l) => l.reduce((s, t) => s + alvo[t] * pr.preco[t], 0), vF = custo(L.filter((t) => tipos[t].amostra)), vL = custo(livres), e2 = vL > 0 ? Math.min(1, Math.max(0, total - vF) / vL) : 1;
  // 3.4: categoria já classificada (Pouco ou Muito) mantém a quantidade da matriz; o orçamento corta primeiro as Normais (que são a regra geral), desde que elas absorvam pelo menos metade do corte. Senão, corte proporcional em todas, como antes.
  const fixos = MX ? livres.filter((t) => ["pouco", "muito"].includes(tipos[t].classe) || (tipos[t].ajuste && tipos[t].ajuste.fixo != null)) : [], moveis = livres.filter((t) => !fixos.includes(t)), vFix = custo(fixos), vMov = custo(moveis), eM = vMov > 0 ? Math.min(1, Math.max(0, total - vF - vFix) / vMov) : 1;
  if (MX && fixos.length && moveis.length && eM >= 0.5) { moveis.forEach((t) => { alvo[t] *= eM; }); fixos.forEach((t) => { min[t] = Math.max(min[t], Math.round(alvo[t])); }); } else livres.forEach((t) => { alvo[t] *= e2; });
  // VALOR DAS SUSPENSAS E DAS AMOSTRAS (decisão do Marcus, 15/12/2026: repartir sem aumentar o kit). Vai só para categoria com venda comprovada dela: gosto e potencial acima da média. Cada uma recebe no máximo até o alto da faixa habitual (3 em cada 4 kits levam até ali); a que partiu da tabela, até o habitual.
  // Não recebem: suspensa, em reteste, desempenho baixo, em observação, pouca informação, a que ela disse que não vende e a que já completou os acertos seguidos sem venda. O que não cabe fica como saldo.
  const saiu = en.destino === "reduzir" ? 0 : L.filter((t) => tipos[t].zero || tipos[t].amostra).reduce((s, t) => s + Math.max(0, tipos[t].base - alvo[t]) * pr.preco[t], 0) + L.filter((t) => tipos[t].ajuste && !tipos[t].ajuste.semRepasse && !tipos[t].zero && !tipos[t].amostra).reduce((s, t) => s + Math.max(0, tipos[t].ajuste.antes - alvo[t]) * pr.preco[t], 0);
  let solto = Math.min(saiu, Math.max(0, total - vF - custo(livres)));
  const lim = (t) => (MX ? qComercial(t, "muito", valor, tipos[t].chancesN, tipos[t].expEnviadas) : H ? Math.max(PA.segurou[t] ? H.q[t].base : H.q[t].ate, tipos[t].base) : tipos[t].base * (1 + cen.limite)), bom = (t) => !tipos[t].ajuste && (!MX || tipos[t].classe === "muito") && ["normal", "recuperada"].includes(tipos[t].sit) && !tipos[t].conflito && tipos[t].seca.ciclos < cen.susp.ciclos && tipos[t].pot >= 1 && perfil.D[t] >= 1;
  for (let n = 0; n < 12 && solto > 0.01; n++) { const l = livres.filter((t) => bom(t) && alvo[t] < lim(t) - 1e-6), P = l.reduce((s, t) => s + tipos[t].base * pr.preco[t] * tipos[t].pot, 0); if (!(P > 0)) break; const leva = solto; l.forEach((t) => { const v = Math.min((leva * tipos[t].base * pr.preco[t] * tipos[t].pot) / P, (lim(t) - alvo[t]) * pr.preco[t]); alvo[t] += v / pr.preco[t]; tipos[t].recebeu = r2((tipos[t].recebeu || 0) + v); solto -= v; }); }
  const q = arredondar(alvo, pr.preco, total, min);
  CATS.forEach((t) => { if (tipos[t]) { tipos[t].q = q[t] || 0; tipos[t].valor = r2((q[t] || 0) * pr.preco[t]); } });
  const soma = r2(L.reduce((s, t) => s + tipos[t].q * pr.preco[t], 0));
  return { tipos, orcamento: r2(total), valor: soma, pecas: L.reduce((s, t) => s + tipos[t].q, 0), preco: pr.preco, fonte: pr.fonte, liberado: r2(liberado), semDestino: r2(Math.max(0, solto)) };
}

/** Ouro e prata e subcategorias dentro do tipo: parte do que ela declarou (ouro de 0 a 1) ou do que as semelhantes recebem, puxado pelo que ela vendeu de cada um. Só com informação; senão null. */
export function repartirDentro(t, q, hist, ref, k, nomes, ouroDeclarado) {
  const r = ref(k, t); if (!r || !(q > 0)) return null;
  const l = nomes.map((n) => { const g = r.x[n]; if (!g || !(g[0] > 0)) return null; let e = 0, s = 0; hist.slice(0, 6).forEach((c) => { const y = c.T[t] && c.T[t].x && c.T[t].x[n]; if (y) { e += y[0]; s += y[1]; } }); const gg = g[1] / g[0]; return { n, e, s, peso: (ouroDeclarado == null ? g[0] : Math.min(0.95, Math.max(0.05, n === "ouro" ? ouroDeclarado : 1 - ouroDeclarado))) * Math.pow(gg / r.giro, 0.5) * ((s + 10) / (e * gg + 10)) }; }).filter(Boolean);
  if (l.length < 2 || (l.reduce((x, y) => x + y.e, 0) < 6 && ouroDeclarado == null)) return null;
  const P = l.reduce((x, y) => x + y.peso, 0), cru = l.map((y) => (q * y.peso) / P), int = cru.map(Math.floor); let falta = q - int.reduce((x, y) => x + y, 0);
  cru.map((c, i) => [c - int[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (falta > 0) { int[i]++; falta--; } });
  return l.map((y, i) => ({ nome: y.n, q: int[i], enviadas: y.e, vendidas: y.s }));
}

const pl = (n, a, b) => n + " " + (n === 1 ? a : b);
const num = (n) => String(r2(n)).replace(".", ",");
// ---------- JUSTIFICATIVAS ----------
// Nome da categoria como se fala + artigo. Trio de brincos BB é Select (regra oficial): por isso "trios de argolas".
const FALA = { brincos: ["brincos", "os"], select: ["Brincos Select", "os"], aneis: ["anéis", "os"], colares: ["colares", "os"], pulseiras: ["pulseiras", "as"], conjuntos: ["conjuntos", "os"], trios: ["trios de argolas", "os"], infantil: ["peças infantis", "as"], masculino: ["peças masculinas", "as"], tornozeleiras: ["tornozeleiras", "as"] };
/** De onde vem a diferença contra o último kit, em peças: valor do kit, montagem do último kit (a mais ou a menos que o habitual do valor dele), venda dela, giro das semelhantes e valor das suspensas. */
function origemDaDiferenca(x, at, en) {
  const eraTabela = en.eraBase > 0 ? en.eraBase : en.valorAtual > 0 ? (x.base * en.valorAtual) / en.valor : x.base;   // o habitual no valor do último kit
  return { valor: x.base - eraTabela, montagem: eraTabela - at, dela: x.base * ((x.fDela || Math.pow(x.gosto, en.delta)) - 1), semelhantes: x.base * ((x.fGrupo || Math.pow(x.giroRel, en.gama)) - 1), suspensas: en.liberado > 0 && en.preco > 0 ? (x.recebeu || 0) / en.preco : 0 };
}
/**
 * FRASE DA MONTADORA: como ela vende a categoria e, quando isso não explica a quantidade, o motivo real (a maior origem da diferença). Sem percentual, sem dinheiro e sem comparar dois assuntos na mesma frase.
 * en = {d, at, decisao, giroKit (vendidas ÷ disponíveis de tudo, dela), valor, valorAtual, gama, delta, liberado, preco}
 */
export function fraseDoTipo(t, x, en) {
  const [n, art] = FALA[t] || [String(NOMES[t] || t).toLowerCase(), "os"], f = art === "as", muit = f ? "muitas" : "muitos", pouc = f ? "poucas" : "poucos", parada = "Não vende " + n + " há " + pl(x.seca.ciclos, "acerto", "acertos");
  if (x.sit === "restricao") return "Ela disse que não vende " + n + ".";
  if (x.conflito) return "Ela disse que não vende " + n + ", mas vendeu. Conferir com ela.";
  if (x.sit === "nunca") return "Ainda não recebeu " + n + ".";
  if (x.sit === "reteste" || (x.sit === "suspensa" && !x.zero)) return (x.fora > 1 ? "Ficou " + x.fora + " kits sem " : "Ficou um kit sem ") + n + ". Testar de novo com poucas peças.";
  if (x.sit === "suspensa") return "Não vendeu " + n + " nas últimas vezes e ficou sem no último kit.";
  if (x.sit === "semvenda") return parada + (x.zero ? "." : x.mesmos ? ", mas os modelos se repetiram. Testar modelos novos." : ". Manter poucas peças e observar.");
  if (x.sit === "pouco") return "Recebeu " + pouc + " " + n + " até agora.";
  // 3.4: frase curta ligada à classe (mesma classe do número e da cor na ficha)
  if (x.classe) { const v = x.expVendidas + " de " + x.expEnviadas, q = ". Enviar " + x.q + "."; return x.classe === "pouco" ? "Baixo giro: " + v + q : x.classe === "muito" ? "Bom giro: " + v + q : x.expEnviadas > 0 && x.razao != null && x.expEnviadas >= REGRA.expMuito ? "Giro normal: " + v + q : x.expEnviadas > 0 ? "Pouco histórico: " + v + q : "Sem envio ainda" + q; }
  // como ela vende: o gosto do motor (venda dela contra o esperado para o nível dela) junto do giro dela contra o kit dela. Com poucas peças enviadas, só o giro e com "até agora"
  const rel = x.enviadas > 0 && en.giroKit > 0 ? x.vendidas / x.enviadas / en.giroKit : 1, baixa = x.confianca < 0.2;
  let fala, lado = 0;
  if (x.sit === "recuperada") { fala = "Voltou a vender " + n; lado = 1; }
  else if (x.seca.ciclos >= 2) { fala = parada; lado = -1; }
  else if (x.vendidas === 0) { fala = "Ainda não vendeu " + n; lado = -1; }
  else if (baixa) { if (rel >= 1.15) { fala = "Vende bem " + art + " " + n + " que recebe"; lado = 1; } else if (rel <= 0.75) { fala = "Vendeu " + pouc + " " + n + " até agora"; lado = -1; } else fala = "Vende " + n + " dentro do esperado"; }
  else if (x.gosto >= 1.2 && rel >= 1.4) { fala = "Vende " + muit + " " + n; lado = 1; }
  else if (x.gosto >= 1.06 || (rel >= 1.15 && x.gosto >= 0.95)) { fala = "Vende bem " + n; lado = 1; }
  else if (x.gosto <= 0.92 && rel < 1) { fala = "Vende " + pouc + " " + n; lado = -1; }
  else fala = "Vende " + n + " dentro do esperado";
  const dir = en.decisao === "aumentar" ? 1 : en.decisao === "reduzir" ? -1 : 0; if (!dir) return fala + ".";
  const o = origemDaDiferenca(x, en.at, en), maior = Object.keys(o).filter((k) => o[k] * dir > 0 && !(k === "dela" && lado !== dir)).sort((a, b) => Math.abs(o[b]) - Math.abs(o[a]))[0];
  if (!maior || (lado === dir && o.dela * dir >= Math.abs(o[maior]) * 0.4)) return fala + ".";   // a venda dela já explica: uma frase só
  const porque = { valor: dir > 0 ? "O novo kit tem valor maior" : "O novo kit tem valor menor", montagem: dir > 0 ? "O último kit levou " + pouc : "O último kit levou demais", semelhantes: dir > 0 ? "Revendedoras parecidas vendem bem" : "Revendedoras parecidas vendem " + pouc, suspensas: "Recebe o espaço das categorias sem venda" }[maior];
  return fala + ". " + porque + ".";
}
function motivoDoTipo(x, d, tem) {
  const o = [], o1 = (z) => o.push(z), cada = (g) => Math.round(g * 100) + " de cada 100";
  if (x.sit === "restricao") o.push("Ela disse que não vende e não vendeu nos últimos 3 acertos");
  else if (x.sit === "semvenda" || x.sit === "suspensa" || x.sit === "reteste") {
    o.push(pl(x.seca.pecas, "peça enviada", "peças enviadas") + " em " + pl(x.seca.ciclos, "acerto seguido", "acertos seguidos") + " e nenhuma venda; as semelhantes venderiam cerca de " + num(x.seca.esperado));
    if (x.sit === "semvenda" && !x.zero && !x.mesmos) o.push(x.fraco ? "a suspensão está desligada nesta simulação" : "mas " + tem.nome + " giram bem nas semelhantes: não passa da quantidade habitual e fica em observação");
    if (x.sit === "suspensa") o.push("já ficou fora do último kit"); if (x.sit === "reteste") o.push("fora há " + pl(x.fora, "kit", "kits") + ": volta com poucas peças"); if (x.mesmos) o.push("mais da metade eram modelos repetidos: testar modelos novos antes de suspender");
  } else if (x.sit === "nunca") o.push("Nunca foi enviada nos acertos lidos: falta informação, não falta de interesse");
  else if (x.sit === "pouco") o.push("Só " + pl(x.enviadas, "peça enviada", "peças enviadas") + " nos acertos lidos: pouco para decidir");
  else { if (x.sit === "recuperada") o.push("Voltou a vender depois de " + pl(x.antes.ciclos, "acerto", "acertos") + " sem venda"); if (x.gosto >= 1.06) o.push("Para o nível de venda dela, vende bem " + tem.nome); else if (x.gosto <= 0.92) o.push("Para o nível de venda dela, vende menos " + tem.nome + " que o esperado"); }
  if (!x.zero && !x.amostra && x.sit !== "nunca") { if (x.giroRel >= 1.12) o.push("nas semelhantes, " + tem.nome + " giram mais que a média do kit (" + cada(tem.giro) + ")"); else if (x.giroRel <= 0.88) o.push("nas semelhantes, " + tem.nome + " giram menos que a média do kit (" + cada(tem.giro) + ")"); }
  if (x.recebeu > 0 && tem.suspensas) o.push("recebe parte do valor das categorias suspensas");
  if (x.conflito) o.push("ela disse que não vende, mas vendeu: conferir com ela");
  if (x.classe && !x.zero && !x.amostra) o.unshift("Classe " + x.classe + " (" + x.classeMotivo + "): giro dela " + (x.giroDela == null ? "sem dado" : num(x.giroDela * 100) + "%") + (x.giroComparavel > 0 ? " contra " + num(x.giroComparavel * 100) + "% das comparáveis" : "") + "; matriz comercial: " + num(x.qClasse) + " peças no kit de R$ " + num(tem.valorKit || 0) + " antes do orçamento");
  if (!o.length) o.push("Para o nível de venda dela, vende " + tem.nome + " dentro do esperado");
  // a diferença é contra o kit que está com ela: quando o motivo não é o gosto nem o giro, é o valor do kit, a montagem que saiu fora da tabela do valor dele, ou os dois
  if (!x.zero && !x.amostra && d !== 0) { const o = tem.origem, p = Math.sign(d); if (o.valor * p >= 0.5) o1("o valor do kit " + (p > 0 ? "sobe" : "desce")); if (o.montagem * p >= 0.5) o1("o último kit levou " + (p > 0 ? "menos " : "mais ") + tem.nome + " do que o habitual do valor dele"); }
  const s = o.join("; "); return s.charAt(0).toUpperCase() + s.slice(1) + ".";
}
function decisaoDe(x, d, atual) {
  if (x.zero) return "suspender"; if (x.amostra) return "retestar"; if (x.sit === "nunca" || x.sit === "pouco") return "dados";
  return Math.abs(d) <= Math.max(atual >= 4 ? 1 : 0, Math.round(atual * 0.06)) ? "manter" : d > 0 ? "aumentar" : "reduzir";
}
/** Quanto cada valor de kit deve vender. Estimativa pela elasticidade medida: não é promessa de venda. */
export function opcoesDeValor(prev, base, cfg, teto = TETO_ABSOLUTO) {
  if (!prev || !(base > 0)) return [];
  return degrausDe(cfg).filter((l) => l.kit <= teto).map((l) => { const v = prev.valor * Math.pow(l.kit / base, MODELO.elasticidade); return { valor: l.kit, venda: r2(v), giro: r2((v / l.kit) * 100), pede: l.min }; });
}
export function confiancaGeral(hist, perfil) {
  const n = hist.length, e = CATS.reduce((s, t) => s + perfil.esperado[t], 0), v = hist.slice(0, 4).map((c) => c.vS), m = media(v), cv = m > 0 ? Math.sqrt(media(v.map((x) => (x - m) ** 2))) / m : 1;
  if (n >= 4 && e >= 30 && cv <= 0.5) return { nome: "Alta", n, cv: r2(cv) }; if (n >= 3 && e >= 15) return { nome: "Média", n, cv: r2(cv) }; return { nome: "Baixa", n, cv: r2(cv) };
}

/**
 * RECOMENDAÇÃO COMPLETA de uma revendedora.
 * en = {ciclos (do mais antigo ao mais novo, com mot), referencia, cfg, prefs, cenario, susp? (troca a regra de suspensão), suspender?, destino?, valor? (fixo pela pessoa), atual:{valor, q:{tipo:n}}|null, motorAtual:{valor, q}|null, prazo?}
 */
export function recomendarKit(en) {
  const hist = en.ciclos.filter((c) => !c.mot).slice().sort((a, b) => (a.env < b.env ? 1 : -1)), ref = leitorReferencia(en.referencia, en.ciclos);
  const cen0 = CENARIOS[en.cenario] || CENARIOS.equilibrado, cen = { ...cen0, susp: { ...cen0.susp, ...(en.susp || {}) } };
  const perfil = perfilDela(hist, ref), aberto = en.atual && en.atual.valor > 0 ? en.atual.valor : 0;
  // kit aberto bem maior que o último acertado (25%): as vendas lidas vieram do kit menor, então a conta parte dele e não do valor aberto, que ainda não mostrou venda
  const inchado = hist.length > 0 && aberto > hist[0].v * 1.25, ultimo = aberto && !inchado ? aberto : hist.length ? hist[0].v : 0;
  // LIMITE COMERCIAL antes de repartir as peças: vale para o valor calculado e para o valor que a tela pediu. mediaVenda = média oficial; sem ela, a dos últimos 4 acertos
  const limite = tetoComercial(en.mediaVenda == null ? mediaDe(hist) : en.mediaVenda, en.cfg), rv = recomendarValor(hist, ref, en.cfg, cen, ultimo, limite.teto), pedido = en.valor > 0 ? en.valor : rv.valor, valor = Math.min(pedido, limite.teto), prazo = en.prazo || (hist[0] && hist[0].plan) || 35;
  // venda do tipo em ciclo que ficou fora da conta ou em compra sem condicional também interrompe a sequência sem venda
  const ultVenda = {}; en.ciclos.forEach((x) => { if (x.mot) CATS.forEach((t) => { if (x.T[t] && x.T[t].s > 0 && !(ultVenda[t] >= x.fech)) ultVenda[t] = x.fech; }); }); (en.avulsas || []).forEach((x) => { if (CATS.includes(x.t) && !(ultVenda[x.t] >= x.d)) ultVenda[x.t] = x.d; });
  const c = comporKit({ valor, hist, ref, perfil, cfg: en.cfg, cen, prazo, prefs: en.prefs, suspender: en.suspender, destino: en.destino, ultVenda, regra: en.regra, ajustes: en.ajustes }), k = estrato(valor, prazo), HA = en.atual && en.atual.valor > 0 && ref.habitual ? partidaDe(en.atual.valor, ref, en.cfg, prazo, c.preco).q : null;
  const ma = en.motorAtual || { valor: 0, q: {} }, ka = en.atual || null;   // sem kit nenhum, compara com o motor atual
  const somaDe = (c1) => hist.slice(0, MODELO.maxCiclos).reduce((n, y) => n + CATS.reduce((m, t) => m + c1(y.T[t]), 0), 0), todasE = somaDe(disponivel), giroKit = todasE > 0 ? somaDe((z) => (z ? z.s : 0)) / todasE : 0;
  const tipos = CATS.filter((t) => c.tipos[t]).map((t) => {
    const x = c.tipos[t], r = ref(k, t), at = ka ? ka.q[t] || 0 : ma.q[t] || 0, d = x.q - at, ult = hist.slice(0, MODELO.maxCiclos), dec = decisaoDe(x, d, at), en1 = { d, at, decisao: dec, giroKit, valor, valorAtual: ka ? ka.valor : ma.valor, eraBase: HA ? HA[t] || 0 : 0, gama: cen.gama, delta: 1, liberado: c.liberado, preco: c.preco[t] };
    return { id: t, nome: NOMES[t], kitAtual: ka ? at : null, motorAtual: ma.q[t] || 0, tabela: x.oficial, habitual: x.habitual == null ? x.oficial : r2(x.habitual), partida: x.base, faixa: x.faixa, robo: x.q, ajuste: x.ajuste || null, diferenca: d, valor: x.valor, preco: c.preco[t], fontePreco: c.fonte[t], enviadas: x.expEnviadas != null ? x.expEnviadas : x.enviadas, vendidas: x.expVendidas != null ? x.expVendidas : x.vendidas, devolvidas: ult.reduce((s, y) => s + (y.T[t] ? y.T[t].r : 0), 0), giro: (x.expEnviadas != null ? x.expEnviadas : x.enviadas) > 0 ? r2(((x.expVendidas != null ? x.expVendidas : x.vendidas) / (x.expEnviadas != null ? x.expEnviadas : x.enviadas)) * 100) : null, giroGrupo: r ? r2(r.giro * 100) : null, baseGrupo: r ? r.base : "",
      situacao: x.sit, decisao: dec, frase: fraseDoTipo(t, x, en1), motivo: motivoDoTipo(x, d, { giro: r ? r.giro : 0, suspensas: c.liberado > 0, origem: origemDaDiferenca(x, at, en1), nome: (FALA[t] || [NOMES[t]])[0] }), gosto: x.gosto, confianca: x.confianca >= 0.45 ? "Alta" : x.confianca >= 0.2 ? "Média" : "Baixa", seca: x.seca, recebeu: x.recebeu || 0, classe: x.classe || null, classeMotivo: x.classeMotivo || null, giroDela: x.giroDela == null ? null : x.giroDela, giroComparavel: x.giroComparavel == null ? null : x.giroComparavel, razao: x.razao == null ? null : r2(x.razao), qClasse: x.qClasse == null ? null : x.qClasse,
      metal: repartirDentro(t, x.q, hist, ref, k, ["ouro", "prata"], ((en.prefs || {})[t] || {}).ouro), sub: repartirDentro(t, x.q, hist, ref, k, t === "colares" ? ["Colares", "Chokers"] : t === "pulseiras" ? ["Pulseiras", "Braceletes"] : t === "brincos" ? ["Argolas", "Outros brincos"] : []) };
  });
  return { versao: VERSAO, cenario: en.cenario || "equilibrado", regra: cen.susp, valor, valorPedido: pedido, limite, valorCalculado: rv.valor, motivoCalculado: rv.motivo, valorMotivo: en.valor > 0 ? (pedido > valor ? "O valor escolhido passa do limite da faixa de venda: peças calculadas no limite." : "Valor escolhido na tela.") : rv.motivo + (c.orcamento < valor - 0.01 ? " As categorias suspensas tiram R$ " + c.liberado.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " do kit." : "") + (inchado ? " O kit que está com ela é bem maior que o último acertado: a conta parte do último." : ""), base: ultimo, opcoes: opcoesDeValor(rv.prev, ultimo, en.cfg, limite.teto), venda: rv.prev, tendencia: tendenciaDe(hist), confianca: confiancaGeral(hist, perfil), nivel: r2(perfil.T), orcamento: c.orcamento, total: c.valor, pecas: c.pecas, sobra: r2(c.orcamento - c.valor), liberado: c.liberado, semDestino: c.semDestino, tipos, ciclos: hist.length };
}
