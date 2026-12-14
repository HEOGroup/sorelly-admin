// Sorelly Admin · montagem — domain/conta-oficial.js
// IDENTIDADE OFICIAL DA CONTA DE DESTINO (06/12/2026). Função PURA: não lê banco, não grava, não depende de tela.
// Problema: a conta de cada pagamento é TEXTO livre (parte.descricao, divisão.conta, pago.obs). A auditoria achou 113 grafias para poucas contas reais.
// Regra: cada conta tem UM id e UM nome oficial. Diferença de texto nunca cria conta nova. Conta bancária diferente fica separada.
//
// O que é "a mesma conta" aqui:
//   · Empresa ........ CNPJ + banco. Pix, link, crédito e débito do mesmo CNPJ no mesmo banco são a MESMA conta (a forma fica à parte; regra do Marcus de 05/12/2026 em nome-conta.js).
//                      O numerário da DevMaster (PSS, L59, SCC...) continua disponível no campo `numerario` da resposta, quando a forma é informada.
//   · Sócio e família  titular + banco (Caixa Marcus ≠ Nubank Marcus; Caixa Anamaria ≠ Santander Anamaria).
//   · Fornecedor, prestador, representante: quem recebe. O favorecido escrito depois de "←" é detalhe (campo `favorecido`), não é conta nova.
//   · Maquininha de terceiro (Getnet e Cielo da Pontual): conta própria. Pix para a Pontual ≠ maquininha da Pontual. Crédito e débito mudam só a forma.
//
// Nada é inventado: texto que não diz a conta devolve null, e motivoNaoIdentificada(texto) diz o porquê.
// Regras reaproveitadas (importadas, não copiadas): contaUnica e os rótulos de lib/nome-conta.js; CONTAS e contasDoAdmin de domain/comprovante-conferir.js
// (que usa numerarioDaConta de domain/conciliar-devmaster.js); representantes e prestadores aprovados de domain/numerarios-vinculos.js.
// Teste: node --import ./scripts/lib/alias-src.mjs scripts/testar-conta-oficial.mjs
import { contaUnica, bancoDeConta, rotuloCnpj, rotuloDestino, rotuloPrestadorFamilia, junta } from "@/apps/montagem/lib/nome-conta";
import { CONTAS, contasDoAdmin } from "@/apps/montagem/domain/comprovante-conferir";
import { APROVADOS_DESTINO } from "@/apps/montagem/domain/numerarios-vinculos";

// texto sem acento, minúsculo, traços viram espaço. Mantém "·", "←", "+", "&" e parênteses.
function limpar(t){
  return String(t==null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[—–-]/g, " ").replace(/\s+/g, " ").trim();
}
function slug(t){ return limpar(t).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").toUpperCase(); }
function formaPadrao(f){
  var k = String(f==null ? "" : f).toLowerCase();
  if(k==="pix_representante") return "pix";
  if(k==="link_pagamento") return "link";
  return k;
}
function num(cod, forma){ return {cod:cod, forma:forma}; }

// ── 1. CONTAS DA EMPRESA: saem da tabela CONTAS (numerário DevMaster), juntas por CNPJ + banco. O "34" do CNPJ 34 são os 2 primeiros dígitos da raiz.
function contasDaEmpresa(){
  var grupo = {}, ordem = [];
  CONTAS.forEach(function(c){
    var cnpj = String(c.raiz).slice(0, 2), k = cnpj+"|"+c.banco;
    if(!grupo[k]){ grupo[k] = {cnpj:cnpj, banco:bancoDeConta(c.banco) || c.banco, numerarios:[]}; ordem.push(k); }
    grupo[k].numerarios.push(num(c.n, c.tipo));
  });
  return ordem.map(function(k){
    var g = grupo[k], u = contaUnica(g.banco+" "+g.cnpj);
    return {id:u ? u.id : slug(g.banco)+"_"+g.cnpj, nome:u ? u.nome : junta([rotuloCnpj(g.cnpj), g.banco]), tipo:"empresa", cnpj:g.cnpj, banco:g.banco, numerarios:g.numerarios};
  });
}

// ── 2. CONTAS COM IDENTIDADE ÚNICA já decidida em nome-conta.js (contaUnica). O id e o nome vêm de lá; aqui entram o tipo e o numerário.
// Itaú Marco PJ: conta do Marco que a empresa usa (no cadastro é destino do tipo CNPJ, cnpjId ITM). Itaú Marco PF e Nubank Marcus PF: contas pessoais.
function contaDaUnica(semente, reserva, tipo, numerarios){
  var u = contaUnica(semente) || reserva;
  return {id:u.id, nome:u.nome, tipo:tipo, numerarios:numerarios};
}

// ── 3. SÓCIO E FAMÍLIA: titular + banco. Nome no mesmo formato das contas únicas de pessoa ("Nubank Marcus PF").
function contaSocio(id, titular, banco, reTitular, numerarios){
  return {id:id, nome:banco+" "+titular+" PF", tipo:"sócio", titular:titular, banco:banco, reTitular:reTitular, numerarios:numerarios || []};
}

// ── 4. DESTINOS POR NOME (fornecedor, prestador, representante). `re` confere o texto já limpo, sem "pix " e sem "sorelly · " na frente.
function fornecedor(id, nome, re, numerarios){ return {id:"FORN_"+id, nome:rotuloDestino({nome:nome, tipo:"FORNECEDOR"}), tipo:"fornecedor", re:re, numerarios:numerarios || []}; }
function prestador(id, nome, re, numerarios){ return {id:"PREST_"+id, nome:rotuloDestino({nome:nome, tipo:"PRESTADOR"}), tipo:"prestador", re:re, numerarios:numerarios || []}; }
function prestadorFamilia(id, socio, nome, re){ return {id:"FAM_"+id, nome:rotuloPrestadorFamilia(socio, nome, ""), tipo:"prestador", socio:socio, re:re, numerarios:[]}; }
function exato(nome){ return new RegExp("^"+limpar(nome).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")+"$"); }
// representantes e prestadores com numerário aprovado pela direção em 05/12/2026 (fonte: numerarios-vinculos.js)
function aprovados(){
  return APROVADOS_DESTINO.map(function(a){
    if(a.rep) return {id:"REP_"+slug(a.nome), nome:rotuloDestino({nome:a.nome, tipo:"REPRESENTANTE"}), tipo:"representante", re:exato(a.nome), numerarios:[num(a.cod, "pix")]};
    return prestador(slug(a.nome), a.nome, exato(a.nome), [num(a.cod, "pix")]);
  });
}

var CONTAS_OFICIAIS = [].concat(
  contasDaEmpresa(),
  [
    // H&O Apps tem uma conta só (Sicredi H&O App). Na DevMaster a forma é "PIX SICREDI H&O"; a escrita antiga é "PIX H&O".
    {id:"SICREDI_HO", nome:junta([rotuloCnpj("H&O"), "Sicredi"]), tipo:"empresa", cnpj:"H&O", banco:"Sicredi", numerarios:[]},
    contaDaUnica("itau marco pj", {id:"ITM", nome:"Itaú Marco PJ"}, "empresa", [num("DBI", "pix")]),
    contaDaUnica("itau marco pf", {id:"ITMPF", nome:"Itaú Marco PF"}, "sócio", [num("PM", "pix")]),
    contaDaUnica("nubank marcus pf", {id:"NUBMPF", nome:"Nubank Marcus PF"}, "sócio", []),
    contaSocio("PF_MARCUS_CAIXA", "Marcus", "Caixa", /\bmarcus\b/),
    contaSocio("PF_ANAMARIA_CAIXA", "Anamaria", "Caixa", /\banamaria\b/, [num("PAC", "pix")]),
    contaSocio("PF_ANAMARIA_SANTANDER", "Anamaria", "Santander", /\banamaria\b/, [num("PXA", "pix")]),
    contaSocio("PF_ANA_BEATRIZ_SICREDI", "Ana Beatriz", "Sicredi", /\bana beatriz\b/),
    // Maquininhas P = Pontual (docs/negocio/FORMAS-DE-PAGAMENTO-PDV-DEVMASTER.md). Não são conta da Sorelly.
    {id:"GETNET_PONTUAL", nome:junta(["Getnet", "Pontual"]), tipo:"maquininha", numerarios:[num("CCP", "credito"), num("CDP", "debito")]},
    {id:"CIELO_PONTUAL", nome:junta(["Cielo", "Pontual"]), tipo:"maquininha", numerarios:[]},
    {id:"DINHEIRO", nome:"Dinheiro", tipo:"dinheiro", numerarios:[num("DIN", "dinheiro")]},
    // Fornecedores. Pontual: "PIX - BANHO" é o numerário PXB; Nisis Joias Ltda recebe pela Pontual (comprovante-conferir.js, BENEF_FORNECEDOR).
    fornecedor("PONTUAL", "Pontual", /^pontual( · nisis joias( ltda)?)?$|^nisis joias( ltda)?$|^banho$/, [num("PXB", "pix")]),
    fornecedor("POINT", "Point", /^point$/, [num("PA", "pix")]),
    fornecedor("MEGA_SUL", "Mega Sul", /^mega ?sul$/),
    fornecedor("OFFICE_GRAF", "Office Graf", /^(mercado pago · )?office graf( ltda)?( \(.*\))?$/),
    fornecedor("ELLOS_GALVANICA", "Ellos Galvânica", /^ellos galvanica$/),
    fornecedor("ELLO_PRINT", "Ello Print", /^ello print$/),
    fornecedor("CHARME", "Charme", /^charme$/),
    fornecedor("LINDA", "Linda", /^linda$/),
    fornecedor("XANGAI", "Xangai", /^xangai$/),
    fornecedor("TUCANO", "Tucano", /^tucano$/),
    fornecedor("DEVMASTER", "Devmaster", /^dev ?master$/),
    // Prestadores da empresa. Dávila e Leci: produção de peças (numerário PPP, regra R5 de docs/regras/NUMERARIOS-ADMIN-X-DEVMASTER.md).
    prestador("DAVILA", "Dávila", /^davila( aline)?( \(producao externa\))?$/, [num("PPP", "pix")]),
    prestador("LECI", "Leci Nunes da Rosa", /^leci( nunes da rosa)?$/, [num("PPP", "pix")]),
    prestador("LUCAS_ROCHA", "Lucas Rocha de Oliveira", /^(lucas · )?lucas (ol(iv|vi)eira( da rocha)?|rocha( de oliveira)?)$/),
    prestador("MADALOSSO", "Madalosso", /^madalosso$/),
    prestador("HELCIO", "Helcio", /^helcio$/),
    prestador("ANA_DECORACOES", "Ana Decorações", /^ana decoracoes$/),
    // Prestadores da família (o sócio paga). "G8 Gang Performace" é a escrita do cadastro para a 68 Gang.
    prestadorFamilia("REBEL_MODE", "Marcus", "Rebel Mode", /^(marcus · )?(conta )?rebel mode$/),
    prestadorFamilia("68_GANG", "Marcus", "68 Gang", /^(marcus · )?(conta )?(g8|68) gang( performan?ce)?( ltda)?$/),
    prestadorFamilia("GREICY_ANAMARIA", "Anamaria", "Greicy", /^anamaria · (conta )?greicy( anamaria)?$|^(conta )?greicy anamaria$/)
  ],
  aprovados());

var POR_ID = {}, POR_NUMERARIO = {};
CONTAS_OFICIAIS.forEach(function(c){
  POR_ID[c.id] = c;
  c.numerarios.forEach(function(n){ if(c.tipo==="empresa" && !POR_NUMERARIO[n.cod]) POR_NUMERARIO[n.cod] = c; });
});

// ── TEXTOS QUE NÃO DIZEM A CONTA (devolvem null, com motivo). Conferidos antes de qualquer nome.
var SEM_CONTA = [
  [/nao informada/, "conta não informada no lançamento"],
  [/acerto na loja|acerto loja/, "acerto na loja: não é conta"],
  [/\s\+\s/, "duas contas no mesmo texto: separar o pagamento por conta"]];
// numerário genérico da DevMaster: serve várias contas reais, então o texto sozinho não identifica a conta
var GENERICOS = [
  [/^pix representantes?$/, "numerário genérico (RP, Pix Representantes): não diz qual representante"],
  [/^pix prestadores de servicos?$/, "numerário genérico (PS, Pix Prestadores de Serviços): não diz qual prestador"],
  [/^pix marcus hess pf$/, "numerário genérico (PXM, Pix Marcus Hess PF): serve mais de uma conta do Marcus e os prestadores da família; não diz qual"],
  [/^pix lucas pf$/, "numerário Pix Lucas PF: não diz o banco, e há mais de um Lucas no cadastro"],
  [/^lucas$/, "só o primeiro nome: há mais de um Lucas no cadastro (Lucas Rocha de Oliveira, Lucas Castilho, Pix Lucas PF)"],
  [/^(pix|link|link de pagamento|credito|debito|maquininha|cartao)$/, "só a forma de pagamento, sem conta"]];

function achado(conta){ return {conta:conta, motivo:""}; }
function falta(motivo){ return {conta:null, motivo:motivo}; }
function primeiro(lista, texto){ for(var i = 0; i<lista.length; i++){ if(lista[i][0].test(texto)) return lista[i][1]; } return ""; }

// empresa pelo texto: numerário oficial ou banco + número do CNPJ (regra de contasDoAdmin). Devolve achado, falta ou null (o texto não é de empresa).
function empresaDoTexto(bruto, base, forma){
  var achou = false;
  var contasDe = function(formas){
    var ids = [];
    formas.forEach(function(f){
      var ns = contasDoAdmin(f, bruto);
      if(ns) achou = true;
      (ns || []).forEach(function(n){ var c = POR_NUMERARIO[n]; if(c && ids.indexOf(c.id)<0) ids.push(c.id); });
    });
    return ids;
  };
  // com a forma informada, ela decide primeiro; sem ela (ou sem resposta única), valem todas as formas
  var ids = forma ? contasDe([forma]) : [];
  if(ids.length!==1) ids = contasDe(["pix", "credito", "debito"]);
  if(ids.length===1) return achado(POR_ID[ids[0]]);
  if(ids.length>1) return falta("empresa sem banco no texto: o CNPJ tem mais de uma conta");
  if(/(^|[^a-z0-9])h&o([^a-z0-9]|$)/.test(base)){
    var b = bancoDeConta(bruto);
    if(!b || b===POR_ID.SICREDI_HO.banco) return achado(POR_ID.SICREDI_HO);
    return falta("conta de empresa fora da tabela oficial: CNPJ H&O · "+b);
  }
  if(achou) return falta("conta de empresa fora da tabela oficial (CNPJ e banco sem conta cadastrada para essa forma)");
  return null;
}

function resolver(texto, forma){
  var bruto = String(texto==null ? "" : texto).trim(), f = formaPadrao(forma);
  var corte = bruto.split("←"), bruto0 = corte[0].trim(), base = limpar(bruto0);
  if(!base) return f==="dinheiro" ? achado(POR_ID.DINHEIRO) : falta("texto vazio");
  var m = primeiro(SEM_CONTA, base);
  if(m) return falta(m);
  if(f==="acerto_loja") return falta("acerto na loja: não é conta");
  if(base==="dinheiro") return achado(POR_ID.DINHEIRO);
  // maquininha de terceiro, antes do nome do fornecedor: "Pontual · Maquininha · Getnet" não é o Pix da Pontual
  if(/\bgetnet\b/.test(base)) return achado(POR_ID.GETNET_PONTUAL);
  if(/\bcielo\b/.test(base) && /\bp$|\bpontual\b/.test(base)) return achado(POR_ID.CIELO_PONTUAL);
  // identidade única já decidida (Itaú Marco PJ, Itaú Marco PF, Itaú CNPJ 59, Nubank Marcus PF)
  var u = contaUnica(bruto0);
  if(u && POR_ID[u.id]) return achado(POR_ID[u.id]);
  m = primeiro(GENERICOS, base);
  if(m) return falta(m);
  // fornecedor, prestador, representante
  var d = base.replace(/^pix /, "").replace(/^sorelly · /, "");
  var dest = CONTAS_OFICIAIS.filter(function(c){ return c.re && c.re.test(d); });
  if(dest.length===1) return achado(dest[0]);
  if(dest.length>1) return falta("o texto serve para mais de uma conta: "+dest.map(function(c){ return c.nome; }).join(" / "));
  // sócio e família: titular + banco
  var doTitular = CONTAS_OFICIAIS.filter(function(c){ return c.reTitular && c.reTitular.test(base); });
  if(doTitular.length){
    var banco = bancoDeConta(bruto0), socio = doTitular.filter(function(c){ return c.banco===banco; });
    if(socio.length===1) return achado(socio[0]);
    return falta(banco ? "conta de sócio fora da tabela oficial: "+banco+" "+doTitular[0].titular+" PF" : "sócio sem banco no texto: não diz qual conta");
  }
  var emp = empresaDoTexto(bruto0, base, f);
  if(emp) return emp;
  return falta("conta não reconhecida");
}

// numerário da DevMaster para a conta e a forma (quando dá para dizer sem dúvida); "" se não dá
function numerarioDaContaOficial(conta, forma, texto){
  var f = formaPadrao(forma), ns = conta.numerarios;
  if(ns.length===1 && (!f || ns[0].forma===f)) return ns[0].cod;
  if(!f) return "";
  if(conta.tipo==="empresa"){
    var doTexto = (contasDoAdmin(f, String(texto==null ? "" : texto).split("←")[0]) || []).filter(function(n){ return ns.some(function(x){ return x.cod===n; }); });
    return doTexto.length===1 ? doTexto[0] : "";
  }
  var daForma = ns.filter(function(x){ return x.forma===f; });
  return daForma.length===1 ? daForma[0].cod : "";
}

/** Conta oficial de um texto de conta. forma (opcional) = forma do pagamento ("pix", "link", "credito", "debito", "dinheiro").
 *  Devolve {id, nome, tipo, numerario, favorecido} ou null (não identificada). numerario e favorecido podem vir vazios. */
function contaOficial(texto, forma){
  var r = resolver(texto, forma);
  if(!r.conta) return null;
  var corte = String(texto==null ? "" : texto).split("←");
  return {id:r.conta.id, nome:r.conta.nome, tipo:r.conta.tipo, numerario:numerarioDaContaOficial(r.conta, forma, texto), favorecido:corte.length>1 ? corte.slice(1).join("←").trim() : ""};
}
/** Por que o texto não identifica uma conta. "" quando identifica. */
function motivoNaoIdentificada(texto, forma){ return resolver(texto, forma).motivo; }
/** Dois textos são a mesma conta oficial? Texto não identificado nunca é igual a nada. */
function mesmaContaOficial(a, b, formaA, formaB){
  var x = contaOficial(a, formaA), y = contaOficial(b, formaB);
  return !!x && !!y && x.id===y.id;
}
/** Conta da tabela pelo id (para seletor e relatório). */
function contaOficialPorId(id){ return POR_ID[id] || null; }

export { CONTAS_OFICIAIS, contaOficial, motivoNaoIdentificada, mesmaContaOficial, contaOficialPorId };
