// Regressão (05/12/2026): a chave Pix que a representante vê tem de ser a da MESMA conta escolhida no Direcionar (mesmo banco e, em chave CNPJ, mesma raiz do CNPJ do rótulo).
// Lê o cadastro real (só leitura, sem imprimir chave). Sem banco disponível, pula.
import { createJiti } from "jiti"; import path from "node:path";
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true, fsCache: false, moduleCache: false });
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("  FALHA", n); } };
let m = {};
try { const { consulta } = await jiti.import("@/server/db"); for (const x of ["sc", "px", "cp", "ff", "pf"]) { const r = await consulta("select conteudo from sorelly.estado_modulo where modulo=$1", [x]); m[x] = r.rows[0] ? r.rows[0].conteudo : {}; } } catch (e) { console.log("sem banco: pulado"); process.exit(0); }
const { contasPixDaLinha, estadoDosModulos } = await jiti.import("@/server/rep-pix-conta"); const est = estadoDosModulos(m);
const RAIZ = { "34": "34753252", "46": "46873285", "59": "59146403", "67": "67702461" };
const ROT = [["34", "Sorelly Atacadista", "Sicredi Sorelly 34", "sicredi"], ["34", "Sorelly Atacadista", "Safra 34", "safra"], ["46", "Mayz Comércio de Moda", "Sicredi Shopping 46", "sicredi"], ["46", "Mayz Comércio de Moda", "Safra 46", "safra"], ["59", "Serenity", "Sicredi Serenity", "sicredi"], ["67", "Axis", "Sicredi Axis 67", "sicredi"]];
for (const [c, nome, conta, banco] of ROT) {
  const d = "CNPJ " + c + " · " + nome + " · " + conta;
  const r = contasPixDaLinha({ forma: "pix", valor: 100, partes: [{ valor: 100, descricao: d }], enviada: true, manual: true }, est);
  const x = (r.contas || [])[0];
  t(d + ": uma conta com chave", r.contas && r.contas.length === 1 && x && !x.semChave && !!x.chave);
  if (!x || !x.chave) continue;
  t(d + ": banco da chave = banco do rótulo", String(x.banco || "").toLowerCase().includes(banco));
  const dig = String(x.chave).replace(/\D/g, "");
  if (x.tipo === "CNPJ") t(d + ": chave CNPJ tem a raiz do CNPJ do rótulo", dig.slice(0, 8) === RAIZ[c]);
}
console.log(falha ? "FALHOU: " + falha + " (ok " + ok + ")" : "OK " + ok); process.exit(falha ? 1 : 0);
