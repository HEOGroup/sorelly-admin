// TESTE: quando o Direcionar recusa os destinos, a tela não apaga o rascunho nem pula de pedido (20/12/2026, rodada DIRECIONAR, pedido do agente G).
// Defeito: pages/DirecionarPix.js, função confirmar, despachava "divisao" e "confirma" e, sem saber se foram aceitas, lançava a orientação (CP orient_lanc),
// apagava o rascunho e ia para o próximo pedido. Pior: com a "divisao" recusada, a "confirma" podia passar com destinos ANTIGOS guardados no pedido.
// Agora a tela pergunta antes (domain/direcionar-confirmar.js, recusaAoDirecionar): a mesma conta do reducer, numa cópia, sem gravar nada.
// Roda o reducer de verdade. Dado FICTÍCIO. Não toca em banco nem em servidor.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-direcionar-recusa-mantem-rascunho.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti";
import path from "node:path";
import fs from "node:fs";
const raiz = process.cwd();
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { PIX_PEQUENO_ATIVO } = await jiti.import("@/apps/montagem/domain/direcionar-pix");   // regra 22 (Pix abaixo de R$ 200,00) desligada em 21/12/2026
const dm = await jiti.import("@/apps/montagem/domain/direcionar-modulos");
let peca = {}; try { peca = await jiti.import("@/apps/montagem/domain/direcionar-confirmar"); } catch(e){ peca = {}; }
const recusaAoDirecionar = peca.recusaAoDirecionar || (() => null);

let ok = 0, falhou = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  ok      "+n); } else { falhou++; console.log("  FALHOU  "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)) : "")); } };
const titulo = (x) => console.log("\n"+x);
const copia = (v) => JSON.parse(JSON.stringify(v));

// estado dos módulos (o teste manda): EST[modulo] = "carregando" | "sem_acesso"; sem nada = "ok"
let EST = {}; dm.trocarLeitorDeModulos((c) => EST[c] || "ok");

// ── cadastro fictício: duas contas boas do CNPJ 34, uma Conta Garantida (não recebe Pix novo) e um fornecedor (conta de terceiro)
const DEST = [
  {id:"D34", nome:"CNPJ 34 · Loja Teste", tipo:"CNPJ", cnpjId:"34", ativo:true},
  {id:"DF", nome:"Fornecedor Teste", tipo:"FORNECEDOR", ativo:true}];
const base = () => ({usuario:"Financeiro", dp:{pix:[], kits:[], regras:[], contasRep:{}, contasRepExtra:{}}, lancFin:[], acertosConsignado:[],
  saldosContas:{blocos:[{id:"34", nome:"Loja Teste · 34"}], contas:[{id:"cT", nome:"Banco Teste", tipo:"PJ", bloco:"34", numerario:"PT1"}, {id:"cU", nome:"Banco Um", tipo:"PJ", bloco:"34", numerario:"PU1"}, {id:"cG", nome:"Banco Teste Conta Garantida", tipo:"PJ", bloco:"34", numerario:"PT1"}]},
  px:{contas:[{id:"PIX cT", label:"PIX - TESTE - 34", caixaId:"cT", chave:"teste34@exemplo.com", chaveTipo:"EMAIL", ativa:true}, {id:"PIX cU", label:"PIX - UM - 34", caixaId:"cU", chave:"um34@exemplo.com", chaveTipo:"EMAIL", ativa:true}, {id:"PIX cG", label:"PIX - GARANTIDA - 34", caixaId:"cG", chave:"garantida@exemplo.com", chaveTipo:"EMAIL", ativa:true}]},
  ff:{personas:[], prest:[], pix:[], repasses:[], dividas:[], hist:[], contasBanc:[]},
  cp:{destinos:copia(DEST), orientacoes:[], lanc:[]}, aviso:null});
const DP = (s, a) => reducer(s, Object.assign({type:"DP", por:"Financeiro"}, a));
const pedir = (s, o) => reducer(s, Object.assign({type:"REP_PAG", op:"pedir", kitId:"K1", rev:"Cliente Ficticia", rep:"Rep Teste", pid:"p1", forma:"pix", valor:500, parcelas:1, ctx:{vendas:1500, aPagar:500, pagos:[]}}, o));
const pix = (s, id) => ((s.dp && s.dp.pix)||[]).find((x) => x.id===id);
const BOA = [{destinoId:"D34", valor:500, via:"pix", conta:"Banco Teste"}], OUTRA = [{destinoId:"D34", valor:500, via:"pix", conta:"Banco Um"}];
// o que a tela ANTIGA fazia: despachava as duas ações, sem olhar o resultado
const telaAntiga = (s, id, divs) => DP(DP(s, {op:"divisao", id, divisoes:divs}), {op:"confirma", id});
// o que a tela faz AGORA: pergunta antes; com recusa, não despacha nada
const telaNova = (s, id, divs) => { const m = recusaAoDirecionar(s, id, divs, "Financeiro"); return m ? {s, recusa:m} : {s:telaAntiga(s, id, divs), recusa:""}; };

titulo("1) Destinos aceitos: nada muda");
{
  const s0 = pedir(base()), r = telaNova(s0, "rp1", BOA);
  t("conta boa: nenhuma recusa", r.recusa==="", r.recusa);
  t("o pedido é direcionado como antes", pix(r.s, "rp1").status==="direcionado" && pix(r.s, "rp1").divisoes[0].conta==="Banco Teste", pix(r.s, "rp1"));
  const antes = JSON.stringify(s0); recusaAoDirecionar(s0, "rp1", BOA, "Financeiro");
  t("perguntar não muda o estado (nem o pedido, nem o lançamento)", JSON.stringify(s0)===antes && pix(s0, "rp1").status==="fila");
}

titulo("2) Conta que não recebe Pix novo (Conta Garantida)");
{
  const s0 = pedir(base()), ruim = [{destinoId:"D34", valor:500, via:"pix", conta:"Banco Teste Conta Garantida"}];
  const ant = telaAntiga(s0, "rp1", ruim);
  t("o reducer recusa: o pedido continua na fila e o aviso diz o motivo", pix(ant, "rp1").status==="fila" && /Conta indisponível para Pix novo/.test((ant.aviso||{}).txt||""), (ant.aviso||{}).txt);
  const m = recusaAoDirecionar(s0, "rp1", ruim, "Financeiro");
  t("a tela sabe ANTES de despachar, com o mesmo texto do reducer", m===(ant.aviso||{}).txt && m.length>0, m);
  t("com a recusa a tela não despacha nada: o pedido fica como estava (sem os destinos recusados)", JSON.stringify(pix(telaNova(s0, "rp1", ruim).s, "rp1"))===JSON.stringify(pix(s0, "rp1")));
}

titulo("3) Módulo ainda sem ler do servidor (pedido do agente G)");
{
  const s0 = pedir(base());
  EST = {cp:"carregando"};
  const ant = telaAntiga(s0, "rp1", BOA), m = recusaAoDirecionar(s0, "rp1", BOA, "Financeiro");
  t("o reducer recusa a confirmação (contas ainda carregando)", pix(ant, "rp1").status==="fila" && /ainda não carregaram/.test((ant.aviso||{}).txt||""), (ant.aviso||{}).txt);
  t("a tela sabe ANTES, com o mesmo texto", m===(ant.aviso||{}).txt && m.length>0, m);
  EST = {cp:"sem_acesso"};
  t("conta sem acesso às Contas: a tela também sabe antes", /não abre as Contas/.test(recusaAoDirecionar(s0, "rp1", BOA, "Financeiro")||""), recusaAoDirecionar(s0, "rp1", BOA, "Financeiro"));
  EST = {};
  t("módulo carregado: a mesma escolha passa", recusaAoDirecionar(s0, "rp1", BOA, "Financeiro")==="");
}

titulo("4) Soma que não fecha e pedido sem destino");
{
  const s0 = pedir(base());
  const m1 = recusaAoDirecionar(s0, "rp1", [{destinoId:"D34", valor:400, via:"pix", conta:"Banco Teste"}], "Financeiro");
  t("soma de R$ 400,00 num pedido de R$ 500,00: recusa com o motivo", /soma dos destinos/.test(m1||""), m1);
  const m2 = recusaAoDirecionar(s0, "rp1", [], "Financeiro");
  t("nenhum destino: recusa com o motivo", /Escolha pelo menos um destino/.test(m2||""), m2);
  const m3 = recusaAoDirecionar(s0, "nao-existe", BOA, "Financeiro");
  t("pedido que não existe mais (outra tela tirou): recusa com o motivo", /não encontrado/.test(m3||""), m3);
}

titulo("5) O pior caso: destinos novos recusados e destinos ANTIGOS guardados no pedido");
{
  // o pedido já tem destinos guardados (uma escolha anterior, aceita e ainda não confirmada). O rascunho novo manda R$ 100,00 de Pix para um fornecedor:
  // Pix abaixo de R$ 200,00 não vai para terceiro e não há Itaú Marco PJ no cadastro, então a "divisao" nova é recusada.
  const s0 = DP(pedir(base()), {op:"divisao", id:"rp1", divisoes:OUTRA});
  t("preparo: o pedido está na fila com os destinos antigos guardados (Banco Um)", pix(s0, "rp1").status==="fila" && pix(s0, "rp1").divisoes[0].conta==="Banco Um");
  const novo = [{destinoId:"D34", valor:400, via:"pix", conta:"Banco Teste"}, {destinoId:"DF", valor:100, via:"pix", conta:""}];
  if(!PIX_PEQUENO_ATIVO){   // 21/12/2026 (Lucas): sem o limite de R$ 200,00 a divisão nova é aceita; R$ 100,00 vai para o fornecedor escolhido
    const r = telaNova(s0, "rp1", novo);
    t("regra de R$ 200,00 desligada: a tela não recebe recusa", !r.recusa, r.recusa);
    t("regra de R$ 200,00 desligada: R$ 100,00 fica no fornecedor escolhido, sem ir para o Itaú Marco PJ", pix(r.s, "rp1").divisoes.some((d) => d.destinoId==="DF" && d.valor===100 && !d.redirecionadoDe), pix(r.s, "rp1").divisoes);
  } else {
  const ant = telaAntiga(s0, "rp1", novo);
  t("ANTES (defeito): a tela despachava assim mesmo e o pedido saía direcionado para a conta ANTIGA, que não era a da tela", pix(ant, "rp1").status==="direcionado" && pix(ant, "rp1").divisoes.length===1 && pix(ant, "rp1").divisoes[0].conta==="Banco Um", pix(ant, "rp1"));
  const r = telaNova(s0, "rp1", novo);
  t("AGORA: a tela recebe o motivo antes e não despacha", /Itaú Marco PJ indisponível/.test(r.recusa), r.recusa);
  t("AGORA: o pedido continua na fila, sem direcionamento para conta que ninguém escolheu", pix(r.s, "rp1").status==="fila" && r.s===s0);
  }
}

titulo("6) Propriedade (300 escolhas sorteadas, semente fixa): a tela só segue quando o reducer aceita");
{
  let sem = 2287157; const rnd = () => { sem = (sem*1103515245+12345) & 0x7fffffff; return sem/0x7fffffff; }, pick = (a) => a[Math.floor(rnd()*a.length)];
  let iguais = 0, aceitos = 0, recusados = 0, textoIgual = 0, mudou = 0; const dif = [];
  for(let k=0; k<300; k++){
    EST = rnd()<0.15 ? {[pick(["cp", "pf", "ff"])]:pick(["carregando", "sem_acesso"])} : {};
    const s0 = pedir(base()), n = 1+Math.floor(rnd()*2), divs = []; let resto = rnd()<0.2 ? 450 : 500;
    for(let i=0; i<n; i++){ const v = i===n-1 ? resto : pick([100, 250, 300]); resto -= v; divs.push({destinoId:pick(["D34", "D34", "DF"]), valor:v, via:pick(["pix", "pix", "link"]), conta:pick(["Banco Teste", "Banco Um", "Banco Teste Conta Garantida", ""])}); }
    divs.forEach((d) => { if(d.destinoId==="DF") d.conta = ""; });
    const antes = JSON.stringify(s0), m = recusaAoDirecionar(s0, "rp1", divs, "Financeiro"); if(JSON.stringify(s0)!==antes) mudou++;
    const s1 = DP(s0, {op:"divisao", id:"rp1", divisoes:divs}), aceitouDiv = s1.dp!==s0.dp, s2 = DP(s1, {op:"confirma", id:"rp1"}), aceitou = aceitouDiv && pix(s2, "rp1").status==="direcionado";
    if(aceitou) aceitos++; else recusados++;
    if((m==="")===aceitou) iguais++; else dif.push({divs, m, status:pix(s2, "rp1").status, EST});
    if(!aceitou){ const txt = !aceitouDiv ? (s1.aviso||{}).txt : (s2.aviso||{}).txt; if(m===txt) textoIgual++; else dif.push({divs, m, txt}); }
  }
  EST = {};
  t("recusaAoDirecionar vazia ⇔ o reducer aceita a divisão e confirma (300 de 300)", iguais===300, dif.slice(0, 2));
  t("a amostra tem os dois lados (aceitos e recusados)", aceitos>30 && recusados>30, [aceitos, recusados]);
  t("em toda recusa o texto da tela é o texto do reducer", textoIgual===recusados, [textoIgual, recusados, dif.slice(0, 1)]);
  t("perguntar nunca muda o estado", mudou===0, mudou);
}

titulo("7) A tela pergunta antes de despachar (pages/DirecionarPix.js, confirmar)");
{
  const fonte = fs.readFileSync(path.join(raiz, "src/apps/montagem/pages/DirecionarPix.js"), "utf8");
  const ini = fonte.indexOf("var confirmar = function(){"), fim = fonte.indexOf("var alternaJunto = function(", ini), corpo = ini>=0 && fim>ini ? fonte.slice(ini, fim) : "";
  const iRec = corpo.indexOf("recusaAoDirecionar("), iDiv = corpo.indexOf("c.d({type:\"DP\", op:\"divisao\""), iOri = corpo.indexOf("op:\"orient_lanc\""), iApaga = corpo.indexOf("delete n[sel.id]");
  t("achei a função confirmar na tela", corpo.length>0 && iDiv>0 && iOri>0 && iApaga>0);
  t("confirmar pergunta a recusa ANTES de despachar a divisão", iRec>0 && iRec<iDiv, [iRec, iDiv]);
  t("com recusa, confirmar mostra o motivo e para (não lança orientação, não apaga o rascunho, não troca de pedido)", /recusaAoDirecionar\([^;]*\);\s*if\((\w+)\)\{\s*setErro\(\1\);\s*return;\s*\}/.test(corpo) && iRec<iOri && iRec<iApaga);
}

console.log("\n"+ok+" ok, "+falhou+" FALHOU");
process.exit(falhou ? 1 : 0);
