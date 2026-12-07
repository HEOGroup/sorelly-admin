// Teste da carteira na virada do ano (07/12/2026, Marcus: Bruna DH não achava a Manuelly 010634).
// Causa: a lista lia só condicional aberto com devolução prevista em 2026; o kit de dezembro volta em 2027 e sumia.
// Só leitura da DevMaster. Rodar com SIMULACAO_ACERTOS=1 (a cópia no banco não é gravada de verdade):
//   SIMULACAO_ACERTOS=1 node --env-file=.env.local scripts/testar-carteira-virada-ano.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

if (process.env.SIMULACAO_ACERTOS !== "1") { console.log("Rode com SIMULACAO_ACERTOS=1."); process.exit(1); }
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { listaRevendedoras } = await jiti.import("@/server/revendedoras.js");

let falhas = 0, total = 0;
const conf = (nome, ok, extra) => { total++; if (!ok) { falhas++; console.log("FALHOU:", nome, extra === undefined ? "" : JSON.stringify(extra)); } else console.log("ok:", nome); };

const dados = await listaRevendedoras({ forcar: true });
const daDH = (dados.itens || []).filter((i) => (i.conds || []).some((c) => c.vd === "DH" && c.d));   // o mesmo filtro da rota /api/representante/revendedoras
const cods = new Set(daDH.map((i) => String(i.cod)));
// as 12 revendedoras da DH com condicional aberto só com devolução em 2027 (DevMaster, 07/12/2026)
const SO_2027 = ["009909", "003985", "006618", "011338", "011386", "011440", "011411", "010634", "009635", "010602", "011265", "011447"];
conf("Manuelly (010634) na carteira da Bruna DH", cods.has("010634"));
conf("as 12 revendedoras com devolução só em 2027 entram", SO_2027.every((c) => cods.has(c)), SO_2027.filter((c) => !cods.has(c)));
conf("carteira da DH com pelo menos 96 revendedoras (eram 84)", daDH.length >= 96, daDH.length);
conf("nenhuma revendedora repetida", cods.size === daDH.length, daDH.length - cods.size);
console.log("Carteira DH:", daDH.length, "revendedoras");

// Tela Revendedoras do admin da Bruna (mesma conta da tela: carteiraRep), com a listagem e os kits reais dela
const { consulta } = await jiti.import("@/server/db.js");
const lst = (await consulta("select conteudo->'listagens' l, conteudo->'kits' k from sorelly.estado_modulo where modulo = 'lst'")).rows[0];
const listagens = (lst.l || []).filter((x) => x.repCod === "DH" || x.rep === "Bruna"), lids = new Set(listagens.map((x) => x.id));
const s = { listagens, kits: (lst.k || []).filter((k) => lids.has(k.lid)), perfisRev: {}, acertosConsignado: [], p45: { pedidos: [] } };
const reais = daDH.map((i) => ({ cod: i.cod, nome: i.nome, celular: i.celular || "", cidade: i.cidade || "", bairro: i.bairro || "", prevDevol: i.prevDevol || null, vendas: i.vendas || [] }));
const { carteiraRep } = await jiti.import("@/apps/montagem/mobile/representante.js");
const cart = carteiraRep(s, "Bruna", reais);
const man = cart.filter((r) => String(r.cod).replace(/\D/g, "") === "010634");
conf("Manuelly aparece UMA vez na tela Revendedoras da Bruna", man.length === 1, man.map((r) => r.id));
conf("o cartão dela é o kit U1796056388189 (abre o mesmo acerto, não um novo)", man[0] && man[0].id === "U1796056388189" && man[0].hoje === true, man[0] && { id: man[0].id, hoje: man[0].hoje });
const semFix = carteiraRep(s, "Bruna", reais.filter((r) => String(r.cod) !== "010634"));
conf("sem a correção (carteira até 2026) ela sumia", !semFix.some((r) => String(r.cod).replace(/\D/g, "") === "010634"));
conf("nenhum cartão repetido por código", new Set(cart.filter((r) => r.cod).map((r) => String(r.cod).replace(/\D/g, "").padStart(6, "0"))).size === cart.filter((r) => r.cod).length);
console.log("Tela Revendedoras da Bruna:", cart.length, "cartões");
console.log(falhas ? `CARTEIRA VIRADA DO ANO FALHOU ${falhas}/${total}` : `CARTEIRA VIRADA DO ANO OK ${total}/${total}`);
process.exit(falhas ? 1 : 0);
