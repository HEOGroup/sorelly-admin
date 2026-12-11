// CONFERÊNCIA DE PAGAMENTOS · SÓCIOS (Marcus, 08/12/2026): Sócio → conta ou prestador → pagamentos.
// SÓ LEITURA do Financeiro familiar (módulo ff): nada é gravado nem recalculado por fora. Contas usadas, as mesmas das telas oficiais:
//  - sócio: previsão de Pix do mês (ff.pixMeta) e recebido = pixDoMes (financeiro-familiar.js);
//  - prestador com dívida: A pagar = saldo no começo do mês (baixaDividas) + dívidas novas do mês; Pago = repasses e descontos do mês (mesma conta do Resumo geral);
//  - conta que só recebe (conta do próprio sócio ou prestador sem dívida): só o total recebido; não tem A pagar, vencimento nem saldo.
// O Pix do Direcionar entra aqui quando o Financeiro familiar já o reconhece (ff.pix / ff.repasses com origemDirecionar): pedido de direcionamento ainda não confirmado não aparece.
// Um Pix repassado a um prestador aparece no prestador; na conta do sócio fica só a parte que não foi repassada (nunca conta duas vezes).
import { baixaDividas, membrosFamilia, pixDoMes, prazoDaDivida } from "@/apps/montagem/domain/financeiro-familiar";

var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
var ROT_AUD = {CONFIRMADO:"Confirmado", PENDENTE:"Aguardando", NAOIDENT:"Não identificado", REJEITADO:"Rejeitado", DIVERG:"Divergência", DIVV:"Divergência de valor", DIVC:"Divergência de conta", DIVD:"Divergência de data"};
var FORA = {REJEITADO:1, NAOIDENT:1};   // não entram no recebido (mesma regra do pixDoMes)
var mesDe = function(x){ return String((x && x.data) || "").slice(0, 7); };
var soma = function(l, k){ return r2(l.reduce(function(t, x){ return t+(Number(x[k])||0); }, 0)); };

// sócios na ordem da família (Marcus, Anamaria, Marco Antonio, Ana Beatriz) e depois os outros sócios cadastrados; casas e a própria Sorelly ficam de fora
function sociosDe(ff){
  var ps = ff.personas || [], base = membrosFamilia(ff), extra = ps.filter(function(p){ return p.tipo==="SOCIO" && p.ativo!==false && p.id!=="sorelly" && base.indexOf(p.id)<0; }).map(function(p){ return p.id; });
  return base.concat(extra).map(function(id){ return ps.find(function(p){ return p.id===id; }); }).filter(Boolean);
}

function sociosConferencia(ff, mes, hoje){
  if(!ff || !ff.personas) return [];
  var pix = ff.pix || [], reps = ff.repasses || [], divs = ff.dividas || [], contas = ff.contasBanc || [];
  var pixPorId = {}; pix.forEach(function(x){ pixPorId[x.id] = x; });
  var repassadoDe = {}; reps.forEach(function(r){ if(r.origemPixLancId) repassadoDe[r.origemPixLancId] = r2((repassadoDe[r.origemPixLancId]||0)+(Number(r.valor)||0)); });
  var antes = function(x){ return mesDe(x)<mes; }, noMes = function(x){ return mesDe(x)===mes; };
  var divAntes = divs.filter(antes), repAntes = reps.filter(antes);
  return sociosDe(ff).map(function(p){
    var filhos = [];
    // 1) prestadores do sócio
    (ff.prest || []).filter(function(pr){ return pr.responsavelId===p.id; }).forEach(function(pr){
      var dPr = divs.filter(function(d){ return d.prestId===pr.id; }), temDivida = dPr.some(function(d){ return d.valor>0; });
      var rMes = reps.filter(function(r){ return r.prestId===pr.id && noMes(r); }), descMes = dPr.filter(function(d){ return d.valor<0 && noMes(d); });
      var pags = rMes.map(function(r){ var px = r.origemPixLancId ? pixPorId[r.origemPixLancId] : null, ck = r.compKey || (px && px.compKey) || "";
        return {id:"r"+r.id, data:r.data, origem:((r.origem==="PIX revendedora" ? (px || {}).origem : "") || r.origem || "—"), conta:r.conta || "—", valor:Number(r.valor)||0, compKey:ck, compNome:r.compNome || (px && px.compNome) || "",
          sit:px ? (ROT_AUD[px.auditoria] || px.auditoria || "—") : ck ? "Com comprovante" : "Sem comprovante", via:(r.origemDirecionar || (px && px.origemDirecionar)) ? "Direcionar" : r.origemPixLancId ? "Pix do sócio" : "Manual"}; })
        .concat(descMes.map(function(d){ return {id:"d"+d.id, data:d.data, origem:d.descricao || d.titulo || "Desconto", conta:"—", valor:-d.valor, compKey:"", sit:"Desconto", via:"Manual"}; }));
      pags.sort(function(a, b){ return String(b.data).localeCompare(String(a.data)); });
      var pago = soma(pags, "valor");
      if(!temDivida){ if(pags.length) filhos.push({id:"pr|"+pr.id, tipo:"Prestador", nome:pr.nome, recebe:true, total:null, pago:pago, falta:null, venc:"", sit:"—", pags:pags}); return; }
      var inicio = r2(baixaDividas({dividas:divAntes, repasses:repAntes}, pr.id).falta), novas = soma(dPr.filter(function(d){ return d.valor>0 && noMes(d); }), "valor"), total = r2(inicio+novas);
      if(!pags.length && (pr.ativo===false || !(total>0.005))) return;   // sem movimento no mês: só entra prestador ativo com valor a pagar (mesma regra do Resumo geral)
      var falta = Math.max(0, r2(total-pago)), bx = baixaDividas(ff, pr.id), abertas = bx.lista.filter(function(d){ return (bx.porId[d.id] || {}).falta>0.005; }).map(function(d){ return prazoDaDivida(d, hoje); }).sort();
      filhos.push({id:"pr|"+pr.id, tipo:"Prestador", nome:pr.nome, recebe:false, total:total, pago:pago, falta:falta, sobra:Math.max(0, r2(pago-total)), venc:abertas[0] || "", sit:falta>0.005 ? (abertas[0] && abertas[0]<hoje ? "Vencido" : "Aberto") : "Quitado", pags:pags});
    });
    // 2) contas do próprio sócio: Pix do mês, só a parte que não foi repassada a prestador
    var porConta = {}, ordem = [];
    pix.filter(function(x){ return x.personaId===p.id && noMes(x); }).forEach(function(x){
      var direto = r2((Number(x.valor)||0)-(repassadoDe[x.id]||0)); if(!(direto>0.005)) return;
      var cb = x.contaId ? contas.find(function(z){ return z.id===x.contaId; }) : null, k = cb ? cb.id : "", fora = !!FORA[x.auditoria];
      if(!porConta[k]){ porConta[k] = {id:"ct|"+p.id+"|"+k, tipo:"Conta", nome:cb ? cb.nome : "Sem conta definida", recebe:true, total:null, pago:0, falta:null, venc:"", sit:"—", pags:[]}; ordem.push(k); }
      porConta[k].pags.push({id:"p"+x.id, data:x.data, origem:x.origem || "—", conta:cb ? cb.nome : "—", valor:direto, parteDe:direto<(Number(x.valor)||0)-0.005 ? Number(x.valor) : 0, compKey:x.compKey || "", compNome:x.compNome || "", sit:ROT_AUD[x.auditoria] || x.auditoria || "—", via:x.origemDirecionar ? "Direcionar" : "Manual", fora:fora});
      if(!fora) porConta[k].pago = r2(porConta[k].pago+direto);
    });
    ordem.map(function(k){ return porConta[k]; }).sort(function(a, b){ return b.pago-a.pago; }).forEach(function(ct){ ct.pags.sort(function(a, b){ return String(b.data).localeCompare(String(a.data)); }); filhos.push(ct); });
    var obr = filhos.filter(function(f){ return !f.recebe; }), meta = Number((ff.pixMeta || {})[p.id+"|"+mes] || 0), rec = pixDoMes(ff, p.id, mes), falta = Math.max(0, r2(meta-rec));
    var aguard = pix.filter(function(x){ return x.personaId===p.id && noMes(x) && x.auditoria==="PENDENTE"; }).length;
    return {id:"s|"+p.id, socio:p.id, nome:p.nome, filhos:filhos, nPrest:filhos.filter(function(f){ return f.tipo==="Prestador"; }).length, nContas:filhos.filter(function(f){ return f.tipo==="Conta"; }).length,
      meta:meta, recebido:rec, falta:meta>0.005 ? falta : null, sit:meta>0.005 ? (falta>0.005 ? "Aberto" : "Quitado") : "—", aguardando:aguard,
      prest:{total:soma(obr, "total"), pago:soma(obr, "pago"), falta:soma(obr, "falta")}};
  });
}
export { sociosConferencia, sociosDe, ROT_AUD };
