// Teste dos Pagamentos Automáticos (05/12/2026): cartão da representante com uma maquininha só vai sozinho para ela. Roda: node scripts/testar-pagamentos-automaticos.mjs
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { dpPlanoMaqUnica, dpMaqsDaRep, dpAutoCfg, saldoPedido, vivos } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
let ok=0, falha=0; const t=(n,c,x)=>{ if(c){ok++; console.log("  OK   "+n);} else {falha++; console.log("  FALHA "+n+(x?" -> "+x:""));} };
const base = () => ({
  dp:{pix:[], regras:[], contasRep:{}, contasRepExtra:{}}, lancFin:[], acertosConsignado:[],
  cp:{destinos:[{id:"D34", nome:"CNPJ 34 · Sorelly Atacadista", tipo:"CNPJ", cnpjId:"34", ativo:true}, {id:"D46", nome:"CNPJ 46 · Mayz", tipo:"CNPJ", cnpjId:"46", ativo:true}], orientacoes:[]},
  lp:{meios:[{id:"M1", tipo:"MAQUININHA", nome:"Getnet Ana", cnpjId:"34", ativo:true}, {id:"M2", tipo:"MAQUININHA", nome:"Stone Bia", cnpjId:"46", ativo:true}, {id:"M3", tipo:"MAQUININHA", nome:"Rede Bia", cnpjId:"34", ativo:true}, {id:"M4", tipo:"MAQUININHA", nome:"Velha Cris", cnpjId:"34", ativo:false}],
    vinculos:[{id:"V1", representante:"Ana Souza", maquininhaId:"M1"}, {id:"V2", representante:"Bia Lima", maquininhaId:"M2"}, {id:"V3", representante:"Bia Lima", maquininhaId:"M3"}, {id:"V4", representante:"Cris Dias", maquininhaId:"M4"}], revendedoras:[]}});
const pedir = (s, o) => reducer(s, Object.assign({type:"REP_PAG", op:"pedir", kitId:"K1", pid:"p1", rev:"Fulana", rep:"Ana Souza", forma:"credito", valor:500, ctx:{aPagar:500}}, o));
const ped = (s, pid) => s.dp.pix.find(x => x.pid === (pid||"p1"));

console.log("1. uma maquininha ativa: cartão vai sozinho");
let s = pedir(base(), {});
t("pedido criado e direcionado sem o Financeiro", ped(s) && ped(s).status==="direcionado", ped(s) && ped(s).status);
t("destino = CNPJ da maquininha (34), valor inteiro, via maquininha", ped(s).divisoes.length===1 && ped(s).divisoes[0].destinoId==="D34" && ped(s).divisoes[0].valor===500 && ped(s).divisoes[0].via==="maquininha", JSON.stringify(ped(s).divisoes));
t("marcado como automático, com histórico", ped(s).confirmadoPor==="Automático" && /maquininha única/.test(ped(s).autoRegra||"") && ped(s).historico.some(h => h.por==="Automático"));
t("NÃO conta como recebido (sem recebimento, saldo inteiro em aberto)", vivos(ped(s).recebimentos).length===0 && saldoPedido(ped(s)).recebido===0, JSON.stringify(saldoPedido(ped(s))));
t("sem aviso de Pix direcionado na tela de quem pediu", !s.aviso || !/direcionado/i.test(s.aviso.txt||""), JSON.stringify(s.aviso));
const s1b = pedir(s, {});
t("pedir de novo não duplica (idempotente)", s1b.dp.pix.filter(x => x.kitId==="K1").length===1 && ped(s1b).divisoes.length===1);

console.log("2. débito também; Pix e link não");
t("débito direcionado", ped(pedir(base(), {forma:"debito"})).status==="direcionado");
t("Pix fica na fila", ped(pedir(base(), {forma:"pix"})).status==="fila");
t("link fica na fila", ped(pedir(base(), {forma:"link"})).status==="fila");

console.log("3. exceções ficam na fila para o Financeiro");
let s3 = pedir(base(), {rep:"Bia Lima"});
t("duas maquininhas ativas: fila", ped(s3).status==="fila" && /2 maquininhas/.test(dpPlanoMaqUnica(s3, ped(s3).id).motivo), dpPlanoMaqUnica(s3, ped(s3).id).motivo);
s3 = pedir(base(), {rep:"Cris Dias"});
t("maquininha inativa: fila", ped(s3).status==="fila" && /inativa/.test(dpPlanoMaqUnica(s3, ped(s3).id).motivo));
s3 = pedir(base(), {rep:"Dora Sem"});
t("sem maquininha: fila", ped(s3).status==="fila" && /sem maquininha/.test(dpPlanoMaqUnica(s3, ped(s3).id).motivo));
const b4 = base(); b4.cp.destinos[0].ativo = false; s3 = pedir(b4, {});
t("CNPJ sem destino ativo: fila", ped(s3).status==="fila");

console.log("4. regra desligada e religada (persistida em dp.auto)");
let s4 = reducer(base(), {type:"DP", op:"auto_cfg", chave:"maqUnica", valor:false, por:"Teste"});
t("regra gravada como desligada, com histórico", dpAutoCfg(s4.dp).maqUnica===false && s4.dp.autoHist.length===1);
s4 = pedir(s4, {});
t("com a regra desligada o cartão fica na fila", ped(s4).status==="fila");
s4 = reducer(s4, {type:"DP", op:"auto_cfg", chave:"maqUnica", valor:true, por:"Teste"});
s4 = reducer(s4, {type:"DP", op:"auto_pendentes", por:"Teste"});
t("religada + aplicar aos pendentes: sai da fila", ped(s4).status==="direcionado" && ped(s4).confirmadoPor==="Automático");
const s4b = reducer(s4, {type:"DP", op:"auto_pendentes", por:"Teste"});
t("aplicar de novo não muda nada", JSON.stringify(s4b.dp.pix)===JSON.stringify(s4.dp.pix));

console.log("5. troca de forma na fila");
let s5 = pedir(base(), {forma:"pix"});
s5 = reducer(s5, {type:"REP_PAG", op:"forma", kitId:"K1", pid:"p1", forma:"credito", rep:"Ana Souza"});
t("Pix trocado para crédito: direciona sozinho", ped(s5).status==="direcionado", ped(s5).status);

console.log("6. dois pagamentos no mesmo acerto");
let s6 = pedir(base(), {valor:300, ctx:{aPagar:500}});
s6 = pedir(s6, {pid:"p2", forma:"pix", valor:200, ctx:{aPagar:500}});
t("cartão direcionado e Pix na fila, sem misturar", ped(s6, "p1").status==="direcionado" && ped(s6, "p2").status==="fila");
t("maquininhas da Ana = 1; da Bia = 2", dpMaqsDaRep(base().lp, "Ana Souza").length===1 && dpMaqsDaRep(base().lp, "Representante Bia Lima").length===2);

console.log("\n"+ok+" ok, "+falha+" falha(s)"); process.exit(falha ? 1 : 0);
