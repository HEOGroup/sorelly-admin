// Sorelly Admin — domain/conferencia-pecas.js
// Conferência das peças do kit com a representante, no kit novo e no acerto + kit: a revendedora pode ter de 1 a 4 condicionais.
// 05/11/2026 (Marcus): SEM DADO FALSO. As condicionais vêm da DevMaster (rota /api/representante/condicionais, tabelas dmafi e dmafj) e ficam no kit em `condsReais`
// (ação KIT_CONDS_REAIS). Sem elas, a lista fica vazia e a tela avisa. O que faltar, ou uma peça que não é do kit, vira erro de quem bipou o kit na empresa.
// Formato de cada condicional: {numero, emissao, previsao, vendedor, pecas, valor, grupos:[{cod, nome, itens:[{codigo, desc, valor, qtd}]}]}

function condicionaisDoKit(k){ return (k && k.condsReais) || []; }
// FLUXO DA ENTREGA (30/11/2026, Marcus): a representante escolhe quais condicionais saem de fato (conf.sel = números). Sem escolha gravada, vale o kit inteiro (conferência antiga, bipagem na montagem).
function condicionaisConf(k, conf){ var todas = condicionaisDoKit(k), sel = conf && conf.sel; return Array.isArray(sel) ? todas.filter(function(c){ return sel.indexOf(c.numero)>=0; }) : todas; }

// 25/11/2026 (Marcus: "bipou as primeiras e depois não bipou mais"): a DevMaster grava UMA linha por peça, então o mesmo código aparece em duas linhas da mesma condicional (ex.: MU0031 e BB0747 na 098029, cada linha com qtd 1).
// Com duas linhas, a 2ª unidade nunca contava ("Já bipada", digitando também). Aqui o mesmo código na mesma condicional vira UM item só, com a quantidade somada.
function unir(c){
  if(!c || !c.grupos) return c;
  var visto = {}, grupos = c.grupos.map(function(g){ return Object.assign({}, g, {itens:[]}); });
  c.grupos.forEach(function(g, gi){ g.itens.forEach(function(i){
    var k = String(i.codigo||"").toUpperCase();
    if(visto[k]){ visto[k].qtd += (Number(i.qtd)||0); return; }
    var novo = Object.assign({}, i, {qtd:Number(i.qtd)||0}); visto[k] = novo; grupos[gi].itens.push(novo);
  }); });
  return Object.assign({}, c, {grupos:grupos.filter(function(g){ return g.itens.length; })});
}
function itensDe(c){ var r = []; ((unir(c)||{}).grupos||[]).forEach(function(g){ g.itens.forEach(function(i){ r.push(Object.assign({cond:c.numero, grupo:g.nome, grupoCod:g.cod}, i)); }); }); return r; }
function totaisDe(c){ var it = itensDe(c); return {modelos:it.length, pecas:it.reduce(function(t,i){ return t+i.qtd; },0), valor:it.reduce(function(t,i){ return t+i.valor*i.qtd; },0)}; }
function totaisKit(conds){ var t = {condicionais:conds.length, modelos:0, pecas:0, valor:0}; conds.forEach(function(c){ var x = totaisDe(c); t.modelos += x.modelos; t.pecas += x.pecas; t.valor += x.valor; }); return t; }

// Uma leitura: o código tem de estar numa das condicionais do kit e ainda faltar unidade dele. Devolve o novo estado da conferência.
// A leitura pode ser o CÓDIGO escrito na etiqueta (CL2542, digitado) ou o NÚMERO DE BARRAS que a câmera lê (00032358, campo aaa_codbarras da DevMaster, vem em item.barras).
// O número de barras vale com ou sem zeros na frente. Só vale se for número com 4 dígitos ou mais, para um código curto nunca bater por engano com um número de barras.
function semZeros(x){ return String(x||"").replace(/^0+/, ""); }
function bate(i, cod){
  if(String(i.codigo||"").toUpperCase()===cod) return true;
  return !!i.barras && /^\d{4,}$/.test(cod) && semZeros(i.barras)!=="" && semZeros(i.barras)===semZeros(cod);
}
function bipar(conds, conf, codigo){
  var cod = String(codigo||"").trim().toUpperCase().replace(/\s+/g,""); if(!cod) return conf;
  var lidos = Object.assign({}, conf.lidos), erros = (conf.erros||[]).slice(), achou = null;
  conds.some(function(c){ return itensDe(c).some(function(i){ if(bate(i, cod) && (lidos[c.numero+"|"+i.codigo]||0) < i.qtd){ achou = i; return true; } return false; }); });
  if(achou){ lidos[achou.cond+"|"+achou.codigo] = (lidos[achou.cond+"|"+achou.codigo]||0)+1; return Object.assign({}, conf, {lidos:lidos, ultimo:{tipo:"ok", codigo:achou.codigo, desc:achou.desc, valor:achou.valor, cond:achou.cond, em:Date.now()}}); }
  var existe = null; conds.some(function(c){ return itensDe(c).some(function(i){ if(bate(i, cod)){ existe = i; return true; } return false; }); });
  if(existe) return Object.assign({}, conf, {ultimo:{tipo:"repetida", codigo:existe.codigo, desc:existe.desc, valor:existe.valor, cond:existe.cond, em:Date.now()}});   // já conferida: não conta de novo
  erros.push({codigo:cod, em:Date.now()});
  return Object.assign({}, conf, {erros:erros, ultimo:{tipo:"fora", codigo:cod, em:Date.now()}});
}
// UNIDADES DO MESMO CÓDIGO (28/11/2026): a etiqueta não identifica a unidade, só o produto. Quantas unidades deste código existem nas condicionais (somando todas) e quantas já foram conferidas.
// A tela usa para mostrar "1 de 2" e para saber se ainda cabe outra unidade.
function unidadesDe(conds, conf, codigo){
  var cod = String(codigo||"").trim().toUpperCase(), o = {lidas:0, total:0};
  (conds||[]).forEach(function(c){ itensDe(c).forEach(function(i){ if(!bate(i, cod)) return; o.total += i.qtd; o.lidas += Math.min(i.qtd, ((conf||{}).lidos||{})[c.numero+"|"+i.codigo]||0); }); });
  return o;
}
// UMA LINHA POR UNIDADE (03/12/2026, Marcus): peça com 2 ou mais unidades do mesmo código NUNCA aparece agrupada ("1/2"). Cada unidade é uma linha própria, mesmo com o mesmo código.
// A contagem continua guardada por condicional|código (conf.lidos, sem mudar o formato salvo): as primeiras `l` unidades aparecem conferidas, as outras pendentes. A etiqueta não identifica a unidade.
function unidadesLinhas(i, l){ var n = Math.max(1, Number(i && i.qtd)||1), o = []; for(var u = 0; u<n; u++) o.push({u:u, n:n, ok:u<(Number(l)||0)}); return o; }
// "1 de 2" só quando o código tem mais de uma unidade; vazio quando é uma só.
function rotuloUnidade(u){ return u && u.n>1 ? (u.u+1)+" de "+u.n : ""; }
// REINÍCIO DA BIPAGEM (04/12/2026, P0): "Reiniciar bipagem" grava a hora em devolucaoBip.reinicio. Rascunho (aparelho ou servidor) com reinício MAIS ANTIGO nunca volta por cima de um mais novo,
// mesmo que tenha mais peças bipadas: a regra "o mais completo vence" só vale entre rascunhos do mesmo reinício.
function reinicioDe(f){ return Number(f && f.devolucaoBip && f.devolucaoBip.reinicio) || 0; }
// Resultado ao finalizar: o que faltou e o que veio a mais (peça que não é do kit)
function resultado(conds, conf){
  var faltas = [], esperadas = 0, lidas = 0;
  conds.forEach(function(c){ itensDe(c).forEach(function(i){ var l = Math.min(i.qtd, (conf.lidos||{})[c.numero+"|"+i.codigo]||0); esperadas += i.qtd; lidas += l;
    if(l<i.qtd) faltas.push({cond:c.numero, codigo:i.codigo, desc:i.desc, qtd:i.qtd-l}); }); });
  var sobras = {}; (conf.erros||[]).forEach(function(x){ sobras[x.codigo] = (sobras[x.codigo]||0)+1; });
  var sobrasL = Object.keys(sobras).map(function(c){ return {codigo:c, qtd:sobras[c]}; });
  var nFaltas = faltas.reduce(function(t,f){ return t+f.qtd; },0), nSobras = sobrasL.reduce(function(t,x){ return t+x.qtd; },0);
  return {esperadas:esperadas, lidas:lidas, faltas:faltas, nFaltas:nFaltas, sobras:sobrasL, nSobras:nSobras, erros:nFaltas, conds:conds.map(function(c){ return c.numero; })};
}

// Descrição da peça para MOSTRAR (Marcus, 24/11/2026): "Colar folheado ouro 18k", nunca "COLAR FOLHEADO OURO 18K". A DevMaster guarda em caixa alta; a primeira letra fica maiúscula e o resto minúsculo.
// "folheado"/"banhado" saem da descrição: ocupam espaço (Marcus, 27/11/2026)
function descBonita(t){ var s = String(t||"").toLowerCase().replace(/\b(folhead[oa]s?|banhad[oa]s?)\b/g, " ").replace(/\s+/g, " ").trim(); return s ? s.charAt(0).toUpperCase()+s.slice(1) : s; }

// Código MP/MU = material de apoio, cobrado inteiro à parte: fora da venda, da faixa e da comissão (Marcus, 28/11/2026). Vale também para a flanela (MP0062, R$ 12,00), decisão de 03/12/2026, no ar em 16/12/2026.
// De 28/11 a 16/12/2026 a flanela contava como venda: acerto fechado nesse período fica como foi gravado (regra "flanela-venda" em domain/pecas-vendidas.js).
function ehMaterialCobrado(codigo){ return /^(MP|MU)/.test(String(codigo||"").toUpperCase()); }

// 17/12/2026 (Marcus: "tudo que começa com MU ou MP não pode somar na comissão do acerto"): bipagem de devolução gravada ANTES da regra da flanela (16/12/2026)
// guardou MP/MU nas vendidas. No acerto ainda aberto, esse material sai da venda e vai para os materiais. Devolve null quando não há o que mudar.
function resumoSemMaterialNaVenda(rs){
  if(!rs || !Array.isArray(rs.vendidasItens)) return null;
  var mov = rs.vendidasItens.filter(function(i){ return i && ehMaterialCobrado(i.codigo); });
  if(!mov.length) return null;
  var r = function(n){ return Math.round(n*100)/100; };
  var v = mov.reduce(function(t, i){ return t+(Number(i.qtd)||0)*(Number(i.valor)||0); }, 0);
  return { movido:r(v), resumo:Object.assign({}, rs, {
    vendidasItens: rs.vendidasItens.filter(function(i){ return !(i && ehMaterialCobrado(i.codigo)); }),
    materiaisItens: (rs.materiaisItens||[]).concat(mov.map(function(i){ return {codigo:i.codigo, desc:i.desc||"", qtd:i.qtd, valor:i.valor, cond:i.cond}; })),
    valorVendido: r(Math.max(0, (Number(rs.valorVendido)||0)-v)),
    materiais: r((Number(rs.materiais)||0)+v) }) };
}

export { ehMaterialCobrado, resumoSemMaterialNaVenda,condicionaisDoKit, condicionaisConf, unir, itensDe, totaisDe, totaisKit, bipar, unidadesDe, unidadesLinhas, rotuloUnidade, reinicioDe, resultado, descBonita };
