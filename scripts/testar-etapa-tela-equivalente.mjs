// TESTE DE EQUIVALÊNCIA: a etapa que a TELA do Direcionar calcula (pages/DirecionarPix.js, etapaAuto e etapaDe) contra a peça pura (domain/etapa-fila.js, etapaPedido e etapaEfetiva).
// 20/12/2026, rodada DIRECIONAR, pedido P3. Serve para decidir se a tela pode trocar a conta dela pela peça sem mudar o que o Financeiro vê.
// A conta da tela está copiada aqui LITERALMENTE (referência), em duas versões:
//   telaAntes = como era ANTES da rodada (pedido na fila herdava o Confirmado do acerto mesmo sem linha: defeito D1 do relatório do agente B);
//   telaHoje  = como a tela está HOJE (ela já chama etapaPedidoFila corrigida; o resto é a conta própria dela).
// Classes de diferença:
//   D1 = pedido na FILA sem linha em acerto conferido: antes 3 (Confirmados), peça 0 ou 2. É o defeito que o B documentou. ACEITA (só contra telaAntes; a tela de hoje já não tem).
//   D2 = pedido DIRECIONADO do atendimento interno cujas posições não existem mais no lançamento conferido: tela 3, peça 1 ou 2.
//        A tela só olha o pedido da representante (pedidoSemLinhaNoLancamento); a peça olha os dois (pedidoSemLinha). NÃO está na lista de defeitos aceitos para a tela:
//        por isso a tela NÃO foi trocada nesta rodada. O teste conta a classe e trava o tamanho dela: se a tela ou a peça mudar, este teste avisa.
//   qualquer outra diferença = FALHA.
// Dado FICTÍCIO (estados sorteados com semente fixa). Não toca em banco nem em servidor.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-etapa-tela-equivalente.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti";
import path from "node:path";
import fs from "node:fs";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { etapaPedido, etapaEfetiva, etapaPedidoFila, pedidoSemLinha, linhasDoPedidoFila, compValido } = await jiti.import("@/apps/montagem/domain/etapa-fila");
const { pedidoSemLinhaNoLancamento } = await jiti.import("@/apps/montagem/domain/comprovante-vinculo");
const { dpPreviaAuto } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const { lancamentoConferido } = await jiti.import("@/apps/montagem/domain/atendimento-interno");

let ok = 0, falhou = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  ok      "+n); } else { falhou++; console.log("  FALHOU  "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)) : "")); } };
const titulo = (x) => console.log("\n"+x);

// ── A CONTA DA TELA, copiada de pages/DirecionarPix.js como estava em 20/12/2026. O que a tela lê de outros lugares entra pronto em ctx, com o MESMO significado da peça:
//    ctx.link = {vivo, pago} (solLink + linkVivo), ctx.confirmadoNoResumo (Resumo de pagamentos), ctx.subsInformadas (linhas do topo: subsDe(x).every(inf)).
const informadoEt = function(x, l){ if(!l || !Array.isArray(l.linhas)) return false; var pays = l.linhas.filter(function(q){ return q.tipo==="pagamento" && !q.isento && !(x && x.origem==="rep" && x.pid && q.pid && q.pid!==x.pid); });
  return pays.every(function(q){ var ps = q.partes || []; return ps.length>0 && ps.every(function(p){ return !!p.ok || !!p.comprovante; }); }); };
const temOkEt = function(l){ return !!l.viaConfere; };
const temCompMq = function(x, l){ if(x.comprovante && x.comprovante.nome) return true; var qs = l && x.pid ? (l.linhas||[]).filter(function(q){ return q.pid===x.pid && !q.isento; }) : []; return qs.length>0 && qs.every(function(q){ return (q.partes||[]).length>0 && q.partes.every(function(p){ return !!p.ok || !!p.comprovante; }); }); };
// etapaPedidoFila de ANTES da rodada (cópia da base 2287157e): o "conferido" do acerto valia para qualquer pedido na fila
const etapaPedidoFilaAntes = function(x, l, previa){
  var qs = linhasDoPedidoFila(x, l, previa), inc = x && x.comprovanteIncorreto ? x.comprovanteIncorreto.nome : "";
  var todas = function(fn){ return qs.length>0 && qs.every(function(q){ return (q.partes||[]).length>0 && q.partes.every(fn); }); };
  if((l && l.conferido) || todas(function(p){ return !!p.ok; })) return 3;
  if(todas(function(p){ return !!p.ok || compValido(p.comprovante, inc); })) return 2;
  return 0; };
const fazEtapaAuto = (filaFn) => function(x, l, ctx){
  var sLk = ctx.link || null;
  if(sLk && sLk.vivo && !(l && l.conferido)) return sLk.pago ? 2 : 1;
  if(x.status==="fila"){ return filaFn(x, l, x.pid ? null : dpPreviaAuto(x)); }
  if(l && l.conferido && !pedidoSemLinhaNoLancamento(x, l)) return 3;
  if(x.status==="direcionado" && ctx.confirmadoNoResumo) return 3;
  if(x.auto && (x.ls||[]).length && x.ls.every(function(q){ return (q.partes||[]).length>0 && q.partes.every(function(p){ return !!p.ok; }); })) return 2;
  if(x.semDirecionamento) return x.forma==="maquininha" && !temCompMq(x, l) ? 1 : 2;
  var pronto = x.internoId || x.auto ? !!(l && (informadoEt(x, l) || (l.etapaComprovantes && l.finalizado && !temOkEt(l)))) : !!(l && x.pid && l.linhas.some(function(q){ return q.tipo==="pagamento" && !q.isento && q.pid===x.pid; }) ? (informadoEt(x, l) || !!(x.comprovante && x.comprovante.nome && l.linhas.some(function(q){ return q.pid===x.pid && (q.partes||[]).length===1 && !(q.partes[0].ok); }))) : (x.comprovante || informadoEt(x, l))); if(pronto && l && x.status==="direcionado"){ if(ctx.subsInformadas===false) pronto = false; }
  return pronto ? 2 : 1; };
const telaHojeAuto = fazEtapaAuto(etapaPedidoFila), telaAntesAuto = fazEtapaAuto(etapaPedidoFilaAntes);
const comManual = (autoFn) => function(x, l, ctx){ var a = autoFn(x, l, ctx), m = x && x.etapaManual; return m && a!==3 && m.et>=0 && m.et<=2 ? m.et : a; };
const telaHoje = comManual(telaHojeAuto), telaAntes = comManual(telaAntesAuto);
const peca = (x, l, ctx) => etapaEfetiva(x, l, Object.assign({}, ctx, {previa:x.pid ? null : dpPreviaAuto(x)}));
const pecaAuto = (x, l, ctx) => etapaPedido(x, l, Object.assign({}, ctx, {previa:x.pid ? null : dpPreviaAuto(x)}));

// classes aceitas
const ehD1 = (x, l) => x.status==="fila" && !!l && !!l.conferido && pedidoSemLinha(x, l);
const ehD2 = (x, l) => x.status!=="fila" && !!l && !!l.conferido && pedidoSemLinha(x, l) && !pedidoSemLinhaNoLancamento(x, l);

// ── gerador de estados (semente fixa)
let sem = 20261220; const rnd = () => { sem = (sem*1103515245+12345) & 0x7fffffff; return sem/0x7fffffff; }, pick = (a) => a[Math.floor(rnd()*a.length)], sim = (p) => rnd()<p;
const comp = (i) => (sim(0.55) ? {nome:"c"+i+".jpg", url:"/api/arquivo/c"+i+".jpg"} : (sim(0.1) ? {nome:""} : null));
const parte = (v, i) => ({descricao:sim(0.85) ? "CNPJ 34 · Loja Teste · Banco Teste" : "", valor:v, comprovante:comp(i), ok:sim(0.45)});
function caso(k){
  const rep = sim(0.5), n = 1+Math.floor(rnd()*4), linhas = [];
  for(let i=0; i<n; i++){ const v = pick([4, 8, 10, 50, 200, 500]); linhas.push({tipo:sim(0.25) ? "brinde" : "pagamento", forma:pick(["pix", "pix", "maquininha", "link", "dinheiro"]), valor:v, isento:sim(0.1), pid:rep && sim(0.9) ? "p"+i : undefined, partes:sim(0.1) ? [] : (sim(0.15) ? [parte(v/2, i), parte(v/2, i+"b")] : [parte(v, i)])}); }
  if(sim(0.35)) linhas.forEach((q) => { (q.partes||[]).forEach((p) => { p.ok = true; }); });   // acerto todo confirmado, para o "conferido" aparecer bastante
  const l = sim(0.06) ? null : {id:rep ? "LFR_PK"+k : "LF"+k, origem:rep ? "rep" : "interno", internoId:rep ? undefined : "AI"+k, finalizado:sim(0.7), etapaComprovantes:sim(0.5), viaConfere:sim(0.3), linhas};
  if(l) l.conferido = !!l.finalizado && lancamentoConferido(l.linhas);
  const status = pick(["fila", "fila", "direcionado", "direcionado", "direcionado", "cancelado"]);
  let x;
  if(sim(0.12) && l){ const ls = linhas.filter((q) => q.tipo==="pagamento" && !q.isento && (q.partes||[]).length); x = {id:"AUTO_"+l.id, auto:true, lf:l, ls, internoId:l.internoId, origem:l.origem, status:"direcionado", valor:10, divisoes:[], partes:[]}; }
  else if(rep){ const i = Math.floor(rnd()*n); x = {id:"r"+k, origem:"rep", kitId:"K"+k, pid:sim(0.18) ? "velho" : "p"+i, status, forma:pick(["pix", "pix", "maquininha", "link"]), valor:linhas[i].valor, comprovante:sim(0.3) ? {nome:"ped.jpg"} : (sim(0.1) ? {nome:""} : undefined), semDirecionamento:sim(0.12), comprovanteIncorreto:sim(0.05) ? {nome:"c0.jpg"} : undefined, recebimentos:[], isencoes:[]}; }
  else { let pos = linhas.map((q, i) => i).filter(() => sim(0.7)); if(!pos.length) pos = [0]; if(sim(0.15)) pos = pos.map((i) => i+10);   // posições que não existem mais no lançamento
    x = {id:"i"+k, origem:"interno", internoId:"AI"+k, linhas:sim(0.08) ? undefined : pos, status, forma:"pix", valor:pos.reduce((a, i) => a+((linhas[i]||{}).valor||0), 0), partes:pos.map((i) => ({forma:(linhas[i]||{}).forma||"pix", valor:(linhas[i]||{}).valor||0, brinde:(linhas[i]||{}).tipo==="brinde"})), recebimentos:[], isencoes:[], semDirecionamento:sim(0.05)}; }
  if(sim(0.08)) x.etapaManual = {et:pick([0, 1, 2]), por:"Direcao", ts:1};
  const ctx = {link:sim(0.12) ? {vivo:sim(0.8), pago:sim(0.5)} : null, confirmadoNoResumo:sim(0.08), subsInformadas:sim(0.85) ? true : false};
  return {x, l, ctx};
}

titulo("1) 3.000 estados sorteados: tela de HOJE contra a peça");
const N = 3000, casos = []; for(let k=0; k<N; k++) casos.push(caso(k));
{
  let iguais = 0, d2 = 0, outras = 0, erro = 0; const ex = [], porEtapa = [0, 0, 0, 0], d2para = {};
  casos.forEach(({x, l, ctx}) => { let a, b; try { a = telaHoje(x, l, ctx); b = peca(x, l, ctx); } catch(e){ erro++; ex.push(String(e && e.message)); return; }
    porEtapa[b] = (porEtapa[b]||0)+1;
    if(a===b){ iguais++; return; }
    if(ehD2(x, l) && telaHojeAuto(x, l, ctx)===3 && pecaAuto(x, l, ctx)<3){ d2++; d2para[b] = (d2para[b]||0)+1; return; }
    outras++; if(ex.length<3) ex.push({x, l, ctx, tela:a, peca:b}); });
  console.log("  estados: "+N+" · iguais: "+iguais+" · classe D2: "+d2+" "+JSON.stringify(d2para)+" · outras: "+outras+" · etapas da peça [fila, direcionados, conferência, confirmados]: "+JSON.stringify(porEtapa));
  t("nenhuma conta deu erro", erro===0, ex);
  t("a amostra cobre as quatro etapas (pelo menos 150 de cada)", porEtapa.every((n) => n>=150), porEtapa);
  t("fora da classe D2, tela de hoje e peça dão a MESMA etapa em todos os estados", outras===0, ex);
  t("a classe D2 existe (por isso a tela não foi trocada): pedido direcionado do atendimento interno sem posição no lançamento conferido", d2>0, d2);
  t("na classe D2 a tela diz Confirmados (3) e a peça diz Direcionados ou Conferência", Object.keys(d2para).every((k) => k==="1" || k==="2"), d2para);
}

titulo("2) Os mesmos estados: tela de ANTES da rodada contra a peça");
{
  let iguais = 0, d1 = 0, d2 = 0, outras = 0; const ex = [];
  casos.forEach(({x, l, ctx}) => { const a = telaAntes(x, l, ctx), b = peca(x, l, ctx);
    if(a===b){ iguais++; return; }
    if(ehD1(x, l) && telaAntesAuto(x, l, ctx)===3 && pecaAuto(x, l, ctx)<3){ d1++; return; }
    if(ehD2(x, l) && telaAntesAuto(x, l, ctx)===3 && pecaAuto(x, l, ctx)<3){ d2++; return; }
    outras++; if(ex.length<3) ex.push({x, l, ctx, tela:a, peca:b}); });
  console.log("  iguais: "+iguais+" · classe D1 (defeito documentado pelo B): "+d1+" · classe D2: "+d2+" · outras: "+outras);
  t("o defeito D1 aparece na conta antiga (pedido na fila sem linha herdava o Confirmado)", d1>0, d1);
  t("fora de D1 e D2, a conta antiga da tela e a peça dão a mesma etapa", outras===0, ex);
}

titulo("3) Casos escritos à mão");
{
  const pOk = {descricao:"CNPJ 34 · Loja Teste · Banco Teste", valor:500, comprovante:{nome:"a.jpg"}, ok:true}, pPend = Object.assign({}, pOk, {ok:false}), pSem = Object.assign({}, pOk, {ok:false, comprovante:null});
  const lf = (linhas, o) => { const l = Object.assign({id:"LFR_PK1", origem:"rep", finalizado:true, linhas}, o); l.conferido = !!l.finalizado && lancamentoConferido(linhas); return l; };
  const lConf = lf([{tipo:"pagamento", forma:"pix", valor:500, pid:"novo", partes:[pOk]}]);
  const velhoFila = {id:"r1", origem:"rep", kitId:"K1", pid:"velho", status:"fila", forma:"pix", valor:500}, velhoDir = Object.assign({}, velhoFila, {status:"direcionado"});
  t("D1: pedido na fila sem linha em acerto conferido: antes 3, hoje e peça 0", telaAntes(velhoFila, lConf, {})===3 && telaHoje(velhoFila, lConf, {})===0 && peca(velhoFila, lConf, {})===0, [telaAntes(velhoFila, lConf, {}), telaHoje(velhoFila, lConf, {}), peca(velhoFila, lConf, {})]);
  t("representante direcionado sem linha em acerto conferido: tela e peça iguais (não herda o Confirmado)", telaHoje(velhoDir, lConf, {})===peca(velhoDir, lConf, {}) && peca(velhoDir, lConf, {})<3, [telaHoje(velhoDir, lConf, {}), peca(velhoDir, lConf, {})]);
  const lInt = lf([{tipo:"pagamento", forma:"pix", valor:500, partes:[pOk]}], {id:"LF1", origem:"interno", internoId:"AI1"});
  const intSem = {id:"i1", origem:"interno", internoId:"AI1", linhas:[5], status:"direcionado", forma:"pix", valor:8, partes:[{forma:"pix", valor:8}]};
  t("D2: atendimento interno direcionado, posição que não existe mais, acerto conferido: tela 3, peça 2", telaHoje(intSem, lInt, {})===3 && peca(intSem, lInt, {})===2, [telaHoje(intSem, lInt, {}), peca(intSem, lInt, {})]);
  const intCom = Object.assign({}, intSem, {linhas:[0], valor:500});
  t("atendimento interno direcionado COM posição no lançamento conferido: 3 nos dois", telaHoje(intCom, lInt, {})===3 && peca(intCom, lInt, {})===3);
  const lPend = lf([{tipo:"pagamento", forma:"pix", valor:500, pid:"p1", partes:[pPend]}]), lSem = lf([{tipo:"pagamento", forma:"pix", valor:500, pid:"p1", partes:[pSem]}]);
  const dir = {id:"r2", origem:"rep", kitId:"K1", pid:"p1", status:"direcionado", forma:"pix", valor:500};
  t("direcionado com comprovante: Conferência (2) nos dois", telaHoje(dir, lPend, {subsInformadas:true})===2 && peca(dir, lPend, {subsInformadas:true})===2);
  t("direcionado sem comprovante: Direcionados (1) nos dois", telaHoje(dir, lSem, {})===1 && peca(dir, lSem, {})===1);
  t("linha do topo sem informação segura em Direcionados nos dois", telaHoje(dir, lPend, {subsInformadas:false})===1 && peca(dir, lPend, {subsInformadas:false})===1);
  t("link vivo e pago: Conferência; vivo e não pago: Direcionados; nos dois", [true, false].every((pg) => telaHoje(dir, lSem, {link:{vivo:true, pago:pg}})===(pg ? 2 : 1) && peca(dir, lSem, {link:{vivo:true, pago:pg}})===(pg ? 2 : 1)));
  t("confirmado no Resumo de pagamentos: Confirmados nos dois", telaHoje(dir, lSem, {confirmadoNoResumo:true})===3 && peca(dir, lSem, {confirmadoNoResumo:true})===3);
  const manual = Object.assign({}, dir, {etapaManual:{et:0}});
  t("etapa movida à mão vale nos dois, menos sobre Confirmados", telaHoje(manual, lPend, {})===0 && peca(manual, lPend, {})===0 && telaHoje(Object.assign({}, manual, {pid:"novo"}), lConf, {})===3 && peca(Object.assign({}, manual, {pid:"novo"}), lConf, {})===3);
}

titulo("4) A tela continua com a conta dela (trava da decisão desta rodada)");
{
  const fonte = fs.readFileSync(path.join(raiz, "src/apps/montagem/pages/DirecionarPix.js"), "utf8");
  const ini = fonte.indexOf("var etapaAuto = function(x){"), fim = fonte.indexOf("var lfDe = lfEt", ini), corpo = ini>=0 && fim>ini ? fonte.slice(ini, fim) : "";
  t("achei etapaAuto na tela", corpo.length>0);
  const usaPeca = /etapaPedido\(/.test(corpo), contaPropria = /pedidoSemLinhaNoLancamento\(x, l\)\) return 3;/.test(corpo) && /etapaPedidoFila\(x, l, x\.pid \? null : dpPreviaAuto\(x\)\)/.test(corpo);
  t("a cópia deste teste ainda é a conta da tela (se a tela trocar para etapaPedido, a classe D2 muda de lado: decidir de novo e atualizar este teste)", contaPropria && !usaPeca, {usaPeca, contaPropria});
}

console.log("\n"+ok+" ok, "+falhou+" FALHOU");
process.exit(falhou ? 1 : 0);
