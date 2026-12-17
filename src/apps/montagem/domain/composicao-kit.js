// Sorelly Admin · montagem — domain/composicao-kit.js
// RECOMENDAÇÃO DE COMPOSIÇÃO DO KIT (04/12/2026, pedido do Marcus; regra PROPOSTA, a confirmar por ele, continuação de domain/kit-perfeito.js e docs/negocio/KIT-PERFEITO.md).
// Conta FIXA e conferível: mesma entrada = mesma saída. Sem IA, sem peso escondido. Este arquivo não importa nada: roda na tela, no servidor e no teste (scripts/testar-composicao-kit.mjs).
//
// O QUE NÃO MUDA: o VALOR do kit (regra financeira aprovada: média das vendas e tabela do Configurador) e o TOTAL de peças da linha da tabela "Peças por kit".
// O QUE A RECOMENDAÇÃO FAZ: redistribui esse total entre os tipos de peça, nesta ordem:
//   1) HISTÓRICO: peças realmente vendidas nos últimos até 4 acertos (DevMaster, sem brinde) + a venda recente, quando ela existir.
//      fator do tipo = fatia vendida ÷ fatia da tabela, preso entre 0,5 e 1,5. Com menos de MIN_HISTORICO peças vendidas no total, o histórico não é usado (vale a tabela).
//   2) PREFERÊNCIA DO APP: "não vende" + nenhuma venda do tipo = 0 peça (as peças vão para os outros tipos). "Não vende" + venda registrada = CONFLITO: a restrição dela continua (0 peça) e o aviso aparece; só uma decisão explícita (en.decisoes) troca pelo histórico.
//      "Vende" + nenhuma venda do tipo (com histórico) = CONFLITO: o tipo fica no fator mínimo (0,5) e o aviso aparece.
//   3) TOTAL: os tipos voltam a somar o total da tabela (arredondamento pelo maior resto; empate = ordem da tabela). Tipo que ela vendeu nunca fica com menos de MINIMO peças.
//   4) OURO E PRATA de cada tipo: Kit 100% Prata = tudo prata. Senão: histórico do tipo (com MIN_METAL peças ou mais com metal na descrição) → resposta do app para o tipo → barra geral do app → proporção da tabela.
//      Tipo com linha de ouro e de prata na tabela: a fatia de ouro fica presa entre 0,5 e 1,5 vezes a da tabela. Sem resposta e sem histórico, o tipo sem par fica "sem informação" (nunca vira 50% / 50%).
//      Diferença de DIF_METAL pontos ou mais entre a resposta do tipo no app e o histórico = CONFLITO visível (vale o histórico).
//   5) VALOR ESTIMADO (só para quem vê dinheiro): quantidade × preço médio do tipo (o dela, com MIN_PRECO peças vendidas; senão o preço de referência). Saldo = valor do kit − estimado.
var FATOR_MIN = 0.5, FATOR_MAX = 1.5, MINIMO = 2, MIN_HISTORICO = 10, MIN_METAL = 4, DIF_METAL = 30, MIN_PRECO = 3;

// Tipos de peça. "linhas" = linhas da tabela "Peças por kit" (cfg.categorias) que o tipo cobre. Tipo com ouro e prata tem as duas linhas, nessa ordem.
// "Brincos grandes" e "Brincos (B)" não têm definição separável nas vendas (docs/negocio/KIT-PERFEITO.md): somam num tipo só e voltam à tabela na mesma proporção.
var TIPOS = [
  {id:"colares", nome:"Colares", linhas:["Colares ouro","Colares prata"], par:true},
  {id:"pulseiras", nome:"Pulseiras", linhas:["Pulseiras ouro","Pulseiras prata"], par:true},
  {id:"conjuntos", nome:"Conjuntos", linhas:["Conjuntos ouro","Conjuntos prata"], par:true},
  {id:"trios", nome:"Trios de argolas", linhas:["Trios de argolas ouro","Trios de argolas prata"], par:true},
  {id:"brincos", nome:"Brincos", linhas:["Brincos grandes","Brincos (B)"]},
  {id:"select", nome:"Brincos Select (BB)", linhas:["Brincos Select (BB)"]},
  {id:"aneis", nome:"Anéis", linhas:["Anéis"]},
  {id:"infantil", nome:"Peças infantis", linhas:["Peças infantis"]},
  {id:"masculino", nome:"Peças masculinas", linhas:["Peças masculinas"]},
  {id:"tornozeleiras", nome:"Tornozeleiras", linhas:["Tornozeleiras ouro","Tornozeleiras prata"], par:true},
  {id:"flanela", nome:"Flanela", linhas:["Flanela"], fixo:true}
];
// DE ONDE VEM CADA NÚMERO (04/12/2026, pedido do Marcus: separar o que é regra existente do que foi proposto). Nada abaixo é obrigação operacional para a montadora.
var PARAMETROS = [
  {nome:"Valor do kit", valor:"regra financeira aprovada", origem:"existente", onde:"média das vendas e tabela do Configurador; esta conta não muda"},
  {nome:"Total de peças do kit", valor:"linha da tabela Peças por kit", origem:"existente", onde:"cfg.categorias, pecasPara(valor)"},
  {nome:"Respostas do app (vende, ouro/prata)", valor:"o que a revendedora marcou", origem:"existente", onde:"Preferências do kit"},
  {nome:"Fator por tipo", valor:FATOR_MIN+" a "+FATOR_MAX, origem:"proposta", onde:"limita quanto o histórico muda a tabela"},
  {nome:"Mínimo de peças vendidas para usar o histórico", valor:String(MIN_HISTORICO), origem:"proposta", onde:"abaixo disso vale a tabela"},
  {nome:"Mínimo por tipo vendido", valor:String(MINIMO), origem:"proposta", onde:"tipo que ela vendeu não fica com menos"},
  {nome:"Acertos lidos", valor:"até 4", origem:"proposta", onde:"últimos acertos da DevMaster, sem brinde"},
  {nome:"Mínimo de peças com metal para usar o histórico de ouro/prata", valor:String(MIN_METAL), origem:"proposta", onde:"abaixo disso vale a resposta do app ou a tabela"},
  {nome:"Diferença app x histórico que vira conflito (ouro)", valor:DIF_METAL+" pontos", origem:"proposta", onde:"só avisa; vale o histórico"},
  {nome:"Mínimo de peças com preço para usar o preço dela", valor:String(MIN_PRECO), origem:"proposta", onde:"valor de referência, não é preço atual"},
  {nome:"Orientação comercial (características que se repetem nas peças vendidas)", valor:"mínimo "+MIN_ORIENT+" peças do tipo, "+MIN_CAR+" ou mais e "+Math.round(PCT_CAR*100)+"% do tipo", origem:"proposta", onde:"só ajuda a escolher modelos; não muda quantidade, amostra pequena não orienta"},
  {nome:"Regra do \"não vende\"", valor:"a restrição fica; conflito aparece", origem:"proposta", onde:"só uma decisão explícita de quem tem permissão troca pelo histórico"}
];
var tipoPorId = function(id){ return TIPOS.find(function(t){ return t.id===id; }) || null; };
var semAcento = function(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim(); };

// ORIENTAÇÃO COMERCIAL (04/12/2026, Marcus: "a funcionária recebe a orientação final, não o relatório"). Só o que ela COMPROVADAMENTE vendeu (DevMaster, até 4 acertos, sem brinde):
// características que se repetem nas peças vendidas de um tipo. NÃO é regra comercial aprovada e NÃO muda quantidade: só ajuda a escolher modelos dentro da faixa. Amostra pequena = nenhuma orientação.
// O app não entra na conta (sem vínculo seguro com a DevMaster, a mesma venda seria contada duas vezes).
var MIN_ORIENT = 6, MIN_CAR = 3, PCT_CAR = 0.25, PCT_METAL = 0.6, MIN_TAM = 6, MAX_PRIOR = 4;
var CARACT = [
  [/\bARGOLA/, "Argolas"], [/PONTOS? DE LUZ/, "Pontos de luz"], [/CRAVEJ|CRAVJ|ZIRCONIA/, "Cravejados"], [/\bLIS[OA]S?\b/, "Lisos"], [/\bFIN[OA]S?\b|DELICAD/, "Delicados"],
  [/COLORID/, "Coloridos"], [/CRISTA/, "Cristais"], [/CORACO/, "Corações"], [/PEROLA/, "Pérolas"], [/NAVETE/, "Navetes"], [/\bELOS?\b/, "Elos"], [/CHOKER/, "Chokers"],
  [/FILHO|IRMAO|CASAL/, "Colares de filhos"], [/APARADOR/, "Aparadores"], [/SOLITARIO/, "Solitários"], [/ALIANCA/, "Alianças"], [/ESCAPULARIO|MEDALHA/, "Escapulários"]
];
var caracteristicas = function(descricao){ var d = semAcento(descricao); return CARACT.filter(function(c){ return c[0].test(d); }).map(function(c){ return c[1]; }); };
// FRASE ÚTIL (04/12/2026, Marcus: "Cristais" solto não ajuda): a característica vem ancorada no tipo ("Pulseiras com cristais", "Brincos cravejados"). Modelo que já é um produto (Argolas, Chokers, Solitários…) fica como está.
var TIPO_FRASE = {brincos:["brincos", "m"], select:["brincos Select", "m"], aneis:["anéis", "m"], colares:["colares", "m"], pulseiras:["pulseiras", "f"], conjuntos:["conjuntos", "m"], trios:["trios", "m"], infantil:["peças infantis", "f"], masculino:["peças masculinas", "f"], tornozeleiras:["tornozeleiras", "f"]};
var ADJETIVO = {"Cravejados":"cravejad", "Lisos":"lis", "Delicados":"delicad", "Coloridos":"colorid"}, COM = {"Pontos de luz":"com pontos de luz", "Cristais":"com cristais", "Corações":"com corações", "Pérolas":"com pérolas", "Navetes":"com navetes", "Elos":"de elos"};
function fraseDe(rotulo, tipoId){
  var t = TIPO_FRASE[tipoId]; if(!t) return rotulo;
  var base = t[0].charAt(0).toUpperCase()+t[0].slice(1);
  if(ADJETIVO[rotulo]) return base+" "+ADJETIVO[rotulo]+(t[1]==="f" ? "as" : "os");
  if(COM[rotulo]) return base+" "+COM[rotulo];
  return rotulo;
}
// g = resumo de UM tipo (resumoVendas): {q, ouro, prata, car:{rótulo:peças}}; tipoId = id do tipo (dá o nome à frase). Devolve até MAX_PRIOR frases curtas, [] se a amostra não sustenta.
// Anéis não repetem o metal aqui: o bloco Metais já mostra. Cada frase só nasce de venda dela (DevMaster); sem evidência, nada.
function prioridadesDe(g, prata, tipoId){
  var out = []; if(!g || !(Number(g.q) >= MIN_ORIENT)) return out;
  var m = (Number(g.ouro) || 0)+(Number(g.prata) || 0), t = TIPO_FRASE[tipoId], car = g.car || {}, cm = g.cm || {};
  // característica vendida quase sempre no MESMO metal (80% ou mais, e pelo menos MIN_CAR peças) leva o metal na frase: "Pulseiras com cristais em ouro"
  Object.keys(car).filter(function(k){ return car[k]>=MIN_CAR && car[k]>=g.q*PCT_CAR; }).sort(function(a, b){ return car[b]-car[a] || (a<b ? -1 : 1); }).forEach(function(k){
    if(out.length>=MAX_PRIOR) return;
    var mt = prata ? [] : ["ouro", "prata"].filter(function(x){ return (cm[k+"|"+x] || 0)>=Math.max(MIN_CAR, car[k]*0.8); });
    out.push(fraseDe(k, tipoId)+(mt.length===1 ? " em "+mt[0] : ""));
  });
  // sem característica que se repita, resta só o metal dominante (a venda dela comprova), nunca um modelo inventado
  if(!out.length && !prata && tipoId!=="aneis" && m>=MIN_METAL){ var metal = g.ouro/m>=PCT_METAL ? "ouro" : g.prata/m>=PCT_METAL ? "prata" : null; if(metal) out.push(t ? t[0].charAt(0).toUpperCase()+t[0].slice(1)+" em "+metal : "Modelos em "+metal); }
  return out;
}
// ANÉIS: metais e tamanhos são duas formas de olhar a MESMA quantidade (cada lista soma o total, nunca é peça a mais). Metal: histórico dela (MIN_METAL peças com metal) ou, sem ele, a barra do app; sem os dois, nada.
// Tamanhos: só os que ela vendeu (DevMaster, 4 meses), os 3 mais vendidos e "Outros"; sem MIN_TAM peças com tamanho, nada. Não diz nada sobre estoque: tamanho nenhum é dado como disponível.
// t = {min, max}; g = resumo de venda do tipo; tamanhos = [{tam, qtd}]; ouroApp = % de ouro que ela marcou no app (ou null). Saída: {metais:[{rotulo, min, max}] | null, tamanhos:[{rotulo, min, max}] | null}
function distribuicaoAneis(t, g, tamanhos, ouroApp, prata){
  var rep = function(total, pesos){ return inteirosQueSomam(pesos.map(function(w){ return total*w; }), total); };
  var monta = function(rotulos, pesos){ var a = rep(t.min, pesos), b = rep(t.max, pesos); return rotulos.map(function(r, i){ return {rotulo:r, min:Math.min(a[i], b[i]), max:Math.max(a[i], b[i])}; }); };
  var out = {metais:null, tamanhos:null}, ouro = null, m = g ? (Number(g.ouro) || 0)+(Number(g.prata) || 0) : 0;
  if(!prata){ if(m>=MIN_METAL) ouro = g.ouro/m; else if(ouroApp!=null && isFinite(Number(ouroApp))) ouro = Math.max(0, Math.min(100, Number(ouroApp)))/100; }
  if(ouro!==null){ var mt = monta(["Ouro", "Prata"], [ouro, 1-ouro]).filter(function(x){ return x.max>0; }); out.metais = mt; }
  var vend = (tamanhos || []).filter(function(x){ return x && x.tam!=="Sem tamanho" && Number(x.qtd)>0; }).map(function(x){ return {tam:String(x.tam), qtd:Number(x.qtd)}; });
  var S = vend.reduce(function(s, x){ return s+x.qtd; }, 0);
  // TAMANHOS MAIS VENDIDOS (15/12/2026, Marcus): o que a montadora vê. É a quantidade VENDIDA de cada tamanho, do maior para o menor, e nunca uma quantidade a colocar.
  if(S>0) out.maisVendidos = vend.slice().sort(function(a, b){ return b.qtd-a.qtd || Number(a.tam)-Number(b.tam); }).slice(0, 6);
  if(S>=MIN_TAM){
    vend.sort(function(a, b){ return b.qtd-a.qtd || Number(a.tam)-Number(b.tam); });
    var topo = vend.slice(0, 3), resto = S-topo.reduce(function(s, x){ return s+x.qtd; }, 0);
    var ro = topo.map(function(x){ return "Tamanho "+x.tam; }), pe = topo.map(function(x){ return x.qtd/S; });
    if(resto>0){ ro.push("Outros tamanhos"); pe.push(resto/S); }
    out.tamanhos = monta(ro, pe).filter(function(x){ return x.max>0; });
  } else if(S>0){
    // poucas vendas com tamanho (menos de MIN_TAM): não há quantidade por tamanho. Vão só os tamanhos que ela vendeu, como fato, do mais vendido para o menos (07/12/2026).
    vend.sort(function(a, b){ return b.qtd-a.qtd || Number(a.tam)-Number(b.tam); });
    out.tamanhosVendidos = vend.map(function(x){ return x.tam; });
  }
  return out;
}
// METAL POR CATEGORIA (07/12/2026, Marcus: "a montadora precisa saber qual metal priorizar em cada categoria"). NÃO muda quantidade nem cria proporção nova: só diz DE ONDE vem o que a tela mostra.
// origem: "modalidade" (Kit 100% Prata) · "tabela" (o tipo tem linha de ouro e de prata na tabela Peças por kit: a divisão é a da tabela, igual para todas) ·
// "vendas" (tipo sem divisão na tabela, com MIN_METAL peças ou mais vendidas com metal na descrição) · "app" (só a resposta dela no app) · null (sem informação: nada é mostrado).
// vendas = {ouro, prata} = peças VENDIDAS por metal nos acertos lidos (participação na venda, não giro: o motor não lê o que foi enviado por metal).
function metalDoTipo(t, g, pf, prata){
  if(t.fixo) return null;
  var ou = g ? Number(g.ouro) || 0 : 0, pr = g ? Number(g.prata) || 0 : 0, vend = ou+pr>=MIN_METAL ? {ouro:ou, prata:pr} : null, app = pf && pf.ouroPct!=null && isFinite(Number(pf.ouroPct)) ? Number(pf.ouroPct) : null;
  return {origem:prata ? "modalidade" : t.par ? "tabela" : vend ? "vendas" : app!==null ? "app" : null, vendas:prata ? null : vend, app:app};
}
// SITUAÇÃO DE UMA CATEGORIA DIANTE DA FAIXA ATUAL (07/12/2026: o valor autorizado nas Listagens pode mudar com a montagem iniciada, e a faixa muda junto).
// t = tipo da ordem ({q, min, max}) · salvo = kit.sep["t:tipo"] (número, true de registro antigo, ou vazio) · x = kit.exc[tipo] ({falta, qtd}) ou vazio.
// Devolve {st, qtd, falta}: "ok" (quantidade dentro da faixa atual) · "falta" (abaixo do mínimo atual, registrada) · "rever" (a quantidade gravada ficou FORA da faixa atual: nada é apagado,
// a montadora confere e confirma de novo) · "pendente". A falta é sempre recontada pelo mínimo atual.
function situacaoCategoria(t, salvo, x){
  if(x){
    if(x.qtd==null) return {st:"falta", qtd:Math.max(0, t.min-(Number(x.falta) || 0)), falta:Number(x.falta) || 0};   // registro antigo, sem a quantidade colocada
    var qx = Number(x.qtd) || 0;
    return qx>=t.min ? {st:"rever", qtd:qx, falta:0} : {st:"falta", qtd:qx, falta:t.min-qx};
  }
  if(salvo===true) return {st:"ok", qtd:t.q, falta:0};
  if(typeof salvo==="number") return salvo>=t.min && salvo<=t.max ? {st:"ok", qtd:salvo, falta:0} : {st:"rever", qtd:salvo, falta:0};
  return {st:"pendente", qtd:0, falta:0};
}

// CLASSIFICADOR de um item de venda da DevMaster (código do produto + descrição). Devolve {tipo, metal}; tipo null = a peça não tem linha na tabela (ex.: pingente avulso).
// Ordem importa: infantil e masculino vêm antes (um "BRINCO INFANTIL" é peça infantil); BB + brinco é Select; choker, corrente e escapulário entram com colar; bracelete com pulseira.
function classificarItem(codigo, descricao){
  var c = semAcento(codigo), d = semAcento(descricao), tipo = null;
  var metal = /\bOURO\b/.test(d) ? "ouro" : /\bPRATA\b|\bRODIO\b/.test(d) ? "prata" : null;
  if(/\bFLANELA\b/.test(d)) tipo = "flanela";
  else if(/\bINFANTIL\b|\bINFANTIS\b/.test(d) || /^I\d/.test(c)) tipo = "infantil";
  else if(/\bMASCULIN[OA]S?\b/.test(d) || /^M\d/.test(c)) tipo = "masculino";
  else if(/\bTORNOZELEIRA/.test(d)) tipo = "tornozeleiras";
  else if(/\bCONJUNTO/.test(d)) tipo = "conjuntos";
  else if(/^BB/.test(c) && /\bBRINCO|\bARGOLA/.test(d)) tipo = "select";
  else if(/\bTRIO\b/.test(d) && /\bARGOLA/.test(d)) tipo = "trios";
  else if(/\bANEL\b|\bANEIS\b|\bALIANCA/.test(d)) tipo = "aneis";
  else if(/\bBRINCO|\bARGOLA|\bPIERCING|\bEAR ?CUFF|\bEAR ?HOOK/.test(d)) tipo = "brincos";
  else if(/^(PULSEIRA|BRACELETE)/.test(d.trim())) tipo = "pulseiras";   // "PULSEIRA ... CORDÃO BAIANO" contava como colar (15/12/2026): a primeira palavra diz o que a peça é
  else if(/\bCOLAR|\bCHOKER|\bGARGANTILHA|\bCORRENTE|\bESCAPULARIO|\bCORDAO|\bGRAVATINHA/.test(d)) tipo = "colares";
  else if(/\bPULSEIRA|\bBRACELETE/.test(d)) tipo = "pulseiras";
  return {tipo:tipo, metal:metal};
}

// RESUMO DAS VENDAS. itens = [{d:"aaaa-mm-dd" (dia do acerto), c:código, t:descrição, q:quantidade, v:preço unitário (opcional)}], só o que foi VENDIDO (sem brinde, sem cancelado).
// Vendas do mesmo dia contam como um acerto (regra da média de vendas). Ficam os "maxAcertos" dias mais recentes.
// Devolve {acertos:[{d, pecas}] (mais novo primeiro), total, tipos:{id:{q, ouro, prata, ultimo, valor, pecasComValor, itens:[{t, q}]}}, semLinha:{q, itens}}
function resumoVendas(itens, maxAcertos){
  var lim = maxAcertos || 4, dias = [];
  (itens || []).forEach(function(i){ if(i && i.d && dias.indexOf(i.d)<0 && Number(i.q)>0) dias.push(i.d); });
  dias.sort().reverse(); dias = dias.slice(0, lim);
  var tipos = {}, semLinha = {q:0, itens:[]}, acertos = dias.map(function(d){ return {d:d, pecas:0}; }), total = 0;
  var soma = function(lista, t, q, c, m){ var a = lista.find(function(x){ return x.t===t; }); if(a) a.q += q; else lista.push({t:t, q:q, c:c || "", m:m || null}); };   // c = código do produto e m = metal (03/12/2026: miniatura e linha compacta na ordem de separação)
  (itens || []).forEach(function(i){
    var pos = i && i.d ? dias.indexOf(i.d) : -1, q = Number(i && i.q) || 0; if(pos<0 || q<=0) return;
    var k = classificarItem(i.c, i.t), nome = String(i.t || "").replace(/\s+/g, " ").trim();
    acertos[pos].pecas += q;
    if(!k.tipo){ semLinha.q += q; soma(semLinha.itens, nome, q, i.c, k.metal); return; }
    var g = tipos[k.tipo] || (tipos[k.tipo] = {q:0, ouro:0, prata:0, ultimo:0, valor:0, pecasComValor:0, itens:[], car:{}, cm:{}});
    g.q += q; total += q; if(k.metal) g[k.metal] += q; if(pos===0) g.ultimo += q;
    if(Number(i.v)>0){ g.valor += Number(i.v)*q; g.pecasComValor += q; }
    soma(g.itens, nome, q, i.c, k.metal);
    caracteristicas(nome).forEach(function(c){ g.car[c] = (g.car[c] || 0)+q; if(k.metal) g.cm[c+"|"+k.metal] = (g.cm[c+"|"+k.metal] || 0)+q; });   // características que se repetem: base da orientação (prioridadesDe); cm = a mesma característica cruzada com o metal em que foi vendida
  });
  var ordena = function(l){ l.sort(function(a, b){ return b.q-a.q || (a.t<b.t ? -1 : a.t>b.t ? 1 : 0); }); };
  Object.keys(tipos).forEach(function(k){ ordena(tipos[k].itens); }); ordena(semLinha.itens);
  return {acertos:acertos, total:total, tipos:tipos, semLinha:semLinha};
}

// arredonda uma lista de números para inteiros que somam "total" (maior resto; empate = quem vem primeiro)
function inteirosQueSomam(crus, total){
  var base = crus.map(function(v){ return Math.floor(v); }), falta = total - base.reduce(function(t, v){ return t+v; }, 0);
  var ordem = crus.map(function(v, i){ return {i:i, r:v-Math.floor(v)}; }).sort(function(a, b){ return b.r-a.r || a.i-b.i; });
  for(var n = 0; n<falta && ordem.length; n++) base[ordem[n % ordem.length].i]++;
  return base;
}
var r2 = function(n){ return Math.round(n*100)/100; }, pct = function(n){ return Math.round(n); };

// A RECOMENDAÇÃO. Entrada:
//   tabela      = retorno de pecasPara(valor, cfg): {kit, itens:[{nome, q}]} (obrigatório; sem ela não há recomendação)
//   vendas      = retorno de resumoVendas (ou null: sem leitura das vendas)
//   recente     = {tipos:{id:{q, ouro, prata}}} da venda recente (ciclo atual, ainda sem acerto), ou null quando a fonte não existe
//   prefs       = {tipos:{id:{vende:true|false|null, ouroPct:0..100|null}}, ouroGeral:0..100|null} (resposta do app; null = sem resposta)
//   modalidade  = "padrao" | "prata"
//   valorKit    = valor do kit (número) ou null · precos = {id: preço médio de referência do tipo} ou null
// Saída: {ok, total, tipos:[{id, nome, tabela, vendido, ultimo, recente, fator, recomendado, linhas:[{nome, tabela, q}], ouro, prata, fonteMetal, pref, justificativa:[…], conflitos:[…], preco, fontePreco, estimado}],
//         usouHistorico, conflitos (quantidade), estimado, pecasComPreco, saldo, limitacoes:[…]}
function composicaoKit(en){
  en = en || {};
  var tab = en.tabela, lim = [];
  if(!tab || !tab.itens || !tab.itens.length) return {ok:false, motivo:"Sem linha na tabela de peças para este valor de kit.", tipos:[], limitacoes:[]};
  var q0 = function(nome){ var x = tab.itens.find(function(i){ return i.nome===nome; }); return x ? Number(x.q) || 0 : 0; };
  var vend = (en.vendas && en.vendas.tipos) || {}, rec = (en.recente && en.recente.tipos) || {}, prefs = (en.prefs && en.prefs.tipos) || {};
  var ouroGeral = en.prefs && en.prefs.ouroGeral!=null ? Number(en.prefs.ouroGeral) : null, prata = en.modalidade==="prata";

  var linhas = TIPOS.map(function(t){
    var tabela = t.linhas.reduce(function(s, n){ return s+q0(n); }, 0), v = vend[t.id] || {}, rc = rec[t.id] || {};
    return {t:t, tabela:tabela, vendido:Number(v.q) || 0, ultimo:Number(v.ultimo) || 0, recente:en.recente ? Number(rc.q) || 0 : null,
      ouroV:(Number(v.ouro) || 0)+(Number(rc.ouro) || 0), prataV:(Number(v.prata) || 0)+(Number(rc.prata) || 0), pref:prefs[t.id] || {vende:null, ouroPct:null}, v:v};
  }).filter(function(l){ return l.tabela>0 || l.vendido>0; });
  var livres = linhas.filter(function(l){ return !l.t.fixo && l.tabela>0; });
  var totTab = livres.reduce(function(s, l){ return s+l.tabela; }, 0);
  var totVend = livres.reduce(function(s, l){ return s+l.vendido+(l.recente || 0); }, 0);
  var usa = totVend>=MIN_HISTORICO;
  if(!en.vendas) lim.push("As vendas por tipo de peça não foram lidas: a quantidade é a da tabela.");
  else if(!usa) lim.push("Histórico pequeno ("+totVend+(totVend===1 ? " peça vendida" : " peças vendidas")+" nos acertos lidos; mínimo "+MIN_HISTORICO+"): a quantidade é a da tabela.");

  // 1 e 2) fator de cada tipo e a regra da preferência
  livres.forEach(function(l){
    var v = l.vendido+(l.recente || 0), j = [], c = [], fator = 1, zera = false;
    if(usa){
      var cru = (v/totVend)/(l.tabela/totTab); fator = Math.max(FATOR_MIN, Math.min(FATOR_MAX, cru));
      j.push("Vendeu "+v+" de "+totVend+" peças ("+pct(v/totVend*100)+"%); na tabela o tipo é "+pct(l.tabela/totTab*100)+"% do kit. Fator "+String(r2(fator)).replace(".", ",")+(cru!==fator ? " (preso entre 0,5 e 1,5)" : "")+".");
    } else j.push("Sem histórico suficiente: quantidade da tabela.");
    if(l.pref.vende===false){
      // 04/12/2026 (Marcus): "não vende" NUNCA é trocado sozinho pelo histórico. A restrição fica (0 peça) e o conflito aparece. Só uma decisão explícita de quem tem permissão
      // (en.decisoes[tipo]==="historico") faz valer o histórico; a decisão não é guardada aqui, quem chama é que a traz.
      var decidido = en.decisoes && en.decisoes[l.t.id]==="historico";
      if(v>0 && decidido) c.push("No app disse que não vende, mas vendeu "+v+(v===1 ? " peça" : " peças")+" nos acertos lidos. Decisão de quem tem permissão: vale o histórico.");
      else if(v>0){ zera = true; l.travaPref = v; c.push("CONFLITO: no app disse que não vende, mas vendeu "+v+(v===1 ? " peça" : " peças")+" nos acertos lidos. A restrição dela continua (0 peça) até alguém com permissão decidir."); }
      else { zera = true; j.push("No app disse que não vende e não há venda do tipo: 0 peça."); }
    } else if(l.pref.vende===true && usa && v===0) c.push("No app disse que vende, mas não vendeu nenhuma nos acertos lidos. Fica no mínimo do tipo.");
    l.fator = zera ? 0 : fator; l.just = j; l.conf = c; l.cru = zera ? 0 : l.tabela*fator;
  });

  // 3) o total volta ao da tabela; tipo que ela vendeu fica com MINIMO ou mais
  var somaCru = livres.reduce(function(s, l){ return s+l.cru; }, 0), esc = somaCru>0 ? totTab/somaCru : 0;
  var rec0 = inteirosQueSomam(livres.map(function(l){ return l.cru*esc; }), somaCru>0 ? totTab : 0);
  livres.forEach(function(l, i){ l.rec = rec0[i]; });
  livres.forEach(function(l){
    var piso = l.vendido+(l.recente || 0)>0 && l.fator>0 ? Math.min(MINIMO, l.tabela) : 0, guarda = 0;
    while(l.rec<piso && guarda++<50){ var doador = null; livres.forEach(function(o){ if(o!==l && o.rec>1 && (!doador || o.rec>doador.rec)) doador = o; }); if(!doador) break; doador.rec--; l.rec++; }
  });
  linhas.forEach(function(l){ if(l.t.fixo){ l.rec = l.tabela; l.fator = 1; l.just = ["Peça fixa do kit."]; l.conf = []; } else if(!(l.tabela>0)){ l.rec = 0; l.fator = 0; l.just = ["Tipo sem linha na tabela deste valor de kit."]; l.conf = []; } });

  // 4) ouro e prata de cada tipo
  linhas.forEach(function(l){
    if(l.t.fixo){ l.ouro = null; l.prata = null; l.fonteMetal = ""; return; }
    var comMetal = l.ouroV+l.prataV, histPct = comMetal>=MIN_METAL ? l.ouroV/comMetal*100 : null;
    var prefTipo = l.pref.ouroPct!=null ? Number(l.pref.ouroPct) : null, prefPct = prefTipo!==null ? prefTipo : ouroGeral;   // a barra geral do app só entra quando o tipo não tem resposta própria, e nunca gera conflito
    var tabPct = l.t.par && l.tabela>0 ? q0(l.t.linhas[0])/l.tabela*100 : null, p, fonte;
    if(prata){ p = 0; fonte = "Kit 100% Prata"; }
    else if(histPct!==null){ p = histPct; fonte = "histórico ("+l.ouroV+" ouro e "+l.prataV+" prata)"; }
    else if(prefPct!==null){ p = prefPct; fonte = prefTipo!==null ? "resposta do app" : "barra geral do app"; }
    else if(tabPct!==null){ p = tabPct; fonte = "tabela"; }
    else { p = null; fonte = "sem informação"; }
    // tipo com linha de ouro e linha de prata na tabela: a fatia de ouro fica presa entre 0,5 e 1,5 vezes a da tabela (a mesma trava da quantidade), para nenhum metal sumir por causa de poucas vendas
    if(!prata && p!==null && tabPct!==null && tabPct>0 && tabPct<100){ var pMin = tabPct*FATOR_MIN, pMax = Math.min(100, tabPct*FATOR_MAX), preso = Math.max(pMin, Math.min(pMax, p)); if(preso!==p){ fonte += ", preso entre "+pct(pMin)+"% e "+pct(pMax)+"% de ouro"; p = preso; } }
    if(!prata && histPct!==null && prefTipo!==null && Math.abs(histPct-prefTipo)>=DIF_METAL) l.conf.push("No app pediu "+pct(prefTipo)+"% ouro; vendeu "+pct(histPct)+"% ouro. Vale o histórico.");
    if(prata && l.ouroV>0) l.conf.push("Kit 100% Prata, mas vendeu "+l.ouroV+(l.ouroV===1 ? " peça" : " peças")+" de ouro nos acertos lidos.");
    l.ouro = p===null ? null : Math.round(l.rec*p/100); l.prata = p===null ? null : l.rec-l.ouro; l.fonteMetal = fonte; l.ouroPct = p;
  });

  // linhas da tabela de cada tipo (o que a montadora separa) e o valor estimado
  // semValores: quem não vê dinheiro (montadora, bipadora) não recebe preço nem valor estimado, mesmo que a leitura das vendas traga valores
  var semV = !!en.semValores, precos = semV ? null : en.precos || null, estimado = 0, comPreco = 0, totalRec = 0, nConf = 0;
  var tipos = linhas.map(function(l){
    var sub;
    if(l.t.par) sub = [{nome:l.t.linhas[0], tabela:q0(l.t.linhas[0]), q:l.ouro===null ? 0 : l.ouro}, {nome:l.t.linhas[1], tabela:q0(l.t.linhas[1]), q:l.prata===null ? l.rec : l.prata}];
    else { var ws = l.t.linhas.map(q0), tw = ws.reduce(function(s, v){ return s+v; }, 0), qs = tw>0 ? inteirosQueSomam(ws.map(function(w){ return l.rec*w/tw; }), l.rec) : ws.map(function(){ return 0; }); sub = l.t.linhas.map(function(n, i){ return {nome:n, tabela:ws[i], q:qs[i]}; }); }
    var dela = !semV && l.v && l.v.pecasComValor>=MIN_PRECO ? l.v.valor/l.v.pecasComValor : null, ref = precos && precos[l.t.id]>0 ? Number(precos[l.t.id]) : null;
    var preco = dela!==null ? dela : ref, est = preco!==null ? r2(preco*l.rec) : null;
    if(est!==null && !l.t.fixo){ estimado += est; comPreco += l.rec; }
    if(!l.t.fixo) totalRec += l.rec; nConf += l.conf.length;
    if(l.rec!==l.tabela && !l.t.fixo && l.tabela>0) l.just.push("Tabela "+l.tabela+" → recomendado "+l.rec+(l.fator>0 ? (usa ? " (depois do fator, os tipos voltam a somar as "+totTab+" peças da tabela)" : " (recebeu peças dos tipos que ela disse que não vende; o total continua "+totTab+")") : "")+".");
    return {id:l.t.id, nome:l.t.nome, fixo:!!l.t.fixo, tabela:l.tabela, vendido:l.vendido, ultimo:l.ultimo, recente:l.recente, fator:r2(l.fator), recomendado:l.rec, linhas:sub,
      ouro:l.ouro, prata:l.prata, fonteMetal:l.fonteMetal, pref:l.pref, justificativa:l.just, conflitos:l.conf, travaPref:l.travaPref || 0,
      preco:preco!==null ? r2(preco) : null, fontePreco:dela!==null ? "média do que ela vendeu" : ref!==null ? "preço de referência" : "", estimado:est, itens:(l.v && l.v.itens) || []};
  });
  var valorKit = Number(en.valorKit)>0 ? Number(en.valorKit) : null, completo = comPreco===totalRec && totalRec>0;
  if(en.recente==null) lim.push("Venda recente (ciclo atual, no app): os itens vendidos não vêm pela leitura do app. Entram só os acertos da DevMaster.");
  if(en.vendas && en.vendas.semLinha && en.vendas.semLinha.q>0) lim.push(en.vendas.semLinha.q+(en.vendas.semLinha.q===1 ? " peça vendida não tem" : " peças vendidas não têm")+" linha na tabela (ex.: pingente avulso): ficaram fora da conta.");
  lim.push("Estoque: a fonte existe (DevMaster, dmabq saldo atual por produto), mas ainda não está ligada a esta conta, que trabalha por tipo de peça. A sugestão não confere se a peça está na prateleira.");
  if(precos || comPreco>0) lim.push("Valor de referência = quantidade × preço médio HISTÓRICO das peças vendidas do tipo. Isso não comprova o valor atual das peças (a fonte do preço atual, dmaaa preço de venda por produto, ainda não está ligada). Peça barata vende mais, então a referência tende a ficar abaixo do valor do kit. O valor real sai na bipagem.");
  lim.push("Esta é uma SUGESTÃO de distribuição, não um kit conferido nem fechado no valor aprovado. Os limites desta conta (fator, mínimos) são PROPOSTA ainda não aprovada: a montadora decide o que separa.");
  if(prata) lim.push("Kit 100% Prata: a tabela de peças é a do kit padrão, toda em prata. A tabela própria da modalidade ainda não existe.");
  return {ok:true, situacao:"sugestao", conferida:false, proposta:true, parametros:PARAMETROS, kit:tab.kit || null, total:totalRec, tipos:tipos, usouHistorico:usa, pecasVendidas:totVend, acertos:(en.vendas && en.vendas.acertos) || [], conflitos:nConf,
    estimado:comPreco>0 ? r2(estimado) : null, pecasComPreco:comPreco, estimadoCompleto:completo, saldo:valorKit!==null && completo ? r2(valorKit-estimado) : null, valorKit:valorKit, limitacoes:lim};
}

// ORDEM DE SEPARAÇÃO (03/12/2026, Marcus: "o sistema decide, a montadora executa"). Quantidade FECHADA por tipo de peça, só com regra VIGENTE:
// a linha da tabela "Peças por kit" do valor APROVADO do kit (Configurador). Nenhum parâmetro proposto entra aqui (fator do histórico, mínimo de peças vendidas, troca de ouro por prata):
// o que ela vendeu vai junto como FATO, para a escolha dos modelos. Nunca zera tipo: "não vende" no app fica só como informação (zerar categoria segue em estudo).
// Kit 100% Prata: tipo com linha de ouro e de prata vai inteiro em prata (regra da modalidade). Linha com faixa no Configurador (q a max) sai com o mínimo e leva o máximo junto.
// Entrada: tabela = pecasPara(valor aprovado, cfg) · vendas = resumoVendas ou null · prefs = prefsPorTipo ou null · modalidade = "padrao" | "prata".
// Saída: {ok, fonte:"tabela", kit, total (joias, sem a flanela), tipos:[{id, nome, fixo, q, max, linhas:[{nome, rotulo, q, max}], vendido, ultimo, ouroV, prataV, itens, naoVende}], acertos, pecasVendidas}
var FOLGA_FAIXA = 0.8;   // PROPOSTA (04/12/2026): o mínimo da faixa é 80% da quantidade do motor, quando a tabela não tem faixa aprovada
function ordemSeparacao(en){
  en = en || {};
  var tab = en.tabela;
  if(!tab || !tab.itens || !tab.itens.length) return {ok:false, motivo:"Kit sem valor aprovado ou sem linha na tabela de peças.", tipos:[], total:0};
  var item = function(nome){ return tab.itens.find(function(i){ return i.nome===nome; }) || null; };
  var vend = (en.vendas && en.vendas.tipos) || {}, prefs = (en.prefs && en.prefs.tipos) || {}, prata = en.modalidade==="prata", total = 0, tipos = [];
  TIPOS.forEach(function(t){
    var ls = t.linhas.map(function(n, i){ var x = item(n), q = x ? Number(x.q) || 0 : 0, mx = x ? Number(x.max) || 0 : 0;
      return {nome:n, rotulo:t.par ? (i===0 ? "Ouro" : "Prata") : n, q:q, max:mx>q ? mx : q}; });
    var q = ls.reduce(function(s, l){ return s+l.q; }, 0), max = ls.reduce(function(s, l){ return s+l.max; }, 0);
    if(!(q>0)) return;
    if(prata && t.par) ls = [{nome:ls[1].nome, rotulo:"Prata", q:q, max:max}];
    var v = vend[t.id] || {}, pf = prefs[t.id] || {};
    if(!t.fixo) total += q;
    tipos.push({id:t.id, nome:t.nome, fixo:!!t.fixo, par:!!t.par, q:q, max:max, linhas:ls.filter(function(l){ return l.q>0; }),
      vendido:Number(v.q) || 0, ultimo:Number(v.ultimo) || 0, ouroV:Number(v.ouro) || 0, prataV:Number(v.prata) || 0, itens:v.itens || [], naoVende:pf.vende===false});
  });
  // TETO DO KIT (03/12/2026, Marcus: o valor aprovado na Listagens é teto absoluto). en.teto = valor aprovado; en.precos = {tipo: preço de lista médio (número ou {v})}, lido da DevMaster.
  // valor = soma de quantidade × preço de lista do tipo. Se a tabela passa do teto, TODOS os tipos encolhem na mesma proporção (ninguém zera: mínimo 1 por tipo) até caber; nunca passa da tabela.
  // Sem preço de algum tipo não há valor (valor = null): nada de número inventado, a quantidade fica a da tabela. "liberada" = valor autorizado e (sem valor lido, ou valor dentro do teto).
  var teto = Number(en.teto)>0 ? Number(en.teto) : null, pr = en.precos || null, joias = tipos.filter(function(t){ return !t.fixo; }), semPreco = [], valor = null, valorTabela = null, cortou = false, totalTabela = total;
  var somaV = function(){ return joias.reduce(function(s, t){ return s+t.q*t.preco; }, 0); };
  if(pr){
    joias.forEach(function(t){ var x = pr[t.id], v = x && typeof x==="object" ? Number(x.v) : Number(x); t.preco = v>0 ? v : null; if(!t.preco) semPreco.push(t.nome); });
    if(!semPreco.length && joias.length){
      valorTabela = r2(somaV());
      if(teto!==null && valorTabela>teto){
        cortou = true; var fat = teto/valorTabela;
        joias.forEach(function(t){ t.qTabela = t.q; t.alvo = t.q*fat; t.q = Math.max(1, Math.floor(t.alvo)); });
        joias.slice().sort(function(a, b){ return (b.alvo-Math.floor(b.alvo))-(a.alvo-Math.floor(a.alvo)); }).forEach(function(t){ if(t.q<t.qTabela && t.q<=Math.floor(t.alvo) && somaV()+t.preco<=teto) t.q++; });
        var guarda = 0; while(somaV()>teto && guarda++<1000){ var maior = null; joias.forEach(function(t){ if(t.q>1 && (!maior || t.q>maior.q)) maior = t; }); if(!maior) break; maior.q--; }
        joias.forEach(function(t){ delete t.alvo; if(t.q===t.qTabela) return;
          var qs = inteirosQueSomam(t.linhas.map(function(l){ return t.q*l.q/t.qTabela; }), t.q);
          t.linhas = t.linhas.map(function(l, i){ return Object.assign({}, l, {q:qs[i], max:qs[i]}); }).filter(function(l){ return l.q>0; }); t.max = t.q; });
      }
      joias.forEach(function(t){ t.valor = r2(t.q*t.preco); });
      valor = r2(somaV()); total = joias.reduce(function(s, t){ return s+t.q; }, 0);
    }
  }
  // FAIXA DE QUANTIDADE (04/12/2026, Marcus: "a montadora separa quantidades, a bipagem ajusta os valores"). A faixa de cada linha (ouro, prata ou a própria linha) é [min, max]:
  // max = a quantidade que o motor calculou (já dentro do teto, ou o máximo da tabela quando ela tem faixa); min = o mínimo da tabela quando ela tem faixa aprovada (q a max);
  // sem faixa aprovada, min = FOLGA_FAIXA abaixo da quantidade (PROPOSTA, ainda não aprovada). A faixa do tipo é a soma das faixas das linhas. Flanela e linha de 1 peça não têm folga.
  // A montadora nunca muda a faixa: registra quantas separou dentro dela. O valor em R$ é conferido na bipagem, não aqui.
  tipos.forEach(function(t){
    // ANÉIS = NÚMERO FIXO (20/10/2026; reforçado em 10/12/2026, Marcus): sem a folga de 80%. Faixa só se o Configurador tiver faixa aprovada.
    t.linhas = t.linhas.map(function(l){ var min = l.max>l.q || t.id==="aneis" ? l.q : Math.min(l.q, Math.ceil(l.q*FOLGA_FAIXA)); return Object.assign({}, l, {min:Math.max(1, min)}); });
    t.min = t.linhas.reduce(function(s, l){ return s+l.min; }, 0); t.max = t.linhas.reduce(function(s, l){ return s+l.max; }, 0);
    t.prioridades = prioridadesDe(vend[t.id], prata, t.id);   // orientação só de venda comprovada; [] = amostra pequena
    if(t.id==="aneis") t.dist = distribuicaoAneis(t, vend[t.id], en.tamanhos, (prefs[t.id] || {}).ouroPct, prata);
    t.metal = metalDoTipo(t, vend[t.id], prefs[t.id], prata);   // de onde vem a orientação de metal (não muda quantidade)
  });
  return {ok:true, fonte:"tabela", kit:tab.kit || null, total:total, totalTabela:totalTabela, tipos:tipos, acertos:(en.vendas && en.vendas.acertos) || [], pecasVendidas:en.vendas ? Number(en.vendas.total) || 0 : null,
    // 07/12/2026 (direção, "a conferência anterior NÃO pode impedir o início da separação"): sem preço lido (valor = null) a ordem vale pela tabela do valor autorizado
    // e fica LIBERADA, com confPendente = true (a conferência de preço continua pendente e é registrada no kit ao iniciar). Valor lido acima do teto continua não liberado.
    teto:teto, valor:valor, valorTabela:valorTabela, cortou:cortou, semPreco:semPreco, liberada:teto!==null && (valor===null || valor<=teto), confPendente:teto!==null && valor===null};
}
// INÍCIO DA MONTAGEM (07/12/2026): regra ÚNICA usada pela tela de celular e pela de computador (pages/fila-montagem/Montar.js).
// pode = a ordem existe e está liberada (valor autorizado; preço lido acima do teto continua bloqueando). confPend = iniciou sem a conferência de preço (vai no INICIAR_M e fica no kit).
function inicioDaOrdem(o){ var pode = !!(o && o.ok!==false && o.liberada); return {pode:pode, confPend:pode && !!o.confPendente}; }
// Em qual tipo da ORDEM uma pergunta do app aparece (só exibição). Choker entra junto de colares e bracelete junto de pulseiras, como nas vendas (classificarItem);
// isso não muda quantidade nenhuma: quem decide quantidade é a tabela.
function tipoDeExibicao(titulo){
  var id = tipoDoTitulo(titulo); if(id) return id;
  var d = semAcento(titulo);
  if(/CHOKER|GARGANTILHA|CORRENTE|ESCAPULARIO/.test(d)) return "colares";
  if(/BRACELETE/.test(d)) return "pulseiras";
  return null;
}

// PREFERÊNCIAS DO APP no formato da recomendação. linhas = [{titulo (nome do bloco ou do item), vende:true|false|null, ouroPct:número|null}], já lidas por pkExibirResposta na tela.
// O bloco do app é ligado ao tipo pelo NOME (o formulário é editável na aba Configurações): "Colares" → colares, "Trio de argolas" → trios, "Brincos Select" → select…
function tipoDoTitulo(titulo){
  var d = semAcento(titulo);
  if(/FLANELA/.test(d)) return "flanela";
  if(/INFANTIL|INFANTIS/.test(d)) return "infantil";
  if(/MASCULIN/.test(d)) return "masculino";
  if(/TORNOZELEIRA/.test(d)) return "tornozeleiras";
  if(/CONJUNTO/.test(d)) return "conjuntos";
  if(/SELECT|\bBB\b/.test(d)) return "select";
  if(/TRIO/.test(d)) return "trios";
  if(/\bANEL\b|\bANEIS\b/.test(d)) return "aneis";
  if(/BRINCO|ARGOLA/.test(d)) return "brincos";
  if(/COLAR/.test(d)) return "colares";
  if(/PULSEIRA/.test(d)) return "pulseiras";
  return null;   // bracelete, choker e pingente avulso têm pergunta própria no app e NÃO decidem o tipo: "não vende bracelete" não é "não vende pulseira"
}
function prefsPorTipo(linhas, ouroGeral){
  var tipos = {};
  (linhas || []).forEach(function(l){
    var id = tipoDoTitulo(l.titulo); if(!id) return;
    var a = tipos[id] || (tipos[id] = {vende:null, ouroPct:null});
    if(l.vende===true) a.vende = true; else if(l.vende===false && a.vende===null) a.vende = false;   // dois blocos no mesmo tipo: "vende" em um deles já vale
    if(l.ouroPct!=null && a.ouroPct===null) a.ouroPct = Number(l.ouroPct);
  });
  return {tipos:tipos, ouroGeral:ouroGeral!=null ? Number(ouroGeral) : null};
}

// REFERÊNCIA DO KIT NOVO DE R$ 7.000 (07/12/2026, direção): composição ORIENTATIVA e materiais. Só orienta: a montadora registra o que separou de verdade
// nos controles que já existem (Separei, Falta); nada aqui marca peça como separada nem muda a ordem, o valor, o estoque ou a bipagem.
// Kit 100% Prata: tudo em prata, pode ter mais peças pelo preço médio menor; não exige ouro.
function referenciaKitNovo(prata){
  var par = function(n){ return prata ? n*2+" em prata (pode ter mais)" : n+" prata e "+n+" ouro"; };
  return {titulo:"Referência do kit novo · R$ 7.000,00", itens:[
    ["Colares e chokers", par(7)], ["Pulseiras", par(7)], ["Brincos BB", "15 a 24"], ["Brincos B", "18 a 20"], ["Brincos grandes e trios", "4 a 5"],
    ["Conjuntos", "2, conforme as peças"], ["Tornozeleira", "1, se houver"], ["Masculino", "1 a 2, se houver"], ["Infantil", "1 a 2, se houver"],
    ["Anéis", "12, até o tamanho 22 (maior só se pedido)"]],
    variedade:"Variar os modelos: ponto de luz, filhos, letras, árvore da vida, religioso e Nossa Senhora.",
    materiais:[["Maleta nova e limpa", "obrigatório"], ["Kit apoio", "obrigatório"], ["Panfletos", "obrigatório"], ["Rifas", "se houver"], ["Flanelas", "se houver"]]};
}

export { referenciaKitNovo, caracteristicas, prioridadesDe, distribuicaoAneis, PARAMETROS, TIPOS, FATOR_MIN, FATOR_MAX, MINIMO, MIN_HISTORICO, MIN_METAL, DIF_METAL, MIN_PRECO, tipoPorId, classificarItem, resumoVendas, inteirosQueSomam, composicaoKit, ordemSeparacao, inicioDaOrdem, metalDoTipo, situacaoCategoria, tipoDeExibicao, tipoDoTitulo, prefsPorTipo };
