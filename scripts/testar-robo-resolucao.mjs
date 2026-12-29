// Teste do ROBÔ DE COMPROVANTES · resolução em ensaio (20/12/2026). Nomes, documentos e valores FICTÍCIOS. Nada grava, nada lê do banco.
// Cobre: beneficiário pelo cadastro oficial (titular da chave), valor comprovadamente errado, Pix agrupado (sem contar duas vezes), confirmação, finalização, motivo de cada pendência e a marca da IA.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-robo-resolucao.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const R = await jiti.import("@/apps/montagem/domain/robo-resolucao");
const { cfgDe, CFG_PADRAO } = await jiti.import("@/apps/montagem/domain/robo-comprovantes");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; } else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)) : "")); } };

const cp = {
  destinos: [{ id:"d_forn", nome:"Fornecedor Delta", tipo:"FORNECEDOR", fornId:21, ativo:true, chaveRef:"forn|Fornecedor Delta" }, { id:"d_zeca", nome:"Zeca (portaria)", tipo:"PRESTADOR", fornId:22, ativo:true }, { id:"d_agr", nome:"Fornecedor Agrupa", tipo:"FORNECEDOR", fornId:23, ativo:true, chaveRef:"forn|Fornecedor Agrupa" }],
  chaves: { "forn|Fornecedor Delta": { nome:"Fornecedor Delta", grupo:"forn", banco:"Banco Fictício", chaveTipo:"TELEFONE", chave:"(00) 90000-0000", favorecido:"Dona Titular da Chave" },
    "forn|Fornecedor Agrupa": { nome:"Fornecedor Agrupa", grupo:"forn", banco:"Banco Fictício", chaveTipo:"TELEFONE", chave:"(00) 92222-2222", favorecido:"Agrupa Titular de Souza" },   // 21/12/2026: o Pix agrupado dos testes 4, 5, 16 e 18 passou para um fornecedor; prestador tem regra própria (testes 37 e 38)
    "prest|Zeca Modelo dos Santos|Fictício": { nome:"Zeca Modelo", grupo:"prest", banco:"Banco Fictício", chaveTipo:"TELEFONE", chave:"(00) 91111-1111", favorecido:"Zeca Modelo dos Santos" } } };
const comp = (arq) => ({ url:"/api/arquivo/"+arq, nome:arq });
const lei = (nome, valor, extra) => ({ leitura: Object.assign({ legivel:true, valor, data:"2026-12-10", modalidade:"pix", parcelas:1, beneficiario:{ nome, doc:"", banco:"Banco Fictício" }, banco_origem:"Banco Qualquer", txid:"", situacao:"aprovado" }, extra || {}) });
const linha = (pid, valor, partes) => ({ pid, data:"2026-12-10", tipo:"pagamento", forma:"pix", valor, isento:false, parcelas:1, partes });
const parte = (valor, descricao, arq, extra) => Object.assign({ ok:false, valor, descricao, comprovante: arq ? comp(arq) : null }, extra || {});
const lfs = {
  lf_A: { id:"A", nome:"Revendedora Um", numeroAcerto:1, linhas:[linha("pa", 500, [parte(500, "Fornecedor Delta", "an_a1")])] },                                   // tudo confere
  lf_B: { id:"B", nome:"Revendedora Dois", numeroAcerto:2, linhas:[linha("pb", 1010.4, [parte(1010.4, "Fornecedor Delta", "an_b1")])] },                          // comprovante de R$ 1.020,40
  lf_C: { id:"C", nome:"Revendedora Três", numeroAcerto:3, linhas:[linha("pc1", 728.4, [parte(728.4, "Fornecedor Agrupa", "an_c1")]), linha("pc2", 4, [parte(4, "Fornecedor Agrupa", "an_c1")])] },   // Pix agrupado
  lf_D: { id:"D", nome:"Revendedora Quatro", numeroAcerto:4, linhas:[linha("pd", 300, [parte(300, "Fornecedor Delta", "an_d1")])] },                             // beneficiário desconhecido
  lf_E: { id:"E", nome:"Revendedora Cinco", numeroAcerto:5, linhas:[linha("pe", 900, [parte(900, "Fornecedor Delta", "an_e1")])] },                               // diferença grande de valor
  lf_F: { id:"F", nome:"Revendedora Seis", numeroAcerto:6, linhas:[linha("pf1", 200, [parte(200, "Fornecedor Delta", "an_f1")]), linha("pf2", 50, [parte(50, "Fornecedor Delta", "")])] },      // uma parte sem comprovante
  lf_G: { id:"G", nome:"Revendedora Sete", numeroAcerto:7, linhas:[linha("pg1", 600, [parte(600, "Fornecedor Agrupa", "an_g1")]), linha("pg2", 50, [parte(50, "Fornecedor Agrupa", "an_g1")])] },   // agrupado com soma errada
  lf_H: { id:"H", nome:"Revendedora Oito", numeroAcerto:8, conferido:true, linhas:[linha("ph", 100, [parte(100, "Fornecedor Delta", "an_h1", { ok:true })])] },   // já conferido: fora
  lf_I: { id:"I", nome:"Revendedora Nove", numeroAcerto:9, linhas:[linha("pi", 400, [parte(400, "Fornecedor Delta", "an_a1")])] },                                // usa o MESMO arquivo do acerto A
};
const dps = { dp_b: { id:"b", pid:"pb", status:"direcionado", valor:1010.4, aPagar:1010.4, divisoes:[{ valor:1010.4, conta:"" }] } };
const leituras = { an_a1: lei("Dona Titular da Chave", 500), an_b1: lei("Dona Titular da Chave", 1020.4), an_c1: lei("Agrupa Titular de Souza", 732.4), an_d1: lei("Pessoa Desconhecida Teste", 300),
  an_e1: lei("Dona Titular da Chave", 1500), an_f1: lei("Dona Titular da Chave", 200), an_g1: lei("Agrupa Titular de Souza", 700), an_h1: lei("Dona Titular da Chave", 100) };
const antes = JSON.stringify({ lfs, dps, leituras, cp });
const plano = R.planejarResolucao({ lfs, dps, leituras, cp }), de = (id) => plano.acertos.find((a) => a.lfId===id), tipos = (id) => (de(id) ? de(id).acoes.map((a) => a.tipo).join(",") : "fora");
t("1 o plano é ensaio e não altera a entrada", plano.ensaio===true && JSON.stringify({ lfs, dps, leituras, cp })===antes);
t("2 beneficiário reconhecido pelo cadastro oficial (titular da chave): confirma e finaliza", tipos("B")!=="fora" && tipos("D")==="" && de("D").pendencias[0].grupo==="beneficiario", tipos("D"));
t("3 valor comprovadamente errado: corrige, confirma e finaliza, com o motivo do valor devido", tipos("B")==="corrigir_valor,confirmar,finalizar" && de("B").acoes[0].paraCent===102040 && /a mais que o valor devido do acerto \(R\$ 1\.010,40\)/.test(de("B").acoes[0].motivo), tipos("B")+" "+(de("B") && de("B").acoes[0].motivo));
t("4 um único Pix em duas linhas: junta pela função oficial, confirma uma vez e finaliza", (() => { const a = de("C").acoes; return tipos("C")==="juntar,finalizar" && a[0].valorCent===73240 && a[0].partes.length===2; })(), tipos("C"));
t("5 Pix agrupado com soma diferente: nada se confirma", tipos("G")==="" && de("G").pendencias.length===2, tipos("G"));
t("6 diferença grande de valor: fica para decisão, com o motivo", tipos("E")==="" && de("E").pendencias[0].grupo==="valor" && /Diferença grande/.test(de("E").pendencias[0].motivo), de("E") && de("E").pendencias[0].motivo);
t("7 parte sem comprovante: confirma a que confere, não finaliza e diz o que falta", tipos("F")==="confirmar" && de("F").resolve===false && de("F").pendencias[0].grupo==="sem_comprovante");
t("8 acerto já conferido fica fora do plano", !de("H"));
t("9 mesmo arquivo em dois acertos: não confirma nenhum (não conta o recebimento duas vezes)", tipos("A")==="" && tipos("I")==="" && de("A").pendencias[0].grupo==="duplicidade" && /outro acerto \(nº 9\)/.test(de("A").pendencias[0].motivo), tipos("A")+" / "+tipos("I"));
t("10 resumo soma acertos, resolvidos e pendências por grupo", plano.resumo.resolvidos===2 && plano.resumo.acertos===8 && plano.resumo.corrigir===1 && plano.resumo.porGrupo.duplicidade.acertos===2 && plano.resumo.porGrupo.beneficiario.acertos===1 && plano.resumo.porGrupo.sem_comprovante.partes===1, plano.resumo);
t("11 toda pendência tem motivo e grupo conhecido", plano.acertos.every((a) => a.pendencias.every((p) => p.motivo && R.GRUPOS[p.grupo])));

// aplicar (sobre cópias)
const rb = R.aplicarResolucao(lfs.lf_B, { pb: dps.dp_b }, de("B").acoes, { agora: 1000 });
t("12 aplicar não muda o original", JSON.stringify({ lfs, dps, leituras, cp })===antes);
t("13 valor corrigido com histórico da IA e pedido atualizado", (() => { const l = rb.lf.linhas[0]; return l.valor===1020.4 && l.corr.orig===101040 && l.corr.hist[0].origem==="ia" && rb.dps.pb.valor===1020.4 && rb.auditorias.length===1; })());
t("14 parte confirmada pelo robô, com a marca da IA para a tela destacar", (() => { const p = rb.lf.linhas[0].partes[0]; return p.ok===true && p.confOrigem==="robo" && p.ia.tipo==="valor+confirmacao" && p.ia.deCent===101040 && p.ia.paraCent===102040; })());
t("15 acerto finalizado e marcado", rb.lf.conferido===true && rb.lf.finalizado===true && rb.lf.ia.tipo==="finalizacao" && rb.feitas.length===3 && !rb.puladas.length);
const rc = R.aplicarResolucao(lfs.lf_C, {}, de("C").acoes, { agora: 1000 });
t("16 junção aplicada: uma linha de R$ 732,40, confirmada pela IA, pedido sobrando cancelado e sem saldo artificial", (() => { const d = { pc1:{ pid:"pc1", status:"direcionado", valor:728.4, aPagar:732.4, divisoes:[{ valor:728.4, conta:"" }] }, pc2:{ pid:"pc2", status:"direcionado", valor:4, aPagar:732.4, divisoes:[{ valor:4, conta:"" }] } }; const r = R.aplicarResolucao(lfs.lf_C, d, de("C").acoes, { agora: 1000 }), l = r.lf.linhas, p = l[0].partes[0]; return l.length===1 && l[0].valor===732.4 && !l[0].corr && p.ok && p.confOrigem==="robo" && p.ia.motivo==="Pagamentos agrupados pela IA" && r.dps.pc1.valor===732.4 && !r.dps.pc1.corr && r.dps.pc2.status==="cancelado" && r.lf.conferido===true && r.lf.edAcerto.hist[0].resumo[0]==="Pagamentos agrupados pela IA"; })());
t("17 repetir o plano em acerto já aplicado não faz nada", (() => { const r2 = R.aplicarResolucao(rb.lf, rb.dps, de("B").acoes, { agora: 2000 }); return r2.feitas.length===0 && r2.puladas.length===3; })());
t("18 pagamento que mudou depois do plano é pulado", (() => { const m = JSON.parse(JSON.stringify(lfs.lf_C)); m.linhas[0].partes[0].valor = 700; const r2 = R.aplicarResolucao(m, {}, de("C").acoes, { agora: 1 }); return r2.puladas.some((a) => a.motivo==="Pagamento mudou") && !r2.lf.conferido; })());
t("19 gravação automática nasce desligada e só liga com true explícito", CFG_PADRAO.resolver===false && cfgDe({}).resolver===false && cfgDe({ resolver:"sim" }).resolver===false && cfgDe({ resolver:true }).resolver===true && CFG_PADRAO.gravarOficial===false);

// conta da empresa sugerida: usa o rótulo oficial já gravado em outro lançamento (CNPJ fictício do cadastro de contas de teste não existe: aqui só se prova que sem rótulo nada é preenchido)
t("20 sem conta e sem rótulo oficial: o robô não inventa a conta", (() => { const l2 = { lf_S: { id:"S", nome:"Revendedora Dez", numeroAcerto:10, linhas:[linha("ps", 500, [parte(500, "", "an_a1")])] } }; const p2 = R.planejarResolucao({ lfs:l2, dps:{}, leituras, cp }).acertos[0]; return !p2.acoes.some((a) => a.tipo==="conta") && p2.pendencias[0].grupo==="sem_conta"; })());


// 21+ · PAGAMENTO x DEVIDO (rodada 3, 20/12/2026): correção para cima e para baixo; o devido do pedido nunca muda; excedente = crédito de pagamento a mais; saldo continua em aberto. Dados fictícios.
t("21 pagou a mais: a ação traz o devido, o pago e o excedente; o saldo é zero", (() => { const a = de("B").acoes[0]; return a.classe==="excedente" && a.devidoCent===101040 && a.pagoCent===102040 && a.excedenteCent===1000 && a.saldoCent===0 && a.difCent===1000 && /crédito de pagamento a mais/.test(a.motivo) && de("B").excedenteCent===1000 && a.destino==="Fornecedor Delta"; })(), de("B").acoes[0]);
t("22 aplicar preserva o devido do pedido e marca o excedente na parte e no acerto", rb.dps.pb.aPagar===1010.4 && dps.dp_b.aPagar===1010.4 && rb.lf.linhas[0].partes[0].ia.devidoCent===101040 && rb.lf.linhas[0].partes[0].ia.excedenteCent===1000 && rb.lf.ia.excedenteCent===1000 && rb.lf.ia.saldoCent===undefined, rb.lf.ia);
{ const mk = (id, pid, informado, devido, lido) => ({ lfs: { ["lf_"+id]: { id, nome:"Revendedora "+id, numeroAcerto:50, linhas:[linha(pid, informado, [parte(informado, "Fornecedor Delta", "an_"+pid)])] } }, dps: devido==null ? {} : { ["dp_"+pid]: { id:pid, pid, status:"direcionado", valor:informado, aPagar:devido, divisoes:[{ valor:informado, conta:"" }] } }, leituras: { ["an_"+pid]: lei("Dona Titular da Chave", lido) }, cp });
  const men = mk("M", "pm", 1000, 1000, 960), pM = R.planejarResolucao(men).acertos[0], aM = pM.acoes[0];
  t("23 pagou a menos: corrige para baixo, o saldo fica em aberto e nada é perdoado", pM.acoes.map((a) => a.tipo).join(",")==="corrigir_valor,confirmar,finalizar" && aM.classe==="saldo" && aM.paraCent===96000 && aM.saldoCent===4000 && aM.excedenteCent===0 && /a menos que o valor devido do acerto \(R\$ 1\.000,00\)\. O saldo continua em aberto/.test(aM.motivo) && pM.saldoCent===4000, aM);
  const rM = R.aplicarResolucao(men.lfs.lf_M, { pm: men.dps.dp_pm }, pM.acoes, { agora: 5 });
  t("24 pagou a menos aplicado: pago = comprovante, devido igual, saldo marcado, sem desconto nem isenção", rM.lf.linhas[0].valor===960 && rM.dps.pm.aPagar===1000 && rM.dps.pm.valor===960 && rM.lf.ia.saldoCent===4000 && rM.lf.linhas.length===1 && !rM.lf.linhas[0].isento && !rM.lf.linhas[0].desconto && rM.lf.linhas[0].partes[0].ia.saldoCent===4000, rM.lf.ia);
  const igual = mk("N", "pn", 858.1, 888.1, 888.1), aN = R.planejarResolucao(igual).acertos[0].acoes[0];
  t("25 informado errado e comprovante igual ao devido: corrige sem excedente e sem saldo", aN.classe==="igual" && aN.excedenteCent===0 && aN.saldoCent===0 && /é do valor devido do acerto \(R\$ 888,10\)/.test(aN.motivo), aN);
  const sem = mk("O", "po", 500, null, 505), aO = R.planejarResolucao(sem).acertos[0].acoes[0];
  t("26 sem devido conhecido no pedido: corrige o pago e não classifica (nem excedente nem saldo)", aO.tipo==="corrigir_valor" && aO.classe==="" && aO.devidoCent===undefined && /Valor informado R\$ 500,00; comprovante R\$ 505,00/.test(aO.motivo), aO);
  t("27 dois pagamentos com devidos diferentes: sem conta de devido (não soma por conta própria)", R.pagoXDevido({ linhas:[linha("x1", 100, []), linha("x2", 50, [])] }, { x1:{ aPagar:150 }, x2:{ aPagar:160 } }, "x1", 10500)===null);
  t("28 dois pagamentos do mesmo devido: o excedente é do acerto (soma dos pagos − devido)", (() => { const x = R.pagoXDevido({ linhas:[linha("x1", 100, []), linha("x2", 50, [])] }, { x1:{ aPagar:150 }, x2:{ aPagar:150 } }, "x1", 10500); return x.devidoCent===15000 && x.pagoCent===15500 && x.excedenteCent===500 && x.classe==="excedente"; })());
  t("29 o devido mudou depois do plano: a correção é pulada", (() => { const r2 = R.aplicarResolucao(men.lfs.lf_M, { pm: Object.assign({}, men.dps.dp_pm, { aPagar:990 }) }, pM.acoes, { agora: 6 }); return r2.puladas.some((a) => /devido do acerto mudou/.test(a.motivo)) && r2.lf.linhas[0].valor===1000 && !r2.lf.conferido; })());
  t("30 resumo separa correção para cima e para baixo e soma excedente e saldo", plano.resumo.corrigirMais===1 && plano.resumo.corrigirMenos===0 && plano.resumo.excedenteCent===1000 && plano.resumo.saldoCent===0 && plano.resumo.negociacoes===1, plano.resumo);
}

// 31+ · RODADA DIR-20261220 (21/12/2026). Dados fictícios. Cada teste é uma função: exceção conta como falha (os testes rodam também contra a versão anterior do motor, para a prova do "antes").
const tf = (n, f) => { let r; try { r = f(); } catch (e) { r = "exceção: "+String((e && e.message) || e).slice(0, 160); } t(n, r===true, r===true ? undefined : r); };
const { NOME_ROBO } = await jiti.import("@/apps/montagem/domain/robo-comprovantes");
const brinde = (valor, partes, extra) => Object.assign({ tipo:"brinde", data:"2026-12-10", forma:"", valor, isento:false, partes }, extra || {});
const um = (lf, extra) => R.planejarResolucao(Object.assign({ lfs:{ ["lf_"+lf.id]: lf }, dps:{}, leituras:leit2, cp }, extra || {})).acertos[0];
const leit2 = Object.assign({}, leituras, { an_k1: lei("Dona Titular da Chave", 500), an_k2: lei("Dona Titular da Chave", 300), an_z1: lei("Zeca Modelo dos Santos", 300), an_z2: lei("Zeca Modelo dos Santos", 305) });
// (a) diferença de brinde com parte pendente
const lfBr = { id:"BR", nome:"Revendedora Brinde", numeroAcerto:31, finalizado:true, finalizadoTs:111, linhas:[linha("pbr", 500, [parte(500, "Fornecedor Delta", "an_k1", { ok:true })]), brinde(8, [parte(8, "Fornecedor Delta", "")])] };
tf("31 linhaResolvida: diferença de brinde com parte pendente NÃO é linha resolvida; isenta ou confirmada é", () => R.linhaResolvida(lfBr.linhas[1])===false && R.linhaResolvida(brinde(8, [], { isento:true, desconto:true }))===true && R.linhaResolvida(brinde(8, [parte(8, "Fornecedor Delta", "", { ok:true })]))===true && R.linhaResolvida(brinde(8, []))===false);
tf("32 pagamento confirmado + brinde pendente: o robô NÃO finaliza e a pendência do brinde aparece com o valor", () => { const p = um(lfBr); return p.resolve===false && !p.acoes.some((a) => a.tipo==="finalizar") && p.pendencias.length===1 && p.pendencias[0].grupo==="brinde" && /R\$ 8,00/.test(p.pendencias[0].motivo) && !!R.GRUPOS.brinde || p; });
tf("33 finalizar à força sobre brinde pendente é pulado: nada muda no acerto (nem a data de finalização)", () => { const r = R.aplicarResolucao(lfBr, {}, [{ tipo:"finalizar" }], { agora: 9 }); return !r.lf.conferido && r.puladas.length===1 && r.lf.linhas[1].partes[0].ok===false && r.lf.finalizadoTs===111 || r; });
tf("34 uma parte pendente nunca some por confirmação de outra: o Pix confirma, o brinde continua pendente e o acerto continua aberto", () => { const lf = { id:"BS", nome:"Revendedora B", numeroAcerto:34, linhas:[linha("pbs", 500, [parte(500, "Fornecedor Delta", "an_k1")]), brinde(8, [parte(8, "Fornecedor Delta", "")])] }, p = um(lf), r = R.aplicarResolucao(lf, {}, p.acoes, { agora: 7 });
  return p.acoes.map((a) => a.tipo).join()==="confirmar" && p.resolve===false && r.lf.linhas[0].partes[0].ok===true && r.lf.linhas[1].partes[0].ok===false && !r.lf.conferido && !r.lf.finalizado && p.pendencias.some((x) => x.grupo==="brinde") || p; });
tf("35 brinde isento (até o limite do brinde) não segura o acerto, e a isenção do brinde não vira tolerância do Pix: Pix R$ 8,00 a menos não confirma por tolerância", () => { const lfI = { id:"BI", nome:"Revendedora I", numeroAcerto:35, linhas:[linha("pbi", 500, [parte(500, "Fornecedor Delta", "an_k1")]), brinde(8, [], { isento:true, desconto:true })] }, pI = um(lfI);
  const lfT = { id:"BT", nome:"Revendedora T", numeroAcerto:36, linhas:[linha("pbt", 508, [parte(508, "Fornecedor Delta", "an_k1")])] }, pT = um(lfT, { dps:{ dp_bt:{ id:"bt", pid:"pbt", status:"direcionado", valor:508, aPagar:508, divisoes:[{ valor:508, conta:"" }] } } }), aT = pT.acoes[0];   // comprovante de R$ 500,00 para um devido de R$ 508,00
  return pI.resolve===true && pI.acoes.map((a) => a.tipo).join()==="confirmar,finalizar" && aT.tipo==="corrigir_valor" && aT.paraCent===50000 && aT.classe==="saldo" && aT.saldoCent===800 && aT.devidoCent===50800 && pT.acoes[1].valorCent===50000 && !pT.acoes.some((a) => a.tipo==="confirmar" && a.valorCent===50800) || { pI, pT }; });
// (b) finalizadoTs
tf("36 finalizar regrava finalizadoTs (acerto já finalizado pelo atendente): data nova, a anterior guardada na marca, viaConfere não muda", () => { const lf = { id:"FT", nome:"Revendedora F", numeroAcerto:37, finalizado:true, finalizadoTs:1000, viaConfere:false, linhas:[linha("pft", 500, [parte(500, "Fornecedor Delta", "an_k1")])] }, r = R.aplicarResolucao(lf, {}, um(lf).acoes, { agora: 5000 });
  return r.lf.conferido===true && r.lf.finalizadoTs===5000 && r.lf.ia.finalizadoTsAntes===1000 && r.lf.viaConfere===false && r.lf.etapaComprovantes===true || { ts:r.lf.finalizadoTs, ia:r.lf.ia, via:r.lf.viaConfere }; });
tf("37 finalizar acerto que não estava finalizado: mesmo caminho do botão Conferir (finalizado, finalizadoTs, etapaComprovantes, viaConfere)", () => { const lf = { id:"FN", nome:"Revendedora N", numeroAcerto:38, linhas:[linha("pfn", 500, [parte(500, "Fornecedor Delta", "an_k1")])] }, r = R.aplicarResolucao(lf, {}, um(lf).acoes, { agora: 6000 });
  return r.lf.finalizado===true && r.lf.finalizadoTs===6000 && r.lf.viaConfere===true && r.lf.etapaComprovantes===true && !("finalizadoTsAntes" in r.lf.ia) || r.lf; });
// prestador e dinheiro
tf("38 prestador: o comprovante confere, mas sozinho não confirma nem finaliza (fica a pendência do prestador)", () => { const lf = { id:"PZ", nome:"Revendedora Z", numeroAcerto:39, linhas:[linha("pz", 300, [parte(300, "Zeca (portaria)", "an_z1")])] }, p = um(lf);
  return p.acoes.length===0 && p.resolve===false && p.pendencias[0].grupo==="prestador" && /sozinho não confirma nem finaliza/.test(p.pendencias[0].motivo) || p; });
tf("39 prestador com valor diferente: o robô não corrige o valor nem confirma", () => { const lf = { id:"PY", nome:"Revendedora Y", numeroAcerto:40, linhas:[linha("py", 300, [parte(300, "Zeca (portaria)", "an_z2")])] }, p = um(lf);
  return p.acoes.length===0 && p.pendencias[0].grupo==="prestador" || p; });
const din = (valor, ok) => ({ pid:"pd"+valor, data:"2026-12-10", tipo:"pagamento", forma:"dinheiro", valor, isento:false, partes:[{ ok:!!ok, valor, descricao:"Dinheiro", comprovante:null }] });
tf("40 dinheiro recebido (confirmado) não pede imagem: com o Pix conferido, o acerto fecha", () => { const lf = { id:"DN", nome:"Revendedora D", numeroAcerto:41, linhas:[linha("pdn", 500, [parte(500, "Fornecedor Delta", "an_k1")]), din(89, true)] }, p = um(lf);
  return p.resolve===true && !p.pendencias.length && p.acoes.map((a) => a.tipo).join()==="confirmar,finalizar" || p; });
tf("41 dinheiro ainda sem confirmação: o robô não confirma dinheiro e NUNCA pede comprovante para ele", () => { const lf = { id:"DP", nome:"Revendedora P", numeroAcerto:42, linhas:[din(89, false)] }, p = um(lf);
  return p.acoes.length===0 && p.pendencias.length===1 && p.pendencias[0].grupo==="dinheiro" && /não precisa de comprovante/.test(p.pendencias[0].motivo) && !p.pendencias.some((x) => x.grupo==="sem_comprovante") || p; });
tf("42 Pix, cartão e link sem comprovante válido continuam pedindo o comprovante (inclusive o marcado como incorreto)", () => { const semC = (forma, extra) => ({ pid:"ps"+forma, data:"2026-12-10", tipo:"pagamento", forma, valor:100, isento:false, parcelas:1, partes:[Object.assign({ ok:false, valor:100, descricao:"Fornecedor Delta", comprovante:null }, extra || {})] });
  const lf = { id:"SC", nome:"Revendedora S", numeroAcerto:43, linhas:[semC("pix"), semC("credito"), semC("debito"), semC("link"), semC("pix", { comprovante:Object.assign(comp("an_k1"), { comprovanteIncorreto:true }) })] }, p = um(lf);
  return p.acoes.length===0 && p.pendencias.length===5 && p.pendencias.every((x) => x.grupo==="sem_comprovante") && /incorreto/.test(p.pendencias[4].motivo) || p; });
// origem IA: autoria, motivo e histórico
tf("43 o que o robô faz é do robô: quem acionou fica em acionadoPor e nunca vira autor da conta, do valor, da confirmação nem da finalização", () => { const r = R.aplicarResolucao(lfs.lf_B, { pb: dps.dp_b }, de("B").acoes, { agora: 1000, por: "Dono Fictício" }), l = r.lf.linhas[0], p = l.partes[0], tudo = JSON.stringify(r.lf).replace(/"acionadoPor":"Dono Fictício"/g, "");
  return p.confPor===NOME_ROBO && p.confOrigem==="robo" && p.ia.por===NOME_ROBO && p.ia.origem==="ia" && p.ia.acionadoPor==="Dono Fictício" && r.lf.conferidoPor===NOME_ROBO && r.lf.ia.por===NOME_ROBO && r.lf.ia.origem==="ia" && !!r.lf.ia.motivo && l.corr.hist[0].por==="IA" && l.corr.hist[0].origem==="ia" && tudo.indexOf("Dono Fictício")<0 || { p:p.ia, lf:r.lf.ia, conf:p.confPor }; });
tf("44 histórico da IA: valor, confirmação e finalização ficam em iaHist, cada um com motivo; marca de execução anterior não se perde", () => { const r = R.aplicarResolucao(lfs.lf_B, { pb: dps.dp_b }, de("B").acoes, { agora: 1000 }), h = r.lf.linhas[0].partes[0].iaHist;
  const lfV = { id:"HV", nome:"Revendedora H", numeroAcerto:44, linhas:[linha("phv", 500, [parte(500, "Fornecedor Delta", "an_k1", { ia:{ em: 5, por: NOME_ROBO, tipo:"conta", conta:"Fornecedor Delta" } })])] }, rV = R.aplicarResolucao(lfV, {}, um(lfV).acoes, { agora: 2000 }), pV = rV.lf.linhas[0].partes[0];
  return h.map((x) => x.tipo).join()==="valor,confirmacao" && h.every((x) => x.por===NOME_ROBO && x.origem==="ia" && !!x.motivo) && r.lf.iaHist.length===1 && r.lf.iaHist[0].tipo==="finalizacao" && pV.ia.tipo==="confirmacao" && pV.iaHist.map((x) => x.tipo+":"+x.em).join()==="conta:5,confirmacao:2000" || { h, pV }; });
// encaminhamento para a outra frente (só sinaliza)
tf("45 pagou a mais a fornecedor: a ação sinaliza crédito e lançamento do fornecedor, com o destino estável; a confirmação sinaliza que é fora da empresa; nada disso é aplicado aqui", () => { const a = de("B").acoes[0], c = de("B").acoes[1];
  return a.encaminhar.join()==="credito,lancamento_fornecedor" && a.destinoTipo==="FORNECEDOR" && a.destinoId==="d_forn" && a.dpId==="b" && c.encaminhar.join()==="confirmacao_fora_da_empresa" && c.destinoId==="d_forn" && plano.resumo.encaminhar.credito===1 && plano.resumo.encaminhar.lancamento_fornecedor===1 || { a, c, r:plano.resumo.encaminhar }; });
// referência estável do destino
tf("46 destino guardado na parte diferente da conta escrita: não confirma (pendência de referência)", () => { const lf = { id:"RF", nome:"Revendedora R", numeroAcerto:46, linhas:[linha("prf", 500, [parte(500, "Fornecedor Delta", "an_k1", { destinoId:"d_agr" })])] }, p = um(lf);
  return p.acoes.length===0 && p.pendencias[0].grupo==="referencia" && /diferente do destino guardado \(Fornecedor Agrupa\)/.test(p.pendencias[0].motivo) || p; });
tf("47 destino renomeado no cadastro: com o identificador guardado o pagamento continua reconhecido; só pelo texto antigo, não", () => { const cp2 = JSON.parse(JSON.stringify(cp)); cp2.destinos[0].nome = "Fornecedor Delta Indústria";
  const com = { id:"RN", nome:"Revendedora R", numeroAcerto:47, linhas:[linha("prn", 500, [parte(500, "Fornecedor Delta", "an_k1", { destinoId:"d_forn" })])] }, sem = { id:"RS", nome:"Revendedora R", numeroAcerto:48, linhas:[linha("prs", 500, [parte(500, "Fornecedor Delta", "an_k1")])] };
  const pc = um(com, { cp: cp2 }), ps = um(sem, { cp: cp2 }); return pc.resolve===true && pc.acoes[0].destinoId==="d_forn" && ps.resolve===false && ps.acoes.length===0 || { pc, ps }; });
// o plano prova a si mesmo
tf("48 o plano só diz que resolve depois de aplicar as próprias ações numa cópia e ver o acerto fechar pela regra da tela", () => plano.acertos.filter((a) => a.resolve).every((a) => { const dd = {}; a.acoes.forEach((x) => { if (x.tipo==="corrigir_valor") dd[x.pid] = Object.values(dps).find((d) => d.pid===x.pid); }); const r = R.aplicarResolucao(lfs[a.lfKey], dd, a.acoes, { agora: 3 }); return r.lf.conferido===true && !r.puladas.length && r.lf.linhas.every(R.linhaResolvida); }) && plano.acertos.filter((a) => !a.resolve).every((a) => !a.acoes.some((x) => x.tipo==="finalizar")));
// JUNTAR, CONTA ERRADA E REVISÃO (29/12/2026)
const lfDois = (extra) => Object.assign({ id:"J", nome:"Revendedora Junta", numeroAcerto:50, linhas:[linha("pj1", 410.8, [parte(410.8, "Fornecedor Agrupa", "an_j", extra)]), linha("pj2", 6, [parte(6, "Fornecedor Agrupa", "an_j", extra)])] }, {});
const leiJ = { an_j: lei("Agrupa Titular de Souza", 416.8, { txid:"tx-j" }) };
t("60 dois Pix verdadeiros (transações diferentes) ficam separados", (() => { const lf = { id:"K", nome:"Revendedora Dois Pix", numeroAcerto:51, linhas:[linha("pk1", 100, [parte(100, "Fornecedor Agrupa", "an_k1")]), linha("pk2", 6, [parte(6, "Fornecedor Agrupa", "an_k2")])] };
  const a = um(lf, { leituras:{ an_k1: lei("Agrupa Titular de Souza", 100, { txid:"k1" }), an_k2: lei("Agrupa Titular de Souza", 6, { txid:"k2" }) } }); return a.acoes.map((x) => x.tipo).join(",")==="confirmar,confirmar,finalizar"; })());
t("61 comprovante maior e sobra igual à parte sem comprovante: um Pix só, junta", (() => { const lf = { id:"L", nome:"Revendedora Sobra", numeroAcerto:52, linhas:[linha("pl1", 410.8, [parte(410.8, "Fornecedor Agrupa", "an_j")]), linha("pl2", 6, [parte(6, "Fornecedor Agrupa", "")])] };
  const a = um(lf, { leituras:leiJ }), r = R.aplicarResolucao(lf, {}, a.acoes, { agora:2 }); return a.acoes.map((x) => x.tipo).join(",")==="juntar,finalizar" && r.lf.linhas.length===1 && r.lf.linhas[0].valor===416.8; })());
t("62 revisão: acerto finalizado pelo robô com um Pix em duas linhas é juntado e continua finalizado", (() => { const lf = lfDois({ ok:true, confOrigem:"robo", confPor:"Robô de comprovantes", confEm:1 }); Object.assign(lf, { conferido:true, finalizado:true, finalizadoTs:77, ia:{ por:"Robô de comprovantes", tipo:"finalizacao" } });
  const sem = R.planejarResolucao({ lfs:{ lf_J:lf }, dps:{}, leituras:leiJ, cp }).acertos.length, p = R.planejarResolucao({ lfs:{ lf_J:lf }, dps:{}, leituras:leiJ, cp, revisar:true }).acertos[0], r = R.aplicarResolucao(lf, {}, p.acoes, { agora:9 });
  return sem===0 && r.puladas.length===0 && r.lf.linhas.length===1 && r.lf.linhas[0].partes[0].ok && r.lf.conferido && r.lf.finalizadoTs===77; })());
t("63 parte confirmada por pessoa nunca é desfeita para juntar", (() => { const lf = lfDois({ ok:true, confPor:"Pessoa Fictícia", confEm:1, confOrigem:"financeiro" }); return R.pixDividido(lf, leiJ, {}).length===0; })());
t("64 revisão não mexe em acerto finalizado por pessoa", (() => { const lf = lfDois(); lf.conferido = true; return R.planejarResolucao({ lfs:{ lf_J:lf }, dps:{}, leituras:leiJ, cp, revisar:true }).acertos.length===0; })());

// 65 · sem conta e valor digitado errado (29/12/2026): o mesmo comprovante prova a conta da empresa e o valor
t("65 sem conta e valor errado: preenche a conta, corrige o valor, confirma e finaliza", (() => { const lf = { id:"K", nome:"Revendedora Onze", numeroAcerto:11, linhas:[linha("pk", 500.5, [parte(500.5, "", "an_k1")])] }; const le = { an_k1: lei("Sorelly", 500, { beneficiario:{ nome:"Sorelly", doc:"59.146.403/0001-96", banco:"Sicredi" } }) };
  const ref = { id:"REF", nome:"Ref", numeroAcerto:12, conferido:true, linhas:[linha("pr", 1, [parte(1, "CNPJ 59 · Serenity · Sicredi Serenity", "an_ref", { ok:true })])] }; const a = R.planejarResolucao({ lfs:{ lf_K:lf, lf_REF:ref }, dps:{}, leituras:le, cp }).acertos.find((x) => x.lfId==="K"); const r = R.aplicarResolucao(lf, {}, a.acoes, { agora: 5 }); const p = r.lf.linhas[0].partes[0];
  return a.acoes.map((x) => x.tipo).join(",")==="conta,corrigir_valor,confirmar,finalizar" && r.puladas.length===0 && !!p.descricao && p.ok && r.lf.linhas[0].valor===500 && r.lf.conferido; })());
console.log(falha ? "FALHOU: "+falha+" de "+(ok+falha) : "robô · resolução em ensaio: "+ok+" OK, 0 falha(s)");
process.exit(falha ? 1 : 0);
