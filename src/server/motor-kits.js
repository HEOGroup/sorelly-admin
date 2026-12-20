// Sorelly Admin · servidor · SIMULAÇÃO INTELIGENTE DE KITS (15/12/2026). SÓ LEITURA: GET na DevMaster e SELECT no banco. Nada é gravado em lugar nenhum.
// Junta os dados de UMA revendedora e roda o motor de domain/motor-kits.js (o mesmo dos testes em scripts/simulador-kits). A tela não faz conta.
// A referência das semelhantes (só totais por tipo, sem nome nem código) vem pronta de dados/motor-kits/referencia.local.json, gerada por scripts/simulador-kits/10-ciclos-motor.cjs.
import fs from "node:fs";
import path from "node:path";
import { ordemSeparacao } from "@/apps/montagem/domain/composicao-kit";
import { CFG0 } from "@/apps/montagem/domain/config";
import { CATS, CENARIOS, MODELO, estrato, leitorReferencia, precosDela, recomendarKit } from "@/apps/montagem/domain/motor-kits";
import { ciclosDaRevendedora, difDias, disponivel, tipoDoProduto, TES } from "@/apps/montagem/domain/motor-kits-ciclos";
import { acertosPorCiclo, explicaMedia } from "@/apps/montagem/domain/media-ciclos";
import { pecasPara } from "@/apps/montagem/domain/regras";
import { linhasSimples } from "@/apps/montagem/domain/ficha-kit";
import { calculoMediaKit } from "@/apps/montagem/domain/vendas";
import { consulta } from "./db.js";
import { todasAsPaginas } from "./devmaster2.js";
import { nomeNormal, vendedores } from "./revendedoras.js";
import { vendaAppMapa } from "./venda-app.js";

const TTL = 10 * 60 * 1000, G = globalThis, FORA = ["04", "91", "EK"];   // loja, leilão e e-commerce: não é kit de consignação
const r2 = (n) => Math.round(n * 100) / 100, dia = (d) => String(d || "").slice(0, 10), br = (d) => dia(d).split("-").reverse().join("/");
const CHAVE = { aneis: "aneis", brincos: "brincos", select: "brincos-select", colares: "colares", pulseiras: "pulseira", conjuntos: "conjunto", infantil: "infantil", masculino: "masculino", tornozeleiras: "tornozeleira" };
const erroDe = (msg, statusCode) => Object.assign(new Error(msg), { statusCode });

// Arquivo local primeiro (edição e testes). Sem ele (servidor publicado), a linha 'motorref' do banco: o repositório é público, então os totais não vão no código.
export async function referencia() {
  const arq = path.join(process.cwd(), "dados", "motor-kits", "referencia.local.json"), c = G.__sorellyMotorRef;
  let t = null; try { t = fs.statSync(arq).mtimeMs; } catch (x) { /* sem arquivo: lê do banco */ }
  if (t !== null) { if (c && c.t === t) return c.v; const v = JSON.parse(fs.readFileSync(arq, "utf8")); G.__sorellyMotorRef = { t, v }; return v; }
  if (c && c.banco && Date.now() - c.em < TTL) return c.v;
  const r = await consulta("select conteudo -> 'ref' as ref from sorelly.estado_modulo where modulo = 'motorref'"), v = r.rows[0] && r.rows[0].ref;
  if (!v) throw erroDe("A referência das semelhantes ainda não foi gerada neste servidor.", 503);
  G.__sorellyMotorRef = { banco: true, em: Date.now(), v }; return v;
}

// Sem a referência o motor fica DESLIGADO: valor, média e peças continuam como antes dele, sem aviso de erro para a montadora.
export const temReferencia = () => referencia().then(() => true, () => false);

async function emLotes(tabela, campo, cods, campos, tam) {
  const l = []; for (let i = 0; i < cods.length; i += tam) l.push(cods.slice(i, i + tam));
  const o = []; for (let i = 0; i < l.length; i += 4) o.push(...(await Promise.all(l.slice(i, i + 4).map((x) => todasAsPaginas(tabela, { filtro: { [campo]: { in: x } }, campos }, 40)))).flat());
  return o.map((x) => campos.map((c) => (x[c] === undefined ? null : x[c])));
}

/** Menor média de venda que dá direito a um kit deste valor (faixas de domain/teto-kit.js). */
export const pisoDoValor = (v) => (v > 20000 ? 10001 : v > 17000 ? 5000 : v > 15000 ? 4000 : v > 12000 ? 2500 : v > 10000 ? 1600 : v > 8000 ? 1000 : v > 6000 ? 700 : v > 5000 ? 400 : 0);
const PRECO_TAB =[44, 56, 68, 88, 96, 112, 122, 128, 132, 144, 168, 188, 212, 242, 282, 312, 328, 344, 388, 422, 522];   // tabela de preços das peças (ficha de impressão)
/** FICHA DE IMPRESSÃO (19/12/2026, Marcus): do que já foi lido, tira o que a folha mostra além do motor. Só dos ciclos que contam (os mesmos do motor).
 *  an = anéis por tamanho [vendidas, enviadas, ouro vendido, prata vendido, sem metal] · mt = vendido e enviado por metal em cada tipo [ouro, prata, outro] · preco = peças vendidas (média, 90% e máximo) · resp = respostas do app. */
function fichaDe(cs, itens, tipo, resp, respEm, vendas) {
  const an = {}, mt = {}, ms = {}, bri = { pecas: 0, porMetal: [0, 0, 0], porTipo: {} }, lux = [{ env: 0, ven: 0, vo: 0, vp: 0 }, { env: 0, ven: 0, vo: 0, vp: 0 }], pv = [], rec = cs.ciclos.filter((c) => !c.mot).slice(-MODELO.recentes), ids = new Set(rec.flatMap((c) => c.conds.map((z) => z.id)));
  ids.forEach((id) => {
    // VENDIDA = só TES de venda (mesma regra do motor em motor-kits-ciclos.js). afj_qtdvendido também traz brinde, troca, indicação e premiação: não serve para vendas
    const tes = new Map(); ((vendas && vendas.get(id)) || []).forEach((x) => { if (x[7] === "S") return; const o = tes.get(x[9]) || {}, t = TES[x[6]] || "outros"; o[t] = (o[t] || 0) + (+x[3] || 0); tes.set(x[9], o); });
    (itens.get(id) || []).forEach((a) => {
    const ts = tes.get(a[1]) || {}, cod = String(a[2] || "").trim(), k = tipo(cod), e = +a[3] || 0, v = ts.venda || 0, ed = Math.max(e - (ts.brinde || 0) - (ts.troca || 0) - (ts.indicacao || 0) - (ts.premiacao || 0) - (ts.outros || 0), v), m = k.metal === "ouro" ? 0 : k.metal === "prata" ? 1 : 2; if (k.t === "apoio") return;
    if (ts.brinde) { bri.pecas += ts.brinde; bri.porMetal[m] += ts.brinde; bri.porTipo[k.t] = (bri.porTipo[k.t] || 0) + ts.brinde; }
    if (CATS.includes(k.t)) { const z = mt[k.t] || (mt[k.t] = [[0, 0], [0, 0], [0, 0]]); z[m][0] += v; z[m][1] += e; }
    // por subcategoria (choker, bracelete, colar comum, pulseira comum): enviado e vendido por metal
    const ks = k.sub === "Chokers" ? "chokers" : k.sub === "Braceletes" ? "braceletes" : k.sub === "Colares" ? "colaresC" : k.sub === "Pulseiras" ? "pulseirasC" : null;
    if (ks) { const z = ms[ks] || (ms[ks] = [[0, 0], [0, 0], [0, 0]]); z[m][0] += v; z[m][1] += e; }
    // peças de luxo: de R$ 200 a R$ 300 e de R$ 300 a R$ 700 (20/12/2026)
    { const p0 = +a[4] || 0, b = p0 >= 200 && p0 < 300 ? 0 : p0 >= 300 && p0 <= 700 ? 1 : -1; if (b >= 0) { lux[b].env += ed; lux[b].ven += v; if (m === 0) lux[b].vo += v; else if (m === 1) lux[b].vp += v; } }
    if (k.t === "aneis") { const z = an[cod.slice(-2)] || (an[cod.slice(-2)] = [0, 0, 0, 0, 0]); z[0] += v; z[1] += ed; z[2 + m] += v; }
    const p = +a[4] || 0; if (p > 0) for (let n = 0; n < Math.round(v); n++) pv.push(p);
  }); });
  // anéis por tamanho em TODO o histórico lido (12 meses), para saber se um tamanho já foi enviado alguma vez: anTodo[tam] = [vendidas, enviadas]
  const anTodo = {}; new Set(cs.ciclos.filter((c) => !c.mot).flatMap((c) => c.conds.map((z) => z.id))).forEach((id) => { const tes = new Map(); ((vendas && vendas.get(id)) || []).forEach((x) => { if (x[7] === "S") return; const o = tes.get(x[9]) || {}, t = TES[x[6]] || "outros"; o[t] = (o[t] || 0) + (+x[3] || 0); tes.set(x[9], o); }); (itens.get(id) || []).forEach((a) => { const cod = String(a[2] || "").trim(); if (tipo(cod).t !== "aneis") return; const ts = tes.get(a[1]) || {}, e = +a[3] || 0, v = ts.venda || 0, ed = Math.max(e - (ts.brinde || 0) - (ts.troca || 0) - (ts.indicacao || 0) - (ts.premiacao || 0) - (ts.outros || 0), v), z = anTodo[cod.slice(-2)] || (anTodo[cod.slice(-2)] = [0, 0]); z[0] += v; z[1] += ed; }); });
  pv.sort((a, b) => a - b); const perto = (x) => PRECO_TAB.reduce((s, y) => (Math.abs(y - x) < Math.abs(s - x) ? y : s));
  return { an, anTodo, mt, ms, lux, bri, nc: rec.length, ncValidos: cs.ciclos.filter((c) => !c.mot).length, resp: resp || {}, respEm: respEm || null, preco: pv.length ? { n: pv.length, media: perto(pv.reduce((s, x) => s + x, 0) / pv.length), p90: perto(pv[Math.min(pv.length - 1, Math.floor(pv.length * 0.9))]), max: perto(pv[pv.length - 1]) } : null };
}

/** AJUSTES COMERCIAIS APROVADOS (21/12/2026): dados/motor-kits/ajustes-aprovados.local.json (fora do Git). Cada item: {cod, valor?, origem, data, tipos:{categoria:{fixo|max}}, aneis:{max?, total?, tamanhos?, bloquear?, minimo?}}. Só vale na listagem com o mesmo valor de kit. Nunca é aprendizado do motor. */
const ARQ_AJUSTES = () => process.env.MOTOR_AJUSTES_ARQUIVO || path.join(process.cwd(), "dados/motor-kits/ajustes-aprovados.local.json");
export function ajusteDe(cod, valor) { try { const j = JSON.parse(fs.readFileSync(ARQ_AJUSTES(), "utf8")); return (j.ajustes || []).find((a) => String(a.cod) === String(cod) && (!a.valor || Number(a.valor) === Number(valor))) || null; } catch (x) { return null; } }
/** Dados de uma revendedora (guardados 10 minutos na memória do servidor, para trocar de cenário sem ler de novo). */
export async function dadosDela(cod, { forcar = false } = {}) {
  const M = (G.__sorellyMotorDados = G.__sorellyMotorDados || new Map()), g = M.get(cod);
  if (g && !forcar && Date.now() - g.em < TTL) return g.p;
  const p = ler(cod); M.set(cod, { em: Date.now(), p }); if (M.size > 60) M.delete(M.keys().next().value);
  p.catch(() => { if (M.get(cod) && M.get(cod).p === p) M.delete(cod); });
  return p;
}
async function ler(cod) {
  const hoje = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10), de = new Date(Date.parse(hoje) - 365 * 864e5).toISOString().slice(0, 10);
  const [cli, conds0, vend, cfgR, prefR] = await Promise.all([
    todasAsPaginas("dmaam", { filtro: { aam_codigo: cod }, campos: ["aam_codigo", "aam_nome"] }, 1),
    todasAsPaginas("dmafi", { filtro: { afi_cliente: cod }, campos: ["afi_codigo", "afi_cliente", "afi_vendedor", "afi_data", "afi_status", "afi_prevdevol", "afi_dtfechamento", "afi_valormerc", "afi_qtditens", "afi_xreposicao"] }, 20),
    vendedores().catch(() => new Map()),
    consulta("select conteudo->'cfg' cfg from sorelly.estado_modulo where modulo = 'nav'"),
    consulta("select respostas, atualizado_em from sorelly.preferencia_app where id = $1 and tem_prefs", [Number(cod)]).catch(() => ({ rows: [] })),
  ]);
  if (!cli.length) throw erroDe("Não achei esta revendedora no cadastro da DevMaster.", 404);
  const trilha = [], cfg = { ...CFG0, ...((cfgR.rows[0] && cfgR.rows[0].cfg) || {}) };
  const antigas = conds0.filter((x) => dia(x.afi_data) < de).length; if (antigas) trilha.push({ id: antigas + (antigas === 1 ? " condicional" : " condicionais"), motivo: "Enviadas há mais de 12 meses: fora da conta" });
  const fora = conds0.filter((x) => dia(x.afi_data) >= de && FORA.includes(String(x.afi_vendedor).trim())); fora.forEach((x) => trilha.push({ id: x.afi_codigo, motivo: "Condicional da loja, do leilão ou do e-commerce: não é kit de consignação" }));
  const conds = conds0.filter((x) => dia(x.afi_data) >= de && !fora.includes(x)), abertas = conds.filter((x) => x.afi_status === "A"), fechadas = conds.filter((x) => x.afi_status === "F");
  const [it, vendas] = await Promise.all([
    emLotes("dmafj", "afj_condicional", conds.filter((x) => x.afi_status === "A" || x.afi_status === "F").map((x) => x.afi_codigo), ["afj_condicional", "afj_item", "afj_produto", "afj_quantidade", "afj_valorun", "afj_qtdvendido", "afj_qtdretorno"], 30),
    todasAsPaginas("dmach", { filtro: { ach_cliente: cod, ach_emissao: { gte: de + "T00:00:00" } }, campos: ["ach_codigo", "ach_situacao", "ach_vendedor", "ach_emissao", "ach_datafat"] }, 20),
  ]);
  const ci = await emLotes("dmaci", "aci_venda", vendas.filter((x) => x.ach_situacao === "F" && x.ach_vendedor !== "EK").map((x) => x.ach_codigo), ["aci_venda", "aci_item", "aci_produto", "aci_quantidade", "aci_valorun", "aci_valorbase", "aci_tes", "aci_cancelado", "aci_condicional", "aci_itemcond"], 60);
  const prods = [...new Set(it.concat(ci.filter((a) => !a[8])).map((a) => String(a[2] || "").trim()))], pr = prods.length ? (await consulta("select codigo, grupo, descricao from sorelly.dm_produto where trim(codigo) = any($1)", [prods])).rows : [];
  const prod = new Map(pr.map((p) => [String(p.codigo).trim(), p])), memo = new Map(), tipo = (c) => { if (!memo.has(c)) memo.set(c, tipoDoProduto(c, prod.get(c))); return memo.get(c); };
  const itens = new Map(), porCond = new Map(), poe = (m, k, a) => { const l = m.get(k); if (l) l.push(a); else m.set(k, [a]); };
  it.forEach((a) => poe(itens, a[0], a)); ci.forEach((a) => { if (a[8]) poe(porCond, a[8], a); });
  const cs = ciclosDaRevendedora({ conds: fechadas, itens, vendas: porCond, tipo }); trilha.push(...cs.trilha);
  // compra sem condicional: a venda do tipo interrompe a sequência sem venda (motor-kits.js)
  const venda = new Map(vendas.map((x) => [x.ach_codigo, x])), avulsas = ci.filter((a) => !a[8] && a[7] !== "S" && ["S001", "S002", "S008", "S501", "S502"].includes(a[6])).map((a) => { const x = venda.get(a[0]) || {}; return { d: dia(x.ach_datafat || x.ach_emissao), t: tipo(String(a[2] || "").trim()).t, venda: a[0], fora: FORA.includes(String(x.ach_vendedor || "").trim()) }; }).filter((x) => CATS.includes(x.t) && x.d && !x.fora);
  // kit que está com ela: condicionais abertas. Aberta há mais de 120 dias costuma ser kit esquecido: não entra e fica escrita
  const velhas = abertas.filter((x) => difDias(x.afi_data, hoje) > 120); velhas.forEach((x) => trilha.push({ id: x.afi_codigo, motivo: "Aberta há mais de 120 dias: não conta como kit atual" }));
  const naMao = abertas.filter((x) => !velhas.includes(x)), semTipo = {};
  const junta = (l) => { const q = {}; let v = 0, n = 0; l.forEach((x) => (itens.get(x.afi_codigo) || []).forEach((a) => { const k = tipo(String(a[2] || "").trim()).t, z = +a[3] || 0; if (k === "apoio") return; v += z * (+a[4] || 0); n += z; if (CATS.includes(k)) q[k] = (q[k] || 0) + z; else semTipo[k] = (semTipo[k] || 0) + z; })); return { valor: r2(v), pecas: n, q }; };
  const ult = cs.ciclos[cs.ciclos.length - 1];
  const atual = naMao.length ? { ...junta(naMao), origem: "Kit com ela desde " + br(naMao.map((x) => dia(x.afi_data)).sort()[0]), aberto: true } : ult ? { valor: ult.v, pecas: ult.q, q: Object.fromEntries(CATS.filter((t) => ult.T[t]).map((t) => [t, ult.T[t].e])), origem: "Último kit, acertado em " + br(ult.fech), aberto: false } : null;
  if (Object.keys(semTipo).length) { const nSem = Object.values(semTipo).reduce((a, b) => a + b, 0); trilha.push({ id: nSem + (nSem === 1 ? " peça" : " peças"), motivo: "Sem categoria na tabela de peças (pingente, outros ou sem cadastro): contam no valor do kit, não na comparação" }); }
  const recente = conds.slice().sort((a, b) => (dia(a.afi_data) < dia(b.afi_data) ? 1 : -1))[0], repCod = recente ? String(recente.afi_vendedor).trim() : "";
  // MÉDIA POR CICLO (domain/media-ciclos.js): valor de venda de sorelly.venda_composicao, ligado ao ciclo pelas condicionais da venda. EK = leilão: nunca entra na média (regra de 27/10/2026). O SELECT fica aqui porque a função de vendas-brinde.js cria a tabela se ela faltar, e esta leitura não grava
  const [u, app, prim] = await Promise.all([
    consulta("select venda, to_char(coalesce(faturada, emissao), 'YYYY-MM-DD') dia, vendedor, (venda_dm - brinde - troca - indicacao - premiacao - outros) liquida from sorelly.venda_composicao where cliente = $1", [cod]),
    repCod ? vendaAppMapa([repCod]).catch(() => null) : null,
    consulta("select to_char(min(coalesce(faturada, emissao)), 'YYYY-MM') desde from sorelly.venda_composicao"),
  ]), hist = { completo: !!(prim.rows[0] && prim.rows[0].desde && prim.rows[0].desde <= de.slice(0, 7)) };
  const condsDe = new Map(); ci.forEach((a) => { if (a[8]) { const l = condsDe.get(a[0]) || condsDe.set(a[0], new Set()).get(a[0]); l.add(a[8]); } });
  const linhasV = u.rows.filter((x) => String(x.vendedor || "").trim() !== "EK" && x.dia >= de).map((x) => ({ id: String(x.venda), d: x.dia, valor: Number(x.liquida) || 0, conds: [...(condsDe.get(String(x.venda)) || [])] }));
  const mc = acertosPorCiclo({ ciclos: cs.ciclos, abertas: naMao.map((x) => ({ id: x.afi_codigo, env: dia(x.afi_data) })), vendas: linhasV, corte: de }), acertos = mc.acertos.slice(0, 4), a = app ? app.get(cod) : null, vendaApp = a ? { venda: a.venda, acerto: a.acerto || null, em: a.em || null } : null;
  const calc = calculoMediaKit(acertos, vendaApp ? vendaApp.venda : null, cfg, { histCompleto: hist.completo, comZero: true, appAcerto: vendaApp ? vendaApp.acerto : null, appEm: vendaApp ? vendaApp.em : null });
  const entram = calc.acertos.filter((x) => x.usado).length; trilha.unshift(...explicaMedia(acertos, entram), ...(calc.app && calc.app.usado ? [{ id: "Média: venda do app", motivo: "Venda do app deste ciclo, R$ " + vendaApp.venda.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) + ", com os " + entram + " últimos acertos" }] : []), ...mc.trilha);
  [...new Set(avulsas.map((x) => x.venda))].forEach((v) => trilha.push({ id: "Venda " + v, motivo: "Peças vendidas sem condicional: interrompem a contagem de ciclos sem venda da categoria" }));
  // preferência declarada. Ouro 50% é o valor que já vem marcado no formulário: não conta como escolha
  const rs = (prefR.rows[0] && prefR.rows[0].respostas) || {}, prefs = {}; let tamanhos = [];
  Object.keys(CHAVE).forEach((t) => { const x = rs[CHAVE[t]]; if (!x || typeof x !== "object") return; const o = {}; if (typeof x.selling === "boolean") o.vende = x.selling; if (x.goldPercent != null && Number(x.goldPercent) !== 50) o.ouro = Math.max(0, Math.min(100, Number(x.goldPercent))) / 100; if (Object.keys(o).length) prefs[t] = o; });
  if (rs.aneis) { const k = Object.keys(rs.aneis).find((n) => /^tamanhos/.test(n)); if (k && Array.isArray(rs.aneis[k])) tamanhos = rs.aneis[k].map(String); }
  return { cod, nome: nomeNormal(cli[0].aam_nome), representante: repCod ? vend.get(repCod) || repCod : "Sem representante", lidoEm: new Date().toISOString(), cfg, ciclos: cs.ciclos, avulsas, atual, prefs, tamanhos, trilha,
    oficial: { media: calc.media == null ? null : r2(calc.media), valor: calc.sugerido || cfg.kitSemVendas || 6000, acertos, usados: entram, histCompleto: hist.completo, app: vendaApp, appUsado: !!(calc.app && calc.app.usado) }, ficha: fichaDe(cs, itens, tipo, rs, prefR.rows[0] && prefR.rows[0].atualizado_em, porCond) };
}

/** en = {cod, cenario, ciclos (2, 3, 4 ou 0 = do cenário), suspender, destino, valor (0 = calculado)}. A média e o limite saem SEMPRE daqui, do servidor: a tela não manda média */
export async function simular(en) {
  const d = await dadosDela(en.cod, { forcar: en.forcar }), ref = await referencia(), hist = d.ciclos.filter((c) => !c.mot).slice().sort((a, b) => (a.env < b.env ? 1 : -1)), le = leitorReferencia(ref, d.ciclos), prazo = (hist[0] && hist[0].plan) || 35;
  // motor em uso hoje: valor pela média oficial + ordemSeparacao com a tabela oficial (funções do sistema, sem cópia)
  const V = d.oficial.valor, preco = precosDela(hist, le, estrato(V, prazo), V).preco, o = ordemSeparacao({ tabela: pecasPara(V, d.cfg), vendas: null, prefs: null, modalidade: "padrao", teto: V, precos: preco }), mq = {};
  (o.tipos || []).forEach((t) => { if (!t.fixo) mq[t.id] = t.q; });
  const motorAtual = { valor: V, q: mq, pecas: CATS.reduce((s, t) => s + (mq[t] || 0), 0), total: r2(CATS.reduce((s, t) => s + (mq[t] || 0) * (preco[t] || 0), 0)) };
  const base = { ciclos: d.ciclos, referencia: ref, cfg: d.cfg, prefs: d.prefs, atual: d.atual, motorAtual, susp: en.ciclos ? { ciclos: en.ciclos } : {}, suspender: en.suspender, destino: en.destino, valor: en.valor || 0, prazo, mediaVenda: d.oficial.media, avulsas: d.avulsas };
  const ajuste = en.listagem && en.valor > 0 && !en.semAjustes ? ajusteDe(en.cod, en.valor) : null; if (ajuste && ajuste.tipos) base.ajustes = ajuste.tipos;
  // valor vindo da LISTAGEM (19/12/2026, Marcus): quem monta a listagem já decidiu o valor do kit; o motor calcula as peças nele. Sem isso, o limite da faixa (média de venda) cortaria o kit antes de repartir as peças. A tela e o PDF usam o mesmo caminho.
  if (en.listagem && en.valor > 0) base.mediaVenda = Math.max(Number(d.oficial.media) || 0, pisoDoValor(en.valor));
  const todos = Object.fromEntries(Object.keys(CENARIOS).map((c) => [c, recomendarKit({ ...base, cenario: c })])), rec = todos[en.cenario] || todos.equilibrado;
  const naMedia = new Set(d.oficial.acertos.slice(0, d.oficial.usados).flatMap((x) => x.conds));
  // Quanto enviar com as regras de 20/12/2026 (brincos+BB juntos, colar com mínimo, choker e bracelete separados): a tela e a ficha leem daqui
  const envio = linhasSimples({ rec });
  return { ajuste: ajuste ? { origem: ajuste.origem, data: ajuste.data, tipos: ajuste.tipos || {}, aneis: ajuste.aneis || null, ficha: ajuste.ficha || null } : null, envio, revendedora: { cod: d.cod, nome: d.nome, representante: d.representante }, lidoEm: d.lidoEm, referencia: { de: ref.de, ate: ref.corte, ciclos: ref.ciclos }, atual: d.atual && { valor: d.atual.valor, pecas: d.atual.pecas, origem: d.atual.origem }, oficial: d.oficial, tamanhos: d.tamanhos, ficha: d.ficha,
    motorAtual: { valor: motorAtual.valor, total: motorAtual.total, pecas: motorAtual.pecas }, rec, cenarios: Object.keys(todos).map((c) => ({ id: c, nome: CENARIOS[c].nome, valor: todos[c].orcamento, pecas: todos[c].pecas, total: todos[c].total, suspensos: todos[c].tipos.filter((t) => t.decisao === "suspender").length })),
    historico: hist.slice(0, 10).map((c) => { const e = CATS.reduce((s, t) => s + disponivel(c.T[t]), 0); return { fech: c.fech, dias: c.dias, kit: c.v, pecas: c.q, vendidas: c.s, venda: c.vS, giro: e ? r2((c.s / e) * 100) : 0, conds: c.conds.map((x) => x.id).join(" + "), naMedia: c.conds.some((x) => naMedia.has(x.id)) }; }), trilha: d.trilha };
}
