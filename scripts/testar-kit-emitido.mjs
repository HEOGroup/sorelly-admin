// Teste isolado: KIT EMITIDO NA DEVMASTER = KIT FEITO e fila da montadora só de hoje até hoje + 3 (07/12/2026).
// Roda as funções puras (domain/kit-emitido.js), o reducer e a trava do servidor EM MEMÓRIA: sem banco, sem rede, sem DevMaster, sem kit real.
// Os códigos e condicionais abaixo copiam os casos reais conferidos em 07/12/2026 (Kaylane 098519, Vanessa sem condicional nova), só para o teste.
// Rodar: node scripts/testar-kit-emitido.mjs
import { register } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url)), src = path.join(aqui, "..", "src");
const hooks = `
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const SRC = ${JSON.stringify(src)};
const tenta = (p) => [p, p + ".js", path.join(p, "index.js")].find((x) => { try { return fs.statSync(x).isFile(); } catch { return false; } });
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) { const f = tenta(path.join(SRC, spec.slice(2))); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  else if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL && ctx.parentURL.startsWith("file:")) { const f = tenta(path.resolve(path.dirname(new URL(ctx.parentURL).pathname.replace(/^\\/([A-Za-z]:)/, "$1")), spec)); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  return next(spec, ctx);
}`;
register("data:text/javascript," + encodeURIComponent(hooks), import.meta.url);
globalThis.window = globalThis.window || undefined;
globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };

const imp = (p) => import(pathToFileURL(path.join(src, p)).href);
const ke = await imp("apps/montagem/domain/kit-emitido.js");
const { reducer } = await imp("apps/montagem/state/reducer.js");
const { inicial } = await imp("apps/montagem/state/store.js");
const { protegerMontagem } = await imp("server/trava-montagem.js");

let falhas = 0, total = 0;
const confere = (nome, ok, extra) => { total++; if (!ok) { falhas++; console.log("FALHOU: " + nome + (extra ? " (" + extra + ")" : "")); } };

const HOJE = "2026-12-07";
const L = (id, data) => ({ id, data, rep: "Rep " + id, horario: "10:00" });
const listagens = [L("l01", "2026-12-01"), L("l02", "2026-12-02"), L("l07", HOJE), L("l08", "2026-12-08"), L("l09", "2026-12-09"), L("l10", "2026-12-10"), L("l11", "2026-12-11")];
const kit = (id, lid, cod, status, extra) => Object.assign({ id, lid, rev: "Rev " + id, codRev: cod, status, tipoKit: "acerto_kit", valor: 10000, ordem: 1 }, extra || {});
const kaylane = kit("kay", "l02", "008661", "montando", { montId: 1, iniM: 1, cond: { nums: ["095716", "095501"] } });
const vanessa = kit("van", "l01", "005272", "montando", { montId: 16, iniM: 2, cond: { nums: ["096983", "096608"] } });
const carla = kit("car", "l02", "007261", "precond", { cond: { nums: ["095634"] } });
const hojeK = kit("hoj", "l07", "004037", "pendente");
const d3 = kit("d3", "l10", "002991", "pendente");
const d4 = kit("d4", "l11", "009231", "pendente");
const cond = (c, cli, data, valor, extra) => Object.assign({ afi_codigo: c, afi_cliente: cli, afi_status: "A", afi_data: data + "T10:00:00", afi_valormerc: valor, afi_qtditens: 100, afi_xreposicao: "N" }, extra || {});
const conds = [
  cond("095501", "008661", "2026-10-27", 8009, { afi_status: "F" }), cond("095716", "008661", "2026-10-30", 384, { afi_status: "F" }),
  cond("098519", "008661", "2026-12-01", 12129), cond("098756", "008661", "2026-12-03", 636),
  cond("096608", "005272", "2026-11-10", 14610), cond("096983", "005272", "2026-11-13", 1238),
  cond("095634", "007261", "2026-10-29", 10035), cond("098525", "007261", "2026-12-01", 10001),
];

// 1 a 3: FILA OPERACIONAL DA MONTADORA (07/12/2026, 3ª decisão do Marcus): só tarefa real de montagem da listagem vigente, de hoje em diante
const s0 = { listagens, kits: [kaylane, vanessa, carla, hojeK, d3, d4] };
const f0 = ke.filaDaMontadora(s0, HOJE, {});
const datas = f0.listagens.map((l) => l.data);
confere("1 listagem passada não volta para a fila principal (01/12 e 02/12)", !datas.includes("2026-12-01") && !datas.includes("2026-12-02"), datas.join(","));
confere("1b kit antigo realmente em montagem (Vanessa) fica à parte, em exceções", f0.excecoes.some((k) => k.id === "van") && !f0.kits.some((k) => k.id === "van"));
confere("2 aguardando condicionais antiga (Carla) não aparece nem em exceções", !f0.kits.some((k) => k.id === "car") && !f0.excecoes.some((k) => k.id === "car"));
confere("2b pendência antiga confirmada PENDENTE pela DevMaster continua fora (fica com a supervisão)", !ke.filaDaMontadora(s0, HOJE, { car: { s: "PENDENTE" } }).kits.some((k) => k.id === "car"));
confere("3 aparecem hoje e o futuro (D+3 e D+4)", ["2026-12-07", "2026-12-10", "2026-12-11"].every((d) => datas.includes(d)), datas.join(","));
confere("3b listagem sem data com kit liberado continua à vista", ke.filaDaMontadora({ listagens: [{ id: "x" }], kits: [kit("sx", "x", "1", "pendente")] }, HOJE, {}).listagens.length === 1);
confere("3c listagem com tudo feito (bipado e emitido na DevMaster) não aparece",
  ke.filaDaMontadora({ listagens, kits: [kit("bp", "l07", "1", "bipado"), kit("fe", "l08", "2", "pendente", { emitidoDm: { numero: "9" } })] }, HOJE, {}).listagens.length === 0);
confere("3d kit FEITO pela situação oficial sai da fila", !ke.filaDaMontadora(s0, HOJE, { d4: { s: "FEITO", n: "5" } }).kits.some((k) => k.id === "d4"));
// ciclo e vínculo pela revendedora (código do cadastro)
const lc = listagens.concat([L("l30", "2026-12-30"), L("l05", "2026-12-05")]);
const fc = ke.filaDaMontadora({ listagens: lc, kits: [kit("v1", "l08", "777", "pendente"), kit("v2", "l10", "777", "pendente"), kit("w1", "l07", "888", "pendente"), kit("w2", "l30", "888", "pendente")] }, HOJE, {});
confere("C1 mesma revendedora em duas listagens do MESMO ciclo: só a vigente (10/12) vira tarefa", !fc.kits.some((k) => k.id === "v1") && fc.kits.some((k) => k.id === "v2"));
confere("C2 mesma revendedora em ciclos diferentes (07/12 e 30/12): as duas são tarefas", fc.kits.some((k) => k.id === "w1") && fc.kits.some((k) => k.id === "w2"));
const fs1 = ke.filaDaMontadora({ listagens: lc, kits: [kit("x1", "l05", "999", "pendente"), kit("x2", "l07", "999", "pendente")] }, HOJE, {});
confere("C3 listagem antiga (05/12) substituída pela atual (07/12): uma tarefa só", fs1.kits.length === 1 && fs1.kits[0].id === "x2" && fs1.excecoes.length === 0);
confere("C4 aguardando condicionais de hoje não é tarefa de montagem", !ke.filaDaMontadora({ listagens, kits: [kit("p1", "l07", "1", "precond"), kit("p2", "l07", "2", "condicional")] }, HOJE, {}).kits.length);
confere("C5 acerto sem kit novo (Acerto + saiu) não é tarefa", !ke.filaDaMontadora({ listagens, kits: [kit("s1", "l07", "1", "pendente", { tipoKit: "saiu" })] }, HOJE, {}).kits.length);
const fe = ke.filaDaMontadora({ listagens, kits: [Object.assign({}, vanessa, { emitidoDm: { numero: "1" } })] }, HOJE, {});
confere("C6 kit antigo já emitido na DevMaster: nem fila nem exceções", !fe.kits.length && !fe.excecoes.length);
confere("C7 nova montagem realmente pendente (hoje, liberada) aparece", ke.filaDaMontadora({ listagens, kits: [hojeK] }, HOJE, {}).kits.some((k) => k.id === "hoj"));

// 4, 5, 9: condicional nova x antiga x pequena
const ck = ke.condicionalNova(kaylane, "2026-12-02", conds);
confere("4 condicional nova acima de R$ 5.000 vinculada ao kit = feito (098519)", !!ck && ck.numero === "098519" && ck.emissao === "2026-12-01" && ck.valor === 12129, JSON.stringify(ck));
confere("5 condicional antiga (que volta, 096608 de R$ 14.610) não encerra o kit novo", ke.condicionalNova(vanessa, "2026-12-01", conds) === null);
confere("5b condicional antiga fora da lista de devolução, emitida um mês antes, também não conta",
  ke.condicionalNova(kit("z", "l02", "008661", "pendente", { cond: { nums: [] } }), "2026-12-02", [cond("095501", "008661", "2026-10-27", 8009)]) === null);
confere("9 condicional de R$ 5.000,00 exatos não satisfaz a regra", ke.condicionalNova(kit("y", "l02", "111", "pendente"), "2026-12-02", [cond("1", "111", "2026-12-01", 5000)]) === null);
confere("9b condicional pequena (R$ 636) não satisfaz a regra", ke.condicionalNova(kit("y2", "l02", "111", "pendente"), "2026-12-02", [cond("1", "111", "2026-12-01", 636)]) === null);
confere("9c reposição acima de R$ 5.000 não satisfaz a regra", ke.condicionalNova(kit("y3", "l02", "111", "pendente"), "2026-12-02", [cond("1", "111", "2026-12-01", 9000, { afi_xreposicao: "S" })]) === null);

// 6: emitido sem nenhuma etapa no Admin (precond, sem montadora)
const lista = ke.kitsParaConferir(s0, HOJE);
const achados = ke.acharEmitidos(lista, conds);
confere("6 kit emitido sem etapa no Admin (precond) = feito (098525)", achados.car && achados.car.numero === "098525");
confere("6b só Kaylane e Carla são achadas", Object.keys(achados).sort().join(",") === "car,kay", Object.keys(achados).join(","));

// 8: homônimas: mesmo nome, códigos diferentes
const hom1 = kit("h1", "l07", "000111", "pendente", { rev: "Maria Silva" }), hom2 = kit("h2", "l07", "000222", "pendente", { rev: "Maria Silva" });
const ah = ke.acharEmitidos(ke.kitsParaConferir({ listagens, kits: [hom1, hom2] }, HOJE), [cond("777", "000111", "2026-12-05", 9000)]);
confere("8 homônimas não se confundem (só a do código 000111)", !!ah.h1 && !ah.h2);
const amb = [], dup1 = kit("du1", "l07", "000333", "pendente"), dup2 = kit("du2", "l08", "000333", "pendente");
const ad = ke.acharEmitidos(ke.kitsParaConferir({ listagens, kits: [dup1, dup2] }, HOJE), [cond("888", "000333", "2026-12-05", 9000)], amb);
confere("8c a mesma condicional em dois kits não marca nenhum (correspondência inequívoca)", !ad.du1 && !ad.du2 && amb.length === 2);
confere("8b kit sem código da revendedora nunca é dado como feito", ke.condicionalNova(kit("sc", "l07", "", "pendente"), HOJE, [cond("1", "", "2026-12-05", 9000)]) === null);

// marca: grava só nos achados, sem mudar status, quantidades nem histórico, e sem duplicar
const kitsAntes = [Object.assign({}, kaylane, { sep: { brincos: 10 }, exc: { aneis: { falta: 2 } } }), vanessa, carla];
const m1 = ke.marcarEmitidos(kitsAntes, achados, 111);
const kM = m1.kits.find((k) => k.id === "kay");
confere("10 marca grava só a condicional; status, separação e faltas ficam", m1.marcados === 2 && kM.status === "montando" && kM.sep.brincos === 10 && kM.exc.aneis.falta === 2 && kM.emitidoDm.numero === "098519");
confere("10b kit sem condicional nova não muda", m1.kits.find((k) => k.id === "van") === kitsAntes[1]);
const m2 = ke.marcarEmitidos(m1.kits, achados, 222);
confere("10c conferir de novo não duplica nem muda a marca", m2.marcados === 0 && m2.kits.find((k) => k.id === "kay").emitidoDm.conferidoEm === 111);

// 7: depois de marcado, recarregar a tela não volta o kit para a fila
const s1 = { listagens, kits: m1.kits.concat([hojeK]) };
const f1 = ke.filaDaMontadora(s1, HOJE, {});
confere("7 com a marca gravada e sem a conferência na memória, o kit não volta para a fila", !f1.kits.some((k) => k.id === "kay" || k.id === "car"));
confere("7b Vanessa (sem condicional nova) continua em andamento, à parte (exceções)", f1.excecoes.some((k) => k.id === "van" && k.status === "montando" && k.montId === 16));

// liberar a montadora: reducer e trava do servidor
const ini = inicial();
const st = Object.assign({}, ini, { usuario: 1, listagens, kits: [kM, Object.assign({}, hojeK)] });
const st2 = reducer(st, { type: "INICIAR_M", id: "hoj", montId: 1 });
confere("liberada: a montadora presa ao kit emitido inicia outro kit", st2.kits.find((k) => k.id === "hoj").status === "montando");
const st3 = reducer(Object.assign({}, st, { kits: [Object.assign({}, carla, { status: "pendente", emitidoDm: achados.car })] }), { type: "INICIAR_M", id: "car", montId: 1 });
confere("não cria outra montagem: kit emitido não pode ser iniciado", st3.kits[0].status === "pendente");
const guard = { kits: [kM, Object.assign({}, hojeK)] }, novo = { kits: [kM, Object.assign({}, hojeK, { status: "montando", montId: 1, iniM: 5 })] };
const t1 = protegerMontagem(guard, novo);
confere("servidor: kit emitido não prende a montadora (regra 2)", t1.devolvidos === 0 && novo.kits[1].status === "montando", t1.motivos.join(";"));
const guard2 = { kits: [Object.assign({}, carla, { status: "pendente", emitidoDm: achados.car })] }, novo2 = { kits: [Object.assign({}, carla, { status: "montando", montId: 3, iniM: 9 })] };
const t2 = protegerMontagem(guard2, novo2);
confere("servidor: kit emitido não volta a montando", t2.devolvidos === 1 && novo2.kits[0].status === "pendente");
const guard3 = { kits: [kM] }, novo3 = { kits: [Object.assign({}, kaylane, { pausadoEm: 9 })] };
protegerMontagem(guard3, novo3);
confere("servidor: tela que não tinha a marca não apaga a marca", novo3.kits[0].emitidoDm && novo3.kits[0].emitidoDm.numero === "098519");

// 11: falha de comunicação: sem condicionais lidas, nada é dado como feito nem tirado da fila
const semDm = ke.acharEmitidos(lista, []);
confere("11 sem dados da DevMaster nenhum kit vira feito", Object.keys(semDm).length === 0);
confere("11b a fila sem conferência mostra os kits da janela como estavam", ke.filaDaMontadora(s0, HOJE, {}).kits.some((k) => k.id === "hoj"));

// CONCILIAÇÃO POR REVENDEDORA, NÃO POR DATA (07/12/2026, 2ª rodada)
const ex = kit("ex", "l07", "004444", "pendente", { cond: { nums: ["096000"] } });
const cEx = [cond("096000", "004444", "2026-11-06", 9000), cond("098900", "004444", "2026-12-04", 12000)];
const aEx = ke.analisarKit(ex, HOJE, cEx);
confere("11 exemplo do Marcus: anterior 096000, nova 098900 de 04/12 para o acerto de 07/12 = FEITO", aEx.situacao === "FEITO" && aEx.nova.numero === "098900" && aEx.anterior.numero === "096000", JSON.stringify(aEx));
confere("11b emissão antecipada de 15 dias (22/11 para 07/12) = FEITO",
  ke.analisarKit(ex, HOJE, [cEx[0], cond("098100", "004444", "2026-11-22", 8000)]).situacao === "FEITO");
confere("11c duas condicionais novas acima de R$ 5.000 = DIVERGÊNCIA, nada marcado",
  ke.analisarKit(ex, HOJE, cEx.concat([cond("098950", "004444", "2026-12-05", 7000)])).situacao === "DIVERGENCIA" && ke.condicionalNova(ex, HOJE, cEx.concat([cond("098950", "004444", "2026-12-05", 7000)])) === null);
confere("11d kit antigo ainda aberto (anterior à que volta) não conta como novo",
  ke.analisarKit(kit("ab", "l07", "005555", "pendente", { cond: { nums: ["096500"] } }), HOJE, [cond("096100", "005555", "2026-11-20", 9000), cond("096500", "005555", "2026-11-08", 8000)]).situacao === "PENDENTE");
const car3 = ke.analisarKit(kit("c3", "l07", "011115", "precond", { cond: { nums: ["095900", "098574"] } }), "2026-12-03",
  [cond("095900", "011115", "2026-11-03", 7000), cond("098574", "011115", "2026-12-02", 8000)]);
confere("11g a condicional nova que já entrou na lista de abertas (098574) é o kit FEITO, não a que volta", car3.situacao === "FEITO" && car3.nova.numero === "098574" && car3.anterior.numero === "095900", JSON.stringify(car3));
const semLista =ke.analisarKit(kit("sl", "l07", "006666", "pendente"), HOJE, [cond("096200", "006666", "2026-11-06", 8000), cond("098800", "006666", "2026-12-03", 9000)]);
confere("11e sem lista de devolução: a anterior vem da sequência (096200) e a nova é a 098800", semLista.situacao === "FEITO" && semLista.anterior.numero === "096200" && semLista.nova.numero === "098800", JSON.stringify(semLista));
confere("11f em montagem sem emissão = EM_MONTAGEM (Vanessa)", ke.analisarKit(vanessa, "2026-12-01", conds).situacao === "EM_MONTAGEM");
const aud = ke.auditarKits({ listagens, kits: [kaylane, vanessa, carla, dup1, dup2] }, "2026-12-01", "2026-12-10", conds.concat([cond("888", "000333", "2026-12-05", 9000)]));
const sit = Object.fromEntries(aud.map((x) => [x.kitId, x.situacao]));
confere("12 auditoria: Kaylane e Carla FEITO, Vanessa EM_MONTAGEM, a mesma condicional em dois kits DIVERGÊNCIA",
  sit.kay === "FEITO" && sit.car === "FEITO" && sit.van === "EM_MONTAGEM" && sit.du1 === "DIVERGENCIA" && sit.du2 === "DIVERGENCIA", JSON.stringify(sit));

// ALINHAMENTO FINAL (07/12/2026): valor automático, motivo do impedimento, situação oficial, etapas das Listagens, somente leitura
// valor: média acima do limite de análise recebe o valor da tabela (análise vira aviso)
const ini2 = inicial();
const est = (acertos, extra) => Object.assign({}, ini2, { cfg: Object.assign({}, ini2.cfg, { limiteAnaliseVendas: 1000, valorAutomatico: true }), usuario: "x",
  listagens: [{ id: "LV", data: "2099-12-02", rep: "T" }], kits: [Object.assign({ id: "KV", lid: "LV", rev: "T", codRev: "1", tipoKit: "acerto_kit", status: "semvalor", valor: null, vendas: [], cond: { condBuscaEm: "x", condRegra: 2 } }, extra || {})] });
const ac3 = [{ d: "2026-10-30", v: 3400 }, { d: "2026-09-30", v: 3500 }, { d: "2026-08-31", v: 3600 }];
const kv = reducer(est(), { type: "KIT_COND_NUMS", kitId: "KV", conds: [], media: { acertos: ac3, vendaApp: null, info: { histCompleto: true } } }).kits[0];
confere("V1 média acima do limite de análise recebe o valor automático e vai para a fila", kv.valor > 0 && kv.status === "pendente" && kv.defAuto === true && kv.cond.analise && kv.cond.analise.limite === 1000, JSON.stringify(kv));
const kv2 = reducer(est(null, { cond: { condBuscaEm: "x", condRegra: 4, valorBuscaEm: "antes", mediaRegra: 4 } }), { type: "KIT_COND_NUMS", kitId: "KV", conds: [], media: { acertos: ac3, vendaApp: null, info: { histCompleto: true } } }).kits[0];
confere("V2 kit já buscado pela regra antiga e ainda sem valor recebe o valor (Yanka)", kv2.valor > 0 && kv2.status === "pendente", JSON.stringify(kv2));
const kv3 = reducer(est(), { type: "KIT_COND_NUMS", kitId: "KV", conds: [], media: { acertos: [], vendaApp: null, info: { histCompleto: true } } }).kits[0];
// 08/12/2026 (direção): sem acerto e sem venda nenhuma = referência R$ 6.000,00; primeira venda abaixo de R$ 500,00 = sem valor, aguardando a representante
confere("V3 sem acertos e sem venda: referência R$ 6.000,00 e vai para a fila", kv3.valor === 6000 && kv3.status === "pendente" && kv3.cond.mediaFonte === "padrao", JSON.stringify(kv3));
const kv3b = reducer(est(), { type: "KIT_COND_NUMS", kitId: "KV", conds: [], media: { acertos: [], vendaApp: 346, info: { histCompleto: true } } }).kits[0];
confere("V3b primeira venda de R$ 346,00: sem valor e o motivo é a confirmação da representante", kv3b.valor === null && ke.motivoSemValor(kv3b) === "Aguardando confirmação da representante · vendeu R$ 346,00, faltam R$ 154,00", ke.motivoSemValor(kv3b));
const kv4 = reducer(est(null, { valor: 9000, status: "pendente", manual: true }), { type: "KIT_COND_NUMS", kitId: "KV", conds: [], media: { acertos: ac3, vendaApp: null, info: { histCompleto: true } } }).kits[0];
confere("V4 valor mudado pela direção (manual) fica como está", kv4.valor === 9000 && kv4.manual === true);
confere("V5 motivos: kit novo, sem código e histórico incompleto",
  ke.motivoSemValor(kit("m1", "l07", "1", "semvalor", { tipoKit: "kit_novo" })) === "Valor com o setor Kit novo"
  && /Sem código/.test(ke.motivoSemValor(kit("m2", "l07", "", "semvalor"))) && /Histórico incompleto/.test(ke.motivoSemValor(kit("m3", "l07", "1", "semvalor", { cond: { histIncompleto: true } }))));
// situação oficial (a mesma para a montadora e para as Listagens)
const so = ke.situacoesDaFila({ listagens, kits: [kaylane, vanessa, carla, Object.assign({}, hojeK, { emitidoDm: { numero: "777", emissao: "2026-12-05" } })] }, HOJE, conds);
confere("S1 situação oficial: Kaylane e Carla FEITO, Vanessa EM_MONTAGEM, kit marcado FEITO pela marca",
  so.kay.s === "FEITO" && so.car.s === "FEITO" && so.van.s === "EM_MONTAGEM" && so.hoj.s === "FEITO" && so.hoj.n === "777", JSON.stringify(so));
const sd = ke.situacoesDaFila({ listagens, kits: [dup1, dup2] }, HOJE, [cond("888", "000333", "2026-12-05", 9000)]);
confere("S2 a mesma condicional nova em dois kits = DIVERGÊNCIA nos dois", sd.du1.s === "DIVERGENCIA" && sd.du2.s === "DIVERGENCIA");
// etapas das Listagens do Admin: montagem, DevMaster e contadores dos mesmos kits
const mapa = { a: { s: "PENDENTE" }, b: { s: "EM_MONTAGEM" }, c: { s: "DIVERGENCIA", n: "9" }, d: { s: "FEITO", n: "098519" } };
const kitsE = [kit("a", "l07", "1", "pendente"), kit("b", "l07", "2", "montando", { montId: 11 }), kit("c", "l07", "3", "pendente"), kit("d", "l07", "4", "pendente"),
  kit("e", "l07", "5", "bipado", { emitidoDm: { numero: "098600" } }), kit("f", "l07", "6", "montado")];
const ee = Object.fromEntries(kitsE.map((k) => [k.id, ke.etapaMontagem(k, mapa, false)]));
confere("E1 montagem e DevMaster separadas: bipado com condicional = Separado + Feito · cond.; montado sem conferência = Separado sem DevMaster",
  ee.e.montagem === "Separado" && ee.e.dm === "Feito · cond. 098600" && ee.f.montagem === "Separado" && ee.f.dm === "" && ee.d.montagem === "Pendente" && ee.d.dm === "Feito · cond. 098519", JSON.stringify(ee));
confere("E2 Conferir, Não emitido e Montando", ee.c.dm === "Conferir" && ee.a.dm === "Não emitido" && ee.b.montagem === "Montando" && ee.b.dm === "Não emitido");
const cc = ke.contarMontagem(kitsE, mapa, false);
confere("E3 contadores = os mesmos kits da lista (soma = total)", cc.pendentes === 1 && cc.montando === 1 && cc.separados === 1 && cc.feitos === 2 && cc.conferir === 1
  && Object.values(cc).reduce((x, y) => x + y, 0) === kitsE.length, JSON.stringify(cc));
confere("E4 DevMaster fora do ar: kit a fazer = Não verificado, nunca Feito", ke.etapaMontagem(kit("g", "l07", "7", "pendente"), null, true).dm === "Não verificado");
// somente leitura: a trava do servidor (regra 8)
const dona = kit("rl", "l07", "8", "montando", { montId: 16, iniM: 3, sep: { brincos: 4 } });
const nv1 = { kits: [Object.assign({}, dona, { sep: { brincos: 9 } })] }, tr1 = protegerMontagem({ kits: [dona] }, nv1, { editor: 11 });
confere("R1 outra montadora não altera o kit em montagem (servidor devolve)", tr1.devolvidos === 1 && nv1.kits[0].sep.brincos === 4, tr1.motivos.join(";"));
const nv2 = { kits: [Object.assign({}, dona, { sep: { brincos: 9 } })] }, tr2 = protegerMontagem({ kits: [dona] }, nv2, { editor: 16 });
confere("R2 a dona do kit continua gravando", tr2.devolvidos === 0 && nv2.kits[0].sep.brincos === 9, tr2.motivos.join(";"));
const nv3 = { kits: [Object.assign({}, dona, { sep: { brincos: 9 } })] }, tr3 = protegerMontagem({ kits: [dona] }, nv3, { editor: 3, supervisao: true });
confere("R3 a supervisão continua podendo corrigir", tr3.devolvidos === 0 && nv3.kits[0].sep.brincos === 9);
const nv4 = { kits: [Object.assign({}, dona, { status: "pendente", montId: null, iniM: null, sep: {} })] }, tr4 = protegerMontagem({ kits: [dona] }, nv4, { editor: 11 });
confere("R4 outra montadora não devolve nem pega o kit da colega", tr4.devolvidos === 1 && nv4.kits[0].status === "montando" && nv4.kits[0].montId === 16);
const nv5 = { kits: [dona] }, tr5 = protegerMontagem({ kits: [dona] }, nv5, { editor: 11 });
confere("R5 cópia igual (tela só lendo) não é recusada", tr5.devolvidos === 0);

// MONTAGEM LIVRE (08/12/2026, direção): qualquer pessoa da montagem inicia qualquer kit aberto; travas contra kit em dobro continuam
const eq = await imp("apps/montagem/domain/equipe.js");
eq.definirContaEquipe(970, "encomendas", "Conta Encomendas (teste)"); eq.definirContaEquipe(971, "financeiro", "Conta Financeiro (teste)");
const kG = Object.assign({}, hojeK, { id: "gab", rev: "Gabrielli (teste)", status: "pendente", montId: null, designada: null, valor: 10000 });
const kI = Object.assign({}, hojeK, { id: "ivn", rev: "Outra (teste)", status: "pendente", montId: null, designada: 3, valor: 8000 });   // pedido para a Paula Melissa
const sL = Object.assign({}, ini, { usuario: 1, listagens, kits: [kG, kI] });
const L1 = reducer(sL, { type: "INICIAR_M", id: "gab", montId: 1 });
confere("L1 Pamela inicia o kit da Gabrielli (sem ser o próximo da fila)", L1.kits[0].status === "montando" && L1.kits[0].montId === 1 && !!L1.kits[0].iniM);
const L2 = reducer(Object.assign({}, L1, { usuario: 2 }), { type: "INICIAR_M", id: "ivn", montId: 2 });
confere("L2 Ivanete inicia kit pedido para outra montadora", L2.kits[1].status === "montando" && L2.kits[1].montId === 2);
const L3 = reducer(Object.assign({}, L1, { usuario: 2 }), { type: "INICIAR_M", id: "gab", montId: 2 });
confere("L3 Ivanete não assume o kit que a Pamela já está montando", L3.kits[0].montId === 1);
const L4 = reducer(L1, { type: "INICIAR_M", id: "ivn", montId: 1 });
confere("L4 Pamela não inicia um segundo kit ao mesmo tempo", L4.kits[1].status === "pendente");
confere("L5 bipadora (Natasha) e conta Encomendas podem montar", eq.podeMontarKit(9) && eq.podeMontarKit(970));
confere("L6 conta de outro setor e montadora inativa não montam", !eq.podeMontarKit(971) && !eq.podeMontarKit(20) && !eq.podeMontarKit(null));
confere("L7 montadorValido não muda: bipadora não vira montadora (layout de celular)", !eq.montadorValido(9) && eq.montadorValido(1));
const L8 = reducer(Object.assign({}, sL, { usuario: 9 }), { type: "INICIAR_M", id: "gab", montId: 9 });
confere("L8 bipadora inicia o kit (antes: \"Informe quem vai montar\")", L8.kits[0].status === "montando" && L8.kits[0].montId === 9);
const L8b = reducer(L8, { type: "CONCLUIR_M", id: "gab" });
confere("L8b a bipadora conclui o kit que iniciou (antes: \"Informe quem montou\")", ["montado", "supervisao"].includes(L8b.kits[0].status), L8b.kits[0].status);
const L9 = reducer(Object.assign({}, sL, { kits: [Object.assign({}, kG, { status: "bipado" })] }), { type: "INICIAR_M", id: "gab", montId: 1 });
confere("L9 kit já bipado não volta para montagem", L9.kits[0].status === "bipado");
const tL = protegerMontagem({ kits: [L1.kits[0]] }, { kits: [Object.assign({}, L1.kits[0], { montId: 2, sep: { brincos: 4 } })] }, { editor: 2 });
confere("L10 servidor: Ivanete não grava por cima da montagem da Pamela", tL.devolvidos === 1, tL.motivos.join(";"));
// PERSISTÊNCIA (08/12/2026): o início passa pela mesma trava do servidor que grava o módulo lst e volta do "banco" (cópia JSON em memória). Nada toca o banco real.
const json = (o) => JSON.parse(JSON.stringify(o));
const gravar = (banco, tela, editor) => { const novo = json({ kits: tela.kits }); const r = protegerMontagem(json(banco), novo, { editor }); return { banco: novo, r }; };
const p1 = gravar({ kits: sL.kits }, L1, 1);
const abreIv = Object.assign({}, ini, { usuario: 2, listagens, kits: json(p1.banco.kits) });   // Ivanete abre a tela depois da gravação da Pamela
confere("P1 início da Pamela gravado e reaberto: montando, dona Pamela, horário mantido", p1.r.devolvidos === 0 && abreIv.kits[0].status === "montando" && abreIv.kits[0].montId === 1 && abreIv.kits[0].iniM === L1.kits[0].iniM, p1.r.motivos.join(";"));
const p2 = gravar(p1.banco, reducer(abreIv, { type: "INICIAR_M", id: "ivn", montId: 2 }), 2);
confere("P2 Ivanete grava o início de kit pedido para outra; o kit da Pamela fica intacto", p2.r.devolvidos === 0 && p2.banco.kits[1].montId === 2 && p2.banco.kits[1].status === "montando" && p2.banco.kits[0].montId === 1, p2.r.motivos.join(";"));
const telaVelha = reducer(Object.assign({}, sL, { usuario: 2 }), { type: "INICIAR_M", id: "gab", montId: 2 });   // tela da Ivanete aberta antes do início da Pamela
const p3 = gravar(p1.banco, telaVelha, 2);
confere("P3 tela atrasada: a Ivanete não grava por cima do kit da Pamela", p3.r.devolvidos >= 1 && p3.banco.kits[0].montId === 1, p3.r.motivos.join(";"));
const bip = { kits: [Object.assign({}, kG, { status: "bipado", montId: 1 })] };
const p4 = gravar(bip, { kits: [Object.assign({}, kG, { status: "montando", montId: 2, iniM: Date.now() })] }, 2);
confere("P4 kit bipado no banco não volta para montando", p4.r.devolvidos >= 1 && p4.banco.kits[0].status === "bipado", p4.r.motivos.join(";"));
const ativas = eq.MONTADORAS.filter((m) => !m.inativa);
const todas = ativas.filter((m) => {
  const kX = Object.assign({}, kG, { id: "x" + m.id, designada: m.id === 3 ? 4 : 3 });   // kit pedido para OUTRA montadora
  const sX = Object.assign({}, ini, { usuario: m.id, listagens, kits: [kX] });
  const g = gravar({ kits: [kX] }, reducer(sX, { type: "INICIAR_M", id: kX.id, montId: m.id }), m.id);
  return g.r.devolvidos === 0 && g.banco.kits[0].status === "montando" && g.banco.kits[0].montId === m.id;
});
confere("P5 cada montadora ativa (" + ativas.length + ") inicia e grava kit pedido para outra", ativas.length > 0 && todas.length === ativas.length, ativas.filter((m) => todas.indexOf(m) < 0).map((m) => m.nome).join(","));

console.log(falhas ? falhas + " de " + total + " conferências FALHARAM" : "OK: " + total + " conferências passaram");
process.exitCode = falhas ? 1 : 0;
