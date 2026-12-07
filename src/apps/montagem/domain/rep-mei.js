// Sorelly Admin · montagem — domain/rep-mei.js
// PIX DIRETO PARA REPRESENTANTE MEI (Marcus, 05/12/2026): a revendedora paga o acerto e o dinheiro cai na conta da representante. Efeito duplo: quita o acerto da revendedora e abate o que a Sorelly deve à representante (Negociações).
// Peça pura (sem tela e sem banco). Reaproveita o que já existe: cadastro de chaves (cp.chaves "rep|Nome completo"), destinos do Direcionar (PRESTADOR/REPRESENTANTE), fornecedores do pf (cat "Representante")
// e a ponte oficial do Direcionar (reducer: Pix confirmado vira lançamento do prestador, op "pix_dir" do pf). Aqui só se faz o MAPA, a IDENTIFICAÇÃO e o PLANO; o abatimento continua sendo o do pf.
// DevMaster: existe UM numerário só para o grupo, "RP · PIX REPRESENTANTES". Não há "Pix Veridiana" individual; a representante individual vem do cadastro acima.
// Regra de segurança: a IA lê o beneficiário; este módulo só confere com o cadastro. Documento (CPF/CNPJ) igual = "confirmada". Nome completo igual (sem documento) = "provável". Nunca por semelhança. Nada aqui confirma pagamento.
export var NUMERARIO_REP = {codigo:"RP", descricao:"PIX REPRESENTANTES"};
var LIGACAO = /^(da|de|do|das|dos|e)$/;
export var normNome = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); };
export var docDigitos = function(t){ return String(t||"").replace(/\D+/g, ""); };
var slug = function(t){ return normNome(t).replace(/ /g, "-"); };
var mascara = function(d){ return d ? d.slice(0, 3)+"…"+d.slice(-2) : ""; };   // só para relatório: documento nunca aparece inteiro
var BANCO_ALIAS = [[/nu pagamentos|nubank|nu bank/, "nubank"], [/sicredi/, "sicredi"], [/itau/, "itau"], [/inter/, "inter"], [/caixa/, "caixa"], [/bradesco/, "bradesco"], [/santander/, "santander"], [/picpay/, "picpay"], [/c6/, "c6"], [/infinite/, "infinitepay"], [/mercado pago/, "mercadopago"], [/safra/, "safra"], [/unicred/, "unicred"], [/banco do brasil|^bb$/, "bb"]];
export var bancoCanon = function(t){ var n = normNome(t); if(!n) return ""; for(var i = 0; i<BANCO_ALIAS.length; i++) if(BANCO_ALIAS[i][0].test(n)) return BANCO_ALIAS[i][1]; return n; };

// nome curto (do pf ou do destino) ligado a UM nome completo do cadastro: primeira palavra igual e as demais, em ordem, dentro do nome completo. Mais de um candidato = ninguém (vai para revisão).
export function ligarNome(curto, completos){
  var c = normNome(curto).split(" ").filter(Boolean); if(!c.length) return null;
  var ach = completos.filter(function(full){
    var f = normNome(full).split(" ").filter(Boolean); if(f[0]!==c[0]) return false;
    var i = 0; for(var j = 0; j<f.length && i<c.length; j++) if(f[j]===c[i]) i++;
    return i===c.length;
  });
  return ach.length===1 ? ach[0] : null;
}

// Mapa financeiro das representantes. chaves = cp.chaves; destinos = cp.destinos; forns = pf.fornecedores
export function montarMapaRep(o){
  var chaves = (o && o.chaves) || {}, destinos = (o && o.destinos) || [], forns = (o && o.forns) || [];
  var completos = Object.keys(chaves).filter(function(k){ return k.indexOf("rep|")===0; }).map(function(k){ return k.slice(4); });
  var porNome = {}; completos.forEach(function(nm){
    var c = chaves["rep|"+nm] || {}, tipo = String(c.chaveTipo||"").toUpperCase(), doc = tipo==="CPF" || tipo==="CNPJ" ? docDigitos(c.chave) : "";
    porNome[nm] = {id:"rep:"+slug(nm), nome:nm, titular:nm, tipoChave:tipo, doc:doc, docMascarado:mascara(doc), chave:tipo && tipo!=="CPF" && tipo!=="CNPJ" ? String(c.chave||"") : "", banco:c.banco||"", numerario:NUMERARIO_REP.codigo, numerarioDescricao:NUMERARIO_REP.descricao, destinoId:"", destinoNome:"", destinoTipo:"", fornId:null, fornNome:"", avisos:[]};
  });
  destinos.filter(function(d){ return d && d.ativo!==false && (d.tipo==="PRESTADOR" || d.tipo==="REPRESENTANTE") && !d.prestFamId; }).forEach(function(d){
    var full = ligarNome(d.nome, completos); if(!full) return; var e = porNome[full];
    if(e.destinoId && e.destinoTipo==="PRESTADOR") return;   // o destino de prestador (usado pelo abatimento) vale mais que o de representante
    e.destinoId = d.id; e.destinoNome = d.nome; e.destinoTipo = d.tipo;
  });
  forns.filter(function(f){ return f && f.tipo==="prestador" && f.cat==="Representante"; }).forEach(function(f){
    var full = ligarNome(f.nome, completos); if(!full) return; var e = porNome[full]; e.fornId = f.id; e.fornNome = f.nome;
  });
  return completos.map(function(nm){ var e = porNome[nm];
    if(!e.destinoId) e.avisos.push("sem destino no Direcionar"); if(e.fornId==null) e.avisos.push("sem cadastro em Negociações"); if(!e.doc && !e.chave) e.avisos.push("sem chave Pix"); return e; });
}

// Identifica o beneficiário lido no comprovante. Devolve {estado: confirmada|provavel|revisao|ambigua|nenhuma, rep, motivo}
export function identificarBeneficiario(leit, mapa){
  var b = (leit && leit.beneficiario) || {}, nome = normNome(b.nome), doc = docDigitos(b.doc);
  if(!nome && !doc) return {estado:"nenhuma", rep:null, motivo:"comprovante sem beneficiário legível"};
  var porDoc = doc.length>=11 ? mapa.filter(function(e){ return e.doc && e.doc===doc; }) : [];
  var cand = porDoc.length ? porDoc : mapa.filter(function(e){ return nome && normNome(e.nome)===nome; });
  if(!cand.length) return {estado:"nenhuma", rep:null, motivo:"beneficiário não está no cadastro das representantes"};
  if(cand.length>1) return {estado:"ambigua", rep:null, motivo:"mais de um cadastro igual"};
  var rep = cand[0], bl = bancoCanon(b.banco), br = bancoCanon(rep.banco);
  if(bl && br && bl!==br) return {estado:"revisao", rep:rep, motivo:"banco do comprovante ("+bl+") diferente do cadastro ("+br+")"};
  if(porDoc.length) return {estado:"confirmada", rep:rep, motivo:"documento igual ao cadastro"};
  // banco mascara o documento (só 6 dígitos no meio): o fragmento ajuda a conferir, mas sem o nome completo igual não identifica ninguém
  var frag = docDigitos(b.doc); if(frag.length>=4 && frag.length<11 && rep.doc && rep.doc.indexOf(frag)>=0) return {estado:"provavel", rep:rep, docParcial:true, motivo:"nome completo igual ao cadastro e o fragmento do documento confere"};
  if(frag.length>=4 && frag.length<11 && rep.doc && rep.doc.indexOf(frag)<0) return {estado:"revisao", rep:rep, motivo:"nome igual ao cadastro, mas o fragmento do documento não confere"};
  return {estado:"provavel", rep:rep, motivo:"nome completo igual ao cadastro; o comprovante não traz documento"};
}

var difDias = function(a, b){ return Math.abs((Date.parse(a+"T12:00:00")-Date.parse(b+"T12:00:00"))/864e5); };
var primeiro = function(t){ return normNome(t).split(" ")[0]; };
// Já existe abatimento deste Pix em Negociações? vinculado = origemPix do próprio Direcionar; manual = lançado à mão (mesmo valor, até 5 dias, mesma primeira palavra da revendedora), a mesma regra da ponte oficial (pf.js, op pix_dir)
export function acharAbatimento(lancamentos, fornId, o){
  var ls = (lancamentos||[]).filter(function(l){ return l && String(l.fornId)===String(fornId) && !l.retirado; });
  var v = Math.round((Number(o.valor)||0)*100);
  var a = ls.filter(function(l){ return o.origemPix && l.origemPix && String(l.origemPix).indexOf(String(o.origemPix).split("#")[0]+"#")===0; })[0];
  if(a) return {tipo:"vinculado", lanc:a};
  var m = ls.filter(function(l){ return !l.origemPix && Math.round((Number(l.valor)||0)*100)===v && o.data && l.data && difDias(l.data, o.data)<=5 && primeiro(l.revendedora)===primeiro(o.revendedora); })[0];
  return m ? {tipo:"manual", lanc:m} : null;
}
// Plano de abatimento do Pix confirmado: situação para o relatório (não grava nada)
export function planoNegociacao(dp, rep, lancamentos, dataIso){
  if(!rep) return {situacao:"sem-representante", fornId:null, lancId:null, chave:""};
  if(rep.fornId==null) return {situacao:"sem-cadastro-em-negociacoes", fornId:null, lancId:null, chave:""};
  var a = acharAbatimento(lancamentos, rep.fornId, {valor:dp.valor, data:dataIso, revendedora:dp.revendedora || dp.quem || "", origemPix:dp.id+"#0"});
  if(a) return {situacao:a.tipo==="vinculado" ? "ja-abatido" : "ja-abatido-manual", fornId:rep.fornId, lancId:a.lanc.id, chave:a.lanc.chave || ""};
  return {situacao:dp.status==="direcionado" ? "a-abater" : "aguarda-confirmacao", fornId:rep.fornId, lancId:null, chave:""};
}

// Troca a conta do Pix (lf + dp) para a representante que recebeu. Não confirma, não mexe em valor, comprovante nem ok. Só um destino (Pix fracionado ou dividido fica para a direção).
export function corrigirContaRep(lf, dp, o){
  var rep = o.rep; if(!rep || !rep.destinoId) return {ok:false, motivo:"A representante não tem destino cadastrado no Direcionar."};
  if(!dp || !Array.isArray(dp.divisoes) || dp.divisoes.length!==1) return {ok:false, motivo:"Pix dividido ou sem conta: a troca fica para a direção."};
  if((dp.divisoes[0].via||"pix")!=="pix") return {ok:false, motivo:"Só vale para Pix."};
  var d0 = dp.divisoes[0]; if(d0.destinoId===rep.destinoId) return {ok:true, igual:true, lf:lf, dp:dp};
  var lfN = JSON.parse(JSON.stringify(lf)), dpN = JSON.parse(JSON.stringify(dp)), ts = o.ts || Date.now();   // performance-ok: copia UM lançamento e UM pedido, nunca o estado inteiro
  var ant = {destinoId:d0.destinoId, conta:d0.conta||"", janela:d0.janela||""}, texto = rep.destinoNome || rep.nome;
  var i = (lfN.linhas||[]).findIndex(function(l){ return l && String(l.pid||"")===String(o.pid||dp.pid||""); });
  if(i<0) return {ok:false, motivo:"Linha do pagamento não encontrada no acerto."};
  var ln = lfN.linhas[i]; if(!Array.isArray(ln.partes) || ln.partes.length!==1) return {ok:false, motivo:"Pagamento com mais de uma parte: a troca fica para a direção."};
  var antesDesc = ln.partes[0].descricao || "";
  ln.partes[0] = Object.assign({}, ln.partes[0], {descricao:texto});
  dpN.divisoes[0] = Object.assign({}, d0, {destinoId:rep.destinoId, conta:"", via:"pix", janela:(o.plano && o.plano.chave) || ""});
  var hist = ((dp.repBenef && dp.repBenef.hist) || []).concat([{ts:ts, por:o.por||"", origem:o.origem||"direcao", de:ant, deDescricao:antesDesc, para:{destinoId:rep.destinoId, conta:""}, motivo:o.motivo||"", leitura:o.leitura||null}]);
  dpN.repBenef = {repId:rep.id, nome:rep.nome, fornId:rep.fornId, destinoId:rep.destinoId, numerario:rep.numerario, plano:o.plano||null, hist:hist};
  return {ok:true, lf:lfN, dp:dpN, de:ant, para:{destinoId:rep.destinoId}, descricao:texto};
}
