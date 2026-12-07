// Teste: pedido de pagamento da representante não repete (Marcus, 30/11/2026). Dados INVENTADOS.
// Confere: mesmo pid (toque repetido / reenvio) = 1 pedido; dois pagamentos parciais com o mesmo valor, cada um com seu pid = 2 pedidos; passar do "A pagar" é recusado.
// Uso: node scripts/testar-rep-pedido-repetido.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const rd = await jiti.import("@/apps/montagem/state/reducer");
const dpm = await jiti.import("@/apps/montagem/domain/direcionar-pix");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };
const base = () => { const s = {dp:{pix:[], kits:[]}, lancFin:[], px:{}, aviso:null}; return s; };
const ped = (s, pid, valor, aPagar) => rd.reducer(s, {type:"REP_PAG", op:"pedir", kitId:"UT1", rev:"Cliente Ficticia", rep:"Rep Teste", pid, forma:"pix", valor, parcelas:1, ctx:{vendas:1500, aPagar, pagos:[]}});
const nRep = s => (s.dp.pix||[]).filter(x => x.origem==="rep" && x.kitId==="UT1").length;
let s;
try {
  console.log("1) mesmo lançamento enviado 3 vezes (toque repetido, reenvio)");
  s = base();
  s = ped(s, "pAAA", 928.2, 928.2); s = ped(s, "pAAA", 928.2, 928.2); s = ped(s, "pAAA", 928.2, 928.2);
  t("fica 1 pedido só", nRep(s)===1, "ficou "+nRep(s));
  t("o número do pedido sai do pid (duas telas criando juntas caem na mesma chave)", s.dp.pix[0] && s.dp.pix[0].id==="rpAAA", s.dp.pix[0] && s.dp.pix[0].id);
  console.log("2) dois pagamentos parciais de mesmo valor, cada um lançado de propósito");
  s = base();
  s = ped(s, "pBBB", 464.1, 928.2); s = ped(s, "pCCC", 464.1, 928.2);
  t("os dois entram (pids diferentes)", nRep(s)===2, "ficou "+nRep(s));
  s = ped(s, "pDDD", 464.1, 928.2);
  t("um terceiro passaria do A pagar: recusado", nRep(s)===2, "ficou "+nRep(s));
  console.log("3) pedido novo com outro pid para o total, depois de um pedido total");
  s = base(); s = ped(s, "pEEE", 928.2, 928.2); s = ped(s, "pFFF", 928.2, 928.2);
  t("o segundo pedido total (pid novo) é recusado pelo limite", nRep(s)===1, "ficou "+nRep(s));
  console.log("4) dívida anterior (07/12/2026): acerto já pedido inteiro + Pix só da dívida, lançado no bloco Dívida anterior");
  s = base(); s = ped(s, "pGGG", 1360, 1360);
  s = rd.reducer(s, {type:"REP_PAG", op:"pedir", kitId:"UT1", rev:"Cliente Ficticia", rep:"Rep Teste", pid:"pHHH", forma:"pix", valor:0.2, divida:0.2, parcelas:1, ctx:{vendas:1500, aPagar:1360, dividaAnt:0.2, pagos:[]}});
  const pd = (s.dp.pix||[]).find(x => x.pid==="pHHH");
  t("o Pix da dívida entra no Direcionar (fila existente)", !!pd && nRep(s)===2, "ficou "+nRep(s));
  t("o pedido leva a parte da dívida anterior (R$ 0,20)", pd && Math.abs((pd.divida||0)-0.2)<0.005, pd && pd.divida);
} catch(err){ falha++; console.log("  FALHA erro: "+err.message+"\n"+err.stack.split("\n").slice(0,4).join("\n")); }
console.log("\n"+ok+" ok / "+falha+" falha");
process.exit(falha ? 1 : 0);
