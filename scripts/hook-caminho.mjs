// TRAVA do caminho pelo menu (Marcus, 25/11/2026: "não consegue travar isso?").
// Roda quando o Claude termina de responder (hook Stop). Se a ÚLTIMA linha da resposta não for um caminho
// "Setor › Grupo › Tela" com a tela existindo em navigation/setores.js, a resposta é devolvida para corrigir.
import { readFileSync } from "node:fs";
import { join } from "node:path";

let entrada = {};
try { entrada = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { process.exit(0); }
if (entrada.stop_hook_active) process.exit(0);   // já devolveu uma vez: não entra em laço

let texto = "";
let linhas = [];
try {
  linhas = readFileSync(entrada.transcript_path, "utf8").split("\n").filter(Boolean);
  for (let i = linhas.length - 1; i >= 0 && !texto; i--) {
    let o; try { o = JSON.parse(linhas[i]); } catch { continue; }
    if (o.type !== "assistant") continue;
    const c = o.message && o.message.content;
    const partes = Array.isArray(c) ? c.filter((x) => x.type === "text").map((x) => x.text) : (typeof c === "string" ? [c] : []);
    texto = partes.join("\n").trim();
  }
} catch { process.exit(0); }
if (!texto) process.exit(0);

// 28/11/2026 (Marcus): só exige o caminho quando ESTA resposta alterou uma tela.
// Tela = arquivo editado/gravado em pages, components, mobile ou ui, dentro de src/. Configuração, docs e domínio não contam.
const ehTela = (p) => /[\\/]src[\\/].*[\\/](pages|components|mobile|ui)[\\/]/.test(String(p || "")) && /\.(js|jsx|css)$/.test(String(p || ""));
let telaMexida = false;
for (let i = linhas.length - 1; i >= 0; i--) {
  let o; try { o = JSON.parse(linhas[i]); } catch { continue; }
  const c = o.message && o.message.content;
  if (o.type === "user") {
    const soResultado = Array.isArray(c) && c.length > 0 && c.every((x) => x.type === "tool_result");
    if (!soResultado) break;                       // começo da resposta atual (mensagem do Marcus)
    continue;
  }
  if (o.type === "assistant" && Array.isArray(c)) {
    for (const x of c) if (x.type === "tool_use" && /^(Edit|Write|NotebookEdit|MultiEdit)$/.test(x.name) && ehTela(x.input && (x.input.file_path || x.input.notebook_path))) telaMexida = true;
  }
}
if (!telaMexida) process.exit(0);

const ultima = texto.split("\n").map((l) => l.trim()).filter(Boolean).pop() || "";
const segs = ultima.split("›").map((s) => s.trim().replace(/[.`*]/g, "").trim());
let setores = "";
try { setores = readFileSync(join(process.env.CLAUDE_PROJECT_DIR || process.cwd(), "src/apps/montagem/navigation/setores.js"), "utf8"); } catch { process.exit(0); }
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const setoresN = norm(setores);
const ok = segs.length >= 2 && segs.every(Boolean) && setoresN.includes(norm(segs[segs.length - 1]));
if (ok) process.exit(0);

process.stdout.write(JSON.stringify({
  decision: "block",
  reason: "TRAVA DO CAMINHO (Marcus, 25/11/2026): a última linha da resposta precisa ser o caminho completo pelo menu, em texto normal, no formato Setor › Grupo › Tela (› Aba), com a tela conferida em src/apps/montagem/navigation/setores.js. Nunca só o setor. Acrescente essa linha agora, depois do texto, e não repita o resto da resposta."
}));
