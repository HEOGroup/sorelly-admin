// Teste (05/12/2026, Marcus): ações individuais por parte do pagamento no Direcionar, inclusive pagamento DIVIDIDO. Dados INVENTADOS.
// Confirmar só uma parte não conclui o acerto; confirmar a outra conclui; desfazer volta; confirmação guarda quem e quando; nada depende da DevMaster.
// Uso: node scripts/testar-direcionar-acoes-por-parte.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };
const comp = (n) => ({nome:"c"+n+".jpg", url:"/api/arquivo/ar_teste"+n+".jpg"});
const lf = () => ({id:"LFR_PUTESTE1", nome:"Revendedora Teste", por:"Rep Teste", origem:"rep", finalizado:true, etapaComprovantes:true, conferido:false,
  linhas:[{tipo:"pagamento", forma:"pix", valor:100, pid:"ptest1", data:"2026-12-05", partes:[
    {descricao:"CNPJ 34 · Sorelly Atacadista · Safra 34", valor:60, ok:false, comprovante:comp(1)},
    {descricao:"CNPJ 59 · Serenity · Sicredi", valor:40, ok:false, comprovante:comp(2)}]}]});
let s = {lancFin:[lf()], dp:{pix:[]}, usuario:{nome:"Marcus"}};
const ap = (a) => { s = reducer(s, a); return s.lancFin[0]; };
const partes = () => s.lancFin[0].linhas[0].partes;
const conf = (i, ok, extra) => ap({type:"FIN_LINHA", id:"LFR_PUTESTE1", i:0, patch:{partes:partes().map((p, k) => k===i ? Object.assign({}, p, {ok:ok}, extra||{}) : p)}, por:"Marcus"});

console.log("1) pagamento dividido: confirmar uma parte");
let l = conf(0, true, {confPor:"Marcus", confEm:1796503298886});
t("parte 1 confirmada", partes()[0].ok===true);
t("parte 2 segue pendente", partes()[1].ok===false);
t("acerto NÃO conferido com só uma parte", l.conferido===false);
t("quem e quando ficam na parte", partes()[0].confPor==="Marcus" && partes()[0].confEm===1796503298886);
t("comprovantes preservados nas duas partes", !!partes()[0].comprovante && !!partes()[1].comprovante && partes()[1].comprovante.nome==="c2.jpg");
console.log("2) confirmar a outra parte");
l = conf(1, true, {confPor:"Marcus", confEm:1796503300000});
t("acerto conferido (vai para Confirmados)", l.conferido===true && l.conferidoPor==="Marcus");
t("valores preservados", partes()[0].valor===60 && partes()[1].valor===40);
console.log("3) desfazer uma parte (Desfazer)");
l = conf(0, false);
t("volta a pendente", l.conferido===false && partes()[0].ok===false && partes()[1].ok===true);
t("comprovante e conta preservados", !!partes()[0].comprovante && /Safra 34/.test(partes()[0].descricao));
console.log("4) trocar a conta de uma parte não mexe na outra");
l = ap({type:"FIN_LINHA", id:"LFR_PUTESTE1", i:0, patch:{partes:partes().map((p, k) => k===0 ? Object.assign({}, p, {descricao:"CNPJ 46 · Shopping · Sicredi"}) : p)}, por:"Marcus"});
t("conta da parte 1 trocada", /Shopping/.test(partes()[0].descricao));
t("parte 2 intacta (conta, ok, comprovante)", /Serenity/.test(partes()[1].descricao) && partes()[1].ok===true && !!partes()[1].comprovante);
console.log("5) anexar comprovante em uma parte sem comprovante");
s = {lancFin:[Object.assign(lf(), {linhas:[Object.assign(lf().linhas[0], {partes:[{descricao:"CNPJ 34 · Safra 34", valor:60, ok:false, comprovante:null}, {descricao:"CNPJ 59 · Sicredi", valor:40, ok:false, comprovante:comp(2)}]})]})], dp:{pix:[]}, usuario:{nome:"Marcus"}};
l = conf(0, false, {comprovante:comp(9)});
t("comprovante entra só na parte 1", partes()[0].comprovante.nome==="c9.jpg" && partes()[1].comprovante.nome==="c2.jpg");
console.log("6) rejeitar: volta a pendente, comprovante e histórico ficam");
l = ap({type:"FIN_ETAPA", id:"LFR_PUTESTE1", patch:{finalizado:false, finalizadoTs:null, viaConfere:false, rejeicoes:[{motivo:"valor diferente", por:"Marcus", em:1}]}});
t("não finalizado, motivo guardado, comprovantes mantidos", l.finalizado===false && l.rejeicoes.length===1 && !!partes()[0].comprovante && !!partes()[1].comprovante);
console.log("\n"+ok+" ok, "+falha+" com falha"); process.exit(falha ? 1 : 0);
