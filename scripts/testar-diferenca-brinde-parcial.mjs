// CASO DE 07/12/2026 (Jaqueline Thainara, representante Lysie Karine): venda R$ 2.076,00, pago R$ 1.174,00, brindes Normal R$ 184,00 e BB R$ 144,00.
// O direito caiu para 50% (falta entre 5% e 10% do acerto) e a "diferença" era cobrada sobre esse direito reduzido. Pagar a diferença quita o acerto,
// o direito volta a 100% e a diferença some: a cobrança ficava R$ 158,00 maior. Aqui: o valor a pagar é o MENOR pagamento que fecha tudo.
// Uso: node scripts/testar-diferenca-brinde-parcial.mjs   (saída 1 = alguma conferência falhou). Em memória: não grava nada.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { derivarAcerto, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
let ok = 0, erro = 0; const BR = (n) => "R$ " + Number(n || 0).toFixed(2).replace(".", ",");
const confere = (nome, obtido, esperado) => { const igual = typeof esperado === "number" ? Math.abs(obtido - esperado) < 0.005 : obtido === esperado; if (igual) { ok++; console.log("  OK    " + nome); } else { erro++; console.log("  FALHA " + nome + ": obtido " + (typeof obtido === "number" ? BR(obtido) : obtido) + ", esperado " + (typeof esperado === "number" ? BR(esperado) : esperado)); } };
const V1 = C.novaVersaoRegras({ id: "rv20261027", vigenciaDesde: "2026-10-27" }), V2 = C.versaoCondicoes2();
const hoje = C.hojeIso(), pg = (v) => ({ forma: "dinheiro", valor: v, data: hoje });
const BRINDES = [{ cat: "bb", valor: 56, codigo: "BB1465" }, { cat: "bb", valor: 44, codigo: "BB0091" }, { cat: "normal", valor: 88, codigo: "B3682" }, { cat: "bb", valor: 44, codigo: "BB0091" }, { cat: "normal", valor: 96, codigo: "B3997" }];
const der = (v, pagos) => derivarAcerto({ versaoBase: v, modalidade: "padrao", especial: null, vez: 0, form: Object.assign({}, FORM_ACERTO_VAZIO, { vendaBruta: 2076, brindes: BRINDES, pagamentos: pagos.map(pg) }), condicionais: [], autoPecas: true, dividaAnterior: 0, dividaSoExplicita: true });

console.log("Regras em vigor (27/10/2026), o caso da tela:");
let d = der(V1, [1174]);
confere("acerto = R$ 2.076,00 − 40% = R$ 1.245,60", d.previaAcerto.valorDevido, 1245.6);
confere("pagou R$ 1.174,00: falta R$ 71,60 (5,75%) e o direito cai para 50%: Normal R$ 98,00", d.libN, 98);
confere("BB R$ 72,00", d.libS, 72);
confere("valor a pagar = só o que falta do acerto (R$ 71,60): com ele o direito volta a 100% e os brindes cabem", d.restanteAcerto, 71.6);
confere("sem diferença de brinde a cobrar (ela some ao quitar)", d.excedenteBrinde, 0);
d = der(V1, [1174, 71.6]);
confere("pagou os R$ 71,60: direito cheio Normal R$ 196,00", d.libN, 196);
confere("direito cheio BB R$ 144,00 (os dois BB0091 + BB1465 = R$ 144,00 cabem)", d.libS, 144);
confere("nada mais a pagar", d.restanteAcerto, 0);
confere("nenhum excedente", d.excedenteBrinde, 0);
d = der(V1, [1174, 71.6, 158]);
confere("quem pagou a diferença antiga (R$ 229,60) fica com R$ 158,00 pago a mais, nunca devendo", d.restanteAcerto, 0);

console.log("Diferença de verdade (brinde acima do direito CHEIO) continua cobrada:");
const der2 = (pagos, br) => derivarAcerto({ versaoBase: V1, modalidade: "padrao", especial: null, vez: 0, form: Object.assign({}, FORM_ACERTO_VAZIO, { vendaBruta: 2076, brindes: br, pagamentos: pagos.map(pg) }), condicionais: [], autoPecas: true, dividaAnterior: 0, dividaSoExplicita: true });
const MAIS = BRINDES.concat([{ cat: "normal", valor: 40, codigo: "B0001" }]);   // Normal R$ 224,00: R$ 28,00 acima do direito cheio
d = der2([1245.6], MAIS);
confere("acerto pago: diferença R$ 28,00", d.excedenteBrinde, 28);
confere("acerto pago: falta R$ 28,00", d.restanteAcerto, 28);
d = der2([1174], MAIS);
confere("pagamento parcial: falta o acerto (R$ 71,60) + a diferença sobre o direito cheio (R$ 28,00) = R$ 99,60", d.restanteAcerto, 99.6);
confere("e a diferença mostrada é a do direito cheio", d.excedenteBrinde, 28);
d = der2([1174, 99.6], MAIS);
confere("pagou os R$ 99,60: fecha", d.restanteAcerto, 0);

console.log("Atendimento interno (sem a marca do admin das representantes): não muda");
d = derivarAcerto({ versaoBase: V1, modalidade: "padrao", especial: null, vez: 0, form: Object.assign({}, FORM_ACERTO_VAZIO, { vendaBruta: 2076, brindes: BRINDES, pagamentos: [pg(1174)] }), condicionais: [], autoPecas: true, dividaAnterior: 0 });
confere("interno: diferença como antes (R$ 158,00)", d.excedenteBrinde, 158);
d = derivarAcerto({ versaoBase: V1, modalidade: "padrao", especial: null, vez: 0, form: Object.assign({}, FORM_ACERTO_VAZIO, { vendaBruta: 2076, brindes: BRINDES, pagamentos: [pg(1174)] }), condicionais: [], autoPecas: true, dividaAnterior: 0, dividaSoExplicita: true, finalizado: true });
confere("acerto gravado (finalizado) segue a regra do Consolidado (R$ 158,00)", d.excedenteBrinde, 158);
confere("trava: brinde acima do direito de agora marcado no caso real", der(V1, [1174]).brindeAcimaDoPago, true);
confere("trava some ao quitar", der(V1, [1174, 71.6]).brindeAcimaDoPago, false);

console.log("Condições de 28/11/2026 (com valor pendente não existe diferença): não mudam");
d = der(V2, [1174]);
confere("condições novas: sem diferença com pendência", d.excedenteBrinde, 0);

console.log("\nResultado: " + ok + " OK, " + erro + " falha(s)");
process.exit(erro ? 1 : 0);
