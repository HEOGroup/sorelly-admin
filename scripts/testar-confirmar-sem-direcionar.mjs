// Teste: confirmar pagamento sem novo direcionamento (Marcus, 19/12/2026, acerto 001143 Giovanna). Dados do caso REAL copiados (sem CPF, sem chave); nada toca banco nem servidor.
// Uso: node scripts/testar-confirmar-sem-direcionar.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { etapaPedidoFila } = await jiti.import("@/apps/montagem/domain/etapa-fila");
const { dpPreviaAuto, saldoPedido, vivos } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const mod = await jiti.import("@/apps/montagem/state/reducer");
const reducer = mod.reducer || mod.default;
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };
const J = (o) => JSON.parse(JSON.stringify(o)), r2 = (v) => Math.round(v*100)/100;
const COMP = { url:"/api/arquivo/ar_teste.jpg", nome:"comprovante.jpg" };

// ── caso real: Giovanna Ferreira da Silva, acerto 001143, atendimento interno (Edna)
const dpG = () => ({ id:"PIIRVRD9015D20261219", quem:"Giovanna Ferreira da Silva", forma:"pix", obs:"", valor:2084, aPagar:2474, vendas:4110, origem:"interno", status:"fila", atendente:"Edna", internoId:"IRVRD9015D20261219", numeroAcerto:1143, recebidoEm:1797685153362,
  linhas:[1, 2], partes:[{ forma:"pix", valor:2076 }, { forma:"pix", valor:8, brinde:true }], divisoes:[], pagos:[{ forma:"dinheiro", valor:390, obs:"DINHEIRO", linha:0, pagId:"LFIRVRD9015D20261219#0" }], historico:[] });
const lfG = (extra) => Object.assign({ id:"LFIRVRD9015D20261219", nome:"Giovanna Ferreira da Silva", por:"Edna", internoId:"IRVRD9015D20261219", numeroAcerto:1143, finalizado:false, conferido:false, etapaComprovantes:false,
  linhas:[
    { tipo:"pagamento", forma:"dinheiro", valor:390, isento:false, auto:"Dinheiro: já pago", enviada:true, partes:[{ ok:true, valor:390, descricao:"DINHEIRO", comprovante:null, confEm:1, confPor:"x", confOrigem:"tela" }] },
    { tipo:"pagamento", forma:"pix", valor:2076, isento:false, manual:true, parcelas:1, partes:[{ ok:false, valor:2076, descricao:"Sicredi • 34 • Sorelly", comprovante:COMP }] },
    { tipo:"brinde", forma:"", valor:8, isento:false, partes:[{ ok:false, valor:8, descricao:"", comprovante:null }] } ] }, extra);
const estado = (dp, lf) => ({ dp:{ pix:[dp], regras:[] }, lancFin:[lf], internos:[], cp:{ destinos:[] }, acertosConsignado:[] });
const etapa = (s) => etapaPedidoFila(s.dp.pix[0], s.lancFin[0], s.dp.pix[0].partes ? dpPreviaAuto(s.dp.pix[0]) : null);
// a mesma sequência que o botão Confirmar da tela dispara (confirmaSub): isenção, etapa do lançamento, linha confirmada
const confirmaLinha = (s, li, por) => { const l = s.lancFin[0]; const q = l.linhas[li];
  let s1 = reducer(s, { type:"DP", op:"efetiva_isencao", id:s.dp.pix[0].id, por });
  s1 = reducer(s1, { type:"FIN_ETAPA", id:l.id, patch:Object.assign({ etapaComprovantes:true, finalizado:true, finalizadoTs:1 }, s1.lancFin[0].finalizado ? {} : { viaConfere:true }) });
  return reducer(s1, { type:"FIN_LINHA", id:l.id, i:li, patch:{ partes:(s1.lancFin[0].linhas[li].partes).map((p) => Object.assign({}, p, { ok:true, confPor:por, confEm:2 })) }, por }); };

console.log("1. GIOVANNA (caso real)");
{ let s = estado(dpG(), lfG());
  t("antes: etapa Conferência (2), não 'A direcionar' (0)", etapa(s)===2, "etapa "+etapa(s));
  const antes = JSON.stringify(s);
  const s1 = confirmaLinha(s, 1, "Marcus Hess");
  const lf = s1.lancFin[0], dp = s1.dp.pix[0];
  t("conta Sicredi 34 preservada", lf.linhas[1].partes[0].descricao==="Sicredi • 34 • Sorelly");
  t("comprovante preservado", lf.linhas[1].partes[0].comprovante && lf.linhas[1].partes[0].comprovante.url===COMP.url);
  t("Pix de R$ 2.076,00 confirmado", lf.linhas[1].partes[0].ok===true && lf.linhas[1].partes[0].valor===2076);
  t("dinheiro de R$ 390,00 preservado (confirmado e igual)", JSON.stringify(lf.linhas[0])===JSON.stringify(lfG().linhas[0]));
  t("brinde de R$ 8,00 isento no lançamento (isento=true, sem conta e sem comprovante)", lf.linhas[2].isento===true && (lf.linhas[2].partes||[]).length===0 && lf.linhas[2].valor===8, JSON.stringify(lf.linhas[2]));
  t("isenção gravada no pedido: R$ 8,00, automática, uma só", vivos(dp.isencoes).length===1 && vivos(dp.isencoes)[0].valor===8 && vivos(dp.isencoes)[0].auto===true);
  const sd = saldoPedido(dp);
  t("pedido: devido R$ 2.084,00, isentado R$ 8,00, falta pagar do pedido = R$ 2.076,00 (o Pix já confirmado)", sd.devido===2084 && sd.isentado===8 && sd.saldo===2076, JSON.stringify(sd));
  const pagoLf = r2(lf.linhas.filter((q) => !q.isento).reduce((a, q) => a+(q.partes||[]).filter((p) => p.ok).reduce((b, p) => b+p.valor, 0), 0));
  t("total do acerto: confirmado R$ 2.466,00 + isento R$ 8,00 = R$ 2.474,00 (sem descontar duas vezes)", pagoLf===2466 && r2(pagoLf+8)===2474, "pago "+pagoLf);
  t("lançamento conferido", lf.conferido===true);
  t("acerto em Confirmados (etapa 3)", etapa(s1)===3, "etapa "+etapa(s1));
  t("nenhum pedido novo, nenhum direcionamento", s1.dp.pix.length===1 && dp.status==="fila" && (dp.divisoes||[]).length===0);
  const s2 = confirmaLinha(s1, 1, "Marcus Hess");
  t("confirmação duplicada: nada muda (mesmo lançamento, uma isenção, uma confirmação)", JSON.stringify(s2.lancFin[0].linhas.map((l) => [l.isento, l.valor, (l.partes||[]).map((p) => [p.ok, p.valor])]))===JSON.stringify(lf.linhas.map((l) => [l.isento, l.valor, (l.partes||[]).map((p) => [p.ok, p.valor])])) && vivos(s2.dp.pix[0].isencoes).length===1);
  t("estado de antes não foi alterado (reducer puro)", JSON.stringify(s)===antes); }

console.log("2. CONTA E COMPROVANTE, EM QUALQUER ORDEM");
{ const l = lfG(); l.linhas[1].partes[0].descricao = ""; let s = estado(dpG(), l);
  t("comprovante recebido antes da conta: vai para Conferência (2)", etapa(s)===2);
  const l2 = lfG(); l2.linhas[1].partes[0].comprovante = null; l2.linhas[1].partes[0].descricao = "";
  t("conta apenas sugerida (nada gravado) e sem comprovante: continua na fila (0)", etapa(estado(dpG(), l2))===0);
  const l3 = lfG(); l3.linhas[1].partes[0].comprovante = null;
  t("conta escolhida, ainda sem comprovante: continua na fila (0), nunca confirma", etapa(estado(dpG(), l3))===0);
  const l4 = lfG(); l4.linhas[1].partes[0].comprovante = { nome:"" };
  t("comprovante removido ({nome:''}) não conta", etapa(estado(dpG(), l4))===0);
  const d5 = dpG(); d5.comprovanteIncorreto = { nome:COMP.nome };
  t("arquivo marcado como incorreto não conta", etapa(estado(d5, lfG()))===0);
  const l6 = lfG(); l6.linhas[1].partes[0].descricao = "";
  const s6 = reducer(estado(dpG(), l6), { type:"FIN_LINHA", id:l6.id, i:1, patch:{ partes:[Object.assign({}, l6.linhas[1].partes[0], { descricao:"Sicredi • 34 • Sorelly" })] }, por:"Marcus Hess" });
  t("conta escolhida DEPOIS do comprovante: continua em Conferência e o Pix não foi confirmado sozinho", etapa(s6)===2 && s6.lancFin[0].linhas[1].partes[0].ok!==true); }

console.log("3. NÃO CONFIRMA AS OUTRAS PARTES");
{ // dois Pix, só um comprovante
  const d = { id:"P2", origem:"interno", status:"fila", internoId:"I2", valor:1000, forma:"pix", linhas:[0, 1], partes:[{ forma:"pix", valor:600 }, { forma:"pix", valor:400 }], divisoes:[], pagos:[], historico:[] };
  const l = { id:"LFI2", internoId:"I2", finalizado:false, conferido:false, linhas:[
    { tipo:"pagamento", forma:"pix", valor:600, isento:false, partes:[{ ok:false, valor:600, descricao:"Sicredi • 34 • Sorelly", comprovante:COMP }] },
    { tipo:"pagamento", forma:"pix", valor:400, isento:false, partes:[{ ok:false, valor:400, descricao:"Sicredi • 59 • Sorelly", comprovante:null }] } ] };
  let s = { dp:{ pix:[d], regras:[] }, lancFin:[l], internos:[], cp:{ destinos:[] }, acertosConsignado:[] };
  t("dois Pix com só um comprovante: o acerto fica na fila (0)", etapa(s)===0);
  const s1 = confirmaLinha(s, 0, "Marcus Hess");
  t("confirmar o 1º Pix NÃO confirma o 2º", s1.lancFin[0].linhas[0].partes[0].ok===true && s1.lancFin[0].linhas[1].partes[0].ok!==true);
  t("pagamento parcialmente confirmado: acerto continua na etapa dele (0), não vai a Confirmados", etapa(s1)===0 && s1.lancFin[0].conferido!==true);
  t("nenhuma isenção sem brinde", vivos(s1.dp.pix[0].isencoes).length===0);
  const l2 = J(l); l2.linhas[1].partes[0].comprovante = COMP; const s2 = { dp:{ pix:[d], regras:[] }, lancFin:[l2], internos:[], cp:{ destinos:[] }, acertosConsignado:[] };
  t("com os dois comprovantes: Conferência (2)", etapa(s2)===2);
  const s3 = confirmaLinha(confirmaLinha(s2, 0, "M"), 1, "M");
  t("confirmados os dois: Confirmados (3)", etapa(s3)===3 && s3.lancFin[0].conferido===true); }

console.log("4. ISENÇÃO NÃO SE AMPLIA");
{ // Pix comum de R$ 8,00 (não é brinde) nunca é isentado
  const d = { id:"P3", origem:"interno", status:"fila", internoId:"I3", valor:8, forma:"pix", linhas:[0], partes:[{ forma:"pix", valor:8 }], divisoes:[], pagos:[], historico:[] };
  const l = { id:"LFI3", internoId:"I3", finalizado:false, conferido:false, linhas:[{ tipo:"pagamento", forma:"pix", valor:8, isento:false, partes:[{ ok:false, valor:8, descricao:"Sicredi • 34 • Sorelly", comprovante:COMP }] }] };
  const s = { dp:{ pix:[d], regras:[] }, lancFin:[l], internos:[], cp:{ destinos:[] }, acertosConsignado:[] };
  const s1 = confirmaLinha(s, 0, "M");
  t("Pix comum de R$ 8,00 não é isentado (confirmado como pagamento)", vivos(s1.dp.pix[0].isencoes).length===0 && s1.lancFin[0].linhas[0].isento!==true && s1.lancFin[0].linhas[0].partes[0].ok===true);
  // brinde acima de R$ 10,00 não é isentado
  const d2 = dpG(); d2.partes[1].valor = 10.01; d2.valor = 2086.01; const l2 = lfG(); l2.linhas[2].valor = 10.01; l2.linhas[2].partes[0].valor = 10.01;
  const s2 = reducer(estado(d2, l2), { type:"DP", op:"efetiva_isencao", id:d2.id, por:"M" });
  t("brinde de R$ 10,01 não é isentado", vivos(s2.dp.pix[0].isencoes).length===0 && s2.lancFin[0].linhas[2].isento!==true);
  t("brinde de R$ 10,01 mantém a fila (0): pede pagamento", etapa(estado(d2, l2))===0);
  // linha do brinde que já tem comprovante não é mexida
  const l3 = lfG(); l3.linhas[2].partes[0].comprovante = COMP; const s3 = reducer(estado(dpG(), l3), { type:"DP", op:"efetiva_isencao", id:dpG().id, por:"M" });
  t("brinde já pago (com comprovante) não vira isento no lançamento", s3.lancFin[0].linhas[2].isento!==true && s3.lancFin[0].linhas[2].partes[0].comprovante); }

console.log("5. REPRESENTANTE (pid)");
{ const d = { id:"PR1", origem:"rep", status:"fila", kitId:"K1", pid:"p1", valor:500, forma:"pix", partes:[{ forma:"pix", valor:500 }], divisoes:[], historico:[] };
  const mk = (partes) => ({ id:"LFR_PK1", repAcertoId:"K1", linhas:[{ tipo:"pagamento", forma:"pix", valor:500, pid:"p1", isento:false, partes }] });
  const e = (l) => etapaPedidoFila(d, l, null);
  t("rep com conta e comprovante: Conferência (2)", e(mk([{ ok:false, valor:500, descricao:"Sicredi • 34 • Sorelly", comprovante:COMP }]))===2);
  t("rep com comprovante e sem conta: Conferência (2)", e(mk([{ ok:false, valor:500, descricao:"", comprovante:COMP }]))===2);
  t("rep sem comprovante: fila (0)", e(mk([{ ok:false, valor:500, descricao:"Sicredi • 34 • Sorelly", comprovante:null }]))===0);
  t("rep confirmado: Confirmados (3)", e(mk([{ ok:true, valor:500, descricao:"Sicredi • 34 • Sorelly", comprovante:COMP }]))===3);
  t("rep sem lançamento: fila (0)", etapaPedidoFila(d, null, null)===0); }

console.log("6. PAGAMENTO MISTO (dinheiro + Pix + diferença do brinde)");
{ const s = estado(dpG(), lfG()); const x = s.dp.pix[0], l = s.lancFin[0];
  t("a linha de dinheiro (fora do pedido) não entra na conta de comprovantes do Pix", etapaPedidoFila(x, l, dpPreviaAuto(x))===2);
  const l2 = lfG(); l2.linhas[0].partes[0].ok = false;
  t("dinheiro ainda não confirmado não segura nem solta o Pix (a etapa é do pedido de Pix)", etapaPedidoFila(x, l2, dpPreviaAuto(x))===2); }

console.log("\n"+(falha ? "FALHOU: "+falha+" falha(s), "+ok+" ok" : "CONFIRMAR SEM DIRECIONAR OK: "+ok+" verificações, 0 falhas"));
process.exit(falha ? 1 : 0);
