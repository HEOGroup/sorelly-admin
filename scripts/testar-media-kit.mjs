// Teste da média do kit da Ficha da revendedora (regra definitiva de 02/12/2026): base = ACERTOS com data; 0, 1, 2, 3 e 4+ acertos; limites de R$ 499,99 e R$ 500,00 no app.
// Rodar na raiz do projeto com node_modules: node scripts/testar-media-kit.mjs
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": raiz + "/src" }, interopDefault: true });
const { calculoMediaKit } = await jiti.import("@/apps/montagem/domain/vendas");
let ok = 0, bad = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  OK   " + n); } else { bad++; console.log("  FALHA " + n + " -> " + JSON.stringify(x)); } };
const cfg = { minVendaApp: 500, kitInicial: 7000, tabelaAtiva: "alto", tabelaKit: [{ min: 0, kit: 5000 }, { min: 1000, kit: 7000 }, { min: 1500, kit: 9000 }, { min: 2500, kit: 12000 }] };
const A = (...v) => v.map((x, i) => ({ d: "2026-11-" + String(28 - i * 7).padStart(2, "0"), v: x }));   // do mais novo para o mais antigo
let r;
r = calculoMediaKit([], 800, cfg);
t("0 acertos: regra de kit novo (kitInicial), sem média, sem inventar zero", r.novo === true && r.media === null && r.sugerido === 7000 && r.n === 0 && r.acertos.length === 0, r);
r = calculoMediaKit(A(1800), 100, cfg);
t("1 acerto: usa o valor desse acerto", r.n === 1 && r.media === 1800 && r.sugerido === 9000 && !r.novo, r);
r = calculoMediaKit(A(1000, 2000), 100, cfg);
t("2 acertos: média dos 2", r.n === 2 && r.media === 1500 && r.sugerido === 9000, r);
r = calculoMediaKit(A(1000, 2000, 3000), 100, cfg);
t("3 acertos: média dos 3", r.n === 3 && r.media === 2000 && r.sugerido === 9000, r);
r = calculoMediaKit(A(1000, 2000, 3000, 4000), 100, cfg);
t("4 acertos: média dos 4", r.n === 4 && r.media === 2500 && r.sugerido === 12000 && r.acertos.every(x => x.usado), r);
r = calculoMediaKit(A(1000, 2000, 3000, 4000, 9999), 100, cfg);
t("5 acertos: só os últimos 4 (o 5º nunca entra)", r.n === 4 && r.media === 2500 && r.acertos.length === 4, r);
r = calculoMediaKit(A(1000, 2000, 3000, 4000), 499.99, cfg);
t("app R$ 499,99: só aparece, não entra; média dos 4 acertos", r.app.valor === 499.99 && r.app.usado === false && r.n === 4 && r.media === 2500, r);
r = calculoMediaKit(A(1000, 2000, 3000, 4000), 500, cfg);
t("app R$ 500,00: entra como o mais recente; total limitado a 4 (app + 3 acertos mais novos)", r.app.usado === true && r.n === 4 && r.media === (500 + 1000 + 2000 + 3000) / 4 && r.acertos[3].usado === false, r);
r = calculoMediaKit(A(1000, 2000, 3000, 4000), 800, cfg);
t("app acima de R$ 500,00: mesma regra do R$ 500,00", r.app.usado === true && r.n === 4 && r.media === (800 + 1000 + 2000 + 3000) / 4, r);
r = calculoMediaKit(A(1000, 2000), 600, cfg);
t("2 acertos + app 600: 3 registros, sem preencher com zero", r.n === 3 && r.media === (600 + 1000 + 2000) / 3, r);
r = calculoMediaKit(A(1000), 500, cfg);
t("1 acerto + app 500: 2 registros", r.n === 2 && r.media === 750, r);
r = calculoMediaKit([], 900, cfg);
t("0 acertos + app 900: continua kit novo (app só aparece)", r.novo === true && r.app.usado === false && r.app.valor === 900 && r.sugerido === 7000, r);
r = calculoMediaKit([{ d: "2026-11-28", v: 0 }, ...A(1500)], null, cfg);
t("acerto zerado não conta; app sem informação não entra", r.n === 1 && r.media === 1500 && r.app.valor === null && r.app.usado === false, r);
console.log(ok + " de " + (ok + bad));
process.exit(bad ? 1 : 0);
