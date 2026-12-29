// Sorelly Admin · montagem — domain/elegibilidade-pix.js
// RODADA 9 (18/12/2026, Marcus): UMA regra só para "esta conta pode receber um Pix NOVO?", o nome que o Direcionar mostra, o contexto financeiro do destino e o numerário do contexto.
// Usada pela seleção manual (pages/DirecionarPix.js), pelo direcionamento automático ativo (domain/direcionamento-cnpj.js) e pela gravação no servidor (src/server/trava-elegibilidade-pix.js).
// Peça PURA: só lê o estado (s.saldosContas, s.ff, s.cp, s.px, s.pr). Nada é gravado. Nomes saem dos identificadores do cadastro (bloco, persona, prestador), nunca de lista paralela.
// Pix JÁ direcionado, cartão, link, dinheiro e registro de pagamento já feito NÃO passam por aqui: a regra vale só para escolher a conta de um Pix novo.
// O bloqueio geral da conta (conta.bloqueada) não é usado como atalho: conta indisponível para Pix continua valendo para saldos e os outros controles.
import { bancoDeConta, nomePropio, NOME_CURTO_CNPJ } from "@/apps/montagem/lib/nome-conta";
import { chaveValida, chavesDoDestino } from "@/apps/montagem/lib/chave-do-destino";
import { chaveDaContaFamilia } from "@/apps/montagem/lib/conta-escolhida";

var SEP = " • ";
var semAc = function(t){ return String(t==null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };
var NUM_REP = {cod:"RP", nome:"Pix Representantes"}, NUM_PROD = {cod:"PPP", nome:"Pix Produção de Peças"}, NUM_PREST = {cod:"PS", nome:"Pix Prestadores de Serviços"};
// como a persona aparece ao lado do banco (só quando o nome curto do cadastro confunde: Marco PF x Marco PJ x Marcus)
var APELIDO_PERSONA = {marco:"Marco PF"};

/** mapa {COD:{pdv, ativo}} a partir da cópia dos numerários da DevMaster (módulo numerarios_dm / GET /numerarios). Sem cópia = null (a regra do PDV fica "não conferida"). */
function mapaNumerarios(dados){
  var l = dados && (dados.linhas || dados.lista); if(!Array.isArray(l) || !l.length) return null;
  var m = {}; l.forEach(function(n){ if(n && n.cod) m[String(n.cod).trim()] = {pdv:n.pdv===true || n.pdv==="Sim", ativo:n.situacao ? n.situacao==="Ativo" : n.ativo!==false, nome:n.nomeDm || n.nome || ""}; });
  return m;
}
// MAPA PADRÃO: quem tem a cópia dos numerários (a tela, pelo GET /numerarios; o servidor, pelo módulo numerarios_dm) registra aqui uma vez; toda função abaixo usa este mapa quando não recebe outro.
var NUMS_PADRAO = null;
function definirNumerariosPix(mapa){ NUMS_PADRAO = mapa || null; }
// numerário ativo e visível no PDV. Sem mapa (nums = null e nada registrado) → não dá para conferir aqui (o servidor confere com a cópia do banco).
function numerarioOk(cod, nums){
  if(nums===undefined) nums = NUMS_PADRAO;
  if(!cod) return "Sem numerário da DevMaster";
  if(!nums) return "";
  var n = nums[String(cod).trim()]; if(!n) return "Numerário "+cod+" não existe na DevMaster";
  if(!n.ativo) return "Numerário "+cod+" inativo na DevMaster";
  if(!n.pdv) return "Numerário "+cod+" invisível no PDV";
  return "";
}

// ───────── CONTAS DA EMPRESA (saldosContas.contas)
/** "Itaú • 34 • Sorelly" · "Sicredi • H&O" · "Itaú • Marco PJ". Só para MOSTRAR; o nome gravado não muda. Sem banco reconhecido devolve o nome do cadastro. */
function nomeContaEmpresaPix(conta){
  if(!conta) return "";
  var banco = bancoDeConta(conta.nome), bloco = String(conta.bloco || ""), id = bloco.toUpperCase();
  if(!banco) return String(conta.nome || "");
  if(id==="ITM") return banco+SEP+"Marco PJ";
  if(id==="HO") return banco+SEP+"H&O";
  var curto = NOME_CURTO_CNPJ[bloco]; return curto ? banco+SEP+bloco+SEP+curto : String(conta.nome || "");
}
var chavePxDaConta = function(s, conta){ var px = (s && s.px) || {}; return (px.contas || []).filter(function(k){ return k && k.ativa!==false && k.caixaId===conta.id && chaveValida(k.chave); })[0] || null; };
/** conta da empresa pode receber Pix novo? {ok, motivo, numerario}. nums = mapaNumerarios(...) ou null. */
function contaEmpresaPix(s, conta, nums){
  var nao = function(m){ return {ok:false, motivo:m, numerario:(conta && conta.numerario) || ""}; };
  if(!conta) return nao("Conta não cadastrada");
  if(conta.bloqueada) return nao("Conta bloqueada");
  if(conta.tipo==="CAIXA") return nao("Caixa interno");
  if(/rotativ|garantida/i.test(String(conta.nome || ""))) return nao("Limite de crédito (Rotativo ou Conta Garantida)");
  var en = numerarioOk(conta.numerario, nums); if(en) return nao(en);
  if(s && s.px && !chavePxDaConta(s, conta)) return nao("Sem chave Pix ligada à conta");   // sem o cadastro de chaves no estado (robô) não dá para conferir aqui: o servidor confere na gravação
  return {ok:true, motivo:"", numerario:conta.numerario};
}
var contaSc = function(s, cnpjId, nome){ return (((s && s.saldosContas) || {}).contas || []).filter(function(c){ return c && String(c.bloco)===String(cnpjId) && c.nome===nome; })[0] || null; };
/** pelo CNPJ e o NOME gravado da conta (é o que o Direcionar e o automático guardam). */
function contaEmpresaPixPorNome(s, cnpjId, nome, nums){ return contaEmpresaPix(s, contaSc(s, cnpjId, nome), nums); }

// ───────── SÓCIOS E FAMÍLIA (ff.contasBanc)
var prestDe = function(s, id){ return id ? (((s && s.ff) || {}).prest || []).filter(function(p){ return p && p.id===id; })[0] || null : null; };
var prestAtivo = function(p){ return !!p && p.ativo!==false && !p.encerrado; };
var nomePersona = function(d){ return APELIDO_PERSONA[d && d.personaId] || nomePropio(String((d && d.nome) || "").replace(/\s+PF$/i, "")); };
/** nome do prestador sem o nome do sócio no fim: "Greicy Marcus" → "Greicy". */
function nomePrestCurto(p, d){
  var n = nomePropio(String((p && p.nome) || "").trim()), soc = nomePropio(String((d && d.nome) || "").trim());
  return soc && semAc(n).slice(-semAc(soc).length-1)===" "+semAc(soc) ? n.slice(0, n.length-soc.length).trim() : n;
}
/** "Nubank • Marcus" (conta pessoal) · "Marcus • 68 Gang Performance" (prestador da família: sócio responsável • prestador). */
function nomeContaFamiliaPix(s, d, cb){
  if(!cb) return "";
  var pr = prestDe(s, cb.prestadorId);
  if(pr) return nomePropio(String(d.nome || "").replace(/\s+PF$/i, ""))+SEP+nomePrestCurto(pr, d);
  var banco = bancoDeConta(cb.banco) || bancoDeConta(cb.nome); return banco ? banco+SEP+nomePersona(d) : String(cb.nome || "");
}
/** numerário que vale para uma conta da família: {cod, nome, origem}. O da própria conta; sem ele, o do sócio responsável (d = destino FAMILIA; sem d, acha pelo personaId). Pendência marcada e conta pessoal de outro banco ficam sem numerário. Usada pelo Direcionar e pela Central de Cadastros. */
function numerarioDaContaFamilia(s, d, cb){
  if(!cb) return {cod:"", nome:"", origem:""};
  if(cb.numerario) return {cod:cb.numerario, nome:cb.numerarioNome || "", origem:"conta"};
  var soc = d || socioDe(s, cb.personaId);
  if(cb.numerarioPendente || !soc || !soc.numerario) return {cod:"", nome:"", origem:""};
  if(!cb.prestadorId){ var bn = bancoDeConta(soc.numerarioNome || ""), bc = bancoDeConta(cb.banco) || bancoDeConta(cb.nome); if(bn && bc && bn!==bc) return {cod:"", nome:"", origem:""}; }
  return {cod:soc.numerario, nome:soc.numerarioNome || "", origem:"sócio responsável: "+soc.nome};
}
/** conta da família pode receber Pix novo? d = destino FAMILIA do sócio. {ok, motivo, numerario, chave, prestador} */
function contaFamiliaPix(s, d, cb, nums){
  var nao = function(m, x){ return Object.assign({ok:false, motivo:m, numerario:""}, x); };
  if(!cb || !d) return nao("Conta não cadastrada");
  if(cb.ativo===false) return nao("Conta inativa");
  if(cb.semPix) return nao("Conta marcada: não recebe Pix");
  if(/rotativ|garantida|cart[aã]o de cr[eé]d/i.test(String(cb.nome || ""))) return nao("Conta de controle financeiro");
  var pr = prestDe(s, cb.prestadorId);
  if(cb.prestadorId && !prestAtivo(pr)) return nao("Prestador encerrado");
  var cod = numerarioDaContaFamilia(s, d, cb).cod, nomeNum = cb.numerarioNome || (cb.numerarioPendente ? "" : d.numerarioNome) || "";
  // conta PESSOAL sem numerário próprio: o numerário herdado do sócio fala de outro banco (Itaú da Anamaria com "Pix - Santander - Anamaria"). Prestador da família herda o do sócio: banco diferente não é divergência.
  if(!cb.prestadorId && !cb.numerario){ var bn = bancoDeConta(nomeNum), bc = bancoDeConta(cb.banco) || bancoDeConta(cb.nome); if(bn && bc && bn!==bc) return nao("Sem numerário próprio ("+bc+")", {numerario:""}); }
  var en = numerarioOk(cod, nums); if(en) return nao(en, {numerario:cod});
  var ch = chaveDaContaFamilia(s, d, {contaId:cb.id, contaOrigem:"ff.cb"});
  if(!ch || ch.semChave || !chaveValida(ch.chave)) return nao("Chave Pix pendente", {numerario:cod, prestador:!!pr});
  return {ok:true, motivo:"", numerario:cod, chave:ch.chave, banco:ch.banco || cb.banco || "", prestador:!!pr};
}
/**
 * Contas PESSOAIS do sócio para o seletor, sem repetição: duas contas que dão a MESMA instrução (mesmo sócio, sem prestador, mesma chave, mesmo banco, mesmo numerário) viram uma opção.
 * Os registros originais ficam como estão (a conta escondida continua valendo para o que já foi gravado). Conta com chave, banco ou numerário diferente NUNCA é unida.
 */
function contasPessoaisDoSocio(s, d, nums){
  var cbs = (((s && s.ff) || {}).contasBanc || []).filter(function(cb){ return cb && cb.personaId===d.personaId && !cb.prestadorId; }), vistos = {}, out = [];
  cbs.map(function(cb){ return {cb:cb, e:contaFamiliaPix(s, d, cb, nums)}; }).filter(function(x){ return x.e.ok; })
    .sort(function(a, b){ return (/^pix rev/i.test(a.cb.nome) ? 1 : 0)-(/^pix rev/i.test(b.cb.nome) ? 1 : 0); })   // a "Conta ..." fica; a "Pix rev. ..." igual a ela some da lista
    .forEach(function(x){ var k = [semAc(x.e.chave).replace(/[^a-z0-9@]/g, ""), bancoDeConta(x.e.banco), x.e.numerario].join("|"); if(vistos[k]){ vistos[k].iguais.push(x.cb.nome); return; } var o = {cb:x.cb, nome:nomeContaFamiliaPix(s, d, x.cb), numerario:x.e.numerario, iguais:[]}; vistos[k] = o; out.push(o); });
  return out;
}

// ───────── CONTEXTO FINANCEIRO E NUMERÁRIO DO DESTINO (cp.destinos)
var socioDe = function(s, personaId){ return personaId ? (((s && s.cp) || {}).destinos || []).filter(function(x){ return x && x.tipo==="FAMILIA" && x.personaId===personaId; })[0] || null : null; };
var naProducaoCasa = function(s, d){ return (((s && s.pr) || {}).pessoasCasa || []).some(function(p){ return p && p.destinoId===d.id; }); };
/**
 * Contexto do destino: "empresa" | "socio" | "prestador-familia" | "fornecedor" | "representante" | "producao" | "prestador".
 * Uma pessoa pode ter vários vínculos (Higor: Sorelly e Marcus): cada destino é UM vínculo. Empresa e Família nunca se misturam.
 */
function contextoDoDestino(s, d){
  if(!d) return "";
  if(d.tipo==="CNPJ") return "empresa";
  if(d.tipo==="FAMILIA") return "socio";
  if(d.tipo==="FORNECEDOR") return "fornecedor";
  if(d.tipo==="REPRESENTANTE") return "representante";
  if(d.prestFamId || (d.personaId && socioDe(s, d.personaId))) return "prestador-familia";
  if(d.numerario==="RP") return "representante";   // representante paga por um cadastro de prestador (Thalita, Veridiana, Nagela, Marciane, Jessica Tobias)
  if(naProducaoCasa(s, d) || d.numerario==="PPP") return "producao";
  return "prestador";
}
var GRUPO_DO_CONTEXTO = {empresa:"Empresa", socio:"Sócios e família", "prestador-familia":"Prestadores da família", fornecedor:"Fornecedores", representante:"Representantes", producao:"Produção Casa", prestador:"Prestadores da empresa"};
/**
 * Numerário pelo CONTEXTO: {cod, nome, origem}. Cadastro novo herda sozinho (não precisa digitar).
 *  representante → RP · Produção Casa → PPP · prestador da família → o do sócio responsável · prestador da Sorelly → PS, salvo numerário específico · fornecedor → o individual do cadastro.
 * Exceção da Diretoria: destino com `numerarioFixo` verdadeiro usa o numerário gravado nele, qualquer que seja o contexto (edição pela Central de Cadastros).
 */
function numerarioDoContexto(s, d){
  if(!d) return {cod:"", nome:"", origem:""};
  var proprio = {cod:d.numerario || "", nome:d.numerarioNome || "", origem:"cadastro"};
  if(d.numerarioFixo && d.numerario) return Object.assign(proprio, {origem:"exceção da Diretoria"});
  var ctx = contextoDoDestino(s, d);
  if(ctx==="representante") return Object.assign({origem:"contexto: representante"}, NUM_REP);
  if(ctx==="producao") return Object.assign({origem:"contexto: Produção Casa"}, NUM_PROD);
  if(ctx==="prestador-familia"){ var soc = socioDe(s, d.personaId); return soc && soc.numerario ? {cod:soc.numerario, nome:soc.numerarioNome || "", origem:"sócio responsável: "+soc.nome} : proprio; }
  if(ctx==="prestador") return d.numerario && d.numerario!=="RP" && d.numerario!=="PPP" ? proprio : Object.assign({origem:"contexto: prestador da Sorelly"}, NUM_PREST);
  return proprio;   // fornecedor (numerário individual), sócio e empresa (o da conta escolhida)
}
/** destino sem conta (prestador, fornecedor, representante) pode receber Pix novo? {ok, motivo, semChave, numerario} */
function destinoPix(s, d, nums){
  var num = numerarioDoContexto(s, d), nao = function(m, x){ return Object.assign({ok:false, motivo:m, numerario:num.cod}, x); };
  if(!d) return nao("Destino não cadastrado");
  if(d.ativo===false) return nao("Cadastro encerrado");
  if(d.duplicadoDe) return nao("Cadastro repetido (vale o principal)");
  var ch = chavesDoDestino(s, d)[0];
  if(!ch || !chaveValida(ch.chave)) return nao("Chave Pix pendente", {semChave:true});
  var en = numerarioOk(num.cod, nums); if(en) return nao(en);
  return {ok:true, motivo:"", numerario:num.cod};
}
/** o destino de prestador (cp.destinos) é o MESMO vínculo de um prestador da família (ff.prest)? Devolve o prestador ou null. Liga pelo código guardado; sem código, pelo nome igual E o mesmo sócio. */
function prestFamDoDestinoPix(s, d){
  if(!d || d.tipo!=="PRESTADOR" || !(d.prestFamId || d.personaId)) return null;
  var ps = ((s && s.ff) || {}).prest || [];
  return ps.filter(function(p){ return p && d.prestFamId && p.id===d.prestFamId; })[0] || ps.filter(function(p){ return p && p.responsavelId===d.personaId && semAc(p.nome)===semAc(d.nome); })[0] || null;
}

// ───────── JANELA DAS DÍVIDAS (prestadores e fornecedores)
/** o próximo mês só entra quando faltam 10 dias ou menos para o mês atual acabar. hojeIso = "AAAA-MM-DD". */
function proximoMesLiberado(hojeIso){
  var q = String(hojeIso || "").split("-").map(Number); if(q.length<3 || !q[0]) return false;
  var ultimo = new Date(Date.UTC(q[0], q[1], 0)).getUTCDate(); return ultimo-q[2]<=10;
}
/** uma dívida com vencimento `ate` (AAAA-MM-DD ou "") entra na lista de novos direcionamentos? Atrasada: sempre (sem limite de meses). Mês atual: sim. Próximo mês: só com proximoMesLiberado. Depois disso: não. */
function dividaNaJanela(ate, hojeIso){
  if(!ate) return true;
  var mes = String(hojeIso).slice(0, 7), m = String(ate).slice(0, 7);
  if(m<=mes) return true;
  var q = mes.split("-").map(Number), prox = q[1]===12 ? (q[0]+1)+"-01" : q[0]+"-"+String(q[1]+1).padStart(2, "0");
  return m===prox && proximoMesLiberado(hojeIso);
}

/**
 * Validação de UMA divisão de Pix novo (tela e servidor): div = {destinoId, conta, contaId, contaOrigem}. {ok, motivo}.
 * Só confere contas da EMPRESA e da FAMÍLIA (as que têm regra de elegibilidade). Prestador, fornecedor e representante sem chave seguem com o aviso de chave pendente que já existe.
 */
function divisaoPixElegivel(s, div, nums){
  var d = (((s && s.cp) || {}).destinos || []).filter(function(x){ return x && x.id===(div && div.destinoId); })[0];
  if(!d) return {ok:true, motivo:""};
  if(d.tipo==="CNPJ"){
    if(!div.conta) return {ok:true, motivo:""};   // sem banco escolhido: a tela já pede o banco antes de confirmar
    var c = div.contaId && div.contaOrigem==="sc" ? (((s.saldosContas || {}).contas) || []).filter(function(x){ return x.id===div.contaId; })[0] : contaSc(s, d.cnpjId, div.conta);
    if(!c) return {ok:true, motivo:""};   // texto que não é conta bancária (rótulo antigo): não é esta regra que decide
    var e1 = contaEmpresaPix(s, c, nums); return {ok:e1.ok, motivo:e1.ok ? "" : nomeContaEmpresaPix(c)+": "+e1.motivo};
  }
  if(d.tipo==="FAMILIA" && d.personaId && div.conta){
    var cbs = ((s.ff || {}).contasBanc) || [], cb = div.contaId && div.contaOrigem==="ff.cb" ? cbs.filter(function(x){ return x.id===div.contaId; })[0] : cbs.filter(function(x){ return x.ativo!==false && x.nome===div.conta && x.personaId===d.personaId; })[0];
    if(!cb) return {ok:true, motivo:""};   // prestador da família gravado pelo nome (sem conta): segue o aviso de chave
    var e2 = contaFamiliaPix(s, d, cb, nums); if(e2.ok || e2.motivo==="Chave Pix pendente" && cb.prestadorId) return {ok:true, motivo:""};
    return {ok:false, motivo:nomeContaFamiliaPix(s, d, cb)+": "+e2.motivo};
  }
  if(d.ativo===false) return {ok:false, motivo:d.nome+": cadastro encerrado"};
  return {ok:true, motivo:""};
}

/** Nome padrão da rodada 9 para MOSTRAR um destino + conta já gravados: conta da empresa ou da família. "" quando o texto não é uma conta do cadastro (segue o rótulo de sempre). */
function rotuloPixPadrao(s, d, conta){
  if(!s || !d || !conta) return "";
  if(d.tipo==="CNPJ"){ var c = contaSc(s, d.cnpjId, conta); return c && bancoDeConta(c.nome) ? nomeContaEmpresaPix(c) : ""; }
  if(d.tipo==="FAMILIA" && d.personaId){
    var ff = s.ff || {}, cb = (ff.contasBanc || []).filter(function(x){ return x && x.nome===conta && x.personaId===d.personaId; })[0];
    if(cb) return nomeContaFamiliaPix(s, d, cb);
    var pr = (ff.prest || []).filter(function(x){ return x && x.nome===conta && (!x.responsavelId || x.responsavelId===d.personaId); })[0];
    return pr ? nomePropio(String(d.nome || "").replace(/\s+PF$/i, ""))+SEP+nomePrestCurto(pr, d) : "";
  }
  return "";
}

export { definirNumerariosPix, rotuloPixPadrao, SEP, mapaNumerarios, numerarioOk, nomeContaEmpresaPix, contaEmpresaPix, contaEmpresaPixPorNome, nomeContaFamiliaPix, numerarioDaContaFamilia, nomePrestCurto, contaFamiliaPix, contasPessoaisDoSocio,
  contextoDoDestino, GRUPO_DO_CONTEXTO, numerarioDoContexto, destinoPix, prestFamDoDestinoPix, proximoMesLiberado, dividaNaJanela, divisaoPixElegivel, NUM_REP, NUM_PROD, NUM_PREST };
