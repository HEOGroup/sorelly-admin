// MAQUININHA DA REPRESENTANTE: DESTINO AUTOMÁTICO (Marcus, 08/12/2026: "Identificar automaticamente a maquininha utilizada e seu destino financeiro cadastrado";
// "Se existirem várias maquininhas cadastradas, utilizar a efetivamente selecionada pela representante. Se faltar vínculo válido, sinalizar a exceção sem inventar destino").
// Função PURA. Usada pelo servidor na chegada do pagamento (src/server/rep-pag.js). Não confirma nada; só diz para onde o dinheiro da máquina vai.
//   s = {lp:{meios, vinculos}, cp:{destinos}, dp:{auto}}; rep = nome da representante; rotulo = a conta que ela escolheu no lançamento (ex.: "CRÉDITO - GETNET - P", "Sicredi 59 · Vanessa")
//   devolve {ok:true, destinoId, conta, cnpj, maq, descricao} ou {ok:false, motivo}
import { destinoGetnet } from "@/apps/montagem/domain/direcionamento-cnpj";

var norm = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); };
var mesma = function(a, b){ a = norm(a); b = norm(b); return !!a && !!b && (a===b || a.indexOf(b+" ")===0 || b.indexOf(a+" ")===0); };
var cnpjDe = function(t){ var m = String(t||"").match(/(?:^|\D)(34|46|59|67)(?:\D|$)/); return m ? m[1] : ""; };

// maquininhas cadastradas para a representante (Link de pagamento › vínculos), com o CNPJ do meio
// 08/12/2026 (Marcus, cadastro oficial): o vínculo se acha pelo CÓDIGO oficial da representante (repCod) quando ele vem; senão pelo nome exato; só então pelo nome parecido.
// Assim "Jessica Castro" e "Jessica Tobias" nunca dividem a mesma máquina.
function vinculosDaRep(lp, rep, cods){ var vs = ((lp && lp.vinculos) || []).filter(Boolean), cs = (cods || []).map(function(c){ return String(c||"").toUpperCase(); }).filter(Boolean);
  if(cs.length){ var pc = vs.filter(function(v){ return v.repCod && cs.indexOf(String(v.repCod).toUpperCase())>=0; }); if(pc.length) return pc; }
  var ex = vs.filter(function(v){ return norm(v.representante)===norm(rep); }); if(ex.length) return ex;
  return vs.filter(function(v){ return mesma(v.representante, rep); }); }
function maqsDaRep(lp, rep, cods){ if(!lp) return []; var ids = [];
  vinculosDaRep(lp, rep, cods).forEach(function(v){ if(v.maquininhaId && ids.indexOf(v.maquininhaId)<0) ids.push(v.maquininhaId); });
  return ids.map(function(id){ var m = (lp.meios||[]).find(function(x){ return x.id===id; }); return m ? {id:id, nome:m.nome||"Maquininha", cnpj:cnpjDe(m.cnpjId), adquirente:m.adquirente||"", ativo:m.ativo!==false} : null; }).filter(Boolean); }
// o que o admin das representantes mostra: só as máquinas ativas dela e o link do cadastro. Sem máquina = lista vazia (nenhum equipamento é oferecido).
function cadastroDaRep(lp, rep, cods){ var vs = vinculosDaRep(lp, rep, cods), lk = null;
  vs.forEach(function(v){ if(lk || !v.linkId) return; var m = (lp.meios||[]).find(function(x){ return x.id===v.linkId && x.ativo!==false; }); if(m) lk = {id:m.id, nome:m.nome||"Link", cnpj:cnpjDe(m.cnpjId)}; });
  return {achou:vs.length>0, maquininhas:maqsDaRep(lp, rep, cods).filter(function(m){ return m.ativo; }), link:lk}; }

function destinoMaqRep(s, rep, rotulo){
  var lp = s.lp || {}, dests = ((s.cp && s.cp.destinos) || []).filter(function(d){ return d && d.ativo!==false; }), rot = String(rotulo||"").trim(), n = norm(rot);
  var porCnpj = function(cnpj, maq, desc){ var d = dests.find(function(x){ return x.tipo==="CNPJ" && String(x.cnpjId)===cnpj; });
    return d ? {ok:true, destinoId:d.id, conta:"", cnpj:cnpj, maq:maq, descricao:desc} : {ok:false, motivo:"Sem destino ativo para o CNPJ "+cnpj}; };
  // 08/12/2026 (Marcus, validação final): a máquina usada precisa estar no cadastro AUTORIZADO dela (Link de pagamento › vínculos). Fora do cadastro = exceção, nunca destino.
  var ms = maqsDaRep(lp, rep), ativas = ms.filter(function(m){ return m.ativo; });
  // 1. Getnet / Pontual: só se a Getnet estiver vinculada a ela; destino cadastrado da Getnet (Conta fixa da Getnet; sem cadastro, Itaú Marco PJ)
  if(/getnet|pontual/.test(n)){
    if(!ativas.some(function(m){ return /getnet|pontual/.test(norm(m.id+" "+m.nome)); })) return {ok:false, motivo:"Getnet não está no cadastro de maquininhas de "+(rep||"representante")};
    var g = destinoGetnet(s); return g ? {ok:true, destinoId:g.destino.id, conta:g.conta||"", cnpj:"", maq:"Getnet", descricao:rot} : {ok:false, motivo:"Sem destino cadastrado para a Getnet"}; }
  if(rot){
    // 2. a maquininha DELA que ela escolheu (nome do meio dentro do rótulo)
    var esc = ativas.find(function(m){ return n.indexOf(norm(m.nome))>=0; });
    if(esc){ if(!esc.cnpj) return {ok:false, motivo:"Maquininha "+esc.nome+" sem CNPJ cadastrado"}; return porCnpj(esc.cnpj, esc.nome, rot); }
    // 3. o CNPJ escrito na conta escolhida, desde que UMA máquina dela seja desse CNPJ
    var c2 = cnpjDe(rot), doCnpj = c2 ? ativas.filter(function(m){ return m.cnpj===c2; }) : [];
    if(doCnpj.length===1) return porCnpj(c2, doCnpj[0].nome, rot);
    if(doCnpj.length>1) return {ok:false, motivo:"Representante com "+doCnpj.length+" maquininhas do CNPJ "+c2+": a escolhida não veio no lançamento"};
    return {ok:false, motivo:"Conta "+rot+" não é de uma maquininha do cadastro de "+(rep||"representante")};
  }
  // 4. ela não escolheu: só serve a ÚNICA maquininha ativa dela
  if(!ms.length) return {ok:false, motivo:"Representante sem maquininha cadastrada"};
  if(!ativas.length) return {ok:false, motivo:"Maquininha da representante está inativa"};
  if(ativas.length>1) return {ok:false, motivo:"Representante com "+ativas.length+" maquininhas: a escolhida não veio no lançamento"};
  if(!ativas[0].cnpj) return {ok:false, motivo:"Maquininha "+ativas[0].nome+" sem CNPJ cadastrado"};
  var r = porCnpj(ativas[0].cnpj, ativas[0].nome, "");
  if(r.ok){ var d0 = dests.find(function(x){ return x.id===r.destinoId; }); r.descricao = (d0 ? d0.nome+" · " : "")+"Maquininha · "+ativas[0].nome; }
  return r;
}

export { destinoMaqRep, maqsDaRep, vinculosDaRep, cadastroDaRep };
