// Teste das TENTATIVAS do link de pagamento (caso Samira, 02/12/2026): dois links do mesmo valor no mesmo dia para clientes diferentes não são "2ª tentativa".
// Regra: o link novo só é nova tentativa se o anterior terminou sem pagar (negado, expirado, cancelado...); com o anterior aberto, é outra compra.
// Roda o domínio de verdade, sem navegador e sem gravar nada. Uso: node scripts/testar-link-tentativas.mjs   (saída 1 = falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.argv[2] || process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const L = await jiti.import("@/apps/montagem/domain/link-pagamento");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if(cond){ ok++; console.log("  OK   "+nome); } else { falha++; console.log("  FALHA "+nome+(extra ? " -> "+extra : "")); } };
const DIA = "2026-12-02";
// h = [[hora, status], ...] na ordem; a 1ª é a criação
const sol = (id, valor, h, extra) => { const hist = h.map(([hora, para], i) => ({em:DIA+"T"+hora, por:"teste", de:i ? h[i-1][1] : "", para})); return Object.assign({id, revendedora:"Samira Teste", valor, parcelas:3, criadoEm:hist[0].em, status:hist[hist.length-1].para, historico:hist}, extra || {}); };
const grupos = (sols) => L.agruparTentativas(sols).map(g => g.itens.map(x => x.id).join("+")).sort().join(" | ");

console.log("1. Dois links de R$ 168,00 abertos, clientes diferentes (caso real)");
let s = [sol("A", 168, [["13:28:39", "solicitado"], ["13:28:50", "gerado"]]), sol("B", 168, [["13:32:04", "solicitado"], ["13:32:20", "gerado"]])];
t("duas compras separadas", grupos(s)==="A | B", grupos(s));
t("o 2º link é 1ª tentativa", L.numerosTentativa(s).B===1);
t("um 3º link agora também é compra nova", L.nTentativasDia({solicitacoes:s}, "Samira Teste", DIA, 168, DIA+"T14:00:00")===0);

console.log("2. Vale a situação atual: o 1º marcado como bloqueado DEPOIS de pedir o 2º (como a equipe faz) é tentativa");
s = [sol("A", 194, [["12:19:46", "solicitado"], ["12:19:56", "gerado"], ["15:25:00", "bloqueada"]]), sol("B", 194, [["15:24:47", "solicitado"], ["15:25:03", "pago"]])];
t("uma compra com duas tentativas", grupos(s)==="A+B", grupos(s));

console.log("3. Nova tentativa de verdade: o 1º foi negado antes do 2º");
s = [sol("A", 168, [["10:00:00", "solicitado"], ["10:01:00", "gerado"], ["10:10:00", "negada"]]), sol("B", 168, [["10:15:00", "solicitado"], ["10:16:00", "gerado"]])];
t("uma compra com duas tentativas", grupos(s)==="A+B", grupos(s));
t("o 2º link é 2ª tentativa", L.numerosTentativa(s).B===2);
t("o próximo pedido seria a 3ª tentativa só se o 2º falhar", L.nTentativasDia({solicitacoes:s}, "Samira Teste", DIA, 168, DIA+"T11:00:00")===0);

console.log("4. Limite de 3 tentativas por compra");
s = [sol("A", 168, [["10:00:00", "gerado"], ["10:05:00", "negada"]]), sol("B", 168, [["10:10:00", "gerado"], ["10:15:00", "negada"]]), sol("C", 168, [["10:20:00", "gerado"], ["10:25:00", "negada"]])];
const est = {lp:{solicitacoes:s, config:L.CONFIG_PADRAO, meios:[], vinculos:[], revendedoras:[]}};
const pedido = {revendedora:"Samira Teste", canal:"app", valor:168, parcelas:3, semMeio:true, bandeira:"Visa"};
t("três negadas seguidas: o 4º é recusado", /Limite de 3/.test(L.validarSolicitacao(est, pedido, DIA+"T10:30:00") || ""));
s.push(sol("D", 168, [["10:40:00", "gerado"]]), sol("E", 168, [["10:50:00", "gerado"]]));
t("outra cliente com o mesmo valor depois (link anterior aberto) é liberada", !/Limite/.test(L.validarSolicitacao({lp:Object.assign({}, est.lp, {solicitacoes:s})}, pedido, DIA+"T11:00:00") || ""));

console.log("5. Pago fecha a compra");
s = [sol("A", 168, [["10:00:00", "gerado"], ["10:05:00", "pago"]]), sol("B", 168, [["10:10:00", "gerado"]])];
t("duas compras", grupos(s)==="A | B", grupos(s));

console.log("6. Registros antigos sem histórico (planilha): vale a situação atual");
s = [{id:"I1", revendedora:"Samira Teste", valor:172, criadoEm:"2026-10-14", status:"antifraude"}, {id:"I2", revendedora:"Samira Teste", valor:172, criadoEm:"2026-10-14", status:"comprovante"}];
t("antifraude + pago no mesmo dia = uma compra", grupos(s)==="I1+I2", grupos(s));

console.log("\n"+ok+" ok, "+falha+" falha(s)");
process.exit(falha ? 1 : 0);
