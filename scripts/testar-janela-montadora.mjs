// Teste da janela da montadora (04/12/2026): hoje + 3 dias corridos, data do Brasil, virada de dia e de mês.
import { hojeBrasil, maisDias, naJanelaMontadora } from "../src/apps/montagem/domain/listagem-regras.js";
let falhas = 0;
const ok = (c, t) => { if (!c) { falhas++; console.log("FALHOU:", t); } };
const L = (d) => ({ data: d });
// 04/12: aparece 04, 05, 06, 07; não aparece 08 nem 03
const h = "2026-12-04";
["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"].forEach((d) => ok(naJanelaMontadora(L(d), h), "deve aparecer " + d));
["2026-12-08", "2026-12-03", "2027-01-01"].forEach((d) => ok(!naJanelaMontadora(L(d), h), "deve ficar oculta " + d));
// virada de mês e de ano
ok(maisDias("2026-11-29", 3) === "2026-12-02", "29/11 + 3 = 02/12");
ok(maisDias("2026-12-30", 3) === "2027-01-02", "30/12 + 3 = 02/01");
ok(naJanelaMontadora(L("2027-01-02"), "2026-12-30") && !naJanelaMontadora(L("2027-01-03"), "2026-12-30"), "virada de ano");
ok(maisDias("2028-02-27", 3) === "2028-03-01", "ano bissexto");
// listagem com hora junto na data e sem data
ok(naJanelaMontadora(L("2026-12-07T00:00:00"), h), "data com hora");
ok(naJanelaMontadora({}, h), "sem data continua à vista");
// fuso: 01h UTC de 05/12 ainda é 04/12 no Brasil (UTC-3); 03h UTC já é 05/12
ok(hojeBrasil(Date.UTC(2026, 11, 5, 1, 0)) === "2026-12-04", "01h UTC = 04/12 no Brasil");
ok(hojeBrasil(Date.UTC(2026, 11, 5, 3, 0)) === "2026-12-05", "03h UTC = 05/12 no Brasil");
console.log(falhas ? falhas + " falha(s)" : "OK: janela de 3 dias conferida");
process.exit(falhas ? 1 : 0);
