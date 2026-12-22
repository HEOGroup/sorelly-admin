// Teste da conferência da condicional nova (22/12/2026). Uso: node scripts/testar-cond-nova.mjs
import { conferirCondNova, bipagemLiberada } from "../src/apps/montagem/domain/cond-nova.js";
let falhas = 0;
const t = (nome, cond) => { if(!cond){ falhas++; console.log("FALHOU:", nome); } else console.log("ok:", nome); };
// caso real: condicional 099660 (10 peças, R$ 848,00)
const prox = ["B5190","B2799","P1860","BB1499","P2143","BB0867","CL1922","BB1498","A1788012","P2262"], val = [78,88,156,88,58,96,88,32,96,68];
const dm = prox.map((c,i)=>({codigo:c, qtd:1, valor:val[i]}));
t("bate igual", conferirCondNova(prox, val, dm).ok);
t("minúscula e espaço", conferirCondNova(prox, val, dm.map(x=>({...x, codigo:" "+x.codigo.toLowerCase()}))).ok);
t("falta uma peça", !conferirCondNova(prox, val, dm.slice(1)).ok && conferirCondNova(prox, val, dm.slice(1)).faltam[0]==="B5190");
t("peça a mais", conferirCondNova(prox, val, dm.concat([{codigo:"X1",qtd:1,valor:10}])).sobram[0]==="X1");
t("valor diferente", !conferirCondNova(prox, val, dm.map((x,i)=>i===0?{...x,valor:80}:x)).ok);
t("condicional vazia", conferirCondNova(prox, val, []).vazia);
t("sem valores gravados confere só as peças", conferirCondNova(prox, null, dm).ok);
t("código repetido (MP0062 x4)", conferirCondNova(["MP0062","MP0062"], [12,12], [{codigo:"MP0062",qtd:2,valor:12}]).ok);
t("bip sem conferência", !bipagemLiberada({pecasProxCodigos:[]}, {ok:false}).ok);
t("bip com próximo mês sem número", !bipagemLiberada({pecasProxCodigos:["A"]}, {ok:true}).ok);
t("bip com número", bipagemLiberada({pecasProxCodigos:["A"]}, {ok:true, condNova:{numero:"1"}}).ok);
t("bip sem peças do próximo mês", bipagemLiberada({pecasProxCodigos:[]}, {ok:true}).ok);
process.exit(falhas ? 1 : 0);
