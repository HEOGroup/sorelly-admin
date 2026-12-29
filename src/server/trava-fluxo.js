// TRAVA DO FLUXO DO ACERTO (22/12/2026, Marcus). O servidor repete as regras da tela (domain/fluxo-acerto.js, validarGravacao) sobre o que está GUARDADO, dentro da transação da gravação:
//   · só quem está com a conferência ou a bipagem conclui; assumir e transferir exigem o registro certo; ninguém registra em nome de outra pessoa;
//   · cada etapa só aceita registro de quem é do setor dela; desfazer é de quem concluiu ou da supervisão (23/12/2026);
//   · tela com cópia velha (não conhece o último registro) não apaga o que a outra fez: volta ao que está guardado, com aviso;
//   · não conclui etapa que não começou; não termina a conferência com dinheiro por confirmar;
//   · carimbos da sincronização (retDm, encDm, regHist, fatDm) nunca somem e nunca nascem na tela.
// Devolve os recusados: [{chave, valorBanco, motivo}]. O que passa pode voltar ajustado em doAdmin[chave].
import { BIPA_RETORNO_PADRAO, BLOCOS, papelDe } from "@/apps/montagem/domain/equipe";
import { supervisionaFluxo, temFin, validarGravacao } from "@/apps/montagem/domain/fluxo-acerto";

// quem é a pessoa para o fluxo. O grupo da conta vale sobre a lista de pessoas (igual à tela).
export function quemNoFluxo(eu) {
  const id = eu.pessoaId != null ? eu.pessoaId : eu.id, admin = eu.perfil === "ADMIN", n = Number(id);
  const g = eu.grupo || (Number.isInteger(n) ? papelDe(n) : ""), setores = eu.setores || [], bloco = (k) => BLOCOS[k].padrao.includes(g);
  const agenda = g === "agendamento" || setores.includes("agendamento");
  return { porId: id, nome: eu.nome || "", admin, sup: admin || supervisionaFluxo(eu.pessoaId), pode: { conf: agenda || bloco("conferir"), bip: agenda || g === "bipadora" || BIPA_RETORNO_PADRAO().includes(n), fat: bloco("conciliar") || setores.includes("financeiro") } };
}

export async function travaFluxo(cli, doAdmin, eu, overlay = {}) {
  const alvo = Object.keys(doAdmin).filter((k) => k.startsWith("ax_") && doAdmin[k] && doAdmin[k].recebimento), fora = [];
  if (!alvo.length) return fora;
  const r = await cli.query("select chave, valor from sorelly.estado_item where modulo = 'rpf' and chave = any($1::text[])", [alvo.concat(alvo.map((k) => "a_" + k.slice(3)))]);
  const g = {}; r.rows.forEach((x) => { g[x.chave] = x.valor; });
  const quem = quemNoFluxo(eu);
  for (const k of alvo) {
    const guardado = overlay[k] || g[k] || {}, base = g["a_" + k.slice(3)] || null, novo = doAdmin[k];
    const v = validarGravacao(guardado.recebimento || {}, novo.recebimento, { ...quem, finConciliado: temFin(guardado.fin) }, new Date().toISOString());
    let motivo = v.ok ? "" : v.motivo;
    if (!motivo && v.concluiuConf && base) { const din = (base.pagamentos || []).some((p) => p && p.forma === "dinheiro" && p.valor > 0), rec = novo.recebimento; if (din && !(rec.din && rec.din.ok)) motivo = "Confirme o dinheiro recebido antes de terminar a conferência."; }
    if (!motivo && v.concluiuBip && !(novo.recebimento.ok || (novo.recebimento.regHist && novo.recebimento.regHist.conferencia))) motivo = "Termine a conferência antes de concluir a bipagem.";
    if (motivo) { fora.push({ chave: k, valorBanco: guardado, motivo }); continue; }
    if (v.rec !== novo.recebimento) doAdmin[k] = Object.assign({}, novo, { recebimento: v.rec });
  }
  return fora;
}
