// Sorelly Admin · montagem — domain/pedidos-substituidos.js
// PEDIDOS SUBSTITUÍDOS (20/12/2026, rodada DIRECIONAR). Peça PURA: não lê banco, não grava, não usa relógio (a hora entra por parâmetro).
// Problema: a representante pede um Pix, troca o valor e pede outro. O pedido antigo fica ativo no Direcionar, sem linha no lançamento do acerto.
// Ele volta para a fila ou aparece como Confirmado junto com o acerto. Aqui: (1) composição de cada acerto; (2) candidatos a "substituído" COM a evidência;
// (3) o que impede; (4) plano reversível por pedido (cancelamento LÓGICO, nunca apaga); (5) transação usada mais de uma vez.
// Regras: "sem comprovante" sozinho NÃO é duplicado. Só é candidato com histórico de substituição ou evidência inequívoca.
// Dois pagamentos parciais legítimos têm, cada um, a sua linha no lançamento: nunca são candidatos.
// O plano só mexe no pedido (dp_) e no registro de edição do lançamento (edAcerto). Nunca mexe em linha, parte, valor, venda, comissão, desconto nem em parte conciliada.
// Entrada: o conteúdo do módulo pag ({lf_<id>: lançamento, dp_<id>: pedido}). Tela: use pagDaTela(s).
import { compValido } from "@/apps/montagem/domain/etapa-fila";
import { estadoPartes } from "@/apps/montagem/domain/posicao-fornecedor";

var cent = function(v){ return Math.round((Number(v) || 0) * 100); };
var copia = function(v){ return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); };   // performance-ok: peça de ensaio e de script (roda fora da tela, uma vez por operação); a cópia profunda guarda o "antes" de cada item para o desfazer
var objeto = function(x){ return !!x && typeof x === "object" && !Array.isArray(x); };
// texto canônico (chaves em ordem) e assinatura curta: a pré-condição de cada ação do plano
function canon(v){
  if(v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v);
  if(Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  return "{" + Object.keys(v).filter(function(k){ return v[k] !== undefined; }).sort().map(function(k){ return JSON.stringify(k) + ":" + canon(v[k]); }).join(",") + "}";
}
function assinatura(v){
  var t = canon(v), a = 0x811c9dc5, b = 5381, i, c;
  for(i = 0; i < t.length; i++){ c = t.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = (Math.imul(b, 33) + c) >>> 0; }
  return ("0000000" + a.toString(16)).slice(-8) + ("0000000" + b.toString(16)).slice(-8) + ":" + t.length;
}

var ATIVO = {fila:1, direcionado:1, agendamento:1};
var vivos = function(l){ return (l || []).filter(function(z){ return z && !z.estornadoEm && !z.desfeitaEm; }); };
var ehPag = function(q){ return !!q && (q.tipo === "pagamento" || q.tipo === "brinde") && !q.isento && !q.desconto; };
var conciliada = function(p){ return !!p && !!(p.conc || p.extrato || p.lote || p.verificacaoBancaria); };
// identidade do arquivo do comprovante: o código do arquivo no servidor (ar_...) ou, sem ele, o nome
function arquivoDe(c){
  if(!objeto(c)) return "";
  var u = String(c.url || c.key || c.anexoKey || "").trim();
  if(/\/api\/arquivo\//.test(u)) return u.split("/").pop();
  return u && u.indexOf("data:") !== 0 ? u : "";
}
var nomeDe = function(c){ return objeto(c) ? String(c.nome || "").trim() : ""; };
// dois comprovantes são o MESMO arquivo: mesmo código no servidor; sem código de um dos lados, mesmo nome (não vazio)
function mesmoArquivo(a, b){
  var ua = arquivoDe(a), ub = arquivoDe(b);
  if(ua && ub) return ua === ub;
  var na = nomeDe(a), nb = nomeDe(b);
  return !!na && na === nb;
}

/** Estado da tela (s.lancFin, s.dp.pix) no formato do módulo pag. */
export function pagDaTela(s){
  var pag = {};
  ((s && s.lancFin) || []).forEach(function(l){ if(l && l.id) pag["lf_" + l.id] = l; });
  ((s && s.dp && s.dp.pix) || []).forEach(function(x){ if(x && x.id) pag["dp_" + x.id] = x; });
  return pag;
}

function ler(pag){
  var lfs = [], dps = [];
  Object.keys(pag || {}).forEach(function(k){
    var v = pag[k]; if(!objeto(v) || v._apagado) return;
    if(/^lf_/.test(k) && Array.isArray(v.linhas) && !v.cancelado && !v.demo) lfs.push({k:k, v:v});
    else if(/^dp_/.test(k) && v.id && !v.demo && !v.exemplo && !/^pexemplo/.test(String(v.pid || ""))) dps.push({k:k, v:v});
  });
  return {lfs:lfs, dps:dps};
}
// o lançamento do acerto de um pedido: a MESMA ligação da tela (pages/DirecionarPix.js, lfEt). Lançamento "espelho" não conta.
function lfDoPedido(x, lfs){
  var c = lfs.filter(function(l){ var q = l.v; if(q.espelhoDe) return false;
    return x.internoId ? q.internoId === x.internoId : (x.origem === "rep" && !!x.kitId && (q.id === "LFR_P" + x.kitId || q.id === "LFR_" + x.kitId || q.repAcertoId === x.kitId)); });
  return c[0] || null;
}
var chaveAcerto = function(x){ return x.origem === "rep" && x.kitId ? "K" + x.kitId : x.internoId ? "I" + x.internoId : "P" + x.id; };
// posições das linhas do lançamento que são deste pedido: representante pelo código (pid); atendimento interno pelas posições gravadas no pedido
function linhasDoPedido(x, lf){
  if(!lf) return [];
  var out = [];
  if(x.pid){ lf.linhas.forEach(function(q, i){ if(objeto(q) && q.pid === x.pid) out.push(i); }); return out; }
  if(x.internoId && Array.isArray(x.linhas)) x.linhas.forEach(function(i){ if(objeto(lf.linhas[i])) out.push(i); });
  return out;
}

/**
 * COMPOSIÇÃO de cada acerto: devido, partes do lançamento, pedidos, comprovados e pendentes (tudo em centavos).
 * Devolve [{chave, lfChave, lfId, conferido, devidoCent, outrosCent, linhasCent, cobertoCent, confirmadoCent, pendenteCent, pedidosAtivosCent, diferencaCent, partes, pedidos}].
 *  devidoCent  = "A pagar" do acerto: o MAIOR entre os pedidos ativos (o pedido só da diferença do brinde leva um "a pagar" menor) + dívida anterior (0 = desconhecido);
 *  outrosCent  = pagamentos do acerto que não passam pelo lançamento (dinheiro da representante, por exemplo): só o que NÃO tem linha de mesmo valor no lançamento;
 *  brindeCent  = linhas de diferença do brinde (obrigação à parte: não entra no "a pagar");
 *  cobertoCent = partes confirmadas ou com comprovante válido + outrosCent;   diferencaCent = (linhas de pagamento + outrosCent) − devidoCent (positivo = soma passa do devido).
 */
export function composicaoPorAcerto(pag){
  var E = ler(pag), grupos = {}, ordem = [];
  E.dps.forEach(function(d){
    var ch = chaveAcerto(d.v), g = grupos[ch];
    if(!g){ g = grupos[ch] = {chave:ch, itens:[], lf:lfDoPedido(d.v, E.lfs)}; ordem.push(ch); }
    g.itens.push(d);
  });
  return ordem.map(function(ch){
    var g = grupos[ch], lf = g.lf ? g.lf.v : null, partes = [];
    if(lf) lf.linhas.forEach(function(q, li){
      if(!objeto(q) || q.tipo === "venda") return;
      var paga = ehPag(q), inc = "";
      (q.partes || []).forEach(function(p, pj){ if(!objeto(p)) return;
        partes.push({li:li, pj:pj, pid:q.pid || "", forma:q.forma || "", valorCent:cent(p.valor), paga:paga, brinde:q.tipo === "brinde", ok:!!p.ok, comprovante:compValido(p.comprovante, inc) ? (arquivoDe(p.comprovante) || nomeDe(p.comprovante)) : "", conciliada:conciliada(p)}); });
      if(paga && !(q.partes || []).length) partes.push({li:li, pj:-1, pid:q.pid || "", forma:q.forma || "", valorCent:cent(q.valor), paga:true, ok:false, comprovante:"", conciliada:false});
    });
    var pagas = partes.filter(function(p){ return p.paga; });
    var ativos = g.itens.filter(function(d){ return ATIVO[d.v.status]; }).sort(function(a, b){ return (b.v.recebidoEm || 0) - (a.v.recebidoEm || 0); });
    var comAP = function(l){ return l.filter(function(d){ return Number(d.v.aPagar) > 0; }).sort(function(a, b){ return Number(b.v.aPagar) - Number(a.v.aPagar); })[0] || null; };
    var ref = comAP(ativos) || comAP(g.itens);
    var pidsDoGrupo = {}; g.itens.forEach(function(d){ if(d.v.pid) pidsDoGrupo[d.v.pid] = 1; }); pagas.forEach(function(p){ if(p.pid) pidsDoGrupo[p.pid] = 1; });
    // "pagos" do pedido da representante: o que ela recebeu por fora do lançamento (dinheiro...). O que tem pid já está no lançamento ou em outro pedido: não soma de novo. No atendimento interno o lançamento já tem todas as linhas.
    // 20/12/2026: "pagos" é a lista do que já estava pago quando o pedido foi feito e repete pagamentos que têm linha (link, cartão). Cada linha de pagamento "consome" um pago do mesmo valor; só a sobra é "por fora".
    var totLinha = {}; if(lf) lf.linhas.forEach(function(q){ if(objeto(q) && ehPag(q) && q.tipo !== "brinde"){ var c0 = cent(q.valor); totLinha[c0] = (totLinha[c0] || 0) + 1; } });
    var outros = ref && ref.v.origem === "rep" ? (ref.v.pagos || []).filter(function(p){ if(!objeto(p) || (p.pid && pidsDoGrupo[p.pid]) || p.pagId) return false; var c1 = cent(p.valor); if(totLinha[c1] > 0){ totLinha[c1]--; return false; } return true; }) : [];
    var soma = function(l, f){ return l.reduce(function(t, p){ return t + (f(p) ? p.valorCent : 0); }, 0); };
    var outrosCent = outros.reduce(function(t, p){ return t + cent(p.valor); }, 0), linhasCent = soma(pagas, function(){ return true; }), brindeCent = soma(pagas, function(p){ return p.brinde; });
    var devidoCent = ref ? cent(ref.v.aPagar) + ativos.reduce(function(t, d){ return t + cent(d.v.divida); }, 0) : cent(lf && lf.aPagar);
    var pedidos = g.itens.map(function(d){
      var x = d.v, ls = linhasDoPedido(x, lf), pts = pagas.filter(function(p){ return ls.indexOf(p.li) >= 0; });
      return {chave:d.k, id:x.id, pid:x.pid || "", internoId:x.internoId || "", origem:x.origem || "", status:x.status || "", ativo:!!ATIVO[x.status], valorCent:cent(x.valor), recebidoEm:x.recebidoEm || 0,
        linhas:ls, temLinha:ls.length > 0, partes:pts.length, comprovante:compValido(x.comprovante, x.comprovanteIncorreto ? x.comprovanteIncorreto.nome : "") ? nomeDe(x.comprovante) || arquivoDe(x.comprovante) : "",
        comprovado:pts.length > 0 && pts.every(function(p){ return p.ok || !!p.comprovante; }), confirmado:pts.length > 0 && pts.every(function(p){ return p.ok; })};
    });
    return {chave:ch, lfChave:g.lf ? g.lf.k : "", lfId:lf ? lf.id : "", conferido:!!(lf && lf.conferido), finalizado:!!(lf && lf.finalizado),
      devidoCent:devidoCent, outrosCent:outrosCent, linhasCent:linhasCent, brindeCent:brindeCent,
      cobertoCent:soma(pagas, function(p){ return p.ok || !!p.comprovante; }) + outrosCent, confirmadoCent:soma(pagas, function(p){ return p.ok; }), pendenteCent:soma(pagas, function(p){ return !p.ok && !p.comprovante; }),
      pedidosAtivosCent:pedidos.reduce(function(t, p){ return t + (p.ativo ? p.valorCent : 0); }, 0), diferencaCent:devidoCent > 0 ? linhasCent - brindeCent + outrosCent - devidoCent : 0, partes:partes, pedidos:pedidos};
  });
}

var TXT_EVID = {
  retirado_na_edicao:"o código do pagamento está nos retirados da edição do acerto",
  linha_cancelada:"a linha deste pagamento foi cancelada com histórico no lançamento",
  juntado:"o pedido foi juntado a outro pedido (dois Pix viraram um)",
  duplicado:"o pedido já está marcado como repetido de outro",
  excluido:"o pagamento foi excluído do acerto por quem pediu",
  mesmo_comprovante:"sem linha no lançamento e com o MESMO arquivo de comprovante de outro pagamento do acerto",
  coberto_por_posterior:"sem linha no lançamento, sem comprovante próprio, e o devido está coberto por pagamento posterior comprovado"};
var TXT_IMP = {
  conciliacao:"parte com conciliação bancária, extrato ou baixa em lote", parte_confirmada:"parte já confirmada pelo Financeiro", recebimento:"recebimento registrado no pedido (pagamento já realizado)",
  parcelas:"pagamento parcelado", credito_isencao:"isenção, crédito ou fechamento pelo saldo no pedido", correcao:"valor corrigido com histórico", agrupado:"pedido principal de uma junção ou unificação",
  reserva_externa:"direcionado para fornecedor, prestador, representante ou família (reserva de saldo)", abatimento:"abatimento ligado em Negociações ou no Financeiro familiar",
  comprovante_proprio:"comprovante próprio, diferente dos outros pagamentos do acerto (pode ser pagamento real)", vinculo_link:"pedido de link (setor de links)", linha_com_conta:"a linha do pedido ainda existe no lançamento",
  nao_verificado:"pedido com conta definida e sem cadastro ou livros para conferir reserva, abatimento e vínculo externo"};

/**
 * DETECTOR. ctx: {destinos:[cp.destinos], lancPorOrigem:{"id#k":[lançamentos de Negociações]}, ledgerFF:{"id#k":[Pix da Família]}}.
 * FALHA FECHADA: pedido com conta definida (divisões) só é candidato quando o ctx traz os três (cadastro e os dois livros) e todo destino é conhecido; senão fica bloqueado ("nao_verificado").
 * Devolve {acertos, candidatos, bloqueados, suspeitos, alertas, resumo}. Cada item: {chave, pedidoId, acerto, lfChave, valorCent, evidencias:[{cod, tipo, txt, ref}], impedimentos:[{cod, txt}]}.
 *  candidatos = evidência (histórico ou inequívoca) e NENHUM impedimento: entram no plano.   bloqueados = evidência, mas algo impede: decisão humana.
 *  suspeitos  = pedido ativo sem linha no lançamento, sem evidência suficiente: nunca entra no plano.
 *  alertas    = falso_confirmado (pedido sem linha em acerto conferido), comprovante_tardio (comprovante que PROVADAMENTE chegou depois em pedido já substituído), comprovante_so_no_cancelado (arquivo guardado só no pedido cancelado, sem prova de quando chegou), linha_sem_pedido_ativo (linha pendente cujo pedido está cancelado), excedente (indicador).
 */
export function detectarSubstituidos(pag, ctx){
  var E = ler(pag), comp = composicaoPorAcerto(pag), cx = ctx || {};
  var tipoDestino = {}; (cx.destinos || []).forEach(function(d){ if(d && d.id) tipoDestino[d.id] = d.prestFamId ? "PRESTADOR_FAMILIA" : String(d.tipo || ""); });
  var porChave = {}; E.dps.forEach(function(d){ porChave[d.k] = d.v; });
  var lfPorChave = {}; E.lfs.forEach(function(l){ lfPorChave[l.k] = l.v; });
  var candidatos = [], bloqueados = [], suspeitos = [], alertas = [];
  comp.forEach(function(A){
    var lf = A.lfChave ? lfPorChave[A.lfChave] : null, doGrupo = A.pedidos.map(function(p){ return porChave[p.chave]; });
    var retirados = (lf && lf.edAcerto && lf.edAcerto.retirados) || {}, cancLf = (lf && lf.cancelados) || [];
    A.pedidos.forEach(function(P){
      var x = porChave[P.chave], ev = [], imp = [], add = function(l, cod, tipo, ref){ l.push(tipo ? {cod:cod, tipo:tipo, txt:TXT_EVID[cod], ref:ref || ""} : {cod:cod, txt:TXT_IMP[cod]}); };
      var compX = compValido(x.comprovante, x.comprovanteIncorreto ? x.comprovanteIncorreto.nome : "") ? x.comprovante : null;
      // comprovante deste pedido igual ao de OUTRO pagamento do acerto (parte de linha com outro código, ou outro pedido que tem linha)
      var gemeo = null;
      if(compX && lf){
        lf.linhas.forEach(function(q, li){ if(gemeo || !ehPag(q) || P.linhas.indexOf(li) >= 0) return; (q.partes || []).forEach(function(p){ if(!gemeo && objeto(p) && mesmoArquivo(compX, p.comprovante)) gemeo = "linha " + li + (q.pid ? " (" + q.pid + ")" : ""); }); });
        if(!gemeo) doGrupo.forEach(function(y, n){ if(!gemeo && y !== x && A.pedidos[n].temLinha && y.comprovante && mesmoArquivo(compX, y.comprovante)) gemeo = "pedido " + y.id; });
      }
      if(!P.ativo){
        // reenvio tardio: comprovante novo em pedido que já saiu por substituição (não volta para a fila; fica sinalizado para o Financeiro olhar)
        var saiuPorTroca = !!(x.substituido || x.juntadoA || x.duplicadoDe || x.excluidoDoAcerto || (x.pid && retirados[x.pid]));
        if(x.status === "cancelado" && saiuPorTroca && compX && !gemeo && !x.comprovanteMovidoPara){
          // tardio = PROVADO que chegou depois: arquivo diferente do que o pedido tinha ao ser substituído pelo plano, ou hora do comprovante depois do cancelamento. Sem essa prova é só "comprovante guardado no cancelado" (desconhecido não vira tardio).
          var depoisDoPlano = !!(x.substituido && !(x.substituido.comprovanteAntes && mesmoArquivo(compX, x.substituido.comprovanteAntes))), depoisPelaHora = Number(x.comprovanteEm) > 0 && Number(x.canceladoEm) > 0 && Number(x.comprovanteEm) > Number(x.canceladoEm);
          if(depoisDoPlano || depoisPelaHora) alertas.push({tipo:"comprovante_tardio", chave:P.chave, lfChave:A.lfChave, pedidoId:x.id, acerto:A.chave, valorCent:P.valorCent, txt:"Pedido substituído recebeu depois um comprovante que não está em nenhum outro pagamento do acerto: pode ser pagamento em dobro. Conferir antes de qualquer devolução."});
          else alertas.push({tipo:"comprovante_so_no_cancelado", chave:P.chave, lfChave:A.lfChave, pedidoId:x.id, acerto:A.chave, valorCent:P.valorCent, txt:"Pedido cancelado por troca guarda um comprovante cujo nome não está em nenhum outro pagamento do acerto. O arquivo fica preservado; conferir se é a mesma transação do pagamento que ficou."});
        }
        return;
      }
      // ---- evidências: histórico de substituição
      if(x.pid && retirados[x.pid]) add(ev, "retirado_na_edicao", "historico", String(retirados[x.pid]));
      if(x.pid && cancLf.some(function(q){ return objeto(q) && q.pid === x.pid; })) add(ev, "linha_cancelada", "historico");
      var juntadoEm = doGrupo.filter(function(y){ return y !== x && (y.juntados || []).some(function(j){ return j && (j.id === x.id || (x.pid && j.pid === x.pid)); }); })[0];
      if(x.juntadoA || juntadoEm) add(ev, "juntado", "historico", x.juntadoA || juntadoEm.id);
      if(x.duplicadoDe) add(ev, "duplicado", "historico", x.duplicadoDe);
      if(x.excluidoDoAcerto || x.pagamentoExcluido || doGrupo.some(function(y){ return y !== x && (y.pagosExcluidos || []).some(function(z){ return z && x.pid && z.pid === x.pid; }); })) add(ev, "excluido", "historico");
      // ---- evidências inequívocas (só para pedido SEM linha no lançamento que TEM outras linhas)
      var semLinha = !P.temLinha && !!lf && (x.pid ? lf.linhas.some(function(q){ return ehPag(q) && q.pid; }) : true);
      if(semLinha && gemeo) add(ev, "mesmo_comprovante", "inequivoca", gemeo);
      var posterior = A.pedidos.filter(function(Q){ return Q.chave !== P.chave && Q.ativo && Q.temLinha && Q.comprovado && Q.recebidoEm >= P.recebidoEm; })[0];
      if(semLinha && !compX && A.devidoCent > 0 && A.cobertoCent >= A.devidoCent && posterior) add(ev, "coberto_por_posterior", "inequivoca", posterior.id);
      // ---- o que impede
      var pts = []; P.linhas.forEach(function(li){ var q = lf.linhas[li]; if(ehPag(q)) (q.partes || []).forEach(function(p){ if(objeto(p)) pts.push(p); }); });
      if(pts.some(conciliada)) add(imp, "conciliacao");
      if(pts.some(function(p){ return !!p.ok; })) add(imp, "parte_confirmada");
      if(P.temLinha && !imp.length && pts.length) add(imp, "linha_com_conta");
      if(vivos(x.recebimentos).length) add(imp, "recebimento");
      if(Number(x.parcelas) > 1 || P.linhas.some(function(li){ return Number(lf.linhas[li].parcelas) > 1; })) add(imp, "parcelas");
      if(vivos(x.isencoes).length || x.fechadoPorSaldo || x.valorOriginal != null) add(imp, "credito_isencao");
      if(x.corr) add(imp, "correcao");
      if(x.uni || (x.juntados || []).length) add(imp, "agrupado");
      var divs = (x.divisoes || []).filter(function(d){ return d && Number(d.valor) > 0; });
      if(divs.some(function(d){ return /^(FORNECEDOR|PRESTADOR|REPRESENTANTE|FAMILIA|PRESTADOR_FAMILIA)$/.test(tipoDestino[d.destinoId] || ""); })) add(imp, "reserva_externa");
      if(divs.length && estadoPartes(divs, cx.lancPorOrigem || {}, x.id, {}, cx.ledgerFF || {}).some(function(p){ return p.livro !== "sem"; })) add(imp, "abatimento");
      if(divs.length && (!cx.destinos || !cx.lancPorOrigem || !cx.ledgerFF || divs.some(function(d){ return !(d.destinoId in tipoDestino); }))) add(imp, "nao_verificado");
      if(compX && !gemeo) add(imp, "comprovante_proprio");
      if(x.forma === "link" || (x.partes || []).some(function(z){ return z && z.forma === "link"; })) add(imp, "vinculo_link");
      var item = {chave:P.chave, pedidoId:x.id, pid:x.pid || "", acerto:A.chave, lfChave:A.lfChave, status:x.status, valorCent:P.valorCent, semLinha:semLinha, evidencias:ev, impedimentos:imp};
      if(semLinha && A.conferido) alertas.push({tipo:"falso_confirmado", chave:P.chave, lfChave:A.lfChave, pedidoId:x.id, acerto:A.chave, valorCent:P.valorCent, txt:"Pedido ativo sem linha no lançamento de um acerto já conferido: não herda o Confirmado."});
      if(ev.length && !imp.length) candidatos.push(item);
      else if(ev.length) bloqueados.push(item);
      else if(semLinha) suspeitos.push(item);
    });
    // o caso inverso do pedido sem linha: a linha do pagamento continua pendente no lançamento e TODO pedido daquele código está cancelado. O pagamento não aparece na fila do Direcionar.
    if(lf) lf.linhas.forEach(function(q, li){ if(!ehPag(q) || !q.pid) return;
      if((q.partes || []).length && q.partes.every(function(p){ return !objeto(p) || !!p.ok; })) return;
      var dosPid = doGrupo.filter(function(y){ return y.pid === q.pid; });
      if(dosPid.length && dosPid.every(function(y){ return y.status === "cancelado"; })) alertas.push({tipo:"linha_sem_pedido_ativo", lfChave:A.lfChave, acerto:A.chave, li:li, pid:q.pid, valorCent:cent(q.valor), txt:"Linha de pagamento pendente no lançamento cujo pedido está cancelado: não aparece na fila do Direcionar. Reabrir o pedido ou retirar a linha, com decisão humana."}); });
    if(A.diferencaCent > 0) alertas.push({tipo:"excedente", lfChave:A.lfChave, acerto:A.chave, valorCent:A.diferencaCent, txt:"Indicador a conferir: a soma dos pagamentos registrados passa do \"a pagar\" gravado no pedido (fotografia do momento do pedido). O devido não muda; a diferença segue a regra oficial de crédito."});
  });
  var conta = function(t){ return alertas.filter(function(a){ return a.tipo === t; }).length; }, acs = function(l){ var s = {}; l.forEach(function(i){ s[i.acerto] = 1; }); return Object.keys(s).length; };
  return {acertos:comp, candidatos:candidatos, bloqueados:bloqueados, suspeitos:suspeitos, alertas:alertas,
    resumo:{acertos:comp.length, acertosComSubstituido:acs(candidatos.concat(bloqueados)), candidatos:candidatos.length, bloqueados:bloqueados.length, suspeitos:suspeitos.length,
      pedidosSemLinha:candidatos.concat(bloqueados, suspeitos).filter(function(i){ return i.semLinha; }).length, falsoConfirmado:conta("falso_confirmado"), comprovanteTardio:conta("comprovante_tardio"), comprovanteSoNoCancelado:conta("comprovante_so_no_cancelado"), linhaSemPedidoAtivo:conta("linha_sem_pedido_ativo"), excedentes:conta("excedente")}};
}

/**
 * TRANSAÇÃO USADA MAIS DE UMA VEZ. leituras (opcional) = {arquivo: {txid, valorCent}}: com a leitura, arquivos diferentes da MESMA transação se juntam e o valor lido entra na conta.
 * Devolve [{chaveTx, arquivos, partes:[{lfChave, li, pj, valorCent, ok}], somaCent, lidoCent, acertos, situacao}].
 *  rateio = a soma das partes é o valor da transação (um recebimento só, dividido);   reutilizada = a soma passa do valor lido;   sem_leitura = sem valor lido para decidir;
 *  varios_comprovantes = a soma passa do valor lido, mas alguma parte tem outros arquivos juntados (o pagamento pode ter sido feito em mais de um Pix): não decide sozinho;   parcial = a soma fica abaixo do valor lido.
 *  Limite: só o comprovante principal de cada parte entra na conta; os arquivos juntados (extras) não são cruzados entre si.
 */
export function transacoesReutilizadas(pag, leituras){
  var E = ler(pag), L = leituras || {}, grupos = {}, ordem = [];
  E.lfs.forEach(function(l){ if(l.v.espelhoDe) return;
    l.v.linhas.forEach(function(q, li){ if(!ehPag(q)) return;
      (q.partes || []).forEach(function(p, pj){ if(!objeto(p) || !compValido(p.comprovante)) return;
        var arq = arquivoDe(p.comprovante); if(!arq) return;
        var tx = L[arq] && L[arq].txid ? "tx:" + String(L[arq].txid).replace(/\s/g, "") : "arq:" + arq, g = grupos[tx];
        if(!g){ g = grupos[tx] = {chaveTx:tx, arquivos:[], partes:[], lidoCent:0}; ordem.push(tx); }
        if(g.arquivos.indexOf(arq) < 0) g.arquivos.push(arq);
        if(L[arq] && Number(L[arq].valorCent) > 0) g.lidoCent = Number(L[arq].valorCent);
        g.partes.push({lfChave:l.k, li:li, pj:pj, valorCent:cent(p.valor), ok:!!p.ok, extras:(p.extras || []).filter(function(z){ return objeto(z) && (z.url || z.nome) && !mesmoArquivo(z, p.comprovante); }).length}); }); }); });
  return ordem.map(function(tx){ return grupos[tx]; }).filter(function(g){ return g.partes.length > 1; }).map(function(g){
    var soma = g.partes.reduce(function(t, p){ return t + p.valorCent; }, 0), acs = {}; g.partes.forEach(function(p){ acs[p.lfChave] = 1; });
    return {chaveTx:g.chaveTx, arquivos:g.arquivos, partes:g.partes, somaCent:soma, lidoCent:g.lidoCent, acertos:Object.keys(acs).length,
      situacao:!g.lidoCent ? "sem_leitura" : soma === g.lidoCent ? "rateio" : soma < g.lidoCent ? "parcial" : g.partes.some(function(p){ return p.extras > 0; }) ? "varios_comprovantes" : "reutilizada"}; });
}

// pré-condição do lançamento: tudo menos o registro de edição (edAcerto). Duas ações do mesmo acerto escrevem em edAcerto e não podem se invalidar; linha, parte, valor e conferido continuam travados.
function assinaturaLf(lf){ var semEd = Object.assign({}, lf); delete semEd.edAcerto; return assinatura(semEd); }
var MOTIVO = "Pedido antigo substituído: não tem linha no lançamento do acerto. Cancelado sem apagar; o histórico fica guardado.";
var reais = function(c){ return (c / 100).toFixed(2).replace(".", ","); };

/**
 * PLANO (só proposta; não muda nada). opc: {versao (versão do módulo lida), agora (ms), por (autor), ctx (o mesmo do detector)}.
 * Uma ação por pedido candidato: {id, tipo:"cancelar_logico", chave, lfChave, pedidoId, acerto, valorCent, evidencias, pre:{dp, lf (assinaturas), status}, efeito (texto), inverso (texto)}.
 */
export function planejar(pag, opc){
  var o = opc || {}, det = detectarSubstituidos(pag, o.ctx);
  var acoes = det.candidatos.map(function(c){
    var x = pag[c.chave], lf = c.lfChave ? pag[c.lfChave] : null;
    return {id:"SUB|" + c.chave, tipo:"cancelar_logico", chave:c.chave, lfChave:x.pid && lf ? c.lfChave : "", pedidoId:c.pedidoId, pid:c.pid, acerto:c.acerto, valorCent:c.valorCent, evidencias:c.evidencias,
      pre:{dp:assinatura(x), lf:x.pid && lf ? assinaturaLf(lf) : "", status:x.status},
      efeito:"Pedido " + c.pedidoId + " (R$ " + reais(c.valorCent) + ") passa a cancelado, com motivo, autor, hora e a situação anterior guardada. Divisões saem (a instrução antiga deixa de valer)." + (x.pid && lf ? " O código do pagamento entra nos retirados da edição do acerto (não volta por cópia velha)." : "") + " Linhas, partes, valores, venda, comissão e desconto não mudam.",
      inverso:"Restaurar o pedido" + (x.pid && lf ? " e o registro de edição do lançamento" : "") + " exatamente como estavam antes (cópia guardada na aplicação), se nada mudou depois."};
  });
  return {versao:o.versao == null ? null : o.versao, geradoEm:o.agora || 0, por:o.por || "", acoes:acoes, bloqueados:det.bloqueados, suspeitos:det.suspeitos, alertas:det.alertas, resumo:det.resumo};
}

/**
 * APLICAR sobre uma CÓPIA do estado (a entrada não muda). opc: {agora, por, versaoAtual, so:[ids]}.
 * Cada ação só entra se a pré-condição bate (assinatura do pedido e do lançamento iguais às do plano). Aplicar de novo não muda nada (já aplicada).
 * Devolve {pag, feitas:[id], puladas:[{id, motivo}], registro:[{id, itens:[{chave, antes, depois (assinatura)}]}]}. O registro é o inverso exato: guarde-o para desfazer.
 */
export function aplicar(pag, plano, opc){
  var o = opc || {}, novo = copia(pag), feitas = [], puladas = [], registro = [];
  var agora = o.agora || (plano && plano.geradoEm) || 0, por = o.por || (plano && plano.por) || "Plano de substituídos";
  if(plano && plano.versao != null && o.versaoAtual != null && o.exigirVersao && plano.versao !== o.versaoAtual) return {pag:novo, feitas:[], puladas:((plano.acoes) || []).map(function(a){ return {id:a.id, motivo:"versao_mudou"}; }), registro:[]};
  ((plano && plano.acoes) || []).forEach(function(a){
    if(o.so && o.so.indexOf(a.id) < 0) return;
    var x = novo[a.chave], lf = a.lfChave ? novo[a.lfChave] : null;
    if(!objeto(x)){ puladas.push({id:a.id, motivo:"pedido_nao_encontrado"}); return; }
    if(x.status === "cancelado" && x.substituido && x.substituido.planoId === a.id){ puladas.push({id:a.id, motivo:"ja_aplicada"}); return; }
    if(a.tipo !== "cancelar_logico"){ puladas.push({id:a.id, motivo:"acao_desconhecida"}); return; }
    if(assinatura(x) !== a.pre.dp || (a.lfChave && (!objeto(lf) || assinaturaLf(lf) !== a.pre.lf))){ puladas.push({id:a.id, motivo:"pre_condicao_mudou"}); return; }
    var itens = [{chave:a.chave, antes:copia(x)}], cods = (a.evidencias || []).map(function(e){ return e.cod; });
    var hist = {ts:agora, por:por, acao:"cancelou", antes:{valor:x.valor, status:x.status, divisoes:copia(x.divisoes || [])}, motivo:MOTIVO};
    var sub = {planoId:a.id, em:agora, por:por, evidencias:cods, statusAntes:x.status};
    if(objeto(x.comprovante)) sub.comprovanteAntes = copia(x.comprovante);
    novo[a.chave] = Object.assign({}, x, {status:"cancelado", canceladoEm:agora, canceladoPor:por, motivoCancelamento:MOTIVO, divisoes:[], substituido:sub, historico:(x.historico || []).concat([hist])});
    if(a.lfChave){
      itens.push({chave:a.lfChave, antes:copia(lf)});
      var ed = objeto(lf.edAcerto) ? lf.edAcerto : {}, ret = Object.assign({}, ed.retirados); ret[x.pid] = agora;
      novo[a.lfChave] = Object.assign({}, lf, {edAcerto:Object.assign({}, ed, {hist:(ed.hist || []).concat([{ts:agora, por:por, antes:[], resumo:["Retirado do acerto: " + reais(cent(x.valor)) + " (pedido antigo substituído, sem linha no lançamento)"]}]), retirados:ret})});
    }
    itens.forEach(function(i){ i.depois = assinatura(novo[i.chave]); });
    registro.push({id:a.id, itens:itens}); feitas.push(a.id);
  });
  return {pag:novo, feitas:feitas, puladas:puladas, registro:registro};
}

/**
 * DESFAZER (inverso exato). Só desfaz a ação cujos itens continuam como a aplicação deixou; senão recusa a ação inteira (nada dela muda). A entrada não muda.
 * Devolve {pag, desfeitas:[id], recusadas:[{id, motivo}]}.
 */
export function desfazer(pag, registro, opc){
  var o = opc || {}, novo = copia(pag), desfeitas = [], recusadas = [];
  (registro || []).slice().reverse().forEach(function(r){
    if(o.so && o.so.indexOf(r.id) < 0) return;
    if(!r.itens.every(function(i){ return objeto(novo[i.chave]) && assinatura(novo[i.chave]) === i.depois; })){ recusadas.push({id:r.id, motivo:"mudou_depois_da_aplicacao"}); return; }
    r.itens.forEach(function(i){ novo[i.chave] = copia(i.antes); });
    desfeitas.push(r.id);
  });
  return {pag:novo, desfeitas:desfeitas, recusadas:recusadas};
}

export { assinatura, assinaturaLf, canon, mesmoArquivo, arquivoDe, lfDoPedido, linhasDoPedido, TXT_EVID, TXT_IMP };
