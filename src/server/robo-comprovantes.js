// ROBÔ DE CONFERÊNCIA DE COMPROVANTES, lado do SERVIDOR (Marcus, 19/12/2026). Regras em apps/montagem/domain/robo-comprovantes.js.
// Reaproveita o que já existe: leitor de IA (comprovante-leitura.js, com cache por arquivo: o mesmo arquivo nunca é cobrado duas vezes),
// motor de conferência (comprovante-conferir.js) e correção de valor (correcao-valor.js, mesmos critérios). Não cria outro leitor.
// Quem chama: scripts/robo-comprovantes.mjs (tarefa agendada do Windows, de 10 em 10 minutos; só roda no horário configurado), a rota /api/automatico/comprovantes
// (agendador da Vercel ou Financeiro) e o botão "Rodar agora". Fica DESLIGADO até o Marcus ligar (rc_cfg.ligado). Nunca confirma pagamento nem dá baixa.
// Estado: rc_cfg (configuração), rc_ultima (última execução), rc_total (acumulado), rc_lock (trava), rc_imediato (leitura na hora), rc_tick (batimento do agendador), rc_gasto_falhas_<mês> (tokens de tentativas que falharam).
// Na 3110 ficam em arquivo local à parte (fora do registro de decisões); fora dela, na tabela PRÓPRIA sorelly.robo_comprovantes_estado. O estado do robô NUNCA fica no módulo pag (a tela apaga do pag a chave que não conhece).
// CICLO (rodada DIR-20261220): (1) comprovante novo ou trocado é lido logo depois de gravado (gancho → fila → leitura; rc_imediato); (2) a fila de 15 minutos recupera o que falhou (rc_tick tipo "novos");
// (3) as revisões das 12h e das 17h de Brasília reaproveitam as leituras guardadas e só leem o estoque antigo com lerAtrasados (rc_tick tipo "revisao"; rc_ultima.leituraEfetiva separa revisão sem arquivo novo de leitura de fato).
// LIMITES: a tentativa conta na RESERVA (processo que cai depois da resposta da IA não relê sem limite: até 5 por arquivo); a reserva tem dono (a marca de hora de quem reservou) e só o dono a solta;
// o teto do mês é conferido antes de cada grupo de 4 e inclui os tokens das respostas que falharam.
// Fora da 3110, só grava em lançamentos se rc_cfg.gravarOficial for ligado por decisão do Marcus; do contrário a execução é "seca" (relatório, sem gravar).
import fs from "node:fs";
import path from "node:path";
import { consulta } from "@/server/db";
import { ativo as simulacao, overlayDe } from "@/server/decisoes-3110";
import { garantirTabelaLeitura, iaLigada, lerComprovante, planejarLote, todasLeituras } from "@/server/comprovante-leitura";
import { autoLigada, corrigirAuto } from "@/server/correcao-valor";
import { cpDoServidor } from "@/server/beneficiarios-pix";
import { NOME_ROBO, mesDe, situacaoOrcamento, somarGasto, aplicarAcoes, classificarPendentes, arqDoComprovante, cfgDe, devido, planejarContas, proximoHorario, rotulosOficiais } from "@/apps/montagem/domain/robo-comprovantes";

export const LIMITE_LOCK_MS = 15 * 60000;
const ID_ROBO = "robo-comprovantes";
const MAX_LISTA = 40, MAX_ITENS = 600;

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
  const mes = mesDe(agora); let entrada = 0, saida = 0;
  try { await garantirTabelaLeitura(); const r = await consulta("select coalesce(sum(entrada),0)::bigint e, coalesce(sum(saida),0)::bigint s from sorelly.comprovante_leitura where entrada is not null and to_char(criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM') = $1", [mes]); entrada = Number(r.rows[0].e); saida = Number(r.rows[0].s); }
  catch (e) { /* tabela indisponível: segue só com as falhas */ }
  try { const fl = (await lerChaves([CHAVE_FALHAS(mes)]))[CHAVE_FALHAS(mes)]; if (fl) { entrada += Number(fl.entrada) || 0; saida += Number(fl.saida) || 0; } } catch (e) { /* sem registro de falhas */ }
  return { mes, entrada, saida };
}
// TOKENS DE TENTATIVA QUE FALHOU (resposta fora do formato, leitura que não gravou): a IA cobrou, mas não há linha em comprovante_leitura. Ficam somados por mês, na tabela do robô, e entram no teto.
const CHAVE_FALHAS = (mes) => "rc_gasto_falhas_" + mes;
async function somarFalhas(entrada, saida, n, agora) {
  const e = Math.max(0, Number(entrada) || 0), s = Math.max(0, Number(saida) || 0); if (!e && !s) return;
  const chave = CHAVE_FALHAS(mesDe(agora));
  if (simulacao("pag")) { const a = (lerArq())[chave] || {}; return gravarChaves({ [chave]: { entrada: (a.entrada || 0) + e, saida: (a.saida || 0) + s, n: (a.n || 0) + n } }); }
  await garantirRc();   // soma no próprio banco (uma instrução): dois processos somando ao mesmo tempo não perdem um ao outro
  await consulta("insert into sorelly.robo_comprovantes_estado (chave, valor) values ($1, jsonb_build_object('entrada', $2::bigint, 'saida', $3::bigint, 'n', $4::int)) on conflict (chave) do update set valor = jsonb_build_object('entrada', coalesce((robo_comprovantes_estado.valor->>'entrada')::bigint, 0) + $2::bigint, 'saida', coalesce((robo_comprovantes_estado.valor->>'saida')::bigint, 0) + $3::bigint, 'n', coalesce((robo_comprovantes_estado.valor->>'n')::int, 0) + $4::int), atualizado_em = now()", [chave, e, s, n]);
}
async function lerLancamentos() {
  const r = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'lf\\_%'");
  const out = {}; r.rows.forEach((x) => { if (x.value && x.value.id) out[x.key] = x.value; });
  const ov = overlayDe("pag"); Object.keys(ov).forEach((k) => { if (!k.startsWith("lf_")) return; if (ov[k] && ov[k].id) out[k] = ov[k]; else delete out[k]; });
  return out;
}

// FILA DE LEITURA (20/12/2026): todo arquivo a ler passa por sorelly.robo_comprovantes_fila. A reserva (claim) impede dois processos de ler, e cobrar, o mesmo arquivo; erro volta para a fila
// (até 5 tentativas) e o agendador de 15 minutos tenta de novo. Arquivo já lido sai da fila sem custo (cache por arquivo em comprovante-leitura.js).
let tabelaFila = null;
const garantirFila = () => (tabelaFila = tabelaFila || consulta("create table if not exists sorelly.robo_comprovantes_fila (arquivo text primary key, tentativas int not null default 0, claim timestamptz, erro text, criado_em timestamptz not null default now())").catch((e) => { tabelaFila = null; throw e; }));   // performance-ok: create table if not exists, uma vez por processo
export async function enfileirar(arquivos) {
  const l = [...new Set((arquivos || []).map(String))]; if (!l.length) return 0;
  await garantirFila();
  const r = await consulta("insert into sorelly.robo_comprovantes_fila (arquivo) select unnest($1::text[]) on conflict (arquivo) do nothing", [l]);
  return r.rowCount || 0;
}
export const MAX_TENTATIVAS = 5;
// RESERVA: uma instrução só no banco (dois processos ao mesmo tempo: só um leva cada arquivo). A tentativa conta AQUI, antes de chamar a IA: se o processo cair depois da resposta, a tentativa já está contada
// e o arquivo não é relido sem limite. `marca` = a hora da reserva, que identifica o dono: só quem reservou solta ou marca erro (reserva vencida e retomada por outro processo não é desfeita pelo primeiro).
async function reservar(arquivos, limite, marca) {
  const l = [...new Set((arquivos || []).map(String))].slice(0, Math.max(0, limite)); if (!l.length) return [];
  await garantirFila();
  const r = await consulta("insert into sorelly.robo_comprovantes_fila (arquivo, claim, tentativas) select unnest($1::text[]), $2::timestamptz, 1 on conflict (arquivo) do update set claim = $2::timestamptz, tentativas = robo_comprovantes_fila.tentativas + 1 where (robo_comprovantes_fila.claim is null or robo_comprovantes_fila.claim < now() - interval '6 minutes') and robo_comprovantes_fila.tentativas < " + MAX_TENTATIVAS + " returning arquivo", [l, marca]);
  return r.rows.map((x) => x.arquivo);
}
/** Decisão de pessoa (nunca automática): zera as tentativas de arquivos que esgotaram o limite, para o agendador tentar de novo. Devolve quantos voltaram. */
export async function liberarTentativas(arquivos) {
  const l = [...new Set((arquivos || []).map(String))]; if (!l.length) return 0;
  await garantirFila();
  const r = await consulta("update sorelly.robo_comprovantes_fila set tentativas = 0, claim = null where arquivo = any($1)", [l]);
  return r.rowCount || 0;
}
async function filaPendente(limite) {
  await garantirFila();
  const r = await consulta("select arquivo from sorelly.robo_comprovantes_fila where tentativas < " + MAX_TENTATIVAS + " and (claim is null or claim < now() - interval '6 minutes') order by criado_em limit $1", [limite]);
  return r.rows.map((x) => x.arquivo);
}
async function lerReservados(arquivos, por, cfgBruta, limite, deps) {
  const marca = new Date().toISOString().replace(/\d{3}Z$/, String(Math.floor(Math.random() * 1000)).padStart(3, "0") + "Z");   // hora da reserva com os milésimos sorteados: dois processos no mesmo instante têm marcas diferentes
  const meus = await reservar(arquivos, limite, marca);
  const out = await lerLista(meus, por, cfgBruta, deps);
  const falhos = new Set(out.erros.map((x) => x.arquivo)), ok = meus.filter((a) => out.feitos.has(a)), sobra = meus.filter((a) => !out.feitos.has(a) && !falhos.has(a));
  if (sobra.length) await consulta("update sorelly.robo_comprovantes_fila set claim = null, tentativas = greatest(tentativas - 1, 0) where arquivo = any($1) and claim = $2::timestamptz", [sobra, marca]).catch(() => {});   // parou no orçamento antes de tentar: volta para a fila e devolve a tentativa contada na reserva
  if (ok.length) await consulta("delete from sorelly.robo_comprovantes_fila where arquivo = any($1)", [ok]).catch(() => {});   // leitura guardada: sai da fila (não depende do dono: a leitura já existe)
  for (const e of out.erros) await consulta("update sorelly.robo_comprovantes_fila set claim = null, erro = $2 where arquivo = $1 and claim = $3::timestamptz", [e.arquivo, String(e.erro).slice(0, 200), marca]).catch(() => {});   // a tentativa já foi contada na reserva
  return Object.assign(out, { reservados: meus.length });
}

// lê uma lista de arquivos, 4 por vez; o cache por arquivo (lerComprovante) faz o mesmo arquivo nunca ser cobrado duas vezes. Conta o uso REAL de tokens e para ao estourar o orçamento do mês.
async function lerLista(arquivos, por, cfgBruta, deps) {
  const out = { lidos: 0, deCache: 0, erros: [], entrada: 0, saida: 0, parouOrcamento: false, feitos: new Set(), falhasEntrada: 0, falhasSaida: 0, falhasCobradas: 0 };
  for (let i = 0; i < arquivos.length; i += 4) {
    // TETO DO MÊS: conferido no banco antes de CADA grupo (o gasto de outro processo, e as falhas cobradas, já aparecem). O que este processo gastou neste grupo e ainda não gravou entra pela soma local das falhas pendentes.
    const gasto = await gastoDoMes(Date.now());
    if (situacaoOrcamento(somarGasto(gasto, out.falhasEntrada, out.falhasSaida, Date.now()), cfgBruta, Date.now()).estourou) { out.parouOrcamento = true; break; }   // orçamento do mês acabou: não chama a IA
    await Promise.all(arquivos.slice(i, i + 4).map((a) => lerComprovante(a, Object.assign({ confirmo: true, por }, deps ? { deps } : {})).then((r) => {
      if (r.guardou === false) {   // a IA respondeu e cobrou, mas a leitura não ficou no banco: o arquivo NÃO sai da fila (o agendador tenta gravar de novo) e o uso entra no teto como falha
        if (!r.deCache && r.uso) { out.entrada += r.uso.entrada || 0; out.saida += r.uso.saida || 0; out.falhasEntrada += r.uso.entrada || 0; out.falhasSaida += r.uso.saida || 0; out.falhasCobradas++; }
        out.erros.push({ arquivo: a, erro: "Leitura feita, mas não gravada no banco" }); return;
      }
      out.feitos.add(a); if (r.deCache) { out.deCache++; return; } out.lidos++; if (r.uso) { out.entrada += r.uso.entrada || 0; out.saida += r.uso.saida || 0; }
    }).catch((e) => {
      if (e && e.uso) { out.entrada += e.uso.entrada || 0; out.saida += e.uso.saida || 0; out.falhasEntrada += e.uso.entrada || 0; out.falhasSaida += e.uso.saida || 0; out.falhasCobradas++; }
      out.erros.push({ arquivo: a, erro: String((e && e.message) || e).slice(0, 120) + (e && e.detalhe ? " [" + String(e.detalhe).slice(0, 76) + "]" : "") });   // 29/12/2026: a forma da resposta que não serviu fica no erro da fila
    })));
    if (out.falhasEntrada || out.falhasSaida) { await somarFalhas(out.falhasEntrada, out.falhasSaida, out.falhasCobradas, Date.now()).catch(() => {}); out.falhasEntrada = 0; out.falhasSaida = 0; out.falhasCobradas = 0; }
  }
  return out;
}

/**
 * LEITURA DOS NOVOS (20/12/2026): lê comprovantes NOVOS ou TROCADOS. Três portas:
 *  1. gancho (arquivos informados): lê na hora o que acabou de ser anexado;
 *  2. agendador de 15 minutos (sem arquivos): primeiro a FILA de retentativa (o que falhou na hora), depois, só com cfg.lerAtrasados ou {atrasados:true}, o estoque antigo sem leitura;
 *  3. {atrasados:true} (pedido do Marcus, rota ?lote=1): lê o estoque antigo em lotes, respeitando o orçamento.
 * Não classifica, não grava em lançamento, não confirma. Sem leitura nova = sem custo.
 */
export async function lerNovos({ arquivos = null, por = NOME_ROBO, limite = null, atrasados = false, deps = null } = {}) {   // deps: leitor simulado, só em teste (ver comprovante-leitura.js › lerComprovante)
  const k = await lerChaves(["rc_cfg", "rc_imediato"]), cfg = cfgDe(k.rc_cfg);
  if (!cfg.ligado || !cfg.lerIA) return { lidos: 0, motivo: "Leitura automática desligada" };
  if (!(deps && deps.lerIa) && !iaLigada()) return { lidos: 0, motivo: "Leitura por IA desligada neste servidor (COMPROVANTES_IA e chave da IA)" };
  const teto = limite || (arquivos ? 30 : atrasados ? 40 : cfg.limiteTick);
  let fila = arquivos ? arquivos : await filaPendente(teto);
  if (!arquivos && fila.length < teto && (cfg.lerAtrasados || atrasados)) fila = fila.concat((await planejarLote()).arquivos.filter((a) => !fila.includes(a)).slice(0, teto - fila.length));
  if (!fila.length) return { lidos: 0, motivo: "Nada novo para ler" };
  const l = await lerReservados(fila, por, k.rc_cfg, teto, deps);
  if (l.lidos || l.erros.length || l.parouOrcamento) {
    const ant = k.rc_imediato || {};
    await gravarChaves({ rc_imediato: { ts: Date.now(), por, origem: arquivos ? "anexo" : atrasados ? "lote" : "fila", lidos: l.lidos, erros: l.erros.slice(0, 5), parouOrcamento: l.parouOrcamento, totalLidos: (ant.totalLidos || 0) + l.lidos, tokensEntrada: (ant.tokensEntrada || 0) + l.entrada, tokensSaida: (ant.tokensSaida || 0) + l.saida } }, por).catch(() => {});
  }
  return { lidos: l.lidos, deCache: l.deCache, reservados: l.reservados, erros: l.erros, parouOrcamento: l.parouOrcamento, tokens: { entrada: l.entrada, saida: l.saida } };
}

// batimento: cada passada do agendador deixa a hora e o resultado (prova de que o cron da Vercel está rodando)
export async function registrarTick(tipo, resultado) { await gravarChaves({ rc_tick: { ts: Date.now(), tipo, lidos: (resultado && resultado.lidos) || 0, leituraEfetiva: !!(resultado && resultado.lidos > 0), motivo: (resultado && (resultado.motivo || resultado.erro)) || "", rodou: !resultado || resultado.rodou !== false } }, NOME_ROBO).catch(() => {}); }

export async function salvarConfig(parcial, por) {
  const atual = cfgDe((await lerChaves(["rc_cfg"])).rc_cfg), nova = cfgDe(Object.assign({}, atual, parcial || {}));
  await gravarChaves({ rc_cfg: nova }, por || NOME_ROBO);
  return nova;
}

export async function estadoDoRoboComprovantes({ agora = Date.now(), completo = false } = {}) {
  const k = await lerChaves(["rc_cfg", "rc_ultima", "rc_total", "rc_lock", "rc_imediato", "rc_tick"]), cfg = cfgDe(k.rc_cfg);
  const plano = completo ? await planejarLote().catch(() => null) : null;   // o plano lê o módulo inteiro: só com ?completo=1 (a barra do Direcionar usa o que a última execução guardou)
  return { cfg, ultima: k.rc_ultima || null, imediato: k.rc_imediato || null, tick: k.rc_tick || null, orcamento: situacaoOrcamento(await gastoDoMes(agora), k.rc_cfg, agora), total: k.rc_total || { execucoes: 0, lidos: 0, tokensEntrada: 0, tokensSaida: 0 }, proxima: cfg.ligado ? proximoHorario(cfg, agora) : 0,
    emAndamento: !!(k.rc_lock && k.rc_lock.ts && agora - k.rc_lock.ts < LIMITE_LOCK_MS),
    pendentes: plano ? { comprovantes: plano.comprovantes, lidos: plano.jaLidos, semLeitura: plano.faltam, estimativaTokens: plano.estimativaTokens } : null,
    iaDisponivel: iaLigada() && !!String(process.env.ANTHROPIC_API_KEY || "").trim(), correcaoValorLigada: autoLigada(), gravaOficial: simulacao("pag") || cfgDe(k.rc_cfg).gravarOficial };
}

export async function rodarRoboComprovantes({ forcar = false, seco = false, por = NOME_ROBO, agora = Date.now(), lerIa = null, deps = null } = {}) {   // deps: leitor simulado, só em teste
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
      if (!(deps && deps.lerIa) && !iaLigada()) res.iaMotivo = "Leitura por IA desligada neste servidor (COMPROVANTES_IA)";
      else { const l = await lerReservados(plano.arquivos, por, k.rc_cfg, limiteIa, deps); if (l.parouOrcamento) res.iaMotivo = "Orçamento mensal da leitura por IA atingido"; res.iaUsada = true; res.lidos = l.lidos; res.restamSemLeitura = Math.max(0, plano.faltam - l.lidos); res.errosIa = l.erros.slice(0, 10);
        res.tokensEstimados = { entrada: l.entrada, saida: l.saida }; }
    } else if (querIa === false) res.iaMotivo = "Leitura por IA não autorizada: usa só leituras já guardadas";
    // 2. conta pelo comprovante (só o que for inequívoco)
    const lfs = await lerLancamentos(), leituras = (await todasLeituras()).leituras || {};
    res.leiturasGuardadas = Object.keys(leituras).length; res.leituraEfetiva = res.lidos > 0;   // revisão sem arquivo novo (só reaproveita o que está guardado) x leitura de fato (a IA foi chamada nesta execução)
    const cp = await cpDoServidor().catch(() => null);   // cadastro único de beneficiários Pix (cp.benef) e destinos: a mesma regra da tela. Falha na leitura = só o legado (nunca aprova a mais)
    if (cfg.preencherConta) {
      const p = planejarContas({ lfs, leituras, rotulos: rotulosOficiais(Object.values(lfs)), agora, cp });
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
    try { const cl = classificarPendentes({ lfs, leituras, cp }); res.classe = { total: cl.total, porEstado: cl.porEstado }; res.itens = cl.itens.slice(0, MAX_ITENS); res.itensTotal = cl.itens.length; } catch (e) { res.classeErro = String((e && e.message) || e).slice(0, 120); }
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
