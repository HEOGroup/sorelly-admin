// Sorelly Admin · montagem — domain/revisao-financeira.js
// REVISÃO DO FINANCEIRO (29/12/2026): uma lista só com o que as travas de duplicidade seguraram ou marcaram, e as ações para resolver.
// Fontes: exceções de Pix (pf.pixRevisar, domain/pix-identidade.js), lançamentos ligados a um Pix do Direcionar (vinculoPix),
// passadas da maquininha com `revisar`, `aviso` ou `maqPresumida` e passadas retiradas (pf.mqRetiradas, domain/passada-identidade.js).
// Só regra: a tela é pages/pf/Revisao.js. As ações entram pelo pfReduz (ops "rev_*"); aqui o pf já é a cópia que o pfReduz fez.
// Toda ação: confere a permissão (a mesma de editar pagamento em Negociações), o alvo (se mudou desde que a tela leu, recusa), grava histórico e tem desfazer.
import { excecoesPix, vincularPagamento } from "@/apps/montagem/domain/pix-identidade";
import { fortesDe } from "@/apps/montagem/domain/passada-identidade";
import { podeConferirPag, podeFinanceiro } from "@/apps/montagem/domain/equipe";

var TIPO = {pixDup:"Possível duplicidade de Pix", pixVinc:"Pix ligado a lançamento manual", mqRev:"Passada para revisar", mqRet:"Passada retirada", mqPres:"Passada com adquirente presumida", mqAviso:"Aviso de lançamento parecido"};
var MOTIVO_PIX = {"mesmo-comprovante-outro-cadastro":"Mesmo comprovante em lançamento de outro cadastro", "mesmo-comprovante-outro-valor":"Mesmo comprovante com outro valor",
  "mesmo-valor-manual":"Lançamento manual de mesmo valor e mesma revendedora", "coberto-por-manuais":"Valor já coberto por lançamentos manuais"};
var CAMPOS_MQ = {revisar:1, aviso:1, maqPresumida:1};
function cent(v){ return Math.round((Number(v) || 0)*100); }
function base(o){ return String(o || "").split("~")[0]; }
function podeRevisar(usuario){ return podeConferirPag(usuario) || podeFinanceiro(usuario); }
function nomeForn(pf, id){ var f = ((pf && pf.fornecedores) || []).filter(function(x){ return x && String(x.id)===String(id); })[0]; return f ? f.nome : ""; }

// ---------- linhas da tela (puro) ----------
// Cada linha: {id, tipo, cod, situacao, origem, data, fornId, fornecedor, valor, motivo, efeito, lanc, acoes:[{rot, op, args}], comp:{tipo, reg}}
function linhasRevisao(pf){
  var out = [], mqNome = nomeForn(pf, pf && pf.mqFornId) || "Maquininha";
  var refP = function(p){ return {origemPix:p.origemPix || "", valor:p.valor, data:p.data}; };
  var passada = function(p, cod, campo, motivo, aberta){
    out.push({id:cod+":"+p.id+":"+(p.origemPix || "")+":"+p.data, tipo:TIPO[cod], cod:cod, situacao:aberta ? "Aberta" : "Resolvida", origem:p.origemPix || "Lançada à mão", data:p.data, fornId:pf.mqFornId, fornecedor:mqNome, valor:Number(p.valor) || 0,
      motivo:motivo, efeito:"Conta no bruto", lanc:"Passada nº "+p.id+" · "+(p.maq || ""), comp:p.origemPix ? {tipo:"origem", reg:p.origemPix} : null,
      acoes:[aberta ? {rot:"Conferida, manter", op:"rev_passada_manter", args:{id:p.id, campo:campo, ref:Object.assign(refP(p), {marca:p[campo]})}} : {rot:"Desfazer", op:"rev_passada_manter_desfaz", args:{id:p.id, campo:campo, ref:refP(p)}}]}); };
  excecoesPix(pf).forEach(function(x){
    out.push({id:"pd:"+x.origemPix, tipo:TIPO.pixDup, cod:"pixDup", situacao:"Aberta", origem:x.origemPix, data:x.data, fornId:x.fornId, fornecedor:nomeForn(pf, x.fornId), valor:Number(x.valor) || 0, motivo:MOTIVO_PIX[x.motivo] || x.txt || x.motivo || "",
      efeito:"Reservado, não abate", lanc:(x.lancs || []).map(function(n){ return "nº "+n; }).join(", "), comp:{tipo:"origem", reg:x.origemPix},
      acoes:((x.lancs || []).length===1 ? [{rot:"É o mesmo pagamento", op:"rev_pix_mesmo", args:{origemPix:x.origemPix, lancId:x.lancs[0], ref:{valor:x.valor}}}] : []).concat([{rot:"É outro pagamento", op:"rev_pix_outro", args:{origemPix:x.origemPix, ref:{valor:x.valor}}}])}); });
  ((pf && pf.pixRevisar) || []).forEach(function(x){ if(!x || !x.resolvido) return; var mesmo = x.resolvido.como==="mesmo";
    out.push({id:"pr:"+x.origemPix, tipo:TIPO.pixDup, cod:"pixDup", situacao:"Resolvida", origem:x.origemPix, data:x.data, fornId:x.fornId, fornecedor:nomeForn(pf, x.fornId), valor:Number(x.valor) || 0, motivo:MOTIVO_PIX[x.motivo] || x.txt || "",
      efeito:mesmo ? "Já abate pelo lançamento nº "+x.resolvido.lancId : "Liberado, abate na próxima confirmação", lanc:mesmo ? "nº "+x.resolvido.lancId : (x.lancs || []).map(function(n){ return "nº "+n; }).join(", "), comp:{tipo:"origem", reg:x.origemPix},
      acoes:[{rot:"Desfazer", op:"rev_pix_desfaz", args:{origemPix:x.origemPix}}]}); });
  var daRevisao = {}; ((pf && pf.pixRevisar) || []).forEach(function(x){ if(x && x.resolvido && x.resolvido.como==="mesmo") daRevisao[base(x.origemPix)] = 1; });
  ((pf && pf.lancamentos) || []).forEach(function(l){ if(!l || l.retirado || !l.vinculoPix || daRevisao[base(l.vinculoPix.origem)]) return;
    out.push({id:"pv:"+l.id, tipo:TIPO.pixVinc, cod:"pixVinc", situacao:"Resolvida", origem:l.vinculoPix.origem || l.origemPix || "", data:l.data, fornId:l.fornId, fornecedor:nomeForn(pf, l.fornId), valor:Number(l.valor) || 0,
      motivo:l.vinculoPix.por==="arquivo" ? "Mesmo arquivo de comprovante" : l.vinculoPix.por==="revisao" ? "Ligado na revisão" : "Mesmo identificador do Pix", efeito:"Já abate, uma vez", lanc:"nº "+l.id, comp:{tipo:"pf", reg:l}, acoes:[]}); });
  ((pf && pf.mqPassadas) || []).forEach(function(p){ if(!p) return; var okk = p.revOk || {};
    if(p.revisar) passada(p, "mqRev", "revisar", p.revisar, true); else if(okk.revisar) passada(p, "mqRev", "revisar", okk.revisar.valor, false);
    if(p.aviso) passada(p, "mqAviso", "aviso", p.aviso, true); else if(okk.aviso) passada(p, "mqAviso", "aviso", okk.aviso.valor, false);
    if(p.maqPresumida) passada(p, "mqPres", "maqPresumida", "Adquirente não informada: gravada como "+(p.maq || "Getnet"), true); else if(okk.maqPresumida) passada(p, "mqPres", "maqPresumida", "Adquirente conferida: "+(p.maq || ""), false);
    if(p.restaurada) out.push({id:"mt:"+p.id+":"+(p.origemPix || "")+":"+p.data, tipo:TIPO.mqRet, cod:"mqRet", situacao:"Resolvida", origem:p.origemPix || "", data:p.data, fornId:pf.mqFornId, fornecedor:mqNome, valor:Number(p.valor) || 0,
      motivo:p.restaurada.motivo || "", efeito:"Restaurada, conta no bruto", lanc:"Passada nº "+p.id+" · "+(p.maq || ""), comp:p.origemPix ? {tipo:"origem", reg:p.origemPix} : null, acoes:[{rot:"Desfazer", op:"rev_passada_restaurar_desfaz", args:{id:p.id, ref:refP(p)}}]}); });
  ((pf && pf.mqRetiradas) || []).forEach(function(p, i){ if(!p) return;
    out.push({id:"mr:"+p.id+":"+(p.origemPix || "")+":"+(p.retiradaEm || i), tipo:TIPO.mqRet, cod:"mqRet", situacao:"Aberta", origem:p.origemPix || "", data:p.data, fornId:pf.mqFornId, fornecedor:mqNome, valor:Number(p.valor) || 0, motivo:p.retiradaMotivo || "",
      efeito:"Não conta no bruto", lanc:"Passada nº "+p.id+" · "+(p.maq || ""), comp:p.origemPix ? {tipo:"origem", reg:p.origemPix} : null, acoes:[{rot:"Restaurar", op:"rev_passada_restaurar", args:{id:p.id, ref:Object.assign(refP(p), {retiradaEm:p.retiradaEm || ""})}}]}); });
  return out;
}
// contagem e soma por tipo (só as abertas, e os Pix já ligados): para relatório
function resumoRevisao(pf){ var r = {}; linhasRevisao(pf).forEach(function(l){ var k = l.tipo+(l.situacao==="Resolvida" && l.cod!=="pixVinc" ? " · resolvida" : ""); r[k] = r[k] || {n:0, cent:0}; r[k].n++; r[k].cent += cent(l.valor); }); return r; }

// ---------- ações (mudam o pf copiado pelo pfReduz) ----------
// h = {hoje, soma(pf, mes), sincBruto(pf, mes, antes), proxId(pf), brl(v)}. Devolve {msg} ou {erro}.
function aplicarRevisao(pf, s, a, h){
  if(!podeRevisar(s && s.usuario)) return {erro:"Só o Financeiro ou a direção resolvem a revisão."};
  var quem = a.por || "", R = a.ref || {}, MUDOU = "O registro mudou em outra tela. Atualize e confira de novo.";
  var hist = function(x, antes, depois){ (x.hist = x.hist || []).push({em:h.hoje, por:quem, antes:antes, depois:depois}); };
  var umaPassada = function(){ var l = (pf.mqPassadas || []).filter(function(p){ return p.id===a.id && String(p.origemPix || "")===String(R.origemPix || "") && cent(p.valor)===cent(R.valor) && p.data===R.data; }); return l.length===1 ? l[0] : null; };
  var comBruto = function(mes, fn){ var antes = h.soma(pf, mes); fn(); h.sincBruto(pf, mes, antes); };
  var excecao = function(){ return (pf.pixRevisar || []).filter(function(x){ return x && x.origemPix===a.origemPix; })[0] || null; };
  switch(a.op){
    case "rev_passada_manter": { var p = umaPassada(), campo = a.campo; if(!CAMPOS_MQ[campo]) return {erro:"Marca desconhecida."}; if(!p) return {erro:MUDOU};
      if(!p[campo]) return {erro:"Esta passada já foi conferida."}; if(campo!=="maqPresumida" && p[campo]!==R.marca) return {erro:MUDOU};
      p.revOk = Object.assign({}, p.revOk); p.revOk[campo] = {valor:p[campo], por:quem, em:h.hoje}; var txt = campo==="maqPresumida" ? "Adquirente presumida" : String(p[campo]); delete p[campo];
      hist(p, "Para revisar: "+txt, "Conferida, mantida"); return {msg:"Passada nº "+p.id+" conferida e mantida"}; }
    case "rev_passada_manter_desfaz": { var p2 = umaPassada(), c2 = a.campo; if(!p2) return {erro:MUDOU}; if(!p2.revOk || !p2.revOk[c2]) return {erro:"Não há conferência para desfazer."};
      p2[c2] = p2.revOk[c2].valor; var rk = Object.assign({}, p2.revOk); delete rk[c2]; if(Object.keys(rk).length) p2.revOk = rk; else delete p2.revOk;
      hist(p2, "Conferida, mantida", "Voltou para revisão"); return {msg:"Passada nº "+p2.id+" voltou para revisão"}; }
    case "rev_passada_restaurar": { var lr = (pf.mqRetiradas || []).filter(function(p){ return p.id===a.id && String(p.origemPix || "")===String(R.origemPix || "") && cent(p.valor)===cent(R.valor) && p.data===R.data && String(p.retiradaEm || "")===String(R.retiradaEm || ""); });
      if(lr.length!==1) return {erro:"Esta passada já foi restaurada ou mudou em outra tela."}; var r = lr[0], fr = fortesDe(r).filter(function(f){ return f.indexOf("aut:")===0; });
      var outra = (pf.mqPassadas || []).filter(function(p){ return (r.origemPix && p.origemPix===r.origemPix) || (fr.length && fortesDe(p).some(function(f){ return fr.indexOf(f)>=0; })); })[0];
      if(outra) return {erro:"A linha de origem já tem a passada nº "+outra.id+" ("+h.brl(outra.valor)+"). Restaurar criaria uma cópia."};
      var nova = Object.assign({}, r); delete nova.retiradaEm; delete nova.retiradaPor; delete nova.retiradaMotivo;
      if((pf.mqPassadas || []).some(function(p){ return p.id===nova.id; })) nova.id = h.proxId(pf);
      nova.mantida = {por:quem, em:h.hoje}; nova.restaurada = {em:h.hoje, por:quem, motivo:r.retiradaMotivo || "", retiradaEm:r.retiradaEm || "", retiradaPor:r.retiradaPor || ""};
      hist(nova, "Retirada: "+(r.retiradaMotivo || "sem motivo"), "Restaurada: volta a contar no bruto");
      comBruto(String(nova.data).slice(0, 7), function(){ pf.mqPassadas.push(nova); }); pf.mqRetiradas = pf.mqRetiradas.filter(function(p){ return p!==r; });
      return {msg:"Passada nº "+nova.id+" restaurada · "+h.brl(nova.valor)}; }
    case "rev_passada_restaurar_desfaz": { var p3 = umaPassada(); if(!p3) return {erro:MUDOU}; if(!p3.restaurada) return {erro:"Esta passada não veio de uma restauração."};
      var volta = Object.assign({}, p3, {retiradaEm:p3.restaurada.retiradaEm || h.hoje, retiradaPor:p3.restaurada.retiradaPor || quem, retiradaMotivo:p3.restaurada.motivo || ""}); delete volta.restaurada; delete volta.mantida;
      hist(volta, "Restaurada", "Restauração desfeita: não conta no bruto");
      comBruto(String(p3.data).slice(0, 7), function(){ pf.mqPassadas = pf.mqPassadas.filter(function(p){ return p!==p3; }); }); pf.mqRetiradas = (pf.mqRetiradas || []).concat([volta]);
      return {msg:"Restauração desfeita · passada nº "+p3.id}; }
    case "rev_pix_mesmo": case "rev_pix_outro": { var x = excecao(); if(!x) return {erro:"Exceção não encontrada."};
      if(x.resolvido || excecoesPix(pf).indexOf(x)<0) return {erro:"Esta exceção já foi resolvida."}; if(cent(x.valor)!==cent(R.valor)) return {erro:MUDOU};
      if(a.op==="rev_pix_outro"){ x.liberado = true; x.resolvido = {como:"outro", por:quem, em:h.hoje}; hist(x, "Possível duplicidade", "É outro pagamento: liberado para a próxima confirmação lançar"); return {msg:"Liberado · a próxima confirmação lança "+h.brl(x.valor)}; }
      var l = (pf.lancamentos || []).filter(function(z){ return z && z.id===a.lancId; })[0]; if(!l || l.retirado) return {erro:"O lançamento nº "+a.lancId+" não existe mais ou foi retirado."};
      if(String(l.fornId)!==String(x.fornId)) return {erro:"O lançamento nº "+l.id+" é de outro cadastro. Um pagamento nunca é ligado a outro fornecedor."};
      if(R.lancValor!=null && cent(l.valor)!==cent(R.lancValor)) return {erro:MUDOU};
      if(cent(l.valor)!==cent(x.valor)) return {erro:"O lançamento nº "+l.id+" tem outro valor ("+h.brl(l.valor)+"). Corrija o lançamento antes de ligar."};
      var antes = {tinhaOrigem:!!l.origemPix, vinculoAntes:l.vinculoPix || null, e2eAntes:l.e2e || ""};
      if(!vincularPagamento(l, {origemPix:x.origemPix, por:quem}, {por:"revisao"}, h.hoje)) return {erro:"Este Pix já está ligado ao lançamento nº "+l.id+"."};
      l.hist[l.hist.length-1] = {em:h.hoje, por:quem, antes:"Possível duplicidade de Pix ("+x.origemPix+")", depois:"É o mesmo pagamento: ligado a este lançamento, nenhum lançamento novo"};
      x.resolvido = Object.assign({como:"mesmo", lancId:l.id, por:quem, em:h.hoje}, antes); hist(x, "Possível duplicidade", "É o mesmo pagamento do lançamento nº "+l.id);
      return {msg:"Ligado ao lançamento nº "+l.id+" · nada novo foi lançado"}; }
    case "rev_pix_desfaz": { var y = excecao(); if(!y || !y.resolvido) return {erro:"Não há decisão para desfazer."}; var rs = y.resolvido;
      if(rs.como==="outro"){ var ja = (pf.lancamentos || []).filter(function(z){ return z && !z.retirado && z.origemPix && base(z.origemPix)===base(y.origemPix); })[0]; if(ja) return {erro:"Este Pix já foi lançado (nº "+ja.id+"). Retire o lançamento antes."}; }
      else { var l2 = (pf.lancamentos || []).filter(function(z){ return z && z.id===rs.lancId; })[0];
        if(l2){ if(!l2.vinculoPix || l2.vinculoPix.origem!==y.origemPix) return {erro:MUDOU};
          if(rs.tinhaOrigem) l2.origensVinculadas = (l2.origensVinculadas || []).filter(function(o){ return o!==y.origemPix; }); else if(l2.origemPix===y.origemPix) delete l2.origemPix;
          if(l2.origensVinculadas && !l2.origensVinculadas.length) delete l2.origensVinculadas; if(rs.vinculoAntes) l2.vinculoPix = rs.vinculoAntes; else delete l2.vinculoPix;
          hist(l2, "Ligado ao Pix "+y.origemPix+" na revisão", "Ligação desfeita"); } }
      delete y.resolvido; delete y.liberado; hist(y, rs.como==="mesmo" ? "É o mesmo pagamento" : "É outro pagamento", "Decisão desfeita: voltou para revisão"); return {msg:"Decisão desfeita · voltou para revisão"}; }
    default: return {erro:"Operação desconhecida."};
  }
}

export { TIPO, MOTIVO_PIX, podeRevisar, linhasRevisao, resumoRevisao, aplicarRevisao };
