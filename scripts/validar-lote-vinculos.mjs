// Valida o lote de vínculos (scripts/lote-vinculos-numerarios.mjs) com DADOS REAIS, só em MEMÓRIA: lê o banco (select), aplica o lote numa cópia e compara.
// Não grava no banco, não chama DevMaster, não imprime chave Pix (só contagens e nomes).
// Pergunta: depois do lote, o Direcionar/mensagens enxergam a MESMA chave de antes para cada destino? O que muda é só o texto da folha (numerário) dos 10 destinos do lote.
// Uso: node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/validar-lote-vinculos.mjs
import fs from "node:fs";
import { consulta, pool } from "../src/server/db.js";
import { chavesDoDestino } from "../src/apps/montagem/lib/chave-do-destino.js";

const lote = JSON.parse(fs.readFileSync("C:/Sorelly/lote-vinculos/lote-vinculos-numerarios.json", "utf8"));
const ler = async (m) => (await consulta("select conteudo from sorelly.estado_modulo where modulo = $1", [m])).rows[0].conteudo;
const [cp, sc, ff, pf, px] = await Promise.all(["cp", "sc", "ff", "pf", "px"].map(ler));
const antes = { cp, saldosContas: sc.saldosContas, ff, pf, px };
const depois = JSON.parse(JSON.stringify(antes));
let aplicadas = 0, recusadas = [];
lote.ops.forEach((o) => {
  if (o.modulo === "cp" && o.op === "destino_set") { const d = depois.cp.destinos.find((x) => x.id === o.id); if (!d) return recusadas.push(o.nome + ": destino não existe"); if (Object.keys(o.antes).some((k) => (d[k] || "") !== o.antes[k])) return recusadas.push(o.nome + ": o valor de antes mudou"); Object.assign(d, o.depois); aplicadas++; }
  else if (o.modulo === "cp" && o.op === "destino_add") { if (depois.cp.destinos.some((x) => x.nome === o.depois.nome)) return recusadas.push(o.nome + ": já existe"); depois.cp.destinos.push(Object.assign({ id: "teste-madeira", cnpjId: "", banco: "", chavePix: "", obs: "", ativo: true }, o.depois)); aplicadas++; }
  else if (o.modulo === "ff" && o.op === "contaBanc_set") { const c = (depois.ff.contasBanc || []).find((x) => x.id === o.id); if (!c) return recusadas.push(o.nome + ": conta não existe"); if ((c.numerario || "") !== o.antes.numerario) return recusadas.push(o.nome + ": o valor de antes mudou"); c.numerario = o.depois.numerario; aplicadas++; }
  else if (o.modulo === "sc" && o.op === "conta_set") { const c = depois.saldosContas.contas.find((x) => x.id === o.id); if (!c) return recusadas.push(o.nome + ": conta não existe"); if ((c.numerario || "") !== o.antes.numerario) return recusadas.push(o.nome + ": o valor de antes mudou"); Object.assign(c, o.depois); aplicadas++; }
});
const assina = (s, d) => JSON.stringify(chavesDoDestino(s, d).map((k) => [k.chave, k.banco, k.fav, k.tipo]));   // folha fica de fora de propósito: ela muda com o numerário
let iguais = 0, difs = [], folhaMudou = [], menosAmbiguos = [];
depois.cp.destinos.forEach((d) => {
  const a = antes.cp.destinos.find((x) => x.id === d.id);
  if (!a) { const novo = chavesDoDestino(depois, d); folhaMudou.push(d.nome + " (destino novo): " + novo.length + " chave(s) achada(s), numerário " + (d.numerario || "-")); return; }
  const k1 = (s, x) => { const k = chavesDoDestino(s, x)[0]; return k ? JSON.stringify([k.chave, k.banco, k.fav, k.tipo]) : ""; };
  if (assina(antes, a) === assina(depois, d)) iguais++; else if (k1(antes, a) === k1(depois, d)) { iguais++; menosAmbiguos.push(d.nome); } else difs.push(d.nome);   // a primeira chave é a que o Direcionar usa
  if (JSON.stringify(chavesDoDestino(antes, a).map((k) => k.folha)) !== JSON.stringify(chavesDoDestino(depois, d).map((k) => k.folha))) folhaMudou.push(d.nome);
});
console.log("Operações aplicadas na cópia: " + aplicadas + " de " + lote.ops.length + ". Recusadas: " + recusadas.length + (recusadas.length ? " → " + recusadas.join("; ") : ""));
console.log("Destinos que antes achavam VÁRIAS chaves pelo nome e agora acham 1 pela referência (a primeira chave é a mesma): " + menosAmbiguos.length + (menosAmbiguos.length ? " → " + menosAmbiguos.join(", ") : ""));
const primeira = (s, d) => { const k = chavesDoDestino(s, d)[0]; return k ? JSON.stringify([k.chave, k.banco, k.tipo]) : ""; };
difs.forEach((n) => { const a = antes.cp.destinos.find((x) => x.nome === n), d = depois.cp.destinos.find((x) => x.nome === n);
  console.log("  Diferença em " + n + ": antes " + chavesDoDestino(antes, a).length + " chave(s) pelo nome, depois " + chavesDoDestino(depois, d).length + " pela referência; a PRIMEIRA chave (a que o Direcionar usa) é " + (primeira(antes, a) === primeira(depois, d) ? "a MESMA" : "DIFERENTE")); });
console.log("Destinos com a MESMA chave/banco/favorecido/tipo antes e depois: " + iguais + " de " + antes.cp.destinos.length + ". Diferentes: " + difs.length + (difs.length ? " → " + difs.join(", ") : ""));
console.log("Destinos em que o texto da folha (numerário) muda: " + folhaMudou.length + " → " + folhaMudou.join("; "));
const contasMudaram = depois.saldosContas.contas.filter((c, i) => (antes.saldosContas.contas[i].numerario || "") !== (c.numerario || "")).map((c) => c.nome);
console.log("Contas bancárias com numerário novo: " + contasMudaram.length + " → " + contasMudaram.join(", "));
const semRegra = lote.ops.filter((o) => o.op === "destino_set" && o.depois.chaveRef).length;
console.log("Referências estáveis aplicadas: " + semRegra + " (todas mantêm a chave de antes: ver 'Diferentes' acima).");
await pool().end();
process.exit(difs.length || recusadas.length ? 1 : 0);
