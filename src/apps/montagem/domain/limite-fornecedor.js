// Sorelly Admin · montagem — domain/limite-fornecedor.js
// LIMITE DO PIX PARA FORNECEDOR E PRESTADOR (22/12/2026, Lucas, acerto 001261). Peça PURA: sem tela e sem banco. Saiu de src/server/trava-saldo-fornecedor.js, sem mudar a conta,
// para a TELA perguntar antes de enviar com a MESMA regra que o servidor usa na gravação (dentro da transação do módulo pag).
import { disponivelDoDestino, cadastroDoDestino } from "@/apps/montagem/domain/posicao-estado";
import { aplicarLimiteFamilia } from "@/apps/montagem/domain/limite-prestador-familia";
import { excessosDaProducaoCasa } from "@/apps/montagem/domain/limite-producao-casa";   // 29/12/2026: Produção Casa (cadastro de Produção de peças) também tem limite   // 29/12/2026: prestador da família também tem limite

const VIVO = { direcionado: 1, agendamento: 1 };
export const TIPOS = { FORNECEDOR: 1, PRESTADOR: 1 };
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const ehPix = (d, p) => String((d && d.via) || (p && p.forma) || "pix") === "pix";
const divs = (p) => (p && Array.isArray(p.divisoes) ? p.divisoes : []);   // dado malformado (divisões que não são lista, divisão nula) nunca derruba a gravação
// tipo do destino para a trava: prestador da família fica FORA (a ponte lança no Financeiro familiar, não em Negociações)
export const tipoDoDestino = (d) => (d && !d.prestFamId ? d.tipo || "" : "");

/** valor vivo (direcionado/agendado) de cada destino num pedido, só Pix */
export function porDestino(p) {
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
export const voltar = (novo, guardado, k) => { const g = guardado[k], n = novo[k]; if (g) novo[k] = g; else novo[k] = { ...n, status: "fila", divisoes: [] }; };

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
  excessosDaProducaoCasa(est, guardado, novo, chaves, o).forEach((x) => { x.pedidos.forEach((k) => voltar(novo, guardado, k)); fora.push(x); });   // Produção Casa: a trava acima deixa esse cadastro de fora (posicao-estado.js); a conta dele é reconhecido − pago − reservado (limite-producao-casa.js)
  return fora.concat(aplicarLimiteFamilia(est, guardado, novo, chaves, o));   // prestador da família (conta dele na lista do sócio ou destino próprio)
}

export const textoAviso = (x) => "Pix de " + x.nome + " NÃO foi direcionado: " + x.motivo + (x.disponivel != null && x.aumento ? " (pedido R$ " + x.aumento.toFixed(2).replace(".", ",") + ", disponível R$ " + x.disponivel.toFixed(2).replace(".", ",") + ")" : "") + ". O pedido voltou ao que estava.";

/** PARA A TELA. O motivo pelo qual o servidor recusaria este pedido por passar do disponível, ou "" quando cabe. p = o pedido como ficaria depois do Confirmar. Não muda s.
 *  Negociações ou Contas ainda sem ler: "" (quem barra módulo sem carregar é direcionar-modulos.js; o servidor confere de novo). */
export function limiteAoDirecionar(s, p) {
  if (!s || !s.pf || !s.cp || !p) return "";
  const k = "dp_" + p.id, lista = (s.dp && s.dp.pix) || [], antes = lista.find((x) => x && x.id === p.id);
  const est = { pf: s.pf, cp: s.cp, ff: s.ff, pr: s.pr, dp: lista, lancFin: s.lancFin || [], meios: (s.lp && s.lp.meios) || [], contas: (s.saldosContas && s.saldosContas.contas) || [] };
  const fora = aplicarLimite(est, antes ? { [k]: antes } : {}, { [k]: p }, [k], { direcao: true, disponivelDe: (e, id, j) => { const d = disponivelDoDestino(e, id, j); return d.naoCarregado ? { semPosicao: true } : d; } });
  return fora.map((x) => (x.disponivel == null ? "Pix de " + x.nome + " não pode ser direcionado: " + x.motivo + "." : x.nome + " só pode receber " + reais(x.disponivel) + " e este Pix manda " + reais(x.aumento) + ". Diminua o valor e mande o resto para outra conta.")).join(" ");
}
const reais = (n) => "R$ " + (Number(n) || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
