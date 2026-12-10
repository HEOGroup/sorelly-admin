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
// 08/12/2026 (direção): sem acerto, a venda do app (>= mínimo) é a base do kit
t("0 acertos + app 800: a venda do app vira a base, sem inventar zero", r.novo === true && r.fonte === "app" && r.media === 800 && r.sugerido === 5000 && r.n === 1 && r.acertos.length === 0, r);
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
t("0 acertos + app 900: usa a venda do app (08/12/2026)", r.novo === true && r.app.usado === true && r.app.valor === 900 && r.fonte === "app" && r.sugerido === 5000, r);
r = calculoMediaKit([{ d: "2026-11-28", v: 0 }, ...A(1500)], null, cfg);
t("acerto zerado não conta; app sem informação não entra", r.n === 1 && r.media === 1500 && r.app.valor === null && r.app.usado === false, r);

// 02/12/2026: venda do app já dentro de um acerto fechado, histórico incompleto e valores usados (kit.vendas)
r = calculoMediaKit(A(1000, 2000, 3000), 900, cfg, { appAcerto: "2026-11-28" });
t("app com acerto do ciclo = último acerto fechado: já está no acerto, não entra de novo", r.app.usado === false && r.app.motivo === "ja-fechado" && r.n === 3 && r.media === 2000, r);
r = calculoMediaKit(A(1000, 2000, 3000), 900, cfg, { appAcerto: "2026-12-26" });
t("app com acerto do ciclo depois do último acerto: entra", r.app.usado === true && r.n === 4 && r.media === (900 + 1000 + 2000 + 3000) / 4, r);
r = calculoMediaKit(A(1000, 2000, 3000), 900, cfg, { appEm: "2026-11-20T10:00:00Z" });
t("app sem data de acerto e última venda antes do último acerto: já fechado", r.app.motivo === "ja-fechado" && r.n === 3, r);
r = calculoMediaKit(A(1000, 2000), 100, cfg, { histCompleto: false });
t("histórico incompleto com 2 acertos: marca incompleto, média dos 2 só para mostrar", r.histIncompleto === true && r.novo === false && r.n === 2 && r.media === 1500, r);
r = calculoMediaKit([], 100, cfg, { histCompleto: false });
t("histórico incompleto sem acertos: NÃO é kit novo, sem sugestão", r.histIncompleto === true && r.novo === false && r.sugerido === null, r);
r = calculoMediaKit(A(1000, 2000, 3000, 4000), 100, cfg, { histCompleto: false });
t("histórico incompleto com 4 acertos: não importa, conta normal", r.histIncompleto === false && r.n === 4, r);
r = calculoMediaKit(A(1000, 2000, 3000, 4000), 800, cfg);
t("valores = o que entrou na média, do mais novo para o mais antigo", JSON.stringify(r.valores) === JSON.stringify([800, 1000, 2000, 3000]), r);

// VIRADA DO ANO: a base da média (ultimasVendasDaMedia, servidor) pega acertos do ano anterior dentro da janela de 12 meses
const { ultimasVendasDaMedia } = await jiti.import("@/server/vendas-brinde");
const dia = (n) => { const d = new Date(Date.now() - n * 86400000); return d.toISOString().slice(0, 10); };
const ano = (iso) => iso.slice(0, 4);
const base = [{ data: dia(10), valor: 1500 }, { data: dia(40), valor: 1200 }, { data: dia(300), valor: 900 }, { data: dia(350), valor: 1100 }, { data: dia(380), valor: 5000 }, { data: dia(40), valor: 300 }, { data: dia(70), valor: 0 }, { data: dia(100), valor: 800, vendedor: "EK" }];
const u4 = ultimasVendasDaMedia(base, 4);
t("4 últimos acertos em 12 meses: junta o mesmo dia, tira dia zerado, Leilão e o de 13 meses", u4.length === 4 && u4[1].v === 1500 && u4[3].d === dia(350) && !u4.some((x) => x.v === 5000), u4);
t("o 4º acerto é do ano anterior quando a janela atravessa a virada (" + ano(dia(350)) + " x " + ano(dia(0)) + ")", ano(dia(350)) < ano(dia(0)) ? ano(u4[3].d) === ano(dia(350)) : true, u4);

// MESMO RESULTADO: valor automático (reducer KIT_COND_NUMS) = sugestão da ficha (calculoMediaKit) com a mesma entrada
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const cfgR = Object.assign({}, cfg, { limiteAnaliseVendas: 20000, valorAutomatico: true });
const entrada = { acertos: [{ d: "2026-10-30", v: 1534 }, { d: "2026-09-30", v: 2076 }, { d: "2026-08-31", v: 1152 }], vendaApp: 1834, info: { appAcerto: "2026-12-02", histCompleto: true } };
const est = { cfg: cfgR, listagens: [{ id: "L1", data: "2099-12-02", rep: "Teste" }], kits: [{ id: "K1", lid: "L1", rev: "Teste", codRev: "000001", tipoKit: "acerto_kit", status: "semvalor", valor: null, vendas: [], cond: { condBuscaEm: "x", condRegra: 2 } }], usuario: "x" };
let s2; try { s2 = reducer(est, { type: "KIT_COND_NUMS", kitId: "K1", conds: [], media: entrada }); } catch (x) { s2 = { erro: x.message }; }
const kR = s2 && s2.kits ? s2.kits[0] : {}, cF = calculoMediaKit(entrada.acertos, entrada.vendaApp, cfgR, entrada.info);
t("valor automático = valor da ficha (" + kR.valor + " = " + cF.sugerido + "), média " + cF.media, kR.valor === cF.sugerido && kR.defAuto === true && JSON.stringify(kR.vendas) === JSON.stringify(cF.valores) && kR.cond.mediaRegra === 4, s2.erro || kR);
const est2 = JSON.parse(JSON.stringify(est)); est2.kits[0].valor = 9000; est2.kits[0].status = "pendente"; est2.kits[0].manual = true;
s2 = reducer(est2, { type: "KIT_COND_NUMS", kitId: "K1", conds: [], media: entrada });
t("valor manual já definido não muda", s2.kits[0].valor === 9000 && s2.kits[0].manual === true, s2.kits[0]);
const est3 = JSON.parse(JSON.stringify(est)); est3.kits[0].cond.valorBuscaEm = "antes"; est3.kits[0].vendas = [1534, 2076, 1152];
s2 = reducer(est3, { type: "KIT_COND_NUMS", kitId: "K1", conds: [], media: entrada });
// 07/12/2026 (Marcus: "o valor do kit é automático"): antes ficava sem valor para sempre ("Aguardando valor do kit"); agora recebe o valor da ficha e vai para a fila
t("kit sem valor com base antiga: recebe o valor da ficha e sai de semvalor", s2.kits[0].valor === cF.sugerido && s2.kits[0].status === "pendente" && s2.kits[0].defAuto === true && JSON.stringify(s2.kits[0].vendas) === JSON.stringify(cF.valores), s2.kits[0]);
const est4 = JSON.parse(JSON.stringify(est));
s2 = reducer(est4, { type: "KIT_COND_NUMS", kitId: "K1", conds: [], media: Object.assign({}, entrada, { acertos: entrada.acertos.slice(0, 2), info: { histCompleto: false } }) });
t("histórico incompleto: valor fica para a supervisão", s2.kits[0].valor === null && s2.kits[0].cond.histIncompleto === true, s2.kits[0]);
// 02/12/2026 (Marcus: "Atualizar os 27"): valor AUTOMÁTICO da regra antiga passa para a regra de 4 acertos; manual e acima do limite não mudam
const velho = () => { const x = JSON.parse(JSON.stringify(est)); Object.assign(x.kits[0], { status: "precond", valor: 10000, defAuto: true, manual: false, vendas: [1534, 2076, 1152] }); x.kits[0].cond.valorBuscaEm = "antes"; return x; };
s2 = reducer(velho(), { type: "KIT_COND_NUMS", kitId: "K1", conds: [], media: entrada });
t("automático antigo R$ 10.000,00 vira o da ficha (" + cF.sugerido + ") e guarda o anterior", s2.kits[0].valor === cF.sugerido && s2.kits[0].cond.valorAntes === 10000 && s2.kits[0].cond.mediaRegra === 4 && s2.kits[0].status === "precond", s2.kits[0]);
const s3 = reducer(s2, { type: "KIT_COND_NUMS", kitId: "K1", conds: [], media: Object.assign({}, entrada, { vendaApp: 50 }) });
t("depois de atualizado, não recalcula de novo", s3.kits[0].valor === cF.sugerido, s3.kits[0]);
const vm = velho(); vm.kits[0].manual = true;
s2 = reducer(vm, { type: "KIT_COND_NUMS", kitId: "K1", conds: [], media: entrada });
t("valor manual não muda", s2.kits[0].valor === 10000 && !s2.kits[0].cond.valorAntes, s2.kits[0]);
const va = velho(); va.cfg.limiteAnaliseVendas = 1000;
s2 = reducer(va, { type: "KIT_COND_NUMS", kitId: "K1", conds: [], media: entrada });
t("média acima do limite de análise: não muda", s2.kits[0].valor === 10000, s2.kits[0]);
const vi = velho(); vi.kits[0].valor = cF.sugerido;
s2 = reducer(vi, { type: "KIT_COND_NUMS", kitId: "K1", conds: [], media: entrada });
t("mesmo valor: só renova a base, sem valorAntes", s2.kits[0].valor === cF.sugerido && !s2.kits[0].cond.valorAntes && s2.kits[0].cond.mediaRegra === 4, s2.kits[0]);
console.log(ok + " de " + (ok + bad));
process.exit(bad ? 1 : 0);
