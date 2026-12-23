// CARTÃO NÃO SOME (23/12/2026, Lucas): tela desatualizada não apaga cartão da Maquininha Banho e dois cartões nunca dividem o mesmo número.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-cartao-nao-some.mjs   (dados inventados; não usa banco)
import { diff, aplicar, juntarSemApagar, cartaoNaoSome, semNumeroRepetido, numerosLivres } from "@/apps/montagem/lib/estado-patch";
import fs from "node:fs";
let falhas = 0; const t = (nome, ok) => { console.log((ok ? "ok   " : "FALHA ") + nome); if (!ok) falhas++; };
const p = (id, rev, valor, o) => Object.assign({ id, rev, valor, data: "2026-12-20", maq: "Getnet", band: "VISA", parc: "1x" }, o);
const nomes = (l) => l.map((x) => x.rev).join(","), unicos = (l) => new Set(l.map((x) => x.id)).size === l.length;
const grava = (g, base, tela, extra) => { const chegou = { mqPassadas: diff(base, tela) }, novo = { mqPassadas: aplicar(g, chegou.mqPassadas), ...((extra && extra.novo) || {}) }; const r = cartaoNaoSome({ mqPassadas: g, ...((extra && extra.guardado) || {}) }, novo, chegou); return { l: novo.mqPassadas, r, novo, chegou }; };
const A = p(1, "Ana", 10), B = p(2, "Bia", 20), B2 = p(2, "Bruna", 25), C = p(3, "Cris", 30), D = p(4, "Duda", 40);

{ const x = grava([A, B, B2, C, D], [A, B, B2], [A, B, B2, p(3, "Eva", 50)]);
  t("o caso real: número repetido faz a tela mandar a lista inteira", !!x.chegou.mqPassadas.$set);
  t("a lista inteira de uma tela atrasada não apaga cartão", nomes(x.l) === "Ana,Bia,Bruna,Cris,Duda");
  t("os números repetidos são arrumados", unicos(x.l) && x.l[1].id === 2 && x.l[2].valor === 25);
  t("o cartão que não entrou é avisado", x.r.corrigiu && x.r.fora.length === 1 && x.r.fora[0].rev === "Eva"); }
{ const x = grava([A, B, C], [A, B], [A, B, p(3, "Eva", 50)]); t("dois lançam ao mesmo tempo: ficam os dois, com números diferentes", nomes(x.l) === "Ana,Bia,Cris,Eva" && unicos(x.l) && x.l[2].id === 3 && x.r.corrigiu); }
{ const x = grava([A, B, C], [A, B], [A, B, p(3, "Eva", 50), p(4, "Fani", 60)]); t("dois cartões novos na mesma gravação: nada se perde", nomes(x.l).split(",").sort().join() === "Ana,Bia,Cris,Eva,Fani" && unicos(x.l)); }
{ const x = grava([A, B, C], [A, B], [A, B, C]); t("o mesmo cartão reenviado não duplica", x.l.length === 3 && !x.r.corrigiu); }
{ const x = grava([A, B], [A, B], [A, B, C]); t("lançar funciona e a tela não é avisada à toa", nomes(x.l) === "Ana,Bia,Cris" && !x.r.corrigiu); }
{ const x = grava([A, B, C], [A, B, C], [A, C]); t("excluir funciona", nomes(x.l) === "Ana,Cris" && !x.r.corrigiu); }
{ const x = grava([A, B], [A, B], [A, { ...B, valor: 22 }]); t("editar o valor funciona", x.l[1].valor === 22 && x.l.length === 2); }
{ const x = grava([A, B], [A, B], [A, { ...B, rev: "Beatriz" }]); t("editar o nome funciona", x.l[1].rev === "Beatriz" && x.l.length === 2); }
{ const g = [A, B, C], op = { $a: { u: [p(3, "Eva", 50)], n: [] } }, novo = { mqPassadas: aplicar(g, op) }; cartaoNaoSome({ mqPassadas: g }, novo, { mqPassadas: op }); t("cartão de outra pessoa não é trocado mesmo sem a marca de novo", nomes(novo.mqPassadas) === "Ana,Bia,Cris,Eva" && unicos(novo.mqPassadas)); }
{ const g = [A, B, B2, C], tela = [A, B, B2], novo = { mqPassadas: juntarSemApagar(g, tela) }; cartaoNaoSome({ mqPassadas: g }, novo, { mqPassadas: tela }); t("tela antiga que manda a lista inteira: nada some", nomes(novo.mqPassadas) === "Ana,Bia,Bruna,Cris"); }
{ const ig = p(5, "Vic", 42), g = [ig, { ...ig, id: 6 }, B, B2], x = grava(g, [ig, { ...ig, id: 6 }, B, B2], [ig, B, B2]); t("dois cartões iguais de verdade continuam sendo dois", x.l.filter((z) => z.rev === "Vic").length === 2); }
{ const x = grava([A, B, B2, C], [A, B, B2], [A, B, B2, p(3, "Eva", 50)], { guardado: { mqFech: { "2026-12": { bruto: 85, liquido: 80 } } }, novo: { mqFech: { "2026-12": { bruto: 105, liquido: 80 } } } }); t("o total do mês segue a lista que ficou", x.novo.mqFech["2026-12"].bruto === 85 && x.novo.mqFech["2026-12"].liquido === 80); }
{ const x = grava([A, B, B2, C], [A, B, B2], [A, B, B2, p(3, "Eva", 50)], { guardado: { mqFech: { "2026-12": { bruto: 99 } } }, novo: { mqFech: { "2026-12": { bruto: 99 } } } }); t("total digitado à mão não muda", x.novo.mqFech["2026-12"].bruto === 99); }
{ const novo = { lancamentos: [] }, r = cartaoNaoSome({}, novo, { lancamentos: { $a: {} } }); t("gravação sem cartão: nada muda", !r.corrigiu && Object.keys(novo).join() === "lancamentos"); }
{ const l = [A, B]; t("lista sem repetição fica como está", semNumeroRepetido(l) === l); }
{ const v = [A, B, C], op = diff([A, B], [A, B, p(3, "Eva", 50)]), r = aplicar(v, numerosLivres(v, op)); t("na tela: cartão ainda não enviado não cobre o que chegou", nomes(r) === "Ana,Bia,Cris,Eva" && unicos(r)); }
const ler = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
t("o servidor usa a proteção na gravação", /cartaoNaoSome\(guardado, novo, chegou\)/.test(ler("src/server/estado-modulo.js")));
t("a tela usa a proteção nas duas junções", (ler("src/apps/montagem/lib/sync-modulos.js").match(/reaplicar\(k, /g) || []).length === 2);
console.log(falhas ? falhas + " falha(s)" : "TUDO CERTO"); process.exit(falhas ? 1 : 0);
