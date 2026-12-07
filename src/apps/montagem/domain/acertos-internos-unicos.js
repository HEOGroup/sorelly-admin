// Sorelly Admin · montagem — domain/acertos-internos-unicos.js
// ACERTO REPETIDO DO ATENDIMENTO INTERNO CONTA UMA VEZ SÓ, NA LEITURA (Marcus, 06/12/2026 · Pagamentos 2.0).
// O que existe no banco (módulo aci): 10 atendimentos de 11/11, 13/11 e 30/11/2026 têm de 2 a 5 registros de acerto (15 registros a mais).
// Nada é apagado nem alterado: os registros ficam como estão. Quem SOMA por registro (Visão geral › Atendimento interno) contava a mesma venda 2 a 5 vezes.
// REPETIDO = mesmo atendimento (internoId) + mesma revendedora + mesmo dia + os MESMOS valores e as mesmas formas de pagamento.
// Diferença real em qualquer campo de valor = NÃO é repetido: os registros continuam na lista e saem em `diferentes`, para alguém decidir qual vale.
// Fica o primeiro registro gravado (o mesmo que a trava do servidor mantém: src/server/trava-acertos.js). Hora, assinatura, nome da conta e formulário não entram na comparação.
// Registro RECRIADO a partir do atendimento (campo `recriado`, lote scripts/aplicar-lote-aci.mjs): traz menos campos que o original. Se o original do mesmo atendimento
// também está na lista (ficou no navegador de quem atendeu) e os campos que o recriado tem são iguais, conta só o original.
// Função pura: não muda a lista recebida nem os registros. Teste: scripts/testar-consolidado-interno-repetidos.mjs
var RELOGIO = {inicioTs:1, fimTs:1};
var OBJETOS_DE_VALOR = ["faixa", "descontoRemarcacao"];
var texto = function(v){ return String(v==null ? "" : v).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); };
var cent = function(v){ return Math.round((Number(v)||0)*100); };
var numero = function(v){ return Math.round(Number(v)*10000)/10000; };
var ehNumero = function(v){ return typeof v==="number" && isFinite(v); };
var ordemId = function(a, b){ var x = String(a.id||""), y = String(b.id||""); return x.length!==y.length ? x.length-y.length : (x<y ? -1 : x>y ? 1 : 0); };

// só o acerto vivo do atendimento interno entra na comparação; o resto da lista passa como está
function ehAcertoInterno(r){ return !!r && typeof r==="object" && r.tipo==="acerto" && !!r.internoId && !r._apagado && !r.cancelado; }
// o código do atendimento sai do cadastro da revendedora (IRV + código) e pode voltar em outro mês: por isso o dia faz parte da identidade
function chaveDoAtendimento(r){ return String(r.internoId)+"|"+texto(r.rev)+"|"+String(r.data||"").slice(0, 10); }
// campos de valor de primeiro nível (todo número do registro, menos o relógio)
function camposDeValor(r){ return Object.keys(r).filter(function(k){ return !RELOGIO[k] && ehNumero(r[k]); }).sort(); }
function listaPagamentos(r){ return (r.pagamentos||[]).map(function(p){ p = p || {}; return texto(p.forma)+":"+cent(p.valor)+":"+(Number(p.parcelas)||1); }).sort().join(";"); }
function listaBrindes(r){ return (r.brindesLancados||[]).map(function(b){ b = b || {}; return texto(b.codigo)+":"+cent(b.valor); }).sort().join(";"); }
function objetoDeValor(v){ return v && typeof v==="object" ? Object.keys(v).sort().map(function(k){ return k+"="+(ehNumero(v[k]) ? numero(v[k]) : String(v[k])); }).join(",") : ""; }
// valores do registro em texto: dois registros com o mesmo texto têm os mesmos valores e as mesmas formas
function valoresDoAcerto(r){
  var nums = camposDeValor(r).map(function(k){ return k+"="+numero(r[k]); }).join(";");
  var objs = OBJETOS_DE_VALOR.map(function(k){ return objetoDeValor(r[k]); }).join("|");
  return nums+"#"+listaPagamentos(r)+"#"+listaBrindes(r)+"#"+(r.acordo ? JSON.stringify(r.acordo) : "")+"#"+objs;
}
// o recriado repete o original quando tudo que ele tem é igual no original
function recriadoRepete(rec, orig){
  var ks = camposDeValor(rec), objs = OBJETOS_DE_VALOR.every(function(k){ return rec[k]==null || objetoDeValor(rec[k])===objetoDeValor(orig[k]); });
  return objs && ks.map(function(k){ return k+"="+numero(rec[k]); }).join(";")===ks.map(function(k){ return k+"="+(ehNumero(orig[k]) ? numero(orig[k]) : "sem"); }).join(";")
    && listaPagamentos(rec)===listaPagamentos(orig) && listaBrindes(rec)===listaBrindes(orig);
}

var memoria = typeof WeakMap==="function" ? new WeakMap() : null;
// Devolve {lista, repetidos, diferentes}:
//   lista      = a mesma lista, na mesma ordem, sem os registros repetidos
//   repetidos  = [{internoId, rev, data, fica, saem:[ids]}] (o que deixou de contar e qual ficou)
//   diferentes = [{internoId, rev, data, ids:[...]}] (mesmo atendimento com valores diferentes: os dois continuam contando, falta decisão)
function acertosInternosUnicos(lista){
  if(!Array.isArray(lista)) return {lista:[], repetidos:[], diferentes:[]};
  if(memoria && memoria.has(lista)) return memoria.get(lista);
  var grupos = {}, ordem = [];
  lista.forEach(function(r){ if(!ehAcertoInterno(r)) return; var k = chaveDoAtendimento(r); if(!grupos[k]){ grupos[k] = []; ordem.push(k); } grupos[k].push(r); });
  var sai = typeof Set==="function" ? new Set() : null, saiLista = [], repetidos = [], diferentes = [];
  var tirar = function(r){ if(sai) sai.add(r); else saiLista.push(r); };
  ordem.forEach(function(k){
    var g = grupos[k]; if(g.length<2) return;
    var originais = g.filter(function(r){ return !r.recriado; }).sort(ordemId), recriados = g.filter(function(r){ return !!r.recriado; }).sort(ordemId);
    // cada conjunto de valores iguais vira um bloco; o primeiro registro gravado do bloco é o que fica
    var blocos = [], porValor = {};
    var entra = function(r, v){ if(porValor[v]){ porValor[v].saem.push(r); return; } porValor[v] = {fica:r, saem:[]}; blocos.push(porValor[v]); };
    originais.forEach(function(r){ entra(r, valoresDoAcerto(r)); });
    recriados.forEach(function(r){ var dono = blocos.find(function(b){ return !b.fica.recriado && recriadoRepete(r, b.fica); }); if(dono){ dono.saem.push(r); return; } entra(r, "recriado#"+valoresDoAcerto(r)); });
    blocos.forEach(function(b){ if(!b.saem.length) return; b.saem.forEach(tirar);
      repetidos.push({internoId:String(b.fica.internoId), rev:b.fica.rev||"", data:String(b.fica.data||"").slice(0, 10), fica:b.fica.id, saem:b.saem.map(function(r){ return r.id; })}); });
    if(blocos.length>1) diferentes.push({internoId:String(g[0].internoId), rev:g[0].rev||"", data:String(g[0].data||"").slice(0, 10), ids:blocos.map(function(b){ return b.fica.id; })});
  });
  var fora = function(r){ return sai ? sai.has(r) : saiLista.indexOf(r)>=0; };
  var res = {lista:repetidos.length ? lista.filter(function(r){ return !fora(r); }) : lista, repetidos:repetidos, diferentes:diferentes};
  if(memoria) memoria.set(lista, res);
  return res;
}
// atalho para quem só quer a lista que conta
function semAcertosRepetidos(lista){ return acertosInternosUnicos(lista).lista; }

export { acertosInternosUnicos, semAcertosRepetidos, valoresDoAcerto, chaveDoAtendimento, ehAcertoInterno };
