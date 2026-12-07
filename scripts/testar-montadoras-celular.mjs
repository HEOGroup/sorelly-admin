// Teste isolado (07/12/2026): quem abre o formato de montadora ao entrar com a própria conta. Em memória: sem banco, sem login real.
// Rodar: node scripts/testar-montadoras-celular.mjs
import { register } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url)), src = path.join(aqui, "..", "src");
const hooks = `
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const SRC = ${JSON.stringify(src)};
const tenta = (p) => [p, p + ".js", path.join(p, "index.js")].find((x) => { try { return fs.statSync(x).isFile(); } catch { return false; } });
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) { const f = tenta(path.join(SRC, spec.slice(2))); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  else if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL && ctx.parentURL.startsWith("file:")) { const f = tenta(path.resolve(path.dirname(new URL(ctx.parentURL).pathname.replace(/^\\/([A-Za-z]:)/, "$1")), spec)); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  return next(spec, ctx);
}`;
register("data:text/javascript," + encodeURIComponent(hooks), import.meta.url);
globalThis.window = globalThis.window || undefined;
globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };

const imp = (p) => import(pathToFileURL(path.join(src, p)).href);
const eq = await imp("apps/montagem/domain/equipe.js");
const at = await imp("apps/montagem/lib/atuando.js");
let falhas = 0, total = 0;
const confere = (nome, ok) => { total++; if (!ok) { falhas++; console.log("FALHOU: " + nome); } };
// login de cada pessoa: o App chama definirContaEquipe(pessoa da conta, grupo da conta, nome); as contas das montadoras são do grupo "basico"
const entra = (id, nome, grupo) => { eq.definirContaEquipe(id, grupo || "basico", nome); return at.usaCelular(id, false); };
const lista = [[1, "Pamela"], [2, "Ivanete"], [3, "Paula Melissa"], [4, "Leticia Laastsch Carvalho"], [5, "Jenifer Mariah Linhares Martins"], [6, "Eduarda Helena"], [7, "Maria Vitória"], [19, "Larissa Vitoria Cordeiro Skirzinski"], [65, "Milenna Rafaela de França Chaves"]];
lista.forEach(([id, nome]) => confere("M" + id + " " + nome + " abre o formato de montadora (celular) no computador", entra(id, nome) === true));
confere("Camyle (64) continua montadora", entra(64, "Camyle") === true);
confere("Ana Paula (conta com pessoa 49) NÃO abre a tela de montadora", entra(49, "Ana Paula de Almeida Fernandes") === false);
confere("Thalyanny (conta com pessoa 48) NÃO abre a tela de montadora", entra(48, "Thalyanny Aparecida Jacob") === false);
confere("nomes: 65 = Milenna e 64 = Camyle", eq.nomeDe(65) === "Milenna" && eq.nomeDe(64) === "Camyle");
confere("Milenna e Camyle montam kit; 48 e 49 não", eq.montadorValido(65) && eq.montadorValido(64) && !eq.montadorValido(49) && !eq.montadorValido(48));
const idsM = eq.MONTADORAS.map((p) => p.id);
confere("número de montadora não se repete nem é de outra pessoa da equipe", new Set(idsM).size === idsM.length && eq.EQUIPE.filter((p) => idsM.includes(p.id)).length === idsM.length);

// LOGIN REAL (caminho do código): /api/auth/login devolve {pessoaId, grupo, perfil, setores} da conta; a tela chama definirContaEquipe e decide o formato.
// Valores copiados das contas reais em 07/12/2026 (leitura em RH › Acessos, sem senha): as 8 contas são perfil MEMBER, grupo "basico", sem setores, sem código de representante.
const { podeModulo, bloqueiaEscrita } = await imp("server/permissoes.js");
const { protegerMontagem } = await imp("server/trava-montagem.js");
const contas = [[1, "Pamela"], [2, "Ivanete"], [3, "Paula Melissa"], [4, "Leticia Laastsch Carvalho"], [5, "Jenifer Mariah Linhares Martins"], [6, "Eduarda Helena"], [7, "Maria Vitória"], [19, "Larissa Vitoria Cordeiro Skirzinski"], [65, "Milenna (conta a criar)"]]
  .map(([pessoaId, nome]) => ({ pessoaId, nome, perfil: "MEMBER", setores: [], grupo: "basico", repCod: "" }));
contas.forEach((u) => {
  eq.definirContaEquipe(u.pessoaId, u.grupo, u.nome);
  confere("L" + u.pessoaId + " login abre a tela de montadora", at.usaCelular(u.pessoaId, false) === true);
  confere("L" + u.pessoaId + " menu só básico (Início, chat, melhorias)", eq.grupoDe(u.pessoaId) === "basico");
  confere("L" + u.pessoaId + " lê e grava a Listagem (lst) no servidor", podeModulo(u, "lst") && !bloqueiaEscrita(u, "/api/estado/lst"));
  confere("L" + u.pessoaId + " sem acesso administrativo (RH, contas a pagar, família, cobrança)", ["rh", "eq", "pf", "ff", "cf", "rpf"].every((m) => !podeModulo(u, m)));
});
// iniciar um kit livre e não mexer no kit de outra (trava do servidor, regra 8), com a pessoa do login como editora
const livre = { id: "k1", rev: "Teste", status: "pendente", montId: null, valor: 8000 };
const tIni = protegerMontagem({ kits: [livre] }, { kits: [Object.assign({}, livre, { status: "montando", montId: 5, iniM: 1 })] }, { editor: 5 });
confere("K1 Jenifer (5) inicia um kit livre", tIni.devolvidos === 0);
const daOutra = { id: "k2", rev: "Teste 2", status: "montando", montId: 4, iniM: 1, valor: 8000 };
const novoK2 = { kits: [Object.assign({}, daOutra, { sep: { colares: 2 } })] };
const tOutra = protegerMontagem({ kits: [daOutra] }, novoK2, { editor: 5 });
confere("K2 Jenifer (5) não edita o kit da Leticia (4)", tOutra.devolvidos === 1 && !(novoK2.kits[0].sep && novoK2.kits[0].sep.colares));
const novoK3 = { kits: [Object.assign({}, daOutra, { montId: 5 })] };
protegerMontagem({ kits: [daOutra] }, novoK3, { editor: 5 });
confere("K3 Jenifer (5) não toma para si o kit da Leticia (4)", novoK3.kits[0].montId === 4);

console.log(falhas ? falhas + " de " + total + " falharam" : "OK: " + total + " conferências passaram");
process.exit(falhas ? 1 : 0);
