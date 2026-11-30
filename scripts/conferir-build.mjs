// Confere se o sistema gera o build sem erro (o mesmo que o Leonardo pede antes de subir para a master),
// SEM mexer na pasta .next do servidor que está ligado na porta 3000. Uso: npm run conferir
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const saida = ".next-conferencia";
fs.rmSync(saida, { recursive: true, force: true });
// 1) padrão visual no que mudou (scripts/conferir-padrao.mjs): fora do padrão, nem chega no build
const p = spawnSync("node", ["scripts/conferir-padrao.mjs"], { stdio: "inherit" });
if (p.status !== 0) { console.log("\nFORA DO PADRÃO: corrija antes de subir para o Git."); process.exit(p.status ?? 1); }
// 1b) trava de performance no que mudou (scripts/conferir-performance.mjs; regras em docs/PERFORMANCE.md)
const pf = spawnSync("node", ["scripts/conferir-performance.mjs"], { stdio: "inherit" });
if (pf.status !== 0) { console.log("\nPROBLEMA DE PERFORMANCE: corrija antes de subir para o Git (docs/PERFORMANCE.md)."); process.exit(pf.status ?? 1); }
// 2) build de produção numa pasta à parte
spawnSync("node", ["scripts/gerar-locais.mjs"], { stdio: "inherit" });
spawnSync("node", ["scripts/gerar-icones.mjs"], { stdio: "inherit" });
const r = spawnSync("npx", ["next", "build"], { stdio: "inherit", shell: true, env: { ...process.env, NEXT_DIST_DIR: saida } });
fs.rmSync(saida, { recursive: true, force: true });
console.log(r.status === 0 ? "\nCONFERIDO: build sem erro. Pode subir para o Git." : "\nERRO NO BUILD: não suba para o Git.");
process.exit(r.status ?? 1);
