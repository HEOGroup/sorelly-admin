// Faturamento e estoque › Vendas e Notas fiscais (05/12/2026, Marcus). SÓ LEITURA: DevMaster (GET) e módulo "aci" do Admin. Nada é gravado.
// Vínculos comprovados (amostra real de 05/12/2026):
//   venda DevMaster (dmach.ach_codigo) = nota/ORC (dmabl.abl_codorigem, origem "V"; dmach.ach_nota/ach_serie apontam de volta);
//   itens da venda (dmaci.aci_venda) trazem a condicional de origem (dmaci.aci_condicional = dmafi.afi_codigo);
//   acerto do Admin (módulo aci, a_<id>) guarda condicionaisSelecionadas (= afi_codigo): é o elo Admin x DevMaster.
// Série ORC = orçamento (não é nota fiscal). Série 002 = NF-e do CNPJ 34 (CNPJ está nas posições 7 a 20 da chave). Forma ACE/ACI = Acerto com loja = NÃO pagou.
import { consulta } from "@/server/db";
import { todasAsPaginas } from "@/server/devmaster2";
import { VENDEDORES_SORELLY, nomeNormal } from "@/server/revendedoras";
import { lerPrefixos } from "@/server/estado-itens";
import { montarAcertos } from "@/apps/montagem/domain/app-rep";
import { saldoPedido } from "@/apps/montagem/domain/direcionar-pix";
import { devidoDe, pagoDe } from "@/apps/montagem/domain/comissoes";
import { baseDeDocumentos, docDaBase, docsDaVenda, docsDoPeriodo, filiaisDaBase, itensDaVendaBase, itensDosDocsBase, vendasDasCondicionais, vendasDoPeriodo, vendasPorCodigos } from "@/server/documentos-base";

// 05/12/2026 (Marcus: "o PostgreSQL deve ser a fonte de leitura da interface"): com a cópia pronta (src/server/documentos-base.js), as telas Vendas e Notas fiscais NÃO consultam a DevMaster:
// lêem as linhas da cópia, no mesmo formato da DevMaster. Cópia ainda não pronta (migração não aplicada ou carga de 2026 em andamento) = lê ao vivo, como antes. Cada resposta traz fonte e hora.
// Nome de cliente: "CAROLINE ALVES DOS SANTOS" vira "Caroline Alves dos Santos" (só na apresentação; o cadastro não muda). Reaproveita nomeNormal; acrescenta hífen e apóstrofo.
const nomeBonito = (t) => nomeNormal(t).replace(/(['’-])(\p{L})/gu, (_, a, c) => a + c.toUpperCase());

const G = globalThis;
const s = (v) => String(v == null ? "" : v).trim();
const n = (v) => Number(v) || 0;
const d10 = (v) => s(v).slice(0, 10);
const r2 = (v) => Math.round(n(v) * 100) / 100;
const TTL = 3 * 60 * 1000;

function cache(chave, fn) {
  G.__sorellyVendasFat = G.__sorellyVendasFat || {};
  const c = G.__sorellyVendasFat[chave];
  if (c && Date.now() - c.em < TTL) return c.p;
  const p = fn().catch((x) => { delete G.__sorellyVendasFat[chave]; throw x; });
  G.__sorellyVendasFat[chave] = { em: Date.now(), p };
  return p;
}

// "2026-12" = o mês; "2026" = o ano inteiro
function faixa(mes) {
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(s(mes));
  if (!m || Number(m[1]) < 2026) return null;
  if (!m[2]) return { de: m[1] + "-01-01T00:00:00", ate: m[1] + "-12-31T23:59:59" };
  const ult = new Date(Number(m[1]), Number(m[2]), 0).getDate();
  return { de: m[1] + "-" + m[2] + "-01T00:00:00", ate: m[1] + "-" + m[2] + "-" + String(ult).padStart(2, "0") + "T23:59:59" };
}

async function vendedores() {
  const r = await consulta("select valor from sorelly.dm_sync where chave = 'vendedores'");
  return (r.rows[0] && r.rows[0].valor) || {};
}
const origemDe = (vend) => VENDEDORES_SORELLY.includes(vend) ? "Atendimento interno" : vend === "91" ? "Encomenda" : vend === "04" ? "Expositor" : "Representante";
const cnpjDaChave = (ch) => { const c = s(ch); return c.length === 44 ? c.slice(6, 20) : ""; };

// vivo = false quando a cópia dos documentos está ativa: a tela nunca consulta a DevMaster por nome de cliente (a sincronização completa os que faltam)
async function nomesClientes(cods, vivo = true) {
  const lista = [...new Set(cods.filter(Boolean))];
  const nomes = {};
  if (!lista.length) return nomes;
  const r = await consulta("select codigo, nome from sorelly.dm_cliente where codigo = any($1::text[])", [lista]);
  r.rows.forEach((x) => { nomes[x.codigo] = s(x.nome); });
  const falta = vivo ? lista.filter((c) => !(c in nomes)) : [];   // cliente que a cópia já conhece (mesmo sem nome cadastrado) não volta à DevMaster
  for (let i = 0; i < falta.length; i += 150) {
    const lote = falta.slice(i, i + 150);
    const l = await todasAsPaginas("dmaam", { filtro: { aam_codigo: { in: lote } }, campos: ["aam_codigo", "aam_nome"] });
    l.forEach((x) => { nomes[s(x.aam_codigo)] = s(x.aam_nome); });
  }
  Object.keys(nomes).forEach((k) => { nomes[k] = nomeBonito(nomes[k]); });
  return nomes;
}

// Composição do acerto como o Admin gravou (06/12/2026, Marcus): só LÊ os campos do registro oficial (os mesmos do Consolidado e da calculadora); nenhuma fórmula nova.
// Descontos = devolvido; Créditos = desconto de crédito (garantia); Outros ajustes = tags, taxa de deslocamento e excedente de brinde; Brindes = brinde normal + brinde select liberados.
const compDoAcerto = (a) => ({ liquidoVenda: r2(a.vendaLiquida), pct: n(a.comissaoPct), comissao: r2(a.comissao), brindes: r2(n(a.brindeNormal) + n(a.brindeSelect)), multas: r2(a.multas), descontos: r2(a.devolvida), creditos: r2(a.garantia), outros: r2(n(a.tagsValor) + n(a.taxaDeslocamento) + n(a.excedenteBrinde)) });
function somaComp(x, y) {   // mais de um acerto na mesma venda: soma os valores e refaz o percentual pela soma (comissão ÷ venda líquida)
  const o = { liquidoVenda: r2(x.liquidoVenda + y.liquidoVenda), comissao: r2(x.comissao + y.comissao), brindes: r2(x.brindes + y.brindes), multas: r2(x.multas + y.multas), descontos: r2(x.descontos + y.descontos), creditos: r2(x.creditos + y.creditos), outros: r2(x.outros + y.outros) };
  o.pct = o.liquidoVenda > 0 ? r2((o.comissao / o.liquidoVenda) * 100) : x.pct;
  return o;
}

// módulo lido pelo prefixo das chaves: por item (estado_item, ex. rpf) ou, se o módulo ainda é um JSON só (int, pag), pelo estado_modulo
async function chavesDo(modulo, prefixos) {
  let o = {};
  try { o = await lerPrefixos(modulo, prefixos); } catch (e) { o = {}; }
  if (Object.keys(o).length) return o;
  const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = $1", [modulo]);
  const c = (r.rows[0] && r.rows[0].conteudo) || {};
  Object.keys(c).forEach((k) => { if (prefixos.some((p) => k.startsWith(p))) o[k] = c[k]; });
  return o;
}
const diasAntes = (d, k) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - k); return t.toISOString().slice(0, 10); };
const JANELA_ANTES = 62;   // o acerto pode ser faturado até dois meses depois: o período lê também os acertos desses dias para ligar à venda sem criar outra operação

// 07/12/2026: acerto do atendimento interno que só existe no módulo int (status "acertado", tipo acerto, com valor) e NÃO tem registro no aci (mesmo internoId) vira um acerto para Vendas, no formato do aci
function acertoDoInterno(x) {
  const ac = x.acerto || {}, rs = x.rascunho && typeof x.rascunho === "object" ? x.rascunho : {};   // rascunho = formulário do atendimento (traz venda bruta e pagamentos informados)
  const conds = (x.condicionais || []).filter((c) => c && c.cobrar !== false && /^d+$/.test(s(c.numero))).map((c) => s(c.numero));
  return Object.assign({}, ac, { id: s(x.id), internoId: s(x.id), data: s(x.data), hora: s(x.hora), rev: s(x.nome), rep: "", origem: "interno", tipo: "acerto", vendaBruta: ac.vendaBruta != null ? ac.vendaBruta : rs.vendaBruta, condicionaisSelecionadas: conds, pecasVendidas: n(x.vendidasTotal), pagamentos: ac.pagamentos || rs.pagamentos || [], _soInt: true });
}

// acertos do Admin do período (mais os JANELA_ANTES dias anteriores): rpf (representantes), aci (histórico e interno) e int (interno ainda sem aci)
async function acertosAdmin(fx) {
  const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = 'aci'");
  const c = (r.rows[0] && r.rows[0].conteudo) || {};
  const de = diasAntes(fx.de.slice(0, 10), JANELA_ANTES), ate = fx.ate.slice(0, 10);
  const doAci = Object.keys(c).filter((k) => k.startsWith("a_")).map((k) => c[k]).filter((a) => a && a.id && !a.demo && !a.cancelado && a.tipo !== "cancelado" && s(a.data) >= de && s(a.data) <= ate);
  const internosNoAci = new Set(Object.keys(c).filter((k) => k.startsWith("a_")).map((k) => c[k]).filter((a) => a && !a.cancelado && a.tipo !== "cancelado" && s(a.internoId)).map((a) => s(a.internoId)));
  let doInt = [];
  try {
    const it = await chavesDo("int", ["i_"]);
    doInt = Object.values(it).filter((x) => x && x.status === "acertado" && !x.demo && (x.tipo || "acerto") === "acerto" && x.acerto && n(x.acerto.valorAcerto) > 0.009 && s(x.data) >= de && s(x.data) <= ate && !internosNoAci.has(s(x.id))).map(acertoDoInterno);
  } catch (e) { console.error("[vendas] int indisponível:", e && e.message); }
  // Acertos das representantes (06/12/2026): desde 02/12 o acerto do app mora só no módulo rpf (a_ + ax_ da conferência, montados como a tela monta) e NÃO sobe no aci.
  // Sem ler o rpf, o acerto da representante só aparecia aqui depois de entrar no aci. O mesmo id nos dois módulos conta uma vez só (vale o do rpf, o mais atual).
  let doRpf = [];
  try { doRpf = montarAcertos(await lerPrefixos("rpf", ["a_", "ax_", "ar_"])).filter((a) => a && a.id && a.tipo === "acerto" && !a.demo && s(a.data) >= de && s(a.data) <= ate); } catch (e) { console.error("[vendas] rpf indisponível:", e && e.message); }
  const ids = new Set(doRpf.map((a) => s(a.id)));
  const todos = doRpf.concat(doAci.filter((a) => !ids.has(s(a.id))), doInt);
  const deReal = fx.de.slice(0, 10);
  return todos.map((a) => Object.assign({}, a, { _fora: s(a.data) < deReal }));   // _fora = acerto dos dias anteriores ao período: só entra se a venda dele for do período
}

// ---- Pagamentos do módulo pag (Direcionar) ligados ao acerto pelos identificadores confiáveis: repAcertoId, internoId e kitId (pedidoRep). Nunca por nome nem por valor. ----
async function indicePag() {
  const o = await chavesDo("pag", ["dp_", "lf_"]);
  const porI = new Map(), porK = new Map(), porR = new Map();
  const add = (m, k, v) => { if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  Object.keys(o).forEach((k) => {
    const v = o[k]; if (!v) return;
    if (k.startsWith("lf_")) { const x = { t: "lf", v }; add(porI, s(v.internoId), x); add(porK, s(v.pedidoRep), x); add(porR, s(v.repAcertoId), x); }
    else if (k.startsWith("dp_")) { const x = { t: "dp", v }; add(porI, s(v.internoId), x); add(porK, s(v.kitId), x); }
  });
  return { porI, porK, porR };
}
const dataDeTs = (t) => (n(t) > 0 ? new Date(n(t)).toISOString().slice(0, 10) : "");
// Pagamentos de UM acerto, com as MESMAS etapas e regras do Direcionar (pages/DirecionarPix.js, etapaDe): Na fila (pedido em fila; valor = saldoPedido) → Direcionados (direcionado, sem comprovante)
// → Conferência (comprovante informado, esperando o Financeiro) → Confirmados (parte confirmada ou lançamento conferido). Conciliado (movimento da DevMaster) é um recorte dos confirmados.
function pagosDoAcerto(ix, a, kitCount) {
  const ach = [];
  const junta = (l) => (l || []).forEach((x) => { if (!ach.includes(x)) ach.push(x); });
  junta(ix.porR.get(s(a.id))); if (s(a.internoId)) junta(ix.porI.get(s(a.internoId))); if (s(a.kitId) && kitCount.get(s(a.kitId)) === 1) junta(ix.porK.get(s(a.kitId)));   // kitId só liga se pertence a UM acerto só (nunca a acertos diferentes)
  const lfs = ach.filter((x) => x.t === "lf"), dps = ach.filter((x) => x.t === "dp");
  const pidsLf = new Set(); lfs.forEach(({ v }) => (v.linhas || []).forEach((l) => { if (l.pid) pidsLf.add(s(l.pid)); }));
  const filaPids = new Set(dps.filter(({ v }) => s(v.status) === "fila").map(({ v }) => s(v.pid)));   // pedido de volta à fila (ex.: rejeitado): vale a fila; a linha antiga do lançamento não conta de novo
  const out = [], b = { fila: 0, dir: 0, conf: 0, ok: 0, conc: 0 };
  const soma = (k, v) => { b[k] = r2(b[k] + n(v)); };
  lfs.forEach(({ v }) => (v.linhas || []).forEach((l) => {
    if (l.tipo !== "pagamento" || l.isento || (l.pid && filaPids.has(s(l.pid)))) return;
    (l.partes || []).forEach((p) => {
      const ok = !!p.ok || !!v.conferido || !!p.conc, sit = p.conc ? "Conciliado" : ok ? "Confirmado" : p.comprovante ? "Conferência" : "Direcionado";
      soma(ok ? "ok" : p.comprovante ? "conf" : "dir", p.valor); if (p.conc) soma("conc", p.valor);
      out.push({ forma: s(l.forma), valor: r2(p.valor), data: s(l.data) || dataDeTs(l.pedidoTs) || dataDeTs(v.enviadoTs), conta: s(p.descricao), parcelas: n(l.parcelas) || 1, sit });
    });
  }));
  dps.forEach(({ v }) => {
    const data = dataDeTs(v.recebidoEm);
    if (s(v.status) === "fila") { const sd = saldoPedido(v).saldo; soma("fila", sd); out.push({ forma: s(v.forma), valor: r2(sd), data, conta: "", parcelas: 1, sit: "Na fila" }); return; }
    if (pidsLf.has(s(v.pid)) || (s(v.origem) === "interno" && lfs.length)) return;   // já aparece pelo lançamento do financeiro
    (v.divisoes || []).forEach((d) => { soma("dir", d.valor); out.push({ forma: s(d.via), valor: r2(d.valor), data, conta: s(d.conta || d.casa), parcelas: 1, sit: "Direcionado" }); });
  });
  return { linhas: out, b };
}
// aplica os pagamentos do pag (lidos na hora, sem cache) às linhas de Vendas: valores por etapa do Direcionar
async function comPagamentos(res) {
  let ix; try { ix = await indicePag(); } catch (e) { console.error("[vendas] pag indisponível:", e && e.message); return res; }
  const kitCount = new Map(); res.itens.forEach((l) => (l.acertosRef || []).forEach((r) => { if (r.kitId) kitCount.set(r.kitId, (kitCount.get(r.kitId) || 0) + 1); }));
  const itens = res.itens.map((l) => {
    if (!l.acertosRef || !l.acertosRef.length) return l;
    let linhas = [], devido = 0, lancado = 0; const b = { fila: 0, dir: 0, conf: 0, ok: 0, conc: 0 };
    l.acertosRef.forEach((a) => {
      devido = r2(devido + a.devido);
      const p = pagosDoAcerto(ix, a, kitCount);
      if (p.linhas.length) { linhas = linhas.concat(p.linhas); Object.keys(b).forEach((k) => { b[k] = r2(b[k] + p.b[k]); }); lancado = r2(lancado + p.b.fila + p.b.dir + p.b.conf + p.b.ok); }
      else { linhas = linhas.concat((a.informados || []).map((x) => Object.assign({}, x, { sit: "Informado" }))); lancado = r2(lancado + a.pago); }
    });
    // Falta pagar = o que ainda NÃO tem pagamento lançado em nenhuma etapa (fila, direcionado, conferência ou confirmado): valor já informado esperando confirmação nunca aparece como falta (evita cobrança em duplicidade)
    return Object.assign({}, l, { pagAdmin: linhas, aPagar: devido, vFila: b.fila, vDirecionado: b.dir, vConferencia: b.conf, vConfirmado: b.ok, vConciliado: b.conc, vFalta: r2(Math.max(0, devido - lancado)), pagAcima: lancado > devido + 0.011 ? r2(lancado - devido) : 0 });
  });
  return Object.assign({}, res, { itens });
}

// o que a tela precisa saber da cópia ativa: itens ainda por baixar e se a última rodada falhou (nunca vira consulta ao vivo)
const pendenciasDa = (base) => base.pronta ? { itens: base.pendentes || 0, ultimaFalhou: !!base.ultimaFalhou, erro: base.ultimaErro || "" } : null;

async function montar(mes) {
  const fx = faixa(mes);
  if (!fx) throw Object.assign(new Error("Informe o mês (AAAA-MM) ou o ano (AAAA), de 2026 em diante."), { statusCode: 400 });
  const base = await baseDeDocumentos();
  const [vendas, notas, vend, admin] = await Promise.all([
    base.pronta ? vendasDoPeriodo(fx.de, fx.ate)
      : todasAsPaginas("dmach", { filtro: { ach_emissao: { between: [fx.de, fx.ate] } }, ordem: "ach_emissao desc", campos: ["ach_codigo", "ach_cliente", "ach_emissao", "ach_datafat", "ach_situacao", "ach_vendedor", "ach_valormerc", "ach_valordesc", "ach_valortotal", "ach_tipopag", "ach_nota", "ach_serie"] }, 120),
    base.pronta ? docsDoPeriodo(fx.de, fx.ate, "01").then((l) => l.filter((x) => s(x.abl_origem) === "V"))   // a venda aparece na filial 01 (mesma filial da leitura ao vivo)
      : todasAsPaginas("dmabl", { filtro: { abl_emissao: { between: [fx.de, fx.ate] }, abl_origem: "V" }, campos: ["abl_numero", "abl_serie", "abl_codorigem", "abl_qtdtotal", "abl_valortotal", "abl_tipopag", "abl_nfeautorizada", "abl_chavenfe"] }, 120),
    vendedores(), acertosAdmin(fx),
  ]);
  const nota = new Map(); notas.forEach((x) => nota.set(s(x.abl_codorigem), x));

  // elo Admin x DevMaster: condicionais do acerto → itens de venda → venda
  const condDe = (a) => [...new Set([].concat(a.condicionaisSelecionadas || [], (a.formSnapshot && a.formSnapshot.condicionaisSelecionadas) || []).map((c) => s(c).replace(/\D/g, "").padStart(6, "0")).filter((c) => c !== "000000"))];
  const todasConds = [...new Set(admin.flatMap(condDe))];
  // Regra do Marcus (07/12/2026): uma venda pode nascer de várias condicionais, mas uma condicional só pode gerar UMA venda. Condicional com mais de uma venda na DevMaster = vínculo ambíguo: fica pendente, nada é presumido.
  const vendaDaCond = new Map();   // condicional → conjunto de vendas
  const poeCond = (x) => { const c = s(x.aci_condicional), v = s(x.aci_venda); if (!c || !v) return; if (!vendaDaCond.has(c)) vendaDaCond.set(c, new Set()); vendaDaCond.get(c).add(v); };
  if (base.pronta) (await vendasDasCondicionais(todasConds)).forEach(poeCond);
  else for (let i = 0; i < todasConds.length; i += 100) {   // sem cópia = leitura ao vivo, como antes (todas as linhas da condicional: é o que revela a condicional com mais de uma venda)
    (await todasAsPaginas("dmaci", { filtro: { aci_condicional: { in: todasConds.slice(i, i + 100) } }, campos: ["aci_venda", "aci_condicional"] }, 120)).forEach(poeCond);
  }
  // vendas dos acertos que NÃO são do período (o acerto de um mês é faturado em outro): quando a venda é de outro período o acerto não gera operação nova neste
  const vendaDoAcerto = (a) => { const cs = condDe(a), vs = new Set(); let amb = false; cs.forEach((c) => { const st = vendaDaCond.get(c); if (!st) return; if (st.size > 1) amb = true; st.forEach((v) => vs.add(v)); }); if (vs.size > 1) amb = true; return { vs: [...vs], amb }; };
  const codsPeriodo = new Set(vendas.map((v) => s(v.ach_codigo)));
  const codsFora = [...new Set(admin.map(vendaDoAcerto).filter((x) => !x.amb && x.vs.length === 1 && !codsPeriodo.has(x.vs[0])).map((x) => x.vs[0]))];
  const vendaFora = new Map();   // código → emissão (venda de outro período)
  if (codsFora.length) {
    try {
      let l = [];
      if (base.pronta) l = (await vendasPorCodigos(codsFora)).map((x) => ({ ach_codigo: x.ach_codigo, ach_emissao: x.ach_emissao }));
      else for (let i = 0; i < codsFora.length; i += 100) l = l.concat(await todasAsPaginas("dmach", { filtro: { ach_codigo: { in: codsFora.slice(i, i + 100) } }, campos: ["ach_codigo", "ach_emissao"] }, 120));
      l.forEach((x) => vendaFora.set(s(x.ach_codigo), d10(x.ach_emissao)));
    } catch (e) { console.error("[vendas] vendas de outro período:", e && e.message); }
  }
  let fechamentos = {};
  if (todasConds.length) {
    const f = await consulta("select codigo, dtfechamento from sorelly.dm_cond where codigo = any($1::text[])", [todasConds]);
    f.rows.forEach((x) => { fechamentos[x.codigo] = d10(x.dtfechamento); });
  }

  // A venda da DevMaster (dmach) traz o valor BRUTO da mercadoria (ach_valormerc = ach_valortotal; sem comissão). O valor do ACERTO (o que a revendedora deve) só existe no Admin: por isso só o vendido é comparado.
// uma linha por operação comercial
  const linhas = new Map();
  vendas.forEach((x) => {
    const cod = s(x.ach_codigo), nf = nota.get(cod);
    linhas.set(cod, { id: "dm" + cod, venda: cod, cliente: s(x.ach_cliente), origem: origemDe(s(x.ach_vendedor)), vendedor: vend[s(x.ach_vendedor)] || s(x.ach_vendedor), vendedorCod: s(x.ach_vendedor),
      dataFat: d10(x.ach_datafat), dm: { emissao: d10(x.ach_emissao), situacao: s(x.ach_situacao), vendido: r2(x.ach_valormerc), comissao: r2(x.ach_valordesc), acerto: r2(x.ach_valortotal), pagamento: s(x.ach_tipopag) || (nf ? s(nf.abl_tipopag) : ""),
        nota: s(x.ach_nota), serie: s(x.ach_serie), pecas: nf ? n(nf.abl_qtdtotal) : null }, admin: null });
  });
  const soAdmin = [];
  const ORD = ["Aguardando conferência", "Em conferência", "Aguardando bipagem", "Aguardando faturamento", "Faturado", "Finalizado"];
  // etapa do acerto = a mesma régua do Consolidado das representantes (conferência → bipagem → faturamento → encerrado no DevMaster); interno e histórico sem conferência registrada: aguardando faturamento
  const etapaDoAcerto = (a) => {
    if (a.origem === "interno" || a._soInt || a.recebimento === undefined) return "Aguardando faturamento";
    const rec = a.recebimento || {};
    if (rec.encDm) return "Finalizado";
    if (rec.fat || (a.fin && a.fin.k)) return "Faturado";
    if (rec.bip) return "Aguardando faturamento";
    if (rec.ok) return "Aguardando bipagem";
    if (rec.inicioTs) return "Em conferência";
    return "Aguardando conferência";
  };
  admin.forEach((a) => {
    const conds = condDe(a), vd = vendaDoAcerto(a), unica = !vd.amb && vd.vs.length === 1 ? vd.vs[0] : "";
    const alvo = unica ? linhas.get(unica) : null;
    if (!alvo) {
      if (a._fora) return;   // acerto dos dias anteriores ao período: só entra quando a venda dele é deste período
      const ve = unica ? vendaFora.get(unica) : "";
      if (ve && ve > fx.ate.slice(0, 10) && s(a.data) >= diasAntes(ve.slice(0, 7) + "-01", JANELA_ANTES)) return;   // venda de um período posterior: a operação aparece ligada lá, não como outra aqui
    }
    const ad = { id: a.id, data: s(a.data), hora: s(a.hora), vendido: r2(a.vendaBruta != null ? a.vendaBruta : a.vendaLiquida), acerto: r2(a.valorAcerto != null ? a.valorAcerto : a.valorFinal), comissao: r2(a.comissao), liquido: r2(a.vendaLiquida), garantia: r2(a.garantia), pecas: n(a.pecasVendidas),
      comp: compDoAcerto(a),
      pagamentos: (a.pagamentos || []).map((p) => ({ forma: s(p.forma), valor: r2(p.valor), data: s(p.data), conta: s(p.descricao), parcelas: n(p.parcelas) || 1 })), conds, tipo: s(a.tipo) };
    let pg = 0; try { pg = pagoDe(a); } catch (e) { pg = 0; }   // valor devido e pago pela regra oficial do acerto (domain/comissoes.js): devido = valor do acerto + excedente de brinde + multas (+ cobranças à parte)
    ad.refs = [{ id: s(a.id), internoId: s(a.internoId), kitId: s(a.kitId), informados: ad.pagamentos, devido: devidoDe(a), pago: pg }];
    ad.etapas = [etapaDoAcerto(a)];
    const base = { rev: s(a.rev), origem: a.origem === "interno" ? "Atendimento interno" : "Representante", representante: s(a.rep), conferencia: conds.map((c) => fechamentos[c] || "").filter(Boolean).sort().pop() || "" };
    if (alvo) {
      if (alvo.admin && alvo.admin.data === ad.data && Math.abs(alvo.admin.vendido - ad.vendido) < 0.011 && alvo.admin.conds.join() === conds.join()) { alvo.admin.ids.push(a.id); alvo.admin.duplicados = (alvo.admin.duplicados || 0) + 1; }   // mesmo acerto gravado de novo no Admin (mesma data, valor e condicionais): conta uma vez só, e avisa
      else if (alvo.admin) { alvo.admin.vendido = r2(alvo.admin.vendido + ad.vendido); alvo.admin.acerto = r2(alvo.admin.acerto + ad.acerto); alvo.admin.pecas += ad.pecas; alvo.admin.comp = somaComp(alvo.admin.comp, ad.comp); alvo.admin.conds = [...new Set(alvo.admin.conds.concat(conds))]; alvo.admin.pagamentos = alvo.admin.pagamentos.concat(ad.pagamentos); alvo.admin.ids.push(a.id); alvo.admin.refs = alvo.admin.refs.concat(ad.refs); alvo.admin.etapas = alvo.admin.etapas.concat(ad.etapas); }
      else { alvo.admin = Object.assign(ad, { ids: [a.id] }); Object.assign(alvo, { rev: base.rev, representante: base.representante, conferencia: base.conferencia, origem: base.origem }); }
    } else soAdmin.push({ id: "ad" + a.id, venda: "", cliente: "", dataFat: "", vendedor: "", admin: Object.assign(ad, { ids: [a.id] }), dm: null, rev: base.rev, origem: base.origem, representante: base.representante, conferencia: base.conferencia, ambiguo: vd.amb ? vd.vs : null });
  });

  const nomes = await nomesClientes([...linhas.values()].map((l) => l.cliente), !base.pronta);
  const saida = [...linhas.values(), ...soAdmin].map((l) => {
    const dm = l.dm, ad = l.admin, valor = (a, b) => Math.abs(n(a) - n(b)) > 0.011;
    let situacao, dif = [];
    if (dm && ad) {
      if (valor(dm.vendido, ad.vendido)) dif.push("vendido: Admin R$ " + ad.vendido.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) + " x DevMaster R$ " + dm.vendido.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) + " (diferença R$ " + Math.abs(dm.vendido - ad.vendido).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) + ")");
      if (ad.duplicados) dif.push("acerto gravado " + (ad.duplicados + 1) + " vezes no Admin (mesma data, valor e condicional); contado uma vez");
      if (dm.pecas != null && ad.pecas && dm.pecas !== ad.pecas) dif.push("peças: Admin " + ad.pecas + " x DevMaster " + dm.pecas);
      situacao = dif.length ? "Divergente" : "Vinculada";
    } else if (dm) situacao = dm.situacao === "A" ? "Só DevMaster (aberta)" : dm.situacao === "C" ? "Cancelada" : "Só DevMaster";
    else if (l.ambiguo) { situacao = "Vínculo pendente"; dif.push("condicional com mais de uma venda na DevMaster" + (l.ambiguo.length ? " (" + l.ambiguo.join(", ") + ")" : "") + ": vínculo não presumido"); }
    else situacao = "Só Admin";
    let etapa;
    if (dm && dm.situacao === "C") etapa = "Cancelada";
    else if (ad) { const menor = ad.etapas.slice().sort((x, y) => ORD.indexOf(x) - ORD.indexOf(y))[0]; etapa = dm ? (menor === "Finalizado" ? "Finalizado" : dm.situacao === "A" ? "Aguardando faturamento" : "Faturado") : menor; }
    else etapa = dm.situacao === "A" ? "Aguardando faturamento" : "Faturado";
    const nacerto = ad ? ad.acerto : 0;
    return { id: l.id, venda: l.venda, dataAcerto: ad ? ad.data : "", dataConferencia: l.conferencia || "", dataFat: l.dataFat, cliente: l.cliente, revendedora: nomeBonito(l.rev) || nomes[l.cliente] || "", origem: l.origem, representante: nomeBonito(l.representante || (l.origem === "Representante" ? l.vendedor : "")),
      pecas: dm && dm.pecas != null ? dm.pecas : ad ? ad.pecas : 0, vendido: dm ? dm.vendido : ad.vendido, acerto: nacerto, situacao, dif: dif, adminValores: ad ? { vendido: ad.vendido, acerto: ad.acerto, pecas: ad.pecas, liquido: ad.liquido, garantia: ad.garantia } : null, adminComp: ad ? ad.comp : null,
      dmValores: dm ? { vendido: dm.vendido, acerto: dm.acerto, liquido: dm.acerto, pecas: dm.pecas } : null, pagamentoDm: dm ? dm.pagamento : "", acertoComLoja: !!dm && /^AC[EI]$/.test(dm.pagamento), nota: dm ? dm.nota : "", serie: dm ? dm.serie : "", conds: ad ? ad.conds : [],
      pagAdmin: ad ? ad.pagamentos.map((x) => Object.assign({}, x, { sit: "Informado" })) : [], aPagar: null, vFila: null, vDirecionado: null, vConferencia: null, vConfirmado: null, vConciliado: null, vFalta: null, etapa, acertosRef: ad ? ad.refs.map((r) => Object.assign({}, r)) : [], adminIds: ad ? ad.ids : [], vendedor: nomeBonito(l.vendedor) };
  });
  saida.sort((a, b) => (b.dataFat || b.dataAcerto || "").localeCompare(a.dataFat || a.dataAcerto || "") || String(b.venda).localeCompare(String(a.venda)));
  const em = new Date().toISOString();
  return { em, mes: s(mes), total: saida.length, itens: saida, fonte: base.pronta ? "base" : "devmaster", baseEm: base.em, pendencias: pendenciasDa(base) };
}
// a lista (cache de 3 minutos) vem pronta; os pagamentos do Direcionar/Pagamentos são lidos a cada chamada (um pagamento direcionado, confirmado ou corrigido aparece sem esperar o cache)
export const listaVendas = async (mes) => comPagamentos(await cache("v" + s(mes), () => montar(s(mes))));


// ── Filiais = CNPJs do grupo (05/12/2026, achado: cada CNPJ é uma FILIAL da mesma empresa na DevMaster, tabela dmzzz) ──
// 01 = CNPJ 34 (Sorelly; guarda também os ORC) · 02 = 46 (Mayz) · 03 = 59 (Serenety) · 04 = 59 (Hess & Oliveira) · 05 = 67 (Axis Joias).
// O mesmo número de nota pode existir em filiais diferentes: a chave de um documento é FILIAL + SÉRIE + NÚMERO. A venda (dmach) é uma só e aparece na filial 01.
const FILIAIS_PADRAO = [["01", "34753252000103", "Sorelly"], ["02", "46873285000176", "Mayz"], ["03", "59146403000196", "Serenety"], ["04", "59149482000199", "Hess & Oliveira"], ["05", "67702461000187", "Axis Joias"]];
const tit = (t) => s(t).toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
const fmtCnpj = (c) => /^\d{14}$/.test(c) ? c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : c;
function filiais() {
  return cache("filiais", async () => {
    let l = [];
    const guardadas = await filiaisDaBase();   // cópia (dm_sync 'filiais'): sem consultar a DevMaster
    if (guardadas && guardadas.length) l = guardadas.map((x) => ({ zzz_filial: x.filial, zzz_cnpj: x.cnpj, zzz_fantasia: x.fantasia, zzz_fildesc: x.fildesc }));
    else try { l = await todasAsPaginas("dmzzz", { campos: ["zzz_filial", "zzz_cnpj", "zzz_fantasia", "zzz_fildesc"] }, 2); } catch (_) { l = []; }
    const base = l.length ? l.map((x) => ({ filial: s(x.zzz_filial), cnpj: s(x.zzz_cnpj).replace(/\D/g, ""), fantasia: tit(x.zzz_fantasia), fildesc: s(x.zzz_fildesc) })) : FILIAIS_PADRAO.map((x) => ({ filial: x[0], cnpj: x[1], fantasia: x[2], fildesc: x[2] }));
    const vistos = new Set();
    return base.filter((f) => f.filial && f.cnpj).sort((a, b) => a.filial.localeCompare(b.filial)).map((f) => {
      let nome = f.fantasia || f.fildesc;
      if (vistos.has(nome)) nome = f.fildesc.replace(/\s*\(.*\)/, "") || nome;
      vistos.add(nome);
      return { filial: f.filial, cnpj: f.cnpj, cnpjFmt: fmtCnpj(f.cnpj), nome };
    });
  });
}

const ORIGEM_DOC = { V: "Venda", PV: "Pedido de venda", VV: "Venda de veículo", TE: "Terceirização", T2: "Terceirização", SC: "Saída de consignado", RC: "Retorno de consignado", RS: "Retorno simbólico de consignado", VB: "Venda de balcão", CB: "Conta baixada", AF: "Assistência técnica do fornecedor", AS: "Assistência técnica" };
const SITDOC = { S: "Autorizada", N: "Não autorizada", C: "Cancelada", D: "Uso denegado", O: "Contingência" };
const FINALIDADE = { 1: "NF-e normal", 2: "NF-e complementar", 3: "NF-e de ajuste", 4: "Devolução de mercadoria", 5: "Nota de crédito", 6: "Nota de débito" };
const hora = (v) => { const t = s(v); return /T(\d{2}:\d{2})/.test(t) ? /T(\d{2}:\d{2})/.exec(t)[1] : ""; };

// um documento (dmabl) no formato da tela
function docDe(x, f, fils) {
  const serie = s(x.abl_serie), numero = s(x.abl_numero), orc = serie === "ORC", chave = s(x.abl_chavenfe), cnpj = orc ? "" : cnpjDaChave(chave) || f.cnpj;
  const emp = orc ? null : fils.find((y) => y.cnpj === cnpj) || f;
  return { id: f.filial + "|" + serie + "|" + numero, filial: f.filial, serie, numero, documento: serie + " " + numero, tipo: orc ? "ORC" : "Nota fiscal", empresa: emp ? emp.nome : "", cnpj, cnpjRot: orc ? "Sem CNPJ (ORC)" : fmtCnpj(cnpj) || "Sem chave",
    emissao: d10(x.abl_emissao), cliente: s(x.abl_cliente), venda: s(x.abl_origem) === "V" ? s(x.abl_codorigem) : "", origemCod: s(x.abl_origem), origem: ORIGEM_DOC[s(x.abl_origem)] || (s(x.abl_origem) ? s(x.abl_origem) : "Sem origem"),
    pecas: n(x.abl_qtdtotal), valor: r2(x.abl_valortotal), pagamento: s(x.abl_tipopag), acertoComLoja: /^AC[EI]$/.test(s(x.abl_tipopag)), situacaoCod: orc ? "ORC" : s(x.abl_nfeautorizada),
    situacao: orc ? "Registrado" : SITDOC[s(x.abl_nfeautorizada)] || s(x.abl_nfeautorizada) || "Sem status", chave, tes: s(x.abl_tespadrao), finalidade: orc ? "" : FINALIDADE[s(x.abl_finnfe)] || "" };
}

// ── Notas fiscais e ORC: uma linha por documento emitido no período, em TODAS as filiais; mais o vínculo com a venda ──
// Vínculo: "Identificado" = origem Venda e a venda existe na DevMaster (dmach) com o mesmo cliente; "Ambíguo" = a venda existe mas o cliente do documento é outro; "Não identificado" = sem venda (outra origem ou venda não encontrada).
async function infoVendas(codigos) {
  const cods = [...codigos], dm = new Map();
  if ((await baseDeDocumentos()).pronta) (await vendasPorCodigos(cods)).forEach((x) => dm.set(s(x.ach_codigo), x));
  else {
    const lotes = []; for (let i = 0; i < cods.length; i += 200) lotes.push(cods.slice(i, i + 200));
    for (let i = 0; i < lotes.length; i += 4) {
      await Promise.all(lotes.slice(i, i + 4).map(async (lote) => {
        const l = await todasAsPaginas("dmach", { filtro: { ach_codigo: { in: lote } }, campos: ["ach_codigo", "ach_cliente", "ach_emissao", "ach_datafat", "ach_situacao", "ach_vendedor", "ach_valormerc", "ach_valortotal", "ach_tipopag"] }, 5);
        l.forEach((x) => dm.set(s(x.ach_codigo), x));
      }));
    }
  }
  // dados do Admin (acerto, representante, condicionais): reaproveita a lista de Vendas (mesmo cache)
  const meses = [...new Set([...dm.values()].map((x) => d10(x.ach_emissao).slice(0, 7)).filter(Boolean))];
  const chaves = meses.length > 3 ? ["2026"] : meses;
  const linhas = new Map();
  await Promise.all(chaves.map((m) => listaVendas(m).then((r) => r.itens.forEach((l) => { if (l.venda && !linhas.has(l.venda)) linhas.set(l.venda, l); })).catch(() => null)));
  return { dm, linhas };
}

export const listaNotas = (mes) => cache("n" + s(mes), async () => {
  const fx = faixa(mes);
  if (!fx) throw Object.assign(new Error("Informe o mês (AAAA-MM) ou o ano (AAAA), de 2026 em diante."), { statusCode: 400 });
  const fils = await filiais(), avisos = [], base = await baseDeDocumentos();
  const campos = ["abl_numero", "abl_serie", "abl_emissao", "abl_cliente", "abl_origem", "abl_codorigem", "abl_tipopag", "abl_valortotal", "abl_qtdtotal", "abl_nfeautorizada", "abl_chavenfe", "abl_tespadrao", "abl_finnfe"];
  const partes = base.pronta
    ? await docsDoPeriodo(fx.de, fx.ate).then((l) => fils.map((f) => l.filter((x) => x._filial === f.filial).map((x) => docDe(x, f, fils))))
    : await Promise.all(fils.map((f) => todasAsPaginas("dmabl", { filial: f.filial, filtro: { abl_emissao: { between: [fx.de, fx.ate] } }, campos }, 120).then((l) => l.map((x) => docDe(x, f, fils))).catch((er) => { avisos.push("Filial " + f.filial + " (" + f.nome + "): " + (er && er.message)); return []; })));
  const docs = [].concat(...partes);
  const { dm, linhas } = await infoVendas(new Set(docs.map((d) => d.venda).filter(Boolean)));
  const nomes = await nomesClientes(docs.map((d) => d.cliente).concat([...dm.values()].map((x) => s(x.ach_cliente))), !base.pronta);
  const vendas = {};
  docs.forEach((d) => {
    d.nome = nomes[d.cliente] || "";
    const x = d.venda ? dm.get(d.venda) : null;
    if (!d.venda) { d.vinculo = "Não identificado"; d.motivo = "Origem do documento: " + d.origem + " (não é venda de acerto)."; }
    else if (!x) { d.vinculo = "Não identificado"; d.motivo = "Venda " + d.venda + " não encontrada na DevMaster."; }
    else if (s(x.ach_cliente) && d.cliente && s(x.ach_cliente) !== d.cliente) { d.vinculo = "Ambíguo"; d.motivo = "Cliente do documento (" + d.cliente + ") diferente do cliente da venda (" + s(x.ach_cliente) + ")."; }
    else { d.vinculo = "Identificado"; d.motivo = "Venda " + d.venda + " da DevMaster."; }
    d.operacao = d.vinculo === "Identificado" ? "op" + d.venda : "doc" + d.id;
    if (x && !vendas[d.venda]) {
      const l = linhas.get(d.venda);
      vendas[d.venda] = l ? { venda: d.venda, emissao: d10(x.ach_emissao), cliente: l.cliente, revendedora: l.revendedora || nomes[l.cliente] || "", origem: l.origem, representante: l.representante, dataAcerto: l.dataAcerto, dataConferencia: l.dataConferencia, dataFat: l.dataFat, situacao: l.situacao, vendido: l.vendido, acerto: l.acerto, pecas: l.pecas, conds: l.conds || [], adminComp: l.adminComp || null, adminValores: l.adminValores || null, pagAdmin: l.pagAdmin || [], dmValores: { vendido: r2(x.ach_valormerc), acerto: r2(x.ach_valortotal), liquido: r2(x.ach_valortotal), pecas: l.dmValores ? l.dmValores.pecas : null } }
        : { venda: d.venda, emissao: d10(x.ach_emissao), cliente: s(x.ach_cliente), revendedora: nomes[s(x.ach_cliente)] || "", origem: origemDe(s(x.ach_vendedor)), representante: "", dataAcerto: "", dataConferencia: "", dataFat: d10(x.ach_datafat), situacao: "Só DevMaster", vendido: r2(x.ach_valormerc), acerto: 0, pecas: 0, conds: [], adminComp: null, adminValores: null, pagAdmin: [], dmValores: { vendido: r2(x.ach_valormerc), acerto: r2(x.ach_valortotal), liquido: r2(x.ach_valortotal), pecas: null } };
    }
  });
  docs.sort((a, b) => b.emissao.localeCompare(a.emissao) || b.numero.localeCompare(a.numero));
  return { em: new Date().toISOString(), mes: s(mes), total: docs.length, itens: docs, vendas, filiais: fils, avisos, fonte: base.pronta ? "base" : "devmaster", baseEm: base.em, pendencias: pendenciasDa(base) };
});

// ── Detalhe de UMA operação (venda): TODOS os documentos dela, de qualquer data e filial, com dados técnicos e itens de cada um ──
const CAMPOS_DOC = ["abl_numero", "abl_serie", "abl_emissao", "abl_hora", "abl_cliente", "abl_origem", "abl_codorigem", "abl_tipopag", "abl_xformaspagtxt", "abl_valormerc", "abl_valordesconto", "abl_valfrete", "abl_valseguro", "abl_valdespesa", "abl_valortotal", "abl_qtdtotal",
  "abl_nfeautorizada", "abl_ambiaut", "abl_chavenfe", "abl_nfeprotocolo", "abl_nfedtproc", "abl_nfedtcanc", "abl_nfejustcanc", "abl_nfemotivo", "abl_finnfe", "abl_tespadrao", "abl_nfeversao", "abl_valoricms", "abl_baseicms", "abl_valorpis", "abl_valorcofins", "abl_valoripi"];
const CAMPOS_ITEM = ["abm_item", "abm_produto", "abm_descricao", "abm_quantidade", "abm_um", "abm_valorun", "abm_valdesc", "abm_valortotal", "abm_tes", "abm_cfop", "abm_codncm", "abm_cst", "abm_baseicms", "abm_aliqicms", "abm_valoricms", "abm_valpis", "abm_valcofins", "abm_itemorigem"];

// completa UM documento: itens (dmabm, com a condicional de cada item pela venda) e dados técnicos
async function completarDoc(x, f, fils, pItem, pProd, itensDaCopia, vivo = true) {
  const d = docDe(x, f, fils);
  const it = itensDaCopia || (!vivo ? null : await todasAsPaginas("dmabm", { filial: f.filial, filtro: { abm_numero: d.numero, abm_serie: d.serie }, campos: CAMPOS_ITEM }, 20).catch(() => null));
  d.itensPendentes = !it;   // cópia ativa e itens ainda não baixados: a tela avisa, não consulta a DevMaster
  d.itens = it ? it.map((y, i) => { const q = pItem.get(s(y.abm_itemorigem)), cond = q && q.p === s(y.abm_produto) ? q.c : pProd.get(s(y.abm_produto)) || "";
    return { id: d.id + "#" + i, codigo: s(y.abm_produto), descricao: s(y.abm_descricao), condicional: cond, tes: s(y.abm_tes), cfop: s(y.abm_cfop), qtd: n(y.abm_quantidade), unidade: s(y.abm_um), unit: r2(y.abm_valorun), desconto: r2(y.abm_valdesc), total: r2(y.abm_valortotal),
      ncm: s(y.abm_codncm), cst: s(y.abm_cst), baseIcms: r2(y.abm_baseicms), aliqIcms: n(y.abm_aliqicms), icms: r2(y.abm_valoricms), pis: r2(y.abm_valpis), cofins: r2(y.abm_valcofins) }; }) : null;
  d.tec = { hora: hora(x.abl_hora) || "", protocolo: s(x.abl_nfeprotocolo), autorizacao: s(x.abl_nfedtproc).replace("T", " ").slice(0, 16), cancelamento: s(x.abl_nfedtcanc).replace("T", " ").slice(0, 16), justCancel: s(x.abl_nfejustcanc), motivo: s(x.abl_nfemotivo), ambiente: s(x.abl_ambiaut) === "1" ? "Produção" : s(x.abl_ambiaut) === "2" ? "Homologação" : "",
    modelo: d.tipo === "ORC" ? "" : /^\d{44}$/.test(d.chave) ? d.chave.slice(20, 22) : "", versao: s(x.abl_nfeversao), produtos: r2(x.abl_valormerc), desconto: r2(x.abl_valordesconto), frete: r2(x.abl_valfrete), seguro: r2(x.abl_valseguro), despesa: r2(x.abl_valdespesa), total: r2(x.abl_valortotal),
    icms: r2(x.abl_valoricms), baseIcms: r2(x.abl_baseicms), pis: r2(x.abl_valorpis), cofins: r2(x.abl_valorcofins), ipi: r2(x.abl_valoripi), formas: s(x.abl_xformaspagtxt) };
  return d;
}
const mapasCond = (ci) => { const pItem = new Map(), pProd = new Map(); ci.forEach((x) => { if (s(x.aci_condicional)) { pItem.set(s(x.aci_item), { p: s(x.aci_produto), c: s(x.aci_condicional) }); if (!pProd.has(s(x.aci_produto))) pProd.set(s(x.aci_produto), s(x.aci_condicional)); } }); return { pItem, pProd }; };

export const detalheOperacao = (venda) => cache("o" + s(venda), async () => {
  const v = s(venda), fils = await filiais(), base = await baseDeDocumentos();
  let pares, ci, itens = new Map();
  if (base.pronta) {   // tudo da cópia; só o que ainda não está nela (itens da carga em andamento) vai à DevMaster
    const lista = await docsDaVenda(v);
    pares = lista.map((x) => ({ x, f: fils.find((y) => y.filial === x._filial) || { filial: x._filial, cnpj: "", nome: "" } }));
    itens = await itensDosDocsBase(lista.map((x) => ({ filial: x._filial, serie: s(x.abl_serie), numero: s(x.abl_numero) })));
    ci = await itensDaVendaBase(v);
  }
  if (!pares) {   // só sem cópia ativa
    const [porFilial, ciVivo] = await Promise.all([
      Promise.all(fils.map((f) => todasAsPaginas("dmabl", { filial: f.filial, filtro: { abl_codorigem: v, abl_origem: "V" }, campos: CAMPOS_DOC }, 5).then((l) => l.map((x) => ({ x, f }))).catch(() => []))),
      todasAsPaginas("dmaci", { filtro: { aci_venda: v }, campos: ["aci_item", "aci_produto", "aci_condicional"] }, 20),
    ]);
    pares = [].concat(...porFilial); ci = ciVivo;
  } else if (!ci) ci = [];   // itens da venda ainda não baixados: sem a condicional de cada peça até a sincronização
  const { pItem, pProd } = mapasCond(ci);
  const docs = await Promise.all(pares.map(({ x, f }) => completarDoc(x, f, fils, pItem, pProd, itens.get(f.filial + "|" + s(x.abl_serie) + "|" + s(x.abl_numero)), !base.pronta)));
  docs.sort((a, b) => a.emissao.localeCompare(b.emissao) || a.numero.localeCompare(b.numero));
  return { venda: v, docs, condicionais: [...new Set(ci.map((x) => s(x.aci_condicional)).filter(Boolean))].sort(), fonte: base.pronta ? "base" : "devmaster", pendencias: pendenciasDa(base) };
});

// UM documento sem venda identificada (filial + série + número): itens e dados técnicos
export const detalheDocumento = (filial, serie, numero) => cache("d" + filial + serie + numero, async () => {
  const fils = await filiais(), f = fils.find((y) => y.filial === s(filial));
  if (!f) throw Object.assign(new Error("Filial não encontrada."), { statusCode: 404 });
  const base = await baseDeDocumentos();
  let l = base.pronta ? await docDaBase(f.filial, serie, numero) : [], daCopia = l.length > 0;
  if (!l.length && !base.pronta) l = await todasAsPaginas("dmabl", { filial: f.filial, filtro: { abl_serie: s(serie), abl_numero: s(numero) }, campos: CAMPOS_DOC }, 2);
  if (!l.length) throw Object.assign(new Error(base.pronta ? "Documento ainda não está na cópia; aguarde a próxima sincronização." : "Documento não encontrado."), { statusCode: 404 });
  const venda = s(l[0].abl_origem) === "V" ? s(l[0].abl_codorigem) : "";
  let ci = venda && daCopia ? await itensDaVendaBase(venda) : null;
  if (!ci) ci = venda && !base.pronta ? await todasAsPaginas("dmaci", { filtro: { aci_venda: venda }, campos: ["aci_item", "aci_produto", "aci_condicional"] }, 20) : [];
  const { pItem, pProd } = mapasCond(ci);
  const itens = daCopia ? await itensDosDocsBase([{ filial: f.filial, serie: s(serie), numero: s(numero) }]) : new Map();
  return { venda, docs: [await completarDoc(l[0], f, fils, pItem, pProd, itens.get(f.filial + "|" + s(serie) + "|" + s(numero)), !base.pronta)], condicionais: [], fonte: base.pronta ? "base" : "devmaster", pendencias: pendenciasDa(base) };
});

// detalhe de UMA venda da DevMaster (aba Vendas): itens (com condicional) e os documentos dela em todas as filiais
export async function detalheVenda(cod) {
  const venda = s(cod), fils = await filiais(), base = await baseDeDocumentos();
  let itens = base.pronta ? await itensDaVendaBase(venda) : null, pares = null;
  if (base.pronta) pares = (await docsDaVenda(venda)).map((x) => ({ x, f: fils.find((y) => y.filial === x._filial) || { filial: x._filial, cnpj: "", nome: "" } }));
  const semCopia = !base.pronta;
  if (semCopia && (!itens || !pares)) {
    const [it, porFilial] = await Promise.all([
      itens ? Promise.resolve(itens) : todasAsPaginas("dmaci", { filtro: { aci_venda: venda }, campos: ["aci_produto", "aci_descricao", "aci_tes", "aci_quantidade", "aci_valortotal", "aci_cancelado", "aci_condicional"] }, 20),
      pares ? Promise.resolve(null) : Promise.all(fils.map((f) => todasAsPaginas("dmabl", { filial: f.filial, filtro: { abl_codorigem: venda, abl_origem: "V" }, campos: ["abl_numero", "abl_serie", "abl_emissao", "abl_tipopag", "abl_valortotal", "abl_qtdtotal", "abl_nfeautorizada", "abl_chavenfe", "abl_xformaspagtxt"] }, 5).then((l) => l.map((x) => ({ x, f }))).catch(() => []))),
    ]);
    itens = it; if (!pares) pares = [].concat(...porFilial);
  }
  const itensPendentes = !itens; itens = itens || []; pares = pares || [];
  const notas = pares.map(({ x, f }) => {
    const serie = s(x.abl_serie), orc = serie === "ORC", cnpj = orc ? "" : cnpjDaChave(x.abl_chavenfe) || f.cnpj, emp = orc ? null : fils.find((y) => y.cnpj === cnpj) || f;
    return { id: f.filial + "|" + serie + "|" + s(x.abl_numero), numero: s(x.abl_numero), serie, filial: f.filial, empresa: emp ? emp.nome : "", cnpj, emissao: d10(x.abl_emissao), pagamento: s(x.abl_tipopag), valor: r2(x.abl_valortotal), pecas: n(x.abl_qtdtotal), status: s(x.abl_nfeautorizada), chave: s(x.abl_chavenfe), formas: s(x.abl_xformaspagtxt) };
  });
  return { venda, itens: itens.filter((x) => s(x.aci_cancelado) !== "S").map((x, i) => ({ id: String(i), codigo: s(x.aci_produto), descricao: s(x.aci_descricao), tes: s(x.aci_tes), qtd: n(x.aci_quantidade), total: r2(x.aci_valortotal), condicional: s(x.aci_condicional) })), notas, itensPendentes, fonte: base.pronta ? "base" : "devmaster", pendencias: pendenciasDa(base) };
}
