// Sorelly Admin · montagem — domain/pix-ja-pago-familia.js
// PIX JÁ PAGO EM CONTA DE SÓCIO VAI PARA A FAMÍLIA (21/12/2026, Lucas, acerto 867 da Joana).
// O Pix que a representante manda JÁ PAGO (com comprovante) é confirmado sozinho, sem divisão no Direcionar (semDirecionamento).
// A ponte da Família (reducer, case "DP", op "confirma") só lê as divisões do Direcionar: o Pix confirmado numa conta de sócio
// ("PF · Marcus · Caixa") ficava fora de Família › PIX revendedoras. Aqui sai a lista do que falta; o reducer lança pelo MESMO
// caminho da confirmação (ffReduz "pix_dir"), que recusa o repetido e o já lançado à mão.
// Chave origemDirecionar = <pedido>#p<linha>.<parte>: a mesma que a auditoria (domain/auditoria-financeira.js) usa para pedido sem divisão,
// e Reabrir o pedido retira (pix_dir_desfaz apaga tudo que começa com "<pedido>#").
// Só entra parte CONFIRMADA pelo Financeiro (ok), de Pix, em pedido sem divisão, ligado ao lançamento do acerto pelo pedido da representante
// (pedidoRep = kitId) ou pelo atendimento interno (internoId). As cópias LFR_<acerto> do navegador não têm esse vínculo e ficam de fora.

var DESDE = "2026-12-01";   // o Pix já pago começou em 07/12/2026; antes disso tudo passava pelo Direcionar

var norm = function(t){ return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); };
var dataLocal = function(ts){ if(!ts) return ""; var d = new Date(Number(ts)-3*3600e3); return isNaN(d) ? "" : d.toISOString().slice(0, 10); };

/** destino FAMÍLIA (sócio, sem prestador) escrito na descrição da parte: "PF · Marcus · Caixa" → Marcus */
function destinoSocioDaParte(pt, destinos){
  if(!pt) return null;
  var lista = (destinos || []).filter(function(z){ return z && z.tipo==="FAMILIA" && z.personaId && !z.prestFamId; });
  if(pt.destinoId){ var porId = lista.filter(function(z){ return z.id===pt.destinoId; })[0]; if(porId) return porId; }
  var segs = String(pt.descricao || "").split("·").map(norm).filter(Boolean);
  return lista.filter(function(z){ return segs.indexOf(norm(z.nome))>=0; })[0] || null;
}

/** conta do sócio na Família: entre as contas dele sem prestador, a que tem no nome o que vem escrito depois do sócio ("Caixa"; "PF" acha a "Itaú PF"). Sem nada escrito, a única conta dele. Ambíguo = "". */
function contaSocioDaParte(ff, pt, dest){
  var cbs = ((ff && ff.contasBanc) || []).filter(function(c){ return c && c.personaId===dest.personaId && !c.prestadorId; });
  var resto = String(pt.descricao || "").split("·").map(norm).filter(function(x){ return x && x!==norm(dest.nome); });
  var acha = function(rs){ if(!rs.length) return cbs.length===1 ? cbs[0].id : ""; var ach = cbs.filter(function(c){ var n = " "+norm(c.nome)+" "; return rs.every(function(r){ return n.indexOf(" "+r+" ")>=0; }); }); return ach.length===1 ? ach[0].id : ""; };
  return acha(resto) || (resto.indexOf("pf")>=0 ? acha(resto.filter(function(r){ return r!=="pf"; })) : "");
}

/** o que falta lançar na Família: [{origemDirecionar, personaId, contaId, valor, data, origem}] */
function pixJaPagoParaFamilia(est){
  var dps = (est && est.dp && est.dp.pix) || [], lfs = (est && est.lancFin) || [], ff = est && est.ff, destinos = (est && est.cp && est.cp.destinos) || [];
  if(!ff || !Array.isArray(ff.pix) || !destinos.length) return [];
  var feitos = {}, manuais = {}; ff.pix.forEach(function(x){ if(!x) return; if(x.origemDirecionar) feitos[x.origemDirecionar] = 1; else manuais[x.personaId+"|"+x.data+"|"+Math.round((Number(x.valor)||0)*100)+"|"+norm(x.origem)] = 1; });   // lançado à mão: mesma regra do ffReduz "pix_dir" (pessoa, data, valor e nome iguais)
  var porRep = {}, porInt = {}; lfs.forEach(function(x){ if(!x || x.cancelado || x.demo) return; if(x.pedidoRep && !porRep[x.pedidoRep]) porRep[x.pedidoRep] = x; if(x.internoId && !porInt[x.internoId]) porInt[x.internoId] = x; });
  var out = [];
  dps.forEach(function(p){
    if(!p || p.demo || p._apagado || p.status!=="direcionado" || !p.semDirecionamento || (p.divisoes || []).length) return;
    var lf = (p.kitId && porRep[p.kitId]) || (p.internoId && porInt[p.internoId]) || null;
    if(!lf) return;
    (lf.linhas || []).forEach(function(q, li){
      if(!q || q.isento || (q.forma && q.forma!=="pix")) return;
      if(p.pid && q.pid!==p.pid) return;   // representante: só a linha deste pedido
      if(p.internoId && Array.isArray(p.linhas) && p.linhas.indexOf(li)<0) return;   // atendimento interno: só as linhas deste pedido
      (q.partes || []).forEach(function(pt, pj){
        var v = Math.round((Number(pt && pt.valor) || 0)*100)/100; if(!pt || !pt.ok || pt.brinde || !(v>0)) return;
        var dest = destinoSocioDaParte(pt, destinos); if(!dest) return;
        var chave = p.id+"#p"+li+"."+pj; if(feitos[chave]) return;
        var data = /^\d{4}-\d{2}-\d{2}$/.test(q.data || "") ? q.data : dataLocal(pt.confEm || p.confirmadoEm); if(!data || data<DESDE) return;
        var origem = lf.nome || p.revendedora || p.quem || "PIX revendedora"; if(manuais[dest.personaId+"|"+data+"|"+Math.round(v*100)+"|"+norm(origem)]) return;
        out.push({origemDirecionar:chave, personaId:dest.personaId, contaId:contaSocioDaParte(ff, pt, dest), valor:v, data:data, origem:origem});
      });
    });
  });
  return out;
}

export { pixJaPagoParaFamilia, destinoSocioDaParte, contaSocioDaParte };
