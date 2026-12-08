// TESTE: brindes e links no Atendimento Sorelly (08/12/2026, relatório do Atendimento de 28/11 a 08/12, itens 12, 14 e 19). Só memória.
// 12: código 2B0017 e código com letra no fim (CL2451X) entram como brinde Normal. 14: o teto da isenção automática é R$ 10,00.
// 19: link pago em OUTRO dia (gerado ontem, pago hoje) entra no acerto do atendimento interno; fora dele (representante) a regra do dia continua.
// Uso: node scripts/testar-brindes-e-links-atendimento.mjs
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const D = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const L = await jiti.import("@/apps/montagem/domain/link-pagamento");
let ok = 0; const falhas = [];
const conf = (nome, cond) => { if (cond) ok++; else falhas.push(nome); };

// 12
conf("2B0017 vale como Normal", !!C.codigoBrindeValido("normal", "2B0017"));
conf("CL2451X vale como Normal", !!C.codigoBrindeValido("normal", "CL2451X"));
conf("BB1234L vale como BB", !!C.codigoBrindeValido("bb", "BB1234L"));
conf("código sem número é recusado", !C.codigoBrindeValido("normal", "ABCDEF"));

// 14
conf("teto da isenção automática = R$ 10,00", D.LIMITE_ISENCAO_AUTO === 10);

// 19: link gerado em 07/12 e pago em 08/12 (caso Juliane)
const hoje = "2026-12-08";
const sol = { id: "S321", revendedora: "Teste Link", valor: 140, status: "pago", pagoEm: "2026-12-08T08:39:00", criadoEm: "2026-12-07T15:00:00", geradoEm: "2026-12-07T15:00:00" };   // horário de São Paulo, como no módulo lp
const s = { lp: { solicitacoes: [sol], meios: [] } };
const interno = L.linksParaAcertoPorNome(s, "Teste Link", hoje, true);
const rep = L.linksParaAcertoPorNome(s, "Teste Link", hoje, false);
conf("interno: link pago entra no acerto", !!(interno && interno.pagos && interno.pagos.length === 1 && interno.pagos[0].usavel));
conf("representante: a regra do dia continua igual", !!(rep && rep.pagos && rep.pagos.length === 1 && rep.pagos[0].usavel === L.linkUsavel(sol, hoje)));

if (falhas.length) { console.log("FALHOU: " + falhas.join(" | ")); process.exit(1); }
console.log("OK: " + ok + " conferências");
