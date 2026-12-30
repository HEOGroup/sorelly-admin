// PEDIDO DE CONTA DA REPRESENTANTE (23/11/2026, Marcus: "peça pix para o Direcionar"): no acerto ela informa forma e valor e pede a conta;
// o pedido entra na fila do Direcionar Pix (Financeiro) e a resposta volta para o app dela. O pedido mora no módulo "pag", uma chave por pedido:
//   lf_LFR_P<kitId> = lançamento do Controle de pagamentos (s.lancFin, origem "rep")      dp_<id> = item da fila do Direcionar (s.dp.pix, origem "rep")
// A conta de representante LÊ só os pedidos dos kits dela e GRAVA só neles. O que o Financeiro já definiu (conta, OK, divisão) nunca é trocado pela tela dela.
import { overlayDe } from "./decisoes-3110.js";
import { consulta } from "./db.js";
import { lerPrefixos } from "./estado-itens.js";
import { gravarModulo } from "./estado-modulo.js";
import { garantirNumeros } from "./numero-acerto.js";
import { nomeDaRep } from "./rep-filtro.js";
import { vivo } from "../apps/montagem/domain/app-rep.js";
import { aceitaTroca, comExtrasRep, comprovantePrincipal, extrasRepDaLinha, maisTroca, mesmoArq, trocarPrincipal } from "../apps/montagem/domain/comprovantes-rep.js";
import { comprovanteParaPedido, levarAnexosAoLancamento, marcarPedidosComArquivo, pagamentosDaOrigem, relancarLinhasDaOrigem } from "../apps/montagem/domain/anexo-rep-lancamento.js";
import { ondeJaEsta } from "../apps/montagem/domain/rep-integridade.js";
import { destinoMaqRep } from "../apps/montagem/domain/maquininha-rep.js";
import { instrucaoVencida } from "../apps/montagem/lib/conta-identidade.js";
import { diffLista } from "../apps/montagem/lib/lista-segura.js";   // 23/12/2026: exclusão só do item exato (número + impressão)
import { nomeRepPadrao, nomePropio } from "../apps/montagem/lib/nome-conta.js";

const obj = (v) => v && typeof v === "object" && !Array.isArray(v);
const KIT = /^[A-Za-z0-9_-]{1,64}$/;

// ids dos kits dela (kit do app com o código dela, ou kit da equipe numa listagem dela)
export async function kitsDaRep(codigos, rpo0) {
  const cods = [].concat(codigos).map(String);   // conta com mais de um cadastro: kit de qualquer um deles
  const rpo = rpo0 || await lerPrefixos("rpo", ["l_", "k_", "kx_"]);
  const minhas = {}; Object.keys(rpo).forEach((c) => { if (c.startsWith("l_") && vivo(rpo[c]) && cods.includes(String(rpo[c].repCod || ""))) minhas[c.slice(2)] = 1; });
  const ids = {};
  Object.keys(rpo).forEach((c) => {
    const v = rpo[c]; if (!vivo(v)) return;
    if (c.startsWith("k_") && (cods.includes(String(v.repCod || "")) || minhas[v.lid])) ids[c.slice(2)] = 1;
    if (c.startsWith("kx_") && v._full && minhas[v.lid]) ids[c.slice(3)] = 1;
  });
  return ids;
}
// nomes das revendedoras dos kits dela (26/11/2026): a rota dos links pagos (/api/representante/links) só entrega revendedora de um kit dela
export async function revendedorasDaRep(codigos) {
  const rpo = await lerPrefixos("rpo", ["l_", "k_", "kx_"]);
  const ids = await kitsDaRep(codigos, rpo), nomes = new Set();
  Object.keys(ids).forEach((id) => [rpo["k_" + id], rpo["kx_" + id]].forEach((v) => { if (vivo(v) && v.rev) nomes.add(String(v.rev)); }));
  return [...nomes];
}
// pids dos pagamentos do acerto já finalizado do kit (null = acerto ainda aberto)
async function pidsDoAcerto(kitId) {
  // 07/12/2026 (caso Thalita/Larissa): acerto REABERTO (cancelado) ou apagado não é acerto finalizado. Antes ele continuava "fechando" o kit e o pagamento novo lançado na correção era recusado.
  const r = await consulta("select valor from sorelly.estado_item where modulo = 'rpf' and valor->>'kitId' = $1 and valor->>'tipo' = 'acerto' and coalesce(valor->>'_apagado', '') <> 'true' and (valor->'cancelado' is null or jsonb_typeof(valor->'cancelado') = 'null')", [kitId]);
  if (!r.rows.length) return null;
  const pids = {}; r.rows.forEach((x) => ((x.valor && x.valor.pagamentos) || []).forEach((p) => { if (p && p.pid) pids[p.pid] = 1; }));
  return pids;
}
const AVISO_SEM_ACERTO = "Grave as vendas do acerto antes de pedir o pagamento. Nada foi enviado ao financeiro.";
const AVISO_SEM_TROCA = "O comprovante não foi trocado: o financeiro já confirmou este pagamento ou já trocou o arquivo.";
const CANC_EXCLUIDO = "Automático · pagamento excluído";
const AVISO_MESMO_ARQUIVO = "O mesmo comprovante está em dois pagamentos deste acerto. Se foi um pagamento só para os dois valores, está certo. Se não, troque o arquivo.";
const AVISO_ARQUIVO_OUTRO = "Este comprovante já está em outro acerto. Confira se é o arquivo certo. O financeiro vai conferir.";
const AVISO_SEM_NUMERO ="O número do acerto não saiu e o pagamento não foi enviado. Confira a internet e envie de novo.";
// 07/12/2026 (Marcus): acerto válido e gravado = rascunho da representante com as vendas (dados comerciais) ou acerto já finalizado (rpf). Sem isso, nenhum pedido de pagamento nasce.
export async function acertoGravado(kitId) {
  const r = await consulta("select 1 from sorelly.rascunho_rep where kit_id = $1 and (dados->'acertoForm'->>'vendaBruta') ~ '^[0-9]+([.][0-9]+)?$' and (dados->'acertoForm'->>'vendaBruta')::numeric > 0 limit 1", [kitId]);
  return r.rows.length > 0 || (await pidsDoAcerto(kitId)) !== null;
}
const kitDaChave = (k, v) => (k.startsWith("lf_LFR_P") ? k.slice(8) : k.startsWith("dp_") && obj(v) ? String(v.kitId || "") : "");
const ehDela = (k, v, kits) => obj(v) && v.origem === "rep" && !!kits[kitDaChave(k, v)];

// pedido trocado pela representante depois de direcionado: tira o que ele lançou sozinho (Pagamentos a fornecedores sem comprovante, PIX revendedoras, repasse de prestador)
async function desfazerLancamentos(ids, cod) {
  const de = (v) => ids.some((id) => String(v || "").indexOf(id + "#") === 0);
  const ler = async (m) => { const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = $1", [m]); return (r.rows[0] && r.rows[0].conteudo) || null; };
  // o item pode mudar entre a leitura e a gravação (ex.: chegou o comprovante): lê de novo e decide outra vez, até 3 vezes (23/12/2026)
  const por = "rep:" + cod + " (pedido trocado)", grava = async (m, p) => { const s = {}; await gravarModulo(m, p, "patch", por, undefined, s); if ((s.recusas || []).length) console.warn("[pedido trocado] " + m + ": item mudou no meio; lendo de novo"); return !(s.recusas || []).length; };
  for (let vez = 0; vez < 3; vez++) {
    const pf = await ler("pf"); if (!pf || !Array.isArray(pf.lancamentos)) break;
    const novo = pf.lancamentos.filter((l) => !(de(l.origemPix) && l.aguardaComp));
    const d = diffLista(pf.lancamentos, novo); if (!d || await grava("pf", { lancamentos: d })) break;
  }
  for (let vez = 0; vez < 3; vez++) {
    const ff = await ler("ff"); if (!ff || !Array.isArray(ff.pix)) break;
    const sai = {}; ff.pix.forEach((x) => { if (de(x.origemDirecionar)) sai[x.id] = 1; });
    const pix = ff.pix.filter((x) => !sai[x.id]), rps = (ff.repasses || []).filter((r) => !de(r.origemDirecionar) && !(r.origemPixLancId && sai[r.origemPixLancId]));
    const p = {}, d1 = diffLista(ff.pix, pix), d2 = diffLista(ff.repasses || [], rps); if (d1) p.pix = d1; if (d2) p.repasses = d2;
    if (!Object.keys(p).length || await grava("ff", p)) break;
  }
}

// O QUE SAI PARA A REPRESENTANTE (17/12/2026, Marcus: "não expor informações administrativas no aplicativo ou em sua API"): a instrução interna (numerário, sócio, chave guardada) e o registro de trocas
// de conta ficam no servidor; vai só o nome público de quem recebe (pub). A chave sai pela rota /representante/pix-conta. A gravação não depende disto: conta já definida é sempre a do banco.
export function semInterno(v) {
  if (!obj(v)) return v;
  const { contaHist, ...o } = v;   // eslint-disable-line no-unused-vars
  if (Array.isArray(v.linhas)) o.linhas = v.linhas.map((l) => (obj(l) && Array.isArray(l.partes) ? { ...l, partes: l.partes.map((p) => { if (!obj(p) || (!p.pix && !p.contaHist)) return p; const { pix, contaHist: ch, ...q } = p; const vence = instrucaoVencida(p); return pix && !vence ? { ...q, pub: { p: pix.publico || "", n: pix.favorecido || "" } } : q; }) } : l));   // eslint-disable-line no-unused-vars
  return o;
}

// leitura: só os pedidos dos kits dela
// 30/11/2026 (desempenho): o módulo pag tem ~13 MB e era lido inteiro a cada consulta da representante. Agora: primeiro só a versão (igual = nada a mandar);
// mudou = o banco já devolve só os pedidos dos kits dela (lf_LFR_P<kit> e dp_* com kitId dela, objeto com origem "rep"). A regra final continua em ehDela.
// A versão sai da mesma leitura do conteúdo.
export async function respostaPagRep(desde, repCod) {
  const cod = [].concat(repCod).map(String);
  if (desde !== undefined) {
    const v = await consulta("select versao from sorelly.estado_modulo where modulo = 'pag'");
    const vv = v.rows[0] ? Number(v.rows[0].versao) : 0;
    if (vv > 0 && vv === desde) return { modulo: "pag", versao: vv, igual: true };
  }
  const kits = await kitsDaRep(cod), ids = Object.keys(kits), conteudo = {};
  const r = await consulta(`select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e
      where jsonb_typeof(e.value) = 'object' and e.value->>'origem' = 'rep'
        and (e.key = any($1::text[]) or (left(e.key, 3) = 'dp_' and e.value->>'kitId' = any($2::text[])))) as conteudo, versao
    from sorelly.estado_modulo where modulo = 'pag'`, [ids.map((id) => "lf_LFR_P" + id), ids]);
  const l = r.rows[0], versao = l ? Number(l.versao) : 0;
  if (desde !== undefined && versao > 0 && versao === desde) return { modulo: "pag", versao, igual: true };
  Object.entries((l && l.conteudo) || {}).forEach(([k, v]) => { if (ehDela(k, v, kits)) conteudo[k] = semInterno(v); });
  return { modulo: "pag", versao, conteudo };
}

const definida = (linha) => !!linha.edAc || (linha.partes || []).some((q) => q && (q.descricao || q.ok));   // o Financeiro já mexeu nesta linha
const comComp = (linha) => (linha.partes || []).some((q) => q && q.comprovante);   // já tem comprovante: houve dinheiro, nunca some sozinho
// gravação: {versao, aceitas, devolver, avisos}
// opc.dpc e opc.sc (só teste e homologação): configuração das regras e saldos no lugar dos gravados nos módulos dpc e sc. A rota nunca passa.
// MAQUININHA DA REPRESENTANTE (Marcus, 08/12/2026): destino automático na chegada. Rótulo = a conta que ela escolheu na linha do lançamento (mesmo pid).
// Devolve {maq, divisoes:[{destinoId, valor, regra:12, conta, via:"maquininha"}]} ou {maqExcecao:motivo}. Nunca confirma.
let ctxMaqMemo = null;
async function ctxMaq() {
  if (ctxMaqMemo && Date.now() - ctxMaqMemo.em < 60000) return ctxMaqMemo.s;
  const r = await consulta("select (select conteudo->'meios' from sorelly.estado_modulo where modulo = 'lp') meios, (select conteudo->'vinculos' from sorelly.estado_modulo where modulo = 'lp') vinculos, (select conteudo->'destinos' from sorelly.estado_modulo where modulo = 'cp') destinos, (select conteudo->'auto' from sorelly.estado_modulo where modulo = 'dpc') auto");
  const x = r.rows[0] || {}, s = { lp: { meios: x.meios || [], vinculos: x.vinculos || [] }, cp: { destinos: x.destinos || [] }, dp: { auto: x.auto || {} } };
  ctxMaqMemo = { em: Date.now(), s }; return s;
}
async function maqDestino(v, chaves, at, nome) {
  try {
    let rot = "";
    Object.keys(chaves).concat(Object.keys(at)).some((k) => { const l = k.startsWith("lf_LFR_P") ? (chaves[k] || at[k]) : null; const q = l && Array.isArray(l.linhas) ? l.linhas.find((y) => y && y.pid === v.pid) : null; if (q) rot = String(q.maqRep || ((q.partes || [])[0] || {}).descricao || ""); return !!q; });
    const d = destinoMaqRep(await ctxMaq(), nome, rot);
    if (!d.ok) return { maqExcecao: d.motivo };
    return { maq: d.maq || rot, maqDescricao: d.descricao || "", divisoes: [{ destinoId: d.destinoId, valor: Number(v.valor) || 0, regra: 12, conta: d.conta || "", via: "maquininha" }] };
  } catch (e) { return { maqExcecao: "Não consegui ler o cadastro das maquininhas" }; }
}

// 12/12/2026 (Marcus, acerto 749): o envio dela lê, calcula e só depois grava. Se o Financeiro salva no meio, a cópia velha não pode passar por cima (a conta escolhida sumia).
// A conferência roda com a linha do módulo travada; mudou desde a leitura = refaz tudo com o que está valendo.
export function mudouDesdeALeitura(lido, agora, chaves) {
  return chaves.some((k) => Object.prototype.hasOwnProperty.call(lido, k) && JSON.stringify(lido[k] ?? null) !== JSON.stringify((agora || {})[k] ?? null));
}
export async function gravarPagRep(chaves, eu, opc) {
  for (let n = 1; ; n++) {
    try { return await gravarPagRepUmaVez(chaves, eu, opc); }
    catch (e) { if (!e || !e.copiaVelha || n >= 5) throw e; }
  }
}
async function gravarPagRepUmaVez(chaves, eu, opc) {
  const cod = String(eu.repCod || "").trim();   // principal (carimbo e nome)
  const nome = (await nomeDaRep(cod)) || String(eu.nome || "").trim().split(/ +/)[0] || cod;
  const kits = await kitsDaRep(eu.repCods && eu.repCods.length ? eu.repCods : cod);
  // 30/11/2026 (desempenho): só as chaves que chegaram (o módulo pag inteiro tem ~13 MB; aqui só se olha at[k] das chaves recebidas)
  // 02/12/2026: também lê a fila do Direcionar de cada pid recebido (dp_r<pid>) para recusar pagamento com código de outro acerto
  const pidsRec = []; Object.entries(chaves).forEach(([k, v]) => { if (k.startsWith("lf_LFR_P") && obj(v) && Array.isArray(v.linhas)) v.linhas.forEach((l) => { if (obj(l) && l.pid) pidsRec.push("dp_r" + String(l.pid)); }); });
  const r = await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($1::text[])) as conteudo, versao from sorelly.estado_modulo where modulo = 'pag'", [Object.keys(chaves).concat(pidsRec)]);
  const at = (r.rows[0] && r.rows[0].conteudo) || {};
  const lido = {}; Object.keys(chaves).concat(pidsRec).forEach((k) => { lido[k] = at[k] === undefined ? null : at[k]; });   // o banco como foi lido (antes da decisão local da 3110)
  { const ov3110 = overlayDe("pag"); Object.keys(ov3110).forEach((k) => { if (k in chaves || pidsRec.includes(k)) at[k] = ov3110[k]; }); }   // 3110 (simulação): a base é a decisão local, como em gravarModulo; fora da simulação o overlay é vazio
  const gravar = {}, devolver = {}, avisos = [], desfazer = [], acertoDe = {}, trocados = {};   // trocados: pid -> arquivo que entrou no lugar do antigo (16/12/2026)
  const gravadoMemo = {}, gravadoDe = async (kid) => { if (!(kid in gravadoMemo)) gravadoMemo[kid] = await acertoGravado(kid); return gravadoMemo[kid]; };
  const pidsFechados = async (kid) => { if (!(kid in acertoDe)) acertoDe[kid] = await pidsDoAcerto(kid); return acertoDe[kid]; };
  const nega = (k) => { devolver[k] = at[k] !== undefined && ehDela(k, at[k], kits) ? at[k] : null; };
  for (const [k, v] of Object.entries(chaves)) {
    const existe = at[k];
    if (!k.startsWith("lf_LFR_P") && !k.startsWith("dp_")) { nega(k); continue; }
    if (v === null) {   // apagar: só pedido dela que o Financeiro ainda não resolveu
      if (existe === undefined || existe === null) continue;
      if (!ehDela(k, existe, kits)) { nega(k); continue; }
      const temComp = k.startsWith("dp_") ? !!(existe.comprovante && existe.comprovante.nome) : (existe.linhas || []).some(comComp);   // 04/12/2026: {nome:""} = comprovante removido, não conta
      if (temComp) { nega(k); avisos.push("Esse pagamento já tem comprovante. Ele não pode mais ser apagado; fale com o Financeiro."); continue; }
      gravar[k] = null; if (k.startsWith("dp_") && existe.status !== "fila") desfazer.push(existe.id); continue;
    }
    if (!obj(v) || JSON.stringify(v).length > 6 * 1024 * 1024) { nega(k); continue; }
    const kitId = kitDaChave(k, v);
    if (!KIT.test(kitId) || !kits[kitId] || v.origem !== "rep") { nega(k); continue; }
    if (existe !== undefined && existe !== null && !ehDela(k, existe, kits)) { nega(k); continue; }
    if ((existe === undefined || existe === null) && !(await gravadoDe(kitId))) { nega(k); if (!avisos.includes(AVISO_SEM_ACERTO)) avisos.push(AVISO_SEM_ACERTO); continue; }   // 07/12/2026: trava do acerto gravado
    if (k.startsWith("dp_")) {
      if (existe && String(existe.kitId || "") !== kitId) { nega(k); avisos.push("Esse pagamento ficou com o código de outro acerto e não foi enviado. Exclua e lance de novo."); continue; }   // 02/12/2026: nunca troca o pedido de outro acerto
      if (existe && existe.status !== "fila") {   // o Financeiro já direcionou: vale o dele; da tela dela só entra o comprovante
        // 07/12/2026 (Marcus): comprovante que chega depois do direcionamento leva o pagamento para Conferência; comprovanteEm = hora da entrada lá (ordem da tabela). Conta, valor e número ficam.
        // 29/12/2026: só o nome não vale. O comprovante entra no pedido quando o arquivo veio junto, no pedido ou na linha do mesmo pagamento (enviada agora ou já gravada).
        const kLp = "lf_LFR_P" + kitId, daLinha = (lfx) => (obj(lfx) && Array.isArray(lfx.linhas) ? lfx.linhas.find((l) => obj(l) && String(l.pid || "") === String(existe.pid || "")) : null) || null;
        const cPed = existe.comprovante ? null : comprovanteParaPedido(v.comprovante, daLinha(chaves[kLp])) || comprovanteParaPedido(v.comprovante, daLinha(at[kLp]));
        const novo = !cPed ? existe : Object.assign({}, existe, { comprovante: cPed, comprovanteEm: Date.now() });
        if (novo !== existe) gravar[k] = novo; else devolver[k] = existe; continue;
      }
      if (!(Number(v.valor) > 0) || !v.pid) { nega(k); continue; }
      const fech = await pidsFechados(kitId); if (fech && !fech[v.pid]) { nega(k); continue; }   // acerto finalizado sem esse pagamento: pedido trocado não volta (Lucas, 26/11/2026)
      // 07/12/2026 (Marcus): cartão na maquininha já foi pago na máquina: não pede direcionamento nem instrução de Pix. Entra direto em Conferência; a conta (máquina e CNPJ) o Financeiro confere ali.
      const maq = v.forma === "maquininha" && !(Array.isArray(v.partes) && v.partes.some((z) => z && z.forma && z.forma !== "maquininha"));
      // 07/12/2026 (Marcus, Fabiana): Pix que chega JÁ PAGO (com o comprovante) não volta para a fila nem gera instrução: entra direto em Conferência; a conta o Financeiro escolhe ali.
      // Direcionamento, pagamento e comprovante são três situações separadas: arquivo errado ou trocado depois não devolve o pagamento à fila.
      const incNome = existe && existe.comprovanteIncorreto ? existe.comprovanteIncorreto.nome : "";
      const pixPago = !maq && v.forma === "pix" && !!(v.comprovante && v.comprovante.nome && v.comprovante.nome !== incNome) && !(Array.isArray(v.partes) && v.partes.some((z) => z && z.forma && z.forma !== "pix"));
      gravar[k] = Object.assign({}, v, { origem: "rep", repOrigem: nomeRepPadrao(nome), quem: "Representante " + nomeRepPadrao(nome), status: maq || pixPago ? "direcionado" : "fila", divisoes: [], kitId },
        pixPago ? { semDirecionamento: true, confirmadoPor: "Automático · Pix já pago (comprovante enviado)", confirmadoEm: Date.now() } : {},
        maq ? { semDirecionamento: true, confirmadoPor: "Automático · maquininha já paga", confirmadoEm: Date.now() } : {},
        // 08/12/2026 (Marcus): a máquina escolhida por ela e o destino cadastrado entram sozinhos (domain/maquininha-rep.js). Sem vínculo válido: maqExcecao com o motivo, sem inventar destino.
        maq ? await maqDestino(v, chaves, at, nome) : {},
        existe && existe.edPag ? { forma: existe.forma, modo: existe.modo, parcelas: existe.parcelas, edPag: existe.edPag } : {},   // 08/12/2026: correção de tipo e parcelas da direção fica
        existe && existe.contaHist ? { contaHist: existe.contaHist } : {},   // 17/12/2026: o registro de trocas não vai para a tela dela (semInterno) e não se perde no reenvio
        existe && existe.comprovanteIncorreto ? { comprovanteIncorreto: existe.comprovanteIncorreto, comprovante: v.comprovante && v.comprovante.nome === existe.comprovanteIncorreto.nome ? null : v.comprovante || null } : {});   // 07/12/2026: arquivo marcado como de outra revendedora não volta pelo reenvio
    } else {
      const antigas = (existe && existe.linhas) || [], porPid = {}; antigas.forEach((l) => { if (l && l.pid) porPid[l.pid] = l; });
      const fechL = await pidsFechados(kitId);
      const deOutro = (l) => { const q = at["dp_r" + l.pid]; return !porPid[l.pid] && obj(q) && String(q.kitId || "") !== kitId; };   // 02/12/2026: código de pagamento de outro acerto não entra
      if ((Array.isArray(v.linhas) ? v.linhas : []).some((l) => obj(l) && l.pid && deOutro(l))) avisos.push("Esse pagamento ficou com o código de outro acerto e não foi enviado. Exclua e lance de novo.");
      const linhas = (Array.isArray(v.linhas) ? v.linhas : []).filter((l) => obj(l) && l.pid && Number(l.valor) > 0 && !deOutro(l) && !(existe && existe.edAcerto && (existe.edAcerto.retirados || {})[String(l.pid)]) && (!fechL || fechL[l.pid] || porPid[l.pid])).map((l) => {
        const a = porPid[l.pid];
        // 10/12/2026 (Marcus, casos Vanessa e Jessica): os OUTROS comprovantes que ela juntou ao pagamento (extras rep:true). Entram só na primeira parte não confirmada;
        // os extras do Financeiro e da direção ficam sempre (domain/comprovantes-rep.js). Pagamento sem arquivo principal não leva extras.
        const exRep = extrasRepDaLinha(l);
        if (a && definida(a)) {   // conta já definida pelo Financeiro: vale a do servidor; da tela dela só entra o comprovante que faltava
          const c = ((l.partes || [])[0] || {}).comprovante;
          // 07/12/2026 (Marcus): a representante manda UM comprovante por pagamento. Pagamento dividido pelo Financeiro em mais de uma conta: o comprovante vale para as partes DESTE pagamento
          // que ainda não têm arquivo (as outras linhas do acerto não mudam). Nada é confirmado: a parte segue ok:false até o Financeiro conferir.
          // 16/12/2026 (Leonardo): ela também TROCA o arquivo errado, até o Financeiro confirmar. Só entra no lugar do arquivo que a tela dela diz substituir (trocaDe): tela velha nunca volta o antigo. O histórico fica na parte (compTrocas).
          const tr = trocarPrincipal(a, c, { servidor: true, dp: at["dp_r" + l.pid], ts: Date.now(), por: nome }), b = tr.l;
          if (tr.de) trocados[l.pid] = c;
          else if (c && Array.isArray(c.trocaDe) && comprovantePrincipal(b) && !mesmoArq(comprovantePrincipal(b), c) && !avisos.includes(AVISO_SEM_TROCA)) avisos.push(AVISO_SEM_TROCA);
          return comComp(b) || !exRep.length ? comExtrasRep(b, exRep) : b;
        }
        const cT = ((l.partes || [])[0] || {}).comprovante || null, c0 = cT ? { ...cT } : null; if (c0) delete c0.trocaDe;   // trocaDe é só recado da tela: não fica guardado
        const ant = a ? comprovantePrincipal(a) : null, hist = (((a && a.partes) || [])[0] || {}).compTrocas, trocou = aceitaTroca(ant, cT); if (trocou) trocados[l.pid] = c0;
        const trocas = trocou ? maisTroca(hist, ant, c0, { por: nome }) : hist;
        // 08/12/2026 (Marcus): tipo e parcelas corrigidos pela direção (edPag) não voltam ao que ela lançou; a máquina escolhida por ela (maqRep) segue junto
        return { tipo: "pagamento", forma: a && a.edPag ? a.forma : String(l.forma || "pix"), valor: Number(l.valor), isento: false, pid: String(l.pid), parcelas: a && a.edPag ? a.parcelas : Math.max(1, Math.floor(Number(l.parcelas) || 1)), data: String(l.data || ""), pedidoTs: l.pedidoTs || Date.now(), enviada: false,
          maqRep: String(l.maqRep || (a && a.maqRep) || "").slice(0, 120), ...(a && a.edPag ? { edPag: a.edPag } : {}),
          partes: [Object.assign({ descricao: "", valor: Number(l.valor), comprovante: c0, ok: false }, trocas ? { compTrocas: trocas } : {}, c0 && exRep.length ? { extras: comExtrasRep({ partes: [{ ok: false }] }, exRep).partes[0].extras } : {})] };
      });
      antigas.forEach((a) => { if (a && a.pid && (a.edAc || (definida(a) && (a.partes || []).some((q) => q && q.ok)) || comComp(a)) && !linhas.some((l) => l.pid === a.pid)) linhas.push(a); });   // pagamento confirmado pelo Financeiro ou com comprovante não some
      if (!linhas.length) { if (existe) gravar[k] = null; else devolver[k] = null; continue; }
      gravar[k] = { id: "LFR_P" + kitId, origem: "rep", pedidoRep: kitId, repAcertoId: (existe && existe.repAcertoId) || v.repAcertoId || null, nome: nomePropio(String(v.nome || (existe && existe.nome) || "")).slice(0, 200), por: nome,
        enviadoTs: (existe && existe.enviadoTs) || v.enviadoTs || Date.now(), ...(existe && existe.edAcerto ? { edAcerto: existe.edAcerto } : {}), etapaComprovantes: true, finalizado: true, conferido: !!(existe && existe.conferido) && linhas.every((l) => (l.partes || []).every((q) => q.ok)), linhas };
    }
  }
  // 29/12/2026 (pedido que espera um documento já enviado): a linha final do pagamento tem o arquivo e o pedido ativo dela ficou sem o nome. O pedido ganha o nome na MESMA gravação
  // (domain/anexo-rep-lancamento.js › marcarPedidosComArquivo). Só pedido dela, do mesmo acerto; pedido cancelado, com nome ou com o arquivo marcado como incorreto não muda.
  Object.keys(gravar).forEach((kL) => {
    const lfF = gravar[kL]; if (!kL.startsWith("lf_LFR_P") || !obj(lfF) || !Array.isArray(lfF.linhas)) return;
    const idK = kL.slice(8), dpsK = {};
    lfF.linhas.forEach((l) => { const kD = l && l.pid ? "dp_r" + String(l.pid) : "", d = kD ? (kD in gravar ? gravar[kD] : at[kD]) : null; if (obj(d) && ehDela(kD, d, kits) && String(d.kitId || "") === idK) dpsK[l.pid] = d; });
    const mp = marcarPedidosComArquivo(lfF, dpsK, { ts: Date.now() });
    Object.keys(mp.dps).forEach((pid) => { gravar["dp_r" + pid] = mp.dps[pid]; delete devolver["dp_r" + pid]; });
  });
  // 16/12/2026: arquivo trocado: o pedido do Direcionar passa a ter o nome do novo. Conta, valor, divisão, situação e hora de entrada na Conferência ficam.
  Object.keys(trocados).forEach((pid) => {
    const k = "dp_r" + pid, d = gravar[k] || at[k], c = trocados[pid];
    if (!obj(d) || !ehDela(k, d, kits) || d.status === "fila" || !d.comprovante || !d.comprovante.nome || d.comprovante.nome === c.nome) return;
    gravar[k] = Object.assign({}, d, { comprovante: Object.assign({}, d.comprovante, { nome: c.nome }, d.comprovante.url ? { url: c.url || null } : {}) }); delete devolver[k];
  });
  // 07/12/2026 (Marcus, caso Viviane): pagamento excluído pela representante cancela o pedido do Direcionar que ficou sem linha no acerto (antes ficava ativo, até direcionado).
  // O pedido fica no histórico (status "cancelado", como o Cancelar do Direcionar). Com comprovante ou já confirmado, nunca é cancelado aqui.
  const kitsLf = Object.keys(chaves).filter((k) => k.startsWith("lf_LFR_P")).map((k) => k.slice(8)).filter((id) => KIT.test(id) && kits[id]);
  if (kitsLf.length) {
    const q = await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where left(e.key, 3) = 'dp_' and jsonb_typeof(e.value) = 'object' and e.value->>'kitId' = any($1::text[])) as c from sorelly.estado_modulo where modulo = 'pag'", [kitsLf]);
    const dps = (q.rows[0] && q.rows[0].c) || {};
    { const ov = overlayDe("pag"); Object.keys(ov).forEach((k) => { if (!k.startsWith("dp_")) return; if (obj(ov[k]) && kitsLf.includes(String(ov[k].kitId || ""))) dps[k] = ov[k]; else if (k in dps) delete dps[k]; }); }   // 3110: vale a decisão local
    // 20/12/2026 (rodada do Direcionar, P5 e P7): a mesma regra do rep_remover da tela (domain/direcionar-pix.js). Pagamento excluído pela representante NUNCA apaga o pedido:
    //   sem comprovante = cancelado com histórico; com comprovante = continua ativo e fica marcado (pagamentoExcluido), para o Financeiro conferir.
    // Vale também quando a tela dela manda o pedido junto (antes a chave enviada ficava fora desta conferência e o pedido seguia ativo sem linha no acerto).
    // P7: o MESMO código de pagamento voltou ao acerto (ela lançou de novo, rascunho aberto em outro aparelho): o pedido cancelado AQUI por "pagamento excluído" é reaberto.
    // É o mesmo pedido, com histórico; nunca um segundo. Pedido cancelado pelo Financeiro continua cancelado.
    for (const [k, d0] of Object.entries(dps)) {
      if (k in gravar && gravar[k] === null) continue;   // apagado neste envio (pedido que o Financeiro ainda não tinha resolvido)
      const d = k in gravar ? gravar[k] : d0;
      if (!obj(d) || d.origem !== "rep" || !d.pid || d.id !== "r" + d.pid) continue;   // só pedido feito pela tela dela (id "r"+pid); os antigos (Silmara, Leticia Cruz) esperam a decisão da direção
      const kL = "lf_LFR_P" + d.kitId, lf = kL in gravar ? gravar[kL] : at[kL];   // linhas finais do acerto: as gravadas agora ou as que já estavam
      if (k in chaves && !(kL in gravar && obj(gravar[kL]))) continue;   // pedido que veio neste envio só é julgado quando o lançamento dele também veio e foi aceito (pedido novo que chega antes das linhas não é cancelado)
      const linha = lf ? (lf.linhas || []).find((l) => l && l.pid === d.pid) : null;
      const veioAgora =obj(chaves[kL]) && Array.isArray(chaves[kL].linhas) && chaves[kL].linhas.some((l) => obj(l) && l.pid === d.pid);   // ela tem este pagamento na tela agora
      const ts = Date.now();
      if (d.status === "cancelado") {
        if (!linha || !veioAgora || d.canceladoPor !== CANC_EXCLUIDO) continue;
        const comp0 = comprovantePrincipal(linha), comp = comp0 && comp0.nome && (comp0.url || comp0.dados) ? comp0 : null, maqV = d.forma === "maquininha", pixV = (d.forma || "pix") === "pix" && !!comp;
        const volta = Object.assign({}, d, { status: maqV || pixV ? "direcionado" : "fila", valor: Number(linha.valor) || d.valor, divisoes: [], comprovante: comp ? { nome: comp.nome } : null, reabertoEm: ts, reabertoPor: "Automático · pagamento lançado de novo",
          historico: (d.historico || []).concat([{ ts, por: "Automático", acao: "reabriu", motivo: "O pagamento voltou ao acerto com o mesmo código (representante " + nome + ")", canceladoEm: d.canceladoEm || null }]) },
          maqV ? { semDirecionamento: true, confirmadoPor: "Automático · maquininha já paga", confirmadoEm: ts } : pixV ? { semDirecionamento: true, confirmadoPor: "Automático · Pix já pago (comprovante enviado)", confirmadoEm: ts, comprovanteEm: ts } : {});
        // a gravação junta os campos e nunca apaga um campo que falta: o que deixa de valer vai como nulo (o que valia fica no histórico)
        Object.assign(volta, { canceladoEm: null, canceladoPor: null, motivoCancelamento: null }, maqV || pixV ? {} : { semDirecionamento: false, confirmadoPor: null, confirmadoEm: null });
        gravar[k] = volta; continue;
      }
      if (d.status !== "fila" && d.status !== "direcionado") continue;
      if (linha) {   // o pagamento está no acerto: a marca de excluído (se havia) sai, com histórico
        if (d.pagamentoExcluido && veioAgora) { const semMarca = Object.assign({}, d, { historico: (d.historico || []).concat([{ ts, por: nome, acao: "pagamento voltou ao acerto", excluidoEm: d.pagamentoExcluido.ts || null }]) }); semMarca.pagamentoExcluido = null; gravar[k] = semMarca; }   // nulo: a gravação não apaga campo que falta
        continue;
      }
      if (d.comprovante && d.comprovante.nome) {   // houve dinheiro: continua ativo, marcado uma vez só
        if (!d.pagamentoExcluido) gravar[k] = Object.assign({}, d, { pagamentoExcluido: { ts, por: nome }, historico: (d.historico || []).concat([{ ts, por: nome, acao: "pagamento excluído do acerto", motivo: "O pedido tem comprovante: continua ativo para o Financeiro conferir" }]) });
        continue;
      }
      const mot = "Pagamento excluído do acerto pela representante " + nome;
      gravar[k] = Object.assign({}, d, { status: "cancelado", canceladoEm: ts, canceladoPor: CANC_EXCLUIDO, motivoCancelamento: mot, divisoes: [],
        historico: (d.historico || []).concat([{ ts, por: "Automático", acao: "cancelou", motivo: mot, contaAntes: (d.divisoes || []).map((x) => x.conta).join(", ") }]) });
      if (d.status !== "fila") desfazer.push(d.id);
    }
  }
  // 08/12/2026 (Marcus): maquininha sem conta escolhida e com UMA máquina dela cadastrada: a conta da máquina vai para a linha do lançamento (só parte sem conta e sem confirmar)
  const maqDesc = {}; Object.keys(gravar).forEach((k) => { const d = gravar[k]; if (k.startsWith("dp_") && obj(d) && d.maqDescricao && d.pid) maqDesc[d.pid] = d.maqDescricao; });
  if (Object.keys(maqDesc).length) Object.keys(gravar).forEach((k) => { const l = gravar[k]; if (!k.startsWith("lf_LFR_P") || !obj(l) || !Array.isArray(l.linhas)) return;
    gravar[k] = Object.assign({}, l, { linhas: l.linhas.map((q) => (q && maqDesc[q.pid] && Array.isArray(q.partes) && q.partes.some((p) => p && !p.ok && !p.descricao) ? Object.assign({}, q, { partes: q.partes.map((p) => (p && !p.ok && !p.descricao ? Object.assign({}, p, { descricao: maqDesc[q.pid] }) : p)) }) : q)) }); });
  // 07/12/2026 (Marcus): NÚMERO DO ACERTO. Todo pedido e lançamento que nasce ou muda leva o número do acerto do kit (o mesmo do começo ao fim; nunca troca).
  const kitsNum = [...new Set(Object.keys(gravar).filter((k) => obj(gravar[k]) && gravar[k].status !== "cancelado").map((k) => kitDaChave(k, gravar[k])).filter(Boolean))];
  if (kitsNum.length) {
    try {
      const nums = await garantirNumeros(kitsNum.map((id) => ({ chave: id, tipo: "rep" })), "rep:" + cod);
      Object.keys(gravar).forEach((k) => { const v = gravar[k]; if (!obj(v)) return; const n = nums[kitDaChave(k, v)]; if (n && v.numeroAcerto !== n) gravar[k] = Object.assign({}, v, { numeroAcerto: n }); });
    } catch (e) { console.warn("[número do acerto] não saiu para " + kitsNum.join(", ") + ": " + ((e && e.message) || e)); }
  }
  // 07/12/2026 (Marcus, P0 integridade dos acertos): pedido NOVO sem número de acerto não entra no Direcionar. O que já existia segue como está (comprovante, exclusão, conta já definida).
  Object.keys(gravar).forEach((k) => { const v = gravar[k]; if (obj(v) && v.status !== "cancelado" && !(Number(v.numeroAcerto) > 0) && (at[k] === undefined || at[k] === null)) { delete gravar[k]; devolver[k] = null; if (!avisos.includes(AVISO_SEM_NUMERO)) avisos.push(AVISO_SEM_NUMERO); } });
  let versao = r.rows[0] ? Number(r.rows[0].versao) : 0;
  if (Object.keys(gravar).length) versao = await gravarModulo("pag", gravar, "chaves", "rep:" + cod, undefined, undefined, async (sql) => {
    const mexe = Object.keys(gravar);
    const q = await sql("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($1::text[])) as conteudo from sorelly.estado_modulo where modulo = 'pag'", [mexe]);
    if (mudouDesdeALeitura(lido, q.rows[0] && q.rows[0].conteudo, mexe)) throw Object.assign(new Error("O acerto mudou enquanto era enviado. Envie de novo."), { copiaVelha: true, statusCode: 409 });
  });
  Object.keys(gravar).forEach((k) => { if (JSON.stringify(semInterno(gravar[k])) !== JSON.stringify(chaves[k])) devolver[k] = gravar[k]; });
  if (desfazer.length) await desfazerLancamentos(desfazer, cod);
  // 06/12/2026 (direção): direcionamento automático NA HORA, no servidor (regras de Financeiro › Pagamentos › Regras automáticas). Roda só para os acertos deste envio; o que a regra decidir volta
  // na mesma resposta (a tela dela passa a mostrar a conta e a chave Pix). Qualquer falha aqui NUNCA derruba o envio dela: o pedido só continua na fila do Direcionar.
  const kitsFila = [...new Set(Object.keys(gravar).filter((k) => gravar[k]).map((k) => (k.startsWith("dp_") ? (gravar[k].status === "fila" ? String(gravar[k].kitId || "") : "") : String(gravar[k].pedidoRep || ""))).filter(Boolean))];
  if (kitsFila.length) {
    try {
      const { direcionarAoPedir } = await import("./robo-noturno.js");
      const rd = await direcionarAoPedir(kitsFila, opc && opc.dpc ? { dpc: opc.dpc, sc: opc.sc } : undefined);
      Object.entries((rd && rd.chaves) || {}).forEach(([k, v]) => { if (ehDela(k, v, kits)) devolver[k] = v; });
      if (rd && rd.versao) versao = rd.versao;
      if (opc && opc.dpc) opc.rodada = rd;   // homologação: devolve o resumo da rodada (motivos de quem ficou na fila)
    } catch (e) { console.warn("[direcionamento automático] não rodou para " + kitsFila.join(", ") + ": " + ((e && e.message) || e)); }
  }
  // 20/12/2026 (rodada do Direcionar, defeito D): o arquivo que chegou AGORA já está em outro pagamento? Só avisa (nunca recusa): o rateio de um pagamento em duas obrigações do mesmo acerto é legítimo.
  // Quem decide é o Financeiro, com a lista de domain/rep-integridade.js (repeticoesDeComprovante). Falha aqui nunca derruba o envio dela.
  let sinais = [];
  try { sinais = await sinaisDeArquivoRepetido(gravar, at); sinais.forEach((x) => { const t = x.mesmoAcerto ? AVISO_MESMO_ARQUIVO : AVISO_ARQUIVO_OUTRO; if (!avisos.includes(t)) avisos.push(t); }); }
  catch (e) { console.warn("[arquivo repetido] conferência não rodou: " + ((e && e.message) || e)); }
  if (sinais.length) console.warn("[arquivo repetido] rep:" + cod + " enviou comprovante que já está em outro pagamento: " + sinais.map((x) => x.lf + " " + x.pid + " = " + x.onde.map((y) => y.lf + " " + y.pid).join(", ")).join("; "));
  // 20/12/2026 (rodada do Direcionar, defeito A): ANEXO QUE FICOU NA ORIGEM. O comprovante que ela anexou está no acerto gravado e não chegou ao lançamento (envio perdido): entra agora.
  // Aqui vale só o ACERTO GRAVADO (o rascunho pode estar atrás da tela: um arquivo que ela acabou de tirar não volta). Falha nunca derruba o envio dela.
  const kitsOrig = [...new Set(Object.keys(chaves).map((k) => kitDaChave(k, obj(chaves[k]) ? chaves[k] : at[k])).filter((id) => KIT.test(id) && kits[id]))];
  if (kitsOrig.length) {
    try {
      const ao = await levarAnexosDaOrigem(kitsOrig, { cod, nome });
      Object.entries(ao.chaves).forEach(([k, v]) => { if (ehDela(k, v, kits)) devolver[k] = v; });
      if (ao.versao) versao = ao.versao;
    } catch (e) { console.warn("[anexo da origem] não conferiu " + kitsOrig.join(", ") + ": " + ((e && e.message) || e)); }
  }
  Object.keys(devolver).forEach((k) => { devolver[k] = semInterno(devolver[k]); });
  return Object.assign({ versao, aceitas: Object.keys(gravar), devolver, avisos }, sinais.length ? { sinais: sinais.map((x) => ({ pid: x.pid, mesmoAcerto: x.mesmoAcerto })) } : {});
}

// arquivos que entraram neste envio (não estavam no mesmo pagamento) e já estão em outro pagamento. Devolve [{lf, pid, mesmoAcerto, onde}].
const arqId = (c) => { const m = /\/api\/arquivo\/(ar_[a-f0-9]{32})\./.exec(String((c && c.url) || "")); return m ? m[1] : ""; };
const arquivosDaLinha = (l) => { const o = []; ((l && l.partes) || []).forEach((q) => { [q && q.comprovante].concat((q && q.extras) || []).forEach((c) => { if (arqId(c) && !o.some((y) => y.url === c.url)) o.push(c); }); }); return o; };
async function sinaisDeArquivoRepetido(gravar, at) {
  const novos = [];
  Object.keys(gravar).forEach((k) => { const v = gravar[k]; if (!k.startsWith("lf_LFR_P") || !obj(v)) return;
    (v.linhas || []).forEach((l) => { if (!obj(l) || !l.pid) return; const a = ((at[k] && at[k].linhas) || []).find((x) => x && x.pid === l.pid), tinha = arquivosDaLinha(a).map((c) => c.url);
      arquivosDaLinha(l).forEach((c) => { if (!tinha.includes(c.url)) novos.push({ lf: k, pid: l.pid, comp: c }); }); }); });
  if (!novos.length) return [];
  const r = await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where left(e.key, 3) = 'lf_' and e.value::text like any($1::text[])) as achados from sorelly.estado_modulo where modulo = 'pag'", [[...new Set(novos.map((x) => "%" + arqId(x.comp) + "%"))]]);
  const pag = Object.assign({}, (r.rows[0] && r.rows[0].achados) || {});
  Object.keys(gravar).forEach((k) => { if (k.startsWith("lf_")) { if (obj(gravar[k])) pag[k] = gravar[k]; else delete pag[k]; } });   // o que vale agora é o que este envio gravou
  const out = [];
  novos.forEach((x) => { const onde = ondeJaEsta(pag, { lf: x.lf, pid: x.pid }, x.comp); if (onde.length && !out.some((y) => y.lf === x.lf && y.pid === x.pid)) out.push({ lf: x.lf, pid: x.pid, mesmoAcerto: onde.every((y) => y.mesmoAcerto), onde }); });
  return out;
}

// ANEXO QUE FICOU NA ORIGEM (20/12/2026, rodada do Direcionar, defeito A). Casos reais: o pedido nasceu, o comprovante entrou minutos depois no acerto e o lançamento nunca recebeu;
// o acerto foi gravado com o comprovante e o Financeiro seguiu esperando o arquivo. A regra é de domain/anexo-rep-lancamento.js (peça pura): completa a parte sem arquivo
// e, a partir do acerto gravado, troca o arquivo enquanto o pagamento ainda pode trocar. Nunca cria pedido, nunca muda valor, conta, divisão ou confirmação; pedido cancelado não é tocado.
//   kitIds = kits a conferir | quem = {cod, nome} da representante (carimbo) | opc.rascunho = {kitId: dados do rascunho que ACABOU de ser gravado} (só a rota do rascunho passa)
// Origem: o acerto gravado (rpf, não cancelado); sem ele, o rascunho entregue em opc.rascunho. Devolve {versao, chaves:{chave: valor gravado}, feitos, pulados}.
export async function levarAnexosDaOrigem(kitIds, quem, opc) {
  const kits = [...new Set([].concat(kitIds || []).map(String).filter((id) => KIT.test(id)))];
  if (!kits.length) return { versao: 0, chaves: {}, feitos: [], pulados: [] };
  for (let n = 1; ; n++) {
    try { return await levarAnexosUmaVez(kits, quem || {}, opc || {}); }
    catch (e) { if (!e || !e.copiaVelha || n >= 3) throw e; }
  }
}
async function levarAnexosUmaVez(kits, quem, opc) {
  const origem = {};
  const ra = await consulta("select jsonb_build_object('kitId', valor->'kitId', 'pagamentos', valor->'pagamentos') as valor from sorelly.estado_item where modulo = 'rpf' and valor->>'kitId' = any($1::text[]) and valor->>'tipo' = 'acerto' and coalesce(valor->>'_apagado', '') <> 'true' and (valor->'cancelado' is null or jsonb_typeof(valor->'cancelado') = 'null')", [kits]);
  const repetido = {};   // kit com mais de um acerto valendo: não dá para saber qual é a origem; fica de fora (a trava dos acertos repetidos cuida dele)
  ra.rows.forEach((x) => { const v = x.valor; if (!obj(v) || !kits.includes(String(v.kitId || ""))) return; if (origem[v.kitId]) repetido[v.kitId] = 1; origem[v.kitId] = pagamentosDaOrigem(v, null); });
  Object.keys(repetido).forEach((id) => { origem[id] = { de: "", lista: [] }; });
  kits.forEach((id) => { if (!origem[id] && opc.rascunho && obj(opc.rascunho[id])) origem[id] = pagamentosDaOrigem(null, opc.rascunho[id]); });
  const comAnexo = kits.filter((id) => origem[id] && origem[id].lista.some((p) => obj(p.anexo) && p.anexo.nome && (p.anexo.dados || p.anexo.url)));
  if (!comAnexo.length) return { versao: 0, chaves: {}, feitos: [], pulados: [] };
  const pedir = []; comAnexo.forEach((id) => { pedir.push("lf_LFR_P" + id); origem[id].lista.forEach((p) => pedir.push("dp_r" + String(p.pid))); });
  const r = await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($1::text[])) as conteudo, versao from sorelly.estado_modulo where modulo = 'pag'", [pedir]);
  const at = (r.rows[0] && r.rows[0].conteudo) || {};
  const lido = {}; pedir.forEach((k) => { lido[k] = at[k] === undefined ? null : at[k]; });
  // 29/12/2026: os pedidos das linhas que já estão no lançamento (para achar a linha morta de um pagamento excluído e lançado de novo)
  const pedirL = []; comAnexo.forEach((id) => { const l0 = at["lf_LFR_P" + id]; ((obj(l0) && l0.linhas) || []).forEach((l) => { const kk = l && l.pid ? "dp_r" + String(l.pid) : ""; if (kk && !pedir.includes(kk) && !pedirL.includes(kk)) pedirL.push(kk); }); });
  if (pedirL.length) {
    const r2 = await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($1::text[])) as conteudo from sorelly.estado_modulo where modulo = 'pag'", [pedirL]);
    const a2 = (r2.rows[0] && r2.rows[0].conteudo) || {}; pedirL.forEach((k) => { if (a2[k] !== undefined) at[k] = a2[k]; pedir.push(k); });
  }
  { const ov = overlayDe("pag"); Object.keys(ov).forEach((k) => { if (pedir.includes(k)) at[k] = ov[k]; }); }   // 3110 (simulação): a base é a decisão local
  const gravar = {}, feitos = [], pulados = [], ts = Date.now();
  comAnexo.forEach((id) => {
    const kL = "lf_LFR_P" + id, lf = at[kL]; if (!obj(lf) || lf.origem !== "rep") return;
    const dps = {}; origem[id].lista.forEach((p) => { const d = at["dp_r" + p.pid]; if (obj(d) && d.origem === "rep" && String(d.kitId || "") === id) dps[p.pid] = d; });
    // 29/12/2026: pagamento excluído e lançado de novo depois do lançamento finalizado: a linha do código novo entra e a linha morta (pedido cancelado, sem dinheiro) sai
    const dpsL = Object.assign({}, dps); (lf.linhas || []).forEach((l) => { const d = l && l.pid ? at["dp_r" + l.pid] : null; if (obj(d) && d.origem === "rep" && String(d.kitId || "") === id) dpsL[l.pid] = d; });
    const rl = relancarLinhasDaOrigem(lf, origem[id].lista, { de: origem[id].de, dps: dpsL, ts });
    const x = levarAnexosAoLancamento(rl.lf, origem[id].lista, { de: origem[id].de, dps, ts, por: quem.nome || "" });
    x.pulados.forEach((p) => pulados.push(Object.assign({ kitId: id }, p)));
    rl.feitos.forEach((f) => feitos.push(Object.assign({ kitId: id }, f)));
    if (!x.feitos.length && rl.feitos.length) gravar[kL] = rl.lf;
    if (!x.feitos.length) return;
    x.feitos.forEach((f) => feitos.push(Object.assign({ kitId: id }, f)));
    gravar[kL] = x.lf; Object.keys(x.dps).forEach((pid) => { gravar["dp_r" + pid] = x.dps[pid]; });
  });
  if (!Object.keys(gravar).length) return { versao: 0, chaves: {}, feitos, pulados };
  const versao = await gravarModulo("pag", gravar, "chaves", "rep:" + (quem.cod || "") + " (anexo da origem)", undefined, undefined, async (sql) => {
    const mexe = Object.keys(gravar);
    const q = await sql("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($1::text[])) as conteudo from sorelly.estado_modulo where modulo = 'pag'", [mexe]);
    if (mudouDesdeALeitura(lido, q.rows[0] && q.rows[0].conteudo, mexe)) throw Object.assign(new Error("O pagamento mudou enquanto o anexo era levado. Tente de novo."), { copiaVelha: true, statusCode: 409 });
  });
  console.warn("[anexo da origem] rep:" + (quem.cod || "") + " · " + feitos.map((f) => f.kitId + " " + f.pid + " (" + f.tipo + ")").join("; "));
  return { versao, chaves: gravar, feitos, pulados };
}
