// Sorelly Admin · montagem — domain/cadastro-vinculo.js
// CADASTRO ÚNICO NA ABERTURA DE NEGOCIAÇÃO (15/12/2026, Marcus): a pessoa é uma só; cada negociação (Sorelly ou um sócio) é um vínculo separado.
// Peça PURA. Recebe as fichas da Central (domain/cadastro-central.js) e diz se o vínculo pedido já existe, se pode reabrir ou se é novo. Não grava: quem grava é a operação que cada módulo já tem.
import { normNome } from "@/apps/montagem/domain/cadastro-central";

/** fichas que podem ser escolhidas: toda pessoa ou empresa de fora do grupo, em ordem alfabética */
function fichasParaVinculo(fichas){ return (fichas || []).filter(function(f){ return !f.empresa; }); }
var idsDe = function(ficha, fonte){ return ficha.fontes.filter(function(x){ return x.rid.indexOf(fonte+":")===0; }).map(function(x){ return x.rid.slice(fonte.length+1); }); };

/** Outra ficha com o mesmo nome digitado (só aviso: nome igual não prova que é a mesma pessoa) */
function fichaDeMesmoNome(fichas, nome){ var n = normNome(nome); if(!n) return null; return fichasParaVinculo(fichas).filter(function(f){ return [f.nome, f.nomeCompleto].concat(f.outrosNomes || []).some(function(x){ return normNome(x)===n; }); })[0] || null; }

/**
 * Negociação particular com um sócio (Financeiro familiar, ff.prest).
 * → {op:"prest_set"} reabre o vínculo que esse sócio já teve com a pessoa · {op:"prest_add"} vínculo novo na mesma identidade · {ja:true} já está aberto · {recusa:"..."}
 */
function vinculoFamilia(ficha, s, o){
  var ff = s.ff || {}, ids = idsDe(ficha, "ff.prest"), doSocio = (ff.prest || []).filter(function(x){ return ids.indexOf(x.id)>=0 && String(x.responsavelId || "")===String(o.responsavelId || ""); });
  var aberto = doSocio.filter(function(x){ return x.ativo!==false; })[0], fechado = doSocio.filter(function(x){ return x.ativo===false && !x.encerrado; })[0];
  if(aberto) return {ja:true, id:aberto.id, msg:"Já existe e está em aberto: "+aberto.nome+". Lance a dívida nele."};
  if(fechado) return {op:"prest_set", dados:{id:fechado.id, patch:{ativo:true}}, id:fechado.id, msg:"Vínculo reaberto: "+fechado.nome+". O histórico continua o mesmo."};
  if(doSocio.length) return {recusa:"Este vínculo familiar foi encerrado em definitivo pela direção."};
  var nome = String(o.nome || ficha.nome).trim(), socio = ((ff.personas || []).filter(function(p){ return p.id===o.responsavelId; })[0] || {}).nome || "", n = normNome(nome);
  var ocupado = (ff.prest || []).some(function(x){ return normNome(x.nome)===n; });   // mesmo nome com outro sócio: leva o nome do sócio
  return {op:"prest_add", dados:{nome:ocupado && socio ? nome+" "+socio : nome, servico:o.servico || "", chavePix:o.chavePix || "", responsavelId:o.responsavelId || "", identidade:ficha.id}, msg:"Vínculo novo no cadastro de "+ficha.nomeCompleto+"."};
}

/** Negociação com a Sorelly (Negociações, pf.fornecedores): um registro por tipo; serviço ou pedido novo entra no registro que já existe. */
function vinculoEmpresa(ficha, s, tipo){
  var ids = idsDe(ficha, "pf.fornecedores"), ja = ((s.pf || {}).fornecedores || []).filter(function(x){ return ids.indexOf(String(x.id))>=0 && (x.tipo==="prestador")===(tipo==="prestador"); })[0];
  return ja ? {ja:true, id:ja.id, msg:"Já existe em Negociações: "+ja.nome+". Lance o novo serviço ou pedido nele."} : {identidade:ficha.id};
}
export { fichasParaVinculo, fichaDeMesmoNome, vinculoFamilia, vinculoEmpresa };
