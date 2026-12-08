// Teste: Direcionar 08/12/2026 (Marcus, acerto 000485): etapa movida à mão só pelo Marcus e isenção só na diferença do brinde. Dados INVENTADOS, nada grava.
// Uso: node scripts/testar-direcionar-etapa-isencao.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { dpReduz, dpPreviaAuto, vivos } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const { travarEtapaEIsencao } = await jiti.import("@/server/trava-etapa-isencao");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };
const clone = (x) => JSON.parse(JSON.stringify(x));
const maq = (id, v) => ({ id, status:"fila", origem:"rep", forma:"maquininha", valor:v, partes:[], divisoes:[], recebimentos:[], historico:[], semDirecionamento:true, comprovante:{ nome:"image.jpg" } });
const roda = (p, a) => { const r = dpReduz({ dp:{ pix:[clone(p)], regras:[] } }, Object.assign({ type:"DP", id:p.id, por:"Teste" }, a)); return { msg:r.msg, p:r.patch && r.patch.dp ? r.patch.dp.pix[0] : null }; };

console.log("1. Os 3 pagamentos de maquininha (R$ 93,20, R$ 798,00 e R$ 9,00): nenhum vira brinde");
[["k1", 93.2], ["k2", 798], ["k3", 9]].forEach(([id, v]) => {
  const p = maq(id, v), pv = dpPreviaAuto(clone(p));
  t("R$ "+v.toFixed(2)+": isenção automática não acontece", !vivos(pv.isencoes).length && pv.valor===v);
  const r = roda(p, { op:"isentar", n:0, valor:v, motivo:"Vender como brinde" });
  t("R$ "+v.toFixed(2)+": Isentar à mão é recusado", !(r.p && vivos(r.p.isencoes).length) && /diferença do brinde/.test(r.msg||""), r.msg);
});
console.log("2. Diferença do brinde continua isentável");
{ const p = { id:"b1", status:"fila", origem:"rep", forma:"pix", valor:9, partes:[{ forma:"pix", valor:9, brinde:true }], divisoes:[], recebimentos:[], historico:[] };
  const r = roda(p, { op:"isentar", n:0, valor:9, motivo:"Vender como brinde" });
  t("parte marcada como brinde: isenção registrada", r.p && vivos(r.p.isencoes).length===1, r.msg);
  const p2 = { id:"b2", status:"fila", origem:"interno", forma:"pix", valor:9, partes:[{ forma:"pix", valor:9 }], divisoes:[], recebimentos:[], historico:[] };
  const r2 = roda(p2, { op:"isentar", n:0, valor:9, brinde:true, motivo:"Vender como brinde" });
  t("linha de brinde do acerto (tela manda brinde): isenta e marca a parte", r2.p && vivos(r2.p.isencoes).length===1 && r2.p.partes[0].brinde===true, r2.msg); }
console.log("3. Mover etapa à mão");
{ const p = maq("e1", 93.2);
  const a = roda(p, { op:"etapa_manual", et:1, de:2, por:"Marcus Hess" });
  t("grava a etapa escolhida e o histórico", a.p && a.p.etapaManual && a.p.etapaManual.et===1 && /Direcionados/.test(a.p.historico.slice(-1)[0].acao) && /Conferência/.test(a.p.historico.slice(-1)[0].acao), a.msg);
  t("não confirma nem muda valor, divisão ou recebimento", a.p.valor===93.2 && a.p.status==="fila" && !a.p.divisoes.length && !a.p.recebimentos.length);
  const b = roda(a.p, { op:"etapa_manual", et:null, de:1 });
  t("volta à etapa automática", b.p && !b.p.etapaManual && b.p.historico.length===2);
  const c = roda(p, { op:"etapa_manual", et:3 });
  t("Confirmados não entra por aqui (só pelo Confirmar oficial)", !(c.p && c.p.etapaManual), c.msg); }
console.log("4. Servidor");
{ const g = { dp_e1:maq("e1", 93.2) }, n = { dp_e1:Object.assign(clone(g.dp_e1), { etapaManual:{ et:1, por:"Lucas", ts:1 } }) };
  const d = travarEtapaEIsencao(g, n, ["dp_e1"], { naoMarcus:true });
  t("outra conta: etapa manual devolvida", d.length===1 && !n.dp_e1.etapaManual);
  const n2 = { dp_e1:Object.assign(clone(g.dp_e1), { etapaManual:{ et:1, por:"Marcus Hess", ts:1 } }) };
  t("conta do Marcus: etapa manual fica", !travarEtapaEIsencao(g, n2, ["dp_e1"], { naoMarcus:false }).length && n2.dp_e1.etapaManual.et===1);
  const r = roda(Object.assign(maq("i1", 9), { partes:[{ forma:"maquininha", valor:9 }] }), { op:"parte_forma", n:0, forma:"maquininha" });
  const forjado = Object.assign(maq("i1", 9), { partes:[{ forma:"desconto", formaAntes:"maquininha", valor:9, isenta:true }], isencoes:[{ id:"isX", n:0, valor:9, total:true, motivo:"x", por:"x", ts:1 }] });
  const g3 = { dp_i1:maq("i1", 9) }, n3 = { dp_i1:forjado };
  t("isenção nova em maquininha comum (gravação direta): pedido inteiro devolvido", travarEtapaEIsencao(g3, n3, ["dp_i1"], {}).length===1 && !vivos(n3.dp_i1.isencoes).length, r.msg);
  const br = { id:"b9", status:"fila", origem:"rep", forma:"pix", valor:9, partes:[{ forma:"desconto", formaAntes:"pix", valor:9, isenta:true, brinde:true }], isencoes:[{ id:"isB", n:0, valor:9, total:true }] };
  t("isenção nova na diferença do brinde: aceita", !travarEtapaEIsencao({ dp_b9:Object.assign(clone(br), { isencoes:[] }) }, { dp_b9:br }, ["dp_b9"], { naoMarcus:true }).length);
  const velho = Object.assign(maq("v1", 9), { isencoes:[{ id:"isV", n:0, valor:9, total:true }] });
  t("isenção antiga já gravada: não mexe", !travarEtapaEIsencao({ dp_v1:clone(velho) }, { dp_v1:clone(velho) }, ["dp_v1"], {}).length); }
console.log("\n"+ok+" certos, "+falha+" falhas"); process.exit(falha ? 1 : 0);
