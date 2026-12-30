// Teste da diferença de brinde até R$ 10,00 que não vira dívida (30/12/2026, caso Fabiana Vaz). Só memória: não abre banco, não grava.
// Rodar: node --import ./scripts/lib/alias-src.mjs scripts/testar-isencao-brinde-auto.mjs
import { devidoDe, pagoDe, faltaDe, isencaoBrindeAutoDe, brindeConcedidoDe, totalDividaAnterior } from "@/apps/montagem/domain/comissoes";
import { pendenciasDoAcerto, inadReduz } from "@/apps/montagem/domain/inadimplencia";
import { faltaDe as faltaApp } from "../src/server/app-rep/consignado.js";
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };
const ac = (x) => Object.assign({ id:"AC1", tipo:"acerto", rev:"Teste Brinde", revCod:"000001", data:"2026-11-28", origem:"interno", internoId:"I1", valorDevido:1095.6, excedenteBrinde:4, pagamentos:[{ forma:"pix", valor:1095.6 }] }, x);

// 1) diferença de R$ 4,00 não paga: não é dívida, vira brinde concedido
let r = ac({});
t("falta zero com diferença de R$ 4,00 não paga", faltaDe(r) === 0);
t("isenção automática de R$ 4,00", isencaoBrindeAutoDe(r) === 4);
t("devido igual ao pago", devidoDe(r) === 1095.6 && pagoDe(r) === 1095.6);
t("isenção entra no brinde concedido", brindeConcedidoDe(r).isencao === 4 && brindeConcedidoDe(r).diferencaAPagar === 0);
t("app das representantes também zera", faltaApp(r) === 0);
// 2) diferença paga no acerto: sem isenção e sem crédito
r = ac({ pagamentos:[{ forma:"pix", valor:1099.6 }] });
t("diferença paga: sem isenção", isencaoBrindeAutoDe(r) === 0 && faltaDe(r) === 0 && devidoDe(r) === 1099.6);
// 3) diferença acima de R$ 10,00 continua cobrada inteira
r = ac({ excedenteBrinde:12 });
t("diferença de R$ 12,00 segue cobrada", faltaDe(r) === 12 && isencaoBrindeAutoDe(r) === 0 && faltaApp(r) === 12);
// 4) faltou joia além da diferença: só a diferença sai
r = ac({ pagamentos:[{ forma:"pix", valor:1000 }] });
t("falta de joia continua", faltaDe(r) === 95.6 && faltaApp(r) === 95.6);
// 5) pagou parte da diferença: só o resto sai, sem crédito
r = ac({ pagamentos:[{ forma:"pix", valor:1097.6 }] });
t("pagou R$ 2,00 da diferença: isenta R$ 2,00", isencaoBrindeAutoDe(r) === 2 && faltaDe(r) === 0 && devidoDe(r) === 1097.6);
// 6) diferença resolvida à parte (lançamento) e isenção do Financeiro: nunca conta duas vezes
r = ac({ brindeAParte:{ pago:4, isento:0 } });
t("diferença paga à parte: sem isenção automática", isencaoBrindeAutoDe(r) === 0 && faltaDe(r) === 0 && pagoDe(r) === 1099.6);
r = ac({ brindeAParte:{ pago:0, isento:4 } });
t("diferença isenta à parte: sem isenção automática", isencaoBrindeAutoDe(r) === 0 && faltaDe(r) === 0);
r = ac({ isencaoBrinde:{ valor:3 } });
t("isenção do Financeiro de R$ 3,00: automática só do resto", isencaoBrindeAutoDe(r) === 1 && faltaDe(r) === 0 && brindeConcedidoDe(r).isencao === 4);
// 7) dívida anterior no acerto seguinte some
const prox = ac({ id:"AC2", data:"2026-12-30", excedenteBrinde:0 });
t("sem dívida anterior no acerto seguinte", totalDividaAnterior([ac({}), prox], "Teste Brinde", "AC2") === 0);
t("com R$ 12,00 a dívida anterior aparece", totalDividaAnterior([ac({ excedenteBrinde:12 }), prox], "Teste Brinde", "AC2") === 12);
// 8) dívida já aberta na Inadimplência fecha com o histórico certo
const inad = { doServidor:true, dividas:[{ id:"d_ac_AC1", acertoId:"AC1", nome:"TESTE BRINDE", data:"2026-11-28", valor:4, faltaBase:4, acertoFalta:4, pagoBase:0, sit:"Verificar", hist:[] }], pagamentos:[], serasa:[], kits:[] };
const pend = pendenciasDoAcerto(inad, [ac({})]);
t("Inadimplência recebe a atualização", pend.atualizar.length === 1 && pend.atualizar[0].falta === 0 && pend.atualizar[0].isentoBrinde === 4);
const res = inadReduz({ inad }, { op:"do_acerto", atualizar:pend.atualizar });
const d = res.patch.inad && res.patch.inad.dividas[0];
t("dívida fica Quitada", d && d.sit === "Quitada" && d.faltaBase === 0);
t("histórico diz isenção de brinde, não pagamento", d && /brinde/i.test(d.hist[d.hist.length - 1].txt) && !/Pagamento/.test(d.hist[d.hist.length - 1].txt));

console.log(ok + " ok, " + falha + " falha(s)"); if (falha) process.exit(1);
