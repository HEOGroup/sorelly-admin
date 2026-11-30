// CHAVE PIX DA CONTA DIRECIONADA, PARA A CONTA DE REPRESENTANTE (30/11/2026, P0: "a chave Pix não aparece na calculadora").
// Causa: o cartão do app lê a chave NO NAVEGADOR (state.cp, state.px, state.saldosContas) e a conta de representante não recebe esses módulos (MODULOS_REP = rpo, rpf, pag...). A conta direcionada nunca virava chave.
// Aqui o servidor faz a MESMA leitura do Financeiro (lib/chave-da-parte.js: dadosDaConta), só para o pagamento da representante dona do kit e só depois que o Financeiro definiu e enviou a conta (partes da linha do pedido).
// Sem conta alternativa e sem chave de reserva: o que sai é exatamente a conta gravada pelo Direcionar na linha do pedido. Só leitura.
import { dadosDaConta } from "../apps/montagem/lib/chave-da-parte.js";
import { contasDefinidas, contasEnviadas } from "../apps/montagem/domain/atendimento-interno.js";

// linha do pedido (lancFin.linhas[i]) → {aguardando, contas:[{rotulo, valor, chave, tipo, empresa, numerario, banco, semChave}]}
// estado = {saldosContas, px, cp, ff, pf} (só leitura). Conta que o cadastro não acha volta com naoAchou:true (a tela avisa o financeiro; nunca inventa chave).
export function contasPixDaLinha(linha, estado) {
  if (!linha || linha.forma !== "pix") return { aguardando: false, contas: [], naoPix: true };
  if (!(contasDefinidas(linha) && contasEnviadas(linha))) return { aguardando: true, contas: [] };
  const contas = [];
  (linha.partes || []).forEach((p) => {
    String(p.descricao || "").split(" + ").forEach((rotulo) => {
      const d = dadosDaConta(estado, rotulo);
      const base = { rotulo, valor: (linha.partes || []).length === 1 ? Number(linha.valor) || 0 : Number(p.valor) || 0 };
      if (!d) contas.push({ ...base, naoAchou: true });
      else if (d.semChave) contas.push({ ...base, semChave: true, empresa: d.empresa || "", numerario: d.numerario || "" });
      else contas.push({ ...base, chave: d.chave, tipo: d.tipo || "", empresa: d.empresa || "", numerario: d.numerario || "", banco: d.banco || "" });
    });
  });
  return { aguardando: false, contas };
}
