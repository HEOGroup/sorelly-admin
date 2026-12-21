// TESTE: pedidos substituídos (20/12/2026, rodada DIRECIONAR). Detector, impedimentos, plano reversível e transação usada mais de uma vez.
// Tudo com dado FICTÍCIO. Não toca em banco nem em servidor.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-pedidos-substituidos.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const S = await jiti.import("@/apps/montagem/domain/pedidos-substituidos");
const { etapaPedido } = await jiti.import("@/apps/montagem/domain/etapa-fila");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { detectarSubstituidos: detectarCru, transacoesReutilizadas, planejar: planejarCru, aplicar, desfazer, pagDaTela, assinatura, assinaturaLf } = S;
// cadastro e livros fictícios (o detector é de falha fechada: sem eles, pedido com conta definida não entra no plano)
const CTX = {destinos:[{id:"D34", nome:"CNPJ 34 · Loja Teste", tipo:"CNPJ", cnpjId:"34", ativo:true}, {id:"DF", nome:"Fornecedor Teste", tipo:"FORNECEDOR", ativo:true}], lancPorOrigem:{}, ledgerFF:{}};
const detectarSubstituidos = (pag, ctx) => detectarCru(pag, Object.assign({}, CTX, ctx));
const planejar = (pag, opc) => planejarCru(pag, Object.assign({}, opc, {ctx:Object.assign({}, CTX, opc && opc.ctx)}));

let ok = 0, falhou = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  ok      "+n); } else { falhou++; console.log("  FALHOU  "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)) : "")); } };
const titulo = (x) => console.log("\n"+x);
const copia = (v) => JSON.parse(JSON.stringify(v));
const J = (v) => JSON.stringify(v);

// ── peças de montagem (fictícias) ──
const arq = (n) => ({nome:n+".jpg", url:"/api/arquivo/ar_"+n+".jpg"});
const parte = (valor, o) => Object.assign({descricao:"CNPJ 34 · Loja Teste · Banco Teste", valor, comprovante:null, ok:false}, o);
const linha = (pid, valor, o, partes) => Object.assign({tipo:"pagamento", forma:"pix", valor, isento:false, pid, parcelas:1, enviada:true, partes:partes || [parte(valor)]}, o);
const lfRep = (kit, linhas, o) => Object.assign({id:"LFR_P"+kit, origem:"rep", pedidoRep:kit, repAcertoId:null, nome:"Cliente Ficticia", por:"Rep Teste", enviadoTs:1, etapaComprovantes:true, finalizado:true, conferido:false, linhas}, o);
const ped = (kit, pid, valor, aPagar, o) => Object.assign({id:"r"+pid, origem:"rep", atendente:"", quem:"Representante Rep Teste", repOrigem:"Rep Teste", revendedora:"Cliente Ficticia", kitId:kit, pid, vendas:2000, aPagar, pagos:[], valor, divida:0, maq:"", obs:"", recebidoEm:1000, status:"direcionado", divisoes:[{destinoId:"D34", valor, regra:0, conta:"Banco Teste", via:"pix"}], forma:"pix", comprovante:null}, o);
const monta = (lfs, dps) => { const pag = {}; lfs.forEach((l) => { pag["lf_"+l.id] = l; }); dps.forEach((d) => { pag["dp_"+d.id] = d; }); return pag; };
const acha = (lista, id) => lista.filter((i) => i.pedidoId===id)[0];
const cods = (i, campo) => ((i && i[campo]) || []).map((e) => e.cod).sort().join(",");

// ─────────────────── 1 ───────────────────
titulo("1) Exemplo da missão: devido R$ 1.200,00, pedidos de R$ 1.188,00 e R$ 1.200,00, só o segundo comprovado");
const caso1 = () => monta(
  [lfRep("K1", [linha("b1", 1200, {}, [parte(1200, {comprovante:arq("novo")})])])],
  [ped("K1", "a1", 1188, 1200, {recebidoEm:1000}), ped("K1", "b1", 1200, 1200, {recebidoEm:2000, comprovante:{nome:"novo.jpg"}})]);
{
  const pag = caso1(), d = detectarSubstituidos(pag), A = d.acertos[0];
  t("composição: devido 120000, linhas 120000, coberto 120000, pendente 0, pedidos ativos 238800", A.devidoCent===120000 && A.linhasCent===120000 && A.cobertoCent===120000 && A.pendenteCent===0 && A.pedidosAtivosCent===238800, A);
  t("composição distingue pedido, linha e parte: 2 pedidos, 1 parte; só o segundo tem linha", A.pedidos.length===2 && A.partes.length===1 && !A.pedidos[0].temLinha && A.pedidos[1].temLinha && A.pedidos[1].comprovado);
  t("o pedido de R$ 1.188,00 é candidato, com a evidência escrita", d.candidatos.length===1 && d.candidatos[0].pedidoId==="ra1" && cods(d.candidatos[0], "evidencias")==="coberto_por_posterior" && d.candidatos[0].evidencias[0].tipo==="inequivoca" && !!d.candidatos[0].evidencias[0].txt, d.candidatos);
  t("o pedido legítimo de R$ 1.200,00 não é candidato, bloqueado nem suspeito", !acha(d.candidatos, "rb1") && !acha(d.bloqueados, "rb1") && !acha(d.suspeitos, "rb1"));
  t("resumo: 1 acerto com substituído, 1 pedido sem linha", d.resumo.acertosComSubstituido===1 && d.resumo.pedidosSemLinha===1, d.resumo);
}

// ─────────────────── 2 ───────────────────
titulo("2) Sem comprovante sozinho NÃO é duplicado");
{
  const pag = monta([lfRep("K2", [linha("b2", 1200)])], [ped("K2", "a2", 1188, 1200, {recebidoEm:1000}), ped("K2", "b2", 1200, 1200, {recebidoEm:2000})]);
  const d = detectarSubstituidos(pag);
  t("nenhum dos dois tem comprovante: nenhum candidato", d.candidatos.length===0, d.candidatos);
  t("o pedido sem linha fica só como suspeito (revisão humana), sem evidência", d.suspeitos.length===1 && d.suspeitos[0].pedidoId==="ra2" && d.suspeitos[0].evidencias.length===0);
  t("o plano não propõe nada", planejar(pag, {agora:5000, por:"Teste"}).acoes.length===0);
  const pag2 = monta([lfRep("K2", [linha("b2", 600, {}, [parte(600, {comprovante:arq("meio")})])])], [ped("K2", "a2", 1188, 1200, {recebidoEm:1000}), ped("K2", "b2", 600, 1200, {recebidoEm:2000})]);
  t("comprovado só R$ 600,00 de R$ 1.200,00 devidos: o devido não está coberto, continua suspeito", detectarSubstituidos(pag2).candidatos.length===0 && detectarSubstituidos(pag2).suspeitos.length===1);
  const pag3 = monta([lfRep("K2", [linha("b2", 1200, {}, [parte(1200, {comprovante:arq("antes")})])])], [ped("K2", "a2", 1188, 1200, {recebidoEm:3000}), ped("K2", "b2", 1200, 1200, {recebidoEm:2000})]);
  t("o pedido sem linha é o MAIS NOVO (não é o antigo substituído): não é candidato", detectarSubstituidos(pag3).candidatos.length===0);
}

// ─────────────────── 3 ───────────────────
titulo("3) Cenário oposto: dois pagamentos parciais legítimos");
{
  const pag = monta([lfRep("K3", [linha("a3", 500, {}, [parte(500, {comprovante:arq("p1"), ok:true})]), linha("b3", 700)])], [ped("K3", "a3", 500, 1200, {recebidoEm:1000}), ped("K3", "b3", 700, 1200, {recebidoEm:2000})]);
  const d = detectarSubstituidos(pag), A = d.acertos[0];
  t("cada pedido tem a sua linha: nenhum candidato, bloqueado, suspeito ou alerta", d.candidatos.length+d.bloqueados.length+d.suspeitos.length+d.alertas.length===0, d);
  t("composição: devido 120000 = linhas 120000; confirmado 50000; pendente 70000; diferença 0", A.devidoCent===120000 && A.linhasCent===120000 && A.confirmadoCent===50000 && A.pendenteCent===70000 && A.diferencaCent===0, A);
  t("o plano não propõe nada", planejar(pag, {agora:1, por:"Teste"}).acoes.length===0);
}

// ─────────────────── 4 ───────────────────
titulo("4) Histórico de substituição: pedido juntado e retirado na edição, com o mesmo comprovante do pagamento que ficou; acerto já conferido");
const caso4 = () => monta(
  [lfRep("K4", [linha("e4", 950.6, {}, [parte(950.6, {comprovante:arq("unico"), ok:true, confPor:"Direção", confEm:9})])], {conferido:true, conferidoPor:"Direção", edAcerto:{hist:[{ts:7, por:"Direção", antes:[], resumo:["Retirado do acerto: 950,60"]}], retirados:{a4:7}}})],
  [ped("K4", "a4", 950.6, 950.6, {recebidoEm:1000, status:"cancelado", canceladoEm:7, canceladoPor:"Direção", motivoCancelamento:"Editar acerto: retirado do acerto", divisoes:[], comprovante:{nome:"unico.jpg"}}),
   ped("K4", "j4", 958.6, 958.6, {recebidoEm:2000, semDirecionamento:true, divisoes:[], partes:[{forma:"pix", valor:958.6}], juntados:[{id:"ra4", pid:"a4", ts:2001, por:"Representante", valor:950.6}], comprovante:{nome:"unico.jpg"}}),
   ped("K4", "e4", 950.6, 950.6, {recebidoEm:3000, semDirecionamento:true, comprovante:{nome:"unico.jpg"}})]);
{
  const pag = caso4(), d = detectarSubstituidos(pag), j = acha(d.candidatos, "rj4") || acha(d.bloqueados, "rj4");
  t("o pedido antigo sem linha é achado com a evidência \"mesmo comprovante\"", !!j && /mesmo_comprovante/.test(cods(j, "evidencias")), j);
  t("o alerta de falso Confirmado aparece (pedido sem linha em acerto conferido)", d.alertas.some((a) => a.tipo==="falso_confirmado" && a.pedidoId==="rj4") && d.resumo.falsoConfirmado===1);
  t("a etapa do pedido sem linha NÃO é Confirmados (3), mesmo com o acerto conferido", etapaPedido(pag.dp_rj4, pag.lf_LFR_PK4)!==3, etapaPedido(pag.dp_rj4, pag.lf_LFR_PK4));
  t("a etapa do pagamento que ficou é Confirmados (3)", etapaPedido(pag.dp_re4, pag.lf_LFR_PK4)===3);
  t("ele é o principal de uma junção (tem \"juntados\"): fica BLOQUEADO para decisão humana, fora do plano", !!acha(d.bloqueados, "rj4") && /agrupado/.test(cods(acha(d.bloqueados, "rj4"), "impedimentos")));
  const pag2 = caso4(); delete pag2.dp_rj4.juntados; pag2.dp_rj4.juntadoA = "re4";
  const d2 = detectarSubstituidos(pag2), c2 = acha(d2.candidatos, "rj4");
  t("sem ser o principal (foi juntado a outro): candidato, com histórico + mesmo comprovante", !!c2 && cods(c2, "evidencias")==="juntado,mesmo_comprovante", c2 || d2.bloqueados);
  const pag3 = caso4(); pag3.dp_ra4.status = "direcionado"; delete pag3.dp_ra4.canceladoEm;
  t("pedido ativo cujo código está nos retirados da edição: evidência de histórico \"retirado_na_edicao\"", /retirado_na_edicao/.test(cods(acha(detectarSubstituidos(pag3).candidatos, "ra4"), "evidencias")));
}

// ─────────────────── 5 ───────────────────
titulo("5) O que impede: cada vínculo bloqueia o plano (o pedido vai para decisão humana)");
{
  // base: pedido antigo com histórico (retirado na edição) e, quando preciso, ainda com linha
  const base = (extraPed, linhasExtra, ctx) => { const pag = monta(
      [lfRep("K5", [linha("n5", 800, {}, [parte(800, {comprovante:arq("n5"), ok:true})])].concat(linhasExtra || []), {edAcerto:{hist:[], retirados:{v5:5}}})],
      [ped("K5", "v5", 790, 800, Object.assign({recebidoEm:1000}, extraPed)), ped("K5", "n5", 800, 800, {recebidoEm:2000, comprovante:{nome:"n5.jpg"}})]);
    const d = detectarSubstituidos(pag, ctx); return {pag, ctx, d, b:acha(d.bloqueados, "rv5"), c:acha(d.candidatos, "rv5")}; };
  t("controle: sem impedimento o pedido é candidato", !!base({}).c);
  const imp = (nome, r, cod) => t(nome+": bloqueado ("+cod+"), fora do plano", !!r.b && !r.c && cods(r.b, "impedimentos").split(",").indexOf(cod)>=0 && planejar(r.pag, {agora:1, por:"T", ctx:r.ctx}).acoes.every((a) => a.pedidoId!=="rv5"), r.b || r.c);
  imp("conciliação/baixa (parte com conc)", base({}, [linha("v5", 790, {}, [parte(790, {ok:true, conc:{origem:"Conciliação", titulo:"T1"}})])]), "conciliacao");
  imp("parte já confirmada", base({}, [linha("v5", 790, {}, [parte(790, {ok:true, comprovante:arq("v5")})])]), "parte_confirmada");
  imp("linha ainda existe no lançamento", base({}, [linha("v5", 790)]), "linha_com_conta");
  imp("outro recebimento (pagamento já realizado)", base({recebimentos:[{id:"rc1", valor:100, data:"2026-12-01", conta:"Banco Teste"}]}), "recebimento");
  t("recebimento estornado não impede", !!base({recebimentos:[{id:"rc1", valor:100, estornadoEm:9}]}).c);
  imp("parcelas", base({forma:"maquininha", modo:"credito", parcelas:3}), "parcelas");
  imp("crédito ou isenção", base({isencoes:[{id:"is1", n:0, valor:8, total:false}], valorOriginal:798}), "credito_isencao");
  imp("valor corrigido", base({corr:{orig:79000, atual:79500}}), "correcao");
  imp("agrupamento (unificado)", base({uni:{gid:"g1", ts:1}}), "agrupado");
  imp("reserva de fornecedor", base({divisoes:[{destinoId:"DF", valor:790, conta:"", via:"pix"}]}), "reserva_externa");
  { const pagF = base({}).pag, semCtx = detectarCru(pagF), semDest = detectarCru(pagF, {destinos:[], lancPorOrigem:{}, ledgerFF:{}});
    t("falha fechada: sem cadastro e sem os livros, pedido com conta definida fica bloqueado (nao_verificado) e o plano sai vazio", semCtx.candidatos.length===0 && /nao_verificado/.test(cods(acha(semCtx.bloqueados, "rv5"), "impedimentos")) && planejarCru(pagF, {agora:1}).acoes.length===0);
    t("falha fechada: destino que não está no cadastro também bloqueia", semDest.candidatos.length===0 && /nao_verificado/.test(cods(acha(semDest.bloqueados, "rv5"), "impedimentos"))); }
  imp("abatimento em Negociações (vínculo externo)", base({}, null, {lancPorOrigem:{"rv5#0":[{id:"L1", valor:790, conferido:false}]}}), "abatimento");
  imp("abatimento no Financeiro familiar (vínculo externo)", base({}, null, {ledgerFF:{"rv5#0":[{auditoria:"PENDENTE"}]}}), "abatimento");
  imp("comprovante próprio, de outro arquivo", base({comprovante:{nome:"outro-arquivo.jpg"}}), "comprovante_proprio");
  imp("pedido de link", base({forma:"link"}), "vinculo_link");
}

// ─────────────────── 6 ───────────────────
titulo("6) Plano reversível por ID: planejar, aplicar, aplicar de novo, desfazer");
{
  const pag = caso1(), antes = J(pag), plano = planejar(pag, {versao:41, agora:5000, por:"Financeiro Teste"});
  t("planejar não muda o estado", J(pag)===antes);
  const a = plano.acoes[0];
  t("uma ação por pedido, com ID, tipo lógico, pré-condição de versão, efeito e inverso", plano.acoes.length===1 && a.id==="SUB|dp_ra1" && a.tipo==="cancelar_logico" && plano.versao===41 && a.pre.dp===assinatura(pag.dp_ra1) && a.pre.lf===assinaturaLf(pag.lf_LFR_PK1) && a.pre.status==="direcionado" && /cancelado/.test(a.efeito) && /Restaurar/.test(a.inverso), a);
  const r1 = aplicar(pag, plano, {agora:6000, por:"Financeiro Teste"});
  t("aplicar trabalha em cópia: a entrada continua igual, byte a byte", J(pag)===antes);
  const x = r1.pag.dp_ra1, l = r1.pag.lf_LFR_PK1;
  t("o pedido antigo NÃO é apagado: fica cancelado, com motivo, autor, hora e o histórico", !!x && x.status==="cancelado" && x.canceladoEm===6000 && x.canceladoPor==="Financeiro Teste" && /substituído/.test(x.motivoCancelamento) && x.historico.length===1 && x.historico[0].antes.status==="direcionado" && x.historico[0].antes.divisoes.length===1, x);
  t("a instrução antiga deixa de valer (divisões saem) e a situação anterior fica guardada", x.divisoes.length===0 && x.substituido.statusAntes==="direcionado" && x.substituido.planoId===a.id && x.substituido.evidencias.join()==="coberto_por_posterior");
  t("o código do pagamento entra nos retirados da edição do acerto", l.edAcerto.retirados.a1===6000 && l.edAcerto.hist.length===1);
  t("linhas, partes e valores do lançamento não mudam; venda e \"a pagar\" do pedido não mudam", J(l.linhas)===J(pag.lf_LFR_PK1.linhas) && l.conferido===pag.lf_LFR_PK1.conferido && x.valor===1188 && x.aPagar===1200 && x.vendas===2000);
  t("o pedido legítimo não é tocado", J(r1.pag.dp_rb1)===J(pag.dp_rb1));
  t("depois de aplicar, o detector não acha mais nada neste acerto", detectarSubstituidos(r1.pag).candidatos.length===0 && detectarSubstituidos(r1.pag).suspeitos.length===0 && detectarSubstituidos(r1.pag).alertas.length===0);
  const r2 = aplicar(r1.pag, plano, {agora:7000, por:"Outra Pessoa"});
  t("aplicar duas vezes = uma (idempotente): estado idêntico e a ação sai como \"já aplicada\"", J(r2.pag)===J(r1.pag) && r2.feitas.length===0 && r2.puladas[0].motivo==="ja_aplicada", r2.puladas);
  const novoPlano = planejar(r1.pag, {agora:8000, por:"T"});
  t("planejar de novo sobre o estado aplicado não propõe nada", novoPlano.acoes.length===0);
  const u = desfazer(r1.pag, r1.registro);
  t("aplicar e desfazer devolve o estado original BYTE A BYTE", J(u.pag)===antes && u.desfeitas.length===1 && u.recusadas.length===0);
  t("desfazer duas vezes: a segunda é recusada e nada muda", (() => { const u2 = desfazer(u.pag, r1.registro); return J(u2.pag)===antes && u2.desfeitas.length===0 && u2.recusadas.length===1; })());
  // pré-condição
  const mexido = copia(pag); mexido.dp_ra1.comprovante = {nome:"chegou-depois.jpg"};
  const r3 = aplicar(mexido, plano, {agora:6000, por:"T"});
  t("pré-condição: o pedido mudou depois do plano (chegou um comprovante): a ação NÃO é aplicada", r3.feitas.length===0 && r3.puladas[0].motivo==="pre_condicao_mudou" && J(r3.pag)===J(mexido));
  const mexLf = copia(pag); mexLf.lf_LFR_PK1.linhas[0].partes[0].ok = true;
  t("pré-condição: o lançamento mudou depois do plano: a ação NÃO é aplicada", aplicar(mexLf, plano, {agora:6000}).feitas.length===0);
  t("pré-condição de versão do módulo (quando exigida): versão diferente pula tudo", aplicar(pag, plano, {agora:6000, versaoAtual:42, exigirVersao:true}).puladas[0].motivo==="versao_mudou" && aplicar(pag, plano, {agora:6000, versaoAtual:41, exigirVersao:true}).feitas.length===1);
  const depois = copia(r1.pag); depois.dp_ra1.obs = "alguém anotou depois";
  const u3 = desfazer(depois, r1.registro);
  t("desfazer recusa quando o item mudou depois da aplicação (não sobrescreve em silêncio)", u3.desfeitas.length===0 && u3.recusadas[0].motivo==="mudou_depois_da_aplicacao" && J(u3.pag)===J(depois));
}

// ─────────────────── 7 ───────────────────
titulo("7) Reenvio tardio do comprovante antigo");
{
  const pag = caso1(), plano = planejar(pag, {agora:5000, por:"T"}), r1 = aplicar(pag, plano, {agora:6000, por:"T"});
  const tardio = copia(r1.pag); tardio.dp_ra1.comprovante = {nome:"tardio.jpg"}; tardio.dp_ra1.comprovanteEm = 9000;
  const d = detectarSubstituidos(tardio);
  t("comprovante NOVO chega no pedido já substituído: ele continua cancelado (não volta para a fila)", tardio.dp_ra1.status==="cancelado" && d.candidatos.length===0 && d.suspeitos.length===0);
  t("e aparece o alerta \"comprovante tardio\" (pode ser pagamento em dobro): nada se perde", d.alertas.some((a) => a.tipo==="comprovante_tardio" && a.pedidoId==="ra1") && d.resumo.comprovanteTardio===1, d.alertas);
  const pelaHora = caso4(); pelaHora.dp_ra4.comprovante = {nome:"chegou-depois.jpg"}; pelaHora.dp_ra4.comprovanteEm = 99;
  t("pedido retirado na edição que recebe outro arquivo DEPOIS do cancelamento (pela hora): comprovante tardio", detectarSubstituidos(pelaHora).alertas.some((a) => a.tipo==="comprovante_tardio" && a.pedidoId==="ra4"));
  const semHora = caso4(); semHora.dp_ra4.comprovante = {nome:"sem-data.jpg"};
  const dsh = detectarSubstituidos(semHora);
  t("sem prova de que chegou depois (sem hora): NÃO é \"tardio\"; fica como \"comprovante só no cancelado\" (desconhecido não vira fato)", !dsh.alertas.some((a) => a.tipo==="comprovante_tardio") && dsh.alertas.some((a) => a.tipo==="comprovante_so_no_cancelado" && a.pedidoId==="ra4") && dsh.resumo.comprovanteSoNoCancelado===1, dsh.alertas);
  const mesmo = copia(r1.pag); mesmo.dp_ra1.comprovante = {nome:"novo.jpg"};
  t("reenvio do MESMO arquivo do pagamento que ficou: sem alerta (é a mesma transação)", detectarSubstituidos(mesmo).alertas.length===0);
  const antes = caso1(); antes.dp_ra1.comprovante = {nome:"tardio.jpg"};
  const da = detectarSubstituidos(antes);
  t("ANTES do plano: pedido antigo com comprovante próprio não é candidato (pedido legítimo preservado)", da.candidatos.length===0 && planejar(antes, {agora:1}).acoes.length===0 && (da.suspeitos.length===1 || da.bloqueados.length===1));
}

// ─────────────────── 8 ───────────────────
titulo("8) Caminho de verdade (reducer): a representante troca o pagamento");
{
  const DEST = [{id:"D34", nome:"CNPJ 34 · Loja Teste", tipo:"CNPJ", cnpjId:"34", ativo:true}];
  const base = () => ({usuario:"Financeiro", dp:{pix:[], kits:[], regras:[], contasRep:{}, contasRepExtra:{}}, lancFin:[], acertosConsignado:[], px:{}, cp:{destinos:copia(DEST), orientacoes:[], lanc:[]}, aviso:null});
  const pedir = (s, o) => reducer(s, Object.assign({type:"REP_PAG", op:"pedir", kitId:"K8", rev:"Cliente Ficticia", rep:"Rep Teste", forma:"pix", parcelas:1, ctx:{vendas:2000, aPagar:1200, pagos:[]}}, o));
  let s = pedir(base(), {pid:"a8", valor:1188});
  s = reducer(s, {type:"REP_PAG", op:"remover", kitId:"K8", pid:"a8", ctx:{vendas:2000, aPagar:1200, pagos:[]}});
  const a8 = s.dp.pix.find((x) => x.pid==="a8");
  t("trocou sem comprovante: o pedido antigo NÃO some; fica cancelado com motivo e histórico", !!a8 && a8.status==="cancelado" && /excluído/.test(a8.motivoCancelamento) && a8.historico.length===1 && a8.historico[0].antes.status==="fila", a8);
  s = pedir(s, {pid:"b8", valor:1200, anexo:{nome:"novo.jpg", dados:"/api/arquivo/ar_novo.jpg"}});
  let d = detectarSubstituidos(pagDaTela(s));
  t("o pedido novo entra sozinho; nada a substituir, nenhum suspeito, nenhum alerta", s.dp.pix.filter((x) => x.status!=="cancelado").length===1 && d.candidatos.length+d.suspeitos.length+d.bloqueados.length+d.alertas.length===0, d.resumo);
  t("o teto do acerto não conta o cancelado: os R$ 1.200,00 entraram", s.dp.pix.find((x) => x.pid==="b8").valor===1200 && s.lancFin[0].linhas.length===1 && s.lancFin[0].linhas[0].pid==="b8");
  // o mesmo código de pagamento volta depois de excluído: a linha entra, o pedido continua cancelado (igual ao servidor) e o detector AVISA
  let v = pedir(base(), {pid:"a8", valor:1188}); v = reducer(v, {type:"REP_PAG", op:"remover", kitId:"K8", pid:"a8", ctx:{vendas:2000, aPagar:1200, pagos:[]}}); v = pedir(v, {pid:"a8", valor:1188});
  const dv = detectarSubstituidos(pagDaTela(v));
  t("o mesmo código volta depois de excluído: a linha pendente sem pedido ativo é sinalizada (linha_sem_pedido_ativo)", v.dp.pix.length===1 && v.dp.pix[0].status==="cancelado" && v.lancFin[0].linhas.length===1 && dv.alertas.some((a) => a.tipo==="linha_sem_pedido_ativo" && a.pid==="a8") && dv.resumo.linhaSemPedidoAtivo===1, dv.alertas);
  // com comprovante no antigo: fica ativo, marcado, e o detector decide pela evidência
  let w = pedir(base(), {pid:"c8", valor:1188, anexo:{nome:"pago.jpg", dados:"/api/arquivo/ar_pago.jpg"}});
  w = reducer(w, {type:"REP_PAG", op:"remover", kitId:"K8", pid:"c8", ctx:{vendas:2000, aPagar:1200, pagos:[]}});
  const c8 = w.dp.pix.find((x) => x.pid==="c8");
  t("trocou COM comprovante: o pedido antigo continua ativo e ganha a marca \"pagamentoExcluido\" (histórico de substituição)", !!c8 && c8.status==="fila" && !!c8.pagamentoExcluido && c8.historico.length===1, c8);
  const w2 = reducer(w, {type:"REP_PAG", op:"remover", kitId:"K8", pid:"c8", ctx:{vendas:2000, aPagar:1200, pagos:[]}});
  t("remover de novo (clique duplo) não repete a marca nem o histórico", J(w2.dp.pix.find((x) => x.pid==="c8"))===J(c8));
  let wMesmo = pedir(w, {pid:"d8", valor:1200, anexo:{nome:"pago.jpg", dados:"/api/arquivo/ar_pago.jpg"}, acima:true});
  d = detectarSubstituidos(pagDaTela(wMesmo));
  t("o pagamento novo usa o MESMO arquivo: o antigo é candidato (excluído + mesmo comprovante)", d.candidatos.length===1 && d.candidatos[0].pedidoId==="rc8" && cods(d.candidatos[0], "evidencias")==="excluido,mesmo_comprovante", d.candidatos.concat(d.bloqueados));
  let wOutro = pedir(w, {pid:"e8", valor:1200, anexo:{nome:"outro.jpg", dados:"/api/arquivo/ar_outro.jpg"}, acima:true});
  d = detectarSubstituidos(pagDaTela(wOutro));
  t("o pagamento novo usa OUTRO arquivo: o antigo fica bloqueado (comprovante próprio: pode ser pagamento real)", d.candidatos.length===0 && d.bloqueados.length===1 && /comprovante_proprio/.test(cods(d.bloqueados[0], "impedimentos")), d.bloqueados);
  const pl = planejar(pagDaTela(wMesmo), {agora:10, por:"T"}), ap = aplicar(pagDaTela(wMesmo), pl, {agora:11, por:"T"});
  t("plano aplicado e desfeito sobre o estado da tela: byte a byte", J(desfazer(ap.pag, ap.registro).pag)===J(pagDaTela(wMesmo)) && ap.feitas.length===1);
}

// ─────────────────── 9 ───────────────────
titulo("9) Transação usada mais de uma vez × rateio legítimo");
{
  const a = arq("tx1"), b = arq("tx2"), c = arq("tx3"), c2 = arq("tx3-recorte");
  const pag = monta([
    lfRep("K9", [linha("p9", 728.4, {}, [parte(728.4, {comprovante:a})]), linha("q9", 4, {tipo:"brinde"}, [parte(4, {comprovante:a})])]),
    lfRep("K10", [linha("p10", 410, {}, [parte(410, {comprovante:b, ok:true})])]),
    lfRep("K11", [linha("p11", 410, {}, [parte(410, {comprovante:b})])]),
    lfRep("K12", [linha("p12", 300, {}, [parte(300, {comprovante:c})])]),
    lfRep("K13", [linha("p13", 300, {}, [parte(300, {comprovante:c2})])]),
    lfRep("K14", [linha("p14", 50, {}, [parte(50, {comprovante:arq("so-um")})])])], []);
  const leit = {"ar_tx1.jpg":{txid:"E111", valorCent:73240}, "ar_tx2.jpg":{txid:"E222", valorCent:41000}, "ar_tx3.jpg":{txid:"E333", valorCent:30000}, "ar_tx3-recorte.jpg":{txid:"E333", valorCent:30000}};
  const r = transacoesReutilizadas(pag, leit), de = (tx) => r.filter((g) => g.chaveTx==="tx:"+tx)[0];
  t("R$ 728,40 + R$ 4,00 no mesmo comprovante de R$ 732,40: rateio exato, um único recebimento", de("E111").situacao==="rateio" && de("E111").somaCent===73240 && de("E111").partes.length===2 && de("E111").acertos===1, de("E111"));
  t("o mesmo Pix de R$ 410,00 em dois acertos: transação reutilizada (os dois ficam preservados, sinalizados)", de("E222").situacao==="reutilizada" && de("E222").acertos===2 && de("E222").somaCent===82000 && de("E222").lidoCent===41000, de("E222"));
  t("arquivos diferentes da MESMA transação (recorte, reenvio) se juntam pelo ID da transação", !!de("E333") && de("E333").arquivos.length===2 && de("E333").situacao==="reutilizada");
  t("comprovante usado uma vez só não entra na lista", r.length===3);
  const pagEx = copia(pag); pagEx.lf_LFR_PK10.linhas[0].partes[0].extras = [{nome:"segundo-pix.jpg", url:"/api/arquivo/ar_segundo.jpg", rep:true}];
  t("parte com outro arquivo juntado (pagou em dois Pix): não afirma reutilização; fica \"varios_comprovantes\" para conferir", transacoesReutilizadas(pagEx, leit).filter((g) => g.chaveTx==="tx:E222")[0].situacao==="varios_comprovantes");
  const pagMenor = copia(pag); pagMenor.lf_LFR_PK9.linhas[1].partes[0].valor = 3;
  t("soma das partes abaixo do valor lido: \"parcial\" (sobra a explicar), nunca rateio", transacoesReutilizadas(pagMenor, leit).filter((g) => g.chaveTx==="tx:E111")[0].situacao==="parcial");
  const sem = transacoesReutilizadas(pag, {});
  t("sem a leitura do comprovante não decide: \"sem_leitura\" (campo ausente é desconhecido)", sem.length===2 && sem.every((g) => g.situacao==="sem_leitura"), sem.map((g) => g.situacao));
}

// ─────────────────── 10 ───────────────────
titulo("10) Propriedades (400 estados sorteados com semente fixa)");
{
  let semente = 20261220; const rnd = () => { semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0; return semente / 4294967296; };
  const um = (l) => l[Math.floor(rnd()*l.length)], sim = (p) => rnd() < p;
  const gera = (n) => { const lfs = [], dps = [];
    for(let k = 0; k < 1 + Math.floor(rnd()*4); k++){ const kit = "G"+n+"_"+k, devido = Math.round((200 + rnd()*1800)*100)/100, linhas = [], qtd = 1 + Math.floor(rnd()*3), retirados = {};
      for(let i = 0; i < qtd; i++){ const pid = "p"+n+"_"+k+"_"+i, valor = i===0 ? devido : Math.round((10 + rnd()*900)*100)/100, comLinha = i===0 ? sim(0.9) : sim(0.5), comp = sim(0.5) ? arq(um(["c"+n+k, "x"+i, "y"+n])) : null;
        const extra = {}; if(sim(0.15)) extra.recebimentos = [{id:"rc", valor:1}]; if(sim(0.1)) extra.corr = {orig:1}; if(sim(0.1)) extra.juntadoA = "r"+um(["a", "b"]); if(sim(0.1)) extra.uni = {gid:"g"}; if(sim(0.1)) extra.parcelas = 3; if(sim(0.15)) extra.comprovante = {nome:(comp || arq("z"+i)).nome}; if(sim(0.1)) extra.status = um(["fila", "cancelado"]); if(sim(0.1)) extra.semDirecionamento = true;
        if(comLinha) linhas.push(linha(pid, valor, {}, [parte(valor, {comprovante:comp, ok:sim(0.4), conc:sim(0.1) ? {titulo:"T"} : undefined})])); else if(sim(0.4)) retirados[pid] = 5;
        dps.push(ped(kit, pid, valor, devido, Object.assign({recebidoEm:1000 + i*10}, extra))); }
      if(linhas.length) lfs.push(lfRep(kit, linhas, Object.assign({conferido:sim(0.3), vendas:777}, Object.keys(retirados).length ? {edAcerto:{hist:[], retirados}} : {}))); }
    return monta(lfs, dps); };
  let N = 0, comAcao = 0, acoes = 0, fReversao = 0, fIdem = 0, fLinhas = 0, fConc = 0, fFora = 0, fImp = 0, fEntrada = 0, fRede = 0;
  for(let n = 0; n < 400; n++){ const pag = gera(n), antes = J(pag), pl = planejar(pag, {agora:50, por:"P"}), r = aplicar(pag, pl, {agora:60, por:"P"}); N++;
    if(pl.acoes.length){ comAcao++; acoes += pl.acoes.length; }
    if(J(pag)!==antes) fEntrada++;
    if(J(desfazer(r.pag, r.registro).pag)!==antes) fReversao++;
    if(J(aplicar(r.pag, pl, {agora:70, por:"Q"}).pag)!==J(r.pag)) fIdem++;
    const tocadas = {}; pl.acoes.forEach((a) => { tocadas[a.chave] = 1; if(a.lfChave) tocadas[a.lfChave] = 1; });
    Object.keys(pag).forEach((k) => { if(!tocadas[k] && J(pag[k])!==J(r.pag[k])) fFora++;
      if(/^lf_/.test(k)){ if(J(pag[k].linhas)!==J(r.pag[k].linhas) || pag[k].conferido!==r.pag[k].conferido || pag[k].vendas!==r.pag[k].vendas) fLinhas++; }
      else if(pag[k].valor!==r.pag[k].valor || pag[k].aPagar!==r.pag[k].aPagar || pag[k].vendas!==r.pag[k].vendas) fLinhas++; });
    pl.acoes.forEach((a) => { const x = pag[a.chave], l = pag[a.lfChave || ("lf_LFR_P"+x.kitId)];
      if(l && l.linhas.some((q) => q.pid===x.pid)) fConc++;                       // candidato nunca tem linha (logo nunca tem parte conciliada, confirmada, venda, comissão ou desconto dele)
      if((x.recebimentos||[]).length || x.corr || x.uni || Number(x.parcelas)>1 || !/^(fila|direcionado|agendamento)$/.test(x.status)) fImp++; });
    if(planejar(r.pag, {agora:80, por:"P"}).acoes.some((a) => pl.acoes.some((b) => b.id===a.id))) fRede++; }
  t(N+" estados; "+comAcao+" com ação ("+acoes+" ações): aplicar + desfazer = original byte a byte", fReversao===0 && comAcao>30, {fReversao, comAcao});
  t("aplicar duas vezes = uma, em todos", fIdem===0, fIdem);
  t("planejar e aplicar nunca mudam a entrada", fEntrada===0, fEntrada);
  t("nenhuma chave fora do plano muda", fFora===0, fFora);
  t("linhas, partes, conferido, valor, venda e \"a pagar\" nunca mudam", fLinhas===0, fLinhas);
  t("nenhuma ação toca pedido que tem linha no lançamento (parte conciliada ou confirmada nunca é alcançada)", fConc===0, fConc);
  t("nenhuma ação em pedido com recebimento, correção, agrupamento, parcelas ou já cancelado", fImp===0, fImp);
  t("a mesma ação não é proposta de novo depois de aplicada", fRede===0, fRede);
}

console.log("\nPEDIDOS SUBSTITUÍDOS: "+ok+" ok, "+falhou+" FALHOU");
process.exit(falhou ? 1 : 0);
