// TRAVA DE SALDO DOS FORNECEDORES E PRESTADORES (Marcus, 20/12/2026). A MESMA conta da tela (domain/posicao-estado.js), conferida de novo DENTRO da transação do módulo pag.
// Regra: Pix NOVO (ou valor que SOBE) para um destino de fornecedor ou prestador não passa do DISPONÍVEL = saldo devedor − Conferência − Direcionados.
// Duas pessoas direcionando ao mesmo tempo: o módulo pag fica travado (select ... for update, em gravarComCliente), então a segunda gravação roda DEPOIS da primeira e já enxerga a reserva dela.
// Acima do disponível só com AUTORIZAÇÃO EXPLÍCITA: a divisão traz acimaDoSaldo (a tela só marca depois do "mesmo assim?") E quem grava é a conta da direção (saida.naoMarcus falso).
// Vale para qualquer caminho que grave o pedido (clique na linha, seleção de conta, edição de valor, direcionamento automático do servidor).
// Não mexe em: divisão que já estava gravada com o mesmo valor ou menor (histórico), cartão, link, dinheiro, destino sem negociação aberta, pedido de exemplo.
// Pedido recusado volta ao que estava guardado e a tela recebe o estado de volta (devolver) com o aviso. Falha na leitura NUNCA grava o excesso: o aumento é barrado (falha fechada).
import { mexeEmPrestFam } from "@/apps/montagem/domain/limite-prestador-familia";
import { TIPOS, voltar, tipoDoDestino, porDestino, aumentosPorDestino, aplicarLimite } from "@/apps/montagem/domain/limite-fornecedor";   // 22/12/2026: a conta mora no domínio; a tela usa a mesma antes de enviar
import { comCadastro } from "./cadastro-3110.js";
import { sobrepor } from "./decisoes-3110.js";

/** lê o estado NA MESMA transação (o módulo pag já está travado) e aplica a trava. FALHA FECHADA: sem conseguir conferir, o aumento não passa. */
export async function travarSaldoFornecedor(c, guardado, novo, chaves, opc) {
  if (!(chaves || []).some((k) => k.startsWith("dp_"))) return [];
  let tipoDe = () => "FORNECEDOR";   // sem conseguir ler o cadastro, todo aumento é tratado como de fornecedor (falha fechada)
  let ehDaFamilia = () => true;   // idem para prestador da família (conta dele na lista do sócio)
  // ponto de retorno: se uma leitura falhar, o Postgres aborta só até aqui e a gravação do módulo continua valendo (sem ele, o erro de SQL derrubava a gravação inteira)
  let ponto = false;
  const ler = async (sql, params) => { if (!ponto) { await c.query("savepoint trava_saldo"); ponto = true; } return c.query(sql, params); };
  const soltar = async () => { if (ponto) { ponto = false; await c.query("release savepoint trava_saldo"); } };
  try {
    const r = await ler("select modulo, conteudo from sorelly.estado_modulo where modulo = any($1::text[])", [["pf", "cp", "sc", "lp", "ff"]]);
    const m = {}; r.rows.forEach((x) => { m[x.modulo] = x.conteudo || {}; });
    if (!m.cp || !Array.isArray(m.cp.destinos)) throw new Error("cadastro de destinos ausente ou vazio");   // conteúdo {} também é falha (antes passava como "sem posição")
    // só consulta o banco inteiro do pag quando há aumento para fornecedor/prestador (o caso comum, Pix de representante ou para conta da empresa, sai antes)
    const destinos = comCadastro("cp", m.cp, true).destinos || [];
    tipoDe = (id) => tipoDoDestino(destinos.find((x) => x && x.id === id));   // definido ANTES de exigir Negociações: com o cadastro lido, só o Pix de fornecedor ou prestador depende dela
    ehDaFamilia = (d) => { const x = destinos.find((z) => z && z.id === d.destinoId); return !!x && (!!x.prestFamId || (x.tipo === "FAMILIA" && !!d.conta)); };
    const ff = m.ff ? comCadastro("ff", sobrepor("ff", m.ff), true) : null;
    const temForn = Object.keys(aumentosPorDestino(guardado, novo, chaves, tipoDe)).length > 0;
    if (!ff && (chaves || []).some((k) => k.startsWith("dp_") && ((novo[k] && novo[k].divisoes) || []).some((d) => d && ehDaFamilia(d)))) throw new Error("financeiro familiar ausente");
    const temFam = !!ff && mexeEmPrestFam(ff, destinos, guardado, novo, chaves);
    if (!temForn && !temFam) { await soltar(); return []; }
    if (temForn && (!m.pf || !Array.isArray(m.pf.fornecedores) || !Array.isArray(m.pf.pedidos) || !Array.isArray(m.pf.lancamentos))) throw new Error("negociações ausentes ou vazias");
    const rp = await ler("select e.key as k, e.value as v from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and (e.key like 'dp\\_%' or e.key like 'lf\\_%')");
    const pagAtual = {}; rp.rows.forEach((x) => { pagAtual[x.k] = x.v; });
    const pag = sobrepor("pag", pagAtual) || pagAtual;
    const dp = [], lancFin = []; Object.keys(pag).forEach((k) => { if (k.startsWith("dp_") && pag[k]) dp.push(pag[k]); else if (k.startsWith("lf_") && pag[k]) lancFin.push(pag[k]); });
    const sc = m.sc || {};
    const rc = await ler("select conteudo->'pessoasCasa' as pc from sorelly.estado_modulo where modulo = 'pr'");   // 29/12/2026: ligação pessoa → destino da Produção Casa (limite-producao-casa.js); só essa chave do pr
    const est = { pr: { pessoasCasa: (rc.rows[0] && rc.rows[0].pc) || [] }, pf: m.pf ? sobrepor("pf", m.pf) : null, ff, cp: comCadastro("cp", sobrepor("cp", m.cp), true), dp, lancFin, meios: (m.lp && m.lp.meios) || [], contas: ((sc.saldosContas || sc).contas) || [] };
    const fora = aplicarLimite(est, guardado, novo, chaves, opc);
    await soltar();
    return fora;
  } catch (err) {
    if (ponto) { ponto = false; try { await c.query("rollback to savepoint trava_saldo"); } catch (e2) { /* a transação segue como estava */ } }
    const fora = [];
    (chaves || []).filter((k) => k.startsWith("dp_")).forEach((k) => {
      let sobe = true;   // sem conseguir nem medir o pedido, ele é tratado como aumento (falha fechada)
      try { const dn = porDestino(novo[k]), dg = porDestino(guardado[k]); sobe = Object.keys(dn).some((id) => (TIPOS[tipoDe(id)] || ((novo[k] && novo[k].divisoes) || []).some((d) => d && d.destinoId === id && ehDaFamilia(d))) && dn[id] - (dg[id] || 0) > 0.005); } catch (e3) { sobe = true; }
      if (sobe) { voltar(novo, guardado, k); fora.push({ destino: "", nome: "fornecedor", pedidos: [k], aumento: 0, disponivel: 0, motivo: "não foi possível conferir o saldo (" + String((err && err.message) || err).slice(0, 80) + ")" }); }
    });
    return fora;
  }
}

export { aumentosPorDestino, aplicarLimite, textoAviso } from "@/apps/montagem/domain/limite-fornecedor";
