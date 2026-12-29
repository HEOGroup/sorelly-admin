// CONCILIAÇÃO DE RETORNOS E PRÓXIMO MÊS COM A DEVMASTER (22/12/2026, Marcus). SÓ LEITURA: lê rpf/rpo (acertos e kits do admin) e a DevMaster (API 2: dmafi, dmafj, dmafk, dmzbl, dmzzx)
// em lote e devolve, por acerto, o estado do retorno e da condicional nova. Não grava, não gera condicional, não mexe em pagamento, comissão, faturamento nem estoque.
// A conta é determinística (domain/conciliacao-retornos.js, valores em centavos). Cache curto + uma execução por vez (se duas telas pedem juntas, as duas esperam a mesma).
import { lerPrefixos } from "./estado-itens.js";
import { todasAsPaginas } from "./devmaster2.js";
import { retornoDoAcerto, condNovaDoAcerto, pecasDaCond, pecasEsperadas, faturamentoDoAcerto, compararLancamento } from "../apps/montagem/domain/conciliacao-retornos.js";

const DESDE_PADRAO = "2026-10-23";
const TTL = 5 * 60 * 1000;
const G = globalThis;
const estado = (G.__conciliacaoRetornos = G.__conciliacaoRetornos || { porChave: new Map(), voando: new Map() });
const s = (x) => String(x == null ? "" : x).trim();
const dia = (x) => s(x).slice(0, 10);
const lotes = (l, n) => { const o = []; for (let i = 0; i < l.length; i += n) o.push(l.slice(i, i + n)); return o; };

// até 4 consultas por vez na DevMaster (antes era uma por vez: ~26 s com 1.000 acertos)
async function emGrupos(lista, fn, n = 4) { const saida = []; for (let i = 0; i < lista.length; i += n) saida.push(...(await Promise.all(lista.slice(i, i + n).map(fn)))); return saida; }

// valor de cada código na condicional ORIGINAL (centavos). Só entra o código com um único preço; serve para a peça cujo valor o acerto não registrou.
function valoresBaseDe(r, itensDe) {
  const m = {}, ruim = {};
  (r.condicionaisSelecionadas || []).map(s).forEach((n) => pecasDaCond(itensDe[n] || []).forEach((p) => { if (p.c == null) return; if (m[p.k] != null && m[p.k] !== p.c) ruim[p.k] = 1; m[p.k] = p.c; }));
  Object.keys(ruim).forEach((k) => { delete m[k]; });
  return m;
}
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

// 23/12/2026: kit do admin sem o código da cliente = vale a cliente das condicionais ORIGINAIS na DevMaster (se todas forem da mesma). Sem isso a condicional nova certa parecia ausente e, na trava, a de outra cliente passaria.
function kitComCliente(kit, r, clienteDe) {
  if (s(kit && kit.codRev)) return kit;
  const cs = [...new Set(((r && r.condicionaisSelecionadas) || []).map((n) => s(clienteDe(s(n)))).filter(Boolean))];
  return cs.length === 1 ? Object.assign({}, kit || {}, { codRev: cs[0], codDaCond: true }) : kit;
}
async function kitComClienteDm(kit, r) {
  if (s(kit && kit.codRev)) return kit;
  const n = ((r && r.condicionaisSelecionadas) || []).map(s).filter((x) => /^\d{1,10}$/.test(x)); if (!n.length) return kit;
  const m = {}; (await todasAsPaginas("dmafi", { filtro: { afi_codigo: { in: n } }, campos: ["afi_codigo", "afi_cliente"] })).forEach((x) => { m[s(x.afi_codigo)] = s(x.afi_cliente); });
  return kitComCliente(kit, r, (x) => m[x]);
}

// lê chaves EXATAS (lerPrefixos só entende a classe a_ / ax_ / k_ inteira)
async function lerChaves(modulo, chaves, cli) {
  const { consulta } = await import("./db.js");
  const r = cli ? await cli.query("select chave, valor from sorelly.estado_item where modulo = $1 and chave = any($2::text[])", [modulo, chaves]) : await consulta("select chave, valor from sorelly.estado_item where modulo = $1 and chave = any($2::text[])", [modulo, chaves]);
  const o = {}; r.rows.forEach((l) => { o[l.chave] = l.valor; }); return o;
}

// FATURAMENTO EM LOTE (22/12/2026): vendas da DevMaster (dmach) das clientes dos acertos. Elo principal: cliente + ach_codorigem (a condicional que virou venda), 1 consulta por 60 clientes.
// Só o acerto que ficou SEM venda por esse elo é procurado pela condicional de cada item da venda (dmaci.aci_condicional): cobre a venda que nasceu de outra condicional e a cliente sem código no kit.
const CAMPOS_VENDA_FAT = ["dm_id", "ach_codigo", "ach_cliente", "ach_emissao", "ach_datafat", "ach_situacao", "ach_codorigem", "ach_valormerc", "ach_nota", "ach_serie"];
const vendaDe = (x, cond) => ({ venda: s(x.ach_codigo), cliente: s(x.ach_cliente), situacao: s(x.ach_situacao), data: dia(x.ach_datafat) || dia(x.ach_emissao), nota: s(x.ach_nota), serie: s(x.ach_serie), valor: Number(x.ach_valormerc) || 0, cond, idLog: x.dm_id });
export async function vendasDosAcertos(acertos, desde) {
  const condsDe = (a) => (a.r.condicionaisSelecionadas || []).map(s).filter(Boolean), por = {};
  const clientes = [...new Set(acertos.map((a) => s(a.kit && a.kit.codRev)).filter(Boolean))], porCond = {};
  const linhas = (await Promise.all(lotes(clientes, 60).map((l) => todasAsPaginas("dmach", { filtro: { ach_cliente: { in: l }, ach_emissao: { gte: desde } }, campos: CAMPOS_VENDA_FAT }, 60)))).flat();
  linhas.forEach((x) => { const c = s(x.ach_codorigem); if (c) (porCond[c] = porCond[c] || []).push(vendaDe(x, c)); });
  const junta = (a, v) => { const l = (por[a.r.id] = por[a.r.id] || []); if (!l.some((y) => y.venda === v.venda)) l.push(v); };
  acertos.forEach((a) => condsDe(a).forEach((c) => (porCond[c] || []).forEach((v) => junta(a, v))));
  const falta = acertos.filter((a) => !(por[a.r.id] || []).length), cs = [...new Set(falta.flatMap(condsDe).filter((n) => /^\d{1,10}$/.test(n)))];
  if (cs.length) {
    const elo = {};   // venda -> condicionais
    (await Promise.all(lotes(cs, 40).map((l) => todasAsPaginas("dmaci", { filtro: { aci_condicional: { in: l } }, campos: ["aci_venda", "aci_condicional", "aci_cancelado"] }, 60)))).flat().forEach((x) => { if (s(x.aci_cancelado) === "S") return; const v = s(x.aci_venda); (elo[v] = elo[v] || new Set()).add(s(x.aci_condicional)); });
    const cab = {}; (await Promise.all(lotes(Object.keys(elo), 80).map((l) => todasAsPaginas("dmach", { filtro: { ach_codigo: { in: l } }, campos: CAMPOS_VENDA_FAT }, 20)))).flat().forEach((x) => { cab[s(x.ach_codigo)] = x; });
    falta.forEach((a) => condsDe(a).forEach((c) => Object.keys(elo).forEach((v) => { if (elo[v].has(c) && cab[v]) junta(a, vendaDe(cab[v], c)); })));
  }
  return por;
}
// nome de quem fez um registro na DevMaster (log de usuário dmzbl): {idRegistro: nome}. quando = "ultimo" (quem fechou a venda) ou "primeiro"
export async function autoresDoLog(tabela, ids, quando = "ultimo") {
  const saida = {}, usu = {};
  for (const l of lotes([...new Set(ids.filter((x) => x != null))], 20)) (await todasAsPaginas("dmzbl", { filtro: { zbl_tabregistro: tabela, zbl_idregistro: { in: l } }, campos: ["dm_id", "zbl_idregistro", "zbl_usuario"] }, 60)).forEach((x) => { const k = String(x.zbl_idregistro), at = usu[k]; if (!at || (quando === "ultimo" ? x.dm_id > at.id : x.dm_id < at.id)) usu[k] = { id: x.dm_id, u: s(x.zbl_usuario) }; });
  const cods = [...new Set(Object.values(usu).map((x) => x.u).filter(Boolean))], nomes = {};
  for (const l of lotes(cods, 40)) (await todasAsPaginas("dmzzx", { filtro: { zzx_codigo: { in: l } }, campos: ["zzx_codigo", "zzx_nome"] })).forEach((x) => { nomes[s(x.zzx_codigo)] = s(x.zzx_nome); });
  Object.keys(usu).forEach((k) => { saida[k] = nomes[usu[k].u] || ""; });
  return saida;
}

async function calcular(desde) {
  const [rpf, rpo] = await Promise.all([lerPrefixos("rpf", ["a_", "ax_"]), lerPrefixos("rpo", ["k_"])]);
  const acertos = montarAcertos(rpf, rpo, desde);
  const origs = [...new Set(acertos.flatMap((a) => (a.r.condicionaisSelecionadas || []).map(s).filter((n) => /^\d{1,10}$/.test(n))))];
  const informadas = [...new Set(acertos.map((a) => s(a.r.recebimento && a.r.recebimento.condNova && a.r.recebimento.condNova.numero)).filter((n) => /^\d{1,10}$/.test(n)))];
  const todasNums = [...new Set(origs.concat(informadas))];
  const vendasP = vendasDosAcertos(acertos, desde).catch((e) => { console.error("[conciliação] faturamento indisponível:", e && e.message); return null; });   // corre junto com as outras leituras

  // cabeçalho (dmafi) das originais e das informadas
  const dmafi = {};
  await emGrupos(lotes(todasNums, 40), async (l) => {
    const linhas = await todasAsPaginas("dmafi", { filtro: { afi_codigo: { in: l } }, campos: ["afi_codigo", "afi_cliente", "afi_status", "afi_data", "afi_dtfechamento", "afi_qtditens", "afi_qtdvendido", "afi_qtdretitens"] });
    linhas.forEach((x) => { dmafi[s(x.afi_codigo)] = { cliente: s(x.afi_cliente), status: s(x.afi_status), data: dia(x.afi_data), fechamento: dia(x.afi_dtfechamento), qtditens: Number(x.afi_qtditens) || 0, qtdvendido: Number(x.afi_qtdvendido) || 0, qtdret: Number(x.afi_qtdretitens) || 0 }; });
  });
  acertos.forEach((a) => { a.kit = kitComCliente(a.kit, a.r, (n) => (dmafi[n] || {}).cliente); });
  // devoluções por peça (dmafk): soma por condicional, datas e o menor dm_id (para achar o usuário no log)
  const ret = {};
  await emGrupos(lotes(origs, 30), async (l) => {
    const linhas = await todasAsPaginas("dmafk", { filtro: { afk_condicional: { in: l } }, campos: ["dm_id", "afk_condicional", "afk_quantidade", "afk_data"] });
    linhas.forEach((x) => {
      const n = s(x.afk_condicional), o = ret[n] || (ret[n] = { qtd: 0, primeira: "", ultima: "", idLog: null });
      o.qtd += Number(x.afk_quantidade) || 0;
      const d = dia(x.afk_data); if (!o.primeira || d < o.primeira) o.primeira = d; if (d > o.ultima) o.ultima = d;
      if (o.idLog == null || x.dm_id < o.idLog) o.idLog = x.dm_id;
    });
  });
  // quem fez o retorno (log de usuário da DevMaster), quando existe
  const ids = Object.entries(ret).map(([n, o]) => [n, o.idLog]).filter((x) => x[1] != null);
  const usuarios = {};
  await emGrupos(lotes(ids, 40), async (l) => {
    const linhas = await todasAsPaginas("dmzbl", { filtro: { zbl_tabregistro: "dmafk", zbl_idregistro: { in: l.map((x) => x[1]) } }, campos: ["zbl_idregistro", "zbl_usuario", "zbl_local"] });
    linhas.forEach((x) => { const par = l.find((y) => String(y[1]) === String(x.zbl_idregistro)); if (par) usuarios[par[0]] = s(x.zbl_usuario); });
  });
  const codUsu = [...new Set(Object.values(usuarios).filter(Boolean))], nomes = {};
  for (const l of lotes(codUsu, 40)) (await todasAsPaginas("dmzzx", { filtro: { zzx_codigo: { in: l } }, campos: ["zzx_codigo", "zzx_nome"] })).forEach((x) => { nomes[s(x.zzx_codigo)] = s(x.zzx_nome); });
  Object.keys(ret).forEach((n) => { ret[n].por = nomes[usuarios[n]] || usuarios[n] || ""; });

  // candidatas da condicional nova: todas as condicionais da MESMA cliente (abertas e fechadas) emitidas desde o primeiro acerto com peças do próximo mês
  const comProx = acertos.filter((a) => (a.r.pecasProxCodigos || []).length);
  const clientes = [...new Set(comProx.map((a) => s(a.kit && a.kit.codRev)).filter(Boolean))];
  const menorData = comProx.reduce((m, a) => (dia(a.r.data) < m ? dia(a.r.data) : m), "9999-12-31");
  const candPorCliente = {};
  await emGrupos(lotes(clientes, 25), async (l) => {
    const linhas = await todasAsPaginas("dmafi", { filtro: { afi_cliente: { in: l }, afi_data: { gte: menorData } }, campos: ["afi_codigo", "afi_cliente", "afi_status", "afi_data"] });
    linhas.forEach((x) => { (candPorCliente[s(x.afi_cliente)] = candPorCliente[s(x.afi_cliente)] || []).push({ numero: s(x.afi_codigo), cliente: s(x.afi_cliente), status: s(x.afi_status), data: dia(x.afi_data) }); });
  });
  const numsCand = [...new Set(Object.values(candPorCliente).flat().map((c) => c.numero).concat(informadas, comProx.flatMap((a) => (a.r.condicionaisSelecionadas || []).map(s).filter((n) => /^\d{1,10}$/.test(n)))))];
  const itensDe = {};
  await emGrupos(lotes(numsCand, 20), async (l) => {
    const linhas = await todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: l } }, campos: ["afj_condicional", "afj_produto", "afj_quantidade", "afj_valorun"] });
    linhas.forEach((x) => { const n = s(x.afj_condicional); (itensDe[n] = itensDe[n] || []).push({ codigo: s(x.afj_produto), qtd: Number(x.afj_quantidade) || 0, valor: Number(x.afj_valorun) || 0 }); });
  });
  // números que já são a condicional nova de algum acerto (rec.condNova) = pertencem a ele
  const usadoPor = {};
  acertos.forEach((a) => { const n = s(a.r.recebimento && a.r.recebimento.condNova && a.r.recebimento.condNova.numero); if (n) (usadoPor[n] = usadoPor[n] || []).push(a.r.id); });

  const vendas = await vendasP;
  const porAcerto = {}, tot = { acertos: acertos.length, ret: {}, prox: {}, fat: {} };
  acertos.forEach((a) => {
    const r = a.r, cod = s(a.kit && a.kit.codRev);
    const r1 = retornoDoAcerto(r, a.kit, { conds: dmafi, ret });
    let p1 = { estado: "nao-aplica" };
    if ((r.pecasProxCodigos || []).length) {
      const cands = (candPorCliente[cod] || []).map((c) => Object.assign({}, c, { itens: itensDe[c.numero] || [] }));
      const n = s(r.recebimento && r.recebimento.condNova && r.recebimento.condNova.numero);
      const inf = n ? { numero: n, cliente: (dmafi[n] || {}).cliente, itens: itensDe[n] || [] } : null;
      p1 = condNovaDoAcerto(r, a.kit, cands, { outras: usadoPor, informada: inf, valoresBase: valoresBaseDe(r, itensDe) });
      if (r1.estado !== "comprovado" && p1.estado === "pendente") p1 = Object.assign({}, p1, { estado: "sem-retorno", motivos: ["O retorno ainda não foi feito na DevMaster"] });
    }
    const rc = r.recebimento || {};
    const f1 = faturamentoDoAcerto(r, a.kit, vendas ? vendas[r.id] || [] : null);
    tot.fat[f1.estado] = (tot.fat[f1.estado] || 0) + 1;
    porAcerto[r.id] = { ret: r1, prox: p1, fat: f1, rev: r.rev, rep: r.rep, data: dia(r.data), condOrig: (r.condicionaisSelecionadas || []).map(s).join(", "), valorProx: (() => { const es = pecasEsperadas(r, valoresBaseDe(r, itensDe)).filter((x) => x.c != null); return es.length ? es.reduce((t, x) => t + x.c, 0) : null; })(),   // 22/12/2026: valor das peças do próximo mês (do acerto ou, na falta, da condicional original)
    confPor: s(rc.quem || rc.por), bipPor: s(rc.bip && rc.bip.por), loc: { ok: !!rc.ok, bip: !!rc.bip, bipIni: !!rc.bipIni, enc: !!rc.encDm, retDm: !!rc.retDm, fat: !!rc.fat, fatDm: !!rc.fatDm, ini: !!(rc.bipIni || (rc.hist || []).some((h) => h.k === "bip" && h.a === "iniciou")), cond: s(rc.condNova && rc.condNova.numero), pecasProx: (r.pecasProxCodigos || []).length } };
    tot.ret[r1.estado] = (tot.ret[r1.estado] || 0) + 1;
    tot.prox[p1.estado] = (tot.prox[p1.estado] || 0) + 1;
  });
  return { geradoEm: new Date().toISOString(), desde, totais: tot, porAcerto };
}

// uma execução por vez por "desde"; cache de 5 min; se a DevMaster cair devolve o último resultado bom (com aviso)
export async function conciliarRetornos({ desde = DESDE_PADRAO, forcar = false } = {}) {
  const ch = desde, agora = Date.now(), c = estado.porChave.get(ch);
  if (!forcar && c && agora - c.em < TTL) return Object.assign({}, c.dados, { cache: true });
  // 22/12/2026: a rodada automática guarda o resultado no banco. Na Vercel cada chamada pode cair em outro servidor, e a memória de um não chega ao outro: a tela lê o resultado guardado em vez de refazer a conta.
  if (!forcar && !estado.voando.has(ch)) { const g = await lerGuardada(ch); if (g && agora - Date.parse(g.geradoEm) < VALE_GUARDADA) { estado.porChave.set(ch, { em: agora, dados: g }); return Object.assign({}, g, { cache: true, guardada: true }); } }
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
  if (num && !/^\d{1,10}$/.test(num)) return { ok: false, estado: "invalido", motivo: "Número de condicional inválido" };
  const { consulta } = await import("./db.js");
  const rpf = await lerChaves("rpf", ["a_" + idAcerto, "ax_" + idAcerto]);
  const base = rpf["a_" + idAcerto], ax = rpf["ax_" + idAcerto];
  if (!base) return { ok: false, estado: "invalido", motivo: "Acerto não encontrado" };
  const r = Object.assign({ id: idAcerto }, base, ax && ax.recebimento ? { recebimento: ax.recebimento } : {});
  if (!(r.pecasProxCodigos || []).length) return { ok: true, estado: "nao-aplica", motivo: "", pecas: 0, valor: 0 };
  const kit = await kitComClienteDm((await lerChaves("rpo", ["k_" + base.kitId]))["k_" + base.kitId] || null, r);
  if (!s(kit && kit.codRev)) return { ok: false, estado: "invalido", motivo: "Não achei o código da revendedora no kit nem na condicional original" };
  const cliente = s(kit && kit.codRev);
  const itensDoNumero = async (lista) => {
    const o = {};
    for (const l of lotes(lista, 20)) (await todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: l } }, campos: ["afj_condicional", "afj_produto", "afj_quantidade", "afj_valorun"] })).forEach((x) => { const n = s(x.afj_condicional); (o[n] = o[n] || []).push({ codigo: s(x.afj_produto), qtd: Number(x.afj_quantidade) || 0, valor: Number(x.afj_valorun) || 0 }); });
    return o;
  };
  const origs = (r.condicionaisSelecionadas || []).map(s).filter((n) => /^\d{1,10}$/.test(n));
  // outros acertos que já usam o número (qualquer acerto, em ax_.recebimento.condNova)
  const usados = async (n) => (await consulta("select chave from sorelly.estado_item where modulo = 'rpf' and chave like 'ax\\_%' and chave <> $1 and valor->'recebimento'->'condNova'->>'numero' = $2", ["ax_" + idAcerto, n])).rows.map((x) => x.chave.slice(3));
  let cands = [], informada = null, outras = {};
  if (num) {
    const cab = (await todasAsPaginas("dmafi", { filtro: { afi_codigo: { in: [num] } }, campos: ["afi_codigo", "afi_cliente", "afi_status", "afi_data"] }))[0];
    if (!cab) return { ok: false, estado: "divergente", motivo: "A DevMaster não tem a condicional " + num };
    const it = await itensDoNumero(origs.concat([num]));
    cands = [{ numero: num, cliente: s(cab.afi_cliente), status: s(cab.afi_status), data: dia(cab.afi_data), itens: it[num] || [] }];
    informada = { numero: num, cliente: cands[0].cliente, itens: cands[0].itens };
    const us = await usados(num); if (us.length) outras[num] = us;
    var itensTodos = it;
  } else {
    // sem número: procura sozinha entre as condicionais da MESMA cliente emitidas desde o acerto
    const cab = await todasAsPaginas("dmafi", { filtro: { afi_cliente: { in: [cliente] }, afi_data: { gte: dia(r.data) } }, campos: ["afi_codigo", "afi_cliente", "afi_status", "afi_data"] });
    const it = await itensDoNumero(cab.map((x) => s(x.afi_codigo)).concat(origs));
    cands = cab.map((x) => ({ numero: s(x.afi_codigo), cliente: s(x.afi_cliente), status: s(x.afi_status), data: dia(x.afi_data), itens: it[s(x.afi_codigo)] || [] }));
    for (const c of cands) { const us = await usados(c.numero); if (us.length) outras[c.numero] = us; }
    var itensTodos = it;
  }
  const res = condNovaDoAcerto(r, kit, cands, { outras, informada, valoresBase: valoresBaseDe(r, itensTodos) });
  const ok = res.estado === "localizada";   // só vale peças + quantidades + valor unitário e total em centavos comprovados
  const dm = (cands.find((c) => c.numero === (res.numero || num)) || {}), esp = pecasEsperadas(r, valoresBaseDe(r, itensTodos));
  const comparacao = dm.numero ? compararLancamento(esp, dm.itens) : [];
  return { ok, estado: res.estado, comparacao, data: dm.data || "", status: dm.status || "", titular: !!(dm.cliente && cliente && dm.cliente === cliente), numero: res.numero || num || "", motivo: ok ? "" : (res.motivos || []).join(" ") || "A condicional não bate com as peças do próximo mês", pecas: res.pecas || 0, valor: res.valor || 0, cliente: dm.cliente || cliente, esperado: res.esperado || null, faltam: (res.candidatas && res.candidatas[0] && res.candidatas[0].faltam) || [], sobram: (res.candidatas && res.candidatas[0] && res.candidatas[0].sobram) || [] };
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

// ---------- RESULTADO GUARDADO E REGISTRO DAS RODADAS (sorelly.dm_sync, 22/12/2026) ----------
// conciliacao_ret = último resultado bom · conciliacao_rodadas = {ultima, ultimaOk, lista:[últimas 60 rodadas]}. Na 3110 (simulação) o banco desfaz a gravação: vale a cópia em memória.
const VALE_GUARDADA = 20 * 60 * 1000;
const simula = () => s(process.env.SIMULACAO_ACERTOS) === "1";
const lerSync = async (chave) => { try { const { consulta } = await import("./db.js"); const r = await consulta("select valor from sorelly.dm_sync where chave = $1", [chave]); return r.rowCount ? r.rows[0].valor : null; } catch { return null; } };
const poeSync = async (chave, valor) => { const { consulta } = await import("./db.js"); await consulta("insert into sorelly.dm_sync (chave, valor, em) values ($1, $2::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = excluded.em", [chave, JSON.stringify(valor)]); };
async function lerGuardada(desde) { const g = await lerSync("conciliacao_ret"); return g && g.desde === desde && g.porAcerto ? g : null; }
export async function lerRodadas() { return estado.rodadas || (await lerSync("conciliacao_rodadas")) || { ultima: null, ultimaOk: null, lista: [] }; }
// mudou = {id: {antes, agora}} entre a rodada anterior e esta (só o que mudou de estado): é o que torna a rodada incremental no registro
export function diferencas(antes, agora) {
  const o = { retornos: 0, faturamentos: 0, condicionais: 0, estornos: 0, divergencias: 0 };
  Object.entries((agora && agora.porAcerto) || {}).forEach(([id, x]) => {
    const a = (antes && antes.porAcerto && antes.porAcerto[id]) || {}, mudou = (c, v) => x[c] && x[c].estado === v && !(a[c] && a[c].estado === v);
    if (mudou("ret", "comprovado")) o.retornos++; if (mudou("fat", "faturado")) o.faturamentos++; if (mudou("prox", "localizada")) o.condicionais++; if (mudou("fat", "estornado")) o.estornos++;
    if (["divergente", "duplicidade", "distribuida", "incerta"].includes(x.prox && x.prox.estado) || ["divergente", "varias", "estornado", "cancelado"].includes(x.fat && x.fat.estado) || (x.ret && x.ret.estado === "divergente")) o.divergencias++;
  });
  return o;
}
// RODADA AUTOMÁTICA (agendador): lê a DevMaster em lote, guarda o resultado, carimba o que ficou comprovado e registra a rodada, com erro ou sem erro.
export async function rodadaAutomatica({ corte = "", gravar = false, quem = "agendador" } = {}) {
  const ini = Date.now(), reg = await lerRodadas(), linha = { em: new Date(ini).toISOString(), quem };
  try {
    const antes = (estado.porChave.get(DESDE_PADRAO) || {}).dados || (await lerGuardada(DESDE_PADRAO)), dados = await conciliarRetornos({ forcar: true });
    if (dados.aviso) throw new Error("DevMaster indisponível");
    const carimbo = await carimbarRetornos(dados, { corte, gravar });
    Object.assign(linha, { ok: true, acertos: dados.totais.acertos, ...diferencas(antes, dados), carimbados: carimbo.gravados, aCarimbar: carimbo.planejados });
    try { await poeSync("conciliacao_ret", { geradoEm: dados.geradoEm, desde: dados.desde, totais: dados.totais, porAcerto: dados.porAcerto }); } catch (e) { linha.avisoGuardar = String((e && e.message) || e).slice(0, 160); }
    linha.ms = Date.now() - ini;
    return { dados, carimbo, linha };
  } catch (e) { linha.ok = false; linha.erro = String((e && e.message) || e).slice(0, 200); linha.ms = Date.now() - ini; throw e; }
  finally {
    const novo = { ultima: linha.em, ultimaOk: linha.ok ? linha.em : reg.ultimaOk || null, lista: [linha].concat(reg.lista || []).slice(0, 60) };
    if (simula() || !linha.ok) estado.rodadas = novo; else estado.rodadas = null;
    await poeSync("conciliacao_rodadas", novo).catch(() => {});
  }
}

// ---------- FIM DA CONFERÊNCIA DAS PEÇAS, CONFERIDO NO SERVIDOR (23/12/2026) ----------
// Refaz o checklist com as mesmas funções da tela (peças do acerto + provas da DevMaster + marcas de quem conferiu). Chamar a API direto não termina uma conferência com peça faltando.
export async function conferirFimDasPecas(idAcerto, rec) {
  const [{ condsParaBuscar, pecasRetornadasDoAcerto, pecasVendidasDoAcerto }, { checklistPecas, podeFecharPecas }, { lerPecasCondicionais }] = await Promise.all([import("@/apps/montagem/domain/pecas-vendidas"), import("@/apps/montagem/domain/fluxo-acerto"), import("@/server/pecas-condicionais")]);
  const base = (await lerChaves("rpf", ["a_" + idAcerto]))["a_" + idAcerto];
  if (!base) return { ok: false, motivo: "Acerto não encontrado" };
  const r = Object.assign({ id: idAcerto }, base, { recebimento: rec }), nums = condsParaBuscar([r]).filter((n) => /^\d{1,10}$/.test(n));
  const [ev, itens, dados] = await Promise.all([evidenciasDoAcerto(idAcerto), nums.length ? lerPecasCondicionais(nums) : {}, conciliarRetornos().catch(() => null)]);
  const ck = checklistPecas({ r, rec, conc: (dados && dados.porAcerto[idAcerto]) || null, ev, vendidas: pecasVendidasDoAcerto(r, itens), retornadas: pecasRetornadasDoAcerto(r, itens), brindes: r.brindesLancados || (r.formSnapshot || {}).brindes || [], prox: (r.pecasProxCodigos || []).map((c) => ({ codigo: c })) });
  const x = podeFecharPecas(ck, Object.assign({}, rec, { pecasFim: null }));
  return Object.assign({}, x, { total: ck.total });
}

// ---------- PROVAS DE UM ACERTO, PEÇA POR PEÇA (22/12/2026) ----------
// Só leitura: itens da venda (código, quantidade, TES) e das devoluções (dmafk) das condicionais originais + quem fez, pelo log oficial. A tela usa para reconhecer sozinha as peças que a DevMaster comprova.
export async function evidenciasDoAcerto(idAcerto) {
  const rpf = await lerChaves("rpf", ["a_" + idAcerto, "ax_" + idAcerto]), base = rpf["a_" + idAcerto], ax = rpf["ax_" + idAcerto];
  if (!base) return null;
  const r = Object.assign({ id: idAcerto }, base, ax && ax.recebimento ? { recebimento: ax.recebimento } : {}, ax && ax.fin !== undefined ? { fin: ax.fin } : {}), kit = await kitComClienteDm((await lerChaves("rpo", ["k_" + base.kitId]))["k_" + base.kitId] || null, r);
  const conds = (r.condicionaisSelecionadas || []).map(s).filter((n) => /^\d{1,10}$/.test(n));
  const [vendas, rets, conds0] = await Promise.all([vendasDosAcertos([{ r, kit }], DESDE_PADRAO), conds.length ? todasAsPaginas("dmafk", { filtro: { afk_condicional: { in: conds } }, campos: ["dm_id", "afk_condicional", "afk_produto", "afk_quantidade", "afk_data"] }, 30) : [],
    conds.length ? todasAsPaginas("dmafj", { filtro: { afj_condicional: { in: conds } }, campos: ["afj_condicional", "afj_produto", "afj_quantidade", "afj_valorun"] }, 30) : []]);
  const porC = {}, cond = {}; conds0.forEach((x) => { const n = s(x.afj_condicional), c = s(x.afj_produto).toUpperCase(); (porC[n] = porC[n] || []).push({ codigo: s(x.afj_produto), qtd: Number(x.afj_quantidade) || 0, valor: Number(x.afj_valorun) || 0 }); (cond[c] = cond[c] || { codigo: s(x.afj_produto), qtd: 0 }).qtd += Number(x.afj_quantidade) || 0; });
  const prox = pecasEsperadas(r, valoresBaseDe(r, porC)).map((x) => ({ codigo: x.k, valor: x.c }));   // valor de cada peça do Próximo mês em centavos (do acerto; na falta, da condicional original)
  const fat = faturamentoDoAcerto(r, kit, vendas[r.id] || []);
  const ret = {}; rets.forEach((x) => { const c = s(x.afk_produto).toUpperCase(); (ret[c] = ret[c] || { codigo: s(x.afk_produto), qtd: 0 }).qtd += Number(x.afk_quantidade) || 0; });
  let venda = null;
  if (fat.venda) {
    const it = await todasAsPaginas("dmaci", { filtro: { aci_venda: fat.venda }, campos: ["aci_produto", "aci_quantidade", "aci_tes", "aci_cancelado"] }, 20);
    venda = { numero: fat.venda, situacao: (vendas[r.id].find((v) => v.venda === fat.venda) || {}).situacao, itens: it.filter((x) => s(x.aci_cancelado) !== "S").map((x) => ({ codigo: s(x.aci_produto), qtd: Number(x.aci_quantidade) || 0, tes: s(x.aci_tes) })) };
  }
  const idRet = rets.reduce((m, x) => (m == null || x.dm_id < m ? x.dm_id : m), null);
  const [aF, aR] = await Promise.all([fat.estado === "faturado" && fat.idLog != null ? autoresDoLog("dmach", [fat.idLog]).catch(() => ({})) : {}, idRet != null ? autoresDoLog("dmafk", [idRet], "primeiro").catch(() => ({})) : {}]);
  fat.por = aF[String(fat.idLog)] || "";
  return { venda, ret: Object.values(ret), cond: Object.values(cond), prox, codCliente: s(kit && kit.codRev), fat, retPor: aR[String(idRet)] || "", retEm: rets.reduce((m, x) => (s(x.afk_data) > m ? s(x.afk_data) : m), ""), em: new Date().toISOString() };
}

// ---------- CARIMBO DO RETORNO (recebimento.retDm) E DO FATURAMENTO (recebimento.fatDm) ----------
// Grava SÓ em ax_<id> (o que a empresa registra por cima do acerto) o carimbo recebimento.retDm = {origem, data, por, pecas}, e SÓ nos acertos cujo retorno está comprovado peça por peça,
// sem bipagem do Admin e sem carimbo, com data do acerto >= corte. Não toca em pagamento, comissão, faturamento, valor, venda, nota nem estoque. Idempotente (mesmo carimbo sempre).
// gravar=false (padrão) só devolve o plano. Histórico anterior ao corte NUNCA é gravado por aqui: passa pela prévia (previaRegularizacao) e pela autorização do Marcus.
// 22/12/2026: também carimba o faturamento comprovado (venda F, documento, data e quem fechou, pelo log oficial) e registra o estorno sem apagar o carimbo antigo. Cada carimbo entra no histórico como "Sincronização DevMaster".
export async function carimbarRetornos(dados, { corte, gravar = false } = {}) {
  const l = corte ? Object.entries(dados.porAcerto).filter(([, x]) => x.data >= corte && !x.loc.enc) : [];
  const ret = l.filter(([, x]) => x.ret.estado === "comprovado" && !x.loc.bip && !x.loc.retDm).map(([id, x]) => ({ id, data: x.ret.data, por: x.ret.por, pecas: x.ret.pecas, semInicio: !x.loc.ini }));
  const fat = l.filter(([, x]) => x.fat && x.fat.estado === "faturado" && !x.loc.fat && !x.loc.fatDm).map(([id, x]) => ({ id, venda: x.fat.venda, data: x.fat.data, doc: x.fat.doc, valor: x.fat.valor, idLog: x.fat.idLog }));
  const est = l.filter(([, x]) => x.fat && x.fat.estado === "estornado" && x.loc.fatDm).map(([id, x]) => ({ id, motivo: (x.fat.motivos || []).join(" ") }));
  const ids = [...new Set(ret.concat(fat, est).map((a) => a.id))];
  if (!gravar || !ids.length) return { gravados: 0, planejados: ids.length, retornos: ret.length, faturamentos: fat.length, estornos: est.length, alvo: ids };
  const quem = fat.length ? await autoresDoLog("dmach", fat.map((x) => x.idLog)).catch(() => ({})) : {};
  const { emTransacao, gravarItens } = await import("./estado-itens.js");
  return emTransacao("rpf", async (cli) => {
    const rpf = await lerChaves("rpf", ids.map((id) => "ax_" + id), cli), chaves = {}, ts = new Date().toISOString(); let n = 0;
    const poe = (id, muda) => { const k = "ax_" + id, ax = chaves[k] || rpf[k] || {}, rec = muda(ax.recebimento || {}); if (rec) chaves[k] = Object.assign({}, ax, { recebimento: rec }); };
    const ev = (rec, k, a, motivo) => (rec.hist || []).concat([{ id: "S" + Date.now() + "_" + ++n, ts, k, a, porId: "dm", por: "Sincronização DevMaster", motivo }]);
    ret.forEach((a) => poe(a.id, (rec) => (rec.retDm || rec.bip ? null : Object.assign({}, rec, { retDm: { origem: "sincronizacao-devmaster", data: a.data || "", por: a.por || "", pecas: a.pecas || 0 }, hist: ev(rec, "bip", "concluiu", a.semInicio ? "Retorno realizado na DevMaster sem início registrado no Admin." : "Retorno comprovado na DevMaster") }))));
    fat.forEach((a) => poe(a.id, (rec) => (rec.fatDm && !rec.fatDm.estorno ? null : Object.assign({}, rec, { fatDm: { origem: "sincronizacao-devmaster", venda: a.venda, data: a.data, doc: a.doc, valor: a.valor, por: quem[String(a.idLog)] || "" }, hist: ev(rec, "fat", "concluiu", "Venda " + a.venda + (a.doc ? " · " + a.doc : "")) }))));
    est.forEach((a) => poe(a.id, (rec) => (!rec.fatDm || rec.fatDm.estorno ? null : Object.assign({}, rec, { fatDm: Object.assign({}, rec.fatDm, { estorno: { em: ts, motivo: a.motivo } }), hist: ev(rec, "fat", "desfez", a.motivo) }))));
    if (Object.keys(chaves).length) await gravarItens("rpf", chaves, "admin", "Sincronização DevMaster", cli);
    return { gravados: Object.keys(chaves).length, planejados: ids.length, retornos: ret.length, faturamentos: fat.length, estornos: est.length };
  });
}
