// TESTE DA COMISSÃO DAS REPRESENTANTES (07/12/2026, auditoria). Confere o motor oficial (domain/comissoes.js) sem navegador e sem banco.
// Cobre: % por representante (8%, 10%, padrão, outro %), grafia, código do Agendamento, cadastros do mesmo grupo, % gravado no acerto (A),
// dívida anterior paga no mesmo acerto (B), crédito de pagamento a mais (C), e a regra de base (garantia, materiais, pendente, acerto com loja).
// Uso: node scripts/testar-comissao-rep.mjs   (saída 1 = alguma conferência falhou). Não grava nada.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const K = await jiti.import("@/apps/montagem/domain/comissoes");
const C = await jiti.import("@/apps/montagem/domain/consignado");
const R = (await jiti.import("@/apps/montagem/state/reducer")).reducer;
const V1 = C.novaVersaoRegras({id:"rv20261027", vigenciaDesde:"2026-10-27"});
let falhas = 0; const ok = (n, a, b) => { const p = Math.abs(a-b)<0.005; if(!p) falhas++; console.log((p?"ok    ":"FALHA ")+n+": "+a+(p?"":" (esperado "+b+")")); };
const REPS = [{nome:"Dayanne", pct:10}, {nome:"Lysie Karine", pct:10}, {nome:"Vanessa", pct:10}, {nome:"Teste 9,5", pct:9.5}, {nome:"Anne Asley", pct:10}];
const AGEND = {config:{representantes:[{nome:"Lysie Karine", codigo:"88", grupo:""}, {nome:"Anne Asley", codigo:"E2", grupo:"Anne"}, {nome:"Anne - PG", codigo:"EE", grupo:"Anne"}]}};
const est = (extra) => Object.assign({ comis:{pctPadrao:8, reps:REPS}, acertosConsignado:[], listagens:[], agend:AGEND }, extra||{});
const reg = (rep, valorAcerto, pags, x) => Object.assign({ id:"t"+Math.random(), tipo:"acerto", rep, rev:"Rev Teste", data:"2026-12-07", valorAcerto, valorDevido:valorAcerto,
  pagamentos:pags.map(v => ({forma:"pix", valor:v})), fin:Object.fromEntries(pags.map((v,i) => [i, {ts:"2026-12-07T12:00:00Z", conta:"Itaú"}])), recebimento:{ok:true, em:"2026-12-07T11:00:00Z", semCond:true} }, x||{});
const an = (s, r) => K.analisar(K.comisEfetiva(s), r);

console.log("— 1. Percentual por representante (base R$ 1.000,00, pago e conferido)");
ok("8% (Bruna, sem % próprio)", an(est(), reg("Bruna", 1000, [1000])).liberada, 80);
ok("10% (Dayanne)", an(est(), reg("Dayanne", 1000, [1000])).liberada, 100);
ok("10% (Lysie Karine)", an(est(), reg("Lysie Karine", 1000, [1000])).liberada, 100);
ok("10% (Vanessa)", an(est(), reg("Vanessa", 1000, [1000])).liberada, 100);
ok("sem % configurado = padrão 8%", an(est({comis:{reps:[]}}), reg("Nova", 1000, [1000])).liberada, 80);
ok("% diferente do padrão (9,5%)", an(est(), reg("Teste 9,5", 1000, [1000])).liberada, 95);
ok("grafia: VANESSA = Vanessa (10%)", an(est(), reg("VANESSA", 1000, [1000])).liberada, 100);
ok("grafia: só o 1º nome (Lysie) não vira 10%", an(est(), reg("Lysie", 1000, [1000])).liberada, 80);
ok("grupo: Anne - PG = Anne Asley (10%)", an(est(), reg("Anne - PG", 1000, [1000])).liberada, 100);
ok("código 88 do Agendamento = Lysie Karine (10%)", K.pctRepNoAcerto(est(), "Lysie", "88"), 10);
ok("código EE (grupo Anne) = 10%", K.pctRepNoAcerto(est(), "Anne", "EE"), 10);
ok("código desconhecido cai no nome (Bruna 8%)", K.pctRepNoAcerto(est(), "Bruna", "ZZ"), 8);

console.log("— 2. Base: valor do acerto (venda líquida − comissão da revendedora)");
const g = C.calcularAcerto({vendaBruta:2000, garantia:200, vez:0}, V1);
ok("crédito de garantia sai da venda líquida", g.vendaLiquida, 1800);
ok("comissão (8%) sobre o acerto com garantia", an(est(), reg("Bruna", g.valorAcerto, [g.valorAcerto])).total, Math.round(g.valorAcerto*8)/100);
ok("materiais pagos à parte não entram (paga 1.150 de 1.000 + 150)", an(est(), reg("Bruna", 1000, [1150])).liberada, 80);
ok("pagamento pendente (600 de 1.000): libera 48", an(est(), reg("Bruna", 1000, [600])).liberada, 48);
ok("pagamento pendente: previsto continua 80", an(est(), reg("Bruna", 1000, [600])).total, 80);
const semFin = reg("Bruna", 1000, [1000]); semFin.fin = {};
ok("sem OK do financeiro: nada liberado", an(est(), semFin).liberada, 0);
const loja = reg("Bruna", 1000, [1000]); loja.pagamentos[0].forma = "acerto_loja";
ok("acerto com loja não é pagamento", an(est(), loja).liberada, 0);

console.log("— A. Percentual gravado no acerto");
const hist = reg("Bruna", 1000, [1000], {comissaoRepPct:8});
ok("acerto com 8% gravado continua 80 se a Bruna passar a 10%", an(est({comis:{pctPadrao:8, reps:[{nome:"Bruna", pct:10}]}}), hist).total, 80);
ok("acerto antigo sem o campo usa o % de hoje (não foi preenchido)", an(est({comis:{pctPadrao:8, reps:[{nome:"Bruna", pct:10}]}}), reg("Bruna", 1000, [1000])).total, 100);
const sR = R(est({kits:[], cfg:{}}), {type:"__TESTE_NADA__"});
ok("pctRepNoAcerto lê o Configurador (Vanessa 10%)", K.pctRepNoAcerto(sR, "Vanessa"), 10);

console.log("— B. Dívida anterior paga no mesmo acerto");
ok("pago para o acerto novo = 700", K.pagoDe(reg("Bruna", 1000, [1000], {abatidoDivida:300})), 700);
ok("acerto novo libera 8% de 700 = 56", an(est(), reg("Bruna", 1000, [1000], {abatidoDivida:300})).liberada, 56);
const exp = reg("Bruna", 1000, [600, 400], {abatidoDivida:300}); exp.pagamentos[1].divida = 300;
ok("com destino informado (2º Pix 300 para a dívida): libera 56", an(est(), exp).liberada, 56);
const velho = reg("Bruna", 500, [200, 300], {id:"velho"}); velho.pagamentos[1].extra = true;
ok("acerto antigo recebe a comissão dos 300 (8% de 500 pagos = 40)", an(est(), velho).liberada, 40);
ok("os 300 não comissionam duas vezes (56 + 24 = 80 sobre 1.000 em caixa)", an(est(), reg("Bruna", 1000, [1000], {abatidoDivida:300})).liberada + 0.08*300, 80);

console.log("— C. Crédito de pagamento a mais");
const cr = reg("Bruna", 1000, [800], {creditoPagamento:{usado:200, itens:[{origemId:"x", valor:200}]}});
ok("pago conta o crédito (800 + 200)", K.pagoDe(cr), 1000);
ok("libera 8% de 1.000 = 80", an(est(), cr).liberada, 80);
const crN = reg("Bruna", 1000, [800], {creditoPagamento:{usado:200}}); crN.recebimento = {ok:false};
ok("crédito sem conferência do agendamento: nada liberado", an(est(), crN).liberada, 0);
const crMais = reg("Bruna", 1000, [1000], {creditoPagamento:{usado:200}});
ok("crédito acima do que falta não passa do valor do acerto", an(est(), crMais).liberada, 80);
ok("item de crédito aparece em Comissões uma vez só", K.itensComissao(K.comisEfetiva(est({acertosConsignado:[cr]})), est({acertosConsignado:[cr]}), Date.now()).filter(i => /#cred$/.test(i.id)).length, 1);

console.log("— D. Prévia da ficha (centavos)");
const vd = 1234.56, pctRev = 0.30, acertoFicha = Math.round(vd*(1-pctRev)*100)/100, comFicha = Math.round(acertoFicha*0.08*100)/100;
ok("acerto da ficha com centavos", acertoFicha, 864.19);
ok("comissão da ficha com centavos", comFicha, 69.14);

console.log(falhas ? "\n"+falhas+" conferência(s) falharam" : "\nTudo conferido");
process.exit(falhas ? 1 : 0);
