// TESTE (01/12/2026): condicionais da ficha do Consolidado. Só entram (1) as usadas no acerto que são da própria cliente e (2) as da cliente que continuam ABERTAS na DevMaster. Condicional de OUTRA cliente nunca entra como válida. Dados INVENTADOS, em memória. Uso: node scripts/testar-condicionais-consolidado.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { condicionaisDaFicha: cf, condicionaisForaDoCliente: fo } = await jiti.import("@/apps/montagem/pages/ConsolidadoRepresentantes");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };
// lista que a rota devolve para a cliente 010529 (já vem só com abertas + usadas dela)
const lista = [
  { numero:"095245", qtd:81,  valor:4100.5, status:"F", data:"2026-10-24" },
  { numero:"096001", qtd:12,  valor:610,    status:"A", data:"2026-12-01" },
  { numero:"095300", qtd:3,   valor:150,    status:"A", data:"2026-11-20" } ];
// caso real: acerto com 095670 e 095436 (de OUTRA cliente na DevMaster) e 095245 (da própria)
const nums = ["095670", "095436", "095245"], fora = ["095670", "095436"];
const x = cf(nums, lista, fora);
t("condicional de outra cliente NÃO aparece como válida", !x.some(y => y.numero==="095670" || y.numero==="095436"), JSON.stringify(x.map(y => y.numero)));
t("ela é listada à parte como inconsistência", fo(nums, fora).join()==="095670,095436");
t("a própria usada vem primeiro, como Utilizada", x[0].numero==="095245" && x[0].situacao==="Utilizada" && x[0].usada===true);
t("as abertas vêm depois, como Aberta", x.slice(1).every(y => y.situacao==="Aberta" && !y.usada) && x.length===3);
t("zeros à esquerda preservados", x.every(y => /^0\d{5}$/.test(y.numero)));
t("data, peças e valor oficiais da DevMaster", x[0].data==="2026-10-24" && x[0].qtd===81 && x[0].valor===4100.5);
// usada que também está aberta: uma linha só
const dup = cf(["096001"], lista, []);
t("usada que também está aberta aparece UMA vez, como Utilizada", dup.filter(y => y.numero==="096001").length===1 && dup[0].situacao==="Utilizada");
// encerrada que não foi usada não aparece
const enc = cf(["095245"], lista.concat([{ numero:"094100", qtd:40, valor:900, status:"F", data:"2026-09-10" }]), []);
t("encerrada e não usada fica de fora", !enc.some(y => y.numero==="094100"));
// sem DevMaster: só as usadas da própria cliente, sem inventar
const sem = cf(["095245"], null, []);
t("sem DevMaster mostra só a usada, sem valor inventado", sem.length===1 && sem[0].valor===null && sem[0].qtd===null && sem[0].data==="");
// duas clientes diferentes nunca se misturam
const outra = cf(["095670"], lista, ["095670"]);
t("usada de outra cliente não vira linha, mesmo que a lista não a conheça", !outra.some(y => y.numero==="095670"));
console.log("\n"+ok+" ok, "+bad+" falha(s)"); process.exit(bad ? 1 : 0);
