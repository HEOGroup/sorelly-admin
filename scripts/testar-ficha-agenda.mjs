// TESTE "FICHA DA REVENDEDORA: HISTÓRICO, AGENDAMENTO E RENOVAÇÃO" (07/12/2026, diretoria). Só memória: nada vai ao banco.
// Confere os 3 exemplos aprovados (elegibilidadeKit sobre a MESMA conta da Listagem), a venda informada sem somar com o app
// e o agendamento pela ficha gravando nos mesmos campos do kit que a Listagem lê (vendaRep, obsMontagem, horaAtend, lid).
// Uso: node scripts/testar-ficha-agenda.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"", origin:"http://localhost", href:"http://localhost/inicio" }, history:{ replaceState(){} } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const V = await jiti.import("@/apps/montagem/domain/vendas");
const { CFG0 } = await jiti.import("@/apps/montagem/domain/config");
const F = await jiti.import("@/apps/montagem/mobile/agenda-ficha-dados");

let ok = 0, erro = 0; const falhas = [];
const confere = (nome, cond, info) => { if (cond) ok++; else { erro++; falhas.push(nome + (info != null ? " (" + info + ")" : "")); } };
const cfg = JSON.parse(JSON.stringify(CFG0));
const ac = (vs) => vs.map((v, i) => ({ d: "2026-" + String(11 - i).padStart(2, "0") + "-10", v }));
const info = { appAcerto: null, appEm: "2026-12-05", histCompleto: true };

// 1. os 3 exemplos da diretoria
const casos = [
  ["histórico 400/300/200 + atual 700 renova", [400, 300, 200], 700, true],
  ["histórico 3.000/2.000/1.500/1.000 + atual 100 renova", [3000, 2000, 1500, 1000], 100, true],
  ["histórico 300/400/500/200 + atual 200 não renova", [300, 400, 500, 200], 200, false]];
casos.forEach(([nome, hist, atual, espera]) => {
  const calc = V.calculoMediaKitComInformada(ac(hist), atual, null, cfg, info), el = V.elegibilidadeKit(calc, cfg);
  confere(nome, el.pode === espera, "média " + calc.media + " · considerada " + calc.considerada.valor);
  confere(nome + ": valor do kit só quando renova", espera ? el.valorKit > 0 && el.valorKit === calc.sugerido : el.valorKit === null, el.valorKit);
  console.log(nome + " → média " + calc.media + " · considerada " + calc.considerada.valor + " · kit " + el.valorKit);
});
// 1b. os mesmos 3 casos pelo histórico de exemplo da ficha (o que a 3110 mostra)
[1, 2, 3].forEach((n, i) => { const h = F.historicoExemplo(n); const calc = V.calculoMediaKitComInformada(h.acertos, h.vendaApp, null, cfg, h.info);
  confere("exemplo " + n + " da ficha = caso " + (i + 1), V.elegibilidadeKit(calc, cfg).pode === casos[i][3]); });

// 2. venda informada: vale a maior, nunca a soma; e ela pode salvar a renovação
{ const calc = V.calculoMediaKitComInformada(ac([300, 400, 500, 200]), 200, { valor: 650, em: "2026-12-06" }, cfg, info), el = V.elegibilidadeKit(calc, cfg);
  confere("informada 650 com app 200: considerada 650 (maior, sem somar)", calc.considerada.valor === 650 && calc.considerada.origem === "informada");
  confere("informada 650 faz renovar o caso 3", el.pode === true && el.porVenda === true); }
{ const calc = V.calculoMediaKitComInformada(ac([1000]), 900, { valor: 700, em: "2026-12-06" }, cfg, info);
  confere("app 900 e informada 700: considerada 900", calc.considerada.valor === 900 && calc.considerada.origem === "app"); }
// 2b. a venda informada GRAVADA pelo reducer (em = número, Date.now()) também entra (antes saía "já fechada" sempre)
{ const calc = V.calculoMediaKitComInformada(ac([300, 400, 500, 200]), 200, { valor: 650, em: Date.now() }, cfg, info);
  confere("informada gravada (em numérico) entra na conta", calc.considerada.valor === 650 && calc.considerada.informadaMotivo === null, calc.considerada.informadaMotivo); }
{ const calc = V.calculoMediaKitComInformada(ac([300, 400]), 200, { valor: 650, em: new Date(2026, 5, 1).getTime() }, cfg, info);
  confere("informada de antes do último acerto continua fora", calc.considerada.informadaMotivo === "ja-fechado"); }
// 3. sem acertos = regra de kit novo; sem dados = não decide
{ const calc = V.calculoMediaKitComInformada([], 0, null, cfg, info), el = V.elegibilidadeKit(calc, cfg);
  confere("sem acertos: regra de kit novo", el.estado === "novo" && el.valorKit === cfg.kitInicial); }
confere("sem dados: não decide", V.elegibilidadeKit(null, cfg).pode === null);

// 4. agendamento pela ficha = os mesmos registros da Listagem (ADD_KIT, KIT_VENDA_INFORMADA, KIT_OBS)
{ const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
  const { novo } = await jiti.import("@/apps/montagem/state/store");
  const iso = (dt) => dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
  const longe = new Date(); longe.setDate(longe.getDate() + 30); while (longe.getDay() !== 1) longe.setDate(longe.getDate() + 1);
  let s = novo(); s.kits = [];
  s.listagens = [{ id:"LA", rep:"Teste", horario:"10:00", destino:"Curitiba", retiradas:[], fechada:false, data:iso(longe) },
    { id:"LB", rep:"Outra", horario:"10:00", destino:"Curitiba", retiradas:[], fechada:false, data:iso(longe) }];
  const el = F.listagensElegiveis(s, "Teste", "Ana Teste", "acerto_kit");
  confere("listagens elegíveis: só as da representante", el.length === 1 && el[0].id === "LA");
  s = reducer(s, { type:"ADD_KIT", lid:"LA", rev:"Ana Teste", bairro:"Centro", vendas:[], prio:false, atrasado:false, tipoKit:"acerto_kit", conds:[], fone:"", cod:"000001", hora:"14:30", obs:"Priorizar anéis", vendaInformada:650, porApp:true, porRep:true, porRepNome:"Teste" });
  const ag = F.kitAgendadoDe(s, "Teste", "Ana Teste", "000001");
  confere("ficha acha o kit agendado", !!ag && ag.l.id === "LA");
  confere("venda informada gravada no kit (vendaRep)", ag && ag.k.vendaRep && ag.k.vendaRep.valor === 650 && ag.k.vendaRep.por === "Teste");
  confere("observações e horário no kit", ag && ag.k.obsMontagem === "Priorizar anéis" && ag.k.horaAtend === "14:30");
  // a Listagem lê o MESMO kit: a conta dela dá a mesma venda considerada e a mesma renovação
  const calcL = V.calculoMediaKitComInformada(ac([300, 400, 500, 200]), 200, ag.k.vendaRep, cfg, info);
  confere("Listagem: considerada 650 vinda da ficha", calcL.considerada.valor === 650 && V.elegibilidadeKit(calcL, cfg).pode === true);
  confere("listagem com ela já não aparece de novo como elegível", F.listagensElegiveis(s, "Teste", "Ana Teste", "acerto_kit").length === 0);
  // o contrário: a Listagem edita, a ficha lê
  s = reducer(s, { type:"KIT_VENDA_INFORMADA", id:ag.k.id, valor:900, por:"Teste" });
  s = reducer(s, { type:"KIT_OBS", id:ag.k.id, lid:"LA", obs:"Sem peças grandes" });
  const ag2 = F.kitAgendadoDe(s, "Teste", "Ana Teste", "000001");
  confere("Listagem → ficha: venda informada 900 e observação nova", ag2.k.vendaRep.valor === 900 && ag2.k.obsMontagem === "Sem peças grandes");
  confere("ADD_KIT sem venda informada não cria vendaRep", !reducer(s, { type:"ADD_KIT", lid:"LA", rev:"Bia Teste", vendas:[], tipoKit:"acerto_kit", conds:[], cod:"000002", porRep:true }).kits.find((k) => k.rev === "Bia Teste").vendaRep);
}

console.log("\n" + ok + " ok · " + erro + " com erro");
if (falhas.length) { falhas.forEach((f) => console.log("  ✗ " + f)); process.exit(1); }
