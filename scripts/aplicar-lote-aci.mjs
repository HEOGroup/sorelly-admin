// LEVA para o banco oficial os acertos internos que ficaram sem registro no módulo "aci" (Pagamentos 2.0, Marcus, 06/12/2026).
// São atendimentos internos "acertado" no módulo int, com pagamento lançado no Financeiro (lf_ do pag), cujo registro do acerto não chegou ao aci em 01 e 02/12/2026.
// O lote (arquivo fora do Git) traz só os vínculos PROVADOS; o registro é recriado só com o que o atendimento guarda (src/server/lote-aci.js). Nada é apagado nem recalculado.
//   aplicar  = o atendimento não tem acerto no aci e o oficial está igual ao que o lote conferiu: recebe o registro
//   pular    = o registro já está gravado, ou o atendimento já tem acerto no mesmo dia (rodar duas vezes dá o mesmo resultado)
//   conflito = o oficial mudou depois da preparação do lote (atendimento, lançamento ou registro): NÃO é tocado; fica na lista para decisão
// Travas: ensaio (padrão) só LÊ e grava o plano num arquivo; --aplicar exige SIMULACAO_ACERTOS=0, faz cópia das chaves antes e confere de novo DENTRO da gravação
// (a mesma trava dos acertos repetidos do servidor, src/server/trava-acertos.js: o atendimento que ganhou acerto nesse meio tempo não recebe outro).
// Uso ensaio: node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-lote-aci.mjs [arquivo-do-lote]
// Uso real  : SIMULACAO_ACERTOS=0 node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-lote-aci.mjs [arquivo-do-lote] --aplicar
import fs from "node:fs";
const REAL = process.argv.includes("--aplicar");
if (!REAL) process.env.SIMULACAO_ACERTOS = "1";
if (REAL && String(process.env.SIMULACAO_ACERTOS || "").trim() === "1") { console.error("RECUSADO: com --aplicar use SIMULACAO_ACERTOS=0 neste processo."); process.exit(2); }
const PASTA = "C:/Sorelly/lote-comprovantes/";
const arq = process.argv.slice(2).find((a) => !a.startsWith("--")) || PASTA + "aci-lote-3110.json";
const lote = JSON.parse(fs.readFileSync(arq, "utf8")), itens = lote.itens || [];
const { consulta, pool } = await import("../src/server/db.js");
const { planoLoteAci } = await import("../src/server/lote-aci.js");
// lê do oficial só o que o lote precisa: as chaves dos itens e os acertos que já existem para os mesmos atendimentos
const ids = itens.map((x) => String(x.internoId)), chavesAci = itens.map((x) => x.chave);
const lerOficial = async () => {
  const a = await consulta("select e.key as chave, e.value as valor, m.versao from sorelly.estado_modulo m cross join lateral jsonb_each(m.conteudo) e where m.modulo = 'aci' and (e.key = any($1::text[]) or (e.key like 'a\\_%' and jsonb_typeof(e.value) = 'object' and e.value->>'internoId' = any($2::text[])))", [chavesAci, ids]);
  const v = await consulta("select versao from sorelly.estado_modulo where modulo = 'aci'");
  const parte = async (modulo, chaves) => (await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($2::text[])) as parte from sorelly.estado_modulo where modulo = $1", [modulo, chaves])).rows[0].parte || {};
  const aci = {}; a.rows.forEach((x) => { aci[x.chave] = x.valor; });
  return { aci, versao: v.rows[0] ? v.rows[0].versao : 0, int: await parte("int", ids.map((i) => "i_" + i)), pag: await parte("pag", itens.map((x) => x.chaveLf)) };
};
const of = await lerOficial();
const plano = planoLoteAci(of.aci, of.int, of.pag, lote), W = {};
plano.aplicar.forEach((x) => { W[x.chave] = x.valor; });
const carimbo = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
const BR = (v) => "R$ " + (Math.round((Number(v) || 0) * 100) / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
console.log((REAL ? "APLICAÇÃO REAL" : "ENSAIO (só leitura)") + " · lote " + lote.id + " · aci oficial v" + of.versao + " · " + itens.length + " item(ns)");
console.log("aplicar " + plano.aplicar.length + " · pular " + plano.pular.length + " · conflito " + plano.conflito.length);
plano.aplicar.forEach((x) => console.log("aplicar: " + x.chave + " · " + x.nome + " · " + x.valor.data + " · venda " + BR(x.valor.vendaLiquida) + " · acerto " + BR(x.valor.valorAcerto)));
plano.pular.forEach((x) => console.log("PULADO: " + x.chave + " · " + x.nome + " · " + x.motivo));
plano.conflito.forEach((x) => console.log("CONFLITO (não será tocado): " + x.chave + " · " + x.nome + " · " + x.motivos.join("; ")));
const soma = (c) => plano.aplicar.reduce((t, x) => t + Math.round((Number(x.valor[c]) || 0) * 100), 0) / 100;
if (plano.aplicar.length) console.log("total a aplicar: venda " + BR(soma("vendaLiquida")) + " · acerto " + BR(soma("valorAcerto")));
const arqPlano = PASTA + "plano-aci-oficial-" + carimbo + (REAL ? "" : "-ensaio") + ".json";
// o plano guardado não repete o registro inteiro: só chave, nome e os valores que identificam o acerto
const resumo = { aplicar: plano.aplicar.map((x) => ({ chave: x.chave, nome: x.nome, data: x.valor.data, venda: x.valor.vendaLiquida, acerto: x.valor.valorAcerto })), pular: plano.pular, conflito: plano.conflito };
fs.writeFileSync(arqPlano, JSON.stringify({ lote: lote.id, arquivo: arq, versaoOficial: of.versao, plano: resumo }, null, 1)); console.log("plano: " + arqPlano);
if (REAL && Object.keys(W).length) {
  const copia = PASTA + "copia-aci-antes-lote-" + carimbo + ".json", antes = {}; Object.keys(W).forEach((k) => { antes[k] = k in of.aci ? of.aci[k] : null; });
  fs.writeFileSync(copia, JSON.stringify({ versao: of.versao, chaves: antes })); console.log("cópia das chaves antes: " + copia);
  const { gravarModulo } = await import("../src/server/estado-modulo.js");
  const { protegerAcertosRepetidos } = await import("../src/server/trava-acertos.js");
  let tirados = [];
  // dentro da transação, com o módulo travado: o atendimento que ganhou acerto depois da leitura sai do lote (não vira repetido)
  const v = await gravarModulo("aci", W, "chaves", "Lote Pagamentos 2.0 (06/12/2026): acertos internos sem registro, autorizado pela direção", null, null, async (consultaTravada) => { tirados = await protegerAcertosRepetidos(W, "chaves", consultaTravada); });
  tirados.forEach((x) => console.log("PULADO na gravação (o atendimento já ganhou acerto): " + x.chave + " · já existe " + x.ja));
  const depois = await lerOficial(), gravadas = chavesAci.filter((k) => depois.aci[k] && k in antes && !tirados.some((x) => x.chave === k));
  console.log("GRAVADO · aci v" + of.versao + " → v" + v + " · " + gravadas.length + " de " + Object.keys(antes).length + " chave(s) conferida(s) no oficial depois da gravação");
} else if (!REAL) console.log("ENSAIO: nada foi gravado.");
else console.log("Nada a gravar.");
await pool().end();
