// EDITAR ACERTO → NEGOCIAÇÕES (Marcus, 08/12/2026: "uma alteração de conta deve corrigir os efeitos financeiros anteriores, pelo mecanismo oficial, preservando o histórico").
// Peça pura (sem tela e sem banco): serve ao servidor (src/server/edicao-acerto.js) e ao teste (scripts/testar-edicao-pf.mjs).
// Regra: o pedido do Direcionar (dp_) que a edição mudou é comparado com os lançamentos de Negociações que ele já gerou (origemPix "<id do pedido>#<n>").
//   - mesma conta de fornecedor/prestador e valor diferente: o lançamento passa a valer o valor novo (o anterior fica em valorAntesEdicao e no hist);
//   - a parte saiu desse fornecedor/prestador (outra conta, retirada, pedido cancelado): o lançamento fica RETIRADO (nunca apagado), com motivo e hist;
//   - parte nova para fornecedor/prestador: entra pelo MESMO caminho da confirmação do Direcionar (pfReduz "pix_dir"), que já recusa abatimento repetido;
//   - parte que volta para o mesmo prestador depois de retirada pela edição: o mesmo lançamento volta a valer (nunca em dobro).
// Só Pix abate (cartão e link seguem o fluxo da maquininha). Nada aqui confirma pagamento, perdoa dívida ou mexe em saldo bancário.
import { pfReduz, fornDoDestino, contaDoDestino, ehRepresentante } from "@/apps/montagem/domain/pf";

var r2 = function(v){ return Math.round((Number(v)||0)*100)/100; };
export var MOTIVO_EDICAO_PF = "edição do acerto";

// destinos de Negociações de um pedido: {n: {fornId, valor, conta}} (a mesma escolha da confirmação no reducer, case "DP" op "confirma")
function alvosPf(pf, cp, dp){
  var out = {}; if(!dp || dp.status==="cancelado" || dp.status==="fila") return out;
  (dp.divisoes||[]).forEach(function(d, n){
    var dest = ((cp && cp.destinos) || []).find(function(z){ return z.id===d.destinoId; });
    if(!dest || (dest.tipo!=="FORNECEDOR" && dest.tipo!=="REPRESENTANTE" && !(dest.tipo==="PRESTADOR" && !dest.prestFamId))) return;
    var fo = dest.tipo==="FORNECEDOR" ? fornDoDestino(pf, dest.nome) : contaDoDestino(pf, dest.nome); if(!fo || (dest.tipo==="REPRESENTANTE" && !ehRepresentante(fo))) return;
    if(d.via && d.via!=="pix") return;
    out[n] = {fornId:fo.id, valor:r2(d.valor), conta:d.conta||""};
  });
  return out;
}

// pf = módulo de Negociações; cp = contas (destinos); antes/depois = {idDoPedido: dp}; o = {por, data (AAAA-MM-DD)}.
// Devolve {pf (novo objeto) , mud:[texto]} ; mud vazio = nada a fazer (pf é o mesmo objeto).
export function pfDaEdicao(pf, cp, antes, depois, o){
  if(!pf || !Array.isArray(pf.lancamentos)) return {pf:pf, mud:[]};
  var por = (o && o.por) || "", data = (o && o.data) || "", mud = [], itens = [], lancs = pf.lancamentos.map(function(x){ return x; }), mexeu = false;
  var troca = function(i, patch, txt){ var x = Object.assign({}, lancs[i], patch); x.hist = (lancs[i].hist||[]).concat([{em:data, por:por, antes:txt}]); lancs[i] = x; mexeu = true; mud.push(txt); };
  Object.keys(depois||{}).forEach(function(id){
    var dD = depois[id], dA = (antes||{})[id] || null, alvo = alvosPf(pf, cp, dD), pre = id+"#";
    if(dA && JSON.stringify(dA.divisoes||[])===JSON.stringify(dD.divisoes||[]) && dA.status===dD.status) return;   // a edição não mexeu na conta nem no estado deste pedido
    var vistos = {};
    lancs.forEach(function(l, i){
      if(!l || !l.origemPix || l.origemPix.indexOf(pre)!==0) return;
      var n = Number(l.origemPix.slice(pre.length)), a = alvo[n]; vistos[n] = true;
      if(l.retirado){
        if(a && a.fornId===l.fornId && l.retiradoMotivo===MOTIVO_EDICAO_PF){ var vt = r2(a.valor); troca(i, {retirado:false, retiradoEm:"", retiradoPor:"", retiradoMotivo:"", valor:vt}, "Edição do acerto: o Pix voltou para este prestador ("+vt.toFixed(2).replace(".", ",")+"); o mesmo lançamento volta a abater (nunca em dobro)"); }
        return;
      }
      if(!a || a.fornId!==l.fornId){ troca(i, {retirado:true, retiradoEm:data, retiradoPor:por, retiradoMotivo:MOTIVO_EDICAO_PF}, "Edição do acerto: o Pix de "+r2(l.valor).toFixed(2).replace(".", ",")+" saiu deste prestador; o abatimento foi retirado"); return; }
      if(Math.abs(r2(a.valor)-r2(l.valor))>0.004) troca(i, {valor:r2(a.valor), valorAntesEdicao:l.valorAntesEdicao!=null ? l.valorAntesEdicao : r2(l.valor)}, "Edição do acerto: valor de "+r2(l.valor).toFixed(2).replace(".", ",")+" para "+r2(a.valor).toFixed(2).replace(".", ","));
    });
    Object.keys(alvo).forEach(function(n){ if(vistos[n]) return; var a = alvo[n];
      itens.push({origemPix:pre+n, lf:dD.pid && dD.kitId ? {repId:"LFR_P"+dD.kitId, pid:dD.pid} : null, fornId:a.fornId, chave:"", valor:a.valor, data:data, revendedora:dD.revendedora||dD.quem||dD.repOrigem||"", conta:a.conta, por:por});
      mud.push("Edição do acerto: Pix novo de "+a.valor.toFixed(2).replace(".", ",")+" para o prestador "+a.fornId);
    });
  });
  if(!mexeu && !itens.length) return {pf:pf, mud:[]};
  var base = Object.assign({}, pf, {lancamentos:lancs});
  // pix_dir cria os novos (sem repetir) e, como toda ação de Negociações, refaz os ajustes e as parcelas pagas; "mut" só refaz
  var r = itens.length ? pfReduz({pf:base}, {op:"pix_dir", itens:itens, mq:[]}) : pfReduz({pf:base}, {op:"mut", fn:function(){ return "Edição do acerto"; }});
  if(!r.patch || !r.patch.pf) r = pfReduz({pf:base}, {op:"mut", fn:function(){ return "Edição do acerto"; }});
  return {pf:r.patch.pf, mud:mud};
}
