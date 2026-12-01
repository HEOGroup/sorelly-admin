// Sorelly Admin · kits novos Curitiba — lib/bridge-montagem.js
//
// Ponte de protótipo entre os dois apps: ainda não existe backend, cada um
// guarda seu próprio estado no localStorage do navegador. Direcionar um kit
// novo pra representante aqui escreve direto na lista `novas` que o admin de
// montagem (Kits → Kits novos, e o app da representante) já lê e sabe tratar
// (aceitar, recusar, colocar na listagem). Quando existir uma API de verdade
// ligando cadastro e montagem, isso vira uma chamada normal em vez de mexer
// no localStorage do outro app.
//
// Precisa bater com a chave e o formato de `novas` em
// @/apps/montagem/state/store.js (CHAVE) e domain/representantes.js (NOVAS0).
import { MESES } from "@/apps/kits-novos/lib/datas";
import { apiAtiva, chamar, token } from "@/apps/montagem/lib/api";
import { lerEstado, ponteViva, textoDoEstado } from "@/apps/montagem/lib/estado-comprimido";
const CHAVE_MONTAGEM = "sorelly_montagem_v9";
// conta "só no banco" (25/11/2026): sem cópia no navegador, lê o estado aberto do sistema (ponte viva) e grava nele; nas outras contas, a cópia do navegador como antes
function lerMontagem() {
  var v = ponteViva(); if (v) { var x = v.ler(); return x ? Object.assign({}, x) : null; }
  var raw = localStorage.getItem(CHAVE_MONTAGEM); return raw ? lerEstado(raw) : null;
}
function gravarViva(s, chaves) {
  var v = ponteViva(); if (!v) return false;
  var o = {}; chaves.forEach(function (k) { o[k] = s[k]; }); v.gravar(o); cacheResp.em = 0; return true;
}

/** Com servidor ligado, o kit vai para o módulo "kn" (uma chave por kit): assim chega no app da representante em qualquer aparelho, não só neste navegador. */
function enviarKitAoServidor(item) {
  try {
    if (!apiAtiva() || !token()) return;
    var chaves = {}; chaves["k_" + item.id] = item;
    chamar("PUT", "/estado/kn", { chaves: chaves }).catch(function () { /* sem rede: o kit continua salvo neste navegador */ });
  } catch (x) { /* sem servidor */ }
}

function hojeCurto() {
  var d = new Date();
  return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0");
}

/** Direciona um kit novo (já liberado) pra uma representante no app de montagem. */
export function direcionarParaRepresentante(c, rep) {
  var id = "KN" + c.id;
  var item = itemDoKit(c, rep);   // expositor vem da observação do kit (antes ia sempre "sem expositor")
  enviarKitAoServidor(item);
  try {
    var s = lerMontagem();
    if (!s || s.v !== 4) return apiAtiva();
    var novas = (s.novas || []).filter(function (n) { return n.id !== id; });
    novas.unshift(item);
    s.novas = novas;
    var kn = Object.assign({}, s.kn); kn["k_" + id] = item; s.kn = kn;
    if (gravarViva(s, ["novas", "kn"])) return true;
    localStorage.setItem(CHAVE_MONTAGEM, textoDoEstado(s));
    return true;
  } catch (x) {
    return apiAtiva();
  }
}

// ── App REAL da representante (05/11/2026): resposta dela no quadro e quadro → app ──
// O servidor (src/server/app-rep/sincronizar.js) grava a resposta do app no kit do módulo kn (agendamentoApp, recusasApp, status "na listagem")
// e o navegador guarda o kn no app de montagem. Aqui o quadro lê isso, sem ler o estado inteiro a cada cartão (cache de 5 s).
var cacheResp = { em: 0, mapa: {} };
/** {idDoCartão: {tipo:"agendado"|"na listagem"|"recusado", data, periodo, motivo, rep}} das respostas dadas no app. */
export function respostasDoApp() {
  if (Date.now() - cacheResp.em < 5000) return cacheResp.mapa;
  var mapa = {};
  try {
    var s = lerMontagem();
    Object.keys((s && s.kn) || {}).forEach(function (k) {
      var it = s.kn[k]; if (!it || !it.id || String(it.id).indexOf("KN") !== 0) return;
      var id = String(it.id).slice(2), rec = (it.recusasApp || [])[(it.recusasApp || []).length - 1];
      if (it.status === "aguardando" && rec) mapa[id] = { tipo: "recusado", motivo: rec.motivo || "", rep: rec.rep, data: rec.iso };
      else if (it.status === "na listagem") mapa[id] = { tipo: "na listagem", data: it.agendamentoApp && it.agendamentoApp.data, periodo: it.agendamentoApp && it.agendamentoApp.periodo };
      else if (it.agendamentoApp && it.agendamentoApp.data) mapa[id] = { tipo: "agendado", data: it.agendamentoApp.data, periodo: it.agendamentoApp.periodo };
    });
  } catch (x) { /* sem estado do app de montagem */ }
  cacheResp = { em: Date.now(), mapa: mapa };
  return mapa;
}

/** O quadro mudou um kit que já foi para o app: entregue, cancelado, voltou para Liberado ou excluído = sai do app da representante.
 *  c = o kit (ou só o id, jeito antigo). 25/11/2026: com o kit em mãos o aviso vai direto ao servidor (módulo kn), em qualquer computador; antes só
 *  funcionava no navegador que tinha a Montagem aberta. Kit que nunca foi solicitado (sem data em sol) nunca esteve no app: não manda nada. */
export function situacaoNoApp(c, situacao) {
  var kit = c && typeof c === "object" ? c : null, cId = kit ? kit.id : c, id = "KN" + cId;
  var mudanca = situacao === "entregue" ? { status: "entregue" } : { status: "aguardando", rep: null, repCod: null, saiuDoApp: situacao };
  var atual = null;
  try {
    var s = lerMontagem();
    if (s && s.v === 4) {
      var kn = Object.assign({}, s.kn); atual = kn["k_" + id] || (s.novas || []).find(function (n) { return n.id === id; }) || null;
      if (atual) {
        var novoLocal = Object.assign({}, atual, mudanca);
        kn["k_" + id] = novoLocal; s.kn = kn;
        s.novas = (s.novas || []).map(function (n) { return n.id === id ? novoLocal : n; });
        if (gravarViva(s, ["novas", "kn"])) { enviarKitAoServidor(Object.assign({}, atual, mudanca)); return; }
        localStorage.setItem(CHAVE_MONTAGEM, textoDoEstado(s));
        cacheResp.em = 0;
      }
    }
  } catch (x) { /* sem estado do app de montagem neste navegador: segue pelo servidor */ }
  if (atual) { enviarKitAoServidor(Object.assign({}, atual, mudanca)); return; }
  if (kit && kit.sol) enviarKitAoServidor(Object.assign(itemDoKit(kit, kit.rep), mudanca));
}

/** Item do módulo kn (o que vai para o app da representante) a partir do kit novo. */
function itemDoKit(c, rep) {
  var cod = codigoDaRep(rep);
  return { id: "KN" + c.id, nome: c.nome, cidade: c.cid || "", bairro: c.bai || "", valor: c.val || 0, expositor: !!(c.obs && /EXPOSITOR/i.test(c.obs)), rep: rep, repCod: cod || undefined, status: "direcionada", cadastro: hojeCurto() };
}

/** Código do vendedor (Agendamento) da representante escolhida, só quando o NOME INTEIRO (ou apelido) bate com UMA representante ativa. O kit passa a guardar o código (repCod); o nome fica só para mostrar.
 *  Nome que serve a mais de uma (Jessica, Leticia) ou sem cadastro devolve "": nunca se chuta código (o servidor avisa em Pendências e a Michele direciona de novo com o nome completo). */
export function codigoDaRep(nome) {
  try {
    var s = lerMontagem(), semAc = function (t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); }, n = semAc(nome);
    var reps = ((s && s.agend && s.agend.config && s.agend.config.representantes) || []).filter(function (r) { return r && r.codigo && r.ativo !== false; });
    var ach = reps.filter(function (r) { return [r.nome].concat(r.apelidos || []).some(function (x) { return semAc(x) === n; }); });
    return n && ach.length === 1 ? String(ach[0].codigo) : "";
  } catch (x) { return ""; }
}

/** Nome da opção "Sorelly" na lista de representantes: o kit vai para a lista da Tamara (Atendimento interno › Revendedoras). */
export const REP_SORELLY = "Sorelly (atendimento interno)";

/** Kit novo direcionado para a Sorelly: entra na lista de Revendedoras internas como "A contatar", com a marca Kit novo. */
export function direcionarParaSorelly(c) {
  try {
    var s = lerMontagem();
    if (!s || s.v !== 4) return false;
    var chave = function (t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };
    var marca = { id: "KN" + c.id, valor: c.val || 0, desde: new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) };
    var lista = (s.revInternas || []).map(function (r) { return Object.assign({}, r); }), ja = lista.find(function (r) { return chave(r.nome) === chave(c.nome); });
    if (ja) { ja.kitNovo = marca; }
    else {
      var h = { data: null, venda: null, acerto: null };
      lista.unshift({ id: "KN" + c.id, nome: c.nome, ciclo: 30, proximoManual: null, proximoDm: null, situacao: "contatar", agend: null, internoId: null, hist: [h, h, h],
        contatos: c.tel ? [{ nome: "WhatsApp da revendedora", fone: c.tel }] : [], prata: false, devmaster: "", cidade: c.cid || "", obs: "", registro: [], conds: [], kitNovo: marca });
    }
    s.revInternas = lista;
    if (gravarViva(s, ["revInternas"])) return true;
    localStorage.setItem(CHAVE_MONTAGEM, textoDoEstado(s));
    return true;
  } catch (x) { return false; }
}

/** true se o app de montagem já tem estado salvo neste navegador (pra avisar quando a ponte não vai funcionar). */
export function montagemDisponivel() {
  try { return !!ponteViva() || !!localStorage.getItem(CHAVE_MONTAGEM); } catch (x) { return false; }
}

export { CHAVE_MONTAGEM };

/** Revendedoras de cada representante, lidas do AGENDAMENTO do app de montagem (a cota do mês atual; sem ela, a do último mês que tiver). {nomeCompleto: quantidade}; vazio se não der para ler. */
export function revendedorasPorRep() {
  try {
    var s = lerMontagem(), ag = s && s.agend; if (!ag || !ag.config) return {};
    var h = new Date(), ym = h.getFullYear() + "-" + String(h.getMonth() + 1).padStart(2, "0"), meses = Object.keys(ag.cotas || {}).sort();
    var cotas = (ag.cotas || {})[ym] || (ag.cotas || {})[meses[meses.length - 1]] || {}, out = {};
    (ag.config.representantes || []).forEach(function (r) { if (cotas[r.id] > 0) out[r.nome] = cotas[r.id]; });
    return out;
  } catch (x) { return {}; }
}

/** Hoje no fuso de São Paulo, "YYYY-MM-DD". */
function hojeIsoSP() { return new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }); }

/** Recusas lidas do app de montagem (lista crua, mais nova primeiro); vazio se não houver. */
export function listaRecusas() {
  try {
    var s = lerMontagem();
    return ((s && s.recusas) || []).filter(function (r) { return r && r.rep; });
  } catch (x) { return []; }
}

/** Recusa por WhatsApp: mesmos efeitos do reducer do montagem (RECUSAR_NOVA). Devolve {bloqueou, total, limite} ou null se a ponte não funcionar. */
export function registrarRecusa(o) {
  try {
    var s = lerMontagem();
    if (!s || s.v !== 4) return null;
    var id = o.id ? "KN" + o.id : null;
    var d = new Date();
    var rec = [{ rep: o.rep, rev: o.rev, data: String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0"), iso: hojeIsoSP(), motivo: o.motivo || "Recusou" }].concat(s.recusas || []);
    var total = rec.filter(function (x) { return x.rep === o.rep; }).length;
    var limite = (s.cfg && s.cfg.recusasBloqueio) || 2;
    var bl = Object.assign({}, s.bloqueioNovas);
    var bloqueou = total >= limite && !bl[o.rep];
    if (bloqueou) bl[o.rep] = true;
    s.recusas = rec;
    s.bloqueioNovas = bl;
    s.novas = (s.novas || []).map(function (n) {
      if (!((id && n.id === id) || (!id && n.nome === o.rev))) return n;
      return Object.assign({}, n, { status: "aguardando", rep: null, repCod: null, recusadaPor: (n.recusadaPor || []).concat([o.rep]) });
    });
    if (id) { var kr = s.novas.find(function (n) { return n.id === id; }); if (kr) { enviarKitAoServidor(kr); var kn2 = Object.assign({}, s.kn); kn2["k_" + id] = kr; s.kn = kn2; } }
    if (gravarViva(s, ["recusas", "bloqueioNovas", "novas", "kn"])) return { bloqueou: bloqueou, total: total, limite: limite };
    localStorage.setItem(CHAVE_MONTAGEM, textoDoEstado(s));
    return { bloqueou: bloqueou, total: total, limite: limite };
  } catch (x) {
    return null;
  }
}

/** Mês (nome, como no filtro) de uma recusa; "" se for antiga, sem `iso`. */
function mesDaRecusa(r) { return r.iso ? MESES[+r.iso.split("-")[1] - 1] : ""; }

/** Recusas por representante ({nome: quantidade}). Com `mes`, só conta as que têm `iso` daquele mês; sem `mes` conta todas. */
export function recusasPorRep(mes) {
  var o = {};
  listaRecusas().forEach(function (r) {
    if (mes && mesDaRecusa(r) !== mes) return;
    o[r.rep] = (o[r.rep] || 0) + 1;
  });
  return o;
}

/** Lista das recusas de uma representante, respeitando o mês (mesma regra de recusasPorRep). */
export function recusasDaRep(rep, mes) {
  return listaRecusas().filter(function (r) { return r.rep === rep && (!mes || mesDaRecusa(r) === mes); });
}
