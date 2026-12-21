// Sorelly Admin · montagem — domain/rep-integridade.js
// DETECTORES DE INTEGRIDADE ENTRE PEDIDO, LANÇAMENTO E COMPROVANTE (20/12/2026, rodada do Direcionar). Só LEEM: devolvem a lista dos casos e a ação proposta.
// Nada aqui grava, confirma, cancela ou cria cobrança. Peça pura (sem banco e sem tela).
//   pag = conteúdo do módulo pag ({lf_<id>: lançamento, dp_<id>: pedido})
//   1. pedidosSemLancamento         pedido ativo da representante sem lançamento (ou sem a linha dele no lançamento)
//   2. repeticoesDeComprovante      mesmo arquivo ou mesma transação em pagamentos diferentes (rateio legítimo x repetição)
//   3. valorComprovadoCent          soma do que os comprovantes provam, contando cada transação UMA vez
//   4. incoerenciasPedidoLancamento pedido na fila com o lançamento já resolvido; dois pedidos ativos para a mesma linha
import { descricaoDaConta } from "./rep-rotulo-conta.js";

var obj = function(v){ return !!v && typeof v==="object" && !Array.isArray(v); };
var cent = function(v){ return Math.round((Number(v) || 0)*100); };
var vivo = function(v){ return obj(v) && !v._apagado; };
var ativo = function(d){ return vivo(d) && d.status!=="cancelado" && !d.juntadoA && !d.duplicadoDe; };
var ehPag = function(l){ return obj(l) && !l.isento && (!l.tipo || l.tipo==="pagamento" || l.tipo==="brinde"); };
var arquivoDe = function(c){ var m = /\/api\/arquivo\/([A-Za-z0-9_-]+(?:\.[A-Za-z0-9]+)?)$/.exec(String((c && (c.url || c.dados)) || "")); return m ? m[1] : ""; };
var lancamentos = function(pag){ return Object.keys(pag || {}).filter(function(k){ return k.indexOf("lf_")===0 && vivo(pag[k]) && !pag[k].cancelado && Array.isArray(pag[k].linhas); }); };
var pedidos = function(pag){ return Object.keys(pag || {}).filter(function(k){ return k.indexOf("dp_")===0 && ativo(pag[k]); }); };

// ---------- 1. PEDIDO SEM LANÇAMENTO ----------
// Os 4 casos de 15/12/2026 nasceram de uma carga feita por fora do envio da representante (pedido criado a partir do acerto, sem o lançamento e sem o número do acerto).
// acertosPorKit = {kitId: acerto gravado (rpf) | null}. nomeDestino(id) = nome do destino (opcional; sem ele a parte proposta fica sem conta).
// Devolve [{chave, kitId, pid, valorCent, status, numeroAcerto, caso:"sem-lancamento"|"sem-linha", origem, acao, linha}]. linha = a linha que falta, pronta para revisão humana (não gravada).
export function linhaDoPedido(dp, pagOrigem, nomeDestino){
  var c = pagOrigem && obj(pagOrigem.anexo) && pagOrigem.anexo.nome && (pagOrigem.anexo.dados || pagOrigem.anexo.url) ? {nome:String(pagOrigem.anexo.nome), url:String(pagOrigem.anexo.dados || pagOrigem.anexo.url)} : null;
  var valor = Number(dp.valor) || 0, divs = (dp.divisoes || []).filter(obj), nome = function(id){ return nomeDestino ? nomeDestino(id) || "" : ""; };
  var partes = divs.length>1 && nomeDestino && Math.abs(divs.reduce(function(t, d){ return t+cent(d.valor); }, 0)-cent(valor))<1
    ? divs.map(function(d){ return {descricao:descricaoDaConta(nome(d.destinoId), d.conta), valor:Number(d.valor) || 0, comprovante:c, ok:false}; })
    : [{descricao:nomeDestino && divs.length ? divs.map(function(d){ return descricaoDaConta(nome(d.destinoId), d.conta); }).join(" + ") : "", valor:valor, comprovante:c, ok:false}];
  var forma = pagOrigem && pagOrigem.forma ? String(pagOrigem.forma) : dp.forma==="maquininha" ? "credito" : String(dp.forma || "pix");
  return {tipo:"pagamento", forma:forma, valor:valor, isento:false, pid:String(dp.pid), parcelas:Math.max(1, Math.floor(Number((pagOrigem && pagOrigem.parcelas) || dp.parcelas) || 1)), data:String((pagOrigem && pagOrigem.data) || ""), pedidoTs:dp.recebidoEm || 0, enviada:false, partes:partes};
}
export function pedidosSemLancamento(pag, acertosPorKit, nomeDestino){
  var out = [];
  pedidos(pag).forEach(function(k){
    var d = pag[k]; if(d.origem!=="rep" || !d.pid || !d.kitId) return;
    var lf = pag["lf_LFR_P"+d.kitId], temLf = vivo(lf) && !lf.cancelado && Array.isArray(lf.linhas);
    if(temLf && lf.linhas.some(function(l){ return obj(l) && l.pid===d.pid; })) return;
    var ac = acertosPorKit ? acertosPorKit[d.kitId] : null, ok = vivo(ac) && !ac.cancelado, pg = ok ? (ac.pagamentos || []).filter(function(p){ return obj(p) && p.pid===d.pid; })[0] || null : null;
    var temAnexo = !!(pg && obj(pg.anexo) && pg.anexo.nome);
    var retirado = !!(temLf && obj(lf.edAcerto) && obj(lf.edAcerto.retirados) && lf.edAcerto.retirados[d.pid]);
    var acao = retirado ? "Pagamento retirado pela edição da direção: cancelar o pedido com histórico (decisão do Financeiro)."
      : !ok ? "Sem acerto gravado na origem: o Financeiro decide (aguardar o acerto ou cancelar o pedido com histórico)."
      : !pg ? "O acerto gravado não tem este pagamento: o Financeiro decide (cancelar o pedido com histórico)."
      : (temLf ? "Criar a linha deste pagamento no lançamento" : "Criar o lançamento do acerto com esta linha")+(temAnexo ? ", com o comprovante do acerto" : "; pedir o comprovante à representante")+(Number(d.numeroAcerto)>0 ? "" : "; carimbar o número do acerto")+". Depois conferir. Nada é confirmado sozinho.";
    out.push({chave:k, kitId:String(d.kitId), pid:String(d.pid), valorCent:cent(d.valor), status:String(d.status || ""), numeroAcerto:Number(d.numeroAcerto) || 0, caso:temLf ? "sem-linha" : "sem-lancamento", retirado:retirado,
      origem:ok ? {acertoId:String(ac.id || ""), temPagamento:!!pg, temAnexo:temAnexo, valorCent:pg ? cent(pg.valor) : 0} : null, acao:acao, linha:pg && !retirado ? linhaDoPedido(d, pg, nomeDestino) : null});
  });
  return out;
}

// ---------- 2 e 3. MESMO ARQUIVO OU MESMA TRANSAÇÃO EM PAGAMENTOS DIFERENTES ----------
// leituras = {arquivo: leitura do comprovante ({valor, txid, ...})}. A transação é o identificador LIDO (txid); sem ele vale o arquivo.
// sha256 (campo novo e opcional no comprovante): hash dos bytes ORIGINAIS do arquivo. Quando existe, o mesmo arquivo enviado duas vezes casa mesmo recomprimido.
export function chaveTransacao(leitura){ var t = String((leitura && leitura.txid) || "").replace(/\s+/g, "").toUpperCase(); return t.length>=8 ? t : ""; }
export function usosDeComprovantes(pag){
  var out = [];
  lancamentos(pag).forEach(function(k){ var lf = pag[k];
    lf.linhas.forEach(function(l, i){ if(!ehPag(l)) return;
      (l.partes || []).forEach(function(q, j){ if(!obj(q)) return;
        [q.comprovante].concat(q.extras || []).forEach(function(c){ var arq = arquivoDe(c); if(!arq && !(c && c.sha256)) return;
          out.push({lf:k, acerto:Number(lf.numeroAcerto) || 0, linha:i, parte:j, pid:String(l.pid || ""), pag:k+"#"+(l.pid || i), valorCent:cent(q.valor), ok:!!q.ok, arq:arq, sha:String((c && c.sha256) || "")}); }); }); }); });
  return out;
}
// grupos com mais de um PAGAMENTO (linha) usando o mesmo arquivo ou a mesma transação.
// situacao: "rateio" = mesmo acerto e a soma das partes cabe no valor lido (legítimo, não bloqueia) | "excede" = mesmo acerto e a soma passa do valor lido
//           "outro-acerto" = acertos diferentes | "sem-leitura" = mesmo acerto, sem valor lido para comparar
export function repeticoesDeComprovante(pag, leituras){
  var usos = usosDeComprovantes(pag), L = leituras || {}, grupos = {};
  usos.forEach(function(u){
    var tx = chaveTransacao(L[u.arq]), c = tx ? "transacao:"+tx : u.sha ? "sha:"+u.sha : u.arq ? "arquivo:"+u.arq : "";
    if(c) (grupos[c] = grupos[c] || []).push(u); });
  return Object.keys(grupos).map(function(c){
    var us = grupos[c], pags = {}, vistos = {};
    us.forEach(function(u){ var kp = u.pag+"#"+u.parte; if(vistos[kp]) return; vistos[kp] = 1; pags[u.pag] = (pags[u.pag] || 0)+u.valorCent; });   // a mesma parte com dois arquivos da mesma transação conta uma vez
    if(Object.keys(pags).length<2) return null;
    var lfs = {}, arqs = {}; us.forEach(function(u){ lfs[u.lf] = 1; if(u.arq) arqs[u.arq] = 1; });
    var lidos = Object.keys(arqs).map(function(a){ return L[a] && Number(L[a].valor)>0 ? cent(L[a].valor) : 0; }).filter(Boolean), lido = lidos.length ? Math.max.apply(null, lidos) : 0;
    var soma = Object.keys(pags).reduce(function(t, p){ return t+pags[p]; }, 0), mesmo = Object.keys(lfs).length===1;
    return {tipo:c.split(":")[0], chave:c.slice(c.indexOf(":")+1), mesmoAcerto:mesmo, arquivos:Object.keys(arqs), valorLidoCent:lido, somaCent:soma,
      situacao:!mesmo ? "outro-acerto" : !lido ? "sem-leitura" : soma<=lido ? "rateio" : "excede", usos:us};
  }).filter(Boolean);
}
// quanto os comprovantes de uma lista PROVAM: cada transação (ou arquivo) conta uma vez só, pelo valor lido. Arquivo sem leitura não prova valor.
export function valorComprovadoCent(comprovantes, leituras){
  var L = leituras || {}, visto = {}, total = 0;
  (comprovantes || []).forEach(function(c){ var arq = arquivoDe(c), l = L[arq]; if(!arq || !l || !(Number(l.valor)>0)) return;
    var k = chaveTransacao(l) || (c && c.sha256 ? "sha:"+c.sha256 : "arq:"+arq); if(visto[k]) return; visto[k] = 1; total += cent(l.valor); });
  return total;
}
// SINAL NO ENVIO: o arquivo que acabou de chegar (comp) já está em outro pagamento? alvo = {lf: chave do lançamento, pid}. Devolve [{lf, pid, acerto, mesmoAcerto, ok}].
export function ondeJaEsta(pag, alvo, comp){
  var arq = arquivoDe(comp), sha = String((comp && comp.sha256) || ""), out = [], visto = {}; if(!arq && !sha) return out;
  usosDeComprovantes(pag).forEach(function(u){
    if(!((arq && u.arq===arq) || (sha && u.sha===sha))) return;
    if(alvo && u.lf===alvo.lf && u.pid===String(alvo.pid || "")) return;
    if(visto[u.pag]) return; visto[u.pag] = 1;
    out.push({lf:u.lf, pid:u.pid, acerto:u.acerto, mesmoAcerto:!!alvo && u.lf===alvo.lf, ok:u.ok}); });
  return out;
}

// ---------- 4. ESTADOS INCOERENTES ----------
// a) "fila-resolvida": pedido com status "fila" cujas linhas no lançamento já têm conta ou confirmação (a conta entrou pela edição do acerto ou por lote, sem passar pelo direcionar).
//    parcial = só parte das linhas está resolvida (o resto ainda espera a conta).
// b) "linha-repetida": dois pedidos ativos apontando para a mesma linha do lançamento (mesma posição, no atendimento interno; mesmo pid, na representante).
// c) "cancelado-com-linha": pedido cancelado por "pagamento excluído" cujo código de pagamento voltou ao lançamento (o pagamento existe e o pedido não aparece para o Financeiro).
var definida = function(l){ return obj(l) && (l.partes || []).length>0 && (l.partes || []).every(function(q){ return obj(q) && (q.ok || String(q.descricao || "").trim()); }); };
function linhasDe(d, pag){
  if(d.pid && d.kitId){ var k1 = "lf_LFR_P"+d.kitId, lf = pag[k1]; if(!vivo(lf) || !Array.isArray(lf.linhas)) return null; var ix = []; lf.linhas.forEach(function(l, i){ if(obj(l) && l.pid===d.pid) ix.push(i); }); return {chave:k1, lf:lf, ix:ix}; }
  if(d.internoId && Array.isArray(d.linhas)){ var k2 = "lf_LF"+d.internoId, l2 = pag[k2]; if(!vivo(l2) || !Array.isArray(l2.linhas)) return null; return {chave:k2, lf:l2, ix:d.linhas.filter(function(i){ return obj(l2.linhas[i]); })}; }
  return null;
}
export function incoerenciasPedidoLancamento(pag){
  var out = [], dono = {};
  pedidos(pag).forEach(function(k){
    var d = pag[k], r = linhasDe(d, pag); if(!r || !r.ix.length) return;
    r.ix.forEach(function(i){ var c = r.chave+"#"+i; (dono[c] = dono[c] || []).push(k); });
    if(d.status==="fila"){
      var res = r.ix.filter(function(i){ return definida(r.lf.linhas[i]); });
      if(res.length) out.push({tipo:"fila-resolvida", pedido:k, lancamento:r.chave, linhas:res, parcial:res.length<r.ix.length, numeroAcerto:Number(d.numeroAcerto || r.lf.numeroAcerto) || 0,
        acao:res.length<r.ix.length ? "Parte das linhas já tem conta ou confirmação e o pedido segue na fila pelas outras: o Financeiro direciona o que falta; a parte resolvida não volta."
          : "Todas as linhas já têm conta ou confirmação: tirar o pedido da fila (marcar como direcionado, sem nova cobrança e sem mudar a conta do lançamento)."});
    }
  });
  Object.keys(dono).forEach(function(c){ var ks = dono[c]; if(ks.length<2) return;
    var lfK = c.slice(0, c.lastIndexOf("#")), i = Number(c.slice(c.lastIndexOf("#")+1)), lf = pag[lfK];
    out.push({tipo:"linha-repetida", pedidos:ks.slice().sort(), lancamento:lfK, linhas:[i], numeroAcerto:Number(lf.numeroAcerto) || 0, valorCent:cent((lf.linhas[i] || {}).valor),
      acao:"Dois pedidos ativos para a mesma linha: o Financeiro escolhe um e cancela o outro com histórico. O valor da linha conta uma vez só."}); });
  Object.keys(pag || {}).forEach(function(k){
    var d = pag[k]; if(k.indexOf("dp_")!==0 || !vivo(d) || d.status!=="cancelado" || d.origem!=="rep" || !d.pid || !d.kitId || !/exclu[ií]do/i.test(String(d.canceladoPor || d.motivoCancelamento || ""))) return;
    var r = linhasDe(d, pag); if(!r || !r.ix.length) return;
    out.push({tipo:"cancelado-com-linha", pedido:k, lancamento:r.chave, linhas:r.ix, numeroAcerto:Number(d.numeroAcerto || r.lf.numeroAcerto) || 0, valorCent:cent(d.valor),
      acao:"O pagamento voltou ao acerto com o mesmo código e o pedido ficou cancelado: reabrir o MESMO pedido com histórico (sem criar outro)."}); });
  return out;
}
