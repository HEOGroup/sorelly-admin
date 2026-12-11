// MULTA SÓ NO FINAL (08/12/2026, Marcus, caso Miriam/Edlaine): durante o acerto a multa sobre o pendente não entra na conta da tela,
// nem com "recusou negociar" nem com acordo. Ela nasce só no registro (finalizado) e só sobre o que ficou sem pagar.
// Uso: node scripts/testar-multa-so-no-final.mjs   (só memória; não grava em banco)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { derivarAcerto, contaDoRegistro, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");
let ok = 0, falha = 0;
const t = (nome, cond, det) => { if(cond){ ok++; console.log("  OK   "+nome); } else { falha++; console.log("  FALHA "+nome+(det ? " -> "+det : "")); } };
const pg = (v) => ({forma:"dinheiro", valor:v, data:"2026-12-08", descricao:"DINHEIRO", parcelas:1});
const s = inicial(), kit = {id:"KT-MF", rev:"Revendedora teste", status:"entregue", remarcacoesLista:[], vendas:[]};
// 11/12/2026: a multa sobre o pendente acabou para acerto feito a partir de 11/12; este teste confere a regra da multa no regime antigo (acerto de 08/12) e, no fim, que hoje não há multa
const base = (form, fin, dataAcerto) => ({dataAcerto:dataAcerto || "2026-12-08", finalizado:fin, versaoBase:C.versaoDoKit(s, kit), modalidade:C.modalidadeDe(s, kit.rev), especial:null, vez:0, form:Object.assign({}, FORM_ACERTO_VAZIO, form, {kitApoio:null}), condicionais:[], autoPecas:true, dividaAnterior:0});
const conta = (form, fin) => derivarAcerto(base(form, fin));

console.log("1) Miriam: venda R$ 2.528,00, nada pago, marcou 'recusou negociar'");
const miriam = {vendaBruta:2528, pagamentos:[], recusouNegociar:true};
const and = conta(miriam, false), fim = conta(miriam, true);
t("durante o acerto: multa R$ 0,00", (and.multasSoma||0)===0, and.multasSoma);
t("durante o acerto: total = joias a pagar (sem multa)", Math.abs(and.totalAPagar-and.previaAcerto.valorDevido)<0.01, and.totalAPagar+" x "+and.previaAcerto.valorDevido);
t("finalizado: multa sobre o pendente aparece (> R$ 0,00)", fim.multasSoma>0.009, fim.multasSoma);
const reg = contaDoRegistro(base(miriam, false));
t("registro grava a multa sobre o que ficou sem pagar", reg && reg.res && (reg.res.multas||0)>0.009, reg && reg.res && reg.res.multas);

console.log("2) Pagou tudo durante o acerto: nenhuma multa, nem no final");
const and2 = conta(miriam, false), pago = {vendaBruta:2528, pagamentos:[pg(and2.totalAPagar)], recusouNegociar:true};
const fim2 = conta(pago, true), reg2 = contaDoRegistro(base(pago, false));
t("finalizado e pago: multa R$ 0,00", (fim2.multasSoma||0)===0, fim2.multasSoma);
t("registro pago: multa R$ 0,00", reg2 && reg2.res && (reg2.res.multas||0)===0, reg2 && reg2.res && reg2.res.multas);

console.log("3) Acordo (parcelas) durante o acerto: a tela não mostra a multa");
const ac = {vendaBruta:2528, pagamentos:[pg(500)], acordoParcelas:[{data:"2026-12-20", valor:null}]};
t("com acordo, durante o acerto: multa R$ 0,00", (conta(ac, false).multasSoma||0)===0, conta(ac, false).multasSoma);

console.log("4) Acerto a partir de 11/12/2026: sem multa sobre o pendente, nem no final");
const hoje = C.hojeIso(), fimHoje = derivarAcerto(base(miriam, true, hoje)), regHoje = contaDoRegistro(base(miriam, false, hoje));
t("finalizado hoje: multa R$ 0,00", (fimHoje.multasSoma||0)===0, fimHoje.multasSoma);
t("registro de hoje: multa R$ 0,00", regHoje && regHoje.res && (regHoje.res.multas||0)===0, regHoje && regHoje.res && regHoje.res.multas);

console.log("\nRESUMO: "+ok+" certos, "+falha+" errados"); process.exit(falha ? 1 : 0);
