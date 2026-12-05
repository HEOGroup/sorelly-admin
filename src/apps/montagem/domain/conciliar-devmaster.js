// Sorelly Admin · montagem — domain/conciliar-devmaster.js
// Conciliação das pendências do Direcionar com as baixas da DevMaster (Marcus, 05/12/2026). Função pura: não grava nada.
// REGRA: só CONTA DA EMPRESA (CNPJ 34, 46, 59, 67) confirma sozinha, e só com vínculo inequívoco: mesmo cliente (código), mesma conta (numerário),
// mesmo valor em centavos (soma das partes do lançamento naquela conta = soma das baixas do mesmo título) e um único candidato dos dois lados.
// Fornecedor, prestador, sócio/família, Maquininha Banho/Pontual: exigem comprovante + conferência do Financeiro (nunca confirmam aqui).
// Acerto com loja: segue como dívida. Baixa estornada ou que não é REC não conta. É confirmação administrativa, NÃO é conferência de extrato.
var ORIGEM_CONC = "Confirmado por conciliação DevMaster";
var limpa = function(t){ return String(t||"").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); };
// conta escolhida no Admin -> código do numerário na DevMaster (tabela dmacd). Sem conta exata = null (não concilia).
function numerarioDaConta(forma, desc){
  var d = limpa(desc), px = forma==="pix", deb = forma==="debito"; if(!d) return null;
  if(px && /(SICREDI SORELLY 34$|^PIX SICREDI SORELLY 34$)/.test(d)) return "PIX";
  if(px && /SAFRA 34$/.test(d)) return "PBS";
  if(px && /(SERENITY SICREDI SERENITY$|^PIX SICREDI SERENITY 59$)/.test(d)) return "PSS";
  if(px && /^PIX ITAU 59$/.test(d)) return "PIS";
  if(px && /SICREDI SHOPPING 46$/.test(d)) return "PXS";
  if(px && /(SICREDI AXIS 67$|^PIX SICREDI AXIS$)/.test(d)) return "PSA";
  if(/LINK 59$|^LINK SICREDI SERENITY 59$/.test(d)) return "L59";
  if(/^LINK SICREDI SORELLY 46$/.test(d)) return "L46";
  if(/^LINK SICREDI SORELLY 34$/.test(d)) return "L34";
  if(/MAQUININHA SICREDI 59/.test(d)) return deb ? "SCD" : "SCC";
  if(/MAQUININHA ITAU EMPRESA/.test(d)) return deb ? "CDI" : "CCI";
  if(/MAQUININHA SAFRA/.test(d)) return deb ? "DS" : "CS";
  if(/^CREDITO SAFRA 46$/.test(d)) return "CS4";
  if(/^CREDITO SAFRA SORELLY 34$/.test(d)) return "CS3";
  if(/^DEBITO ITAU SERENITY$/.test(d)) return "CDI";
  if(/^DEBITO SICREDI SERENITY 59$/.test(d)) return "SCD";
  return null;
}
var cents = function(v){ return Math.round((Number(v)||0)*100); };
// motivo objetivo de quem não é conta da empresa
function motivoForaDaEmpresa(forma, desc){
  if(forma==="acerto_loja") return "parcela de inadimplência";
  if(forma==="dinheiro") return "dinheiro: regra própria";
  if(!limpa(desc)) return "conta não identificada";
  if(/^CNPJ \d\d [A-Z ]+$/.test(limpa(desc)) || limpa(desc)==="LINK") return "conta não identificada";
  return "conferência financeira necessária";
}
// lancFin = lançamentos do Admin; baixas = linhas da dmabf; codDe(lf) = código do cliente na DevMaster (6 dígitos) ou "".
function conciliar(lancFin, baixas, codDe){
  var usados = {}, partes = [], seguros = [], pendentes = [];
  (lancFin||[]).forEach(function(x){ if(!x || x.demo) return; var cod = codDe(x) || "";
    (x.linhas||[]).forEach(function(l, i){ if(!l || l.tipo!=="pagamento" || l.isento) return;
      var ps = (l.partes && l.partes.length) ? l.partes : [{descricao:"", valor:l.valor, ok:false}];
      ps.forEach(function(q, j){ if(q && q.conc && q.conc.mov) q.conc.mov.forEach(function(m){ usados[m] = 1; });
        partes.push({lf:x.id, nome:x.nome, cod:cod, i:i, j:j, forma:l.forma, desc:q.descricao||"", c:cents(q.valor), ok:!!q.ok, conf:!!x.conferido, n:numerarioDaConta(l.forma, q.descricao), semParte:!(l.partes && l.partes.length)}); }); }); });
  var T = {};   // cliente|numerário -> título -> baixas válidas
  (baixas||[]).forEach(function(b){ if(!b || b.abf_tipo!=="E" || b.abf_tipodoc!=="REC" || b.abf_estornado==="S" || usados[b.abf_codigo]) return;
    var k = b.abf_clifor+"|"+b.abf_numerario, t = String(b.abf_prefixo||"")+String(b.abf_numero||""); T[k] = T[k] || {}; (T[k][t] = T[k][t] || []).push(b); });
  var A = {}, porCli = {};
  partes.forEach(function(p){ if(!p.n){ if(!p.ok && !p.conf) pendentes.push({lf:p.lf, nome:p.nome, i:p.i, j:p.j, c:p.c, motivo:motivoForaDaEmpresa(p.forma, p.desc)}); return; }
    var k = p.lf+"|"+p.n; if(!A[k]){ A[k] = []; var kc = p.cod+"|"+p.n; (porCli[kc] = porCli[kc] || []).push(k); } A[k].push(p); });
  Object.keys(A).forEach(function(k){ var g = A[k], pend = g.filter(function(p){ return !p.ok; }); if(g[0].conf || !pend.length) return;
    var fica = function(m){ pend.forEach(function(p){ pendentes.push({lf:p.lf, nome:p.nome, i:p.i, j:p.j, c:p.c, motivo:m}); }); };
    if(pend.some(function(p){ return p.semParte; })) return fica("conta não identificada");
    if(!g[0].cod) return fica("vínculo incerto: cliente sem código na DevMaster");
    var tit = T[g[0].cod+"|"+g[0].n]; if(!tit) return fica("sem baixa na DevMaster nesta conta");
    var tot = g.reduce(function(s, p){ return s+p.c; }, 0);
    var bate = Object.keys(tit).filter(function(t){ return tit[t].reduce(function(s, b){ return s+cents(b.abf_valor); }, 0)===tot; });
    if(!bate.length) return fica("diferença de valor");
    if(bate.length>1 || porCli[g[0].cod+"|"+g[0].n].length>1) return fica("possível duplicidade");
    var mv = tit[bate[0]];
    seguros.push({lf:g[0].lf, nome:g[0].nome, cod:g[0].cod, numerario:g[0].n, titulo:bate[0], mov:mv.map(function(b){ return b.abf_codigo; }), dataDm:String(mv[0].abf_datapgto||"").slice(0, 10),
      partes:pend.map(function(p){ return {i:p.i, j:p.j, c:p.c}; }), c:pend.reduce(function(s, p){ return s+p.c; }, 0)}); });
  return {seguros:seguros, pendentes:pendentes};
}
// ações oficiais (FIN_LINHA) de um vínculo seguro. Revalida o lançamento ATUAL: parte já confirmada ou alterada não entra (repetir não duplica).
function acoesDaConciliacao(seg, lf, agora){
  if(!lf || lf.id!==seg.lf || lf.conferido) return [];
  var porLinha = {}; seg.partes.forEach(function(p){ (porLinha[p.i] = porLinha[p.i] || []).push(p); });
  var ref = {origem:ORIGEM_CONC, titulo:seg.titulo, mov:seg.mov, numerario:seg.numerario, cliente:seg.cod, dataDm:seg.dataDm, em:agora};
  var acs = Object.keys(porLinha).map(function(i){ var l = (lf.linhas||[])[i]; if(!l || !l.partes) return null; var mudou = false;
    var ps = l.partes.map(function(q, j){ var p = porLinha[i].find(function(z){ return z.j===j; });
      if(!p || q.ok || cents(q.valor)!==p.c || numerarioDaConta(l.forma, q.descricao)!==seg.numerario) return q;
      mudou = true; return Object.assign({}, q, {ok:true, conc:ref}); });
    return mudou ? {type:"FIN_LINHA", id:lf.id, i:Number(i), patch:{partes:ps}, por:"Conciliação DevMaster"} : null; }).filter(Boolean);
  if(!acs.length || lf.finalizado) return acs;
  // lançamento ainda não finalizado: se a conciliação cobre TUDO que faltava, fecha a etapa antes (mesma ordem do Confirmar da tela)
  var falta = (lf.linhas||[]).some(function(l, i){ if(!l || l.tipo!=="pagamento" || l.isento) return false; var a = acs.find(function(z){ return z.i===i; }), ps = a ? a.patch.partes : (l.partes||[]);
    return !ps.length || ps.some(function(q){ return !q.ok; }); });
  return falta ? acs : [{type:"FIN_ETAPA", id:lf.id, patch:{etapaComprovantes:true, finalizado:true, finalizadoTs:agora}}].concat(acs);
}
export { ORIGEM_CONC, numerarioDaConta, motivoForaDaEmpresa, conciliar, acoesDaConciliacao };
