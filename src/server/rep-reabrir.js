// REABRIR ACERTO (05/12/2026, Marcus: "não pode fechar um acerto sem as contas... tem que poder reabrir"; caso Edlaine e Bianca Canute: acerto gravado sem pagamento e sem como corrigir).
// 07/12/2026 (diretoria, caso Thalita/Larissa): REABERTURA COMPLETA POR 60 MINUTOS. A representante reabre o PRÓPRIO acerto até 60 minutos depois da PRIMEIRA finalização
//   (a janela não reinicia), mesmo com pagamento lançado, dívida anterior abatida ou crédito de garantia usado. Regras puras em domain/reabrir-acerto.js.
//   a_<id> ganha "cancelado" com reaberto:true (sai das contas e da comissão enquanto ela corrige; o formulário fica guardado no próprio registro) e o kit (ke_) volta a "não atendido",
//   com a marca acertoReaberto {id, primeiraFinalizacaoEm}: ao finalizar de novo a tela usa o MESMO código e o servidor devolve o registro à vida (rep-gravar.js), com o histórico em "reaberturas".
//   Para nada contar duas vezes, a reabertura desfaz o que a finalização lançou FORA do acerto: dívida anterior abatida nos acertos antigos e crédito de garantia usado (o link de pagamento a tela libera ao finalizar).
//   Os pagamentos ficam no Direcionar pelo mesmo código (pid): nada é apagado, duplicado nem "desconfirmado".
// NÃO reabre (devolve o motivo): prazo de 60 minutos encerrado, o que o agendamento ou o financeiro já conferiu, kit novo ou reposição já entregue (o estoque já andou: a empresa desfaz).
// A Diretoria (conta ADMIN sem código de representante) reabre sem o limite de tempo.
import { emTransacao, gravarItens, lerChaves, lerPrefixosCli } from "./estado-itens.js";
import { consulta, pool } from "./db.js";
import { codigosDe } from "./rep-codigos.js";
import { vivo } from "../apps/montagem/domain/app-rep.js";
import { liberarCreditosDoAcerto, minutosParaReabrir, primeiraFinalizacaoDe, resumoParaHistorico, semAbatimentoDe } from "../apps/montagem/domain/reabrir-acerto.js";

const ID = /^[A-Za-z0-9_-]{1,64}$/;
// o que o acerto grava no kit (igual a CAMPOS_ATENDIMENTO de app-rep/consignado.js)
const CAMPOS_ATENDIMENTO = ["status", "acertoId", "acertadoEm", "acerto", "acertoAssinado", "kitNovoEntregue", "reposicaoEntregue", "comissaoFixa", "entregaId"];

// A REGRA (pura, testada em scripts/testar-reabrir-acerto.mjs): null = pode reabrir; senão {erro, status} com o motivo em português.
// reg = a_<id>, ax = ax_<id> (equipe), ke = ke_<kit>, cods = códigos da conta, diretoria = conta ADMIN sem código de representante, agora = hora (ms), id = código do acerto.
export function motivoDeNaoReabrir(reg, ax, ke, cods, diretoria, agora, id) {
  ax = ax || {};
  if (!diretoria && !cods.includes(String((reg && reg.repCod) || "").toUpperCase())) return { erro: "Este acerto não é seu.", status: 403 };
  if (ax.recebimento && (ax.recebimento.ok || ax.recebimento.inicioTs)) return { erro: "O agendamento já começou a conferir este acerto. Fale com o agendamento para desfazer.", status: 409 };
  if (ax.fin && Object.keys(ax.fin).length) return { erro: "O financeiro já conferiu este acerto. Fale com o financeiro para desfazer.", status: 409 };
  if (vivo(ke) && (ke.kitNovoEntregue || ke.reposicaoEntregue)) return { erro: "O kit novo deste acerto já foi entregue. Fale com a empresa para reabrir.", status: 409 };
  if (!diretoria && minutosParaReabrir(reg, agora == null ? Date.now() : agora, id) < 0) return { erro: "O prazo de 60 minutos para reabrir este acerto terminou. Fale com o financeiro.", status: 409 };
  return null;
}

// créditos de garantia usados pelo acerto voltam a ficar livres (o acerto refeito consome de novo, uma vez só)
async function liberarCreditos(acertoId, kitId) {
  const cli = await pool().connect();
  try {
    await cli.query("begin");
    const r = await cli.query("select conteudo->'creditos' as creditos from sorelly.estado_modulo where modulo = 'gr' for update");
    const lista = r.rows[0] && Array.isArray(r.rows[0].creditos) ? r.rows[0].creditos : [];
    const res = liberarCreditosDoAcerto(lista, acertoId, kitId, Date.now());
    if (!res.mudou) { await cli.query("rollback"); return 0; }
    await cli.query("update sorelly.estado_modulo set conteudo = conteudo || jsonb_build_object('creditos', $1::jsonb), versao = versao + 1, atualizado_por = 'rep-reabrir', atualizado_em = now() where modulo = 'gr'", [JSON.stringify(res.creditos)]);
    await cli.query("commit");
    return 1;
  } catch (e) { await cli.query("rollback").catch(() => {}); throw e; } finally { cli.release(); }
}

// {ok:true, id} ou {erro, status}
export async function reabrirAcertoDaRep(kitIdBruto, eu) {
  const kitId = String(kitIdBruto || "").trim();
  if (!ID.test(kitId)) return { erro: "Kit inválido.", status: 400 };
  const cods = codigosDe(eu).map((c) => String(c).toUpperCase());
  const diretoria = !eu.repCod && eu.perfil === "ADMIN";
  const agora = Date.now(), agoraIso = new Date(agora).toISOString();
  const r = await emTransacao("rpf", async (cli) => {
    const at = await lerPrefixosCli(cli, "rpf", ["a_", "ax_"]);
    const chave = Object.keys(at).find((k) => k.startsWith("a_") && vivo(at[k]) && !at[k].cancelado && at[k].tipo === "acerto" && String(at[k].kitId) === kitId);
    if (!chave) return { erro: "Não achei um acerto aberto para este kit.", status: 404 };
    const reg = at[chave], id = chave.slice(2), ax = at["ax_" + id] || {};
    const ke = (await lerChaves("rpo", ["ke_" + kitId]))["ke_" + kitId];
    const nao = motivoDeNaoReabrir(reg, ax, ke, cods, diretoria, agora, id);
    if (nao) return nao;
    const por = String(eu.nome || "").trim().split(/ +/)[0] || (cods[0] || "");
    const t0 = primeiraFinalizacaoDe(reg, id), primeira = reg.primeiraFinalizacaoEm || (t0 ? new Date(t0).toISOString() : agoraIso);
    const gravar = { [chave]: Object.assign({}, reg, { primeiraFinalizacaoEm: primeira, cancelado: { em: agoraIso, motivo: "Reaberto pela representante (" + por + ")", reaberto: true },
      reaberturas: (Array.isArray(reg.reaberturas) ? reg.reaberturas : []).concat([{ em: agoraIso, por, antes: resumoParaHistorico(reg) }]) }) };
    // dívida anterior abatida por este acerto: sai dos acertos antigos (o acerto refeito abate de novo, com o valor corrigido)
    Object.keys(at).forEach((k) => { if (!k.startsWith("a_") || k === chave || !vivo(at[k])) return; const n = semAbatimentoDe(at[k], id); if (n !== at[k]) gravar[k] = n; });
    await gravarItens("rpf", gravar, "app", "rep-reabrir:" + (cods[0] || "dir"), cli);
    return { ok: true, id, rev: reg.rev, primeira, usouGarantia: !!((Array.isArray(reg.creditosGarantiaUsados) && reg.creditosGarantiaUsados.length) || Number(reg.garantiaUsada) > 0) };
  });
  if (!r.ok) return r;
  // o kit volta a "não atendido" (tira só as marcas do atendimento; pré-acerto, multas e remarcações ficam) e guarda qual acerto está em edição
  const q = await lerChaves("rpo", ["ke_" + kitId]), atual = vivo(q["ke_" + kitId]) ? Object.assign({}, q["ke_" + kitId]) : {};
  CAMPOS_ATENDIMENTO.forEach((k) => { delete atual[k]; });
  atual.acertoReaberto = { id: r.id, primeiraFinalizacaoEm: r.primeira, em: agoraIso };
  await gravarItens("rpo", { ["ke_" + kitId]: atual }, "app", "rep-reabrir");
  if (r.usouGarantia) await liberarCreditos(r.id, kitId).catch((e) => console.error("[rep-reabrir] créditos de garantia", e));
  // o rascunho do servidor volta a valer (a tela refaz o acerto e ele continua de onde parou se o celular apagar)
  try { await consulta("update sorelly.rascunho_rep set finalizado_em = null, encerrado_em = null, atualizado_em = now() where kit_id = $1", [kitId]); } catch (e) { /* tabela ainda não existe: sem rascunho a reabrir */ }
  return { ok: true, id: r.id, rev: r.rev };
}
