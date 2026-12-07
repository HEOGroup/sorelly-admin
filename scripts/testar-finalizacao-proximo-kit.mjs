// TESTE (30/11/2026): finalizar acerto com e sem novo kit, tela Próximo kit (motivo, nova chance, entrega depois) e dívida anterior lançada à mão.
// Tudo em memória, com dados INVENTADOS. Não grava nada. Uso: node scripts/testar-finalizacao-proximo-kit.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { derivarAcerto, novaChanceUsada, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const { faltaDe, pagoDe, dividasAnteriores, totalDividaAnterior } = await jiti.import("@/apps/montagem/domain/comissoes");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer"); const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");
const { pagamentosDoPedido } = await jiti.import("@/apps/montagem/domain/pagamento-rep");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };
const hoje = C.hojeIso(), pg = (v, divida) => Object.assign({forma:"pix", valor:v, data:hoje}, divida!=null ? {divida} : {});
const REV = "Revendedora de teste";
const novoEstado = () => { const s0 = inicial(); return Object.assign({}, s0, {kits:[{id:"KT-A", rev:REV, status:"entregue", remarcacoesLista:[], vendas:[]}, {id:"KT-B", rev:REV, status:"entregue", remarcacoesLista:[], vendas:[]}].concat(s0.kits||[]), acertosConsignado:[]}); };
const registrar = (s, id, form) => { const f = Object.assign({}, FORM_ACERTO_VAZIO, form); return reducer(s, {type:"ACERTO_REGISTRAR", id, vendaBruta:f.vendaBruta, pagamentos:f.pagamentos, formSnapshot:f, assinatura:"ok", regrasLidas:true}); };
const acertoDe = (s, id) => (s.acertosConsignado||[]).find(x => x.kitId===id && x.tipo==="acerto");
const conta = (s, form, extra) => { const k = s.kits.find(x => x.id==="KT-A"); return derivarAcerto(Object.assign({versaoBase:C.versaoDoKit(s, k), modalidade:"padrao", especial:null, vez:0, form:Object.assign({}, FORM_ACERTO_VAZIO, form), condicionais:[], autoPecas:true, dividaAnterior:0}, extra||{})); };

console.log("1) Finalizar SEM novo kit: o acerto grava e não gera entrega nem comissão de entrega");
let s = novoEstado();
s = registrar(s, "KT-A", {vendaBruta:2000, pagamentos:[pg(1500)]});
let a = acertoDe(s, "KT-A");
t("acerto gravado", !!a);
t("kitNovoOk falso (nada foi entregue)", a && a.kitNovoOk===false, a && a.kitNovoOk);
t("sem registro de entrega de kit novo", !(s.acertosConsignado||[]).some(x => x.tipo==="kit_novo_entrega"));
const n0 = s.acertosConsignado.length;
let sx = reducer(s, {type:"KITNOVO_NAO_ENTREGAR", id:"KT-A", motivo:""});
t("motivo vazio não registra", !acertoDe(sx, "KT-A").semNovoKit);
sx = reducer(s, {type:"KITNOVO_NAO_ENTREGAR", id:"KT-A", motivo:"Outro", texto:"  "});
t("'Outro' sem texto não registra", !acertoDe(sx, "KT-A").semNovoKit);
s = reducer(s, {type:"KITNOVO_NAO_ENTREGAR", id:"KT-A", motivo:"Revendedora pediu outro dia", por:"Teste"});
a = acertoDe(s, "KT-A");
t("motivo gravado no acerto", a.semNovoKit && a.semNovoKit.motivo==="Revendedora pediu outro dia");
t("kitNovoOk continua falso", a.kitNovoOk===false);
t("nenhum acerto novo", s.acertosConsignado.length===n0);
const sRep = reducer(s, {type:"KITNOVO_NAO_ENTREGAR", id:"KT-A", motivo:"Revendedora pediu outro dia"});
t("toque duplo não muda nada", sRep===s || JSON.stringify(acertoDe(sRep, "KT-A").semNovoKit)===JSON.stringify(a.semNovoKit));

console.log("2) Retomar a entrega depois: assinatura obrigatória, um só acerto, sem duplicar");
let sy = reducer(s, {type:"KITNOVO_ENTREGAR", id:"KT-A", renovacao:true, condicionais:[], pecasTotal:10, pecasFaltaram:0});
t("sem assinatura não entrega", !acertoDe(sy, "KT-A").kitNovoOk && !(sy.kits.find(k => k.id==="KT-A")||{}).kitNovoEntregue);
s = reducer(s, {type:"KITNOVO_ENTREGAR", id:"KT-A", renovacao:true, condicionais:[], pecasTotal:10, pecasFaltaram:0, assinatura:"ass", regrasLidas:[]});
a = acertoDe(s, "KT-A");
t("com assinatura: entrega gravada no mesmo acerto", a.kitNovoOk===true && !!a.entregaKit);
t("mesmo número de acertos", s.acertosConsignado.length===n0, s.acertosConsignado.length);
t("histórico do motivo guarda a retomada", a.semNovoKit && !!a.semNovoKit.retomadoEm);
const nEnt = s.acertosConsignado.length; s = reducer(s, {type:"KITNOVO_ENTREGAR", id:"KT-A", renovacao:true, condicionais:[], pecasTotal:10, pecasFaltaram:0, assinatura:"ass", regrasLidas:[]});
t("entregar de novo não duplica", s.acertosConsignado.length===nEnt);

console.log("3) Nova chance depois do acerto: uma vez só, no mesmo registro");
s = novoEstado(); s = registrar(s, "KT-A", {vendaBruta:2000, pagamentos:[pg(1500)]});
s = reducer(s, {type:"ACERTO_NOVA_CHANCE", id:"KT-A"});
t("nova chance gravada", acertoDe(s, "KT-A").novaChance===true && novaChanceUsada(s.acertosConsignado, REV));
const sNc = reducer(s, {type:"ACERTO_NOVA_CHANCE", id:"KT-A"});
t("repetir não muda", sNc===s || sNc.acertosConsignado.length===s.acertosConsignado.length);
s = registrar(s, "KT-B", {vendaBruta:1800, pagamentos:[pg(1300)]});
const sNc2 = reducer(s, {type:"ACERTO_NOVA_CHANCE", id:"KT-B"});
t("segundo acerto da mesma revendedora não ganha outra nova chance", !acertoDe(sNc2, "KT-B").novaChance);

console.log("4) Dívida lançada à mão no motor: só vale sem dívida registrada e fica fora do acerto");
s = novoEstado();
const F = {vendaBruta:2000, pagamentos:[pg(1500, 300)]}, FM = Object.assign({}, F, {dividaManual:{valor:300, ref:"Cond. 123", obs:"Ficou de outro mês", por:"Rep", em:1}});
const semM = conta(s, F), comM = conta(s, FM);
t("a dívida manual aparece como dívida anterior (R$ 300,00)", comM.dividaAnterior===300 && comM.dividaManualAtiva===true, comM.dividaAnterior);
t("o pagamento destinado à dívida abate R$ 300,00", comM.abateDivida===300, comM.abateDivida);
t("comissão igual com e sem a dívida manual", comM.previaAcerto.comissao===semM.previaAcerto.comissao);
t("valor a pagar do acerto igual com e sem a dívida manual", comM.totalAPagar===semM.totalAPagar);
t("total pago do acerto não conta o pagamento da dívida", Math.round((comM.totalPagoAtual-comM.abateDivida)*100)/100===1200, comM.totalPagoAtual-comM.abateDivida);
const comReg = conta(s, FM, {dividaAnterior:150});
t("com dívida registrada (R$ 150,00) o valor manual NÃO soma", comReg.dividaAnterior===150 && comReg.dividaManualAtiva===false, comReg.dividaAnterior);

console.log("5) Dívida manual gravada: pagamento separado, saldo e acerto seguinte");
s = registrar(novoEstado(), "KT-A", {vendaBruta:2000, pagamentos:[pg(1300, 100)], dividaManual:{valor:300, ref:"Cond. 123", obs:"Ficou de outro mês", por:"Rep", em:1}});
a = acertoDe(s, "KT-A");
t("dívida manual guardada no acerto (R$ 300,00)", a.dividaManual && a.dividaManual.valor===300);
t("pago para a dívida: R$ 100,00", a.dividaManual && a.dividaManual.pago===100, a.dividaManual && a.dividaManual.pago);
t("o que pagou para a dívida não conta no total pago do acerto", pagoDe(a)===1200, pagoDe(a));
t("a dívida do próprio acerto não duplica (falta só do acerto)", dividasAnteriores(s.acertosConsignado, REV).filter(x => !x.manual).every(x => x.id!==a.id || x.falta===faltaDe(a)));
const dA = dividasAnteriores(s.acertosConsignado, REV).filter(x => x.manual);
t("sobra da dívida manual vira dívida anterior: R$ 200,00", dA.length===1 && dA[0].falta===200, JSON.stringify(dA));
const antes = totalDividaAnterior(s.acertosConsignado, REV);
s = registrar(s, "KT-B", {vendaBruta:1800, pagamentos:[pg(1300, 200)]});
const a1 = acertoDe(s, "KT-A");
t("pagamento no acerto seguinte quita a dívida manual (R$ 300,00 pagos)", a1.dividaManual.pago===300, a1.dividaManual.pago);
t("a dívida manual quitada some das dívidas anteriores", dividasAnteriores(s.acertosConsignado, REV, "KT-B").filter(x => x.manual).length===0);
t("o acerto antigo não ganhou pagamento extra por causa da dívida manual", (a1.pagamentos||[]).length===1, (a1.pagamentos||[]).length);
t("o acerto seguinte não conta esse pagamento no total pago", pagoDe(acertoDe(s, "KT-B"))===1100, pagoDe(acertoDe(s, "KT-B")));
console.log("   (dívida anterior antes: R$ "+antes+")");

console.log("6) Pagamento chega ao Direcionar identificado como dívida anterior");
s = novoEstado();
s = reducer(s, {type:"REP_PAG", op:"pedir", kitId:"KT-A", rev:REV, rep:"Sorelly", pid:"P1", divida:150, forma:"pix", valor:400, parcelas:1, data:hoje, anexo:null, ctx:{vendas:2000, aPagar:1500, pagos:[]}});
const pix = ((s.dp||{}).pix||[]).find(x => x.pid==="P1");
t("pedido na fila do Direcionar", !!pix);
t("o pedido guarda R$ 150,00 de dívida anterior", pix && pix.divida===150, pix && pix.divida);
const volta = pagamentosDoPedido(s.lancFin, "KT-A", s).find(p => p.pid==="P1");
t("a parte da dívida volta ao formulário (não se perde ao sair da tela)", volta && volta.divida===150, volta && volta.divida);

console.log("7) Corrigir uma conferência equivocada da entrega (CONF_DESFAZER)");
s = novoEstado(); s = Object.assign({}, s, {confBip:{"KT-A":{lib:true, ini:true, lidos:{"990001|ABC":2, "990001|XYZ":1}}}});
let sD = reducer(s, {type:"CONF_DESFAZER", kitId:"KT-A", cond:"990001", codigo:"ABC"});
t("tira UMA unidade (2 viram 1)", sD.confBip["KT-A"].lidos["990001|ABC"]===1, JSON.stringify(sD.confBip["KT-A"].lidos));
sD = reducer(sD, {type:"CONF_DESFAZER", kitId:"KT-A", cond:"990001", codigo:"XYZ"});
t("unidade única some da lista (volta a não conferida)", !("990001|XYZ" in sD.confBip["KT-A"].lidos));
const sD2 = reducer(sD, {type:"CONF_DESFAZER", kitId:"KT-A", cond:"990001", codigo:"XYZ"});
t("não vai abaixo de zero", sD2===sD || !("990001|XYZ" in sD2.confBip["KT-A"].lidos));
const sFim = Object.assign({}, s, {confBip:{"KT-A":{lib:true, ini:true, fim:true, lidos:{"990001|ABC":1}}}});
t("conferência já concluída não muda", reducer(sFim, {type:"CONF_DESFAZER", kitId:"KT-A", cond:"990001", codigo:"ABC"}).confBip["KT-A"].lidos["990001|ABC"]===1);

console.log("8) Seleção das condicionais da entrega e contagem manual (sem bipagem individual)");
const mkC = (numero, itens) => ({numero, emissao:"2026-11-01", previsao:"2026-12-30", vendedor:"Teste", pecas:itens.reduce((x,i)=>x+i[3],0), valor:0, produtoQtd:0, grupos:[{cod:"02", nome:"Brincos", itens:itens.map(i=>({codigo:i[0], barras:"", desc:i[0], valor:i[1], qtd:i[3]}))}]});
const C1 = mkC("100001", [["AB1", 10, 0, 3], ["AB2", 20, 0, 2]]), C2 = mkC("100002", [["AC1", 5, 0, 4]]);   // 5 peças e 4 peças
const comConds = () => { const s0 = novoEstado(); return Object.assign({}, s0, {kits:s0.kits.map(k => k.id==="KT-A" ? Object.assign({}, k, {condsReais:[C1, C2]}) : k)}); };
let sm = comConds();
let sm1 = reducer(sm, {type:"CONF_SELECIONAR", kitId:"KT-A", sel:["100001", "999999", "100001"]});
t("seleção guarda só condicional que existe e sem repetir", JSON.stringify(sm1.confBip["KT-A"].sel)===JSON.stringify(["100001"]), JSON.stringify((sm1.confBip||{})["KT-A"]));
let sb = reducer(reducer(reducer(sm1, {type:"CONF_LIBERAR", kitId:"KT-A"}), {type:"CONF_INICIAR", kitId:"KT-A"}), {type:"CONF_BIPAR", kitId:"KT-A", codigo:"AC1"});
t("peça de condicional NÃO selecionada não conta (vira fora do kit)", !("100002|AC1" in sb.confBip["KT-A"].lidos) && (sb.confBip["KT-A"].erros||[]).length===1, JSON.stringify(sb.confBip["KT-A"]));
sb = reducer(sb, {type:"CONF_BIPAR", kitId:"KT-A", codigo:"AB1"});
t("peça da condicional selecionada conta", sb.confBip["KT-A"].lidos["100001|AB1"]===1);
// 06/12/2026 (diretoria, reversibilidade): a escolha NÃO trava mais depois de começar; incluir outra condicional mantém o que já foi bipado.
const sbMais = reducer(sb, {type:"CONF_SELECIONAR", kitId:"KT-A", sel:["100001", "100002"]}).confBip["KT-A"];
t("depois de começar, dá para incluir outra condicional e a bipagem feita fica", JSON.stringify(sbMais.sel)===JSON.stringify(["100001", "100002"]) && sbMais.lidos["100001|AB1"]===1, JSON.stringify(sbMais));
const sbMenos = reducer(reducer(sb, {type:"CONF_SELECIONAR", kitId:"KT-A", sel:["100001", "100002"]}), {type:"CONF_SELECIONAR", kitId:"KT-A", sel:["100002"]}).confBip["KT-A"];
t("retirar uma condicional apaga só as peças bipadas dela", JSON.stringify(sbMenos.sel)===JSON.stringify(["100002"]) && !("100001|AB1" in (sbMenos.lidos||{})), JSON.stringify(sbMenos));
sb = reducer(sb, {type:"CONF_FINALIZAR", kitId:"KT-A"});
t("bipagem confere só as peças das condicionais escolhidas (5, não 9)", sb.confBip["KT-A"].resultado.esperadas===5 && JSON.stringify(sb.confBip["KT-A"].resultado.conds)===JSON.stringify(["100001"]), JSON.stringify(sb.confBip["KT-A"].resultado));
// contagem manual
let sc = reducer(comConds(), {type:"CONF_SELECIONAR", kitId:"KT-A", sel:["100001", "100002"]});
let sc1 = reducer(sc, {type:"CONF_CONTAGEM", kitId:"KT-A", contagem:{"100001":5, "100002":3}});
const rc = (sc1.confBip["KT-A"]||{}).resultado || {};
t("contagem manual: esperado 9, contado 8, falta 1", rc.esperadas===9 && rc.lidas===8 && rc.nFaltas===1, JSON.stringify(rc));
t("método gravado como contagem manual", rc.metodo==="contagem_manual" && sc1.confBip["KT-A"].metodo==="contagem_manual");
t("NÃO cria bipagem individual (lidos vazio)", Object.keys(sc1.confBip["KT-A"].lidos||{}).length===0 && (sc1.confBip["KT-A"].erros||[]).length===0);
t("diferença por condicional gravada", JSON.stringify(rc.porCondicional)===JSON.stringify([{cond:"100001", esperado:5, contado:5}, {cond:"100002", esperado:4, contado:3}]), JSON.stringify(rc.porCondicional));
t("a falta vira erro de bipagem (regra de sempre)", (sc1.errosBipagem||[]).length===1 && sc1.errosBipagem[0].faltas[0].cond==="100002");
// 06/12/2026 (diretoria, reversibilidade): a contagem registrada pode ser corrigida até a entrega ser assinada. A MESMA contagem de novo (toque duplo) não muda nada.
t("a mesma contagem de novo não muda nada (toque duplo)", reducer(sc1, {type:"CONF_CONTAGEM", kitId:"KT-A", contagem:{"100001":5, "100002":3}})===sc1);
const rcCorr = reducer(sc1, {type:"CONF_CONTAGEM", kitId:"KT-A", contagem:{"100001":5, "100002":4}}).confBip["KT-A"].resultado;
t("contagem corrigida depois de concluída vale (9 de 9, sem falta)", rcCorr.esperadas===9 && rcCorr.lidas===9 && rcCorr.nFaltas===0, JSON.stringify(rcCorr));
const scEnt = Object.assign({}, sc1, {kits:sc1.kits.map(k => k.id==="KT-A" ? Object.assign({}, k, {kitNovoEntregue:{em:"2026-12-06"}}) : k)});
t("com a entrega assinada, a contagem não muda mais", reducer(scEnt, {type:"CONF_CONTAGEM", kitId:"KT-A", contagem:{"100001":0, "100002":0}})===scEnt);
let sc2 = reducer(sc, {type:"CONF_CONTAGEM", kitId:"KT-A", contagem:{"100001":6, "100002":4}});
t("sobra fica só registrada (sem erro de bipagem)", sc2.confBip["KT-A"].resultado.nSobras===1 && sc2.confBip["KT-A"].resultado.erros===0 && (sc2.errosBipagem||[]).length===0, JSON.stringify(sc2.confBip["KT-A"].resultado));
t("sem escolher condicional, vale o kit inteiro (conferência antiga)", reducer(comConds(), {type:"CONF_CONTAGEM", kitId:"KT-A", contagem:{"100001":5, "100002":4}}).confBip["KT-A"].resultado.esperadas===9);
t("conferir de novo mantém só a escolha", JSON.stringify(reducer(sc1, {type:"CONF_REINICIAR", kitId:"KT-A"}).confBip["KT-A"])===JSON.stringify({sel:["100001", "100002"]}));
// entrega com o método gravado (depois de gravar o acerto)
let se = registrar(comConds(), "KT-A", {vendaBruta:2000, pagamentos:[pg(1500)]});
se = reducer(se, {type:"KITNOVO_ENTREGAR", id:"KT-A", renovacao:true, condicionais:["100001", "100002"], pecasTotal:9, pecasFaltaram:1, obsDivergencia:"", metodo:"contagem_manual", valorTotal:70, regrasLidas:[], assinatura:"ass"});
const kE = se.kits.find(k => k.id==="KT-A").kitNovoEntregue || {};
t("entrega grava método e valor; só depois da assinatura", kE.metodoConferencia==="contagem_manual" && kE.valorTotal===70 && kE.condicionais.length===2, JSON.stringify(kE));
t("entrega não gera comissão nova (um só acerto)", se.acertosConsignado.filter(x => x.tipo==="acerto").length===1 && !se.acertosConsignado.some(x => x.tipo==="kit_novo_entrega"));

console.log("9) Resumo e mensagens saem só do acerto GRAVADO");
const { resumoDoRegistro, tabelasDoResumo, textoCliente, textoEmpresa } = await jiti.import("@/apps/montagem/domain/resumo-acerto");
let sr = registrar(novoEstado(), "KT-A", {vendaBruta:2000, pagamentos:[pg(1500)]});
const reg = acertoDe(sr, "KT-A"), rs = resumoDoRegistro(reg, {entrega:{estado:"pendente"}});
t("resumo traz a venda e o total gravados", rs.venda===reg.memoria.vendaDigitada && rs.total===reg.totalAPagar, rs.venda+" / "+rs.total);
t("saldo pendente = o que a memória gravou", Math.abs(rs.saldo-reg.memoria.restante)<0.01 && rs.pendente===(reg.memoria.restante>0.009));
const regAdulterado = Object.assign({}, reg, {formSnapshot:{vendaBruta:999999, pagamentos:[]}, vendaBruta:999999});
const rs2 = resumoDoRegistro(regAdulterado, {entrega:{estado:"pendente"}});
t("não lê o formulário da tela: mexer nele não muda o resumo", rs2.venda===rs.venda && rs2.total===rs.total && rs2.comissao===rs.comissao);
const tabs = tabelasDoResumo(rs), titulos = tabs.map(x => x.titulo);
t("tabelas: condicionais, financeiro, brindes, situação do pagamento", ["Condicionais e peças", "Resumo financeiro", "Brindes e próximo mês", "Situação do pagamento"].every(x => titulos.includes(x)), JSON.stringify(titulos));
t("sem dívida anterior, não há tabela de dívida", !titulos.includes("Dívida anterior"));
const cli = textoCliente(rs), emp = textoEmpresa(rs);
t("mensagem do cliente: nome, data, vendas, comissão, valor do acerto, pagamentos e saldo", /Vendas/.test(cli) && /Comissão/.test(cli) && /Valor do acerto/.test(cli) && /Pagamentos/.test(cli) && /(Valor restante|quitado)/.test(cli) && cli.includes(REV.split(" ")[0]));
t("mensagem do cliente sem dado interno (id do acerto, representante, comprovante, status interno)", !/Acerto: AC|Representante:|comprovante|CONFIRMADO|PENDÊNCIA/i.test(cli), cli.slice(0, 200));
t("mensagem da empresa: identificação, pagamentos com status e entrega pendente", /Acerto: AC/.test(emp) && /Representante:/.test(emp) && /Entrega do próximo kit: PENDENTE/.test(emp) && /CONFIRMADO|AGUARDANDO|PENDENTE/.test(emp));
const rsE = resumoDoRegistro(reg, {entrega:{estado:"entregue"}}), rsN = resumoDoRegistro(reg, {entrega:{estado:"nao", motivo:"Kit indisponível"}});
t("empresa: entregue e não entregue aparecem com o motivo", /Entregue e assinada/.test(textoEmpresa(rsE)) && /Não entregue: Kit indisponível/.test(textoEmpresa(rsN)));
const rsP = resumoDoRegistro(reg, {entrega:{estado:"pendente"}, estPag:() => ({pago:false, aguardando:true})});
t("pagamento aguardando conta como Aguardando, não como Confirmado", rsP.aguardando>0 && rsP.confirmado===0 && /AGUARDANDO CONFIRMAÇÃO/.test(textoEmpresa(rsP)));

console.log("\n"+ok+" certos, "+bad+" falhas"); process.exit(bad ? 1 : 0);
