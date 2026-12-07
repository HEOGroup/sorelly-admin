// APLICA o lote de Negociações da rodada Pagamentos 2.0 (Marcus, 06/12/2026) no módulo "pf" do banco oficial.
// O lote é o MESMO arquivo que a 3110 mostra por cima da leitura (src/server/lote-pf.js › aplicarLotePf, função pura e idempotente):
// duplicidade comprovada (fica na lista, em vermelho, fora do total), abatimento novo, correção de valor e passada de maquininha, tudo sinalizado para a revisão do Lucas.
// Nada é apagado e nenhum id muda. Rodar duas vezes dá o mesmo resultado. Travas: ensaio sem --aplicar; --aplicar exige SIMULACAO_ACERTOS=0; cópia antes.
// Uso ensaio: node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-lote-pf.mjs [arquivo-do-lote]
// Uso real  : SIMULACAO_ACERTOS=0 node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-lote-pf.mjs [arquivo-do-lote] --aplicar
import fs from "node:fs";
const REAL = process.argv.includes("--aplicar");
if (!REAL) process.env.SIMULACAO_ACERTOS = "1";
if (REAL && String(process.env.SIMULACAO_ACERTOS || "").trim() === "1") { console.error("RECUSADO: com --aplicar use SIMULACAO_ACERTOS=0 neste processo."); process.exit(2); }
const arq = process.argv.slice(2).find((a) => !a.startsWith("--")) || "C:/Sorelly/lote-comprovantes/pf-lote-3110.json";
const lote = JSON.parse(fs.readFileSync(arq, "utf8"));
const { consulta, pool } = await import("../src/server/db.js");
const { gravarModulo } = await import("../src/server/estado-modulo.js");
const { aplicarLotePf } = await import("../src/server/lote-pf.js");
const ler = async () => (await consulta("select conteudo, versao from sorelly.estado_modulo where modulo = 'pf'")).rows[0];
const soma = (pf) => Math.round((pf.lancamentos || []).filter((l) => !l.retirado).reduce((t, l) => t + (Number(l.valor) || 0), 0) * 100) / 100;
const r0 = await ler();
const copia = "C:/Sorelly/lote-comprovantes/copia-pf-antes-lote-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + (REAL ? "" : "-ensaio") + ".json";
fs.writeFileSync(copia, JSON.stringify({ versao: r0.versao, lancamentos: r0.conteudo.lancamentos, mqPassadas: r0.conteudo.mqPassadas, seq: r0.conteudo.seq }));
console.log((REAL ? "APLICAÇÃO REAL" : "ENSAIO") + " · lote " + lote.id + " · cópia: " + copia + " · pf v" + r0.versao);
let rel = null;
await gravarModulo("pf", {}, "patch", "lote-negociacoes-" + lote.id, (guardado, novo) => { const r = aplicarLotePf(novo, lote); rel = r.rel; return r.pf; });
const r1 = await ler();
(rel ? rel.aplicados : []).forEach((x) => console.log("aplicado: " + x));
(rel ? rel.pulados : []).forEach((x) => console.log("PULADO: " + x));
console.log("lançamentos " + r0.conteudo.lancamentos.length + " → " + r1.conteudo.lancamentos.length + " · passadas " + (r0.conteudo.mqPassadas || []).length + " → " + (r1.conteudo.mqPassadas || []).length + " · total que abate R$ " + soma(r0.conteudo).toFixed(2) + " → R$ " + soma(REAL ? r1.conteudo : aplicarLotePf(r0.conteudo, lote).pf).toFixed(2) + (REAL ? "" : " (ENSAIO: o banco não muda)") + " · pf v" + r0.versao + " → v" + r1.versao);
await pool().end();
