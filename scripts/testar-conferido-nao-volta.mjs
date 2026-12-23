// CONFERIDO NÃO VOLTA (23/12/2026, Lucas): tela desatualizada não tira a conferência de um pagamento; só o botão Desfazer conferência tira.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-conferido-nao-volta.mjs   (dados inventados; não usa banco)
import { diff, aplicar, juntarSemApagar, conferidoNaoVolta } from "@/apps/montagem/lib/estado-patch";
import { pfReduz } from "@/apps/montagem/domain/pf";
import fs from "node:fs";
let falhas = 0; const t = (nome, ok) => { console.log((ok ? "ok   " : "FALHA ") + nome); if (!ok) falhas++; };
const C = { em: "2026-12-23", por: "Ana", antes: "Conferido · R$ 100,00" }, D = { em: "2026-12-23", por: "Ana", antes: "Conferência desfeita · R$ 100,00" };
const la = (o) => Object.assign({ id: 1, fornId: 2, revendedora: "Fulana", valor: 100, origemPix: "p1#0", conferido: false, conferidoEm: "", aguardaComp: true, arqData: "" }, o);
const conf = (o) => la(Object.assign({ conferido: true, conferidoEm: "2026-12-23", hist: [C], aguardaComp: false, arqData: "/api/arquivo/a" }, o));
const grava = (g, base, tela, inteira) => { const novo = { lancamentos: inteira ? juntarSemApagar(g, tela) : aplicar(g, diff(base, tela)) }, r = conferidoNaoVolta({ lancamentos: g }, novo, "lancamentos"); return { l: novo.lancamentos, r }; };

{ const x = grava([conf()], [la()], [la({ aguardaComp: false, arqData: "/api/arquivo/a" })]);
  t("tela antiga completando o comprovante: segue conferido", x.r.length === 1 && x.l[0].conferido === true && x.l[0].conferidoEm === "2026-12-23");
  t("o registro de quem conferiu fica", x.l[0].hist.length === 1 && x.l[0].hist[0].por === "Ana"); }
{ const x = grava([conf()], [la()], [la({ obs: "nova", hist: [{ antes: "outra linha" }] })]); t("o resto que a tela mandou entra", x.l[0].obs === "nova" && x.l[0].hist.length === 2 && x.l[0].conferido); }
{ const x = grava([conf()], null, [la()], true); t("tela que manda a lista inteira: segue conferido", x.l[0].conferido === true); }
{ const x = grava([conf()], [conf()], [conf({ conferido: false, conferidoEm: "", hist: [C, D] })]); t("Desfazer conferência funciona", !x.r.length && x.l[0].conferido === false); }
{ const g = conf({ hist: [C, D, C] }); let x = grava([g], [la({ hist: [C, D] })], [la({ hist: [C, D], arqData: "x" })]); t("conferido de novo depois de desfeito: cópia velha não tira", x.l[0].conferido === true && x.l[0].hist.length === 3);
  x = grava([g], [g], [Object.assign({}, g, { conferido: false, hist: [C, D, C, D] })]); t("desfazer pela segunda vez funciona", x.l[0].conferido === false); }
{ const x = grava([la()], [la()], [conf()]); t("conferir continua funcionando", !x.r.length && x.l[0].conferido === true); }
{ const x = grava([conf({ auto: true })], [conf({ auto: true })], [la({ auto: true })]); t("crédito automático segue a regra dele", !x.r.length); }
{ const x = grava([conf({ origemPix: undefined })], [], [la({ origemPix: undefined, fornId: 9, revendedora: "Beltrana" })]); t("outro pagamento com o mesmo número não herda a conferência", !x.r.length && x.l[0].conferido === false); }
{ const x = grava([conf(), la({ id: 2 })], [conf(), la({ id: 2 })], [la({ id: 2 })]); t("estorno (apagar) funciona", !x.r.length && x.l.length === 1 && x.l[0].id === 2); }
{ // o botão de verdade: a operação da tela deixa a marca que o servidor procura
  const pf = { lancamentos: [conf()], pedidos: [], fornecedores: [], mqPassadas: [], mqFech: {}, mqDist: {}, mqBaixas: [], acertos: {}, seq: {} };
  let r = null; try { r = pfReduz({ pf }, { op: "lanc_conferido", id: 1, por: "Ana" }).patch.pf; } catch (e) { console.log(e.message); }
  const x = r && grava(pf.lancamentos, pf.lancamentos, r.lancamentos); t("botão Desfazer da tela passa pelo servidor", !!x && !x.r.length && x.l.find((z) => z.id === 1).conferido === false); }
t("o servidor usa a proteção na gravação", /conferidoNaoVolta\(guardado, novo, "lancamentos"\)/.test(fs.readFileSync(new URL("../src/server/estado-modulo.js", import.meta.url), "utf8")));
console.log(falhas ? falhas + " falha(s)" : "TUDO CERTO"); process.exit(falhas ? 1 : 0);
