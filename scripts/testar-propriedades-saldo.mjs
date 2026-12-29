// PROPRIEDADES DO SALDO DE FORNECEDORES: MOTOR × REFERÊNCIA (agente E · Qualidade, 20/12/2026).
// Gera sequências sintéticas de eventos com semente fixa, aplica cada evento no MOTOR real (pf.js, posicao-estado.js, trava-saldo-fornecedor.js)
// e no modelo de referência (scripts/lib/referencia-saldo.mjs), e compara depois de CADA evento. Cada falha é reduzida até a menor sequência.
// Nada toca o banco: o módulo pag é uma réplica em memória e o cliente de banco é falso. Dados 100% sintéticos. A data é congelada em 20/12/2026.
// Rodar: node --import ./scripts/lib/alias-src.mjs scripts/testar-propriedades-saldo.mjs [semente] [sequências]
//   padrão: semente 20261220, 1000 sequências. Relatório completo: só com a variável SALDO_SAIDA=<pasta fora do Git>. Saída 1 só com classe NOVA (fora de scripts/lib/saldo-divergencias-conhecidas.json); --estrito reprova qualquer diferença; --gravar-base regrava a base.
delete process.env.SIMULACAO_ACERTOS;
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as REF from "./lib/referencia-saldo.mjs";

export const HOJE = "2026-12-20";
export const SAIDA = process.env.SALDO_SAIDA || "";   // pasta para gravar o relatório completo (opcional; fora do Git). Sem ela, nada é gravado em disco.
export const BASE_CONHECIDA = new URL("./lib/saldo-divergencias-conhecidas.json", import.meta.url);   // classes de diferença já conhecidas entre a especificação de referência e as regras vigentes (decisão pendente da direção)
export const lerBase = () => { try { return JSON.parse(fs.readFileSync(BASE_CONHECIDA, "utf8")); } catch (e) { return { classes: [], puras: [], ordem: [], casos: [] }; } };
export function congelarData() {
  if (globalThis.__dataCongelada) return; const Real = Date, FIXO = new Real(2026, 11, 20, 12, 0, 0).getTime();
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(FIXO); } static now() { return FIXO; } };
  globalThis.__dataCongelada = true;
}
export async function carregarMotor() {
  congelarData();
  const pf = await import("@/apps/montagem/domain/pf"), pe = await import("@/apps/montagem/domain/posicao-estado"), po = await import("@/apps/montagem/domain/posicao-fornecedor");
  const ed = await import("@/apps/montagem/domain/etapas-direcionar"), ng = await import("@/apps/montagem/domain/pf-negociacao"), tr = await import("@/server/trava-saldo-fornecedor");
  return Object.assign({}, pf, pe, po, ed, ng, tr);
}
export const C = (x) => Math.round((Number(x) || 0) * 100);   // número do motor (reais) → centavos, só para LER
export const R = (c) => c / 100;                              // centavos → reais, para ENTREGAR ao motor
export const JANELAS = ["2026-11-30", "2026-12-10", "2026-12-20", "2026-12-31", "2027-01-10"];
const NO_HORIZONTE = (lim) => lim <= "2026-12-31";   // hoje 20/12: fim do mês ou hoje + 10 dias, o que for mais distante

// ───────────────────────── adaptador do MOTOR ─────────────────────────
export class Mundo {
  constructor(M, cen) {
    this.M = M; const pf = M.pfVazio(); pf.mqFornId = 0;
    cen.fornecedores.forEach((f) => pf.fornecedores.push({ id: f.id, nome: f.nome, tipo: "fornecedor", cat: "Outros", ciclo: { periodicidade: "d10", cortes: [10, 20, 31], prazoDias: 0 } }));
    this.cp = { destinos: cen.fornecedores.map((f) => ({ id: "d" + f.id, nome: f.nome, tipo: "FORNECEDOR", ativo: true, fornId: f.id })) };
    this.ped = {}; this.dp = {}; this.ops = {}; this.ausente = {}; this.fila = Promise.resolve();
    cen.obrigacoes.forEach((o, i) => { pf.pedidos.push(this.pedidoDe(i + 1, o)); this.ped[o.obr] = i + 1; });
    pf.seq.P = cen.obrigacoes.length + 1;
    this.pf = M.pfReduz({ pf }, { op: "mut", fn: () => "início" }).patch.pf;
  }
  pedidoDe(id, o) { const lim = o.obr.split("|")[1], v = R(o.valor); return { id, fornId: o.fornecedor, numero: "SINT-" + id, data: "2026-11-01", total: v, nfTipo: "sem", comNF: 0, semNF: v, cnpj: "Sem NF", nfNum: "", parcelas: [{ forma: "pix_revendedora", venc: lim, valor: v, conta: "—", status: "Pendente" }] }; }
  clonar() { const m = Object.create(Mundo.prototype); m.M = this.M; m.cp = this.cp; m.fila = Promise.resolve(); ["pf", "ped", "dp", "ops", "ausente"].forEach((k) => { m[k] = JSON.parse(JSON.stringify(this[k])); }); return m; }
  est() { return { pf: this.pf, cp: this.cp, dp: Object.values(this.dp), lancFin: [], meios: [], contas: [] }; }
  reduz(a) { const r = this.M.pfReduz({ pf: this.pf }, a); if (r.patch && r.patch.pf) { this.pf = r.patch.pf; return { ok: true, msg: r.msg }; } return { ok: false, motivo: r.msg || "recusado pelo motor" }; }
  // gravação do módulo pag: réplica em memória, UMA por vez (a fila faz o papel do "select ... for update" de estado-modulo.js)
  gravar(chegou, direcao) {
    const exec = this.fila.then(async () => {
      const c = { query: async (sql) => {
        if (/estado_modulo where modulo = any/.test(sql)) return { rows: [["pf", this.pf], ["cp", this.cp], ["sc", {}], ["lp", {}], ["ff", this.ff || { prest: [], contasBanc: [], dividas: [], repasses: [], pix: [] }]].filter((x) => this.ausente[x[0]] !== "linha").map(([m, v]) => ({ modulo: m, conteudo: this.ausente[m] === "nulo" ? null : this.ausente[m] === "vazio" ? {} : v })) };
        if (/jsonb_each/.test(sql)) return { rows: Object.keys(this.dp).filter((k) => this.dp[k]).map((k) => ({ k, v: this.dp[k] })) };
        return { rows: [] }; } };
      const guardado = {}; Object.keys(chegou).forEach((k) => { if (this.dp[k]) guardado[k] = this.dp[k]; });
      const novo = Object.assign({}, guardado, chegou);
      const fora = await this.M.travarSaldoFornecedor(c, guardado, novo, Object.keys(chegou), { direcao });
      Object.keys(chegou).forEach((k) => { this.dp[k] = novo[k]; });
      return fora; });
    this.fila = exec.catch(() => {}); return exec;
  }
  lancDe(op) { const o = this.ops[op]; if (!o) return null; return o.manual ? this.pf.lancamentos.find((l) => l.id === o.lancId) || null : this.pf.lancamentos.find((l) => l.origemPix === op + "#0") || null; }
  vincular(op) {
    const p = this.dp["dp_" + op], d = p && p.divisoes[0]; if (!p || p.status !== "direcionado" || !d) return { ok: false, motivo: "sem pedido direcionado" };
    return this.reduz({ op: "pix_dir", mq: [], itens: [{ origemPix: op + "#0", fornId: this.ops[op].fid, chave: d.janela || "", valor: d.valor, data: p.dataPix || HOJE, revendedora: p.revendedora, conta: d.conta || "", por: "operador" }] });
  }
  async aplicar(ev) {
    const o = ev.op != null ? this.ops[ev.op] : null;
    switch (ev.tipo) {
      case "obrigacao": { if (this.ped[ev.obr]) return { ok: false, motivo: "obrigação já existe" }; const id = Math.max(0, ...this.pf.pedidos.map((p) => Number(p.id) || 0)) + 1; const novo = this.pedidoDe(id, ev); this.ped[ev.obr] = id; return this.reduz({ op: "mut", fn: (pf) => { pf.pedidos.push(novo); return "obrigação nova"; } }); }
      case "corrigir_valor": return this.reduz({ op: "parcela_set", pedId: this.ped[ev.obr], idx: 0, patch: { valor: R(ev.valor) } });
      case "reservar": {
        if (o && ev.reenvio) { if (o.manual) return { ok: true, repetido: true }; }   // a MESMA gravação de novo: estado igual (o servidor grava estado, não ação)
        else if (o && !(this.dp["dp_" + ev.op] && this.dp["dp_" + ev.op].status === "fila")) return { ok: false, motivo: "operação já existe" };
        if (ev.manual) {   // pagamento lançado direto em Negociações (sem Direcionar). A janela é sempre escolhida.
          const antes = {}; this.pf.lancamentos.forEach((l) => { antes[l.id] = 1; });
          const r = this.reduz(Object.assign({ op: "lanc_add", valor: R(ev.valor), data: ev.dataPix || HOJE, revendedora: ev.revendedora || "Rev " + ev.op, chave: ev.obr, conta: ev.conta || "", por: "financeiro" }, ev.semComprovante ? {} : { arqNome: "comprovante.pdf", arqKey: "an_sint" + String(ev.op).replace(/\W/g, "").padStart(6, "0") }));
          if (!r.ok) return r; const l = this.pf.lancamentos.find((x) => !antes[x.id] && !x.auto); this.ops[ev.op] = { fid: ev.fornecedor, manual: true, lancId: l ? l.id : -1 }; return r;
        }
        const k = "dp_" + ev.op, ped = { id: String(ev.op), status: "direcionado", revendedora: ev.revendedora || "Rev " + ev.op, dataPix: ev.dataPix || HOJE, confirmadoPor: "operador",
          divisoes: [Object.assign({ destinoId: "d" + ev.fornecedor, valor: R(ev.valor), via: "pix", conta: ev.conta || "", janela: ev.obr || "" }, ev.autorizado ? { acimaDoSaldo: { por: "direção" } } : null)] };
        const fora = await this.gravar({ [k]: ped }, true);
        if (fora.length) return { ok: false, motivo: "acima", disponivel: C(fora[0].disponivel), texto: fora[0].motivo };
        this.ops[ev.op] = this.ops[ev.op] || { fid: ev.fornecedor, manual: false };
        if (ev.lancado !== false) this.vincular(ev.op);
        return { ok: true };
      }
      case "lancar": { if (!o || o.manual) return { ok: false, motivo: "operação não existe" }; if (this.lancDe(ev.op)) return { ok: true, repetido: true }; return this.vincular(ev.op); }
      case "conferencia": { const l = this.lancDe(ev.op); if (!l) return { ok: false, motivo: o ? "sem lançamento" : "operação não existe" }; if (l.retirado || l.conferido || !l.aguardaComp) return { ok: false, motivo: "etapa" };
        return this.reduz({ op: "lanc_comp", id: l.id, arqNome: "comprovante.pdf", arqKey: "an_sint" + String(ev.op).replace(/\W/g, "").padStart(6, "0") }); }
      case "confirmar": { const l = this.lancDe(ev.op); if (!l) return { ok: false, motivo: o ? "sem lançamento" : "operação não existe" }; if (l.retirado) return { ok: false, motivo: "etapa" }; return this.reduz({ op: "lanc_conferido", id: l.id, conferido: true, por: "financeiro" }); }
      case "desconfirmar": { const l = this.lancDe(ev.op); if (!l || l.retirado) return { ok: false, motivo: "etapa" }; return this.reduz({ op: "lanc_conferido", id: l.id, conferido: false, por: "financeiro" }); }
      case "cancelar": case "reabrir": case "estornar": {
        if (!o) return { ok: false, motivo: "operação não existe" };
        if (o.manual) { if (ev.tipo !== "estornar") return { ok: false, motivo: "etapa" }; const l = this.lancDe(ev.op); if (!l) return { ok: false, motivo: "etapa" }; return this.reduz({ op: "lanc_del", id: l.id, por: "financeiro" }); }
        const k = "dp_" + ev.op, p = this.dp[k]; if (!p || p.status !== "direcionado") return { ok: false, motivo: "etapa" };
        await this.gravar({ [k]: Object.assign({}, p, { status: ev.tipo === "reabrir" ? "fila" : "cancelado" }) }, true);
        this.reduz({ op: "pix_dir_desfaz", id: String(ev.op), por: "operador" });   // sem lançamento ligado o motor não tem o que desfazer: tudo bem
        return { ok: true };
      }
      case "editar_valor": {
        if (!o) return { ok: false, motivo: "operação não existe" }; const l = this.lancDe(ev.op);
        if (!o.manual && !ev.soLancamento) { const k = "dp_" + ev.op, p = this.dp[k]; if (!p || p.status !== "direcionado") return { ok: false, motivo: "etapa" };
          const fora = await this.gravar({ [k]: Object.assign({}, p, { divisoes: [Object.assign({}, p.divisoes[0], { valor: R(ev.valor) }, ev.autorizado ? { acimaDoSaldo: { por: "direção" } } : null)] }) }, true);
          if (fora.length) return { ok: false, motivo: "acima", disponivel: C(fora[0].disponivel) }; }
        if (l) { if (l.retirado) return { ok: false, motivo: "etapa" }; return this.reduz({ op: "lanc_set", id: l.id, patch: { valor: R(ev.valor) }, por: "financeiro" }); }
        return o.manual ? { ok: false, motivo: "etapa" } : { ok: true };
      }
      case "trocar_conta": { const l = this.lancDe(ev.op); if (!l) return { ok: false, motivo: "operação não existe" }; return this.reduz({ op: "lanc_set", id: l.id, patch: { conta: ev.conta }, por: "financeiro" }); }
      case "trocar_destino": { const l = this.lancDe(ev.op); if (!l) return { ok: false, motivo: "operação não existe" }; return this.reduz({ op: "lanc_destino", id: l.id, destino: "Outro destino sintético", por: "direção" }); }
      case "recarga": { this.pf = JSON.parse(JSON.stringify(this.pf)); this.dp = JSON.parse(JSON.stringify(this.dp)); return { ok: true }; }
      default: return { ok: false, motivo: "evento sem tradução no motor: " + ev.tipo };
    }
  }
  /** LEITURA da posição pelo motor, em centavos */
  leitura() {
    const M = this.M, est = this.est(), linhas = [], porObr = {}, porForn = {};
    this.pf.fornecedores.forEach((f) => M.janelasDoForn(this.pf, f.id).forEach((j) => linhas.push({ id: "fp" + f.id + "-" + j.limite })));
    const pos = M.posicoesPorChave(est, linhas);
    this.pf.fornecedores.forEach((f) => {
      const d = M.disponivelDoDestino(est, "d" + f.id), F = porForn[f.id] = { divida: 0, negociado: 0, confirmados: 0, reservaJanelas: 0, credito: 0, saldoDevedor: 0, disponivelJanelas: 0, reservadoAlem: 0, semVinculo: C(M.reservaSemVinculo(est, "d" + f.id)), disponivelDestino: C(d.disponivel), saldoDestino: C(d.saldo), semPosicao: !!d.semPosicao }; Object.defineProperty(F, "dispCom", { enumerable: false, value: (jan) => C(M.disponivelDoDestino(est, "d" + f.id, [jan]).disponivel) });   // disponível quando a gravação escolhe uma data (Adiantar próximo mês): a data futura entra na conta
      Object.keys(pos).filter((k) => k.split("|")[0] === String(f.id)).forEach((k) => { const p = pos[k], bruto = C(p.saldoDevedor), res = C(p.direcionados) + C(p.conferencia);
        const x = porObr[k] = { negociado: C(p.negociado), divida: C(p.divida), confirmados: C(p.confirmados), direcionados: C(p.direcionados), conferencia: C(p.conferencia), saldoBruto: bruto, saldoDevedor: Math.max(0, bruto), credito: C(p.credito), reserva: res, disponivel: C(p.disponivel), reservadoAlem: p.reservadoAlem != null ? C(p.reservadoAlem) : Math.max(0, res - Math.max(0, bruto)) };
        F.divida += x.divida; F.negociado += x.negociado; F.confirmados += x.confirmados; F.reservaJanelas += res; F.credito += x.credito; F.saldoDevedor += x.saldoDevedor; F.disponivelJanelas += x.disponivel; F.reservadoAlem += x.reservadoAlem; });
      F.reserva = F.reservaJanelas + F.semVinculo;
      // dinheiro vivo dos lançamentos do próprio motor (não automáticos, não retirados): para a conservação
      F.lancVivos = this.pf.lancamentos.filter((l) => l.fornId === f.id && !l.auto && !l.retirado).reduce((t, l) => t + C(l.valor), 0);
    });
    return { porObr, porForn };
  }
}

// ───────────────────────── gerador com semente ─────────────────────────
export function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const VALORES = [1, 5, 100, 995, 1005, 33333, 42300, 57700, 70000, 100000, 123456, 170000, 300000, 999999];   // centavos: inclui R$ 0,01 e finais em 5
const PERFIS = ["basico", "basico", "excedente", "excedente", "adverso"];
export function gerarSequencia(rnd, indice) {
  const int = (n) => Math.floor(rnd() * n), de = (l) => l[int(l.length)], chance = (p) => rnd() < p;
  const perfil = PERFIS[indice % PERFIS.length];
  const cen = { fornecedores: [{ id: 10, nome: "Fornecedor Sintetico Alfa" }, { id: 11, nome: "Fornecedor Sintetico Beta" }], obrigacoes: [] };
  cen.fornecedores.forEach((f) => { const js = JANELAS.filter(() => chance(0.55)); if (!js.length) js.push(de(JANELAS.slice(1, 4))); js.forEach((lim) => cen.obrigacoes.push({ obr: f.id + "|" + lim, fornecedor: f.id, data: lim, valor: de(VALORES.slice(2)), noHorizonte: NO_HORIZONTE(lim) })); });
  // o gerador acompanha o modelo de referência para propor eventos que fazem sentido no ponto em que estão
  const est = REF.novoEstado(); let n = 0; const id = () => "e" + (++n);
  cen.obrigacoes.forEach((o) => REF.aplicar(est, Object.assign({ tipo: "obrigacao" }, o)));
  const eventos = [], tam = 5 + int(10), manuais = {}; let nOp = 0; const NOMES = ["Ana", "Bia", "Carla", "Dora"];
  const por = (ev) => { ev.id = id(); eventos.push(ev); REF.aplicar(est, ev); };
  for (let i = 0; i < tam; i++) {
    const ops = Object.values(est.ops), vivas = ops.filter((o) => o.etapa === "direcionado" || o.etapa === "conferencia"), conf = ops.filter((o) => o.etapa === "confirmado");
    const vivL = vivas.filter((o) => o.lancado), dirL = vivL.filter((o) => o.etapa === "direcionado" && !o.pago);
    const f = de(cen.fornecedores).id, obrs = cen.obrigacoes.filter((o) => o.fornecedor === f), lim = REF.limiteSemAutorizacao(est, f, "", null);
    const dado = rnd();
    const reservar = (extra) => { const base = chance(0.25) && ops.length ? de(ops).valor : lim > 0 && chance(0.6) ? de([lim, Math.max(1, Math.floor(lim / 2)), Math.max(1, Math.floor(lim / 3)), 1, Math.min(lim, 70000)]) : de(VALORES);
      const ev = Object.assign({ tipo: "reservar", op: "P" + (++nOp), fornecedor: f, valor: Math.max(1, base), lancado: !chance(0.2), revendedora: de(NOMES) + " Sintetica " + nOp }, extra || {}); if (ev.manual) manuais[ev.op] = 1; por(ev); };
    const naoManual = (l) => l.filter((x) => !manuais[x.id]);
    if (perfil === "basico") {
      if (dado < 0.34 || !ops.length) reservar(lim > 0 && chance(0.85) ? null : { valor: lim + de([1, 100, 57700]) });   // às vezes pede acima do disponível, sem autorização
      else if (dado < 0.44 && vivas.some((o) => !o.lancado)) por({ tipo: "lancar", op: de(vivas.filter((o) => !o.lancado)).id });
      else if (dado < 0.58 && dirL.length) por({ tipo: "conferencia", op: de(dirL).id });
      else if (dado < 0.74 && vivL.length) por({ tipo: "confirmar", op: de(vivL).id });
      else if (dado < 0.82 && vivas.some((o) => !o.pago)) por({ tipo: "cancelar", op: de(vivas.filter((o) => !o.pago)).id });
      else if (dado < 0.88 && vivas.length) { const o = de(vivas); por({ tipo: "editar_valor", op: o.id, valor: Math.max(1, o.valor - de([1, 100, Math.floor(o.valor / 2)])) }); }
      else if (dado < 0.93 && conf.length) por({ tipo: "desconfirmar", op: de(conf).id });
      else por({ tipo: "recarga" });
    } else if (perfil === "excedente") {
      if (dado < 0.4 || !ops.length) { const alvo = chance(0.5) ? de(obrs) : null, aut = chance(0.5);
        const l2 = REF.limiteSemAutorizacao(est, f, "", alvo ? alvo.obr : null), acima = chance(0.5), v = acima ? (alvo && !aut ? lim : l2) + de([1, 100, 57700, 100000]) : Math.max(1, de([l2, Math.floor(l2 / 2), 1])); /* destino explícito sem autorização: ou cabe no destino, ou passa do disponível total */
        reservar({ valor: Math.max(1, v), obr: alvo ? alvo.obr : undefined, autorizado: acima ? aut : false }); }
      else if (dado < 0.5 && dirL.length) por({ tipo: "conferencia", op: de(dirL).id });
      else if (dado < 0.72 && vivL.length) por({ tipo: "confirmar", op: de(vivL).id });
      else if (dado < 0.8 && obrs.length) { const o = de(obrs), atual = est.obr[o.obr].original; por({ tipo: "corrigir_valor", obr: o.obr, valor: Math.max(1, atual + de([-100, 100, -Math.floor(atual / 2), 57700, -1, 1])) }); }
      else if (dado < 0.86 && vivas.some((o) => !o.pago)) por({ tipo: "cancelar", op: de(vivas.filter((o) => !o.pago)).id });
      else if (dado < 0.92) { const ult = obrs.concat(Object.values(est.obr).filter((x) => x.fornecedor === f).map((x) => ({ obr: x.id }))).map((x) => x.obr.split("|")[1]).sort().pop() || "", livres = JANELAS.filter((l) => !est.obr[f + "|" + l] && l > ult); /* só obrigação MAIS NOVA que as existentes */ if (livres.length) { const l = de(livres); por({ tipo: "obrigacao", obr: f + "|" + l, fornecedor: f, data: l, valor: de(VALORES.slice(2)), noHorizonte: NO_HORIZONTE(l) }); } else por({ tipo: "recarga" }); }
      else por({ tipo: "recarga" });
    } else {   // adverso
      if (dado < 0.3 || !ops.length) { if (chance(0.3) && obrs.length) reservar(Object.assign({ manual: true, lancado: true, obr: de(obrs).obr, autorizado: true, etapa: "conferencia", pago: true }, chance(0.5) ? { revendedora: "Rev Igual" } : null, chance(0.15) ? { semComprovante: true, dataPix: "2026-10-15" } : null)); else reservar(chance(0.3) ? { revendedora: "Rev Igual" } : null); }
      else if (dado < 0.38 && dirL.length) por({ tipo: "conferencia", op: de(dirL).id });
      else if (dado < 0.52 && vivL.length) por({ tipo: "confirmar", op: de(vivL).id });
      else if (dado < 0.6 && naoManual(conf).length) por({ tipo: "reabrir", op: de(naoManual(conf)).id });
      else if (dado < 0.66 && ops.some((o) => o.etapa === "aberto")) { const o = de(ops.filter((x) => x.etapa === "aberto")); por({ tipo: "reservar", op: o.id, fornecedor: o.fornecedor, valor: o.valor, autorizado: true }); }
      else if (dado < 0.74 && (vivas.length || conf.length)) por({ tipo: "estornar", op: de(vivas.concat(conf)).id });
      else if (dado < 0.8 && naoManual(vivas).length) por({ tipo: "cancelar", op: de(naoManual(vivas)).id });   // inclui cancelar o que já foi pago
      else if (dado < 0.86 && vivL.length) por({ tipo: "trocar_conta", op: de(vivL).id, conta: "Conta Sintetica " + int(3) });
      else if (dado < 0.9 && (vivL.length || conf.length)) por({ tipo: "trocar_destino", op: de(vivL.concat(conf)).id });
      else if (dado < 0.95 && vivas.length) { const o = de(vivas); por({ tipo: "editar_valor", op: o.id, valor: o.valor + de([1, 100, 57700]), autorizado: chance(0.5) }); }
      else por({ tipo: "recarga" });
    }
    if (chance(0.08) && eventos.length) eventos.push(Object.assign({}, eventos[eventos.length - 1], { reenvio: true }));   // a MESMA gravação de novo (mesmo id)
  }
  return { perfil, cenario: cen, eventos };
}

// ───────────────────────── execução e comparação ─────────────────────────
const PROPRIEDADES = ["ordem: reservas em fornecedores diferentes comutam", "ordem: confirmações comutam", "ordem: reservas do mesmo fornecedor comutam nos totais", "motor não aceita acima do disponível que ele mesmo informa", "evento só de reserva não muda saldo, confirmados nem crédito de obrigação", "crédito nunca menor que o pago a mais confirmado", "faixas por obrigação (saldo e disponível dentro da dívida líquida)", "aceite do evento (motor × referência)", "saldo devedor por obrigação", "disponível por obrigação", "disponível do destino", "reserva do fornecedor", "confirmados do fornecedor (reserva nunca vira abatimento)",
  "crédito do fornecedor (sem duplicar)", "dívida total do fornecedor (rateio não cria nem some valor)", "valor contratado não muda", "conservação: colunas = dinheiro vivo", "nenhum valor negativo", "reservado além sempre mostrado",
  "estabilidade entre fornecedores", "mesma posição após recarga", "idempotência (reenvio)", "reversão (evento + inverso)", "invariantes do modelo de referência"];
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const INVERSO = { confirmar: (ev) => ({ tipo: "desconfirmar", op: ev.op }), editar_valor: (ev, antes) => ({ tipo: "editar_valor", op: ev.op, valor: antes.ops[ev.op].valor, autorizado: true }), corrigir_valor: (ev, antes) => ({ tipo: "corrigir_valor", obr: ev.obr, valor: antes.obr[ev.obr].original }) };

/** roda uma sequência; devolve a primeira parada com falhas [{classe, passo, evento, detalhe}] (vazio = tudo certo) */
export async function rodar(M, seq, opc) {
  const o = opc || {}, mundo = new Mundo(M, seq.cenario), ref = REF.novoEstado(), falhas = [], vistas = {};
  // falha LEVE = só de leitura por obrigação (não separa os dois estados): fica registrada uma vez e a sequência continua. As demais param a sequência.
  const LEVE = /^(evento só de reserva|valor contratado mudou|saldo devedor da obrigação|saldo devedor por obrigação|disponível por obrigação|disponível da obrigação|valor negativo no motor)/;
  const grave = () => falhas.some((f) => !LEVE.test(f.classe));
  const falha = (classe, passo, ev, detalhe) => { if (LEVE.test(classe)) { if (vistas[classe]) return; vistas[classe] = 1; }
    falhas.push({ classe: classe + " · após " + (ev ? ev.tipo + (ev.reenvio ? " (reenvio)" : "") + (ev.manual ? " manual" : "") : "início"), passo, evento: ev || null, detalhe }); };
  seq.cenario.obrigacoes.forEach((ob) => REF.aplicar(ref, Object.assign({ tipo: "obrigacao" }, ob)));
  // COMPARAÇÃO EXATA × POR FAIXA. A especificação não diz em qual obrigação cai um pagamento sem destino quando há várias operações vivas.
  // Por isso crédito, reservado além, disponível e saldo POR OBRIGAÇÃO só são comparados com a referência enquanto a repartição é inequívoca:
  //   perfil básico, até o primeiro evento que pode realocar; nos outros perfis, enquanto o fornecedor tem uma operação só.
  // Confirmados, reserva e dívida do fornecedor, as faixas e as invariantes internas do motor valem SEMPRE.
  const ambiguo = {}, criadas = {};
  const exato = (fid) => !ambiguo[fid] && (seq.perfil === "basico" || (criadas[fid] || 0) <= 1);
  const REALOCA = { cancelar: 1, estornar: 1, reabrir: 1, editar_valor: 1, corrigir_valor: 1, trocar_destino: 1, obrigacao: 1, desconfirmar: 1 };
  const SO_RESERVA = { lancar: 1, conferencia: 1, cancelar: 1, trocar_conta: 1 };   // eventos que só criam, movem ou soltam RESERVA (reservar e editar_valor entram quando a operação não está confirmada)
  const comparar = (passo, ev, antesM) => {
    const lm = mundo.leitura(), pr = REF.posicao(ref);
    REF.invariantes(ref).forEach((t) => falha("referência: " + t, passo, ev, {}));
    seq.cenario.fornecedores.forEach((f) => {
      const Fm = lm.porForn[f.id], Fr = pr.porForn[f.id + "§"]; if (!Fr) return;
      const ops = Object.values(ref.ops).filter((x) => x.fornecedor === f.id), semVinc = ops.some((x) => (x.etapa === "direcionado" || x.etapa === "conferencia") && !mundo.lancDe(x.id));
      const cmp = (nome, m, r, extra) => { if (m !== r) falha(nome, passo, ev, Object.assign({ fornecedor: f.id, esperado: r, motor: m }, extra || {})); };
      cmp("confirmados do fornecedor", Fm.confirmados, Fr.abatido);
      cmp("reserva do fornecedor", Fm.reserva, Fr.reserva);
      cmp("dívida total do fornecedor", Fm.divida, Fr.liquida);
      if (Fm.credito < Math.max(0, Fr.abatido - Fr.liquida)) falha("crédito do fornecedor MENOR que o pago a mais confirmado", passo, ev, { fornecedor: f.id, minimo: Math.max(0, Fr.abatido - Fr.liquida), motor: Fm.credito });
      if (exato(f.id)) { cmp("crédito do fornecedor", Fm.credito, Fr.credito); cmp("disponível do destino", Fm.disponivelDestino, Fr.disponivelHorizonte); if (!semVinc) cmp("reservado além do fornecedor", Fm.reservadoAlem, Fr.reservadoAlem); }
      cmp("conservação: colunas = dinheiro vivo", Fm.confirmados + Fm.reservaJanelas, Fm.lancVivos);
      Object.keys(pr.porObr).filter((k) => k.split("|")[0] === String(f.id)).forEach((k) => { const m = lm.porObr[k], r = pr.porObr[k];
        if (!m) { falha("obrigação sem posição no motor", passo, ev, { obr: k, esperado: r.saldoDevedor }); return; }
        if (exato(f.id)) { cmp("saldo devedor por obrigação", m.saldoDevedor, r.saldoDevedor, { obr: k }); if (!semVinc) cmp("disponível por obrigação", m.disponivel, r.disponivel, { obr: k }); }
        // faixas que não dependem de como o pagamento foi repartido entre as obrigações
        const liq = Math.max(0, r.liquida);
        if (m.saldoDevedor > liq) falha("saldo devedor da obrigação MAIOR que a dívida líquida dela", passo, ev, { obr: k, liquida: liq, motor: m.saldoDevedor });
        if (m.saldoDevedor < Math.max(0, liq - Fr.abatido)) falha("saldo devedor da obrigação caiu além do que foi confirmado no fornecedor", passo, ev, { obr: k, liquida: liq, confirmadoNoFornecedor: Fr.abatido, motor: m.saldoDevedor });
        if (m.disponivel > liq) falha("disponível da obrigação MAIOR que a dívida líquida dela", passo, ev, { obr: k, liquida: liq, motor: m.disponivel });
        if (m.negociado !== r.original) falha("valor contratado mudou (negociado)", passo, ev, { obr: k, esperado: r.original, motor: m.negociado });
        ["saldoBruto", "disponivel", "credito", "reserva", "confirmados", "reservadoAlem"].forEach((c) => { if (m[c] < 0) falha("valor negativo no motor: " + c, passo, ev, { obr: k, motor: m[c] }); }); });
      // reserva nunca vira abatimento: evento que só mexe em reserva não muda saldo devedor, confirmados nem crédito de NENHUMA obrigação
      if (antesM && ev && ev.soReserva && ev.fornecedorDoEvento === f.id) Object.keys(lm.porObr).filter((k) => k.split("|")[0] === String(f.id)).forEach((k) => { const a = antesM.porObr[k], d = lm.porObr[k]; if (!a) return;
        ["saldoBruto", "confirmados", "credito"].forEach((c) => { if (a[c] !== d[c]) falha("evento só de reserva mudou " + c + " de uma obrigação", passo, ev, { obr: k, antes: a[c], depois: d[c] }); }); });
      if (antesM && ev && ev.fornecedorDoEvento != null && ev.fornecedorDoEvento !== f.id) {
        const a = antesM.porForn[f.id]; if (!igual(a, Fm)) falha("evento de um fornecedor mudou a posição de outro", passo, ev, { fornecedor: f.id, antes: a, depois: Fm }); }
    });
    return lm;
  };
  let lm = comparar(0, null, null);
  for (let i = 0; i < seq.eventos.length && !grave(); i++) {
    const ev = seq.eventos[i], antesRef = REF.clonar(ref), antesMundo = o.semExtras ? null : mundo.clonar(), antesLeitura = lm;
    const fDoEv = ev.fornecedor != null ? ev.fornecedor : ev.obr ? Number(ev.obr.split("|")[0]) : ev.op != null && ref.ops[ev.op] ? ref.ops[ev.op].fornecedor : null;
    const opAntes = ev.op != null ? ref.ops[ev.op] : null, opAntesValor = opAntes ? opAntes.valor : 0, exatoAntes = fDoEv != null && exato(fDoEv), confAntes = !!(opAntes && opAntes.etapa === "confirmado");
    const outraAntes = ev.tipo === "confirmar" && opAntes && Object.values(ref.ops).some((x) => x.fornecedor === opAntes.fornecedor && x.id !== opAntes.id && (x.etapa === "direcionado" || x.etapa === "conferencia") && x.seq < opAntes.seq);
    const rr = REF.aplicar(ref, ev), rm = await mundo.aplicar(ev);
    if ((REALOCA[ev.tipo] || outraAntes) && fDoEv != null && (rr.ok || rm.ok)) ambiguo[fDoEv] = true;
    if (ev.tipo === "reservar" && rr.ok && !ev.reenvio && !(opAntes)) criadas[fDoEv] = (criadas[fDoEv] || 0) + 1;
    // o motor contra ele mesmo: aceitou, sem autorização, mais do que o disponível que ele informava um instante antes?
    const opManual = !!(ev.manual || (ev.op != null && mundo.ops[ev.op] && mundo.ops[ev.op].manual));   // lançamento manual (pagamento já feito) não passa pela trava no motor: registrado no relatório, não é contado aqui
    if (!ev.reenvio && !opManual && !ev.autorizado && rm.ok && fDoEv != null && (ev.tipo === "reservar" || (ev.tipo === "editar_valor" && opAntes))) { const Fa = lm.porForn[fDoEv], pede = ev.tipo === "reservar" ? ev.valor : ev.valor - opAntesValor;
      const lim = Fa && ev.obr && Fa.dispCom ? Math.max(Fa.disponivelDestino, Fa.dispCom(ev.obr)) : Fa ? Fa.disponivelDestino : 0; if (Fa && pede > lim) falha("motor aceitou sem autorização acima do disponível que ele mesmo informava" + (Fa.semPosicao ? " (destino sem linha aberta: a trava se desliga)" : ""), i + 1, ev, { fornecedor: fDoEv, disponivelInformadoAntes: Fa.disponivelDestino, pedido: pede, semPosicao: Fa.semPosicao }); }
    const soReserva = !!(SO_RESERVA[ev.tipo] || ((ev.tipo === "reservar" || ev.tipo === "editar_valor") && !confAntes && !(ev.semComprovante)));
    const evx = Object.assign({}, ev, { fornecedorDoEvento: fDoEv, soReserva });
    const limiteDepende = (ev.tipo === "reservar" || ev.tipo === "editar_valor") && (rr.motivo === "acima" || rm.motivo === "acima");   // recusa por limite só se compara com a repartição inequívoca
    if (ev.tipo !== "recarga" && !ev.reenvio && !!rr.ok !== !!rm.ok && (!limiteDepende || exatoAntes)) falha("aceite do evento (referência " + (rr.ok ? "aceita" : "recusa: " + rr.motivo) + "; motor " + (rm.ok ? "aceita" : "recusa: " + String(rm.motivo).slice(0, 40)) + ")", i + 1, ev, { esperado: rr, motor: rm });
    else if (ev.tipo === "reservar" && exatoAntes && !ev.obr && !rr.ok && rr.motivo === "acima" && rm.disponivel != null && rm.disponivel !== rr.disponivel) falha("disponível informado na recusa", i + 1, ev, { esperado: rr.disponivel, motor: rm.disponivel });
    if (grave()) break;
    if (ev.tipo !== "recarga" && !ev.reenvio && !!rr.ok !== !!rm.ok) { falhas.interrompida = true; break; }   // os dois lados decidiram diferente num ponto de interpretação: os estados se separaram, a sequência para sem contar falha
    lm = comparar(i + 1, evx, antesLeitura);
    if (grave() || o.semExtras) continue;
    if (ev.reenvio && !igual(lm, antesLeitura)) falha("idempotência: o reenvio mudou a posição", i + 1, ev, {});
    { const m2 = mundo.clonar(); await m2.aplicar({ tipo: "recarga" }); if (!igual(m2.leitura(), lm)) falha("recarga: posição diferente depois de serializar e ler", i + 1, ev, {}); }
    if (rm.ok && ev.tipo !== "recarga" && !ev.manual) { const m3 = mundo.clonar(); await m3.aplicar(Object.assign({}, ev, { reenvio: true })); if (!igual(m3.leitura(), lm)) falha("idempotência: aplicar de novo a mesma gravação mudou a posição", i + 1, ev, { antes: lm.porForn, depois: m3.leitura().porForn }); }
    if (rm.ok && rr.ok && INVERSO[ev.tipo]) { const m4 = mundo.clonar(), inv = INVERSO[ev.tipo](ev, antesRef), ri = await m4.aplicar(inv);
      if (ri.ok && !igual(m4.leitura(), antesLeitura)) falha("reversão: evento + inverso não volta à posição anterior", i + 1, ev, { inverso: inv, antes: antesLeitura.porForn, depois: m4.leitura().porForn }); }
    void antesMundo;
  }
  return falhas;
}
/** reduz a sequência: tira eventos e obrigações enquanto a MESMA classe de falha continua aparecendo */
export async function reduzir(M, seq, classe) {
  const reproduz = async (s) => { try { return (await rodar(M, s)).some((f) => f.classe === classe); } catch (e) { return false; } };
  let atual = JSON.parse(JSON.stringify(seq)), mudou = true;
  while (mudou) { mudou = false;
    for (let i = atual.eventos.length - 1; i >= 0; i--) { const t = JSON.parse(JSON.stringify(atual)); t.eventos.splice(i, 1); if (await reproduz(t)) { atual = t; mudou = true; } }
    for (let i = atual.cenario.obrigacoes.length - 1; i >= 0; i--) { const t = JSON.parse(JSON.stringify(atual)); t.cenario.obrigacoes.splice(i, 1); if (t.cenario.obrigacoes.length && await reproduz(t)) { atual = t; mudou = true; } }
    for (const ev of atual.eventos) { if (ev.lancado === false) { const t = JSON.parse(JSON.stringify(atual)); delete t.eventos[atual.eventos.indexOf(ev)].lancado; if (await reproduz(t)) { atual = t; mudou = true; break; } } }
  }
  return atual;
}

// ───────────────────────── propriedades diretas (funções puras) ─────────────────────────
export function propriedadesPuras(M, rnd) {
  const int = (n) => Math.floor(rnd() * n), de = (l) => l[int(l.length)], out = [];
  const registra = (classe, detalhe) => { if (!out.some((x) => x.classe === classe)) out.push({ classe, detalhe }); };
  for (let i = 0; i < 1000; i++) {
    // (a) posicaoCiclo × fórmula da especificação, em centavos
    const o = { negociado: de(VALORES), ajustes: int(3) ? 0 : de(VALORES.slice(0, 6)), maquininha: int(3) ? 0 : de(VALORES.slice(0, 6)), confirmados: int(2) ? de(VALORES) : 0, conferencia: int(2) ? de(VALORES) : 0, direcionados: int(2) ? de(VALORES) : 0 };
    const p = M.posicaoCiclo(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, R(v)])));
    const saldo = o.negociado - o.ajustes - o.maquininha - o.confirmados, res = o.conferencia + o.direcionados;
    const esp = { saldoDevedor: Math.max(0, saldo), credito: Math.max(0, -saldo), reservado: res, disponivel: Math.max(0, Math.max(0, saldo) - res), reservadoAlem: Math.max(0, res - Math.max(0, saldo)) };
    Object.keys(esp).forEach((k) => { if (p[k] === undefined) registra("posicaoCiclo não devolve " + k, { entrada: o }); else if (C(p[k]) !== esp[k]) registra("posicaoCiclo." + k + " difere da especificação", { entrada: o, esperado: esp[k], motor: C(p[k]) }); });
    // (b) somarPosicoes: a soma dos detalhes tem de fechar com cada coluna
    const o2 = { negociado: de(VALORES), confirmados: int(2) ? de(VALORES) : 0, conferencia: int(2) ? de(VALORES) : 0, direcionados: 0 }, p2 = M.posicaoCiclo(Object.fromEntries(Object.entries(o2).map(([k, v]) => [k, R(v)]))), s = M.somarPosicoes([p, p2]);
    ["disponivel", "credito", "reservadoAlem"].forEach((k) => { if (p[k] === undefined) return; const det = C(p[k]) + C(p2[k]); if (C(s[k]) !== det) registra("somarPosicoes." + k + " ≠ soma dos detalhes", { a: o, b: o2, somaDosDetalhes: det, motor: C(s[k]) }); });
    { const det = Math.max(0, C(p.saldoDevedor)) + Math.max(0, C(p2.saldoDevedor)); if (Math.max(0, C(s.saldoDevedor)) !== det) registra("somarPosicoes.saldoDevedor ≠ soma dos saldos devedores", { a: o, b: o2, somaDosDetalhes: det, motor: C(s.saldoDevedor) }); }
    // (c) avaliarDirecionamento × referência
    const v = de(VALORES.concat([C(p.disponivel), C(p.disponivel) + 1])), aut = !!int(2), a = M.avaliarDirecionamento(p, R(v), aut), d = C(p.disponivel);
    if (a.ok !== (v > 0 && (v <= d || aut))) registra("avaliarDirecionamento.ok difere", { disponivel: d, valor: v, autorizado: aut, motor: a });
    if (C(a.excesso) !== Math.max(0, v - d)) registra("avaliarDirecionamento.excesso difere", { disponivel: d, valor: v, esperado: Math.max(0, v - d), motor: C(a.excesso) });
    // (d) pedido com várias partes × referência (confirmação parcial)
    const est = REF.novoEstado(), n = 1 + int(4), divs = [], lanc = {}, avisos = {};
    REF.aplicar(est, { tipo: "obrigacao", obr: "X", fornecedor: 1, data: "2026-12-10", valor: 100000000 });
    for (let k = 0; k < n; k++) { const etapa = de(["direcionado", "conferencia", "confirmado"]), diverge = !int(5), val = de(VALORES);
      divs.push({ valor: R(val) }); REF.aplicar(est, { tipo: "reservar", op: "q" + k, fornecedor: 1, valor: val, pedido: "PD" });
      if (etapa !== "direcionado") REF.aplicar(est, { tipo: "conferencia", op: "q" + k }); if (etapa === "confirmado") REF.aplicar(est, { tipo: "confirmar", op: "q" + k });
      if (diverge) { REF.aplicar(est, { tipo: "divergir", op: "q" + k, divergencia: "valor" }); avisos["PD#" + k] = [{ tipo: "valor" }]; }
      lanc["PD#" + k] = [{ conferido: etapa === "confirmado" }]; }
    const rp = REF.estadoPedido(est, "PD").etapa === "confirmado", mp = M.pedidoConfirmadoNoResumo(divs, lanc, "PD", avisos, {});
    if (rp !== mp) registra("pedido com várias partes: confirmado difere", { partes: Object.values(est.ops).map((x) => [x.etapa, x.divergencias]), esperado: rp, motor: mp });
    const partes = M.estadoPartes(divs, lanc, "PD", avisos, {});
    Object.values(est.ops).forEach((x, k) => { const pm = partes.find((y) => y.k === k); if (x.etapa === "confirmado" && !x.divergencias.length && !(pm && pm.confirmada)) registra("parte já confirmada deixou de aparecer confirmada", { k, partes }); });
    // (e) divergência material nunca confirma: nem por etapa maior, nem por valor igual, nem por marca de conferido
    const lv = de(VALORES), dv = int(2) ? lv : lv + de([1, 2, 100]), conferido = !int(2), et = 1 + int(3);
    const l = { valor: R(lv), conta: "Conta A", conferido }, dd = { et, valor: R(dv), conta: int(3) ? "Conta A" : "Conta B", mao: false }, av = M.avisosDivergencia(l, dd), etapa = M.etapaConciliada(l, dd, av, true).etapa, etL = M.etapaLanc(Object.assign({ origemPix: "Z#0", arqNome: "c.pdf", data: HOJE }, l), { "Z#0": dd });
    const diverge2 = lv !== dv || dd.conta !== "Conta A";
    if (diverge2 && !av.length) registra("divergência material não sinalizada", { lancamento: l, direcionar: dd });
    if (!diverge2 && av.length) registra("divergência sinalizada sem diferença", { lancamento: l, direcionar: dd, avisos: av });
    if (diverge2 && etapa === 3) registra("divergência material confirmada em etapaConciliada (" + (conferido ? "marca de conferido" : "etapa do Direcionar") + ")", { lancamento: l, direcionar: dd, avisos: av.map((x) => x.tipo), motor: etapa });
    if (diverge2 && etL === 3) registra("divergência material confirmada em etapaLanc (" + (conferido ? "marca de conferido" : "etapa do Direcionar") + ")", { lancamento: l, direcionar: dd, avisos: av.map((x) => x.tipo), motor: etL });
  }
  return out;
}

// ───────────────────────── ordem: eventos que comutam ─────────────────────────
// (a) reservas em fornecedores diferentes, em qualquer ordem → mesma posição inteira; (b) as mesmas confirmações em ordem inversa → mesma posição inteira;
// (c) as mesmas reservas do mesmo fornecedor em ordem inversa → mesmos totais do fornecedor (a repartição por obrigação pode depender da ordem de chegada).
export async function propriedadesDeOrdem(M, rnd, casos) {
  const int = (n) => Math.floor(rnd() * n), de = (l) => l[int(l.length)], out = [], VAL = [1, 5, 995, 10000, 33333, 42300, 57700, 70000, 100000, 123456];
  const registra = (classe, detalhe) => { const x = out.find((y) => y.classe === classe); if (x) x.vezes++; else out.push({ classe, vezes: 1, detalhe }); };
  const corre = async (cen, evs) => { const m = new Mundo(M, cen); let n = 0; for (const e of evs) await m.aplicar(Object.assign({ id: "o" + (++n) }, e)); return m.leitura(); };
  for (let i = 0; i < (casos || 200); i++) {
    const js = JANELAS.slice().sort(() => rnd() - 0.5).slice(0, 2).sort(), forn = [{ id: 10, nome: "Fornecedor Sintetico Alfa" }, { id: 11, nome: "Fornecedor Sintetico Beta" }];
    const obr = []; forn.forEach((f) => js.forEach((j) => obr.push({ obr: f.id + "|" + j, fornecedor: f.id, data: j, valor: de(VAL) + 100000, noHorizonte: j <= "2026-12-31" })));
    const cen = { fornecedores: forn, obrigacoes: obr }, res = (op, fid, obrDe) => ({ tipo: "reservar", op, fornecedor: fid, valor: de(VAL), lancado: true, autorizado: true, revendedora: "Rev " + op, obr: obrDe });
    // (a)
    const a1 = res("A", 10), a2 = res("B", 11), x = await corre(cen, [a1, a2]), y = await corre(cen, [a2, a1]);
    if (JSON.stringify(x) !== JSON.stringify(y)) registra("ordem: reservas em fornecedores diferentes dão posição diferente conforme a ordem", { cenario: obr.map((o) => o.obr + "=" + REF.reais(o.valor)), eventos: [a1, a2] });
    // (b) e (c)
    const r1 = res("A", 10, rnd() < 0.5 ? "10|" + de(js) : undefined), r2 = res("B", 10, rnd() < 0.5 ? "10|" + de(js) : undefined), r3 = res("C", 10);
    const c = (op) => ({ tipo: "confirmar", op }), base = [r1, r2, r3], dir = await corre(cen, base.concat([c("A"), c("B")])), inv = await corre(cen, base.concat([c("B"), c("A")]));
    if (JSON.stringify(dir) !== JSON.stringify(inv)) registra("ordem: confirmar A e B dá posição diferente de confirmar B e A", { cenario: obr.filter((o) => o.fornecedor === 10).map((o) => o.obr + "=" + REF.reais(o.valor)), eventos: base.map((e) => e.op + " " + REF.reais(e.valor) + (e.obr ? " → " + e.obr : "")), direta: dir.porObr, inversa: inv.porObr });
    const p = await corre(cen, [r1, r2, r3]), q = await corre(cen, [r3, r2, r1]);
    if (JSON.stringify(p.porForn) !== JSON.stringify(q.porForn)) registra("ordem: as mesmas reservas em ordem inversa mudam os TOTAIS do fornecedor", { cenario: obr.filter((o) => o.fornecedor === 10).map((o) => o.obr + "=" + REF.reais(o.valor)), eventos: base.map((e) => e.op + " " + REF.reais(e.valor) + (e.obr ? " → " + e.obr : "")), direta: p.porForn[10], inversa: q.porForn[10] });
  }
  return out;
}

// ───────────────────────── principal ─────────────────────────
async function principal() {
  const semente = Number(process.argv[2]) || 20261220, total = Number(process.argv[3]) || 1000, M = await carregarMotor(), rnd = mulberry32(semente), t0 = performance.now();
  const classes = {}; let eventos = 0, comFalha = 0, erros = 0, interrompidas = 0; const porPerfil = {};
  for (let i = 0; i < total; i++) {
    const seq = gerarSequencia(rnd, i); eventos += seq.eventos.length; let fs0;
    try { fs0 = await rodar(M, seq); } catch (e) { erros++; fs0 = [{ classe: "EXCEÇÃO no motor ou no adaptador: " + String(e && e.message).slice(0, 90), passo: -1, evento: null, detalhe: { pilha: String(e && e.stack).split("\n").slice(0, 4) } }]; }
    porPerfil[seq.perfil] = porPerfil[seq.perfil] || { n: 0, falhas: 0 }; porPerfil[seq.perfil].n++;
    if (fs0.interrompida) interrompidas++;
    if (!fs0.length) continue; comFalha++; porPerfil[seq.perfil].falhas++;
    fs0.forEach((f) => { const c = classes[f.classe] = classes[f.classe] || { classe: f.classe, vezes: 0, primeira: null }; c.vezes++; if (!c.primeira || seq.eventos.length < c.primeira.seq.eventos.length) c.primeira = { indice: i, seq, falha: f }; });
  }
  const puras = propriedadesPuras(M, mulberry32(semente ^ 0x5eed));
  const ordem = await propriedadesDeOrdem(M, mulberry32(semente ^ 0x0bde), 200);
  // redução: a menor sequência de cada classe
  const contra = [];
  for (const c of Object.values(classes).sort((a, b) => b.vezes - a.vezes)) {
    let min = c.primeira.seq, f = c.primeira.falha;
    if (!/^EXCEÇÃO/.test(c.classe)) { min = await reduzir(M, c.primeira.seq, c.classe); f = (await rodar(M, min)).find((x) => x.classe === c.classe) || f; }
    contra.push({ classe: c.classe, vezes: c.vezes, semente, indiceDaSequencia: c.primeira.indice, perfil: c.primeira.seq.perfil, cenario: { obrigacoes: min.cenario.obrigacoes.map((o) => ({ obr: o.obr, valor: REF.reais(o.valor) })) },
      eventos: min.eventos.map((e) => { const x = Object.assign({}, e); if (x.valor != null) x.valorTxt = REF.reais(x.valor); return x; }), passo: f.passo, detalhe: f.detalhe });
  }
  const rel = { geradoEm: "data congelada " + HOJE, semente, sequencias: total, eventos, propriedades: PROPRIEDADES, sequenciasComFalha: comFalha, sequenciasInterrompidasPorInterpretacao: interrompidas, excecoes: erros, porPerfil, contraexemplos: contra, propriedadesPuras: puras, propriedadesDeOrdem: { casos: 200, falhas: ordem },
    comoReproduzir: "node --import ./scripts/lib/alias-src.mjs scripts/testar-propriedades-saldo.mjs " + semente + " " + total };
  if (SAIDA) { fs.mkdirSync(SAIDA, { recursive: true }); fs.writeFileSync(path.join(SAIDA, "contraexemplos.json"), JSON.stringify(rel, null, 1)); }
  console.log("semente " + semente + " · " + total + " sequências · " + eventos + " eventos · " + PROPRIEDADES.length + " propriedades · " + Math.round(performance.now() - t0) + " ms");
  console.log("por perfil: " + Object.keys(porPerfil).map((k) => k + " " + porPerfil[k].falhas + "/" + porPerfil[k].n + " com falha").join(" · "));
  console.log("sequências interrompidas por decisão diferente em ponto de interpretação (sem contar falha): " + interrompidas);
  console.log("classes de falha nas sequências: " + contra.length + " · nas funções puras: " + puras.length);
  contra.forEach((c) => console.log("  [" + c.vezes + "×] " + c.classe + " · mínimo " + c.eventos.length + " evento(s) · " + JSON.stringify(c.detalhe).slice(0, 150)));
  puras.forEach((c) => console.log("  [pura] " + c.classe + " · " + JSON.stringify(c.detalhe).slice(0, 170)));
  console.log("ordem (200 casos, 3 propriedades): " + (ordem.length ? "" : "nenhuma diferença")); ordem.forEach((c) => console.log("  [ordem " + c.vezes + "×] " + c.classe + " · " + JSON.stringify(c.detalhe).slice(0, 420)));
  if (SAIDA) console.log("gravado: " + path.join(SAIDA, "contraexemplos.json"));
  // CATRACA: a especificação de referência é mais rígida que as regras vigentes. As diferenças já conhecidas ficam na base (decisão pendente da direção) e não reprovam; classe NOVA reprova.
  const achadas = { classes: contra.map((c) => c.classe).sort(), puras: puras.map((c) => c.classe).sort(), ordem: ordem.map((c) => c.classe).sort() };
  if (process.argv.includes("--gravar-base")) { const b = lerBase(); fs.writeFileSync(BASE_CONHECIDA, JSON.stringify(Object.assign({ nota: "Diferenças conhecidas entre scripts/lib/referencia-saldo.mjs e as regras vigentes do motor (20/12/2026). Só diminui: classe nova reprova o teste.", semente, sequencias: total }, achadas, { casos: b.casos || [] }), null, 1) + "\n"); console.log("base gravada: " + achadas.classes.length + " classes, " + achadas.puras.length + " puras"); process.exit(0); }
  const base = lerBase(), novas = achadas.classes.filter((c) => !base.classes.includes(c)).concat(achadas.puras.filter((c) => !(base.puras || []).includes(c)), achadas.ordem.filter((c) => !(base.ordem || []).includes(c))), sumiram = base.classes.filter((c) => !achadas.classes.includes(c)).length;
  console.log("diferenças conhecidas (decisão pendente): " + (achadas.classes.length + achadas.puras.length + achadas.ordem.length - novas.length) + " · NOVAS: " + novas.length + (sumiram ? " · " + sumiram + " da base já não aparecem (rode com --gravar-base para apertar a catraca)" : "")); novas.forEach((c) => console.log("  NOVA " + c));
  process.exit(process.argv.includes("--estrito") ? (contra.length || puras.length || ordem.length ? 1 : 0) : (novas.length ? 1 : 0));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await principal();
