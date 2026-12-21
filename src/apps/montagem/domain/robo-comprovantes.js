// Sorelly Admin · montagem — domain/robo-comprovantes.js
// ROBÔ DE CONFERÊNCIA DE COMPROVANTES, regras puras (Marcus, 19/12/2026). Não lê banco, não chama IA, não grava: só decide.
// O leitor de IA é o que já existe (server/comprovante-leitura.js); a comparação é a do motor de conferência (domain/comprovante-conferir.js);
// a correção de valor é a de domain/correcao-valor.js (este arquivo NÃO amplia essa regra). O robô só ajuda a levar o pagamento até a Conferência:
// nunca confirma, nunca dá baixa, nunca mexe em decisão manual. NÃO é o robô noturno de direcionamento (domain/robo-noturno.js).
import { conferir, ORDEM_ESTADO } from "@/apps/montagem/domain/comprovante-conferir";
import { opcoesConferir } from "@/apps/montagem/domain/beneficiarios-pix";
import { numerarioDaConta } from "@/apps/montagem/domain/conciliar-devmaster";

export const NOME_ROBO = "Robô de comprovantes";
export const CFG_PADRAO = {
  ligado: true,                // nuvem (20/12/2026): ligado; o custo só existe com COMPROVANTES_IA=1 e chave da IA no servidor
  horarios: ["12:00", "17:00"], // duas revisões por dia (horário de Brasília), configuráveis
  lerIA: true,                 // lê comprovante novo; o mesmo arquivo nunca é lido duas vezes (cache por arquivo)
  limiteLeituras: 60,          // teto de comprovantes NOVOS lidos por execução
  preencherConta: true,        // só grava se gravarOficial estiver ligado
  corrigirValor: false,        // DESLIGADO até o Marcus avaliar a precisão (e CORRECAO_AUTOMATICA_IA não está ligada na nuvem)
  lerAtrasados: false,         // false = os agendamentos leem só comprovante NOVO (anexado ou trocado); o estoque antigo só com o botão Executar agora (até limiteManual) ou depois que o Marcus ligar
  limiteTick: 30,              // arquivos por passada do agendador de 15 minutos (fila de retentativa e, se ligado, estoque antigo)
  limiteManual: 20,            // comprovantes antigos lidos por clique em Executar agora (piloto)
  orcamentoMensal: 100,        // R$ por mês: passou, o robô PARA de ler (usa só leituras guardadas) até o mês virar ou o Marcus aumentar
  usdBrl: 6,                   // câmbio de referência para estimar o gasto (estimativa, não é a fatura)
  precoEntradaUsd: 3,          // US$ por milhão de tokens de entrada (referência; conferir no painel da Anthropic)
  precoSaidaUsd: 15,           // US$ por milhão de tokens de saída (referência)
  gravarOficial: false,        // o robô lê e classifica; não grava conta nem valor em lançamento até decisão do Marcus. Nunca confirma pagamento.
  resolver: false,             // RESOLUÇÃO (domain/robo-resolucao.js: corrigir valor, confirmar e finalizar): desligada. Hoje só existe o ENSAIO; o servidor não grava por ela até o teste integrado com Negociações terminar (20/12/2026)
};
const num = (v, pad, mi, ma) => { const n = Number(v); return Number.isFinite(n) && v !== null && v !== "" && v !== undefined ? Math.max(mi, Math.min(n, ma)) : pad; };
const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;
export function cfgDe(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const hs = (Array.isArray(r.horarios) ? r.horarios : CFG_PADRAO.horarios).map(String).filter((h) => HORA.test(h));
  const horarios = [...new Set(hs)].sort().slice(0, 6);
  return {
    ligado: r.ligado === undefined ? CFG_PADRAO.ligado : r.ligado === true,
    horarios: horarios.length ? horarios : CFG_PADRAO.horarios.slice(),
    lerIA: r.lerIA === undefined ? CFG_PADRAO.lerIA : r.lerIA === true,
    limiteLeituras: Math.max(0, Math.min(Number(r.limiteLeituras === undefined ? CFG_PADRAO.limiteLeituras : r.limiteLeituras) || 0, 200)),
    preencherConta: r.preencherConta !== false,
    corrigirValor: r.corrigirValor === true,
    gravarOficial: r.gravarOficial === true,
    resolver: r.resolver === true,
    lerAtrasados: r.lerAtrasados === true, limiteTick: num(r.limiteTick, CFG_PADRAO.limiteTick, 1, 60), limiteManual: num(r.limiteManual, CFG_PADRAO.limiteManual, 0, 100),
    orcamentoMensal: num(r.orcamentoMensal, CFG_PADRAO.orcamentoMensal, 0, 10000), usdBrl: num(r.usdBrl, CFG_PADRAO.usdBrl, 1, 20),
    precoEntradaUsd: num(r.precoEntradaUsd, CFG_PADRAO.precoEntradaUsd, 0, 100), precoSaidaUsd: num(r.precoSaidaUsd, CFG_PADRAO.precoSaidaUsd, 0, 500),
  };
}

// ---- horários (Brasília fixo, UTC-3, sem horário de verão desde 2019) ----
const SP = "America/Sao_Paulo";
const diaSP = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: SP, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
const somaDia = (iso, n) => { const d = new Date(iso + "T12:00:00-03:00"); d.setUTCDate(d.getUTCDate() + n); return diaSP(d.getTime()); };
const momento = (dia, hhmm) => Date.parse(dia + "T" + hhmm + ":00-03:00");
/** horário agendado mais recente que já passou (ms) ou 0. */
export function ultimoHorario(cfg, agora) {
  const hoje = diaSP(agora); let melhor = 0;
  [somaDia(hoje, -1), hoje].forEach((d) => cfg.horarios.forEach((h) => { const m = momento(d, h); if (m <= agora && m > melhor) melhor = m; }));
  return melhor;
}
/** próximo horário agendado (ms). */
export function proximoHorario(cfg, agora) {
  const hoje = diaSP(agora); let melhor = Infinity;
  [hoje, somaDia(hoje, 1)].forEach((d) => cfg.horarios.forEach((h) => { const m = momento(d, h); if (m > agora && m < melhor) melhor = m; }));
  return melhor === Infinity ? 0 : melhor;
}
/** deve rodar agora? Só se existe um horário já passado que ainda não teve execução depois dele (duas por dia, sem repetir). */
export function devido(cfg, ultimaTs, agora) { const h = ultimoHorario(cfg, agora); return h > 0 && (Number(ultimaTs) || 0) < h; }

// ---- conta pelo comprovante ----
const cent = (v) => Math.round((Number(v) || 0) * 100);
export const arqDoComprovante = (c) => { const u = c && (c.url || c.key); const s = String(u || ""); const m = /\/api\/arquivo\/([A-Za-z0-9_-]+(?:\.[A-Za-z0-9]+)?)$/.exec(s); return m ? m[1] : /^an_[A-Za-z0-9_-]+$/.test(s) ? s : ""; };
const compValido = (c) => !!c && !c.comprovanteIncorreto && !!arqDoComprovante(c);

/** Rótulo OFICIAL de cada conta Pix da empresa: o texto que a própria tela já grava (o mais usado em lançamentos existentes, só os que começam por "CNPJ "). */
export function rotulosOficiais(lfs) {
  const cont = {};
  (lfs || []).forEach((lf) => ((lf && lf.linhas) || []).forEach((l) => { if (!l || l.forma !== "pix") return; (l.partes || []).forEach((p) => {
    const d = p && String(p.descricao || "").trim(); if (!d || !/^CNPJ \d\d · /.test(d) || p.iaConta) return;
    const n = numerarioDaConta("pix", d); if (!n) return; const o = (cont[n] = cont[n] || {}); o[d] = (o[d] || 0) + 1; }); }));
  const out = {}; Object.keys(cont).forEach((n) => { const t = Object.entries(cont[n]).sort((a, b) => b[1] - a[1]); out[n] = t[0][0]; });
  return out;
}

/**
 * Para cada parte Pix com comprovante lido e SEM conta, define a conta quando só UMA conta da empresa combina (motor de conferência).
 * Com conta já escolhida por pessoa: nunca troca; se divergir, só sinaliza. Parte confirmada, lançamento conferido, comprovante compartilhado: pula.
 * Devolve {acoes:[{tipo:"conta"|"aviso", lfKey, lfId, linha, parte, arq, ...}], pendentes:{semLeitura, compartilhado, ambigua, semRotulo, externo}}.
 * cp = módulo cp (20/12/2026): o cadastro único de beneficiários Pix e os destinos entram na conferência, a MESMA regra da tela (beneficiarios-pix.opcoesConferir). Sem cp vale só o legado.
 */
export function planejarContas({ lfs, leituras, rotulos, agora, cp }) {
  const opc = opcoesConferir(cp);
  const itens = Object.keys(lfs || {}).map((k) => ({ k, lf: lfs[k] })).filter((x) => x.lf && Array.isArray(x.lf.linhas) && !x.lf.conferido);
  const usos = {}; const vistos = {};
  itens.forEach(({ lf }) => lf.linhas.forEach((l) => (l.partes || []).forEach((p) => { const a = arqDoComprovante(p && p.comprovante); if (a) usos[a] = (usos[a] || 0) + 1; })));
  Object.keys(leituras || {}).forEach((a) => { const t = leituras[a] && leituras[a].leitura && leituras[a].leitura.txid; if (t) { const k = String(t).replace(/\s/g, ""); (vistos[k] = vistos[k] || []).push(a); } });
  const acoes = [], pend = { semLeitura: 0, compartilhado: 0, ambigua: 0, semRotulo: 0, externo: 0, considerados: 0 };
  itens.forEach(({ k, lf }) => lf.linhas.forEach((l, li) => {
    if (!l || l.forma !== "pix" || l.tipo !== "pagamento" || l.isento || l.desconto) return;
    (l.partes || []).forEach((p, pj) => {
      if (!p || p.ok || !compValido(p.comprovante)) return;
      const arq = arqDoComprovante(p.comprovante); pend.considerados++;
      const L = leituras && leituras[arq] && leituras[arq].leitura; if (!L) { pend.semLeitura++; return; }
      if (usos[arq] > 1) { pend.compartilhado++; return; }
      const sem = !String(p.descricao || "").trim();
      const r = conferir({ id: k + ":" + li + ":" + pj, valorCent: cent(p.valor), forma: "pix", descricao: String(p.descricao || ""), destinoId: p.destinoId || "", data: String(p.dataPagamento || l.data || "").slice(0, 10), arq }, L, null, vistos, opc);
      const ach = r.achados || [], duplic = r.estado === "duplicidade";
      if (!sem) {
        if (r.estado === "conta_divergente") {
          const t = (ach.filter((a) => a.k === "conta")[0] || {}).t || "Conta diferente do comprovante";
          if (!(p.iaAviso && p.iaAviso.texto === t)) acoes.push({ tipo: "aviso", lfKey: k, lfId: lf.id, linha: li, parte: pj, arq, texto: t });
        }
        return;
      }
      if (duplic) return;
      if (!r.contaSug) { if ((r.contas || []).length > 1) pend.ambigua++; else pend.externo++; return; }
      const rotulo = rotulos && rotulos[r.contaSug]; if (!rotulo) { pend.semRotulo++; return; }
      acoes.push({ tipo: "conta", lfKey: k, lfId: lf.id, linha: li, parte: pj, arq, n: r.contaSug, rotulo, estado: r.estado });
    });
  }));
  return { acoes, pendentes: pend, em: agora || 0 };
}

/** aplica as ações de UM lançamento sobre uma cópia; devolve {lf, feitas, puladas}. Conta já preenchida por pessoa nunca é trocada. */
export function aplicarAcoes(lf, acoes, { agora, por }) {
  const novo = JSON.parse(JSON.stringify(lf)),   // performance-ok: servidor, um lançamento por vez
    feitas = [], puladas = [];
  // AUTORIA (21/12/2026): o que o robô preenche é sempre do robô (por = NOME_ROBO, origem "ia"). Quem clicou em "Executar agora" fica só em acionadoPor: nunca vira o autor da conta nem do aviso.
  const quem = String(por || "").trim(), marca = (extra) => Object.assign({ em: agora, por: NOME_ROBO, origem: "ia" }, quem && quem !== NOME_ROBO ? { acionadoPor: quem } : {}, extra);
  acoes.forEach((a) => {
    const l = novo.linhas[a.linha], p = l && l.partes && l.partes[a.parte];
    if (!p || arqDoComprovante(p.comprovante) !== a.arq || p.ok || novo.conferido) { puladas.push({ ...a, motivo: "Pagamento mudou" }); return; }
    if (a.tipo === "conta") {
      if (String(p.descricao || "").trim()) { puladas.push({ ...a, motivo: "Conta já escolhida" }); return; }
      p.descricao = a.rotulo; p.iaConta = marca({ n: a.n, arq: a.arq, motivo: "Conta da empresa identificada pelo comprovante" + (a.estado ? " (" + a.estado + ")" : "") }); feitas.push(a);
    } else { p.iaAviso = marca({ texto: a.texto, arq: a.arq }); feitas.push(a); }
  });
  return { lf: novo, feitas, puladas };
}

/**
 * CLASSIFICAÇÃO (20/12/2026): para cada pagamento ainda não confirmado, de acerto não conferido, com comprovante lido, diz o que o motor de conferência achou.
 * Não grava nada. estados: compativel | conta_sugerida | conta_divergente | valor_divergente | parcelas_divergente | duplicidade | beneficiario_nao_cadastrado | revisao | semLeitura.
 * cp = módulo cp: beneficiários e destinos do cadastro (a mesma regra da tela). Cada item leva o rótulo e, quando o beneficiário não está no cadastro, o que a vinculação precisa (pendente).
 * Devolve {total, porEstado:{}, itens:[{lf, nome, estado, achados:[texto], valor, arq}]} (itens só dos que NÃO são compatíveis, os piores primeiro).
 */
const ORDEM = ORDEM_ESTADO;   // a mesma ordem do motor (do pior para o melhor)
export function classificarPendentes({ lfs, leituras, cp }) {
  const opc = opcoesConferir(cp);
  const itens = Object.keys(lfs || {}).map((k) => ({ k, lf: lfs[k] })).filter((x) => x.lf && Array.isArray(x.lf.linhas) && !x.lf.conferido);
  const grupos = {}, vistos = {}, cand = [];
  itens.forEach(({ k, lf }) => lf.linhas.forEach((l, li) => {
    if (!l || l.tipo !== "pagamento" || l.isento || l.desconto || !l.forma || l.forma === "dinheiro") return;
    (l.partes || []).forEach((p, pj) => {
      if (!p || p.ok || !compValido(p.comprovante)) return;
      const arq = arqDoComprovante(p.comprovante), id = k + ":" + li + ":" + pj;
      (grupos[arq] = grupos[arq] || []).push({ id, valorCent: cent(p.valor) });
      cand.push({ k, lf, l, p, arq, id });
    });
  }));
  Object.keys(leituras || {}).forEach((a) => { const t = leituras[a] && leituras[a].leitura && leituras[a].leitura.txid; if (t) { const kk = String(t).replace(/\s/g, ""); (vistos[kk] = vistos[kk] || []).push(a); } });
  const porEstado = { semLeitura: 0 }; ORDEM.forEach((e) => { porEstado[e] = 0; });
  const lista = [];
  cand.forEach((c) => {
    const L = leituras && leituras[c.arq] && leituras[c.arq].leitura;
    if (!L) { porEstado.semLeitura++; return; }
    const parcelas = Number(c.p.parcelas || c.l.parcelas) || 0;
    const r = conferir({ id: c.id, valorCent: cent(c.p.valor), forma: c.l.forma, descricao: String(c.p.descricao || ""), destinoId: c.p.destinoId || "", data: String(c.p.dataPagamento || c.l.data || "").slice(0, 10), parcelas, arq: c.arq }, L, grupos[c.arq], vistos, opc);
    porEstado[r.estado] = (porEstado[r.estado] || 0) + 1;
    if (r.estado !== "compativel") lista.push({ lf: c.lf.id, nome: c.lf.nome || "", estado: r.estado, rotulo: r.rotulo, ...(r.pendente ? { pendente: { nome: r.pendente.nome, banco: r.pendente.banco, data: r.pendente.data, dono: (r.pendente.donoSugerido || {}).nome || "" } } : {}), valor: Number(c.p.valor) || 0, arq: c.arq, achados: (r.achados || []).filter((a) => a.k !== "valor" || r.estado === "valor_divergente").map((a) => a.t).slice(0, 3) });
  });
  lista.sort((a, b) => ORDEM.indexOf(a.estado) - ORDEM.indexOf(b.estado));
  return { total: cand.length, porEstado, itens: lista };
}

// ---- custo e orçamento (20/12/2026): gasto estimado pelos tokens REAIS devolvidos pela API, somado por mês de Brasília
export const mesDe = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: SP, year: "numeric", month: "2-digit" }).format(new Date(ms)).slice(0, 7);
export function custoReais(entrada, saida, cfg) { const c = cfgDe(cfg); return Math.round(((Number(entrada) || 0) * c.precoEntradaUsd + (Number(saida) || 0) * c.precoSaidaUsd) / 1e6 * c.usdBrl * 100) / 100; }
/** gasto do mês corrente: {mes, entrada, saida, reais, restante, estourou, aviso}. gasto guardado de outro mês conta zero. */
export function situacaoOrcamento(gasto, cfg, agora) {
  const c = cfgDe(cfg), mes = mesDe(agora), g = gasto && gasto.mes === mes ? gasto : { mes, entrada: 0, saida: 0 };
  const reais = custoReais(g.entrada, g.saida, c), restante = Math.round((c.orcamentoMensal - reais) * 100) / 100;
  return { mes, entrada: g.entrada || 0, saida: g.saida || 0, reais, orcamento: c.orcamentoMensal, restante, estourou: reais >= c.orcamentoMensal, aviso: reais >= c.orcamentoMensal * 0.8 };
}
export function somarGasto(gasto, entrada, saida, agora) { const mes = mesDe(agora), g = gasto && gasto.mes === mes ? gasto : { mes, entrada: 0, saida: 0 }; return { mes, entrada: (g.entrada || 0) + (Number(entrada) || 0), saida: (g.saida || 0) + (Number(saida) || 0) }; }
