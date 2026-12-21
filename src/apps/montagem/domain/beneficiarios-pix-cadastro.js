// Sorelly Admin · montagem — domain/beneficiarios-pix-cadastro.js
// CADASTRO DOS BENEFICIÁRIOS PIX (Marcus, 20/12/2026). O formato do vínculo e a leitura ficam em domain/beneficiarios-pix.js; aqui fica a ESCRITA.
// Peça PURA: recebe o mapa cp.benef e devolve outro. Usada pela operação CP benef_set (domain/controle-pagamentos.js), pela tela (ficha de Pessoas e empresas)
// e pelo servidor (src/server/trava-beneficiarios.js, que refaz o histórico com a conta autenticada).
// REGRAS:
//   1. Nada é apagado. Para tirar de uso: desativar para novos direcionamentos (direcionar:false) ou encerrar (ate). O reconhecimento dos comprovantes antigos (conferir) não muda.
//   2. Uma conta principal por dono. A principal sempre recebe direcionamentos. Mais de uma conta pode ficar disponível.
//   3. TROCA DE CONTA não reescreve o vínculo antigo: banco, conta, documento ou titular diferente = vínculo NOVO; o antigo fica no histórico, só para conferir.
//      Erro de digitação se corrige no próprio vínculo, com `corrigir:true` (fica no histórico).
//   4. Sem duplicidade: mesmo dono + mesma chave, ou mesma pessoa no mesmo banco e conta = edita o vínculo que já existe.
//   5. Toda alteração entra em `hist` com data, responsável, valor anterior e valor novo.
import { bancoChave, destinoDaDescricao, destinoEhDoDono, digitos, doDono, listaBeneficiarios, nomeConfere, opcoesConferir, palavras } from "@/apps/montagem/domain/beneficiarios-pix";
import { chaveComparavel, docValido, normNome } from "@/apps/montagem/domain/cadastro-central";
import { cent, conferir } from "@/apps/montagem/domain/comprovante-conferir";

var TIPOS_CHAVE = [["CPF", "CPF"], ["CNPJ", "CNPJ"], ["TELEFONE", "Telefone"], ["EMAIL", "E-mail"], ["ALEATORIA", "Aleatória"]];
var ROTULO_CAMPO = {criado:"Cadastro", nome:"Nome", outrosNomes:"Outros nomes", doc:"CPF/CNPJ", banco:"Banco", agencia:"Agência", conta:"Conta", chaveTipo:"Tipo de chave", chave:"Chave Pix", dono:"Vinculado a",
  de:"Início de uso", ate:"Fim de uso", direcionar:"Novos direcionamentos", conferir:"Conferência de pagamentos", principal:"Conta principal", validado:"Validação", obs:"Observações", troca:"Troca de conta"};
var TEXTO = ["nome", "banco", "agencia", "conta", "chaveTipo", "chave", "de", "ate", "obs", "origem"], LOGICO = ["direcionar", "conferir", "principal", "validado"];
var CAMPOS_HIST = ["nome", "outrosNomes", "doc", "banco", "agencia", "conta", "chaveTipo", "chave", "dono", "de", "ate", "direcionar", "conferir", "principal", "validado", "obs"];
var DATA = /^\d{4}-\d{2}-\d{2}$/;
var limpo = function(t){ return String(t==null ? "" : t).replace(/\s+/g, " ").trim(); };
var lista = function(l){ return (Array.isArray(l) ? l : String(l==null ? "" : l).split(/[;\n]/)).map(limpo).filter(function(x, i, a){ return x && a.indexOf(x)===i; }); };
var hojeIso = function(agora){ var d = new Date(agora || Date.now()); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0"); };
var novoId = function(agora){ return "bf_"+Number(agora || Date.now()).toString(36)+Math.floor(Math.random()*46656).toString(36); };

/** dono no formato do vínculo: só os campos do contrato, tudo texto */
function limparDono(d){ var x = d || {}; return {ficha:limpo(x.ficha), fornId:x.fornId==null ? "" : limpo(x.fornId), destinoId:limpo(x.destinoId), nome:limpo(x.nome), apelidos:lista(x.apelidos)}; }
var temDono = function(d){ return !!(d && (d.ficha || (d.fornId!=null && d.fornId!=="") || d.destinoId)); };
/** os dois vínculos são do mesmo dono (ficha, fornecedor ou destino iguais) */
var mesmoDono = function(a, b){ return temDono(a) && doDono([{dono:b || {}}], a).length>0; };

/** só os campos que vieram em `p`, já no formato guardado. Campo ausente não entra (edição parcial). */
function limparPatch(p){
  var o = {}, x = p || {};
  TEXTO.forEach(function(k){ if(k in x) o[k] = limpo(x[k]); });
  LOGICO.forEach(function(k){ if(k in x) o[k] = x[k]===true; });
  if("doc" in x) o.doc = digitos(x.doc);
  if("outrosNomes" in x) o.outrosNomes = lista(x.outrosNomes);
  if("dono" in x) o.dono = limparDono(x.dono);
  if(o.chaveTipo) o.chaveTipo = o.chaveTipo.toUpperCase();
  return o;
}

/** documento: inteiro (CPF 11, CNPJ 14, raiz 8) ou só os dígitos que o comprovante mostra (mascarado, 3 a 10) */
var docInteiro = function(d){ var n = digitos(d).length; return n===11 || n===14; };
var docParcial = function(d){ var n = digitos(d).length; return n>=3 && n<11 && n!==8; };
function mostrarDoc(d){ var x = digitos(d); if(!x) return "";
  if(x.length===11) return x.slice(0, 3)+"."+x.slice(3, 6)+"."+x.slice(6, 9)+"-"+x.slice(9);
  if(x.length===14) return x.slice(0, 2)+"."+x.slice(2, 5)+"."+x.slice(5, 8)+"/"+x.slice(8, 12)+"-"+x.slice(12);
  return x.length===8 ? x.slice(0, 2)+"."+x.slice(2, 5)+"."+x.slice(5)+" (raiz do CNPJ)" : "•••"+x+"••• (mascarado)"; }

/** erros do vínculo completo. [] = pode gravar. */
function validarBeneficiario(b){
  var er = [], x = b || {}, d = digitos(x.doc);
  if(normNome(x.nome).replace(/ /g, "").length<3) er.push("Informe o nome do beneficiário, como sai no comprovante.");
  if(!temDono(x.dono)) er.push("Escolha o cadastro a que o beneficiário pertence.");
  if(d && d.length<3) er.push("CPF/CNPJ: informe o documento ou os dígitos que aparecem no comprovante.");
  if(d.length===11 && !docValido(d)) er.push("CPF inválido.");
  if(d.length===14 && !docValido(d)) er.push("CNPJ inválido.");
  if(d.length>14 || d.length===12 || d.length===13) er.push("CPF/CNPJ com tamanho errado.");
  if(x.de && !DATA.test(x.de)) er.push("Data inicial inválida.");
  if(x.ate && !DATA.test(x.ate)) er.push("Data final inválida.");
  if(x.de && x.ate && DATA.test(x.de) && DATA.test(x.ate) && x.ate<x.de) er.push("A data final é anterior à inicial.");
  if(x.chave && limpo(x.chave).length<5) er.push("Chave Pix incompleta.");
  if(x.principal && !x.direcionar) er.push("A conta principal precisa receber novos direcionamentos.");
  return er;
}

// ── MESMA PESSOA e MESMA CONTA (duplicidade e troca de conta)
var contaNum = function(b){ return digitos(b.agencia)+"/"+digitos(b.conta).replace(/^0+/, ""); };
var temConta = function(b){ return !!digitos(b.conta); };
function mesmaPessoa(a, b){
  var da = digitos(a.doc), db = digitos(b.doc);
  if(docInteiro(da) && docInteiro(db)) return da===db;
  if(da && db && da.length===db.length && !docInteiro(da)) { if(da!==db) return false; }
  var nomes = function(x){ return [x.nome].concat(x.outrosNomes || []); };
  return nomes(a).some(function(n){ return nomes(b).some(function(m){ return normNome(n)===normNome(m) || nomeConfere(n, m); }); });
}
function mesmaConta(a, b){
  var ka = chaveComparavel(a.chave), kb = chaveComparavel(b.chave);
  if(ka && kb && ka===kb) return true;
  var ba = bancoChave(a.banco), bb = bancoChave(b.banco);
  if(ba && bb && ba!==bb) return false;
  if(temConta(a) && temConta(b) && contaNum(a)!==contaNum(b)) return false;
  if(ka && kb && ka!==kb && !(temConta(a) && temConta(b))) return false;   // chaves diferentes e sem número de conta para dizer que é a mesma
  return true;
}
/** vínculo do MESMO dono que já representa este beneficiário nesta conta. null = não existe. */
function duplicadoDe(mapa, b, ignorarId){
  var ids = Object.keys(mapa || {}).sort();
  for(var i = 0; i<ids.length; i++){ var x = mapa[ids[i]]; if(!x || x.excluido || x.id===ignorarId || !mesmoDono(b.dono, x.dono)) continue;
    var kb = chaveComparavel(b.chave); if(kb && kb===chaveComparavel(x.chave)) return x;
    if(mesmaPessoa(b, x) && mesmaConta(b, x)) return x; }
  return null;
}
/** a edição muda a conta (banco, número, chave de outro banco) ou o titular (documento ou nome de outra pessoa)? Completar campo vazio não é troca. */
function mudaConta(antes, depois){
  var ba = bancoChave(antes.banco), bd = bancoChave(depois.banco); if(ba && bd && ba!==bd) return true;
  if(temConta(antes) && temConta(depois) && contaNum(antes)!==contaNum(depois)) return true;
  var da = digitos(antes.doc), dd = digitos(depois.doc); if(docInteiro(da) && docInteiro(dd) && da!==dd) return true;
  if(antes.nome && depois.nome && normNome(antes.nome)!==normNome(depois.nome) && !nomeConfere(antes.nome, depois.nome)) return true;
  return false;
}

// ── HISTÓRICO
var textoHist = function(campo, v){ if(campo==="dono") return limpo((v || {}).nome) || limpo((v || {}).ficha) || ""; if(Array.isArray(v)) return v.join("; "); if(v===true) return "sim"; if(v===false) return "não"; return v==null ? "" : String(v); };
var igualCampo = function(campo, a, b){ if(campo==="dono") return JSON.stringify(limparDono(a))===JSON.stringify(limparDono(b)); if(LOGICO.indexOf(campo)>=0) return (a===true)===(b===true); return textoHist(campo, a)===textoHist(campo, b); };
/** linhas de histórico da diferença entre dois estados do mesmo vínculo */
function diferencaHist(antes, depois, por, agora){
  var out = []; CAMPOS_HIST.forEach(function(c){ if(!igualCampo(c, (antes || {})[c], (depois || {})[c])) out.push({ts:agora, por:por || "", campo:c, de:textoHist(c, (antes || {})[c]), para:textoHist(c, (depois || {})[c])}); });
  return out;
}
var comHist = function(antes, depois, por, agora, extra){ var h = (antes.hist || []).concat(extra || [], diferencaHist(antes, depois, por, agora)); return Object.assign({}, depois, {hist:h}); };

/** uma principal por dono: `id` passa a ser a principal; as outras do mesmo dono deixam de ser (com histórico) */
function umaPrincipal(mapa, id, por, agora){
  var b = mapa[id]; if(!b || !b.principal) return mapa;
  Object.keys(mapa).forEach(function(k){ var x = mapa[k]; if(k===id || !x || !x.principal || !mesmoDono(b.dono, x.dono)) return; mapa[k] = comHist(x, Object.assign({}, x, {principal:false}), por, agora); });
  return mapa;
}

/**
 * gravarBeneficiario(mapa, {id?, patch, por, agora, corrigir?})
 * Cria (sem id, ou id que não existe) ou edita. Devolve {erro} ou {benef:mapaNovo, id, criado, editado, dupDe, trocaDe, msg}.
 *   dupDe   = já existia este beneficiário neste dono: o existente foi editado (id = o dele)
 *   trocaDe = a edição mudava a conta: nasceu um vínculo novo (id) e o antigo (trocaDe) ficou só para conferir
 */
// SUGESTÃO DA IA NUNCA VIRA CADASTRO AUTORIZADO (rodada DIR-20261220). Quem grava em nome da IA ou do robô (por = "IA", "Robô de comprovantes", "ia:<id>", ou a.ia === true) só SUGERE:
// o vínculo nasce não validado, fora dos novos direcionamentos e sem ser a principal, com origem "sugestão da IA". Vínculo não validado não é reconhecido na conferência (reconhecerBeneficiario).
// A IA não edita vínculo que já existe, não valida, não ativa e não troca conta. Quem valida é pessoa do Financeiro ou da direção, e a validação entra no histórico com o nome dela.
var ORIGEM_IA = "sugestão da IA";
function ehAutorIa(por, marca){ var p = String(por==null ? "" : por).trim().toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); return marca===true || p==="IA" || p.indexOf("IA:")===0 || /^ROBO(\s|$)/.test(p) || /^INTELIGENCIA ARTIFICIAL/.test(p); }
function gravarBeneficiario(mapaAtual, a){
  var mapa = Object.assign({}, mapaAtual || {}), agora = a.agora || Date.now(), por = limpo(a.por) || "—", patch = limparPatch(a.patch), saida = {}, daIa = ehAutorIa(a.por, a.ia);
  var atual = a.id ? mapa[a.id] || (a.base && a.base.id===a.id ? a.base : null) : null;   // base = vínculo de origem antiga (LEGADO) que o cadastro assume na primeira edição, com o mesmo id
  if(daIa){
    if(atual) return {erro:"A IA só sugere beneficiário novo: quem altera ou valida o cadastro é o Financeiro.", recusadoIa:true};
    patch = Object.assign({}, patch, {validado:false, direcionar:false, principal:false, origem:ORIGEM_IA});
    var sug = Object.assign({id:a.id || novoId(agora), nome:"", outrosNomes:[], doc:"", banco:"", agencia:"", conta:"", chaveTipo:"", chave:"", dono:limparDono(null), de:"", ate:"", conferir:true, obs:""}, patch), erS = validarBeneficiario(sug); if(erS.length) return {erro:erS[0], erros:erS};
    if(duplicadoDe(mapa, sug)) return Object.assign({benef:mapaAtual || {}, id:duplicadoDe(mapa, sug).id, msg:"Este beneficiário já está no cadastro: a IA não altera o que existe.", igual:true, dupDe:duplicadoDe(mapa, sug).id});
    sug.criadoEm = agora; sug.criadoPor = por; sug.hist = [{ts:agora, por:por, campo:"criado", de:"", para:sug.nome+" ("+ORIGEM_IA+", a validar)"}];
    mapa[sug.id] = sug; return {benef:mapa, id:sug.id, msg:"Sugestão da IA guardada: falta a validação do Financeiro.", criado:true, sugestaoIa:true};
  }
  var fechar = function(id, msg){ umaPrincipal(mapa, id, por, agora); return Object.assign({benef:mapa, id:id, msg:msg}, saida); };
  var criar = function(dados, id, extraHist){
    var b = Object.assign({id:id, nome:"", outrosNomes:[], doc:"", banco:"", agencia:"", conta:"", chaveTipo:"", chave:"", dono:limparDono(null), de:"", ate:"", direcionar:false, conferir:true, principal:false, validado:true, obs:"", origem:"cadastro"}, dados, {id:id, criadoEm:agora, criadoPor:por});
    b.hist = [{ts:agora, por:por, campo:"criado", de:"", para:b.nome}].concat(extraHist || []); return b; };
  if(!atual){
    var novo = criar(patch, a.id || novoId(agora)), er = validarBeneficiario(novo); if(er.length) return {erro:er[0], erros:er};
    var dup = duplicadoDe(mapa, novo);
    if(!dup){ mapa[novo.id] = novo; saida.criado = true; return fechar(novo.id, "Beneficiário cadastrado."); }
    atual = dup; saida.dupDe = dup.id;   // já existe: só COMPLETA o vínculo. Texto entra onde estava vazio; sim/não só liga (nunca desliga direcionamento, conferência nem principal de quem já estava cadastrado)
    var so = {}; Object.keys(patch).forEach(function(k){ var v = patch[k]; if(k==="dono" || k==="origem") return; if(typeof v==="boolean"){ if(v && !dup[k]) so[k] = true; return; } if(Array.isArray(v) ? v.length : v && (k==="nome" || !dup[k])) so[k] = v; });
    if(so.outrosNomes) so.outrosNomes = lista((dup.outrosNomes || []).concat(so.outrosNomes));
    if(so.nome && normNome(so.nome)!==normNome(dup.nome)){ so.outrosNomes = lista((so.outrosNomes || dup.outrosNomes || []).concat(so.nome)); delete so.nome; }   // outra grafia do mesmo nome fica em "outros nomes"
    patch = so;
  }
  var depois = Object.assign({}, atual, patch);
  if("direcionar" in patch && !patch.direcionar && !("principal" in patch)) depois.principal = false;   // desativada para novos pagamentos deixa de ser a principal
  if(patch.principal && !("direcionar" in patch)) depois.direcionar = true;
  var er2 = validarBeneficiario(depois); if(er2.length) return {erro:er2[0], erros:er2};
  if(!saida.dupDe && !a.corrigir && mudaConta(atual, depois)){
    // TROCA DE CONTA: o vínculo antigo não é reescrito. Fica só para conferir os comprovantes antigos; o novo nasce com a conta nova.
    var idNovo = novoId(agora), outro = duplicadoDe(mapa, depois, atual.id);
    if(outro) return {erro:"Esta conta já está cadastrada neste fornecedor ("+outro.nome+"). Reative a conta que já existe."};
    var resumo = function(x){ return [x.nome, x.banco, x.conta ? "conta "+x.conta : "", x.chave].filter(Boolean).join(" · "); };
    mapa[idNovo] = criar(Object.assign({}, depois, {origem:"troca de conta", outrosNomes:normNome(depois.nome)===normNome(atual.nome) ? depois.outrosNomes || [] : []}), idNovo, [{ts:agora, por:por, campo:"troca", de:resumo(atual), para:resumo(depois)}]);
    mapa[atual.id] = comHist(atual, Object.assign({}, atual, {direcionar:false, principal:false}), por, agora, [{ts:agora, por:por, campo:"troca", de:resumo(atual), para:resumo(depois)}]);
    saida.trocaDe = atual.id; saida.criado = true; return fechar(idNovo, "Conta nova cadastrada. A anterior ficou no histórico e continua reconhecendo os comprovantes antigos.");
  }
  var repetido = duplicadoDe(mapa, depois, atual.id); if(repetido) return {erro:"Já existe este beneficiário neste cadastro ("+repetido.nome+")."};
  var gravado = comHist(atual, depois, por, agora); if(gravado.hist.length===(atual.hist || []).length) return Object.assign({benef:mapaAtual || {}, id:atual.id, msg:"Nada mudou.", igual:true}, saida);
  mapa[atual.id] = gravado; saida.editado = true; return fechar(atual.id, saida.dupDe ? "Este beneficiário já estava cadastrado: o cadastro foi atualizado." : "Beneficiário atualizado.");
}

// ── AÇÕES DA TABELA (cada uma é uma edição com histórico)
/** acaoBeneficiario(mapa, {id, acao, por, agora}) · acao: principal | ativar | desativar | reativar | encerrar */
function acaoBeneficiario(mapa, a){
  if(ehAutorIa(a && a.por, a && a.ia)) return {erro:"A IA só sugere beneficiário novo: quem altera ou valida o cadastro é o Financeiro.", recusadoIa:true};
  var b = (mapa || {})[a.id] || (a.base && a.base.id===a.id ? a.base : null), hoje = hojeIso(a.agora); if(!b) return {erro:"Beneficiário não encontrado."};
  var vencido = !!b.ate && b.ate<hoje, p = null;
  if(a.acao==="principal") p = Object.assign({principal:true, direcionar:true, conferir:true}, vencido ? {ate:""} : {});
  else if(a.acao==="ativar") p = Object.assign({direcionar:true}, vencido ? {ate:""} : {});
  else if(a.acao==="desativar") p = {direcionar:false};   // `conferir` não muda: os comprovantes antigos continuam reconhecidos
  else if(a.acao==="reativar") p = Object.assign({direcionar:true, conferir:true}, vencido ? {ate:""} : {});
  else if(a.acao==="encerrar") p = {ate:a.ate || hoje, direcionar:false};
  if(!p) return {erro:"Ação desconhecida."};
  return gravarBeneficiario(mapa, {id:a.id, patch:p, por:a.por, agora:a.agora, corrigir:true, base:a.base});
}
/** o vínculo já recebeu direcionamento e foi tirado de uso (desativado, encerrado ou trocado)? É o caso do "Reativar conta anterior". */
var jaFoiAtiva = function(b, hoje){ return !!b && ((!!b.ate && b.ate<(hoje || hojeIso())) || (b.hist || []).some(function(h){ return (h.campo==="direcionar" && h.de==="sim") || h.campo==="troca"; })); };

// ── FORMULÁRIO (tudo texto; "1" = sim)
var formDoBeneficiario = function(b){ var x = b || {}; return {id:x.sugestao ? "" : x.id || "", nome:x.nome || "", doc:mostrarDocCampo(x.doc), outrosNomes:(x.outrosNomes || []).join("; "), banco:x.banco || "", agencia:x.agencia || "", conta:x.conta || "", chaveTipo:x.chaveTipo || "", chave:x.chave || "",
  de:x.de || "", ate:x.ate || "", direcionar:x.direcionar ? "1" : "", conferir:x.conferir===false ? "" : "1", principal:x.principal ? "1" : "", obs:x.obs || "", corrigir:""}; };
var mostrarDocCampo = function(d){ var x = digitos(d); return docInteiro(x) ? mostrarDoc(x) : x; };
var patchDoForm = function(v, dono){ var o = {nome:v.nome, doc:v.doc, outrosNomes:v.outrosNomes, banco:v.banco, agencia:v.agencia, conta:v.conta, chaveTipo:v.chaveTipo, chave:v.chave, de:v.de, ate:v.ate, direcionar:v.direcionar==="1", conferir:v.conferir==="1", principal:v.principal==="1", obs:v.obs};
  if(dono) o.dono = dono; return o; };

/** situação escrita do vínculo na data de hoje */
function situacaoBeneficiario(b, hoje){
  var h = hoje || hojeIso(); if(!b) return "";
  if(b.sugestao) return b.anterior ? "Conta anterior (sugerida)" : "Sugerida";
  if(b.validado===false) return "A validar";
  if(b.ate && b.ate<h) return "Encerrada";
  if(b.de && b.de>h) return "Começa em "+b.de.slice(8)+"/"+b.de.slice(5, 7)+"/"+b.de.slice(0, 4);
  if(b.principal && b.direcionar) return "Principal";
  if(b.direcionar) return "Disponível";
  return b.conferir!==false ? "Só histórico" : "Desligada";
}

// ── O QUE A FICHA JÁ SABE (cp.chaves, cp.destinos, pf.fornecedores, favorecido e chaveAnterior): vira SUGESTÃO, sem copiar chave para outra base.
/** dono no formato do vínculo, a partir da ficha de Pessoas e empresas */
function donoDaFicha(f){
  var id = function(pre){ var x = (f.fontes || []).filter(function(y){ return y.rid.indexOf(pre+":")===0; })[0]; return x ? String(x.id) : ""; };
  var nomes = lista([f.nome, f.nomeCompleto].concat(f.outrosNomes || [], (f.fontes || []).filter(function(y){ return /^(cp\.destinos|pf\.fornecedores|cp\.chaves):/.test(y.rid); }).map(function(y){ return y.nome; })));
  return {ficha:f.id, fornId:id("pf.fornecedores"), destinoId:id("cp.destinos"), nome:f.nome || f.nomeCompleto, apelidos:nomes.filter(function(n){ return normNome(n)!==normNome(f.nome || f.nomeCompleto); })};
}
/**
 * sugestoesDaFicha(l, ix) · l = ficha projetada (domain/cadastro-ficha.js) · ix = índice do estado
 * Uma sugestão por chave ou conta com titular conhecido, e uma por chave anterior guardada na ficha de Chaves Pix. Não grava nada.
 */
function sugestoesDaFicha(l, ix){
  var f = l.f, out = [], vistos = {};
  var poe = function(s){ var k = chaveComparavel(s.chave) || normNome(s.nome)+"|"+(bancoChave(s.banco) || ""); if(!s.nome || vistos[k]) return; vistos[k] = 1; out.push(Object.assign({sugestao:true, id:"sug|"+k}, s)); };
  (l.contas || []).forEach(function(c){ if(!c.k) return; var titular = c.titular && c.titular!=="Não informado" ? c.titular : f.nomeCompleto;
    poe({nome:titular, banco:c.banco==="Não informado" ? "" : c.banco, chaveTipo:c.k.tipo || "", chave:c.chave, origemTexto:(c.k.origens || [c.k.origem]).filter(Boolean).join(", "), inativa:/^(Inativ|Encerrad)/.test(c.situacao || "")}); });
  (f.fontes || []).forEach(function(x){ if(x.rid.indexOf("cp.chaves:")!==0) return; var ant = ((ix && ix.chaves) || {})[x.id] && ix.chaves[x.id].chaveAnterior; if(!ant || !ant.chave) return;
    poe({nome:ant.favorecido || f.nomeCompleto, banco:ant.banco || "", chaveTipo:ant.chaveTipo || "", chave:ant.chave, origemTexto:"Chave anterior (Chaves Pix)", anterior:true}); });
  return out;
}
/** linhas da tabela da ficha: os vínculos do dono (principal primeiro) e, depois, as sugestões que ainda não viraram vínculo */
function linhasDaFicha(cp, dono, sugestoes, hoje){
  // vínculo de origem antiga (sem ficha, fornecedor nem destino gravados): é desta ficha quando o nome do dono é igual ao nome da ficha ou a um nome que o Admin escreve no destino dela
  var todos = listaBeneficiarios(cp), nomes = [dono.nome].concat(dono.apelidos || []).map(normNome).filter(Boolean), antigos = todos.filter(function(b){ return !temDono(b.dono) && nomes.indexOf(normNome((b.dono || {}).nome))>=0; });
  var meus = doDono(todos, dono).concat(antigos), ordem = function(b){ var s = situacaoBeneficiario(b, hoje); return s==="Principal" ? 0 : s==="Disponível" ? 1 : s==="A validar" ? 2 : s==="Só histórico" ? 3 : 4; };
  var reg = meus.slice().sort(function(a, b){ return (ordem(a)-ordem(b)) || String(a.nome).localeCompare(String(b.nome), "pt-BR"); });
  var livres = (sugestoes || []).filter(function(s){ var comDono = Object.assign({dono:dono}, s); return !meus.some(function(b){ return (chaveComparavel(s.chave) && chaveComparavel(s.chave)===chaveComparavel(b.chave)) || (mesmaPessoa(comDono, b) && mesmaConta(comDono, b)); }); });
  return reg.concat(livres);
}

// ── BENEFICIÁRIOS PENDENTES: quem recebeu Pix (leitura do comprovante) e ainda não tem vínculo reconhecido
/**
 * beneficiariosPendentes(lancs, leituras, cp)
 * lancs = s.lancFin · leituras = {arquivo:{leitura}} (GET /comprovantes/leitura?todas=1) · cp = s.cp
 * A decisão é a MESMA da conferência do Direcionar (comprovante-conferir.conferir): entra o pagamento que ela marca como "beneficiário não cadastrado" e o que ela reconhece sem segurança
 * no destino certo (fora da vigência, banco diferente do cadastro, só o nome, mais de um dono). Comprovante de outro destino (conta divergente) é problema do pagamento, não do cadastro: fica de fora.
 * Agrupa por beneficiário (documento visível, ou nome).
 * → [{id, nome, nomes, doc, banco, bancos, qtd, total, de, ate, destinos:[{texto, qtd}], destino, donoSugerido, exemplos:[{data, valor, destino, acerto, url, ok}], fraco, motivo}]
 */
function beneficiariosPendentes(lancs, leituras, cp){
  var opc = opcoesConferir(cp), grupos = {}, vistos = {};
  (lancs || []).forEach(function(l){ (l && l.linhas || []).forEach(function(q){ (q && q.partes || []).forEach(function(p){
    var url = p && p.comprovante && p.comprovante.url; if(!url) return; var arq = String(url).split("/").pop(), g = (leituras || {})[arq], raw = g && (g.leitura || g); if(!raw || vistos[arq+"|"+l.id+"|"+(q.pid || "")+"|"+p.valor]) return; vistos[arq+"|"+l.id+"|"+(q.pid || "")+"|"+p.valor] = 1;
    var dataAdm = String(q.data || "").slice(0, 10), r = conferir({id:"p", valorCent:cent(p.valor), forma:q.forma, descricao:p.descricao, destinoId:p.destinoId || "", data:dataAdm}, raw, null, null, opc), L = r.leitura;
    if(r.invalido || !L || !L.legivel || !L.nomeDest) return;
    var fraco = false, motivoFraco = "", sugDono = r.pendente ? r.pendente.donoSugerido : null;
    if(!r.pendente){   // reconhecido: só continua pendente quando o destino do Admin é o dono e a conferência não aceitou sozinha
      if(!r.benef || r.canal || !limpo(p.descricao)) return;
      var b = opc.benef.filter(function(y){ return y.id===r.benef.id; })[0], dz = destinoDaDescricao(opc.destinos, p.descricao);
      if(!b || !destinoEhDoDono(b, {descricao:p.descricao, fornId:dz && dz.fornId!=null ? dz.fornId : "", destinoId:dz ? dz.id : ""})) return;
      fraco = true; motivoFraco = ((r.achados || []).filter(function(y){ return y.k==="conta"; })[0] || {}).t || "Revisão necessária"; }
    var data = L.data || dataAdm;
    // um grupo por NOME (o mesmo beneficiário sai com o documento inteiro num comprovante e mascarado no outro). Só dois documentos INTEIROS diferentes separam homônimos.
    // Juntar não decide nada: depois do vínculo, cada comprovante passa de novo pela conferência, e o que tiver documento que contradiz o cadastro continua na lista.
    var d = L.docDest, inteiro = d.length===11 || d.length===14, base = "n|"+(palavras(L.nomeDest).join(" ") || normNome(L.nomeDest)), chave = base;
    if(inteiro && grupos[base] && grupos[base].docInteiro && grupos[base].docInteiro!==d) chave = base+"|"+d;
    var x = grupos[chave] = grupos[chave] || {id:chave, nome:L.nomeDest, nomes:[], docInteiro:"", docs:{}, bancos:[], qtd:0, total:0, de:"", ate:"", dest:{}, sugPor:{}, exemplos:[], fraco:false, motivo:""};
    if(inteiro && !x.docInteiro) x.docInteiro = d; if(d) x.docs[d] = (x.docs[d] || 0)+1;
    if(x.nomes.indexOf(L.nomeDest)<0) x.nomes.push(L.nomeDest); if(L.nomeDest.length>x.nome.length) x.nome = L.nomeDest;
    var bco = limpo(L.bancoDestBruto); if(bco && !x.bancos.some(function(y){ return bancoChave(y)===bancoChave(bco) && bancoChave(bco); })) x.bancos.push(bco);
    var valor = Math.round((Number(p.valor) || 0)*100)/100, destino = limpo(p.descricao);
    x.qtd++; x.total = Math.round((x.total+valor)*100)/100; if(data){ if(!x.de || data<x.de) x.de = data; if(!x.ate || data>x.ate) x.ate = data; }
    x.dest[destino || "—"] = (x.dest[destino || "—"] || 0)+1;
    if(fraco){ x.fraco = true; x.motivo = motivoFraco; }
    if(sugDono && ((sugDono.fornId!=null && sugDono.fornId!=="") || sugDono.destinoId) && !x.sugPor[destino || "—"]) x.sugPor[destino || "—"] = sugDono;   // a pista vale só para o destino de onde veio
    x.exemplos.push({data:data, valor:valor, destino:destino, acerto:l.id, url:url, ok:!!p.ok});
  }); }); });
  return Object.keys(grupos).map(function(k){ var x = grupos[k], ds = Object.keys(x.dest).map(function(t){ return {texto:t, qtd:x.dest[t]}; }).sort(function(a, b){ return b.qtd-a.qtd; });
    x.exemplos.sort(function(a, b){ return a.data<b.data ? 1 : a.data>b.data ? -1 : 0; });
    var destino = (ds.filter(function(y){ return y.texto!=="—"; })[0] || {}).texto || "", doc = x.docInteiro || Object.keys(x.docs).sort(function(a, b){ return (x.docs[b]-x.docs[a]) || (b.length-a.length); })[0] || "";   // documento inteiro quando algum comprovante mostra; senão o trecho mascarado mais visto
    return {id:x.id, nome:x.nome, nomes:x.nomes, doc:doc, docs:Object.keys(x.docs), banco:x.bancos[0] || "", bancos:x.bancos, qtd:x.qtd, total:x.total, de:x.de, ate:x.ate, destinos:ds, destino:destino, donoSugerido:x.sugPor[destino] || null, exemplos:x.exemplos, fraco:x.fraco, motivo:x.motivo};
  }).sort(function(a, b){ return (b.total-a.total) || a.nome.localeCompare(b.nome, "pt-BR"); });
}
/** cadastro sugerido para um destino escrito no Admin: o dono cujo nome (ou apelido) aparece inteiro no texto. Nome de UMA palavra só vale quando é um trecho inteiro do texto ("Sorelly · Aurora"), nunca solto no meio de uma frase.
 * Mais de um = o de nome mais longo; nenhum = null. Nunca cria cadastro. */
function donoSugerido(donos, texto, pista){
  // pista = {fornId, destinoId} que a conferência tirou do cadastro de destinos: vale antes do nome, quando aponta um cadastro só
  if(pista && ((pista.fornId!=null && pista.fornId!=="") || pista.destinoId)){ var porId = (donos || []).filter(function(d){ return (pista.destinoId && d.destinoId===pista.destinoId) || (pista.fornId!=null && pista.fornId!=="" && d.fornId!=null && d.fornId!=="" && String(d.fornId)===String(pista.fornId)); }); if(porId.length===1) return porId[0]; }
  var t = " "+normNome(texto)+" ", trechos = String(texto==null ? "" : texto).split("·").map(normNome).filter(Boolean); if(!t.trim()) return null;
  var achados = (donos || []).map(function(d){ var melhor = 0; [d.nome].concat(d.apelidos || []).forEach(function(n){ var k = normNome(n); if(k.length>=4 && (k.indexOf(" ")<0 ? trechos.indexOf(k)>=0 : t.indexOf(" "+k+" ")>=0) && k.length>melhor) melhor = k.length; }); return {d:d, n:melhor}; }).filter(function(x){ return x.n>0; }).sort(function(a, b){ return b.n-a.n; });
  return achados.length && (achados.length===1 || achados[0].n>achados[1].n) ? achados[0].d : null;
}

export { TIPOS_CHAVE, ROTULO_CAMPO, CAMPOS_HIST, novoId as novoIdBeneficiario, hojeIso as hojeBeneficiario, limparDono, limparPatch, mesmoDono, docInteiro, docParcial, mostrarDoc, validarBeneficiario, mesmaPessoa, mesmaConta, duplicadoDe, mudaConta,
  diferencaHist, gravarBeneficiario, ehAutorIa, ORIGEM_IA, acaoBeneficiario, jaFoiAtiva, formDoBeneficiario, patchDoForm, situacaoBeneficiario, donoDaFicha, sugestoesDaFicha, linhasDaFicha, beneficiariosPendentes, donoSugerido };
