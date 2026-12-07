// LEVA para o banco oficial as decisões do módulo "pag" tomadas na 3110 (Pagamentos 2.0, Marcus, 06/12/2026). NUNCA copia a base de simulação inteira:
// vai chave por chave, e só a chave cujo valor oficial ainda é um estado CONHECIDO pelo registro da 3110 (o "antes" ou o "depois" de alguma decisão).
//   igual     = o oficial já está como a 3110: nada a fazer (rodar duas vezes dá o mesmo resultado)
//   aplicar   = o oficial está num estado anterior conhecido: recebe o valor decidido na 3110
//   remover   = lançamento de demonstração que a 3110 tirou (o oficial ainda tem): sai, com cópia antes
//   conflito  = o oficial mudou na produção depois da simulação: NÃO é tocado; fica na lista para decisão
// Travas: ensaio (padrão) só LÊ e grava o plano num arquivo; --aplicar exige SIMULACAO_ACERTOS=0 e faz cópia das chaves antes.
// Uso ensaio: node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-lote-pag.mjs [--desde=2026-12-06T18:05]
// Uso real  : SIMULACAO_ACERTOS=0 node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-lote-pag.mjs [--desde=...] --aplicar
import fs from "node:fs";
const REAL = process.argv.includes("--aplicar");
if (!REAL) process.env.SIMULACAO_ACERTOS = "1";
if (REAL && String(process.env.SIMULACAO_ACERTOS || "").trim() === "1") { console.error("RECUSADO: com --aplicar use SIMULACAO_ACERTOS=0 neste processo."); process.exit(2); }
const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith("--" + n + "=")); return a ? a.slice(n.length + 3) : d; };
const DESDE = arg("desde", "2026-12-06T18:05"), ARQ = arg("arquivo", "C:/Sorelly/lote-comprovantes/decisoes-3110.json"), PASTA = "C:/Sorelly/lote-comprovantes/";
const canon = (v) => (v === null || typeof v !== "object" ? JSON.stringify(v === undefined ? null : v) : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}");
const d = JSON.parse(fs.readFileSync(ARQ, "utf8")), ov = (d.overlay && d.overlay.pag) || {}, reg = (d.registro || []).filter((r) => r.modulo === "pag");
const chaves = [...new Set(reg.filter((r) => r.ts >= DESDE).map((r) => r.chave))].filter((k) => k in ov);
const { consulta, pool } = await import("../src/server/db.js");
const of = (await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($1::text[])) as parte, versao from sorelly.estado_modulo where modulo = 'pag'", [chaves])).rows[0];
const oficial = of.parte || {}, plano = { igual: [], aplicar: [], remover: [], conflito: [] }, W = {};
const nomeDe = (v) => (v && (v.nome || v.revendedora)) || "";
for (const k of chaves) {
  const alvo = ov[k], tem = k in oficial && oficial[k] !== null, cO = canon(tem ? oficial[k] : null), cA = canon(alvo), hist = reg.filter((r) => r.chave === k);
  const conhecidos = new Set(); hist.forEach((r) => { conhecidos.add(canon(r.antes === undefined ? null : r.antes)); conhecidos.add(canon(r.depois === undefined ? null : r.depois)); });
  const item = { chave: k, nome: nomeDe(alvo) || nomeDe(oficial[k]) || nomeDe((hist.find((r) => r.antes) || {}).antes), ultimo: hist.length ? hist[hist.length - 1].por : "" };
  if (cO === cA) plano.igual.push(item);
  else if (!conhecidos.has(cO)) plano.conflito.push(item);
  else if (alvo === null) { plano.remover.push(item); W[k] = null; }
  else { plano.aplicar.push(item); W[k] = alvo; }
}
const carimbo = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
console.log((REAL ? "APLICAÇÃO REAL" : "ENSAIO (só leitura)") + " · pag oficial v" + of.versao + " · decisões desde " + DESDE + " · " + chaves.length + " chave(s)");
console.log("igual " + plano.igual.length + " · aplicar " + plano.aplicar.length + " · remover (demonstração) " + plano.remover.length + " · conflito " + plano.conflito.length);
plano.conflito.forEach((x) => console.log("CONFLITO (não será tocado): " + x.chave + " · " + x.nome));
plano.remover.forEach((x) => console.log("remover: " + x.chave + " · " + x.nome));
const arqPlano = PASTA + "plano-pag-oficial-" + carimbo + (REAL ? "" : "-ensaio") + ".json";
fs.writeFileSync(arqPlano, JSON.stringify({ desde: DESDE, versaoOficial: of.versao, plano }, null, 1)); console.log("plano: " + arqPlano);
if (REAL && Object.keys(W).length) {
  const copia = PASTA + "copia-pag-antes-lote-" + carimbo + ".json"; const antes = {}; Object.keys(W).forEach((k) => { antes[k] = k in oficial ? oficial[k] : null; });
  fs.writeFileSync(copia, JSON.stringify({ versao: of.versao, chaves: antes })); console.log("cópia das chaves antes: " + copia);
  const { gravarModulo } = await import("../src/server/estado-modulo.js");
  const v = await gravarModulo("pag", W, "chaves", "Lote Pagamentos 2.0 (06/12/2026), autorizado pela direção", null, { correcaoServidor: true });
  console.log("GRAVADO · pag v" + of.versao + " → v" + v + " · " + Object.keys(W).length + " chave(s)");
} else if (!REAL) console.log("ENSAIO: nada foi gravado.");
await pool().end();
