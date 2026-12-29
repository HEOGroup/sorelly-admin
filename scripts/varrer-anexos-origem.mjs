// VARREDURA DOS ANEXOS QUE FICARAM NA ORIGEM (29/12/2026). O servidor só confere a origem quando a representante envia de novo (src/server/rep-pag.js, levarAnexosDaOrigem).
// Este script confere TODOS os acertos gravados que têm anexo: o arquivo que não chegou ao lançamento e o pagamento excluído e lançado de novo (linha que falta).
// ENSAIO por padrão: só lê o banco, calcula em memória com a mesma peça do servidor (domain/anexo-rep-lancamento.js) e mostra o código do kit e do pagamento (nenhum nome, valor ou arquivo).
// Grava só com --gravar (usa a função oficial levarAnexosDaOrigem, com a trava de cópia velha). Nunca rodar com SIMULACAO_ACERTOS ligada.
// Uso: node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/varrer-anexos-origem.mjs [--gravar] [--kit=<id>]
delete process.env.SIMULACAO_ACERTOS;
const gravarDeVerdade = process.argv.includes("--gravar");
const soKit = (process.argv.find((a) => a.startsWith("--kit=")) || "").slice(6);
const { consulta } = await import("../src/server/db.js");
const { levarAnexosAoLancamento, pagamentosDaOrigem, relancarLinhasDaOrigem } = await import("../src/apps/montagem/domain/anexo-rep-lancamento.js");
const obj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

const ra = await consulta("select jsonb_build_object('kitId', valor->'kitId', 'pagamentos', valor->'pagamentos') as valor from sorelly.estado_item where modulo = 'rpf' and valor->>'tipo' = 'acerto' and coalesce(valor->>'_apagado', '') <> 'true' and (valor->'cancelado' is null or jsonb_typeof(valor->'cancelado') = 'null')");
const origem = {}, repetido = {};
ra.rows.forEach((x) => { const v = x.valor; if (!obj(v) || !v.kitId || (soKit && String(v.kitId) !== soKit)) return; if (origem[v.kitId]) repetido[v.kitId] = 1; origem[v.kitId] = pagamentosDaOrigem(v, null); });
Object.keys(repetido).forEach((id) => { delete origem[id]; });
const kits = Object.keys(origem).filter((id) => origem[id].lista.some((p) => obj(p.anexo) && p.anexo.nome && (p.anexo.dados || p.anexo.url)));
const rp = await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where left(e.key, 8) = 'lf_LFR_P' or left(e.key, 4) = 'dp_r') as c from sorelly.estado_modulo where modulo = 'pag'");
const pag = (rp.rows[0] && rp.rows[0].c) || {};
const achados = [], ts = Date.now();
kits.forEach((id) => {
  const lf = pag["lf_LFR_P" + id]; if (!obj(lf) || lf.origem !== "rep") return;
  const dps = {}, dpsL = {}; const dele = (pid) => { const d = pag["dp_r" + pid]; return obj(d) && d.origem === "rep" && String(d.kitId || "") === id ? d : null; };
  origem[id].lista.forEach((p) => { const d = dele(p.pid); if (d) { dps[p.pid] = d; dpsL[p.pid] = d; } });
  (lf.linhas || []).forEach((l) => { const d = l && l.pid ? dele(l.pid) : null; if (d) dpsL[l.pid] = d; });
  const rl = relancarLinhasDaOrigem(lf, origem[id].lista, { de: "acerto", dps: dpsL, ts });
  const x = levarAnexosAoLancamento(rl.lf, origem[id].lista, { de: "acerto", dps, ts, por: "varredura" });
  rl.feitos.concat(x.feitos).forEach((f) => achados.push({ kitId: id, numeroAcerto: lf.numeroAcerto || null, pid: f.pid, tipo: f.tipo }));
});
const porTipo = {}; achados.forEach((a) => { porTipo[a.tipo] = (porTipo[a.tipo] || 0) + 1; });
console.log(JSON.stringify({ modo: gravarDeVerdade ? "GRAVAR" : "ENSAIO", acertosComAnexo: kits.length, kitsComMaisDeUmAcerto: Object.keys(repetido).length, achados: achados.length, porTipo, lista: achados }, null, 1));
if (gravarDeVerdade && achados.length) {
  const { levarAnexosDaOrigem } = await import("../src/server/rep-pag.js");
  const ks = [...new Set(achados.map((a) => a.kitId))];
  for (let i = 0; i < ks.length; i += 20) { const r = await levarAnexosDaOrigem(ks.slice(i, i + 20), { cod: "varredura", nome: "Varredura dos anexos da origem" }); console.log("gravado: versão " + r.versao + " · " + r.feitos.length + " feito(s)"); }
}
process.exit(0);
