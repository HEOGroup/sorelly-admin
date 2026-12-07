// Teste da validade da conta temporária (domain/validade-conta.js) com datas sintéticas. Roda: node --import ./scripts/lib/alias-src.mjs scripts/testar-validade-conta.mjs
import { calcularValidade, contaTempVenceu, rotuloVence, rotuloCurto, resolverContaRep, duracaoDe, ehDiaUtil } from "@/apps/montagem/domain/validade-conta";
import { dpReduz, dpAplicarMaquininhas } from "@/apps/montagem/domain/direcionar-pix";
let falhas = 0;
const ok = (c, t) => { if (c) console.log("ok:", t); else { console.log("FALHOU:", t); falhas++; } };
// hora de Brasília (UTC-3) → ms
const br = (iso, h = 12, min = 0) => { const [a, m, d] = iso.split("-").map(Number); return Date.UTC(a, m - 1, d, h + 3, min); };
const ate = (dur, iso, h) => calcularValidade(dur, br(iso, h)).ate;

ok(ate("dia8", "2026-12-07", 15) === "2026-12-08", "segunda 15h, próximo dia: terça 8h");
ok(calcularValidade("dia8", br("2026-12-07", 15)).ateTs === br("2026-12-08", 8), "o instante é 8h de Brasília (11h UTC)");
ok(ate("dia8", "2026-12-08", 6) === "2026-12-09" && ate("dia8", "2026-12-08", 20) === "2026-12-09", "antes e depois das 8h: sempre o dia seguinte");
ok(ate("dia8", "2026-12-11", 10) === "2026-12-12", "próximo dia não depende do dia da semana (sexta vai para sábado 8h)");
ok(ate("util8", "2026-12-11", 15) === "2026-12-14", "sexta, próximo dia útil: segunda 8h");
ok(ate("util8", "2026-12-12", 15) === "2026-12-14" && ate("util8", "2026-12-13", 9) === "2026-12-14", "sábado e domingo: segunda 8h");
ok(ate("util8", "2026-11-01", 10) === "2026-11-03" && ate("util8", "2026-10-30", 10) === "2026-11-03", "segunda 02/11 é feriado (Finados): sexta e domingo vão para terça");
ok(ate("util8", "2026-04-20", 10) === "2026-04-22", "feriado na terça (Tiradentes), configurado na segunda: quarta 8h");
ok(ate("util8", "2027-02-05", 10) === "2027-02-10", "sequência de feriados (Carnaval segunda e terça): sexta vai para quarta");
ok(ate("util8", "2026-12-24", 10) === "2026-12-28", "véspera de Natal (quinta): sexta 25 é feriado, vai para segunda 28");
ok(ate("dia8", "2026-12-31", 22) === "2027-01-01" && ate("util8", "2026-12-31", 22) === "2027-01-04", "virada de ano: dia seguinte 01/01; dia útil 04/01 (01/01 feriado, 02 e 03 fim de semana)");
ok(ehDiaUtil("2027-01-02") === false && ehDiaUtil("2027-01-04") === true, "02/01/2027 é sábado e 04/01 é dia útil");
ok(ate("dia8", "2026-12-31", 10) === "2027-01-01" && ate("dia8", "2026-02-28", 10) === "2026-03-01", "virada de mês");
// fuso: 02h UTC de 08/12 ainda é 07/12 23h em Brasília
ok(calcularValidade("dia8", Date.UTC(2026, 11, 8, 2, 0)).ate === "2026-12-08", "fuso de Brasília: 23h de 07/12 conta como 07/12");
// Fixo
const fixo = calcularValidade("fixo", br("2026-12-07"));
ok(fixo.ateTs === 0 && fixo.ate === "" && !contaTempVenceu(fixo, Date.UTC(2100, 0, 1)), "Fixo não vence por tempo");
// vencimento
const v = { duracao: "dia8", ...calcularValidade("dia8", br("2026-12-07", 15)) };
ok(!contaTempVenceu(v, br("2026-12-08", 7, 59)) && contaTempVenceu(v, br("2026-12-08", 8, 0)), "vale até 07h59; vence às 8h em ponto");
ok(!contaTempVenceu({}, br("2026-12-08")) && !contaTempVenceu(null) && !contaTempVenceu({ conta: "x" }), "sem conta temporária ativa não vence nada");
// formato antigo: só ate (data). Continua como era e não vira Fixo
const antigo = { ate: "2026-12-06" };
ok(contaTempVenceu(antigo, br("2026-12-07", 9)) && !contaTempVenceu(antigo, br("2026-12-06", 23)), "data antiga: vale o dia inteiro e vence no seguinte");
ok(duracaoDe(antigo) === "" && rotuloVence(antigo) === "06/12/2026", "data antiga não vira Fixo e mantém o texto de data");
ok(rotuloVence({ duracao: "dia8", ...calcularValidade("dia8", br("2026-12-07", 15)) }) === "terça-feira, 08/12, 8h", "texto do vencimento efetivo");
ok(rotuloVence({ duracao: "util8", ...calcularValidade("util8", br("2026-12-07", 15)) }) === "terça-feira, 08/12, 8h" && rotuloVence(fixo) === "Fixo", "texto do dia útil e do Fixo");

// ── conta fixa x conta temporária (07/12/2026)
const t1 = { destinoId: "T", conta: "c1", ...calcularValidade("dia8", br("2026-12-07", 15)) };
ok(resolverContaRep("F", { temp: t1 }, br("2026-12-07", 16)).id === "T" && resolverContaRep("F", { temp: t1 }, br("2026-12-07", 16)).origem === "temporaria", "temporária válida substitui a fixa");
ok(resolverContaRep("F", { temp: t1, conta: "fx" }, br("2026-12-08", 8)).id === "F" && resolverContaRep("F", { temp: t1, conta: "fx" }, br("2026-12-08", 8)).conta === "fx", "vencida: volta à conta fixa");
ok(resolverContaRep("F", { temp: { destinoId: "T", ...calcularValidade("fixo", br("2026-12-07")) } }, Date.UTC(2100, 0, 1)).id === "T", "temporária com duração Fixo não vence (e a conta fixa não muda)");
ok(resolverContaRep("F", {}, br("2026-12-07")).id === "F" && resolverContaRep("", {}, br("2026-12-07")).id === "", "sem temporária: vale a fixa; sem fixa: nada");
ok(resolverContaRep("A", { ate: "2026-12-06" }, br("2026-12-07")).vencida === true, "formato antigo (data na conta marcada) vencido continua caindo na maquininha");
ok(rotuloCurto({ duracao: "dia8", ...calcularValidade("dia8", br("2026-12-07", 15)) }, br("2026-12-07", 16)) === "Amanhã · 8h", "texto curto: Amanhã · 8h");
ok(rotuloCurto({ duracao: "util8", ...calcularValidade("util8", br("2026-12-11", 15)) }, br("2026-12-11", 16)) === "Segunda · 8h" && rotuloCurto({ duracao: "fixo" }) === "Fixo", "texto curto: Segunda · 8h e Fixo");
// conta fixa manual: persistência isolada pelo redutor do Direcionar (nenhum dado real)
let est = { dp: { pix: [], regras: [], contasRep: {}, contasRepExtra: {} } };
const roda = (a) => { const r = dpReduz(est, Object.assign({ type: "DP", por: "Teste" }, a)); if (r.patch && r.patch.dp) est = Object.assign({}, est, { dp: r.patch.dp }); return r; };
roda({ op: "fixa_manual", rep: "Jessica Tobias", destinoId: "D1", conta: "Itaú" });
ok(est.dp.contasRep["Jessica Tobias"] === "D1" && est.dp.contasRepExtra["Jessica Tobias"].origem === "manual" && est.dp.contasRepExtra["Jessica Tobias"].auto === false && est.dp.contasRepExtra["Jessica Tobias"].conferida === true, "representante sem equipamento recebe conta fixa manual (origem manual, conferida)");
roda({ op: "fixa_extra", rep: "Jessica Tobias", patch: { temp: { destinoId: "D2", conta: "", ...calcularValidade("dia8", br("2026-12-07")) } } });
ok(est.dp.contasRepExtra["Jessica Tobias"].temp.destinoId === "D2" && est.dp.contasRep["Jessica Tobias"] === "D1", "temporária fica à parte e não troca a fixa");
roda({ op: "fixa_extra", rep: "Jessica Tobias", patch: { temp: null } });
ok(est.dp.contasRepExtra["Jessica Tobias"].origem === "manual" && est.dp.contasRep["Jessica Tobias"] === "D1", "limpar a temporária preserva a fixa manual");
roda({ op: "fixa_manual", rep: "Jessica Tobias", destinoId: "" });
ok(!est.dp.contasRep["Jessica Tobias"] && !est.dp.contasRepExtra["Jessica Tobias"], "retirar a manual limpa o registro");
// manual não é sobrescrita pela aplicação automática; temporária sobrevive à reaplicação
const cp = { destinos: [{ id: "N59", ativo: true, nome: "CNPJ 59", tipo: "CNPJ", cnpjId: "59" }, { id: "D1", ativo: true, nome: "Fornecedor X", tipo: "FORNECEDOR" }] };
const lp = { vinculos: [{ representante: "Ana", maquininhaId: "M1" }, { representante: "Bia", maquininhaId: "M1" }], meios: [{ id: "M1", nome: "Maq", cnpjId: "59", tipo: "MAQUININHA" }] };
const base = { cp, lp, dp: { pix: [], regras: [], contasRep: { Ana: "D1" }, contasRepExtra: { Ana: { origem: "manual", auto: false, conferida: true, conta: "" }, Bia: { temp: { destinoId: "D1" } } } } };
const ap = dpAplicarMaquininhas(base).dp;
ok(ap.contasRep.Ana === "D1" && ap.contasRepExtra.Ana.origem === "manual", "conta fixa manual não é sobrescrita ao recarregar");
ok(ap.contasRep.Bia === "N59" && ap.contasRepExtra.Bia.auto === true && ap.contasRepExtra.Bia.temp.destinoId === "D1", "derivada da maquininha aplicada e conta temporária preservada");
console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTODOS OS TESTES PASSARAM");
process.exit(falhas ? 1 : 0);
