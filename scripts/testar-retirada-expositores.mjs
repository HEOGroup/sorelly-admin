// TESTE (07/12/2026): acerto SEM novo kit + Retirada de expositores, e o % da representante gravado no acerto. Reducer real, dados INVENTADOS, nada grava.
// Uso: node scripts/testar-retirada-expositores.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const K = await jiti.import("@/apps/montagem/domain/comissoes");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer"); const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };
const hoje = C.hojeIso(), pg = (v) => ({forma:"pix", valor:v, data:hoje});
const REV = "Revendedora de teste";
const novoEstado = (comis) => { const s0 = inicial(); return Object.assign({}, s0, {comis:Object.assign({pctPadrao:8, reps:[{nome:"Vanessa", pct:10}]}, comis||{}),
  listagens:[{id:"LT-A", rep:"Vanessa"}, {id:"LT-B", rep:"Bruna"}].concat(s0.listagens||[]),
  kits:[{id:"KT-A", lid:"LT-A", rev:REV, rep:"Vanessa", status:"entregue", remarcacoesLista:[], vendas:[]}, {id:"KT-B", lid:"LT-B", rev:REV, rep:"Bruna", status:"entregue", remarcacoesLista:[], vendas:[]}].concat(s0.kits||[]), acertosConsignado:[]}); };
const registrar = (s, id, form) => { const f = Object.assign({}, FORM_ACERTO_VAZIO, form); return reducer(s, {type:"ACERTO_REGISTRAR", id, vendaBruta:f.vendaBruta, pagamentos:f.pagamentos, formSnapshot:f, assinatura:"ok", regrasLidas:true}); };
const acertoDe = (s, id) => (s.acertosConsignado||[]).find(x => x.kitId===id && x.tipo==="acerto");
const ITENS = [{condicional:"990901", material:"Expositor de brincos", qtd:1}, {condicional:"990901", material:"Expositor de colares", qtd:1}, {condicional:"990902", material:"Maleta", qtd:2}];

console.log("1) % da representante gravado no acerto");
let s = registrar(novoEstado(), "KT-A", {vendaBruta:2000, pagamentos:[pg(1000)]});
let a = acertoDe(s, "KT-A");
t("acerto gravado", !!a);
t("comissaoRepPct = % do Configurador no dia (Vanessa 10%)", a && a.comissaoRepPct===10, a && a.comissaoRepPct);
const sMuda = Object.assign({}, s, {comis:Object.assign({}, s.comis, {reps:[{nome:"Vanessa", pct:12}]})});
t("mudar o Configurador depois não mexe no acerto", K.analisar(K.comisEfetiva(sMuda), acertoDe(sMuda, "KT-A")).pct===10, K.analisar(K.comisEfetiva(sMuda), acertoDe(sMuda, "KT-A")).pct);

console.log("2) Retirada só depois de não entregar o novo kit");
let sx = reducer(s, {type:"EXPOSITORES_RETIRADA", id:"KT-A", itens:ITENS});
t("sem registrar 'Não entregar novo kit' a retirada é recusada", !acertoDe(sx, "KT-A").retiradaExpositores);
s = reducer(s, {type:"KITNOVO_NAO_ENTREGAR", id:"KT-A", motivo:"Revendedora não quis o novo kit", por:"Vanessa"});
const n0 = s.acertosConsignado.length;
s = reducer(s, {type:"EXPOSITORES_RETIRADA", id:"KT-A", por:"Vanessa", itens:ITENS.map(x => Object.assign({}, x, {retirado:x.qtd}))});
a = acertoDe(s, "KT-A");
t("retirada integral = Completa (4 de 4)", a.retiradaExpositores && a.retiradaExpositores.situacao==="Completa" && a.retiradaExpositores.retirados===4, a.retiradaExpositores && a.retiradaExpositores.situacao);
t("grava condicional, material, qtd, data e representante", a.retiradaExpositores.itens[0].condicional==="990901" && a.retiradaExpositores.data===hoje && a.retiradaExpositores.rep==="Vanessa");
t("nenhum acerto novo (não duplica)", s.acertosConsignado.length===n0);
t("acerto financeiro continua igual", a.valorAcerto===acertoDe(sx, "KT-A").valorAcerto && a.semNovoKit && !a.kitNovoOk);
t("status no Consolidado = Acerto sem novo kit", K.statusDe(a)==="Acerto sem novo kit", K.statusDe(a));

console.log("3) Retirada parcial e item não localizado");
s = reducer(s, {type:"EXPOSITORES_RETIRADA", id:"KT-A", por:"Vanessa", itens:[Object.assign({}, ITENS[0], {retirado:1}), Object.assign({}, ITENS[1], {retirado:0}), Object.assign({}, ITENS[2], {retirado:1})]});
a = acertoDe(s, "KT-A");
t("parcial = 2 de 4, situação Parcial", a.retiradaExpositores.situacao==="Parcial" && a.retiradaExpositores.retirados===2, a.retiradaExpositores.situacao+" "+a.retiradaExpositores.retirados);
t("o não recolhido fica Pendente", a.retiradaExpositores.itens[1].situacao==="Pendente");
t("maleta 1 de 2 = Parcial", a.retiradaExpositores.itens[2].situacao==="Parcial");
t("retirado nunca passa da quantidade", reducer(s, {type:"EXPOSITORES_RETIRADA", id:"KT-A", itens:[Object.assign({}, ITENS[0], {retirado:9})]}).acertosConsignado.find(x => x.kitId==="KT-A" && x.tipo==="acerto").retiradaExpositores.retirados===1);

console.log("4) Com novo kit entregue, não há retirada");
let sk = registrar(novoEstado(), "KT-B", {vendaBruta:2000, pagamentos:[pg(1500)]});
sk = reducer(sk, {type:"KITNOVO_ENTREGAR", id:"KT-B", renovacao:true, condicionais:[], pecasTotal:10, pecasFaltaram:0, assinatura:"ass", regrasLidas:[]});
const sk2 = reducer(sk, {type:"EXPOSITORES_RETIRADA", id:"KT-B", itens:ITENS});
t("retirada recusada com kit entregue", !acertoDe(sk2, "KT-B").retiradaExpositores);
t("status continua Acerto + kit", K.statusDe(acertoDe(sk2, "KT-B"))!=="Acerto sem novo kit");
t("lista vazia não grava", !acertoDe(reducer(sk, {type:"EXPOSITORES_RETIRADA", id:"KT-B", itens:[]}), "KT-B").retiradaExpositores);

console.log("\nRESUMO: "+ok+" certos, "+bad+" falhas");
process.exit(bad ? 1 : 0);
