// Teste da CONSULTA DE RESERVA (domain/reserva-fornecedor.js, 20/12/2026). Dados 100% fictícios; nada é gravado.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-reserva-fornecedor.mjs
import { validarReservaFornecedor } from "@/apps/montagem/domain/reserva-fornecedor";
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("  FALHA " + n + (x !== undefined ? " -> " + JSON.stringify(x) : "")); } };

const cp = { destinos: [{ id: "d_f", nome: "Fornecedor Teste", tipo: "FORNECEDOR" }, { id: "d_p", nome: "Prestador Teste", tipo: "PRESTADOR" }, { id: "d_r", nome: "Rep Teste", tipo: "REPRESENTANTE" }] };
const ped = (id, status, divs) => ({ id, status, divisoes: divs });
const dv = (destinoId, valor) => ({ destinoId, valor, via: "pix", conta: "" });
const est0 = (dp, lancs, extra) => Object.assign({ pf: { fornecedores: [], lancamentos: lancs || [] }, cp, dp: dp || [] }, extra || {});
// leitura do disponível trocada (como em aplicarLimite): saldo 1.000,00, com reserva sem vínculo = soma das divisões vivas do destino sem lançamento
const disponivelDe = (saldo) => (est, id) => { const vinc = {}; est.pf.lancamentos.forEach((l) => { if (!l.retirado && l.origemPix) vinc[String(l.origemPix).split("~")[0]] = 1; });
  let sv = 0; est.dp.forEach((p) => { if (p.status !== "direcionado") return; p.divisoes.forEach((d, k) => { if (d.destinoId === id && !vinc[p.id + "#" + k]) sv += d.valor; }); });
  return { semPosicao: false, disponivel: Math.max(0, Math.round((saldo - sv) * 100) / 100), saldo, semVinculo: sv, linhas: 1 }; };
const ent = (o) => Object.assign({ acertoId: "a1", pedidoId: "p1", parteId: 0, obrigacaoId: "1|2026-12-31", fornecedor: "d_f", origem: "teste", eventoId: "e1", valorCentavos: 70000 }, o);
const V = (est, e, saldo) => validarReservaFornecedor(est, e, { disponivelDe: disponivelDe(saldo == null ? 1000 : saldo) });

// 1. estado incompleto nunca vira zero
t("1a. sem estado", validarReservaFornecedor(null, ent()).motivo === "estado_incompleto");
t("1b. sem pf.lancamentos", validarReservaFornecedor({ pf: {}, cp, dp: [] }, ent()).motivo === "estado_incompleto");
t("1c. sem dp", validarReservaFornecedor({ pf: { fornecedores: [], lancamentos: [] }, cp }, ent()).motivo === "estado_incompleto");
t("1d. incompleto devolve ok:false e reserva null", (() => { const r = validarReservaFornecedor({}, ent()); return r.ok === false && r.reserva === null; })());
// 2. valor em centavos inteiros
t("2a. valor zero", V(est0(), ent({ valorCentavos: 0 })).motivo === "valor");
t("2b. valor com fração de centavo", V(est0(), ent({ valorCentavos: 700.5 })).motivo === "valor");
t("2c. valor em texto", V(est0(), ent({ valorCentavos: "70000" })).motivo === "valor");
// 3. versão esperada
t("3a. versão diferente recusa", V(est0([], [], { versao: 11 }), ent({ versaoEsperada: 10 })).motivo === "versao");
t("3b. versão igual passa", V(est0([], [], { versao: 10 }), ent({ versaoEsperada: 10 })).ok === true);
t("3c. devolve a versão lida", V(est0([], [], { versao: 10 }), ent()).versao === 10);
// 4. destino
t("4a. destino desconhecido", V(est0(), ent({ fornecedor: "d_x" })).motivo === "destino_desconhecido");
t("4b. representante fica fora da regra e passa", (() => { const r = V(est0(), ent({ fornecedor: "d_r" })); return r.ok && r.motivo === "fora_da_regra" && r.reserva === null; })());
t("4c. prestador entra na regra", V(est0(), ent({ fornecedor: "d_p" })).motivo === "ok");
// 5. cabe / não cabe
const r5 = V(est0(), ent({ valorCentavos: 70000 }));
t("5a. R$ 700,00 de R$ 1.000,00 disponíveis", r5.ok && r5.motivo === "ok" && r5.reserva.disponivelCentavos === 100000 && r5.reserva.excessoCentavos === 0, r5);
const r5b = V(est0(), ent({ valorCentavos: 100001 }));
t("5b. R$ 1.000,01 não cabe", !r5b.ok && r5b.motivo === "acima_do_disponivel" && r5b.reserva.excessoCentavos === 1 && r5b.reserva.maxCentavos === 100000, r5b);
t("5c. R$ 1.000,00 exatos cabem", V(est0(), ent({ valorCentavos: 100000 })).ok === true);
const r5d = V(est0(), ent({ valorCentavos: 100001, autorizado: true }));
t("5d. acima com autorização passa e diz o excesso", r5d.ok && r5d.motivo === "autorizado_acima_do_disponivel" && r5d.reserva.excessoCentavos === 1, r5d);
// 6. dois operadores disputam R$ 700,00 de R$ 1.000,00: o segundo enxerga a reserva do primeiro
const comPrimeiro = est0([ped("p1", "direcionado", [dv("d_f", 700)])]);
const r6 = V(comPrimeiro, ent({ pedidoId: "p2", valorCentavos: 70000 }));
t("6a. segundo operador é recusado", !r6.ok && r6.motivo === "acima_do_disponivel", r6);
t("6b. segundo recebe o novo disponível de R$ 300,00", r6.reserva.disponivelCentavos === 30000 && r6.reserva.maxCentavos === 30000, r6);
t("6c. segundo pode reservar R$ 300,00", V(comPrimeiro, ent({ pedidoId: "p2", valorCentavos: 30000 })).ok === true);
// 7. reenvio da mesma gravação não consome de novo
const r7 = V(comPrimeiro, ent({ pedidoId: "p1", valorCentavos: 70000 }));
t("7a. mesmo pedido, mesmo valor: aumento zero", r7.ok && r7.reserva.aumentoCentavos === 0 && r7.reserva.jaReservadoCentavos === 70000, r7);
const r7b = V(comPrimeiro, ent({ pedidoId: "p1", valorCentavos: 100000 }));
t("7b. mesmo pedido subindo para R$ 1.000,00 usa só os R$ 300,00 livres", r7b.ok && r7b.reserva.aumentoCentavos === 30000 && r7b.reserva.maxCentavos === 100000, r7b);
const r7c = V(comPrimeiro, ent({ pedidoId: "p1", valorCentavos: 100001 }));
t("7c. mesmo pedido acima do teto recusa", !r7c.ok && r7c.reserva.excessoCentavos === 1, r7c);
t("7d. diminuir o valor sempre passa", V(comPrimeiro, ent({ pedidoId: "p1", valorCentavos: 100 })).ok === true);
// 8. pedido cancelado (fila) não reserva
const r8 = V(est0([ped("p1", "fila", [dv("d_f", 700)])]), ent({ pedidoId: "p1", valorCentavos: 70000 }));
t("8. pedido fora de Direcionado não conta como já reservado", r8.reserva.jaReservadoCentavos === 0 && r8.reserva.aumentoCentavos === 70000, r8);
// 9. vínculos e etapa permitida
const lanc = (id, origem, valor, extra) => Object.assign({ id, origemPix: origem, valor, chave: "1|2026-12-31" }, extra || {});
const e9 = est0([ped("p1", "direcionado", [dv("d_f", 700)])], [lanc(10, "p1#0", 700)]);
const r9 = V(e9, ent());
t("9a. lançamento ligado aparece nos vínculos", r9.vinculos.length === 1 && r9.vinculos[0].lancId === 10 && r9.vinculos[0].valorCentavos === 70000, r9);
t("9b. sem conferência a etapa permitida é Conferência", r9.etapaPermitida === 2);
t("9c. conferido permite Confirmado", V(est0([ped("p1", "direcionado", [dv("d_f", 700)])], [lanc(10, "p1#0", 700, { conferido: true })]), ent()).etapaPermitida === 3);
t("9d. sem lançamento não permite Confirmado", V(comPrimeiro, ent()).etapaPermitida === 2);
t("9e. lançamento retirado não é vínculo", V(est0([ped("p1", "direcionado", [dv("d_f", 700)])], [lanc(10, "p1#0", 700, { retirado: true, conferido: true })]), ent()).vinculos.length === 0);
// Pix cortado em ~n: as partes somadas valem o Pix inteiro
const e9f = est0([ped("p1", "direcionado", [dv("d_f", 1700)])], [lanc(10, "p1#0", 700, { conferido: true }), lanc(11, "p1#0~2", 1000, { conferido: true })]);
const r9f = V(e9f, ent({ valorCentavos: 170000 }), 5000);
t("9f. Pix de R$ 1.700,00 em duas partes (700 + 1.000): uma operação, dois vínculos, Confirmado", r9f.vinculos.length === 2 && r9f.etapaPermitida === 3 && r9f.motivo === "ok", r9f);
// 10. divergência de valor entre o Direcionar e o lançamento nunca confirma
const e10 = est0([ped("p1", "direcionado", [dv("d_f", 1020.4)])], [lanc(10, "p1#0", 1010.4, { conferido: true })]);
const r10 = V(e10, ent({ valorCentavos: 102040 }), 5000);
t("10a. divergência de R$ 10,00 fica em Conferência", r10.etapaPermitida === 2 && r10.motivo === "divergencia_valor", r10);
t("10b. divergência não bloqueia o que cabe no saldo", r10.ok === true);
// 11. parteId nos três formatos
const e11 = est0([ped("p1", "direcionado", [dv("d_r", 50), dv("d_f", 700)])], [lanc(10, "p1#1", 700)]);
t("11a. parteId numérico", V(e11, ent({ parteId: 1 })).vinculos.length === 1);
t("11b. parteId 'pedido#k'", V(e11, ent({ parteId: "p1#1" })).vinculos.length === 1);
t("11c. sem parteId acha a divisão do destino", V(e11, ent({ parteId: null })).vinculos.length === 1);
t("11d. parteId de outro destino não é aceito às cegas", V(e11, ent({ parteId: 0 })).reserva.jaReservadoCentavos === 70000);
// 12. a consulta não altera o estado
const antes = JSON.stringify(e11); V(e11, ent({ parteId: 1, valorCentavos: 99999999 })); t("12. consulta é só leitura", JSON.stringify(e11) === antes);
// 13. destino sem negociação aberta
t("13. sem negociação aberta passa sem reserva", (() => { const r = validarReservaFornecedor(est0(), ent(), { disponivelDe: () => ({ semPosicao: true, disponivel: 0, saldo: 0, semVinculo: 0 }) }); return r.ok && r.motivo === "sem_negociacao_aberta" && r.reserva === null; })());

console.log("\n" + ok + " ok, " + falha + " com falha");
process.exit(falha ? 1 : 0);
