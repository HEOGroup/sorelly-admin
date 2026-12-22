// Sorelly Admin · montagem — domain/pix-ja-pago-familia.js
// PIX JÁ PAGO EM CONTA DE SÓCIO VAI PARA A FAMÍLIA (21/12/2026, Lucas, acerto 867 da Joana).
// O Pix que a representante manda JÁ PAGO (com comprovante) é confirmado sozinho, sem divisão no Direcionar (semDirecionamento).
// A ponte da Família (reducer, case "DP", op "confirma") só lê as divisões do Direcionar: o Pix confirmado numa conta de sócio
// ("PF · Marcus · Caixa") ficava fora de Família › PIX revendedoras. Aqui sai a lista do que falta; o reducer lança pelo MESMO
// caminho da confirmação (ffReduz "pix_dir"), que recusa o repetido e o já lançado à mão.
// Chave origemDirecionar = <pedido>#p<linha>.<parte>: a mesma que a auditoria (domain/auditoria-financeira.js) usa para pedido sem divisão,
// e Reabrir o pedido retira (pix_dir_desfaz apaga tudo que começa com "<pedido>#").
// 22/12/2026 (Lucas, acerto 1170): a conta escolhida na parte já lança, como Aguardando, sem esperar a confirmação; trocar a conta ou o valor acompanha (ajustesPixJaPagoFamilia, só no acerto em que a pessoa mexeu).
// A lista geral (pixJaPagoParaFamilia) continua como rede de segurança: só entra parte CONFIRMADA pelo Financeiro (ok), de Pix, em pedido sem divisão, ligado ao lançamento do acerto pelo pedido da representante
// (pedidoRep = kitId) ou pelo atendimento interno (internoId). As cópias LFR_<acerto> do navegador não têm esse vínculo e ficam de fora.

import { ehPixJaPago, partesJaPagas, pedidoDoLf } from "@/apps/montagem/domain/pix-ja-pago-fornecedor";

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

var cent = function(v){ return Math.round((Number(v) || 0)*100); };
var diasEntre = function(a, b){ return Math.abs(new Date(a+"T12:00:00")-new Date(b+"T12:00:00"))/864e5; };
/** o mesmo Pix já lançado à mão: mesma pessoa, mesmo valor, até 5 dias, e um nome começa com o outro ("Yasmin Cristina"; "Simone Vieira (Boleto M2)") */
function jaLancadoAMao(ff, personaId, valor, data, nome){ var n = norm(nome); if(n.indexOf(" ")<0) return false;
  return ff.pix.some(function(x){ var m = x && norm(x.origem); return !!x && !x.origemDirecionar && x.personaId===personaId && cent(x.valor)===cent(valor) && !!x.data && diasEntre(x.data, data)<=5 && m.indexOf(" ")>0 && ((m+" ").indexOf(n+" ")===0 || (n+" ").indexOf(m+" ")===0); }); }

/**
 * O que muda na Família depois que a pessoa mexeu no lançamento do acerto (lf; lfAntes = como estava). Lista de ações do ffReduz:
 *  "pix_dir" (conta de sócio escolhida: entra como Aguardando) e "pix_dir_ajusta" (trocou a conta ou o valor; retirar = a conta não é mais de sócio).
 * O que a Família já auditou (Confirmado ou Não identificado) não muda sozinho.
 */
function ajustesPixJaPagoFamilia(est, lf, lfAntes){
  var ff = est && est.ff, destinos = (est && est.cp && est.cp.destinos) || [], out = [];
  if(!ff || !Array.isArray(ff.pix) || !destinos.length || !lf) return out;
  ((est.dp && est.dp.pix) || []).forEach(function(p){
    if(!p || p.demo || !p.semDirecionamento || p.status!=="direcionado" || !pedidoDoLf(p, lf)) return;
    var novo = ehPixJaPago(p), livre = Object.assign({}, p, {divisoes:[]}), usados = {};   // pedido que ganhou divisão na edição do acerto não lança por aqui, mas o que já nasceu daqui acompanha
    var id = function(li, pj){ return p.pid ? "."+pj : li+"."+pj; };   // com código de pagamento a linha é única: a posição pode mudar
    var regs = {}; ff.pix.forEach(function(x){ var m = /^(.+)#p(\d+)\.(\d+)$/.exec(String((x && x.origemDirecionar) || "")); if(m && m[1]===p.id) regs[id(+m[2], +m[3])] = x; });
    var antes = {}; partesJaPagas(livre, lfAntes).forEach(function(z){ antes[id(z.li, z.pj)] = z.pt; });
    partesJaPagas(livre, lf).forEach(function(z){
      var k = id(z.li, z.pj), reg = regs[k], dest = destinoSocioDaParte(z.pt, destinos), v = cent(z.pt.valor)/100; usados[k] = 1;
      if(!reg){ if(!dest || !novo) return;
        var data = /^\d{4}-\d{2}-\d{2}$/.test(z.q.data || "") ? z.q.data : dataLocal(p.confirmadoEm || Date.now()), origem = lf.nome || p.revendedora || p.quem || "PIX revendedora";
        if(!data || data<DESDE || jaLancadoAMao(ff, dest.personaId, v, data, origem)) return;
        out.push({op:"pix_dir", origemDirecionar:p.id+"#p"+z.li+"."+z.pj, personaId:dest.personaId, contaId:contaSocioDaParte(ff, z.pt, dest), valor:v, data:data, origem:origem}); return; }
      if((reg.auditoria || "PENDENTE")!=="PENDENTE") return;
      if(!dest){ out.push({op:"pix_dir_ajusta", id:reg.id, retirar:true}); return; }
      var a = {}, cta = contaSocioDaParte(ff, z.pt, dest), da = antes[k] && destinoSocioDaParte(antes[k], destinos);
      if(reg.personaId!==dest.personaId){ a.personaId = dest.personaId; a.contaId = cta; }
      else if(cta && cta!==reg.contaId && da && contaSocioDaParte(ff, antes[k], da)!==cta) a.contaId = cta;   // só quando a conta mudou agora: a conta acertada à mão na Família fica
      if(cent(reg.valor)!==cent(v)) a.valor = v;
      if(Object.keys(a).length) out.push(Object.assign({op:"pix_dir_ajusta", id:reg.id}, a)); });
    Object.keys(regs).forEach(function(k){ if(!usados[k] && (regs[k].auditoria || "PENDENTE")==="PENDENTE") out.push({op:"pix_dir_ajusta", id:regs[k].id, retirar:true}); });   // a parte saiu do acerto
  });
  return out;
}

/** o que falta lançar na Família: [{origemDirecionar, personaId, contaId, valor, data, origem}] */
function pixJaPagoParaFamilia(est){
  var dps = (est && est.dp && est.dp.pix) || [], lfs = (est && est.lancFin) || [], ff = est && est.ff, destinos = (est && est.cp && est.cp.destinos) || [];
  if(!ff || !Array.isArray(ff.pix) || !destinos.length) return [];
  var feitos = {}, manuais = {}; ff.pix.forEach(function(x){ if(!x) return; if(x.origemDirecionar){ feitos[x.origemDirecionar] = 1; feitos[String(x.origemDirecionar).replace(/#p\d+\./, "#pid.")] = 1; } else manuais[x.personaId+"|"+x.data+"|"+Math.round((Number(x.valor)||0)*100)+"|"+norm(x.origem)] = 1; });   // lançado à mão: mesma regra do ffReduz "pix_dir" (pessoa, data, valor e nome iguais)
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
        var chave = p.id+"#p"+li+"."+pj; if(feitos[chave] || (p.pid && feitos[p.id+"#pid."+pj])) return;   // com código de pagamento a posição da linha pode ter mudado
        var data = /^\d{4}-\d{2}-\d{2}$/.test(q.data || "") ? q.data : dataLocal(pt.confEm || p.confirmadoEm); if(!data || data<DESDE) return;
        var origem = lf.nome || p.revendedora || p.quem || "PIX revendedora"; if(manuais[dest.personaId+"|"+data+"|"+Math.round(v*100)+"|"+norm(origem)]) return;
        out.push({origemDirecionar:chave, personaId:dest.personaId, contaId:contaSocioDaParte(ff, pt, dest), valor:v, data:data, origem:origem});
      });
    });
  });
  return out;
}

export { pixJaPagoParaFamilia, ajustesPixJaPagoFamilia, destinoSocioDaParte, contaSocioDaParte };
