// Teste da OBSERVAÇÃO DAS CONTAS PAGAS (Lucas, 22/12/2026): fim de semana e feriado passam o vencimento para o próximo dia útil. Datas do calendário, sem banco.
// Uso: node scripts/testar-prazo-pagamento.mjs
import path from "node:path";
import { createJiti } from "jiti";
const raiz = process.cwd(), jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { prazoPag, vencimentoUtil } = await jiti.import("@/apps/montagem/domain/prazo-pagamento");
let ok = 0, erro = 0;
const confere = (nome, veio, quer) => { if (veio === quer) ok++; else { erro++; console.log("ERRO " + nome + ": veio " + veio + ", esperado " + quer); } };
[
  ["sábado pago na segunda", "2026-12-05", "2026-12-07", "No dia"],
  ["domingo pago na segunda", "2026-12-06", "2026-12-07", "No dia"],
  ["sábado pago no próprio sábado", "2026-12-05", "2026-12-05", "No dia"],
  ["sábado pago no domingo", "2026-12-05", "2026-12-06", "No dia"],
  ["sábado pago na terça", "2026-12-05", "2026-12-08", "Atrasado · 1 dia"],
  ["sábado pago na sexta", "2026-12-05", "2026-12-04", "Adiantado · 1 dia"],
  ["domingo pago na sexta", "2026-12-06", "2026-12-04", "Adiantado · 2 dias"],
  ["Natal na sexta, pago na segunda", "2026-12-25", "2026-12-28", "No dia"],
  ["Natal na sexta, pago na terça", "2026-12-25", "2026-12-29", "Atrasado · 1 dia"],
  ["Ano-Novo na sexta, pago na segunda", "2027-01-01", "2027-01-04", "No dia"],
  ["feriado na segunda, pago na terça", "2026-10-12", "2026-10-13", "No dia"],
  ["sábado antes de feriado na segunda", "2026-10-10", "2026-10-13", "No dia"],
  ["Sexta-feira Santa paga na segunda", "2026-04-03", "2026-04-06", "No dia"],
  ["sábado de Carnaval pago na quarta", "2027-02-06", "2027-02-10", "No dia"],
  ["dia útil pago no dia", "2026-12-02", "2026-12-02", "No dia"],
  ["dia útil pago 3 dias depois", "2026-12-01", "2026-12-04", "Atrasado · 3 dias"],
  ["sexta útil paga na segunda continua atrasada", "2026-12-11", "2026-12-14", "Atrasado · 3 dias"],
  ["dia útil pago antes", "2026-12-04", "2026-12-03", "Adiantado · 1 dia"],
  ["data com hora", "2026-12-06T00:00:00", "2026-12-07T15:00:00", "No dia"],
  ["sem data de pagamento", "2026-12-06", "", "—"],
  ["sem vencimento", null, "2026-12-07", "—"],
  ["data inválida", "2026-13-40", "2026-12-07", "—"],
].forEach(([nome, venc, em, quer]) => confere(nome, prazoPag(venc, em), quer));
confere("vencimento útil fica igual", vencimentoUtil("2026-12-07"), "2026-12-07");
confere("sábado passa para segunda", vencimentoUtil("2026-12-19"), "2026-12-21");
console.log(ok + " ok / " + erro + " com erro"); process.exit(erro ? 1 : 0);
