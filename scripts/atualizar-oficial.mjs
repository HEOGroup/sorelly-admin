// Sorelly Admin — scripts/atualizar-oficial.mjs
// PASTA OFICIAL (Marcus, 01/12/2026: "quero um único servidor oficial"): a porta 3000 roda SÓ em C:\Sorelly\sorelly-oficial, uma cópia limpa da master.
// Este script traz a master publicada para a pasta oficial. O servidor da 3000 (npm run dev) vê os arquivos novos e a tela atualiza sozinha.
//   node scripts/atualizar-oficial.mjs            → atualiza uma vez (o iniciar-servidor-unico.cmd chama antes de ligar o servidor)
//   node scripts/atualizar-oficial.mjs --vigiar   → confere a cada 2 minutos (o .cmd deixa rodando junto com o servidor)
// Regras: só roda na pasta oficial; não mexe se alguém editou arquivo do Git lá nem se existe a trava do modo edição (logs/edicao-3000.json); nunca apaga dado *.local.*.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OFICIAL = "c:\\sorelly\\sorelly-oficial";
const GERADOS = ["src/apps/montagem/styles/icones-phosphor.css"];   // arquivos do Git que o "npm run dev" refaz sozinho: não contam como edição
const LOG = path.join(RAIZ, "logs", "atualizacao.log");

const git = (c) => execSync("git " + c, { cwd: RAIZ, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const agora = () => new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
const anota = (t) => { const l = "[" + agora() + "] " + t; console.log(l); try { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.appendFileSync(LOG, l + "\n"); } catch { /* sem log, segue */ } };

const TRAVA = path.join(RAIZ, "logs", "edicao-3000.json");   // MODO EDIÇÃO (03/12/2026): uma sessão edita direto na pasta oficial; ver scripts/edicao-3000.mjs
let avisouTrava = false;

function atualizar() {
  try {
    if (fs.existsSync(TRAVA)) { if (!avisouTrava) { avisouTrava = true; anota("MODO EDIÇÃO ativo (logs/edicao-3000.json): não atualizei e não mexi em nada. Liberar: node scripts/edicao-3000.mjs liberar"); } return false; }
    avisouTrava = false;
    git("fetch -q origin master");
    const atual = git("rev-parse HEAD"), alvo = git("rev-parse origin/master");
    if (atual === alvo) return false;
    GERADOS.forEach((f) => { try { git("checkout -q -- " + f); } catch { /* arquivo ainda não existe */ } });
    const mexidos = git("status --porcelain --untracked-files=no");
    if (mexidos) { anota("NÃO atualizei: a pasta oficial tem arquivo editado (" + mexidos.split("\n").length + "). A pasta oficial não é lugar de trabalho."); return false; }
    const deps = git("diff --name-only " + atual + " " + alvo + " -- package.json package-lock.json");
    git("checkout -q --detach " + alvo);
    try { execSync("node scripts/gerar-locais.mjs", { cwd: RAIZ, stdio: "ignore" }); execSync("node scripts/gerar-icones.mjs", { cwd: RAIZ, stdio: "ignore" }); } catch { /* o npm run dev refaz */ }
    anota("Atualizado para " + git("log -1 --format=%h_%s").slice(0, 140) + (deps ? " · ATENÇÃO: dependências mudaram, rode npm install" : ""));
    return true;
  } catch (er) { anota("Falha ao atualizar: " + String(er.message || er).split("\n")[0]); return false; }
}

if (RAIZ.toLowerCase() !== OFICIAL) { console.log("Esta pasta não é a oficial (" + RAIZ + "). Nada foi feito."); process.exit(0); }
atualizar();
if (process.argv.includes("--vigiar")) setInterval(atualizar, 2 * 60 * 1000);
