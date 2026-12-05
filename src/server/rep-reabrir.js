// REABRIR ACERTO (05/12/2026, Marcus: "não pode fechar um acerto sem as contas... tem que poder reabrir"; caso Edlaine e Bianca Canute: acerto gravado sem pagamento e sem como corrigir).
// A representante reabre o PRÓPRIO acerto enquanto a empresa não conferiu. Mesma regra do cancelamento do app antigo (app-rep/consignado.js, cancelarRegistro):
//   a_<id> ganha "cancelado" (o registro e a comissão dele saem das contas; o formulário fica guardado no próprio registro) e o kit (ke_) volta a "não atendido".
//   O pré-acerto, as multas editadas e as remarcações ficam. A tela recarrega e a representante refaz o acerto com o que já tinha preenchido.
// NÃO reabre (devolve o motivo): o que o agendamento ou o financeiro já conferiu, acerto com pagamento lançado, dívida anterior abatida, crédito de garantia usado,
// kit novo ou reposição já entregue. Nesses casos mexer sozinho poderia duplicar dinheiro: a empresa desfaz.
import { emTransacao, gravarItens, lerChaves, lerPrefixosCli } from "./estado-itens.js";
import { consulta } from "./db.js";
import { codigosDe } from "./rep-codigos.js";
import { vivo } from "../apps/montagem/domain/app-rep.js";

const ID = /^[A-Za-z0-9_-]{1,64}$/;
// o que o acerto grava no kit (igual a CAMPOS_ATENDIMENTO de app-rep/consignado.js)
const CAMPOS_ATENDIMENTO = ["status", "acertoId", "acertadoEm", "acerto", "acertoAssinado", "kitNovoEntregue", "reposicaoEntregue", "comissaoFixa", "entregaId"];
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// A REGRA (pura, testada em scripts/testar-reabrir-acerto.mjs): null = pode reabrir; senão {erro, status} com o motivo em português.
// reg = a_<id>, ax = ax_<id> (equipe), ke = ke_<kit>, cods = códigos da conta, diretoria = conta ADMIN sem código de representante.
export function motivoDeNaoReabrir(reg, ax, ke, cods, diretoria) {
  ax = ax || {};
  if (!diretoria && !cods.includes(String((reg && reg.repCod) || "").toUpperCase())) return { erro: "Este acerto não é seu.", status: 403 };
  if (ax.recebimento && (ax.recebimento.ok || ax.recebimento.inicioTs)) return { erro: "O agendamento já começou a conferir este acerto. Fale com o agendamento para desfazer.", status: 409 };
  if (ax.fin && Object.keys(ax.fin).length) return { erro: "O financeiro já conferiu este acerto. Fale com o financeiro para desfazer.", status: 409 };
  if ((reg.pagamentos || []).length) return { erro: "Este acerto já tem pagamento lançado. Fale com o financeiro para reabrir.", status: 409 };
  if (r2(reg.abatidoDivida) > 0 || r2(reg.garantiaUsada) > 0 || (Array.isArray(reg.creditosGarantiaUsados) && reg.creditosGarantiaUsados.length)) return { erro: "Este acerto usou dívida anterior ou crédito de garantia. Fale com o financeiro para reabrir.", status: 409 };
  if (vivo(ke) && (ke.kitNovoEntregue || ke.reposicaoEntregue)) return { erro: "O kit novo deste acerto já foi entregue. Fale com a empresa para reabrir.", status: 409 };
  return null;
}

// {ok:true, id} ou {erro, status}
export async function reabrirAcertoDaRep(kitIdBruto, eu) {
  const kitId = String(kitIdBruto || "").trim();
  if (!ID.test(kitId)) return { erro: "Kit inválido.", status: 400 };
  const cods = codigosDe(eu).map((c) => String(c).toUpperCase());
  const diretoria = !eu.repCod && eu.perfil === "ADMIN";
  const r = await emTransacao("rpf", async (cli) => {
    const at = await lerPrefixosCli(cli, "rpf", ["a_", "ax_"]);
    const chave = Object.keys(at).find((k) => k.startsWith("a_") && vivo(at[k]) && !at[k].cancelado && at[k].tipo === "acerto" && String(at[k].kitId) === kitId);
    if (!chave) return { erro: "Não achei um acerto aberto para este kit.", status: 404 };
    const reg = at[chave], id = chave.slice(2), ax = at["ax_" + id] || {};
    const ke = (await lerChaves("rpo", ["ke_" + kitId]))["ke_" + kitId];
    const nao = motivoDeNaoReabrir(reg, ax, ke, cods, diretoria);
    if (nao) return nao;
    const por = String(eu.nome || "").trim().split(/ +/)[0] || (cods[0] || "");
    await gravarItens("rpf", { [chave]: Object.assign({}, reg, { cancelado: { em: new Date().toISOString(), motivo: "Reaberto pela representante (" + por + ")", reaberto: true } }) }, "app", "rep-reabrir:" + (cods[0] || "dir"), cli);
    return { ok: true, id, rev: reg.rev };
  });
  if (!r.ok) return r;
  // o kit volta a "não atendido" (tira só as marcas do atendimento; pré-acerto, multas e remarcações ficam)
  const q = await lerChaves("rpo", ["ke_" + kitId]), atual = vivo(q["ke_" + kitId]) ? Object.assign({}, q["ke_" + kitId]) : {};
  CAMPOS_ATENDIMENTO.forEach((k) => { delete atual[k]; });
  await gravarItens("rpo", { ["ke_" + kitId]: atual }, "app", "rep-reabrir");
  // o rascunho do servidor volta a valer (a tela refaz o acerto e ele continua de onde parou se o celular apagar)
  try { await consulta("update sorelly.rascunho_rep set finalizado_em = null, encerrado_em = null, atualizado_em = now() where kit_id = $1", [kitId]); } catch (e) { /* tabela ainda não existe: sem rascunho a reabrir */ }
  return r;
}
