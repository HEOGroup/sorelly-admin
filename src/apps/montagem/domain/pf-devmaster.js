// Sorelly Admin · montagem — domain/pf-devmaster.js
// RESUMO GERAL (Lucas, 22/12/2026): 1) a marca "Devmaster" de cada linha (já conferida no admin e lançada na DevMaster) e 2) o total só das linhas que passaram no filtro da coluna.
// A marca fica em pf.devmaster["2026-12|<id da linha>"] = {por, em, total, pago}. Entra o mês porque a mesma conta pode aparecer em outro mês como atraso (é outra linha).
// Linha marcada não abre: para mexer, primeiro desmarca. Vista "Só total": a linha junta várias contas (l.ids); marcar vale para todas elas.
var chaveDev = function(mes, id){ return mes+"|"+id; };
var idsDaLinha = function(l){ return l && l.ids && l.ids.length ? l.ids : l ? [l.id] : []; };

// {marca: a primeira marca achada, todas: todas as contas da linha estão marcadas, trava: alguma está marcada (a linha não abre)}
function situacaoDev(pf, mes, l){
  if(!l || l.sub) return {marca:null, todas:false, trava:false};
  var m = (pf && pf.devmaster) || {}, ids = idsDaLinha(l), feitas = ids.map(function(id){ return m[chaveDev(mes, id)]; }).filter(Boolean);
  return {marca:feitas[0] || null, todas:ids.length>0 && feitas.length===ids.length, trava:feitas.length>0};
}
var textoDev = function(sit){ return sit.todas ? "Conferido" : sit.trava ? "Conferido em parte" : "Não conferido"; };   // o que aparece no filtro da coluna

// muda a cópia do estado (pf) recebida; linhas = as contas da linha com o valor da hora em que foi marcada
function marcarDev(pf, mes, contas, marcado, por, em){
  pf.devmaster = pf.devmaster || {};
  contas.forEach(function(x){
    var ch = chaveDev(mes, x.id);
    if(!marcado) delete pf.devmaster[ch];
    else if(!pf.devmaster[ch]) pf.devmaster[ch] = {por:por || "", em:em, total:Math.round((Number(x.total) || 0)*100)/100, pago:Math.round((Number(x.pago) || 0)*100)/100};
  });
  return marcado ? "Conferido e lançado na DevMaster" : "Desmarcado: a linha já pode ser aberta";
}

// linhas de conta (sem as de TOTAL) que passaram no filtro; ids null = tabela ainda sem filtro
function soFiltradas(lista, ids){ return lista.filter(function(l){ return !l.sub && (!ids || ids.indexOf(l.id)>=0); }); }
function somaLinhas(linhas){ var s = function(k){ return Math.round(linhas.reduce(function(t, l){ return t+(Number(l[k]) || 0); }, 0)*100)/100; }; return {total:s("total"), pago:s("pago"), aberto:s("aberto")}; }

export { chaveDev, idsDaLinha, situacaoDev, textoDev, marcarDev, soFiltradas, somaLinhas };
