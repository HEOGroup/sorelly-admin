// VALOR MUDADO NO ATENDIMENTO DEPOIS DE DIRECIONADO (Lucas, 23/12/2026, acerto 001363: R$ 1.665,60 virou R$ 1.500,00 + R$ 165,60).
// O pedido já direcionado ficava com o valor antigo e a parte nova virava outro pedido: Negociações e a Conferência somavam R$ 165,60 a mais.
// Agora o pedido direcionado acompanha a REDUÇÃO (mesma conta, mesmo destino) e deixa a marca ajusteAtend; o lançamento de Negociações segue essa marca.
// Só com certeza: Pix de uma linha, uma parte e uma divisão. Aumento não entra sozinho (poderia passar do saldo do fornecedor): vira aviso na Conferência. Peças puras.
var cent = function(v){ return Math.round((Number(v)||0)*100); }, din = function(c){ return (c/100).toFixed(2).replace(".", ","); };

// pedido = dp já direcionado; abertas = pagamentos do reenvio. Devolve o pedido ajustado, ou o mesmo pedido
function reduzirDirecionado(p, abertas, por, ts){
  if(!p || p.status!=="direcionado" || !Array.isArray(p.linhas) || p.linhas.length!==1 || (p.divisoes||[]).length!==1 || (p.partes||[]).length!==1) return p;
  if((p.recebimentos||[]).length || (p.isencoes||[]).length || p.etapaManual || p.corr || p.edAc) return p;
  var d = p.divisoes[0], l = (abertas||[]).find(function(x){ return x && x.linha===p.linhas[0]; });
  if(!d || (d.via||"pix")!=="pix" || !l || l.brinde || (l.forma||"pix")!=="pix") return p;
  var de = cent(d.valor), para = cent(l.valor); if(cent(p.valor)!==de || !(para>0) || para>=de) return p;
  var v = para/100;
  return Object.assign({}, p, {valor:v, partes:[Object.assign({}, p.partes[0], {valor:v})], divisoes:[Object.assign({}, d, {valor:v})],
    ajusteAtend:(p.ajusteAtend||[]).concat([{ts:ts, por:por||"", de:de/100, para:v}]), historico:(p.historico||[]).concat([{ts:ts, por:por||"", acao:"valor mudou no atendimento", motivo:"De R$ "+din(de)+" para R$ "+din(para)}])});
}
// lançamento de Negociações segue a marca do pedido. Conferido e retirado não mudam; pagamento repartido entre vencimentos também não.
function seguirAjusteAtend(pf, dpPix, data){
  if(!pf || !Array.isArray(pf.lancamentos)) return pf;
  var aj = {}; (dpPix||[]).forEach(function(p){ if(p && p.status==="direcionado" && (p.ajusteAtend||[]).length && (p.divisoes||[]).length===1) aj[p.id+"#0"] = p; });
  if(!Object.keys(aj).length) return pf;
  var mudou = false, ls = pf.lancamentos.map(function(l){ var p = l && l.origemPix && aj[l.origemPix]; if(!p || l.conferido || l.retirado) return l;
    if(pf.lancamentos.some(function(x){ return x!==l && x && !x.retirado && String(x.origemPix||"").indexOf(l.origemPix+"~")===0; })) return l;
    var u = p.ajusteAtend[p.ajusteAtend.length-1], para = cent(p.divisoes[0].valor); if(cent(u.para)!==para || cent(l.valor)===para || !p.ajusteAtend.some(function(a){ return cent(a.de)===cent(l.valor); })) return l;
    mudou = true; return Object.assign({}, l, {valor:para/100, valorAntesEdicao:l.valorAntesEdicao!=null ? l.valorAntesEdicao : l.valor, hist:(l.hist||[]).concat([{em:data, por:u.por, antes:"Atendimento mudou o valor de "+din(cent(l.valor))+" para "+din(para)}])}); });
  return mudou ? Object.assign({}, pf, {lancamentos:ls}) : pf;
}

export { reduzirDirecionado, seguirAjusteAtend };
