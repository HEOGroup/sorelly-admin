// Gera src/apps/montagem/styles/icones-phosphor.css SÓ com os ícones Phosphor que o código usa (30/11/2026, docs/PERFORMANCE.md).
//
// Antes, App.js importava os pesos duotone e fill INTEIROS (@phosphor-icons/web): ~1.500 ícones por peso, 468 KB de CSS em toda tela
// (mais as fontes woff/ttf/svg de reserva no build), para uns 100 ícones usados. Agora:
//   - nomes usados = todo texto entre aspas em src/ que seja nome de ícone Phosphor, e todo "ph-<nome>" (ui/icon.js › PH, chat-ui.js › Ph, telas);
//   - a fonte continua a mesma do pacote (só woff2: todos os navegadores atuais usam).
// Roda sozinho antes do dev e do build (package.json: predev/prebuild). Ícone novo durante o `npm run dev`: rode `npm run icones` (ou reinicie o dev).
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(raiz, "src");
const saida = path.join(src, "apps", "montagem", "styles", "icones-phosphor.css");
const PESOS = [["duotone", "Phosphor-Duotone"], ["fill", "Phosphor-Fill"]];

// 1) textos do código-fonte (sem a pasta gerada e sem o próprio CSS gerado)
const textos = new Set();
(function andar(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (f.name !== "generated") andar(p); continue; }
    if (!/\.(js|mjs|jsx)$/.test(f.name)) continue;
    const t = fs.readFileSync(p, "utf8");
    for (const m of t.matchAll(/["'`]([a-z0-9][a-z0-9-]{0,60})["'`]/g)) textos.add(m[1]);
    for (const m of t.matchAll(/\bph-([a-z0-9][a-z0-9-]{0,60})/g)) textos.add(m[1]);
  }
})(src);

// 2) para cada peso: @font-face (só woff2), classe base e as regras dos ícones usados
const css = ["/* GERADO por scripts/gerar-icones.mjs: não editar à mão. Rode `npm run icones`. */", ""];
let total = 0;
for (const [peso, familia] of PESOS) {
  const pasta = path.join(raiz, "node_modules", "@phosphor-icons", "web", "src", peso);
  const fonte = fs.readFileSync(path.join(pasta, "style.css"), "utf8");
  const relFonte = path.relative(path.dirname(saida), path.join(pasta, familia + ".woff2")).split(path.sep).join("/");
  css.push(`@font-face { font-family: "${familia}"; src: url("${relFonte}") format("woff2"); font-weight: normal; font-style: normal; font-display: block; }`);
  let usados = 0;
  for (const m of fonte.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const seletor = m[1].trim(), corpo = m[2].trim().replace(/\s+/g, " ");
    if (seletor.startsWith("@font-face")) continue;
    const nomes = [...seletor.matchAll(/\.ph-([a-z0-9-]+)/g)].map((x) => x[1]).filter((n) => n !== peso);
    if (nomes.length && !nomes.every((n) => textos.has(n))) continue;   // ícone que ninguém usa
    css.push(`${seletor} { ${corpo} }`);
    if (nomes.length && /:before/.test(seletor)) usados++;
  }
  total += usados;
  css.push("");
}
fs.writeFileSync(saida, css.join("\n"));
console.log(`[icones] ${total} ícone(s) Phosphor (duotone + fill) em ${path.relative(raiz, saida)} (${Math.round(fs.statSync(saida).size / 1024)} KB)`);
