// TESTE: (1) pagamento já realizado, isenção e "Pedir link" perguntam a recusa ANTES de despachar; (2) a conta escolhida na linha grava a referência do destino; (3) o reconhecimento do comprovante recebe essa referência.
// 20/12/2026, rodada DIRECIONAR (pedidos I 5.5 e A2 5.2 / 5.4). Peças: domain/direcionar-confirmar.js (recusaDaAcao, recusaAoDirecionar, parteComContaEscolhida). Roda o reducer de verdade.
// Dado FICTÍCIO. Não toca em banco nem em servidor. Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-direcionar-acoes-recusa.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti";
import path from "node:path";
import fs from "node:fs";
const raiz = process.cwd();
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const dm = await jiti.import("@/apps/montagem/domain/direcionar-modulos");
const peca = await jiti.import("@/apps/montagem/domain/direcionar-confirmar");
const recusaDaAcao = peca.recusaDaAcao || (() => null), parteComContaEscolhida = peca.parteComContaEscolhida || ((p, id, rot) => Object.assign({}, p, { descricao: rot })), recusaAoDirecionar = peca.recusaAoDirecionar;

let ok = 0, falhou = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  ok      "+n); } else { falhou++; console.log("  FALHOU  "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)).slice(0, 500) : "")); } };
const titulo = (x) => console.log("\n"+x);
const copia = (v) => JSON.parse(JSON.stringify(v));
let EST = {}; dm.trocarLeitorDeModulos((c) => EST[c] || "ok");

const DEST = [{id:"D34", nome:"CNPJ 34 · Loja Teste", tipo:"CNPJ", cnpjId:"34", ativo:true}, {id:"D59", nome:"CNPJ 59 · Outra Loja", tipo:"CNPJ", cnpjId:"59", ativo:true}, {id:"DF", nome:"Fornecedor Teste", tipo:"FORNECEDOR", ativo:true}];
const base = () => ({usuario:"Financeiro", dp:{pix:[], kits:[], regras:[], contasRep:{}, contasRepExtra:{}}, lancFin:[], acertosConsignado:[],
  saldosContas:{blocos:[{id:"34", nome:"Loja Teste · 34"}], contas:[{id:"cT", nome:"Banco Teste", tipo:"PJ", bloco:"34", numerario:"PT1"}, {id:"cU", nome:"Banco Um", tipo:"PJ", bloco:"34", numerario:"PU1"}]},
  px:{contas:[{id:"PIX cT", label:"PIX - TESTE - 34", caixaId:"cT", chave:"teste34@exemplo.com", chaveTipo:"EMAIL", ativa:true}, {id:"PIX cU", label:"PIX - UM - 34", caixaId:"cU", chave:"um34@exemplo.com", chaveTipo:"EMAIL", ativa:true}]},
  ff:{personas:[], prest:[], pix:[], repasses:[], dividas:[], hist:[], contasBanc:[]}, cp:{destinos:copia(DEST), orientacoes:[], lanc:[]}, aviso:null});
const DP = (s, a) => reducer(s, Object.assign({type:"DP", por:"Financeiro"}, a));
const pedir = (s, o) => reducer(s, Object.assign({type:"REP_PAG", op:"pedir", kitId:"K1", rev:"Cliente Ficticia", rep:"Rep Teste", pid:"p1", forma:"pix", valor:500, parcelas:1, ctx:{vendas:1500, aPagar:500, pagos:[]}}, o));
const pix = (s, id) => ((s.dp && s.dp.pix)||[]).find((x) => x.id===id);
const HOJE = (() => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate()); })();
// o que a tela faz AGORA: pergunta antes; com recusa, mostra o motivo, não despacha e NÃO fecha o formulário
const tela = (s, acao) => { const m = recusaDaAcao(s, acao); return m ? {s, recusa:m, formAberto:true} : {s:DP(s, acao), recusa:"", formAberto:false}; };

titulo("1) Pagamento já realizado (botão Registrar)");
{
  const s0 = pedir(base()), boa = {op:"realizado", id:"rp1", valor:500, data:HOJE, destinoId:"D34", conta:"Banco Teste", via:"pix", por:"Financeiro"};
  let r = tela(s0, boa);
  t("registro aceito: nenhuma recusa e o pagamento entra como antes", r.recusa==="" && !r.formAberto && (pix(r.s, "rp1").recebimentos||[]).length===1, [r.recusa, pix(r.s, "rp1").recebimentos]);
  const antes = JSON.stringify(s0); recusaDaAcao(s0, boa);
  t("perguntar não muda o estado", JSON.stringify(s0)===antes);
  r = tela(s0, Object.assign({}, boa, {valor:900}));
  t("valor acima do saldo: recusa com o motivo, nada registrado, formulário continua aberto", /passa do saldo/.test(r.recusa) && r.formAberto && !(pix(r.s, "rp1").recebimentos||[]).length, r.recusa);
  r = tela(s0, Object.assign({}, boa, {data:"2999-01-01"}));
  t("data no futuro: recusa com o motivo", /futuro/.test(r.recusa) && r.formAberto, r.recusa);
  r = tela(s0, Object.assign({}, boa, {destinoId:""}));
  t("sem a conta que recebeu: recusa com o motivo", /Escolha a conta/.test(r.recusa) && r.formAberto, r.recusa);
  const dir = DP(DP(s0, {op:"divisao", id:"rp1", divisoes:[{destinoId:"D34", valor:500, via:"pix", conta:"Banco Teste"}]}), {op:"confirma", id:"rp1"});
  r = tela(dir, boa);
  t("pedido que já saiu da fila: recusa com o motivo", pix(dir, "rp1").status==="direcionado" && /Reabra o pedido/.test(r.recusa) && r.formAberto, r.recusa);
  // fecha pelo saldo com destino que lança em Negociações e o módulo ainda não foi lido
  EST = {pf:"carregando"};
  const forn = Object.assign({}, boa, {destinoId:"DF", conta:""}), mF = recusaDaAcao(s0, forn), rAnt = DP(s0, forn);
  t("fecha pelo saldo com módulo ainda sem ler: a pergunta devolve o MESMO motivo que o reducer daria", !!mF && mF===((rAnt.aviso||{}).txt||"") && pix(rAnt, "rp1").status==="fila", [mF, (rAnt.aviso||{}).txt]);
  EST = {};
  t("com o módulo lido, o mesmo registro é aceito", recusaDaAcao(s0, forn)==="", recusaDaAcao(s0, forn));
}

titulo("2) Isenção (botão Confirmar da isenção)");
{
  const s0 = pedir(base());
  let r = tela(s0, {op:"isentar", id:"rp1", n:0, brinde:false, valor:10, motivo:"Vender como brinde", por:"Financeiro"});
  t("isentar pagamento que não é diferença do brinde: recusa com o motivo, formulário continua aberto", /só para a diferença do brinde/.test(r.recusa) && r.formAberto && !((pix(r.s, "rp1").isencoes||[]).length), r.recusa);
  r = tela(s0, {op:"isentar", id:"rp1", n:0, brinde:true, valor:0, motivo:"Vender como brinde", por:"Financeiro"});
  t("valor zero: recusa com o motivo", /Informe o valor/.test(r.recusa) && r.formAberto, r.recusa);
  r = tela(s0, {op:"isentar", id:"rp1", n:0, brinde:true, valor:10, motivo:"Vender como brinde", por:"Financeiro"});
  t("isenção aceita: nenhuma recusa (igual ao reducer)", r.recusa==="" && !r.formAberto, r.recusa);
  t("ação que não tem nada a fazer (isenção já efetivada) não vira recusa", recusaDaAcao(s0, {op:"efetiva_isencao", id:"rp1", por:"Financeiro"})==="");
}

titulo("3) Pedir link: o pedido só é direcionado junto quando o Direcionar aceita");
{
  const s0 = pedir(base(), {forma:"link", pid:"pL"}), divs = [{destinoId:"D34", valor:500, via:"link", conta:""}];
  t("destino aceito: nenhuma recusa", recusaAoDirecionar(s0, "rpL", divs, "Financeiro")==="", recusaAoDirecionar(s0, "rpL", divs, "Financeiro"));
  const m = recusaAoDirecionar(s0, "rpL", [{destinoId:"D34", valor:300, via:"link", conta:""}], "Financeiro");
  t("soma que não fecha: recusa com o motivo (a tela não pede o link nem despacha)", !!m, m);
  const src = fs.readFileSync(path.join(raiz, "src/apps/montagem/pages/DirecionarPix.js"), "utf8");
  const iLk = src.indexOf('var linkBtn = function()'), trecho = src.slice(iLk, src.indexOf("var editarBtn", iLk));
  t("a tela pergunta a recusa ANTES de pedir o link e de despachar", iLk>0 && /recusaAoDirecionar\(/.test(trecho) && trecho.indexOf("recusaAoDirecionar(") < trecho.indexOf("pedirLink(sel, p, lnK, ctK)") && trecho.indexOf("recusaAoDirecionar(") < trecho.indexOf('op:"confirma"'), trecho.slice(0, 200));
  t("Registrar e a isenção perguntam a recusa antes de despachar e de fechar o formulário", /recusaDaAcao\(s, aRz\)[^\n]*setRzAb\(null\)/.test(src) && /recusaDaAcao\(s, aIs\)[^\n]*setIsenAb\(null\)/.test(src));
}

titulo("4) Conta escolhida na linha: a referência do destino acompanha o texto");
{
  const pix0 = {chave:"antiga@exemplo.com", em:1}, velha = {descricao:"CNPJ 34 · Loja Teste · Banco Teste", valor:500, ok:false, comprovante:{nome:"c.jpg", url:"/api/arquivo/ar_c.jpg"}, destinoId:"D34", contaId:"cT", contaOrigem:"sc", pix:pix0, extras:[{nome:"d.jpg"}]};
  const n = parteComContaEscolhida(velha, "D59", "CNPJ 59 · Outra Loja · Banco Um");
  t("conta trocada: texto novo e referência do destino NOVO", n.descricao==="CNPJ 59 · Outra Loja · Banco Um" && n.destinoId==="D59", n);
  t("a identidade e a instrução do Pix da conta anterior saem (não fica nome de uma conta com chave de outra)", !("contaId" in n) && !("contaOrigem" in n) && !("pix" in n), n);
  t("valor, comprovante, arquivos a mais e confirmação ficam como estavam", n.valor===500 && n.ok===false && n.comprovante.url==="/api/arquivo/ar_c.jpg" && n.extras.length===1);
  t("a parte original não é alterada", velha.destinoId==="D34" && velha.pix===pix0 && velha.descricao==="CNPJ 34 · Loja Teste · Banco Teste");
  const semConta = parteComContaEscolhida({descricao:"", valor:80, ok:false, comprovante:null}, "D34", "CNPJ 34 · Loja Teste");
  t("parte que ainda não tinha conta (maquininha sem cadastro, Pix já pago): ganha o texto e a referência", semConta.descricao==="CNPJ 34 · Loja Teste" && semConta.destinoId==="D34" && semConta.valor===80, semConta);
  const igual = parteComContaEscolhida(velha, "D34", velha.descricao);
  t("mesma conta escolhida de novo: nada se perde", igual.destinoId==="D34" && igual.contaId==="cT" && igual.pix===pix0);
  t("sem destino: a referência antiga não fica", !("destinoId" in parteComContaEscolhida(velha, "", "Outro texto")));
  const src = fs.readFileSync(path.join(raiz, "src/apps/montagem/pages/DirecionarPix.js"), "utf8");
  t("a tela passa a referência do destino ao reconhecimento do comprovante", /did:p\.destinoId\|\|""/.test(src) && /return conferir\(\{[^\n]*destinoId:sb\.did\|\|""\}/.test(src));
  t("a conta escolhida na linha é gravada pela peça (texto + referência)", /mudaPartes\(lyM, sb\.ps, function\(p\)\{ return parteComContaEscolhida\(p, dM\.id, rotuloDestino\(dM, cta\|\|""\)\); \}\)/.test(src));
}
console.log("\nDIRECIONAR · ações e recusa: "+ok+" ok, "+falhou+" FALHOU");
process.exit(falhou ? 1 : 0);
