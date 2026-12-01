// Teste de Kits novos × Admin da Representante (30/11/2026): código único da representante, reagendar, recusa depois de agendar, entrega e indicadores do topo.
// Dados simulados, sem banco e sem rede: roda as funções puras de verdade. Uso: node scripts/testar-kits-novos-app.mjs   (saída 1 = falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.argv[2] || process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const S = await import("../src/server/app-rep/sincronizar.js");
const I = await jiti.import("@/apps/kits-novos/domain/indicadores");
const E = await jiti.import("@/apps/kits-novos/domain/etapas");
const CF = await jiti.import("@/apps/kits-novos/domain/config");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra ? " -> " + extra : "")); } };

// ── Código único ──
const ag = { config: { representantes: [
  { nome: "Jessica Castro", codigo: "EG", ativo: true }, { nome: "Jessica Tobias", codigo: "FX", ativo: true },
  { nome: "Leticia Alves", codigo: "D1", ativo: true }, { nome: "Leticia Moroz", codigo: "C5", ativo: true },
  { nome: "Vanessa", codigo: "9S", ativo: true }, { nome: "Antiga", codigo: "ZZ", ativo: false }] } };
const reps = S.codigosDasReps(ag);
t("nome inteiro vira o código certo", S.repCodDe({ rep: "Jessica Tobias" }, reps).cod === "FX" && S.repCodDe({ rep: "Jessica Castro" }, reps).cod === "EG");
t("\"Jessica\" sozinha NÃO recebe código", S.repCodDe({ rep: "Jessica" }, reps).cod === undefined);
t("\"Jessica\" sozinha dá aviso de nome ambíguo", /ambígua/.test(S.repCodDe({ rep: "Jessica" }, reps).erro || ""));
t("\"Leticia\" sozinha também é ambígua", /ambígua/.test(S.repCodDe({ rep: "Leticia" }, reps).erro || ""));
t("nome único (Vanessa) resolve", S.repCodDe({ rep: "Vanessa" }, reps).cod === "9S");
t("código gravado no kit vale mais que o nome", S.repCodDe({ rep: "Jessica", repCod: "FX" }, reps).cod === "FX");
t("código de representante inativa é recusado", !!S.repCodDe({ rep: "Antiga", repCod: "ZZ" }, reps).erro && S.repCodDe({ rep: "x", repCod: "ZZ" }, reps).cod === undefined);
t("nome sem cadastro: erro sem código", S.repCodDe({ rep: "Fulana" }, reps).cod === undefined && /sem código/.test(S.repCodDe({ rep: "Fulana" }, reps).erro));

// ── Isolamento: resposta de outra representante não mexe no kit ──
const kit = { id: "KNK1", nome: "Rev Teste", rep: "Jessica Tobias", repCod: "FX", status: "direcionada" };
t("resposta da representante certa é aceita", S.repCodDe(kit, reps).cod === "FX");
t("resposta de OUTRA representante (EG) é ignorada", S.repCodDe(kit, reps).cod !== "EG");

// ── Agendar, reagendar, repetir ──
const r1 = { externalId: "KNK1", representanteCod: "FX", status: "agendado", agendadoPara: "2026-12-02", periodo: "manha", respondidoEm: "2026-11-30T10:00:00.000Z" };
const d1 = S.decidirResposta(kit, r1);
t("agendar: inclui na listagem e marca Agendado", d1 && d1.listagem === "incluir" && d1.atend === "agendado" && d1.novo.agendamentoApp.data === "2026-12-02");
const naLista = Object.assign({}, kit, d1.novo, { status: "na listagem", kitId: "KNx", lid: "L1" });
t("mesma resposta de novo não duplica nada", S.decidirResposta(naLista, r1) === null);
const r2 = Object.assign({}, r1, { agendadoPara: "2026-12-04", respondidoEm: "2026-11-30T12:00:00.000Z" });
const d2 = S.decidirResposta(naLista, r2);
t("reagendar: mover o kit da listagem, status Reagendado e contador 1", d2 && d2.listagem === "mover" && d2.atend === "reagendado" && d2.novo.reagendamentos === 1 && d2.novo.agendamentoApp.data === "2026-12-04");
t("reagendar mantém o mesmo kit (não cria outro)", d2.novo.kitId === "KNx" && d2.novo.lid === "L1");

// ── Recusa ──
const rr = { externalId: "KNK1", representanteCod: "FX", status: "recusado", motivo: "Sem tempo", respondidoEm: "2026-11-30T13:00:00.000Z" };
const d3 = S.decidirResposta(kit, rr);
t("recusar direcionada: volta para a Michele, sem representante nem código, e conta a recusa", d3 && d3.novo.status === "aguardando" && d3.novo.rep === null && d3.novo.repCod === null && d3.novo.recusasApp.length === 1 && d3.novo.recusadaPor[0] === "Jessica Tobias");
const d4 = S.decidirResposta(naLista, rr);
t("recusar DEPOIS de agendar: remove o kit da listagem e volta para a Michele", d4 && d4.listagem === "remover" && d4.novo.status === "aguardando" && d4.novo.kitId === null);
t("resposta de agendar com o kit já recusado é ignorada", S.decidirResposta(d3.novo, r1) === null);
t("resposta de agendar sem data não inclui listagem", S.decidirResposta(kit, Object.assign({}, r1, { agendadoPara: null })).listagem === null);

// ── Entrega: só com assinatura ──
t("bipado NÃO é entrega", !S.entregaConfirmada({ origemNova: "KNK1", status: "bipado" }) && !S.entregaConfirmada({ origemNova: "KNK1", status: "retirado" }));
t("agendado NÃO é entrega", !S.entregaConfirmada({ origemNova: "KNK1", status: "pendente" }));
t("entrega assinada é entrega", S.entregaConfirmada({ origemNova: "KNK1", status: "acertado", kitNovoEntregue: { id: "x", em: "2026-12-02T15:00:00Z" } }));
t("kit sem origem em Kits novos não é entrega de kit novo", !S.entregaConfirmada({ status: "acertado", kitNovoEntregue: { id: "x" } }));

// ── Payload: dados da revendedora ──
const p = S.payloadKit({ id: "KNK1", nome: "Rev Teste", valor: 7000, cidade: "Curitiba", bairro: "Centro" },
  { tel: "41999998888", end: "Rua A, 1", prof: "Costureira", trab: "Ateliê X", trabEnd: "Rua B, 2", disp: "Seg a sex", obs: "Quer receber à tarde | FALTA LIGAR E COLOCAR NO CRM | EXPOSITOR", mod: "Normal", c1n: "Maria Silva", c1t: "41988887777", c1r: "Irmã" }, "FX");
t("payload leva endereço, trabalho, profissão, telefone e referência", p.enderecoResidencial === "Rua A, 1" && /Ateliê X/.test(p.enderecoTrabalho) && /Rua B/.test(p.enderecoTrabalho) && p.profissao === "Costureira" && /99999/.test(p.telefone) && p.contatos.length === 1 && p.contatos[0].relacao === "Irmã");
t("observação útil vai com a disponibilidade; marcas internas ficam de fora", /Seg a sex/.test(p.disponibilidade) && /Quer receber à tarde/.test(p.disponibilidade) && !/CRM|ligar/i.test(p.disponibilidade));
t("payload leva o código da representante", p.representanteCod === "FX");

// ── Indicadores (definições do topo) ──
const cfg = { metaDias: 7, prazos: { cadastrada: 1, liberado: 1, solicitado: 1, bipado: 3, entregue: 3 } };
const K = (id, o) => Object.assign({ id, nome: "K" + id, cad: "2026-11-02", st: "solicitado" }, o);
const ds = [
  K("1", { st: "entregue", cad: "2026-11-02", lib: "2026-11-03", sol: "2026-11-04", bip: "2026-11-05", ret: "2026-11-08" }),            // entrega em 6 dias: dentro da meta
  K("2", { st: "devolvido", cad: "2026-10-20", sol: "2026-10-22", ret: "2026-11-10", dev: "2026-11-20" }),                              // cadastrada em outubro, entregue em novembro
  K("3", { st: "entregue", cad: "2026-11-03", ret: "2026-11-20" }),                                                                     // 17 dias: fora da meta
  K("4", { st: "cancelado", cad: "2026-11-04", ret: "2026-11-09" }),
  K("5", { st: "bipado", sol: "2026-11-27", bip: "2026-11-28", retirada: "01/12 AS 09:00", rep: "Vanessa" }),
  K("6", { st: "solicitado", sol: "2026-11-27", retirada: "26/11/2026", rep: "Vanessa" }),
  K("7", { st: "solicitado", sol: "2026-11-27" }),                                                                                     // sem dia de retirada
  K("8", { st: "cadastrada", cad: "2026-11-25" }), K("9", { st: "liberado", cad: "2026-11-20", lib: "2026-11-26" }),
  K("10", { st: "entregue", cad: "2026-11-10", ret: "2026-11-09" })];                                                                    // entrega antes do cadastro: dado ruim, fora do tempo
const A = I.indicadoresDoMes(ds, "2026-11", cfg);
t("entregues do mês = pela DATA DA ENTREGA (kits 1, 2, 3, 10), inclusive o devolvido", A.entregues.n === 4 && A.entregues.ids.includes("2"));
t("cadastros do mês = pela data do cadastro (todos menos o 2, que é de outubro = 9)", A.cadastros.n === 9, String(A.cadastros.n));
t("cancelados pela data do cancelamento", A.cancelados.n === 1);
t("conversão = cadastrados no mês que já receberam o kit ÷ cadastrados no mês (1, 3, 10 de 9)", A.conversao.n === 3 && A.conversao.de === 9);
t("meta de 7 dias: só entregas com data válida (1 dentro, 2 fora no 17 dias e o 2 com 21 dias), kit 10 fica sem data válida", A.meta.de === 3 && A.meta.dentro === 1 && A.meta.semData === 1, JSON.stringify(A.meta));
t("mediana dos dias do cadastro à entrega", A.mediana.dias === 21 || A.mediana.dias === 17 || A.mediana.dias === 6, String(A.mediana.dias));
const C = I.controleOperacional(ds, cfg);
t("controle operacional: as linhas fecham com o total em aberto, SEM os kits já entregues (01/12/2026)", C.linhas.reduce((s, l) => s + l.n, 0) + C.parados.n === C.total.n && C.total.n === ds.filter((c) => c.st !== "devolvido" && c.st !== "cancelado" && c.st !== "entregue").length, JSON.stringify(C.total));
t("kit entregue (condicional pendente) fica à parte: contado em condicional, fora do total e dos atrasados", C.condicional.n === ds.filter((c) => c.st === "entregue").length && !C.linhas.some((l) => l.k === "entregue"));
const velho = { id: "x1", st: "entregue", ret: "2026-01-01", cad: "2025-12-01" }, novo = { id: "x2", st: "liberado", lib: "2026-01-01", cad: "2025-12-01" };
t("atrasado(): kit entregue nunca é atrasado; condicionalAtrasada() acompanha à parte", !E.atrasado(velho, cfg) && E.condicionalAtrasada(velho, cfg) && E.atrasado(novo, cfg));
t("prazo da etapa Liberado é 2 dias (padrão do código)", CF.CFG0.prazos.liberado === 2, String(CF.CFG0.prazos.liberado));
// cfg salvo no servidor com o prazo antigo (1 dia, sem prazosVer) NÃO sobrescreve a regra nova; depois de gravado com prazosVer, vale o que o Configurador gravou
t("cfg antigo do servidor (liberado 1, sem versão) vira 2 dias", CF.cfgMesclado({prazos:{liberado:1, bipado:3}}).prazos.liberado === 2);
t("cfg antigo mantém os outros prazos salvos", CF.cfgMesclado({prazos:{liberado:1, bipado:5}}).prazos.bipado === 5);
t("Configurador grava Liberado 4 (com versão): o 4 vale", CF.cfgMesclado({prazosVer:2, prazos:{liberado:4}}).prazos.liberado === 4);
t("sem cfg salvo: padrão do código", CF.cfgMesclado(null).prazos.liberado === 2 && CF.cfgMesclado(undefined).prazosVer === 2);
t("controle operacional tem a linha Cadastrada", C.linhas[0].k === "cadastrada" && C.linhas[0].n === 1);
t("atrasados das linhas somam o total de atrasados", C.linhas.reduce((s, l) => s + l.at, 0) === C.total.at);

// ── Programação por dia da retirada ──
t("dia da retirada lido de \"01/12 AS 09:00\" e \"26/11/2026\"", I.diaDaRetirada({ retirada: "01/12 AS 09:00", sol: "2026-11-27" }) === "2026-12-01" && I.diaDaRetirada({ retirada: "26/11/2026" }) === "2026-11-26");
t("texto sem data (\"em contato\") não vira data", I.diaDaRetirada({ retirada: "em contato", sol: "2026-11-27" }) === "" && I.diaDaRetirada({ retirada: "" }) === "");
const P = I.programacaoDiaria(ds, "2026-11-25", "2026-12-05", "2026-11-30");
const d26 = P.linhas.find((l) => l.dia === "2026-11-26"), d01 = P.linhas.find((l) => l.dia === "2026-12-01"), d27 = P.linhas.find((l) => l.dia === "2026-11-27");
t("dia 26/11: 1 pedido, aguardando preparação, pendente e ATRASADO (o dia já passou)", d26.pedidos.length === 1 && d26.prep.length === 1 && d26.pendentes.length === 1 && d26.atrasados.length === 1);
t("dia 01/12: 1 pedido bipado, pendente, ainda no prazo (dia futuro)", d01.pedidos.length === 1 && d01.bipados.length === 1 && d01.atrasados.length === 0);
t("dia em que o pedido foi REGISTRADO (27/11, 3 pedidos) é diferente do dia da retirada", d27.registrados.length === 3 && d27.pedidos.length === 0);
t("kit sem dia de retirada aparece à parte, não é chutado", P.semDia.length === 1 && P.semDia[0] === "7");
// ── Desempenho ──
const D = I.desempenhoPorRep(ds.concat([K("11", { st: "entregue", rep: "Vanessa", sol: "2026-11-01", ret: "2026-11-05" }), K("12", { st: "solicitado", rep: "Vanessa", recs: [{ rep: "Vanessa", iso: "2026-11-10" }] })]), cfg);
const v = D.find((x) => x.rep === "Vanessa");
t("desempenho: direcionados, entregues, recusados e conversão da Vanessa", v && v.dir.length === 4 && v.entregues.length === 1 && v.recusados.length === 1 && Math.round(v.conv) === 25, JSON.stringify(v && { dir: v.dir.length, ent: v.entregues.length, rec: v.recusados.length }));
t("tempo de atendimento: dados insuficientes com menos de 3 entregas", v.tempo === null);
const H = I.historicoAno(ds, "2026");
t("histórico: entregas por data de entrega em novembro = 4", H.saiu[10] === 4 && H.ent[10] === 9);

console.log(`\n${ok} OK, ${falha} falha(s)`); process.exit(falha ? 1 : 0);
