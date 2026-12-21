import { globLocal } from "@/lib/glob-local";
import { entradaParaGravar } from "@/apps/montagem/lib/func-do-colab";
import { acaoBeneficiario, gravarBeneficiario } from "@/apps/montagem/domain/beneficiarios-pix-cadastro";
// Sorelly Admin · montagem — domain/controle-pagamentos.js
// Controle de pagamentos (Financeiro, primeira aba): para onde vai o Pix das revendedoras. O Financeiro (Nayale) cria ORIENTAÇÕES ("direcionar R$ X para tal conta até tal data"),
// o sistema acompanha quanto falta e SUGERE o destino de cada Pix que chega; quem direciona (Lucas) confirma ou troca. Contexto completo em docs/negocio/FLUXO-DE-PAGAMENTOS.md.
// Estado s.cp. Chaves Pix e contas ficam só no navegador (o repositório é público).

var TIPOS_DESTINO = {CNPJ:["Conta da empresa","#3B82F6"], FAMILIA:["Família / sócio","#EC4899"], FORNECEDOR:["Fornecedor","#F59E0B"], REPRESENTANTE:["Representante","#8B5CF6"], PRESTADOR:["Prestador / funcionário","#14B8A6"]};
var r2 = function(n){ return Math.round((n||0)*100)/100; };
var hojeIso = function(){ var d = new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
var uid = function(p){ return p+Date.now().toString(36)+Math.floor(Math.random()*46656).toString(36); };
// 11/12/2026 (rodada 1 dos cadastros). Numerário único das representantes na DevMaster (o mesmo de domain/rep-mei.js › NUMERARIO_REP) e os vínculos ESTÁVEIS de um destino:
// colabId = funcionário no RH · chaveRef = ficha em Chaves Pix · fornId = Negociações · prestFamId e personaId = Financeiro familiar · contaId = conta bancária da empresa (saldosContas)
// casaId = pessoa da Produção em casa (pr.pessoasCasa) · duplicadoDe = destino principal quando este é uma cópia desativada (o id antigo continua valendo no histórico)
var NUM_REP = {cod:"RP", nome:"Pix Representantes"};
var LIGACOES_DESTINO = ["colabId", "chaveRef", "fornId", "prestFamId", "personaId", "contaId", "casaId", "duplicadoDe"];

function cpDemo(){
  var d = function(nome, tipo, extra){ return Object.assign({id:uid("d"), nome:nome, tipo:tipo, cnpjId:"", banco:"", chavePix:"", obs:"", ativo:true}, extra||{}); };
  return {v:1, orientacoes:[], destinos:[
    d("CNPJ 34 · Sorelly Atacadista", "CNPJ", {cnpjId:"34"}), d("CNPJ 46 · Mayz Comércio de Moda", "CNPJ", {cnpjId:"46"}), d("CNPJ 59 · Serenity", "CNPJ", {cnpjId:"59"}), d("CNPJ 67 · Axis", "CNPJ", {cnpjId:"67"}),
    d("Marcus PF", "FAMILIA"), d("Pontual", "FORNECEDOR"), d("Point", "FORNECEDOR"), d("Office Graf", "FORNECEDOR"), d("Ellos Galvânica", "FORNECEDOR"), d("Mega Sul", "FORNECEDOR"), d("Art Ello", "FORNECEDOR"),
    d("Devmaster", "FORNECEDOR"), d("Linda", "FORNECEDOR"), d("Tucano", "FORNECEDOR"), d("Charme", "FORNECEDOR"), d("Higor (segurança)", "PRESTADOR"), d("Camilly", "PRESTADOR")]};
}
// Pix para representantes e para os sócios (21/10/2026): representantes viram destinos; "Marcus PF" vira um destino por sócio (cada um ligado à persona do Financeiro familiar) e as orientações do dia entram do arquivo local
var HOJE_LOCAL = (function(){ try { var m = globLocal("apps/montagem/domain/controle-hoje.local.js"); var k = Object.keys(m)[0]; return k ? m[k].default : null; } catch(x){ return null; } })();
var SOCIOS_FAM = [["Marcus", "marcus"], ["Anamaria", "anamaria"], ["Ana Beatriz", "anabeatriz"], ["Marco Antonio", "marco"], ["Lucas", "lucas"]];   // Lucas entra (12/11/2026): sem personaId o destino dele não mostrava as contas
function cpAjustar(cp){
  cp = JSON.parse(JSON.stringify(cp));
  var tem = function(n){ return cp.destinos.find(function(x){ return x.nome===n; }) || (n==="Lucas" ? cp.destinos.find(function(x){ return x.tipo==="FAMILIA" && String(x.nome).toLowerCase()==="lucas"; }) : null); };   // o destino do Lucas veio como LUCAS em maiúsculas
  var novo = function(nome, tipo, extra){ cp.destinos.push(Object.assign({id:uid("d"), nome:nome, tipo:tipo, cnpjId:"", banco:"", chavePix:"", obs:"", ativo:true}, extra||{})); };
  var pf = tem("Marcus PF"); if(pf){ pf.nome = "Marcus"; pf.personaId = "marcus"; }
  if(!tem("CNPJ H&O · H&O Apps")) novo("CNPJ H&O · H&O Apps", "CNPJ", {cnpjId:"HO"});   // H&O também recebe Pix (Marcus, 26/10/2026)
  if(!tem("Itaú Marco PJ")) novo("Itaú Marco PJ", "CNPJ", {cnpjId:"ITM"});   // conta "PIX - ITAÚ PJ - MARCO" também recebe Pix (Marcus, 10/11/2026); o nome tem as palavras da regra do Pix (direcionar-pix.js)
  SOCIOS_FAM.forEach(function(s){ var d = tem(s[0]); if(d){ d.personaId = s[1]; d.tipo = "FAMILIA"; } else novo(s[0], "FAMILIA", {personaId:s[1]}); });
  if(HOJE_LOCAL){
    HOJE_LOCAL.orientacoes.forEach(function(x){ if(!tem(x.destino)) novo(x.destino, "REPRESENTANTE"); });
    if(!(cp.orientacoes||[]).some(function(o){ return o.chaveSemente===HOJE_LOCAL.chave; })) HOJE_LOCAL.orientacoes.forEach(function(x){ var d = tem(x.destino); cp.orientacoes.push({id:uid("o"), destinoId:d.id, valor:x.valor, ate:x.ate, obs:x.obs, por:"Marcus", em:Date.now(), status:"aberta", lanc:[], chaveSemente:HOJE_LOCAL.chave}); });
  }
  return cp;
}
var direcionado = function(o){ return r2((o.lanc||[]).reduce(function(t, x){ return t+x.valor; }, 0)); };
var faltaDe = function(o){ return r2(Math.max(0, o.valor-direcionado(o))); };
// sugestão para um Pix que chegou: primeiro o que está atrasado, depois a data mais próxima, depois o maior valor em aberto
function sugestoes(cp, hoje){
  var h = hoje || hojeIso();
  return cp.orientacoes.filter(function(o){ return o.status==="aberta" && faltaDe(o)>0; }).map(function(o){ return {o:o, falta:faltaDe(o), atrasada:!!(o.ate && o.ate<h)}; })
    .sort(function(a, b){ return (b.atrasada?1:0)-(a.atrasada?1:0) || (a.o.ate||"9999").localeCompare(b.o.ate||"9999") || b.falta-a.falta; });
}

// DESTINO DO PRESTADOR DA FAMÍLIA (15/12/2026): a mesma pessoa pode receber da Sorelly e de um ou mais sócios. O vínculo guardado (prestFamId) vale antes do nome.
// Destino de mesmo nome que já é da empresa (ligado a Negociações, RH ou Produção) ou de outro sócio NUNCA é reaproveitado: cada contexto tem o seu destino, com o seu numerário.
// → {pronto} nada a fazer · {ligar:destino} destino livre de mesmo nome · {ocupado} criar outro, com o nome do sócio · {} criar com o nome do prestador
function destinoDoPrestFam(cp, pr){
  var nm = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); }, ds = cp.destinos || [];
  if(ds.some(function(d){ return d.prestFamId===pr.id; })) return {pronto:true};
  var iguais = ds.filter(function(d){ return nm(d.nome)===nm(pr.nome) && !d.duplicadoDe; }); if(!iguais.length) return {};
  var livre = iguais.filter(function(d){ return d.tipo==="PRESTADOR" && !d.prestFamId && !d.fornId && !d.colabId && !d.casaId && !pr.identidade; })[0];
  return livre ? {ligar:livre} : {ocupado:true};
}

// devolve {patch, msg}; patch vazio + msg = recusado
function cpReduz(s, a){
  var cp = JSON.parse(JSON.stringify(s.cp)), por = a.por||"—", recusa = function(t){ return {patch:{}, msg:t}; }, ok = function(msg){ return {patch:{cp:cp}, msg:msg}; };
  var orient = function(id){ return cp.orientacoes.find(function(o){ return o.id===id; }); };
  switch(a.op){
    // Prestadores da família com dívida em aberto viram destino do Direcionar (18/11/2026): o Lucas escolhe o prestador do sócio e o Pix abate a dívida. Lê s.ff; não repete nome que já existe.
    case "destinos_prest": { var nNovos = 0;
      ((s.ff && s.ff.prest) || []).forEach(function(pr){ if(!pr.ativo) return;
        if(!((s.ff.dividas||[]).some(function(y){ return y.prestId===pr.id && y.valor>0; }))) return;
        var fz = destinoDoPrestFam(cp, pr); if(fz.pronto) return;
        if(fz.ligar){ var ja = fz.ligar; ja.prestFamId = pr.id; if(!ja.personaId) ja.personaId = pr.responsavelId||""; nNovos++; return; }   // destino de mesmo nome já existia sem a ligação: só liga
        var soc = fz.ocupado ? ((s.ff.personas||[]).find(function(q){ return q.id===pr.responsavelId; }) || {}).nome : "";   // nome já usado por outro contexto: o destino do sócio leva o nome dele
        cp.destinos.push({id:"dpf-"+pr.id, nome:pr.nome+(soc ? " · "+soc : ""), tipo:"PRESTADOR", cnpjId:"", banco:"", chavePix:"", obs:"", ativo:true, prestFamId:pr.id, personaId:pr.responsavelId||""}); nNovos++; });
      return nNovos ? ok(nNovos+" prestador(es) da família como destino") : recusa(""); }
    // 11/12/2026 (rodada 1 dos cadastros): destino de REPRESENTANTE nasce com o numerário único RP · Pix Representantes quando quem cria não informa outro. `ligacao` = vínculos estáveis aceitos na criação.
    case "destino_add": { var nm = String(a.nome||"").trim(); if(!nm || !TIPOS_DESTINO[a.tipo]) return recusa("Informe o nome e o tipo."); var numA = String(a.numerario||""), numN = String(a.numerarioNome||""); if(a.tipo==="REPRESENTANTE" && !numA){ numA = NUM_REP.cod; numN = NUM_REP.nome; }
      var novoD = {id:a.id ? String(a.id) : uid("d"), nome:nm, tipo:a.tipo, cnpjId:a.cnpjId||"", banco:a.banco||"", chavePix:a.chavePix||"", obs:a.obs||"", ativo:true, numerario:numA, numerarioNome:numN}; LIGACOES_DESTINO.forEach(function(k){ if(a.ligacao && a.ligacao[k]) novoD[k] = String(a.ligacao[k]); });
      if(cp.destinos.some(function(x){ return x.id===novoD.id; })) return recusa("Destino já existe."); cp.destinos.push(novoD); return ok("Destino criado"); }   // numerário = código e nome na DevMaster (regra R1, docs/regras/NUMERARIOS-ADMIN-X-DEVMASTER.md); vazio = destino pendente
    // 11/12/2026: com o id do RH (colabId), a gravação cai na ficha que já tem esse id, mesmo que o nome da pessoa tenha mudado (lib/func-do-colab.js): não perde a chave e não cria ficha repetida. Sem id, tudo como antes.
    case "func_set": { var nmf = String(a.nome||"").trim(); if(!nmf) return recusa("Informe o nome."); cp.func = cp.func||{}; var alvoF = a.colabId ? entradaParaGravar(cp, a.colabId, nmf) : nmf;
      cp.func[alvoF] = Object.assign({chave:"", vinculo:""}, cp.func[alvoF], a.patch||{}, a.colabId ? {colabId:String(a.colabId)} : null, a.colabId && alvoF!==nmf ? {nomeAtual:nmf} : null); return ok(a.novo ? "Prestador cadastrado" : undefined); }
    case "chave_set": { var idc = String(a.id||""); if(!idc) return recusa("Chave sem identificação."); cp.chaves = cp.chaves||{}; cp.chaves[idc] = Object.assign({}, cp.chaves[idc], a.base||{}, a.patch||{}); return ok(); }
    // BENEFICIÁRIOS PIX (20/12/2026, domain/beneficiarios-pix-cadastro.js): cp.benef[id]. Cria, edita ou aplica uma ação (principal, ativar, desativar, reativar, encerrar), sempre com histórico. Nunca apaga.
    case "benef_set": { var rB = gravarBeneficiario(cp.benef, {id:a.id, patch:a.patch, por:por, agora:a.em, corrigir:a.corrigir, base:a.base}); if(rB.erro) return recusa(rB.erro); if(rB.igual) return recusa(""); cp.benef = rB.benef; return ok(rB.msg); }
    case "benef_acao": { var rA = acaoBeneficiario(cp.benef, {id:a.id, acao:a.acao, ate:a.ate, por:por, agora:a.em, base:a.base}); if(rA.erro) return recusa(rA.erro); if(rA.igual) return recusa(""); cp.benef = rA.benef; return ok(); }
    case "func_del": { if(cp.func && cp.func[a.nome] && cp.func[a.nome].extra) delete cp.func[a.nome]; return ok("Removido"); }
    case "destino_set": { var ds = cp.destinos.find(function(x){ return x.id===a.id; }); if(!ds) return recusa("Destino não encontrado."); Object.assign(ds, a.patch); return ok(); }
    case "destino_del": { if(cp.orientacoes.some(function(o){ return o.destinoId===a.id; })) return recusa("Há orientações para este destino. Desative em vez de excluir."); cp.destinos = cp.destinos.filter(function(x){ return x.id!==a.id; }); return ok("Destino excluído"); }
    case "orient_add": { var v = r2(a.valor); if(!a.destinoId || !(v>0)) return recusa("Escolha o destino e informe o valor."); cp.orientacoes.push({id:uid("o"), destinoId:a.destinoId, valor:v, ate:a.ate||"", obs:String(a.obs||"").trim(), por:por, em:Date.now(), status:"aberta", lanc:[]}); return ok("Orientação criada"); }
    case "orient_set": { var o1 = orient(a.id); if(!o1) return recusa("Orientação não encontrada."); Object.assign(o1, a.patch); if(a.patch.valor!==undefined) o1.valor = r2(o1.valor); return ok(); }
    case "orient_status": { var o2 = orient(a.id); if(!o2) return recusa("Orientação não encontrada."); o2.status = a.status; return ok(a.status==="concluida" ? "Orientação concluída" : a.status==="cancelada" ? "Orientação cancelada" : "Orientação reaberta"); }
    case "orient_del": { cp.orientacoes = cp.orientacoes.filter(function(o){ return o.id!==a.id; }); return ok("Orientação excluída"); }
    case "orient_lanc": { var o3 = orient(a.id), vl = r2(a.valor); if(!o3) return recusa("Orientação não encontrada."); if(!(vl>0)) return recusa("Informe o valor do Pix.");
      o3.lanc.push({id:uid("l"), valor:vl, data:a.data||hojeIso(), origem:String(a.origem||"").trim(), por:por, em:Date.now()}); if(direcionado(o3)>=o3.valor-0.005) o3.status = "concluida"; return ok(o3.status==="concluida" ? "Pix direcionado: orientação concluída" : "Pix direcionado"); }
    case "lanc_del": { var o4 = orient(a.id); if(!o4) return recusa("Orientação não encontrada."); o4.lanc = o4.lanc.filter(function(x){ return x.id!==a.lancId; }); if(o4.status==="concluida" && direcionado(o4)<o4.valor-0.005) o4.status = "aberta"; return ok("Lançamento removido"); }
  }
  return recusa("Ação desconhecida.");
}

// Numerário da DevMaster ligado ao destino (26/11/2026): o que a funcionária escolhe na DevMaster ao dar a baixa. Vazio = pendente.
var numerarioDoDestino = function(d){ return d && d.numerario ? {cod:d.numerario, nome:d.numerarioNome || d.numerario} : null; };
/** destino que vale hoje para um id: o próprio, ou o principal quando o id é de uma cópia desativada (duplicadoDe). O histórico continua apontando o id antigo; nada é transferido. */
var destinoVigente = function(cp, id){ var ds = (cp && cp.destinos) || [], d = ds.filter(function(x){ return x.id===id; })[0]; if(d && d.ativo===false && d.duplicadoDe){ var p = ds.filter(function(x){ return x.id===d.duplicadoDe; })[0]; if(p) return p; } return d || null; };
export { destinoDoPrestFam, destinoVigente, NUM_REP, LIGACOES_DESTINO, numerarioDoDestino, TIPOS_DESTINO, cpAjustar, SOCIOS_FAM, cpDemo, cpReduz, direcionado, faltaDe, sugestoes, hojeIso as hojeIsoCp };
