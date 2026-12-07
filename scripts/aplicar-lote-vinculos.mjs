// APLICA o lote de vínculos de numerário e referências estáveis (Marcus mandou aplicar em 06/12/2026).
// Lote: C:/Sorelly/lote-vinculos/lote-vinculos-numerarios.json (gerado por scripts/lote-vinculos-numerarios.mjs).
// Regras: (1) sem --aplicar = ENSAIO: força a simulação (db.js desfaz toda gravação) e mostra o que faria;
//         (2) com --aplicar = grava de verdade e EXIGE SIMULACAO_ACERTOS diferente de 1 neste processo (a 3110 não é tocada);
//         (3) guarda a cópia dos três módulos ANTES, fora do Git; (4) usa gravarModulo (trava de versão e histórico do servidor);
//         (5) dentro da transação confere o valor de ANTES de cada operação: se mudou, PULA e avisa (nunca sobrescreve);
//         (6) só completa campo vazio e só mexe nos campos do lote; não apaga nada; não chama DevMaster; não imprime chave Pix.
// Uso ensaio : node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-lote-vinculos.mjs
// Uso real   : SIMULACAO_ACERTOS=0 node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-lote-vinculos.mjs --aplicar
import fs from "node:fs";

const REAL = process.argv.includes("--aplicar");
if (!REAL) process.env.SIMULACAO_ACERTOS = "1";
if (REAL && String(process.env.SIMULACAO_ACERTOS || "").trim() === "1") { console.error("RECUSADO: com --aplicar a simulação precisa estar desligada NESTE processo (SIMULACAO_ACERTOS=0). A 3110 não é alterada."); process.exit(2); }
const { consulta, pool } = await import("../src/server/db.js");
const { gravarModulo } = await import("../src/server/estado-modulo.js");

const LOTE = "C:/Sorelly/lote-vinculos/lote-vinculos-numerarios.json";
const lote = JSON.parse(fs.readFileSync(LOTE, "utf8"));
const por = "lote-vinculos-06-12-2026";
const ler = async (m) => (await consulta("select conteudo, versao from sorelly.estado_modulo where modulo = $1", [m])).rows[0];
const clone = (x) => JSON.parse(JSON.stringify(x));
const relatorio = { aplicadas: [], puladas: [] };
const pula = (o, motivo) => relatorio.puladas.push((o.nome || o.id) + " [" + o.op + "]: " + motivo);

// cópia de segurança (fora do Git, dentro de C:/Sorelly/lote-vinculos)
const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
const [cp0, sc0, ff0] = await Promise.all(["cp", "sc", "ff"].map(ler));
const copia = "C:/Sorelly/lote-vinculos/copia-antes-" + ts + (REAL ? "" : "-ensaio") + ".json";
fs.writeFileSync(copia, JSON.stringify({ versoes: { cp: cp0.versao, sc: sc0.versao, ff: ff0.versao }, destinos: cp0.conteudo.destinos, saldosContas: sc0.conteudo.saldosContas, contasBanc: ff0.conteudo.contasBanc }));
console.log((REAL ? "APLICAÇÃO REAL" : "ENSAIO (nada é gravado)") + ". Cópia antes: " + copia);
console.log("Versões lidas: cp " + cp0.versao + ", sc " + sc0.versao + ", ff " + ff0.versao + " (lote foi gerado com cp " + lote.baseVersoes.cp + ", sc " + lote.baseVersoes.sc + ", ff " + lote.baseVersoes.ff + "; a trava é o valor de ANTES de cada operação).");

const confere = (obj, antes) => Object.keys(antes).every((k) => (obj[k] || "") === antes[k]);
const opsDe = (modulo) => lote.ops.filter((o) => o.modulo === modulo);

// cp: destinos (ordem A, B e D)
await gravarModulo("cp", {}, "patch", por, (guardado, novo) => {
  const destinos = clone(novo.destinos || []);
  opsDe("cp").forEach((o) => {
    if (o.op === "destino_set") {
      const d = destinos.find((x) => x.id === o.id);
      if (!d) return pula(o, "destino não existe mais");
      if (!confere(d, o.antes)) return pula(o, "o valor de antes mudou");
      Object.assign(d, o.depois); relatorio.aplicadas.push(o.nome + " [" + Object.keys(o.depois).join("+") + "]");
    } else if (o.op === "destino_add") {
      if (destinos.some((x) => String(x.nome || "").trim().toLowerCase() === o.depois.nome.toLowerCase())) return pula(o, "já existe destino com esse nome");
      destinos.push({ id: "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nome: o.depois.nome, tipo: o.depois.tipo, cnpjId: "", banco: "", chavePix: "", obs: "", ativo: true, numerario: o.depois.numerario, numerarioNome: o.depois.numerarioNome, fornId: o.depois.fornId, chaveRef: o.depois.chaveRef });
      relatorio.aplicadas.push(o.nome + " [destino novo]");
    }
  });
  return Object.assign({}, novo, { destinos });
});

// sc: contas bancárias da empresa
await gravarModulo("sc", {}, "patch", por, (guardado, novo) => {
  const sc = clone(novo.saldosContas || {});
  opsDe("sc").forEach((o) => {
    const c = (sc.contas || []).find((x) => x.id === o.id);
    if (!c) return pula(o, "conta não existe mais");
    if (!confere(c, o.antes)) return pula(o, "o valor de antes mudou");
    Object.assign(c, o.depois); relatorio.aplicadas.push(o.nome + " [numerário]");
  });
  return Object.assign({}, novo, { saldosContas: sc });
});

// ff: conta pessoal do Marcus no Admin Familiar (PXH)
await gravarModulo("ff", {}, "patch", por, (guardado, novo) => {
  const contasBanc = clone(novo.contasBanc || []);
  opsDe("ff").forEach((o) => {
    const c = contasBanc.find((x) => x.id === o.id);
    if (!c) return pula(o, "conta não existe mais");
    if (!confere(c, o.antes)) return pula(o, "o valor de antes mudou");
    c.numerario = o.depois.numerario; relatorio.aplicadas.push(o.nome + " [numerário]");
  });
  return Object.assign({}, novo, { contasBanc });
});

console.log("\nAplicadas (" + relatorio.aplicadas.length + " de " + lote.ops.length + "):"); relatorio.aplicadas.forEach((x) => console.log("  ok  " + x));
console.log("Puladas (" + relatorio.puladas.length + "):"); relatorio.puladas.forEach((x) => console.log("  --  " + x));

// conferência: relê e compara com o lote
const [cp1, sc1, ff1] = await Promise.all(["cp", "sc", "ff"].map(ler));
let certos = 0, errados = [];
lote.ops.forEach((o) => {
  let alvo;
  if (o.modulo === "cp") alvo = o.op === "destino_add" ? (cp1.conteudo.destinos || []).find((x) => x.nome === o.depois.nome) : (cp1.conteudo.destinos || []).find((x) => x.id === o.id);
  else if (o.modulo === "sc") alvo = ((sc1.conteudo.saldosContas || {}).contas || []).find((x) => x.id === o.id);
  else alvo = (ff1.conteudo.contasBanc || []).find((x) => x.id === o.id);
  const bate = alvo && Object.keys(o.depois).every((k) => (k === "numerarioNome" && o.modulo === "ff") || (alvo[k] === o.depois[k]));
  if (bate) certos++; else errados.push(o.nome + " [" + o.op + "]");
});
console.log("\nConferência no banco agora: " + certos + " de " + lote.ops.length + " operações com o valor do lote." + (REAL ? "" : " (ENSAIO: o banco não mudou, então o esperado é 0.)"));
if (errados.length && REAL) console.log("Fora do lote: " + errados.join("; "));
console.log("Versões agora: cp " + cp1.versao + ", sc " + sc1.versao + ", ff " + ff1.versao);
await pool().end();
