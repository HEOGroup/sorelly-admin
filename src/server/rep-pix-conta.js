// CHAVE PIX DA CONTA DIRECIONADA, PARA A CONTA DE REPRESENTANTE (30/11/2026, P0: "a chave Pix não aparece na calculadora").
// Causa: o cartão do app lê a chave NO NAVEGADOR (state.cp, state.px, state.saldosContas) e a conta de representante não recebe esses módulos (MODULOS_REP = rpo, rpf, pag...). A conta direcionada nunca virava chave.
// Aqui o servidor faz a MESMA leitura do Financeiro (lib/chave-da-parte.js: dadosDaConta), só para o pagamento da representante dona do kit e só depois que o Financeiro definiu e enviou a conta (partes da linha do pedido).
// Sem conta alternativa e sem chave de reserva: o que sai é exatamente a conta gravada pelo Direcionar na linha do pedido. Só leitura.
import { dadosDaConta } from "../apps/montagem/lib/chave-da-parte.js";
import { pagamentoPublico } from "../apps/montagem/lib/pagamento-publico.js";
import { contasDefinidas, contasEnviadas } from "../apps/montagem/domain/atendimento-interno.js";

// MÓDULOS DO BANCO → ESTADO (30/11/2026, auditoria): o módulo sc guarda {saldosContas:{blocos, contas...}} (reducer.js, chave "sc"). A 0.21.297 passava o módulo inteiro como saldosContas
// e NENHUMA conta da empresa resolvia (50 de 110 pagamentos Pix reais ficavam "sem chave"). Esta função é a única que monta o estado da rota, e o teste confere com o formato real do banco.
export function estadoDosModulos(m) {
  const x = m || {};
  return { saldosContas: (x.sc && x.sc.saldosContas) || {}, px: x.px || {}, cp: x.cp || {}, ff: x.ff || {}, pf: x.pf || {} };
}

// CONTA DA FAMÍLIA (30/11/2026, auditoria; 11/12/2026: a regra saiu daqui para lib/conta-escolhida.js e passou a valer também na tela).
// O Direcionar grava "Sócio · Conta" (ex.: "Marcus · Conta Rebel Mode"). Vale só a conta escolhida: a ficha ligada na conta, a chave da própria conta, a do prestador ligado a ela
// ou a única ficha da mesma pessoa no mesmo banco. Sem isso: "sem chave" (o financeiro cadastra), nunca a chave de outra conta. dadosDaConta já aplica essa regra.

// linha do pedido (lancFin.linhas[i]) → {aguardando, contas:[{rotulo, valor, titulo, empresa (titular), banco, tipo, chave (formatada), numerario (sim/não), semChave}]}
// estado = {saldosContas, px, cp, ff, pf} (só leitura). Conta que o cadastro não acha volta com naoAchou:true (a tela avisa o financeiro; nunca inventa chave).
export function contasPixDaLinha(linha, estado) {
  if (!linha || linha.forma !== "pix") return { aguardando: false, contas: [], naoPix: true };
  if (!(contasDefinidas(linha) && contasEnviadas(linha))) return { aguardando: true, contas: [] };
  const contas = [];
  (linha.partes || []).forEach((p) => {
    const rotulos = String(p.descricao || "").split(" + "), ref = rotulos.length === 1 ? p : null;   // 11/12/2026: a parte nova leva a identidade da conta e a instrução definida (contaId, pix)
    rotulos.forEach((rotulo) => {
      const d = dadosDaConta(estado || {}, rotulo, ref);
      const base = { rotulo, valor: (linha.partes || []).length === 1 ? Number(linha.valor) || 0 : Number(p.valor) || 0 };
      if (!d) contas.push({ ...base, naoAchou: true });
      else if (d.semChave) contas.push({ ...base, semChave: true });
      else {   // 17/12/2026 (Marcus): só sai o que a revendedora pode ver (lib/pagamento-publico.js). O numerário vira sim ou não: o código e o nome ficam no servidor.
        const pub = pagamentoPublico(estado || {}, d, ref);
        contas.push({ ...base, chave: pub.chave, chaveBruta: pub.chaveBruta, tipo: pub.tipo, titulo: pub.titulo, empresa: pub.beneficiario, banco: pub.banco, numerario: !!d.numerario });
      }
    });
  });
  return { aguardando: false, contas };
}
