// Sorelly Admin · scripts/conferir-performance.mjs (30/11/2026)
// TRAVA DE PERFORMANCE: confere as regras de docs/PERFORMANCE.md nas LINHAS NOVAS (o que mudou em relação à master), como a trava do padrão visual.
//   npm run performance                 → compara com a master (merge-base com origin/master), inclui o que ainda não foi commitado
//   npm run performance -- --base <ref> → compara com outro ponto (o CI passa o commit base do PR ou do push)
//   npm run performance -- --relatorio  → NÃO reprova: conta as ocorrências no código inteiro (para ver a dívida antiga)
// Exceção: comentário `performance-ok: <motivo>` NA MESMA LINHA (ex.: relógio de tela que só mostra a hora). Sem motivo não vale.
// Sai com 1 quando acha erro (o CI fica vermelho).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

var args = process.argv.slice(2), relatorio = args.indexOf("--relatorio") >= 0;
var iBase = args.indexOf("--base"), base = iBase >= 0 ? args[iBase + 1] : "";
var git = function(a){ return execFileSync("git", a, {encoding:"utf8", maxBuffer:64*1024*1024}); };
var ehJs = function(f){ return /\.(js|mjs|jsx)$/.test(f) && !/(^|\/)(generated|node_modules)\//.test(f); };
var ehCliente = function(f){ return /^src\/(apps|shared|lib|router)\//.test(f) || f === "src/cliente.js"; };
var ehServidor = function(f){ return /^src\/server\//.test(f) || /^app\/api\//.test(f); };
var DOC = "docs/PERFORMANCE.md";

// [id, onde vale, teste da linha, mensagem]
var REGRAS = [
  ["P1", ehCliente, /\bsetInterval\s*\(/, "relógio no navegador. Busque ao abrir a tela e ao voltar para a aba (useAoAbrirEVoltar em lib/aba-visivel.js). Recarregar a página traz tudo."],
  ["P2", function(f){ return ehCliente(f) && !/lib\/(api|sync-modulos|aba-visivel)\.js$/.test(f); }, /\b(localStorage|sessionStorage)\.setItem\s*\(/, "gravando no navegador. Dado da empresa vai para o BANCO; o navegador só guarda preferência de tela (largura do menu, aba aberta)."],
  ["P3", ehCliente, /JSON\.parse\(\s*JSON\.stringify\(/, "cópia profunda do estado. Copie só o pedaço que muda (Object.assign / spread)."],
  ["P4", function(f){ return ehCliente(f) && !/^src\/router\/rotas\.js$/.test(f); }, /^\s*import\s.+from\s+["']@\/apps\/[a-z-]+\/pages\/(?:[a-z0-9-]+\/)*[A-Z][A-Za-z0-9]*["']/, "tela importando outra tela (o pacote dela vem junto). Mova o pedaço comum para components/ ou lib/."],
  ["P5", function(f){ return ehCliente(f) && !/\/mobile\//.test(f); }, /^\s*import\s.+from\s+["']@\/apps\/montagem\/mobile\//, "app de celular (mobile/) importado direto. Use React.lazy(() => import(...)) para baixar só quando abrir."],
  ["P6", ehCliente, /(toDataURL\(|readAsDataURL\()/, "arquivo virando texto base64. Pode, para ENVIAR; nunca guarde o data URL no estado/módulo (o servidor troca por link /api/arquivo). Confirme e marque performance-ok."],
  ["P7", ehServidor, /select\s+\*/i, "select * no servidor. Selecione só as colunas usadas (colunas grandes, como foto e conteúdo, vêm junto)."],
  ["P8", ehServidor, /\b(create\s+index|alter\s+table|create\s+table)\b/i, "DDL no código do servidor (trava a tabela quando roda). Coloque em banco/migracoes/*.sql."],
  ["P9", ehCliente, /e\(\s*["']img["']\s*,\s*\{(?![^}]*loading)/, "imagem sem loading:\"lazy\". Em lista/tabela, use loading:\"lazy\" e decoding:\"async\"."],
];

function descobrirBase(){
  if(base){ try{ execFileSync("git", ["cat-file", "-e", base + "^{commit}"], {stdio:"ignore"}); return base; }catch(x){ console.log("conferir-performance: base " + base.slice(0, 10) + " não existe; comparando com a master."); } }
  try{ return git(["merge-base", "HEAD", "origin/master"]).trim(); }catch(x){}
  try{ return git(["rev-parse", "HEAD~1"]).trim(); }catch(x){}
  return "";
}
var conferir = function(f, linha){
  if(/performance-ok:\s*\S/.test(linha)) return [];
  var codigo = String(linha).replace(/(^|[^:"'])\/\/.*$/, "$1");   // comentário não conta (ex.: "o select * trazia a foto")
  if(/^\s*(\*|\/\*)/.test(codigo)) return [];
  return REGRAS.filter(function(r){ return r[1](f) && r[2].test(codigo); }).map(function(r){ return r[0] + " " + r[3]; });
};

if(relatorio){
  var conta = {};
  git(["ls-files", "src", "app"]).split("\n").filter(ehJs).forEach(function(f){
    var t = ""; try{ t = readFileSync(f, "utf8"); }catch(x){ return; }
    t.split("\n").forEach(function(l){ conferir(f, l).forEach(function(m){ var id = m.split(" ")[0]; conta[id] = (conta[id] || 0) + 1; }); });
  });
  console.log("Dívida antiga (código inteiro, não reprova):");
  REGRAS.forEach(function(r){ console.log("  " + r[0] + ": " + (conta[r[0]] || 0)); });
  process.exit(0);
}

var b = descobrirBase();
if(!b){ console.log("conferir-performance: sem base para comparar; nada conferido."); process.exit(0); }
var mudados = git(["diff", "--name-only", b, "--", "src", "app"]).split("\n").filter(ehJs);
var novos = {}; try{ git(["ls-files", "--others", "--exclude-standard", "src", "app"]).split("\n").filter(ehJs).forEach(function(f){ if(mudados.indexOf(f) < 0) mudados.push(f); novos[f] = true; }); }catch(x){}
var total = 0;
mudados.forEach(function(f){
  var linhas = [];
  try{
    if(novos[f]) readFileSync(f, "utf8").split("\n").forEach(function(l, i){ linhas.push([i + 1, l]); });
    else {
      var n = 0;
      git(["diff", "-U0", b, "--", f]).split("\n").forEach(function(l){
        var h = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l); if(h){ n = Number(h[1]); return; }
        if(l[0]==="+" && l.slice(0, 3)!=="+++"){ linhas.push([n, l.slice(1)]); n++; }
      });
    }
  }catch(x){ return; }
  var erros = [];
  linhas.forEach(function(x){ conferir(f, x[1]).forEach(function(m){ erros.push("  " + f + ":" + x[0] + "  " + m); }); });
  if(erros.length){ total += erros.length; console.log(erros.join("\n")); }
});
if(total){ console.log("\nTRAVA DE PERFORMANCE: " + total + " problema(s) nas linhas novas. Regras e o porquê: " + DOC + ". Exceção só com `performance-ok: <motivo>` na linha."); process.exit(1); }
console.log("conferir-performance: ok (" + mudados.length + " arquivo(s) conferido(s)).");
