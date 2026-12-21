// UM ACERTO, UMA IDENTIDADE (Marcus, 06/12/2026 · Pagamentos 2.0). Trava no servidor, dentro da gravação do módulo "pag".
// Problema medido na auditoria: o navegador (FIN_REP_SYNC) criava um lançamento novo "LFR_<acerto>" para um acerto cujo kit já tinha o lançamento
// "LFR_P<kit>" (pedido de contas da representante): a mesma cobrança aparecia duas vezes (12 espelhos). Também subiu acertos de demonstração (LFR_ACD…).
// Regra: a identidade do acerto da representante é o KIT. Lançamento novo de acerto (origem "rep", com repAcertoId e sem pedidoRep) é recusado quando
// (a) é de demonstração ou o acerto foi apagado; (b) o kit do acerto já tem o lançamento LFR_P<kit>. Complemento, brinde, troca de conta, novo comprovante
// e reenvio entram como LINHA do lançamento que já existe (rep-pag.js), nunca como outro acerto. Ciclos diferentes têm kits diferentes e continuam separados.
// Só olha chave NOVA: nada do que já está gravado muda. Devolve a lista do que recusou (para o log).
import { lancamentoConferido } from "@/apps/montagem/domain/atendimento-interno";   // a mesma conta de "conferido" da tela (FIN_LINHA)

// UM LANÇAMENTO VIVO POR KIT (06/12/2026, lacuna L4). O kit aparece no lançamento de três jeitos: "LFR_P<kit>" (pedido de contas), "LFR_<kit>" (o código do
// lançamento é o do kit) e "LFR_<acerto>" de um acerto desse kit. Lançamento NOVO de acerto é recusado quando o kit já tem outro lançamento vivo (não apagado e
// não cancelado) em qualquer um dos três jeitos, guardado ou aceito antes nesta mesma gravação. Acerto reaberto (cancelado) não disputa o kit nem segura o kit.
// Lote de correção do servidor (opc.correcaoServidor) só passa pelas conferências antigas (demonstração, apagado e LFR_P do kit).
// O que esta conferência NÃO alcança: acerto criado no Admin (módulo aci) não está em rpf, então o servidor não sabe o kit dele e o lançamento passa.
export async function protegerIdentidadeAcerto(c, guardado, novo, chaves, opc) {
  const novas = chaves.filter((k) => /^lf_LFR_/.test(k) && guardado[k] === undefined && novo[k] && typeof novo[k] === "object" && !novo[k]._apagado && novo[k].origem === "rep" && novo[k].repAcertoId && !novo[k].pedidoRep).sort();
  if (!novas.length) return [];
  const umPorKit = !(opc && opc.correcaoServidor);
  const r = await c.query("select chave, valor->>'kitId' as kit, valor->>'_apagado' as apagado, valor->>'demo' as demo, valor->>'cancelado' as cancelado from sorelly.estado_item where modulo = 'rpf' and chave = any($1::text[])", [novas.map((k) => "a_" + novo[k].repAcertoId)]);
  const ac = {}; r.rows.forEach((x) => { ac[x.chave] = x; });
  const kits = Array.from(new Set(r.rows.filter((x) => x.kit).map((x) => x.kit)));
  // os outros acertos vivos dos mesmos kits (um kit só deveria ter um; acerto reaberto fica de fora)
  const irm = umPorKit && kits.length ? await c.query("select chave, valor->>'kitId' as kit from sorelly.estado_item where modulo = 'rpf' and chave like 'a\\_%' and valor->>'kitId' = any($1::text[]) and coalesce(valor->>'_apagado', '') <> 'true' and coalesce(valor->>'demo', '') <> 'true' and coalesce(valor->>'cancelado', 'null') in ('null', 'false')", [kits]) : { rows: [] };
  const doKit = {}; irm.rows.forEach((x) => { (doKit[x.kit] = doKit[x.kit] || []).push(String(x.chave).slice(2)); });
  const procurar = new Set(kits.map((kit) => "lf_LFR_P" + kit));
  if (umPorKit) {
    kits.forEach((kit) => { procurar.add("lf_LFR_" + kit); (doKit[kit] || []).forEach((id) => procurar.add("lf_LFR_" + id)); });
    // acerto que não está em rpf: o código dele pode ser o do próprio kit
    novas.forEach((k) => { if (!ac["a_" + novo[k].repAcertoId]) procurar.add("lf_LFR_P" + novo[k].repAcertoId); });
  }
  const p = procurar.size ? await c.query("select e.key as chave from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key = any($1::text[]) and coalesce(e.value->>'_apagado', '') <> 'true' and coalesce(e.value->>'cancelado', '') <> 'true'", [Array.from(procurar)]) : { rows: [] };
  const existe = new Set(p.rows.map((x) => x.chave));
  const recusadas = [], aceito = {};
  novas.forEach((k) => {
    const id = String(novo[k].repAcertoId), a = ac["a_" + id];
    if (/^lf_LFR_ACD\d+$/.test(k) || novo[k].demo || (a && (a.apagado === "true" || a.demo === "true"))) { delete novo[k]; recusadas.push(k + " (demonstração ou acerto apagado)"); return; }
    if (a && a.kit && existe.has("lf_LFR_P" + a.kit)) { delete novo[k]; recusadas.push(k + " (o kit " + a.kit + " já tem lançamento)"); return; }
    if (!umPorKit) return;
    if (!a) { if (existe.has("lf_LFR_P" + id)) { delete novo[k]; recusadas.push(k + " (o kit " + id + " já tem lançamento)"); } return; }
    if (!a.kit || (a.cancelado && a.cancelado !== "false" && a.cancelado !== "null")) return;
    const outro = ["lf_LFR_" + a.kit].concat((doKit[a.kit] || []).map((x) => "lf_LFR_" + x)).find((x) => x !== k && existe.has(x)) || aceito[a.kit];
    if (outro) { delete novo[k]; recusadas.push(k + " (o kit " + a.kit + " já tem o lançamento " + outro.slice(3) + ")"); return; }
    aceito[a.kit] = k;
  });
  return recusadas;
}

// PAGAMENTO ÚNICO NAS PARTES E NO ABATIMENTO (06/12/2026 · Pagamentos 2.0). As duas funções abaixo são PURAS: não abrem o banco.
// Rodam dentro da gravação (src/server/estado-modulo.js), depois de juntar o que chegou com o que está guardado.
// Só olham o que é NOVO: nada do que já está gravado muda nem sai. Teste: scripts/testar-protecoes-pagamentos.mjs.
const objeto = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const centavos = (v) => Math.round((Number(v) || 0) * 100);
const marcaDoId = (x) => typeof x.id + ":" + x.id;

// PARTE REPETIDA (módulo "pag", chaves lf_). Uma linha de pagamento é dividida em partes (uma por conta) e as partes somam o valor da linha.
// Recusa a parte IDÊNTICA a outra da mesma linha (mesma conta, mesmo valor e mesmo comprovante) quando a soma das partes passa do valor da linha
// e tirar a repetida não deixa a soma abaixo da linha: é o mesmo pagamento contado duas vezes.
// Partes iguais que fecham com a linha (dois Pix de mesmo valor na mesma conta) continuam valendo. Devolve [{chave, linha, conta}].
export function tirarPartesRepetidas(guardado, novo, chaves) {
  const tiradas = [];
  (chaves || []).forEach((k) => {
    const v = novo[k];
    if (!/^lf_/.test(k) || !objeto(v) || !Array.isArray(v.linhas)) return;
    const antes = objeto(guardado[k]) && Array.isArray(guardado[k].linhas) ? guardado[k].linhas : [];
    let mudou = false;
    const linhas = v.linhas.map((l, i) => {
      if (!objeto(l) || !Array.isArray(l.partes) || l.partes.length < 2) return l;
      let sobra = l.partes.reduce((t, q) => t + centavos(q && q.valor), 0) - centavos(l.valor);
      if (sobra <= 0) return l;
      const marca = (q) => {
        const c = objeto(q) && objeto(q.comprovante) ? String(q.comprovante.url || q.comprovante.nome || "") : "";
        return c && q.descricao && centavos(q.valor) > 0 ? q.descricao + "|" + centavos(q.valor) + "|" + c : "";
      };
      const a = antes[i], tinha = new Map(), vistas = new Map();
      if (objeto(a) && (a.pid || "") === (l.pid || "") && Array.isArray(a.partes)) a.partes.forEach((q) => { const m = marca(q); if (m) tinha.set(m, (tinha.get(m) || 0) + 1); });
      const partes = l.partes.filter((q) => {
        const m = marca(q);
        if (!m) return true;
        vistas.set(m, (vistas.get(m) || 0) + 1);
        if (vistas.get(m) <= Math.max(1, tinha.get(m) || 0) || centavos(q.valor) > sobra) return true;
        sobra -= centavos(q.valor);
        tiradas.push({ chave: k, linha: i, conta: q.descricao });
        return false;
      });
      if (partes.length === l.partes.length) return l;
      mudou = true;
      return Object.assign({}, l, { partes });
    });
    if (mudou) novo[k] = Object.assign({}, v, { linhas });
  });
  return tiradas;
}

// ABATIMENTO ÚNICO (módulo "pf", Negociações). Cada Pix que o Direcionar lança sozinho em pf.lancamentos leva a origem "<pedido>#<n>" (origemPix).
// A tela nunca repete a origem (pfReduz, op "pix_dir"), mas duas telas abertas, uma delas atrasada, gravavam dois lançamentos com a mesma origem
// e números diferentes: o mesmo Pix abatia a dívida do fornecedor duas vezes.
// Recusa o lançamento NOVO cuja origem já é de outro lançamento que continua na lista e não está retirado.
// Reabrir e confirmar de novo (sai o antigo, entra o novo) continua valendo, porque o antigo não está mais na lista. Devolve [{chave, id, origem, ja}].
// MAQUININHA BANHO (06/12/2026, lacuna L5): cartão ou link para o fornecedor da Maquininha Banho vira passada em pf.mqPassadas, com a mesma origem "<pedido>#<n>".
// A mesma regra vale para essa lista: a origem que já tem passada não ganha outra com número diferente. Cada lista é conferida sozinha (`chave` diz qual).
// FINANCEIRO FAMILIAR (07/12/2026, auditoria financeira, caso real de R$ 677,80): o Pix confirmado no Direcionar para uma pessoa ou prestador da família vira lançamento em ff.pix ou ff.repasses,
// com a origem "<pedido>#<n>" em origemDirecionar. Duas telas do Financeiro confirmaram o mesmo pedido com 40 segundos de diferença e o Pix entrou duas vezes. A mesma regra passa a valer para o módulo "ff" (ORIGEM_FF).
const LISTAS_COM_ORIGEM = ["lancamentos", "mqPassadas"];
export const ORIGEM_FF = { listas: ["pix", "repasses"], campo: "origemDirecionar" };
export function protegerAbatimentoUnico(guardado, novo, opc) {
  const recusados = [], campo = (opc && opc.campo) || "origemPix";
  const comOrigem = (x) => objeto(x) && x.id !== undefined && typeof x[campo] === "string" && x[campo] !== "";
  ((opc && opc.listas) || LISTAS_COM_ORIGEM).forEach((lista) => {
    const depois = novo && novo[lista];
    if (!Array.isArray(depois)) return;
    const antes = guardado && Array.isArray(guardado[lista]) ? guardado[lista] : [];
    // 20/12/2026: "já estava guardado" = mesmo número E mesma origem (ou guardado sem origem). Antes bastava o número: uma tela com o contador atrasado criava
    // um item novo com número já usado por OUTRO item e a origem repetida passava sem conferência (passadas de maquininha de 07/12 e 14/12/2026 em dobro).
    const guard = new Map();
    antes.forEach((x) => { if (!objeto(x) || x.id === undefined) return; const k = marcaDoId(x); if (!guard.has(k)) guard.set(k, new Set()); guard.get(k).add(typeof x[campo] === "string" ? x[campo] : ""); });
    const jaGuardado = (x) => { const g = guard.get(marcaDoId(x)); return !!g && (g.has(x[campo]) || g.has("")); };
    // LIMITE CONHECIDO (revisão de 20/12/2026, não corrigido aqui): item NOVO com o número de um item guardado de OUTRA origem entra no lugar dele na junção por número
    // (a perda já existia). Não dá para devolver o guardado só pela forma do dado: a edição do acerto (domain/edicao-pf.js) troca a origem de um lançamento mantendo o número,
    // e é legítima. A correção certa é o servidor dar o número do item novo; até lá, o contador que só sobe (lib/estado-patch.js) e o número acima do maior (pf.js) fecham a causa vista.
    const dono = new Map();
    depois.forEach((x) => { if (comOrigem(x) && jaGuardado(x) && !x.retirado && !dono.has(x[campo])) dono.set(x[campo], x.id); });
    const fica = depois.filter((x) => {
      if (!comOrigem(x) || jaGuardado(x)) return true;
      if (!dono.has(x[campo])) { dono.set(x[campo], x.id); return true; }
      recusados.push({ chave: lista, id: x.id, origem: x[campo], ja: dono.get(x[campo]) });
      return false;
    });
    if (fica.length !== depois.length) novo[lista] = fica;
  });
  return recusados;
}

// PAGAMENTO SEM VÍNCULO (06/12/2026, lacuna L3). PURA. Módulo "pag". Só olha chave NOVA de origem "rep": o que já está guardado nunca é recusado.
// Não entra: (a) pedido do Direcionar (dp_) de representante sem kit e sem atendimento; (b) lançamento "LFR_..." de representante sem acerto, sem pedido do kit
// e sem atendimento (nenhum vínculo). Item interno (internoId, chaves lf_LFI...) e outras origens não são olhados. Devolve [{chave, motivo}].
// O que continua aberto: lançamento que TRAZ o código de um acerto que o servidor não acha. O servidor não consegue provar que o acerto não existe:
// o acerto feito no Admin sobe em outra chamada (módulo aci) e pode chegar depois do lançamento. Recusar aqui apagaria o pagamento de um acerto de verdade,
// porque a tela não manda de novo a chave que já mandou.
export function tirarSemVinculo(guardado, novo, chaves) {
  const tirados = [];
  (chaves || []).forEach((k) => {
    const v = novo[k];
    if ((guardado[k] !== undefined && guardado[k] !== null) || !objeto(v) || v._apagado || v.origem !== "rep" || v.internoId) return;
    if (/^dp_/.test(k) && !v.kitId) { delete novo[k]; tirados.push({ chave: k, motivo: "pedido de representante sem kit" }); return; }
    if (/^lf_LFR_/.test(k) && !/^lf_LFR_P./.test(k) && !v.repAcertoId && !v.pedidoRep) { delete novo[k]; tirados.push({ chave: k, motivo: "lançamento de representante sem acerto e sem kit" }); }
  });
  return tirados;
}

// CONFIRMADO NÃO VOLTA SOZINHO (06/12/2026, lacunas L1 e L2). PURA. Módulo "pag". Roda depois de juntar o que chegou com o que está guardado.
// A tela grava a chave INTEIRA (lf_<id>, dp_<id>) e a gravação não confere versão: uma tela que ficou aberta, sem receber a confirmação de outra pessoa,
// gravava a cópia velha por cima e desfazia a confirmação. Aqui o servidor só segura o que consegue PROVAR que é cópia velha; ação feita de propósito passa.
//
// 1) PEDIDO DO DIRECIONAR (dp_). Guardado "direcionado" com confirmadoEm e chega "fila": só vale se for ação de propósito, que deixa marca:
//    Reabrir grava filaDesde novo (domain/direcionar-pix.js, "reabre"); juntar pedidos aumenta o histórico. Sem marca = cópia velha (ex.: a funcionária
//    reenvia o atendimento numa tela que ainda via o pedido na fila): o pedido guardado fica como está.
// 2) PARTE CONFIRMADA (lf_). Parte guardada com ok e com carimbo (confEm, confPor ou conc) precisa continuar CONHECIDA na mesma linha do que chegou:
//    - a tela que viu a confirmação carrega o carimbo, mesmo no Desfazer (a tela só troca ok para false): passa;
//    - linha que saiu ou mudou de valor é pagamento trocado de propósito: passa;
//    - pedido do Direcionar ligado a essa linha reaberto, juntado, apagado ou direcionado NESTA gravação (a tela refaz as partes): passa;
//    - nada disso: a linha guardada volta inteira e, com ela, finalizado, etapaComprovantes e conferido (conferido só se a conta fechar de novo).
//    Parte confirmada SEM carimbo (confirmação antiga) não dá para provar: passa. Por isso o item 3 carimba toda confirmação nova.
// 3) CARIMBO (L2). Toda parte que PASSA a ok numa gravação e chega sem responsável ou sem hora recebe o usuário da gravação (confPor) e a hora (confEm).
//    Confirmação sem comprovante e sem conciliação (conc) precisa de responsável e de origem da autorização: quem já manda (direção: confOrigem "direcao";
//    lote: "lote-autorizado") fica como mandou; quem não manda (a tela de hoje não manda confOrigem) recebe confOrigem "tela". Nada é bloqueado.
//    Parte que já estava confirmada e chega de novo sem o carimbo (tela que não recebeu o carimbo de volta) continua com o carimbo guardado.
// Lote de correção do servidor (opc.correcaoServidor) não passa por aqui. Devolve [{chave, velha, motivo}]: a rota devolve essas chaves para a tela.
const CAMPOS_CONF = ["confPor", "confEm", "confTs", "confOrigem", "confObs", "conc"];
const tam = (v) => (Array.isArray(v) ? v.length : 0);
const vazio = (v) => v === undefined || v === null || v === "";
const marcaConc = (q) => (objeto(q.conc) ? q.conc.em || q.conc.titulo || "" : "");
const carimbado = (q) => !!(q.confEm || q.confTs || q.confPor || marcaConc(q));
const temComprovante = (q) => objeto(q.comprovante) && !!(q.comprovante.url || q.comprovante.nome || q.comprovante.dados || q.comprovante.key);
// a parte que chegou CONHECE a confirmação guardada: mesma hora, mesma conciliação ou, sem hora nenhuma, mesmo responsável
const conhece = (g, n) => {
  if (!objeto(n)) return false;
  const ge = g.confEm || g.confTs, gc = marcaConc(g);
  if (ge && (n.confEm || n.confTs) === ge) return true;
  if (gc && marcaConc(n) === gc) return true;
  return !ge && !gc && !!g.confPor && n.confPor === g.confPor;
};
const mesmaLinha = (g, n) => objeto(n) && (g.pid || n.pid ? g.pid === n.pid : (g.tipo || "") === (n.tipo || "") && (g.forma || "") === (n.forma || "")) && centavos(g.valor) === centavos(n.valor);
export function protegerConfirmados(guardado, novo, chaves, opc) {
  const o = opc || {}, mexidas = [], lista = chaves || [], velhos = new Set();
  if (o.correcaoServidor) return mexidas;
  const agora = o.agora || Date.now(), por = String(o.por || "");
  // 1) pedido direcionado não volta para a fila sem Reabrir
  lista.forEach((k) => {
    const g = guardado[k], n = novo[k];
    if (!/^dp_/.test(k) || !objeto(g) || !objeto(n) || g.status !== "direcionado" || !g.confirmadoEm || n.status !== "fila") return;
    if (Number(n.filaDesde) > (Number(g.filaDesde) || 0) || tam(n.historico) > tam(g.historico)) return;
    novo[k] = g; velhos.add(k);
    mexidas.push({ chave: k, velha: true, motivo: "pedido direcionado voltava para a fila sem Reabrir" });
  });
  // ação de propósito, nesta gravação, no pedido do Direcionar ligado à linha i do lançamento
  const acaoNaLinha = (k, lf, gl, i) => lista.some((dk) => {
    if (!/^dp_/.test(dk) || velhos.has(dk)) return false;
    const dg = guardado[dk], dn = novo[dk], d = objeto(dn) ? dn : dg;
    if (!objeto(d) || !((lf.internoId && d.internoId === lf.internoId) || (d.kitId && (lf.pedidoRep === d.kitId || k === "lf_LFR_P" + d.kitId)))) return false;
    if (d.pid ? gl.pid !== d.pid : Array.isArray(d.linhas) && d.linhas.indexOf(i) < 0) return false;
    if (!objeto(dn)) return true;
    const a = objeto(dg) ? dg : {};
    return Number(dn.filaDesde) > (Number(a.filaDesde) || 0) || tam(dn.historico) > tam(a.historico) || (a.status !== "direcionado" && dn.status === "direcionado");
  });
  lista.forEach((k) => {
    const n0 = novo[k];
    if (!/^lf_/.test(k) || !objeto(n0) || n0._apagado || !Array.isArray(n0.linhas)) return;
    const g = objeto(guardado[k]) && Array.isArray(guardado[k].linhas) ? guardado[k] : null, linhas = n0.linhas.slice();
    let velha = false, mudou = false;
    // 2) confirmação guardada que a cópia que chegou não conhece
    if (g) g.linhas.forEach((gl, i) => {
      if (!objeto(gl) || !Array.isArray(gl.partes)) return;
      const j = gl.pid ? linhas.findIndex((x) => objeto(x) && x.pid === gl.pid) : i, nl = linhas[j];
      if (!mesmaLinha(gl, nl)) return;
      const ps = Array.isArray(nl.partes) ? nl.partes : [];
      // perdida = parte confirmada e carimbada que não aparece no que chegou (nem com o carimbo, nem confirmada sem carimbo com o mesmo valor)
      const perdida = gl.partes.some((q) => objeto(q) && q.ok === true && carimbado(q) && !ps.some((x) => conhece(q, x)) && !ps.some((x) => objeto(x) && x.ok === true && !carimbado(x) && centavos(x.valor) === centavos(q.valor)));
      if (!perdida || acaoNaLinha(k, g, gl, i)) return;
      linhas[j] = gl; velha = true; mudou = true;
    });
    // 2b) conta definida pelo Direcionar: cópia velha da tela do atendimento (linha ainda sem conta) não apaga a conta (Lucas, 09/12/2026)
    let contaVolta = false;
    if (g) g.linhas.forEach((gl, i) => {
      if (!objeto(gl) || gl.enviada !== true || !/^Direcionar/.test(String(gl.auto || "")) || !Array.isArray(gl.partes) || !gl.partes.some((q) => objeto(q) && !vazio(q.descricao))) return;
      const j = gl.pid ? linhas.findIndex((x) => objeto(x) && x.pid === gl.pid) : i, nl = linhas[j];
      if (!mesmaLinha(gl, nl) || nl === gl || nl.enviada === true || nl.alterado === true || !vazio(nl.auto)) return;
      const ps = Array.isArray(nl.partes) ? nl.partes : [];
      if (ps.some((x) => objeto(x) && (!vazio(x.descricao) || x.ok === true || temComprovante(x)))) return;
      if (acaoNaLinha(k, g, gl, i)) return;
      linhas[j] = gl; velha = true; mudou = true; contaVolta = true;
    });
    // 3) carimbo de quem confirmou
    linhas.forEach((nl, j) => {
      if (!objeto(nl) || !Array.isArray(nl.partes) || !nl.partes.some((q) => objeto(q) && q.ok === true)) return;
      let gl = g ? (nl.pid ? g.linhas.find((x) => objeto(x) && x.pid === nl.pid) : g.linhas[j]) : null;
      if (gl === nl) return;
      if (g && !nl.pid && !(objeto(gl) && mesmaLinha(gl, nl))) gl = g.linhas.find((x) => objeto(x) && !x.pid && mesmaLinha(x, nl));
      const gps = objeto(gl) && mesmaLinha(gl, nl) && Array.isArray(gl.partes) ? gl.partes : [];
      let trocou = false;
      const partes = nl.partes.map((q, x) => {
        if (!objeto(q) || q.ok !== true) return q;
        const gq = objeto(gps[x]) && centavos(gps[x].valor) === centavos(q.valor) ? gps[x] : null, a = gq && gq.ok === true ? gq : null, c = {};
        if (a) { if (!carimbado(q) || conhece(a, q)) CAMPOS_CONF.forEach((f) => { if (vazio(q[f]) && !vazio(a[f])) c[f] = a[f]; }); }
        else {
          // confirmação nova. Carimbo herdado de uma confirmação desfeita (a tela só troca ok) não vale: entra quem confirmou agora
          const conc = !!marcaConc(q) && !(gq && marcaConc(gq) === marcaConc(q)), herdado = !!gq && carimbado(gq) && conhece(gq, q);
          if ((!q.confPor || herdado) && !conc && por) c.confPor = por;
          if (((!q.confEm && !q.confTs) || herdado) && !conc) c.confEm = agora;
          if (!conc && !temComprovante(q) && !q.confOrigem) c.confOrigem = "tela";
        }
        if (!Object.keys(c).length) return q;
        trocou = true; return Object.assign({}, q, c);
      });
      if (trocou) { linhas[j] = Object.assign({}, nl, { partes }); mudou = true; }
    });
    if (!mudou) return;
    const v = Object.assign({}, n0, { linhas });
    if (velha) {
      ["finalizado", "etapaComprovantes"].forEach((f) => { if (g[f] === true && v[f] !== true) v[f] = true; });
      if (g.finalizadoTs && !v.finalizadoTs) v.finalizadoTs = g.finalizadoTs;
      if (g.conferido === true && v.conferido !== true && v.finalizado === true && linhas.every(objeto) && lancamentoConferido(linhas)) { v.conferido = true; if (g.conferidoPor) v.conferidoPor = g.conferidoPor; }
    }
    novo[k] = v;
    mexidas.push({ chave: k, velha, motivo: velha ? (contaVolta ? "cópia velha apagava a conta definida pelo Direcionar" : "cópia velha desfazia pagamento confirmado") : "confirmação carimbada" });
  });
  return mexidas;
}
