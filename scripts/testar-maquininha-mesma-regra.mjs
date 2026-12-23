// Cartão na maquininha: uma regra só de confirmação (Lucas, 23/12/2026). Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-maquininha-mesma-regra.mjs
import { pxAplicar } from "@/apps/montagem/domain/pix-regras";
import { statusLinhaFin, contasDefinidas, contasEnviadas } from "@/apps/montagem/domain/atendimento-interno";
import { travarConfirmacaoSemComprovante as trava } from "../src/server/trava-confirmar-sem-comprovante.js";
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };
const C = (x) => JSON.parse(JSON.stringify(x)), px = { maquininha: { ativa: true, nome: "GETNET - P" }, contas: [], regras: [], reps: [] };
const lin = (forma, valor) => ({ tipo: "pagamento", forma, valor, isento: false, partes: [{ descricao: "", valor, comprovante: null, ok: false }] });
const lf = pxAplicar(px, { id: "LF1", linhas: [lin("credito", 100), lin("debito", 50), lin("dinheiro", 30)] }, []);
[0, 1].forEach((i) => { const l = lf.linhas[i]; t("cartão " + i + " com conta", contasDefinidas(l) && contasEnviadas(l) && /GETNET/.test(l.partes[0].descricao)); t("cartão " + i + " não nasce confirmado", l.partes[0].ok === false && statusLinhaFin(l) === "conta"); });
t("dinheiro segue confirmado", lf.linhas[2].partes[0].ok === true);
t("aplicar de novo não muda", pxAplicar(px, lf, []) === lf);
// tela antiga: manda confirmado
const velho = () => { const x = C(lf); x.conferido = true; x.linhas.forEach((l) => { l.partes[0].ok = true; l.partes[0].confPor = "a"; l.partes[0].confEm = 1; }); return { lf_1: x }; };
{ const n = velho(); trava({}, n); const p = n.lf_1.linhas.map((l) => l.partes[0]); t("lançamento novo volta a pendente", !p[0].ok && !p[1].ok && p[0].confPor === undefined && p[2].ok === true && n.lf_1.conferido === false); }
{ const n = velho(), g = { lf_1: { linhas: [C(lf.linhas[2])], conferido: false } }; trava(g, n); t("linha nova em lançamento guardado volta", !n.lf_1.linhas[0].partes[0].ok && !n.lf_1.linhas[1].partes[0].ok && n.lf_1.conferido === false); }
// o que já estava confirmado não muda, em qualquer ordem
{ const g = velho(), n = velho(); n.lf_1.linhas.reverse(); t("histórico confirmado fica", trava(g, n).length === 0 && n.lf_1.linhas.every((l) => l.partes[0].ok) && n.lf_1.conferido === true); }
// Financeiro confirma com comprovante; sem comprovante volta
{ const g = { lf_1: C(lf) }, n = { lf_1: C(lf) }; Object.assign(n.lf_1.linhas[0].partes[0], { ok: true, comprovante: { nome: "c.jpg" } }); n.lf_1.linhas[1].partes[0].ok = true; trava(g, n); t("com comprovante confirma", n.lf_1.linhas[0].partes[0].ok === true); t("sem comprovante não confirma", n.lf_1.linhas[1].partes[0].ok === false); }
// link do setor e conciliação ficam como antes
{ const n = { lf_1: { linhas: [Object.assign(lin("link", 9), { auto: "Link já pago (setor Link de pagamento)", partes: [{ ok: true, valor: 9 }] }), Object.assign(C(lf.linhas[0]), { partes: [{ ok: true, valor: 100, conc: { em: 1 } }] })] } }; t("link e conciliado passam", trava({}, n).length === 0); }
// Maquininha Banho: o cartão PENDENTE entra igual, uma vez só, e confirmar depois não lança de novo
{ const { sincMaqUnica } = await import("@/apps/montagem/state/reducer");
  const { pfInicial } = await import("@/apps/montagem/domain/pf"), PF0 = () => Object.assign(C(pfInicial(null)), { mqPassadas: [] });
  const x = Object.assign(C(lf), { nome: "Fulana Exemplo", internoId: "I1", enviadoTs: Date.parse("2026-12-23T12:00:00-03:00") });
  const s0 = { pf: PF0(), lancFin: [x] }, s1 = sincMaqUnica(s0), pas = s1.pf.mqPassadas;
  t("pendente entra na Maquininha Banho", pas.length === 2 && pas.reduce((a, p) => a + p.valor, 0) === 150);
  const y = C(x); y.linhas.forEach((l) => { l.partes[0].ok = true; }); const antigo = sincMaqUnica({ pf: PF0(), lancFin: [y] }).pf.mqPassadas;
  const lim = (v) => JSON.stringify(v.map((p) => [p.rev, p.valor, p.data, p.maq, p.origemPix, p.parc]));
  t("igual ao que entrava confirmado", lim(antigo) === lim(pas));
  t("confirmar depois não repete", sincMaqUnica(Object.assign({}, s1, { lancFin: [y] })).pf.mqPassadas.length === 2); }
console.log("maquininha, uma regra só:", ok, "OK,", falha, "falha(s)"); process.exit(falha ? 1 : 0);
