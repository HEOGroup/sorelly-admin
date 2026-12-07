// TESTE "DÍVIDA ANTERIOR SEPARADA DO ACERTO ATUAL" (07/12/2026, diretoria: caso R$ 1.360,00 x R$ 1.359,80). Só memória: nada vai ao banco.
// Uso: node scripts/testar-divida-separada.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"?exemplo=1&cen=A", origin:"http://localhost", href:"http://localhost/inicio" }, history:{ replaceState(){} } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { derivarAcerto, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const X = await jiti.import("@/apps/montagem/mobile/exemplo-cenarios");

let ok = 0, erro = 0; const falhas = [];
const perto = (a, b) => Math.abs((a||0) - (b||0)) < 0.005;
const confere = (nome, cond, info) => { if (cond) ok++; else { erro++; falhas.push(nome + (info != null ? " (" + info + ")" : "")); } };
const V = C.novaVersaoRegras({ id: "rv20261027", vigenciaDesde: "2026-10-27" }), cz = X.montarCz("A"), HOJE = "2026-12-08";
const conta = (pagamentos, divida, so) => derivarAcerto({ versaoBase: V, modalidade: "padrao", especial: null, vez: 0, autoPecas: true, condicionais: [], dividaAnterior: divida, dataAcerto: HOJE, dividaSoExplicita: so,
  form: Object.assign({}, FORM_ACERTO_VAZIO, { vendaBruta: cz.venda, garantia: 0, trocas: cz.trocas, brindes: [], devolucaoBip: cz.devolucao, materiaisValor: cz.devolucao.resumo.materiais, pagamentos }) });
const ac = conta([], 0, true).totalAPagar;
console.log("total do acerto", ac);
const pagAcerto = [{ forma: "pix", valor: Math.round((ac - 300) * 100) / 100, data: HOJE }, { forma: "dinheiro", valor: 300, data: HOJE }];   // sem o campo "divida" (como os pagamentos antigos)

// 1. causa: regra antiga (sem destino) tirava a dívida de cima dos pagamentos do acerto
const velho = conta(pagAcerto, 0.2, false);
confere("regra antiga reproduz a diferença (R$ 0,20 tirados do acerto)", perto(velho.totalPagoAtual - velho.abateDivida, ac - 0.2), velho.totalPagoAtual - velho.abateDivida);
// 2. admin das representantes: pagamentos do acerto ficam inteiros no acerto
const novo = conta(pagAcerto, 0.2, true);
confere("acerto continua pago por inteiro", perto(novo.totalPagoAtual - novo.abateDivida, ac), novo.totalPagoAtual - novo.abateDivida);
confere("acerto sem falta", perto(novo.restanteAcerto, 0), novo.restanteAcerto);
confere("dívida continua em aberto (R$ 0,20)", perto(novo.dividaAnterior - novo.abateDivida, 0.2), novo.dividaAnterior - novo.abateDivida);
confere("soma das linhas do acerto = total pago do acerto", perto(pagAcerto.reduce((t, p) => t + p.valor - (p.divida || 0), 0), novo.totalPagoAtual - novo.abateDivida));
// 3. pagamento separado da dívida (bloco Dívida anterior)
const sep = conta(pagAcerto.concat([{ forma: "pix", valor: 0.2, divida: 0.2, pid: "p1", data: HOJE }]), 0.2, true);
confere("pagamento da dívida quita a dívida", perto(sep.abateDivida, 0.2), sep.abateDivida);
confere("pagamento da dívida não mexe no acerto", perto(sep.totalPagoAtual - sep.abateDivida, ac));
confere("total do acerto igual com ou sem a dívida", perto(sep.totalAPagar, ac));
confere("tudo quitado (acerto + dívida)", perto(sep.restanteTotal, 0) && perto(sep.restanteAcerto, 0));
// 4. um pagamento que cobre as duas: a parte da dívida fica escrita e não conta duas vezes
const junto = conta([{ forma: "pix", valor: Math.round((ac + 0.2) * 100) / 100, divida: 0.2, pid: "p2", data: HOJE }], 0.2, true);
confere("pagamento junto: dívida recebe só a parte dela", perto(junto.abateDivida, 0.2));
confere("pagamento junto: acerto recebe o resto", perto(junto.totalPagoAtual - junto.abateDivida, ac));
// 5. sem dívida: nada muda
const sem = conta(pagAcerto, 0, true);
confere("sem dívida: acerto pago", perto(sem.restanteAcerto, 0) && perto(sem.abateDivida, 0));
// 6. cenário M: pagamento da dívida (R$ 120,00) separado; faltam R$ 60,00 só da dívida
const czM = X.montarCz("M");
const contaM = (pg) => derivarAcerto({ versaoBase: V, modalidade: "padrao", especial: null, vez: czM.multas.cobraveis, autoPecas: true, condicionais: [], dividaAnterior: czM.dividaAnterior, dataAcerto: HOJE, dividaSoExplicita: true,
  form: Object.assign({}, FORM_ACERTO_VAZIO, { vendaBruta: czM.venda, garantia: czM.garantia, garantiaConf: true, trocas: czM.trocas, atrasoDias: czM.multas.atrasoDias, brindes: czM.brindes, devolucaoBip: czM.devolucao, materiaisValor: czM.devolucao.resumo.materiais, pagamentos: pg }) });
const m0 = contaM([]), m1 = contaM([{ forma: "dinheiro", valor: m0.totalAPagar, data: HOJE }].concat(czM.pagDivida.map((v) => ({ forma: "pix", valor: v, divida: v, pid: "dv" + v, data: HOJE }))));
confere("M: acerto quitado", perto(m1.restanteAcertoBruto, 0), m1.restanteAcertoBruto);
confere("M: faltam R$ 60,00 da dívida", perto(m1.dividaAnterior - m1.abateDivida, 60), m1.dividaAnterior - m1.abateDivida);
confere("M: peças do próximo mês com código repetido (3 x B2443)", czM.proxCodigos.filter((c) => c === "B2443").length === 3);
// 6b. acerto GRAVADO (contaDoRegistro, mesma chamada do reducer ACERTO_REGISTRAR): a memória separa acerto e dívida
const { contaDoRegistro } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const pgM = [{ forma: "dinheiro", valor: m0.totalAPagar, data: HOJE }].concat(czM.pagDivida.map((v) => ({ forma: "pix", valor: v, divida: v, pid: "dv" + v, data: HOJE })));
const gr = contaDoRegistro({ versaoBase: V, modalidade: "padrao", especial: null, vez: czM.multas.cobraveis, autoPecas: true, condicionais: [], dividaAnterior: czM.dividaAnterior, dataAcerto: HOJE, dividaSoExplicita: true,
  form: Object.assign({}, FORM_ACERTO_VAZIO, { vendaBruta: czM.venda, garantia: czM.garantia, garantiaConf: true, trocas: czM.trocas, atrasoDias: czM.multas.atrasoDias, brindes: czM.brindes, devolucaoBip: czM.devolucao, materiaisValor: czM.devolucao.resumo.materiais, pagamentos: pgM }) });
confere("gravado: pago no acerto = total do acerto (sem a dívida)", gr && perto(gr.memoria.pagoNoAcerto, m0.totalAPagar), gr && gr.memoria.pagoNoAcerto);
confere("gravado: dívida paga R$ 120,00 e saldo R$ 60,00", gr && perto(gr.memoria.abateDivida, 120) && perto(gr.memoria.dividaAnterior - gr.memoria.abateDivida, 60));
const { resumoDoRegistro } = await jiti.import("@/apps/montagem/domain/resumo-acerto");
const rs = gr && resumoDoRegistro({ id: "x", rev: "Karine Teste", memoria: gr.memoria, totalAPagar: gr.totalAPagar, pagamentos: pgM }, {});
confere("resumo final: acerto quitado (pendência R$ 0,00)", rs && !rs.pendente && perto(rs.saldo, 0), rs && rs.saldo);
confere("resumo final: dívida com saldo R$ 60,00 na tabela dela", rs && perto(rs.dividaSaldo, 60), rs && rs.dividaSaldo);
// 6c. RESUMO ÚNICO PARA WHATSAPP (07/12/2026): mesma mensagem para todos, peças vendidas uma por linha, dívida à parte
const { textoResumo } = await jiti.import("@/apps/montagem/domain/resumo-acerto");
const vIt = czM.devolucao.resumo.vendidasItens || [];
const rsW = gr && resumoDoRegistro({ id: "ACX1", rev: "Karine Teste", rep: "Sorelly", data: HOJE, hora: "05:21", memoria: gr.memoria, totalAPagar: gr.totalAPagar, pagamentos: pgM, formSnapshot: { devolucaoBip: czM.devolucao },
  brindesLancados: czM.brindes, pecasProxCodigos: czM.proxCodigos.slice(0, 12), pecasProxValores: czM.proxCodigos.slice(0, 12).map((c) => c === "CL1251L" ? 0 : 88), pecasProxLiberadas: 100 }, { entrega: { estado: "pendente" } });
const msgW = rsW ? textoResumo(rsW) : "";
const secaoVend = msgW.slice(msgW.indexOf("PEÇAS VENDIDAS"), msgW.indexOf("Total das peças vendidas"));
const linhasPeca = secaoVend.split("\n").filter((l) => / — R\$ /.test(l));
const somaPecas = Math.round(linhasPeca.reduce((t, l) => t + Number(l.split("R$ ")[1].replace(/\./g, "").replace(",", ".")), 0) * 100) / 100;
confere("whatsapp: peças vendidas uma por linha = soma das quantidades gravadas", linhasPeca.length === vIt.reduce((t, i) => t + i.qtd, 0), linhasPeca.length);
confere("whatsapp: soma das peças vendidas = venda bruta", perto(somaPecas, czM.venda), somaPecas + " x " + czM.venda);
confere("whatsapp: código repetido não agrupa", vIt.every((i) => linhasPeca.filter((l) => l.startsWith(i.codigo + " — ")).length >= i.qtd));
confere("whatsapp: Total pago do acerto sem a dívida", msgW.includes("Total pago: *" + C.reais(gr.memoria.pagoNoAcerto) + "*") && !msgW.includes("Total pago: *" + C.reais(gr.memoria.pagoNoAcerto + 120)));
confere("whatsapp: dívida anterior em bloco próprio com o Pix de R$ 120,00 e saldo R$ 60,00", /DÍVIDA ANTERIOR\*\nValor pendente: \*R\$ 180,00\*\nPago via Pix: \*R\$ 120,00\*\n\*Saldo restante: R\$ 60,00\*/.test(msgW));
confere("whatsapp: Pix da dívida fora dos pagamentos do acerto", !/PAGAMENTOS DO ACERTO\*[^📋]*Pix: \*R\$ 120,00/.test(msgW));
confere("whatsapp: sem id do acerto", !msgW.includes("ACX1"));
confere("whatsapp: brindes Normal e BB separados, um por linha com preço", /\*Normal:\*\nP2066 — R\$ 48,00\n/.test(msgW) && /\*BB:\*\nBB\d+ — R\$ /.test(msgW));
confere("whatsapp: próximo mês 12 de 100, um por linha com preço, B2443 3 vezes, sem preço só o código", /PRÓXIMO MÊS \| 12 de 100\*\n\nB2443 — R\$ 88,00\nCL1251L\nB2443 — R\$ 88,00\nB2443 — R\$ 88,00\n/.test(msgW));
confere("whatsapp: entrega pendente", /NOVO KIT:\* entrega pendente/.test(msgW));
confere("whatsapp: separadores entre as seções", (msgW.match(/━━━━━━━━━━━━━━/g) || []).length >= 9);
// 7. peças do próximo mês: limite de 100 e exclusão de UMA unidade
const lim = C.limitarPecasProx({ pecasProxLiberadas: 100, pecasProxCodigos: Array.from({ length: 101 }, (_, i) => "P" + (1000 + i)) });
confere("101ª peça não entra", lim.pecasProxCodigos.length === 100);
const lista = ["B2443", "CL1251L", "B2443", "B2443"], j = 2, sobra = lista.slice(); if (sobra[j] === "B2443") sobra.splice(j, 1);
confere("excluir uma linha B2443 tira só uma unidade", sobra.filter((c) => c === "B2443").length === 2 && sobra.length === 3);

console.log("\n" + ok + " ok · " + erro + " com erro");
if (erro) { falhas.forEach((f) => console.log("  ✗ " + f)); process.exit(1); }
