// Teste das REGRAS NA CHEGADA, 1ª etapa (07/12/2026): Pix do link/maquininha de um CNPJ e isenção do brinde até R$ 10,00.
// Lê do banco SÓ para montar o caso real da Milena (acerto 000462) e as contas/saldos; tudo roda em memória e NADA é gravado (a parte do servidor roda com seco:true).
// Uso: node --env-file-if-exists=.env.local scripts/testar-regras-chegada.mjs
// Saída: "REGRAS NA CHEGADA OK n/n" e código 0; qualquer falha = código 1.
import pg from "pg";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });

let ok = 0, falhas = 0;
const conf = (nome, cond, extra) => { if (cond) ok++; else { falhas++; console.log("FALHOU:", nome, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ""); } };
const clone = (x) => JSON.parse(JSON.stringify(x));

// o reducer da tela roda aqui sem navegador (mesmo apoio do servidor)
const mem = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.localStorage = mem; globalThis.window = { localStorage: mem, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { dpPlanoChegada } = await jiti.import("@/apps/montagem/domain/direcionamento-cnpj");
const { diaSP } = await jiti.import("@/apps/montagem/domain/contas-automaticas");
const { diferencas } = await jiti.import("@/apps/montagem/domain/robo-noturno");
delete globalThis.window; delete globalThis.localStorage;
const red = (s, a) => { globalThis.localStorage = mem; globalThis.window = { localStorage: mem, addEventListener() {}, removeEventListener() {}, location: { search: "" } }; try { return reducer(s, a); } finally { delete globalThis.window; delete globalThis.localStorage; } };

const cli = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: true } });
await cli.connect();
const mod = async (m) => ((await cli.query("select conteudo from sorelly.estado_modulo where modulo = $1", [m])).rows[0] || {}).conteudo || {};
const pag = (await cli.query("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and (e.key like 'dp\\_PII1796131379074RA1796131379074%' or e.key = 'lf_LFI1796131379074RA1796131379074')")).rows;
const [dpc, cp, lp, sc] = [await mod("dpc"), await mod("cp"), await mod("lp"), await mod("sc")];
await cli.end();
const real = {}; pag.forEach((x) => { real[x.key] = x.value; });
const ID1 = "PII1796131379074RA1796131379074", ID2 = ID1 + "~2", LF = "LFI1796131379074RA1796131379074";
conf("dados reais da Milena encontrados", real["dp_" + ID1] && real["dp_" + ID2] && real["lf_" + LF]);

const agora = Date.now(), hoje = diaSP(agora);
const estado = (pix, lancFin, extra) => Object.assign({ dp: Object.assign({ pix: [], regras: [], contasRep: {}, contasRepExtra: {} }, dpc, { pix }), lancFin, acertosConsignado: [], cp, lp, saldosContas: sc && sc.saldosContas, ca2Hoje: hoje, ca2Agora: agora }, extra || {});
const dest59 = (cp.destinos || []).find((d) => d.ativo !== false && d.tipo === "CNPJ" && String(d.cnpjId) === "59");
conf("destino do CNPJ 59 ativo no cadastro", !!dest59);

// mesma sequência do servidor (src/server/robo-noturno.js, regrasNaChegada), em memória
function chegada(s0, ids) {
  let s = s0; const out = { isentados: [], direcionados: [], fila: [] };
  const ped = (id) => s.dp.pix.find((x) => x.id === id);
  for (const id of ids) {
    const a = ped(id);
    if (!a || a.status !== "fila") continue;
    if ((a.partes || []).some((z) => z.brinde && z.forma !== "desconto")) { const sb = red(s, { type: "DP", op: "isenta_brinde_auto", id, por: "Automático" }); const pb = sb.dp.pix.find((x) => x.id === id); if (JSON.stringify(pb.isencoes || []) !== JSON.stringify(a.isencoes || [])) { s = sb; out.isentados.push(id); } }
    const p = ped(id); if (!p || p.status !== "fila") continue;
    const pl = dpPlanoChegada(s, id, hoje, agora);
    if (!pl.ok) { out.fila.push({ id, motivo: pl.motivo }); continue; }
    const s2 = red(red(s, { type: "DP", op: "divisao", id, divisoes: pl.divisoes, por: "Automático" }), { type: "DP", op: "confirma", id, por: "Automático", auto: pl.texto });
    if (s2.dp.pix.find((x) => x.id === id).status === "direcionado") { s = s2; out.direcionados.push({ id, conta: pl.conta, regra: pl.regra, herdada: !!pl.herdada }); } else out.fila.push({ id, motivo: "não fechou" });
  }
  return Object.assign(out, { s, dif: diferencas(s0, s) });
}
const naFila = (p) => { const q = clone(p); q.status = "fila"; q.divisoes = []; delete q.confirmadoEm; delete q.confirmadoPor; delete q.autoRegra; delete q.semDirecionamento; q.historico = []; if ((q.isencoes || []).length) delete q.valorOriginal; q.isencoes = []; q.partes = (q.partes || []).map((z) => z.isenta ? { forma: z.formaAntes || "pix", valor: z.valor, brinde: z.brinde } : z); return q; };
// 07/12/2026: a Milena real já foi isentada no banco; o teste volta o lançamento ao estado da chegada (brinde de R$ 2,00 em aberto)
const lfChegada = (l) => { const c = clone(l); c.linhas = (c.linhas || []).map((q) => q.isencaoPedido ? Object.assign({}, q, { isento: false, partes: [{ ok: false, valor: q.valor, comprovante: null }], auto: undefined, desconto: undefined, isencaoPedido: undefined, enviada: undefined }) : q); return c; };

// ---------- 1) Milena 000462: Pix R$ 92,80 (link R$ 738 no CNPJ 59) + brinde R$ 2,00
{
  const p1 = naFila(real["dp_" + ID1]), p2 = naFila(real["dp_" + ID2]), lf = lfChegada(real["lf_" + LF]);
  const r = chegada(estado([p1, p2], [lf]), [ID1, ID2]);
  const d1 = r.s.dp.pix.find((x) => x.id === ID1), d2 = r.s.dp.pix.find((x) => x.id === ID2);
  console.log("Milena: Pix →", r.direcionados.map((x) => x.conta + " (" + x.regra + ")").join(", ") || ("fila: " + JSON.stringify(r.fila)));
  conf("Milena: Pix R$ 92,80 direcionado sozinho", d1.status === "direcionado", r.fila);
  conf("Milena: Pix vai para o destino do CNPJ 59", (d1.divisoes || []).length === 1 && d1.divisoes[0].destinoId === (dest59 || {}).id && d1.divisoes[0].valor === 92.8, d1.divisoes);
  conf("Milena: regra do link CNPJ 59 registrada", /^link-cnpj-59$|^complemento-cnpj-59$/.test((r.direcionados[0] || {}).regra || ""), r.direcionados);
  conf("Milena: brinde R$ 2,00 isentado sozinho", d2.status === "direcionado" && (d2.isencoes || []).length === 1 && d2.isencoes[0].auto === true && d2.isencoes[0].valor === 2, d2.isencoes);
  conf("Milena: histórico da isenção automática", (d2.historico || []).some((h) => /isentou R\$ ?2,00.*automático/.test(h.acao)), d2.historico);
  const lf2 = r.s.lancFin.find((l) => l.id === LF);
  conf("Milena: linha do brinde no acerto marcada isenta", lf2 && lf2.linhas[3] && (lf2.linhas[3].isento === true || (lf2.linhas[3].partes || []).every((z) => z.ok)), lf2 && lf2.linhas[3]);
  conf("Milena: só pedido e acerto mudaram", r.dif.outros.length === 0, r.dif.outros);
  // reenvio: rodar de novo não muda nada
  const r2 = chegada(r.s, [ID1, ID2]);
  conf("Milena: reenvio não duplica (nada muda)", r2.dif.pix.length === 0 && r2.dif.lf.length === 0 && r2.isentados.length === 0 && r2.direcionados.length === 0);
}

// ---------- 2) Complemento: Pix anterior já direcionado a UMA conta do CNPJ 59; o novo Pix do mesmo acerto herda a conta
{
  const p1 = clone(real["dp_" + ID1]), novo = Object.assign(naFila(real["dp_" + ID1]), { id: ID1 + "~3", valor: 50, partes: [{ forma: "pix", valor: 50 }], linhas: [4] });
  const contaAntes = p1.divisoes[0].conta;
  const r = chegada(estado([p1, novo], [lfChegada(real["lf_" + LF])]), [ID1 + "~3"]);
  const d = r.s.dp.pix.find((x) => x.id === ID1 + "~3");
  console.log("Complemento →", JSON.stringify(r.direcionados), JSON.stringify(r.fila));
  conf("complemento direcionado", d.status === "direcionado", r.fila);
  conf("complemento herda a conta do Pix anterior", d.divisoes[0].conta === contaAntes && r.direcionados[0].herdada === true, d.divisoes);
  // anterior em DUAS contas = não herda (vale a mais negativa)
  const p1b = clone(p1); p1b.divisoes = [Object.assign({}, p1.divisoes[0], { valor: 46.4 }), Object.assign({}, p1.divisoes[0], { valor: 46.4, conta: "Outra conta 59" })];
  const rb = chegada(estado([p1b, clone(novo)], [lfChegada(real["lf_" + LF])]), [ID1 + "~3"]);
  conf("complemento com destino ambíguo não herda", !(rb.direcionados[0] || {}).herdada, rb.direcionados);
}

// ---------- 3) Sem conta elegível (sem saldo): fica na fila para uma pessoa
{
  const r = chegada(estado([naFila(real["dp_" + ID1])], [lfChegada(real["lf_" + LF])], { saldosContas: null }), [ID1]);
  conf("sem conta elegível: fica na fila com motivo", r.s.dp.pix[0].status === "fila" && r.fila.length === 1 && /conta/i.test(r.fila[0].motivo), r.fila);
}

// ---------- 4) Limite e exceções do atendimento interno
{
  const alto = Object.assign(naFila(real["dp_" + ID1]), { valor: 1600, partes: [{ forma: "pix", valor: 1600 }] });
  const r = chegada(estado([alto], [lfChegada(real["lf_" + LF])]), [ID1]);
  conf("Pix de R$ 1.600,00: autorização humana", r.s.dp.pix[0].status === "fila" && /autoriza/i.test((r.fila[0] || {}).motivo), r.fila);
  const lfG = lfChegada(real["lf_" + LF]); lfG.linhas[0] = Object.assign({}, lfG.linhas[0], { forma: "credito", partes: [{ valor: 738, descricao: "CRÉDITO - GETNET", ok: true }] });
  const rg = chegada(estado([naFila(real["dp_" + ID1])], [lfG]), [ID1]);
  conf("cartão na Getnet: fica na fila", rg.s.dp.pix[0].status === "fila" && /getnet/i.test((rg.fila[0] || {}).motivo), rg.fila);
  const lfD = lfChegada(real["lf_" + LF]); lfD.linhas.push({ forma: "link", valor: 100, isento: false, partes: [{ valor: 100, descricao: "LINK - ITAU - AXIS - 67", ok: true }] });
  const rd = chegada(estado([naFila(real["dp_" + ID1])], [lfD]), [ID1]);
  conf("links de dois CNPJs: fica na fila", rd.s.dp.pix[0].status === "fila" && /CNPJs diferentes/.test((rd.fila[0] || {}).motivo), rd.fila);
  const lfM = lfChegada(real["lf_" + LF]); lfM.linhas[0] = Object.assign({}, lfM.linhas[0], { forma: "debito", partes: [{ valor: 738, descricao: "DÉBITO - SICREDI - SERENITY - 59", ok: true }] });
  const rm = chegada(estado([naFila(real["dp_" + ID1])], [lfM]), [ID1]);
  conf("maquininha do CNPJ 59 (sem link): Pix no CNPJ 59", rm.s.dp.pix[0].status === "direcionado" && /^maquininha-cnpj-59$/.test((rm.direcionados[0] || {}).regra), rm.direcionados.concat(rm.fila));
  const lfS = lfChegada(real["lf_" + LF]); lfS.linhas[0] = Object.assign({}, lfS.linhas[0], { forma: "dinheiro", partes: [{ valor: 738, descricao: "DINHEIRO", ok: true }] });
  const rs = chegada(estado([naFila(real["dp_" + ID1])], [lfS]), [ID1]);
  conf("acerto sem link nem maquininha: fica na fila (fora da 1ª etapa)", rs.s.dp.pix[0].status === "fila" && /fora da 1/.test((rs.fila[0] || {}).motivo), rs.fila);
}

// ---------- 5) Isenção só de BRINDE: pagamento comum ou dívida de R$ 5,00 não é isentado
{
  const comum = Object.assign(naFila(real["dp_" + ID2]), { partes: [{ forma: "pix", valor: 5 }], valor: 5 });
  const s = estado([comum], [lfChegada(real["lf_" + LF])]), s2 = red(s, { type: "DP", op: "isenta_brinde_auto", id: ID2, por: "Automático" });
  conf("pagamento comum de R$ 5,00 não é isentado", !(s2.dp.pix[0].isencoes || []).length && s2.dp.pix[0].status === "fila");
  const div = Object.assign(naFila(real["dp_" + ID2]), { origem: "divida", partes: [{ forma: "pix", valor: 5, brinde: true }], valor: 5 });
  const s3 = red(estado([div], []), { type: "DP", op: "isenta_brinde_auto", id: ID2, por: "Automático" });
  conf("dívida não é isentada", !(s3.dp.pix[0].isencoes || []).length);
  const grande = Object.assign(naFila(real["dp_" + ID2]), { partes: [{ forma: "pix", valor: 12, brinde: true }], valor: 12 });
  const s4 = red(estado([grande], [lfChegada(real["lf_" + LF])]), { type: "DP", op: "isenta_brinde_auto", id: ID2, por: "Automático" });
  conf("brinde de R$ 12,00 (acima de R$ 10,00) não é isentado", !(s4.dp.pix[0].isencoes || []).length && s4.dp.pix[0].status === "fila");
}

// ---------- 6) Representante: acerto com link no CNPJ 59, Pix na fila
{
  const kit = "UTESTE-CHEGADA", lfR = { id: "LFR_P" + kit, linhas: [{ pid: "pl1", forma: "link", valor: 500, isento: false, partes: [{ valor: 500, descricao: "CNPJ 59 · Serenity · Sicredi Serenity", ok: true }] }, { pid: "pp1", forma: "pix", valor: 120, isento: false, partes: [{ valor: 120, descricao: "", ok: false }] }] };
  const pr = { id: "rpp1", pid: "pp1", origem: "rep", status: "fila", kitId: kit, numeroAcerto: 999, repOrigem: "Representante Teste", revendedora: "Revendedora Teste", quem: "Representante Teste", valor: 120, partes: [{ forma: "pix", valor: 120 }], divisoes: [], recebidoEm: agora, pagos: [] };
  const r = chegada(estado([pr], [lfR]), ["rpp1"]);
  const d = r.s.dp.pix[0];
  console.log("Representante →", JSON.stringify(r.direcionados), JSON.stringify(r.fila));
  conf("representante: Pix no CNPJ do link", d.status === "direcionado" && d.divisoes[0].destinoId === (dest59 || {}).id, r.fila);
  conf("representante: só pedido e acerto mudaram", r.dif.outros.length === 0, r.dif.outros);
  const exclusivo = Object.assign(clone(pr), { id: "rpp2" }), lfX = { id: "LFR_P" + kit, linhas: [lfR.linhas[1]] };
  const rx = chegada(estado([exclusivo], [lfX], { dp: Object.assign({ pix: [exclusivo], regras: [], contasRep: {}, contasRepExtra: { "Representante Teste": { temp: { destinoId: (dest59 || {}).id, conta: "x" } } } }, {}) }), ["rpp2"]);
  conf("representante sem link: Pix exclusivo NÃO roda nesta etapa", rx.s.dp.pix[0].status === "fila", rx.direcionados);
  // caso Joyce/Jessica (acerto 000495, 07/12/2026): o link só vem no contexto do pedido (pagos), não no lançamento
  const joyce = Object.assign(clone(pr), { id: "rpp3", pagos: [{ forma: "link", valor: 176, cnpj: "", obs: "LINK - SICREDI - SERENITY - 59" }] });
  const rj = chegada(estado([joyce], [lfX]), ["rpp3"]), dj = rj.s.dp.pix[0];
  conf("representante: link só no pedido (pagos) direciona ao CNPJ 59", dj.status === "direcionado" && dj.divisoes[0].destinoId === (dest59 || {}).id, rj.fila);
  conf("representante: direcionar não confirma recebimento", !(dj.recebimentos || []).length, dj.recebimentos);
  const semCnpj = Object.assign(clone(pr), { id: "rpp4", pagos: [{ forma: "link", valor: 176, cnpj: "", obs: "LINK" }] });
  const rs = chegada(estado([semCnpj], [lfX]), ["rpp4"]);
  conf("representante: link sem CNPJ no pedido fica na fila", rs.s.dp.pix[0].status === "fila", rs.direcionados);
}

// ---------- 7) Servidor, em modo seco, com o banco real: o brinde da Milena (ainda na fila) seria isentado; nada é gravado
{
  process.env.SIMULACAO_ACERTOS = "0";
  const { regrasNaChegada } = await jiti.import("@/server/robo-noturno");
  const r = await regrasNaChegada({ internos: ["I1796131379074RA1796131379074"] }, { seco: true });
  console.log("Servidor (seco) →", JSON.stringify({ rodou: r.rodou, motivo: r.motivo, isencoes: r.isencoes, itens: r.itens, fila: r.fila }).slice(0, 600));
  const st = real["dp_" + ID2].status;
  if (st === "fila") conf("servidor (seco): brinde da Milena isentado em memória", r.rodou && (r.isencoes || []).length === 1 && r.chaves["dp_" + ID2] && r.chaves["dp_" + ID2].status === "direcionado", r);
  else conf("servidor (seco): brinde da Milena já saiu da fila, nada a fazer", !r.rodou || !(r.isencoes || []).length);
}

const total = ok + falhas;
if (falhas) { console.log("REGRAS NA CHEGADA FALHOU " + falhas + "/" + total); process.exit(1); }
console.log("REGRAS NA CHEGADA OK " + ok + "/" + total);
process.exit(0);
