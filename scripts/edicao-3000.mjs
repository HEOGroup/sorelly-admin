// Sorelly Admin — scripts/edicao-3000.mjs
// MODO EDIÇÃO DA PORTA 3000 (Marcus, 03/12/2026: "quero ver cada alteração na 3000, sem GitHub e sem outra porta").
// A 3000 serve a pasta oficial (C:\Sorelly\sorelly-oficial). Uma sessão por vez edita direto nela; o Next.js (npm run dev) atualiza a tela na hora.
// Quem tem a vez fica registrado em C:\Sorelly\sorelly-oficial\logs\edicao-3000.json (fora do Git). O hook scripts/hook-padrao.mjs BLOQUEIA a edição na pasta oficial
// de toda sessão que não tem a trava. O atualizador (scripts/atualizar-oficial.mjs) não mexe na pasta enquanto a trava existir. Rode sempre pelo PowerShell da conversa (o Bash dela é isolado e não grava lá).
//   node scripts/edicao-3000.mjs assumir "<tarefa>"     → esta sessão passa a ser a única que edita a pasta oficial (recusa se outra já tem a vez)
//   node scripts/edicao-3000.mjs status                → quem edita, desde quando e quais arquivos estão alterados
//   node scripts/edicao-3000.mjs liberar                → tira a trava (o atualizador volta a trabalhar quando a pasta estiver sem arquivo alterado)
//   node scripts/edicao-3000.mjs liberar --restaurar    → antes, devolve ao estado da master os arquivos alterados que JÁ SÃO IGUAIS aos da origin/master (trabalho publicado);
//                                                          arquivo diferente da master nunca é tocado: fica na lista para decidir (nada é perdido)
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OFICIAL = "C:\\Sorelly\\sorelly-oficial";
const TRAVA = path.join(OFICIAL, "logs", "edicao-3000.json");
const git = (c) => execSync("git " + c, { cwd: OFICIAL, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const GERADOS = ["src/apps/montagem/styles/icones-phosphor.css"];
const ler = () => { try { return JSON.parse(fs.readFileSync(TRAVA, "utf8")); } catch { return null; } };
const alterados = () => execSync("git status --porcelain --untracked-files=no", { cwd: OFICIAL, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).split("\n").filter(Boolean).map((l) => l.slice(3).trim()).filter((f) => !GERADOS.includes(f));

const cmd = process.argv[2] || "status";
const t = ler();
if (cmd === "assumir") {
  const eu = process.env.CLAUDE_CODE_SESSION_ID || "";
  if (!eu) { console.log("Sem CLAUDE_CODE_SESSION_ID: rode pelo PowerShell da conversa."); process.exit(1); }
  if (t && t.sessao !== eu) { console.log("RECUSADO: a 3000 está em modo edição por outra sessão (" + (t.nome || t.sessao) + ", desde " + t.desde + "). Só o Marcus libera."); process.exit(1); }
  fs.mkdirSync(path.dirname(TRAVA), { recursive: true });
  fs.writeFileSync(TRAVA, JSON.stringify({ sessao: eu, nome: process.argv[3] || "", desde: t ? t.desde : new Date().toISOString() }));
  console.log("Modo edição assumido por esta sessão. Edite direto em " + OFICIAL + " (a 3000 atualiza na hora).");
} else if (cmd === "status") {
  console.log(t ? "Modo edição: ATIVO · sessão " + t.sessao + " · desde " + t.desde : "Modo edição: livre (o atualizador sincroniza com a master)");
  const a = alterados(); console.log(a.length ? "Arquivos alterados na pasta oficial:\n  " + a.join("\n  ") : "Pasta oficial sem arquivo alterado.");
} else if (cmd === "liberar") {
  if (process.argv.includes("--restaurar")) {
    git("fetch -q origin master");
    for (const f of alterados()) {
      let igual = false;
      try {
        const naMaster = execSync("git show origin/master:" + f, { cwd: OFICIAL, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
        igual = fs.readFileSync(path.join(OFICIAL, f), "utf8").replace(/\r\n/g, "\n") === naMaster.replace(/\r\n/g, "\n");
      } catch { igual = false; }   // arquivo novo ou que não existe na master: não é igual, não toca
      if (igual) { git("checkout -q -- " + f); console.log("Restaurado (igual à master): " + f); } else console.log("MANTIDO (diferente da master, trabalho não publicado): " + f);
    }
  }
  try { fs.unlinkSync(TRAVA); console.log("Trava removida."); } catch { console.log("Não havia trava."); }
  const a = alterados(); if (a.length) console.log("Ainda há arquivo alterado: o atualizador não vai sincronizar até ele ser publicado e restaurado.\n  " + a.join("\n  "));
} else console.log("Use: status | liberar [--restaurar]");
