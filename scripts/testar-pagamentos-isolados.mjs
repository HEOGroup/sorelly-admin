// TESTE (01/12/2026): um pagamento (pid) pertence a UM atendimento. Dados INVENTADOS, em memória, não grava nada. Uso: node scripts/testar-pagamentos-isolados.mjs (saída 1 = falha).
// Caso real: o Pix de R$ 1.015,20 da Isabelly voltou no acerto seguinte da Alessandra (mesma representante) porque o rascunho do formulário carregava os pagamentos do atendimento anterior.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { pagamentosDoProprioAtendimento: f, condicionaisDoProprioAtendimento: fc, conflitosDeAtendimento: cf } = await jiti.import("@/apps/montagem/domain/pagamento-rep");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };
const pxA = { pid:"pA", forma:"pix", valor:1015.2 }, pxB = { pid:"pB", forma:"pix", valor:409.6 };
const acertos = [ { tipo:"acerto", kitId:"K1", rev:"Revendedora A", pagamentos:[pxA] } ];
// 1) o formulário do atendimento B chegou com o Pix de A (rascunho contaminado)
let r = f(acertos, "K2", [pxA, pxB]);
t("tira o Pix que já está no acerto registrado de outro atendimento", r.length===1 && r[0].pid==="pB", JSON.stringify(r));
// 2) o próprio atendimento reaberto mantém os seus pagamentos
r = f(acertos, "K1", [pxA]);
t("o acerto de A continua com o Pix de A", r.length===1 && r[0].pid==="pA");
// 3) pagamento sem pid (dinheiro) e pagamento novo nunca são tirados
r = f(acertos, "K2", [{ forma:"dinheiro", valor:100 }, pxB]);
t("dinheiro e pagamento novo ficam", r.length===2);
// 4) nada para tirar devolve a MESMA lista (sem criar cópia)
const l0 = [pxB]; t("sem cruzamento devolve a mesma lista", f(acertos, "K2", l0)===l0);
// 5) rascunho (não acerto registrado) de outro kit não conta como dono
t("só acerto registrado é dono do pagamento", f([{ tipo:"reposicao", kitId:"K1", pagamentos:[pxA] }], "K2", [pxA]).length===1);
// 6) os acertos gravados não são alterados
t("acertos gravados intactos", acertos[0].pagamentos.length===1 && acertos[0].pagamentos[0].valor===1015.2);
// 7) mesma representante, dois atendimentos: cada um fica só com o seu
const dois = [ { tipo:"acerto", kitId:"K1", pagamentos:[pxA] }, { tipo:"acerto", kitId:"K2", pagamentos:[pxB] } ];
t("K1 não herda o de K2 e K2 não herda o de K1", f(dois,"K1",[pxA,pxB]).map(p=>p.pid).join()==="pA" && f(dois,"K2",[pxA,pxB]).map(p=>p.pid).join()==="pB");
// 8) condicionais: as 2 condicionais da Isabelly não entram no acerto da Alessandra (caso real de 30/11/2026)
const ac2 = [ { tipo:"acerto", kitId:"K1", condicionaisSelecionadas:["095670","095436"], pagamentos:[pxA] } ];
t("condicional de outro acerto sai da lista, a própria fica", fc(ac2, "K2", ["095670","095436","095245"]).join()==="095245");
t("o próprio acerto mantém as suas condicionais", fc(ac2, "K1", ["095670","095436"]).length===2);
// 9) o registro é recusado quando há pagamento ou condicional de outro acerto; atendimento limpo passa
const c1 = cf(ac2, "K2", [pxA, pxB], ["095670","095245"]);
t("conflito detecta o Pix e a condicional do outro", c1.ha && c1.pids[0]==="pA" && c1.conds[0]==="095670", JSON.stringify(c1));
t("atendimento limpo não tem conflito", cf(ac2, "K2", [pxB], ["095245"]).ha===false);
console.log("\n"+ok+" ok, "+bad+" falha(s)"); process.exit(bad ? 1 : 0);
