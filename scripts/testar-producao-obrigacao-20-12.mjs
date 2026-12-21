// Teste da OBRIGAÇÃO PROGRESSIVA da Produção Casa (Marcus, 20/12/2026): entrega lançada = valor disponível na hora, uma obrigação por pessoa e ciclo, sem duplicar, com vencimento no dia 29.
// Dados INVENTADOS (nada de chave Pix, documento ou pessoa real além de nomes de produtoras já usados nas regras de tarifa).
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-producao-obrigacao-20-12.mjs
import { pfReduz, janelasDoForn, pagoJanela, chaveDoCiclo, cicloDoPedido } from "../src/apps/montagem/domain/pf.js";
import { consolidarProducaoPf, linhasProducaoPf, prestadoresProducaoPf } from "../src/apps/montagem/domain/pf-mes.js";
import { situacaoDoReconhecimento, resumoDoCiclo } from "../src/apps/montagem/domain/producao-obrigacao.js";
import { pagamentoDoCiclo, cicloMensal } from "../src/apps/montagem/domain/producao-ciclo.js";
import { pagamentosDaProducao, precoPecaCasa } from "../src/apps/montagem/domain/producao.js";

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra ? " -> " + extra : "")); } };
const r2 = (n) => Math.round(n * 100) / 100;
const J = (o) => JSON.parse(JSON.stringify(o));

// ---------- fixtures ----------
let pf = null;
const roda = (a) => { const r = pfReduz({ pf }, a); if (r.patch && r.patch.pf) { pf = r.patch.pf; return true; } return false; };
const fornecedor = (nome) => { roda({ op: "forn_add", nome, tipo: "prestador", cat: "Produção de peças", ciclo: { periodicidade: "venc", cortes: [31], prazoDias: 0 } }); return pf.fornecedores[pf.fornecedores.length - 1].id; };
pf = null; roda({ op: "forn_add", nome: "Base", tipo: "prestador", cat: "Outros" });
const F_TESTE = fornecedor("Produtora Teste"), F_DAV = fornecedor("Dávila"), F_LECI = fornecedor("Leci Nunes da Rosa"), F_DIDI = fornecedor("Ligia (Didi)"), F_MICH = fornecedor("Michele Brito");
const novoPr = () => ({
  v: 1, seq: 0, funcionarias: [], codigos: [], ajustes: [], pagos: {}, diasPagos: {}, envios: {}, controleCasa: {}, movCasa: [], notas: [], saldoExterna: {}, conferidos: {}, liberados: {}, historico: [],
  pessoasCasa: [
    { id: "pc-teste", nome: "Produtora Teste", tipo: "rh", nomes: ["Produtora Teste"], fornId: F_TESTE },
    { id: "pc-davila", nome: "Dávila", tipo: "externo", nomes: ["Davila Aline", "Dávila"], fornId: F_DAV },
    { id: "pc-leci-nunes-da-rosa", nome: "Leci Nunes da Rosa", tipo: "rh", nomes: ["Leci Rosa", "Leci Nunes da Rosa"], fornId: F_LECI },
    { id: "pc-didi", nome: "Didi", tipo: "externo", nomes: ["Ligia (Didi)", "Ligia", "Didi"], fornId: F_DIDI },
    { id: "pc-michele", nome: "Michele Brito", tipo: "rh", nomes: ["Michele Brito"], fornId: F_MICH }],
  lancamentos: {}
});
let pr = novoPr();
const lanca = (dia, func, qtd) => { (pr.lancamentos[dia] = pr.lancamentos[dia] || []).push({ func, qtd, unidade: "CASA", codigo: "X" + qtd }); };
const reconhecer = () => { let n = 0; situacaoDoReconhecimento(pr, pf).acoes.forEach((ac) => { if (roda({ op: "prod_casa_reconhecer", fornId: ac.fornId, ciclo: ac.ciclo, venc: ac.venc, origens: ac.origens, pessoa: ac.pessoa, pessoaId: ac.pessoaId, data: "2026-12-20", por: "teste" })) n++; }); return n; };
const obrig = (fornId, ciclo) => consolidarProducaoPf(linhasProducaoPf(pf, null)).find((x) => x.fornId === fornId && x.ciclo === ciclo);
let seqPix = 0;
const pagar = (fornId, ciclo, valor, dia) => roda({ op: "pix_dir", mq: [], itens: [{ origemPix: "dp_t" + (++seqPix) + "#0", fornId, chave: chaveDoCiclo(fornId, ciclo), valor, data: dia || "2026-12-20", revendedora: "Teste", conta: "Conta teste", por: "teste" }] });
const manual = (fornId, nome, levou, entregas, pecas, taxa, venc, pago) => roda({ op: "pedido_add", fornId, numero: "Produção externa · " + nome + " · levou " + levou, data: "2026-12-16", total: r2(pecas * taxa), nfTipo: "sem", forcar: true,
  descricao: "Levou as peças em " + levou + " · entregou em " + entregas + " · " + pecas + " peças × R$ " + String(taxa.toFixed(2)).replace(".", ",") + " · códigos X1", limite: venc, pixMin: r2(pecas * taxa),
  linhas: [{ forma: "pix_revendedora", venc, valor: String(r2(pecas * taxa)), qtd: "1", conta: "Pix revendedora", status: pago ? "Pago" : "Pendente" }] });

console.log("\n1 a 5 · obrigação progressiva (primeira entrega, segunda, parcial, integral, nova entrega)");
lanca("2026-12-04", "Produtora Teste", 100);
t("1. primeira entrega do ciclo: obrigação disponível na hora (R$ 30,00), 1 ação", reconhecer() === 1 && obrig(F_TESTE, "2026-12").saldo === 30 && obrig(F_TESTE, "2026-12").aPagar === 30);
lanca("2026-12-05", "Produtora Teste", 200);
t("2. segunda entrega aumenta a MESMA obrigação (R$ 90,00) com 1 pedido e 2 parcelas", reconhecer() === 1 && obrig(F_TESTE, "2026-12").aPagar === 90 && pf.pedidos.filter((p) => p.fornId === F_TESTE).length === 1 && pf.pedidos.filter((p) => p.fornId === F_TESTE)[0].parcelas.length === 2);
t("3. pagamento parcial durante o ciclo (R$ 40,00): saldo R$ 50,00", pagar(F_TESTE, "2026-12", 40) && obrig(F_TESTE, "2026-12").pago === 40 && obrig(F_TESTE, "2026-12").saldo === 50);
t("4. pagamento integral antes do fechamento (R$ 50,00): saldo zero", pagar(F_TESTE, "2026-12", 50) && obrig(F_TESTE, "2026-12").saldo === 0 && obrig(F_TESTE, "2026-12").pago === 90);
const pedAntes = J(pf.pedidos.find((p) => p.fornId === F_TESTE));
lanca("2026-12-06", "Produtora Teste", 500);
t("5. nova entrega depois do pagamento integral: volta a mostrar R$ 150,00 disponíveis", reconhecer() === 1 && obrig(F_TESTE, "2026-12").saldo === 150 && obrig(F_TESTE, "2026-12").aPagar === 240 && obrig(F_TESTE, "2026-12").pago === 90);
const pedDepois = pf.pedidos.find((p) => p.fornId === F_TESTE);
t("5b. valores já liquidados não reabrem e não há pedido novo por dia (1 pedido, 3 parcelas, as 2 primeiras continuam Pago)", pf.pedidos.filter((p) => p.fornId === F_TESTE).length === 1 && pedDepois.parcelas.length === 3 && pedDepois.parcelas.slice(0, 2).every((p) => p.status === "Pago") && pedDepois.parcelas[2].status !== "Pago" && JSON.stringify(pedDepois.parcelas.slice(0, 2).map((p) => p.orig)) === JSON.stringify(pedAntes.parcelas.map((p) => p.orig)));

console.log("\n8 · fechamento/execução repetida e reaproveitamento");
const snap = JSON.stringify(pf);
t("8. rodar o reconhecimento de novo (mesmos dados) acrescenta ZERO", reconhecer() === 0 && JSON.stringify(pf) === snap);
const acao = { op: "prod_casa_reconhecer", fornId: F_TESTE, ciclo: "2026-12", venc: "2026-12-29", origens: [{ k: "casa|pc-teste|2026-12-06", dia: "2026-12-06", qtd: 500, valor: 150 }], pessoa: "Produtora Teste", pessoaId: "pc-teste" };
t("8b. execução concorrente (estado velho, mesma origem): a validação do reducer recusa e não duplica", roda(acao) === false && JSON.stringify(pf) === snap);

console.log("\n6 · pagamento distribuído entre pedidos do mesmo ciclo (manual com vencimento 31/12 + parcelas novas 29/12)");
manual(F_DAV, "Dávila", "01/12/2026", "01/12, 02/12", 1000, 0.45, "2026-12-31");   // 450,00
lanca("2026-12-10", "Davila Aline", 400);   // 180,00 novo
t("6a. entrega nova de quem já tem pedido manual entra como parcela do ciclo (R$ 180,00 novos)", reconhecer() === 1);
const od = obrig(F_DAV, "2026-12");
t("6b. obrigação única: manual + novo = R$ 630,00, 2 registros, vencimento da regra 29/12", od && od.aPagar === 630 && od.registros === 2 && od.ate === "2026-12-29");
t("6c. janelas reais diferentes (31/12 e 29/12) mas UMA obrigação", new Set(od.itens.map((i) => i.janela)).size === 2);
const antesAbate = r2(od.itens.reduce((s, i) => s + i.pago, 0));
t("6d. Pix de R$ 500,00 repartido: R$ 180,00 na janela 29/12 e R$ 320,00 na janela 31/12 (mais antiga primeiro); soma = valor, uma só vez", pagar(F_DAV, "2026-12", 500)
  && (() => { const l = pf.lancamentos.filter((x) => x.origemPix && x.origemPix.indexOf("dp_t" + seqPix + "#0") === 0); return l.length === 2 && r2(l.reduce((s, x) => s + x.valor, 0)) === 500 && l.map((x) => x.chave).sort().join() === F_DAV + "|2026-12-29," + F_DAV + "|2026-12-31"; })());
const od2 = obrig(F_DAV, "2026-12");
t("6e. saldo da obrigação R$ 130,00; as parcelas pagas somam o pago (R$ 500,00)", od2.saldo === 130 && od2.pago === 500 && r2(od2.itens.reduce((s, i) => s + i.pago, 0)) === 500 && antesAbate === 0);
t("6f. confirmar o mesmo Pix de novo não abate em dobro", (() => { const n = pf.lancamentos.length; roda({ op: "pix_dir", mq: [], itens: [{ origemPix: "dp_t" + seqPix + "#0", fornId: F_DAV, chave: chaveDoCiclo(F_DAV, "2026-12"), valor: 500, data: "2026-12-20", revendedora: "Teste", conta: "c" }] }); return pf.lancamentos.length === n && obrig(F_DAV, "2026-12").pago === 500; })());
t("6g. reabrir o Pix (pix_dir_desfaz) retira as duas fatias e volta o saldo; confirmar de novo restaura as duas sem duplicar", (() => {
  roda({ op: "pix_dir_desfaz", id: "dp_t" + seqPix, por: "t" }); const s1 = obrig(F_DAV, "2026-12").saldo; const ok1 = s1 === 630;
  roda({ op: "pix_dir", mq: [], itens: [{ origemPix: "dp_t" + seqPix + "#0", fornId: F_DAV, chave: chaveDoCiclo(F_DAV, "2026-12"), valor: 500, data: "2026-12-20", revendedora: "Teste", conta: "c" }] });
  return ok1 && obrig(F_DAV, "2026-12").saldo === 130 && pf.lancamentos.filter((x) => (x.origemPix || "").indexOf("dp_t" + seqPix + "#0") === 0 && !x.retirado).length === 2; })());

// SUBSTITUÍDO em 20/12/2026 (Marcus): o ciclo fecha no dia 21, inclusive (primeiro ciclo de 01/12 a 21/12; depois 22 a 21). Antes a virada era 20→21 e as entregas do teste eram 20/12, 21/12 e 20/01.
console.log("\n7 e 9 · virada 21→22 e dois ciclos abertos");
lanca("2026-12-21", "Produtora Teste", 100); lanca("2026-12-22", "Produtora Teste", 200); lanca("2027-01-21", "Produtora Teste", 100);
reconhecer();
const dez = obrig(F_TESTE, "2026-12"), jan = obrig(F_TESTE, "2027-01");
t("7a. entrega de 21/12 fica em dezembro (R$ 270,00 com as anteriores); a de 22/12 abre janeiro e a de 21/01 ainda é janeiro", dez.aPagar === 270 && jan.aPagar === 90);
t("9. dois ciclos em aberto ao mesmo tempo, cada um com sua data (29/12/2026 e 29/01/2027) e identidade", dez.ate === "2026-12-29" && jan.ate === "2027-01-29" && dez.id !== jan.id && dez.saldo === 180 && jan.saldo === 90);
t("7b. depois da virada o ciclo anterior continua recebendo pagamento enquanto houver saldo, sem mexer no novo", pagar(F_TESTE, "2026-12", 100) && obrig(F_TESTE, "2026-12").saldo === 80 && obrig(F_TESTE, "2027-01").saldo === 90);
t("7c. fechar o dia 21 não cria nem duplica nada (reconhecer de novo = 0)", reconhecer() === 0);

console.log("\n10 a 12 · pedido manual anterior, entrega nova e cobertura parcial");
// Leci: pedido manual cobre 02/12 e 03/12 com 474 peças; produção lança os mesmos dois dias
manual(F_LECI, "Leci Nunes da Rosa", "01/12/2026", "02/12, 03/12", 474, 0.30, "2026-12-31");
lanca("2026-12-02", "Leci Rosa", 197); lanca("2026-12-03", "Leci Rosa", 277);
t("10. produção já coberta por pedido manual com vencimento 31/12: nada a reconhecer (0 ações), nenhum valor novo", reconhecer() === 0 && obrig(F_LECI, "2026-12").aPagar === 142.2);
lanca("2026-12-08", "Leci Rosa", 100);
t("11. entrega NOVA de quem já tem pedido manual entra uma vez (R$ 30,00) ao lado dele", reconhecer() === 1 && obrig(F_LECI, "2026-12").aPagar === 172.2 && obrig(F_LECI, "2026-12").registros === 2);
// Didi: pedido manual de 100 peças em 02/12, mas a produção lançou 150 nesse dia → sobram 50 (parcialmente coberta)
manual(F_DIDI, "Ligia (Didi)", "01/12/2026", "02/12", 100, 0.45, "2026-12-31");
lanca("2026-12-02", "Ligia (Didi)", 150);
t("12. produção PARCIALMENTE coberta: só as 50 peças que sobraram entram (R$ 22,50 a R$ 0,45)", reconhecer() === 1 && obrig(F_DIDI, "2026-12").aPagar === 67.5 && obrig(F_DIDI, "2026-12").saldo === 67.5);
t("12b. e na segunda execução não entram de novo", reconhecer() === 0);

console.log("\n13 e 14 · entregas de mesmo valor e lançamento retroativo");
lanca("2026-12-12", "Produtora Teste", 100); lanca("2026-12-13", "Produtora Teste", 100); lanca("2026-12-13", "Michele Brito", 100);
t("13. duas entregas legítimas com o mesmo valor (dias diferentes) entram as duas; e duas pessoas no mesmo dia também", reconhecer() === 2 && obrig(F_TESTE, "2026-12").aPagar === 330 && obrig(F_MICH, "2026-12").aPagar === 30);
lanca("2026-12-07", "Produtora Teste", 100);
const antesR = obrig(F_TESTE, "2026-12").pago;
t("14. lançamento RETROATIVO (dia 07 lançado depois do 13): entra no ciclo certo com a data efetiva, sem mexer no pago", reconhecer() === 1 && obrig(F_TESTE, "2026-12").aPagar === 360 && obrig(F_TESTE, "2026-12").pago === antesR
  && pf.pedidos.find((p) => p.fornId === F_TESTE && p.prodCasa && p.prodCasa.ciclo === "2026-12").parcelas.some((p) => (p.orig || []).some((o) => o.dia === "2026-12-07")));

console.log("\n15 e 16 · correção de quantidade depois de pagamento");
lanca("2026-12-14", "Produtora Teste", 100); reconhecer();
pr.lancamentos["2026-12-14"][0].qtd = 150;   // corrigiu para mais
const aDe = obrig(F_TESTE, "2026-12").aPagar, pagoAntes = obrig(F_TESTE, "2026-12").pago;
t("15. quantidade corrigida para MAIS depois de pagamento parcial: entra só a diferença (R$ 15,00), o pago fica", reconhecer() === 1 && obrig(F_TESTE, "2026-12").aPagar === r2(aDe + 15) && obrig(F_TESTE, "2026-12").pago === pagoAntes && reconhecer() === 0);
pr.lancamentos["2026-12-14"][0].qtd = 50;   // corrigiu para MENOS (valor produzido abaixo do reconhecido)
const sitMenos = situacaoDoReconhecimento(pr, pf), aPagarMenos = obrig(F_TESTE, "2026-12").aPagar;
t("16. correção para MENOS que o já reconhecido: vira DIVERGÊNCIA para tratamento explícito; nada é estornado nem compensado sozinho", reconhecer() === 0 && obrig(F_TESTE, "2026-12").aPagar === aPagarMenos && sitMenos.divergencias.some((d) => d.tipo === "produzido-menor-que-reconhecido" && d.dia === "2026-12-14"));
pr.lancamentos["2026-12-14"][0].qtd = 150;

console.log("\n17 a 19 · vencimento permanente no dia 29");
t("17. dezembro/2026 vence 29/12 (terça); janeiro/2027 vence 29/01 (sexta)", pagamentoDoCiclo(2026, 12) === "2026-12-29" && pagamentoDoCiclo(2027, 1) === "2027-01-29");
t("18. fevereiro/2027 (sem dia 29; 28/02 é domingo) vence sexta 26/02; fevereiro/2028 (bissexto) tem dia 29, mas 29/02/2028 é Carnaval: vence sexta 25/02", pagamentoDoCiclo(2027, 2) === "2027-02-26" && pagamentoDoCiclo(2028, 2) === "2028-02-25");
t("18b. sábado e domingo antecipam (29/05/2027 é sábado → sexta 28/05; 29/08/2027 é domingo → sexta 27/08)", pagamentoDoCiclo(2027, 5) === "2027-05-28" && pagamentoDoCiclo(2027, 8) === "2027-08-27");
t("19. feriado antecipa (29/03/2027 é feriado em Curitiba e 26/03 é Sexta-feira Santa → quinta 25/03)", pagamentoDoCiclo(2027, 3) === "2027-03-25");
t("19b. o ciclo do fornecedor com corte [31] não decide o vencimento da Produção Casa: a obrigação mostra 29/12 mesmo com as parcelas em janelas 31/12", obrig(F_DAV, "2026-12").ate === "2026-12-29" && obrig(F_DAV, "2026-12").itens.some((i) => i.ate === "2026-12-31"));

console.log("\n20 a 23 · Michele paga, Dávila sem duplicar os 12 pedidos, tarifas");
manual(F_MICH, "Michele Brito", "08/12/2026", "09/12", 144, 0.30, "2026-12-31", true);   // pedido de 43,20 já PAGO (parcela Pago)
const mich = obrig(F_MICH, "2026-12");
t("20. a parcela já paga da Michele continua paga no consolidado e não é reaplicada por nova entrega", mich.itens.some((i) => i.pago === 43.2 && i.saldo === 0) && (() => { const antes = mich.pago; lanca("2026-12-15", "Michele Brito", 100); reconhecer(); const dep = obrig(F_MICH, "2026-12"); return dep.pago === antes && dep.aPagar === r2(mich.aPagar + 30); })());
// Dávila: 12 pedidos manuais, entregas 01/12 a 15/12, mais o que já existia
const dias12 = ["01/12", "02/12", "03/12", "04/12", "05/12", "07/12", "08/12", "09/12", "10/12", "11/12", "12/12", "14/12"];
const totalAntes = obrig(F_DAV, "2026-12").aPagar;
dias12.slice(2).forEach((d, i) => manual(F_DAV, "Dávila", d + "/2026", d, 100 + i, 0.45, "2026-12-31"));   // +10 pedidos (já havia 1 manual e 1 automático = 12 registros no total)
const dd = obrig(F_DAV, "2026-12");
t("21. Dávila: vários pedidos manuais viram UMA linha de obrigação; a soma é exatamente a soma dos pedidos; reconhecer não cria nada", dd.registros === 12 && dd.itens.length === 12 && r2(dd.itens.reduce((s, i) => s + i.aPagar, 0)) === dd.aPagar && dd.aPagar === r2(totalAntes + dias12.slice(2).reduce((s, d, i) => s + (100 + i) * 0.45, 0))
  && consolidarProducaoPf(linhasProducaoPf(pf, null)).filter((x) => x.fornId === F_DAV && x.ciclo === "2026-12").length === 1 && reconhecer() === 0
  && situacaoDoReconhecimento(pr, pf).divergencias.some((d) => d.tipo === "data-no-pedido-manual-e-no-reconhecimento"));   // o pedido manual do dia 10 repete uma data que já entrou pelo reconhecimento: vai para revisão, sem somar
t("21b. a lista do Direcionar (prestadoresProducaoPf) mostra a Dávila UMA vez por ciclo", prestadoresProducaoPf(pf, null, true).filter((x) => x.fornId === F_DAV && x.ciclo === "2026-12").length === 1);
t("22. Leci R$ 0,30 por peça (tarifa e valor reconhecido)", precoPecaCasa({ pessoaId: "pc-leci-nunes-da-rosa", fornId: F_LECI, nome: "Leci Rosa" }, "2026-12-08") === 0.3 && obrig(F_LECI, "2026-12").itens.some((i) => i.aPagar === 30));
t("23. Ligia (Didi) R$ 0,45 por peça (a diferença de 50 peças entrou a R$ 0,45)", precoPecaCasa({ pessoaId: "pc-didi", fornId: F_DIDI, nome: "Ligia" }, "2026-12-08") === 0.45 && pf.pedidos.find((p) => p.fornId === F_DIDI && p.prodCasa).parcelas[0].orig[0].valor === 22.5);

console.log("\n24 a 26 · sem conferência, conferência bancária preservada, recarregar");
const prSemConf = J(pr); prSemConf.conferidos = {}; prSemConf.liberados = {}; prSemConf.notas = [];
t("24. nada de conferência ou liberação da Produção: sem pr.conferidos, sem pr.liberados e sem notas, as ações são as mesmas", JSON.stringify(situacaoDoReconhecimento(prSemConf, pf).acoes) === JSON.stringify(situacaoDoReconhecimento(pr, pf).acoes)
  && pagamentosDaProducao(pr, "2026-12-15").filter((x) => x.tipo === "Produção externa").every((x) => x.noFinanceiro === true));
const lConf = pf.lancamentos.find((l) => l.fornId === F_TESTE && !l.retirado);
roda({ op: "lanc_conferido", id: lConf.id, conferido: true, por: "financeiro", em: "2026-12-21" });
lanca("2026-12-18", "Produtora Teste", 100); reconhecer();
const lDepois = pf.lancamentos.find((l) => l.id === lConf.id);
t("25. a conferência bancária continua independente: pagamento conferido segue conferido depois de nova entrega, e o histórico fica", lDepois.conferido === true && lDepois.conferidoEm === "2026-12-21" && (lDepois.hist || []).length >= 1);
const recarregado = J(pf), prRec = J(pr);
const eq = JSON.stringify(consolidarProducaoPf(linhasProducaoPf(pf, null))) === JSON.stringify(consolidarProducaoPf(linhasProducaoPf(recarregado, null)));
t("26. recarregar (serializar e ler de novo) mantém os mesmos valores e não gera ação nenhuma", eq && (() => { const x = pf; pf = recarregado; pr = prRec; const n = reconhecer(); pf = x; return n === 0; })());

console.log("\nextras · marca de pago antiga não decide nada; vínculo; fim do ciclo");
pr.diasPagos["Produtora Teste|2026-12-19"] = { em: "2026-12-20", por: "Lucas", valor: 30 };   // marca de neutralização igual à de 16/12: NÃO pode esconder entrega nova
lanca("2026-12-19", "Produtora Teste", 100);
t("27. pr.diasPagos não é mais mecanismo para evitar duplicidade: entrega com marca de pago antiga ainda é reconhecida UMA vez e depois para", reconhecer() === 1 && reconhecer() === 0);
const semVinc = J(pr); semVinc.pessoasCasa = semVinc.pessoasCasa.filter((p) => p.id !== "pc-teste");
t("28. pessoa sem fornecedor ligado NÃO é inventada: fica em semVinculo para revisão, nenhuma ação", situacaoDoReconhecimento(semVinc, pf).semVinculo.some((e) => e.pessoa === "Produtora Teste") && situacaoDoReconhecimento(semVinc, pf).acoes.every((a) => a.fornId !== F_TESTE));
t("29. resumo do ciclo bate: produzido (pr) = reconhecido + coberto + a reconhecer da pessoa", (() => { const rc = resumoDoCiclo(pr, pf).linhas.find((x) => x.fornId === F_TESTE && x.ciclo === "2026-12"); return rc && r2(rc.reconhecida + rc.coberta + rc.aReconhecer + rc.semVinculo) === rc.produzido; })());
t("30. entrega antes de 01/12 não entra no ciclo mensal nem no reconhecimento", cicloMensal("2026-11-30") === null && (() => { const p2 = J(pr); (p2.lancamentos["2026-11-30"] = p2.lancamentos["2026-11-30"] || []).push({ func: "Produtora Teste", qtd: 999, unidade: "CASA" }); return situacaoDoReconhecimento(p2, pf).entregas.every((e) => e.dia >= "2026-12-01"); })());

console.log("\n" + ok + " ok, " + falha + " com falha");
process.exit(falha ? 1 : 0);
