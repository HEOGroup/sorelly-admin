// Teste do DIRECIONAMENTO RECUSADO (Lucas, 22/12/2026, acerto 001261). Cadastros e valores FICTÍCIOS. Sem banco, nada grava. Roda o reducer de verdade.
// 1) Valor acima do disponível do prestador: a tela avisa ANTES de enviar, com a mesma conta do servidor. 2) Se o servidor recusar mesmo assim, o pedido volta para a fila e nada fica preso
//    em Negociações nem na Família: o saldo volta a ficar disponível.
// Uso: node scripts/testar-recusa-nao-prende-lancamento.mjs
import path from "node:path";
import fs from "node:fs";
import { createJiti } from "jiti";
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const raiz = process.cwd(), jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { novo } = await jiti.import("@/apps/montagem/state/store");
const { recusaAoDirecionar } = await jiti.import("@/apps/montagem/domain/direcionar-confirmar");
const { disponivelDoDestino } = await jiti.import("@/apps/montagem/domain/posicao-estado");
const L = await jiti.import("@/apps/montagem/domain/limite-fornecedor");
const dm = await jiti.import("@/apps/montagem/domain/direcionar-modulos"); dm.trocarLeitorDeModulos(() => "ok");
let ok = 0, falha = 0; const t = (n, c, x) => { if(c) ok++; else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+JSON.stringify(x) : "")); } };
const hoje = new Date(Date.now()-3*3600e3).toISOString().slice(0, 10), copia = (v) => JSON.parse(JSON.stringify(v)), eq = (a, b) => Math.abs(a-b)<0.005;
const forn = (id, nome) => ({ id, nome, cat:"Representante", tipo:"prestador", vinculo:"externo", ciclo:{ cortes:[31], prazoDias:0, periodicidade:"venc" }, formas:["pix_revendedora"] });
const ped = (id, fornId, v) => ({ id, fornId, numero:"T"+id, data:hoje, nfTipo:"sem", semNota:true, comNF:0, semNF:v, total:v, cnpj:"Sem NF", nfNum:"", parcelas:[{ venc:hoje, valor:v, forma:"pix_revendedora", conta:"—", status:"Pendente" }] });
const b0 = novo(), ID = "PTESTE1";
const base = () => Object.assign({}, b0, { pf:Object.assign({}, copia(b0.pf), { fornecedores:b0.pf.fornecedores.concat([forn(990, "Prestadora Um Teste"), forn(991, "Prestadora Dois Teste")]), pedidos:b0.pf.pedidos.concat([ped(99001, 990, 145.69), ped(99002, 991, 78)]) }),
  cp:Object.assign({}, b0.cp, { orientacoes:[], destinos:[{ id:"P1", nome:"Prestadora Um Teste", tipo:"PRESTADOR", fornId:990, ativo:true, cnpjId:"" }, { id:"P2", nome:"Prestadora Dois Teste", tipo:"PRESTADOR", fornId:991, ativo:true, cnpjId:"" }] }),
  dp:Object.assign({}, b0.dp, { pix:[{ id:ID, quem:"Cliente Ficticia", forma:"pix", valor:259.2, status:"fila", origem:"interno", divisoes:[], partes:[{ forma:"pix", valor:259.2 }], linhas:[0], internoId:"ITESTE1", recebidoEm:Date.now() }] }),
  lancFin:[{ id:"LFITESTE1", internoId:"ITESTE1", nome:"Cliente Ficticia", linhas:[{ tipo:"pagamento", forma:"pix", valor:259.2, partes:[{ ok:false, valor:259.2, descricao:"", comprovante:null }] }] }], aviso:null });
const div = (a, b) => [["P1", a], ["P2", b]].filter((x) => x[1]>0).map(([destinoId, valor]) => ({ destinoId, valor, via:"pix", conta:"", casa:"", regra:0, parte:"pix#0" }));
const pd = (s) => s.dp.pix.find((x) => x.id===ID), presos = (s) => s.pf.lancamentos.filter((l) => String(l.origemPix||"").startsWith(ID+"#") && !l.retirado), autos = (s) => s.pf.pedidos.filter((p) => p.auto && (p.fornId===990 || p.fornId===991)).length;
const disp = (s, d) => disponivelDoDestino({ pf:s.pf, cp:s.cp, dp:s.dp.pix, lancFin:s.lancFin, meios:[], contas:[] }, d).disponivel;
const direciona = (s, dv) => reducer(reducer(s, { type:"DP", op:"divisao", id:ID, divisoes:dv, por:"Teste" }), { type:"DP", op:"confirma", id:ID, por:"Teste" });
const responde = (s, ped0, extra) => reducer(s, Object.assign({ type:"SYNC_MODULO", chave:"pag", conteudo:{ ["dp_"+ID]:ped0 } }, extra));

// 1) a tela avisa antes
const s0 = base(), antes = JSON.stringify([s0.dp, s0.pf]);
t("1 preparo: disponível 145,69 e 78,00", eq(disp(s0, "P1"), 145.69) && eq(disp(s0, "P2"), 78), [disp(s0, "P1"), disp(s0, "P2")]);
const m = recusaAoDirecionar(s0, ID, div(145.69, 113.51), "Teste");
t("1 113,51 para quem só tem 78,00: avisa quem, quanto pode e quanto foi mandado", /Prestadora Dois Teste/.test(m) && /R\$ 78,00/.test(m) && /R\$ 113,51/.test(m) && !/Prestadora Um/.test(m), m);
t("1 perguntar não muda o estado", JSON.stringify([s0.dp, s0.pf])===antes);
const s78 = base(); s78.dp.pix[0].valor = 223.69; s78.dp.pix[0].partes[0].valor = 223.69;
t("1 no limite exato (145,69 e 78,00): passa", recusaAoDirecionar(s78, ID, div(145.69, 78), "Teste")==="", recusaAoDirecionar(s78, ID, div(145.69, 78), "Teste"));
// 2) a tela e o servidor dão a mesma resposta
let iguais = 0, sim = 0, nao = 0, sem = 7; const rnd = () => { sem = (sem*1103515245+12345)&0x7fffffff; return sem/0x7fffffff; };
for(let i=0; i<200; i++){ const a = Math.round(rnd()*30000)/100+0.01, b = Math.round(rnd()*15000)/100+0.01, tot = Math.round((a+b)*100)/100, s = base(); s.dp.pix[0].valor = tot; s.dp.pix[0].partes[0].valor = tot;
  const tela = recusaAoDirecionar(s, ID, div(a, b), "Teste")==="", g = { ["dp_"+ID]:pd(s) }, n = { ["dp_"+ID]:Object.assign({}, pd(s), { status:"direcionado", divisoes:div(a, b) }) };
  const serv = L.aplicarLimite({ pf:s.pf, cp:s.cp, dp:s.dp.pix, lancFin:s.lancFin, meios:[], contas:[] }, g, n, ["dp_"+ID], {}).length===0; if(tela===serv) iguais++; if(serv) sim++; else nao++; }
t("2 200 divisões sorteadas: tela e servidor concordam em todas", iguais===200 && sim>20 && nao>20, [iguais, sim, nao]);
// 3) recusa do servidor (tela com saldo velho): nada fica preso
const s1 = direciona(s0, div(145.69, 113.51));
t("3 preparo: a confirmação criou os dois lançamentos e o ajuste", pd(s1).status==="direcionado" && presos(s1).length===2 && autos(s1)===1, [pd(s1).status, presos(s1).length, autos(s1)]);
const s2 = responde(s1, copia(pd(s0)), { devolvido:true });
t("3 o pedido volta para a fila", pd(s2).status==="fila" && !pd(s2).divisoes.length);
t("3 nenhum lançamento preso e nenhum ajuste automático", presos(s2).length===0 && autos(s2)===0, [presos(s2), autos(s2)]);
t("3 o disponível volta a 145,69 e 78,00", eq(disp(s2, "P1"), 145.69) && eq(disp(s2, "P2"), 78), [disp(s2, "P1"), disp(s2, "P2")]);
t("3 os lançamentos dos outros não mudam", s2.pf.lancamentos.length===s0.pf.lancamentos.length);
const s3 = direciona(Object.assign({}, s2, { dp:s78.dp }), div(145.69, 78));
t("3 direcionar de novo nas mesmas contas funciona", pd(s3).status==="direcionado" && presos(s3).length===2 && autos(s3)===0, presos(s3).map((l) => l.valor));
t("3 pedido devolvido como apagado também limpa", presos(responde(s1, null, { devolvido:true })).length===0);
// 4) o que NÃO pode limpar
t("4 resposta com o pedido direcionado: os lançamentos ficam", presos(responde(s1, copia(pd(s1)), { devolvido:true })).length===2);
t("4 pedido cancelado: quem cancela cuida do lançamento", presos(responde(s1, Object.assign(copia(pd(s1)), { status:"cancelado" }), { devolvido:true })).length===2);
t("4 leitura comum (não é resposta a um envio): os lançamentos ficam", presos(responde(s1, copia(pd(s0)), {})).length===2);
// 5) a sincronização marca a resposta do servidor
t("5 lib/sync-modulos.js marca devolvido:true", /conteudo:aplica, devolvido:true/.test(fs.readFileSync(path.join(raiz, "src/apps/montagem/lib/sync-modulos.js"), "utf8")));
console.log(ok+" ok, "+falha+" falha(s)"); process.exit(falha ? 1 : 0);
