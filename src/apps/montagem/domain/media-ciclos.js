// Sorelly Admin · montagem — domain/media-ciclos.js
// MÉDIA DE VENDAS POR CICLO (15/12/2026, decisão do Marcus). Conta pura. Usada pelo motor de kits e pela busca e montagem das montadoras, sempre no servidor.
// Um acerto = um CICLO encerrado (do envio do kit ao fechamento). Não existe valor mínimo para um acerto contar: ciclo completo com venda baixa ou zero conta.
//   · venda ligada pelas condicionais ao ciclo: soma nele
//   · venda sem condicional dentro do período do ciclo (complemento, peça comprada à parte, diferença paga num resgate): soma no MESMO ciclo. Não perde receita nem vira outro acerto
//   · venda sem condicional com kit aberto: espera esse ciclo fechar
//   · venda sem condicional fora de qualquer ciclo: falta prova para tirar; fica como registro próprio e sai sinalizada
//   · documento só de brinde, troca, indicação ou premiação (valor de venda zero): não é venda
// valor = venda sem brinde, troca, indicação, premiação e outros (a mesma conta de sorelly.venda_composicao). Não é o que ela pagou nem a comissão.
import { difDias } from "@/apps/montagem/domain/motor-kits-ciclos";

const r2 = (n) => Math.round(n * 100) / 100, br = (d) => String(d || "").split("-").reverse().join("/");
const rs = (n) => "R$ " + Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * en = {ciclos (ciclosDaRevendedora, com os que têm `mot`), abertas:[{id, env}], vendas:[{id, d, valor, conds:[id]}], corte:"AAAA-MM-DD"}
 * → {acertos:[{d, v, env, vendas:[id], conds:[id], complementos:[{id, v}], avulso, duvida}] do mais novo ao mais antigo, trilha:[{id, motivo}]}
 */
export function acertosPorCiclo(en) {
  const trilha = [], G = en.ciclos.map((c) => ({ c, d: c.fech, env: c.env, v: 0, vendas: [], conds: c.conds.map((x) => x.id), complementos: [] })).sort((a, b) => (a.d < b.d ? -1 : 1));
  const porCond = new Map(); G.forEach((g) => g.conds.forEach((id) => porCond.set(id, g)));
  const soltas = new Map();
  for (const v of en.vendas) {
    const g = (v.conds || []).map((id) => porCond.get(id)).find(Boolean);
    if (g) { g.v += v.valor; g.vendas.push(v.id); continue; }
    if (!(v.valor > 0.005)) continue;   // só bônus
    const ab = (en.abertas || []).find((x) => (v.conds || []).includes(x.id));
    const dentro = !(v.conds || []).length && G.find((x) => x.env <= v.d && difDias(x.d, v.d) <= 3);   // o mais antigo que serve: no dia do acerto a venda é do ciclo que fechou
    if (dentro) { dentro.v += v.valor; dentro.complementos.push({ id: v.id, v: r2(v.valor) }); trilha.push({ id: "Venda " + v.id, motivo: "Complemento de " + rs(v.valor) + " em " + br(v.d) + ", sem condicional: somado no ciclo de " + br(dentro.env) + " a " + br(dentro.d) + ", não conta como outro acerto" }); continue; }
    if (ab || (!(v.conds || []).length && (en.abertas || []).some((x) => x.env <= v.d))) { trilha.push({ id: "Venda " + v.id, motivo: "Venda de " + rs(v.valor) + " em " + br(v.d) + " com o kit aberto: entra na média quando este ciclo fechar" }); continue; }
    const o = soltas.get(v.d) || { d: v.d, env: v.d, v: 0, vendas: [], conds: [], complementos: [], avulso: true, duvida: true, liga: (v.conds || []).length > 0 }; o.v += v.valor; o.vendas.push(v.id); soltas.set(v.d, o);
  }
  const l = [];
  for (const g of G) {
    const ids = [...new Set(g.c.conds.flatMap((x) => x.vendas || []))], falta = ids.filter((id) => !g.vendas.includes(id)), comp = g.complementos.reduce((s, x) => s + x.v, 0), pecas = r2(g.c.vS + (g.c.apoioV || 0));
    if (falta.length && pecas > 0) { g.v = pecas + comp; trilha.push({ id: "Acerto de " + br(g.d), motivo: "Venda " + falta.join(" + ") + " ainda fora da base de vendas: valor lido das peças vendidas do kit" }); }
    const v = r2(g.v), rot = g.conds.join(" + ");
    if (!(v > 0)) {
      if (/^Menos de/.test(g.c.mot || "")) { trilha.push({ id: rot, motivo: "Fechada sem venda em " + br(g.d) + ". " + g.c.mot + ": não é ciclo completo, fora da média" }); continue; }
      if (g.c.mot && !/^Mais de/.test(g.c.mot)) { trilha.push({ id: rot, motivo: "Acerto de " + br(g.d) + " com registro de venda incompleto: não vira venda zero, fora da média" }); continue; }
    }
    l.push({ d: g.d, v, env: g.env, vendas: g.vendas.concat(g.complementos.map((x) => x.id)), conds: g.conds, complementos: g.complementos, avulso: false, duvida: false });
  }
  soltas.forEach((o) => { o.v = r2(o.v); l.push(o); trilha.push({ id: "Venda " + o.vendas.join(" + "), motivo: "Venda de " + rs(o.v) + " em " + br(o.d) + (o.liga ? " ligada a condicional fora da leitura (mais de 12 meses ou outra origem)" : " sem condicional e fora de qualquer ciclo") + ": mantida na média. Conferir" }); });
  return { acertos: l.filter((x) => !en.corte || x.d >= en.corte).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)), trilha };
}
/** Texto da conta, para a tela de consulta. n = quantos acertos entraram na média. */
export const explicaMedia = (acertos, n) => acertos.slice(0, n).map((x) => ({ id: "Média: acerto de " + br(x.d), motivo: rs(x.v) + (x.avulso ? ", venda avulsa " : ", ciclo desde " + br(x.env) + ", venda ") + (x.vendas.join(" + ") || "nenhuma") + (x.conds.length ? ", condicionais " + x.conds.join(" + ") : "") }));
