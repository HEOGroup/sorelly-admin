// Responsáveis da Produção (Marcus, 01/12/2026). Usa os ajustes reais gravados em Acessos (nav.autoriz) e o padrão do catálogo. Nada grava.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const a = await jiti.import("@/apps/montagem/domain/autorizacoes");
let ok = 0, falha = 0; const t = (n, c) => { if (c) { ok++; console.log("  OK   " + n); } else { falha++; console.log("  FALHA " + n); } };
a.definirAutorizacoes({ producao_envio: [16, 17, 28, 42, 43, 59] });   // o que está gravado em Acessos hoje
const RAYSSA = 42, GRAZIELLA = 43, SANDRA = 59, DEYSIANE = 11, CRISBELE = 60, MARIA_RH = 38;
t("Rayssa e Graziella preenchem envio e devolução", a.temAutorizacao("producao_envio", RAYSSA) && a.temAutorizacao("producao_envio", GRAZIELLA));
t("Sandra recebe (envio e devolução) e confere", a.temAutorizacao("producao_envio", SANDRA) && a.temAutorizacao("producao_confere", SANDRA));
t("Deysiane confere e não preenche envio e devolução", a.temAutorizacao("producao_confere", DEYSIANE) && !a.temAutorizacao("producao_envio", DEYSIANE));
t("RH (Maria Claudia) confere e fiscaliza", a.temAutorizacao("producao_confere", MARIA_RH) && a.temAutorizacao("producao_ver", MARIA_RH));
t("Crisbele só lança a grade: sem envio, sem conferência", !a.temAutorizacao("producao_envio", CRISBELE) && !a.temAutorizacao("producao_confere", CRISBELE));
t("quem confere não vê pagamento nem cadastro (sem producao_externa)", !a.temAutorizacao("producao_externa", DEYSIANE) && !a.temAutorizacao("producao_externa", SANDRA));
t("Diretoria mantém tudo", [16, 17, 28].every((i) => a.temAutorizacao("producao_envio", i) && a.temAutorizacao("producao_confere", i)));
console.log("\n" + ok + " ok, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
