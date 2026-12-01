// TESTE (01/12/2026): demonstrativo das penalidades do Consolidado (comissão e brindes). Dados INVENTADOS, só em memória. Uso: node scripts/testar-penalidades-consolidado.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { demonstrativoPenalidades: dp } = await jiti.import("@/apps/montagem/pages/ConsolidadoRepresentantes");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };
// caso do Marcus: comissão 25% = R$ 128,00 → 20% = R$ 102,40; brindes Normal 44→38 e BB 32→28
const r = { faixa:{pct:25, bn:44, bb:32}, vendaLiquida:512, comissao:102.4, comissaoPct:20, descontoRemarcacao:{comissaoPct:5, brindePct:0}, atrasoPct:0, atrasoBrindePct:0, brindeNormal:38, brindeSelect:28 };
const x = dp(r);
t("comissão original 25% · R$ 128,00", x.com && x.com.pctOrig===25 && x.com.orig===128, JSON.stringify(x.com));
t("comissão aplicada 20% · R$ 102,40", x.com.pctAp===20 && x.com.ap===102.4);
t("perda: 5 pontos · R$ 25,60", x.com.pontos===5 && x.com.perda===25.6);
t("brindes Normal 44 → 38 e BB 32 → 28", x.br.linhas[0].orig===44 && x.br.linhas[0].fim===38 && x.br.linhas[1].orig===32 && x.br.linhas[1].fim===28);
t("perda de brindes R$ 10,00", x.br.perda===10 && x.br.linhas[0].perda===6 && x.br.linhas[1].perda===4);
t("total perdido em benefícios R$ 35,60", x.total===35.6, x.total);
// sem penalidade: nada aparece
const semPen = dp({ faixa:{pct:25, bn:44, bb:32}, vendaLiquida:512, comissao:128, comissaoPct:25, descontoRemarcacao:{comissaoPct:0, brindePct:0}, atrasoPct:0, brindeNormal:44, brindeSelect:32 });
t("sem penalidade não mostra nada", !semPen.com && !semPen.br && semPen.total===null);
// registro sem faixa (antigo): nada é inventado
t("registro sem faixa não inventa valores", dp({ vendaLiquida:500, comissao:100 }).total===null);
// só brindes reduzidos (sem perda de comissão)
const so = dp({ faixa:{pct:25, bn:44, bb:32}, vendaLiquida:512, comissao:128, comissaoPct:25, descontoRemarcacao:{comissaoPct:0, brindePct:0}, atrasoPct:0, atrasoBrindePct:10, brindeNormal:40, brindeSelect:29 });
t("só brinde reduzido: sem comissão perdida e total = perda de brindes", !so.com && so.br.pct===10 && so.total===7, JSON.stringify(so));
// não altera o registro
const c = JSON.stringify(r); dp(r); t("não altera o registro gravado", JSON.stringify(r)===c);
console.log("\n"+ok+" ok, "+bad+" falha(s)"); process.exit(bad ? 1 : 0);
