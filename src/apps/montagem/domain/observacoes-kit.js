// Sorelly Admin · montagem — domain/observacoes-kit.js
// ORGANIZADOR DE OBSERVAÇÕES DA REVENDEDORA (04/12/2026, Montagem inteligente 3.1). Função pura, sem rede e SEM IA: regras determinísticas sobre o texto que ela escreveu no app.
// A revendedora escreve solto (erro de português, abreviação, várias categorias numa linha). Aqui o texto vira itens curtos por categoria. O texto original NUNCA se perde (volta junto) e
// nada vira encomenda: é só orientação para a montadora. Não muda quantidade, orçamento nem estoque.
// Regras de segurança: frase com negação (não, sem, nada de…) não é recomposta (para "não quero prata" nunca virar "prata"); "apenas/somente" nunca some (vira "somente"); o que não se entende
// fica com o texto dela, em confiança baixa. Limites: 2.000 caracteres e 30 itens (texto de cliente é conteúdo não confiável).
// Entrada: organizarObservacoes(texto, {fotos:{categoriaId:[url]}}). Saída: {original, itens:[{id, categoriaId, produto, caracteristicas[], metal[], restricoes[], referenciaFotoId, textoOrganizado, confianca, destaque}], porCategoria:[{categoriaId, itens}]}

var MAX_TEXTO = 2000, MAX_ITENS = 30, MAX_ITEM = 240;

var NOME_CATEGORIA = {brincos:"Brincos", select:"Brincos Select", aneis:"Anéis", colares:"Colares", pulseiras:"Pulseiras", conjuntos:"Conjuntos", trios:"Trios", infantil:"Infantil", masculino:"Masculino", tornozeleiras:"Tornozeleiras", flanela:"Flanela"};
// a primeira que casar vale; masculino, infantil e trio vêm antes de colar e brinco ("trio de brincos" é Trios; "pingente masculino" é Masculino)
var CATEGORIAS = [["masculino", /masculin|homem/], ["infantil", /infanti[ls]|crianca|bebe/], ["trios", /\btrios?\b/], ["conjuntos", /conjunto/], ["select", /\bselect\b|\bbb\b/], ["tornozeleiras", /tornozeleira/],
  ["aneis", /\baneis\b|\banel\b|solitario/], ["pulseiras", /pulseira|bracelete/], ["colares", /colar|colares|choc?ker|gargantilha|pingente|corrente/], ["brincos", /brinco|argola|ear ?cuff|piercing/], ["flanela", /flanela/]];
var PRODUTOS = [[/\bpingente/, "Pingente"], [/\bchoker/, "Choker"], [/\bcolar|\bcolares/, "Colar"], [/\bargola/, "Argola"], [/\bbrinco/, "Brinco"], [/\banel\b|\baneis\b/, "Anel"], [/\bpulseira/, "Pulseira"], [/\btrio/, "Trio"], [/\bconjunto/, "Conjunto"], [/\btornozeleira/, "Tornozeleira"]];
var CARACTERISTICAS = [[/\bduo\b/, "duo"], [/\blis[oa]s?\b/, "liso"], [/cravej|zirconia/, "cravejado"], [/pontos? de luz/, "ponto de luz"], [/crucifixo/, "crucifixo"], [/\bargola/, "argola"], [/solitario/, "solitário"],
  [/crista/, "cristal"], [/perola/, "pérola"], [/coracao|coracoes/, "coração"], [/menino|menina|filho|filha/, "filhos"], [/\bletras?\b/, "letras"]];
var NEGACAO = /\b(nao|sem|nada de|evitar|evite|nunca|exceto|menos)\b/;
var FOTO = /\b(foto|fotos|imagem|imagens|print|figura)\b/;
var RESTRITIVA = /(^|[\s,;(])(apenas|somente|exclusivamente|unicamente|so)(?=[\s,;.)]|$)/;
var ABREVIACOES = [[/\bpcs\b|\bpçs\b|\bpcas\b/g, "peças"], [/\bpç\b|\bpca\b/g, "peça"], [/\btbm\b|\btb\b/g, "também"], [/\bmto\b|\bmt\b/g, "muito"], [/\bmsm\b/g, "mesmo"], [/\bqtde\b|\bqtd\b/g, "quantidade"], [/\bvc\b/g, "você"],
  [/\bc\//g, "com "], [/\bs\//g, "sem "], [/\bp\//g, "para "]];
var METAL = "(?:ouro|prata|dourad[oa]s?|pratead[oa]s?)";
var semAcento = function(s){ return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, ""); };
var maiuscula = function(s){ s = String(s || "").trim(); return s ? s.charAt(0).toUpperCase()+s.slice(1) : s; };

function categoriaDe(sa){ for(var i = 0; i<CATEGORIAS.length; i++) if(CATEGORIAS[i][1].test(sa)) return CATEGORIAS[i][0]; return null; }

// espaço e pontuação: só forma, sem mexer no sentido
function limpar(s){
  return String(s || "").replace(/\s+/g, " ").replace(/(\S)\(/g, "$1 (").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").replace(/\s+([,.;:!?])/g, "$1").replace(/([,;:!?])(?=[^\s\d,.;:!?)])/g, "$1 ").replace(/\(\s*\)/g, "").trim();
}

// quebra o texto em frases: linha, marcador (-, *, •, 1)) e ponto-e-vírgula. Hífen no meio da linha NÃO quebra.
function partesDoTexto(texto){
  var t = String(texto || "").replace(/\r/g, "").slice(0, MAX_TEXTO), out = [];
  t.split(/\n+/).forEach(function(l){
    l.split(/;|\.\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/).forEach(function(f){
      var s = f.replace(/^\s*(?:[-*•·–—]+|\d{1,2}\s*[.)])\s*/, "").replace(/[.\s]+$/, "").trim();
      if(s.length>1) out.push(s.slice(0, MAX_ITEM));
    });
  });
  return out.slice(0, MAX_ITENS);
}

// UMA frase → um item. Devolve null se não sobrou nada.
function organizarFrase(frase, fotos, deDivisao){
  var bruto = limpar(frase), sa = semAcento(bruto).toLowerCase();
  if(!bruto) return null;
  var categoriaId = categoriaDe(sa), fotoCitada = FOTO.test(sa), neg = NEGACAO.test(sa), destaque = /\b(atencao|importante)\b/.test(sa);
  var t = bruto.split(" ").map(function(w){ return w.length>1 && w===w.toUpperCase() && /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(w) ? w.toLowerCase() : w; }).join(" ").toLowerCase();   // MAIÚSCULA GRITADA vira minúscula
  // referência à foto: "(ATENÇÃO - igual da foto abaixo)", "igual à foto"…
  t = t.replace(/\s*\([^)]*(?:foto|imagem|print|figura)[^)]*\)/g, " ").replace(/\b(?:igual|conforme|como)\s+(?:(?:a|ao|o|da|do|na|no|à)\s+)*(?:modelo\s+)?(?:(?:da|do|na|no|a|o)\s+)?(?:foto|imagem|print|figura)\s*(?:abaixo|acima|enviada|anexa|anexada)?/g, " ");
  t = t.replace(/\b(?:atenção|atencao|importante)\b\s*[:\-–]*/g, " ").replace(/\s+/g, " ").trim();
  for(var i = 0; i<3; i++) t = t.replace(/^(?:eu\s+)?(?:gostaria(?:\s+de)?|queria|quero|preciso(?:\s+de)?|precisava(?:\s+de)?|desejo|por favor|pfv|pf|favor|poderiam?(?:\s+me)?\s+(?:enviar|mandar)|enviar|mandar|manda|envia|me\s+(?:envia|manda))\s+/, "");
  t = t.replace(/\bpor favor\b/g, " ");
  ABREVIACOES.forEach(function(a){ t = t.replace(a[0], a[1]); });
  t = limpar(t).replace(/^[,\-–:\s]+|[,\-–:\s]+$/g, "");
  var confianca = !categoriaId ? "baixa" : deDivisao ? "media" : "alta", restricoes = [], metais = [];
  var partesNegativas = neg;
  var produto = null; PRODUTOS.some(function(p){ if(p[0].test(sa)){ produto = p[1]; return true; } return false; });
  var carac = CARACTERISTICAS.filter(function(c){ return c[0].test(sa); }).map(function(c){ return c[1]; });
  var texto;

  if(partesNegativas){
    // negação: não recompõe (um "não quero prata" nunca pode virar "prata"). Mantém o que ela escreveu, só limpo.
    texto = maiuscula(t.replace(/\bapenas\b|\bexclusivamente\b|\bunicamente\b/g, "somente"))+".";
    restricoes.push(texto); confianca = "baixa";
  } else {
    var ouro = new RegExp("\\bouro\\b|\\bdourad[oa]s?\\b").test(t), prata = new RegExp("\\bprata\\b|\\bpratead[oa]s?\\b").test(t), restritiva = RESTRITIVA.test(" "+t);
    var core = t.replace(/\b(?:folheados?|folheadas?|banhados?|banhadas?)\s+(?:a|em|de)\s+(?=(?:ouro|prata))/g, "")
      .replace(new RegExp("\\s+(?:em|no|na|nos|nas|de|do|da)\\s+(?=(?:ouro|prata|dourad|pratead))", "g"), " ")
      .replace(new RegExp("\\b"+METAL+"\\b(?:\\s*(?:,|/|\\+|e|ou)\\s*(?:(?:em|no|na)\\s+)?"+METAL+"\\b)*", "g"), " ");
    if(ouro) metais.push("ouro"); if(prata) metais.push("prata");
    if(restritiva && metais.length) core = core.replace(/(^|[\s,;(])(apenas|somente|exclusivamente|unicamente|so)(?=[\s,;.)]|$)/g, "$1");   // a restrição passa para "somente em ouro"
    else core = core.replace(/(^|[\s,;(])(apenas|exclusivamente|unicamente|so)(?=[\s,;.)]|$)/g, "$1somente");
    core = core.replace(/\s+/g, " ").replace(/\s+,/g, ",").trim();
    if(categoriaId==="masculino") core = core.replace(/\bmasculin[oa]s?\b/g, "").replace(/\s+/g, " ").trim();
    if(categoriaId==="infantil") core = core.replace(/\binfantis?\b|\binfantil\b/g, "").replace(/\s+/g, " ").trim();
    core = core.replace(/^(colar|colares|pingente)\s+(\d+|um|uma|dois|duas|tres|três)\s+(menino|meninos|menina|meninas|filho|filhos|filha|filhas)\b/, "$1 de $2 $3");
    core = core.replace(/^(pingente|colar|anel|pulseira|brinco|conjunto)s?\s+(do|da|dos|das)\s+/, function(m, a){ return a+" de "; });
    if(categoriaId==="brincos") core = core.replace(/^brincos?\s+(?:de|com)\s+/, "").replace(/^argola\b/, "argolas");
    if(categoriaId==="trios") core = core.replace(/^trios?\s+de\s+brincos?$/, "").replace(/^trios?$/, "");
    var generico = !core || /^(?:brincos?|colares?|pulseiras?|aneis|anéis|anel|conjuntos?|trios?|pecas|peças|modelos?|de|da|do|em|no|na|e|,)+(?:\s+(?:brincos?|colares?|pulseiras?|aneis|anéis|anel|conjuntos?|trios?|pecas|peças|modelos?|de|da|do|em|no|na|e))*$/.test(core);
    var restrita = restritiva && metais.length>0, somenteMetal = metais.length ? (restrita ? " somente em " : " em ")+metais.join(" e ") : "";
    if(restrita) restricoes.push("somente em "+metais.join(" e "));
    var base = generico ? (metais.length ? "separar modelos" : core || t) : core;
    texto = maiuscula(base)+(somenteMetal ? (restrita && !generico ? "," : "")+somenteMetal : "");
    if(fotoCitada) texto += ", "+((fotos && fotos.length) ? "igual ao modelo da foto enviada" : "igual à foto citada");
    texto += ".";
    if(!restrita && /\bsomente\b/.test(core)) restricoes.push(maiuscula(core)+".");
    if(!generico && core.split(" ").length>9) confianca = confianca==="alta" ? "media" : confianca;
  }
  return {categoriaId:categoriaId, produto:produto, caracteristicas:carac, metal:metais, restricoes:restricoes, fotoCitada:fotoCitada, textoOrganizado:texto, confianca:confianca, destaque:destaque};
}

// frase com duas categorias ("colar de filhos e brinco argola"): só divide se TODOS os pedaços têm categoria própria e há mais de uma categoria
function dividir(frase){
  var pedacos = limpar(frase).split(/\s*(?:,|\+|\be\b|\bmais\b|\btambem\b|\btambém\b)\s*/).filter(Boolean);
  if(pedacos.length<2) return [frase];
  var cats = pedacos.map(function(p){ return categoriaDe(semAcento(p).toLowerCase()); });
  if(cats.some(function(c){ return !c; })) return [frase];
  return cats.filter(function(c, i){ return cats.indexOf(c)===i; }).length>1 ? pedacos : [frase];
}

function organizarObservacoes(texto, contexto){
  var fotos = (contexto && contexto.fotos) || {}, original = String(texto || "").slice(0, MAX_TEXTO), itens = [];
  partesDoTexto(original).forEach(function(frase){
    var div = dividir(frase);
    div.forEach(function(f){
      var it = organizarFrase(f, null, div.length>1), cat = it && it.categoriaId, fs = cat && fotos[cat] ? fotos[cat] : null;
      if(it && it.fotoCitada && fs && fs.length) it = organizarFrase(f, fs, div.length>1);
      if(!it) return;
      it.id = "o"+itens.length; it.referenciaFotoId = it.fotoCitada && fs && fs.length ? cat : null; delete it.fotoCitada; itens.push(it);
    });
  });
  var porCategoria = [];
  itens.forEach(function(it){ var g = porCategoria.find(function(x){ return x.categoriaId===it.categoriaId; }); if(!g){ g = {categoriaId:it.categoriaId, itens:[]}; porCategoria.push(g); } g.itens.push(it); });
  porCategoria.sort(function(a, b){ return (a.categoriaId===null ? 1 : 0)-(b.categoriaId===null ? 1 : 0); });
  return {original:original, itens:itens, porCategoria:porCategoria};
}

// OBSERVAÇÕES LITERAIS (07/12/2026, Marcus: "mostrar exatamente como a revendedora escreveu"). A tela da montadora NÃO usa o texto reescrito (textoOrganizado): cada trecho sai IGUAL ao que ela
// digitou (palavras, pontuação, maiúsculas, erros, quantidades). Aqui só se decide EM QUAL categoria o trecho aparece e se ganha destaque; nenhum caractere do trecho é trocado, nada é acrescentado.
// Corte: linha a linha; dentro da linha, em ";" e em ponto final seguido de maiúscula (a pontuação fica com o trecho da esquerda). Trecho com duas categorias só é separado quando TODOS os pedaços
// têm categoria própria (mesma regra de `dividir`); senão fica inteiro. Sem categoria = Observações gerais. Nada é duplicado, cortado nem tratado como encomenda.
// organizarObservacoes (acima) continua igual para quem usa a versão organizada. Saída: {trechos:[{id, categoriaId | null, texto, destaque}]}
// trecho que cita DUAS peças principais e não pôde ser separado (ex.: "Chocker mais grossas combinando com pulseiras") não é de uma categoria só: fica nas Observações gerais
var PRINCIPAIS = ["aneis", "pulseiras", "colares", "brincos", "tornozeleiras", "conjuntos"];
function categoriaClara(sa){
  var c = categoriaDe(sa), outras = CATEGORIAS.filter(function(x){ return PRINCIPAIS.indexOf(x[0])>=0 && x[0]!==c && x[1].test(sa); }).length; if(!c) return c;
  // 15/12/2026 (pedido do Marcus): pedido geral que cita várias peças e também "infantil" ia inteiro para Infantil. Infantil, masculino e as outras só ficam com o trecho quando ele fala delas ("pulseira infantil", "colar e brinco infantil")
  if(PRINCIPAIS.indexOf(c)<0) return outras>2 || (outras===2 && sa.split(/\s+/).length>10) ? null : c;
  return outras>0 ? null : c;
}
function observacoesLiterais(texto){
  var trechos = [];
  String(texto || "").replace(/\r/g, "").split("\n").forEach(function(linha){
    var l = linha.trim(), partes = [], ini = 0;
    if(!l) return;
    for(var i = 0; i<l.length; i++){ var c = l.charAt(i); if(c===";" || (c==="." && /^\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(l.slice(i+1)))){ partes.push(l.slice(ini, i+1)); ini = i+1; } }
    if(ini<l.length) partes.push(l.slice(ini));
    partes.forEach(function(parte){
      var p0 = parte.trim(); if(!/[0-9A-Za-zÀ-ÿ]/.test(p0)) return;
      var ped = p0.split(/\s*(?:,|\+|\be\b|\bmais\b|\btambem\b|\btambém\b)\s*/).filter(Boolean), cats = ped.map(function(x){ return categoriaDe(semAcento(x).toLowerCase()); });
      // só separa quando cada pedaço depois do primeiro COMEÇA pelo nome de uma peça ("... e colar com pingente"); "Chocker mais grossas combinando com pulseiras" não se separa ("mais" ali é comparação)
      var comecaPeca = function(x){ return !!categoriaDe(semAcento(x).toLowerCase().split(/\s+/).slice(0, 2).join(" ")); };
      var separa = ped.length>1 && !cats.some(function(c){ return !c; }) && cats.filter(function(c, i){ return cats.indexOf(c)===i; }).length>1 && ped.slice(1).every(comecaPeca);
      (separa ? ped : [p0]).forEach(function(tx){
        var sa = semAcento(tx).toLowerCase();
        trechos.push({id:"l"+trechos.length, categoriaId:categoriaClara(sa), texto:tx, destaque:NEGACAO.test(sa) || RESTRITIVA.test(" "+sa) || /\b(atencao|importante)\b/.test(sa)});
      });
    });
  });
  return {trechos:trechos};
}

// OBSERVAÇÃO QUE PEDE SÓ PRATA (10/12/2026, caso Amanda: "não quero nada dourado, apenas prata"). Texto livre NÃO muda a conta: serve só para avisar a montadora.
function pedeSoPrata(texto){
  var t = semAcento(texto).toLowerCase().replace(/\s+/g, " ");
  if(/\bnao\b[^.;,]{0,20}\b(so|somente|apenas)\b/.test(t)) return false;   // "não quero só prata"
  return /\b(so|somente|apenas|tudo)( (quero|pecas?|joias?))?( (em|de|na))? prata/.test(t) || /\b(nada|nao (quero|gosto|gosta|vende|mandar|enviar))( nada)?( de)? (dourad\w*|ouro)\b/.test(t);
}

export { organizarObservacoes, observacoesLiterais, pedeSoPrata, NOME_CATEGORIA };
