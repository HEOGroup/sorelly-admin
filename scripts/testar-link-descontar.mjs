// Teste do "Incluir link descontado no acerto" (Helen, 02/12/2026): a tela manda só o número da condicional; sem data nem valor.
// Roda o domínio de verdade, sem navegador e sem gravar nada. Uso: node scripts/testar-link-descontar.mjs   (saída 1 = falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.argv[2] || process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const L = await jiti.import("@/apps/montagem/domain/link-pagamento");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if(cond){ ok++; console.log("  OK   "+nome); } else { falha++; console.log("  FALHA "+nome+(extra ? " -> "+extra : "")); } };
const AGORA = "2026-12-02T16:30:00";
const sol = {id:"S1", revendedora:"Estefani Teste", valor:336, parcelas:2, status:"pago", pagoEm:"2026-11-25T10:00:00", criadoEm:"2026-11-25T09:00:00", historico:[]};
const est = (x) => ({lp:{solicitacoes:[x], log:[], config:L.CONFIG_PADRAO, meios:[], vinculos:[], revendedoras:[]}});
const exec = (s, a) => L.lpReduz(s, Object.assign({type:"LP", por:"Teste", agora:AGORA}, a));

let r = exec(est(sol), {op:"sol_descontar", id:"S1", condicional:"098514"});
let x = r.patch.lp && r.patch.lp.solicitacoes[0];
t("inclui só com o número da condicional", !!x && x.acertoId==="manual", r.msg);
t("guarda a condicional", x && x.condicional==="098514");
t("valor inteiro do link", x && x.usadoValor===336 && x.excedente===0);
t("data = dia do lançamento", x && x.usadoEm===AGORA);
t("não inventa data do acerto", x && !x.dataAcerto);

r = exec(est(sol), {op:"sol_descontar", id:"S1", condicional:"09-85A"});
t("condicional com letra ou traço é recusada", !r.patch.lp && /condicional/.test(r.msg), r.msg);

r = exec({lp:Object.assign({}, est(sol).lp, {solicitacoes:[x]})}, {op:"sol_descontar", id:"S1", condicional:"098600", agora:"2026-12-03T09:00:00"});
let y = r.patch.lp && r.patch.lp.solicitacoes[0];
t("corrigir troca a condicional e mantém data e valor", y && y.condicional==="098600" && y.usadoEm===AGORA && y.usadoValor===336, r.msg);

r = exec({lp:Object.assign({}, est(sol).lp, {solicitacoes:[y]})}, {op:"sol_descontar_desfazer", id:"S1"});
let z = r.patch.lp && r.patch.lp.solicitacoes[0];
t("tirar dos descontados limpa a condicional", z && !z.acertoId && z.condicional==="");

r = exec(est(sol), {op:"sol_descontar", id:"S1", dataAcerto:"2026-11-28", valor:200});
x = r.patch.lp && r.patch.lp.solicitacoes[0];
t("chamada antiga com data e valor continua valendo", x && x.dataAcerto==="2026-11-28" && x.usadoValor===200 && x.excedente===136, r.msg);

console.log("\n"+ok+" ok, "+falha+" falha(s)");
process.exit(falha ? 1 : 0);
