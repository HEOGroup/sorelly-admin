// CONCILIAÇÃO DO FECHAMENTO DO MÊS COM O DEVMASTER (01/12/2026, Marcus). SÓ LEITURA: lê os acertos (rpf) e os kits (rpo) do admin e as condicionais na DevMaster (API 2, tabela dmafi) em lote. Não grava nada.
// A regra de classificação é pura e fica em domain/conciliacao-devmaster.js (testada em scripts/testar-conciliacao-devmaster.mjs).
import { lerPrefixos, lerPrefixosCli, emTransacao, gravarItens } from "./estado-itens.js";
import { todasAsPaginas } from "./devmaster2.js";
import { previaDoMes, classificarFechamento, carimboEncerramento } from "../apps/montagem/domain/conciliacao-devmaster.js";

const TIPOS = ["acerto"];   // só o acerto tem condicionais a fechar; reposição e entrega de kit novo não entram nesta conciliação

// acertos do mês (acerto + o que a empresa registrou por cima em ax_) com o kit de cada um
function montarAcertos(rpf, rpo, mes) {
  const acertos = [];
  Object.keys(rpf).filter((c) => c.startsWith("a_")).forEach((chave) => {
    const ax = rpf["ax_" + chave.slice(2)] || null;
    const v0 = rpf[chave], v = v0 && ax ? Object.assign({}, v0, ax.recebimento ? { recebimento: ax.recebimento } : {}, ax.fin !== undefined ? { fin: ax.fin } : {}) : v0;
    if (!v || v._apagado || v.cancelado || !TIPOS.includes(v.tipo) || v.origem === "interno" || String(v.data || "").slice(0, 7) !== mes) return;
    acertos.push({ chave, ax, base: v0, r: Object.assign({ id: chave.slice(2) }, v), kit: rpo["k_" + v.kitId] || null });
  });
  return acertos;
}
// condicionais na DevMaster, em lote (só leitura)
async function lerDevMaster(acertos) {
  const nums = [...new Set(acertos.flatMap((a) => (a.r.condicionaisSelecionadas || []).filter((n) => /^\d{1,10}$/.test(n))))];
  const dm = {};
  for (let i = 0; i < nums.length; i += 40) {
    const lote = nums.slice(i, i + 40);
    const linhas = await todasAsPaginas("dmafi", { filtro: { afi_codigo: { in: lote } }, campos: ["afi_codigo", "afi_cliente", "afi_status", "afi_data", "afi_dtfechamento"] });
    linhas.forEach((l) => { dm[String(l.afi_codigo || "").trim()] = { cliente: String(l.afi_cliente || "").trim(), status: String(l.afi_status || "").trim(), data: String(l.afi_data || "").slice(0, 10), fechamento: String(l.afi_dtfechamento || "").slice(0, 10) }; });
  }
  return { nums, dm };
}

export async function previaFechamento(mes) {
  const [rpf, rpo] = await Promise.all([lerPrefixos("rpf", ["a_", "ax_"]), lerPrefixos("rpo", ["k_"])]);
  const acertos = montarAcertos(rpf, rpo, mes);
  const { nums, dm } = await lerDevMaster(acertos);
  return Object.assign({ mes, condicionais: nums.length, noDevMaster: Object.keys(dm).length }, previaDoMes(acertos, dm));
}

// REGULARIZAÇÃO (01/12/2026, autorizada pelo Marcus: "Sim, os 98"). Grava SÓ em ax_<id> (o que a empresa registra por cima do acerto) o carimbo recebimento.encDm, e SÓ nos atendimentos
// "regularizáveis" (todas as condicionais fechadas no DevMaster, da cliente do kit, no ciclo do acerto). confirmo = quantos o Marcus autorizou: se o número de hoje for outro, NADA é gravado.
// Não toca em valores, pagamentos, dívidas, comissão, vendas, notas nem estoque. Idempotente. Devolve "antes" (recebimento anterior de cada um) para desfazer.
export async function aplicarFechamento(mes, confirmo) {
  const rpo = await lerPrefixos("rpo", ["k_"]);
  const rpf0 = await lerPrefixos("rpf", ["a_", "ax_"]);
  const { dm } = await lerDevMaster(montarAcertos(rpf0, rpo, mes));   // DevMaster lido FORA da transação
  return emTransacao("rpf", async (cli) => {
    const rpf = await lerPrefixosCli(cli, "rpf", ["a_", "ax_"]);
    const acertos = montarAcertos(rpf, rpo, mes);
    const usadoEm = {}; acertos.forEach((a) => (a.r.condicionaisSelecionadas || []).forEach((n) => { (usadoEm[n] = usadoEm[n] || []).push(a.r.id); }));
    const alvo = acertos.filter((a) => classificarFechamento(a.r, a.kit, dm, usadoEm).estado === "regularizavel");
    const jaFeitos = acertos.filter((a) => a.r.recebimento && a.r.recebimento.encDm).length;
    if (Number(confirmo) !== alvo.length) return { aplicado: false, motivo: "Hoje são " + alvo.length + " regularizáveis, não " + Number(confirmo) + ". Nada foi gravado.", regularizaveis: alvo.length, jaFeitos };
    const chaves = {}, antes = {};
    alvo.forEach((a) => {
      const recAtual = a.r.recebimento || null;
      const novoRec = Object.assign({}, recAtual || {}, { encDm: carimboEncerramento(a.r, a.kit, dm) });
      chaves["ax_" + a.r.id] = Object.assign({}, a.ax || {}, { recebimento: novoRec });
      antes[a.r.id] = { axExistia: !!a.ax, recebimento: recAtual };
    });
    if (Object.keys(chaves).length) await gravarItens("rpf", chaves, "admin", "Sincronização DevMaster", cli);
    return { aplicado: true, gravados: Object.keys(chaves).length, jaFeitos, antes };
  });
}
