export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// RASCUNHO DO ACERTO NO SERVIDOR (26/11/2026, Marcus: a Jessica acertava, a bateria acabou antes de salvar e ficou torcendo que tivesse gravado).
// O app da representante manda o atendimento em andamento (tela, acerto, brindes, peças do próximo mês) a cada mudança; se o celular apagar, outro aparelho continua de onde parou.
//   GET    /api/representante/rascunho?rep=Nome            -> {rascunho: {kitId, rev, dados, em} | null}   o mais novo desta representante (até 48 h)
//   PUT    /api/representante/rascunho   {rep, kitId, rev, dados}  -> {ok, em}
//   DELETE /api/representante/rascunho?rep=Nome&kitId=ID    -> {ok}   (acerto terminado ou saiu de propósito: o registro fica, marcado como encerrado)
// Conta de representante grava sempre no código dela; a Diretoria (atuando como representante) usa o nome que a tela mandar.
import { consulta } from "@/server/db";
import { erro, invalido, json, corpo, rota } from "@/server/http";
import { CORTE_TELA, donosDosPagamentos, limparRascunho, pidsDeOutroAtendimento } from "@/server/isolamento-atendimento";
import { arquivoDe } from "@/apps/montagem/domain/anexo-rep-lancamento";

// 07/12/2026 (Marcus, P0 integridade dos acertos): o rascunho de um atendimento nunca leva nem devolve pagamento de OUTRA revendedora (caso Manuelly x Sara, 03 e 04/12/2026).
// Confere pelo pedido do Direcionar de cada pagamento. Falha na consulta nunca derruba o rascunho: ele segue como chegou.
const pidsDoForm = (d) => (d && d.acertoForm && Array.isArray(d.acertoForm.pagamentos) ? d.acertoForm.pagamentos : []).map((p) => (p && p.pid ? String(p.pid) : "")).filter(Boolean);
async function isolar(kitId, rev, lista, completo) {
  try {
    const pids = [].concat(...lista.map(pidsDoForm));
    if (!pids.length) return { lista, tirados: [] };
    // só sai sozinho o pagamento com pedido criado DEPOIS da correção da tela; os de antes ficam no rascunho (o original é preservado) e só são contados como suspeitos
    const donos = await donosDosPagamentos(pids, !!completo), tirados = [], suspeitos = pidsDeOutroAtendimento(pids, kitId, rev, donos).length;
    const limpa = lista.map((d) => { const r = limparRascunho(d, kitId, rev, donos, CORTE_TELA); r.tirados.forEach((p) => { if (!tirados.includes(p)) tirados.push(p); }); return r.dados; });
    if (tirados.length) console.warn("[isolamento do atendimento] rascunho do kit " + kitId + ": " + tirados.length + " pagamento(s) de outra revendedora ficaram de fora");
    return { lista: limpa, tirados, suspeitos: suspeitos - tirados.length };
  } catch (e) { console.warn("[isolamento do atendimento] não conferiu o rascunho do kit " + kitId + ": " + ((e && e.message) || e)); return { lista, tirados: [] }; }
}

let pronta = null;
function garantir() {
  if (!pronta) pronta = (async () => {
    await consulta(`CREATE TABLE IF NOT EXISTS sorelly.rascunho_rep (
      rep text NOT NULL,
      kit_id text NOT NULL,
      rev text,
      dados jsonb NOT NULL,
      por text,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      encerrado_em timestamptz,
      PRIMARY KEY (rep, kit_id))`);
    // 26/11/2026 (Lucas: a Edlaine perdeu o acerto da Crislaine, com as peças bipadas): a versão mais completa nunca é trocada por uma mais vazia,
    // cada gravação fica no histórico (7 dias) e o rascunho só termina quando o acerto é finalizado
    await consulta("alter table sorelly.rascunho_rep add column if not exists melhor jsonb, add column if not exists melhor_em timestamptz, add column if not exists melhor_pontos int, add column if not exists finalizado_em timestamptz");
    await consulta(`CREATE TABLE IF NOT EXISTS sorelly.rascunho_rep_hist (id bigserial PRIMARY KEY, rep text NOT NULL, kit_id text NOT NULL, dados jsonb NOT NULL, pontos int, em timestamptz NOT NULL DEFAULT now())`);
    await consulta("CREATE INDEX IF NOT EXISTS rascunho_rep_hist_kit ON sorelly.rascunho_rep_hist (rep, kit_id, em)");
  })().catch((e) => { pronta = null; throw e; });
  return pronta;
}

// quanto do acerto já foi feito: peças bipadas, brindes, venda, pagamentos... (para nunca trocar o mais completo pelo mais vazio)
function pontos(d) {
  const f = (d && d.acertoForm) || {}, lidos = (f.devolucaoBip && f.devolucaoBip.lidos) || {};
  const nLidos = Object.keys(lidos).reduce((t, k) => t + (Number(lidos[k]) > 0 ? Number(lidos[k]) : 1), 0);
  return nLidos * 3 + (f.brindes || []).length * 5 + (Number(f.vendaBruta) > 0 ? 20 : 0) + ((f.pagamentos || []).length + (f.pagExcluidos || []).length) * 4 + (f.trocas || []).length * 4
    + (f.pecasProxCodigos || []).length * 2 + (f.condicionaisSelecionadas || []).length + (Number(f.pecasVendidas) > 0 ? 5 : 0);
}
const chaveRep = (eu, v) => String((eu.repCod ? eu.repCod : v) || "").trim().slice(0, 60);

// ANEXO QUE SÓ EXISTE NO RASCUNHO (20/12/2026, rodada do Direcionar): ela anexou o comprovante, o envio do pagamento se perdeu e o acerto ainda não foi gravado.
// O arquivo está só aqui. Depois de gravar o rascunho, o servidor leva o arquivo à parte do lançamento que ainda não tem nenhum (regra de domain/anexo-rep-lancamento.js,
// a mesma do envio dela: nunca cria pedido, nunca muda valor, conta ou confirmação, nunca troca arquivo que o lançamento já tem, pedido cancelado e arquivo já tirado não voltam).
// Só entra: conta de representante, kit DELA, pagamento com código (pid) e arquivo JÁ guardado no servidor (link /api/arquivo/...). Falha nunca derruba o rascunho.
// O rascunho é gravado a cada mudança da tela: o mesmo conjunto de arquivos do mesmo kit só é conferido de novo depois de 30 s.
const ESPERA_ANEXO = 30000;
const anexosDoRascunho = (d) => pidsDoForm(d).length ? d.acertoForm.pagamentos.filter((p) => p && p.pid && p.anexo && typeof p.anexo === "object" && p.anexo.nome && arquivoDe(p.anexo)).map((p) => ({ pid: String(p.pid), anexo: { nome: String(p.anexo.nome), dados: String(p.anexo.dados || p.anexo.url) } })) : [];
async function levarAnexosDoRascunho(eu, kitId, dados) {
  if (!eu.repCod) return;   // Diretoria atuando como representante: o lançamento não é tocado por este caminho
  const lista = anexosDoRascunho(dados);
  if (!lista.length) return;
  const vistos = (globalThis.__sorellyRascAnexo = globalThis.__sorellyRascAnexo || new Map()), ck = String(eu.repCod) + "|" + kitId, marca = lista.map((p) => p.pid + ":" + arquivoDe(p.anexo)).sort().join(","), v = vistos.get(ck), agora = Date.now();
  if (v && v.marca === marca && agora >= v.em && agora - v.em < ESPERA_ANEXO) return;
  try {
    const { kitsDaRep, levarAnexosDaOrigem } = await import("@/server/rep-pag");
    const kits = await kitsDaRep(eu.repCods && eu.repCods.length ? eu.repCods : eu.repCod);
    if (!kits[kitId]) return;   // kit de outra representante: nada
    await levarAnexosDaOrigem([kitId], { cod: String(eu.repCod), nome: String(eu.nome || "") }, { rascunho: { [kitId]: { acertoForm: { pagamentos: lista } } } });
    if (vistos.size > 500) vistos.clear();
    vistos.set(ck, { marca, em: agora });
  } catch (e) { vistos.delete(ck); console.warn("[anexo da origem] rascunho do kit " + kitId + ": " + ((e && e.message) || e)); }
}

export const GET = rota(async (req, { eu, url }) => {
  const rep = chaveRep(eu, url.searchParams.get("rep")), kitQ = String(url.searchParams.get("kitId") || "");
  if (!rep) return erro("Diga a representante (?rep=).", 400);
  await garantir();
  if (kitQ) {   // um kit: vale mesmo depois de ela sair da tela (até finalizar o acerto, 7 dias); devolve o último e o mais completo
    const k = (await consulta("select rev, dados, melhor, atualizado_em, melhor_em from sorelly.rascunho_rep where rep = $1 and kit_id = $2 and finalizado_em is null and atualizado_em > now() - interval '7 days'", [rep, kitQ])).rows[0];
    if (!k) return json({ rascunho: null });
    const iso = await isolar(kitQ, k.rev, [k.dados, k.melhor || null], true);
    return json({ rascunho: { kitId: kitQ, dados: iso.lista[0], em: new Date(k.atualizado_em).getTime(), melhor: iso.lista[1] || null, melhorEm: k.melhor_em ? new Date(k.melhor_em).getTime() : null, isolados: iso.tirados.length, suspeitos: iso.suspeitos || 0 } });
  }
  const r = await consulta("select kit_id, rev, dados, atualizado_em from sorelly.rascunho_rep where rep = $1 and encerrado_em is null and atualizado_em > now() - interval '48 hours' order by atualizado_em desc limit 1", [rep]);
  const x = r.rows[0];
  if (!x) return json({ rascunho: null });
  const isoX = await isolar(x.kit_id, x.rev, [x.dados], true);
  return json({ rascunho: { kitId: x.kit_id, rev: x.rev, dados: isoX.lista[0], em: new Date(x.atualizado_em).getTime(), isolados: isoX.tirados.length, suspeitos: isoX.suspeitos || 0 } });
});

export const PUT = rota(async (req, { eu }) => {
  const b = await corpo(req, 512 * 1024);
  const rep = chaveRep(eu, b.rep), kitId = String(b.kitId || "").slice(0, 80);
  if (!rep || !kitId) throw invalido("faltam rep e kitId");
  if (!b.dados || typeof b.dados !== "object") throw invalido("faltam os dados");
  await garantir();
  // o rascunho mais novo vence: uma gravação atrasada (celular que voltou do offline) não apaga a de outro aparelho
  const em = Number(b.em) || Date.now();
  b.dados = (await isolar(kitId, String(b.rev || ""), [b.dados])).lista[0];   // 07/12/2026: pagamento de outra revendedora não entra no rascunho
  const pts = pontos(b.dados);
  await consulta("insert into sorelly.rascunho_rep_hist (rep, kit_id, dados, pontos) values ($1, $2, $3::jsonb, $4)", [rep, kitId, JSON.stringify(b.dados), pts]).catch(() => {});
  if (Math.random() < 0.02) consulta("delete from sorelly.rascunho_rep_hist where em < now() - interval '7 days'").catch(() => {});
  const r = await consulta(`insert into sorelly.rascunho_rep (rep, kit_id, rev, dados, por, atualizado_em) values ($1, $2, $3, $4::jsonb, $5, to_timestamp($6 / 1000.0))
    on conflict (rep, kit_id) do update set rev = excluded.rev, dados = excluded.dados, por = excluded.por, atualizado_em = excluded.atualizado_em, encerrado_em = null
    where sorelly.rascunho_rep.atualizado_em <= excluded.atualizado_em returning atualizado_em`,
  [rep, kitId, String(b.rev || "").slice(0, 120), JSON.stringify(b.dados), String(eu.nome || ""), em]);
  if (r.rowCount > 0) await levarAnexosDoRascunho(eu, kitId, b.dados);   // 20/12/2026: só o rascunho que valeu (o mais novo) leva anexo; falha fica no registro e o rascunho segue
  // a versão mais completa: só troca quando a nova tem tanto ou mais do acerto feito
  // 04/12/2026 (P0, Reiniciar bipagem): rascunho com reinício da bipagem MAIS NOVO que o do "melhor" substitui o melhor mesmo com menos pontos; senão as peças bipadas antes do reinício voltavam
  const reinicio = Math.floor(Number((((b.dados.acertoForm || {}).devolucaoBip) || {}).reinicio)) || 0;
  await consulta("update sorelly.rascunho_rep set melhor = $3::jsonb, melhor_pontos = $4, melhor_em = now() where rep = $1 and kit_id = $2 and (melhor is null or $4 >= coalesce(melhor_pontos, 0) or $5::bigint > coalesce(nullif(melhor #>> '{acertoForm,devolucaoBip,reinicio}', '')::numeric, 0)::bigint)", [rep, kitId, JSON.stringify(b.dados), pts, reinicio]).catch(() => {});
  return json({ ok: true, gravou: r.rowCount > 0, em });
});

export const DELETE = rota(async (req, { eu, url }) => {
  const rep = chaveRep(eu, url.searchParams.get("rep")), kitId = String(url.searchParams.get("kitId") || "");
  if (!rep) return erro("Diga a representante (?rep=).", 400);
  await garantir();
  const final = url.searchParams.get("final") === "1";   // acerto finalizado: aí sim o rascunho do kit termina
  if (kitId) await consulta("update sorelly.rascunho_rep set encerrado_em = now()" + (final ? ", finalizado_em = now()" : "") + " where rep = $1 and kit_id = $2", [rep, kitId]);
  else await consulta("update sorelly.rascunho_rep set encerrado_em = now() where rep = $1 and encerrado_em is null", [rep]);
  return json({ ok: true });
});
