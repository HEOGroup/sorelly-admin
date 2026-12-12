// TESTE DAS PEÇAS DO PRÓXIMO MÊS COM A FAIXA DE 100 PEÇAS (07/12/2026, Marcus: "Vendas acima de R$ 5.000,00 liberam até 100 peças para o próximo mês").
// Só memória: sem navegador, sem banco, sem registro real.
// Uso: node scripts/testar-pecas-prox-100.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = globalThis.localStorage || { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { contaDoRegistro, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");

let ok = 0, erro = 0; const falhas = [];
const confere = (nome, obtido, esperado) => { if (obtido === esperado) ok++; else { erro++; falhas.push(nome + ": obtido " + obtido + ", esperado " + esperado); } };
const HOJE = "2026-12-08", ANTES = "2026-12-06";
const lib = (venda, data, cfg, aberto) => C.pecasProximoMes(venda, venda, aberto || 0, cfg || C.PECAS_PROX_PADRAO, data).liberadas;

console.log("1. Faixas pedidas (acerto quitado, regra vigente)");
confere("4.999,99", lib(4999.99, HOJE), 20);
confere("5.000,00 (regra anterior)", lib(5000, HOJE), 35);
confere("5.000,01", lib(5000.01, HOJE), 100);
confere("7.000,00", lib(7000, HOJE), 100);
confere("20.000,00", lib(20000, HOJE), 100);
confere("faixas de baixo continuam (1.000)", lib(1000, HOJE), 10);
confere("faixas de baixo continuam (2.500)", lib(2500, HOJE), 15);

console.log("2. Condições novas (faixa de R$ 7.000,00 = 50) também passam a 100 acima de R$ 5.000,00");
confere("cond2 5.000,00", lib(5000, HOJE, C.PECAS_PROX_2), 35);
confere("cond2 7.000,00", lib(7000, HOJE, C.PECAS_PROX_2), 100);

console.log("3. Não retroativa");
confere("antes da vigência 7.000,00", lib(7000, ANTES), 35);
confere("antes da vigência 5.000,01", lib(5000.01, ANTES), 35);

console.log("4. Redução pelo valor em aberto e teto");
confere("6.000 com 4% em aberto = 75 de 100", C.pecasProximoMes(6000, 6000, 240, C.PECAS_PROX_PADRAO, HOJE).liberadas, 75);
confere("6.000 com 8% em aberto = 50 de 100", C.pecasProximoMes(6000, 6000, 480, C.PECAS_PROX_PADRAO, HOJE).liberadas, 50);
confere("6.000 com 15% em aberto = 0", C.pecasProximoMes(6000, 6000, 900, C.PECAS_PROX_PADRAO, HOJE).liberadas, 0);
confere("faixa editada com 300 vira 100", C.pecasProximoMes(9000, 9000, 0, { faixas: [{ min: 5000, qtd: 300, acima: true }], reducao: [] }, HOJE).liberadas, 100);

console.log("5. Trava do registro (reducer e servidor)");
const cods = Array.from({ length: 130 }, (_, i) => "P" + (1000 + i));
const r1 = C.limitarPecasProx({ pecasProxLiberadas: 250, pecasProxCodigos: cods });
confere("liberadas acima de 100 vira 100", r1.pecasProxLiberadas, 100);
confere("códigos cortados em 100", r1.pecasProxCodigos.length, 100);
const r2 = C.limitarPecasProx({ pecasProxLiberadas: 35, pecasProxCodigos: cods.slice(0, 40) });
confere("códigos não passam das liberadas", r2.pecasProxCodigos.length, 35);
const r3 = { pecasProxLiberadas: 100, pecasProxCodigos: cods.slice(0, 12) };
confere("registro certo fica igual", C.limitarPecasProx(r3), r3);

console.log("6. Conta oficial do acerto (venda líquida acima de R$ 5.000,00, quitado)");
const V = C.novaVersaoRegras({ id: "rv-teste", vigenciaDesde: "2026-10-27" });
const conta = (venda, data) => contaDoRegistro({ versaoBase: V, modalidade: "padrao", especial: null, vez: 0, condicionais: [], autoPecas: true, dividaAnterior: 0, dataAcerto: data,
  form: Object.assign({}, FORM_ACERTO_VAZIO, { vendaBruta: venda, pagamentos: [{ forma: "dinheiro", valor: venda, data }] }) });
const c1 = conta(7200, HOJE);
confere("acerto de R$ 7.200,00 libera 100", c1 && c1.memoria.pecasProximoMes, 100);
const c0 = conta(7200, ANTES);
confere("mesmo acerto antes da vigência libera 35", c0 && c0.memoria.pecasProximoMes, 35);

console.log("7. Texto das regras da revendedora");
const tx = C.textoRegras(Object.assign({}, V, { novas: C.NOVAS_PADRAO }), "padrao").find((x) => x.t === "Peças do próximo mês");
confere("regra escrita existe", !!tx, true);
confere("cita acima de R$ 5.000,00 até 100", !!(tx && /acima de R\$\s?5\.000,00: até 100 peças/.test(tx.x)), true);

console.log("8. 15 peças a partir de R$ 750,00 (12/12/2026)");
confere("749,99", lib(749.99, "2026-12-12"), 0);
confere("750,00", lib(750, "2026-12-12"), 15);
confere("1.000,00", lib(1000, "2026-12-12"), 15);
confere("3.000,00", lib(3000, "2026-12-12"), 20);
confere("750,00 antes da vigência", lib(750, "2026-12-11"), 0);
confere("1.000,00 antes da vigência", lib(1000, "2026-12-11"), 10);

console.log("\n" + ok + " ok · " + erro + " com erro");
if (erro) { falhas.forEach((f) => console.log("  ✗ " + f)); process.exit(1); }
