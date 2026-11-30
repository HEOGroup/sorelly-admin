// Teste do link de pagamento no acerto (caso Bruna, 28/11/2026): link já pago entra UMA vez; só o saldo segue para o Pix.
// Roda o domínio de verdade, sem navegador e sem gravar nada. Uso: node scripts/testar-link-acerto.mjs   (saída 1 = falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.argv[2] || process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const L = await jiti.import("@/apps/montagem/domain/link-pagamento");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if(cond){ ok++; console.log("  OK   "+nome); } else { falha++; console.log("  FALHA "+nome+(extra ? " -> "+extra : "")); } };
const HOJE = "2026-11-28", AGORA = "2026-11-28T10:00:00";
const sol = (id, valor) => ({id, revendedora:"Bruna Teste", valor, status:"pago", paraAtendimento:true, geradoEm:"2026-11-27T09:00:00", pagoEm:"2026-11-27T09:30:00", criadoEm:"2026-11-27T09:00:00", parcelas:1});
const estado = (...sols) => ({lp:{solicitacoes:sols}});
const livres = (s) => L.linksParaAcertoPorNome(s, "Bruna Teste", HOJE).pagos.map(x => x.sol);
const restante = (venda, pags) => Math.round((venda - pags.reduce((a, p) => a + p.valor, 0))*100)/100;

console.log("Acerto fictício R$ 500,00: link R$ 200,00 já pago + Pix R$ 300,00");
let s = estado(sol("L1", 200));
// 1. a funcionária digita "Link 200" e depois o Pix 300
let pags = [{forma:"link", valor:200}, {forma:"pix", valor:300}];
let lig = L.ligarLinksAosPagamentos(livres(s), pags);
t("linha Link de R$ 200,00 liga ao link pago", lig[0].linkSolId==="L1" && lig[0].jaPagoLink===true);
t("o Pix não é tocado", lig[1].forma==="pix" && !lig[1].linkSolId);
// 2. repetir a atualização: nada muda (mesma lista) e continua um link só
let lig2 = L.ligarLinksAosPagamentos(livres(s), lig);
t("repetir a ligação não muda nada", lig2===lig);
t("continua um único link no acerto", lig2.filter(p => p.linkSolId).length===1);
// 3. reabrir o atendimento: o link ligado não volta como livre para entrar de novo
const emUso = {}; lig.forEach(p => { if(p.linkSolId) emUso[p.linkSolId] = 1; });
t("link já no acerto não entra de novo (reabrir)", livres(s).filter(x => !emUso[x.id]).length===0);
// 4. Pix de R$ 300,00 ainda não confirmado: o restante é R$ 300,00 sem o Pix; com o Pix fica zero
t("restante antes do Pix = R$ 300,00", restante(500, lig.filter(p => p.forma==="link"))===300);
t("restante com o Pix = R$ 0,00", restante(500, lig)===0);
// 5. fechar o acerto marca o link como usado, uma vez
const lp1 = L.usarLinksNoAcerto(s.lp, lig, "AC1", AGORA, "Teste");
t("fechar o acerto marca o link como usado", lp1 && lp1.solicitacoes[0].acertoId==="AC1" && lp1.solicitacoes[0].usadoValor===200);
t("fechar de novo não muda nada (sem segunda cobrança)", L.usarLinksNoAcerto(lp1, lig, "AC2", AGORA, "Teste")===null);
t("depois de usado o link não aparece livre", L.linksParaAcertoPorNome({lp:lp1}, "Bruna Teste", HOJE).pagos.length===0);

console.log("Dois links legítimos de mesmo valor (R$ 200,00 cada)");
s = estado(sol("A", 200), sol("B", 200));
pags = [{forma:"link", valor:200}, {forma:"link", valor:200}];
lig = L.ligarLinksAosPagamentos(livres(s), pags);
t("as duas linhas ligam a links diferentes", lig[0].linkSolId && lig[1].linkSolId && lig[0].linkSolId!==lig[1].linkSolId);
t("os dois links ficam preservados", [lig[0].linkSolId, lig[1].linkSolId].sort().join()==="A,B");
t("repetir não troca nem duplica", L.ligarLinksAosPagamentos(livres(s), lig)===lig);
let um = L.ligarLinksAosPagamentos(livres(s), [{forma:"link", valor:200}]);
t("uma linha só liga a UM link (o outro continua livre)", um[0].linkSolId && livres(s).filter(x => x.id!==um[0].linkSolId).length===1);
const lp2 = L.usarLinksNoAcerto(s.lp, lig, "AC9", AGORA, "Teste");
t("fechar marca os dois", lp2.solicitacoes.every(x => x.acertoId==="AC9"));

console.log("Linha com valor diferente");
s = estado(sol("L1", 200));
let dif = L.ligarLinksAosPagamentos(livres(s), [{forma:"link", valor:150}]);
t("valor diferente não liga", !dif[0].linkSolId);
t("e fica marcada para o sistema não lançar outro link por cima", L.linhaLinkSemLigacao(dif[0])===true && L.linhaLinkSemLigacao(lig[0])===false);

console.log("\n"+ok+" OK, "+falha+" falha(s)");
process.exit(falha ? 1 : 0);
