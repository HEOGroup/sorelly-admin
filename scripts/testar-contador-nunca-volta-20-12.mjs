// Teste (20/12/2026): contador de números que nunca volta, número novo sempre acima do maior usado e origem repetida recusada mesmo com número repetido.
// Caso real (sem nome nem valor): em 14/12/2026 uma tela atrasada gravou o contador de passadas da maquininha para trás; 13 passadas nasceram com número já usado
// e a mesma origem entrou duas vezes. Rodar: node --import ./scripts/lib/alias-src.mjs scripts/testar-contador-nunca-volta-20-12.mjs
import { aplicar, diff, seqNuncaVolta, ehListaIds } from "../src/apps/montagem/lib/estado-patch.js";
import { protegerAbatimentoUnico, ORIGEM_FF } from "../src/server/identidade-acerto.js";
import { pfReduz } from "../src/apps/montagem/domain/pf.js";

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra !== undefined ? " · " + JSON.stringify(extra) : "")); } };

// 1) contador: número solto e objeto de contadores
t("1a. número solto menor não entra", seqNuncaVolta(10, 7) === 10);
t("1b. número solto maior entra", seqNuncaVolta(10, 12) === 12);
{ const g = { L: 2167, P: 421, mqP: 646 }, n = { L: 2167, P: 421, mqP: 641 }, r = seqNuncaVolta(g, n);
  t("1c. objeto: campo que volta fica no guardado", r.mqP === 646 && r.L === 2167 && r.P === 421, r);
  t("1d. objeto: não muda o que foi recebido", n.mqP === 641); }
{ const r = seqNuncaVolta({ L: 5, mqP: 9 }, { L: 8, mqP: 9 }); t("1e. objeto: campo que sobe entra", r.L === 8 && r.mqP === 9, r); }
{ const r = seqNuncaVolta({ L: 5, mqP: 9 }, { L: 6 }); t("1f. objeto: campo que a gravação não trouxe continua", r.L === 6 && r.mqP === 9, r); }
{ const r = seqNuncaVolta({ L: 5 }, { L: 5, mqB: 3 }); t("1g. objeto: campo novo entra", r.mqB === 3 && r.L === 5, r); }
t("1h. guardado vazio: vale o que chegou", JSON.stringify(seqNuncaVolta(undefined, { L: 2 })) === '{"L":2}');
{ // o caminho real do servidor: a diferença da tela atrasada aplicada no guardado, depois a proteção
  const guardado = { L: 2167, mqP: 646 }, baseTela = { L: 2160, mqP: 640 }, telaAgora = { L: 2160, mqP: 641 };
  const op = diff(baseTela, telaAgora), aplicado = aplicar(guardado, op), fim = seqNuncaVolta(guardado, aplicado);
  t("1i. tela atrasada manda mqP 641 com o guardado em 646: fica 646", aplicado.mqP === 641 && fim.mqP === 646 && fim.L === 2167, { op, fim }); }

// 2) número novo sempre acima do maior usado (o contador gravado pode estar atrasado)
const base = () => ({ fornecedores: [{ id: 1, nome: "Fornecedor de teste", tipo: "banho" }], pedidos: [], acertos: {}, pagamentos: [], lancamentos: [], tokensAcerto: {}, mqFech: {}, mqBaixas: [], mqDist: {}, ptSaldoIni: 0, ptBoleto: {}, ptAberto: {}, mqFornId: 1,
  mqPassadas: [{ id: 655, data: "2026-12-14", rev: "A", valor: 10, band: "Visa", parc: "1x", maq: "Getnet" }, { id: 657, data: "2026-12-15", rev: "B", valor: 20, band: "Visa", parc: "1x", maq: "Getnet" }],
  seq: { L: 1, F: 2, P: 1, Pg: 1, mqP: 655, mqB: 1 } });
{ const r = pfReduz({ pf: base() }, { op: "pix_dir", itens: [], mq: [{ origemPix: "LF:TESTE#0", valor: 30, data: "2026-12-20", rev: "C", conta: "Getnet" }] });
  const pf = r.patch && r.patch.pf, nova = pf && pf.mqPassadas.find((x) => x.origemPix === "LF:TESTE#0");
  t("2a. cartão do Direcionar: a passada nova recebe 658 (maior usado 657), não 655", !!nova && nova.id === 658, nova && nova.id);
  t("2b. o contador sobe para 659", !!pf && pf.seq.mqP === 659, pf && pf.seq.mqP);
  t("2c. a lista continua com um número por passada", !!pf && ehListaIds(pf.mqPassadas));
  const r2 = pf ? pfReduz({ pf }, { op: "pix_dir", itens: [], mq: [{ origemPix: "LF:TESTE#0", valor: 30, data: "2026-12-20", rev: "C", conta: "Getnet" }] }) : null;
  t("2d. a mesma origem de novo não cria outra passada", !!r2 && !(r2.patch && r2.patch.pf)); }

// 3) origem repetida com número repetido
{ const guardado = { mqPassadas: [{ id: 641, origemPix: "LF:X#0", valor: 100 }, { id: 653, origemPix: "LF:OUTRA#0", valor: 50 }] };
  const novo = { mqPassadas: [{ id: 641, origemPix: "LF:X#0", valor: 100 }, { id: 653, origemPix: "LF:OUTRA#0", valor: 50 }, { id: 653, origemPix: "LF:X#0", valor: 100 }] };
  const rec = protegerAbatimentoUnico(guardado, novo);
  t("3a. item novo com número de OUTRO item e origem já usada é recusado", rec.length === 1 && rec[0].origem === "LF:X#0" && novo.mqPassadas.length === 2, rec);
  t("3b. os dois guardados continuam", novo.mqPassadas.some((x) => x.id === 641) && novo.mqPassadas.some((x) => x.id === 653 && x.origemPix === "LF:OUTRA#0")); }
{ const guardado = { mqPassadas: [{ id: 1, origemPix: "A#0", valor: 1 }, { id: 2, origemPix: "A#0", valor: 1 }] }, novo = { mqPassadas: guardado.mqPassadas.map((x) => ({ ...x, band: "Visa" })) };
  t("3c. o que já estava guardado em dobro não é apagado sozinho (correção histórica é decisão da direção)", protegerAbatimentoUnico(guardado, novo).length === 0 && novo.mqPassadas.length === 2); }
{ const guardado = { lancamentos: [{ id: 10, origemPix: "P#0", valor: 5 }] }, novo = { lancamentos: [{ id: 10, origemPix: "P#0", valor: 5, conferido: true }] };
  t("3d. editar o item guardado (mesmo número, mesma origem) passa", protegerAbatimentoUnico(guardado, novo).length === 0 && novo.lancamentos.length === 1); }
{ const guardado = { lancamentos: [{ id: 10, origemPix: "P#0", valor: 5 }] }, novo = { lancamentos: [{ id: 11, origemPix: "P#0", valor: 5 }] };
  t("3e. reabrir e confirmar de novo (sai o antigo, entra o novo) continua valendo", protegerAbatimentoUnico(guardado, novo).length === 0 && novo.lancamentos.length === 1); }
{ const guardado = { lancamentos: [{ id: 10, origemPix: "P#0", valor: 5 }] }, novo = { lancamentos: [{ id: 10, origemPix: "P#0", valor: 5 }, { id: 11, origemPix: "P#0", valor: 5 }] };
  const rec = protegerAbatimentoUnico(guardado, novo); t("3f. segundo lançamento da mesma origem com número novo é recusado (regra de 06/12 mantida)", rec.length === 1 && rec[0].id === 11 && novo.lancamentos.length === 1, rec); }
{ const guardado = { lancamentos: [{ id: 10, valor: 5 }] }, novo = { lancamentos: [{ id: 10, valor: 5, origemPix: "P#0" }] };
  t("3g. item guardado sem origem que ganha origem continua sendo o guardado", protegerAbatimentoUnico(guardado, novo).length === 0 && novo.lancamentos.length === 1); }
{ const guardado = { pix: [{ id: "a", origemDirecionar: "D#0", valor: 9 }, { id: "b", origemDirecionar: "E#0", valor: 9 }] }, novo = { pix: [...guardado.pix, { id: "b", origemDirecionar: "D#0", valor: 9 }] };
  const rec = protegerAbatimentoUnico(guardado, novo, ORIGEM_FF); t("3h. Financeiro familiar: a mesma regra", rec.length === 1 && novo.pix.length === 2, rec); }

console.log(ok + " ok, " + falha + " com falha");
process.exit(falha ? 1 : 0);
