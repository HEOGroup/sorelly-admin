// Sorelly Admin · gera docs/MAPA-DE-TELAS.md (o mapa de todas as telas: menu, endereço, arquivo e componente).
//
//   node scripts/mapa-telas.mjs
//
// Para que serve: uma conversa nova descobre em segundos se uma tela JÁ EXISTE e onde está o código.
// De onde vem cada coisa (nada é inventado; o que o script não entende vai para a seção "Avisos"):
//   - menu, setores e áreas ....... src/apps/montagem/navigation/setores.js  (o arquivo é EXECUTADO, não adivinhado)
//   - título de cada aba .......... src/apps/montagem/navigation/abas.js     (idem)
//   - endereço /setor/tela ........ src/apps/montagem/router/slugs.js        (idem: ENDERECO_DA_ABA)
//   - arquivo e componente ........ src/router/rotas.js                      (lido como TEXTO, linha a linha)
//   - quem importa cada arquivo ... todos os .js de src/ e app/              (lidos como texto)
//   - rotas do servidor ........... app/**/route.js e app/**/page.js
// Não usa pacote nenhum (só o Node). Pode rodar de novo quando quiser: o resultado é sempre o mesmo para o mesmo código.
import fs from "node:fs";
import path from "node:path";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

const RAIZ = path.resolve(import.meta.dirname, "..");
const SRC = path.join(RAIZ, "src");
const SAIDA = path.join(RAIZ, "docs", "MAPA-DE-TELAS.md");
const ARQ_ROTAS = path.join(SRC, "router", "rotas.js");
const PASTAS_DE_TELAS = [path.join(SRC, "apps", "montagem", "pages"), path.join(SRC, "apps", "kits-novos", "pages")];

const avisos = [];
const avisar = (t) => { if (!avisos.includes(t)) avisos.push(t); };
const rel = (abs) => path.relative(RAIZ, abs).split(path.sep).join("/");
const celula = (t) => String(t == null || t === "" ? "—" : t).replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");
const cod = (t) => (t ? "`" + t + "`" : "—");

// ───────────────────────── 1. menu, abas e endereços (executa os arquivos reais) ─────────────────────────
// Carregador embutido: faz o "@/" valer "src/", completa o ".js" e diz ao Node que os arquivos de src/ são módulos (mesma ideia de scripts/carregador-teste.mjs).
const CARREGADOR = `
import { pathToFileURL, fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import path from "node:path";
const SRC = ${JSON.stringify(SRC)};
export async function resolve(specifier, context, next) {
  if (specifier === "@/lib/glob-local") return { url: "data:text/javascript,export function globLocal(){return {}}", shortCircuit: true };
  if (specifier.startsWith("@/")) specifier = pathToFileURL(path.join(SRC, specifier.slice(2))).href;
  if ((specifier.startsWith(".") || specifier.startsWith("file:")) && !/\\.[a-z]+$/i.test(specifier)) {
    try { return await next(specifier + ".js", context); } catch (e) { /* tenta como veio */ }
  }
  return next(specifier, context);
}
export async function load(url, context, next) {
  if (url.startsWith("file:") && url.endsWith(".js") && fileURLToPath(url).startsWith(SRC)) return { format: "module", source: await readFile(fileURLToPath(url)), shortCircuit: true };
  return next(url, context);
}`;
register("data:text/javascript," + encodeURIComponent(CARREGADOR));
async function carregar(caminho) {
  try { return await import(pathToFileURL(path.join(SRC, caminho)).href); }
  catch (err) {
    console.error("NÃO CONSEGUI LER " + caminho + ": " + (err && err.message));
    console.error("O mapa NÃO foi gerado. Motivo provável: o arquivo passou a importar algo que só existe no navegador.");
    process.exit(1);
  }
}
const { ABAS } = await carregar("apps/montagem/navigation/abas.js");
const { SETORES, primeiraTelaDoSetor } = await carregar("apps/montagem/navigation/setores.js");
const slugs = await carregar("apps/montagem/router/slugs.js");
const { SLUG_DA_ABA, ABA_DO_SLUG, ENDERECO_DA_ABA, setorDaAba } = slugs;
for (const [nome, v] of Object.entries({ ABAS, SETORES, SLUG_DA_ABA, ABA_DO_SLUG, ENDERECO_DA_ABA, setorDaAba })) {
  if (!v) { console.error("Faltou `" + nome + "` nos arquivos de navegação. O mapa NÃO foi gerado."); process.exit(1); }
}
const TITULO_DA_ABA = Object.fromEntries(ABAS.map((a) => [a[0], a[1]]));

// ───────────────────────── 2. rotas (src/router/rotas.js, lido como texto) ─────────────────────────
/** Corta o comentário do fim da linha (`// ...`), sem mexer no que está entre aspas. */
function semComentario(linha) {
  let aspas = null;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (aspas) { if (c === "\\") i++; else if (c === aspas) aspas = null; continue; }
    if (c === '"' || c === "'" || c === "`") { aspas = c; continue; }
    if (c === "/" && linha[i + 1] === "/") return linha.slice(0, i);
  }
  return linha;
}
/** Acha o arquivo de um import ("@/x/y" ou "./y"): tenta como veio, com ".js" e como pasta com index.js. */
function resolver(spec, deArquivo) {
  let base;
  if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(deArquivo), spec);
  else return null;   // pacote (react, next...)
  for (const tentativa of [base, base + ".js", base + ".mjs", path.join(base, "index.js")]) {
    if (fs.existsSync(tentativa) && fs.statSync(tentativa).isFile()) return tentativa;
  }
  return null;
}
/** O arquivo exporta mesmo esse nome? (confere `export function X`, `export const X`, `export { X }` e `export default`) */
const cacheTexto = new Map();
const textoDe = (abs) => { if (!cacheTexto.has(abs)) cacheTexto.set(abs, fs.readFileSync(abs, "utf8")); return cacheTexto.get(abs); };
function exporta(abs, nome) {
  const t = textoDe(abs);
  if (!nome || nome === "default") return /export\s+default\b/.test(t) || /export\s*\{[^}]*\bas\s+default\b[^}]*\}/.test(t);
  const n = nome.replace(/[$]/g, "\\$");
  return new RegExp("export\\s+(?:async\\s+)?(?:function\\*?|const|let|var|class)\\s+" + n + "\\b").test(t)
    || new RegExp("export\\s*\\{[^}]*\\b" + n + "\\b[^}]*\\}").test(t);
}

const RE_PAGINA = /^pagina\(\s*"([^"]+)"\s*,\s*\(\)\s*=>\s*import\(\s*"([^"]+)"\s*\)\s*(?:,\s*"([^"]+)"\s*)?\)\s*,?$/;
const RE_PAGINA_KN = /^paginaKN\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\)\s*,?$/;
const RE_NAVIGATE = /^\{\s*path:\s*"([^"]+)"\s*,\s*element:\s*e\(Navigate,\s*\{\s*to:\s*(.+?),\s*replace:\s*true\s*\}\s*\)\s*\}\s*,?$/;
const RE_INDEX = /^\{\s*index:\s*true\b/;

const textoRotas = fs.readFileSync(ARQ_ROTAS, "utf8");
const linhasRotas = textoRotas.split(/\r?\n/);
const arquivoKN = (textoRotas.match(/const paginaKN[\s\S]*?import\(\s*"([^"]+)"\s*\)\s*\)\s*\[exportado\]/) || [])[1] || null;
if (!arquivoKN) avisar("rotas.js: não achei o arquivo usado por `paginaKN(...)`; as telas do Kits novos embutido ficaram sem arquivo.");
if (!/ENDERECO_DA_ABA\[ABA_DO_SLUG\[c\.path\]\]/.test(textoRotas)) avisar("rotas.js: não achei a linha que troca o nome antigo pelo endereço novo (`ENDERECO_DA_ABA[ABA_DO_SLUG[c.path]]`). A regra do endereço pode ter mudado: confira a coluna Endereço.");

const blocos = [];   // { nome, base, filhos:[{linha, slug, spec, arquivo, exportado, tipo, destino}] }
let bloco = null, dentroDeFilhos = false;
linhasRotas.forEach((bruta, i) => {
  const n = i + 1, linha = semComentario(bruta).trim();
  if (!linha) return;
  const abre = /^const\s+(\w+)\s*=\s*\{$/.exec(linha);
  if (abre) { bloco = { nome: abre[1], base: null, filhos: [] }; blocos.push(bloco); dentroDeFilhos = false; return; }
  if (!bloco) return;
  if (!dentroDeFilhos) {
    const base = /^path:\s*"([^"]+)"\s*,?$/.exec(linha);
    if (base) bloco.base = base[1];
    if (/^children:\s*\[$/.test(linha)) dentroDeFilhos = true;
    else if (/^children:/.test(linha)) { if (/^children:\s*\w+\.children/.test(linha)) bloco.copiaDe = /^children:\s*(\w+)\.children/.exec(linha)[1]; }
    if (/^\};?$/.test(linha)) bloco = null;
    return;
  }
  if (/^\],?$/.test(linha)) { dentroDeFilhos = false; return; }
  let m;
  if ((m = RE_PAGINA.exec(linha))) {
    const arquivo = resolver(m[2], ARQ_ROTAS);
    if (!arquivo) avisar("rotas.js linha " + n + ": a rota `" + m[1] + "` aponta para `" + m[2] + "`, mas esse arquivo não existe.");
    else if (!exporta(arquivo, m[3])) avisar("rotas.js linha " + n + ": a rota `" + m[1] + "` pede `" + (m[3] || "export default") + "`, mas não achei esse nome exportado em `" + rel(arquivo) + "`.");
    bloco.filhos.push({ linha: n, tipo: "tela", slug: m[1], arquivo, spec: m[2], exportado: m[3] || "default" });
  } else if ((m = RE_PAGINA_KN.exec(linha))) {
    const arquivo = arquivoKN ? resolver(arquivoKN, ARQ_ROTAS) : null;
    if (arquivo && !exporta(arquivo, m[2])) avisar("rotas.js linha " + n + ": a rota `" + m[1] + "` pede `" + m[2] + "`, mas não achei esse nome exportado em `" + rel(arquivo) + "`.");
    bloco.filhos.push({ linha: n, tipo: "tela", slug: m[1], arquivo, spec: arquivoKN, exportado: m[2], kn: true });
  } else if ((m = RE_NAVIGATE.exec(linha))) {
    bloco.filhos.push({ linha: n, tipo: "desvio", slug: m[1], destino: m[2] });
  } else if (RE_INDEX.test(linha)) {
    bloco.filhos.push({ linha: n, tipo: "indice" });
  } else {
    avisar("rotas.js linha " + n + ": não entendi esta linha de rota e ela ficou FORA do mapa: `" + linha.slice(0, 110) + "`");
  }
});

const blocoAdmin = blocos.find((b) => b.base === "montagem");
const blocosAParte = blocos.filter((b) => b.base && b.base !== "montagem" && b.filhos.length);
if (!blocoAdmin) { console.error("rotas.js: não achei o bloco de rotas `path: \"montagem\"`. O mapa NÃO foi gerado."); process.exit(1); }

/** Endereço de uma rota do admin: a mesma conta de `montagemNovo` em rotas.js. */
function enderecoDoSlug(slug) {
  const aba = ABA_DO_SLUG[slug];
  return "/" + (aba ? ENDERECO_DA_ABA[aba] : slug);
}
const rotasAdmin = blocoAdmin.filhos.filter((f) => f.tipo === "tela" && f.slug !== "*");
const ROTA_DO_SLUG = new Map();
rotasAdmin.forEach((r) => { if (ROTA_DO_SLUG.has(r.slug)) avisar("rotas.js linha " + r.linha + ": o nome `" + r.slug + "` aparece em duas rotas; vale a primeira (linha " + ROTA_DO_SLUG.get(r.slug).linha + ")."); else ROTA_DO_SLUG.set(r.slug, r); });
/** Rota que abre uma aba: a do nome oficial (SLUG_DA_ABA). */
const rotaDaAba = (aba) => (SLUG_DA_ABA[aba] ? ROTA_DO_SLUG.get(SLUG_DA_ABA[aba]) || null : null);

// ───────────────────────── 3. menu de cada setor ─────────────────────────
const abasNoMenu = new Set();      // toda aba que aparece em algum setor (menu, áreas ou direto)
const linhasPorSetor = [];         // { setor, linhas:[{ onde, nome, aba, breve, perm, foraDoMenu }] }

function andarMenu(lista, trilha, saida) {
  (lista || []).forEach((n) => {
    if (!n || typeof n !== "object") { avisar("setores.js: item de menu que não é objeto (" + JSON.stringify(n) + ")."); return; }
    const caminho = trilha.concat(n.nome || "(sem nome)");
    if (Array.isArray(n.itens)) { andarMenu(n.itens, caminho, saida); if (!n.aba) return; }
    if (n.aba || n.breve) saida.push({ nome: caminho.join(" › "), aba: n.aba || null, breve: !!n.breve && !n.aba, perm: n.perm || "" });
    else avisar("setores.js: item de menu `" + caminho.join(" › ") + "` sem `aba`, sem `itens` e sem `breve`.");
  });
}
SETORES.forEach((st) => {
  const linhas = [];
  if (st.direto) linhas.push({ nome: st.direto.nome || st.nome, aba: st.direto.aba || null, breve: !!st.direto.breve, perm: "", onde: "direto" });
  const doMenu = []; andarMenu(st.menu, [], doMenu);
  doMenu.forEach((l) => linhas.push({ ...l, onde: "menu" }));
  const jaTem = new Set(linhas.filter((l) => l.aba).map((l) => l.aba));
  const breves = new Set(linhas.filter((l) => l.breve).map((l) => l.nome.split(" › ").pop()));
  (st.areas || []).forEach((ar) => (ar.telas || []).forEach((t) => {
    if (t.aba) { if (!jaTem.has(t.aba)) { jaTem.add(t.aba); linhas.push({ nome: (ar.nome ? ar.nome + " › " : "") + (t.nome || t.aba), aba: t.aba, breve: false, perm: "", onde: st.menu ? "fora" : "area" }); } }
    else if (t.breve) { if (!breves.has(t.nome)) { breves.add(t.nome); linhas.push({ nome: (ar.nome ? ar.nome + " › " : "") + t.nome, aba: null, breve: true, perm: "", onde: st.menu ? "fora" : "area" }); } }
    else avisar("setores.js: tela `" + (t.nome || "?") + "` do setor " + st.nome + " sem `aba` e sem `breve`.");
  }));
  linhas.forEach((l) => { if (l.aba) abasNoMenu.add(l.aba); });
  linhasPorSetor.push({ setor: st, linhas });
});

/** Outros nomes da mesma tela (título em abas.js e nome nas áreas do setor), para a busca achar por qualquer um. */
function outrosNomes(st, l) {
  const nomes = new Set();
  const ultimo = l.nome.split(" › ").pop();
  if (l.aba && TITULO_DA_ABA[l.aba]) nomes.add(TITULO_DA_ABA[l.aba]);
  (st.areas || []).forEach((ar) => (ar.telas || []).forEach((t) => { if (l.aba && t.aba === l.aba && t.nome) nomes.add(t.nome); }));
  nomes.delete(ultimo);
  return [...nomes].join("; ");
}

// ───────────────────────── 4. quem importa quem (para achar arquivo de tela sem rota) ─────────────────────────
function listarJs(pasta, saida = []) {
  if (!fs.existsSync(pasta)) return saida;
  for (const d of fs.readdirSync(pasta, { withFileTypes: true })) {
    if (d.name === "node_modules" || d.name === ".next" || d.name === "generated") continue;
    const p = path.join(pasta, d.name);
    if (d.isDirectory()) listarJs(p, saida);
    else if (/\.(js|mjs)$/.test(d.name)) saida.push(p);
  }
  return saida;
}
const todosJs = listarJs(SRC).concat(listarJs(path.join(RAIZ, "app"))).sort();
const importadores = new Map();   // arquivo → Set(quem importa)
const RE_IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)(["'])([^"'\n]+)\1/g;
todosJs.forEach((arq) => {
  let m; const t = textoDe(arq); RE_IMPORT.lastIndex = 0;
  while ((m = RE_IMPORT.exec(t))) {
    const alvo = resolver(m[2], arq);
    if (!alvo || alvo === arq) continue;
    if (!importadores.has(alvo)) importadores.set(alvo, new Set());
    importadores.get(alvo).add(arq);
  }
});
const arquivosComRota = new Set();
blocos.forEach((b) => b.filhos.forEach((f) => { if (f.arquivo) arquivosComRota.add(f.arquivo); }));
const telasSemRota = [];
PASTAS_DE_TELAS.forEach((pasta) => listarJs(pasta).sort().forEach((arq) => {
  if (arquivosComRota.has(arq)) return;
  const quem = [...(importadores.get(arq) || [])].filter((q) => q !== ARQ_ROTAS).sort();
  telasSemRota.push({ arquivo: arq, quem });
}));

// ───────────────────────── 5. rotas do servidor (Next) ─────────────────────────
const pastaApp = path.join(RAIZ, "app");
const enderecoNext = (arq) => "/" + rel(path.dirname(arq)).replace(/^app\/?/, "").replace(/\[\[\.\.\.(\w+)\]\]/g, "(qualquer endereço)");
const paginasNext = [], apisNext = [];
listarJs(pastaApp).sort().forEach((arq) => {
  const nome = path.basename(arq);
  if (nome === "page.js") paginasNext.push({ endereco: enderecoNext(arq), arquivo: arq });
  if (nome === "route.js") {
    const t = textoDe(arq), metodos = ["GET", "POST", "PUT", "PATCH", "DELETE"].filter((mt) => new RegExp("export\\s+(?:async\\s+)?(?:function|const)\\s+" + mt + "\\b").test(t) || new RegExp("export\\s*\\{[^}]*\\b" + mt + "\\b").test(t));
    if (!metodos.length) avisar("`" + rel(arq) + "`: não achei GET/POST/PUT/PATCH/DELETE exportado.");
    apisNext.push({ endereco: enderecoNext(arq), arquivo: arq, metodos: metodos.join(", ") });
  }
});

// ───────────────────────── 6. conferências cruzadas ─────────────────────────
const orfas = [];   // rota que existe mas não está em nenhum setor do menu
rotasAdmin.forEach((r) => {
  if (/^em-breve/.test(r.slug)) return;
  const aba = ABA_DO_SLUG[r.slug];
  let motivo = null;
  if (!aba) motivo = "nome sem aba em slugs.js (abre só digitando o endereço)";
  else if (SLUG_DA_ABA[aba] !== r.slug) motivo = "endereço antigo da aba `" + aba + "` (o React Router usa a primeira rota com esse endereço)";
  else if (!abasNoMenu.has(aba)) motivo = "aba `" + aba + "` fora do menu de todos os setores";
  if (motivo) orfas.push({ ...r, aba, motivo });
});
const abasSemRota = [];
Object.keys(SLUG_DA_ABA).forEach((aba) => { if (aba !== "breve" && !ROTA_DO_SLUG.has(SLUG_DA_ABA[aba])) abasSemRota.push({ aba, slug: SLUG_DA_ABA[aba], onde: "slugs.js" }); });
ABAS.forEach((a) => { if (!SLUG_DA_ABA[a[0]]) abasSemRota.push({ aba: a[0], slug: null, onde: "abas.js" }); });
abasNoMenu.forEach((aba) => {
  if (!TITULO_DA_ABA[aba]) avisar("setores.js usa a aba `" + aba + "`, que não existe em abas.js.");
  if (!SLUG_DA_ABA[aba]) avisar("setores.js usa a aba `" + aba + "`, que não tem nome em slugs.js (a tela não tem endereço).");
});

// ───────────────────────── 7. escreve o arquivo ─────────────────────────
const L = [];
const p = (t = "") => L.push(t);
const tabela = (cab, linhas) => { p("| " + cab.join(" | ") + " |"); p("|" + cab.map(() => "---").join("|") + "|"); linhas.forEach((l) => p("| " + l.map(celula).join(" | ") + " |")); p(); };
const arquivoDe = (r) => (r && r.arquivo ? cod(rel(r.arquivo)) : r && r.spec ? cod(r.spec) + " (NÃO ACHEI)" : "—");

let totalLinhasMenu = 0, totalBreve = 0, totalSemRota = 0;
const telasDistintas = new Set(), abasComTela = new Set();
const secoes = [];
linhasPorSetor.forEach(({ setor: st, linhas }) => {
  const out = [];
  linhas.forEach((l) => {
    totalLinhasMenu++;
    if (l.breve) { totalBreve++; out.push([l.nome, "em breve (tela ainda não feita)", "—", "—", "—", l.onde === "fora" ? "fora do menu" : ""]); return; }
    const r = rotaDaAba(l.aba);
    const dono = setorDaAba(l.aba);
    const obs = [];
    if (l.onde === "fora") obs.push("fora do menu: abre só pelo endereço");
    if (dono && dono.id !== st.id) obs.push("tela do setor " + dono.nome);
    if (l.perm) obs.push("exige autorização `" + l.perm + "`");
    if (!r) { totalSemRota++; obs.push("SEM ROTA em rotas.js"); avisar("Menu " + st.nome + " › " + l.nome + ": a aba `" + l.aba + "` não tem rota em rotas.js (clicar não abre tela)."); }
    else { telasDistintas.add((r.arquivo || r.spec) + "#" + r.exportado); abasComTela.add(l.aba); }
    out.push([l.nome, ENDERECO_DA_ABA[l.aba] ? cod("/" + ENDERECO_DA_ABA[l.aba]) : "—", arquivoDe(r), r ? cod(r.exportado === "default" ? "export default" : r.exportado) : "—", cod(l.aba), [outrosNomes(st, l), ...obs].filter(Boolean).join(" · ")]);
  });
  secoes.push({ st, out });
});

p("# Mapa de telas");
p();
p("> GERADO por scripts/mapa-telas.mjs; não editar à mão. Para atualizar: `node scripts/mapa-telas.mjs`.");
p();
p("Use este arquivo para saber se uma tela JÁ EXISTE antes de criar outra. Procure (Grep) pelo nome que a pessoa falou: o nome do menu, o título da aba e os outros nomes estão todos aqui.");
p();
p("Como ler cada linha:");
p();
tabela(["Coluna", "O que é", "De onde vem"], [
  ["Nome no menu", "O caminho que a pessoa clica dentro do setor (`Lista › Tela`)", "`src/apps/montagem/navigation/setores.js`"],
  ["Endereço", "O que aparece na barra do navegador (`/setor/tela`)", "`src/apps/montagem/router/slugs.js` (`ENDERECO_DA_ABA`)"],
  ["Arquivo da tela", "Onde está o código da tela", "`src/router/rotas.js`"],
  ["Componente", "O nome exportado que a rota abre (um arquivo pode ter várias telas)", "`src/router/rotas.js`"],
  ["Aba", "A chave curta da tela no código (`state.aba`)", "`src/apps/montagem/navigation/abas.js`"],
  ["Outros nomes e observações", "Título da aba, nome antigo, autorização exigida, tela emprestada de outro setor", "os três arquivos acima"],
]);
p("O que este mapa NÃO mostra: abas que trocam DENTRO de uma tela (sem endereço próprio), as telas dos apps de celular (`src/apps/montagem/mobile/`) e quem pode ver cada setor (isso fica em `navigation/perfis.js` e nas autorizações).");
p();
p("## Resumo");
p();
tabela(["O que", "Quantos"], [
  ["Setores no menu lateral", SETORES.length],
  ["Linhas de menu (uma por tela em cada setor; a mesma tela pode estar em dois setores)", totalLinhasMenu],
  ["Telas diferentes no menu (abas com rota)", abasComTela.size],
  ["Componentes diferentes abertos pelo menu (arquivo + nome exportado)", telasDistintas.size],
  ["Itens \"em breve\" (no menu, sem tela)", totalBreve],
  ["Itens do menu sem rota", totalSemRota],
  ["Rotas de tela do admin em rotas.js", rotasAdmin.length],
  ["Rotas fora do menu (órfãs)", orfas.length],
  ["Rotas do app Kits novos (" + blocosAParte.map((b) => "/" + b.base).join(", ") + ")", blocosAParte.reduce((s, b) => s + b.filhos.filter((f) => f.tipo === "tela").length, 0)],
  ["Arquivos em pages/ sem rota própria", telasSemRota.length],
  ["… desses, que NENHUM arquivo importa", telasSemRota.filter((t) => !t.quem.length).length],
  ["Páginas do Next fora do roteador (app/**/page.js)", paginasNext.length],
  ["Rotas do servidor (app/**/route.js)", apisNext.length],
  ["Avisos do script", avisos.length],
]);
p("## Índice dos setores");
p();
tabela(["Setor", "Tela que abre ao clicar no setor", "Linhas"], secoes.map(({ st, out }) => {
  const t = typeof primeiraTelaDoSetor === "function" ? primeiraTelaDoSetor(st) : null;
  return [st.nome, t && t.aba && ENDERECO_DA_ABA[t.aba] ? cod("/" + ENDERECO_DA_ABA[t.aba]) : t && t.breve ? "em breve" : "—", out.length];
}));

secoes.forEach(({ st, out }) => {
  p("## " + st.nome);
  p();
  p("Setor `" + st.id + "`" + (st.direto ? " (abre direto numa tela só)." : st.menu ? "." : " (sem menu de palavras: usa as áreas)."));
  p();
  tabela(["Nome no menu", "Endereço", "Arquivo da tela", "Componente", "Aba", "Outros nomes e observações"], out);
});

p("## App Kits novos (endereço à parte)");
p();
p("App separado, com casca própria (`src/apps/kits-novos/App.js`). As mesmas telas aparecem embutidas no admin, no setor Cadastro de revendedoras, pelo arquivo `" + (arquivoKN ? rel(resolver(arquivoKN, ARQ_ROTAS) || arquivoKN) : "?") + "`.");
p();
blocosAParte.forEach((b) => tabela(["Endereço", "Arquivo da tela", "Componente"], b.filhos.filter((f) => f.tipo === "tela").map((f) => [cod("/" + b.base + "/" + f.slug), arquivoDe(f), cod(f.exportado)])));

p("## Telas sem menu (rotas órfãs)");
p();
p("Rotas que existem em `rotas.js` mas não estão em nenhum setor do menu. Abrem só pelo endereço. Antes de criar tela nova parecida, confira se uma destas já faz o serviço.");
p();
if (orfas.length) tabela(["Endereço", "Nome na rota", "Arquivo da tela", "Componente", "Título da aba", "Motivo"], orfas.map((r) => [cod(enderecoDoSlug(r.slug)), cod(r.slug), arquivoDe(r), cod(r.exportado), r.aba ? TITULO_DA_ABA[r.aba] || "" : "", r.motivo]));
else { p("Nenhuma."); p(); }

const desvios = blocos.flatMap((b) => b.filhos.filter((f) => f.tipo === "desvio" && f.slug !== "*").map((f) => ({ ...f, base: b.base })));
const antigos = Object.keys(ABA_DO_SLUG).filter((s) => SLUG_DA_ABA[ABA_DO_SLUG[s]] !== s).sort();
p("## Endereços que só desviam para outra tela");
p();
tabela(["Endereço digitado", "Vai para (nas linhas de rotas.js, como está escrito no código)", "Onde está escrito"], [
  ...desvios.map((d) => [cod("/" + (d.base === "montagem" ? "" : d.base + "/") + d.slug), cod(d.destino), "`src/router/rotas.js` linha " + d.linha]),
  ...antigos.map((s) => [cod("/" + s), cod("/" + ENDERECO_DA_ABA[ABA_DO_SLUG[s]]) + " (aba `" + ABA_DO_SLUG[s] + "`)", "`src/apps/montagem/router/slugs.js` (`ABA_DO_SLUG`)"]),
  ["`/montagem/<nome antigo>`", "o endereço novo da mesma tela", "`src/router/rotas.js` (função `Antigo`)"],
]);

p("## Abas sem rota");
p();
p("Abas que existem em `abas.js` ou em `slugs.js` mas não têm linha em `rotas.js` (não abrem tela).");
p();
if (abasSemRota.length) tabela(["Aba", "Título", "Nome em slugs.js", "Achada em", "No menu?", "Observação"], abasSemRota.map((a) => { const d = a.slug && desvios.find((x) => x.slug === a.slug); return [cod(a.aba), TITULO_DA_ABA[a.aba] || "", a.slug ? cod(a.slug) : "(sem nome)", "`" + a.onde + "`", abasNoMenu.has(a.aba) ? "SIM" : "não", d ? "o endereço desvia para " + cod(d.destino) + " (rotas.js linha " + d.linha + ")" : ""]; }));
else { p("Nenhuma."); p(); }

p("## Arquivos de pages/ sem rota");
p();
p("Arquivos dentro de `pages/` que nenhuma rota abre direto. A maioria é PARTE de outra tela (bloco, janela, aba interna): a coluna \"Quem importa\" diz qual. Os marcados **NINGUÉM IMPORTA** podem ser tela antiga ou duplicada: confirme antes de usar ou de apagar.");
p();
const semDono = telasSemRota.filter((t) => !t.quem.length), comDono = telasSemRota.filter((t) => t.quem.length);
p("### Ninguém importa (" + semDono.length + ")");
p();
if (semDono.length) tabela(["Arquivo"], semDono.map((t) => [cod(rel(t.arquivo))])); else { p("Nenhum."); p(); }
p("### Parte de outra tela (" + comDono.length + ")");
p();
if (comDono.length) tabela(["Arquivo", "Quem importa (até 3)", "Total"], comDono.map((t) => [cod(rel(t.arquivo)), t.quem.slice(0, 3).map((q) => cod(rel(q))).join(", "), t.quem.length]));
else { p("Nenhum."); p(); }

p("## Páginas do Next fora do roteador");
p();
p("Endereços atendidos direto pelo Next (`app/**/page.js`). A linha \"(qualquer endereço)\" é a casca que monta todas as telas acima.");
p();
tabela(["Endereço", "Arquivo"], paginasNext.map((x) => [cod(x.endereco), cod(rel(x.arquivo))]));

p("## Rotas do servidor");
p();
p("Uma linha por `route.js` de `app/`. O código de cada uma costuma chamar `src/server/*`.");
p();
tabela(["Endereço", "Métodos", "Arquivo"], apisNext.map((x) => [cod(x.endereco), x.metodos, cod(rel(x.arquivo))]));

p("## Avisos do script");
p();
p("O que o script não conseguiu interpretar ou achou estranho. Lista vazia = tudo foi lido.");
p();
if (avisos.length) avisos.forEach((a) => p("- " + a)); else p("Nenhum aviso.");
p();

fs.writeFileSync(SAIDA, L.join("\n"), "utf8");
console.log("Gerado: " + rel(SAIDA));
console.log("  setores: " + SETORES.length + " · linhas de menu: " + totalLinhasMenu + " · telas diferentes no menu: " + abasComTela.size + " · em breve: " + totalBreve);
console.log("  rotas do admin: " + rotasAdmin.length + " · órfãs: " + orfas.length + " · abas sem rota: " + abasSemRota.length);
console.log("  arquivos de pages/ sem rota: " + telasSemRota.length + " (ninguém importa: " + semDono.length + ")");
console.log("  páginas do Next: " + paginasNext.length + " · rotas do servidor: " + apisNext.length);
console.log("  avisos: " + avisos.length);
avisos.forEach((a) => console.log("   ! " + a));
