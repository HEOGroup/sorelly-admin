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
export function alvosPf(pf, cp, dp){
  var out = {}; if(!dp || dp.status==="cancelado" || dp.status==="fila") return out;
  (dp.divisoes||[]).forEach(function(d, n){
    var dest = ((cp && cp.destinos) || []).find(function(z){ return z.id===d.destinoId; });
    if(!dest || (dest.tipo!=="FORNECEDOR" && dest.tipo!=="REPRESENTANTE" && !(dest.tipo==="PRESTADOR" && !dest.prestFamId))) return;
    var fo = dest.tipo==="FORNECEDOR" ? fornDoDestino(pf, dest.nome, dest.fornId) : contaDoDestino(pf, dest.nome, dest.fornId); if(!fo || (dest.tipo==="REPRESENTANTE" && !ehRepresentante(fo))) return;
    if(d.via && d.via!=="pix") return;
    out[n] = {fornId:fo.id, valor:r2(d.valor), conta:d.conta||""};
  });
  return out;
}

// pf = módulo de Negociações; cp = contas (destinos); antes/depois = {idDoPedido: dp}; o = {por, data (AAAA-MM-DD)}.
// Devolve {pf (novo objeto) , mud:[texto]} ; mud vazio = nada a fazer (pf é o mesmo objeto).
// DIFERENÇA DO BRINDE NO CARTÃO (Lucas, 22/12/2026, acerto 1312): passadas que o pedido deve ter na Maquininha Banho: {n: {valor, via, conta, parc, data, li}}.
// O mesmo critério da confirmação do Direcionar (reducer, itMq): cartão ou link, fornecedor dono da maquininha. Só a parte do brinde: o cartão comum segue o caminho dele.
export function passadasDoBrinde(pf, cp, dp, lf){
  var out = {}; if(!dp || dp.status==="cancelado" || dp.status==="fila" || !pf || pf.mqFornId==null) return out;
  (dp.divisoes||[]).forEach(function(d, n){ var k = parseInt(String((d && d.parte)||"").split("#")[1], 10), pt = (dp.partes||[])[k]; if(!pt || !pt.brinde || !d.via || d.via==="pix") return;
    var dest = ((cp && cp.destinos) || []).find(function(z){ return z.id===d.destinoId; }); if(!dest || dest.tipo!=="FORNECEDOR") return;
    var fo = fornDoDestino(pf, dest.nome, dest.fornId); if(!fo || fo.id!==pf.mqFornId) return;
    var li = (dp.linhas||[])[k], q = li!=null && lf && lf.linhas ? lf.linhas[li] : null, p0 = (q && (q.partes||[])[0]) || {};
    out[n] = {valor:r2(d.valor), via:d.via, conta:d.conta||"", li:li, data:/^\d{4}-\d{2}-\d{2}$/.test(String(p0.dataPagamento||"")) ? p0.dataPagamento : "", parc:!q ? "" : q.forma==="debito" ? "DÉBITO" : q.forma==="credito" ? (Number(q.parcelas)||1)+"x" : "", band:q && q.bandeira ? String(q.bandeira).toUpperCase() : ""}; });
  return out;
}

export function pfDaEdicao(pf, cp, antes, depois, o){
  if(!pf || !Array.isArray(pf.lancamentos)) return {pf:pf, mud:[]};
  var por = (o && o.por) || "", data = (o && o.data) || "", mud = [], itens = [], lancs = pf.lancamentos.map(function(x){ return x; }), mexeu = false;
  // EXCLUIR (10/12/2026): linha do lançamento excluída ou que mudou de posição. Vínculos que apontam para a posição: "LF:<id>#i" (maquininha), "LF:<id>|i.j" (crédito da representante) e lf.li do interno.
  var lfId = (o && o.lfId) || "", intId = (o && o.internoId) || "", mapa = (o && o.mapa) || {}, exI = {}, exPid = {};
  ((o && o.excluidas) || []).forEach(function(z){ exI[z.i] = 1; if(z.pid) exPid[z.pid] = 1; });
  var cancelados = Object.keys(depois||{}).filter(function(id){ return depois[id] && depois[id].status==="cancelado"; });
  var LF_L = /^LF:(.+)\|(\d+)\.(\d+)$/, LF_M = /^LF:(.+)#(\d+)$/;
  var JA_PAGO = /^(.+)#p(\d+)\.(\d+)$/;   // Pix já pago da representante: a posição da linha está na origem
  var posDe = function(x){ var jp = JA_PAGO.exec(String(x.origemPix||"")); if(jp && x.lf && lfId && x.lf.repId===lfId) return +jp[2]; var m = LF_L.exec(String(x.origemPix||"")) || LF_M.exec(String(x.origemPix||"")); if(m && m[1]===lfId) return +m[2]; return x.lf && intId && x.lf.internoId===intId && x.lf.li!=null ? x.lf.li : null; };
  var moveu = function(i){ return i!=null && mapa[i]!=null && mapa[i]!==i; };
  var comPos = function(x, i){ var y = Object.assign({}, x), og = String(x.origemPix||""), m = LF_L.exec(og), mm = LF_M.exec(og);
    var jp = JA_PAGO.exec(og); if(jp && x.lf && ((lfId && x.lf.repId===lfId) || (intId && x.lf.internoId===intId))) y.origemPix = jp[1]+"#p"+i+"."+jp[3];
    if(m && m[1]===lfId) y.origemPix = "LF:"+lfId+"|"+i+"."+m[3]; else if(mm && mm[1]===lfId) y.origemPix = "LF:"+lfId+"#"+i;
    if(y.lf && intId && y.lf.internoId===intId && y.lf.li!=null) y.lf = Object.assign({}, y.lf, {li:i}); return y; };
  var troca = function(i, patch, txt){ var x = Object.assign({}, lancs[i], patch); x.hist = (lancs[i].hist||[]).concat([{em:data, por:por, antes:txt}]); lancs[i] = x; mexeu = true; mud.push(txt); };
  Object.keys(depois||{}).forEach(function(id){
    var dD = depois[id], dA = (antes||{})[id] || null, alvo = alvosPf(pf, cp, dD), pre = id+"#";
    if(dA && JSON.stringify(dA.divisoes||[])===JSON.stringify(dD.divisoes||[]) && dA.status===dD.status) return;   // a edição não mexeu na conta nem no estado deste pedido
    var vistos = {};
    lancs.forEach(function(l, i){
      if(!l || !l.origemPix || l.origemPix.indexOf(pre)!==0) return;
      var n = Number(l.origemPix.slice(pre.length)), jp = /^p(\d+)\.(\d+)$/.exec(l.origemPix.slice(pre.length));
      // PIX JÁ PAGO (22/12/2026): nasceu sem divisão ("#p<linha>.<parte>"). O pedido ganhou divisão nesta edição: se a conta é a mesma, o MESMO lançamento segue, agora ligado à divisão (não perde a conferência)
      if(jp){ if(!Object.keys(alvo).length && !(dD.divisoes||[]).length && dD.status!=="cancelado") return;   // continua sem divisão: domain/pix-ja-pago-fornecedor.js acerta pela conta da parte
        var livres = Object.keys(alvo).filter(function(k){ return !vistos[k] && alvo[k].fornId===l.fornId; });
        n = l.retirado ? NaN : Number(livres.filter(function(k){ return +k===+jp[2]; })[0] || livres.filter(function(k){ return Math.abs(alvo[k].valor-r2(l.valor))<0.01; })[0] || (livres.length===1 ? livres[0] : NaN));
        if(l.retirado) return;
        if(!isNaN(n)){ l = lancs[i] = Object.assign({}, l, {origemPix:pre+n}); mexeu = true; } }
      var a = alvo[n]; vistos[n] = true;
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
  // lançamento ligado direto à linha (sem pedido do Direcionar)
  lancs.forEach(function(l, k){ if(!l || !lfId) return; var i = posDe(l), pid = l.lf && l.lf.pid;
    if(!l.retirado && ((i!=null && exI[i]) || (pid && exPid[pid]))){ lancs[k] = Object.assign({}, l, {retirado:true, retiradoEm:data, retiradoPor:por, retiradoMotivo:MOTIVO_EDICAO_PF, hist:(l.hist||[]).concat([{em:data, por:por, antes:"Forma de pagamento excluída do acerto: "+r2(l.valor).toFixed(2).replace(".", ",")+" retirado"}])}); mexeu = true; mud.push("Abatimento de "+r2(l.valor).toFixed(2).replace(".", ",")+" retirado"); return; }
    if(moveu(i)){ lancs[k] = comPos(l, mapa[i]); mexeu = true; mud.push("Vínculo atualizado"); } });
  // maquininha: a passada da forma excluída sai pela operação oficial (refaz o bruto do mês); as outras só acompanham a posição
  var tira = [], passadas = (pf.mqPassadas||[]).map(function(p){ var og = String(p.origemPix||""), i = lfId ? posDe(p) : null;
    if((i!=null && exI[i]) || cancelados.some(function(id){ return og.indexOf(id+"#")===0; })){ tira.push(p); return p; }
    if(moveu(i)){ mexeu = true; mud.push("Vínculo da maquininha atualizado"); return comPos(p, mapa[i]); } return p; });
  // diferença do brinde no cartão: a passada nasce, acompanha o valor ou sai. A mesma passada (origemPix) nunca entra duas vezes
  var mqNovas = [], mqMuda = [];
  Object.keys(depois||{}).forEach(function(id){ var dD = depois[id], dA = (antes||{})[id] || null; if(!dD || dD.status==="cancelado" || !(dD.partes||[]).some(function(z){ return z && z.brinde; })) return;
    var quer = passadasDoBrinde(pf, cp, dD, o && o.lf), tinha = passadasDoBrinde(pf, cp, dA, o && o.lf);
    Object.keys(tinha).forEach(function(n){ if(quer[n]) return; passadas.forEach(function(p){ if(p.origemPix===id+"#"+n && tira.indexOf(p)<0) tira.push(p); }); });
    Object.keys(quer).forEach(function(n){ var w = quer[n], ja = passadas.filter(function(p){ return p.origemPix===id+"#"+n; })[0], parc = w.parc || (ja && ja.parc) || "A informar", dia = w.data || (ja && ja.data) || data;
      if(!ja){ mqNovas.push({origemPix:id+"#"+n, lf:dD.internoId && w.li!=null ? {internoId:dD.internoId, li:w.li, k:0} : dD.pid && dD.kitId ? {repId:"LFR_P"+dD.kitId, pid:dD.pid} : null, rev:dD.revendedora||dD.quem||dD.repOrigem||"", valor:w.valor, data:dia, via:w.via, conta:w.conta, band:w.band, parc:w.parc}); return; }
      if(Math.abs(r2(ja.valor)-w.valor)>0.004 || ja.parc!==parc || ja.data!==dia) mqMuda.push({id:ja.id, origemPix:ja.origemPix, ref:ja, de:r2(ja.valor), patch:{valor:w.valor, parc:parc, data:dia, band:w.band || ja.band}}); }); });
  if(!mexeu && !itens.length && !tira.length && !mqNovas.length && !mqMuda.length) return {pf:pf, mud:[]};
  var base = Object.assign({}, pf, {lancamentos:lancs}, pf.mqPassadas ? {mqPassadas:passadas} : {});
  tira.forEach(function(p){ var rm = pfReduz({pf:base}, {op:"mq_passada_del", id:p.id, origemPix:p.origemPix, ref:p}); if(rm.patch && rm.patch.pf){ base = rm.patch.pf; mud.push("Passada "+p.maq+" de "+r2(p.valor).toFixed(2).replace(".", ",")+" retirada da maquininha"); } });
  mqMuda.forEach(function(x){ var rs = pfReduz({pf:base}, {op:"mq_passada_set", id:x.id, origemPix:x.origemPix, ref:x.ref, patch:x.patch}); if(rs.patch && rs.patch.pf){ base = rs.patch.pf; mud.push("Maquininha: diferença do brinde de "+x.de.toFixed(2).replace(".", ",")+" para "+x.patch.valor.toFixed(2).replace(".", ",")); } });
  mqNovas.forEach(function(x){ mud.push("Maquininha: diferença do brinde de "+x.valor.toFixed(2).replace(".", ",")+" lançada"); });
  // pix_dir cria os novos (sem repetir) e, como toda ação de Negociações, refaz os ajustes e as parcelas pagas; "mut" só refaz
  var r = itens.length || mqNovas.length ? pfReduz({pf:base}, {op:"pix_dir", itens:itens, mq:mqNovas}) : pfReduz({pf:base}, {op:"mut", fn:function(){ return "Edição do acerto"; }});
  if(!r.patch || !r.patch.pf) r = pfReduz({pf:base}, {op:"mut", fn:function(){ return "Edição do acerto"; }});
  return {pf:r.patch.pf, mud:mud, mq:mqNovas.length+mqMuda.length+tira.length>0};
}
