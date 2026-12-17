// JUSTIFICATIVAS, OBSERVAÇÃO E TAMANHOS DA MONTADORA (15/12/2026). Dados INVENTADOS, sem banco e sem rede. Rodar: node scripts/testar-justificativas-montadora.mjs
import { createJiti } from "jiti"; import path from "node:path"; import { fileURLToPath } from "node:url";
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), jiti = createJiti(import.meta.url, { alias: { "@": path.join(raiz, "src") } }), de = (p) => jiti.import(path.join(raiz, "src/apps/montagem/domain/" + p));
const M = await de("motor-kits.js"), O = await de("observacoes-kit.js"), K = await de("composicao-kit.js");
let ok = 0, ruim = 0; const certo = (n, v, x) => { if (v) ok++; else { ruim++; console.log("FALHOU:", n, x === undefined ? "" : JSON.stringify(x)); } };
const X = (o) => ({ sit: "normal", seca: { ciclos: 0 }, enviadas: 60, vendidas: 15, gosto: 1, giroRel: 1, confianca: 0.5, base: 20, recebeu: 0, ...o }), E = (o) => ({ d: 0, at: 20, decisao: "manter", giroKit: 0.25, valor: 10000, valorAtual: 10000, gama: 0.5, delta: 1, liberado: 0, preco: 80, ...o });
const eh = (n, t, x, en, espera) => { const r = M.fraseDoTipo(t, X(x), E(en)); certo(n, r === espera, r); };
eh("vende muito", "aneis", { vendidas: 30, gosto: 1.3 }, { decisao: "aumentar", d: 6 }, "Vende muitos anéis.");
eh("vende bem", "brincos", { vendidas: 18, gosto: 1.12 }, {}, "Vende bem brincos.");
eh("vende pouco", "pulseiras", { vendidas: 5, gosto: 0.8 }, { decisao: "reduzir", d: -4 }, "Vende poucas pulseiras.");
eh("normal", "aneis", { gosto: 0.93 }, {}, "Vende anéis dentro do esperado.");
eh("poucos dados e giro alto", "infantil", { enviadas: 12, vendidas: 4, confianca: 0.1 }, {}, "Vende bem as peças infantis que recebe.");
eh("sem venda há 3 acertos", "conjuntos", { vendidas: 0, gosto: 0.9, seca: { ciclos: 3 } }, {}, "Não vende conjuntos há 3 acertos.");
eh("recebeu e ainda não vendeu", "pulseiras", { vendidas: 0, enviadas: 14, confianca: 0.1, seca: { ciclos: 1 } }, {}, "Ainda não vendeu pulseiras.");
eh("suspensa", "aneis", { sit: "semvenda", zero: true, seca: { ciclos: 4 } }, { decisao: "suspender", d: -20 }, "Não vende anéis há 4 acertos.");
eh("vende bem e reduz: diz o motivo real, o último kit", "brincos", { vendidas: 18, gosto: 1.12 }, { decisao: "reduzir", d: -8, at: 30 }, "Vende bem brincos. O último kit levou demais.");
eh("vende bem e reduz: kit menor", "brincos", { vendidas: 18, gosto: 1.12 }, { decisao: "reduzir", d: -8, at: 30, valorAtual: 15000 }, "Vende bem brincos. O novo kit tem valor menor.");
eh("normal e aumenta por causa das semelhantes", "trios", { giroRel: 1.7 }, { decisao: "aumentar", d: 5, at: 20 }, "Vende trios de argolas dentro do esperado. Revendedoras parecidas vendem bem.");
eh("recebe da suspensa", "colares", { recebeu: 800 }, { decisao: "aumentar", d: 8, liberado: 2000 }, "Vende colares dentro do esperado. Recebe o espaço das categorias sem venda.");
eh("conflito com o que ela disse", "infantil", { conflito: true }, {}, "Ela disse que não vende peças infantis, mas vendeu. Conferir com ela.");
eh("nunca recebeu", "masculino", { sit: "nunca" }, {}, "Ainda não recebeu peças masculinas.");
eh("poucas enviadas", "tornozeleiras", { sit: "pouco" }, {}, "Recebeu poucas tornozeleiras até agora.");
// toda combinação: curta, sem frase genérica e sem dizer "vende bem" como motivo de reduzir
for (const t of M.CATS) for (const g of [0.6, 0.9, 1, 1.1, 1.4]) for (const v of [0, 6, 15, 30]) for (const gr of [0.7, 1, 1.6]) for (const c of [0.1, 0.5]) for (const [dec, at, va] of [["aumentar", 10, 10000], ["reduzir", 32, 10000], ["reduzir", 24, 14000], ["aumentar", 15, 6000], ["manter", 20, 10000]]) {
  const r = M.fraseDoTipo(t, X({ gosto: g, vendidas: v, giroRel: gr, confianca: c, seca: { ciclos: v ? 0 : 3 } }), E({ decisao: dec, at, valorAtual: va }));
  certo("frase limpa", r.length <= 90 && !/tipo|undefined|NaN|\d de cada|%/.test(r) && r.split(". ").length <= 2, r);
  if (dec === "reduzir" && /^Vende (bem|muit)/.test(r)) certo("reduzir explica quando vende bem", /demais|valor menor|parecidas vendem pouc/.test(r), [t, g, v, gr, r]);
  if (dec === "aumentar" && /^(Não vende|Vende pouc|Vendeu pouc)/.test(r)) certo("aumentar explica quando vende pouco", /levou pouc|valor maior|parecidas vendem bem/.test(r), [t, g, v, gr, r]); }
// ---------- observação ----------
const cat = (x) => O.observacoesLiterais(x).trechos.map((y) => y.categoriaId), geral = "Gostaria de mais chokers, colares de letras, mais opções infantil menina e menino se tiver corrente, e piercing fake de orelha, pingente e tornozeleira, mais sacolas de Natal e conjuntos e flanelas se possível";
certo("pedido geral que cita infantil fica só nas gerais", JSON.stringify(cat(geral)) === "[null]", cat(geral)); certo("texto igual ao que ela escreveu", O.observacoesLiterais(geral).trechos[0].texto === geral);
[["Pulseira infantil com bolinhas", "infantil"], ["Peças infantis não vendo", "infantil"], ["Colar infantil com pingente", "infantil"], ["Corrente masculina grossa", "masculino"], ["Trio de argolas pequenas", "trios"], ["Anéis solitários", "aneis"], ["Peças modernas", null]].forEach(([x, c]) => certo("observação: " + x, cat(x).every((y) => y === c), cat(x)));
// ---------- tamanhos ----------
const d = K.distribuicaoAneis({ min: 17, max: 17 }, { ouro: 4, prata: 3 }, [{ tam: "12", qtd: 1 }, { tam: "18", qtd: 2 }, { tam: "14", qtd: 1 }, { tam: "Sem tamanho", qtd: 3 }], null, false);
certo("tamanhos mais vendidos: o vendido, em ordem, sem 'outros'", JSON.stringify(d.maisVendidos) === '[{"tam":"18","qtd":2},{"tam":"12","qtd":1},{"tam":"14","qtd":1}]', d.maisVendidos);
certo("sem venda com tamanho: nada", !K.distribuicaoAneis({ min: 5, max: 5 }, null, [], null, false).maisVendidos);
console.log(ruim ? ruim + " FALHARAM, " + ok + " certos" : "TUDO CERTO: " + ok + " verificações"); process.exit(ruim ? 1 : 0);
