// TESTE (01/12/2026): valor do acerto por peça vendida (domain/pecas-vendidas.js › acertoPorPeca). Dados INVENTADOS, tudo em memória, não grava nada.
// Uso: node scripts/testar-acerto-por-peca.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { acertoPorPeca } = await jiti.import("@/apps/montagem/domain/pecas-vendidas");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };
const L = (codigo, qtd, valor, cat) => ({ codigo, qtd, valor, total: Math.round(qtd*valor*100)/100, cat: cat || "Semijoias", conds: ["1"], desc: "" });
const pvx = (linhas, mats) => ({ estado: "ok", linhas, materiaisLinhas: mats || [], pecas: linhas.reduce((s, l) => s+l.qtd, 0) });

// 1) exemplo do pedido: comissão de 35%
let a = acertoPorPeca(pvx([L("A1480022", 1, 96), L("A1887021", 1, 88), L("A2240016", 1, 48)], [L("MU0090", 1, 20, "Materiais de apoio")]), { comissaoPct: 35, vendaBruta: 232, vendaLiquida: 232, valorAcerto: 150.8 });
t("96,00 a 35% = 62,40", a.linhas[0].acerto === 62.4, a.linhas[0].acerto);
t("88,00 a 35% = 57,20", a.linhas[1].acerto === 57.2, a.linhas[1].acerto);
t("48,00 a 35% = 31,20", a.linhas[2].acerto === 31.2, a.linhas[2].acerto);
t("material cobrado integral (20,00)", a.materiaisLinhas[0].acerto === 20, a.materiaisLinhas[0].acerto);
t("total do acerto das peças = 150,80", a.acerto === 150.8, a.acerto);
t("confere com o acerto gravado", a.confere === true, a.dif);

// 2) quantidade maior que 1 e comissão diferente (25%), arredondamento em centavos
a = acertoPorPeca(pvx([L("P1", 3, 33.33), L("P2", 2, 19.9)]), { comissaoPct: 25, vendaBruta: 139.77, vendaLiquida: 139.77, valorAcerto: 104.83 });
t("3 x 33,33 a 25% = 74,99 (centavos)", a.linhas[0].acerto === 74.99, a.linhas[0].acerto);
t("2 x 19,90 a 25% = 29,85", a.linhas[1].acerto === 29.85, a.linhas[1].acerto);
t("confere dentro dos centavos", a.confere === true, a.dif);

// 3) comissão 0% (sem comissão): acerto = valor da peça
a = acertoPorPeca(pvx([L("P1", 1, 50)]), { comissaoPct: 0, vendaBruta: 50, vendaLiquida: 50, valorAcerto: 50 });
t("comissão 0%: acerto igual ao valor", a.linhas[0].acerto === 50 && a.confere === true);

// 4) troca e garantia mudam a venda líquida e NÃO são rateadas: a conferência tira o efeito
a = acertoPorPeca(pvx([L("P1", 1, 100), L("P2", 1, 100)]), { comissaoPct: 40, vendaBruta: 200, vendaLiquida: 170, valorAcerto: 102 });   // -30 de troca/garantia: 170 x 60% = 102
t("soma das peças = 120 (sem rateio da troca)", a.acerto === 120, a.acerto);
t("esperado = 102 + 30 x 60% = 120", a.esperado === 120, a.esperado);
t("confere mesmo com troca e garantia", a.confere === true, a.dif);
t("ajuste informado (-30)", a.ajuste === -30, a.ajuste);

// 5) diverge de verdade: aparece a diferença, sem esconder
a = acertoPorPeca(pvx([L("P1", 1, 100)]), { comissaoPct: 35, vendaBruta: 100, vendaLiquida: 100, valorAcerto: 70 });
t("diverge quando o gravado é outro (65,00 x 70,00)", a.confere === false && a.dif === -5, a.dif);

// 6) sem comissão gravada: indisponível, sem inventar valor
a = acertoPorPeca(pvx([L("P1", 1, 100)]), { vendaBruta: 100 });
t("sem comissão gravada: indisponível e sem valor", a.disponivel === false && a.linhas[0].acerto === null && a.acerto === null);
a = acertoPorPeca({ estado: "semBip", linhas: [] }, { comissaoPct: 35 });
t("sem bipagem: indisponível", a.disponivel === false);

console.log("\n"+ok+" ok, "+bad+" falha(s)"); process.exit(bad ? 1 : 0);
