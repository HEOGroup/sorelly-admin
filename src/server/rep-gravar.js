// GRAVAÇÃO DA CONTA DE REPRESENTANTE (23/11/2026, Marcus: a representante usa o app DENTRO do Admin, no celular, e tudo fica ligado à Montagem e ao Consolidado).
// O navegador dela manda as mesmas chaves que o app da loja grava (dono "app"): l_ listagem, k_ kit, ke_ eventos do kit, en_ entrega do kit novo (rpo);
// a_ acerto / kit novo entregue / reposição, ar_ "entreguei na empresa", km_ km do período, gv_ aviso de gasolina visto (rpf).
// Aqui o servidor confere, uma a uma, se a chave é DELA (código do vendedor da conta) e carimba o dono. O que não passa é devolvido para a tela desfazer.
// Nunca aceita chave da equipe (lx_, kx_, ax_, cf_) nem mexe em item de outra representante.
import { emTransacao, gravarItens, lerPrefixosCli, versaoItens } from "./estado-itens.js";
import { nomeDaRep } from "./rep-filtro.js";
import { conferirSemDerrubar } from "./acerto-conferir.js";
import { ehAjusteDeMulta, mesclarAjusteDeMulta } from "../apps/montagem/domain/multas-livres.js";
import { pool } from "./db.js";
import { carimbarRefinalizacao } from "../apps/montagem/domain/reabrir-acerto.js";
import { LAPIDE, STATUS_TIRAR, idDaChave, prefixo, vivo, montarAcertos } from "../apps/montagem/domain/app-rep.js";
import { acertoDoMesmoKit } from "./trava-acertos.js";
import { limitarPecasProx } from "../apps/montagem/domain/consignado.js";
import { limitarCreditoDoAcerto } from "./trava-creditos.js";
import { overlayDe } from "./decisoes-3110.js";
import { conflitoDoAcerto, donosDosPagamentos, fraseDoConflito, pidsDeOutroAtendimento } from "./isolamento-atendimento.js";

const PREFIXOS = { rpo: ["l", "k", "ke", "en", "pr", "pd"], rpf: ["a", "ar", "km", "gv"] };
const LER = { rpo: ["l_", "lx_", "k_", "kx_", "ke_", "en_", "pr_", "pd_"], rpf: ["a_", "ax_", "ar_", "km_", "gv_"] };
const ORDEM = ["l", "k", "ke", "en", "pr", "pd", "a", "ar", "km", "gv"];
const ID = /^[A-Za-z0-9_-]{1,64}$/;
// campos do kit que são da EQUIPE (montagem, bipagem, valor): a representante nunca muda pelo ke_
const CAMPOS_EQUIPE = ["id", "lid", "rev", "rep", "repCod", "origem", "valor", "valorReal", "manual", "defPor", "defEm", "prio", "designada", "montId", "iniM", "fimM", "pausaMs", "pausadoEm", "tempoM",
  "supId", "supEm", "bipId", "iniB", "fimB", "divReg", "corrigido", "retEm", "retPor", "ordem", "atrasado", "ultimaHora", "_full", "_apagado", "_montNome", "_bipNome"];
const obj = (v) => v && typeof v === "object" && !Array.isArray(v);

// créditos da Garantia usados no acerto: marca "Usado no acerto" (mesma regra do app da loja, app-rep/consignado.js)
// 03/12/2026 (crédito não aparecia no acerto da representante): a tela manda os ids que vieram de /api/representante/creditos e o valor que o acerto usou (garantiaUsada).
// Mesma regra do setor Garantia (domain/garantias-rev.js, credito_usar, 30/11/2026): consome só o valor usado, do crédito mais antigo para o mais novo; a sobra volta como crédito novo.
// Sem valor usado (registro antigo), todos os ids ficam usados. O mesmo kit nunca consome duas vezes. Lê e grava o gr travado (for update), para não perder crédito lançado ao mesmo tempo.
const quando = (em) => { const t = typeof em === "number" ? em : Date.parse(em || ""); return Number.isFinite(t) ? t : 0; };
export function consumirCreditos(creditos, ids, valorUsado, marca, seq0) {
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  if (marca.kitId && creditos.some((c) => c && c.usado && c.usado.kitId === marca.kitId)) return null;   // este acerto já consumiu
  let falta = valorUsado == null || !Number.isFinite(Number(valorUsado)) ? null : Math.max(0, r2(valorUsado)), seq = seq0;
  const alvo = creditos.filter((c) => c && ids.includes(String(c.id)) && !c.usado).sort((a, b) => quando(a.em) - quando(b.em));
  const troca = new Map(), extras = [];
  alvo.forEach((c) => {
    if (falta === null) { troca.set(String(c.id), Object.assign({}, c, { usado: Object.assign({}, marca) })); return; }
    if (falta <= 0.004) return;
    const tira = Math.min(r2(c.valor), falta), resto = r2(r2(c.valor) - tira); falta = r2(falta - tira);
    if (resto > 0.004) extras.push({ id: "CG" + (++seq), em: c.em, revendedora: c.revendedora, cod: c.cod || "", valor: resto, obs: ("Saldo do crédito " + c.id + (c.obs ? " · " + c.obs : "")).slice(0, 300), por: c.por, origem: c.origem, usado: null });
    troca.set(String(c.id), Object.assign({}, c, { valor: tira, usado: Object.assign({}, marca, { valor: tira }) }));
  });
  if (!troca.size) return null;
  return { creditos: creditos.map((c) => (c && troca.get(String(c.id))) || c).concat(extras), seq };
}
async function usarCreditos(ids, acertoId, kitId, valorUsado) {
  if (!ids.length) return;
  const cli = await pool().connect();
  try {
    await cli.query("begin");
    const r = await cli.query("select conteudo->'creditos' as creditos, conteudo->'seq' as seq from sorelly.estado_modulo where modulo = 'gr' for update");
    const lista = r.rows[0] && Array.isArray(r.rows[0].creditos) ? r.rows[0].creditos : [];
    const res = consumirCreditos(lista, ids, valorUsado, { em: Date.now(), kitId: kitId || null, acertoId, por: "Acerto (representante)" }, Number(r.rows[0] && r.rows[0].seq) || 0);
    if (!res) { await cli.query("rollback"); return; }
    await cli.query(`update sorelly.estado_modulo set conteudo = conteudo || jsonb_build_object('creditos', $1::jsonb, 'seq', $2::int), versao = versao + 1, atualizado_por = 'app-rep', atualizado_em = now() where modulo = 'gr'`,
      [JSON.stringify(res.creditos), res.seq]);
    await cli.query("commit");
  } catch (e) { await cli.query("rollback").catch(() => {}); throw e; } finally { cli.release(); }
}

// {versao, aceitas:[chaves], devolver:{chave: valor que vale no servidor}, avisos:[frases]}
export async function gravarItensRep(modulo, chaves, eu) {
  const cod = String(eu.repCod || "").trim();   // código PRINCIPAL: carimba o que ela cria
  const cods = eu.repCods && eu.repCods.length ? eu.repCods.map(String) : [cod];   // todos os cadastros dela (Thalita: BI, CU, CV): mexe no que é de qualquer um
  if (!cod || !PREFIXOS[modulo]) return { versao: await versaoItens(modulo), aceitas: [], devolver: {}, avisos: [] };
  const nome = (await nomeDaRep(cod)) || String(eu.nome || "").trim().split(/ +/)[0] || cod;
  const pedidas = Object.keys(chaves).filter((k) => PREFIXOS[modulo].includes(prefixo(k)) && ID.test(idDaChave(k)))
    .sort((a, b) => ORDEM.indexOf(prefixo(a)) - ORDEM.indexOf(prefixo(b)));
  const fora = Object.keys(chaves).filter((k) => !pedidas.includes(k));   // chave da equipe ou desconhecida: ignora em silêncio (cópia local da tela)
  const creditos = [];
  const r = await emTransacao(modulo, async (cli) => {
    const at = await lerPrefixosCli(cli, modulo, LER[modulo]);
    { const ov3110 = overlayDe(modulo); Object.keys(ov3110).forEach((kk) => { at[kk] = ov3110[kk]; }); }   // 3110 (simulação): a base é a decisão local, como em rep-pag.js; fora da simulação o overlay é vazio
    const gravar = {}, devolver = {}, avisos = [];
    const vale = (k) => (k in gravar ? gravar[k] : at[k]);
    const minha = (v) => vivo(v) && cods.includes(String(v.repCod || ""));
    const dono = (v) => (v && cods.includes(String(v.repCod || "")) ? String(v.repCod) : cod);   // registro que já existe mantém o código dele
    const listagemMinha = (lid) => minha(vale("l_" + lid));
    const kitMeu = (id) => { const k = vale("k_" + id); if (k) return minha(k); const kx = at["kx_" + id]; return !!(kx && kx._full && !kx._apagado && listagemMinha(kx.lid)); };
    const nega = (k, frase) => { devolver[k] = at[k] === undefined ? LAPIDE("recusado") : at[k]; if (frase && !avisos.includes(frase)) avisos.push(frase); };
    for (const k of pedidas) {
      const p = prefixo(k), id = idDaChave(k), v = chaves[k], existe = at[k];
      if (!obj(v)) { nega(k); continue; }
      if (JSON.stringify(v).length > 3 * 1024 * 1024) { nega(k, "Registro grande demais para gravar. Diminua a foto."); continue; }
      if (p === "l") {
        if (existe !== undefined && !minha(existe)) { nega(k); continue; }
        if (v._apagado) { if (!existe) { nega(k); continue; } gravar[k] = LAPIDE("apagada pela representante"); continue; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v.data || "")) || !/^\d{2}:\d{2}$/.test(String(v.horario || ""))) { nega(k, "Listagem sem data ou horário válido."); continue; }
        gravar[k] = Object.assign({}, v, { repCod: dono(existe), rep: nome, origem: "app", fechada: existe ? !!existe.fechada : false, retiradas: existe ? existe.retiradas || [] : [], criadoEm: (existe && existe.criadoEm) || v.criadoEm || new Date().toISOString() });
      } else if (p === "k") {
        if (existe !== undefined && !minha(existe)) { nega(k); continue; }
        if (v._apagado) {
          if (!existe) { nega(k); continue; }
          const kx = vivo(at["kx_" + id]) ? at["kx_" + id] : {}, st = kx.status || existe.status;
          if (!STATUS_TIRAR[st]) { nega(k, "A montagem desse kit já começou. Fale com a montagem para tirar da listagem."); continue; }
          gravar[k] = LAPIDE("tirado pela representante"); continue;
        }
        if (existe) { nega(k); continue; }   // kit que já existe muda só por ke_ (eventos); o corpo do kit não é regravado
        if (!listagemMinha(v.lid)) { nega(k, "Essa listagem não é sua ou já não existe."); continue; }
        const l = vale("l_" + v.lid), lx = vivo(at["lx_" + v.lid]) ? at["lx_" + v.lid] : {};
        if (l.fechada || lx.fechada) { nega(k, "Essa listagem já foi concluída."); continue; }
        if (!String(v.rev || "").trim()) { nega(k); continue; }
        gravar[k] = Object.assign({}, v, { repCod: dono(l), rep: nome, origem: "app", porApp: true, criadoEm: v.criadoEm || new Date().toISOString(),
          // o que é da equipe nasce zerado, venha o que vier da tela
          valor: null, valorReal: null, manual: false, defPor: null, defEm: null, montId: null, iniM: null, fimM: null, tempoM: null, bipId: null, iniB: null, fimB: null, retEm: null, retPor: null, divReg: false, corrigido: false,
          status: v.status === "condicional" ? "condicional" : "semvalor" });
      } else if (p === "pr") {   // ficha da revendedora: qualquer representante preenche a das revendedoras dela; nunca troca a de quem já é de outra
        if (!/^\d{6,10}$/.test(id) || v._apagado) { nega(k); continue; }
        if (existe && vivo(existe) && existe.repCod && !cods.includes(String(existe.repCod))) { nega(k, "Essa ficha já é de outra representante."); continue; }
        gravar[k] = Object.assign({}, v, { revCod: id, repCod: dono(existe), rep: nome, em: new Date().toISOString() });
      } else if (p === "pd") {   // pedido de nova data do acerto: chave pd_<código dela>-<id>; a Diretoria decide em Agendamento > Plano 45/60 > Aprovação
        const cp = cods.find((c) => id.startsWith(c + "-"));   // o código do pedido tem que ser de um dos cadastros dela
        if (!cp || v._apagado) { nega(k); continue; }
        if (existe && vivo(existe) && String(existe.repCod || "") !== cp) { nega(k); continue; }
        gravar[k] = Object.assign({}, existe && vivo(existe) ? existe : {}, v, { repCod: cp, rep: nome, id: id.slice(cp.length + 1) });
      } else if (p === "ke" || p === "en") {
        if (!kitMeu(id)) { nega(k); continue; }
        if (p === "en") { gravar[k] = v; continue; }
        const limpo = Object.assign({}, v); CAMPOS_EQUIPE.forEach((c) => { delete limpo[c]; });
        if ("status" in limpo && limpo.status !== "acertado") delete limpo.status;
        gravar[k] = Object.assign({}, vivo(existe) ? existe : {}, limpo);
      } else if (p === "a") {
        if (existe !== undefined && !minha(existe)) { nega(k); continue; }
        const ax = at["ax_" + id];
        let vv = v;
        if (existe && ax && ax.recebimento && ax.recebimento.ok) {
          // 04/12/2026 (Marcus, multas livres): o acerto já conferido pela empresa só muda por AJUSTE DE MULTA da própria representante (sem pedir autorização). Pagamentos, conferência, dono e assinatura ficam como o servidor já tinha.
          if (!ehAjusteDeMulta(existe, v)) { nega(k, "Esse atendimento já foi conferido pelo agendamento e só muda por ajuste de multa."); continue; }
          vv = mesclarAjusteDeMulta(existe, v);
        }
        if (vv._apagado) { nega(k); continue; }
        if (!String(vv.rev || "").trim() || !/^\d{4}-\d{2}-\d{2}$/.test(String(vv.data || ""))) { nega(k); continue; }
        if (!existe) {
          // 05/12/2026 (diretoria, auditoria dos acertos): o mesmo kit não ganha um segundo acerto (dois aparelhos, dois cliques, reenvio com outro código). Roda com o módulo travado.
          if (acertoDoMesmoKit(at, gravar, k, vv)) { nega(k, "Esse atendimento já foi finalizado. Atualize a tela."); continue; }
          // 07/12/2026 (Marcus, P0 integridade dos acertos; Manuelly x Sara): uma operação = um acerto, e nada de outra revendedora entra. A tela já conferia; agora o servidor também (src/server/isolamento-atendimento.js).
          const cfA = conflitoDoAcerto(at, gravar, k, vv);
          if (cfA) { nega(k, fraseDoConflito(cfA)); continue; }
          const pidsA = (Array.isArray(vv.pagamentos) ? vv.pagamentos : []).map((q) => (obj(q) && q.pid ? String(q.pid) : "")).filter(Boolean);
          if (pidsA.length && pidsDeOutroAtendimento(pidsA, vv.kitId, vv.rev, await donosDosPagamentos(pidsA, true)).length) { nega(k, "Um pagamento deste acerto é de outra revendedora. Exclua esse pagamento e lance de novo."); continue; }
          // crédito de pagamento a mais: só entra o que ainda tem saldo confirmado agora; o que passar fica marcado no registro e aparece como falta
          const lim = limitarCreditoDoAcerto(Object.assign({}, vv, { id }), montarAcertos(Object.assign({}, at, gravar)));
          if (lim.recusado > 0) { vv = Object.assign({}, vv, { creditoPagamento: lim.reg.creditoPagamento }); avisos.push("Parte do crédito já tinha sido usada (R$ " + lim.recusado.toFixed(2).replace(".", ",") + "). O valor ficou em aberto no acerto."); }
        } else if (JSON.stringify(vv.creditoPagamento || null) !== JSON.stringify(existe.creditoPagamento || null)) {
          vv = Object.assign({}, vv, { creditoPagamento: existe.creditoPagamento });   // crédito de acerto gravado não muda pela tela
          if (vv.creditoPagamento === undefined) delete vv.creditoPagamento;
        }
        if (existe && vv.tipo === "acerto") {
          // 07/12/2026 (Marcus, P0): a EDIÇÃO de um acerto que já existe também não ganha condicional nem pagamento de outro atendimento. Só o que é NOVO na edição é conferido (o que já estava guardado não trava a edição).
          // Se a consulta falhar, a gravação inteira falha (a transação desfaz tudo): falha de leitura nunca autoriza gravação.
          const tinhaC = (Array.isArray(existe.condicionaisSelecionadas) ? existe.condicionaisSelecionadas : []).map(String), tinhaP = (Array.isArray(existe.pagamentos) ? existe.pagamentos : []).map((q) => (obj(q) && q.pid ? String(q.pid) : "")).filter(Boolean);
          const novasC = (Array.isArray(vv.condicionaisSelecionadas) ? vv.condicionaisSelecionadas : []).map(String).filter((n) => !tinhaC.includes(n)), novosP = (Array.isArray(vv.pagamentos) ? vv.pagamentos : []).filter((q) => obj(q) && q.pid && !tinhaP.includes(String(q.pid)));
          if (novasC.length || novosP.length) {
            const cfE = conflitoDoAcerto(at, gravar, k, { tipo: "acerto", kitId: vv.kitId, rev: vv.rev, data: "", condicionaisSelecionadas: novasC, pagamentos: novosP });
            if (cfE) { nega(k, fraseDoConflito(cfE)); continue; }
            const pidsE = novosP.map((q) => String(q.pid));
            if (pidsE.length && pidsDeOutroAtendimento(pidsE, vv.kitId, vv.rev, await donosDosPagamentos(pidsE, true)).length) { nega(k, "Um pagamento deste acerto é de outra revendedora. Exclua esse pagamento e lance de novo."); continue; }
          }
        }
        if (vv.tipo === "acerto") vv = limitarPecasProx(vv);   // 07/12/2026: peças do próximo mês nunca passam de 100 nem da quantidade liberada
        // 28/11/2026 (Marcus): antes de gravar, o servidor refaz a conta do acerto com as regras oficiais e carimba o resultado (conferenciaServidor). Divergência não recusa o acerto: fica marcada para a auditoria (GET /api/consignado/ingest/conferencia).
        const confSrv = conferirSemDerrubar(vv);
        // 07/12/2026 (diretoria, reabertura por 60 minutos): acerto REABERTO pela representante (cancelado com reaberto:true) que ela finaliza de novo = o MESMO registro volta a valer, com os dados corrigidos.
        // A primeira finalização e o histórico das reaberturas são carimbos do servidor: a tela nunca muda. O mesmo kit continua sem um segundo acerto.
        const reab = !!(existe && existe.cancelado && existe.cancelado.reaberto), agoraIso = new Date().toISOString();
        if (reab && (vv.tipo !== "acerto" || String(vv.kitId || "") !== String(existe.kitId || "") || acertoDoMesmoKit(at, gravar, k, vv))) { nega(k, "Esse atendimento já foi finalizado. Atualize a tela."); continue; }
        gravar[k] = Object.assign({}, vv, { repCod: dono(existe), rep: nome, origem: "app", recebimento: existe ? existe.recebimento || null : null, fin: existe ? existe.fin : undefined, recebidoEm: (existe && existe.recebidoEm) || agoraIso },
          existe ? { primeiraFinalizacaoEm: existe.primeiraFinalizacaoEm, reaberturas: existe.reaberturas } : { primeiraFinalizacaoEm: agoraIso }, confSrv ? { conferenciaServidor: confSrv } : {});
        if (reab) gravar[k] = carimbarRefinalizacao(gravar[k], existe, agoraIso);
        if ((!existe || reab) && Array.isArray(v.creditosGarantiaUsados) && v.creditosGarantiaUsados.length) creditos.push({ ids: v.creditosGarantiaUsados.map(String), acertoId: id, kitId: v.kitId || null, valorUsado: v.garantiaUsada });
      } else if (p === "ar") {
        if (!minha(vale("a_" + id))) { nega(k); continue; }
        const ax = at["ax_" + id];
        if (ax && ax.recebimento && ax.recebimento.ok) { nega(k, "O agendamento já conferiu esse atendimento."); continue; }
        gravar[k] = { din: v.din || null, cond: v.cond || null };
      } else if (p === "km") {
        const m = /^(\d{4}-\d{2}-\d{2})_(.+)$/.exec(id), km = Number(v.km);
        if (!m || !cods.includes(m[2]) || !(km >= 0 && km <= 20000)) { nega(k, "Km inválido."); continue; }
        gravar[k] = { data: m[1], rep: nome, repCod: m[2], km: Math.round(km * 100) / 100, kmPor: "rep", kmTs: new Date().toISOString(), kmModo: "total" };   // a hora que vale é a do servidor
      } else if (p === "gv") {
        if (!cods.includes(id)) { nega(k); continue; }
        gravar[k] = { em: v.em || null, rep: nome, ts: Date.now() };
      }
    }
    const versao = Object.keys(gravar).length ? await gravarItens(modulo, gravar, "app", "rep:" + cod, cli) : null;
    // devolve também o que foi gravado com o carimbo do servidor (dono, nome, hora): a tela fica igual ao que vale
    Object.keys(gravar).forEach((k) => { if (JSON.stringify(gravar[k]) !== JSON.stringify(chaves[k])) devolver[k] = gravar[k]; });
    return { versao, aceitas: Object.keys(gravar), devolver, avisos };
  });
  for (const c of creditos) await usarCreditos(c.ids, c.acertoId, c.kitId, c.valorUsado).catch((e) => console.error("[rep-gravar] créditos de garantia", e));
  // 20/12/2026 (rodada do Direcionar, defeito A): ANEXO QUE FICOU NA ORIGEM. O acerto gravado agora traz o comprovante de um pagamento e o lançamento do Financeiro pode não ter recebido
  // (envio do pagamento perdido no aparelho). Depois de gravar, o servidor leva o arquivo do acerto para a parte que está sem ele (src/server/rep-pag.js › levarAnexosDaOrigem).
  // Não cria pedido, não muda valor, conta nem confirmação. Falha aqui nunca desfaz nem recusa o acerto.
  if (modulo === "rpf") {
    const kitsAnexo = [...new Set(r.aceitas.filter((k) => prefixo(k) === "a").map((k) => chaves[k]).filter((v) => obj(v) && v.tipo === "acerto" && v.kitId && !v.cancelado && Array.isArray(v.pagamentos) && v.pagamentos.some((p) => obj(p) && p.pid && obj(p.anexo) && p.anexo.nome && (p.anexo.dados || p.anexo.url))).map((v) => String(v.kitId)))];
    if (kitsAnexo.length) {
      try { const { levarAnexosDaOrigem, kitsDaRep } = await import("./rep-pag.js"); const meus = await kitsDaRep(cods); await levarAnexosDaOrigem(kitsAnexo.filter((id) => meus[id]), { cod, nome }); }   // só kit dela
      catch (e) { console.warn("[anexo da origem] acerto gravado, anexo não conferido (" + kitsAnexo.join(", ") + "): " + ((e && e.message) || e)); }
    }
  }
  if (r.versao == null) r.versao = await versaoItens(modulo);
  if (fora.length) r.ignoradas = fora.length;
  return r;
}
