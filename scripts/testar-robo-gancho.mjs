// Teste do gancho da leitura imediata e do texto da barra do robô. Sem banco, sem IA, sem rede.
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-robo-gancho.mjs
const G = await import("@/server/robo-comprovantes-gancho");
const B = await import("@/apps/montagem/components/robo-comprovantes-barra");
let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) ok++; else { falha++; console.log("FALHOU:", nome, extra !== undefined ? JSON.stringify(extra) : ""); } };
const lf = (id, arqs) => ({ id, linhas: [{ tipo: "pagamento", forma: "pix", partes: arqs.map((a) => ({ valor: 1, comprovante: a ? { url: "/api/arquivo/" + a, nome: a } : undefined })) }] });
const guard = { lf_A: lf("A", ["ar_1.jpg"]), lf_B: lf("B", ["ar_2.pdf"]) };
t("anexo novo em lançamento existente dispara a leitura", G.arqsNovosDe(guard, { lf_A: lf("A", ["ar_1.jpg", "ar_3.jpg"]) }).join() === "ar_3.jpg");
t("comprovante substituído (id novo) dispara", G.arqsNovosDe(guard, { lf_B: lf("B", ["ar_9.pdf"]) }).join() === "ar_9.pdf");
t("mesmo comprovante regravado não dispara (sem custo repetido)", G.arqsNovosDe(guard, { lf_A: lf("A", ["ar_1.jpg"]) }).length === 0);
t("lançamento novo com comprovante dispara", G.arqsNovosDe(guard, { lf_C: lf("C", ["ar_5.jpg"]) }).join() === "ar_5.jpg");
t("chave que não é lançamento não dispara", G.arqsNovosDe(guard, { rc_ultima: { x: 1 }, dp_x: { comprovante: { url: "/api/arquivo/ar_7.jpg" } } }).length === 0);
t("parte sem comprovante não dispara", G.arqsNovosDe(guard, { lf_A: lf("A", [null]) }).length === 0);
t("o mesmo arquivo em duas partes conta uma vez", G.arqsNovosDe({}, { lf_Z: lf("Z", ["ar_4.jpg", "ar_4.jpg"]) }).length === 1);
t("sem guardado não quebra", G.arqsNovosDe(undefined, { lf_Z: lf("Z", ["ar_4.jpg"]) }).length === 1 && G.arqsNovosDe(guard, undefined).length === 0);
// agendar fora da Vercel e sem arquivos: não faz nada e não quebra
G.agendarLeituraImediata([], "x"); t("agendar vazio não faz nada", true);
// barra
const agora = Date.parse("2026-12-20T15:30:00-03:00");
const est = (o) => Object.assign({ cfg: { ligado: true }, iaDisponivel: true, emAndamento: false, ultima: { ts: Date.parse("2026-12-20T12:01:00-03:00"), itensTotal: 3, restamSemLeitura: 2 } }, o || {});
t("barra: ativo, última execução e pendentes somados", B.resumoRobo(est(), agora).texto === "Robô de comprovantes ativo · última execução hoje 12:01 · 5 pendentes", B.resumoRobo(est(), agora));
t("barra: um pendente no singular", /1 pendente$/.test(B.resumoRobo(est({ ultima: { ts: agora, itensTotal: 1, restamSemLeitura: 0 } }), agora).texto));
t("barra: desligado", B.resumoRobo(est({ cfg: { ligado: false } }), agora).sit === "desligado");
t("barra: sem IA configurada", B.resumoRobo(est({ iaDisponivel: false }), agora).sit === "sem leitura por IA");
t("barra: nunca executou", /ainda não executou/.test(B.resumoRobo(est({ ultima: null }), agora).texto));
t("barra: erro da última execução aparece", B.resumoRobo(est({ ultima: { ts: agora, erro: "falhou" } }), agora).sit === "com erro");
t("barra: dia anterior mostra a data", /19\/12 17:00/.test(B.resumoRobo(est({ ultima: { ts: Date.parse("2026-12-19T17:00:00-03:00") } }), agora).texto));
t("barra: sem estado, nada", B.resumoRobo(null) === null);
console.log("ok " + ok + ", falhas " + falha); process.exit(falha ? 1 : 0);
