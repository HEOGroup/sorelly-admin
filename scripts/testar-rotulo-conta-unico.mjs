// TESTE DO RÓTULO ÚNICO "destino · conta" (20/12/2026, rodada do Direcionar, defeito E: "Conta · Conta").
// Uma função só para o projeto: descricaoDaConta (domain/rep-rotulo-conta.js, peça pura). rotuloDestinoConta (domain/direcionar-pix.js) é o MESMO código, com o nome antigo.
// partesDasDivisoes (domain/pagamento-rep.js) já devolve a parte com o texto sem repetir; valor, divisão por conta, identidade e instrução do Pix não mudam.
// Dados INVENTADOS. Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-rotulo-conta-unico.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { descricaoDaConta } = await jiti.import("@/apps/montagem/domain/rep-rotulo-conta");
const { rotuloDestinoConta } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const { partesDasDivisoes } = await jiti.import("@/apps/montagem/domain/pagamento-rep");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  ok    " + nome); } else { falha++; console.log("  FALHA " + nome + (extra === undefined ? "" : "  → " + JSON.stringify(extra))); } };

// as duas funções como eram ANTES de virarem uma (cópia congelada, só para comparar)
const semAc1 = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const rotuloAntigo = (nome, conta) => { const n = String(nome || "").trim(), c = String(conta || "").trim(), nm = (z) => semAc1(z).replace(/\s+/g, " ").trim(); if (!c || nm(c) === nm(n)) return n; if (!n) return c; const fim = nm(n).split(" · ").pop(); return fim === nm(c) ? n : n + " · " + c; };
const semAc2 = (x) => String(x == null ? "" : x).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const mesmoNome = (a, b) => { const x = semAc2(a); return !!x && x === semAc2(b); };
const descricaoAntiga = (destino, conta) => { let a = String(destino == null ? "" : destino), b = String(conta == null ? "" : conta); if (!b.trim()) return a.trim(); if (!a.trim()) return b.trim(); a = a.trim(); b = b.trim(); if (mesmoNome(a, b)) return a; const ult = a.split(" · ").pop(); if (a.indexOf(" · ") >= 0 && mesmoNome(ult, b)) return a; return a + " · " + b; };

console.log("1) Uma função só");
t("rotuloDestinoConta e descricaoDaConta são a mesma função (não há mais duas cópias da regra)", rotuloDestinoConta === descricaoDaConta);
const nomes = ["", "Banco Ficticio PJ", "banco ficticio pj", "Bánco  Fictício PJ", "CNPJ 34 · Loja Teste", "CNPJ 34 · Loja Teste · Banco Teste", "Banco Teste", "Loja Teste", " Banco Teste ", "Pontual", "PONTUAL", "Conta Um", "Conta Um PJ", "A · B · C", "C", null, undefined];
let dif1 = [], dif2 = [], n = 0;
nomes.forEach((a) => nomes.forEach((b) => { n++; const r = descricaoDaConta(a, b); if (r !== rotuloAntigo(a, b)) dif1.push([a, b, r, rotuloAntigo(a, b)]); if (r !== descricaoAntiga(a, b)) dif2.push([a, b, r, descricaoAntiga(a, b)]); }));
t("igual à rotuloDestinoConta de antes em " + n + " combinações", dif1.length === 0, dif1.slice(0, 3));
t("igual à descricaoDaConta de antes em " + n + " combinações", dif2.length === 0, dif2.slice(0, 3));
t("espaço a mais em volta do ponto não faz repetir o nome (a regra que valia no Direcionar)", descricaoDaConta("CNPJ 34  ·  Loja Teste", "loja teste") === "CNPJ 34  ·  Loja Teste" && rotuloAntigo("CNPJ 34  ·  Loja Teste", "loja teste") === "CNPJ 34  ·  Loja Teste");
t("tabulação em volta do ponto também não faz repetir (antes só o Direcionar acertava)", descricaoDaConta("CNPJ 34\t·\tLoja Teste", "Loja Teste") === "CNPJ 34\t·\tLoja Teste" && rotuloAntigo("CNPJ 34\t·\tLoja Teste", "Loja Teste") === "CNPJ 34\t·\tLoja Teste");
t("casos de sempre", descricaoDaConta("Banco Ficticio PJ", "Banco Ficticio PJ") === "Banco Ficticio PJ" && descricaoDaConta("Loja", "Banco Teste") === "Loja · Banco Teste" && descricaoDaConta("Loja", "") === "Loja" && descricaoDaConta("", "Banco Teste") === "Banco Teste");

console.log("2) partesDasDivisoes devolve o texto sem repetir");
const DEST = { dX: "Banco Ficticio PJ", d34: "CNPJ 34 · Loja Teste", dP: "Pontual", dV: "" }, nomeD = (id) => DEST[id];
const vistos = [], extra = (desc, d) => { vistos.push(desc); return { destinoId: d.destinoId, marca: "id:" + d.destinoId + ":" + (d.conta || "") }; };
{
  const p = partesDasDivisoes([{ destinoId: "dX", valor: 500, conta: "Banco Ficticio PJ" }], 500, null, nomeD, extra);
  t("destino e conta com o mesmo nome: uma parte, texto uma vez só (antes \"X · X\")", p.length === 1 && p[0].descricao === "Banco Ficticio PJ", p[0] && p[0].descricao);
  t("valor, comprovante e confirmação como antes", p[0].valor === 500 && p[0].comprovante === null && p[0].ok === false);
  t("a identidade e a instrução continuam sendo lidas com o texto completo de antes", vistos[vistos.length - 1] === "Banco Ficticio PJ · Banco Ficticio PJ" && p[0].marca === "id:dX:Banco Ficticio PJ", vistos);
}
{
  const p = partesDasDivisoes([{ destinoId: "d34", valor: 500, conta: "Banco Teste" }], 500, null, nomeD, extra);
  t("textos diferentes: nada muda (\"destino · conta\")", p.length === 1 && p[0].descricao === "CNPJ 34 · Loja Teste · Banco Teste" && vistos[vistos.length - 1] === "CNPJ 34 · Loja Teste · Banco Teste", p[0].descricao);
  const q = partesDasDivisoes([{ destinoId: "d34", valor: 500 }], 500, { nome: "c.jpg", url: "/api/arquivo/ar_c.jpg" }, nomeD, extra);
  t("sem conta: só o destino, e o comprovante segue na parte", q[0].descricao === "CNPJ 34 · Loja Teste" && q[0].comprovante.nome === "c.jpg");
}
{
  const p = partesDasDivisoes([{ destinoId: "dP", valor: 300, conta: "Pontual" }, { destinoId: "d34", valor: 200, conta: "Banco Teste" }], 500, null, nomeD, extra);
  t("duas contas: duas partes, cada uma com o seu valor; a repetida sai uma vez (\"Pontual\")", p.length === 2 && p[0].descricao === "Pontual" && p[0].valor === 300 && p[1].descricao === "CNPJ 34 · Loja Teste · Banco Teste" && p[1].valor === 200, p.map((x) => x.descricao));
  t("cada parte guarda a identidade da SUA conta", p[0].marca === "id:dP:Pontual" && p[1].marca === "id:d34:Banco Teste", p.map((x) => x.marca));
  const s = partesDasDivisoes([{ destinoId: "dP", valor: 100, conta: "Pontual" }, { destinoId: "dP", valor: 150, conta: "Pontual" }], 250, null, nomeD, extra);
  t("a mesma conta em duas divisões continua somando numa parte só", s.length === 1 && s[0].descricao === "Pontual" && s[0].valor === 250, s);
  const j = partesDasDivisoes([{ destinoId: "dP", valor: 300, conta: "Pontual" }, { destinoId: "d34", valor: 100, conta: "Banco Teste" }], 500, null, nomeD, extra);
  t("soma diferente do valor: uma parte só com as contas juntas, sem repetir (\"Pontual + ...\")", j.length === 1 && j[0].descricao === "Pontual + CNPJ 34 · Loja Teste · Banco Teste" && j[0].valor === 500 && j[0].marca === undefined, j);
  const v = partesDasDivisoes([{ destinoId: "dV", valor: 500 }], 500, null, nomeD, extra);
  t("sem nome de destino e sem conta: \"Conta definida\", sem identidade (como antes)", v.length === 1 && v[0].descricao === "Conta definida" && v[0].marca === undefined, v);
  t("sem a função de identidade nada quebra", partesDasDivisoes([{ destinoId: "dX", valor: 10, conta: "Banco Ficticio PJ" }], 10, null, nomeD)[0].descricao === "Banco Ficticio PJ");
}
console.log("\nRÓTULO ÚNICO: " + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
