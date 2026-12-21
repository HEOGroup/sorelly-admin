// TESTE: o "Confirmar" de UM pagamento no Direcionar só marca como conferidas as linhas DELE (20/12/2026, rodada DIRECIONAR, pedido P2).
// Defeito: a tela (pages/DirecionarPix.js, conferirAqui) confirmava junto toda linha de brinde do acerto, mesmo a de OUTRO pedido.
// O teste guarda a conta ANTIGA da tela (cópia literal, só como referência), prova o defeito com ela no reducer de verdade (FIN_LINHA)
// e confere a peça nova (domain/direcionar-confirmar.js, linhasDoConfirmar) e que a tela passou a usar a peça.
// Dado FICTÍCIO. Não toca em banco nem em servidor.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-confirmar-linhas-do-pedido.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti";
import path from "node:path";
import fs from "node:fs";
const raiz = process.cwd();
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { linhasAConfirmar } = await jiti.import("@/apps/montagem/domain/etapa-fila");
const { dpPreviaAuto } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const { partesSemComprovante } = await jiti.import("@/apps/montagem/domain/comprovante-vinculo");
let peca = {}; try { peca = await jiti.import("@/apps/montagem/domain/direcionar-confirmar"); } catch(e){ peca = {}; }
const linhasDoConfirmar = peca.linhasDoConfirmar || (() => null);

let ok = 0, falhou = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  ok      "+n); } else { falhou++; console.log("  FALHOU  "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)) : "")); } };
const titulo = (x) => console.log("\n"+x);
const copia = (v) => JSON.parse(JSON.stringify(v));
const igual = (a, b) => JSON.stringify(a)===JSON.stringify(b);

// ── a conta ANTIGA da tela, copiada como estava em 20/12/2026 (pagLinhas + laço do conferirAqui). Fica só aqui, como referência do "antes".
const pagLinhas = (l, x) => l.linhas.filter((q) => q.tipo==="pagamento" && !q.isento && !(x && x.origem==="rep" && x.pid && q.pid && q.pid!==x.pid) && !(x && x.internoId && Array.isArray(x.linhas) && x.linhas.indexOf(l.linhas.indexOf(q))<0));
const telaAntiga = (x, l) => { const isentaAq = {}; if(x.status==="fila" && x.internoId && Array.isArray(x.linhas)){ const pv = dpPreviaAuto(x); (x.linhas||[]).forEach((li, n) => { if(pv && pv.partes && pv.partes[n] && pv.partes[n].forma==="desconto") isentaAq[li] = true; }); }
  const out = []; l.linhas.forEach((q, i) => { if(q.isento || isentaAq[i] || !(q.partes||[]).length || (q.tipo==="pagamento" && pagLinhas(l, x).indexOf(q)<0)) return; out.push(i); }); return out; };
// o que a tela despacha: uma FIN_LINHA por posição, marcando as partes como conferidas
const confirmaNoReducer = (s, lfId, idx) => { let n = s; const l = s.lancFin.find((z) => z.id===lfId); idx.forEach((i) => { n = reducer(n, {type:"FIN_LINHA", id:lfId, i, patch:{partes:(l.linhas[i].partes||[]).map((p) => Object.assign({}, p, {ok:true, confPor:"Financeiro", confEm:1}))}, por:"Financeiro"}); }); return n; };
const oks = (s, lfId) => s.lancFin.find((z) => z.id===lfId).linhas.map((q) => (q.partes||[]).length>0 && q.partes.every((p) => !!p.ok));
const cmp = (n) => ({nome:n, url:"/api/arquivo/"+n});
const parte = (v, c, o) => Object.assign({descricao:"CNPJ 34 · Loja Teste · Banco Teste", valor:v, comprovante:c ? cmp(c) : null, ok:false}, o);
const base = (lf, pix) => ({usuario:"Financeiro", dp:{pix, kits:[], regras:[], contasRep:{}, contasRepExtra:{}}, lancFin:[lf], acertosConsignado:[], px:{contas:[]}, saldosContas:{blocos:[], contas:[]}, cp:{destinos:[], orientacoes:[], lanc:[]}, ff:{personas:[], prest:[], pix:[], repasses:[], dividas:[], hist:[], contasBanc:[]}, aviso:null});

titulo("1) Representante: acerto com três pedidos (Pix R$ 500,00, brinde R$ 8,00 e Pix R$ 200,00)");
{
  const lf = {id:"LFR_PK1", origem:"rep", nome:"Cliente Ficticia", finalizado:true, linhas:[
    {tipo:"pagamento", forma:"pix", valor:500, pid:"p1", partes:[parte(500, "a.jpg")]},
    {tipo:"brinde", forma:"pix", valor:8, pid:"p2", partes:[parte(8, null)]},
    {tipo:"pagamento", forma:"pix", valor:200, pid:"p3", partes:[parte(200, null)]}]};
  const p1 = {id:"rp1", origem:"rep", kitId:"K1", pid:"p1", status:"direcionado", valor:500}, p2 = {id:"rp2", origem:"rep", kitId:"K1", pid:"p2", status:"direcionado", valor:8}, p3 = {id:"rp3", origem:"rep", kitId:"K1", pid:"p3", status:"fila", valor:200};
  const s = base(lf, [p1, p2, p3]);
  t("ANTES (conta antiga da tela): confirmar o Pix do pedido 1 alcançava também o brinde do pedido 2", igual(telaAntiga(p1, lf), [0, 1]), telaAntiga(p1, lf));
  const sAnt = confirmaNoReducer(copia(s), "LFR_PK1", telaAntiga(p1, lf));
  t("ANTES, no reducer de verdade: o brinde do pedido 2 saía conferido sem ninguém conferir (defeito)", igual(oks(sAnt, "LFR_PK1"), [true, true, false]), oks(sAnt, "LFR_PK1"));
  const novo = linhasDoConfirmar(p1, lf, dpPreviaAuto(p1), {"pid#p1":1, "pid#p2":1, "pid#p3":1});
  t("AGORA: confirmar o Pix do pedido 1 alcança só a linha dele", igual(novo, [0]), novo);
  const sNov = confirmaNoReducer(copia(s), "LFR_PK1", novo || []);
  t("AGORA, no reducer de verdade: só a linha do pedido 1 fica conferida; brinde e o outro Pix seguem pendentes", igual(oks(sNov, "LFR_PK1"), [true, false, false]), oks(sNov, "LFR_PK1"));
  t("o brinde continua tendo dono: o Confirmar do pedido 2 alcança a linha do brinde", igual(linhasDoConfirmar(p2, lf, dpPreviaAuto(p2), {}), [1]), linhasDoConfirmar(p2, lf, dpPreviaAuto(p2), {}));
  t("o pedido 3 alcança só o Pix dele", igual(linhasDoConfirmar(p3, lf, dpPreviaAuto(p3), {}), [2]), linhasDoConfirmar(p3, lf, dpPreviaAuto(p3), {}));
  const tudo = [p1, p2, p3].reduce((a, x) => a.concat(linhasDoConfirmar(x, lf, dpPreviaAuto(x), {}) || []), []).sort();
  t("nenhuma linha fica sem dono: os três pedidos juntos alcançam as três linhas, cada uma uma vez", igual(tudo, [0, 1, 2]), tudo);
  t("pedido comum: a peça da tela devolve o mesmo que etapa-fila.js (linhasAConfirmar)", [p1, p2, p3].every((x) => igual(linhasDoConfirmar(x, lf, dpPreviaAuto(x), {}), linhasAConfirmar(x, lf, dpPreviaAuto(x)))));
  // o aviso de comprovante olha só as linhas do pedido
  const semComp = (idx) => (idx || []).filter((i) => partesSemComprovante(lf.linhas[i], "").length);
  t("ANTES: o aviso \"falta comprovante\" do pedido 1 cobrava o comprovante do brinde do pedido 2", igual(semComp(telaAntiga(p1, lf)), [1]), semComp(telaAntiga(p1, lf)));
  t("AGORA: o pedido 1 (com comprovante) não é barrado pelo brinde de outro pedido", igual(semComp(novo), []), semComp(novo));
  t("AGORA: o pedido 3 (sem comprovante) continua barrado pelo comprovante DELE", igual(semComp(linhasDoConfirmar(p3, lf, dpPreviaAuto(p3), {})), [2]));
}

titulo("2) Atendimento interno: dois pedidos no mesmo acerto, cada um com as suas posições");
{
  const lf = {id:"LF1", internoId:"AI1", origem:"interno", nome:"Cliente Ficticia", finalizado:true, linhas:[
    {tipo:"pagamento", forma:"pix", valor:300, partes:[parte(300, "b.jpg")]},
    {tipo:"pagamento", forma:"pix", valor:150, partes:[parte(150, "c.jpg")]},
    {tipo:"brinde", forma:"pix", valor:40, partes:[parte(40, "d.jpg")]}]};
  const a = {id:"d1", origem:"interno", internoId:"AI1", linhas:[0], status:"direcionado", valor:300, partes:[{forma:"pix", valor:300}]};
  const b = {id:"d2", origem:"interno", internoId:"AI1", linhas:[1, 2], status:"direcionado", valor:190, partes:[{forma:"pix", valor:150}, {forma:"pix", valor:40, brinde:true}]};
  t("ANTES: confirmar o pedido das posições [0] alcançava o brinde da posição 2 (de outro pedido)", igual(telaAntiga(a, lf), [0, 2]), telaAntiga(a, lf));
  t("AGORA: o pedido das posições [0] alcança só a linha 0", igual(linhasDoConfirmar(a, lf, dpPreviaAuto(a), {"AI1#0":1, "AI1#1":1, "AI1#2":1}), [0]), linhasDoConfirmar(a, lf, dpPreviaAuto(a), {}));
  t("AGORA: o pedido das posições [1,2] alcança o Pix e o brinde DELE", igual(linhasDoConfirmar(b, lf, dpPreviaAuto(b), {}), [1, 2]), linhasDoConfirmar(b, lf, dpPreviaAuto(b), {}));
  const lfIs = copia(lf); lfIs.linhas[1].isento = true;
  t("linha isenta nunca é confirmada", igual(linhasDoConfirmar(b, lfIs, dpPreviaAuto(b), {}), [2]), linhasDoConfirmar(b, lfIs, dpPreviaAuto(b), {}));
  const lfVz = copia(lf); lfVz.linhas[1].partes = [];
  t("linha sem parte (sem conta) nunca é confirmada", igual(linhasDoConfirmar(b, lfVz, dpPreviaAuto(b), {}), [2]), linhasDoConfirmar(b, lfVz, dpPreviaAuto(b), {}));
  // brinde até R$ 10,00 de pedido na fila: a isenção automática isenta, não se confirma como pagamento (igual a antes)
  const lfBr = {id:"LF2", internoId:"AI2", origem:"interno", linhas:[{tipo:"pagamento", forma:"pix", valor:300, partes:[parte(300, "e.jpg")]}, {tipo:"brinde", forma:"pix", valor:8, partes:[parte(8, null)]}]};
  const f = {id:"d3", origem:"interno", internoId:"AI2", linhas:[0, 1], status:"fila", valor:308, partes:[{forma:"pix", valor:300}, {forma:"pix", valor:8, brinde:true}], recebimentos:[], isencoes:[]};
  t("brinde de até R$ 10,00 que a isenção automática isenta: fora do Confirmar, antes e agora", igual(telaAntiga(f, lfBr), [0]) && igual(linhasDoConfirmar(f, lfBr, dpPreviaAuto(f), {}), [0]), [telaAntiga(f, lfBr), linhasDoConfirmar(f, lfBr, dpPreviaAuto(f), {})]);
  const semLinha = {id:"d4", origem:"interno", internoId:"AI1", linhas:[7], status:"direcionado", valor:10, partes:[{forma:"pix", valor:10}]};
  t("pedido cujas posições não existem mais no lançamento não confirma nada", igual(linhasDoConfirmar(semLinha, lf, dpPreviaAuto(semLinha), {}), []), linhasDoConfirmar(semLinha, lf, dpPreviaAuto(semLinha), {}));
}

titulo("3) Item automático da tela (lançamento sem pedido no Direcionar)");
{
  const lf = {id:"LF3", internoId:"AI3", origem:"interno", nome:"Cliente Ficticia", finalizado:true, linhas:[
    {tipo:"pagamento", forma:"pix", valor:300, partes:[parte(300, "f.jpg")]},
    {tipo:"brinde", forma:"pix", valor:40, partes:[parte(40, "g.jpg")]}]};
  const auto = {id:"AUTO_LF3", auto:true, lf, ls:[lf.linhas[0]], internoId:"AI3", origem:"interno", status:"direcionado"};
  t("brinde SEM pedido dono segue com o item automático, como antes (senão o acerto nunca ficaria conferido)", igual(telaAntiga(auto, lf), [0, 1]) && igual(linhasDoConfirmar(auto, lf, dpPreviaAuto(auto), {}), [0, 1]), [telaAntiga(auto, lf), linhasDoConfirmar(auto, lf, dpPreviaAuto(auto), {})]);
  const s = base(lf, []);
  const sNov = confirmaNoReducer(copia(s), "LF3", linhasDoConfirmar(auto, lf, dpPreviaAuto(auto), {}) || []);
  t("no reducer de verdade: o acerto do item automático fica conferido", sNov.lancFin[0].conferido===true && igual(oks(sNov, "LF3"), [true, true]), [sNov.lancFin[0].conferido, oks(sNov, "LF3")]);
  t("brinde que é de um pedido ATIVO (posição coberta) fica com o pedido, não com o item automático", igual(linhasDoConfirmar(auto, lf, dpPreviaAuto(auto), {"AI3#1":1}), [0]), linhasDoConfirmar(auto, lf, dpPreviaAuto(auto), {"AI3#1":1}));
  const lfR = {id:"LFR_PK9", origem:"rep", linhas:[{tipo:"pagamento", forma:"pix", valor:300, pid:"p7", partes:[parte(300, "h.jpg")]}, {tipo:"brinde", forma:"pix", valor:40, pid:"p8", partes:[parte(40, "i.jpg")]}]};
  const autoR = {id:"AUTO_LFR_PK9", auto:true, lf:lfR, ls:[lfR.linhas[0]], origem:"rep", status:"direcionado"};
  t("representante: brinde com código de um pedido ativo fica com o pedido", igual(linhasDoConfirmar(autoR, lfR, dpPreviaAuto(autoR), {"pid#p8":1}), [0]), linhasDoConfirmar(autoR, lfR, dpPreviaAuto(autoR), {"pid#p8":1}));
  t("representante: brinde sem pedido ativo segue com o item automático", igual(linhasDoConfirmar(autoR, lfR, dpPreviaAuto(autoR), {}), [0, 1]), linhasDoConfirmar(autoR, lfR, dpPreviaAuto(autoR), {}));
  const lfI = copia(lf); lfI.linhas[1].isento = true;
  t("brinde isento nunca entra", igual(linhasDoConfirmar(Object.assign({}, auto, {lf:lfI}), lfI, null, {}), [0]), linhasDoConfirmar(Object.assign({}, auto, {lf:lfI}), lfI, null, {}));
}

titulo("4) Propriedade (400 acertos sorteados, semente fixa)");
{
  let sem = 20261220; const rnd = () => { sem = (sem*1103515245+12345) & 0x7fffffff; return sem/0x7fffffff; }, pick = (a) => a[Math.floor(rnd()*a.length)];
  let nEntrou = 0, foraDoAntigo = 0, alheia = 0, semDono = 0, igualSemBrinde = 0, casosSemBrinde = 0;
  for(let k=0; k<400; k++){
    const rep = rnd()<0.5, n = 1+Math.floor(rnd()*5), linhas = [];
    for(let i=0; i<n; i++) linhas.push({tipo:rnd()<0.3 ? "brinde" : "pagamento", forma:pick(["pix", "maquininha", "link", "dinheiro"]), valor:20+Math.floor(rnd()*500), pid:rep ? "p"+i : undefined, isento:rnd()<0.1, partes:rnd()<0.1 ? [] : [parte(10, rnd()<0.6 ? "x"+i+".jpg" : null, {ok:rnd()<0.2})]});
    const lf = {id:rep ? "LFR_PKX" : "LFX", origem:rep ? "rep" : "interno", internoId:rep ? undefined : "AIX", linhas};
    const peds = []; if(rep) linhas.forEach((q, i) => peds.push({id:"r"+i, origem:"rep", kitId:"KX", pid:"p"+i, status:pick(["fila", "direcionado"]), valor:q.valor}));
    else { const corte = Math.floor(rnd()*(n+1)), g1 = [], g2 = []; linhas.forEach((q, i) => (i<corte ? g1 : g2).push(i)); [g1, g2].forEach((g, j) => { if(g.length) peds.push({id:"i"+j, origem:"interno", internoId:"AIX", linhas:g, status:"direcionado", valor:g.reduce((a, i) => a+linhas[i].valor, 0), partes:g.map((i) => ({forma:linhas[i].forma, valor:linhas[i].valor, brinde:linhas[i].tipo==="brinde"}))}); }); }
    const dono = {}; peds.forEach((x) => { const ant = telaAntiga(x, lf), nov = linhasDoConfirmar(x, lf, dpPreviaAuto(x), {}) || []; nEntrou += nov.length;
      nov.forEach((i) => { if(ant.indexOf(i)<0) foraDoAntigo++; const q = linhas[i]; if(rep ? q.pid!==x.pid : x.linhas.indexOf(i)<0) alheia++; dono[i] = (dono[i]||0)+1; });
      if(!linhas.some((q) => q.tipo==="brinde")){ casosSemBrinde++; if(igual(ant, nov)) igualSemBrinde++; } });
    linhas.forEach((q, i) => { if(!q.isento && (q.partes||[]).length && dono[i]!==1) semDono++; });
  }
  t("a peça nunca alcança linha que a tela antiga não alcançava (só tira, nunca acrescenta)", foraDoAntigo===0 && nEntrou>300, [foraDoAntigo, nEntrou]);
  t("nenhuma linha alcançada é de outro pedido", alheia===0, alheia);
  t("toda linha com parte e sem isenção tem exatamente um pedido que a confirma", semDono===0, semDono);
  t("acerto sem brinde: o Confirmar é igual ao de antes", casosSemBrinde>100 && igualSemBrinde===casosSemBrinde, [igualSemBrinde, casosSemBrinde]);
}

titulo("5) A tela usa a peça (pages/DirecionarPix.js, conferirAqui)");
{
  const fonte = fs.readFileSync(path.join(raiz, "src/apps/montagem/pages/DirecionarPix.js"), "utf8");
  const ini = fonte.indexOf("var conferirAqui = function("), fim = fonte.indexOf("var desfazerAqui = function(", ini), corpo = ini>=0 && fim>ini ? fonte.slice(ini, fim) : "";
  t("achei a função conferirAqui na tela", corpo.length>0);
  t("conferirAqui escolhe as linhas pela peça (linhasDoConfirmar)", /linhasDoConfirmar\(/.test(corpo));
  t("conferirAqui não tem mais o laço antigo sobre todas as linhas do acerto", !/l\.linhas\.forEach\(function\(q, i\)\{ if\(q\.isento \|\| isentaAq\[i\]/.test(corpo) && !/l\.linhas\.filter\(function\(q\)\{ return q && !q\.isento && \(q\.partes\|\|\[\]\)\.length && !\(q\.tipo==="pagamento"/.test(corpo));
  t("o aviso de comprovante e a confirmação usam a MESMA lista de linhas", (corpo.match(/linhasDoConfirmar\(/g) || []).length===1);
}

console.log("\n"+ok+" ok, "+falhou+" FALHOU");
process.exit(falhou ? 1 : 0);
