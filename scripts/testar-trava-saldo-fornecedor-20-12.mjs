// Teste da TRAVA DE SALDO NO SERVIDOR (20/12/2026): Pix novo de fornecedor/prestador não passa do disponível; duas gravações ao mesmo tempo; autorização só da direção.
// Parte 1 = lógica pura com números fictícios. Parte 2 = DUAS GRAVAÇÕES CONCORRENTES contra uma réplica em memória do módulo pag (sem banco de escrita), com o estado REAL do oficial só lido.
// Uso: node --env-file=.env.local --import ./scripts/lib/alias-src.mjs scripts/testar-trava-saldo-fornecedor-20-12.mjs
delete process.env.SIMULACAO_ACERTOS;
import { aumentosPorDestino, aplicarLimite, travarSaldoFornecedor, textoAviso } from "@/server/trava-saldo-fornecedor";
import { posicaoCiclo } from "@/apps/montagem/domain/posicao-fornecedor";
import { disponivelDoDestino, reservaSemVinculo } from "@/apps/montagem/domain/posicao-estado";
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("  FALHA " + n + (x !== undefined ? " -> " + JSON.stringify(x) : "")); } };
const ped = (id, status, divs, extra) => Object.assign({ id, status, divisoes: divs }, extra || {});
const dv = (destinoId, valor, extra) => Object.assign({ destinoId, valor, via: "pix", conta: "" }, extra || {});
const cp = { destinos: [{ id: "d_f", nome: "Fornecedor Teste", tipo: "FORNECEDOR" }, { id: "d_p", nome: "Prestador Teste", tipo: "PRESTADOR" }, { id: "d_r", nome: "Rep Teste", tipo: "REPRESENTANTE" }] };
const tipoDe = (id) => (cp.destinos.find((x) => x.id === id) || {}).tipo || "";

// ---- Parte 1: lógica pura ----
// exemplo obrigatório: dívida 1.000, confirmados 300, conferência 200, direcionados 150 → saldo 700, disponível 350
const pos = posicaoCiclo({ negociado: 1000, confirmados: 300, conferencia: 200, direcionados: 150 });
t("exemplo: saldo 700", pos.saldoDevedor === 700, pos); t("exemplo: disponível 350", pos.disponivel === 350, pos);
const est = { cp }, disp350 = () => ({ semPosicao: false, disponivel: 350, saldo: 700, semVinculo: 0 });
const G = {}, mk = (v, extra) => ({ dp_a: ped("a", "direcionado", [dv("d_f", v, extra)]) });
let novo = mk(300); let f = aplicarLimite(est, G, novo, ["dp_a"], { disponivelDe: disp350, direcao: true });
t("300 de 350: passa", f.length === 0 && novo.dp_a.status === "direcionado", f);
novo = mk(350); f = aplicarLimite(est, G, novo, ["dp_a"], { disponivelDe: disp350 }); t("350 de 350: passa", f.length === 0);
novo = mk(350.01); f = aplicarLimite(est, G, novo, ["dp_a"], { disponivelDe: disp350 }); t("350,01 de 350: recusa", f.length === 1 && novo.dp_a.status === "fila" && novo.dp_a.divisoes.length === 0, f);
t("recusa traz disponível e aviso", f[0] && f[0].disponivel === 350 && /NÃO foi direcionado/.test(textoAviso(f[0])), f);
novo = mk(400, { acimaDoSaldo: { por: "x" } }); f = aplicarLimite(est, G, novo, ["dp_a"], { disponivelDe: disp350, direcao: true }); t("acima com autorização da direção: passa", f.length === 0);
novo = mk(400, { acimaDoSaldo: { por: "x" } }); f = aplicarLimite(est, G, novo, ["dp_a"], { disponivelDe: disp350, direcao: false }); t("acima com marca, mas quem grava não é a direção: recusa", f.length === 1 && /direção/.test(f[0].motivo), f);
novo = mk(400); f = aplicarLimite(est, G, novo, ["dp_a"], { disponivelDe: disp350, direcao: true }); t("acima sem marca, mesmo sendo a direção: recusa", f.length === 1, f);
// edição: valor que SOBE só conta o aumento; o que já estava gravado volta ao guardado
const Gb = { dp_a: ped("a", "direcionado", [dv("d_f", 200)]) };
novo = mk(300); f = aplicarLimite(est, Gb, novo, ["dp_a"], { disponivelDe: disp350 }); t("edição 200→300 (aumento 100 de 350): passa", f.length === 0, f);
novo = mk(600); f = aplicarLimite(est, Gb, novo, ["dp_a"], { disponivelDe: disp350 }); t("edição 200→600 (aumento 400 de 350): recusa e volta a 200", f.length === 1 && novo.dp_a.divisoes[0].valor === 200, [f, novo.dp_a]);
novo = mk(100); f = aplicarLimite(est, Gb, novo, ["dp_a"], { disponivelDe: () => ({ semPosicao: false, disponivel: 0 }) }); t("reduzir nunca é barrado", f.length === 0);
// cancelar/trocar destino: sai do destino, não conta aumento
novo = { dp_a: ped("a", "cancelado", [dv("d_f", 200)]) }; t("cancelar: sem aumento", Object.keys(aumentosPorDestino(Gb, novo, ["dp_a"], tipoDe)).length === 0);
novo = { dp_a: ped("a", "direcionado", [dv("d_r", 200)]) }; t("trocar para representante: fora da trava", Object.keys(aumentosPorDestino(Gb, novo, ["dp_a"], tipoDe)).length === 0);
// cartão/link/dinheiro e exemplo não contam
novo = { dp_a: ped("a", "direcionado", [dv("d_f", 900, { via: "link" })]) }; t("link não conta", Object.keys(aumentosPorDestino(G, novo, ["dp_a"], tipoDe)).length === 0);
novo = { dp_a: ped("a", "direcionado", [dv("d_f", 900)], { exemplo: true }) }; t("exemplo não conta", Object.keys(aumentosPorDestino(G, novo, ["dp_a"], tipoDe)).length === 0);
novo = { dp_a: ped("a", "fila", [dv("d_f", 900)]) }; t("fila não conta", Object.keys(aumentosPorDestino(G, novo, ["dp_a"], tipoDe)).length === 0);
// dois pedidos no mesmo destino na mesma gravação somam
novo = { dp_a: ped("a", "direcionado", [dv("d_f", 200)]), dp_b: ped("b", "direcionado", [dv("d_f", 200)]) };
f = aplicarLimite(est, {}, novo, ["dp_a", "dp_b"], { disponivelDe: disp350 }); t("dois pedidos juntos (400 de 350): recusa os dois", f.length === 1 && f[0].pedidos.length === 2 && novo.dp_a.status === "fila" && novo.dp_b.status === "fila", f);
// reserva sem vínculo: Pix direcionado que ainda não virou lançamento no pf
const e2 = { pf: { lancamentos: [{ origemPix: "x#0" }] }, dp: [ped("x", "direcionado", [dv("d_f", 100), dv("d_f", 50)]), ped("y", "agendamento", [dv("d_f", 70)]), ped("z", "fila", [dv("d_f", 999)]), ped("w", "direcionado", [dv("d_f", 500)], {})] };
t("sem vínculo (sem etapa conhecida = Direcionado): x#0 já tem lançamento; reservam x#1 (50), y#0 (70) e w#0 (500)", reservaSemVinculo(e2, "d_f") === 620, reservaSemVinculo(e2, "d_f"));

// ---- Parte 2: duas gravações concorrentes com o estado REAL do oficial (só leitura) ----
const { consulta } = await import("@/server/db");
const r = await consulta("select modulo, conteudo from sorelly.estado_modulo where modulo = any($1::text[])", [["pf", "cp", "sc", "lp"]]);
const mod = {}; r.rows.forEach((x) => { mod[x.modulo] = x.conteudo; });
const rp = await consulta("select e.key as k, e.value as v from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and (e.key like 'dp\\_%' or e.key like 'lf\\_%')");
const pagReal = {}; rp.rows.forEach((x) => { pagReal[x.k] = x.v; });
const dpReal = Object.keys(pagReal).filter((k) => k.startsWith("dp_")).length;
const cpR = mod.cp, estR = { pf: mod.pf, cp: cpR, dp: Object.keys(pagReal).filter((k) => k.startsWith("dp_") && pagReal[k]).map((k) => pagReal[k]), lancFin: Object.keys(pagReal).filter((k) => k.startsWith("lf_") && pagReal[k]).map((k) => pagReal[k]), meios: (mod.lp && mod.lp.meios) || [], contas: (((mod.sc || {}).saldosContas || mod.sc || {}).contas) || [] };
// o destino real com o MAIOR disponível entre fornecedores e prestadores
let melhor = null;
(cpR.destinos || []).filter((d) => d.ativo !== false && (d.tipo === "FORNECEDOR" || d.tipo === "PRESTADOR")).forEach((d) => { const p = disponivelDoDestino(estR, d.id); if (!p.semPosicao && p.disponivel > 0 && (!melhor || p.disponivel > melhor.p.disponivel)) melhor = { d, p }; });
t("há um destino real com disponível para o teste", !!melhor);
if (melhor) {
  const D = melhor.p.disponivel, parte = Math.round(D * 0.6 * 100) / 100;
  console.log("  destino de teste: disponível R$ " + D.toFixed(2) + " · cada operador pede R$ " + parte.toFixed(2) + " (juntos " + (2 * parte).toFixed(2) + ")");
  // réplica do módulo pag: gravar() = travar (mutex, como o "for update") → ler guardado → trava de saldo → gravar
  let store = {}; Object.keys(pagReal).forEach((k) => { store[k] = pagReal[k]; });
  let fila = Promise.resolve();
  const gravar = (chegou, direcao) => { const exec = fila.then(async () => {
    const c = { query: async (sql) => { await new Promise((res) => setTimeout(res, 5)); // leitura lenta: dá chance de corrida se a trava não fosse serializada
      if (/estado_modulo where modulo = any/.test(sql)) return { rows: ["pf", "cp", "sc", "lp"].map((m) => ({ modulo: m, conteudo: mod[m] })) };
      if (/jsonb_each/.test(sql)) return { rows: Object.keys(store).filter((k) => /^(dp|lf)_/.test(k) && store[k]).map((k) => ({ k, v: store[k] })) };
      return { rows: [] }; } };
    const guardado = {}; Object.keys(chegou).forEach((k) => { if (store[k]) guardado[k] = store[k]; });
    const novo2 = { ...guardado, ...chegou };
    const fora = await travarSaldoFornecedor(c, guardado, novo2, Object.keys(chegou), { direcao });
    Object.keys(chegou).forEach((k) => { store[k] = novo2[k]; });
    return { fora, novo: novo2 }; }); fila = exec.catch(() => {}); return exec; };
  const mkPed = (id, valor, extra) => ({ id, status: "direcionado", divisoes: [Object.assign({ destinoId: melhor.d.id, valor, via: "pix", conta: "", parte: "p1" }, extra || {})], confirmadoEm: null });
  const [r1, r2] = await Promise.all([gravar({ ["dp_TESTE_A"]: mkPed("TESTE_A", parte) }, true), gravar({ ["dp_TESTE_B"]: mkPed("TESTE_B", parte) }, true)]);
  const passou = [r1, r2].filter((x) => x.fora.length === 0).length, recusou = [r1, r2].filter((x) => x.fora.length === 1).length;
  t("duas gravações ao mesmo tempo: uma passa e a outra é recusada", passou === 1 && recusou === 1, { passou, recusou, r1: r1.fora, r2: r2.fora });
  const rec = [r1, r2].find((x) => x.fora.length === 1);
  t("a recusada volta a fila sem divisão", rec && Object.values(rec.novo).some((p) => p && p.status === "fila" && p.divisoes.length === 0));
  t("o saldo restante é o disponível menos o que passou", Math.abs(disponivelDoDestino({ ...estR, dp: estR.dp.concat(Object.keys(store).filter((k) => /^dp_TESTE/.test(k) && store[k] && store[k].status === "direcionado").map((k) => store[k])) }, melhor.d.id).disponivel - (D - parte)) < 0.01);
  // terceiro operador pede o que sobrou: passa; pedido acima do que sobrou: recusa
  const sobra = Math.round((D - parte) * 100) / 100;
  const r3 = await gravar({ dp_TESTE_C: mkPed("TESTE_C", sobra) }, true); t("terceiro pede exatamente o que sobrou: passa", r3.fora.length === 0, r3.fora);
  const r4 = await gravar({ dp_TESTE_D: mkPed("TESTE_D", 0.5) }, true); t("quarto pede R$ 0,50 a mais: recusa", r4.fora.length === 1, r4.fora);
  const r5 = await gravar({ dp_TESTE_E: mkPed("TESTE_E", 0.5, { acimaDoSaldo: { por: "Marcus" } }) }, true); t("quinto com autorização da direção: passa", r5.fora.length === 0, r5.fora);
  const r6 = await gravar({ dp_TESTE_F: mkPed("TESTE_F", 0.5, { acimaDoSaldo: { por: "Outro" } }) }, false); t("sexto com marca, gravando conta que não é da direção: recusa", r6.fora.length === 1, r6.fora);
  // cancelar libera o saldo
  const canc = await gravar({ dp_TESTE_C: { ...store.dp_TESTE_C, status: "cancelado" } }, true); t("cancelar não é barrado", canc.fora.length === 0);
  const r7 = await gravar({ dp_TESTE_G: mkPed("TESTE_G", Math.round((sobra - 0.5) * 100) / 100) }, true); t("depois de cancelar, o valor volta (menos os R$ 0,50 autorizados)", r7.fora.length === 0, r7.fora);
  console.log("  pedidos reais no pag lidos: " + dpReal + " (nada gravado no banco)");
}
console.log(falha ? "FALHAS: " + falha + " · ok: " + ok : "OK: " + ok + " verificações, 0 falhas");
process.exit(falha ? 1 : 0);
