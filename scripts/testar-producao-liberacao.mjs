// Liberação do RH (Marcus, 01/12/2026) — DESDE 02/12/2026 só registro histórico: o envio ao Financeiro é automático ao fechar o ciclo (ver testar-producao-envio-automatico.mjs). Dados inventados, nada grava no servidor.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const p = await jiti.import("@/apps/montagem/domain/producao"); const a = await jiti.import("@/apps/montagem/domain/autorizacoes");
let ok = 0, falha = 0; const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  OK   " + nome); } else { falha++; console.log("  FALHA " + nome + (extra ? " · " + extra : "")); } };
const base = () => ({ v: 1, seq: 0, notas: [], movCasa: [], lancamentos: {}, historico: [], funcionarias: [], codigos: [], ajustes: [], pagos: {}, diasPagos: {}, controleCasa: {}, envios: {}, saldoExterna: {}, conferidos: {}, liberados: {} });
let pr = base();
pr.lancamentos["2026-12-05"] = [{ func: "Rayssa", codigo: "B1", qtd: 100, valor: 30, unidade: "CASA" }, { func: "Leci Rosa", codigo: "B2", qtd: 100, valor: 45, unidade: "CASA" }];
pr.envios["casa|Leci Rosa|" + p.pagamentosDaProducao(pr, "2026-12-06").find((x) => x.func === "Leci Rosa").id.split("|")[2]] = { numero: "Produção externa · X", valor: 45 };   // pedido criado antes da regra
const lista = () => p.pagamentosDaProducao(pr, "2026-12-06");
const ray = () => lista().find((x) => x.func === "Rayssa"), leci = () => lista().find((x) => x.func === "Leci Rosa");
t("ciclo aberto e sem liberação: já está disponível no Financeiro (decisão de 20/12/2026: não existe liberação)", ray().noFinanceiro === true && !ray().liberado);
t("ciclo aberto: o pedido antigo também fica disponível na hora (20/12/2026)", leci().noFinanceiro === true && !leci().cicloFechado);
t("Amanda de Oliveira e Amanda de Miranda são DUAS pessoas (02/12/2026); Amanda Gonçalves = Amanda de Miranda", p.pessoaDaProducao("Amanda de Oliveira") === "Amanda de Oliveira" && p.pessoaDaProducao("Amanda Gonçalves") === "Amanda de Miranda" && p.pessoaDaProducao("Amanda de Miranda") === "Amanda de Miranda" && p.pessoaDaProducao("Rayssa") === "Rayssa");
let r = p.prReduz({ pr }, { op: "pag_liberar", id: ray().id, por: "Maria Claudia", admin: false }); t("RH libera", !!(r.patch && r.patch.pr), r.msg); pr = r.patch.pr;
t("liberar só registra quem liberou; o Financeiro já estava aberto (20/12/2026)", ray().noFinanceiro === true && ray().liberado.por === "Maria Claudia");
t("valor da obrigação não muda", Math.abs(ray().valor - 30) < 0.005, "valor=" + ray().valor);
t("liberar de novo é recusado", !p.prReduz({ pr }, { op: "pag_liberar", id: ray().id, por: "Outra", admin: false }).patch.pr);
t("liberar sem dizer quem é recusado", !p.prReduz({ pr: base() }, { op: "pag_liberar", id: "casa|Rayssa|2026-12-08", por: "" }).patch.pr);
t("id inexistente é recusado", !p.prReduz({ pr }, { op: "pag_liberar", id: "casa|Ninguem|2026-12-08", por: "RH" }).patch.pr);
r = p.prReduz({ pr }, { op: "pag_retirar", id: ray().id }); t("retira a liberação enquanto não há pedido", !!(r.patch && r.patch.pr), r.msg); pr = r.patch.pr;
t("depois de retirar nada muda no envio (a disponibilidade não depende da liberação)", ray().noFinanceiro === true && !ray().liberado);
r = p.prReduz({ pr }, { op: "pag_liberar", id: ray().id, por: "Maria Claudia" }); pr = r.patch.pr; pr.envios[ray().id] = { numero: "Produção externa · Y", valor: 30 };
t("retirar a liberação continua gravando, mesmo com pedido criado", !!p.prReduz({ pr }, { op: "pag_retirar", id: ray().id }).patch.pr);
// permissões
a.definirAutorizacoes({ producao_envio: [16, 17, 28, 42, 43, 59] });
t("RH (Maria Claudia) e Diretoria liberam", [38, 16, 17, 28].every((i) => a.temAutorizacao("producao_libera", i)));
t("Sandra, Deysiane, Rayssa e Crisbele não liberam", [59, 11, 42, 60].every((i) => !a.temAutorizacao("producao_libera", i)));
console.log("\n" + ok + " ok, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
