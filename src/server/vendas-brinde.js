// Composição de cada venda (acerto) da DevMaster: quanto é VENDA de verdade e quanto é brinde, troca, indicação ou premiação (Marcus, 27/10/2026).
// O "Valor de venda" da DevMaster (dmach.ach_valormerc) soma tudo isso. Os itens da venda (dmaci) trazem o TES de cada item:
//   VENDA (venda de mercadoria): até fevereiro/2026 S001, S002, S501, S502; de março em diante SOMENTE S001 e S002 (Marcus, 27/10/2026). S008 não é usado.
//   BRINDE (bonificação, brindes e prêmios): S009, S503
//   TROCA (remessa para troca): S006, S504
//   INDICAÇÃO: S007, S505
//   PREMIAÇÃO POR META: S011
//   OUTROS (industrialização, conserto, roubo, transferência): qualquer outro TES (ex.: S004 em jan–abr/2026)
// Venda sem brinde = valor de venda da DevMaster − brinde − troca − indicação − premiação − outros. Conferido nos casos Esthefanny (R$ 1.042,00) e Tayane (R$ 800,00).
// Base: desde 01/12/2025 (antes só 2026; 02/12/2026, Marcus: os últimos acertos da média atravessam a virada do ano, janela de 12 meses). Totais por mês seguem só de 2026. A carga roda em SEGUNDO PLANO e guarda o resultado no banco (sorelly.venda_composicao): venda fechada não muda, então
// cada atualização lê só as vendas novas e os últimos 60 dias (para pegar cancelamento). Primeira carga: cerca de 30 segundos.
import { todasAsPaginas } from "./devmaster2.js";
import { consulta } from "./db.js";
import { pegarVez } from "./cache-servidor.js";

const G = globalThis;
const INICIO = "2025-12-01";       // começo da base: cobre a janela de 12 meses da média a partir de 01/12/2026 (a carga lê para a frente, então a janela fica sempre coberta)
const ANO_TOTAIS = "2026-01-01";   // totais por mês (vm, resumo de vendas) e metas continuam só de 2026, como antes
const TES_VENDA = ["S001", "S002"];            // venda em qualquer época
const TES_VENDA_ATE_FEV = ["S501", "S502"];      // venda só até FIM_TES_ANTIGO; depois disso vira "outros"
const FIM_TES_ANTIGO = "2026-02-28";
const CATEGORIA = { S009: "brinde", S503: "brinde", S006: "troca", S504: "troca", S007: "indicacao", S505: "indicacao", S011: "premiacao" };
const VENDEDOR_FORA_DA_MEDIA = ["EK"];          // EK = LEILÃO: não é acerto, nunca entra na média de vendas (Marcus, 27/10/2026)
const ACERTO_A_CADA = 20 * 60 * 1000;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const estado = () => (G.__sorellyBrinde = G.__sorellyBrinde || { rodando: false, etapa: "", pct: 0, erro: "", pronto: false, concluidaEm: 0, vendas: 0, verificouBanco: false });

async function garantirTabelas() {
  if (G.__sorellyBrindeTabelas) return;   // uma vez por execução do servidor
  await consulta(`create table if not exists sorelly.venda_composicao (
    venda text primary key, cliente text not null, emissao date not null, venda_dm numeric not null default 0,
    brinde numeric not null default 0, troca numeric not null default 0, indicacao numeric not null default 0, premiacao numeric not null default 0, outros numeric not null default 0,
    atualizada_em timestamptz not null default now())`);
  await consulta("alter table sorelly.venda_composicao add column if not exists acerto_dm numeric, add column if not exists comissao numeric, add column if not exists faturada date, add column if not exists vendedor text");   // valor do acerto e comissão da DevMaster; vendedor = código na DevMaster (EK = Leilão) (27/10/2026)
  await consulta("create index if not exists venda_composicao_cliente on sorelly.venda_composicao (cliente)");
  await consulta("create table if not exists sorelly.venda_composicao_estado (id int primary key, concluida_em timestamptz, vendas int)");
  G.__sorellyBrindeTabelas = true;
}

function isoDiaBR(deslocaDias = 0) {
  const d = new Date(Date.now() + deslocaDias * 86400000);
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const g = (t) => p.find((x) => x.type === t).value;
  return g("year") + "-" + g("month") + "-" + g("day");
}
const cod6 = (n) => String(n).padStart(6, "0");

// Lê vendas novas (e os últimos 60 dias), soma os itens que NÃO são venda e grava. Nunca roda duas vezes ao mesmo tempo.
export async function sincronizarBrindes({ completo = false } = {}) {   // completo: relê 2026 inteiro (a regra de TES mudou)
  const s = estado();
  if (s.rodando) return;
  s.rodando = true; s.erro = ""; s.pct = 0; s.etapa = "Lendo as vendas";
  try {
    await garantirTabelas();
    const tem = await consulta("select count(*)::int as n from sorelly.venda_composicao");
    const semAcerto = await consulta("select count(*)::int as n from sorelly.venda_composicao where acerto_dm is null or faturada is null or vendedor is null");
    const base = await consulta("select exists(select 1 from sorelly.venda_composicao where coalesce(faturada, emissao) < $1) as tem", [ANO_TOTAIS]), cobre = !!(base.rows[0] && base.rows[0].tem);   // base de antes de 02/12/2026 (só 2026): relê desde INICIO uma vez   // linhas antigas, sem o valor do acerto ou sem o vendedor: relê tudo uma vez
    const desde = !completo && tem.rows[0].n > 0 && semAcerto.rows[0].n === 0 && cobre ? (isoDiaBR(-60) < INICIO ? INICIO : isoDiaBR(-60)) : INICIO;
    const vendas = (await todasAsPaginas("dmach", { filtro: { ach_situacao: "F", ach_datafat: { gte: desde + "T00:00:00" } }, campos: ["ach_codigo", "ach_cliente", "ach_emissao", "ach_datafat", "ach_valormerc", "ach_valortotal", "ach_valordesc", "ach_datacanc", "ach_vendedor"] })).filter((x) => !x.ach_datacanc);
    if (!vendas.length) { s.pronto = true; s.concluidaEm = Date.now(); return; }
    const codigos = vendas.map((x) => Number(x.ach_codigo)).filter(Number.isFinite), minC = Math.min(...codigos), maxC = Math.max(...codigos);
    // itens que NÃO são venda, em faixas de 1.000 códigos, 4 faixas por vez
    s.etapa = "Lendo os brindes, trocas e prêmios";
    const faixas = []; for (let a = minC; a <= maxC; a += 1000) faixas.push([a, Math.min(a + 999, maxC)]);
    const soma = new Map(), dataDe = new Map(vendas.map((x) => [x.ach_codigo, String(x.ach_datafat || x.ach_emissao).slice(0, 10)]));
    let feitas = 0;
    const lerFaixa = async ([a, b]) => {
      const it = await todasAsPaginas("dmaci", { filtro: { aci_tes: { notin: TES_VENDA }, aci_venda: { gte: cod6(a), lte: cod6(b) } }, campos: ["aci_venda", "aci_tes", "aci_valortotal"] });
      it.forEach((x) => { if (TES_VENDA_ATE_FEV.includes(x.aci_tes) && (dataDe.get(x.aci_venda) || "9999") <= FIM_TES_ANTIGO) return; const o = soma.get(x.aci_venda) || { brinde: 0, troca: 0, indicacao: 0, premiacao: 0, outros: 0 }; o[CATEGORIA[x.aci_tes] || "outros"] += Number(x.aci_valortotal) || 0; soma.set(x.aci_venda, o); });
      feitas++; s.pct = Math.round((feitas / faixas.length) * 90);
    };
    for (let k = 0; k < faixas.length; k += 4) await Promise.all(faixas.slice(k, k + 4).map(lerFaixa));
    // grava (em lotes de 500)
    s.etapa = "Guardando no banco";
    for (let k = 0; k < vendas.length; k += 500) {
      const lote = vendas.slice(k, k + 500), params = [], linhas = lote.map((x, i) => {
        const o = soma.get(x.ach_codigo) || { brinde: 0, troca: 0, indicacao: 0, premiacao: 0, outros: 0 }, b = i * 13;
        params.push(x.ach_codigo, x.ach_cliente, String(x.ach_emissao).slice(0, 10), r2(x.ach_valormerc), r2(o.brinde), r2(o.troca), r2(o.indicacao), r2(o.premiacao), r2(o.outros), r2(x.ach_valortotal), r2(x.ach_valordesc), String(x.ach_datafat || x.ach_emissao).slice(0, 10), String(x.ach_vendedor || ""));
        return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9},$${b + 10},$${b + 11},$${b + 12},$${b + 13})`;
      });
      await consulta(`insert into sorelly.venda_composicao (venda, cliente, emissao, venda_dm, brinde, troca, indicacao, premiacao, outros, acerto_dm, comissao, faturada, vendedor) values ${linhas.join(",")}
        on conflict (venda) do update set cliente = excluded.cliente, emissao = excluded.emissao, venda_dm = excluded.venda_dm, brinde = excluded.brinde, troca = excluded.troca, indicacao = excluded.indicacao, premiacao = excluded.premiacao, outros = excluded.outros, acerto_dm = excluded.acerto_dm, comissao = excluded.comissao, faturada = excluded.faturada, vendedor = excluded.vendedor, atualizada_em = now()`, params);
    }
    // venda cancelada depois: sai do banco (só dentro do período relido)
    await consulta("delete from sorelly.venda_composicao where coalesce(faturada, emissao) >= $1 and venda <> all($2::text[])", [desde, vendas.map((x) => x.ach_codigo)]);
    const n = await consulta("select count(*)::int as n from sorelly.venda_composicao");
    await consulta("insert into sorelly.venda_composicao_estado (id, concluida_em, vendas) values (1, now(), $1) on conflict (id) do update set concluida_em = now(), vendas = $1", [n.rows[0].n]);
    s.pronto = true; s.concluidaEm = Date.now(); s.vendas = n.rows[0].n; s.pct = 100; s.etapa = "Pronto";
  } catch (x) { s.erro = x.message || String(x); s.etapa = "Erro"; console.error("[vendas-brinde]", x); }
  finally { s.rodando = false; }
}

// Situação da carga. Na primeira chamada confere no banco se já houve uma carga completa.
export async function situacaoBrindes() {
  const s = estado();
  if (!s.verificouBanco) {
    s.verificouBanco = true;
    try { await garantirTabelas(); const r = await consulta("select concluida_em, vendas from sorelly.venda_composicao_estado where id = 1"); if (r.rows[0] && r.rows[0].concluida_em) { s.pronto = true; s.concluidaEm = new Date(r.rows[0].concluida_em).getTime(); s.vendas = r.rows[0].vendas; } }
    catch (x) { s.erro = x.message; }
  }
  return { pronto: s.pronto, rodando: s.rodando, pct: s.pct, etapa: s.etapa, erro: s.erro, concluidaEm: s.concluidaEm, vendas: s.vendas };
}

// Marca da última carga gravada no banco (30/11/2026): muda a cada carga completa. Quem guarda conta feita sobre a venda_composicao usa como chave
// (listaRevendedoras). Lida do banco, não da memória: outro servidor pode ter feito a carga. Falha = null (quem chama não usa o guardado).
export async function versaoComposicao() {
  try {
    const r = await consulta("select concluida_em, vendas from sorelly.venda_composicao_estado where id = 1");
    const l = r.rows[0];
    return l && l.concluida_em ? new Date(l.concluida_em).toISOString() + "|" + l.vendas : "";
  } catch (x) { return null; }
}

// Dispara a carga em segundo plano quando ainda não houve carga ou já passou o intervalo (ou quando o usuário pede para atualizar).
// 07/12/2026 (cache de vendas): a trava "rodando" valia só dentro de UM servidor; a Vercel abre vários e cada um lia a DevMaster.
// Agora, sem forcar, só UM servidor por intervalo faz a leitura (pegarVez no banco); os outros usam o que ele gravou. Se a leitura falhar, as vendas já gravadas ficam (nunca zera).
// Quem perde a vez espera 1 minuto antes de perguntar de novo (uma consulta pequena por minuto, no máximo).
const VEZ_CARGA = "vendas_brinde_carga";
export function iniciarCargaBrindes({ forcar = false } = {}) {
  const s = estado();
  if (s.rodando) return;
  if (!(forcar || !s.pronto || Date.now() - s.concluidaEm > ACERTO_A_CADA)) return;
  if (forcar) { sincronizarBrindes().catch(() => {}); return; }
  if (Date.now() - (s.perguntouEm || 0) < 60 * 1000) return;
  s.perguntouEm = Date.now();
  pegarVez(VEZ_CARGA, ACERTO_A_CADA - 60 * 1000).then(async (minha) => {
    if (minha) return sincronizarBrindes();
    const r = await consulta("select concluida_em from sorelly.venda_composicao_estado where id = 1");   // outro servidor fez: anota a hora dele
    const em = r.rows[0] && r.rows[0].concluida_em ? new Date(r.rows[0].concluida_em).getTime() : 0;
    if (em > s.concluidaEm) { s.concluidaEm = em; s.pronto = true; }
  }).catch(() => {});
}

// Venda sem brinde = valor de venda da DevMaster − tudo o que não é venda. Valor do acerto (o que a revendedora paga) = valor do acerto da DevMaster − o mesmo.
const NAO_VENDA = "(brinde + troca + indicacao + premiacao + outros)";
const LIQ = "(venda_dm - " + NAO_VENDA + ")", ACE = "(coalesce(acerto_dm, 0) - " + NAO_VENDA + ")";

// MÉDIA DE VENDAS (regra do Marcus, 27/10/2026; passo a passo e TES em docs/negocio/MEDIA-DE-VENDAS.md).
// Recebe as vendas de UMA revendedora: [{ data: "AAAA-MM-DD", valor (já sem brinde, troca, indicação, premiação e outros), brinde, vendedor }] e devolve as até 3 vendas que entram na média, da mais nova para a mais antiga:
//   1. Leilão (VENDEDOR_FORA_DA_MEDIA) não é acerto: sai.  2. Só vendas de até 12 meses.  3. Vendas do mesmo dia se juntam em UMA.
//   4. Dia que fecha em R$ 0 (só troca, brinde, indicação ou premiação) não é venda: sai.  5. Ficam as 3 últimas; quem tem menos de 3 usa as que tem.
// A diferença paga em indicação, premiação ou troca CONTA como venda (Marcus, 27/10/2026): só os itens de bônus saem do valor.
export function ultimasVendasDaMedia(vendas, n = 3) {
  const hoje = isoDiaBR(0), corte = (Number(hoje.slice(0, 4)) - 1) + hoje.slice(4), porDia = new Map();
  vendas.forEach((x) => {
    if (VENDEDOR_FORA_DA_MEDIA.includes(String(x.vendedor || "")) || !x.data || x.data < corte) return;
    const o = porDia.get(x.data) || { d: x.data, v: 0, b: 0 };
    o.v += Number(x.valor) || 0; o.b += Number(x.brinde) || 0;
    porDia.set(x.data, o);
  });
  return [...porDia.values()].filter((o) => o.v > 0.005).sort((a, b) => b.d.localeCompare(a.d)).slice(0, n).map((o) => ({ d: o.d, v: r2(o.v), b: r2(o.b) }));
}

// Vendas da média de ALGUMAS revendedoras (16/11/2026, valor automático do kit na listagem): {cliente: [{d, v, b}]}, da mais nova para a mais antiga, mesma regra de ultimasVendasDaMedia.
export async function ultimasVendasDeClientes(clientes, n = 3) {
  const lista = [...new Set((clientes || []).map((c) => String(c)))];
  const saida = {};
  lista.forEach((c) => { saida[c] = []; });
  if (!lista.length) return saida;
  await garantirTabelas();
  const r = await consulta(`select cliente, to_char(coalesce(faturada, emissao), 'YYYY-MM-DD') as dia, vendedor, ${LIQ} as liquida, brinde from sorelly.venda_composicao where cliente = any($1::text[])`, [lista]);
  const por = new Map();
  r.rows.forEach((x) => { const l = por.get(x.cliente) || por.set(x.cliente, []).get(x.cliente); l.push({ data: x.dia, valor: Number(x.liquida), brinde: Number(x.brinde), vendedor: x.vendedor }); });
  por.forEach((vendas, cliente) => { saida[cliente] = ultimasVendasDaMedia(vendas, n); });
  return saida;
}

// Totais por revendedora: venda sem brinde, brinde, nº de acertos e valor dos acertos por mês; e as vendas da média (ultimasVendasDaMedia). Só 2026.
export async function composicaoGeral() {
  await garantirTabelas();   // a coluna vendedor precisa existir antes de filtrar o Leilão
  const mensal = await consulta(`select cliente, to_char(coalesce(faturada, emissao), 'YYYY-MM') as mes, count(*)::int as n, sum(${LIQ}) as liquida, sum(${ACE}) as acerto, sum(brinde) as brinde, sum(troca) as troca, sum(indicacao) as indicacao, sum(premiacao) as premiacao
    from sorelly.venda_composicao where coalesce(faturada, emissao) >= $1 group by 1, 2`, [ANO_TOTAIS]);
  // Base da média: todas as vendas (o filtro do Leilão, dos 12 meses, do dia junto e do dia zerado está em ultimasVendasDaMedia). Venda ainda sem vendedor gravado conta até a próxima carga.
  const ult = await consulta(`select cliente, to_char(coalesce(faturada, emissao), 'YYYY-MM-DD') as dia, vendedor, ${LIQ} as liquida, brinde from sorelly.venda_composicao`);
  const m = new Map();
  const de = (c) => m.get(c) || m.set(c, { vm: {}, bm: {}, tm: {}, nm: {}, am: {}, v: [] }).get(c);
  mensal.rows.forEach((x) => { const o = de(x.cliente); o.vm[x.mes] = r2(x.liquida); o.bm[x.mes] = r2(x.brinde); o.tm[x.mes] = r2(Number(x.troca) + Number(x.indicacao) + Number(x.premiacao)); o.nm[x.mes] = x.n; o.am[x.mes] = r2(x.acerto); });
  const porCliente = new Map();
  ult.rows.forEach((x) => { const l = porCliente.get(x.cliente) || porCliente.set(x.cliente, []).get(x.cliente); l.push({ data: x.dia, valor: Number(x.liquida), brinde: Number(x.brinde), vendedor: x.vendedor }); });
  porCliente.forEach((vendas, cliente) => { const q = ultimasVendasDaMedia(vendas, 4); de(cliente).v = q.slice(0, 3); de(cliente).v4 = q; });   // v4 = os 4 últimos acertos da Ficha da revendedora (02/12/2026); a média do kit segue nos 3
  return m;
}

// Resumo de TODAS as vendas (não só das revendedoras da lista): por mês de 2026, ou de um dia (dia = "2026-10-26").
export async function resumoVendas(dia) {
  const r = await consulta(`select ${dia ? "to_char(coalesce(faturada, emissao), 'YYYY-MM-DD')" : "to_char(coalesce(faturada, emissao), 'YYYY-MM')"} as per, count(*)::int as acertos, count(distinct cliente)::int as clientes,
      sum(venda_dm) as bruta, sum(${LIQ}) as venda, sum(${ACE}) as acerto, sum(coalesce(comissao, 0)) as comissao, sum(brinde) as brinde, sum(troca) as troca, sum(indicacao) as indicacao, sum(premiacao) as premiacao, sum(outros) as outros
    from sorelly.venda_composicao where ${dia ? "coalesce(faturada, emissao) = $1" : "coalesce(faturada, emissao) >= $1"} group by 1 order by 1`, [dia || ANO_TOTAIS]);
  return r.rows.map((x) => ({ periodo: x.per, acertos: x.acertos, clientes: x.clientes, bruta: r2(x.bruta), venda: r2(x.venda), acerto: r2(x.acerto), comissao: r2(x.comissao), brinde: r2(x.brinde), troca: r2(x.troca), indicacao: r2(x.indicacao), premiacao: r2(x.premiacao), outros: r2(x.outros) }));
}

// Composição de cada venda de UMA revendedora (para a ficha). Chave: código da venda.
export async function composicaoDoCliente(cliente) {
  const r = await consulta("select venda, venda_dm, brinde, troca, indicacao, premiacao, outros, acerto_dm, vendedor, to_char(coalesce(faturada, emissao), 'YYYY-MM-DD') as dia from sorelly.venda_composicao where cliente = $1", [cliente]);
  const m = new Map();
  r.rows.forEach((x) => m.set(x.venda, { dia: x.dia, vendedor: x.vendedor, bruto: r2(x.venda_dm), brinde: r2(x.brinde), troca: r2(x.troca), indicacao: r2(x.indicacao), premiacao: r2(x.premiacao), outros: r2(x.outros), liquida: r2(Number(x.venda_dm) - Number(x.brinde) - Number(x.troca) - Number(x.indicacao) - Number(x.premiacao) - Number(x.outros)), acertoLiq: r2(Number(x.acerto_dm) - Number(x.brinde) - Number(x.troca) - Number(x.indicacao) - Number(x.premiacao) - Number(x.outros)) }));
  return m;
}

// HISTÓRICO DA MÉDIA (02/12/2026): a base cobre a janela de 12 meses? {desde, corte, completo}. desde = dia da venda mais antiga da base.
// completo = false quando a base ainda não chega ao mês do corte (carga desde INICIO ainda não feita). Com histórico incompleto, menos de 4 acertos NÃO quer dizer
// "poucos acertos" nem "kit novo" (calculoMediaKit). Guardado 10 minutos (a base muda a cada carga, de 20 em 20 minutos).
export async function historicoMedia() {
  const hoje = isoDiaBR(0), corte = (Number(hoje.slice(0, 4)) - 1) + hoje.slice(4), g = (G.__sorellyHistMedia = G.__sorellyHistMedia || { em: 0, desde: null });
  try {
    if (!g.desde || Date.now() - g.em > 10 * 60 * 1000) {
      await garantirTabelas();
      const r = await consulta("select to_char(min(coalesce(faturada, emissao)), 'YYYY-MM-DD') as desde from sorelly.venda_composicao");
      g.desde = (r.rows[0] && r.rows[0].desde) || null; g.em = Date.now();
    }
    return { desde: g.desde, corte, completo: !!g.desde && g.desde.slice(0, 7) <= corte.slice(0, 7) };
  } catch (x) { return { desde: null, corte, completo: false }; }
}
