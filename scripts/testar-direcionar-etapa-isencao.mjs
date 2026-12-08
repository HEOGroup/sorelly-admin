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
console.log("3. Corrigir tipo e parcelas (edita_pag): histórico e trava do Marcus");
{ const p = Object.assign(maq("e1", 93.2), { status:"direcionado", modo:"", parcelas:null });
  const r = roda(p, { op:"edita_pag", forma:"maquininha", modo:"credito", parcelas:3 });
  t("maquininha crédito 3x gravada", r.p && r.p.forma==="maquininha" && r.p.modo==="credito" && r.p.parcelas===3, JSON.stringify(r.p && [r.p.forma, r.p.modo, r.p.parcelas]));
  t("histórico com de, para, quem e quando", r.p && r.p.edPag.hist.length===1 && r.p.edPag.hist[0].por==="Teste" && r.p.edPag.hist[0].ts>0 && r.p.edPag.orig.modo==="" && r.p.edPag.hist[0].para.parcelas===3);
  t("valor, etapa e status não mudam", r.p && r.p.valor===93.2 && r.p.status==="direcionado" && !r.p.confirmadoEm);
  const d = roda(p, { op:"edita_pag", forma:"maquininha", modo:"debito", parcelas:5 });
  t("débito = 1x", d.p && d.p.parcelas===1, d.p && d.p.parcelas);
  t("maquininha sem crédito ou débito: recusa", !roda(p, { op:"edita_pag", forma:"maquininha", modo:"" }).p);
  const gu = { dp_e1:clone(p) }, nv = { dp_e1:clone(r.p) };
  t("outra conta: correção volta ao guardado", travarEtapaEIsencao(gu, nv, ["dp_e1"], { naoMarcus:true }).length===1 && !nv.dp_e1.edPag && nv.dp_e1.modo==="" && nv.dp_e1.parcelas===null);
  const nm = { dp_e1:clone(r.p) };
  t("conta do Marcus: correção fica", !travarEtapaEIsencao({ dp_e1:clone(p) }, nm, ["dp_e1"], {}).length && nm.dp_e1.parcelas===3);
  const lg = { id:"LFR_Pk", linhas:[{ pid:"x1", forma:"credito", parcelas:1, valor:93.2, partes:[] }] }, ln = clone(lg); ln.linhas[0] = Object.assign(ln.linhas[0], { forma:"debito", parcelas:1, edPag:{ orig:{ forma:"credito", parcelas:1 }, hist:[{ ts:1, por:"X" }] } });
  const nl = { lf_LFR_Pk:ln };
  t("linha do lançamento: outra conta volta", travarEtapaEIsencao({ lf_LFR_Pk:lg }, nl, ["lf_LFR_Pk"], { naoMarcus:true }).length===1 && nl.lf_LFR_Pk.linhas[0].forma==="credito" && !nl.lf_LFR_Pk.linhas[0].edPag);
  const nl2 = { lf_LFR_Pk:clone(ln) };
  t("linha do lançamento: Marcus fica", !travarEtapaEIsencao({ lf_LFR_Pk:lg }, nl2, ["lf_LFR_Pk"], {}).length && nl2.lf_LFR_Pk.linhas[0].forma==="debito");
  const nl3 = { lf_LFR_Pk:clone(lg) }; nl3.lf_LFR_Pk.linhas[0].valor = 90;
  t("outra conta sem mexer no tipo: passa", !travarEtapaEIsencao({ lf_LFR_Pk:lg }, nl3, ["lf_LFR_Pk"], { naoMarcus:true }).length); }
console.log("4. Pedido de maquininha da representante leva crédito ou débito e parcelas");
{ const s0 = { dp:{ pix:[], regras:[] } };
  const pc = dpReduz(s0, { type:"DP", op:"rep_pedir", pid:"q1", kitId:"K1", rep:"Ana", rev:"Rev", forma:"credito", parcelas:4, valor:100, por:"Teste" }).patch.dp.pix[0];
  t("crédito 4x", pc.forma==="maquininha" && pc.modo==="credito" && pc.parcelas===4);
  const pd = dpReduz(s0, { type:"DP", op:"rep_pedir", pid:"q2", kitId:"K1", rep:"Ana", rev:"Rev", forma:"debito", parcelas:6, valor:50, por:"Teste" }).patch.dp.pix[0];
  t("débito = 1x", pd.modo==="debito" && pd.parcelas===1);
  const pn = dpReduz(s0, { type:"DP", op:"rep_pedir", pid:"q3", kitId:"K1", rep:"Ana", rev:"Rev", forma:"credito", valor:50, por:"Teste" }).patch.dp.pix[0];
  t("crédito sem parcelas informadas: não presume", pn.parcelas===null);
  const px = dpReduz(s0, { type:"DP", op:"rep_pedir", pid:"q4", kitId:"K1", rep:"Ana", rev:"Rev", forma:"link", valor:50, por:"Teste" }).patch.dp.pix[0];
  t("link não vira maquininha", px.forma==="link" && px.modo===""); }
console.log("\n"+ok+" certos, "+falha+" falhas"); process.exit(falha ? 1 : 0);
