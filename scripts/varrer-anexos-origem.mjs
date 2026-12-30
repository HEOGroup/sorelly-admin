// VARREDURA DOS ANEXOS QUE FICARAM NA ORIGEM (29/12/2026). O servidor só confere a origem quando a representante envia de novo (src/server/rep-pag.js, levarAnexosDaOrigem).
// Este script confere TODOS os acertos gravados que têm anexo: o arquivo que não chegou ao lançamento e o pagamento excluído e lançado de novo (linha que falta).
// ENSAIO por padrão: só lê o banco, calcula em memória com a mesma peça do servidor (domain/anexo-rep-lancamento.js) e mostra o código do kit e do pagamento (nenhum nome, valor ou arquivo).
// Grava só com --gravar (usa a função oficial levarAnexosDaOrigem, com a trava de cópia velha). Nunca rodar com SIMULACAO_ACERTOS ligada.
// Uso: node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/varrer-anexos-origem.mjs [--gravar] [--kit=<id>]
delete process.env.SIMULACAO_ACERTOS;
const gravarDeVerdade = process.argv.includes("--gravar");
const soKit = (process.argv.find((a) => a.startsWith("--kit=")) || "").slice(6);
const { consulta } = await import("../src/server/db.js");
const { levarAnexosAoLancamento, marcarPedidosComArquivo, pagamentosDaOrigem, pagamentosDeNegociacoes, relancarLinhasDaOrigem } = await import("../src/apps/montagem/domain/anexo-rep-lancamento.js");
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
// 29/12/2026: dois achados a mais, SÓ NO ENSAIO (o --gravar continua levando só o que vem do acerto gravado):
//   "pedido"      = a linha do pagamento tem o arquivo e o pedido ativo do mesmo código ficou sem o nome (o servidor corrige no próximo envio da representante);
//   "negociacoes" = o arquivo só está no lançamento de Negociações nascido do pedido e a parte do pagamento está sem arquivo (vínculo é decisão do Financeiro).
Object.keys(pag).forEach((kL) => {
  const lf = pag[kL]; if (!kL.startsWith("lf_LFR_P") || !obj(lf) || lf.origem !== "rep") return; const id = kL.slice(8); if (soKit && id !== soKit) return;
  const dps = {}; (lf.linhas || []).forEach((l) => { const d = l && l.pid ? pag["dp_r" + l.pid] : null; if (obj(d) && d.origem === "rep" && String(d.kitId || "") === id) dps[l.pid] = d; });
  marcarPedidosComArquivo(lf, dps, { ts }).feitos.forEach((f) => achados.push({ kitId: id, numeroAcerto: lf.numeroAcerto || null, pid: f.pid, tipo: f.tipo }));
});
{
  const rn = await consulta("select coalesce(conteudo->'lancamentos', '[]'::jsonb) as l from sorelly.estado_modulo where modulo = 'pf'");
  const ln = ((rn.rows[0] && rn.rows[0].l) || []).filter((x) => obj(x) && x.arqKey && /^r[A-Za-z0-9]+#\d+$/.test(String(x.origemPix || "")));
  const ids = [...new Set(ln.map((x) => String(x.arqKey)))];
  const an = ids.length ? (await consulta("select id, nome from sorelly.anexo_modulo where id = any($1::text[])", [ids])).rows : [], nomeDe = {}; an.forEach((x) => { nomeDe[x.id] = x.nome || x.id; });
  const pags = pagamentosDeNegociacoes(ln, (k) => (nomeDe[k] ? { nome: nomeDe[k], url: "anexo:" + k } : null)), porPid = {}; pags.forEach((p) => { porPid[p.pid] = p; });
  Object.keys(pag).forEach((kL) => { const lf = pag[kL]; if (!kL.startsWith("lf_LFR_P") || !obj(lf)) return; const id = kL.slice(8); if (soKit && id !== soKit) return;
    (lf.linhas || []).forEach((l) => { const p = l && l.pid ? porPid[l.pid] : null; if (!p) return; const d = pag["dp_r" + l.pid];
      if (levarAnexosAoLancamento(lf, [p], { de: "negociacoes", dps: obj(d) ? { [l.pid]: d } : {}, ts }).feitos.length) achados.push({ kitId: id, numeroAcerto: lf.numeroAcerto || null, pid: l.pid, tipo: "negociacoes" }); }); });
}
const porTipo = {}; achados.forEach((a) => { porTipo[a.tipo] = (porTipo[a.tipo] || 0) + 1; });
console.log(JSON.stringify({ modo: gravarDeVerdade ? "GRAVAR" : "ENSAIO", acertosComAnexo: kits.length, kitsComMaisDeUmAcerto: Object.keys(repetido).length, achados: achados.length, porTipo, lista: achados }, null, 1));
const daOrigem = achados.filter((a) => a.tipo !== "pedido" && a.tipo !== "negociacoes");
if (gravarDeVerdade && daOrigem.length) {
  const { levarAnexosDaOrigem } = await import("../src/server/rep-pag.js");
  const ks = [...new Set(daOrigem.map((a) => a.kitId))];
  for (let i = 0; i < ks.length; i += 20) { const r = await levarAnexosDaOrigem(ks.slice(i, i + 20), { cod: "varredura", nome: "Varredura dos anexos da origem" }); console.log("gravado: versão " + r.versao + " · " + r.feitos.length + " feito(s)"); }
}
process.exit(0);
