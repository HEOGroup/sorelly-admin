// Teste do formato do código de peça (caso Michely, 02/12/2026): a DevMaster tem código que começa com número (2B0010) e que termina com letra (CL2723J).
// Antes o campo cortava "2B0010" para "2" e a peça não entrava como brinde. Roda o domínio de verdade, sem navegador. Uso: node scripts/testar-codigo-peca.mjs   (saída 1 = falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.argv[2] || process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if(cond){ ok++; console.log("  OK   "+nome); } else { falha++; console.log("  FALHA "+nome+(extra ? " -> "+extra : "")); } };
const cat = (c) => /^BB/.test(c) ? "bb" : "normal";
// códigos reais das condicionais da Michely que o admin recusava + códigos comuns que já funcionavam
const NOVOS = ["2B0010", "2B0020", "2B0039", "2B0056", "2B0093", "2B0112", "2B0114", "2B0126", "CL2723J", "CL2629K", "CL2451A", "CL2451M"];
const ANTIGOS = ["CL2542", "BB0531", "BBCL0012", "AN1234", "MP0062", "P1722"];
for (const c of NOVOS.concat(ANTIGOS)) {
  t(c+": digitado inteiro, válido como peça e como brinde", C.limitarCodigo(c)===c && C.codigoPecaValido(c) && C.codigoBrindeValido(cat(c), c), C.limitarCodigo(c));
}
t("digitar '2b-0010' vira 2B0010", C.limitarCodigo("2b-0010")==="2B0010");
t("só números (código de barras) não é código de peça", !C.codigoPecaValido("12345678"));
t("só letras não é código de peça", !C.codigoPecaValido("ABCD"));
// 06/12/2026 (diretoria): código válido com letra a mais é aceito (BB0012J). O que não começa com BB continua fora do Select.
t("BB (Select) exige começar com BB e ter números; letra a mais no fim vale", C.codigoBrindeValido("bb", "BBA0012") && !C.codigoBrindeValido("bb", "2B0010") && C.codigoBrindeValido("bb", "BB0012J"));
// 09/12/2026 (Marcus): rifa, material de apoio e bolsinha (MP/MU) nunca entram como brinde; a flanela MP0062 é cobrada à parte, mas continua podendo ser brinde
for (const c of ["MP0063", "MP0001", "MU0004", "mu-0010"]) t(c+": material não pode ser brinde", !C.codigoBrindeValido("normal", c) && !C.codigoBrindeValido("bb", c) && C.materialNaoBrinde(c));
t("flanela MP0062 continua podendo ser brinde", C.codigoBrindeValido("normal", "MP0062") && !C.materialNaoBrinde("MP0062"));
t("corta em 12 caracteres", C.limitarCodigo("ABCDEFGH123456789").length===12);

console.log("\n"+ok+" ok, "+falha+" falha(s)");
process.exit(falha ? 1 : 0);
