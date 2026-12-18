// TRAVA "PIX NOVO SÓ EM CONTA ELEGÍVEL" (rodada 9, 18/12/2026 · Marcus). A MESMA regra da tela (src/apps/montagem/domain/elegibilidade-pix.js), conferida de novo na gravação do módulo pag.
// Vale só para pedido do Direcionar (dp_*) que está sendo gravado como "direcionado" com uma divisão de Pix que NÃO estava gravada antes (destino ou conta nova).
// Não mexe em: divisão que já estava gravada (histórico), cartão, link, dinheiro, pagamento já realizado (recebimentos) e qualquer outra chave do módulo.
// Pedido recusado volta ao que estava guardado e a tela recebe de volta o estado que ficou valendo. Falha na leitura do cadastro NUNCA derruba a gravação (só avisa no log).
import { definirNumerariosPix, divisaoPixElegivel, mapaNumerarios } from "@/apps/montagem/domain/elegibilidade-pix";
import { comCadastro } from "./cadastro-3110.js";

const ehPix = (d, p) => String((d && d.via) || (p && p.forma) || "pix") === "pix";
const chaveDiv = (d) => [d.destinoId || "", d.conta || "", d.contaId || ""].join("|");

/** Pedidos do Direcionar gravados como "direcionado" com divisão de Pix NOVA (destino ou conta que não estava gravada). */
function pixNovos(guardado, novo, chaves) {
  const out = [];
  (chaves || []).forEach((k) => {
    if (!k.startsWith("dp_")) return;
    const n = novo[k], g = guardado[k];
    if (!n || n.status !== "direcionado" || n.exemplo || n.fechadoPorSaldo) return;   // fechado pelo saldo = pagamento JÁ REALIZADO: histórico, nunca é barrado
    const antes = new Set(((g && g.status === "direcionado" && g.divisoes) || []).map(chaveDiv));
    const jaRecebido = new Set((n.recebimentos || []).filter((r) => r && !r.estornadoEm && !r.desfeitaEm).map((r) => (r.destinoId || "") + "|" + (r.conta || "")));
    const divs = (n.divisoes || []).filter((d) => ehPix(d, n) && !antes.has(chaveDiv(d)) && !jaRecebido.has((d.destinoId || "") + "|" + (d.conta || "")));
    if (divs.length) out.push({ k, n, g, divs });
  });
  return out;
}
const voltar = (novo, x) => { if (x.g) novo[x.k] = x.g; else novo[x.k] = { ...x.n, status: "fila", divisoes: [] }; };

/** PURA. s = estado do cadastro; nums = mapa dos numerários. Devolve [{k, motivo}] e, em `novo`, volta cada pedido recusado ao guardado. */
export function pixNovosInelegiveis(s, guardado, novo, chaves, nums) {
  const fora = [];
  pixNovos(guardado, novo, chaves).forEach((x) => {
    const ruim = x.divs.map((d) => divisaoPixElegivel(s, d, nums)).find((r) => !r.ok);
    if (!ruim) return;
    fora.push({ k: x.k, motivo: ruim.motivo }); voltar(novo, x);
  });
  return fora;
}

/** lê o cadastro na MESMA transação (só leitura) e aplica a trava. FALHA FECHADA (18/12/2026): se o cadastro não puder ser lido ou a conferência der erro,
 *  o Pix NOVO não passa (o pedido volta ao que estava guardado, e a tela recebe o estado de volta). Só o Pix novo é barrado; o resto da gravação segue. */
export async function travarPixInelegivel(c, guardado, novo, chaves) {
  if (!pixNovos(guardado, novo, chaves).length) return [];
  try {
    const r = await c.query("select modulo, conteudo from sorelly.estado_modulo where modulo = any($1::text[])", [["cp", "ff", "sc", "px", "pr", "numerarios_dm"]]);
    const m = {}; r.rows.forEach((x) => { m[x.modulo] = x.conteudo || {}; });
    if (!m.cp || !m.sc) throw new Error("cadastro de destinos ou de contas ausente");
    ["cp", "ff", "pr"].forEach((k) => { if (m[k]) m[k] = comCadastro(k, m[k], true); });   // 3110: os ajustes locais de cadastro por cima (na oficial comCadastro devolve o próprio conteúdo)
    const s = { cp: m.cp, ff: m.ff || {}, pr: m.pr || {}, px: (m.px && (m.px.px || m.px)) || null, saldosContas: m.sc.saldosContas || m.sc };
    const nums = mapaNumerarios(m.numerarios_dm); definirNumerariosPix(nums);   // o direcionamento automático do servidor passa a usar a mesma lista
    return pixNovosInelegiveis(s, guardado, novo, chaves, nums);
  } catch (err) {
    const fora = pixNovos(guardado, novo, chaves).map((x) => { voltar(novo, x); return { k: x.k, motivo: "Não foi possível conferir a conta (" + String((err && err.message) || err).slice(0, 80) + ")" }; });
    return fora;
  }
}
