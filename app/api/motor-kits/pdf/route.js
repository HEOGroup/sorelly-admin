export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// PDF DAS FICHAS DE MONTAGEM (19/12/2026, Marcus). Só Diretoria. Recebe o HTML das fichas (montado pela tela com domain/ficha-kit.js) e imprime em PDF com o navegador do computador onde o servidor roda (Edge ou Chrome, sem janela).
// Não lê nem grava nada no sistema. Sem navegador no servidor (por exemplo, no servidor publicado), devolve 501 e a tela abre a prévia para imprimir ou salvar em PDF.
//   POST /api/motor-kits/pdf {html, formato:"P"|"L"} -> application/pdf
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { erro, rota } from "@/server/http";

const CAMINHOS = [process.env.PDF_NAVEGADOR, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].filter(Boolean);
const navegador = () => CAMINHOS.find((c) => { try { return fs.existsSync(c); } catch (x) { return false; } });
const imprimir = (exe, arq, pdf, perfil) => new Promise((ok, falha) => execFile(exe, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--no-first-run", "--user-data-dir=" + perfil, "--virtual-time-budget=6000", "--print-to-pdf=" + pdf, "file:///" + arq.replace(/\\/g, "/")], { timeout: 90000, windowsHide: true }, (e) => (e ? falha(e) : ok())));

export const POST = rota(async (req) => {
  const b = await req.json().catch(() => null);
  if (!b || typeof b.html !== "string" || b.html.length < 200 || b.html.length > 40 * 1024 * 1024) return erro("Não recebi as fichas.", 400);
  const exe = navegador(); if (!exe) return erro("Este servidor não tem navegador para gerar o PDF. Abra a prévia e use Imprimir, Salvar como PDF.", 501);
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "fichas-")), arq = path.join(pasta, "fichas.html"), pdf = path.join(pasta, "fichas.pdf");
  try {
    fs.writeFileSync(arq, b.html, "utf8");
    for (let t = 1; t <= 3; t++) { try { await imprimir(exe, arq, pdf, path.join(pasta, "perfil")); if (fs.existsSync(pdf) && fs.statSync(pdf).size > 1000) break; } catch (x) { if (t === 3) throw x; } }
    if (!fs.existsSync(pdf)) return erro("O navegador não gerou o PDF. Tente de novo.", 502);
    return new Response(fs.readFileSync(pdf), { headers: { "content-type": "application/pdf", "content-disposition": 'attachment; filename="fichas-montagem.pdf"', "cache-control": "no-store" } });
  } catch (x) { return erro("Não consegui gerar o PDF: " + String(x && x.message || x).slice(0, 120), 502); }
  finally { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (x) { /* limpeza do que é temporário */ } }
}, { diretoria: true });
