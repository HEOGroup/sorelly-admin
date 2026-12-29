// Teste da TRAVA DE SALDO da Produção Casa (29/12/2026, domain/limite-producao-casa.js): reconhecido, pago, reservado e disponível por produtora; recusa de Pix acima do disponível.
// Dados INVENTADOS (nenhuma pessoa, chave Pix ou valor real). Não usa banco nem tela.
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-limite-producao-casa.mjs
import { pfReduz, chaveDoCiclo } from "../src/apps/montagem/domain/pf.js";
import { reconciliarProducaoCasa, aplicarReconciliacao } from "../src/apps/montagem/domain/producao-reconciliar.js";
import { posicaoProducaoCasa, avaliarDirecionamentoCasa, posicoesProducaoCasa, excessosDaProducaoCasa } from "../src/apps/montagem/domain/limite-producao-casa.js";

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra !== undefined ? " -> " + JSON.stringify(extra) : "")); } };
const J = (o) => JSON.parse(JSON.stringify(o));

let pf = null;
const roda = (a) => { const r = pfReduz({ pf }, a); if (r.patch && r.patch.pf) { pf = r.patch.pf; return true; } return false; };
const fornecedor = (nome) => { roda({ op: "forn_add", nome, tipo: "prestador", cat: "Produção de peças", ciclo: { periodicidade: "venc", cortes: [31], prazoDias: 0 } }); return pf.fornecedores[pf.fornecedores.length - 1].id; };
roda({ op: "forn_add", nome: "Base", tipo: "prestador", cat: "Outros" });
const F_A = fornecedor("Produtora Alfa"), F_B = fornecedor("Produtora Beta"), F_C = fornecedor("Produtora Sem Entrega");
const pr = { v: 1, lancamentos: {}, pessoasCasa: [
  { id: "pc-alfa", nome: "Produtora Alfa", tipo: "externo", nomes: ["Produtora Alfa"], fornId: F_A, destinoId: "d-alfa" },
  { id: "pc-beta", nome: "Produtora Beta", tipo: "externo", nomes: ["Produtora Beta"], fornId: F_B, destinoId: "d-beta" },
  { id: "pc-c", nome: "Produtora Sem Entrega", tipo: "externo", nomes: ["Produtora Sem Entrega"], fornId: F_C, destinoId: "d-c" }] };
const cp = { destinos: [{ id: "d-alfa", nome: "Produtora Alfa", tipo: "PRESTADOR", ativo: true, fornId: F_A }, { id: "d-alfa-2", nome: "Alfa (segunda conta)", tipo: "PRESTADOR", ativo: true, fornId: F_A }, { id: "d-beta", nome: "Outro nome", tipo: "PRESTADOR", ativo: true }, { id: "d-c", nome: "Produtora Sem Entrega", tipo: "PRESTADOR", ativo: true, fornId: F_C }] };
const lanca = (dia, func, qtd) => { (pr.lancamentos[dia] = pr.lancamentos[dia] || []).push({ func, qtd, unidade: "CASA", codigo: "X" + qtd }); };
const reconcilia = (hoje) => { pf = aplicarReconciliacao(pf, reconciliarProducaoCasa(pr, pf, { hoje }).ops, pfReduz).pf; };
let seqPix = 0;
const pagar = (fornId, ciclo, valor, origem) => roda({ op: "pix_dir", mq: [], itens: [{ origemPix: origem || "dp_t" + (++seqPix) + "#0", fornId, chave: chaveDoCiclo(fornId, ciclo), valor, data: "2026-12-10", revendedora: "Teste", conta: "Conta teste", por: "teste" }] });
const ped = (id, status, divisoes) => ({ id, status, forma: "pix", divisoes });
let dp = [];
const est = () => ({ pf, cp, dp, pr });

console.log("\n1 · posição: reconhecido, pago, reservado, disponível");
lanca("2026-12-05", "Produtora Alfa", 1000); lanca("2026-12-05", "Produtora Beta", 200); reconcilia("2026-12-05");
let p = posicaoProducaoCasa(est(), F_A);
t("1. só reconhecido: R$ 300,00 reconhecido, nada pago, R$ 300,00 disponível", p.reconhecido === 300 && p.pago === 0 && p.reservado === 0 && p.disponivel === 300, p);
pagar(F_A, "2026-12", 100); p = posicaoProducaoCasa(est(), F_A);
t("2. parcialmente paga: pago R$ 100,00, disponível R$ 200,00", p.pago === 100 && p.saldoDevedor === 200 && p.disponivel === 200, p);
dp = [ped("dp_1", "direcionado", [{ destinoId: "d-alfa", valor: 50, via: "pix" }])]; p = posicaoProducaoCasa(est(), F_A);
t("3. Pix direcionado sem confirmar reserva: reservado R$ 50,00, disponível R$ 150,00", p.reservado === 50 && p.disponivel === 150, p);
dp.push(ped("dp_2", "agendamento", [{ destinoId: "d-alfa-2", valor: 30, via: "pix" }, { destinoId: "d-beta", valor: 7, via: "pix" }])); p = posicaoProducaoCasa(est(), F_A);
t("4. segunda conta da MESMA produtora divide o mesmo saldo (reservado R$ 80,00, disponível R$ 120,00)", p.reservado === 80 && p.disponivel === 120, p);
t("4b. destino ligado pela pessoa (sem código no destino) reserva na produtora certa (Beta: R$ 7,00)", posicaoProducaoCasa(est(), F_B).reservado === 7 && posicaoProducaoCasa(est(), F_B).disponivel === 53, posicaoProducaoCasa(est(), F_B));
dp.push(ped("dp_3", "cancelado", [{ destinoId: "d-alfa", valor: 999, via: "pix" }]), ped("dp_4", "direcionado", [{ destinoId: "d-alfa", valor: 40, via: "cartao" }]), Object.assign(ped("dp_5", "direcionado", [{ destinoId: "d-alfa", valor: 60, via: "pix" }]), { exemplo: true }));
t("5. cancelado, cartão e pedido de exemplo não reservam", posicaoProducaoCasa(est(), F_A).reservado === 80);
pagar(F_A, "2026-12", 50, "dp_1#0"); p = posicaoProducaoCasa(est(), F_A);
t("6. o Pix direcionado virou lançamento: sai da reserva e entra no pago, sem contar duas vezes (pago R$ 150,00, reservado R$ 30,00, disponível R$ 120,00)", p.pago === 150 && p.reservado === 30 && p.disponivel === 120, p);

console.log("\n2 · pode direcionar?");
let a = avaliarDirecionamentoCasa(est(), F_A, 120);
t("7. exatamente o disponível passa", a.ok === true && a.excesso === 0, a);
a = avaliarDirecionamentoCasa(est(), F_A, 120.01);
t("8. acima do disponível é recusado, com o excesso e a mensagem", a.ok === false && a.motivo === "acima-do-disponivel" && a.excesso === 0.01 && a.max === 120 && /Disponível/.test(a.mensagem), a);
a = avaliarDirecionamentoCasa(est(), F_A, 500, { autorizado: true });
t("9. acima do disponível só com autorização explícita (passa e informa o excesso)", a.ok === true && a.motivo === "autorizado" && a.excesso === 380, a);
a = avaliarDirecionamentoCasa(est(), F_C, 10);
t("10. produtora sem produção reconhecida: nada disponível", a.ok === false && a.motivo === "sem-obrigacao" && a.max === 0, a);
t("11. valor zero ou negativo é recusado", avaliarDirecionamentoCasa(est(), F_A, 0).ok === false && avaliarDirecionamentoCasa(est(), F_A, -5).ok === false);
t("12. módulo não carregado falha fechado (não vira sem limite)", avaliarDirecionamentoCasa({ pf, cp }, F_A, 1).ok === false && avaliarDirecionamentoCasa({ pf: {}, cp, dp }, F_A, 1).motivo === "nao-carregado" && posicaoProducaoCasa({ cp, dp }, F_A).disponivel === 0);
a = avaliarDirecionamentoCasa(est(), F_A, 150, { ignorar: ["dp_2#0"] });
t("13. editar o próprio Pix não conta a reserva dele duas vezes (ignorar a origem: disponível R$ 150,00)", a.ok === true && a.max === 150, a);

console.log("\n3 · quitada, paga a mais e dois ciclos");
pagar(F_B, "2026-12", 60); p = posicaoProducaoCasa(est(), F_B);
t("14. quitada: saldo zero, disponível zero (a reserva de R$ 7,00 passa do saldo e aparece)", p.saldoDevedor === 0 && p.disponivel === 0 && p.acimaDoSaldo === true, p);
lanca("2026-12-22", "Produtora Beta", 100); reconcilia("2026-12-22"); p = posicaoProducaoCasa(est(), F_B);
t("15. nova entrega (ciclo 01/2027) abre R$ 30,00; com a reserva de R$ 7,00 ficam R$ 23,00 disponíveis", p.reconhecido === 90 && p.ciclos.length === 2 && p.disponivel === 23 && p.ciclos[1].ciclo === "2027-01" && p.ciclos[1].venc === "2027-01-29", p);
const pfMais = J(pf); pf = pfMais; pagar(F_B, "2026-12", 20); p = posicaoProducaoCasa(est(), F_B);
t("16. Pix a mais nunca aumenta o disponível: reconhecido − tudo que saiu − reserva (no máximo R$ 23,00, nunca negativo)", p.disponivel <= 23 && p.disponivel >= 0 && p.reconhecido === 90, p);

console.log("\n4 · todas as produtoras e formato de trava de gravação");
const todas = posicoesProducaoCasa(est());
t("17. lista todas as produtoras com cadastro, inclusive a sem entrega (disponível zero)", todas.length === 3 && todas.find((x) => x.fornId === F_C).disponivel === 0 && todas.find((x) => x.fornId === F_C).semObrigacao === true, todas.map((x) => [x.nome, x.disponivel]));
const guardado = { dp_9: null }, novo = { dp_9: ped("dp_9", "direcionado", [{ destinoId: "d-alfa", valor: 121, via: "pix" }]) };
let fora = excessosDaProducaoCasa(est(), guardado, novo, ["dp_9"]);
t("18. gravação nova de R$ 121,00 com R$ 120,00 disponíveis: devolvida na lista de excessos", fora.length === 1 && fora[0].fornId === F_A && fora[0].aumento === 121 && fora[0].disponivel === 120 && fora[0].pedidos.join() === "dp_9", fora);
novo.dp_9.divisoes[0].valor = 120;
t("19. a mesma gravação com R$ 120,00 passa", excessosDaProducaoCasa(est(), guardado, novo, ["dp_9"]).length === 0);
const dpAntes = dp; dp = dp.concat([ped("dp_9", "direcionado", [{ destinoId: "d-alfa", valor: 120, via: "pix" }])]);
const g2 = { dp_9: J(dp[dp.length - 1]) }, n2 = { dp_9: ped("dp_9", "direcionado", [{ destinoId: "d-alfa", valor: 120, via: "pix" }]) };
t("20. regravar o MESMO pedido sem aumento não é recusado (o disponível já estava todo reservado por ele)", excessosDaProducaoCasa(est(), g2, n2, ["dp_9"]).length === 0 && posicaoProducaoCasa(est(), F_A).disponivel === 0);
n2.dp_9.divisoes[0].valor = 125; fora = excessosDaProducaoCasa(est(), g2, n2, ["dp_9"]);
t("21. aumentar o pedido já gravado em R$ 5,00 acima do saldo: recusado", fora.length === 1 && fora[0].aumento === 5 && fora[0].disponivel === 0, fora);
t("22. com autorização da direção o aumento passa", excessosDaProducaoCasa(est(), g2, n2, ["dp_9"], { autorizado: true }).length === 0);
dp = dpAntes;
t("23. gravação que não toca em produtora não é avaliada", excessosDaProducaoCasa(est(), {}, { dp_10: ped("dp_10", "direcionado", [{ destinoId: "outro", valor: 9999, via: "pix" }]) }, ["dp_10"]).length === 0);

console.log("\n5 · Pix já confirmado no Direcionar (o pedido continua com status direcionado)");
const dpGuardado = dp, dispBase = posicaoProducaoCasa(est(), F_A).disponivel, seg = (dia) => Math.floor(Date.parse(dia + "T15:00:00Z") / 1000);
dp = dpGuardado.concat([Object.assign(ped("dp_30", "direcionado", [{ destinoId: "d-alfa", valor: 11, via: "pix" }]), { confirmadoEm: seg("2026-11-19") })]);
t("24. confirmado antes de 20/12/2026 e sem lançamento: achado de auditoria, não reserva", posicaoProducaoCasa(est(), F_A).disponivel === dispBase, posicaoProducaoCasa(est(), F_A).reservas);
dp = dpGuardado.concat([Object.assign(ped("dp_31", "direcionado", [{ destinoId: "d-alfa", valor: 11, via: "pix" }]), { confirmadoEm: seg("2026-12-23") })]);
t("25. confirmado de 20/12/2026 em diante e sem lançamento: o dinheiro saiu, reserva R$ 11,00", posicaoProducaoCasa(est(), F_A).disponivel === dispBase - 11 && posicaoProducaoCasa(est(), F_A).reservas.some((x) => x.confirmado), posicaoProducaoCasa(est(), F_A).reservas);
const pfSemManual = pf; pf = J(pf); pf.lancamentos.push({ id: 9001, fornId: F_A, data: "2026-12-24", valor: 11, chave: F_A + "|2026-12-29" });
t("26. o mesmo Pix já lançado à mão (mesmo valor, até 5 dias): não reserva de novo (já está no pago)", posicaoProducaoCasa(est(), F_A).reservas.every((x) => x.origem !== "dp_31#0"), posicaoProducaoCasa(est(), F_A).reservas);
pf = pfSemManual;
dp = dpGuardado.concat([Object.assign(ped("dp_32~2", "direcionado", [{ destinoId: "d-beta", valor: 5, via: "pix" }]), { confirmadoEm: seg("2026-12-23") })]);
const rAntes = posicaoProducaoCasa(est(), F_B).reservado; pagar(F_B, "2027-01", 5, "dp_32~2#0");
t("27. pedido com til no número: o lançamento de mesma origem tira a reserva", rAntes === 12 && posicaoProducaoCasa(est(), F_B).reservado === 7, [rAntes, posicaoProducaoCasa(est(), F_B).reservado]);
dp = dpGuardado;

console.log("\n" + (falha ? "FALHOU " + falha + " de " + (ok + falha) : "PASSOU " + ok + " de " + ok));
process.exit(falha ? 1 : 0);
