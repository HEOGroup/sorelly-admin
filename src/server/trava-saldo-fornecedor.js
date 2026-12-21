// TRAVA DE SALDO DOS FORNECEDORES E PRESTADORES (Marcus, 20/12/2026). A MESMA conta da tela (domain/posicao-estado.js), conferida de novo DENTRO da transação do módulo pag.
// Regra: Pix NOVO (ou valor que SOBE) para um destino de fornecedor ou prestador não passa do DISPONÍVEL = saldo devedor − Conferência − Direcionados.
// Duas pessoas direcionando ao mesmo tempo: o módulo pag fica travado (select ... for update, em gravarComCliente), então a segunda gravação roda DEPOIS da primeira e já enxerga a reserva dela.
// Acima do disponível só com AUTORIZAÇÃO EXPLÍCITA: a divisão traz acimaDoSaldo (a tela só marca depois do "mesmo assim?") E quem grava é a conta da direção (saida.naoMarcus falso).
// Vale para qualquer caminho que grave o pedido (clique na linha, seleção de conta, edição de valor, direcionamento automático do servidor).
// Não mexe em: divisão que já estava gravada com o mesmo valor ou menor (histórico), cartão, link, dinheiro, destino sem negociação aberta, pedido de exemplo.
// Pedido recusado volta ao que estava guardado e a tela recebe o estado de volta (devolver) com o aviso. Falha na leitura NUNCA grava o excesso: o aumento é barrado (falha fechada).
import { disponivelDoDestino, cadastroDoDestino } from "@/apps/montagem/domain/posicao-estado";
import { comCadastro } from "./cadastro-3110.js";
import { sobrepor } from "./decisoes-3110.js";

const VIVO = { direcionado: 1, agendamento: 1 };
const TIPOS = { FORNECEDOR: 1, PRESTADOR: 1 };
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const ehPix = (d, p) => String((d && d.via) || (p && p.forma) || "pix") === "pix";
const divs = (p) => (p && Array.isArray(p.divisoes) ? p.divisoes : []);   // dado malformado (divisões que não são lista, divisão nula) nunca derruba a gravação
// tipo do destino para a trava: prestador da família fica FORA (a ponte lança no Financeiro familiar, não em Negociações)
const tipoDoDestino = (d) => (d && !d.prestFamId ? d.tipo || "" : "");

/** valor vivo (direcionado/agendado) de cada destino num pedido, só Pix */
function porDestino(p) {
  const o = {};
  if (!p || !VIVO[p.status] || p.exemplo || p.demo || p.fechadoPorSaldo) return o;
  divs(p).forEach((d) => { if (d && d.destinoId && ehPix(d, p)) o[d.destinoId] = r2((o[d.destinoId] || 0) + (Number(d.valor) || 0)); });
  return o;
}
const autorizadoNoPedido = (p, destinoId) => divs(p).some((d) => d && d.destinoId === destinoId && d.acimaDoSaldo);
const janelasNoPedido = (p, destinoId) => divs(p).filter((d) => d && d.destinoId === destinoId && d.janela).map((d) => d.janela);
/** valor vivo por data escolhida ({janela: valor}) de um destino num pedido, só Pix */
function porJanela(p, destinoId) { const o = {}; if (!p || !VIVO[p.status] || p.exemplo || p.demo || p.fechadoPorSaldo) return o; divs(p).forEach((d) => { if (d && d.destinoId === destinoId && d.janela && ehPix(d, p)) o[d.janela] = r2((o[d.janela] || 0) + (Number(d.valor) || 0)); }); return o; }

/** PURA. Quanto SOBE por destino nesta gravação: {destinoId: {aumento, chaves:[dp_..], autorizado, janelas}}. Só destinos para os quais tipoDe() devolve FORNECEDOR ou PRESTADOR. */
export function aumentosPorDestino(guardado, novo, chaves, tipoDe) {
  const out = {};
  (chaves || []).forEach((k) => {
    if (!k.startsWith("dp_")) return;
    const n = novo[k], g = guardado[k], dn = porDestino(n), dg = porDestino(g);
    Object.keys(dn).forEach((id) => {
      if (!TIPOS[tipoDe(id)]) return;
      const dif = r2(dn[id] - (dg[id] || 0));
      if (dif <= 0.005) return;
      const x = out[id] || (out[id] = { aumento: 0, chaves: [], autorizado: true, janelas: [], aumJanela: {} });
      const jn = porJanela(n, id), jg = porJanela(g, id); Object.keys(jn).forEach((j) => { const dj = r2(jn[j] - (jg[j] || 0)); if (dj > 0.005) x.aumJanela[j] = r2((x.aumJanela[j] || 0) + dj); });
      x.aumento = r2(x.aumento + dif); x.chaves.push(k); x.autorizado = x.autorizado && autorizadoNoPedido(n, id); x.janelas = x.janelas.concat(janelasNoPedido(n, id));
    });
  });
  return out;
}
const voltar = (novo, guardado, k) => { const g = guardado[k], n = novo[k]; if (g) novo[k] = g; else novo[k] = { ...n, status: "fila", divisoes: [] }; };

/** PURA. est = estado (domain/posicao-estado). Devolve [{destino, nome, pedido, pedidos, aumento, disponivel, motivo}] e, em `novo`, volta cada pedido recusado ao guardado. */
export function aplicarLimite(est, guardado, novo, chaves, opc) {
  const o = opc || {}, destinos = (est.cp && est.cp.destinos) || [], dest = (id) => destinos.find((x) => x && x.id === id) || null;
  const aum = aumentosPorDestino(guardado, novo, chaves, (id) => tipoDoDestino(dest(id)));
  // o limite é do CADASTRO: dois destinos ligados ao mesmo fornecedor somam o aumento e dividem o mesmo disponível (antes cada destino tinha o saldo inteiro)
  const grupos = {};
  Object.keys(aum).forEach((id) => {
    let f = null; try { f = cadastroDoDestino(est, id); } catch (e) { f = null; }
    const gk = f ? "f:" + f.id : "d:" + id, g = grupos[gk] || (grupos[gk] = { ids: [], aumento: 0, chaves: [], autorizado: true, janelas: [], aumJanela: {} }), a = aum[id];
    g.ids.push(id); g.aumento = r2(g.aumento + a.aumento); g.autorizado = g.autorizado && a.autorizado; g.janelas = g.janelas.concat(a.janelas);
    a.chaves.forEach((k) => { if (g.chaves.indexOf(k) < 0) g.chaves.push(k); });
    Object.keys(a.aumJanela || {}).forEach((j) => { g.aumJanela[j] = r2((g.aumJanela[j] || 0) + a.aumJanela[j]); });
  });
  const fora = [];
  Object.keys(grupos).forEach((gk) => {
    const a = grupos[gk], id = a.ids[0], nome = (dest(id) || {}).nome || "fornecedor";
    const pos = o.disponivelDe ? o.disponivelDe(est, id, a.janelas) : disponivelDoDestino(est, id, a.janelas);   // disponivelDe: só os testes trocam a leitura
    if (pos.naoCarregado) { a.chaves.forEach((k) => voltar(novo, guardado, k)); fora.push({ destino: id, nome, pedidos: a.chaves, aumento: a.aumento, disponivel: 0, motivo: "não foi possível conferir o saldo" }); return; }   // módulo que não carregou nunca vira "sem limite" (falha fechada)
    if (pos.semPosicao) return;   // sem negociação aberta: não há saldo a proteger aqui
    // data futura escolhida (Adiantar próximo mês): o aumento dela usa só o disponível DELA; o resto usa só o das datas de agora
    const futuro = pos.porJanela || {}; let resto = a.aumento, excede = false, mostra = pos.disponivel;
    Object.keys(a.aumJanela).forEach((j) => { if (!(j in futuro)) return; resto = r2(resto - a.aumJanela[j]); if (a.aumJanela[j] > futuro[j] + 0.005) { excede = true; mostra = futuro[j]; } });
    const base = pos.disponivelBase != null ? pos.disponivelBase : pos.disponivel;
    if (resto > base + 0.005) { excede = true; mostra = base; }
    if (!excede) return;
    if (a.autorizado && o.direcao) return;   // autorização explícita da direção (ficou no pedido)
    a.chaves.forEach((k) => voltar(novo, guardado, k));
    fora.push({ destino: id, nome, pedidos: a.chaves, aumento: a.aumento, disponivel: mostra, motivo: a.autorizado ? "autorização só da direção" : "acima do disponível" });
  });
  return fora;
}

/** lê o estado NA MESMA transação (o módulo pag já está travado) e aplica a trava. FALHA FECHADA: sem conseguir conferir, o aumento não passa. */
export async function travarSaldoFornecedor(c, guardado, novo, chaves, opc) {
  if (!(chaves || []).some((k) => k.startsWith("dp_"))) return [];
  let tipoDe = () => "FORNECEDOR";   // sem conseguir ler o cadastro, todo aumento é tratado como de fornecedor (falha fechada)
  // ponto de retorno: se uma leitura falhar, o Postgres aborta só até aqui e a gravação do módulo continua valendo (sem ele, o erro de SQL derrubava a gravação inteira)
  let ponto = false;
  const ler = async (sql, params) => { if (!ponto) { await c.query("savepoint trava_saldo"); ponto = true; } return c.query(sql, params); };
  const soltar = async () => { if (ponto) { ponto = false; await c.query("release savepoint trava_saldo"); } };
  try {
    const r = await ler("select modulo, conteudo from sorelly.estado_modulo where modulo = any($1::text[])", [["pf", "cp", "sc", "lp"]]);
    const m = {}; r.rows.forEach((x) => { m[x.modulo] = x.conteudo || {}; });
    if (!m.cp || !Array.isArray(m.cp.destinos)) throw new Error("cadastro de destinos ausente ou vazio");   // conteúdo {} também é falha (antes passava como "sem posição")
    // só consulta o banco inteiro do pag quando há aumento para fornecedor/prestador (o caso comum, Pix de representante ou para conta da empresa, sai antes)
    const destinos = comCadastro("cp", m.cp, true).destinos || [];
    tipoDe = (id) => tipoDoDestino(destinos.find((x) => x && x.id === id));   // definido ANTES de exigir Negociações: com o cadastro lido, só o Pix de fornecedor ou prestador depende dela
    if (!Object.keys(aumentosPorDestino(guardado, novo, chaves, tipoDe)).length) { await soltar(); return []; }
    if (!m.pf || !Array.isArray(m.pf.fornecedores) || !Array.isArray(m.pf.pedidos) || !Array.isArray(m.pf.lancamentos)) throw new Error("negociações ausentes ou vazias");
    const rp = await ler("select e.key as k, e.value as v from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and (e.key like 'dp\\_%' or e.key like 'lf\\_%')");
    const pagAtual = {}; rp.rows.forEach((x) => { pagAtual[x.k] = x.v; });
    const pag = sobrepor("pag", pagAtual) || pagAtual;
    const dp = [], lancFin = []; Object.keys(pag).forEach((k) => { if (k.startsWith("dp_") && pag[k]) dp.push(pag[k]); else if (k.startsWith("lf_") && pag[k]) lancFin.push(pag[k]); });
    const sc = m.sc || {};
    const est = { pf: sobrepor("pf", m.pf), cp: comCadastro("cp", sobrepor("cp", m.cp), true), dp, lancFin, meios: (m.lp && m.lp.meios) || [], contas: ((sc.saldosContas || sc).contas) || [] };
    const fora = aplicarLimite(est, guardado, novo, chaves, opc);
    await soltar();
    return fora;
  } catch (err) {
    if (ponto) { ponto = false; try { await c.query("rollback to savepoint trava_saldo"); } catch (e2) { /* a transação segue como estava */ } }
    const fora = [];
    (chaves || []).filter((k) => k.startsWith("dp_")).forEach((k) => {
      let sobe = true;   // sem conseguir nem medir o pedido, ele é tratado como aumento (falha fechada)
      try { const dn = porDestino(novo[k]), dg = porDestino(guardado[k]); sobe = Object.keys(dn).some((id) => TIPOS[tipoDe(id)] && dn[id] - (dg[id] || 0) > 0.005); } catch (e3) { sobe = true; }
      if (sobe) { voltar(novo, guardado, k); fora.push({ destino: "", nome: "fornecedor", pedidos: [k], aumento: 0, disponivel: 0, motivo: "não foi possível conferir o saldo (" + String((err && err.message) || err).slice(0, 80) + ")" }); }
    });
    return fora;
  }
}export const textoAviso = (x) => "Pix de " + x.nome + " NÃO foi direcionado: " + x.motivo + (x.disponivel != null && x.aumento ? " (pedido R$ " + x.aumento.toFixed(2).replace(".", ",") + ", disponível R$ " + x.disponivel.toFixed(2).replace(".", ",") + ")" : "") + ". O pedido voltou ao que estava.";
