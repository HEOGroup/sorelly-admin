// ROBÔ DE CONFERÊNCIA DE COMPROVANTES, lado do SERVIDOR (Marcus, 19/12/2026). Regras em apps/montagem/domain/robo-comprovantes.js.
// Reaproveita o que já existe: leitor de IA (comprovante-leitura.js, com cache por arquivo: o mesmo arquivo nunca é cobrado duas vezes),
// motor de conferência (comprovante-conferir.js) e correção de valor (correcao-valor.js, mesmos critérios). Não cria outro leitor.
// Quem chama: scripts/robo-comprovantes.mjs (tarefa agendada do Windows, de 10 em 10 minutos; só roda no horário configurado), a rota /api/automatico/comprovantes
// (agendador da Vercel ou Financeiro) e o botão "Rodar agora". Fica DESLIGADO até o Marcus ligar (rc_cfg.ligado). Nunca confirma pagamento nem dá baixa.
// Estado: rc_cfg (configuração), rc_ultima (última execução), rc_total (acumulado), rc_lock (trava). Na 3110 ficam em arquivo local à parte (fora do registro de decisões); fora dela, no módulo pag.
// Fora da 3110, só grava em lançamentos se rc_cfg.gravarOficial for ligado por decisão do Marcus; do contrário a execução é "seca" (relatório, sem gravar).
import fs from "node:fs";
import path from "node:path";
import { consulta } from "@/server/db";
import { ativo as simulacao, overlayDe } from "@/server/decisoes-3110";
import { garantirTabelaLeitura, iaLigada, lerComprovante, planejarLote, todasLeituras } from "@/server/comprovante-leitura";
import { autoLigada, corrigirAuto } from "@/server/correcao-valor";
import { NOME_ROBO, mesDe, situacaoOrcamento, somarGasto, aplicarAcoes, classificarPendentes, arqDoComprovante, cfgDe, devido, planejarContas, proximoHorario, rotulosOficiais } from "@/apps/montagem/domain/robo-comprovantes";

export const LIMITE_LOCK_MS = 15 * 60000;
const ID_ROBO = "robo-comprovantes";
const MAX_LISTA = 40;

// ESTADO DO ROBÔ (rc_cfg, rc_ultima, rc_total, rc_lock). Na 3110 (simulação) fica em arquivo local À PARTE, fora do registro de decisões que vai para a 3000 e fora do banco
// (o registro de decisões é de lançamentos e é reconciliado com o oficial: configuração do robô não pode ir junto). Fora da simulação, vai para o módulo pag (chaves rc_*).
const ARQ_RC = () => process.env.ROBO_COMPROVANTES_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/robo-comprovantes-3110.json";
const lerArq = () => { try { return JSON.parse(fs.readFileSync(ARQ_RC(), "utf8")) || {}; } catch { return {}; } };
// FORA da 3110 o estado fica em tabela PRÓPRIA (sorelly.robo_comprovantes_estado): a tela do Direcionar apaga do módulo pag toda chave que ela não conhece (20/12/2026: rc_* voltaram null).
let tabelaRc = null;
const garantirRc = () => (tabelaRc = tabelaRc || consulta("create table if not exists sorelly.robo_comprovantes_estado (chave text primary key, valor jsonb, atualizado_em timestamptz not null default now())").catch((e) => { tabelaRc = null; throw e; }));   // performance-ok: create table if not exists, uma vez por processo
async function lerChaves(chaves) {
  if (simulacao("pag")) { const d = lerArq(), out = {}; chaves.forEach((k) => { if (d[k] !== undefined) out[k] = d[k]; }); return out; }
  await garantirRc();
  const r = await consulta("select chave, valor from sorelly.robo_comprovantes_estado where chave = any($1::text[])", [chaves]);
  const out = {}; r.rows.forEach((x) => { if (x.valor !== null) out[x.chave] = x.valor; });
  return out;
}
async function gravarChaves(obj, por) {
  if (simulacao("pag")) { const f = ARQ_RC(); fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = f + ".tmp"; fs.writeFileSync(tmp, JSON.stringify({ ...lerArq(), ...obj })); fs.renameSync(tmp, f); return; }
  await garantirRc();
  for (const k of Object.keys(obj)) await consulta("insert into sorelly.robo_comprovantes_estado (chave, valor) values ($1, $2::jsonb) on conflict (chave) do update set valor = excluded.valor, atualizado_em = now()", [k, JSON.stringify(obj[k])]);
}
// gasto do mês pela tabela de leituras (tokens reais devolvidos pela API); é a fonte do orçamento
async function gastoDoMes(agora) {
  const mes = mesDe(agora);
  try { await garantirTabelaLeitura(); const r = await consulta("select coalesce(sum(entrada),0)::bigint e, coalesce(sum(saida),0)::bigint s from sorelly.comprovante_leitura where entrada is not null and to_char(criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM') = $1", [mes]); return { mes, entrada: Number(r.rows[0].e), saida: Number(r.rows[0].s) }; }
  catch (e) { return { mes, entrada: 0, saida: 0 }; }
}
async function lerLancamentos() {
  const r = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'lf\\_%'");
  const out = {}; r.rows.forEach((x) => { if (x.value && x.value.id) out[x.key] = x.value; });
  const ov = overlayDe("pag"); Object.keys(ov).forEach((k) => { if (!k.startsWith("lf_")) return; if (ov[k] && ov[k].id) out[k] = ov[k]; else delete out[k]; });
  return out;
}

// lê uma lista de arquivos, 3 por vez; o cache por arquivo (lerComprovante) faz o mesmo arquivo nunca ser cobrado duas vezes. Conta o uso REAL de tokens.
async function lerLista(arquivos, por, cfgBruta) {
  const out = { lidos: 0, deCache: 0, erros: [], entrada: 0, saida: 0, parouOrcamento: false };
  const gasto = await gastoDoMes(Date.now());
  for (let i = 0; i < arquivos.length; i += 3) {
    if (situacaoOrcamento(somarGasto(gasto, out.entrada, out.saida, Date.now()), cfgBruta, Date.now()).estourou) { out.parouOrcamento = true; break; }   // orçamento do mês acabou: não chama a IA
    await Promise.all(arquivos.slice(i, i + 3).map((a) => lerComprovante(a, { confirmo: true, por }).then((r) => {
      if (r.deCache) { out.deCache++; return; } out.lidos++; if (r.uso) { out.entrada += r.uso.entrada || 0; out.saida += r.uso.saida || 0; }
    }).catch((e) => { out.erros.push({ arquivo: a, erro: String((e && e.message) || e).slice(0, 120) }); })));
  }
  return out;
}

/**
 * LEITURA IMEDIATA (20/12/2026): lê só comprovantes NOVOS ou TROCADOS (arquivo ainda sem leitura). Chamada ao anexar/substituir (gancho de gravação do pag)
 * e por um agendador curto como rede de segurança. Não classifica, não grava em lançamento, não confirma. Sem leitura nova = sem custo.
 */
export async function lerNovos({ arquivos = null, por = NOME_ROBO, limite = 12 } = {}) {
  const k = await lerChaves(["rc_cfg", "rc_imediato"]), cfg = cfgDe(k.rc_cfg);
  if (!cfg.ligado || !cfg.lerIA) return { lidos: 0, motivo: "Leitura automática desligada" };
  if (!iaLigada()) return { lidos: 0, motivo: "Leitura por IA desligada neste servidor (COMPROVANTES_IA e chave da IA)" };
  if (!arquivos && !cfg.lerAtrasados) return { lidos: 0, motivo: "Estoque antigo só com Executar agora" };   // o agendador de 15 minutos não toca no estoque antigo
  const fila = (arquivos || (await planejarLote()).arquivos).slice(0, limite);
  if (!fila.length) return { lidos: 0, motivo: "Nada novo para ler" };
  const l = await lerLista(fila, por, k.rc_cfg);
  if (l.lidos || l.erros.length) {
    const ant = k.rc_imediato || {};
    await gravarChaves({ rc_imediato: { ts: Date.now(), por, lidos: l.lidos, erros: l.erros.slice(0, 5), totalLidos: (ant.totalLidos || 0) + l.lidos, tokensEntrada: (ant.tokensEntrada || 0) + l.entrada, tokensSaida: (ant.tokensSaida || 0) + l.saida } }, por).catch(() => {});
  }
  return { lidos: l.lidos, deCache: l.deCache, erros: l.erros, parouOrcamento: l.parouOrcamento, tokens: { entrada: l.entrada, saida: l.saida } };
}

export async function salvarConfig(parcial, por) {
  const atual = cfgDe((await lerChaves(["rc_cfg"])).rc_cfg), nova = cfgDe(Object.assign({}, atual, parcial || {}));
  await gravarChaves({ rc_cfg: nova }, por || NOME_ROBO);
  return nova;
}

export async function estadoDoRoboComprovantes({ agora = Date.now(), completo = false } = {}) {
  const k = await lerChaves(["rc_cfg", "rc_ultima", "rc_total", "rc_lock", "rc_imediato"]), cfg = cfgDe(k.rc_cfg);
  const plano = completo ? await planejarLote().catch(() => null) : null;   // o plano lê o módulo inteiro: só com ?completo=1 (a barra do Direcionar usa o que a última execução guardou)
  return { cfg, ultima: k.rc_ultima || null, imediato: k.rc_imediato || null, orcamento: situacaoOrcamento(await gastoDoMes(agora), k.rc_cfg, agora), total: k.rc_total || { execucoes: 0, lidos: 0, tokensEntrada: 0, tokensSaida: 0 }, proxima: cfg.ligado ? proximoHorario(cfg, agora) : 0,
    emAndamento: !!(k.rc_lock && k.rc_lock.ts && agora - k.rc_lock.ts < LIMITE_LOCK_MS),
    pendentes: plano ? { comprovantes: plano.comprovantes, lidos: plano.jaLidos, semLeitura: plano.faltam, estimativaTokens: plano.estimativaTokens } : null,
    iaDisponivel: iaLigada() && !!String(process.env.ANTHROPIC_API_KEY || "").trim(), correcaoValorLigada: autoLigada(), gravaOficial: simulacao("pag") || cfgDe(k.rc_cfg).gravarOficial };
}

export async function rodarRoboComprovantes({ forcar = false, seco = false, por = NOME_ROBO, agora = Date.now(), lerIa = null } = {}) {
  const k = await lerChaves(["rc_cfg", "rc_ultima", "rc_total", "rc_lock"]), cfg = cfgDe(k.rc_cfg);
  if (!forcar && !cfg.ligado) return { rodou: false, motivo: "Robô desligado" };
  if (!forcar && !devido(cfg, (k.rc_ultima || {}).ts, agora)) return { rodou: false, motivo: "Fora do horário", proxima: proximoHorario(cfg, agora) };
  if (k.rc_lock && k.rc_lock.ts && agora - k.rc_lock.ts < LIMITE_LOCK_MS) return { rodou: false, motivo: "Outra execução em andamento" };
  const marca = { ts: agora, por, id: Math.random().toString(36).slice(2) };
  await gravarChaves({ rc_lock: marca }, por);
  if (((await lerChaves(["rc_lock"])).rc_lock || {}).id !== marca.id) return { rodou: false, motivo: "Outra execução em andamento" };
  const ini = Date.now(), simulado = simulacao("pag"), grava = !seco && (simulado || cfg.gravarOficial === true);
  const res = { ts: agora, por, seco: !grava, simulacao: simulado, cfg, iaUsada: false, lidos: 0, errosIa: [], contas: [], avisos: [], valores: [], puladas: [], pendentes: {}, erro: null };
  try {
    // 1. leituras novas pela IA (só com autorização e dentro do limite; o cache impede cobrar o mesmo arquivo duas vezes)
    const plano = await planejarLote();
    res.pendentes.semLeituraAntes = plano.faltam; res.restamSemLeitura = plano.faltam;
    const querIa = lerIa === null ? cfg.lerIA : lerIa;
    const limiteIa = forcar ? Math.min(cfg.limiteLeituras, cfg.limiteManual) : cfg.lerAtrasados ? cfg.limiteLeituras : 0;   // agendado só lê o estoque antigo se o Marcus ligar lerAtrasados
    if (querIa && !seco && plano.faltam > 0 && limiteIa > 0) {
      if (!iaLigada()) res.iaMotivo = "Leitura por IA desligada neste servidor (COMPROVANTES_IA)";
      else { const l = await lerLista(plano.arquivos.slice(0, limiteIa), por, k.rc_cfg); if (l.parouOrcamento) res.iaMotivo = "Orçamento mensal da leitura por IA atingido"; res.iaUsada = true; res.lidos = l.lidos; res.restamSemLeitura = Math.max(0, plano.faltam - l.lidos); res.errosIa = l.erros.slice(0, 10);
        res.tokensEstimados = { entrada: l.entrada, saida: l.saida }; }
    } else if (querIa === false) res.iaMotivo = "Leitura por IA não autorizada: usa só leituras já guardadas";
    // 2. conta pelo comprovante (só o que for inequívoco)
    const lfs = await lerLancamentos(), leituras = (await todasLeituras()).leituras || {};
    if (cfg.preencherConta) {
      const p = planejarContas({ lfs, leituras, rotulos: rotulosOficiais(Object.values(lfs)), agora });
      res.pendentes = Object.assign(res.pendentes, p.pendentes);
      const porLf = {}; p.acoes.forEach((a) => { (porLf[a.lfKey] = porLf[a.lfKey] || []).push(a); });
      for (const lfKey of Object.keys(porLf)) {
        const r = aplicarAcoes(lfs[lfKey], porLf[lfKey], { agora, por });
        const v = r.feitas.map((a) => ({ lf: lfs[lfKey].id, nome: lfs[lfKey].nome, tipo: a.tipo, conta: a.rotulo || null, texto: a.texto || null }));
        if (grava && r.feitas.length) {
          const antes = JSON.stringify(lfs[lfKey]);
          try { await (await import("@/server/estado-modulo")).gravarModulo("pag", { [lfKey]: r.lf }, "chaves", ID_ROBO, (guardado, novo) => { if (JSON.stringify(guardado[lfKey]) !== antes) throw Object.assign(new Error("Lançamento mexido durante a rodada"), { conflito: true }); return novo; }); }
          catch (e) { res.puladas.push({ lf: lfs[lfKey].id, motivo: String((e && e.message) || e).slice(0, 120) }); continue; }
        }
        v.forEach((x) => (x.tipo === "conta" ? res.contas : res.avisos).push(x)); r.puladas.forEach((x) => res.puladas.push({ lf: lfs[lfKey].id, motivo: x.motivo }));
      }
    }
    // 2b. classificação de todos os pendentes (conta, valor, parcelas, duplicidade, divergência): só relatório, nunca grava
    try { const cl = classificarPendentes({ lfs, leituras }); res.classe = { total: cl.total, porEstado: cl.porEstado }; res.itens = cl.itens.slice(0, MAX_LISTA); res.itensTotal = cl.itens.length; } catch (e) { res.classeErro = String((e && e.message) || e).slice(0, 120); }
    // 3. valor: só pela regra de domain/correcao-valor.js (uma divergência, ≤ R$ 100,00 e ≤ 10%, legível, não confirmado); histórico e auditoria ficam com a própria correção
    if (cfg.corrigirValor && grava && autoLigada()) {
      // só os pagamentos que já têm leitura guardada (sem leitura não há o que corrigir; evita varrer centenas de pagamentos à toa)
      const pids = []; Object.values(lfs).forEach((lf) => { if (lf.conferido) return; (lf.linhas || []).forEach((l) => { const p0 = (l.partes || [])[0];
        if (l && l.pid && l.tipo === "pagamento" && !l.isento && (l.partes || []).length === 1 && p0.comprovante && !p0.ok && leituras[arqDoComprovante(p0.comprovante)]) pids.push(String(l.pid)); });
      });
      const c = pids.length ? await corrigirAuto({ id: ID_ROBO }, { pids }) : { feitas: [], puladas: [] };
      res.valores = c.feitas.map((x) => ({ pid: x.pid, nome: x.revendedora, de: x.de, para: x.para })); res.puladasValor = c.puladas.length;
    } else if (cfg.corrigirValor) res.valorMotivo = seco ? "Execução seca: não grava" : !grava ? "Gravação oficial desligada" : "Correção automática desligada neste servidor";
  } catch (e) { res.erro = String((e && e.message) || e).slice(0, 300); }
  res.ms = Date.now() - ini; res.contas = res.contas.slice(0, MAX_LISTA); res.avisos = res.avisos.slice(0, MAX_LISTA); res.valores = res.valores.slice(0, MAX_LISTA);
  const total = Object.assign({ execucoes: 0, lidos: 0, tokensEntrada: 0, tokensSaida: 0 }, k.rc_total || {});
  if (!seco) { total.execucoes++; total.lidos += res.lidos; total.tokensEntrada += (res.tokensEstimados || {}).entrada || 0; total.tokensSaida += (res.tokensEstimados || {}).saida || 0; }
  try { await gravarChaves(Object.assign({ rc_lock: { ts: 0, por, id: marca.id } }, seco ? {} : { rc_ultima: res, rc_total: total }), por); } catch (e) { res.erro = res.erro || "Não consegui gravar o relatório: " + String(e && e.message).slice(0, 120); }
  return Object.assign({ rodou: true }, res, { proxima: cfg.ligado ? proximoHorario(cfg, agora) : 0 });
}
