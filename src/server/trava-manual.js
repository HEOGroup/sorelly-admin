// TRAVA DO ACERTO LANÇADO À MÃO (28/12/2026, Marcus). Roda dentro da transação da gravação do módulo aci (rota PUT /api/estado/aci), com o módulo travado.
//   · só Agendamento, Financeiro, supervisão e Diretoria lançam ou corrigem um lançamento manual;
//   · o autor é a conta que gravou: a tela não escolhe outro nome;
//   · a mesma condicional não entra duas vezes (confere aci e os acertos do admin das representantes).
//   · 29/12/2026: a revendedora e as condicionais são conferidas na DevMaster (conferirAntesDeGravar, FORA da transação, para não segurar a trava do módulo). Sem DevMaster, nada entra;
//   · 29/12/2026 (2ª parte): a HORA também é a do servidor (lançamento, conferência, correção e termo). O que foi carimbado volta para a tela em fora.aceitos;
//   · 29/12/2026: correção feita sobre uma cópia velha é recusada (o histórico guardado tem de estar inteiro no que chegou).
// Recusado sai de `chegou` e volta para a tela em `devolver` com o aviso. Teste: scripts/testar-acerto-manual.mjs.
import { aplicar } from "../apps/montagem/lib/estado-patch.js";
import { assinaturaConferida } from "@/apps/montagem/domain/acerto-condicionais";
import { GRUPOS_MANUAL, formDoManual, repetidoDoManual, temOkFinanceiro } from "@/apps/montagem/domain/acerto-manual";
import { papelDe } from "@/apps/montagem/domain/equipe";

export function podeLancarManual(eu) {
  if (!eu || eu.repCod) return false;
  const n = Number(eu.pessoaId), g = eu.grupo || (Number.isInteger(n) ? papelDe(n) : ""), st = eu.setores || [];
  return eu.perfil === "ADMIN" || GRUPOS_MANUAL.includes(g) || st.includes("agendamento") || st.includes("financeiro");
}
const LANC = "select e.key as chave, e.value as valor from sorelly.estado_modulo m cross join lateral jsonb_each(m.conteudo) e where m.modulo = 'aci' and e.key = any($1::text[]) and jsonb_typeof(e.value) = 'object' and e.value ? 'manual'";
const chavesA = (chegou) => Object.keys(chegou || {}).filter((k) => k.startsWith("a_") && chegou[k] && typeof chegou[k] === "object");
const valorNovo = (antes, v, modo) => { try { return modo === "patch" ? aplicar(antes, v) : v; } catch { return null; } };
// Só o que muda cliente, representante, tipo, atendimento, condicionais ou valor precisa da DevMaster. Promissória, forma de pagamento e exclusão, não.
const precisaConferir = (antes, novo) => !!novo && !!novo.manual && novo.tipo !== "manual_excluido" && (!antes || assinaturaConferida(formDoManual(antes)) !== assinaturaConferida(formDoManual(novo)));
// {chave: {assinatura, r: conferência} | {assinatura, fora: true}}. conferir = conferirNaDevmaster (a rota entrega; o teste entrega uma de mentira).
export async function conferirAntesDeGravar(chegou, modo, consulta, eu, conferir) {
  const todas = chavesA(chegou), o = {}; if (!todas.length || !podeLancarManual(eu)) return o;
  const g = {}; (await consulta(LANC, [todas])).rows.forEach((x) => { g[x.chave] = x.valor; });
  const ks = todas.filter((k) => g[k] || JSON.stringify(chegou[k]).includes('"manual"')).map((k) => [k, valorNovo(g[k], chegou[k], modo)]).filter(([k, n]) => precisaConferir(g[k], n));
  for (let i = 0; i < ks.length; i += 4) await Promise.all(ks.slice(i, i + 4).map(async ([k, n]) => { const f = formDoManual(n), assinatura = assinaturaConferida(f); try { o[k] = { assinatura, r: await conferir(f) }; } catch (e) { console.warn("[trava manual] DevMaster não respondeu: " + ((e && e.message) || e)); o[k] = { assinatura, fora: true }; } }));
  return o;
}
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => [k, canon(v[k])])) : v);   // o jsonb devolve os campos em outra ordem
const LANCADO = (r) => JSON.stringify(canon([r.manual, r.tipo, r.valorAcerto, r.cobrancasAParte, r.pagamentos, r.data, r.rep, r.repCod, r.rev, r.condicionaisSelecionadas]));
const FIN = (r) => JSON.stringify((r && r.fin) || {});
// Devolve [{chave, valorBanco, motivo}] do que recusou; o que passa pode sair com o autor corrigido.
export async function protegerManual(chegou, modo, consulta, eu, conferidos = {}, agora = new Date().toISOString()) {
  const todas = chavesA(chegou), fora = []; fora.aceitos = {};
  if (!todas.length) return fora;
  const r = await consulta(LANC, [todas]);
  const g = {}; r.rows.forEach((x) => { g[x.chave] = x.valor; });
  const ks = todas.filter((k) => g[k] || JSON.stringify(chegou[k]).includes('"manual"'));
  let outros = null;
  const lista = async () => {
    if (outros) return outros;
    const campos = "jsonb_build_object('id', substr(k, 3), 'manual', v->'manual', 'tipo', v->'tipo', 'rev', v->'rev', 'data', v->'data', 'cancelado', v->'cancelado', '_apagado', v->'_apagado', 'condicionaisSelecionadas', coalesce(v->'condicionaisSelecionadas', '[]'), 'condicionais', '[]'::jsonb, 'recebimento', jsonb_build_object('condNova', coalesce(x->'recebimento'->'condNova', v->'recebimento'->'condNova'), 'condNums', coalesce(x->'recebimento'->'condNums', v->'recebimento'->'condNums'))) as v";
    const a = await consulta("select " + campos + " from (select e.key as k, e.value as v, null::jsonb as x from sorelly.estado_modulo m cross join lateral jsonb_each(m.conteudo) e where m.modulo = 'aci' and e.key like 'a\\_%' and jsonb_typeof(e.value) = 'object') q", []);
    const b = await consulta("select " + campos + " from (select i.chave as k, i.valor as v, y.valor as x from sorelly.estado_item i left join sorelly.estado_item y on y.modulo = 'rpf' and y.chave = 'ax_' || substr(i.chave, 3) where i.modulo = 'rpf' and i.chave like 'a\\_%' and jsonb_typeof(i.valor) = 'object') q", []);
    outros = a.rows.concat(b.rows).map((x) => { const v = x.v; ["condicionaisSelecionadas"].forEach((c) => { if (!Array.isArray(v[c])) v[c] = []; }); if (!Array.isArray(v.recebimento.condNums)) v.recebimento.condNums = []; return v; });
    return outros;
  };
  for (const k of ks) {
    const antes = g[k]; let novo = valorNovo(antes, chegou[k], modo);
    if (!novo || !(novo.manual || (antes && antes.manual))) continue;
    const recusa = (motivo) => { fora.push({ chave: k, valorBanco: antes || null, motivo }); delete chegou[k]; };
    const mudouLanc = !antes || LANCADO(antes) !== LANCADO(novo);
    if (!mudouLanc) continue;   // OK do Financeiro, termo, dinheiro: seguem as regras de sempre
    if (!podeLancarManual(eu)) { recusa("Só o Agendamento, o Financeiro e a supervisão lançam acerto manual."); continue; }
    if (antes && temOkFinanceiro(antes) && FIN(antes) === FIN(novo)) { recusa("O Financeiro já deu o OK neste lançamento. Desfaça o OK em Comissões antes de corrigir."); continue; }
    // duas pessoas corrigindo ao mesmo tempo: a segunda só passa se partiu do que está guardado agora
    const h0 = (antes && antes.manual && antes.manual.hist) || [], h1 = (novo.manual && novo.manual.hist) || [];
    if (antes && antes.tipo === "manual_excluido") { recusa("Este lançamento já foi excluído. Nada foi gravado."); continue; }
    if (antes && (h1.length <= h0.length || h0.some((x, i) => x.em !== h1[i].em || String(x.porId) !== String(h1[i].porId)))) { recusa("Outra pessoa corrigiu este lançamento. Abra de novo e confira antes de salvar."); continue; }
    if (novo.tipo !== "manual_excluido") { const rep = repetidoDoManual(await lista(), formDoManual(novo), k.slice(2)); if (rep && rep.bloqueia) { recusa(rep.txt + ". Nada foi gravado."); continue; } }
    // DevMaster: vale o que o servidor leu agora, nunca o que a tela diz que conferiu
    let divs = (antes && antes.manual && antes.manual.divergencias) || [];
    if (precisaConferir(antes, novo)) {
      const c = conferidos[k];
      if (c && c.fora) { recusa("A DevMaster não respondeu. Nada foi gravado. Tente de novo."); continue; }
      if (!c || c.assinatura !== assinaturaConferida(formDoManual(novo))) { recusa("Não deu para conferir na DevMaster. Nada foi gravado. Tente de novo."); continue; }
      if (c.r.bloqueios.length) { recusa(c.r.bloqueios[0] + ". Nada foi gravado."); continue; }
      const vistas = ((novo.manual || {}).divergencias || []).map((x) => x.k), nova = c.r.divergencias.find((x) => !vistas.includes(x.k));
      if (c.r.divergencias.length && (nova || String(novo.manual.motivo || "").trim().length < 4)) { recusa((nova || c.r.divergencias[0]).txt + ". Falta o motivo. Nada foi gravado."); continue; }
      divs = c.r.divergencias;
    }
    // autor = a conta que gravou
    const id = eu.pessoaId != null ? eu.pessoaId : eu.id, nome = eu.nome || "", m = { ...novo.manual, divergencias: divs, hist: h1.map((x, i) => (i < h0.length ? h0[i] : { ...x, em: agora, por: nome, porId: id })) };
    // termo e conferência novos: assinados por quem gravou, agora. O que já existia não muda de dono.
    const t0 = antes && antes.manual && antes.manual.termo; if (m.termo && !(t0 && t0.ok === m.termo.ok)) m.termo = { ok: !!m.termo.ok, por: nome, porId: id, em: agora }; else if (t0) m.termo = t0;
    if (antes && antes.manual && antes.manual.lote) m.lote = antes.manual.lote; else delete m.lote;   // a tela não cria nem apaga a marca da planilha
    const rec0 = (antes && antes.recebimento) || {}, okNovo = !!(novo.recebimento && novo.recebimento.ok) && !rec0.ok;
    if (!antes) { m.por = nome; m.porId = id; m.em = agora; }
    else { m.por = antes.manual ? antes.manual.por : nome; m.porId = antes.manual ? antes.manual.porId : id; if (m.corrigido) m.corrigido = { ...m.corrigido, em: agora, por: nome, porId: id }; }
    if (okNovo) { const rc = { ...novo.recebimento, em: agora, fimTs: agora, por: id, quem: nome }; if (rc.prom && rc.prom.ok) rc.prom = { ...rc.prom, em: agora, por: id }; if (rc.condNova) rc.condNova = { ...rc.condNova, em: agora, por: id }; novo = { ...novo, recebimento: rc }; }
    novo = { ...novo, manual: m }; chegou[k] = modo === "patch" ? { $set: novo } : novo; fora.aceitos[k] = chegou[k];
  }
  return fora;
}
