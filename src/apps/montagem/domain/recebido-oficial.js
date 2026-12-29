// Sorelly Admin — domain/recebido-oficial.js
// LEITURA ÚNICA DO QUE FOI EFETIVAMENTE RECEBIDO POR ACERTO (29/12/2026, pedido do Marcus).
// Fonte: o Direcionar (lançamentos s.lancFin / módulo pag "lf_"), cruzado com o registro do acerto quando ele existe (s.acertosConsignado / módulo aci "a_").
// SÓ LÊ. Não grava, não calcula comissão, não muda o motor oficial. Contrato em docs/CONTRATO-RECEBIDO-OFICIAL.md.
//
// REGRAS DE CONTAGEM
//  · vale a PARTE confirmada (parte.ok) das linhas de pagamento e de brinde; e o pedido confirmado no Resumo de pagamentos (quando pf/ff vêm junto);
//  · espelho (espelhoDe) não conta; o mesmo pagamento em dois lançamentos do mesmo acerto conta uma vez (pid + parte + valor);
//  · o mesmo arquivo de comprovante, com o mesmo valor, em duas partes sem marca de lote conta uma vez; a outra vai para "emDuvida" (não entra na base);
//  · pago na loja (acerto_loja) e crédito de cliente ficam separados: não são recebimento pelo Direcionar;
//  · cancelado ou apagado aparece com situação "cancelado" e nada recebido.
import { devidoDe, creditoUsadoDe } from "@/apps/montagem/domain/comissoes";
import { avisosDivergencia, pedidoConfirmadoNoResumo } from "@/apps/montagem/domain/posicao-fornecedor";
import { etapasDirecionar, divisaoDoLanc } from "@/apps/montagem/domain/etapas-direcionar";

export var VERSAO_CONTRATO = 1;
var cent = function(v){ return Math.round((Number(v)||0)*100); };
var rs = function(c){ return c/100; };
var FORA = {acerto_loja:"loja", credito_cliente:"creditoCliente"};
var morto = function(x){ return !x || !!x._apagado || !!x.cancelado; };
var iso = function(ts){ var d = typeof ts==="number" ? new Date(ts) : new Date(ts||""); return isNaN(d.getTime()) || !d.getTime() ? null : d.toISOString(); };

// índices do Resumo de pagamentos (mesma leitura da tela Direcionar)
function indicesResumo(f){
  if(!f.pf && !f.ff) return null;
  var ix = {lanc:{}, av:{}, ff:{}}, vi = {}, pix = (f.dp && f.dp.pix) || [];
  ((f.ff && f.ff.pix) || []).forEach(function(q){ if(q && q.origemDirecionar){ var o = String(q.origemDirecionar).split("~")[0]; (ix.ff[o] = ix.ff[o] || []).push(q); } });
  ((f.pf && f.pf.lancamentos) || []).forEach(function(q){ if(q && !q.retirado && q.origemPix){ var o = String(q.origemPix).split("~")[0]; vi[q.origemPix] = 1; (ix.lanc[o] = ix.lanc[o] || []).push(q); } });
  var eD = etapasDirecionar({vinc:vi, dp:pix, destinos:(f.cp && f.cp.destinos) || [], lancFin:f.lancFin || [], meios:[], contas:[], mq:[]});
  Object.keys(ix.lanc).forEach(function(o){ ix.av[o] = [].concat.apply([], ix.lanc[o].map(function(q){ var dq = divisaoDoLanc(q, eD); return dq ? avisosDivergencia(q, dq) : []; })); });
  return ix;
}

// junta num só grupo os lançamentos e o registro do MESMO acerto
function agrupar(lancs, regs){
  var pai = {}, raiz = function(k){ while(pai[k]!==undefined && pai[k]!==k){ pai[k] = pai[pai[k]] === undefined ? pai[k] : pai[pai[k]]; k = pai[k]; } if(pai[k]===undefined) pai[k] = k; return k; };
  var unir = function(a, b){ var x = raiz(a), y = raiz(b); if(x!==y) pai[y] = x; };
  var porKit = {}, porInt = {}, porId = {};
  regs.forEach(function(r){ var n = "R:"+r.id; raiz(n); porId[r.id] = n; if(r.internoId) porInt[r.internoId] = n; if(r.kitId && r.tipo==="acerto") porKit[r.kitId] = n; });
  lancs.forEach(function(l){ var n = "L:"+l.id; raiz(n);
    if(l.repAcertoId) unir(n, porId[l.repAcertoId] || "A:"+l.repAcertoId);
    if(l.internoId) unir(n, porInt[l.internoId] || "I:"+l.internoId);
    if(l.pedidoRep){ if(porKit[l.pedidoRep]) unir(n, porKit[l.pedidoRep]); else if(!l.repAcertoId) unir(n, "K:"+l.pedidoRep); else unir(n, "K:"+l.pedidoRep); } });
  var g = {}; lancs.forEach(function(l){ var k = raiz("L:"+l.id); (g[k] = g[k] || {lancs:[], reg:null}).lancs.push(l); });
  regs.forEach(function(r){ var k = raiz("R:"+r.id); if(g[k]) g[k].reg = r; else if(r.tipo==="acerto") g[k] = {lancs:[], reg:r}; });
  return Object.keys(g).map(function(k){ return g[k]; });
}

function eventos(lancs, saida){
  lancs.forEach(function(l){
    if(l.conferenciaDesfeita) saida.reaberturas.push({tipo:"conferencia_desfeita", parteId:null, em:iso(l.conferenciaDesfeita.ts), por:l.conferenciaDesfeita.por||"", motivo:l.conferenciaDesfeita.motivo||""});
    ((l.edAcerto && l.edAcerto.hist) || []).forEach(function(h){ saida.correcoes.push({tipo:"edicao_do_acerto", parteId:null, de:null, para:null, em:iso(h.ts), por:h.por||"", motivo:(h.resumo||[]).join("; ")}); });
    (l.linhas||[]).forEach(function(q, i){
      var id = l.id+"#"+i;
      ((q.corr && q.corr.hist) || []).concat(q.valorHist || []).forEach(function(h){ saida.correcoes.push({tipo:"valor", parteId:id, de:Number(h.de)||0, para:Number(h.para)||0, em:iso(h.ts), por:h.por||"", motivo:h.motivo||""}); });
      if(q.reabertoEm) saida.reaberturas.push({tipo:"linha_reaberta", parteId:id, em:iso(q.reabertoEm), por:"", motivo:q.reabertoMotivo||""});
      (q.partes||[]).forEach(function(p, j){ var pid = id+"#"+j;
        if(p.confDesfeita) saida.estornos.push({tipo:"confirmacao_desfeita", parteId:pid, valor:Number(p.valor)||0, em:iso(p.confDesfeita.ts), por:p.confDesfeita.por||"", motivo:p.confDesfeita.motivo||""});
        (p.comprovanteRemovido||[]).forEach(function(h){ saida.estornos.push({tipo:"comprovante_retirado", parteId:pid, valor:Number(p.valor)||0, em:iso(h.ts), por:h.por||"", motivo:h.motivo||""}); });
      });
    });
  });
}

function montar(grupo, f, ix, vistos){
  var reg = grupo.reg, lancs = grupo.lancs.filter(function(l){ return !l.espelhoDe; }), vivos = lancs.filter(function(l){ return !morto(l); });
  if(!lancs.length && !reg) return null;
  var base = vivos[0] || lancs[0] || {};
  var interno = reg ? reg.origem==="interno" : !!base.internoId;
  var cancelado = reg ? morto(reg) : !vivos.length;
  var s = {pag:0, brinde:0, loja:0, creditoCliente:0, isento:0, aberto:0, duvida:0, porForma:{}};
  var confirmacoes = [], emDuvida = [], alertas = {}, contado = {};
  var dps = {}; ((f.dp && f.dp.pix) || []).forEach(function(d){ if(!d) return; if(d.pid) dps["p:"+d.pid] = d; if(d.internoId) dps["i:"+d.internoId] = d; });
  var noResumo = function(d){ var di = (d && d.divisoes) || []; return !!ix && !!(d && d.id) && di.some(function(x){ return x && Number(x.valor)>0; }) && pedidoConfirmadoNoResumo(di, ix.lanc, d.id, ix.av, ix.ff); };
  var confirmar = function(l, i, q, p, j, origem){
    var v = cent(p.valor), forma = q.forma || (q.tipo==="brinde" ? "brinde" : "outra");
    var chave = q.pid ? q.pid+"|"+j+"|"+v : l.id+"|"+i+"|"+j;
    if(contado[chave]){ alertas.pagamento_em_dois_lancamentos = 1; return; }
    contado[chave] = 1;
    if(FORA[forma]){ s[FORA[forma]] += v; return; }
    var c = {parteId:l.id+"#"+i+"#"+j, pid:q.pid||null, tipo:q.tipo==="brinde" ? "brinde" : "pagamento", forma:forma, valor:rs(v), confirmadoEm:iso(p.confEm), dataPagamento:p.dataPagamento||q.data||null, por:p.confPor||"", origem:origem || p.confOrigem || "financeiro", conta:p.descricao||"", comprovante:(p.comprovante && p.comprovante.url) || null};
    var u = c.comprovante, lote = p.lote || p.comprovanteLote || l.lote;
    if(u && !lote){ var k = u+"|"+v; if(vistos[k] && vistos[k]!==c.parteId){ s.duvida += v; alertas.comprovante_em_mais_de_um_pagamento = 1; emDuvida.push({parteId:c.parteId, valor:c.valor, motivo:"mesmo comprovante e mesmo valor de "+vistos[k]}); return; } vistos[k] = c.parteId; }
    if(q.tipo==="brinde") s.brinde += v; else s.pag += v;
    s.porForma[forma] = (s.porForma[forma]||0) + v;
    confirmacoes.push(c);
  };
  if(!cancelado) vivos.forEach(function(l){
    var dInt = l.internoId ? dps["i:"+l.internoId] : null, intResumo = false;
    if(dInt && !dInt.pid && noResumo(dInt)){   // atendimento interno confirmado no Resumo: vale só se as partes abertas somam exatamente o pedido
      var soma = 0; (l.linhas||[]).forEach(function(q){ if(q.tipo==="pagamento" && q.forma==="pix" && !q.isento) (q.partes||[]).forEach(function(p){ if(!p.ok) soma += cent(p.valor); }); });
      var tot = (dInt.divisoes||[]).reduce(function(t, d){ return t+cent(d && d.valor); }, 0);
      if(soma>0 && soma===tot) intResumo = true; else if(soma>0) alertas.confirmado_no_resumo_sem_linha = 1;
    }
    (l.linhas||[]).forEach(function(q, i){
      if(q.isento){ s.isento += cent(q.valor); return; }
      var resumo = (q.pid && noResumo(dps["p:"+q.pid])) || (intResumo && q.tipo==="pagamento" && q.forma==="pix");
      (q.partes||[]).forEach(function(p, j){
        if(p.ok) confirmar(l, i, q, p, j, null);
        else if(resumo){ alertas.confirmado_so_no_resumo = 1; confirmar(l, i, q, p, j, "resumo_de_pagamentos"); }
        else s.aberto += cent(p.valor);
      });
    });
  });
  // VALOR DEVIDO: registro do acerto; sem registro, o "a pagar" gravado no lançamento; sem isso, a soma das linhas lançadas
  var devidoC, fonte;
  if(reg){ devidoC = cent(devidoDe(reg)); fonte = "registro"; }
  else {
    var ap = vivos.map(function(l){ return l.aPagar!=null ? l.aPagar : l.vendaAcerto && l.vendaAcerto.aPagar; }).find(function(x){ return x>0; });
    if(ap>0){ devidoC = cent(ap); fonte = "lancamento_a_pagar"; }
    else { devidoC = 0; vivos.forEach(function(l){ (l.linhas||[]).forEach(function(q){ if(!q.isento) devidoC += cent(q.valor); }); }); fonte = "soma_das_linhas"; alertas.devido_sem_registro_de_venda = 1; }
  }
  if(cancelado) devidoC = 0;
  var total = s.pag + s.brinde, abat = reg ? Math.min(cent(reg.abatidoDivida), total) : 0, cred = reg ? cent(creditoUsadoDe(reg)) : 0, noAcerto = total - abat + cred;
  var out = {
    chave: (reg && reg.id) || base.repAcertoId || base.internoId || base.id,
    ids: {acertoId:(reg && reg.id) || base.repAcertoId || null, lancamentos:lancs.map(function(l){ return l.id; }), numeroAcerto:(reg && reg.numeroAcerto) || (vivos.map(function(l){ return l.numeroAcerto; }).find(Boolean)) || null, kitId:(reg && reg.kitId) || base.pedidoRep || null, internoId:(reg && reg.internoId) || base.internoId || null},
    origem: interno ? "atendimento_interno" : "representante",
    representante: interno ? null : (reg && reg.rep) || base.por || null,
    revendedora: (reg && reg.rev) || base.nome || "",
    data: (reg && reg.data) || (iso(base.enviadoTs) || "").slice(0,10) || null,
    devido: rs(devidoC), devidoFonte: fonte,
    composicaoDevido: reg ? {acerto:rs(cent(reg.valorDevido!=null ? reg.valorDevido : reg.valorAcerto)), brindeExcedente:rs(cent(reg.excedenteBrinde)), multas:rs(cent(reg.multas))} : null,
    confirmado: rs(total), confirmadoNoAcerto: rs(Math.min(noAcerto, devidoC)),
    pendente: rs(Math.max(0, devidoC - noAcerto)), excedente: rs(Math.max(0, noAcerto - devidoC)),
    creditoUsado: rs(cred), quitouDividaAnterior: rs(abat),
    componentes: {pagamentos:rs(s.pag), brindes:rs(s.brinde), porForma:Object.keys(s.porForma).reduce(function(o, k){ o[k] = rs(s.porForma[k]); return o; }, {})},
    foraDoDirecionar: {loja:rs(s.loja), creditoCliente:rs(s.creditoCliente)},
    isento: rs(s.isento), lancadoSemConfirmacao: rs(s.aberto), valorEmDuvida: rs(s.duvida), emDuvida: emDuvida,
    confirmacoes: confirmacoes.sort(function(a, b){ return String(a.confirmadoEm||"").localeCompare(String(b.confirmadoEm||"")); }),
    primeiraConfirmacao: null, ultimaConfirmacao: null,
    correcoes: [], estornos: [], reaberturas: [], alertas: []
  };
  var datas = out.confirmacoes.map(function(c){ return c.confirmadoEm; }).filter(Boolean);
  out.primeiraConfirmacao = datas[0] || null; out.ultimaConfirmacao = datas[datas.length-1] || null;
  eventos(lancs, out);
  out.parcial = !cancelado && total>0 && noAcerto < devidoC;
  out.situacao = cancelado ? "cancelado" : noAcerto<=0 ? "nada_recebido" : noAcerto < devidoC ? "parcial" : noAcerto > devidoC ? "com_excedente" : "quitado";
  out.alertas = Object.keys(alertas);
  out.assinatura = [cent(out.confirmado), devidoC, out.confirmacoes.length, out.ultimaConfirmacao || ""].join("|");   // mudou = o Consolidado recalcula
  return out;
}

// fontes = {lancFin, acertosConsignado, dp:{pix}, pf, ff, cp} (o próprio estado `s` da tela serve)
export function recebidosOficiais(fontes, opc){
  var f = fontes || {}, o = opc || {};
  var lancs = (f.lancFin||[]).filter(function(l){ return l && l.id && !l.demo && l.linhas; });
  var regs = (f.acertosConsignado||[]).filter(function(r){ return r && r.id && !r.demo; });
  var ix = indicesResumo(f), vistos = {};
  // ordem estável: o comprovante repetido é sempre contado no lançamento mais antigo
  var grupos = agrupar(lancs, regs).sort(function(a, b){ var t = function(g){ return Math.min.apply(null, g.lancs.map(function(l){ return l.enviadoTs||0; }).concat([9e15])); }; return t(a)-t(b); });
  var acertos = grupos.map(function(g){ return montar(g, f, ix, vistos); }).filter(Boolean);
  if(o.desde) acertos = acertos.filter(function(a){ return String(a.data||"") >= o.desde; });
  return {versao:VERSAO_CONTRATO, resumoIncluido:!!ix, acertos:acertos};
}
export function indiceRecebidos(resultado){
  var ix = {}; (resultado.acertos||[]).forEach(function(a){ [a.chave, a.ids.acertoId, a.ids.internoId, a.ids.kitId && "kit:"+a.ids.kitId, a.ids.numeroAcerto && "n:"+a.ids.numeroAcerto].concat(a.ids.lancamentos).forEach(function(k){ if(k && !ix[k]) ix[k] = a; }); });
  return ix;
}
