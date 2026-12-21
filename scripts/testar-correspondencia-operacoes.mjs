// Teste da CORRESPONDÊNCIA DAS OPERAÇÕES do Financeiro (20/12/2026): pedido → parte → comprovante → lançamento → obrigação.
// 100% sintético (nenhum nome, valor ou id real). Não lê banco, não grava nada.
// Rodar:  node --no-warnings --import ./scripts/lib/alias-src.mjs scripts/testar-correspondencia-operacoes.mjs
//   Parte A = a peça nova domain/auditoria-financeira.js (situação única da parte, operações, achados). Deve passar inteira.
//   Parte B = o COMPORTAMENTO DESEJADO nas regras compartilhadas. Os testes marcados com HOJE("…") FALHAM HOJE: cada um reproduz um erro achado
//             no oficial (corte de 20/12/2026) e passa depois do patch proposto. Os marcados DECISAO dependem de uma decisão da direção.
//   Com --hoje a saída é 0 quando só falham os esperados (e avisa se um esperado já passa: tirar a marca).
import { auditarFinanceiro, partesDoEstado, situacaoDoPedido, operacoesDoEstado, compararAuditorias, escopoDaDivisao } from "../src/apps/montagem/domain/auditoria-financeira.js";
import { etapasDirecionar, etapaLanc, etapasDoCiclo, avisosLanc } from "../src/apps/montagem/domain/etapas-direcionar.js";
import { pedidoSemLinha } from "../src/apps/montagem/domain/rep-creditos.js";
import { reservaSemVinculo, disponivelDoDestino } from "../src/apps/montagem/domain/posicao-estado.js";
import { pfReduz } from "../src/apps/montagem/domain/pf.js";

let ok = 0, falha = 0, esperadas = 0, jaPassa = 0; const MODO_HOJE = process.argv.includes("--hoje");
const t = (nome, cond, extra) => { if(cond){ ok++; console.log("  OK   ", nome); } else { falha++; console.log("  FALHA", nome, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ""); } };
// teste do comportamento desejado que FALHA HOJE (erro reproduzido). causa = letra da hipótese ou "decisão"
// DECISAO = comportamento que depende de decisão da direção (20/12/2026): hoje vale a regra vigente. Não reprova; só mostra em que ponto a regra está.
//   B2a/B2c: quando o valor do Direcionar e o do lançamento divergem, o sistema NÃO troca o valor sozinho (a correção pode ter sido feita à mão pelo Financeiro); a tela mostra "revisar".
//   B5: lançamento conferido com valor diferente continua Confirmado e sinalizado (regra 8c de 20/12/2026).
let decisoes = 0;
const DECISAO = (nome, cond) => { decisoes++; console.log("  DECISÃO PENDENTE (" + (cond ? "já vale o comportamento descrito" : "hoje vale a regra vigente") + ")", nome); };
const HOJE = (causa, nome, cond, extra) => { if(cond){ jaPassa++; ok++; console.log("  OK    [já passa: tirar a marca FALHA HOJE]", nome); } else { esperadas++; console.log("  FALHA HOJE ["+causa+"]", nome, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ""); } };
const J = (o) => JSON.parse(JSON.stringify(o));

// ---------- fixtures sintéticas ----------
const JAN = "1|2026-12-20";
const cp = { destinos: [
  { id: "d_f", nome: "Fornecedor Sintetico Alfa", tipo: "FORNECEDOR", fornId: 1 },
  { id: "d_g", nome: "Fornecedor Sintetico Beta", tipo: "FORNECEDOR", fornId: 2 },
  { id: "d_c", nome: "Conta Propria Sintetica", tipo: "CNPJ", cnpjId: "34" },
  { id: "d_fam", nome: "Familia Sintetica", tipo: "FAMILIA", personaId: "ps1" } ] };
const pfBase = (lancs) => ({ seq: { L: 900, mqP: 1 }, fornecedores: [{ id: 1, nome: "Fornecedor Sintetico Alfa", tipo: "fornecedor" }, { id: 2, nome: "Fornecedor Sintetico Beta", tipo: "fornecedor" }], lancamentos: lancs || [], mqPassadas: [], pedidos: [], pagamentos: [], acertos: [], janelas: [] });
const DIA = Date.parse("2026-12-10T12:00:00");
const ped = (id, status, divs, extra) => Object.assign({ id, status, forma: "pix", revendedora: "Revendedora Sintetica", recebidoEm: DIA, confirmadoEm: DIA, divisoes: divs }, extra || {});
const dv = (destinoId, valor, extra) => Object.assign({ destinoId, valor, via: "pix", conta: "" }, extra || {});
const pt = (valor, extra) => Object.assign({ valor, descricao: "", ok: false, comprovante: null }, extra || {});
const comp = (n) => ({ nome: "comprovante-" + n + ".jpg", url: "/api/arquivo/ar_" + n });
const lf = (id, partes, extra) => Object.assign({ id, linhas: [{ tipo: "pagamento", forma: "pix", valor: partes.reduce((s, x) => s + x.valor, 0), partes }] }, extra || {});
const lanc = (id, origemPix, valor, extra) => Object.assign({ id, origemPix, fornId: 1, chave: JAN, mes: "2026-12", limite: "2026-12-20", data: "2026-12-10", revendedora: "Revendedora Sintetica", valor, conta: "—", conferido: false, aguardaComp: true }, extra || {});
const est = (dp, lancFin, lancs, ff) => ({ pf: pfBase(lancs), cp, dp, lancFin, ff: ff || { pix: [], repasses: [], dividas: [] }, meios: [], contas: [] });
const parte = (e, id) => auditarFinanceiro(e).partes.find((x) => x.id === id);
const tem = (e, tipo, sub) => auditarFinanceiro(e).achados.filter((a) => a.tipo === tipo && (!sub || a.sub === sub));
const cd = (lancs) => ({ chave: JAN, lancs: lancs || [] });   // cartão da negociação: só o que linhasPixCiclo lê

console.log("\nPARTE A · peça nova (auditoria-financeira): situação única da parte");
// A1) Direcionado sem lançamento reserva
let e1 = est([ped("PIS1", "direcionado", [dv("d_f", 500, { janela: JAN })])], [lf("LFS1", [pt(500)])], []);
let x = parte(e1, "PIS1#0");
t("A1a. divisão para fornecedor cai no livro pf, pelo cadastro do destino (id, não nome)", x.livro === "pf" && x.fornId === 1 && escopoDaDivisao(e1.pf, cp.destinos[2], { via: "pix" }).livro === "propria", x && [x.livro, x.fornId]);
t("A1b. Direcionado sem lançamento: etapa Direcionado, RESERVA 500,00 e abate zero", x.situacao.codigo === "sem_vinculo" && x.situacao.etapa === 1 && x.situacao.reservaCent === 50000 && x.situacao.abateCent === 0, x.situacao);
t("A1c. o vínculo ausente sai como achado (vinculo_ausente/negociacoes), com os ids", tem(e1, "vinculo_ausente", "negociacoes").length === 1 && tem(e1, "vinculo_ausente")[0].ids.divisao === "PIS1#0" && tem(e1, "vinculo_ausente")[0].ids.obrigacao === JAN);
// A2) comprovante leva à Conferência
let e2 = est(e1.dp, [lf("LFS1", [pt(500, { comprovante: comp("a1") })])], []);
x = parte(e2, "PIS1#0");
t("A2. comprovante anexado leva à Conferência e continua só reservando", x.situacao.etapa === 2 && x.situacao.reservaCent === 50000 && x.situacao.abateCent === 0, x.situacao);
// A3) confirmação converte reserva em abatimento UMA vez
let e3 = est(e1.dp, [lf("LFS1", [pt(500, { ok: true, comprovante: comp("a1") })])], [lanc(900, "PIS1#0", 500, { conferido: true, aguardaComp: false, arqNome: "comprovante-a1.jpg" })]);
x = parte(e3, "PIS1#0");
t("A3a. confirmação converte a reserva em abatimento: reserva 0, abate 500,00", x.situacao.codigo === "confirmado" && x.situacao.etapa === 3 && x.situacao.reservaCent === 0 && x.situacao.abateCent === 50000, x.situacao);
t("A3b. nunca reserva E abate ao mesmo tempo (as três fases somam sempre o valor uma vez)", [e1, e2, e3].every((e) => { const s = parte(e, "PIS1#0").situacao; return s.reservaCent + s.abateCent === 50000; }));
let e3d = est(e1.dp, e3.lancFin, [lanc(900, "PIS1#0", 500, { conferido: true }), lanc(901, "PIS1#0", 500, { conferido: true })]);
t("A3c. dois lançamentos vivos com a MESMA origem = reserva_duplicada/mesma_origem (excesso 500,00)", tem(e3d, "reserva_duplicada", "mesma_origem").length === 1 && tem(e3d, "reserva_duplicada", "mesma_origem")[0].valorCent === 50000, tem(e3d, "reserva_duplicada"));
{ const sd = { pf: pfBase([lanc(900, "PIS1#0", 500)]) }, r = pfReduz(sd, { op: "pix_dir", itens: [{ origemPix: "PIS1#0", fornId: 1, valor: 500, data: "2026-12-10", revendedora: "Revendedora Sintetica", por: "teste" }] }), ls = (r.patch && r.patch.pf ? r.patch.pf : sd.pf).lancamentos;
  t("A3d. confirmar de novo o mesmo Pix (pfReduz pix_dir) não cria segundo lançamento", ls.filter((l) => l.origemPix === "PIS1#0").length === 1, ls.length); }
// A4) lançamento criado depois substitui a referência provisória
let e4 = est(e1.dp, e1.lancFin, [lanc(900, "PIS1#0", 500)]);
x = parte(e4, "PIS1#0");
t("A4a. o lançamento criado depois assume o lugar da referência provisória (mesmo id pedido#divisão)", x.situacao.codigo === "direcionado" && x.vinculos.lancamentos.join() === "900" && tem(e4, "vinculo_ausente").length === 0, x.situacao);
t("A4b. a reserva continua 500,00 uma vez (não soma provisória + lançamento)", x.situacao.reservaCent === 50000 && x.situacao.abateCent === 0, x.situacao);
{ const etD = etapasDirecionar({ dp: e4.dp, lancFin: e4.lancFin, destinos: cp.destinos });
  t("A4c. regra compartilhada: antes reservaSemVinculo = 500,00; depois 0 e a linha do ciclo mostra 500,00 em Direcionado", reservaSemVinculo(e1, "d_f") === 500 && reservaSemVinculo(e4, "d_f") === 0 && etapasDoCiclo(e4.pf, cd(e4.pf.lancamentos), e4.dp, etD).vDir === 500, [reservaSemVinculo(e1, "d_f"), reservaSemVinculo(e4, "d_f")]); }
// A5) pedido fica em Conferência enquanto houver parte obrigatória pendente
let e5 = est([ped("PIS5", "direcionado", [dv("d_f", 300, { janela: JAN }), dv("d_f", 200, { janela: JAN })])], [lf("LFS5", [pt(300, { ok: true, comprovante: comp("b1") }), pt(200, { comprovante: comp("b2") })])], [lanc(910, "PIS5#0", 300, { conferido: true }), lanc(911, "PIS5#1", 200)]);
let ps = auditarFinanceiro(e5).partes.filter((p) => p.pedidoId === "PIS5");
t("A5a. duas partes: uma Confirmada, outra em Conferência", ps.length === 2 && ps[0].situacao.etapa === 3 && ps[1].situacao.etapa === 2, ps.map((p) => p.situacao.codigo));
t("A5b. o PEDIDO fica em Conferência enquanto houver parte pendente", situacaoDoPedido(ps) === 2);
e5.lancFin[0].linhas[0].partes[1].ok = true; e5.pf.lancamentos[1].conferido = true;
t("A5c. todas as partes confirmadas: o pedido vira Confirmado", situacaoDoPedido(auditarFinanceiro(e5).partes.filter((p) => p.pedidoId === "PIS5")) === 3);
// A6) cancelar libera reserva sem desfazer pagamento ocorrido
let e6 = est([ped("PIS6", "cancelado", [dv("d_f", 400, { janela: JAN })]), ped("PIS7", "cancelado", [dv("d_f", 150, { janela: JAN })])], [], [lanc(920, "PIS6#0", 400, { conferido: true })]);
t("A6a. cancelado sem pagamento: reserva liberada (0) e nada abate", parte(e6, "PIS7#0").situacao.codigo === "cancelado" && parte(e6, "PIS7#0").situacao.reservaCent === 0 && parte(e6, "PIS7#0").situacao.abateCent === 0);
t("A6b. cancelado com pagamento já conferido: a reserva sai, o pagamento ocorrido NÃO se desfaz (abate 400,00) e sai sinalizado", parte(e6, "PIS6#0").situacao.reservaCent === 0 && parte(e6, "PIS6#0").situacao.abateCent === 40000 && tem(e6, "credito_orfao", "pedido_cancelado_com_pagamento").length === 1, parte(e6, "PIS6#0").situacao);
t("A6c. cancelado não reserva na regra compartilhada (reservaSemVinculo = 0)", reservaSemVinculo(e6, "d_f") === 0);
// A7) reabertura prevalece
let e7 = est([ped("PIS8", "direcionado", [dv("d_f", 250, { janela: JAN })])], [lf("LFS8", [pt(250, { comprovante: comp("c1") })])], [lanc(930, "PIS8#0", 250, { conferido: true, retirado: true, retiradoMotivo: "reabertura" })]);
x = parte(e7, "PIS8#0");
t("A7. reabertura prevalece sobre a marca antiga de conferido: não abate, volta a reservar, etapa no máximo Conferência", x.situacao.codigo === "reaberto" && x.situacao.abateCent === 0 && x.situacao.reservaCent === 25000 && x.situacao.etapa <= 2, x.situacao);
// A8) divergência material vai a revisão
let e8 = est([ped("PIS9", "direcionado", [dv("d_f", 852.2, { janela: JAN })])], [lf("LFS9", [pt(852.2, { ok: true, comprovante: comp("d1") })])], [lanc(940, "PIS9#0", 854.2, { conferido: true })]);
x = parte(e8, "PIS9#0");
t("A8a. valor do lançamento ≠ valor da divisão: REVISÃO (Conferência), não abate, mesmo com as duas marcas de confirmado", x.situacao.codigo === "revisao" && x.situacao.etapa === 2 && x.situacao.abateCent === 0 && tem(e8, "divergencia_valor", "lançamento")[0].valorCent === 200, x.situacao);
let e8b = est(e8.dp, [lf("LFS9", [pt(854.2, { ok: true, comprovante: comp("d1") })])], e8.pf.lancamentos);
t("A8b. nunca por maioria: lançamento e parte do acerto com 854,20 contra a divisão com 852,20 continua revisão", parte(e8b, "PIS9#0").situacao.codigo === "revisao" && tem(e8b, "divergencia_valor").length === 2, parte(e8b, "PIS9#0").situacao);
let e8c = est([ped("PIS10", "direcionado", [dv("d_f", 700, { janela: JAN })])], [lf("LFS10", [pt(700, { ok: true })])], [lanc(941, "PIS10#0", 700, { conferido: true, fornId: 2, chave: "2|2026-12-20" })]);
t("A8c. nunca por valor igual: mesmo valor com favorecido diferente (cadastro 2 × destino do cadastro 1) vai a revisão", parte(e8c, "PIS10#0").situacao.codigo === "revisao" && tem(e8c, "divergencia_favorecido", "lançamento").length === 1 && tem(e8c, "divergencia_data", "obrigacao").length === 1);
let e8d = est([ped("PIS11", "direcionado", [dv("d_f", 600, { janela: JAN })])], [lf("LFS11", [pt(600, { ok: true, comprovante: comp("d2"), confLeitura: { valor: 610, txid: "E2ESINTETICO0001" } })])], [lanc(942, "PIS11#0", 600, { conferido: true })]);
t("A8d. valor lido no comprovante ≠ valor da parte: revisão", parte(e8d, "PIS11#0").situacao.codigo === "revisao" && tem(e8d, "divergencia_valor", "comprovante").length === 1);
// A9) um Pix repartido conta uma operação
let e9 = est([ped("PIS20", "direcionado", [dv("d_f", 651.95, { janela: JAN })], { uni: { gid: "g-sint-1" } }), ped("PIS21", "direcionado", [dv("d_c", 4)], { uni: { gid: "g-sint-1" } }),
  ped("PIS22", "direcionado", [dv("d_f", 100, { janela: JAN })]), ped("PIS23", "direcionado", [dv("d_f", 100, { janela: JAN })])], [], [lanc(950, "PIS20#0", 651.95), lanc(951, "PIS22#0", 100), lanc(952, "PIS23#0", 100)]);
let ops = operacoesDoEstado(partesDoEstado(e9));
t("A9a. um Pix repartido (651,95 + 4,00 = 655,95) conta UMA operação, provada pela junção gravada (uni.gid)", ops.filter((o) => o.partes.length === 2).length === 1 && ops.find((o) => o.partes.length === 2).valorCent === 65595 && ops.find((o) => o.partes.length === 2).prova === "comprovada", ops);
t("A9b. dois pagamentos legítimos de mesmo valor e mesmo destino continuam DUAS operações e não viram achado", ops.filter((o) => o.partes.length === 1).length === 2 && tem(e9, "pagamento_repetido").length === 0);
let e9c = est([ped("PIS24", "direcionado", [dv("d_f", 300, { janela: JAN })]), ped("PIS25", "direcionado", [dv("d_f", 300, { janela: JAN })])],
  [lf("LFS24", [pt(300, { ok: true, comprovante: comp("e1"), confLeitura: { valor: 300, txid: "E2ESINTETICO0002" } })]), lf("LFS25", [pt(300, { ok: true, comprovante: comp("e1"), confLeitura: { valor: 300, txid: "E2ESINTETICO0002" } })])], [lanc(953, "PIS24#0", 300, { conferido: true }), lanc(954, "PIS25#0", 300, { conferido: true })]);
t("A9c. o MESMO identificador do Pix (E2E) usado em dois acertos que somam mais que o valor lido = pagamento_repetido comprovado (excesso 300,00)", tem(e9c, "pagamento_repetido", "mesmo_e2e").length === 1 && tem(e9c, "pagamento_repetido", "mesmo_e2e")[0].valorCent === 30000 && tem(e9c, "pagamento_repetido", "mesmo_e2e")[0].risco === "comprovado", tem(e9c, "pagamento_repetido"));
let e9d = est(e9c.dp, [lf("LFS24", [pt(300, { ok: true, comprovante: comp("e1") })]), lf("LFS25", [pt(300, { ok: true, comprovante: comp("e1") })])], e9c.pf.lancamentos);
t("A9d. só o mesmo ARQUIVO (sem E2E) em acertos diferentes é indício: risco potencial, nunca prova", tem(e9d, "pagamento_repetido", "mesmo_arquivo").length === 1 && tem(e9d, "pagamento_repetido", "mesmo_arquivo")[0].risco === "potencial");
// A10) outros vínculos e escopo
let e10 = est([ped("PIS30", "direcionado", [dv("d_c", 800)]), ped("PIS31", "direcionado", [dv("d_fam", 120)]), ped("PIS32", "direcionado", [dv("d_fam", 90)]), ped("PIS33", "fila", [dv("d_f", 60)])], [],
  [lanc(960, "PISX#0", 75, { conferido: true }), lanc(961, "PIS30#3", 10)], { pix: [{ id: "px1", origemDirecionar: "PIS31#0", valor: 120, auditoria: "CONFIRMADO", data: "2026-12-10" }, { id: "px2", origemDirecionar: "PIS32#0", valor: 95, auditoria: "PENDENTE", data: "2026-12-10" }], repasses: [], dividas: [] });
t("A10a. conta da própria empresa fica FORA do escopo (não reserva nem abate fornecedor) e isso sai dito", parte(e10, "PIS30#0").situacao.codigo === "fora_do_escopo" && parte(e10, "PIS30#0").situacao.motivo === "propria" && parte(e10, "PIS30#0").situacao.reservaCent === 0);
t("A10b. família: confirmado pelo livro dela (ff.pix CONFIRMADO); valor diferente vai a revisão", parte(e10, "PIS31#0").situacao.codigo === "confirmado" && parte(e10, "PIS32#0").situacao.codigo === "revisao");
t("A10c. crédito órfão: lançamento vivo de pedido que não existe e de divisão que não existe", tem(e10, "credito_orfao", "pedido_inexistente").length === 1 && tem(e10, "credito_orfao", "divisao_inexistente").length === 1, tem(e10, "credito_orfao"));
t("A10d. pedido na fila não reserva nem abate", parte(e10, "PIS33#0").situacao.codigo === "fila" && parte(e10, "PIS33#0").situacao.reservaCent === 0);
let e10e = est([ped("PIS34", "direcionado", [dv("d_f", 333, { janela: JAN })])], [], [lanc(962, undefined, 333, { origemPix: "", conferido: true })]); delete e10e.pf.lancamentos[0].origemPix;
x = parte(e10e, "PIS34#0");
t("A10e. lançamento MANUAL de mesmo cadastro, valor, data e pagador é só CANDIDATO (risco potencial): nunca vira vínculo sozinho", x.situacao.codigo === "vinculo_manual" && tem(e10e, "vinculo_ausente", "manual_candidato")[0].risco === "potencial" && tem(e10e, "vinculo_ausente", "manual_candidato")[0].ids.candidato === 962, x.situacao);
let e10f = est([ped("PIS35", "direcionado", [], { pid: "pg1", semDirecionamento: true })], [{ id: "LFS35", linhas: [{ tipo: "pagamento", forma: "pix", pid: "pg1", valor: 480, partes: [pt(480, { ok: true, descricao: "Fornecedor Sintetico Alfa" })] }] }], []);
x = parte(e10f, "PIS35#p0.0");
t("A10f. pedido SEM divisão: a parte do acerto entra no razão (id pedido#p<linha.parte>) e o destino sai do cadastro de nome exato", !!x && x.semDivisao === true && x.livro === "pf" && x.fornId === 1 && x.situacao.codigo === "sem_vinculo", x && x.situacao);
// A11) módulo não carregado, pureza, comparação de fotografias
let r0 = auditarFinanceiro({ cp, dp: e1.dp });
t("A11a. módulo ausente NUNCA vira zero em silêncio: a auditoria diz o que não carregou", r0.naoCarregado.join() === "pf,lancFin,ff", r0.naoCarregado);
{ const antes = JSON.stringify(e5), a = auditarFinanceiro(e5), b = auditarFinanceiro(e5);
  t("A11b. só leitura e determinística: o estado não muda e duas execuções dão o mesmo resultado", JSON.stringify(e5) === antes && JSON.stringify(a.porTipo) === JSON.stringify(b.porTipo) && a.totalExpostoCent === b.totalExpostoCent); }
{ const c = compararAuditorias(auditarFinanceiro(e1), auditarFinanceiro(e4)), c2 = compararAuditorias(auditarFinanceiro(e1), auditarFinanceiro(e1));
  t("A11c. comparação de duas fotografias por chave estável: 1 resolvido, 0 novo; a mesma fotografia não gera novo nem resolvido", c.resolvidos.some((a) => a.tipo === "vinculo_ausente") && !c.novos.some((a) => a.tipo === "vinculo_ausente") && c2.novos.length === 0 && c2.resolvidos.length === 0, [c.resolvidos.length, c.novos.length]); }
{ const a = auditarFinanceiro(e8b);
  t("A11d. total exposto sem dupla contagem: a mesma divisão com dois achados entra uma vez", a.unidades === 1 && a.totalExpostoCent <= 85420, [a.unidades, a.totalExpostoCent]); }

console.log("\nPARTE B · regras compartilhadas: comportamento desejado (os marcados FALHA HOJE reproduzem os erros achados)");
// B1 (a) pedido direcionado sem lançamento não aparece em nenhuma etapa do Resumo (linhasPixCiclo só parte de pf.lancamentos)
{ const etD = etapasDirecionar({ dp: e1.dp, lancFin: e1.lancFin, destinos: cp.destinos }), v = etapasDoCiclo(e1.pf, cd([]), e1.dp, etD, true);
  t("B1a. Resumo: divisão direcionada a esta obrigação (janela) e ainda sem lançamento aparece em Direcionado (500,00)", v.vDir === 500 && v.vOk === 0, v);
  const etD2 = etapasDirecionar({ dp: e2.dp, lancFin: e2.lancFin, destinos: cp.destinos }), v2 = etapasDoCiclo(e2.pf, cd([]), e2.dp, etD2, true);
  t("B1b. Resumo: a mesma divisão com comprovante aparece em Conferência (500,00), nunca em Confirmado", v2.vConf === 500 && v2.vOk === 0, v2);
  const v3 = etapasDoCiclo(e4.pf, cd(e4.pf.lancamentos), e4.dp, etapasDirecionar({ dp: e4.dp, lancFin: e4.lancFin, destinos: cp.destinos }), true);
  t("B1c. com o lançamento criado a divisão conta UMA vez (500,00, não 1.000,00)", v3.vDir + v3.vConf + v3.vOk === 500, v3);
  const v4 = etapasDoCiclo(e1.pf, cd([]), e1.dp, etD);
  t("B1d. a conta da POSIÇÃO (4 argumentos, usada pela trava) não muda: a reserva sem lançamento segue só em reservaSemVinculo (sem dobrar)", v4.vDir === 0 && reservaSemVinculo(e1, "d_f") === 500, v4); }
// B2 (e) o Direcionar corrige o valor e o lançamento antigo fica com o valor velho
{ const sd = { pf: pfBase([lanc(900, "PIS1#0", 500)]) }, r = pfReduz(sd, { op: "pix_dir", itens: [{ origemPix: "PIS1#0", fornId: 1, valor: 600, data: "2026-12-10", revendedora: "Revendedora Sintetica", por: "teste" }] }), l = (r.patch && r.patch.pf ? r.patch.pf : sd.pf).lancamentos.find((z) => z.id === 900);
  DECISAO("B2a. valor corrigido no Direcionar (500,00 → 600,00): o lançamento ainda NÃO conferido acompanha, com histórico", l.valor === 600 && (l.hist || []).length === 1, { valor: l.valor, hist: (l.hist || []).length });
  const sd2 = { pf: pfBase([lanc(900, "PIS1#0", 500, { conferido: true })]) }, r2 = pfReduz(sd2, { op: "pix_dir", itens: [{ origemPix: "PIS1#0", fornId: 1, valor: 600, data: "2026-12-10", revendedora: "Revendedora Sintetica", por: "teste" }] }), l2 = (r2.patch && r2.patch.pf ? r2.patch.pf : sd2.pf).lancamentos.find((z) => z.id === 900);
  t("B2b. lançamento já CONFERIDO pelo Financeiro nunca muda de valor sozinho", l2.valor === 500);
  DECISAO("B2c. ...mas a diferença fica gravada para revisão (divergeDirecionar), em vez de sumir em silêncio", !!(l2.divergeDirecionar && l2.divergeDirecionar.valor === 600), l2.divergeDirecionar || null); }
// B3 (d) módulo não carregado vira zero / "sem posição" em silêncio
{ const r = disponivelDoDestino({ cp, dp: e1.dp, lancFin: e1.lancFin }, "d_f");
  t("B3a. sem Negociações (pf) carregado a posição diz NÃO CARREGADO, em vez de 'sem posição' (que desliga o limite)", Array.isArray(r.naoCarregado) && r.naoCarregado.indexOf("pf") >= 0 && r.semPosicao !== true, r);
  const r2 = disponivelDoDestino({ pf: pfBase([]), cp, lancFin: [] }, "d_f");
  t("B3b. sem os pedidos do Direcionar (dp) carregados a posição diz NÃO CARREGADO, em vez de reserva zero", Array.isArray(r2.naoCarregado) && r2.naoCarregado.indexOf("dp") >= 0, r2); }
// B4 valor da parte do acerto ≠ valor da divisão: a etapa cai para Direcionado mesmo com comprovante (padrão do acerto com parte de 858,10 e divisão de 888,10)
{ const dp = [ped("PIS40", "direcionado", [dv("d_f", 888.1, { janela: JAN })])], etD = etapasDirecionar({ dp, lancFin: [lf("LFS40", [pt(858.1, { comprovante: comp("f1") })])], destinos: cp.destinos });
  t("B4a. única divisão × única parte com valores diferentes e comprovante anexado: Conferência (sinalizada), não Direcionado", etD["PIS40#0"].et === 2, etD["PIS40#0"]);
  const etD2 = etapasDirecionar({ dp, lancFin: [lf("LFS40", [pt(858.1, { ok: true, comprovante: comp("f1") })])], destinos: cp.destinos });
  t("B4b. ...e a divergência de valor nunca confirma sozinha (etapa < Confirmado)", etD2["PIS40#0"].et < 3, etD2["PIS40#0"]); }
// B5 DECISÃO: conferência explícita do Financeiro com valor divergente do Direcionar
{ const etD = { "PIS9#0": { et: 2, mao: false, valor: 852.2, conta: "" } };
  DECISAO("B5. lançamento conferido com valor ≠ divisão do Direcionar fica em Conferência/revisão no Resumo (hoje: Confirmado sinalizado, regra 8c de 20/12)", etapaLanc(lanc(940, "PIS9#0", 854.2, { conferido: true }), etD) === 2, etapaLanc(lanc(940, "PIS9#0", 854.2, { conferido: true }), etD)); }
// B6 DECISÃO: acerto inteiro conferido com parte explicitamente pendente (sem caso real no corte: os 1.004 acertos conferidos têm todas as partes ok)
{ const dp = [ped("PIS50", "direcionado", [dv("d_f", 300, { janela: JAN }), dv("d_f", 200, { janela: JAN })])], etD = etapasDirecionar({ dp, lancFin: [lf("LFS50", [pt(300, { ok: true }), pt(200, { ok: false })], { conferido: true })], destinos: cp.destinos });
  t("B6. a etapa do acerto inteiro não esconde a parte pendente (parte ok:false continua abaixo de Confirmado)", etD["PIS50#0"].et === 3 && etD["PIS50#1"].et < 3, [etD["PIS50#0"].et, etD["PIS50#1"].et]); }
// B8 Pix repartido pelas janelas do ciclo (origem "pedido#n" e "pedido#n~2"): as fatias valem a MESMA divisão; o valor da divisão inteira nunca é comparado com o de uma fatia
{ const dp8 = [ped("PIS70", "direcionado", [dv("d_f", 420, { janela: JAN })])], etD = etapasDirecionar({ dp: dp8, lancFin: [lf("LFS70", [pt(420, { ok: true, comprovante: comp("b8") })], { conferido: true })], destinos: cp.destinos });
  const f1 = lanc(910, "PIS70#0", 120, { ciclo: "2026-12" }), f2 = lanc(911, "PIS70#0~2", 300, { ciclo: "2026-12" });
  t("B8a. Pix de 420,00 confirmado e repartido em 120,00 + 300,00: as duas fatias ficam Confirmadas e sem aviso de valor", etD["PIS70#0"].et === 3 && etapaLanc(f1, etD) === 3 && etapaLanc(f2, etD) === 3 && avisosLanc(f1, etD).length === 0 && avisosLanc(f2, etD).length === 0, [etapaLanc(f1, etD), etapaLanc(f2, etD), avisosLanc(f1, etD), avisosLanc(f2, etD)]);
  t("B8b. lançamento comum (sem fatia) com valor diferente do Direcionar continua em Conferência, sinalizado", etapaLanc(lanc(912, "PIS70#0", 400), etD) === 2 && avisosLanc(lanc(912, "PIS70#0", 400), etD).length === 1); }
// B9 pedido SEM LINHA no lançamento do acerto: não herda o Confirmado do acerto nem a parte de outro pedido (mesma regra da tela do Direcionar)
{ const linha = (pid, valor) => ({ tipo: "pagamento", forma: "pix", pid, valor, partes: [pt(valor, { ok: true, comprovante: comp("b9" + pid) })] });
  const lfA = { id: "LFA9", pedidoRep: "K9", conferido: true, linhas: [linha("000111", 8)] };
  const dono = ped("PIA9", "direcionado", [dv("d_f", 8, { janela: JAN })], { origem: "rep", pid: "000111", kitId: "K9" }), solto = ped("PIB9", "direcionado", [dv("d_f", 8, { janela: JAN })], { origem: "rep", pid: "000222", kitId: "K9" });
  const e9 = etapasDirecionar({ dp: [solto, dono], lancFin: [lfA], destinos: cp.destinos });
  t("B9a. pedido da representante sem linha no acerto conferido fica Direcionado, mesmo com parte de outro pedido de valor igual", e9["PIB9#0"].et === 1, e9["PIB9#0"]);
  t("B9b. o pedido dono da linha continua Confirmado e a parte dele não é usada pelo pedido solto", e9["PIA9#0"].et === 3, e9["PIA9#0"]);
  const lfI = { id: "LFI9", conferido: true, linhas: [{ tipo: "pagamento", forma: "pix", valor: 6, partes: [pt(6, { ok: true, comprovante: comp("b9i") })] }] };
  const int0 = ped("PII9", "direcionado", [dv("d_f", 6, { janela: JAN })], { internoId: "I9", linhas: [0] }), intFora = ped("PIJ9", "direcionado", [dv("d_f", 4, { janela: JAN })], { internoId: "I9", linhas: [3] });
  const eI = etapasDirecionar({ dp: [Object.assign({}, int0, { id: "LFI9".replace("LF", "PI") }), intFora], lancFin: [lfI, Object.assign({}, lfI, { id: "LFJ9" })], destinos: cp.destinos });
  t("B9c. atendimento interno: pedido cuja posição não existe mais no lançamento fica Direcionado; o que tem a posição continua Confirmado", eI["PIJ9#0"].et === 1 && eI["PII9#0"].et === 3, [eI["PIJ9#0"], eI["PII9#0"]]);
  t("B9d. etapa movida à mão para Conferência continua valendo no pedido sem linha", etapasDirecionar({ dp: [Object.assign({}, solto, { etapaManual: { et: 2 } })], lancFin: [lfA], destinos: cp.destinos })["PIB9#0"].et === 2);
  t("B9e. pedido cancelado e pedido sem código não entram na regra (nada muda)", pedidoSemLinha(Object.assign({}, solto, { status: "cancelado" }), lfA) === false && pedidoSemLinha(ped("PIZ9", "direcionado", []), lfA) === false); }
// B7 o que já funciona e não pode quebrar com os patches
{ const etD = etapasDirecionar({ dp: e3.dp, lancFin: e3.lancFin, destinos: cp.destinos });
  t("B7a. parte confirmada no Direcionar com valor igual: Resumo mostra Confirmado mesmo sem a marca do lançamento", etapaLanc(lanc(900, "PIS1#0", 500), etD) === 3);
  t("B7b. a mesma parte com valor diferente no lançamento: Conferência sinalizada (nunca a etapa mais avançada)", etapaLanc(lanc(900, "PIS1#0", 520), etD) === 2);
  // B7c (regra de 20/12/2026): dinheiro confirmado SEM lançamento em Negociações nunca some da conta; só o histórico anterior à regra fica fora (achado de auditoria, não bloqueio)
  const antigo = e3.dp.map((p) => Object.assign({}, p, { confirmadoEm: Date.parse("2026-12-10T12:00:00") })), novo = e3.dp.map((p) => Object.assign({}, p, { confirmadoEm: Date.parse("2026-12-21T12:00:00") }));
  t("B7c. Confirmado no Direcionar antes de 20/12/2026 e sem lançamento: não reserva (histórico fica para a auditoria)", reservaSemVinculo(est(antigo, e3.lancFin, []), "d_f") === 0, reservaSemVinculo(est(antigo, e3.lancFin, []), "d_f"));
  t("B7d. Confirmado de 20/12/2026 em diante e sem lançamento: continua reservando (o dinheiro saiu e Negociações ainda não sabe)", reservaSemVinculo(est(novo, e3.lancFin, []), "d_f") === 500, reservaSemVinculo(est(novo, e3.lancFin, []), "d_f"));
  t("B7e. o mesmo, já lançado à mão (mesmo cadastro, mesmo valor, até 5 dias): não conta duas vezes", reservaSemVinculo(est(novo, e3.lancFin, [lanc(901, "", 500, { data: "2026-12-21" })]), "d_f") === 0);
  t("B7f. com o lançamento de mesma origem: não é reserva sem vínculo", reservaSemVinculo(est(novo, e3.lancFin, [lanc(900, "PIS1#0", 500)]), "d_f") === 0); }

const inesperadas = falha;
console.log("\n" + ok + " ok · " + inesperadas + " com falha inesperada · " + esperadas + " FALHA HOJE (erros reproduzidos, passam depois dos patches propostos)" + (jaPassa ? " · " + jaPassa + " marcado(s) que já passam" : "") + " · " + decisoes + " decisão(ões) pendente(s) da direção");
process.exit(inesperadas || (!MODO_HOJE && esperadas) ? 1 : 0);
