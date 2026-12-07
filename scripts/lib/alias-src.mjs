// Faz "@/server/x" apontar para src/server/x.js quando um script roda o código do servidor fora do Next (05/12/2026).
// Uso: node --import ./scripts/lib/alias-src.mjs --env-file=.env.local scripts/<script>.mjs
import { register } from "node:module";
register("./alias-src-hook.mjs", import.meta.url);
