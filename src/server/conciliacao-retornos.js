// CONCILIAÇÃO DE RETORNOS E PRÓXIMO MÊS COM A DEVMASTER (22/12/2026, Marcus). SÓ LEITURA: lê rpf/rpo (acertos e kits do admin) e a DevMaster (API 2: dmafi, dmafj, dmafk, dmzbl, dmzzx)
// em lote e devolve, por acerto, o estado do retorno e da condicional nova. Não grava, não gera condicional, não mexe em pagamento, comissão, faturamento nem estoque.
// A conta é determinística (domain/conciliacao-retornos.js, valores em centavos). Cache curto + uma execução por vez (se duas telas pedem juntas, as duas esperam a mesma).
import { lerPrefixos } from "./estado-itens.js";
import { todasAsPaginas } from "./devmaster2.js";
import { retornoDoAcerto, condNovaDoAcerto } from "../apps/montagem/domain/conciliacao-retornos.js";

const DESDE_PADRAO = "2026-10-23";
const TTL = 5 * 60 * 1000;
const G = globalThis;
const estado = (G.__conciliacaoRetornos = G.__conciliacaoRetornos || { porChave: new Map(), voando: new Map() });
const s = (x) => String(x == null ? "" : x).trim();
const dia = (x) => s(x).slice(0, 10);
const lotes = (l, n) => { const o = []; for (let i = 0; i < l.length; i += n) o.push(l.slice(i, i + n)); return o; };

function montarAcertos(rpf, rpo, desde) {
  const out = [];
  Object.keys(rpf).filter((c) => c.startsWith("a_")).forEach((chave) => {
    const ax = rpf["ax_" + chave.slice(2)] || null, v0 = rpf[chave];
    const v = v0 && ax ? Object.assign({}, v0, ax.recebimento ? { recebimento: ax.recebimento } : {}, ax.fin !== undefined ? { fin: ax.fin } : {}) : v0;
    if (!v || v._apagado || v.cancelado || v.tipo !== "acerto" || v.origem === "interno" || dia(v.data) < desde) return;
    out.push({ r: Object.assign({ id: chave.slice(2) }, v), kit: rpo["k_" + v.kitId] || null });
  });
  return out;
}

// lê chaves EXATAS (lerPrefixos só entende a classe a_ / ax_ / k_ inteira)
async function lerChaves(modulo, chaves, cli) {
  const { consulta } = await import("./db.js");
  const r = cli ? await cli.query("select chave, valor from sorelly.estado_item where modulo = $1 and chave = any($2::text[])", [modulo, chaves]) : await consulta("select chave, valor from sorelly.estado_item where modulo = $1 and chave = any($2::text[])", [modulo, chaves]);
  const o = {}; r.rows.forEach((l) => { o[l.chave] = l.valor; }); return o;
}

async function calcular(desde) {
  const [rpf, rpo] = await Promise.all([lerPrefixos("rpf", ["a_", "ax_"]), lerPrefixos("rpo", ["k_"])]);
  const acertos = montarAcertos(rpf, rpo, desde);
  const origs = [...new Set(acertos.flatMap((a) => (a.r.condicionaisSelecionadas || []).map(s).filter((n) => /^\d{1,10}$/.test(n))))];
  const informadas = [...new Set(acertos.map((a) => s(a.r.recebimento && a.r.recebimento.condNova && a.r.recebimento.condNova.numero)).filter((n) => /^\d{1,10}$/.test(n)))];
  const todasNums = [...new Set(origs.concat(informadas))];

  // cabeçalho (dmafi) das originais e das informadas
  const dmafi = {};
  for (const l of lotes(todasNums, 40)) {
    const linhas = await todasAsPaginas("dmafi", { filtro: { afi_codigo: { in: l } }, campos: ["afi_codigo", "afi_cliente", "afi_status", "afi_data", "afi_dtfechamento", "afi_qtditens", "afi_qtdvendido", "afi_qtdretitens"] });
    linhas.forEach((x) => { dmafi[s(x.afi_codigo)] = { cliente: s(x.afi_cliente), status: s(x.afi_status), data: dia(x.afi_data), fechamento: dia(x.afi_dtfechamento), qtditens: Number(x.afi_qtditens) || 0, qtdvendido: Number(x.afi_qtdvendido) || 0, qtdret: Number(x.afi_qtdretitens) || 0 }; });
  }
  // devoluções por peça (dmafk): soma por condicional, datas e o menor dm_id (para achar o usuário no log)
  const ret = {};
  for (const l of lotes(origs, 30)) {
    const linhas = await todasAsPaginas("dmafk", { filtro: { afk_condicional: { in: l } }, campos: ["dm_id", "afk_condicional", "afk_quantidade", "afk_data"] });
    linhas.forEach((x) => {
      const n = s(x.afk_condicional), o = ret[n] || (ret[n] = { qtd: 0, primeira: "", ultima: "", idLog: null });
      o.qtd += Number(x.afk_quantidade) || 0;
      const d = dia(x.afk_data); if (!o.primeira || d < o.primeira) o.primeira = d; if (d > o.ultima) o.ultima = d;
      if (o.idLog == null || x.dm_id < o.idLog) o.idLog = x.dm_id;
    });
  }
  // quem fez o retorno (log de usuário da DevMaster), quando existe
  const ids = Object.entries(ret).map(([n, o]) => [n, o.idLog]).filter((x) => x[1] != null);
  const usuarios = {};
  for (const l of lotes(ids, 40)) {
    const linhas = await todasAsPaginas("dmzbl", { filtro: { zbl_tabregistro: "dmafk", zbl_idregistro: { in: l.map((x) => x[1]) } }, campos: ["zbl_idregistro", "zbl_usuario", "zbl_local"] });
    linhas.forEach((x) => { const par = l.find((y) => String(y[1]) === String(x.zbl_idregistro)); if (par) usuarios[par[0]] = s(x.zbl_usuario); });
  }
  const codUsu = [...new Set(Object.values(usuarios).filter(Boolean))], nomes = {};
  for (const l of lotes(codUsu, 40)) (await todasAsPaginas("dmzzx", { filtro: { zzx_codigo: { in: l } }, campos: ["zzx_codigo", "zzx_nome"] })).forEach((x) => { nomes[s(x.zzx_codigo)] = s(x.zzx_nome); });
  Object.keys(ret).forEach((n) => { ret[n].por = nomes[usuarios[n]] || usuarios[n] || ""; });

  // candidatas da condicional nova: todas as condicionais da MESMA cliente (abertas e fechadas) emitidas desde o primeiro acerto com peças do próximo mês
  const comProx = acertos.filter((a) => (a.r.pecasProxCodigos || []).length);
  const clientes = [...new Set(comProx.map((a) => s(a.kit && a.kit.codRev)).filter(Boolean))];
  const menorData = comProx.reduce((m, a) => (dia(a.r.data) < m ? dia(a.r.data) : m), "9999-12-31");
  const candPorCliente = {};
  for (const l of lotes(clientes, 25)) {
    const linhas = await todasAsPaginas("dmafi", { filtro: { afi_cliente: { in: l }, afi_data: { gte: menorData } }, campos: ["afi_codigo", "afi_cliente", "afi_status", "afi_data"] });
    linhas.forEach((x) => { (candPorCliente[s(x.afi_cliente)] = candPorCliente[s(x.afi_cliente)] || []).push({ numero: s(x.afi_codigo), cliente: s(x.afi_cliente), status: s(x.afi_status), data: dia(x.afi_data) }); });
  }
  const numsCand = [...new Set(Object.values(candPorCliente).flat().map((c) => c.numero).concat(informadas))];
  const itensDe = {};
  for (const l of lotes(numsCand, 20)) {
    const linhas = await todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: l } }, campos: ["afj_condicional", "afj_produto", "afj_quantidade", "afj_valorun"] });
    linhas.forEach((x) => { const n = s(x.afj_condicional); (itensDe[n] = itensDe[n] || []).push({ codigo: s(x.afj_produto), qtd: Number(x.afj_quantidade) || 0, valor: Number(x.afj_valorun) || 0 }); });
  }
  // números que já são a condicional nova de algum acerto (rec.condNova) = pertencem a ele
  const usadoPor = {};
  acertos.forEach((a) => { const n = s(a.r.recebimento && a.r.recebimento.condNova && a.r.recebimento.condNova.numero); if (n) (usadoPor[n] = usadoPor[n] || []).push(a.r.id); });

  const porAcerto = {}, tot = { acertos: acertos.length, ret: {}, prox: {} };
  acertos.forEach((a) => {
    const r = a.r, cod = s(a.kit && a.kit.codRev);
    const r1 = retornoDoAcerto(r, a.kit, { conds: dmafi, ret });
    let p1 = { estado: "nao-aplica" };
    if ((r.pecasProxCodigos || []).length) {
      const cands = (candPorCliente[cod] || []).map((c) => Object.assign({}, c, { itens: itensDe[c.numero] || [] }));
      const n = s(r.recebimento && r.recebimento.condNova && r.recebimento.condNova.numero);
      const inf = n ? { numero: n, cliente: (dmafi[n] || {}).cliente, itens: itensDe[n] || [] } : null;
      p1 = condNovaDoAcerto(r, a.kit, cands, { outras: usadoPor, informada: inf });
      if (r1.estado !== "comprovado" && p1.estado === "pendente") p1 = Object.assign({}, p1, { estado: "sem-retorno", motivos: ["O retorno ainda não foi feito na DevMaster"] });
    }
    const rc = r.recebimento || {};
    porAcerto[r.id] = { ret: r1, prox: p1, rev: r.rev, rep: r.rep, data: dia(r.data), loc: { ok: !!rc.ok, bip: !!rc.bip, bipIni: !!rc.bipIni, enc: !!rc.encDm, retDm: !!rc.retDm, fat: !!rc.fat, cond: s(rc.condNova && rc.condNova.numero), pecasProx: (r.pecasProxCodigos || []).length } };
    tot.ret[r1.estado] = (tot.ret[r1.estado] || 0) + 1;
    tot.prox[p1.estado] = (tot.prox[p1.estado] || 0) + 1;
  });
  return { geradoEm: new Date().toISOString(), desde, totais: tot, porAcerto };
}

// uma execução por vez por "desde"; cache de 5 min; se a DevMaster cair devolve o último resultado bom (com aviso)
export async function conciliarRetornos({ desde = DESDE_PADRAO, forcar = false } = {}) {
  const ch = desde, agora = Date.now(), c = estado.porChave.get(ch);
  if (!forcar && c && agora - c.em < TTL) return Object.assign({}, c.dados, { cache: true });
  if (estado.voando.has(ch)) return estado.voando.get(ch);
  const p = calcular(desde).then((dados) => { estado.porChave.set(ch, { em: Date.now(), dados }); return dados; })
    .catch((e) => { if (c) return Object.assign({}, c.dados, { cache: true, aviso: "DevMaster indisponível agora; mostrando a última consulta" }); throw e; })
    .finally(() => estado.voando.delete(ch));
  estado.voando.set(ch, p);
  return p;
}
export { calcular as _calcular };

// ---------- CONFERÊNCIA NA HORA (no servidor) DE UM NÚMERO DE CONDICIONAL NOVA ----------
// Sem cache: lê a DevMaster agora. Usada pela tela e pela trava de gravação (PUT do rpf). Devolve {ok, estado, motivo, pecas, valor (centavos)}.
export async function validarCondNova(idAcerto, numero) {
  const num = s(numero);
  if (!/^\d{1,10}$/.test(num)) return { ok: false, estado: "invalido", motivo: "Número de condicional inválido" };
  const { consulta } = await import("./db.js");
  const rpf = await lerChaves("rpf", ["a_" + idAcerto, "ax_" + idAcerto]);
  const base = rpf["a_" + idAcerto], ax = rpf["ax_" + idAcerto];
  if (!base) return { ok: false, estado: "invalido", motivo: "Acerto não encontrado" };
  const r = Object.assign({ id: idAcerto }, base, ax && ax.recebimento ? { recebimento: ax.recebimento } : {}), kit = (await lerChaves("rpo", ["k_" + base.kitId]))["k_" + base.kitId] || null;
  const outro = await consulta("select chave from sorelly.estado_item where modulo = 'rpf' and chave like 'ax\\_%' and chave <> $1 and valor->'recebimento'->'condNova'->>'numero' = $2 limit 1", ["ax_" + idAcerto, num]);
  const cab = (await todasAsPaginas("dmafi", { filtro: { afi_codigo: { in: [num] } }, campos: ["afi_codigo", "afi_cliente", "afi_status", "afi_data"] }))[0];
  if (!cab) return { ok: false, estado: "divergente", motivo: "A DevMaster não tem a condicional " + num };
  const itens = (await todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: [num] } }, campos: ["afj_condicional", "afj_produto", "afj_quantidade", "afj_valorun"] })).map((x) => ({ codigo: s(x.afj_produto), qtd: Number(x.afj_quantidade) || 0, valor: Number(x.afj_valorun) || 0 }));
  const cand = { numero: num, cliente: s(cab.afi_cliente), status: s(cab.afi_status), data: dia(cab.afi_data), itens };
  const res = condNovaDoAcerto(r, kit, [cand], { outras: outro.rowCount ? { [num]: ["outro"] } : {}, informada: { numero: num, cliente: cand.cliente, itens } });
  const ok = res.estado === "localizada";   // gravar o número exige peças e valor comprovados (valor ausente ou incerto não passa)
  return { ok, estado: res.estado, motivo: ok ? "" : (res.motivos || []).join(" ") || "A condicional não bate com as peças do próximo mês", pecas: res.pecas || cand.itens.reduce((t, x) => t + x.qtd, 0), valor: res.valor || 0, cliente: cand.cliente };
}

// ---------- PRÉVIA DE REGULARIZAÇÃO HISTÓRICA (não grava nada) ----------
// auto = pode receber o carimbo de retorno da DevMaster sem decisão humana; revisar = precisa de gente (e o motivo).
export function previaRegularizacao(dados) {
  const auto = [], revisar = [], jaOk = [];
  Object.entries(dados.porAcerto).forEach(([id, x]) => {
    const l = x.loc;
    if (l.bip || l.enc) { jaOk.push(id); return; }
    if (x.ret.estado === "comprovado" && (x.prox.estado === "nao-aplica" || x.prox.estado === "localizada")) { auto.push({ id, rev: x.rev, rep: x.rep, data: x.data, pecas: x.ret.pecas, retornoEm: x.ret.data, por: x.ret.por, prox: x.prox.numero || "" }); return; }
    if (x.ret.estado === "comprovado") revisar.push({ id, rev: x.rev, rep: x.rep, data: x.data, motivo: "Retorno comprovado, Próximo mês " + x.prox.estado, retornoEm: x.ret.data, detalhe: (x.prox.motivos || []).join(" ") });
    else if (l.ok) revisar.push({ id, rev: x.rev, rep: x.rep, data: x.data, motivo: "Conferido, retorno " + x.ret.estado, detalhe: (x.ret.motivos || []).join(" ") });
  });
  return { auto, revisar, jaOk: jaOk.length };
}

// ---------- CARIMBO DO RETORNO (recebimento.retDm) ----------
// Grava SÓ em ax_<id> (o que a empresa registra por cima do acerto) o carimbo recebimento.retDm = {origem, data, por, pecas}, e SÓ nos acertos cujo retorno está comprovado peça por peça,
// sem bipagem do Admin e sem carimbo, com data do acerto >= corte. Não toca em pagamento, comissão, faturamento, valor, venda, nota nem estoque. Idempotente (mesmo carimbo sempre).
// gravar=false (padrão) só devolve o plano. Histórico anterior ao corte NUNCA é gravado por aqui: passa pela prévia (previaRegularizacao) e pela autorização do Marcus.
export async function carimbarRetornos(dados, { corte, gravar = false } = {}) {
  const alvo = Object.entries(dados.porAcerto).filter(([, x]) => x.ret.estado === "comprovado" && !x.loc.bip && !x.loc.enc && !x.loc.retDm && corte && x.data >= corte).map(([id, x]) => ({ id, data: x.ret.data, por: x.ret.por, pecas: x.ret.pecas }));
  if (!gravar || !alvo.length) return { gravados: 0, planejados: alvo.length, alvo };
  const { emTransacao, lerPrefixosCli, gravarItens } = await import("./estado-itens.js");
  return emTransacao("rpf", async (cli) => {
    const rpf = await lerChaves("rpf", alvo.map((a) => "ax_" + a.id), cli);
    const chaves = {};
    alvo.forEach((a) => { const ax = rpf["ax_" + a.id] || {}, rec = ax.recebimento || {}; if (rec.retDm || rec.bip) return; chaves["ax_" + a.id] = Object.assign({}, ax, { recebimento: Object.assign({}, rec, { retDm: { origem: "sincronizacao-devmaster", data: a.data || "", por: a.por || "", pecas: a.pecas || 0 } }) }); });
    if (Object.keys(chaves).length) await gravarItens("rpf", chaves, "admin", "Sincronização DevMaster", cli);
    return { gravados: Object.keys(chaves).length, planejados: alvo.length };
  });
}
