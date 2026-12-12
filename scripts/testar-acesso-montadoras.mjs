// ACESSO DAS MONTADORAS (12/12/2026): a conta delas é básica, sem setor. Chama as rotas de verdade (com o banco e a DevMaster trocados por peças falsas)
// e confere: a montadora abre tudo que a tela de montar pede, continua sem dinheiro e sem as telas do setor, e outro funcionário continua de fora.
//   node scripts/testar-acesso-montadoras.mjs
import { register } from "node:module";
import { pathToFileURL } from "node:url";

const FALSOS = ["montagem-kit", "composicao-kit", "encomendas-vendas", "separar-pecas", "kits-emitidos", "devmaster2", "revendedoras"];
const HTTP = `export const rota = (fn) => (req, ctx) => fn(req, ctx);
export const json = (b, s = 200) => ({ status: s, corpo: b });
export const erro = (m, s) => ({ status: s, corpo: { erro: m } });
export const corpo = async (req) => req.corpo;`;
const NOMES = ["detalheRevendedora", "criarRegistro", "listarRegistros", "listarEquipe", "criarPessoa", "podeGerir", "podeMontagem", "vendasPorTipo", "vendasDaRevendedora", "aneisDaRevendedora",
  "fotoDaPeca", "auditarKitsEmitidos", "conferirKitsEmitidos", "consultarTabela", "todasAsPaginas", "listaRevendedorasBase", "nomeNormal", "vendedores"];
const FALSO = `export { veValoresMontagem } from "${pathToFileURL(process.cwd() + "/src/server/valores-montagem.js").href}";
export const podeGerir = (eu) => eu?.perfil === "ADMIN";
export const podeMontagem = (eu) => eu?.perfil === "ADMIN" || (eu?.setores || []).includes("montagem");
export const listaRevendedorasBase = async () => ({ itens: [] });
export const vendedores = async () => new Map();
export const conferirKitsEmitidos = async () => ({ ok: true, achados: { k1: { numero: "1", valor: 900 } } });
export const detalheRevendedora = async () => ({ registros: [{ valorKit: 900 }] });
export const listarRegistros = async () => ({ data: [] });
export const criarRegistro = async (b) => b;
export const consultarTabela = async () => ({ itens: [] });
export const todasAsPaginas = async () => [];
export const nomeNormal = (n) => n;
` + NOMES.filter((n) => !["podeGerir", "podeMontagem", "listaRevendedorasBase", "vendedores", "conferirKitsEmitidos", "detalheRevendedora", "listarRegistros", "criarRegistro", "consultarTabela", "todasAsPaginas", "nomeNormal"].includes(n))
  .map((n) => `export const ${n} = async () => ({});`).join("\n");

register("data:text/javascript," + encodeURIComponent(`
import { pathToFileURL } from "node:url"; import fs from "node:fs"; import path from "node:path";
const RAIZ = ${JSON.stringify(process.cwd())};
const dado = (t) => ({ url: "data:text/javascript," + encodeURIComponent(t), shortCircuit: true });
export async function resolve(s, c, n) {
  if (s === "@/server/http") return dado(${JSON.stringify(HTTP)});
  if (s.startsWith("@/server/") && ${JSON.stringify(FALSOS)}.includes(s.slice(9))) return dado(${JSON.stringify(FALSO)});
  if (s.startsWith("@/")) { let p = path.join(RAIZ, "src", s.slice(2)); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p += ".js"; return { url: pathToFileURL(p).href, shortCircuit: true }; }
  if (s.startsWith(".") && !/\\.(js|mjs|json)$/.test(s)) return n(s + ".js", c);
  return n(s, c);
}`));

const de = (p) => import(pathToFileURL(process.cwd() + "/" + p).href);
const P = await de("src/server/permissoes.js");
const { MONTADORAS } = await de("src/apps/montagem/domain/equipe.js");

let falhas = 0, total = 0;
const ok = (t, c) => { total++; if (!c) { falhas++; console.log("FALHOU: " + t); } };
const montadora = { perfil: "MEMBER", setores: [], pessoaId: 7, grupo: "basico" };
const outro = { perfil: "MEMBER", setores: [], pessoaId: 53, grupo: "basico" };
const rep = { perfil: "MEMBER", setores: [], pessoaId: 7, repCod: "AB" };
const diretoria = { perfil: "ADMIN", setores: [], pessoaId: 16 };

ok("a lista de acesso é a das montadoras ativas", JSON.stringify(P.MONTADORAS_ACESSO) === JSON.stringify(MONTADORAS.filter((m) => m.celular && !m.inativa).map((m) => m.id)));

const url = new URL("http://x/api?q=ana&cod=009856&nome=ANA");
const chama = async (rota, metodo, eu, b) => (await (await de("app/api/montagem/" + rota + "/route.js"))[metodo]({ corpo: b || {}, url: "http://x/api" }, { eu, url, params: { id: "1" } })).status;
for (const [r, m] of [["busca", "GET"], ["composicao", "GET"], ["foto", "GET"], ["kits-emitidos", "POST"], ["revendedoras/[id]", "GET"], ["revendedoras/[id]/aneis", "GET"], ["equipe", "GET"], ["registros", "POST"]]) {
  ok("montadora abre " + m + " " + r, (await chama(r, m, montadora)) < 300);
  ok("diretoria abre " + m + " " + r, (await chama(r, m, diretoria)) < 300);
  ok("outro funcionário não abre " + m + " " + r, (await chama(r, m, outro)) === 403);
  ok("representante não abre " + m + " " + r, (await chama(r, m, rep)) === 403);
}
ok("montadora não abre vendas em dinheiro", (await chama("revendedoras/[id]/vendas", "GET", montadora)) === 403);
ok("montadora não abre a lista de registros", (await chama("registros", "GET", montadora)) === 403);

const emit = await (await de("app/api/montagem/kits-emitidos/route.js")).POST({}, { eu: montadora, url });
ok("kit emitido vai sem valor para a montadora", emit.corpo.achados.k1.valor === undefined);
const det = await (await de("app/api/montagem/revendedoras/[id]/route.js")).GET({}, { eu: montadora, params: { id: "1" } });
ok("registro vai sem valor para a montadora", det.corpo.registros[0].valorKit === 0);
const reg = await (await de("app/api/montagem/registros/route.js")).POST({ corpo: { valorKit: 900 } }, { eu: montadora });
ok("montadora não define o valor do kit", reg.corpo.valorKit === 0);

ok("montadora grava a montagem livre (mav)", P.podeModulo(montadora, "mav") && !P.bloqueiaEscrita(montadora, "/api/estado/mav"));
ok("montadora lê as perguntas das preferências (pk)", P.podeModulo(montadora, "pk"));
ok("montadora NÃO muda as perguntas das preferências", P.bloqueiaEscrita(montadora, "/api/estado/pk"));
ok("setor Montagem continua mudando pk", !P.bloqueiaEscrita({ perfil: "MEMBER", setores: ["montagem"], pessoaId: 7 }, "/api/estado/pk"));
ok("outro funcionário não lê pk nem mav", !P.podeModulo(outro, "pk") && !P.podeModulo(outro, "mav"));
ok("montadora não abre financeiro, RH nem as vendas das representantes", !P.podeModulo(montadora, "pf") && !P.podeModulo(montadora, "rh") && !P.podeModulo(montadora, "rpf") && !P.podeModulo(montadora, "rpo"));

console.log(falhas ? falhas + " de " + total + " FALHARAM" : "OK: " + total + " conferências passaram");
process.exit(falhas ? 1 : 0);
