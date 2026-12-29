// Teste (22/12/2026): só auditoria assinada pela IA vira vermelho no Consolidado. Leitura e confirmação do robô não são correção.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { ehPorIA, resumoCorr } = jiti(path.join(raiz, "src/apps/montagem/domain/correcao-valor.js"));
let n = 0; const ok = (c, m) => { if (!c) { console.error("FALHOU: " + m); process.exit(1); } n++; };
ok(ehPorIA("IA"), "IA"); ok(ehPorIA("ia:12"), "ia:id"); ok(ehPorIA("Robô de comprovantes"), "robô"); ok(ehPorIA(" Robo de comprovantes"), "robo sem acento");
ok(!ehPorIA("Marcus Hess"), "Marcus"); ok(!ehPorIA("Regularização em lote autorizada pela direção"), "lote"); ok(!ehPorIA("Lucas"), "Lucas"); ok(!ehPorIA(""), "vazio"); ok(!ehPorIA(null), "null");
const so = resumoCorr({orig:100, atual:110, hist:[{ts:1, origem:"manual", por:"Marcus", de:100, para:110}]});
ok(so && !so.teveIA, "correção só manual não conta como IA");
const ia = resumoCorr({orig:100, atual:104, hist:[{ts:1, origem:"ia", por:"IA", de:100, para:104, lido:104}]});
ok(ia && ia.teveIA && ia.porIA, "correção da IA conta");
const mix = resumoCorr({orig:100, atual:120, hist:[{ts:1, origem:"ia", por:"IA", de:100, para:104}, {ts:2, origem:"manual", por:"Marcus", de:104, para:120}]});
ok(mix.teveIA && !mix.porIA, "IA e depois manual: continua com marca de IA");
console.log("TUDO OK (" + n + " verificações)");
