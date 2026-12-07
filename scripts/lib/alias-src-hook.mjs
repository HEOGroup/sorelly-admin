import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src");
export async function resolve(especificador, contexto, proximo) {
  if (especificador.startsWith("@/")) {
    const base = path.join(src, especificador.slice(2));
    const arq = [base, base + ".js", path.join(base, "index.js")].find((p) => existsSync(p) && /\.js$/.test(p));
    if (arq) return proximo(pathToFileURL(arq).href, contexto);
  }
  return proximo(especificador, contexto);
}
