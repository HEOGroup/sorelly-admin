// ADMIN → APP DA REVENDEDORA (21/12/2026, Leonardo): o que o admin manda a cada pedido do app (planejarEnvioApp em src/server/links-app.js).
// Dados INVENTADOS, sem banco e sem rede. Rodar: node scripts/testar-links-app-envio.mjs
import { createJiti } from "jiti"; import path from "node:path"; import { fileURLToPath } from "node:url";
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), jiti = createJiti(import.meta.url, { alias: { "@": path.join(raiz, "src") } });
const { planejarEnvioApp } = await jiti.import(path.join(raiz, "src/server/links-app.js"));
let ok = 0, ruim = 0; const certo = (n, v, x) => { if (v) ok++; else { ruim++; console.log("FALHOU:", n, x === undefined ? "" : JSON.stringify(x)); } };
const L1 = "https://pag.exemplo/abc", L2 = "https://pag.exemplo/novo";
const sol = (id, o) => ({ id, revendedora: "Maria Teste", valor: 100, criadoEm: "2026-12-20T10:00:00", status: "solicitado", linkUrl: "", historico: [{ por: "Ana", para: o && o.status }], ...o });
const ped = (id, status, link) => ({ id, status, link: link || null });
const plano = (sols, peds, so) => planejarEnvioApp(sols, peds, so);
const passos = (r, appId) => ((r.envios.find((v) => v.appId === appId) || {}).passos || []);

// 1. link gerado com endereço: vai para "aguardando_pagamento" com o link
{ const r = plano([sol("S1", { appId: "10", status: "gerado", linkUrl: L1 })], [ped(10, "em_analise")]);
  certo("gerado → aguardando com link", JSON.stringify(passos(r, "10")) === JSON.stringify([{ status: "aguardando_pagamento", paymentLink: L1 }]), r); certo("operador = quem mexeu", r.envios[0].operador === "Ana"); }
// 2. já está no app com o mesmo link: nada
{ const r = plano([sol("S1", { appId: "10", status: "gerado", linkUrl: L1 })], [ped(10, "aguardando_pagamento", L1)]); certo("mesmo link: nada a mandar", r.envios.length === 0, r); }
// 3. link trocado no admin: manda o novo
{ const r = plano([sol("S1", { appId: "10", status: "gerado", linkUrl: L2, appLinks: [L1] })], [ped(10, "aguardando_pagamento", L1)]); certo("link trocado: manda o novo", passos(r, "10")[0].paymentLink === L2, r); }
// 4. gerado sem endereço: não manda, fica pendente
{ const r = plano([sol("S1", { appId: "10", status: "gerado", linkUrl: "colar depois" })], [ped(10, "em_analise")]); certo("sem endereço: pendente", r.envios.length === 0 && r.pendentes.length === 1, r); }
// 5. pago com o app em análise: manda o link e depois o pago
{ const r = plano([sol("S1", { appId: "10", status: "pago", linkUrl: L1 })], [ped(10, "em_analise")]); certo("pago com app em análise: link e pago", passos(r, "10").map((p) => p.status).join(",") === "aguardando_pagamento,pago", r); }
// 6. pago com o app aguardando: só o pago
{ const r = plano([sol("S1", { appId: "10", status: "comprovante", linkUrl: L1 })], [ped(10, "gerado", L1)]); certo("pago com app aguardando: só pago", passos(r, "10").map((p) => p.status).join(",") === "pago", r); }
// 7. cancelado: manda cancelado com o motivo; motivo curto vira o padrão
{ const r = plano([sol("S1", { appId: "10", status: "cancelado", motivo: "Cliente desistiu" }), sol("S2", { appId: "11", status: "recusado", motivo: "x", criadoEm: "2026-12-20T11:00:00", valor: 50 })], [ped(10, "em_analise"), ped(11, "em_analise")]);
  certo("cancelado com motivo", passos(r, "10")[0].status === "cancelado" && passos(r, "10")[0].motivo === "Cliente desistiu", r);
  certo("recusado com motivo curto", passos(r, "11")[0].motivo === "Pedido cancelado pela Sorelly.", r); }
// 8. negada ou expirado há mais de 30 min, sem nova tentativa: reprova no app com o motivo (23/12/2026, caso Manuella)
{ const r = plano([sol("S1", { appId: "10", status: "expirado", linkUrl: L1 }), sol("S2", { appId: "11", status: "negada", linkUrl: L1, valor: 50, motivo: "sem saldo" }), sol("S3", { appId: "12", status: "antifraude", linkUrl: L1, valor: 70 })], [ped(10, "aguardando_pagamento", L1), ped(11, "aguardando_pagamento", L1), ped(12, "aguardando_pagamento", L1)]);
  certo("expirado: reprova com motivo", JSON.stringify(passos(r, "10")) === JSON.stringify([{ status: "cancelado", motivo: "O link venceu sem pagamento." }]), r);
  certo("negada com motivo da equipe", passos(r, "11")[0] && passos(r, "11")[0].motivo === "Pagamento negado pelo cartão: sem saldo.", r);
  certo("antifraude: reprova", passos(r, "12")[0] && passos(r, "12")[0].motivo === "Pagamento recusado pela análise de segurança.", r); }
// 8b. negada há menos de 30 min: espera a equipe gerar a nova tentativa; depois de 30 min, reprova
{ const s = [sol("S1", { appId: "10", status: "negada", linkUrl: L1, historico: [{ por: "Ana", em: "2026-12-23T14:13:00", para: "negada" }] })], p = [ped(10, "aguardando_pagamento", L1)];
  certo("negada há 10 min: espera", planejarEnvioApp(s, p, null, "2026-12-23T14:23:00").envios.length === 0);
  certo("negada há 31 min: reprova", (planejarEnvioApp(s, p, null, "2026-12-23T14:44:00").envios[0] || { passos: [{}] }).passos[0].status === "cancelado"); }
// 8c. expirado com link que o admin não conhece (Kommo): não reprova por cima, fica pendente
{ const r = plano([sol("S1", { appId: "10", status: "expirado", linkUrl: L1 })], [ped(10, "aguardando_pagamento", L2)]); certo("expirado com link de fora: pendente", r.envios.length === 0 && r.pendentes.length === 1, r); }
// 9. nova tentativa da mesma compra (sem appId) com link novo: o link novo vai para o pedido do app
{ const r = plano([sol("S1", { appId: "10", status: "expirado", linkUrl: L1 }), sol("S2", { status: "gerado", linkUrl: L2, criadoEm: "2026-12-20T15:00:00" })], [ped(10, "aguardando_pagamento", L1)]);
  certo("nova tentativa: link novo no mesmo pedido", passos(r, "10")[0] && passos(r, "10")[0].paymentLink === L2 && r.envios[0].solId === "S2", r); }
// 10. nova tentativa paga: pago no pedido do app
{ const r = plano([sol("S1", { appId: "10", status: "negada", linkUrl: L1 }), sol("S2", { status: "pago", linkUrl: L2, criadoEm: "2026-12-20T15:00:00" })], [ped(10, "aguardando_pagamento", L1)]); certo("nova tentativa paga: pago", passos(r, "10").map((p) => p.status).join(",") === "pago", r); }
// 11. dois pedidos do app na mesma compra: cada um fica com o seu
{ const r = plano([sol("S1", { appId: "10", status: "cancelado", motivo: "Pediu de novo" }), sol("S2", { appId: "11", status: "gerado", linkUrl: L2, criadoEm: "2026-12-20T15:00:00" })], [ped(10, "em_analise"), ped(11, "em_analise")]);
  certo("pedido 10 cancelado", passos(r, "10")[0].status === "cancelado", r); certo("pedido 11 com o link dele", passos(r, "11")[0].paymentLink === L2, r); }
// 12. pedido final no app ou fora da lista: nada
{ const r = plano([sol("S1", { appId: "10", status: "gerado", linkUrl: L1 }), sol("S2", { appId: "12", status: "cancelado", motivo: "Teste", valor: 70 })], [ped(10, "pago", L1)]); certo("final ou ausente no app: nada", r.envios.length === 0, r); }
// 13. filtro "so": só os pedidos pedidos
{ const r = plano([sol("S1", { appId: "10", status: "gerado", linkUrl: L1 }), sol("S2", { appId: "11", status: "gerado", linkUrl: L2, valor: 70 })], [ped(10, "em_analise"), ped(11, "em_analise")], ["11"]); certo("filtro so", r.envios.length === 1 && r.envios[0].appId === "11", r); }
// 14. solicitado (ainda sem link): nada
{ const r = plano([sol("S1", { appId: "10", status: "solicitado" })], [ped(10, "em_analise")]); certo("solicitado: nada", r.envios.length === 0 && r.pendentes.length === 0, r); }
// 15. o app já tem um link que o admin não conhece (veio da Kommo): não troca nem cancela; pago passa
{ const r = plano([sol("S1", { appId: "10", status: "cancelado", motivo: "Sem bandeira" }), sol("S2", { appId: "11", status: "gerado", linkUrl: L1, valor: 50 }), sol("S3", { appId: "12", status: "pago", linkUrl: L1, valor: 70 })], [ped(10, "aguardando_pagamento", L2), ped(11, "aguardando_pagamento", L2), ped(12, "aguardando_pagamento", L2)]);
  certo("link de fora: não cancela nem troca", !passos(r, "10").length && !passos(r, "11").length && r.pendentes.length === 2, r); certo("link de fora: pago passa", passos(r, "12").map((p) => p.status).join(",") === "pago", r); }

// 16 a 20 (23/12/2026, caso Amanda Mendes Fante): pedido novo do app depois de cancelar, e pedido apagado no app
const { planejarLinksApp, planejarCanceladosApp } = await jiti.import(path.join(raiz, "src/server/links-app.js"));
const pedNovo = (id, valor) => ({ id, status: "em_analise", valor, parcelas: 4, solicitadoEm: "2026-12-23T17:09:30.000Z", revendedora: { nome: "MARIA TESTE" } });
const lpCom = (s) => ({ solicitacoes: s, revendedoras: [] });
{ const r = planejarLinksApp(lpCom([sol("S1", { appId: "10", status: "negada", valor: 224, criadoEm: "2026-12-23T11:32:42" })]), [pedNovo(11, "224.00")], new Map());
  certo("pedido novo depois da negada (outro pedido do app) entra", r.length === 1 && r[0].appId === "11", r); }
{ const r = planejarLinksApp(lpCom([sol("S1", { status: "gerado", valor: 224, criadoEm: "2026-12-23T11:32:42" })]), [pedNovo(11, "224.00")], new Map());
  certo("lançada à mão e aberta: não entra de novo", r.length === 0, r); }
{ const r = planejarLinksApp(lpCom([sol("S1", { status: "negada", valor: 224, criadoEm: "2026-12-23T11:32:42" })]), [pedNovo(11, "224.00")], new Map());
  certo("lançada à mão e negada: o pedido novo entra", r.length === 1, r); }
{ const sols = [sol("S1", { appId: "10", status: "gerado", linkUrl: L1, criadoEm: "2026-12-23T11:00:00" }), sol("S2", { appId: "11", status: "solicitado", criadoEm: "2026-12-23T12:00:00" }), sol("S3", { appId: "12", status: "negada", criadoEm: "2026-12-23T12:00:00" }), sol("S4", { appId: "13", status: "gerado", criadoEm: "2026-11-01T12:00:00" }), sol("S5", { appId: "14", status: "gerado", criadoEm: "2026-12-23T12:00:00" })];
  const r = planejarCanceladosApp(sols, [ped(14, "em_analise")], "2026-12-23T15:00:00");
  certo("apagado no app: só os abertos e recentes viram cancelado", r.map((k) => k.solId).join(",") === "S1,S2", r);
  certo("lista do app vazia: não cancela nada", planejarCanceladosApp(sols, [], "2026-12-23T15:00:00").length === 0); }

console.log(ruim ? ruim + " FALHA(S), " + ok + " certo(s)" : "OK: " + ok + " conferências");
process.exit(ruim ? 1 : 0);
