// TESTE: integridade de fila, etapas e edição do Direcionar (20/12/2026, rodada DIRECIONAR, tabela da seção 5 da missão).
// Roda contra o domínio DE VERDADE: reducer da tela (state/reducer.js), dpReduz (domain/direcionar-pix.js), etapas (domain/etapa-fila.js, comprovante-vinculo.js,
// etapas-direcionar.js, rep-creditos.js) e o detector (domain/pedidos-substituidos.js). Dado FICTÍCIO. Não toca em banco nem em servidor.
// LACUNA = defeito reproduzido cuja causa está em arquivo de outra frente: fica registrado aqui e no relatório; no dia em que for corrigido a linha vira "ok" sozinha.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-integridade-etapas.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { etapaPedido, etapaEfetiva, etapaPedidoFila, linhasAConfirmar, pedidoSemLinha } = await jiti.import("@/apps/montagem/domain/etapa-fila");
const { dpPreviaAuto, saldoPedido, vivos, rotuloDestinoConta } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const { situacaoComprovantes, partesSemComprovante } = await jiti.import("@/apps/montagem/domain/comprovante-vinculo");
const { etapasDirecionar, partesDe } = await jiti.import("@/apps/montagem/domain/etapas-direcionar");
const { estadoPagRep } = await jiti.import("@/apps/montagem/domain/pagamento-rep");
const { trocarPrincipal } = await jiti.import("@/apps/montagem/domain/comprovantes-rep");
const { aplicarComprovanteDirecao } = await jiti.import("@/apps/montagem/domain/comprovantes-direcao").catch(() => ({}));
const { transacoesReutilizadas, detectarSubstituidos, pagDaTela } = await jiti.import("@/apps/montagem/domain/pedidos-substituidos");

let ok = 0, falhou = 0, lacunas = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  ok      "+n); } else { falhou++; console.log("  FALHOU  "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)) : "")); } };
const lacuna = (n, aberta, onde) => { if(aberta){ lacunas++; console.log("  LACUNA  "+n+" ["+onde+"]"); } else { ok++; console.log("  ok      (lacuna fechada) "+n); } };
const titulo = (x) => console.log("\n"+x);
const copia = (v) => JSON.parse(JSON.stringify(v));
const J = (v) => JSON.stringify(v);

// ── estado fictício da tela ──
const DEST = [{id:"D34", nome:"CNPJ 34 · Loja Teste", tipo:"CNPJ", cnpjId:"34", ativo:true}, {id:"D59", nome:"CNPJ 59 · Outra Loja", tipo:"CNPJ", cnpjId:"59", ativo:true}];
const base = () => ({usuario:"Financeiro", dp:{pix:[], kits:[], regras:[], contasRep:{}, contasRepExtra:{}}, lancFin:[], acertosConsignado:[], px:{}, cp:{destinos:copia(DEST), orientacoes:[], lanc:[]}, aviso:null});
const pedir = (s, o) => reducer(s, Object.assign({type:"REP_PAG", op:"pedir", kitId:"K1", rev:"Cliente Ficticia", rep:"Rep Teste", pid:"p1", forma:"pix", valor:500, parcelas:1, ctx:{vendas:1500, aPagar:500, pagos:[]}}, o));
const DP = (s, a) => reducer(s, Object.assign({type:"DP", por:"Financeiro"}, a));
const lfDe = (s, id) => (s.lancFin||[]).find((x) => x.id===id);
const pix = (s, id) => ((s.dp && s.dp.pix)||[]).find((x) => x.id===id);
const direciona = (s, id, divs) => DP(DP(s, {op:"divisao", id, divisoes:divs}), {op:"confirma", id});
const confirmaLinha = (s, lfId, i) => reducer(s, {type:"FIN_LINHA", id:lfId, i, patch:{partes:lfDe(s, lfId).linhas[i].partes.map((p) => Object.assign({}, p, {ok:true, confPor:"Financeiro", confEm:1}))}, por:"Financeiro"});
const anexo = (n) => ({nome:n+".jpg", dados:"/api/arquivo/ar_"+n+".jpg"});
const etapa = (s, id) => { const x = pix(s, id), l = x.internoId ? (s.lancFin||[]).find((q) => q.internoId===x.internoId) : lfDe(s, "LFR_P"+x.kitId); return etapaEfetiva(x, l, {previa:x.pid ? null : dpPreviaAuto(x)}); };

// ─────────────────── 1 ───────────────────
titulo("1) Solicitar: clique duplo = uma solicitação");
{
  let s = pedir(pedir(pedir(base())));
  t("representante: o mesmo pedido 3 vezes = 1 pedido, 1 lançamento, 1 linha, valor solicitado certo", s.dp.pix.length===1 && s.lancFin.length===1 && s.lancFin[0].linhas.length===1 && s.dp.pix[0].valor===500 && s.dp.pix[0].status==="fila", s.dp.pix.length);
  const s2 = pedir(s, {pid:"p2"});
  t("representante: pedido repetido com outro código e o mesmo valor não passa do total do acerto", s2.dp.pix.length===1 && s2.lancFin[0].linhas.length===1 && !!s2.aviso, s2.dp.pix.length);
  const int0 = () => Object.assign(base(), {internos:[{id:"I1", nome:"Cliente Interna"}], lancFin:[{id:"LFI1", internoId:"I1", nome:"Cliente Interna", finalizado:false, conferido:false, linhas:[{tipo:"pagamento", forma:"pix", valor:1000, isento:false, partes:[{descricao:"", valor:1000, comprovante:null, ok:false}]}]}]});
  const pedeInt = (st) => DP(st, {op:"int_pedir", internoId:"I1", nome:"Cliente Interna", atendente:"Atendente Teste", vendas:3000, aPagar:1000, abertas:[{forma:"pix", valor:1000, linha:0}], pagos:[]});
  const n = pedeInt(pedeInt(int0()));
  t("atendimento interno (sem pid): enviar duas vezes = 1 pedido, identidade pelo internoId e pelas posições", n.dp.pix.length===1 && n.dp.pix[0].id==="PII1" && n.dp.pix[0].internoId==="I1" && !n.dp.pix[0].pid && J(n.dp.pix[0].linhas)==="[0]" && n.dp.pix[0].valor===1000);
  t("atendimento interno: a hora de chegada não muda no reenvio (a fila não reordena)", n.dp.pix[0].recebidoEm===pedeInt(int0()).dp.pix[0].recebidoEm || Math.abs(n.dp.pix[0].recebidoEm-pedeInt(int0()).dp.pix[0].recebidoEm)<2000);
}

// ─────────────────── 2 ───────────────────
titulo("2) Direcionar: uma instrução atual, com valor e destino certos");
{
  let s = direciona(pedir(base()), "rp1", [{destinoId:"D34", valor:500, via:"pix", conta:"Banco Teste"}]);
  const p1 = () => lfDe(s, "LFR_PK1").linhas[0].partes;
  t("direcionar: pedido direcionado, uma divisão, uma parte com a conta e o valor", pix(s, "rp1").status==="direcionado" && pix(s, "rp1").divisoes.length===1 && p1().length===1 && /CNPJ 34/.test(p1()[0].descricao) && p1()[0].valor===500 && p1()[0].ok===false);
  t("a representante vê a conta (instrução atual) e o pagamento ainda não está pago", (() => { const e = estadoPagRep(s.lancFin, "K1", "p1"); return e && !e.aguardando && e.valores.length===1 && e.valores[0]===500 && !e.pago; })());
  t("etapa coerente: Direcionados (1), nunca Confirmados sem confirmação", etapa(s, "rp1")===1, etapa(s, "rp1"));
  s = DP(DP(s, {op:"confirma", id:"rp1"}), {op:"confirma", id:"rp1"});
  t("confirmar o direcionamento de novo (clique duplo) não duplica divisão nem parte", pix(s, "rp1").divisoes.length===1 && p1().length===1);
  s = DP(s, {op:"reabre", id:"rp1"});
  s = direciona(s, "rp1", [{destinoId:"D59", valor:500, via:"pix", conta:"Banco Novo"}]);
  t("corrigir a conta (reabrir e direcionar de novo): a instrução antiga é invalidada; fica UMA parte, da conta nova", p1().length===1 && /CNPJ 59/.test(p1()[0].descricao) && !/CNPJ 34/.test(p1()[0].descricao) && pix(s, "rp1").divisoes.length===1 && pix(s, "rp1").divisoes[0].destinoId==="D59", p1());
  const rec = DP(s, {op:"divisao", id:"rp1", divisoes:[{destinoId:"D34", valor:300, via:"pix"}]});
  t("soma dos destinos diferente do valor: o direcionamento é recusado e nada muda", (() => { const r = DP(DP(DP(pedir(base()), {op:"divisao", id:"rp1", divisoes:[{destinoId:"D34", valor:300, via:"pix"}]}), {op:"confirma", id:"rp1"}), {op:"confirma", id:"rp1"}); return pix(r, "rp1").status==="fila" && lfDe(r, "LFR_PK1").linhas[0].partes[0].descricao===""; })(), pix(rec, "rp1").status);
  t("rótulo \"destino · conta\" não repete o mesmo texto", rotuloDestinoConta("Banco Ficticio PJ", "Banco Ficticio PJ")==="Banco Ficticio PJ" && rotuloDestinoConta("CNPJ 34 · Loja Teste", "Banco Teste")==="CNPJ 34 · Loja Teste · Banco Teste" && rotuloDestinoConta("CNPJ 34 · Loja · Banco Teste", "banco teste")==="CNPJ 34 · Loja · Banco Teste" && rotuloDestinoConta("Loja", "")==="Loja");
  const rep = direciona(pedir(Object.assign(base(), {cp:{destinos:[{id:"DX", nome:"Banco Ficticio PJ", tipo:"CNPJ", cnpjId:"34", ativo:true}], orientacoes:[], lanc:[]}})), "rp1", [{destinoId:"DX", valor:500, via:"pix", conta:"Banco Ficticio PJ"}]);
  lacuna("a parte gravada pelo Direcionar repete o rótulo quando o destino e a conta têm o mesmo nome (\"X · X\")", lfDe(rep, "LFR_PK1").linhas[0].partes[0].descricao==="Banco Ficticio PJ · Banco Ficticio PJ", "state/reducer.js linhas 617 e 632: usar rotuloDestinoConta de domain/direcionar-pix.js");
}

// ─────────────────── 3 ───────────────────
titulo("3) Anexar antes de receber a conta: comprovante disponível, conta a identificar, sem nova cobrança");
{
  let s = pedir(base());
  t("antes do comprovante: Na fila (0)", etapa(s, "rp1")===0);
  s = reducer(s, {type:"REP_PAG", op:"comprovante", kitId:"K1", pid:"p1", anexo:anexo("recibo")});
  const x = pix(s, "rp1"), l = lfDe(s, "LFR_PK1"), sc = situacaoComprovantes(x, l);
  t("o comprovante fica na parte do pagamento e no pedido (recibo enviado)", l.linhas[0].partes[0].comprovante && l.linhas[0].partes[0].comprovante.nome==="recibo.jpg" && x.comprovante && x.comprovante.nome==="recibo.jpg");
  t("vai para Conferência (2) mesmo sem conta; a conta fica \"a identificar\"", etapa(s, "rp1")===2 && sc.todas && sc.semConta===1 && l.linhas[0].partes[0].descricao==="", {et:etapa(s, "rp1"), sc});
  t("sem nova cobrança: continua 1 pedido, 1 linha, mesmo valor, nenhuma divisão criada e nenhuma conta enviada a ela", s.dp.pix.length===1 && l.linhas.length===1 && x.valor===500 && x.divisoes.length===0 && estadoPagRep(s.lancFin, "K1", "p1").aguardando===true && saldoPedido(x).saldo===500);
  t("o comprovante sozinho não confirma nada", l.linhas[0].partes[0].ok===false && l.conferido===false && etapa(s, "rp1")!==3);
  const s2 = pedir(s);
  t("reenviar o pedido depois do comprovante não cria outro pedido nem apaga o arquivo", s2.dp.pix.length===1 && pix(s2, "rp1").comprovante.nome==="recibo.jpg");
  const s3 = direciona(s, "rp1", [{destinoId:"D34", valor:500, via:"pix", conta:"Banco Teste"}]);
  t("o Financeiro identifica a conta depois: a parte ganha a conta e MANTÉM o comprovante (1 parte, sem pedir de novo)", lfDe(s3, "LFR_PK1").linhas[0].partes.length===1 && /CNPJ 34/.test(lfDe(s3, "LFR_PK1").linhas[0].partes[0].descricao) && lfDe(s3, "LFR_PK1").linhas[0].partes[0].comprovante.nome==="recibo.jpg" && etapa(s3, "rp1")===2);
  // já veio com o comprovante no pedido
  const ja = pedir(base(), {anexo:anexo("ja-pago")});
  t("pedido que já chega com o comprovante: Conferência (2), sem passar pela cobrança", etapa(ja, "rp1")===2 && pix(ja, "rp1").comprovante.nome==="ja-pago.jpg", etapa(ja, "rp1"));
}

// ─────────────────── 4 ───────────────────
titulo("4) Trocar anexo: versão nova, leitura velha invalidada só daquela parte, histórico preservado");
{
  let s = pedir(base(), {anexo:anexo("v1")});
  s = pedir(s, {pid:"p2", valor:0.01, acima:true, anexo:anexo("outro")});
  s = reducer(s, {type:"REP_PAG", op:"comprovante", kitId:"K1", pid:"p1", anexo:anexo("v2")});
  const l = lfDe(s, "LFR_PK1"), q1 = l.linhas.find((q) => q.pid==="p1").partes[0], q2 = l.linhas.find((q) => q.pid==="p2").partes[0];
  t("o arquivo novo entra no pagamento certo e o pedido mostra o nome novo", q1.comprovante.nome==="v2.jpg" && pix(s, "rp1").comprovante.nome==="v2.jpg", q1.comprovante);
  t("o outro pagamento do mesmo acerto não é tocado", q2.comprovante.nome==="outro.jpg" && pix(s, "rp2").comprovante.nome==="outro.jpg");
  t("o arquivo trocado fica registrado (trocaDe) para o servidor guardar o histórico", Array.isArray(q1.comprovante.trocaDe) && q1.comprovante.trocaDe.some((z) => /v1/.test(z)), q1.comprovante);
  t("situação volta a \"em análise\": Conferência (2), não confirmado", etapa(s, "rp1")===2 && q1.ok===false);
  // no servidor: a troca guarda o histórico (compTrocas) e não mexe em parte confirmada
  const linha = {pid:"p9", tipo:"pagamento", forma:"pix", valor:500, enviada:true, partes:[{descricao:"CNPJ 34 · Loja Teste · Banco Teste", valor:300, ok:false, comprovante:{nome:"v1.jpg", url:"/api/arquivo/ar_v1.jpg"}, iaConta:{em:1, por:"Robô", n:1, arq:"ar_v1.jpg"}}, {descricao:"CNPJ 59 · Outra Loja", valor:200, ok:false, comprovante:{nome:"fixo.jpg", url:"/api/arquivo/ar_fixo.jpg"}, iaConta:{em:1, por:"Robô", n:1, arq:"ar_fixo.jpg"}}]};
  const r = trocarPrincipal(linha, {nome:"v2.jpg", url:"/api/arquivo/ar_v2.jpg", trocaDe:["/api/arquivo/ar_v1.jpg"]}, {dp:{status:"direcionado"}, servidor:true, ts:77, por:"rep:teste"});
  t("servidor: a parte não confirmada recebe o arquivo novo e o histórico da troca (de, para, quem, quando)", r.l.partes[0].comprovante.url==="/api/arquivo/ar_v2.jpg" && r.l.partes[0].compTrocas.length===1 && r.l.partes[0].compTrocas[0].de.url==="/api/arquivo/ar_v1.jpg" && r.l.partes[0].compTrocas[0].ts===77, r.l.partes[0]);
  t("servidor: a outra parte da mesma linha (outro arquivo) NÃO muda: nem o arquivo, nem a leitura dela", J(r.l.partes[1])===J(linha.partes[1]) && r.de.url==="/api/arquivo/ar_v1.jpg");
  const comOk = copia(linha); comOk.partes[1].ok = true; comOk.partes[1].confPor = "Financeiro";
  const rOk = trocarPrincipal(comOk, {nome:"v2.jpg", url:"/api/arquivo/ar_v2.jpg", trocaDe:["/api/arquivo/ar_v1.jpg"]}, {dp:{status:"direcionado"}, servidor:true, ts:78, por:"rep:teste"});
  t("servidor: linha que já tem parte confirmada não aceita troca (nada muda; o arquivo novo entra como comprovante a mais, por outro caminho)", J(rOk.l)===J(comOk) && rOk.de===null);
  const tardio = trocarPrincipal(linha, {nome:"v0.jpg", url:"/api/arquivo/ar_v0.jpg"}, {dp:{status:"direcionado"}, servidor:true, ts:79, por:"rep:teste"});
  t("servidor: tela atrasada que reenvia um arquivo sem dizer o que ele substitui não passa por cima do atual", J(tardio.l)===J(linha) && tardio.de===null);
  lacuna("a conta que o robô leu do arquivo ANTIGO (iaConta.arq) continua na parte depois da troca: a leitura velha não é invalidada", !!r.l.partes[0].iaConta && r.l.partes[0].iaConta.arq==="ar_v1.jpg", "domain/comprovantes-rep.js trocarPrincipal (tirar iaConta/ia quando o arquivo muda) e domain/robo-comprovantes.js linha 78 (pular só se iaConta.arq for o arquivo atual)");
}

// ─────────────────── 5 ───────────────────
titulo("5) Corrigir, cancelar ou reabrir: efeito único, com autoria");
{
  let s = pedir(base());
  const c1 = DP(s, {op:"cancelar", id:"rp1", motivo:"pedido errado"}), c2 = DP(c1, {op:"cancelar", id:"rp1", motivo:"pedido errado"});
  t("cancelar: o pedido fica no histórico (não some), com motivo, autor e hora", pix(c1, "rp1").status==="cancelado" && pix(c1, "rp1").canceladoPor==="Financeiro" && pix(c1, "rp1").motivoCancelamento==="pedido errado" && pix(c1, "rp1").historico.length===1 && pix(c1, "rp1").canceladoEm>0);
  t("cancelar duas vezes: a segunda é recusada; um registro só no histórico", pix(c2, "rp1").historico.length===1 && pix(c2, "rp1").canceladoEm===pix(c1, "rp1").canceladoEm);
  t("cancelar tira a linha dos pagamentos do acerto e a guarda em \"cancelados\" (não conta como recebido)", !lfDe(c1, "LFR_PK1") || (lfDe(c1, "LFR_PK1").linhas.length===0 && (lfDe(c1, "LFR_PK1").cancelados||[]).length===1), lfDe(c1, "LFR_PK1"));
  t("cancelar sem motivo é recusado", pix(DP(s, {op:"cancelar", id:"rp1", motivo:"  "}), "rp1").status==="fila");
  const d = direciona(s, "rp1", [{destinoId:"D34", valor:500, via:"pix", conta:"Banco Teste"}]);
  t("pedido já direcionado não é cancelado direto (precisa reabrir): efeito único e explícito", pix(DP(d, {op:"cancelar", id:"rp1", motivo:"x"}), "rp1").status==="direcionado");
  const r1 = DP(d, {op:"reabre", id:"rp1"}), r2 = DP(r1, {op:"reabre", id:"rp1"});
  t("reabrir: volta para a fila uma vez; reabrir de novo não cria nada", pix(r1, "rp1").status==="fila" && pix(r2, "rp1").status==="fila" && r2.dp.pix.length===1 && lfDe(r2, "LFR_PK1").linhas.length===1 && lfDe(r2, "LFR_PK1").linhas[0].partes.length===1);
  t("reabrir tira quem tinha direcionado (a instrução antiga deixa de valer como confirmada)", !pix(r1, "rp1").confirmadoPor && !pix(r1, "rp1").confirmadoEm && pix(r1, "rp1").filaDesde>0);
  const m = DP(d, {op:"etapa_manual", id:"rp1", et:2, de:1});
  t("mover etapa à mão: guarda quem, quando e de onde; não confirma nem dá baixa", pix(m, "rp1").etapaManual.et===2 && pix(m, "rp1").etapaManual.por==="Financeiro" && pix(m, "rp1").historico.length===1 && etapa(m, "rp1")===2 && lfDe(m, "LFR_PK1").linhas[0].partes[0].ok===false && lfDe(m, "LFR_PK1").conferido===false);
  t("etapa inválida (Confirmados à mão) é recusada", !pix(DP(d, {op:"etapa_manual", id:"rp1", et:3}), "rp1").etapaManual);
  // troca feita pela representante: o antigo nunca some
  const tr = reducer(d, {type:"REP_PAG", op:"remover", kitId:"K1", pid:"p1", ctx:{vendas:1500, aPagar:500, pagos:[]}});
  t("representante exclui pagamento já direcionado e sem comprovante: o pedido fica cancelado com histórico (antes sumia sem registro)", !!pix(tr, "rp1") && pix(tr, "rp1").status==="cancelado" && pix(tr, "rp1").divisoes.length===0 && pix(tr, "rp1").historico[0].antes.status==="direcionado" && pix(tr, "rp1").historico[0].antes.divisoes.length===1, pix(tr, "rp1"));
}

// ─────────────────── 6 ───────────────────
titulo("6) Confirmar: só a parte comprovada avança; acerto completo só quando cabível");
{
  let s = pedir(base(), {valor:300, ctx:{vendas:1500, aPagar:500, pagos:[]}, anexo:anexo("c1")});
  s = pedir(s, {pid:"p2", valor:200, ctx:{vendas:1500, aPagar:500, pagos:[]}});
  s = direciona(s, "rp1", [{destinoId:"D34", valor:300, via:"pix", conta:"Banco Teste"}]);
  s = direciona(s, "rp2", [{destinoId:"D34", valor:200, via:"pix", conta:"Banco Teste"}]);
  const L = () => lfDe(s, "LFR_PK1"), i1 = () => L().linhas.findIndex((q) => q.pid==="p1"), i2 = () => L().linhas.findIndex((q) => q.pid==="p2");
  t("antes: pagamento com comprovante em Conferência (2); sem comprovante em Direcionados (1)", etapa(s, "rp1")===2 && etapa(s, "rp2")===1, [etapa(s, "rp1"), etapa(s, "rp2")]);
  t("\"confirmar\" do primeiro pedido só alcança a linha dele", J(linhasAConfirmar(pix(s, "rp1"), L()))===J([i1()]) && J(linhasAConfirmar(pix(s, "rp2"), L()))===J([i2()]));
  t("a linha sem comprovante é barrada no confirmar (falta comprovante válido)", partesSemComprovante(L().linhas[i2()]).length===1 && partesSemComprovante(L().linhas[i1()]).length===0);
  s = confirmaLinha(s, "LFR_PK1", i1());
  const edP = () => etapasDirecionar({dp:s.dp.pix, lancFin:s.lancFin});
  t("confirmada a primeira: a parte dela fica Confirmada (ok, etapa 3 do pagamento) e a outra NÃO se move", L().linhas[i1()].partes[0].ok===true && edP()["rp1#0"].et===3 && edP()["rp2#0"].et<3 && etapa(s, "rp2")===1 && L().linhas[i2()].partes[0].ok===false && !L().linhas[i2()].partes[0].comprovante, [edP()["rp1#0"], edP()["rp2#0"], etapa(s, "rp2")]);
  t("o pedido confirmado não volta de etapa; o ACERTO continua na primeira etapa pendente (Direcionados), nunca em Confirmados", etapa(s, "rp1")>=2 && Math.min(etapa(s, "rp1"), etapa(s, "rp2"))===1, [etapa(s, "rp1"), etapa(s, "rp2")]);
  t("o acerto NÃO fica conferido com pagamento pendente (saldo restante visível)", L().conferido===false && estadoPagRep(s.lancFin, "K1", "p2").pago===false && estadoPagRep(s.lancFin, "K1", "p1").pago===true);
  t("confirmar a mesma linha de novo não muda nada além do carimbo", (() => { const again = confirmaLinha(s, "LFR_PK1", i1()); return J(lfDe(again, "LFR_PK1").linhas)===J(L().linhas) && lfDe(again, "LFR_PK1").conferido===false; })());
  s = reducer(s, {type:"REP_PAG", op:"comprovante", kitId:"K1", pid:"p2", anexo:anexo("c2")});
  s = confirmaLinha(s, "LFR_PK1", i2());
  t("confirmadas as duas: só agora o acerto fica conferido e os dois pedidos em Confirmados", L().conferido===true && etapa(s, "rp1")===3 && etapa(s, "rp2")===3);
  // pagamento dividido em duas contas: cada parte por si na visão das etapas do pagamento
  let v = direciona(pedir(base()), "rp1", [{destinoId:"D34", valor:300, via:"pix", conta:"Banco Teste"}, {destinoId:"D59", valor:200, via:"pix", conta:"Banco Novo"}]);
  const lv = lfDe(v, "LFR_PK1"); lv.linhas[0].partes[0] = Object.assign({}, lv.linhas[0].partes[0], {comprovante:{nome:"a.jpg", url:"/api/arquivo/ar_a.jpg"}, ok:true});
  const ed = etapasDirecionar({dp:v.dp.pix, lancFin:v.lancFin});
  t("Pix dividido: a parte confirmada fica em Confirmado (3) e a outra NÃO, cada uma com o seu valor", ed["rp1#0"].et===3 && ed["rp1#1"].et<3 && ed["rp1#0"].valor===300 && ed["rp1#1"].valor===200, ed);
  t("Pix dividido: com uma parte sem comprovante o pedido não vai para Conferência nem Confirmados no Direcionar", etapa(v, "rp1")===1, etapa(v, "rp1"));
  lacuna("parte de representante direcionada e SEM comprovante: o Resumo de pagamentos mostra Conferência (2) e o Direcionar mostra Direcionados (1)", ed["rp1#1"].et===2, "domain/rep-creditos.js etapaParte: a regra do lançamento antigo (etapaComprovantes + finalizado) vale para todo lançamento de representante, que nasce com as duas marcas; a tela (DirecionarPix.js linha 635) só a aplica a atendimento interno e parte automática");
}

// ─────────────────── 7 ───────────────────
titulo("7) Pedido sem linha no lançamento não herda a confirmação do acerto");
{
  const lf = {id:"LFR_PK7", origem:"rep", pedidoRep:"K7", finalizado:true, etapaComprovantes:true, conferido:true, linhas:[{tipo:"pagamento", forma:"pix", valor:1200, isento:false, pid:"novo", partes:[{descricao:"CNPJ 34 · Loja Teste", valor:1200, ok:true, comprovante:{nome:"n.jpg", url:"/api/arquivo/ar_n.jpg"}}]}]};
  const ped = (pid, o) => Object.assign({id:"r"+pid, origem:"rep", kitId:"K7", pid, valor:1188, aPagar:1200, pagos:[], status:"direcionado", divisoes:[], forma:"pix"}, o);
  t("pedido com linha confirmada: Confirmados (3)", etapaPedido(ped("novo", {valor:1200}), lf)===3);
  t("pedido direcionado SEM linha em acerto conferido: não é Confirmados", etapaPedido(ped("velho"), lf)!==3, etapaPedido(ped("velho"), lf));
  t("pedido \"já pago\" (sem direcionamento) SEM linha em acerto conferido: não é Confirmados", etapaPedido(ped("velho", {semDirecionamento:true, comprovante:{nome:"n.jpg"}}), lf)!==3);
  t("pedido NA FILA sem linha em acerto conferido: não é Confirmados (antes da correção de 20/12 virava 3)", etapaPedidoFila(ped("velho", {status:"fila"}), lf, null)!==3 && etapaPedido(ped("velho", {status:"fila"}), lf)===0, etapaPedidoFila(ped("velho", {status:"fila"}), lf, null));
  t("etapa à mão não transforma pedido sem linha em Confirmados", etapaEfetiva(ped("velho", {etapaManual:{et:2}}), lf)===2);
  t("\"confirmar\" não alcança nenhuma linha por um pedido sem linha", linhasAConfirmar(ped("velho"), lf).length===0 && pedidoSemLinha(ped("velho"), lf)===true && pedidoSemLinha(ped("novo"), lf)===false);
  const lfI = {id:"LFI7", internoId:"I7", finalizado:true, conferido:true, linhas:[{tipo:"pagamento", forma:"dinheiro", valor:100, isento:false, partes:[{descricao:"Dinheiro", valor:100, ok:true}]}]};
  t("atendimento interno: pedido cujas posições não existem mais no lançamento não herda o Confirmado", etapaPedido({id:"PII7", origem:"interno", internoId:"I7", linhas:[3], partes:[{forma:"pix", valor:50}], valor:50, status:"direcionado", divisoes:[]}, lfI)!==3 && etapaPedido({id:"PII7", origem:"interno", internoId:"I7", linhas:[3], partes:[{forma:"pix", valor:50}], valor:50, status:"fila", divisoes:[]}, lfI)!==3);
  const d = detectarSubstituidos({lf_LFR_PK7:lf, dp_rvelho:ped("velho", {recebidoEm:1}), dp_rnovo:ped("novo", {valor:1200, recebidoEm:2, comprovante:{nome:"n.jpg"}})}, {destinos:DEST, lancPorOrigem:{}, ledgerFF:{}});
  t("o detector aponta o falso Confirmado e propõe o pedido antigo como candidato", d.resumo.falsoConfirmado===1 && d.candidatos.length===1 && d.candidatos[0].pedidoId==="rvelho");
  const ed = etapasDirecionar({dp:[ped("velho", {divisoes:[{destinoId:"D34", valor:1188, conta:"Banco Teste"}]})], lancFin:[lf]});
  lacuna("no Resumo de pagamentos (etapasDirecionar) o pedido sem linha ainda herda o Confirmado (3) do acerto conferido", ed["rvelho#0"] && ed["rvelho#0"].et===3, "domain/etapas-direcionar.js etapasDirecionar e domain/rep-creditos.js etapaParte: não passar o lançamento quando pedidoSemLinha(p, lf)");
}

// ─────────────────── 8 ───────────────────
titulo("8) Atendimento interno sem pid: confirmar um pagamento não marca os outros");
{
  // caso fictício: Pix + dinheiro + diferença do brinde de R$ 8,00 (isenção elegível)
  const ini = () => Object.assign(base(), {internos:[{id:"I8", nome:"Cliente Interna"}], lancFin:[{id:"LFI8", internoId:"I8", nome:"Cliente Interna", finalizado:false, conferido:false, linhas:[
    {tipo:"pagamento", forma:"pix", valor:1500, isento:false, partes:[{descricao:"", valor:1500, comprovante:null, ok:false}]},
    {tipo:"pagamento", forma:"dinheiro", valor:300, isento:false, partes:[{descricao:"Dinheiro", valor:300, comprovante:null, ok:false}]},
    {tipo:"brinde", forma:"pix", valor:8, isento:false, partes:[{descricao:"", valor:8, comprovante:null, ok:false}]},
    {tipo:"pagamento", forma:"pix", valor:90, isento:false, partes:[{descricao:"", valor:90, comprovante:null, ok:false}]}]}]});
  const pede = (st, abertas, idPedido) => DP(st, Object.assign({op:"int_pedir", internoId:"I8", nome:"Cliente Interna", atendente:"Atendente Teste", vendas:4000, aPagar:1898, abertas, pagos:[{forma:"dinheiro", valor:300}]}, idPedido ? {idPedido} : {}));
  let s = pede(ini(), [{forma:"pix", valor:1500, linha:0}, {forma:"pix", valor:8, linha:2, brinde:true}]);
  const x = () => pix(s, "PII8"), L = () => s.lancFin[0];
  t("o pedido interno não tem pid; guarda o internoId e as posições das linhas dele (0 e 2)", !x().pid && x().internoId==="I8" && J(x().linhas)==="[0,2]" && x().partes.length===2 && x().partes[1].brinde===true);
  const pv = dpPreviaAuto(x());
  t("isenção do brinde de R$ 8,00 é elegível (até R$ 10,00): a prévia isenta só a parte do brinde e não muda o pedido de verdade", pv.partes[1].forma==="desconto" && pv.partes[1].isenta===true && pv.partes[0].forma==="pix" && pv.partes[0].valor===1500 && vivos(pv.isencoes).length===1 && vivos(x().isencoes).length===0 && x().partes[1].forma==="pix", pv.partes);
  t("\"confirmar\" deste pedido alcança SÓ a linha do Pix dele (0): nem o dinheiro (1), nem o brinde isentável (2), nem o outro Pix (3)", J(linhasAConfirmar(x(), L(), pv))==="[0]", linhasAConfirmar(x(), L(), pv));
  t("sem a prévia, alcança as linhas dele (0 e 2) e nunca as dos outros (1 e 3)", J(linhasAConfirmar(x(), L(), null))==="[0,2]");
  // isenção automática: uma única vez
  const a1 = DP(s, {op:"isenta_brinde_auto", id:"PII8"}), a2 = DP(a1, {op:"isenta_brinde_auto", id:"PII8"}), a3 = DP(a2, {op:"efetiva_isencao", id:"PII8"});
  t("isenção automática do brinde aplicada UMA vez: repetir (robô da chegada, confirmar) não isenta de novo", vivos(pix(a1, "PII8").isencoes).length===1 && vivos(pix(a3, "PII8").isencoes).length===1 && vivos(pix(a3, "PII8").isencoes)[0].valor===8 && pix(a3, "PII8").valor===pix(a1, "PII8").valor, pix(a3, "PII8").isencoes);
  t("isenção não é dinheiro recebido: nenhum recebimento criado; o Pix de R$ 1.500,00 continua devido", vivos(pix(a1, "PII8").recebimentos).length===0 && saldoPedido(pix(a1, "PII8")).saldo===1500, saldoPedido(pix(a1, "PII8")));
  // comprovante no Pix e confirmação só dele
  s = reducer(s, {type:"FIN_LINHA", id:"LFI8", i:0, patch:{partes:[{descricao:"", valor:1500, comprovante:{nome:"pix.jpg", url:"/api/arquivo/ar_pix.jpg"}, ok:false}]}, por:"Atendente Teste"});
  t("comprovante anexado antes da conta: o pedido interno vai para Conferência (2) mesmo sem conta", etapa(s, "PII8")===2, etapa(s, "PII8"));
  const antesOutras = J([L().linhas[1], L().linhas[2], L().linhas[3]]);
  linhasAConfirmar(x(), L(), dpPreviaAuto(x())).forEach((i) => { s = confirmaLinha(s, "LFI8", i); });
  t("confirmada a parte do Pix: dinheiro, brinde e o outro Pix ficam EXATAMENTE como estavam", J([L().linhas[1], L().linhas[2], L().linhas[3]])===antesOutras && L().linhas[0].partes[0].ok===true);
  t("o acerto não fica conferido só por isso (ainda há pagamento pendente)", L().conferido===false);
  // segundo pedido do mesmo atendimento (a linha 3 entrou depois): cada pedido com as linhas dele
  let w = pede(ini(), [{forma:"pix", valor:1500, linha:0}]);
  w = direciona(w, "PII8", [{destinoId:"D34", valor:1500, via:"pix", parte:"pix#0"}]);
  w = pede(w, [{forma:"pix", valor:1500, linha:0}, {forma:"pix", valor:90, linha:3}]);
  const p2 = pix(w, "PII8~2");
  t("linha nova depois do direcionamento vira um segundo pedido (~2) só com a linha dela; o primeiro continua direcionado", !!p2 && p2.status==="fila" && J(p2.linhas)==="[3]" && p2.valor===90 && pix(w, "PII8").status==="direcionado" && J(pix(w, "PII8").linhas)==="[0]");
  const LW = w.lancFin[0];
  t("\"confirmar\" do primeiro não alcança a linha do segundo, e vice-versa", J(linhasAConfirmar(pix(w, "PII8"), LW))==="[0]" && J(linhasAConfirmar(p2, LW))==="[3]");
  t("as partes de cada pedido interno (Resumo de pagamentos) são só as das linhas dele", J(partesDe(pix(w, "PII8"), LW).map((z) => z.k))===J(["LFI8|0.0"]) && J(partesDe(p2, LW).map((z) => z.k))===J(["LFI8|3.0"]));
  let wc = reducer(w, {type:"FIN_LINHA", id:"LFI8", i:0, patch:{partes:LW.linhas[0].partes.map((p) => Object.assign({}, p, {comprovante:{nome:"a.jpg", url:"/api/arquivo/ar_a.jpg"}}))}, por:"Atendente Teste"});
  wc = confirmaLinha(wc, "LFI8", 0);
  t("confirmado o primeiro pedido: o segundo NÃO vira Confirmados", etapa(wc, "PII8~2")!==3 && wc.lancFin[0].linhas[3].partes[0].ok===false, etapa(wc, "PII8~2"));
}

// ─────────────────── 9 ───────────────────
titulo("9) Pix já pago por WhatsApp (pagamento já realizado): registra uma vez, sem nova cobrança");
{
  const hoje = (() => { const n = new Date(); return n.getFullYear()+"-"+String(n.getMonth()+1).padStart(2, "0")+"-"+String(n.getDate()).padStart(2, "0"); })();
  let s = pedir(base());
  const rz = {op:"realizado", id:"rp1", valor:500, data:hoje, destinoId:"D34", conta:"Banco Teste", via:"pix", comprovante:{nome:"whats.jpg", url:"/api/arquivo/ar_whats.jpg"}};
  const r1 = DP(s, rz), x = pix(r1, "rp1"), l = lfDe(r1, "LFR_PK1");
  t("o pagamento fica registrado com valor, data real, conta e comprovante; o pedido sai da fila pelo saldo", vivos(x.recebimentos).length===1 && x.recebimentos[0].valor===500 && x.recebimentos[0].data===hoje && x.status==="direcionado" && x.fechadoPorSaldo===true && saldoPedido(x).saldo===0, x);
  t("a linha do acerto recebe a conta e o comprovante do pagamento já feito (uma parte, não confirmada sozinha)", l.linhas[0].partes.length===1 && /CNPJ 34/.test(l.linhas[0].partes[0].descricao) && l.linhas[0].partes[0].comprovante.nome==="whats.jpg" && l.linhas[0].partes[0].ok===false, l.linhas[0].partes);
  t("etapa: Conferência (2); nunca volta a pedir direcionamento", etapa(r1, "rp1")===2, etapa(r1, "rp1"));
  const r2 = DP(r1, rz);
  t("registrar o mesmo pagamento de novo é recusado: um recebimento só", vivos(pix(r2, "rp1").recebimentos).length===1 && !!r2.aviso);
  t("valor acima do saldo é recusado e nada é registrado", vivos(pix(DP(s, Object.assign({}, rz, {valor:600})), "rp1").recebimentos).length===0);
  const parc = DP(s, Object.assign({}, rz, {valor:200}));
  t("pagamento parcial (a menor): o saldo de R$ 300,00 é conservado e o pedido continua na fila", saldoPedido(pix(parc, "rp1")).saldo===300 && pix(parc, "rp1").status==="fila");
  t("direcionar por cima de pedido com pagamento recebido é recusado (não cobra de novo)", pix(direciona(parc, "rp1", [{destinoId:"D59", valor:500, via:"pix"}]), "rp1").status==="fila");
}

// ─────────────────── 10 ───────────────────
titulo("10) Rateio de uma transação em duas obrigações (R$ 728,40 + R$ 4,00): um único recebimento");
{
  const hoje = (() => { const n = new Date(); return n.getFullYear()+"-"+String(n.getMonth()+1).padStart(2, "0")+"-"+String(n.getDate()).padStart(2, "0"); })();
  let s = pedir(base(), {valor:728.4, ctx:{vendas:2000, aPagar:732.4, pagos:[]}});
  s = pedir(s, {pid:"p2", valor:4, ctx:{vendas:2000, aPagar:732.4, pagos:[]}});
  const comp = {nome:"unico.jpg", url:"/api/arquivo/ar_unico.jpg"};
  const r = DP(s, {op:"realizado", id:"rp1", ids:["rp1", "rp2"], valor:732.4, data:hoje, destinoId:"D34", conta:"Banco Teste", via:"pix", comprovante:comp});
  const a = pix(r, "rp1"), b = pix(r, "rp2");
  t("um Pix de R$ 732,40 dividido exatamente: R$ 728,40 no primeiro e R$ 4,00 no segundo", vivos(a.recebimentos).length===1 && vivos(b.recebimentos).length===1 && a.recebimentos[0].valor===728.4 && b.recebimentos[0].valor===4, [a.recebimentos, b.recebimentos]);
  t("os dois registros são o MESMO recebimento (mesmo grupo, data, conta e comprovante)", a.recebimentos[0].grupo===b.recebimentos[0].grupo && !!a.recebimentos[0].grupo && a.recebimentos[0].data===b.recebimentos[0].data && a.recebimentos[0].comprovante.url===b.recebimentos[0].comprovante.url);
  t("a soma dos rateios é o valor da transação, ao centavo; nenhum centavo criado", Math.round((a.recebimentos[0].valor+b.recebimentos[0].valor)*100)===73240 && saldoPedido(a).saldo===0 && saldoPedido(b).saldo===0);
  const l = lfDe(r, "LFR_PK1"), tr = transacoesReutilizadas(pagDaTela(r), {"ar_unico.jpg":{txid:"E999", valorCent:73240}});
  t("no lançamento: duas linhas, cada uma com a sua obrigação e o mesmo comprovante", l.linhas.length===2 && l.linhas.every((q) => q.partes.length===1 && q.partes[0].comprovante && q.partes[0].comprovante.url===comp.url) && Math.round(l.linhas.reduce((t0, q) => t0+q.valor, 0)*100)===73240, l.linhas.map((q) => q.partes));
  t("a conferência de transação reconhece rateio (um recebimento), não reutilização", tr.length===1 && tr[0].situacao==="rateio" && tr[0].partes.length===2 && tr[0].acertos===1, tr);
  const de = DP(r, {op:"realizado", id:"rp1", ids:["rp1", "rp2"], valor:732.4, data:hoje, destinoId:"D34", conta:"Banco Teste", via:"pix", comprovante:comp});
  t("repetir o registro não cria segundo recebimento", vivos(pix(de, "rp1").recebimentos).length===1 && vivos(pix(de, "rp2").recebimentos).length===1);
}

console.log("\nINTEGRIDADE DE ETAPAS: "+ok+" ok, "+falhou+" FALHOU · "+lacunas+" lacuna(s) registrada(s)");
process.exit(falhou ? 1 : 0);
