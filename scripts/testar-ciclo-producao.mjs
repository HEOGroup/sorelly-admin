// Teste: ciclo mensal e vencimento da produção externa (30/11/2026, regra permanente do Marcus). Dados INVENTADOS. Uso: node scripts/testar-ciclo-producao.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const c = await jiti.import("@/apps/montagem/domain/producao-ciclo");
const { feriadosDe } = await jiti.import("@/apps/montagem/domain/feriados");
let ok = 0, falha = 0;
const t = (n, cond, x) => { if(cond){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };
const dow = (d) => new Date(d+"T12:00:00Z").getUTCDay();
const util = (d) => dow(d)!==0 && dow(d)!==6 && !feriadosDe(d.slice(0, 4))[d];

// exemplos do Marcus
let r = c.cicloMensal("2026-12-10");
t("dez/2026: entrega de 01/12 a 21/12 (primeiro ciclo ajustado, regra de 20/12/2026), paga 29/12", r.de==="2026-12-01" && r.ate==="2026-12-21" && r.paga==="2026-12-29", JSON.stringify(r));
r = c.cicloMensal("2026-12-22");
t("jan/2027: entrega de 22/12 a 21/01", r.de==="2026-12-22" && r.ate==="2027-01-21", JSON.stringify(r));
t("jan/2027: dia 30/01 é sábado, antecipa para sexta 29/01", r.paga==="2027-01-29", r.paga);
r = c.cicloMensal("2027-01-22");
t("fev/2027: entrega de 22/01 a 21/02", r.de==="2027-01-22" && r.ate==="2027-02-21", JSON.stringify(r));
t("fev/2027: último dia 28/02 é domingo, antecipa para sexta 26/02", r.paga==="2027-02-26", r.paga);
r = c.cicloMensal("2027-02-22");
t("mar/2027: entrega de 22/02 a 21/03, paga 25/03 (29/03 é feriado de Curitiba, 26/03 Sexta-feira Santa e o fim de semana antecipam)", r.de==="2027-02-22" && r.ate==="2027-03-21" && r.paga==="2027-03-25", JSON.stringify(r));

// bordas do ciclo
t("30/11/2026 ainda é o ciclo antigo", c.cicloMensal("2026-11-30")===null);
t("01/12/2026 abre o ciclo de dezembro", c.cicloMensal("2026-12-01").mes==="2026-12");
t("20/12/2026 ainda é dezembro", c.cicloMensal("2026-12-20").mes==="2026-12");
t("21/12/2026 ainda é dezembro (fecha no dia 21, inclusive)", c.cicloMensal("2026-12-21").mes==="2026-12");
t("22/12/2026 já é janeiro", c.cicloMensal("2026-12-22").mes==="2027-01");
t("31/12/2026 é janeiro", c.cicloMensal("2026-12-31").mes==="2027-01");
t("21/01/2027 é janeiro e 22/01/2027 é fevereiro", c.cicloMensal("2027-01-21").mes==="2027-01" && c.cicloMensal("2027-01-22").mes==="2027-02");
t("data inválida = sem ciclo", c.cicloMensal("")===null && c.cicloMensal("30/11/2026")===null);
t("campos antigos de conferência (sem efeito) acompanham o fechamento: 22 a 26", (r = c.cicloMensal("2027-03-05")).confereDe==="2027-03-22" && r.confereAte==="2027-03-26");

// ano bissexto
t("fev/2028 tem 29 dias", c.ultimoDiaDoMesDe(2028, 2)===29 && c.ultimoDiaDoMesDe(2027, 2)===28);
r = c.cicloMensal("2028-02-10");
t("fev/2028: ciclo de 22/01 a 21/02", r.de==="2028-01-22" && r.ate==="2028-02-21", JSON.stringify(r));
t("fev/2028: paga no último dia (29/02) ou antes, sempre dia útil", r.paga<="2028-02-29" && util(r.paga), r.paga);

// vencimento sempre em dia útil e nunca depois do dia 29, em 5 anos
let ruim = [];
for(let a = 2026; a<=2031; a++) for(let m = 1; m<=12; m++){ if(a===2026 && m<12) continue; const p = c.pagamentoDoCiclo(a, m); const lim = a+"-"+String(m).padStart(2, "0")+"-"+String(Math.min(29, c.ultimoDiaDoMesDe(a, m))).padStart(2, "0"); if(!util(p) || p>lim || p<lim.slice(0, 8)+"01") ruim.push(a+"-"+m+" "+p); }
t("5 anos: todo vencimento cai em dia útil, dentro do mês e até o dia 29", ruim.length===0, ruim.join(", "));

// dia útil anterior
t("25/12/2026 (Natal) antecipa para 24/12", c.diaUtilAnterior("2026-12-25")==="2026-12-24");
t("03/01/2027 (domingo) pula 01/01 (feriado) e vai a 31/12", c.diaUtilAnterior("2027-01-03")==="2026-12-31", c.diaUtilAnterior("2027-01-03"));
t("dia útil fica como está", c.diaUtilAnterior("2026-12-30")==="2026-12-30");

// pagamento adiado de 03/12 para 08/12 (08/12/2026 é terça-feira)
t("03/12/2026 passa para 08/12/2026", c.pagamentoFinal("2026-12-03")==="2026-12-08" && dow("2026-12-08")===2);
t("outras datas não mudam", c.pagamentoFinal("2026-11-26")==="2026-11-26");

// integração com a lista de pagamentos da Produção (preço pela data da entrega, uma obrigação por pessoa e ciclo, pago parcial preservado)
const pr = await jiti.import("@/apps/montagem/domain/producao");
const L = (func, qtd) => ({ func, codigo:"X1", qtd, valor:0, unidade:"CASA" });
const base = { v:1, seq:0, funcionarias:[], codigos:[], ajustes:[], pagos:{}, diasPagos:{}, envios:{}, controleCasa:{}, movCasa:[], notas:[], saldoExterna:{}, conferidos:{}, historico:[],
  lancamentos:{ "2026-11-30":[L("Rayssa", 100), L("Davila Aline", 100)], "2026-12-10":[L("Rayssa", 100), L("Davila Aline", 100), L("Didi", 100)], "2026-12-21":[L("Rayssa", 10)], "2026-12-22":[L("Rayssa", 100)], "2027-01-21":[L("Rayssa", 100)], "2027-01-22":[L("Rayssa", 100)] } };
const lista = pr.pagamentosDaProducao(base, "2026-12-01").filter((p) => p.id.startsWith("casa|"));
const acha = (func, data) => lista.find((p) => p.func===func && p.data===data);
t("entrega até 30/11 (Rayssa, R$ 0,45): obrigação própria, vence 08/12/2026", acha("Rayssa", "2026-12-08") && acha("Rayssa", "2026-12-08").valor===45, JSON.stringify(acha("Rayssa", "2026-12-08")));
t("o id do ciclo antigo segue a quinta de origem (03/12), para o que já foi enviado continuar valendo", lista.some((p) => p.id==="casa|Rayssa|2026-12-03"));
t("dezembro: Rayssa a R$ 0,30 (100 + 10 peças = R$ 33,00; a entrega de 21/12 ainda é de dezembro), vence 29/12", acha("Rayssa", "2026-12-29") && acha("Rayssa", "2026-12-29").valor===33, JSON.stringify(acha("Rayssa", "2026-12-29")));
t("dezembro: Dávila segue em R$ 0,45 (R$ 45,00)", acha("Davila Aline", "2026-12-29") && acha("Davila Aline", "2026-12-29").valor===45);
t("dezembro: Didi segue em R$ 0,45 (R$ 45,00)", acha("Didi", "2026-12-29") && acha("Didi", "2026-12-29").valor===45);
t("22/12 e 21/01 entram no ciclo de janeiro (R$ 60,00), vence 29/01/2027", acha("Rayssa", "2027-01-29") && acha("Rayssa", "2027-01-29").valor===60, JSON.stringify(acha("Rayssa", "2027-01-29")));
t("22/01 abre fevereiro e vence 26/02/2027", acha("Rayssa", "2027-02-26") && acha("Rayssa", "2027-02-26").valor===30);
// pagamento parcial: um dia do ciclo já pago sai do valor em aberto e fica no total
const parcial = JSON.parse(JSON.stringify(base)); parcial.diasPagos["Rayssa|2026-12-10"] = { em:"2026-12-15", por:"Marcus", valor:30 };
const pp = pr.pagamentosDaProducao(parcial, "2026-12-16").find((p) => p.id==="casa|Rayssa|2026-12-29");
t("pagamento parcial: 10/12 pago, 20/12 em aberto (R$ 3,00 de R$ 33,00)", pp && pp.valor===3 && pp.total===33 && !pp.pago, JSON.stringify(pp && { valor:pp.valor, total:pp.total, pago:pp.pago }));

console.log("\n"+ok+" ok, "+falha+" falha(s)");
process.exit(falha ? 1 : 0);
