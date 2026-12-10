// Sorelly Admin · montagem — domain/comprovantes-rep.js
// MAIS DE UM COMPROVANTE NO MESMO PAGAMENTO (10/12/2026, Marcus: "liberar o uso, tirar essas travas"; casos Vanessa/Sandra e Jessica/Patricia).
// A revendedora pagou um valor em dois ou mais Pix (ou mandou o comprovante em mais de um print): a representante junta os outros arquivos ao MESMO pagamento,
// sem excluir nem lançar de novo ("+ Outro comprovante" no cartão do pagamento). Nada de pedido novo no Direcionar e nada é confirmado.
// Onde fica: extras da parte do lançamento (lf_LFR_P<kit>.linhas[i].partes[j].extras), marcados rep:true. O Financeiro já vê esses arquivos
// ("Ver comprovante 2" na Conferência, no Direcionar, no Consolidado e no editor do acerto).
// Regras: vão para a primeira parte ainda não confirmada; parte confirmada (ok) não muda; a representante só tira os arquivos que ela mesma juntou;
// os extras do Financeiro ou da direção (sem rep:true) ficam sempre. Peça pura (sem import): serve à tela dela, ao reducer e ao servidor (src/server/rep-pag.js).
// 10/12/2026 (Marcus: "quantos comprovante for"): 20 a mais por pagamento (21 com o principal). O teto só protege o envio: cada foto vai reduzida (~100 KB) e o pedido ao servidor tem limite de tamanho.
export var MAX_EXTRAS_REP = 20;
var chave = function(c){ return String((c && c.url) || "")+"|"+String((c && c.nome) || "")+"|"+(c && c.rep ? 1 : 0); };
var linhaDe = function(lancFin, kitId, pid){ var lf = (lancFin||[]).find(function(x){ return x && x.id==="LFR_P"+kitId; }); return lf ? (lf.linhas||[]).find(function(l){ return l && l.pid===pid; }) || null : null; };
// todos os comprovantes do pagamento (principal de cada parte + extras), sem repetir o mesmo arquivo
export function comprovantesDaLinha(l){
  var out = [];
  ((l && l.partes) || []).forEach(function(q){ [q && q.comprovante].concat((q && q.extras) || []).forEach(function(c){ if(c && c.nome && !out.some(function(y){ return y===c || (y.url && y.url===c.url); })) out.push(c); }); });
  return out;
}
export function comprovantesDoPagamento(lancFin, kitId, pid){ return comprovantesDaLinha(linhaDe(lancFin, kitId, pid)); }
// os arquivos que a representante juntou (rep:true), na ordem
export function extrasRepDaLinha(l){
  var out = [];
  ((l && l.partes) || []).forEach(function(q){ ((q && q.extras) || []).forEach(function(x){ if(x && x.rep && x.url && !out.some(function(y){ return y.url===x.url; })) out.push(x); }); });
  return out;
}
// coloca a lista dela (completa) na primeira parte não confirmada; as que ela tinha juntado saem das outras partes não confirmadas. Devolve a mesma linha quando nada muda.
export function comExtrasRep(l, lista){
  var ps = (l && Array.isArray(l.partes)) ? l.partes : [], alvo = ps.findIndex(function(q){ return q && !q.ok; });
  if(alvo<0) return l;
  var fixos = {}; ps.forEach(function(q){ if(q && q.ok) (q.extras || []).forEach(function(x){ if(x && x.url) fixos[x.url] = 1; }); });
  var novos = (lista || []).filter(function(x){ return x && typeof x.url==="string" && x.url && !fixos[x.url]; }).slice(0, MAX_EXTRAS_REP)
    .map(function(x){ return {nome:String(x.nome || "Comprovante").slice(0, 120), url:x.url, rep:true}; });
  var mudou = false, partes = ps.map(function(q, j){
    if(!q || q.ok) return q;
    var fica = (q.extras || []).filter(function(x){ return !(x && x.rep); }), nova = j===alvo ? fica.concat(novos) : fica;
    if(nova.map(chave).join("\n")===(q.extras || []).map(chave).join("\n")) return q;
    mudou = true; var o = Object.assign({}, q); if(nova.length) o.extras = nova; else delete o.extras; return o;
  });
  return mudou ? Object.assign({}, l, {partes:partes}) : l;
}
// ação da tela dela: a.anexo = arquivo novo {nome, dados} | a.tirar = url do arquivo que sai
export function repExtraComprovante(lancFin, kitId, pid, a){
  return (lancFin || []).map(function(x){
    if(!x || x.id!=="LFR_P"+kitId) return x;
    return Object.assign({}, x, {linhas:(x.linhas || []).map(function(l){
      if(!l || l.pid!==pid) return l;
      var lista = extrasRepDaLinha(l);
      if(a && a.anexo && a.anexo.dados && lista.length<MAX_EXTRAS_REP) lista = lista.concat([{nome:a.anexo.nome, url:a.anexo.dados, rep:true}]);
      if(a && a.tirar) lista = lista.filter(function(y){ return y.url!==a.tirar; });
      return comExtrasRep(l, lista);
    })});
  });
}
