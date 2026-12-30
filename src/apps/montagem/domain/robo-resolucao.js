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
// PRESTADOR DA EMPRESA (Marcus, 29/12/2026, vale sobre o item 3 acima): com o lançamento que o próprio Pix gerou em Negociações JÁ CONFERIDO (vínculo oficial: pf.lancamentos, origemPix + lf),
// do mesmo prestador e do mesmo valor, o robô confirma a parte. Não cria repasse, não lança baixa e não abate de novo: o abatimento já existe. Sem esse vínculo, e para o prestador da família, vale o item 3.
import { conferir, normalizar, contasDoAdmin, quemRecebeu } from "@/apps/montagem/domain/comprovante-conferir";
import { aplicarEdicaoAcerto, trocarContaParte, parteEditavel } from "@/apps/montagem/domain/edicao-acerto";
import { statusLinhaFin } from "@/apps/montagem/domain/atendimento-interno";
import { formaExigeComprovante } from "@/apps/montagem/domain/comprovante-vinculo";
import { opcoesConferir, destinoDaDescricao } from "@/apps/montagem/domain/beneficiarios-pix";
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
const ORIGEM_DP = /^(.+)#(\d+)(?:~(\d+))?$/;   // origem do lançamento de Negociações: "<pedido do Direcionar>#<divisão>" e, em fatia de ciclo, "~k"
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

// PIX ÚNICO LANÇADO EM VÁRIAS LINHAS (Marcus, 29/12/2026): o acerto é lido inteiro. Um Pix real que virou dois ou mais lançamentos é juntado pela função oficial (Editar acerto).
// Dois Pix verdadeiros (transações diferentes) nunca se juntam. Confirmação feita por pessoa, parte conciliada e comprovante usado em outro acerto impedem a junção.
const txDe = (leituras, arq) => { const L = leituras && leituras[arq] && leituras[arq].leitura, t = L && normalizar(L).txid; return t ? "tx:" + String(t).replace(/\s/g, "") : "arq:" + arq; };
const conciliada = (p) => !!(p && p.conc && (p.conc.em || p.conc === true));
const soDoRobo = (p) => !p.ok || p.confOrigem === "robo";
const PIX_JUNTOU = "Pagamentos agrupados pela IA";
/** Grupos de partes Pix do MESMO lançamento pagas por um único Pix. usos = {transação: quantas partes de QUALQUER lançamento a usam}. */
export function pixDividido(lf, leituras, usos) {
  const ps = [];
  ((lf && lf.linhas) || []).forEach((l, li) => { if (!linhaPaga(l) || l.forma !== "pix") return; (l.partes || []).forEach((p, pj) => { if (!p || conciliada(p) || !soDoRobo(p)) return; const arq = compValido(p.comprovante) ? arqDoComprovante(p.comprovante) : "";
    ps.push({ linha: li, parte: pj, pid: String(l.pid || ""), valorCent: cent(p.valor), arq, tx: arq ? txDe(leituras, arq) : "", ok: !!p.ok, temComp: !!p.comprovante, descricao: String(p.descricao || ""), destinoId: p.destinoId || "", data: String(p.dataPagamento || l.data || "").slice(0, 10) }); }); });
  if (ps.length < 2) return [];
  const lido = (arq) => { const L = leituras && leituras[arq] && leituras[arq].leitura; if (!L) return 0; const N = normalizar(L); return N.legivel && N.modalidade === "pix" && (!N.situacao || N.situacao === "aprovado") ? N.valorCent : 0; };
  const out = [], usada = new Set(), monta = (partes, arq) => { partes.forEach((x) => usada.add(x)); out.push({ partes, arq, totalCent: partes.reduce((t, x) => t + x.valorCent, 0) }); };
  // 1) a mesma transação (ou o mesmo arquivo) em duas ou mais partes, e o valor lido é a soma delas
  const porTx = {}; ps.forEach((x) => { if (x.tx) (porTx[x.tx] = porTx[x.tx] || []).push(x); });
  Object.keys(porTx).forEach((t) => { const g = porTx[t]; if (g.length < 2 || (usos && usos[t] > g.length)) return; const v = lido(g[0].arq); if (v && g.every((x) => lido(x.arq) === v) && g.reduce((s, x) => s + x.valorCent, 0) === v) monta(g, g[0].arq); });
  // 2) um comprovante maior que a parte dele, e a sobra é exatamente UMA combinação de partes sem comprovante, na mesma conta ou sem conta
  ps.forEach((x) => { if (usada.has(x) || !x.arq || (usos && usos[x.tx] > 1)) return; const v = lido(x.arq), sobra = v - x.valorCent; if (!(sobra > 0)) return;
    const livres = ps.filter((y) => y !== x && !usada.has(y) && !y.temComp && !y.ok && (!y.descricao || y.descricao === x.descricao)).slice(0, 8), achadas = [];
    for (let m = 1; m < 1 << livres.length; m++) { const c = livres.filter((_, i) => m & (1 << i)); if (c.reduce((s, y) => s + y.valorCent, 0) === sobra) achadas.push(c); }
    if (achadas.length === 1) monta([x].concat(achadas[0]), x.arq); });
  return out;
}

/**
 * JUNTAR pela função oficial do Editar acerto, sobre CÓPIAS. Só desfaz confirmação do PRÓPRIO robô, junta e confirma de novo. Devolve {ok, lf, dps:{pid}} ou {ok:false, erro}.
 * Não cria valor corrigido (junção não é correção): o registro é "Pagamentos agrupados pela IA" na parte e no histórico do acerto.
 */
export function juntarPagamentos(lf, dps, a, { agora, acionadoPor }) {
  const nao = (erro) => ({ ok: false, erro }), base = JSON.parse(JSON.stringify(lf)), chaves = new Set();   // performance-ok: um lançamento por vez
  for (const x of a.partes) {
    const l = base.linhas[x.linha], p = l && l.partes && l.partes[x.parte];
    if (!p || String(l.pid || "") !== x.pid || cent(p.valor) !== x.valorCent || (x.arq && arqDoComprovante(p.comprovante) !== x.arq)) return nao("Pagamento mudou");
    if (conciliada(p) || !soDoRobo(p)) return nao("Parte conciliada ou confirmada por pessoa");
    if (!l.pid && Object.keys(dps || {}).length) return nao("Acerto sem código de pagamento com pedido no Direcionar: juntar pela tela");
    ["ok", "confPor", "confEm", "confTs", "confOrigem", "confId", "confPessoaId", "confIa"].forEach((c) => delete p[c]); chaves.add(x.linha + "|" + x.parte);
  }
  base.conferido = false;
  const titulo = a.sub ? a.titulo : PIX_JUNTOU;   // sub (29/12/2026): a mesma edição oficial corrige as parcelas ("parcelas") ou põe a conta do fornecedor provado ("conta") em UM pagamento
  const linhas = [{ de: a.partes.map((x) => ({ i: x.linha, j: x.parte })), forma: a.forma || "pix", parcelas: a.parcelas || 1, valorCent: a.valorCent, conta: a.conta || null }];
  base.linhas.forEach((l, i) => (l && Array.isArray(l.partes) ? l.partes : []).forEach((p, j) => { if (!chaves.has(i + "|" + j) && parteEditavel(base, i, j)) linhas.push({ manter: true, de: [{ i, j }] }); }));
  const r = aplicarEdicaoAcerto(base, dps || {}, { linhas }, { por: NOME_ROBO, ts: agora });
  if (!r.ok || r.igual) return nao(r.erro || "A edição não mudou nada");
  const i0 = r.mapa[a.partes[0].linha]; if (i0 == null) return nao("O pagamento principal saiu do acerto");
  const antigaL = base.linhas[a.partes[0].linha], nl = Object.assign({}, r.lf.linhas[i0]);
  if (antigaL.corr) nl.corr = antigaL.corr; else delete nl.corr;
  const pj = nl.partes.findIndex((p) => cent(p.valor) === a.valorCent && arqDoComprovante(p.comprovante) === a.arq); if (pj < 0) return nao("O pagamento juntado não apareceu");
  const marca = Object.assign({ em: agora, por: NOME_ROBO, origem: "ia", tipo: a.sub || "juntar", motivo: titulo, arq: a.arq, valorCent: a.valorCent, antes: a.partes.map((x) => ({ pid: x.pid, valorCent: x.valorCent })) }, acionadoPor ? { acionadoPor } : {});
  const p0 = Object.assign({}, nl.partes[pj], { ok: true, confPor: NOME_ROBO, confEm: agora, confOrigem: "robo", confIa: { estado: "compativel", achados: [a.motivo], agrupado: false, grupoTotalCent: null, grupoPartes: null }, ia: marca });
  p0.iaHist = (p0.iaHist || []).concat([marca]); if (a.rotulo && a.rotulo !== p0.descricao) { p0.iaConta = { em: agora, por: NOME_ROBO, arq: a.arq }; if (p0.descricao) { p0.contaHist = (p0.contaHist || []).concat([{ ts: agora, por: NOME_ROBO, de: p0.descricao, para: a.rotulo, onde: titulo }]); if (!("contaOriginal" in p0)) p0.contaOriginal = p0.descricao; } p0.descricao = a.rotulo; }
  nl.partes = nl.partes.map((p, k) => (k === pj ? p0 : p));
  const nlf = Object.assign({}, r.lf, { linhas: r.lf.linhas.map((l, k) => (k === i0 ? nl : l)) });
  const h = nlf.edAcerto.hist.slice(); h[h.length - 1] = Object.assign({}, h[h.length - 1], { resumo: [titulo].concat(h[h.length - 1].resumo || []) }); nlf.edAcerto = Object.assign({}, nlf.edAcerto, { hist: h });
  const ndps = {}; Object.keys(r.dps || {}).forEach((pid) => { const d = Object.assign({}, r.dps[pid]), ant = dps[pid]; if (pid === nl.pid) { if (ant && ant.corr) d.corr = ant.corr; else delete d.corr; } ndps[pid] = d; });
  return { ok: true, lf: nlf, dps: ndps };
}

/**
 * PLANO DE RESOLUÇÃO. lfs = {lf_<id>: lançamento}; dps = {dp_<id>: pedido} (para a correção de valor); leituras = {arquivo: {leitura}}; cp = módulo cp.
 * escopo(lf) opcional: quais lançamentos entram (padrão: todos os não conferidos). Nada é gravado.
 * revisar = true: entram também os acertos finalizados pelo PRÓPRIO robô, só para juntar o Pix dividido.
 * Devolve {ensaio:true, acertos:[{lfKey, lfId, numero, nome, acoes, pendencias, resolve}], resumo:{acertos, resolvidos, comPendencia, confirmar, corrigir, finalizar, porGrupo:{grupo:{partes, acertos, valorCent}}}}.
 * acoes: {tipo:"conta", linha, parte, n, rotulo, arq} | {tipo:"corrigir_valor", linha, pid, dpId, deCent, paraCent, difCent, arq, motivo, classe, devidoCent, pagoCent, excedenteCent, saldoCent, destino, destinoTipo, destinoId, encaminhar}
 *        | {tipo:"confirmar", linha, parte, valorCent, arq, agrupado, grupoTotalCent, grupoPartes, motivo, destino, destinoTipo, destinoId, encaminhar} | {tipo:"finalizar"}.
 * AÇÃO ≠ ACERTO: um acerto resolvido costuma ter várias ações (corrigir + confirmar + finalizar). Nunca somar ações para contar acertos: use resumo.resolvidos.
 * encaminhar (só AVISA; quem aplica é a frente de Negociações): "credito" = pagou a mais, a diferença segue a regra oficial do crédito de pagamento a mais; "saldo" = pagou a menos, o saldo continua em aberto;
 *   "lancamento_fornecedor" = o valor corrigido é de Pix para fornecedor, prestador, familiar ou representante: o lançamento que este Pix gerou em Negociações guarda o valor antigo;
 *   "confirmacao_fora_da_empresa" = a confirmação é de pagamento que não entrou em conta da empresa (muda o que Negociações lê como confirmado).
 */
export function planejarResolucao({ lfs, dps, leituras, cp, px, pf, escopo, revisar }) {
  // pf (29/12/2026) = Negociações (só leitura): sem ele o robô não põe conta de fornecedor, porque não sabe se a baixa já foi lançada à mão.
  const pfLs = pf && Array.isArray(pf.lancamentos) && Array.isArray(pf.fornecedores) ? pf.lancamentos : null, pfUsados = {}, semAc = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const fornDe = (dz) => (pfLs ? pf.fornecedores.filter((f) => f && f.tipo !== "prestador" && ((dz.fornId != null && dz.fornId !== "" && String(f.id) === String(dz.fornId)) || semAc(f.nome) === semAc(dz.nome))) : []);
  const dias = (a, b) => Math.abs((Date.parse(String(a).slice(0, 10)) - Date.parse(String(b).slice(0, 10))) / 86400000);
  // PRESTADOR DA EMPRESA: cadastro de Negociações que o destino aponta (a mesma leitura de pf.js › contaDoDestino: código ligado, depois nome). Destino com prestFamId é prestador da família: fica fora.
  const prestDe = (destinoId) => { const d = ((cp && cp.destinos) || []).find((z) => z && z.id === destinoId); if (!pfLs || !d || d.tipo !== "PRESTADOR" || d.prestFamId) return null;
    const lista = pf.fornecedores.filter(Boolean), porId = Number(d.fornId) > 0 ? lista.find((x) => x.id === Number(d.fornId)) : null, n = semAc(d.nome).replace(/\s+/g, " ");
    const fo = porId || (n ? lista.find((x) => semAc(x.nome).replace(/\s+/g, " ") === n) || lista.find((x) => { const m = semAc(x.nome).replace(/\s+/g, " "); return m && (m.indexOf(n + " ") === 0 || n.indexOf(m + " ") === 0); }) : null);
    return fo && fo.tipo === "prestador" ? fo : null; };
  // vínculo da PARTE com Negociações: lançamentos vivos (não retirados) que este pagamento gerou (lf {repId, pid} ou {internoId, li, k}), do mesmo prestador, agrupados pela origem "<pedido>#<n>" (fatia de ciclo "~k" soma na mesma origem).
  // Devolve {ok, ids, motivo}. ok só com UMA origem que fecha o valor da parte, TODA conferida, ainda não usada por outra parte, e uma única parte igual na linha (nada de escolher entre duas).
  const vinculoPrestador = (lf, l, li, pj, valorCent, destinoId) => vinculoDaParte(lf, l, li, pj, valorCent, prestDe(destinoId));
  const vinculoDaParte = (lf, l, li, pj, valorCent, fo) => {
    const conta = String(((l.partes || [])[pj] || {}).descricao || "");
    if (!fo) return { ok: false, semCadastro: true, motivo: "" };
    const daParte = (q) => { const v = q.lf, m = ORIGEM_DP.exec(String(q.origemPix || "")); if (!v || !m) return false; return v.repId ? String(v.repId) === String(lf.id) && !!l.pid && v.pid === l.pid : !!lf.internoId && v.internoId === lf.internoId && Number(v.li) === li && Number(v.k) === pj; };
    const porOrigem = {}; pfLs.forEach((q) => { if (q && !q.retirado && String(q.fornId) === String(fo.id) && daParte(q)) { const m = ORIGEM_DP.exec(String(q.origemPix)); (porOrigem[m[1] + "#" + m[2]] = porOrigem[m[1] + "#" + m[2]] || []).push(q); } });
    const origens = Object.keys(porOrigem); if (!origens.length) return { ok: false, motivo: "não há lançamento deste pagamento em Negociações" };
    const fecham = origens.filter((o) => porOrigem[o].reduce((t, q) => t + cent(q.valor), 0) === valorCent);
    if (!fecham.length) return { ok: false, motivo: "o lançamento em Negociações tem outro valor" };
    const iguais = (l.partes || []).filter((z) => z && String(z.descricao || "") === conta && cent(z.valor) === valorCent).length;
    if (fecham.length !== 1 || iguais > 1) return { ok: false, motivo: "há mais de um lançamento igual em Negociações: não dá para saber qual é o desta parte" };
    const o = fecham[0], ls = porOrigem[o];
    if (pfUsados["prest:" + o]) return { ok: false, motivo: "o lançamento em Negociações já responde por outra parte" };
    if (!ls.every((q) => q.conferido === true)) return { ok: false, motivo: "o lançamento em Negociações ainda não foi conferido pelo Financeiro" };
    return { ok: true, origem: o, ids: ls.map((q) => q.id), nome: fo.nome };
  };
  const opc = opcoesConferir(cp, px), todos = Object.keys(lfs || {}).map((k) => ({ k, lf: lfs[k] })).filter((x) => x.lf && Array.isArray(x.lf.linhas));
  const doRobo = (lf) => !!(lf.ia && lf.ia.por === NOME_ROBO && lf.ia.tipo === "finalizacao");
  const alvo = todos.filter((x) => (!x.lf.conferido || (revisar && doRobo(x.lf))) && (!escopo || escopo(x.lf)));
  const usos = {}; todos.forEach(({ lf }) => lf.linhas.forEach((l) => (l && l.partes ? l.partes : []).forEach((p) => { if (p && compValido(p.comprovante)) { const t = txDe(leituras, arqDoComprovante(p.comprovante)); usos[t] = (usos[t] || 0) + 1; } })));
  // grupo do comprovante = TODAS as partes que usam o arquivo, confirmadas ou não, de qualquer lançamento: é o que impede contar o mesmo recebimento duas vezes
  const grupos = {}, vistos = {}, dpDoPid = {};
  todos.forEach(({ k, lf }) => lf.linhas.forEach((l, li) => { if (!linhaPaga(l)) return; (l.partes || []).forEach((p, pj) => { const a = p && compValido(p.comprovante) ? arqDoComprovante(p.comprovante) : ""; if (a) (grupos[a] = grupos[a] || []).push({ id: k + ":" + li + ":" + pj, valorCent: cent(p.valor), ok: !!p.ok, lf: k, numero: lf.numeroAcerto || "" }); }); }));
  Object.keys(leituras || {}).forEach((a) => { const t = leituras[a] && leituras[a].leitura && leituras[a].leitura.txid; if (t) { const kk = String(t).replace(/\s/g, ""); (vistos[kk] = vistos[kk] || []).push(a); } });
  Object.keys(dps || {}).forEach((k) => { const d = dps[k]; if (d && d.pid && d.status !== "cancelado") dpDoPid[d.pid] = d; });
  const rotulos = rotulosOficiais(todos.map((x) => x.lf));   // texto oficial de cada conta Pix da empresa (o mais usado nos lançamentos)
  const resumo = { acertos: 0, resolvidos: 0, comPendencia: 0, confirmar: 0, corrigir: 0, conta: 0, finalizar: 0, corrigirMais: 0, corrigirMenos: 0, excedenteCent: 0, saldoCent: 0, negociacoes: 0, encaminhar: {}, porGrupo: {} }, acertos = [];
  alvo.forEach(({ k, lf }) => {
    const acoes = [], pendencias = [], resolvida = lf.linhas.map((l) => linhaResolvida(l));
    // PIX ÚNICO DIVIDIDO: avaliado antes, com o acerto inteiro. As partes juntadas saem da análise linha a linha.
    const juntadas = new Set();
    pixDividido(lf, leituras, usos).forEach((g) => {
      if (lf.conferido && !g.partes.every((x) => x.ok)) return;
      if (lf.linhas.some((l) => l && l.tipo === "brinde" && (l.partes || []).some((p) => p && compValido(p.comprovante) && txDe(leituras, arqDoComprovante(p.comprovante)) === txDe(leituras, g.arq)))) return;   // diferença do brinde não se junta (regra da função oficial): segue como Pix agrupado
      const L = leituras[g.arq].leitura, x0 = g.partes[0], tx = normalizar(L).txid, semEste = Object.assign({}, vistos); if (tx) delete semEste[String(tx).replace(/\s/g, "")];
      const tenta = (descricao) => conferir({ id: k + ":" + x0.linha + ":" + x0.parte, valorCent: g.totalCent, forma: "pix", descricao, destinoId: descricao === x0.descricao ? x0.destinoId : "", parcelas: 1, arq: g.arq, data: x0.data }, L, [], semEste, opc);
      let rot = null, r = null, primeiro = null;
      for (const d of [...new Set(g.partes.map((x) => x.descricao).filter(Boolean))]) { const t = tenta(d); primeiro = primeiro || t; if (t.estado === "compativel") { rot = d; r = t; break; } }
      if (rot == null) { const t = primeiro || tenta(""), alt = t.contaSug && rotulos[t.contaSug]; if (alt) { const t2 = tenta(alt); if (t2.estado === "compativel") { rot = alt; r = t2; } } primeiro = t; }
      g.partes.forEach((x) => juntadas.add(x.linha + "|" + x.parte));
      if (rot == null || (r.admDestino && r.admDestino.tipo === "PRESTADOR")) { if (!lf.conferido) g.partes.forEach((x) => { resolvida[x.linha] = false; pendencias.push({ linha: x.linha, parte: x.parte, valorCent: x.valorCent, grupo: "valor_grupo", motivo: "Um único Pix de " + brl(g.totalCent) + " cobre estes pagamentos, mas a conta não confere: " + (((primeiro && primeiro.achados) || [])[0] || {}).t, resolver: "Confira a conta do comprovante e junte os pagamentos." }); }); return; }
      const dz = r.admDestino || null;
      acoes.push({ tipo: "juntar", linha: x0.linha, parte: x0.parte, partes: g.partes.map((x) => ({ linha: x.linha, parte: x.parte, pid: x.pid, valorCent: x.valorCent, arq: x.arq })), arq: g.arq, valorCent: g.totalCent, rotulo: rot, refazer: !!lf.conferido, motivo: "Um único Pix de " + brl(g.totalCent) + " cobre os " + g.partes.length + " pagamentos", destino: dz && dz.tipo !== "CNPJ" ? dz.nome || "" : "", destinoTipo: dz ? dz.tipo || "" : "CNPJ", destinoId: dz ? dz.id : "", encaminhar: [] });
      g.partes.forEach((x) => { resolvida[x.linha] = true; });
    });
    if (lf.conferido && !acoes.length) return;   // revisão: acerto finalizado só entra quando há o que juntar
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
        if (!p || p.ok || juntadas.has(li + "|" + pj)) return; const valorCent = cent(p.valor), pend = (grupo, motivo, resolver) => { faltam++; pendencias.push({ linha: li, parte: pj, valorCent, grupo, motivo, resolver: resolver || "" }); };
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
          if (ehPrestador(r)) {
            // PRESTADOR DA EMPRESA com vínculo oficial conferido em Negociações: confirma só a parte. O abatimento já existe (nada de repasse nem baixa nova); por isso não há o que encaminhar.
            const vp = !agrup ? vinculoPrestador(lf, l, li, pj, valorCent, r.admDestino.id) : { ok: false, semCadastro: true };
            if (vp.ok) { pfUsados["prest:" + vp.origem] = 1; return confirmar({ vinculoPf: vp.ids, encaminhar: [], motivo: txt.concat(["Prestador: lançamento " + vp.ids.join(", ") + " de Negociações já conferido (" + vp.nome + "); sem repasse nem baixa nova"]).join(" | ") }); }
            if (!vp.semCadastro) return pend("prestador", "Pagamento a prestador (" + (r.admDestino.nome || "prestador") + "): o comprovante confere, mas " + vp.motivo, "Confira o lançamento do pagamento em Negociações.");
            return pendPrestador(r, false);
          }
          // Pix agrupado: só confirma quando TODAS as partes do comprovante estão no plano ou já confirmadas (o motor já provou que a soma fecha com o comprovante)
          return confirmar();
        }
        // pagamento SEM conta e o comprovante é de UMA conta da empresa: preenche a conta (a mesma regra do robô de contas) e, se com ela tudo confere, confirma. Conta já escolhida por pessoa nunca é trocada.
        if (r.estado === "conta_sugerida" && vazia && r.contaSug && rotulos[r.contaSug] && !agrup && l.forma === "pix") {
          const r2 = conferir(Object.assign({}, adm, { descricao: rotulos[r.contaSug] }), L, g, vistos, opc);
          if (r2.estado === "compativel") { acoes.push({ tipo: "conta", linha: li, parte: pj, arq, n: r.contaSug, rotulo: rotulos[r.contaSug], motivo: txt.join(" | ") }); return confirmar({ depoisDaConta: true, motivo: (r2.achados || []).map((x) => x.t).join(" | ") || "Conta da empresa, valor e parcelas conferem" }, r2); }
        }
        // CONTA COMPROVADAMENTE ERRADA (Marcus, 29/12/2026): o comprovante é de outra conta DA EMPRESA e, com ela, tudo confere. Só troca entre contas da empresa (fornecedor, família e representante mexem em Negociações).
        if (r.estado === "conta_divergente" && !vazia && l.forma === "pix" && !agrup && l.pid && r.contaSug && rotulos[r.contaSug] && rotulos[r.contaSug] !== p.descricao && (contasDoAdmin(l.forma, p.descricao) || []).length) {
          const r2 = conferir(Object.assign({}, adm, { descricao: rotulos[r.contaSug], destinoId: "" }), L, g, vistos, opc), dz = destinoDaDescricao((cp && cp.destinos) || [], rotulos[r.contaSug]);
          if (r2.estado === "compativel" && dz) { acoes.push({ tipo: "trocar_conta", linha: li, parte: pj, pid: l.pid, arq, n: r.contaSug, rotulo: rotulos[r.contaSug], de: String(p.descricao), destinoId: dz.id, motivo: txt.join(" | ") }); return confirmar({ depoisDaConta: true, motivo: "Conta corrigida pelo comprovante; valor e parcelas conferem" }, r2); }
        }
        if (r.estado === "valor_divergente") {
          // SEM CONTA e valor digitado errado (29/12/2026): o mesmo comprovante prova a conta da empresa e o valor. Preenche a conta e corrige o valor.
          let lfC = lf, contaN = "";
          if (vazia && !agrup && l.forma === "pix" && r.leitura && r.leitura.valorCent > 0) {
            const s2 = conferir(Object.assign({}, adm, { valorCent: r.leitura.valorCent }), L, g, vistos, opc);
            if (s2.estado === "conta_sugerida" && s2.contaSug && rotulos[s2.contaSug]) { contaN = s2.contaSug; lfC = Object.assign({}, lf, { linhas: lf.linhas.map((q, i) => (i !== li ? q : Object.assign({}, q, { partes: q.partes.map((z, j) => (j !== pj ? z : Object.assign({}, z, { descricao: rotulos[contaN] }))) }))) }); }
          }
          const c = avaliarAuto({ lf: lfC, pid: l.pid, dp: dpDoPid[l.pid] || null, leitura: L, arq, grupoQtd: g.length, vistos, opc });
          if (c.ok && ehPrestador(r)) return pendPrestador(r, true);
          // a diferença igual a outro pagamento ainda aberto do acerto (brinde ou parte sem comprovante) não é erro de digitação: pode ser o mesmo Pix
          if (c.ok && lf.linhas.some((q, i) => i !== li && q && !q.isento && !q.desconto && (q.partes || []).some((z) => z && !z.ok && !compValido(z.comprovante) && cent(z.valor) === c.paraCent - c.de))) return pend("valor_grupo", "A diferença do comprovante é igual a outro pagamento aberto do acerto: pode ser um Pix só", "Junte os pagamentos ou anexe o comprovante do outro.");
          if (c.ok) {
            const dif = c.paraCent - c.de, x = pagoXDevido(lf, dpDoPid, l.pid, c.paraCent);
            const porque = !x ? "Valor informado " + brl(c.de) + "; comprovante " + brl(c.paraCent)
              : x.classe === "excedente" ? "Pagou " + brl(x.excedenteCent) + " a mais que o valor devido do acerto (" + brl(x.devidoCent) + "). O devido não muda; o excedente é crédito de pagamento a mais"
              : x.classe === "saldo" ? "Pagou " + brl(x.saldoCent) + " a menos que o valor devido do acerto (" + brl(x.devidoCent) + "). O saldo continua em aberto"
              : "Valor informado " + brl(c.de) + "; o comprovante é do valor devido do acerto (" + brl(x.devidoCent) + ")";
            // destino fora das contas da empresa (fornecedor, prestador, familiar): o pagamento que este Pix gerou em Negociações guarda o valor antigo. O robô só avisa (ponto de integração); quem acerta o saldo é a outra frente.
            const comValor = conferir(Object.assign({}, adm, { valorCent: c.paraCent }, contaN ? { descricao: rotulos[contaN] } : {}), L, [], vistos, opc), dd = destDe(comValor), destino = dd.destino, dpX = dpDoPid[l.pid] || null;
            // encaminhar: só AVISA a outra frente. O crédito do pagamento a mais e o saldo do pagamento a menos nascem da conta do acerto (devido preservado); o lançamento do fornecedor é de Negociações.
            const encaminhar = [].concat(x && x.classe === "excedente" ? ["credito"] : [], x && x.classe === "saldo" ? ["saldo"] : [], destino ? ["lancamento_fornecedor"] : []);
            if (contaN) acoes.push({ tipo: "conta", linha: li, parte: pj, arq, n: contaN, rotulo: rotulos[contaN], motivo: "Conta da empresa identificada pelo comprovante" });
            acoes.push(Object.assign({ tipo: "corrigir_valor", linha: li, pid: l.pid, dpId: dpX ? dpX.id || "" : "", deCent: c.de, paraCent: c.paraCent, difCent: dif, arq, motivo: porque, classe: x ? x.classe : "", destino, destinoTipo: dd.destinoTipo, destinoId: dd.destinoId, encaminhar }, x ? { devidoCent: x.devidoCent, pagoCent: x.pagoCent, excedenteCent: x.excedenteCent, saldoCent: x.saldoCent } : {}));
            return confirmar({ valorCent: c.paraCent, depoisDaCorrecao: true, motivo: "Com o valor do comprovante, conta, beneficiário e parcelas conferem" }, comValor);
          }
          return pend(grupoDe(r, vazia, c.motivo), (txt[0] || "Valor diferente") + ". " + c.motivo, r.resolver);
        }
        const um = !agrup && !!l.pid && (l.partes || []).length === 1, editar = (extra) => { acoes.push(Object.assign({ tipo: "juntar", linha: li, parte: pj, partes: [{ linha: li, parte: pj, pid: String(l.pid), valorCent, arq }], arq, valorCent, forma: l.forma, parcelas: adm.parcelas || 1, rotulo: "", refazer: false }, extra)); };
        // PARCELAS (Marcus, 29/12/2026): parcelamento digitado errado vale o do comprovante. Entra pela função oficial do Editar acerto; o resto (valor, conta, beneficiário) tem de conferir.
        const parcL = Number(r.leitura && r.leitura.parcelas) || Number(L.parcelas) || 0;
        if (r.estado === "parcelas_divergente" && um && parcL > 0 && parcL !== adm.parcelas) {
          const r2 = conferir(Object.assign({}, adm, { parcelas: parcL }), L, g, vistos, opc);
          if (r2.estado === "compativel" && !ehPrestador(r2)) return editar({ sub: "parcelas", titulo: "Parcelas corrigidas pela IA", parcelas: parcL, parcelasDe: adm.parcelas, motivo: "Parcelas: comprovante " + parcL + "x, informado " + adm.parcelas + "x. Vale o comprovante" });
        }
        // FORNECEDOR SEM CONTA (Marcus, 29/12/2026): o comprovante identifica o fornecedor sem dúvida (chave Pix ou documento).
        // Baixa já lançada à mão em Negociações (mesmo fornecedor, mesmo valor, até 5 dias, sem pedido ligado, uma só): o robô só escreve a conta e confirma; NUNCA abate de novo.
        // Sem baixa: a conta entra pela função oficial do Editar acerto, que leva o abatimento para Negociações. Mais de uma baixa igual: fica para a pessoa.
        // FORNECEDOR SEM CONTA COM A BAIXA GERADA POR ESTE PAGAMENTO (Marcus, 29/12/2026): o lançamento de Negociações nasceu deste mesmo pagamento (vínculo oficial origemPix + lf), é do fornecedor que o comprovante
        // identifica, tem o mesmo valor e já foi conferido. O robô só escreve a conta e confirma; NUNCA abate de novo. Vale também para acerto interno (não depende do pid).
        if (vazia && !agrup && l.forma === "pix" && pfLs) {
          const rbV = quemRecebeu(opc, L, { data: adm.data }), dnV = rbV.estado === "reconhecido" && rbV.autorizado ? rbV.dono : null, dzV = dnV ? ((cp && cp.destinos) || []).find((d) => d.id === dnV.destinoId) : null;
          if (dzV && dzV.tipo === "FORNECEDOR" && dzV.ativo !== false && /^(chave|doc|doc-parcial|conta)$/.test(rbV.forca || "")) {
            const foV = fornDe(dzV), vf = foV.length === 1 ? vinculoDaParte(lf, l, li, pj, valorCent, foV[0]) : null;
            if (vf && vf.ok) { const rV = conferir(Object.assign({}, adm, { descricao: dzV.nome, destinoId: dzV.id }), L, g, vistos, opc);
              if (rV.estado === "compativel") { pfUsados["prest:" + vf.origem] = 1; acoes.push({ tipo: "conta", linha: li, parte: pj, arq, n: "", rotulo: dzV.nome, pfId: vf.ids[0], motivo: "Conta do fornecedor identificada pelo comprovante; a baixa em Negociações nasceu deste pagamento e já está conferida" });
                return confirmar({ depoisDaConta: true, vinculoPf: vf.ids, destino: dzV.nome, destinoTipo: "FORNECEDOR", destinoId: dzV.id, encaminhar: [], motivo: "Comprovante de " + ((rbV.benef && rbV.benef.nome) || dzV.nome) + " (" + dzV.nome + "), reconhecido por " + rbV.forca + "; valor confere; lançamento " + vf.ids.join(", ") + " de Negociações já conferido; sem baixa nova" }, rV); } }
          }
        }
        if (vazia && um && l.forma === "pix" && pfLs) {
          const rb = quemRecebeu(opc, L, { data: adm.data }), dn = rb.estado === "reconhecido" && rb.autorizado ? rb.dono : null, dz = dn ? ((cp && cp.destinos) || []).find((d) => d.id === dn.destinoId) : null;
          if (dz && dz.tipo === "FORNECEDOR" && dz.ativo !== false && /^(chave|doc|doc-parcial|conta)$/.test(rb.forca || "")) {
            const r2 = conferir(Object.assign({}, adm, { descricao: dz.nome, destinoId: dz.id }), L, g, vistos, opc);
            const fo = fornDe(dz), dC = String((r.leitura && r.leitura.data) || L.data || adm.data || "").slice(0, 10);
            const ja = fo.length === 1 && dC ? pfLs.filter((x) => x && !x.retirado && !x.origemPix && String(x.fornId) === String(fo[0].id) && cent(x.valor) === valorCent && dias(x.data, dC) <= 5 && !pfUsados[x.id]) : [];
            if (r2.estado === "compativel" && fo.length === 1 && ja.length === 1) { pfUsados[ja[0].id] = 1; acoes.push({ tipo: "conta", linha: li, parte: pj, arq, n: "", rotulo: dz.nome, pfId: ja[0].id, motivo: "Conta do fornecedor identificada pelo comprovante; a baixa em Negociações já existe" }); return confirmar({ depoisDaConta: true, destino: dz.nome, destinoTipo: "FORNECEDOR", destinoId: dz.id, encaminhar: [], motivo: "Comprovante de " + ((rb.benef && rb.benef.nome) || dz.nome) + " (" + dz.nome + "), reconhecido por " + rb.forca + "; valor confere; baixa já lançada em Negociações" }, r2); }
            if (r2.estado === "compativel" && fo.length === 1 && ja.length > 1) return pend("sem_conta", "Há mais de uma baixa igual em Negociações para " + dz.nome + ": não dá para saber qual é a deste pagamento", "Escolha a conta pelo Direcionar.");
            if (r2.estado === "compativel" && fo.length === 1) return editar({ sub: "conta", titulo: "Conta do fornecedor identificada pela IA", parcelas: 1, conta: { id: dz.id, cta: "", rot: dz.nome }, rotulo: dz.nome, destino: dz.nome, destinoTipo: "FORNECEDOR", destinoId: dz.id, encaminhar: ["lancamento_fornecedor"], motivo: "Comprovante de " + (rb.benef.nome || dz.nome) + " (" + dz.nome + "), reconhecido por " + rb.forca + "; valor confere" });
          }
        }
        // MESMA PESSOA EM DOIS CADASTROS (Marcus, 29/12/2026): o comprovante é do titular, mas ele tem duas contas no mesmo banco (ex.: a de prestador e a de representante) e o comprovante não diz qual.
        // Quando a conta do Admin é a de PRESTADOR da empresa, é uma das possíveis, e o lançamento que este pagamento gerou em Negociações já está conferido, o vínculo oficial desempata: confirma a parte, sem repasse nem baixa nova.
        if (!vazia && !agrup && l.forma === "pix" && r.estado === "revisao" && ehPrestador(r) && (r.achados || []).length === 1 && r.achados[0].k === "conta" && usos[txDe(leituras, arq)] === 1) {
          const qT = quemRecebeu(opc, L, { descricao: adm.descricao, destinoId: adm.destinoId, data: adm.data }), N = normalizar(L);
          if (qT.estado === "mesmo_titular" && (qT.titulares || []).some((d) => (d.destinoId && d.destinoId === r.admDestino.id) || (d.nome && d.nome === r.admDestino.nome)) && N.valorCent === valorCent && N.modalidade === "pix" && N.situacao === "aprovado") {
            const vp = vinculoPrestador(lf, l, li, pj, valorCent, r.admDestino.id);
            if (vp.ok) { pfUsados["prest:" + vp.origem] = 1; return confirmar({ vinculoPf: vp.ids, mesmoTitularVinculo: true, encaminhar: [], motivo: "Titular com duas contas no cadastro; a conta do Admin (" + (r.admDestino.nome || "prestador") + ") é uma delas e o lançamento " + vp.ids.join(", ") + " de Negociações, gerado por este pagamento, já está conferido; valor confere; sem repasse nem baixa nova" }); }
          }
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
      acoes.filter((a) => a.tipo === "juntar" || a.tipo === "trocar_conta").forEach((a) => (a.partes || [a]).forEach((x) => { const pid = lf.linhas[x.linha].pid; if (pid && dpDoPid[pid]) dpsLf[pid] = dpDoPid[pid]; }));
      const fim = lf.conferido ? { tipo: "finalizar", refazer: true } : { tipo: "finalizar" };
      const prova = aplicarResolucao(lf, dpsLf, acoes.concat([fim]), { agora: 0 });
      if (prova.lf.conferido === true && !prova.puladas.length) acoes.push(fim);
      else { resolve = false; const pm = prova.puladas[0]; pendencias.push({ linha: pm && pm.linha != null ? pm.linha : -1, parte: pm && pm.parte != null ? pm.parte : -1, valorCent: 0, grupo: "revisao", motivo: "O acerto não fecha depois das ações do robô: " + ((pm && pm.motivo) || "há linha sem confirmação"), resolver: "Confira as contas e as partes do acerto na tela." }); }
    }
    resumo.acertos++; if (resolve) resumo.resolvidos++; if (pendencias.length) resumo.comPendencia++;
    acoes.forEach((a) => { if (a.tipo === "juntar") resumo.juntar = (resumo.juntar || 0) + 1; else if (a.tipo === "trocar_conta") resumo.trocarConta = (resumo.trocarConta || 0) + 1; else if (a.tipo === "confirmar") resumo.confirmar++; else if (a.tipo === "corrigir_valor") { resumo.corrigir++; if (a.difCent > 0) resumo.corrigirMais++; else resumo.corrigirMenos++; resumo.excedenteCent += a.excedenteCent || 0; resumo.saldoCent += a.saldoCent || 0; if (a.destino) resumo.negociacoes++; } else if (a.tipo === "conta") resumo.conta++; else resumo.finalizar++;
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
  // acerto já conferido: só a revisão do próprio robô (juntar um Pix dividido) reabre, e a mesma gravação confirma e finaliza de novo
  const revisao = !!novo.conferido && !!(novo.ia && novo.ia.por === NOME_ROBO) && (acoes || []).some((a) => a.tipo === "juntar" && a.refazer);
  if (novo.conferido && !revisao) return { lf, dps: {}, feitas, puladas: (acoes || []).map((a) => Object.assign({}, a, { motivo: "Acerto já conferido" })), auditorias };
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
  (acoes || []).filter((a) => a.tipo === "trocar_conta").forEach((a) => {
    const l = novo.linhas[a.linha], p = l && l.partes && l.partes[a.parte];
    if (!p || p.ok || l.pid !== a.pid || arqDoComprovante(p.comprovante) !== a.arq || String(p.descricao || "") !== a.de) return pula(a, "Pagamento mudou");
    const dp0 = outDp[a.pid] || (dps && dps[a.pid]) || null, t = trocarContaParte(novo, dp0, { pid: a.pid, j: a.parte }, { id: a.destinoId, cta: "", rot: a.rotulo }, { por: NOME_ROBO, ts: agora });
    if (!t.ok || t.igual) return pula(a, t.erro || "A conta já está certa");
    novo = t.lf; if (t.dp) outDp[a.pid] = t.dp;
    const np = novo.linhas[a.linha].partes[a.parte]; guardaVelha(np); np.iaConta = { em: agora, por: quem, n: a.n, arq: a.arq }; np.ia = marca("conta", { arq: a.arq, conta: a.rotulo, contaAntes: a.de, motivo: a.motivo }); hist(np, Object.assign({}, np.ia)); feitas.push(a);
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
  // a junção vem depois das outras ações (ela muda a posição das linhas) e uma por vez
  (acoes || []).filter((a) => a.tipo === "juntar").sort((x, y) => y.partes[0].linha - x.partes[0].linha).forEach((a) => {
    const atuais = Object.assign({}, dps || {}, outDp), partes = a.partes.map((x) => { const i = x.pid ? novo.linhas.findIndex((l) => l && String(l.pid || "") === x.pid) : x.linha; return Object.assign({}, x, { linha: i }); });
    const r = juntarPagamentos(novo, atuais, Object.assign({}, a, { partes }), { agora, acionadoPor });
    if (!r.ok) return pula(a, r.erro);
    novo = r.lf; Object.assign(outDp, r.dps); feitas.push(a);
  });
  (acoes || []).filter((a) => a.tipo === "finalizar").forEach((a) => {
    if (!novo.linhas.length || !novo.linhas.every(linhaResolvida)) return pula(a, "Há pagamento sem confirmação");
    // MESMO CAMINHO DO BOTÃO CONFERIR (DirecionarPix.js: etapaComprovantes + finalizado + finalizadoTs de AGORA; viaConfere só quando o acerto ainda não estava finalizado).
    // finalizadoTs é o que ordena e filtra o bloco Confirmados: sem regravar, o acerto confirmado hoje aparecia na data antiga (ou fora do período). O valor anterior fica guardado na marca.
    guardaVelha(novo); const tsAntes = novo.finalizado ? (novo.finalizadoTs == null ? null : novo.finalizadoTs) : undefined;
    if (!novo.finalizado) novo.viaConfere = true;
    novo.finalizado = true; if (!a.refazer) novo.finalizadoTs = agora; novo.etapaComprovantes = true;
    novo.conferido = true; novo.conferidoPor = quem; novo.ia = marca("finalizacao", Object.assign({ motivo: "Todos os pagamentos do acerto estão confirmados" }, tsAntes !== undefined ? { finalizadoTsAntes: tsAntes } : {}));
    const marcas = novo.linhas.map((l) => ((l.partes || [])[0] || {}).ia).filter((m) => m && m.devidoCent != null), exc = marcas.reduce((t, m) => Math.max(t, m.excedenteCent || 0), 0), sal = marcas.reduce((t, m) => Math.max(t, m.saldoCent || 0), 0);
    if (exc) novo.ia.excedenteCent = exc; if (sal) novo.ia.saldoCent = sal;
    hist(novo, Object.assign({}, novo.ia)); feitas.push(a);
  });
  return { lf: novo, dps: outDp, feitas, puladas, auditorias };
}
