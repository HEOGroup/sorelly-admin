// Lote de leitura de comprovantes (05/12/2026). Processo ISOLADO: só a chave ANTHROPIC_API_KEY (variável do processo) + arquivos locais exportados pela 3110
// em C:\Sorelly\lote-comprovantes. Não abre .env, não tem banco, não grava nada financeiro. Só lê e recomenda.
// Fluxo automático: 1) teste mínimo da API  2) 10 primeiros  3) validação  4) todos  5) relatório. Uso: node scripts/rodar-lote-comprovantes.mjs
import { createJiti } from "jiti";
import path from "node:path";
import fs from "node:fs";
const raiz = process.cwd(), pasta = "C:/Sorelly/lote-comprovantes";
const sai = (m) => { console.error(m); process.exitCode = 1; setTimeout(() => process.exit(1), 300); return new Promise(() => {}); };
if (!(process.env.ANTHROPIC_API_KEY || "").trim()) sai("Falta a variável ANTHROPIC_API_KEY neste processo.");
if (!fs.existsSync(path.join(pasta, "plano.json"))) sai("Falta plano.json: a exportação da 3110 ainda não foi feita.");
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true, fsCache: false, moduleCache: false });
const { lerBytesComIa, testarIa } = await jiti.import("@/../src/server/comprovante-leitura");
const { conferir } = await jiti.import("@/apps/montagem/domain/comprovante-conferir");
// 20/12/2026: cadastro único de beneficiários Pix. Com cp.json na pasta do lote (módulo cp exportado da 3110), vale a mesma regra da tela e do robô; sem ele, só o legado.
const { opcoesConferir } = await jiti.import("@/apps/montagem/domain/beneficiarios-pix");
const opcBenef = opcoesConferir(fs.existsSync(path.join(pasta, "cp.json")) ? JSON.parse(fs.readFileSync(path.join(pasta, "cp.json"), "utf8")) : null);
// 1) teste mínimo
console.log("1) Testando a API (chamada mínima)...");
const t = await testarIa(); fs.writeFileSync(path.join(pasta, "teste-api.json"), JSON.stringify(t, null, 1));
if (!t.ok) { console.log("   FALHOU. status:", t.status, "| tipo:", t.tipo, "| causa:", t.causa); console.log("   mensagem:", t.mensagem); await sai("Parei: acesso à API com problema (detalhe em teste-api.json)."); }
console.log("   OK: chave, modelo", t.modelo, "e conexão funcionam.");
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", pdf: "application/pdf" };
const plano = JSON.parse(fs.readFileSync(path.join(pasta, "plano.json"), "utf8"));
const arqCache = path.join(pasta, "leituras.json");
const cache = fs.existsSync(arqCache) ? JSON.parse(fs.readFileSync(arqCache, "utf8")) : {};
const todos = [...new Set(plano.partes.map((x) => x.arq))].filter((a) => fs.existsSync(path.join(pasta, "entrada", a)));
let erros = [], ent = 0, saiTok = 0;
async function ler(lista) {
  for (let i = 0; i < lista.length; i += 3) {
    await Promise.all(lista.slice(i, i + 3).map((a) => {
      const bytes = fs.readFileSync(path.join(pasta, "entrada", a)), mime = MIME[a.split(".").pop()];
      return lerBytesComIa(bytes, mime).then((r) => { cache[a] = r.obj; if (r.uso) { ent += r.uso.entrada; saiTok += r.uso.saida; } }).catch((e) => erros.push({ a, e: String((e && e.message) || e).slice(0, 200), status: e && e.status || null }));
    }));
    fs.writeFileSync(arqCache, JSON.stringify(cache));
    process.stdout.write("\r   lidos: " + Object.keys(cache).length + " de " + todos.length + "   ");
  }
  process.stdout.write("\n");
}
// 2) primeiros 10 + 3) validação
const primeiros = todos.filter((a) => !cache[a]).slice(0, 10);
if (primeiros.length) { console.log("2) Lendo os 10 primeiros..."); await ler(primeiros); }
const dez = todos.slice(0, 10).filter((a) => cache[a]);
const bons = dez.filter((a) => cache[a].legivel !== false && typeof cache[a].valor === "number" && cache[a].situacao);
console.log("3) Validação: " + bons.length + " de " + dez.length + " leituras completas (legível, com valor e situação); erros: " + erros.length);
if (dez.length < 8 || bons.length < 8) { fs.writeFileSync(path.join(pasta, "erros.json"), JSON.stringify(erros, null, 1)); erros.slice(0, 5).forEach((x) => console.log("   ERRO", x.status, x.e)); await sai("Parei: os 10 primeiros não passaram na validação. Nada foi processado além deles."); }
// 4) todos
const resto = todos.filter((a) => !cache[a]);
console.log("4) Lendo os outros " + resto.length + " comprovantes...");
await ler(resto);
fs.writeFileSync(path.join(pasta, "erros.json"), JSON.stringify(erros, null, 1));
console.log("   tokens (entrada/saída) nesta execução:", ent, saiTok, "| erros:", erros.length);
// 5) relatório
const vistos = {}; Object.keys(cache).forEach((a) => { const x = cache[a] && cache[a].txid; if (x) { const k = String(x).replace(/\s/g, ""); (vistos[k] = vistos[k] || []).push(a); } });
const res = [];
plano.partes.forEach((p) => { const L = cache[p.arq]; if (!L) return;
  const an = conferir({ id: p.lf + "|" + p.parte, arq: p.arq, valorCent: Math.round(p.valor * 100), forma: p.forma, descricao: p.desc, parcelas: p.parcelas }, L, plano.grupos[p.arq] || [], vistos, opcBenef);
  res.push({ lf: p.lf, rev: p.rev, parte: p.parte, valor: p.valor, forma: p.forma, desc: p.desc, arq: p.arq, estado: an.estado, contaSug: an.contaSug || null, lido: { valor: L.valor, modalidade: L.modalidade, parcelas: L.parcelas, benef: L.beneficiario, adq: L.adquirente, situacao: L.situacao }, achados: an.achados.map((x) => x.t) }); });
fs.writeFileSync(path.join(pasta, "resultado.json"), JSON.stringify(res, null, 1));
const cont = {}, soma = {}; res.forEach((x) => { cont[x.estado] = (cont[x.estado] || 0) + 1; soma[x.estado] = (soma[x.estado] || 0) + Math.round(x.valor * 100); });
const porAcerto = {}; res.forEach((x) => { (porAcerto[x.lf] = porAcerto[x.lf] || []).push(x); });
const naoLidos = new Set(plano.partes.filter((p) => !cache[p.arq]).map((p) => p.lf));
const aptos = Object.keys(porAcerto).filter((k) => !naoLidos.has(k) && porAcerto[k].every((x) => x.estado === "compativel"));
const real = (c) => "R$ " + (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
const linhas = ["RELATÓRIO DA LEITURA (só recomenda; nada foi confirmado)", "Pagamentos lidos: " + res.length + " | acertos: " + Object.keys(porAcerto).length, ""];
Object.keys(cont).forEach((k) => linhas.push(k + ": " + cont[k] + " pagamentos, " + real(soma[k])));
linhas.push("", "ACERTOS APTOS (todas as partes compatíveis): " + aptos.length + " | valor: " + real(aptos.reduce((s, k) => s + porAcerto[k].reduce((a, x) => a + Math.round(x.valor * 100), 0), 0)));
fs.writeFileSync(path.join(pasta, "relatorio.txt"), linhas.join("\n"));
fs.writeFileSync(path.join(pasta, "aptos.json"), JSON.stringify(aptos));
console.log("5) Relatório:"); linhas.forEach((l) => console.log("   " + l));
console.log("\nPRONTO. Pode fechar esta janela. Arquivos em " + pasta);
process.exitCode = 0; setTimeout(() => process.exit(0), 300);
