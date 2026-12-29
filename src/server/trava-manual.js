// TRAVA DO ACERTO LANÇADO À MÃO (28/12/2026, Marcus). Roda dentro da transação da gravação do módulo aci (rota PUT /api/estado/aci), com o módulo travado.
//   · só Agendamento, Financeiro, supervisão e Diretoria lançam ou corrigem um lançamento manual;
//   · o autor é a conta que gravou: a tela não escolhe outro nome;
//   · a mesma condicional não entra duas vezes (confere aci e os acertos do admin das representantes).
// Recusado sai de `chegou` e volta para a tela em `devolver` com o aviso. Teste: scripts/testar-acerto-manual.mjs.
import { aplicar } from "../apps/montagem/lib/estado-patch.js";
import { GRUPOS_MANUAL, formDoManual, repetidoDoManual, temOkFinanceiro } from "@/apps/montagem/domain/acerto-manual";
import { papelDe } from "@/apps/montagem/domain/equipe";

export function podeLancarManual(eu) {
  if (!eu || eu.repCod) return false;
  const n = Number(eu.pessoaId), g = eu.grupo || (Number.isInteger(n) ? papelDe(n) : ""), st = eu.setores || [];
  return eu.perfil === "ADMIN" || GRUPOS_MANUAL.includes(g) || st.includes("agendamento") || st.includes("financeiro");
}
const FIN = (r) => JSON.stringify((r && r.fin) || {});
// Devolve [{chave, valorBanco, motivo}] do que recusou; o que passa pode sair com o autor corrigido.
export async function protegerManual(chegou, modo, consulta, eu, agora = new Date().toISOString()) {
  const todas = Object.keys(chegou || {}).filter((k) => k.startsWith("a_") && chegou[k] && typeof chegou[k] === "object"), fora = [];
  if (!todas.length) return fora;
  const r = await consulta("select e.key as chave, e.value as valor from sorelly.estado_modulo m cross join lateral jsonb_each(m.conteudo) e where m.modulo = 'aci' and e.key = any($1::text[]) and jsonb_typeof(e.value) = 'object' and e.value ? 'manual'", [todas]);
  const g = {}; r.rows.forEach((x) => { g[x.chave] = x.valor; });
  const ks = todas.filter((k) => g[k] || JSON.stringify(chegou[k]).includes('"manual"'));
  let outros = null;
  const lista = async () => {
    if (outros) return outros;
    const campos = "jsonb_build_object('id', substr(k, 3), 'tipo', v->'tipo', 'rev', v->'rev', 'data', v->'data', 'cancelado', v->'cancelado', '_apagado', v->'_apagado', 'condicionaisSelecionadas', coalesce(v->'condicionaisSelecionadas', '[]'), 'condicionais', '[]'::jsonb, 'recebimento', jsonb_build_object('condNova', v->'recebimento'->'condNova', 'condNums', v->'recebimento'->'condNums')) as v";
    const a = await consulta("select " + campos + " from (select e.key as k, e.value as v from sorelly.estado_modulo m cross join lateral jsonb_each(m.conteudo) e where m.modulo = 'aci' and e.key like 'a\\_%' and jsonb_typeof(e.value) = 'object') q", []);
    const b = await consulta("select " + campos + " from (select chave as k, valor as v from sorelly.estado_item where modulo = 'rpf' and chave like 'a\\_%' and jsonb_typeof(valor) = 'object') q", []);
    outros = a.rows.concat(b.rows).map((x) => { const v = x.v; ["condicionaisSelecionadas"].forEach((c) => { if (!Array.isArray(v[c])) v[c] = []; }); if (!Array.isArray(v.recebimento.condNums)) v.recebimento.condNums = []; return v; });
    return outros;
  };
  for (const k of ks) {
    const antes = g[k]; let novo; try { novo = modo === "patch" ? aplicar(antes, chegou[k]) : chegou[k]; } catch { continue; }
    if (!novo || !(novo.manual || (antes && antes.manual))) continue;
    const recusa = (motivo) => { fora.push({ chave: k, valorBanco: antes || null, motivo }); delete chegou[k]; };
    const mudouLanc = !antes || JSON.stringify([antes.manual, antes.tipo, antes.valorAcerto, antes.pagamentos, antes.data, antes.rep, antes.rev, antes.condicionaisSelecionadas]) !== JSON.stringify([novo.manual, novo.tipo, novo.valorAcerto, novo.pagamentos, novo.data, novo.rep, novo.rev, novo.condicionaisSelecionadas]);
    if (!mudouLanc) continue;   // OK do Financeiro, termo, dinheiro: seguem as regras de sempre
    if (!podeLancarManual(eu)) { recusa("Só o Agendamento, o Financeiro e a supervisão lançam acerto manual."); continue; }
    if (antes && temOkFinanceiro(antes) && FIN(antes) === FIN(novo)) { recusa("O Financeiro já deu o OK neste lançamento. Desfaça o OK em Comissões antes de corrigir."); continue; }
    if (novo.tipo !== "manual_excluido") { const rep = repetidoDoManual(await lista(), formDoManual(novo), k.slice(2)); if (rep && rep.bloqueia) { recusa(rep.txt + ". Nada foi gravado."); continue; } }
    // autor = a conta que gravou
    const id = eu.pessoaId != null ? eu.pessoaId : eu.id, nome = eu.nome || "", m = { ...novo.manual };
    if (!antes) { m.por = nome; m.porId = id; m.em = m.em || agora; if (novo.recebimento) novo = { ...novo, recebimento: { ...novo.recebimento, por: id, quem: nome } }; }
    else { m.por = antes.manual ? antes.manual.por : nome; m.porId = antes.manual ? antes.manual.porId : id; if (m.corrigido) m.corrigido = { ...m.corrigido, por: nome, porId: id }; }
    novo = { ...novo, manual: m }; chegou[k] = modo === "patch" ? { $set: novo } : novo;
  }
  return fora;
}
