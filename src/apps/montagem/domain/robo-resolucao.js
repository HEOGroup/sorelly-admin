// Sorelly Admin · montagem — domain/robo-resolucao.js
// ROBÔ DE COMPROVANTES · RESOLUÇÃO EM ENSAIO (Marcus, 20/12/2026). Regras PURAS: não lê banco, não chama IA, não grava. Só monta o PLANO do que o robô faria em cada acerto.
// Reaproveita o que já existe e não amplia regra nenhuma: conferência = domain/comprovante-conferir.js (com o cadastro de beneficiários), correção de valor = domain/correcao-valor.js.
// O plano por acerto: corrigir valor comprovadamente errado, confirmar pagamento integralmente validado (inclusive Pix agrupado), finalizar o acerto resolvido e, no que sobra, o MOTIVO PRECISO e o grupo do problema.
// GRAVAÇÃO: aplicarResolucao devolve cópias; quem grava é o servidor, e o servidor NÃO chama esta peça enquanto o teste integrado com Negociações não terminar (cfg.resolver nasce desligado).
// Toda alteração feita pelo robô leva a marca `ia` ({em, por, origem:"ia", tipo, motivo, ...}) na parte e o histórico `iaHist`: é o que a tela usa para destacar. O autor é SEMPRE o robô (NOME_ROBO):
// quem pediu a execução fica em `acionadoPor`; conta, valor, confirmação e finalização do robô nunca são atribuídas ao dono nem a outro usuário.
// RODADA DIR-20261220 (21/12/2026): (1) linha de diferença de brinde com parte pendente NÃO é linha resolvida (a regra é a da tela: domain/atendimento-interno.js › statusLinhaFin);
// (2) finalizar regrava finalizadoTs (como o botão Conferir); (3) prestador não se confirma nem se finaliza só pelo comprovante; (4) dinheiro nunca pede imagem;
// (5) o plano só marca "resolve" depois de aplicar as próprias ações numa cópia e ver o acerto fechar; (6) cada ação diz o que depende da outra frente (`encaminhar`).
import { conferir } from "@/apps/montagem/domain/comprovante-conferir";
import { statusLinhaFin } from "@/apps/montagem/domain/atendimento-interno";
import { formaExigeComprovante } from "@/apps/montagem/domain/comprovante-vinculo";
import { opcoesConferir } from "@/apps/montagem/domain/beneficiarios-pix";
import { avaliarAuto, aplicarCorrecao, NOME_IA } from "@/apps/montagem/domain/correcao-valor";
import { arqDoComprovante, NOME_ROBO, rotulosOficiais } from "@/apps/montagem/domain/robo-comprovantes";

const cent = (v) => Math.round((Number(v) || 0) * 100);
const brl = (c) => "R$ " + (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compValido = (c) => !!c && !c.comprovanteIncorreto && !!arqDoComprovante(c);
const linhaPaga = (l) => !!l && l.tipo === "pagamento" && !l.isento && !l.desconto;
/** linha que conta para o acerto ficar conferido: a MESMA lista da tela do Direcionar (pagamento, diferença de brinde, ou qualquer linha com parte). */
const linhaDoAcerto = (l) => !!l && (l.tipo === "pagamento" || l.tipo === "brinde" || (l.partes || []).length > 0);
/**
 * linha resolvida = a regra da tela (lancamentoConferido): isenta, ou com as contas definidas e TODAS as partes confirmadas.
 * Até 20/12/2026 só a linha "pagamento" era olhada: a diferença de brinde com parte pendente passava por resolvida e o acerto era finalizado com uma parte sem confirmação.
 */
export const linhaResolvida = (l) => { if (!linhaDoAcerto(l)) return true; const st = statusLinhaFin(l); return st === "ok" || st === "isento"; };

// Grupo do problema (o que a pendência precisa para andar). A ordem é a da leitura do Marcus: primeiro o que o cadastro resolve, depois o que só ele decide.
export const GRUPOS = {
  sem_comprovante: "Sem comprovante anexado",
  sem_leitura: "Comprovante ainda não lido",
  beneficiario: "Beneficiário a vincular no cadastro",
  sem_conta: "Pagamento sem conta escolhida",
  conta: "Conta do pagamento diferente da conta do comprovante",
  marco: "Itaú Marco: falta a chave Pix para dizer se é PJ ou PF",
  valor: "Valor diferente, sem prova simples",
  valor_grupo: "Valor diferente em Pix agrupado ou dividido",
  duplicidade: "Mesmo comprovante ou mesma transação em outro pagamento",
  parcelas: "Parcelas diferentes",
  mesmo_titular: "Mesmo titular com mais de uma conta: falta a chave Pix ou a agência e a conta",
  referencia: "Conta escrita no pagamento diferente do destino guardado",
  prestador: "Prestador: o comprovante sozinho não confirma nem finaliza",
  brinde: "Diferença de brinde sem confirmação nem isenção",
  dinheiro: "Dinheiro sem confirmação de quem recebeu",
  revisao: "Comprovante que precisa de conferência humana",
};
const grupoDe = (r, vazia, corrMotivo) => {
  const t = (r.achados || []).map((a) => a.t).join(" | ");
  if (r.estado === "beneficiario_nao_cadastrado") return "beneficiario";
  if (r.estado === "duplicidade") return "duplicidade";
  if (r.estado === "parcelas_divergente") return "parcelas";
  if (r.estado === "valor_divergente") return /agrupado|dividido|fracionado|mesmo comprovante|junte o comprovante/i.test(corrMotivo || "") ? "valor_grupo" : "valor";
  if (/distingue Itaú Marco|conta pessoal do Marco|Titular Marco Antonio de Oliveira/i.test(t)) return "marco";
  if ((r.achados || []).some((a) => a.k === "ref")) return "referencia";
  if ((r.falta || []).length && /mais de uma conta/i.test(t)) return "mesmo_titular";
  if (r.estado === "conta_sugerida" || vazia) return "sem_conta";
  if (r.estado === "conta_divergente") return "conta";
  return "revisao";
};

/**
 * PAGAMENTO x DEVIDO (Marcus, 20/12/2026, rodada 3): a correção de valor vale para cima e para baixo quando o pagamento está provado pelo comprovante e só o valor diverge (avaliarAuto).
 * O DEVIDO nunca muda: vem do pedido (dp.aPagar) e fica como está. Venda, comissão e desconto não são tocados. O que muda é só o valor PAGO, que passa a ser o do comprovante.
 *   pago = devido  -> o valor informado estava errado; nada sobra.
 *   pago > devido  -> EXCEDENTE. Regra oficial do crédito de pagamento a mais (diretoria, 05/12/2026; domain/credito-acerto.js): o crédito NASCE da conta do acerto de origem
 *                     (pago confirmado − devido) e vale para o próximo acerto da mesma revendedora. Nada é guardado à parte: basta o pago certo, confirmado, com o devido preservado.
 *   pago < devido  -> SALDO. A diferença continua em aberto na conta do acerto (devido − pago). O robô não isenta, não desconta e não cria pagamento.
 * Só há conta de devido quando TODOS os pagamentos do lançamento têm pedido com o mesmo "a pagar" (um devido só) E a soma fecha com ele: a soma INFORMADA é o devido (a diferença do comprovante é excedente ou saldo)
 * ou a soma CORRIGIDA é o devido (o informado estava errado). Se nenhuma das duas fecha, o acerto tem outro componente fora deste lançamento (dinheiro, loja, outro pedido): devolve null e a correção segue sem classificar.
 * Devolve {devidoCent, pagoCent, excedenteCent, saldoCent, classe: "igual" | "excedente" | "saldo"} ou null.
 */
export function pagoXDevido(lf, dpDoPid, pid, paraCent) {
  const pagas = ((lf && lf.linhas) || []).filter(linhaPaga); if (!pagas.length || !pagas.some((l) => l.pid === pid)) return null;
  const devidos = pagas.map((l) => { const d = l.pid ? dpDoPid[l.pid] : null; return d && d.aPagar != null && Number(d.aPagar) > 0 ? cent(d.aPagar) : null; });
  if (devidos.some((d) => d == null) || devidos.some((d) => d !== devidos[0])) return null;
  const devidoCent = devidos[0], informadoCent = pagas.reduce((t, l) => t + cent(l.valor), 0), pagoCent = pagas.reduce((t, l) => t + (l.pid === pid ? paraCent : cent(l.valor)), 0);
  if (informadoCent !== devidoCent && pagoCent !== devidoCent) return null;
  return { devidoCent, pagoCent, excedenteCent: Math.max(0, pagoCent - devidoCent), saldoCent: Math.max(0, devidoCent - pagoCent), classe: pagoCent > devidoCent ? "excedente" : pagoCent < devidoCent ? "saldo" : "igual" };
}

/**
 * PLANO DE RESOLUÇÃO. lfs = {lf_<id>: lançamento}; dps = {dp_<id>: pedido} (para a correção de valor); leituras = {arquivo: {leitura}}; cp = módulo cp.
 * escopo(lf) opcional: quais lançamentos entram (padrão: todos os não conferidos). Nada é gravado.
 * Devolve {ensaio:true, acertos:[{lfKey, lfId, numero, nome, acoes, pendencias, resolve}], resumo:{acertos, resolvidos, comPendencia, confirmar, corrigir, finalizar, porGrupo:{grupo:{partes, acertos, valorCent}}}}.
 * acoes: {tipo:"conta", linha, parte, n, rotulo, arq} | {tipo:"corrigir_valor", linha, pid, dpId, deCent, paraCent, difCent, arq, motivo, classe, devidoCent, pagoCent, excedenteCent, saldoCent, destino, destinoTipo, destinoId, encaminhar}
 *        | {tipo:"confirmar", linha, parte, valorCent, arq, agrupado, grupoTotalCent, grupoPartes, motivo, destino, destinoTipo, destinoId, encaminhar} | {tipo:"finalizar"}.
 * AÇÃO ≠ ACERTO: um acerto resolvido costuma ter várias ações (corrigir + confirmar + finalizar). Nunca somar ações para contar acertos: use resumo.resolvidos.
 * encaminhar (só AVISA; quem aplica é a frente de Negociações): "credito" = pagou a mais, a diferença segue a regra oficial do crédito de pagamento a mais; "saldo" = pagou a menos, o saldo continua em aberto;
 *   "lancamento_fornecedor" = o valor corrigido é de Pix para fornecedor, prestador, familiar ou representante: o lançamento que este Pix gerou em Negociações guarda o valor antigo;
 *   "confirmacao_fora_da_empresa" = a confirmação é de pagamento que não entrou em conta da empresa (muda o que Negociações lê como confirmado).
 */
export function planejarResolucao({ lfs, dps, leituras, cp, escopo }) {
  const opc = opcoesConferir(cp), todos = Object.keys(lfs || {}).map((k) => ({ k, lf: lfs[k] })).filter((x) => x.lf && Array.isArray(x.lf.linhas));
  const alvo = todos.filter((x) => !x.lf.conferido && (!escopo || escopo(x.lf)));
  // grupo do comprovante = TODAS as partes que usam o arquivo, confirmadas ou não, de qualquer lançamento: é o que impede contar o mesmo recebimento duas vezes
  const grupos = {}, vistos = {}, dpDoPid = {};
  todos.forEach(({ k, lf }) => lf.linhas.forEach((l, li) => { if (!linhaPaga(l)) return; (l.partes || []).forEach((p, pj) => { const a = p && compValido(p.comprovante) ? arqDoComprovante(p.comprovante) : ""; if (a) (grupos[a] = grupos[a] || []).push({ id: k + ":" + li + ":" + pj, valorCent: cent(p.valor), ok: !!p.ok, lf: k, numero: lf.numeroAcerto || "" }); }); }));
  Object.keys(leituras || {}).forEach((a) => { const t = leituras[a] && leituras[a].leitura && leituras[a].leitura.txid; if (t) { const kk = String(t).replace(/\s/g, ""); (vistos[kk] = vistos[kk] || []).push(a); } });
  Object.keys(dps || {}).forEach((k) => { const d = dps[k]; if (d && d.pid && d.status !== "cancelado") dpDoPid[d.pid] = d; });
  const rotulos = rotulosOficiais(todos.map((x) => x.lf));   // texto oficial de cada conta Pix da empresa (o mais usado nos lançamentos)
  const resumo = { acertos: 0, resolvidos: 0, comPendencia: 0, confirmar: 0, corrigir: 0, conta: 0, finalizar: 0, corrigirMais: 0, corrigirMenos: 0, excedenteCent: 0, saldoCent: 0, negociacoes: 0, encaminhar: {}, porGrupo: {} }, acertos = [];
  alvo.forEach(({ k, lf }) => {
    const acoes = [], pendencias = [], resolvida = lf.linhas.map((l) => linhaResolvida(l));
    lf.linhas.forEach((l, li) => {
      if (!linhaPaga(l)) {
        // linha que não é pagamento a conferir (diferença de brinde, desconto, outro tipo): o robô NÃO confirma nem isenta. Se ela ainda não está resolvida pela regra da tela, o acerto não fecha e a pendência fica escrita.
        if (!resolvida[li]) pendencias.push(l.tipo === "brinde"
          ? { linha: li, parte: (l.partes || []).length ? 0 : -1, valorCent: cent(l.valor), grupo: "brinde", motivo: "Diferença de brinde de " + brl(cent(l.valor)) + " ainda sem confirmação nem isenção", resolver: "Confirme ou isente a diferença do brinde na tela. O robô não isenta." }
          : { linha: li, parte: -1, valorCent: cent(l.valor), grupo: "revisao", motivo: "Linha do acerto sem conferência (não é pagamento comum)", resolver: "Confira a linha na tela." });
        return;
      }
      let faltam = 0;
      if (!(l.partes || []).length) { pendencias.push({ linha: li, parte: -1, valorCent: cent(l.valor), grupo: "sem_conta", motivo: "Pagamento ainda sem conta definida", resolver: "Escolha a conta do pagamento." }); return; }
      (l.partes || []).forEach((p, pj) => {
        if (!p || p.ok) return; const valorCent = cent(p.valor), pend = (grupo, motivo, resolver) => { faltam++; pendencias.push({ linha: li, parte: pj, valorCent, grupo, motivo, resolver: resolver || "" }); };
        // DINHEIRO (regra de 19/12/2026): não exige comprovante e o robô nunca pede imagem. Quem diz que o dinheiro entrou é quem recebeu: o robô não confirma sem prova e não inventa pendência de anexo.
        if (!formaExigeComprovante(l.forma)) return pend("dinheiro", "Dinheiro: falta a confirmação de quem recebeu (não precisa de comprovante)", "Confirme o recebimento em dinheiro na tela.");
        if (p.pend === true) return pend("sem_conta", "Conta do pagamento ainda não confirmada pelo Financeiro", "Confirme a conta do pagamento.");
        if (!compValido(p.comprovante)) return pend("sem_comprovante", p.comprovante && p.comprovante.comprovanteIncorreto ? "Comprovante marcado como incorreto" : "Pagamento sem comprovante anexado", "Anexe o comprovante.");
        const arq = arqDoComprovante(p.comprovante), L = leituras && leituras[arq] && leituras[arq].leitura;
        if (!L) return pend("sem_leitura", "O robô ainda não leu este comprovante", "Aguarde a próxima leitura ou use Executar agora.");
        const g = grupos[arq] || [], vazia = !String(p.descricao || "").trim(), id = k + ":" + li + ":" + pj;
        // o mesmo arquivo em OUTRO acerto: o robô nunca decide sozinho qual dos dois recebeu (Pix agrupado que o robô confirma é o de partes do MESMO acerto)
        const fora = g.filter((x) => x.lf !== k);
        if (fora.length) return pend("duplicidade", "O mesmo comprovante está em outro acerto" + (fora[0].numero ? " (nº " + [...new Set(fora.map((x) => x.numero))].join(", ") + ")" : ""), "Confira de qual acerto é o comprovante. Se o Pix pagou os dois, confirme à mão.");
        // destinoId = referência estável do cadastro guardada na parte (quando existe); data = a da operação (a do comprovante vale antes, dentro do motor)
        const adm = { id, valorCent, forma: l.forma, descricao: String(p.descricao || ""), destinoId: p.destinoId || "", parcelas: Number(p.parcelas || l.parcelas) || 0, arq, data: String(p.dataPagamento || l.data || "").slice(0, 10) };
        const r = conferir(adm, L, g, vistos, opc), txt = (r.achados || []).map((a) => a.t), agrup = g.length > 1;
        // para onde o dinheiro foi: conta da empresa (CNPJ) ou o destino do cadastro (fornecedor, prestador, familiar, representante). Só informa; quem aplica o efeito fora da empresa é a frente de Negociações.
        const destDe = (x) => { const d = x.admDestino || null, tipo = d ? d.tipo || "" : (x.contas || []).length || x.contaSug ? "CNPJ" : ""; return { destino: x.benef ? x.benef.dono || "" : d && d.tipo !== "CNPJ" ? d.nome || "" : "", destinoTipo: tipo, destinoId: d ? d.id || "" : "" }; };
        const confirmar = (extra, x) => { const dd = destDe(x || r); acoes.push(Object.assign({ tipo: "confirmar", linha: li, parte: pj, valorCent, arq, agrupado: agrup, grupoPartes: g.length, grupoTotalCent: g.reduce((t, y) => t + y.valorCent, 0), motivo: txt.join(" | ") }, dd, { encaminhar: dd.destinoTipo && dd.destinoTipo !== "CNPJ" ? ["confirmacao_fora_da_empresa"] : [] }, extra || {})); };
        // PRESTADOR (Marcus): exige vínculo com a obrigação e regra de finalização própria. O comprovante sozinho não liquida a dívida: o robô não corrige, não confirma e não finaliza; só diz o que achou.
        const ehPrestador = (x) => !!(x.admDestino && x.admDestino.tipo === "PRESTADOR");
        const pendPrestador = (x, comValor) => pend("prestador", "Pagamento a prestador (" + (x.admDestino.nome || "prestador") + "): " + (comValor ? "com o valor do comprovante, " : "") + "o comprovante confere, mas ele sozinho não confirma nem finaliza", "Vincule o pagamento à obrigação do prestador e confirme pela regra do prestador.");
        if (r.estado === "compativel") {
          if (ehPrestador(r)) return pendPrestador(r, false);
          // Pix agrupado: só confirma quando TODAS as partes do comprovante estão no plano ou já confirmadas (o motor já provou que a soma fecha com o comprovante)
          return confirmar();
        }
        // pagamento SEM conta e o comprovante é de UMA conta da empresa: preenche a conta (a mesma regra do robô de contas) e, se com ela tudo confere, confirma. Conta já escolhida por pessoa nunca é trocada.
        if (r.estado === "conta_sugerida" && vazia && r.contaSug && rotulos[r.contaSug] && !agrup && l.forma === "pix") {
          const r2 = conferir(Object.assign({}, adm, { descricao: rotulos[r.contaSug] }), L, g, vistos, opc);
          if (r2.estado === "compativel") { acoes.push({ tipo: "conta", linha: li, parte: pj, arq, n: r.contaSug, rotulo: rotulos[r.contaSug], motivo: txt.join(" | ") }); return confirmar({ depoisDaConta: true, motivo: (r2.achados || []).map((x) => x.t).join(" | ") || "Conta da empresa, valor e parcelas conferem" }, r2); }
        }
        if (r.estado === "valor_divergente") {
          const c = avaliarAuto({ lf, pid: l.pid, dp: dpDoPid[l.pid] || null, leitura: L, arq, grupoQtd: g.length, vistos, opc });
          if (c.ok && ehPrestador(r)) return pendPrestador(r, true);
          if (c.ok) {
            const dif = c.paraCent - c.de, x = pagoXDevido(lf, dpDoPid, l.pid, c.paraCent);
            const porque = !x ? "Valor informado " + brl(c.de) + "; comprovante " + brl(c.paraCent)
              : x.classe === "excedente" ? "Pagou " + brl(x.excedenteCent) + " a mais que o valor devido do acerto (" + brl(x.devidoCent) + "). O devido não muda; o excedente é crédito de pagamento a mais"
              : x.classe === "saldo" ? "Pagou " + brl(x.saldoCent) + " a menos que o valor devido do acerto (" + brl(x.devidoCent) + "). O saldo continua em aberto"
              : "Valor informado " + brl(c.de) + "; o comprovante é do valor devido do acerto (" + brl(x.devidoCent) + ")";
            // destino fora das contas da empresa (fornecedor, prestador, familiar): o pagamento que este Pix gerou em Negociações guarda o valor antigo. O robô só avisa (ponto de integração); quem acerta o saldo é a outra frente.
            const comValor = conferir(Object.assign({}, adm, { valorCent: c.paraCent }), L, [], vistos, opc), dd = destDe(comValor), destino = dd.destino, dpX = dpDoPid[l.pid] || null;
            // encaminhar: só AVISA a outra frente. O crédito do pagamento a mais e o saldo do pagamento a menos nascem da conta do acerto (devido preservado); o lançamento do fornecedor é de Negociações.
            const encaminhar = [].concat(x && x.classe === "excedente" ? ["credito"] : [], x && x.classe === "saldo" ? ["saldo"] : [], destino ? ["lancamento_fornecedor"] : []);
            acoes.push(Object.assign({ tipo: "corrigir_valor", linha: li, pid: l.pid, dpId: dpX ? dpX.id || "" : "", deCent: c.de, paraCent: c.paraCent, difCent: dif, arq, motivo: porque, classe: x ? x.classe : "", destino, destinoTipo: dd.destinoTipo, destinoId: dd.destinoId, encaminhar }, x ? { devidoCent: x.devidoCent, pagoCent: x.pagoCent, excedenteCent: x.excedenteCent, saldoCent: x.saldoCent } : {}));
            return confirmar({ valorCent: c.paraCent, depoisDaCorrecao: true, motivo: "Com o valor do comprovante, conta, beneficiário e parcelas conferem" }, comValor);
          }
          return pend(grupoDe(r, vazia, c.motivo), (txt[0] || "Valor diferente") + ". " + c.motivo, r.resolver);
        }
        return pend(grupoDe(r, vazia), txt.filter((t) => !/^Comprovante cobre/.test(t))[0] || txt[0] || r.rotulo || r.estado, r.resolver);
      });
      if (!faltam && (l.partes || []).length) resolvida[li] = true; else resolvida[li] = false;
    });
    // Pix agrupado: se uma parte do mesmo comprovante ficou pendente NESTE plano, as outras não se confirmam sozinhas
    const pendArq = {}; pendencias.forEach((p) => { const pt = (lf.linhas[p.linha].partes || [])[p.parte], a = pt && compValido(pt.comprovante) ? arqDoComprovante(pt.comprovante) : ""; if (a) pendArq[a] = 1; });
    for (let i = acoes.length - 1; i >= 0; i--) { const a = acoes[i]; if (a.tipo === "confirmar" && a.agrupado && pendArq[a.arq]) { acoes.splice(i, 1); resolvida[a.linha] = false; pendencias.push({ linha: a.linha, parte: a.parte, valorCent: a.valorCent, grupo: "valor_grupo", motivo: "Outra parte do mesmo comprovante ainda tem pendência", resolver: "Resolva a outra parte: o comprovante se confirma inteiro." }); } }
    let resolve = lf.linhas.length > 0 && resolvida.every(Boolean) && !pendencias.length;
    if (!lf.linhas.length) return;
    if (resolve) {
      // PROVA DO PRÓPRIO PLANO: aplica as ações numa cópia e só marca "resolve" se o acerto fecha de verdade pela regra da tela. Uma parte pendente nunca some por causa da confirmação de outra.
      const dpsLf = {}; acoes.forEach((a) => { if (a.tipo === "corrigir_valor" && dpDoPid[a.pid]) dpsLf[a.pid] = dpDoPid[a.pid]; });
      const prova = aplicarResolucao(lf, dpsLf, acoes.concat([{ tipo: "finalizar" }]), { agora: 0 });
      if (prova.lf.conferido === true && !prova.puladas.length) acoes.push({ tipo: "finalizar" });
      else { resolve = false; const pm = prova.puladas[0]; pendencias.push({ linha: pm && pm.linha != null ? pm.linha : -1, parte: pm && pm.parte != null ? pm.parte : -1, valorCent: 0, grupo: "revisao", motivo: "O acerto não fecha depois das ações do robô: " + ((pm && pm.motivo) || "há linha sem confirmação"), resolver: "Confira as contas e as partes do acerto na tela." }); }
    }
    resumo.acertos++; if (resolve) resumo.resolvidos++; if (pendencias.length) resumo.comPendencia++;
    acoes.forEach((a) => { if (a.tipo === "confirmar") resumo.confirmar++; else if (a.tipo === "corrigir_valor") { resumo.corrigir++; if (a.difCent > 0) resumo.corrigirMais++; else resumo.corrigirMenos++; resumo.excedenteCent += a.excedenteCent || 0; resumo.saldoCent += a.saldoCent || 0; if (a.destino) resumo.negociacoes++; } else if (a.tipo === "conta") resumo.conta++; else resumo.finalizar++;
      (a.encaminhar || []).forEach((e) => { resumo.encaminhar[e] = (resumo.encaminhar[e] || 0) + 1; }); });
    const vistosG = {}; pendencias.forEach((p) => { const o = (resumo.porGrupo[p.grupo] = resumo.porGrupo[p.grupo] || { partes: 0, acertos: 0, valorCent: 0 }); o.partes++; o.valorCent += p.valorCent; if (!vistosG[p.grupo]) { vistosG[p.grupo] = 1; o.acertos++; } });
    const cor = acoes.filter((a) => a.tipo === "corrigir_valor"), exc = cor.reduce((t, a) => Math.max(t, a.excedenteCent || 0), 0), sal = cor.reduce((t, a) => Math.max(t, a.saldoCent || 0), 0);   // o excedente e o saldo são do ACERTO (um devido só): não se somam por pagamento
    acertos.push({ lfKey: k, lfId: lf.id, numero: lf.numeroAcerto || "", nome: lf.nome || "", acoes, pendencias, resolve, excedenteCent: exc, saldoCent: sal });
  });
  return { ensaio: true, acertos, resumo };
}

/**
 * Aplica o plano de UM acerto sobre CÓPIAS (lf e os dp_ dos pagamentos corrigidos). Não grava: devolve {lf, dps:{pid: dp}, feitas, puladas, auditorias}.
 * Confere de novo antes de cada ação (pagamento mudou desde o plano = pula). Confirmação do robô é operacional: não é conciliação bancária nem baixa na DevMaster.
 */
export function aplicarResolucao(lf, dps, acoes, { agora, por }) {
  let novo = JSON.parse(JSON.stringify(lf));   // performance-ok: um lançamento por vez, no servidor
  // AUTORIA: o que o robô faz é do robô. `por` é só quem ACIONOU a execução (fica em acionadoPor); nunca vira o autor da conta, do valor, da confirmação nem da finalização.
  const quem = NOME_ROBO, acionadoPor = por && por !== NOME_ROBO ? String(por) : "", feitas = [], puladas = [], outDp = {}, auditorias = [], pula = (a, motivo) => puladas.push(Object.assign({}, a, { motivo }));
  const marca = (tipo, extra) => Object.assign({ em: agora, por: quem, origem: "ia", tipo }, acionadoPor ? { acionadoPor } : {}, extra || {});
  // histórico: nunca reescreve o que já estava. Marca antiga (de execução anterior, sem histórico) entra primeiro, para não se perder quando `ia` passa a mostrar a ação nova.
  const velhas = new Map(), guardaVelha = (alvo) => { if (!velhas.has(alvo)) velhas.set(alvo, alvo.ia && alvo.ia.em !== agora && !Array.isArray(alvo.iaHist) ? Object.assign({}, alvo.ia) : null); };
  const hist = (alvo, m) => { const v = velhas.get(alvo); alvo.iaHist = (Array.isArray(alvo.iaHist) ? alvo.iaHist : v ? [v] : []).concat([m]); };
  if (novo.conferido) return { lf, dps: {}, feitas, puladas: (acoes || []).map((a) => Object.assign({}, a, { motivo: "Acerto já conferido" })), auditorias };
  (acoes || []).filter((a) => a.tipo === "corrigir_valor").forEach((a) => {
    const l = novo.linhas[a.linha]; if (!l || l.pid !== a.pid || cent(l.valor) !== a.deCent) return pula(a, "Pagamento mudou");
    const dp0 = (dps && dps[a.pid]) || outDp[a.pid] || null;
    if (a.devidoCent != null && (!dp0 || dp0.aPagar == null || cent(dp0.aPagar) !== a.devidoCent)) return pula(a, "O valor devido do acerto mudou desde o plano");   // o excedente e o saldo foram calculados sobre este devido
    const r = aplicarCorrecao(novo, dp0, { pid: a.pid, paraCent: a.paraCent, origem: "ia", por: NOME_IA, motivo: a.motivo, lidoCent: a.paraCent, comp: a.arq, ts: agora });
    if (!r.ok || r.igual) return pula(a, r.erro || "Valor já está certo");
    if (r.dp && dp0 && r.dp.aPagar !== dp0.aPagar) return pula(a, "A correção mudaria o valor devido");   // o devido é do acerto: correção de pagamento nunca mexe nele
    novo = r.lf; if (r.dp) outDp[a.pid] = r.dp; if (r.aud) auditorias.push(r.aud);
    const p = novo.linhas[a.linha].partes[0]; guardaVelha(p); p.ia = marca("valor", { deCent: a.deCent, paraCent: a.paraCent, arq: a.arq, motivo: a.motivo });
    if (a.devidoCent != null) Object.assign(p.ia, { devidoCent: a.devidoCent, excedenteCent: a.excedenteCent || 0, saldoCent: a.saldoCent || 0 });   // só informa (a tela mostra): o crédito nasce da conta do acerto e o saldo fica na conta do acerto
    hist(p, Object.assign({}, p.ia)); feitas.push(a);
  });
  (acoes || []).filter((a) => a.tipo === "conta").forEach((a) => {
    const l = novo.linhas[a.linha], p = l && l.partes && l.partes[a.parte];
    if (!p || p.ok || arqDoComprovante(p.comprovante) !== a.arq) return pula(a, "Pagamento mudou");
    if (String(p.descricao || "").trim()) return pula(a, "Conta já escolhida");
    guardaVelha(p); p.descricao = a.rotulo; p.iaConta = { em: agora, por: quem, n: a.n, arq: a.arq }; p.ia = marca("conta", { arq: a.arq, conta: a.rotulo, motivo: a.motivo || "Conta da empresa identificada pelo comprovante" });
    hist(p, Object.assign({}, p.ia)); feitas.push(a);
  });
  (acoes || []).filter((a) => a.tipo === "confirmar").forEach((a) => {
    const l = novo.linhas[a.linha], p = l && l.partes && l.partes[a.parte];
    if (!p || p.ok || arqDoComprovante(p.comprovante) !== a.arq || cent(p.valor) !== a.valorCent) return pula(a, "Pagamento mudou");
    p.ok = true; p.confPor = quem; p.confEm = agora; p.confOrigem = "robo";
    p.confIa = { estado: "compativel", achados: String(a.motivo || "").split(" | ").filter(Boolean), agrupado: !!a.agrupado, grupoTotalCent: a.agrupado ? a.grupoTotalCent : null, grupoPartes: a.agrupado ? a.grupoPartes : null };
    guardaVelha(p); const daRodada = p.ia && p.ia.em === agora && p.ia.por === quem && (p.ia.tipo === "valor" || p.ia.tipo === "conta") ? p.ia : null;   // só junta com a marca desta mesma execução; marca antiga fica no histórico
    p.ia = Object.assign({}, daRodada || {}, marca(daRodada ? daRodada.tipo + "+confirmacao" : "confirmacao", { arq: a.arq }), daRodada ? {} : { motivo: String(a.motivo || "") });
    hist(p, marca("confirmacao", { arq: a.arq, valorCent: a.valorCent, motivo: String(a.motivo || "") })); feitas.push(a);
  });
  (acoes || []).filter((a) => a.tipo === "finalizar").forEach((a) => {
    if (!novo.linhas.length || !novo.linhas.every(linhaResolvida)) return pula(a, "Há pagamento sem confirmação");
    // MESMO CAMINHO DO BOTÃO CONFERIR (DirecionarPix.js: etapaComprovantes + finalizado + finalizadoTs de AGORA; viaConfere só quando o acerto ainda não estava finalizado).
    // finalizadoTs é o que ordena e filtra o bloco Confirmados: sem regravar, o acerto confirmado hoje aparecia na data antiga (ou fora do período). O valor anterior fica guardado na marca.
    guardaVelha(novo); const tsAntes = novo.finalizado ? (novo.finalizadoTs == null ? null : novo.finalizadoTs) : undefined;
    if (!novo.finalizado) novo.viaConfere = true;
    novo.finalizado = true; novo.finalizadoTs = agora; novo.etapaComprovantes = true;
    novo.conferido = true; novo.conferidoPor = quem; novo.ia = marca("finalizacao", Object.assign({ motivo: "Todos os pagamentos do acerto estão confirmados" }, tsAntes !== undefined ? { finalizadoTsAntes: tsAntes } : {}));
    const marcas = novo.linhas.map((l) => ((l.partes || [])[0] || {}).ia).filter((m) => m && m.devidoCent != null), exc = marcas.reduce((t, m) => Math.max(t, m.excedenteCent || 0), 0), sal = marcas.reduce((t, m) => Math.max(t, m.saldoCent || 0), 0);
    if (exc) novo.ia.excedenteCent = exc; if (sal) novo.ia.saldoCent = sal;
    hist(novo, Object.assign({}, novo.ia)); feitas.push(a);
  });
  return { lf: novo, dps: outDp, feitas, puladas, auditorias };
}
