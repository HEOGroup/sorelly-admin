// TESTE FINANCEIRO DA CALCULADORA DE ACERTOS (28/11/2026). Confere a conta oficial com valores calculados à mão, sem navegador e sem banco.
// Cobre as regras em vigor (27/10/2026) e as CONDIÇÕES NOVAS de 28/11/2026 (versão 2, ainda sem data de vigência).
// Uso: node scripts/testar-acertos.mjs   (saída 1 = alguma conferência falhou). Não grava nada: usa só o estado de exemplo, em memória.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { derivarAcerto, contaDoRegistro, conferirRegistro, novaChanceUsada, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const { devidoDe, faltaDe } = await jiti.import("@/apps/montagem/domain/comissoes");
const O = await jiti.import("@/apps/montagem/domain/ocorrencias-acerto");
const { regrasAcertoOficiais } = await jiti.import("@/apps/montagem/domain/regras-acerto");

const BR = n => "R$ "+Number(n||0).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2});
let ok = 0, erro = 0; const falhas = [];
const confere = (nome, obtido, esperado) => { const igual = typeof esperado==="number" ? Math.abs(obtido-esperado)<0.005 : obtido===esperado; if(igual) ok++; else { erro++; falhas.push(nome+": obtido "+(typeof obtido==="number" ? BR(obtido) : obtido)+", esperado "+(typeof esperado==="number" ? BR(esperado) : esperado)); } };
const titulo = t => console.log(t);
const V1 = C.novaVersaoRegras({id:"rv20261027", vigenciaDesde:"2026-10-27"}), V2 = C.versaoCondicoes2();
const hoje = C.hojeIso(), pg = v => ({forma:"pix", valor:v, data:hoje});
const base = (v, form, extra) => Object.assign({versaoBase:v, modalidade:"padrao", especial:null, vez:0, form:Object.assign({}, FORM_ACERTO_VAZIO, form), condicionais:[], autoPecas:true, dividaAnterior:0}, extra||{});
const reg = (ct, form) => Object.assign({tipo:"acerto", data:(ct.memoria && ct.memoria.dataAcerto) || hoje, modalidade:"padrao", pagamentos:form.pagamentos||[], formSnapshot:Object.assign({}, FORM_ACERTO_VAZIO, form), excedenteBrinde:ct.excedenteBrinde, contaUnica:true, totalAPagar:ct.totalAPagar, cobrancasAParte:ct.cobrancasAParte, memoria:ct.memoria}, ct.res);

titulo("1. Faixas de comissão e brinde, limite por limite (Ouro e Prata, regras em vigor e condições novas)");
const T = {
  "em vigor · Ouro":  [V1, "padrao", [[300,15,0,0],[500,25,44,32],[700,30,88,96],[1000,35,118,122],[1600,40,196,144],[2500,40,312,188],[5000,45,368,232],[7000,45,442,282]]],
  "em vigor · Prata": [V1, "prata",  [[300,20,0,38],[500,30,44,32],[700,35,74,82],[1000,40,112,96],[1600,45,188,122],[2500,45,282,168],[5000,50,344,224],[7000,50,422,262]]],
  "novas · Ouro":     [V2, "padrao", [[300,15,0,0],[500,25,0,44],[700,30,68,82],[1000,35,118,122],[1600,40,196,144],[2500,40,312,188],[5000,45,368,232],[7000,45,442,282]]],
  "novas · Prata":    [V2, "prata",  [[300,20,0,0],[500,30,0,44],[700,35,68,82],[1000,40,112,96],[1600,45,188,122],[2500,45,282,168],[5000,50,344,224],[7000,50,422,262]]]
};
Object.keys(T).forEach(nome => { const [v, mod, tab] = T[nome], ve = C.versaoEfetiva(v, mod);
  tab.forEach((f, i) => { const pontos = [f[0]].concat(tab[i+1] ? [Math.round((tab[i+1][0]-0.01)*100)/100] : [f[0]+5000]);
    pontos.forEach(venda => { const r = C.calcularAcerto({vendaBruta:venda, vez:0}, ve);
      confere(nome+" venda "+BR(venda)+" comissão %", r.comissaoPct, f[1]); confere(nome+" venda "+BR(venda)+" brinde Normal", r.brindeNormal, f[2]); confere(nome+" venda "+BR(venda)+" brinde Select", r.brindeSelect, f[3]); }); });
  const baixo = C.calcularAcerto({vendaBruta:299.99, vez:0}, ve); confere(nome+" venda R$ 299,99 sem comissão", baixo.comissao, 0); confere(nome+" venda R$ 299,99 taxa", baixo.taxaDeslocamento, 35); confere(nome+" venda R$ 299,99 sem brinde", baixo.brindeNormal+baixo.brindeSelect, 0);
  confere(nome+" atendimento interno sem taxa", C.calcularAcerto({vendaBruta:299.99, vez:0, semTaxa:true}, ve).taxaDeslocamento, 0); });

titulo("2. Arredondamento do brinde (por categoria, depois das penalidades)");
let r = C.calcularAcerto({vendaBruta:1600, vez:1, atrasoDias:7}, V2);   // 196 x 0,83 = 162,68 · 144 x 0,83 = 119,52
confere("novas: R$ 162,68 vira R$ 163,00", r.brindeNormal, 163); confere("novas: R$ 119,52 vira R$ 120,00", r.brindeSelect, 120);
r = C.calcularAcerto({vendaBruta:1000, vez:1}, V2); confere("novas: R$ 100,30 vira R$ 100,00", r.brindeNormal, 100); confere("novas: R$ 103,70 vira R$ 104,00", r.brindeSelect, 104);
r = C.calcularAcerto({vendaBruta:1000, vez:1}, V1); confere("em vigor: R$ 100,30 vira R$ 101,00 (para cima)", r.brindeNormal, 101);
r = C.calcularAcerto({vendaBruta:2500, vez:0, valorPago:1425, cobrancas:0}, V2);   // 1.500 de acerto, falta 5% = 80%: 188 x 0,8 = 150,40
confere("novas: R$ 150,40 vira R$ 150,00", r.brindeSelect, 150);

titulo("3. Limites exatos de 5% e 10% de pendência");
const lim = (v, form, pago) => derivarAcerto(base(v, Object.assign({}, form, {pagamentos:[pg(pago)]})));
let f3 = {vendaBruta:2000, materiaisValor:100};   // condições novas: base = 1.200 + 100 de material = 1.300
let d = lim(V2, f3, 1300); confere("novas: pago integral, brinde cheio", d.libN, 196); confere("novas: base da pendência com material", d.baseAcerto, 1300);
d = lim(V2, f3, 1235); confere("novas: falta exatamente 5% = 80%", d.libN, 157); confere("novas: falta exatamente 5% = 80% (Select)", d.libS, 115);
d = lim(V2, f3, 1234.99); confere("novas: falta 5% + R$ 0,01 = 50%", d.libN, 98);
d = lim(V2, f3, 1170); confere("novas: falta exatamente 10% = 50%", d.libN, 98); confere("novas: falta exatamente 10% = 50% (Select)", d.libS, 72);
d = lim(V2, f3, 1169.99); confere("novas: falta 10% + R$ 0,01 = sem brinde", d.libN, 0);
let f3b = {vendaBruta:788};   // em vigor: 788 - 30% = 551,60
d = lim(V1, f3b, 524.02); confere("em vigor: falta exatamente 5% (R$ 27,58 de R$ 551,60) = 80%", d.libN, 71);
d = lim(V1, f3b, 496.44); confere("em vigor: falta exatamente 10% = 50%", d.libN, 44);
d = lim(V1, {vendaBruta:2000, materiaisValor:100}, 1200); confere("em vigor: material fora da base (joias pagas = brinde cheio)", d.libN, 196);

titulo("4. Multa do valor pendente e dívida (acerto ANTES de 11/12/2026, quando a multa ainda existia)");
const ANTES = {dataAcerto:"2026-12-10"};   // 11/12/2026: a multa sobre o pendente acabou; estas contas valem para acerto de antes (registro antigo)
let f4 = {vendaBruta:2000, pagamentos:[pg(1000)]}, ct = contaDoRegistro(base(V2, f4, ANTES)), rg = reg(ct, f4);
confere("novas: multa de 5% sobre R$ 200,00", ct.res.multaPendente, 10); confere("novas: valor a pagar", ct.totalAPagar, 1210); confere("novas: dívida = valor a pagar", devidoDe(rg), 1210); confere("novas: falta na Inadimplência", faltaDe(rg), 210);
ct = contaDoRegistro(base(V1, f4, ANTES)); confere("em vigor: multa de 10% sobre R$ 200,00", ct.res.multaPendente, 20); confere("em vigor: valor a pagar", ct.totalAPagar, 1220);
f4 = {vendaBruta:2000, materiaisValor:115, tagsDanificadas:3, pagamentos:[pg(1200)]}; ct = contaDoRegistro(base(V2, f4, ANTES)); rg = reg(ct, f4);   // pagou só as joias: faltam R$ 130,00 de material e tags
confere("novas: dívida só de material tem multa de 5% (R$ 6,50)", ct.res.multaPendente, 6.5); confere("novas: multa não incide sobre ela mesma", ct.res.multas, 6.5);
confere("novas: valor a pagar", ct.totalAPagar, 1336.5); confere("novas: dívida", devidoDe(rg), 1336.5); confere("novas: falta", faltaDe(rg), 136.5); confere("novas: falta 9,77% = brinde 50%", ct.res.brindeNormal, 98);
ct = contaDoRegistro(base(V1, f4)); rg = reg(ct, f4); confere("em vigor: material não pago é dívida, sem multa", faltaDe(rg), 130);
ct = contaDoRegistro(base(V2, {vendaBruta:2000, pagamentos:[pg(1200)]})); confere("novas: acerto pago por inteiro não tem multa", ct.res.multas, 0);

titulo("5. Brindes: escolha provisória, direito definitivo e diferença com pendência (exemplo da direção)");
const brindes = [{cat:"normal", valor:212, cod:"N1"}, {cat:"bb", valor:154, cod:"BB0001"}], cabem = [{cat:"normal", valor:150, cod:"N2"}, {cat:"bb", valor:110, cod:"BB0002"}];
d = derivarAcerto(base(V2, {vendaBruta:2000, brindes}));
confere("sem pagamento: escolha provisória", d.escolhaProvisoria, true); confere("sem pagamento: direito cheio", d.libN, 196); confere("sem pagamento: diferença provisória", d.excedenteBrinde, 26); confere("sem pagamento: total previsto", d.totalAPagar, 1226);
confere("sem pagamento não é acerto finalizado sem pagamento", derivarAcerto(base(V2, {vendaBruta:2000, brindes}, {finalizado:true})).escolhaProvisoria, false);
d = derivarAcerto(base(V2, {vendaBruta:2000, brindes, pagamentos:[pg(1000)]}));
confere("pagou R$ 1.000,00: sem direito", d.libN+d.libS, 0); confere("pagou R$ 1.000,00: trava a entrega", d.brindeSemDireito, true); confere("pagou R$ 1.000,00: diferença sai da conta", d.excedenteBrinde, 0);
confere("pagou R$ 1.000,00: gravação recusada com brinde", !!contaDoRegistro(base(V2, {vendaBruta:2000, brindes, pagamentos:[pg(1000)]})).bloqueio, true);
ct = contaDoRegistro(base(V2, {vendaBruta:2000, brindes:[], pagamentos:[pg(1000)]}, ANTES));
confere("brindes retirados: acerto parcial fecha", ct.bloqueio, ""); confere("brindes retirados: pendência de R$ 200,00 + multa", ct.memoria.restante, 210); confere("brindes retirados: nenhuma dívida de brinde", ct.excedenteBrinde, 0);
d = derivarAcerto(base(V2, {vendaBruta:2000, brindes, pagamentos:[pg(1150)]}));
confere("pagou R$ 1.150,00: direito 80%", d.libN, 157); confere("pagou R$ 1.150,00: diferença proibida com pendência", d.excedenteProibido, true); confere("pagou R$ 1.150,00: não cobra a diferença", d.excedenteBrinde, 0); confere("pagou R$ 1.150,00: trava até acertar a escolha", d.brindeSemDireito, true);
ct = contaDoRegistro(base(V2, {vendaBruta:2000, brindes:cabem, pagamentos:[pg(1150)]}, ANTES));
confere("brindes dentro do direito: fecha", ct.bloqueio, ""); confere("brindes dentro do direito: multa 5% de R$ 50,00", ct.res.multaPendente, 2.5); confere("brindes dentro do direito: valor a pagar", ct.totalAPagar, 1202.5);
d = derivarAcerto(base(V2, {vendaBruta:2000, brindes, pagamentos:[pg(1200)]}));
confere("acerto quitado: diferença permitida", d.excedenteBrinde, 26); confere("acerto quitado: falta só a diferença", d.restanteTotal, 26); confere("acerto quitado: sem trava de direito", d.brindeSemDireito, false);
d = derivarAcerto(base(V2, {vendaBruta:2000, brindes, pagamentos:[pg(1000), pg(226)]})); confere("completou o pagamento: direito volta", d.libN, 196); confere("completou o pagamento: nada falta", d.restanteTotal, 0);
let ant = Infinity, mono = true; for(let pago = 1200; pago>=100; pago -= 25){ const x = derivarAcerto(base(V2, {vendaBruta:2000, brindes, pagamentos:[pg(pago)]})); if(x.libN>ant) mono = false; ant = x.libN; }
confere("direito nunca sobe quando o pagamento cai", mono, true);
d = derivarAcerto(base(V2, {vendaBruta:480, brindes:[{cat:"bb", valor:40, cod:"BB0003"}], pagamentos:[pg(408)]}));   // venda abaixo de R$ 500: sem brinde em nenhuma modalidade
confere("novas: venda abaixo de R$ 500,00 sem brinde", d.libN+d.libS, 0); confere("brinde sem direito não é gravado como entregue", contaDoRegistro(base(V2, {vendaBruta:480, brindes:[{cat:"bb", valor:40, cod:"BB0003"}], pagamentos:[pg(408)]})).brindeBloqueado, true);

titulo("6. Materiais, tags, trocas e crédito de garantia");
d = derivarAcerto(base(V2, {vendaBruta:480, materiaisValor:100, tagsDanificadas:2}));
confere("material não muda a faixa (venda R$ 480,00 = 15%)", d.previaAcerto.comissaoPct, 15); confere("material não entra na venda", d.previaAcerto.vendaLiquida, 480); confere("material e tags sem comissão no total", d.totalAPagar, 408+100+10);
d = derivarAcerto(base(V2, {vendaBruta:1000, garantia:300})); confere("garantia reduz a venda antes da faixa (R$ 700,00 = 30%)", d.previaAcerto.comissaoPct, 30); confere("garantia usada", d.garantiaUsada, 300); confere("garantia sem sobra", d.garantiaSobra, 0);
d = derivarAcerto(base(V2, {vendaBruta:1000, garantia:1200})); confere("crédito maior que a venda: usa só a venda", d.garantiaUsada, 1000); confere("crédito maior que a venda: sobra para depois", d.garantiaSobra, 200); confere("crédito maior que a venda: comissão zero, nunca negativa", d.previaAcerto.comissao, 0);
ct = contaDoRegistro(base(V2, {vendaBruta:1000, garantia:1200, pagamentos:[pg(35)]})); confere("sobra de garantia vai para o registro", ct.garantiaSobra, 200); confere("crédito não é consumido duas vezes", ct.memoria.garantiaUsada+ct.memoria.garantiaSobra, 1200);
d = derivarAcerto(base(V2, {vendaBruta:950, trocas:[{tipo:"anterior", novaValor:150, antigaValor:100}]})); confere("troca com diferença para mais sobe a venda", d.vendaEfetiva, 1000); confere("troca para mais muda a faixa (35%)", d.previaAcerto.comissaoPct, 35);
d = derivarAcerto(base(V2, {vendaBruta:1010, trocas:[{tipo:"anterior", novaValor:80, antigaValor:100}]})); confere("troca com diferença para menos desce a venda", d.vendaEfetiva, 990); confere("troca para menos muda a faixa (30%)", d.previaAcerto.comissaoPct, 30);

titulo("7. Dívida anterior e pagamento conjunto");
d = derivarAcerto(base(V2, {vendaBruta:2000, pagamentos:[pg(1500)]}, {dividaAnterior:300}));
confere("pagamento único quita a dívida antiga primeiro", d.abateDivida, 300); confere("o resto paga o acerto: brinde cheio", d.libN, 196); confere("nada falta", d.restanteTotal, 0);
d = derivarAcerto(base(V2, {vendaBruta:2000, pagamentos:[pg(1300)]}, {dividaAnterior:300}));
confere("dinheiro da dívida antiga não conta no acerto atual", d.libN, 0); confere("falta do acerto atual", d.faltaAtual, 200); confere("devendo duas vezes: pelas regras antigas não sairia", d.kitNovoPelasRegras, false); confere("28/12/2026: kit novo sempre liberado, mesmo devendo duas vezes", d.kitNovoLiberado, true); confere("sem aviso de dívida travando o kit", d.blocoDivida, "");

titulo("8. Remarcações, atraso em dias úteis, isenções e feriados de Curitiba");
const pen = (vez, dias) => C.calcularAcerto({vendaBruta:1000, vez, atrasoDias:dias}, V2);
confere("1ª remarcação: 35% - 5", pen(1, 0).comissaoPct, 30); confere("2ª remarcação: 35% - 8 (não soma a 1ª)", pen(2, 0).comissaoPct, 27); confere("3ª remarcação: 35% - 15", pen(3, 0).comissaoPct, 20); confere("5ª remarcação repete a 3ª", pen(5, 0).comissaoPct, 20);
confere("3ª remarcação: sem brinde", pen(3, 0).brindeNormal+pen(3, 0).brindeSelect, 0);
confere("até o 5º dia útil sem perda", pen(0, 5).comissaoPct, 35); confere("6º dia útil: -1", pen(0, 6).comissaoPct, 34); confere("30º dia útil: -25", pen(0, 30).comissaoPct, 10); confere("31º dia útil: perde tudo", pen(0, 31).comissao, 0); confere("31º dia útil: caso para análise do Jurídico", pen(0, 31).juridico, true);
r = pen(2, 10); confere("2ª remarcação + 10º dia útil: 35 - 8 - 5", r.comissaoPct, 22); confere("brinde Normal 118 x 0,45 = 53", r.brindeNormal, 53); confere("brinde Select 122 x 0,45 = 55", r.brindeSelect, 55);
confere("comissão nunca fica negativa (3ª remarcação + 30º dia útil)", pen(3, 30).comissaoPct, 0);
confere("isenção: só a ocorrência da revendedora pesa", C.vezCobravel([{isenta:true, responsavel:"sorelly"}, {isenta:false, responsavel:"revendedora"}, {isenta:true, responsavel:"representante"}]), 1);
confere("responsável Sorelly não pesa", O.ocorrenciaPesa({responsavel:"sorelly"}), false); confere("responsável representante não pesa", O.ocorrenciaPesa({responsavel:"representante"}), false); confere("motivo sério com prova não pesa", O.ocorrenciaPesa({responsavel:"motivo_serio"}), false); confere("revendedora pesa", O.ocorrenciaPesa({responsavel:"revendedora"}), true);
confere("04/09 a 09/09/2026: fim de semana, 7 de setembro e padroeira de Curitiba = 1 dia útil", O.diasUteisDeAtraso("2026-09-04", "2026-09-09"), 1);
confere("13/11 a 23/11/2026: 15 e 20 de novembro fora = 5 dias úteis", O.diasUteisDeAtraso("2026-11-13", "2026-11-23"), 5);
confere("13/11 a 24/11/2026 = 6 dias úteis (primeiro dia com perda)", O.diasUteisDeAtraso("2026-11-13", "2026-11-24"), 6);
confere("no dia marcado: zero", O.diasUteisDeAtraso("2026-11-13", "2026-11-13"), 0); confere("sem data original: zero, nada inventado", O.diasUteisDeAtraso("", "2026-11-24"), 0);
confere("feriado extra do RH conta", O.diasUteisDeAtraso("2026-11-23", "2026-11-25", {"2026-11-24":"Feriado local"}), 1);
confere("sem pré-acerto conferido", O.preAcertoConferido({}), false); confere("pré-acerto conferido pela representante", O.preAcertoConferido({preAcerto:{conferido:true}}), true);

titulo("9. Venda mínima, nova chance e renovação");
const med = (ants, venda, extra, v) => derivarAcerto(base(v || V1, {vendaBruta:venda, vendasAnteriores:ants, pagamentos:[pg(99999)]}, extra));
d = med([400, 450, 300], 480); confere("média de 4 vendas", d.minimo.media, 407.5); confere("média abaixo de R$ 500,00: pelas regras antigas bloquearia", d.kitNovoPelasRegras, false); confere("28/12/2026: kit novo sempre liberado", d.kitNovoLiberado, true); confere("motivo guardado só como registro", d.kitNovoAvisoRegras.indexOf("Média das vendas abaixo")===0, true); confere("nova chance não é mais oferecida", d.novaChanceDisponivel, false);
d = derivarAcerto(base(V1, {vendaBruta:480, vendasAnteriores:[400, 450, 300], novaChance:true, pagamentos:[pg(99999)]})); confere("nova chance libera o kit", d.kitNovoLiberado, true); confere("nova chance fica marcada", d.novaChanceAplicada, true);
d = derivarAcerto(base(V1, {vendaBruta:480, vendasAnteriores:[400, 450, 300], novaChance:true, pagamentos:[pg(99999)]}, {novaChanceUsada:true})); confere("segunda nova chance não existe (pelas regras antigas)", d.kitNovoPelasRegras, false); confere("mesmo assim o kit novo sai", d.kitNovoLiberado, true);
confere("nova chance usada vem do acerto gravado", novaChanceUsada([{rev:"Ana", tipo:"acerto", novaChance:true}, {rev:"Bia", tipo:"acerto"}], "Ana"), true); confere("outra revendedora não usou", novaChanceUsada([{rev:"Ana", tipo:"acerto", novaChance:true}], "Bia"), false);
d = med([0, 900, 900], 600); confere("venda zero entra na média", d.minimo.media, 600); confere("média de R$ 600,00 libera", d.kitNovoLiberado, true);
d = med([], 480); confere("menos de 4 vendas: usa as que existem", d.minimo.qtd, 1); confere("uma venda de R$ 480,00 bloquearia pelas regras antigas", d.kitNovoPelasRegras, false);
d = med([650], 700, {semTaxa:true}); confere("atendimento interno: referência R$ 700,00", d.minimo.ref, 700); confere("média R$ 675,00 bloquearia no interno pelas regras antigas", d.kitNovoPelasRegras, false); confere("interno: kit novo sempre liberado", d.kitNovoLiberado, true);
d = med([650], 700); confere("representante: referência R$ 500,00", d.minimo.ref, 500); confere("média R$ 675,00 libera com representante", d.kitNovoLiberado, true);
d = derivarAcerto(base(V2, {vendaBruta:2000, vendasAnteriores:[2000, 2000, 2000], pagamentos:[pg(950)]})); confere("menos de 80% pago: registro das regras antigas", d.kitNovoAvisoRegras.indexOf("Pagou menos de 80%")===0, true); confere("menos de 80% pago: kit novo sai igual", d.kitNovoLiberado, true);

titulo("10. Peças para o próximo mês");
const pc = (v, venda, acerto, aberto, dia) => C.pecasProximoMes(venda, acerto, aberto, v.pecasProx, dia || "2026-12-06").liberadas;   // regra antiga (antes de 07/12/2026); a de 100 peças fica em testar-pecas-prox-100.mjs
[[999.99,0],[1000,10],[2000,15],[3000,20],[5000,35],[6999.99,35],[7000,50],[20000,50]].forEach(x => confere("novas: venda "+BR(x[0])+" = "+x[1]+" peças", pc(V2, x[0], 1000, 0), x[1]));
confere("em vigor: venda R$ 7.000,00 = 35 peças", pc(V1, 7000, 1000, 0), 35);
confere("desde 07/12/2026: venda R$ 5.000,01 = 100 peças", pc(V2, 5000.01, 1000, 0, "2026-12-07"), 100);
confere("desde 07/12/2026: venda R$ 5.000,00 = regra antiga", pc(V2, 5000, 1000, 0, "2026-12-07"), 35);
confere("quitado = 100%", pc(V2, 3500, 1000, 0), 20); confere("até 5% = 75%", pc(V2, 3500, 1000, 50), 15); confere("até 10% = 50%", pc(V2, 3500, 1000, 100), 10); confere("acima de 10% = 0", pc(V2, 3500, 1000, 100.01), 0);
confere("35 x 75% = 26,25: arredonda para baixo", pc(V2, 5000, 1000, 50), 26); confere("15 x 50% = 7,5: arredonda para baixo", pc(V2, 2000, 1000, 100), 7);

titulo("11. Vigência, versão aplicada e registros antigos");
confere("condições novas ainda desligadas", C.condicoes2Ativas("2099-12-31"), false); confere("data de vigência vazia", C.VIGENCIA_CONDICOES_2, null);
confere("acerto de hoje usa as regras em vigor", derivarAcerto(base(V1, {vendaBruta:2000})).condicoes, 1); confere("versão do acerto sem data efetiva = a do kit", C.versaoDoAcerto(V1, "2099-12-31"), V1);
confere("versão das condições novas se identifica", derivarAcerto(base(V2, {vendaBruta:2000})).regras.condicoes, 2);
confere("registro antigo não é recalculado", conferirRegistro({contaUnica:false, formSnapshot:{}}, V1).semMemoria, true);
f4 = {vendaBruta:2000, materiaisValor:115, tagsDanificadas:3, pagamentos:[pg(1200)]}; ct = contaDoRegistro(base(V2, f4)); rg = reg(ct, f4);
confere("conferência do registro: conta refeita bate", conferirRegistro(rg, V2).ok, true);
const adulterado = conferirRegistro(Object.assign({}, rg, {comissao:rg.comissao+50, valorDevido:rg.valorDevido-50}), V2);
confere("conferência do registro: número alterado é apontado", adulterado.ok, false); confere("campo apontado", adulterado.divergencias.map(x => x.campo).join(","), "comissao,valorDevido");
confere("memória de cálculo guarda a base", ct.memoria.baseDaPendencia, 1330); confere("memória de cálculo guarda a versão", ct.memoria.regras.id, C.ID_CONDICOES_2);
titulo("4b. Fim da multa sobre o valor pendente (11/12/2026): acerto de hoje não tem multa automática; acerto antigo segue como foi");
confere("data de corte", C.SEM_MULTA_PENDENTE_DESDE, "2026-12-11"); confere("10/12 ainda tinha multa", C.multaPendenteVale("2026-12-10"), true); confere("11/12 já não tem", C.multaPendenteVale("2026-12-11"), false);
{ const fh = {vendaBruta:2000, pagamentos:[pg(1000)]};
  let c = contaDoRegistro(base(V1, fh)), g = reg(c, fh); confere("hoje, em vigor: sem multa sobre R$ 200,00", c.res.multas, 0); confere("hoje, em vigor: valor a pagar sem multa", c.totalAPagar, 1200); confere("hoje: dívida sem multa", devidoDe(g), 1200); confere("hoje: falta R$ 200,00", faltaDe(g), 200); confere("hoje: conferência do registro bate", conferirRegistro(g, V1).ok, true);
  c = contaDoRegistro(base(V2, fh)); confere("hoje, condições novas: sem multa", c.res.multas, 0);
  const fl = Object.assign({}, fh, {multaEdit:{valor:15}}); c = contaDoRegistro(base(V1, fl)); confere("multa lançada à mão continua valendo", c.res.multas, 15);
  const fa = {vendaBruta:2000, pagamentos:[pg(1000)]}; c = contaDoRegistro(base(V1, fa, ANTES)); g = reg(c, fa); confere("acerto de 10/12 guardado com multa confere sem divergência hoje", conferirRegistro(g, V1).ok, true); confere("acerto de 10/12 mantém a multa de R$ 20,00", g.multas, 20); }
const of = regrasAcertoOficiais();
confere("leitura das regras: versão vigente", of.versaoVigente.condicoes, 1); confere("leitura das regras: multa sobre o pendente acabou (11/12/2026)", of.pagamento.multaSobrePendentePct, 0); confere("leitura das regras: condições novas desligadas", of.condicoesNovas.ativas, false);
confere("leitura das regras: condições novas também sem multa", of.condicoesNovas.pagamento.multaSobrePendentePct, 0); confere("leitura das regras: brinde novo de R$ 500,00 (Select)", of.condicoesNovas.comissaoEBrinde.kitNormal[1].brindeSelect, 44); confere("leitura das regras: só leitura", of.somenteLeitura, true);

titulo("12. Gravação: tela = registro = dívida, sem duplicar");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer"); const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");
const comKit = () => { const s0 = inicial(); return Object.assign({}, s0, {kits:[{id:"KT-TESTE", rev:"Revendedora de teste", status:"entregue", remarcacoesLista:[], vendas:[]}].concat(s0.kits||[])}); };   // kit só em memória
let s = comKit(); const kit = (s.kits||[]).find(k => k && k.rev && k.status!=="acertado" && C.versaoDoKit(s, k));
if(!kit) { erro++; falhas.push("estado de exemplo sem kit aberto: a gravação não foi testada"); }
else {
  const fG = Object.assign({}, FORM_ACERTO_VAZIO, {vendaBruta:2000, materiaisValor:115, tagsDanificadas:3, pagamentos:[pg(1200)]});
  const acao = {type:"ACERTO_REGISTRAR", id:kit.id, vendaBruta:2000, valorPago:1200, pagamentos:fG.pagamentos, formSnapshot:fG, tagsDanificadas:3, tagsValor:15};
  const antes = (s.acertosConsignado||[]).length, tela = derivarAcerto({finalizado:true, versaoBase:C.versaoDoKit(s, kit), modalidade:C.modalidadeDe(s, kit.rev), especial:C.comissaoEspecialDe(s, kit.rev), vez:C.vezCobravel(kit.remarcacoesLista), form:Object.assign({}, fG, {kitApoio:null}), condicionais:[], autoPecas:true, dividaAnterior:0});
  s = reducer(s, acao); const gravado = (s.acertosConsignado||[]).find(x => x.kitId===kit.id && x.tipo==="acerto");
  confere("um acerto gravado", (s.acertosConsignado||[]).length-antes, 1);
  if(gravado){ confere("valor a pagar: tela = registro", gravado.totalAPagar, tela.totalAPagar); confere("dívida = valor a pagar", devidoDe(gravado), tela.totalAPagar); confere("falta = restante da tela", faltaDe(gravado), tela.restanteTotal);
    confere("comissão: tela = registro", gravado.comissao, tela.previaAcerto.comissao); confere("registro guarda a memória de cálculo", !!(gravado.memoria && gravado.memoria.regras), true); confere("registro guarda a versão das regras", gravado.regrasCondicoes, 1);
    confere("conferência do registro gravado", conferirRegistro(gravado, C.versaoDoKit(s, kit)).ok, true); }
  s = reducer(s, acao); s = reducer(s, acao); confere("finalizar de novo não grava outro acerto", (s.acertosConsignado||[]).length-antes, 1);
  let s2 = comKit(); const k2 = (s2.kits||[]).find(k => k && k.rev && k.status!=="acertado"), a2 = (s2.acertosConsignado||[]).length;
  const fB = Object.assign({}, FORM_ACERTO_VAZIO, {vendaBruta:2000, brindes, pagamentos:[pg(1000)]});
  s2 = reducer(s2, {type:"ACERTO_REGISTRAR", id:k2.id, vendaBruta:2000, pagamentos:fB.pagamentos, formSnapshot:fB, brindesLancados:brindes});
  confere("brinde sem direito: o acerto não é gravado", (s2.acertosConsignado||[]).length-a2, 0);
  s2 = reducer(s2, {type:"KIT_PRE_ACERTO", id:k2.id, atrasoDias:6, dataOriginal:"2026-11-13", diasCalculados:6, por:"Teste"});
  s2 = reducer(s2, {type:"KIT_PRE_ACERTO", id:k2.id, atrasoDias:2, dataOriginal:"2026-11-19", justificativa:"Data digitada errada", por:"Teste"});
  const pa = (s2.kits.find(k => k.id===k2.id)||{}).preAcerto || {};
  confere("pré-acerto conferido", !!pa.conferido, true); confere("primeira data preservada", pa.primeiraData, "2026-11-13"); confere("data corrigida vale", pa.dataOriginal, "2026-11-19");
  confere("correção registrada (data e dias)", (pa.edicoes||[]).length, 2); const e0 = (pa.edicoes||[])[0] || {};
  confere("histórico: antes", e0.de, "2026-11-13"); confere("histórico: depois", e0.para, "2026-11-19"); confere("histórico: justificativa", e0.justificativa, "Data digitada errada"); confere("histórico: quem", e0.por, "Teste"); confere("histórico: origem", e0.origem, "manual"); confere("histórico: data e hora", e0.em>0, true);
  s2 = reducer(s2, {type:"KIT_REMARCAR", id:k2.id, responsavel:"sorelly", motivo:"Atraso da própria Sorelly", por:"Teste"}); s2 = reducer(s2, {type:"KIT_REMARCAR", id:k2.id, responsavel:"revendedora", por:"Teste"});
  const lst = (s2.kits.find(k => k.id===k2.id)||{}).remarcacoesLista || [];
  confere("ocorrência da Sorelly não pesa, a da revendedora pesa", C.vezCobravel(lst), 1); confere("responsável gravado na ocorrência", lst.map(x => x.responsavel).join(","), "sorelly,revendedora");
  s2 = reducer(s2, {type:"REGRAS_CONSIGNADO_ATUALIZAR", campos:{faixas:[{min:300, pct:99, bn:0, bb:0}]}}); confere("regra não muda mais pelo navegador", (s2.regrasConsignado.versoes||[]).length, 1);
}

titulo("13. Correções de 28/11/2026: caso real dos R$ 24,00, brindes sem compensação, códigos iguais e entrega do novo kit");
{
  // Caso real (só os números, sem nome): venda R$ 1.554,00, 35%, dois materiais MP de R$ 12,00 não devolvidos, pago R$ 1.034,10 no Pix.
  const fR = {vendaBruta:1554, materiaisValor:24, brindes:[{cat:"bb", valor:28, codigo:"BB0638"}, {cat:"bb", valor:88, codigo:"BB0627"}, {cat:"normal", valor:112, codigo:"A1849014"}], pagamentos:[pg(1034.10)]};
  let x = derivarAcerto(base(V1, fR));
  confere("caso real: comissão 35%", x.previaAcerto.comissaoPct, 35); confere("caso real: comissão R$ 543,90", x.previaAcerto.comissao, 543.90); confere("caso real: valor do acerto R$ 1.010,10", x.previaAcerto.valorAcerto, 1010.10);
  confere("caso real: materiais R$ 24,00 à parte", x.materiaisValor, 24); confere("caso real: total a pagar R$ 1.034,10", x.totalAPagar, 1034.10); confere("caso real: total = valor do acerto + materiais", x.totalAPagar, x.previaAcerto.valorAcerto+x.materiaisValor);
  confere("caso real: quitado, nada falta", x.restanteTotal, 0); confere("caso real: sem excedente de brinde", x.excedenteBrinde, 0); confere("caso real: brinde cheio (material fora da base)", x.libN, 118);
  const ctR = contaDoRegistro(base(V1, fR)), rgR = reg(ctR, fR);
  confere("caso real: cobranças à parte gravadas", ctR.cobrancasAParte, 24); confere("caso real: dívida do registro = total a pagar", devidoDe(Object.assign({}, rgR, ctR.res, {cobrancasAParte:ctR.cobrancasAParte})), 1034.10);
  confere("caso real: comissão da representante não inclui o material", ctR.res.valorAcerto, 1010.10);

  // Brindes: direito Normal R$ 118,00 e BB R$ 122,00 (venda R$ 1.554,00, acerto pago). Um saldo nunca cobre o excedente do outro.
  const fb = (n, b, pago) => ({vendaBruta:1554, brindes:[{cat:"normal", valor:n, codigo:"N1"}, {cat:"bb", valor:b, codigo:"BB0001"}], pagamentos:[pg(pago)]});
  x = derivarAcerto(base(V1, fb(50, 150, 1010.10))); confere("BB a mais com saldo no Normal: o Normal complementa, sem excedente", x.excedenteBrinde, 0); confere("BB a mais com saldo no Normal: total sem cobrança", x.totalAPagar, 1010.10);
  x = derivarAcerto(base(V1, fb(50, 150, 1010.10), {brindeCompensa:false})); confere("regra separada (só acerto gravado assim): excedente BB R$ 28,00", x.excedenteSelect, 28);
  // Caso Monica (venda R$ 4.000,00, Ouro: Normal 312, BB 188): Normal usado 276 (sobram 36), BB usado 218 (passa 30)
  const fM = {vendaBruta:4000, brindes:[{cat:"normal", valor:188, codigo:"N1"}, {cat:"bb", valor:32, codigo:"B1"}, {cat:"bb", valor:28, codigo:"B2"}, {cat:"bb", valor:44, codigo:"B3"}, {cat:"bb", valor:44, codigo:"B4"}, {cat:"bb", valor:38, codigo:"B5"}, {cat:"normal", valor:44, codigo:"N2"}, {cat:"normal", valor:44, codigo:"N3"}, {cat:"bb", valor:32, codigo:"B6"}], pagamentos:[pg(2500)]};
  x = derivarAcerto(base(V1, fM)); confere("Monica: BB passou R$ 30,00 e o Normal cobre", x.excedenteBrinde, 0); confere("Monica: restam R$ 6,00 no Normal", x.confBrinde.restanteNormal, 6); confere("Monica: Normal usado R$ 306,00", x.confBrinde.usadoNormal, 306);
  x = derivarAcerto(base(V1, fb(150, 50, 1010.10))); confere("Normal a mais com saldo no BB: excedente Normal R$ 32,00", x.excedenteNormal, 32); confere("Normal a mais com saldo no BB: BB sem excedente", x.excedenteSelect, 0); confere("Normal a mais: entra no total", x.totalAPagar, 1042.10);
  x = derivarAcerto(base(V1, fb(150, 150, 1010.10))); confere("os dois a mais: soma R$ 60,00", x.excedenteBrinde, 60); confere("os dois a mais: restante = só a diferença", x.restanteTotal, 60);
  x = derivarAcerto(base(V1, fb(118, 122, 1010.10))); confere("no limite dos dois direitos: sem excedente", x.excedenteBrinde, 0);
  x = derivarAcerto(base(V1, fb(50, 150, 800))); confere("pendência acima de 10%: brinde não sai e não é cobrado", x.excedenteBrinde, 0);
  x = derivarAcerto(base(V1, fb(50, 150, 1010.10), {brindeCompensa:true})); confere("acerto antigo: revisto pela conta de antes (BB abatido do Normal)", x.excedenteBrinde, 0);
  const fA = fb(50, 150, 1010.10), ctA = contaDoRegistro(base(V1, fA, {brindeCompensa:true})), rgA = reg(ctA, fA);
  confere("acerto antigo gravado sem excedente continua conferindo", conferirRegistro(Object.assign({}, rgA, ctA.res, {memoria:Object.assign({}, ctA.memoria, {brindeSeparado:undefined})}), V1).ok, true);
  const ctN = contaDoRegistro(base(V1, fA)); confere("acerto novo grava a conta com compensação na memória", ctN.memoria.brindeSeparado, false); confere("acerto novo: sem excedente (Normal complementa o BB)", ctN.excedenteBrinde, 0);

  // 03/12/2026 (Marcus): regra vigente = crédito Normal vale para Normal e BB; crédito BB só para BB. Direito Normal 100 e BB 100 nos cenários.
  const cb = (ln, lb, dn, db, comp) => C.conferirBrindes([{cat:"normal", valor:ln}, {cat:"bb", valor:lb}], dn, db, comp);
  confere("cenário 1: Normal sobra R$ 36 e BB passa R$ 30: sobra R$ 6, sem excedente", cb(64, 130, 100, 100).excedente, 0); confere("cenário 1: saldo Normal R$ 6,00", cb(64, 130, 100, 100).restanteNormal, 6);
  confere("cenário 2: Normal sobra R$ 20 e BB passa R$ 30: R$ 10 a pagar", cb(80, 130, 100, 100).excedente, 10);
  confere("cenário 3: Normal passa R$ 30 e BB sobra R$ 36: R$ 30 a pagar (BB não cobre Normal)", cb(130, 64, 100, 100).excedente, 30);
  confere("cenário 4: tudo zerado: sem diferença", cb(0, 0, 0, 0).excedente, 0);
  confere("cenário 5: Normal sobra R$ 50 e BB passa R$ 50: sem diferença", cb(50, 150, 100, 100).excedente, 0);
  confere("padrão da função (sem 4º argumento) = compensa", cb(64, 130, 100, 100).separado, false);
  confere("histórico (compensa=false): o mesmo cenário 1 cobra R$ 30,00", cb(64, 130, 100, 100, false).excedente, 30);
  confere("peça BB só com crédito Normal (direito BB zero): sem excedente", C.conferirBrindes([{cat:"bb", valor:40}], 100, 0).excedente, 0);
  confere("peça BB só com crédito Normal: restam R$ 60,00 no Normal", C.conferirBrindes([{cat:"bb", valor:40}], 100, 0).restanteNormal, 60);
  confere("crédito BB não paga peça Normal", C.conferirBrindes([{cat:"normal", valor:40}], 0, 100).excedente, 40);
  confere("código BB: BB0001, BBCL0001 e BBP0001 valem como Select", [C.codigoBrindeValido("bb","BB0001"), C.codigoBrindeValido("bb","BBCL0001"), C.codigoBrindeValido("bb","BBP0001")].every(Boolean), true);
  confere("código BB: AB0001 e BB sem número não valem como Select", [C.codigoBrindeValido("bb","AB0001"), C.codigoBrindeValido("bb","BB"), C.codigoBrindeValido("bb","BBABC")].some(Boolean), false);
  confere("código BB com letra a mais vale como Select (06/12/2026: BB1234L, BBABC0001)", [C.codigoBrindeValido("bb","BB1234L"), C.codigoBrindeValido("bb","BBABC0001"), C.codigoBrindeValido("bb","BB0001")].every(Boolean), true);
  // calculadora = Consolidado: o Consolidado chama a mesma função com os direitos gravados; com remarcação (multa no brinde) os dois dão o mesmo resultado
  for (const vez of [0, 1]) {
    const fv = {vendaBruta:1554, brindes:[{cat:"normal", valor:50, codigo:"N1"}, {cat:"bb", valor:150, codigo:"BB0001"}], pagamentos:[pg(1010.10)]};
    x = derivarAcerto(base(V1, fv, {vez, finalizado:true})); const cc = C.conferirBrindes(fv.brindes, x.libN, x.libS, true);   // 07/12/2026: o Consolidado lê acerto FINALIZADO; em andamento, com pagamento parcial, a diferença a cobrar é a do direito cheio (testar-diferenca-brinde-parcial.mjs)
    confere("calculadora = Consolidado (vez "+vez+"): excedente", cc.excedente, x.excedenteBrinde); confere("calculadora = Consolidado (vez "+vez+"): saldo Normal", cc.restanteNormal, x.confBrinde.restanteNormal);
    if (vez===1) console.log("  info: vez 1, direito Normal "+x.libN+" / BB "+x.libS);
  }

  // Bipagem: duas unidades do mesmo código (duas linhas na mesma condicional e uma em cada condicional)
  const P = await jiti.import("@/apps/montagem/domain/conferencia-pecas");
  const it = (q) => ({codigo:"A2421016", desc:"ANEL", qtd:q, valor:50, barras:"00033139"});
  const mesma = [{numero:"900001", grupos:[{cod:"01", nome:"Anéis", itens:[it(1), it(1)]}]}].map(P.unir);
  let cf = {lidos:{}, erros:[]};
  cf = P.bipar(mesma, cf, "A2421016"); confere("código igual: 1ª bipagem conta", P.unidadesDe(mesma, cf, "A2421016").lidas, 1); confere("código igual: total 2 unidades", P.unidadesDe(mesma, cf, "A2421016").total, 2);
  cf = P.bipar(mesma, cf, "33139"); confere("código igual: 2ª bipagem (pelo número de barras) conta", P.unidadesDe(mesma, cf, "A2421016").lidas, 2); confere("código igual: 2ª é registrada", cf.ultimo.tipo, "ok");
  cf = P.bipar(mesma, cf, "A2421016"); confere("código igual: 3ª é recusada", cf.ultimo.tipo, "repetida"); confere("código igual: 3ª não conta", P.unidadesDe(mesma, cf, "A2421016").lidas, 2); confere("código igual: recusa não vira peça de fora", cf.erros.length, 0);
  const duas = [{numero:"900001", grupos:[{cod:"01", nome:"Anéis", itens:[it(1)]}]}, {numero:"900002", grupos:[{cod:"01", nome:"Anéis", itens:[it(1)]}]}].map(P.unir);
  cf = {lidos:{}, erros:[]}; cf = P.bipar(duas, cf, "A2421016"); cf = P.bipar(duas, cf, "A2421016");
  confere("condicionais diferentes: uma unidade em cada", (cf.lidos["900001|A2421016"]||0)+"/"+(cf.lidos["900002|A2421016"]||0), "1/1");
  cf = P.bipar(duas, cf, "A2421016"); confere("condicionais diferentes: 3ª é recusada", cf.ultimo.tipo, "repetida");

  // Entrega do novo kit na renovação: só depois do acerto, só com assinatura, uma vez só e sem comissão de kit novo
  const { itensComissao, comisEfetiva } = await jiti.import("@/apps/montagem/domain/comissoes");
  let s3 = comKit(); const k3 = s3.kits[0], fK = Object.assign({}, FORM_ACERTO_VAZIO, {vendaBruta:2000, pagamentos:[pg(1200)]});
  const ent = (extra) => Object.assign({type:"KITNOVO_ENTREGAR", id:k3.id, renovacao:true, condicionais:["900010"], pecasTotal:120, pecasFaltaram:0, assinatura:"data:assinatura"}, extra||{});
  const n0 = (s3.acertosConsignado||[]).length;
  s3 = reducer(s3, ent()); confere("sem acerto finalizado não há entrega", !!s3.kits.find(k => k.id===k3.id).kitNovoEntregue, false);
  s3 = reducer(s3, {type:"ACERTO_REGISTRAR", id:k3.id, vendaBruta:2000, valorPago:1200, pagamentos:fK.pagamentos, formSnapshot:fK});
  let ac3 = s3.acertosConsignado.find(r0 => r0.kitId===k3.id && r0.tipo==="acerto");
  confere("acerto sem novo kit: finalizado", !!ac3, true); confere("acerto sem novo kit: nenhuma entrega gravada", !!s3.kits.find(k => k.id===k3.id).kitNovoEntregue, false); confere("acerto sem novo kit: kitNovoOk falso", ac3.kitNovoOk, false);
  const itAntes = itensComissao(comisEfetiva(s3), s3, Date.now()).filter(i => i.rev===k3.rev);
  confere("acerto sem novo kit: comissão do acerto existe", itAntes.filter(i => i.tipo==="pag").length>0, true); confere("acerto sem novo kit: sem comissão de kit novo", itAntes.filter(i => i.tipo==="kitnovo").length, 0);
  s3 = reducer(s3, ent({assinatura:null})); confere("entrega sem assinatura não é gravada (kit recusado ou não assinado)", !!s3.kits.find(k => k.id===k3.id).kitNovoEntregue, false);
  s3 = reducer(s3, ent()); ac3 = s3.acertosConsignado.find(r0 => r0.kitId===k3.id && r0.tipo==="acerto");
  confere("entrega com assinatura: gravada no kit", !!s3.kits.find(k => k.id===k3.id).kitNovoEntregue, true); confere("entrega com assinatura: gravada no acerto", !!(ac3.entregaKit && ac3.entregaKit.assinatura), true); confere("entrega com assinatura: kitNovoOk no acerto", ac3.kitNovoOk, true);
  confere("entrega da renovação não cria outro registro", s3.acertosConsignado.length-n0, 1); confere("valores do acerto não mudam com a entrega", ac3.totalAPagar, 1200);
  const idEnt = ac3.entregaKit.id; s3 = reducer(s3, ent()); s3 = reducer(s3, ent());
  confere("entrega repetida não grava de novo", s3.acertosConsignado.find(r0 => r0.kitId===k3.id && r0.tipo==="acerto").entregaKit.id, idEnt); confere("entrega repetida não cria registro", s3.acertosConsignado.length-n0, 1);
  const itDepois = itensComissao(comisEfetiva(s3), s3, Date.now()).filter(i => i.rev===k3.rev);
  confere("renovação: sem comissão de kit novo (regra de 02/11/2026)", itDepois.filter(i => i.tipo==="kitnovo").length, 0);
  confere("renovação: comissão do acerto igual antes e depois da entrega", itDepois.filter(i => i.tipo==="pag").reduce((a, i) => a+i.comissao, 0), itAntes.filter(i => i.tipo==="pag").reduce((a, i) => a+i.comissao, 0));
  // Atendimento só de entrega (revendedora nova): sem acerto, com a comissão de kit novo, uma vez só
  let s4 = comKit(); const k4 = s4.kits[0], n4 = (s4.acertosConsignado||[]).length;
  const entNova = {type:"KITNOVO_ENTREGAR", id:k4.id, condicionais:["900011"], pecasTotal:120, pecasFaltaram:0, assinatura:"data:assinatura"};
  s4 = reducer(s4, entNova); s4 = reducer(s4, entNova);
  confere("só entrega: um registro de kit novo, sem acerto", s4.acertosConsignado.length-n4, 1); confere("só entrega: tipo kit_novo_entrega", s4.acertosConsignado[0].tipo, "kit_novo_entrega");
  confere("só entrega: uma comissão de kit novo", itensComissao(comisEfetiva(s4), s4, Date.now()).filter(i => i.rev===k4.rev && i.tipo==="kitnovo").length, 1);
}

titulo("14. Flanela (MP0062) que não volta é cobrança à parte, como os demais MP e MU: fora da venda, da faixa e da comissão (Marcus, 03/12/2026)");
{
  const P = await jiti.import("@/apps/montagem/domain/conferencia-pecas"), E = await jiti.import("@/apps/montagem/mobile/exemplo-base");
  confere("flanela MP0062 é cobrança à parte", P.ehMaterialCobrado("mp0062"), true); confere("outro MP é cobrança à parte", P.ehMaterialCobrado("MP0063"), true); confere("MU é cobrança à parte", P.ehMaterialCobrado("MU0010"), true); confere("peça comum não é material", P.ehMaterialCobrado("A2421016"), false);
  // bipagem: a flanela que não voltou sai do valor vendido e entra uma vez só nos materiais
  const b14 = E.devolucaoBase().resumo, soma = l => l.reduce((x, i) => x+i.qtd*i.valor, 0);
  confere("bipagem: flanela nos materiais", b14.materiaisItens.filter(i => i.codigo==="MP0062").length, 1); confere("bipagem: flanela fora das peças vendidas", b14.vendidasItens.some(i => i.codigo==="MP0062"), false);
  confere("bipagem: valor vendido = soma das peças vendidas", b14.valorVendido, soma(b14.vendidasItens)); confere("bipagem: materiais = soma dos materiais", b14.materiais, soma(b14.materiaisItens));
  // casos reais de dezembro: [venda com a flanela, flanela, comissão certa, total certo]. Os 4 últimos tinham subido de faixa só por causa da flanela.
  [[1458, 12, 35, 951.90], [1604, 12, 35, 1046.80], [1610, 12, 35, 1050.70], [2510, 12, 40, 1510.80], [5008, 24, 40, 3014.40]].forEach(c => {
    const x = derivarAcerto(base(V1, {vendaBruta:c[0]-c[1], materiaisValor:c[1], pagamentos:[pg(c[3])]})), n = "venda "+BR(c[0])+" com flanela: ";
    confere(n+"flanela fora da venda", x.vendaEfetiva, c[0]-c[1]); confere(n+"comissão %", x.previaAcerto.comissaoPct, c[2]); confere(n+"flanela cobrada inteira", x.materiaisValor, c[1]);
    confere(n+"total", x.totalAPagar, c[3]); confere(n+"nada falta", x.faltaAtual||0, 0); });
}

console.log("\nRESUMO: "+ok+" certos, "+erro+" errados"); if(falhas.length){ console.log(falhas.map(x => "  ERRO "+x).join("\n")); process.exit(1); }
