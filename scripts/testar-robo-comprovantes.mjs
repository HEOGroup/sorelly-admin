// Teste isolado do robô de comprovantes (regras puras). Sem banco, sem IA, sem rede. Uso:
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-robo-comprovantes.mjs
const D = await import("@/apps/montagem/domain/robo-comprovantes");
let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) ok++; else { falha++; console.log("FALHOU:", nome, extra !== undefined ? JSON.stringify(extra) : ""); } };
const SP = (dia, h, m) => Date.parse(dia + "T" + String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":00-03:00");

// ---- configuração
const c0 = D.cfgDe(null);
t("cfg padrão (nuvem): ligado, lê IA, NÃO corrige valor, NÃO grava no oficial", c0.ligado === true && c0.lerIA === true && c0.corrigirValor === false && c0.gravarOficial === false);
t("cfg: Marcus pode desligar", D.cfgDe({ ligado: false }).ligado === false && D.cfgDe({ lerIA: false }).lerIA === false);
t("cfg padrão: dois horários", c0.horarios.length === 2 && c0.horarios[0] === "12:00" && c0.horarios[1] === "17:00");
t("cfg horário inválido cai no padrão", D.cfgDe({ horarios: ["25:00", "abc"] }).horarios.join() === "12:00,17:00");
t("cfg horários configuráveis", D.cfgDe({ horarios: ["07:30", "13:00", "07:30"] }).horarios.join() === "07:30,13:00");
t("cfg valor estranho não liga", D.cfgDe({ ligado: "sim" }).ligado === false && D.cfgDe({ ligado: true }).ligado === true);
t("cfg correção de valor só liga com true explícito", D.cfgDe({}).corrigirValor === false && D.cfgDe({ corrigirValor: "sim" }).corrigirValor === false && D.cfgDe({ corrigirValor: true }).corrigirValor === true);
t("cfg limite de leituras tem teto", D.cfgDe({ limiteLeituras: 9999 }).limiteLeituras === 200);

// ---- horários: duas revisões por dia (12h e 17h de Brasília), sem repetir
const cfg = D.cfgDe({ ligado: true });
const dia = "2026-12-19";
t("antes das 12:00 sem execução anterior: pega o horário de ontem", D.devido(cfg, 0, SP(dia, 8, 0)) === true);
t("antes das 12:00 com execução de ontem 17:05: não roda", D.devido(cfg, SP("2026-12-18", 17, 5), SP(dia, 8, 0)) === false);
t("às 12:00 sem execução depois das 12:00: roda", D.devido(cfg, SP("2026-12-18", 17, 5), SP(dia, 12, 0)) === true);
t("às 12:10 depois de rodar às 12:00: não repete", D.devido(cfg, SP(dia, 12, 0), SP(dia, 12, 10)) === false);
t("às 16:59 ainda não é a segunda", D.devido(cfg, SP(dia, 12, 5), SP(dia, 16, 59)) === false);
t("às 17:00 roda a segunda", D.devido(cfg, SP(dia, 12, 5), SP(dia, 17, 0)) === true);
t("às 21:00 depois da segunda: não repete", D.devido(cfg, SP(dia, 17, 2), SP(dia, 21, 0)) === false);
t("próximo depois das 12:05 é 17:00", D.proximoHorario(cfg, SP(dia, 12, 5)) === SP(dia, 17, 0));
t("próximo depois das 17:30 é 12:00 de amanhã", D.proximoHorario(cfg, SP(dia, 17, 30)) === SP("2026-12-20", 12, 0));
// o agendador da Vercel usa UTC: 12h de Brasília = 15:00 UTC e 17h = 20:00 UTC
t("cron 15:00 UTC é 12:00 de Brasília", Date.parse(dia + "T15:00:00Z") === SP(dia, 12, 0) && Date.parse(dia + "T20:00:00Z") === SP(dia, 17, 0));

// ---- nome do arquivo
t("arquivo com extensão", D.arqDoComprovante({ url: "/api/arquivo/ar_abc123.jpg" }) === "ar_abc123.jpg");
t("arquivo sem url", D.arqDoComprovante({ nome: "x" }) === "");

// ---- conta pelo comprovante
const ROT = { PIX: "CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34", PXS: "CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46" };
const leit = (nome, doc, banco, valor, extra) => Object.assign({ legivel: true, valor, modalidade: "pix", beneficiario: { nome, doc, banco }, situacao: "aprovado", txid: "T" + Math.random() }, extra || {});
const L34 = leit("SORELLY ATACADISTA LTDA", "34.753.252/0001-00", "SICREDI", 100);
const L46 = leit("MAYZ COMERCIO DE MODA", "46.873.285/0001-00", "SICREDI", 100);
const LEXT = leit("FULANO DE TAL", "123.456.789-01", "NUBANK", 100);
const parte = (arq, extra) => Object.assign({ valor: 100, comprovante: { url: "/api/arquivo/" + arq, nome: arq }, descricao: "" }, extra || {});
const lf = (id, partes, extra) => Object.assign({ id, nome: "Rep " + id, linhas: [{ tipo: "pagamento", forma: "pix", valor: 100, partes }] }, extra || {});
const lfs = { lf_A: lf("A", [parte("ar_a.jpg")]), lf_B: lf("B", [parte("ar_b.jpg", { descricao: "Itaú Marco PJ" })]), lf_C: lf("C", [parte("ar_c.jpg")]), lf_D: lf("D", [parte("ar_d.jpg")]),
  lf_E: lf("E", [parte("ar_e.jpg")], { conferido: true }), lf_F: lf("F", [parte("ar_f.jpg", { ok: true })]), lf_G: lf("G", [parte("ar_g.jpg")]), lf_H: lf("H", [parte("ar_g.jpg")]),
  lf_I: lf("I", [parte("ar_i.jpg")]) };
const cp = (L) => ({ leitura: Object.assign({}, L, { txid: "T" + Math.random() }) });
const leituras = { "ar_a.jpg": cp(L34), "ar_b.jpg": cp(L34), "ar_c.jpg": cp(LEXT), "ar_d.jpg": cp(L46), "ar_e.jpg": cp(L34), "ar_f.jpg": cp(L34), "ar_g.jpg": cp(L34) };
const p = D.planejarContas({ lfs, leituras, rotulos: ROT, agora: 1 });
const de = (id) => p.acoes.filter((a) => a.lfId === id);
t("A: sem conta + CNPJ 34 Sicredi → preenche Sicredi Sorelly 34", de("A").length === 1 && de("A")[0].tipo === "conta" && de("A")[0].rotulo === ROT.PIX, de("A"));
t("B: conta escolhida por pessoa nunca é trocada (só avisa)", de("B").every((a) => a.tipo === "aviso") && de("B").length === 1, de("B"));
t("C: beneficiário pessoa física → não preenche", de("C").length === 0);
t("D: CNPJ 46 → preenche Shopping 46", de("D").length === 1 && de("D")[0].rotulo === ROT.PXS, de("D"));
t("E: lançamento conferido → pula", de("E").length === 0);
t("F: parte confirmada → pula", de("F").length === 0);
t("G/H: comprovante repetido em dois lançamentos → pula (compartilhado)", de("G").length === 0 && de("H").length === 0 && p.pendentes.compartilhado === 2, p.pendentes);
t("I: sem leitura → pendente, não inventa", de("I").length === 0 && p.pendentes.semLeitura === 1, p.pendentes);

// ---- aplicar
const r = D.aplicarAcoes(lfs.lf_A, de("A"), { agora: 123, por: D.NOME_ROBO });
const pa = r.lf.linhas[0].partes[0];
t("aplica a conta oficial e marca IA", pa.descricao === ROT.PIX && pa.iaConta && pa.iaConta.por === D.NOME_ROBO && pa.iaConta.n === "PIX" && r.feitas.length === 1, pa);
t("não altera o original", lfs.lf_A.linhas[0].partes[0].descricao === "");
const manual = JSON.parse(JSON.stringify(lfs.lf_A)); manual.linhas[0].partes[0].descricao = "Safra 34 (escolhida por pessoa)";
{ const rp = D.aplicarAcoes(lfs.lf_A, de("A"), { agora: 9, por: "Robô de comprovantes (Pessoa Teste)" }), m = rp.lf.linhas[0].partes[0].iaConta;   // 21/12/2026: autoria
  t("conta preenchida pelo robô: autor é sempre o robô, com origem IA e motivo; quem acionou fica à parte", m.por === D.NOME_ROBO && m.origem === "ia" && m.acionadoPor === "Robô de comprovantes (Pessoa Teste)" && /identificada pelo comprovante/.test(m.motivo) && m.em === 9, m);
  const rq = D.aplicarAcoes(lfs.lf_A, de("A"), { agora: 9, por: "Pessoa Teste" }).lf.linhas[0].partes[0].iaConta; t("nome de pessoa passado como autor nunca vira o autor da conta", rq.por === D.NOME_ROBO && rq.acionadoPor === "Pessoa Teste", rq);
  t("execução agendada: sem acionadoPor", pa.iaConta.acionadoPor === undefined && pa.iaConta.origem === "ia", pa.iaConta); }
const r2 = D.aplicarAcoes(manual, de("A"), { agora: 123, por: D.NOME_ROBO });
t("pessoa escolheu a conta no meio: robô não sobrescreve", r2.lf.linhas[0].partes[0].descricao === "Safra 34 (escolhida por pessoa)" && r2.puladas.length === 1 && r2.feitas.length === 0, r2);
const r3 = D.aplicarAcoes(lfs.lf_B, de("B"), { agora: 5, por: D.NOME_ROBO });
t("divergência: preserva a conta original e grava aviso", r3.lf.linhas[0].partes[0].descricao === "Itaú Marco PJ" && r3.lf.linhas[0].partes[0].iaAviso && r3.lf.linhas[0].partes[0].iaAviso.texto.length > 5, r3.lf.linhas[0].partes[0]);
const p2 = D.planejarContas({ lfs: { lf_B: r3.lf }, leituras, rotulos: ROT, agora: 6 });
t("aviso igual não é gravado de novo", p2.acoes.length === 0, p2.acoes);
const p3 = D.planejarContas({ lfs: { lf_A: r.lf }, leituras, rotulos: ROT, agora: 7 });
t("conta já preenchida pelo robô não é refeita", p3.acoes.length === 0, p3.acoes);
const p4 = D.planejarContas({ lfs: { lf_A: lfs.lf_A }, leituras, rotulos: {}, agora: 8 });
t("sem rótulo oficial cadastrado: não preenche", p4.acoes.length === 0 && p4.pendentes.semRotulo === 1, p4.pendentes);

// ---- rótulos oficiais vêm do que a tela já grava
const rot = D.rotulosOficiais([lf("X", [parte("a", { descricao: ROT.PIX }), parte("b", { descricao: ROT.PIX }), parte("c", { descricao: "CNPJ 34 · Sorelly · Sicredi" })]), lf("Y", [parte("d", { descricao: ROT.PXS })]), lf("Z", [parte("e", { descricao: ROT.PIX, iaConta: { n: "PIX" } })])]);
t("rótulos: o mais usado por numerário", rot.PIX === ROT.PIX && rot.PXS === ROT.PXS, rot);

// ---- classificação dos pendentes (contas, valores, parcelas, duplicidades, divergências)
const lc = (id, forma, partes, extra) => Object.assign({ id, nome: "Rep " + id, linhas: [{ tipo: "pagamento", forma, valor: 100, partes }] }, extra || {});
const lfs2 = {
  lf_1: lc("1", "pix", [parte("ar_1.jpg", { descricao: ROT.PIX })]),                      // compatível
  lf_2: lc("2", "pix", [parte("ar_2.jpg", { descricao: ROT.PIX, valor: 90 })]),           // valor diferente
  lf_3: lc("3", "pix", [parte("ar_3.jpg", { descricao: "" })]),                           // conta sugerida
  lf_4: lc("4", "pix", [parte("ar_4.jpg", { descricao: ROT.PIX })]),                      // mesma transação do 1: duplicidade
  lf_5: lc("5", "pix", [parte("ar_5.jpg", { descricao: ROT.PIX })]),                      // sem leitura
  lf_6: lc("6", "pix", [parte("ar_6.jpg", { descricao: ROT.PIX })], { conferido: true }), // conferido: fora
  lf_7: lc("7", "dinheiro", [{ valor: 100 }]),                                            // dinheiro: fora
  lf_8: lc("8", "pix", [parte("ar_8.jpg", { descricao: ROT.PIX, ok: true })]),            // já confirmado: fora
  lf_9: lc("9", "pix", [parte("ar_9.jpg", { descricao: ROT.PIX })]),                      // ilegível
};
const same = { legivel: true, valor: 100, modalidade: "pix", beneficiario: { nome: "SORELLY ATACADISTA LTDA", doc: "34.753.252/0001-00", banco: "SICREDI" }, situacao: "aprovado" };
const lt = (extra) => ({ leitura: Object.assign({}, same, extra) });
const leit2 = { "ar_1.jpg": lt({ txid: "TX-A" }), "ar_2.jpg": lt({ txid: "TX-B" }), "ar_3.jpg": lt({ txid: "TX-C" }), "ar_4.jpg": lt({ txid: "TX-A" }), "ar_6.jpg": lt({ txid: "TX-F" }), "ar_8.jpg": lt({ txid: "TX-G" }), "ar_9.jpg": { leitura: { legivel: false } } };
const cl = D.classificarPendentes({ lfs: lfs2, leituras: leit2 });
const est = (id) => (cl.itens.filter((x) => x.lf === id)[0] || {}).estado || "compativel";
t("classe: só conta pagamentos não confirmados, não conferidos, não dinheiro (7 candidatos)", cl.total === 6, cl);
t("classe: valor diferente", est("2") === "valor_divergente", cl.itens);
t("classe: conta sugerida quando o Admin está sem conta", est("3") === "conta_sugerida", cl.itens);
t("classe: mesma transação em dois comprovantes = duplicidade", est("4") === "duplicidade" && est("1") === "duplicidade", cl.itens);
t("classe: ilegível vai para revisão", est("9") === "revisao", cl.itens);
t("classe: sem leitura é contado à parte e não inventa estado", cl.porEstado.semLeitura === 1 && !cl.itens.some((x) => x.lf === "5"), cl.porEstado);
t("classe: lançamento conferido, confirmado e dinheiro ficam fora", !cl.itens.some((x) => ["6", "7", "8"].includes(x.lf)), cl.itens);
t("classe: piores primeiro", cl.itens[0].estado === "duplicidade", cl.itens.map((x) => x.estado));
t("classe: não altera os lançamentos", JSON.stringify(lfs2).includes("iaConta") === false);

t("estoque antigo: agendado não lê (lerAtrasados falso), manual lê até 20", c0.lerAtrasados === false && c0.limiteManual === 20 && D.cfgDe({ lerAtrasados: true }).lerAtrasados === true);
t("agendador: 30 por passada, configurável de 1 a 60", c0.limiteTick === 30 && D.cfgDe({ limiteTick: 999 }).limiteTick === 60 && D.cfgDe({ limiteTick: 0 }).limiteTick === 1);
// ---- orçamento
const cO = D.cfgDe({});
t("orçamento padrão R$ 100", cO.orcamentoMensal === 100);
t("custo: 1 milhão de entrada + 1 milhão de saída = (3+15) x 6", D.custoReais(1e6, 1e6, {}) === 108);
t("custo de um comprovante (1.600 + 250) é centavos", D.custoReais(1600, 250, {}) < 0.2 && D.custoReais(1600, 250, {}) >= 0.04, D.custoReais(1600, 250, {}));
const m = Date.parse("2026-12-20T12:00:00-03:00");
t("orçamento: gasto zero não estoura", D.situacaoOrcamento(null, {}, m).estourou === false && D.situacaoOrcamento(null, {}, m).restante === 100);
t("orçamento: estoura ao passar de R$ 100", D.situacaoOrcamento({ mes: "2026-12", entrada: 5e6, saida: 1e6 }, {}, m).estourou === true);
t("orçamento: aviso aos 80%", D.situacaoOrcamento({ mes: "2026-12", entrada: 2.5e6, saida: 0.5e6 }, {}, m).aviso === true && D.situacaoOrcamento({ mes: "2026-12", entrada: 2.5e6, saida: 0.5e6 }, {}, m).estourou === false);
t("orçamento: gasto de outro mês não conta", D.situacaoOrcamento({ mes: "2026-11", entrada: 9e9, saida: 9e9 }, {}, m).estourou === false);
t("orçamento: soma por mês e zera na virada", D.somarGasto({ mes: "2026-11", entrada: 5, saida: 5 }, 10, 2, m).entrada === 10 && D.somarGasto({ mes: "2026-12", entrada: 5, saida: 5 }, 10, 2, m).entrada === 15);
t("orçamento: Marcus muda o teto", D.situacaoOrcamento({ mes: "2026-12", entrada: 5e6, saida: 1e6 }, { orcamentoMensal: 500 }, m).estourou === false);
t("orçamento: mês usa Brasília (01/01 01:00 UTC ainda é dezembro)", D.mesDe(Date.parse("2027-01-01T01:00:00Z")) === "2026-12");

console.log("ok " + ok + ", falhas " + falha); process.exit(falha ? 1 : 0);
