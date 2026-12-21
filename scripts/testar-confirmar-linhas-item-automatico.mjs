// TESTE: o Confirmar do ITEM AUTOMÁTICO do Direcionar (lançamento sem pedido na fila) marca só as linhas de pagamento DO ITEM (20/12/2026, rodada DIRECIONAR, pedido I 5.4).
// Antes, a regra (domain/etapa-fila.js, linhasAConfirmar) devolvia TODA linha de pagamento do lançamento: confirmar o item confirmava junto o pagamento que é de um pedido ativo
// (ainda na fila ou esperando a conferência dele) e o pagamento que ainda não tem conta.
// Peças puras. Dado FICTÍCIO. Não toca em banco nem em servidor. Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-confirmar-linhas-item-automatico.mjs   (saída 1 = falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.env.BASE || process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { linhasAConfirmar } = await jiti.import("@/apps/montagem/domain/etapa-fila");
const { linhasDoConfirmar } = await jiti.import("@/apps/montagem/domain/direcionar-confirmar");
let ok = 0, falhou = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  ok      "+n); } else { falhou++; console.log("  FALHOU  "+n+(x!==undefined ? " -> "+JSON.stringify(x) : "")); } };
const igual = (a, b) => JSON.stringify(a)===JSON.stringify(b), copia = (v) => JSON.parse(JSON.stringify(v));
const parte = (v, conta, arq) => ({descricao:conta, valor:v, ok:false, comprovante:arq ? {nome:arq, url:"/api/arquivo/ar_"+arq} : null});
// a conta da tela (pages/DirecionarPix.js): o item automático junta as linhas de pagamento com conta que nenhum pedido ativo cobre
const itemAuto = (lf, cobertos) => { const ls = lf.linhas.filter((q, i) => q && q.tipo==="pagamento" && !q.isento && (q.partes||[]).length && q.partes.every((p) => p.descricao) && !(lf.internoId && cobertos[lf.internoId+"#"+i]) && !(q.pid && cobertos["pid#"+q.pid]));
  return {id:"AUTO_"+lf.id, auto:true, lf, ls, internoId:lf.internoId, origem:lf.origem || "interno", status:"direcionado"}; };

console.log("1) Atendimento interno: pagamento de pedido ativo e pagamento sem conta ficam fora do Confirmar do item");
{
  const lf = {id:"LF1", internoId:"A1", origem:"interno", nome:"Cliente Ficticia", finalizado:true, linhas:[
    {tipo:"pagamento", forma:"pix", valor:300, partes:[parte(300, "Conta Um", "a.jpg")]},       // 0: do item
    {tipo:"pagamento", forma:"pix", valor:200, partes:[parte(200, "Conta Um", "b.jpg")]},       // 1: de um pedido ativo (posição coberta)
    {tipo:"pagamento", forma:"credito", valor:150, partes:[parte(150, "", null)]},              // 2: ainda sem conta
    {tipo:"venda", valor:650},
    {tipo:"brinde", forma:"pix", valor:8, partes:[parte(8, "Conta Um", "c.jpg")]}]};            // 4: brinde sem pedido dono
  const cob = {"A1#1":1}, x = itemAuto(lf, cob);
  t("o item da tela tem só a linha 0 (controle)", x.ls.length===1 && x.ls[0]===lf.linhas[0]);
  t("a regra devolve só a linha de pagamento do item", igual(linhasAConfirmar(x, lf, null), [0]), linhasAConfirmar(x, lf, null));
  t("o Confirmar do item: a linha dele e o brinde sem dono; o pagamento do pedido ativo e o sem conta ficam de fora", igual(linhasDoConfirmar(x, lf, null, cob), [0, 4]), linhasDoConfirmar(x, lf, null, cob));
  const outra = copia(lf), x2 = Object.assign({}, x);   // a tela pode consultar uma cópia mais nova do lançamento (mesmas posições)
  t("vale também quando o lançamento consultado é outra cópia do mesmo acerto (mesmas posições)", igual(linhasAConfirmar(x2, outra, null), [0]), linhasAConfirmar(x2, outra, null));
}
console.log("2) Representante: pagamento com código de pedido ativo fica fora");
{
  const lf = {id:"LFR_PK1", origem:"rep", nome:"Cliente Ficticia", finalizado:true, linhas:[
    {tipo:"pagamento", forma:"pix", valor:300, pid:"p1", partes:[parte(300, "Conta Um", "a.jpg")]},
    {tipo:"pagamento", forma:"pix", valor:200, pid:"p2", partes:[parte(200, "Conta Um", "b.jpg")]}]};
  const cob = {"pid#p2":1}, x = itemAuto(lf, cob);
  t("só o pagamento sem pedido ativo", igual(linhasAConfirmar(x, lf, null), [0]) && igual(linhasDoConfirmar(x, lf, null, cob), [0]), linhasAConfirmar(x, lf, null));
}
console.log("3) O que não muda");
{
  const lf = {id:"LF3", internoId:"A3", origem:"interno", finalizado:true, linhas:[
    {tipo:"pagamento", forma:"pix", valor:300, partes:[parte(300, "Conta Um", "a.jpg")]},
    {tipo:"pagamento", forma:"dinheiro", valor:50, partes:[parte(50, "Dinheiro", null)]},
    {tipo:"pagamento", forma:"pix", valor:10, isento:true, partes:[parte(10, "Conta Um", null)]},
    {tipo:"brinde", forma:"pix", valor:8, partes:[parte(8, "Conta Um", "c.jpg")]}]};
  const x = itemAuto(lf, {});
  t("item com TODAS as linhas de pagamento do acerto: igual a antes (pagamentos do item, sem a isenta)", igual(linhasAConfirmar(x, lf, null), [0, 1]), linhasAConfirmar(x, lf, null));
  t("com o brinde sem dono, o acerto inteiro é alcançado (fica conferido)", igual(linhasDoConfirmar(x, lf, null, {}), [0, 1, 3]), linhasDoConfirmar(x, lf, null, {}));
  const semLista = {id:"AUTO_LF3", auto:true, lf, internoId:"A3", origem:"interno", status:"direcionado"};
  t("item sem a lista de linhas (dado antigo): regra de antes, todas as linhas de pagamento", igual(linhasAConfirmar(semLista, lf, null), [0, 1]), linhasAConfirmar(semLista, lf, null));
  const estranho = Object.assign({}, x, {ls:[{tipo:"pagamento", forma:"pix", valor:300, partes:[parte(300, "Conta Um", "a.jpg")]}]});
  t("lista com linha que não é deste lançamento (não dá para saber a posição): regra de antes, nada some", igual(linhasAConfirmar(estranho, lf, null), [0, 1]), linhasAConfirmar(estranho, lf, null));
  const ped = {id:"PIA3", origem:"interno", internoId:"A3", linhas:[0], status:"direcionado", partes:[{forma:"pix", valor:300}]};
  t("pedido de verdade (não automático): as posições dele, como antes", igual(linhasAConfirmar(ped, lf, null), [0]), linhasAConfirmar(ped, lf, null));
  const vazio = Object.assign({}, x, {ls:[]});
  t("item sem nenhuma linha: nenhum pagamento", igual(linhasAConfirmar(vazio, lf, null), []), linhasAConfirmar(vazio, lf, null));
}
console.log("\nCONFIRMAR · item automático: "+ok+" ok, "+falhou+" FALHOU");
process.exit(falhou ? 1 : 0);
