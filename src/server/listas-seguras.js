// GRAVAÇÃO DAS LISTAS FINANCEIRAS (23/12/2026, cartões da Pontual que sumiam). Regras em src/apps/montagem/lib/lista-segura.js; aqui fica a parte do servidor:
// roda DENTRO da transação, com a linha do módulo travada, e deixa a trilha de auditoria na mesma transação.
//   - gravação de tela (saida.tela) sem a impressão dos itens = tela antiga: só inclui. Se mandar lista inteira, alteração ou exclusão, a gravação TODA é recusada e a tela recebe o que está guardado.
//   - escrita interna do servidor (sem saida.tela) continua como era, a não ser que ela mesma mande a impressão.
// TRILHA: linhas em sorelly.estado_modulo_log com modulo = "<módulo>:auditoria" (o nome diferente deixa a leitura por diferença do módulo intacta). Só números, campos e motivos:
// nenhum nome, valor, chave Pix ou comprovante.
import { semNumeroRepetido } from "../apps/montagem/lib/estado-patch.js";
import { CITADAS, SEQ_DA_LISTA, aplicarLista, listaProtegida, trocaNoOp } from "../apps/montagem/lib/lista-segura.js";

const obj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const AUTOMATICA = /^(SYNC_MODULO|automático)/;
const curto = (v, n) => String(v === undefined || v === null ? "" : v).replace(/[^\p{L}\p{N} _.:/#-]/gu, "").slice(0, n);
// o que a tela conta sobre a gravação (vem do navegador: só para registro, nunca decide permissão)
export function metaDaTela(m) {
  const x = obj(m) ? m : {};
  const fech = {}; Object.keys(obj(x.fech) ? x.fech : {}).slice(0, 12).forEach((m) => { if (/^\d{4}-\d\d$/.test(m) && (x.fech[m] === "mao" || x.fech[m] === "soma")) fech[m] = x.fech[m]; });   // retorno da maquininha salvo pela pessoa agora: valor digitado ou a própria soma
  return { nova: !!x.v, fech, base: Number.isInteger(x.base) ? x.base : null, aba: curto(x.aba, 24), pagina: curto(x.pagina, 80), envio: curto(x.envio, 40), acoes: (Array.isArray(x.acoes) ? x.acoes : []).slice(-6).map((a) => curto(a, 60)) };
}
export const temListaProtegida = (modulo, chegou) => Object.keys(chegou || {}).some((k) => listaProtegida(modulo, k));

const somaMes = (l, mes) => Math.round((l || []).reduce((t, p) => t + (p && String(p.data || "").slice(0, 7) === mes ? Number(p.valor) || 0 : 0), 0) * 100) / 100;
// a gravação lê só as chaves que chegaram; a exclusão de fornecedor precisa ver também os pedidos e pagamentos guardados
export const chavesParaConferir = (modulo, chegou) => { if (modulo !== "pf" || !chegou) return []; const op = chegou.fornecedores, a = obj(op) && op.$a, l = a && a.s && (a.r || []).length ? ["pedidos", "pagamentos"] : []; if (chegou.mqPassadas || chegou.mqFech) l.push("mqPassadas", "mqFech"); return l.filter((k) => !(k in chegou)); };   // cartão e bruto do mês podem vir em gravações separadas
// fornecedor que outra pessoa usou num pedido depois que esta tela leu: a exclusão dele não vale (o pedido ficaria sem dono)
function segurarFornecedor(guardado, chegou) {
  const op = chegou.fornecedores, r = (op && op.$a && op.$a.s && op.$a.r) || []; if (!r.length) return { chegou, presos: [] };
  const peds = chegou.pedidos && chegou.pedidos.$a ? aplicarLista(guardado.pedidos, chegou.pedidos).lista : guardado.pedidos || [], usa = {}; peds.forEach((p) => { usa[p.fornId] = 1; });
  const presos = r.filter((id) => usa[id]); if (!presos.length) return { chegou, presos };
  const tira = (o, sai) => { const a = o.$a, fica = (a.r || []).map((id, i) => i).filter((i) => !sai(a.r[i])); return { $a: { ...a, r: fica.map((i) => a.r[i]), s: { ...a.s, x: fica.map((i) => a.s.x[i]) } } }; };
  const novo = { ...chegou, fornecedores: tira(op, (id) => presos.includes(id)) }, pg = chegou.pagamentos;
  if (pg && pg.$a && pg.$a.s && (pg.$a.r || []).length) { const dono = {}; (guardado.pagamentos || []).forEach((x) => { dono[x.id] = x.fornId; }); novo.pagamentos = tira(pg, (id) => presos.includes(dono[id])); }
  return { chegou: novo, presos };
}
// devolve {listas, resto, rel, recusada, renum, trocadas}. renum = {lista: {número que a tela usou: número que ficou}}; trocadas = chaves em que a referência foi corrigida. listas = valores finais das listas protegidas; resto = o que segue pelo caminho de sempre
export async function juntarListas(c, modulo, guardado, chegou0, modo, opc) {
  const tela = opc && opc.tela, listas = {}, resto = {}, rel = {}, renum = {}, trocadas = []; let antiga = false, tumbas = null, mapa = {};
  const { chegou, presos } = modulo === "pf" && modo === "patch" ? segurarFornecedor({ ...((opc && opc.vizinhos) || {}), ...guardado }, chegou0) : { chegou: chegou0, presos: [] };
  const citadas = CITADAS[modulo] || [], ordem = citadas.filter((k) => k in chegou).concat(Object.keys(chegou).filter((k) => !citadas.includes(k)));   // fornecedor, depois pedido, depois quem cita os dois
  for (const k of ordem) {
    let op = modo === "patch" ? chegou[k] : { $set: chegou[k] };
    if (modo === "patch" && Object.keys(mapa).length) { const op2 = trocaNoOp(k, op, mapa); if (JSON.stringify(op2) !== JSON.stringify(op)) { op = op2; chegou[k] = op2; trocadas.push(k); } }
    const segura = obj(op) && op.$a && op.$a.s;
    if (!listaProtegida(modulo, k) || (!tela && !segura)) { resto[k] = chegou[k]; continue; }
    if (segura && !tumbas && (op.$a.n || []).length) {   // item criado nesta tela, reenviado depois de outra pessoa excluir: não volta
      tumbas = {}; const r = await c.query("select dados->'excluidos' as x from sorelly.estado_modulo_log where modulo = $1 and em > now() - interval '3 days' and jsonb_exists(dados, 'excluidos')", [modulo + ":auditoria"]);
      (r.rows || []).forEach((l) => (Array.isArray(l.x) ? l.x : []).forEach((u) => { tumbas[u] = 1; }));
    }
    const seq = obj(guardado.seq) ? Number(guardado.seq[SEQ_DA_LISTA[k]]) || 0 : 0, a = aplicarLista(guardado[k], op, { tumbas: tumbas || {}, seq });
    listas[k] = a.lista; rel[k] = a.rel; if (a.antiga) antiga = true;
    if (k === "mqPassadas" && !a.antiga) { const s = semNumeroRepetido(a.lista); if (s !== a.lista) { listas[k] = s; rel[k].devolver = true; } }   // regra do Lucas (0.21.676): dois cartões nunca dividem o mesmo número
    if (k === "fornecedores") presos.forEach((id) => a.rel.recusados.push({ id, motivo: "o fornecedor já tem pedido lançado por outra pessoa; não foi excluído" }));
    if (a.mudouPedido || trocadas.includes(k) || (presos.length && (k === "fornecedores" || k === "pagamentos"))) rel[k].devolver = true;
    if (Object.keys(a.mapa).length) { renum[k] = a.mapa; if (citadas.includes(k)) mapa = { ...mapa, [k]: a.mapa }; }
  }
  return { listas, resto, rel, recusada: antiga, renum, trocadas };
}
// depois de juntar: contador acima do maior número e total bruto da maquininha igual à soma das passadas (duas inclusões juntas gravavam só a soma de uma)
export function acertarDerivados(modulo, guardado0, novo, tela, vizinhos) {
  if (modulo !== "pf") return;
  if (obj(novo.seq)) Object.keys(SEQ_DA_LISTA).forEach((k) => { if (!Array.isArray(novo[k])) return; const s = SEQ_DA_LISTA[k], mx = novo[k].reduce((m, x) => Math.max(m, Number(x && x.id) || 0), 0); if (!(novo.seq[s] > mx)) novo.seq = { ...novo.seq, [s]: mx + 1 }; });
  // BRUTO DO MÊS = SOMA DAS PASSADAS, em toda gravação de tela. Só o retorno digitado à mão agora ("mao") fica como veio, e o mês que já não seguia a soma continua como está.
  const guardado = { ...(vizinhos || {}), ...guardado0 }, passadas = novo.mqPassadas || guardado.mqPassadas, fechado = novo.mqFech || guardado.mqFech;
  if (!tela || !obj(fechado) || !Array.isArray(passadas)) return [];
  const acertou = [];
  Object.keys(fechado).forEach((mes) => { const g = (guardado.mqFech || {})[mes], n = fechado[mes], disse = (tela.fech || {})[mes]; if (!n || n.bruto == null || disse === "mao") return;
    if (disse !== "soma" && (!g || g.bruto == null || Math.abs(g.bruto - somaMes(guardado.mqPassadas, mes)) >= 0.005)) {   // outra pessoa ajustou o bruto à mão: a conta automática desta tela não passa por cima
      if (tela.nova && g && g.bruto != null && Math.abs(n.bruto - g.bruto) >= 0.005) { novo.mqFech = { ...(novo.mqFech || fechado), [mes]: { ...n, bruto: g.bruto } }; acertou.push(mes); } return; }
    const s = somaMes(passadas, mes); if (Math.abs(n.bruto - s) >= 0.005) { novo.mqFech = { ...(novo.mqFech || fechado), [mes]: { ...n, bruto: s } }; acertou.push(mes); } });
  return acertou;
}
// o que a pessoa fez e não entrou: a tela mostra até ela fechar (components/aviso-gravacao.js). O que o sistema refaz sozinho não aparece
export const recusasDaTela = (rel, tela) => tela && tela.acoes.length && tela.acoes.every((a) => AUTOMATICA.test(a)) ? [] : Object.keys(rel).flatMap((k) => rel[k].recusados.filter((x) => !x.auto).map((x) => ({ lista: k, id: x.id, motivo: x.motivo })));
export const AVISO_ANTIGA = "Esta página está desatualizada. A última alteração NÃO foi gravada, para não apagar o lançamento de outra pessoa. Atualize a página e refaça.";
// tela antiga que mandou a lista inteira da maquininha: diz quais cartões lançados à mão não entraram (regra do Lucas, 0.21.676)
export function cartoesDeFora(cartaoNaoSome, guardado, chegou) {
  if (!chegou.mqPassadas || !Array.isArray(guardado.mqPassadas)) return ""; const mao = cartaoNaoSome(guardado, { mqPassadas: guardado.mqPassadas }, chegou).fora.filter((x) => !x.origemPix); if (!mao.length) return "";
  return " Confira a Maquininha Banho: " + mao.slice(0, 5).map((x) => (x.rev || "Sem nome") + " R$ " + (Number(x.valor) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })).join(", ") + (mao.length > 5 ? " e mais " + (mao.length - 5) : "") + " não entrou por esta tela. Se faltar na lista, lance de novo.";
}
export function avisoDosRecusados(rel, tela) {
  if (tela && tela.acoes.length && tela.acoes.every((a) => AUTOMATICA.test(a))) return null;
  const n = Object.keys(rel).reduce((t, k) => t + rel[k].recusados.filter((x) => !x.auto).length, 0);
  return n ? (n === 1 ? "Uma alteração NÃO foi gravada" : n + " alterações NÃO foram gravadas") + ": outra pessoa mudou ou excluiu o mesmo lançamento antes. A tela foi atualizada. Confira e refaça." : null;
}
export async function registrarAuditoria(c, modulo, por, tela, rel, antes, gravada, resultado) {
  const afetados = {}, excluidos = [];
  Object.keys(rel).forEach((k) => { const r = rel[k], o = {}; ["novos", "mudados", "tirados", "repetidos", "renumerados", "recusados"].forEach((x) => { if (r[x].length) { o[x] = r[x].slice(0, 200); if (r[x].length > 200) o[x + "Total"] = r[x].length; } }); r.tirados.forEach((x) => { if (x.uid) excluidos.push(x.uid); }); if (Object.keys(o).length) afetados[k] = o; });
  if (!Object.keys(afetados).length && resultado === "gravada") return;
  const motivos = [...new Set(Object.keys(rel).flatMap((k) => rel[k].recusados.map((x) => x.motivo)))];
  const dados = { resultado, acao: tela ? (tela.acoes.length ? tela.acoes : ["não informada"]) : ["servidor"], origem: tela ? { pagina: tela.pagina, aba: tela.aba, envio: tela.envio, telaNova: tela.nova } : { servidor: true }, versaoRecebida: tela ? tela.base : null, versaoAntes: antes, versaoGravada: gravada, afetados };
  if (motivos.length) dados.motivos = motivos;
  if (excluidos.length && resultado !== "recusada") dados.excluidos = excluidos;
  // tela antiga que insiste sozinha: uma linha por minuto basta
  if (resultado === "recusada" && (!tela || !tela.nova)) { const j = await c.query("select 1 from sorelly.estado_modulo_log where modulo = $1 and tipo = 'recusada' and por = $2 and em > now() - interval '1 minute' limit 1", [modulo + ":auditoria", por]); if ((j.rows || []).length) return; }
  await c.query("insert into sorelly.estado_modulo_log (modulo, versao, tipo, dados, por) values ($1, $2, $3, $4::jsonb, $5)", [modulo + ":auditoria", gravada, resultado, JSON.stringify(dados), por]);
}
