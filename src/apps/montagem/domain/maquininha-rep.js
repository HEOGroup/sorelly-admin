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
function maqsDaRep(lp, rep){ if(!lp) return []; var ids = [];
  (lp.vinculos||[]).forEach(function(v){ if(v && v.maquininhaId && mesma(v.representante, rep) && ids.indexOf(v.maquininhaId)<0) ids.push(v.maquininhaId); });
  return ids.map(function(id){ var m = (lp.meios||[]).find(function(x){ return x.id===id; }); return m ? {id:id, nome:m.nome||"Maquininha", cnpj:cnpjDe(m.cnpjId), ativo:m.ativo!==false} : null; }).filter(Boolean); }

function destinoMaqRep(s, rep, rotulo){
  var lp = s.lp || {}, dests = ((s.cp && s.cp.destinos) || []).filter(function(d){ return d && d.ativo!==false; }), rot = String(rotulo||"").trim(), n = norm(rot);
  var porCnpj = function(cnpj, maq, desc){ var d = dests.find(function(x){ return x.tipo==="CNPJ" && String(x.cnpjId)===cnpj; });
    return d ? {ok:true, destinoId:d.id, conta:"", cnpj:cnpj, maq:maq, descricao:desc} : {ok:false, motivo:"Sem destino ativo para o CNPJ "+cnpj}; };
  // 1. Getnet / Pontual: destino cadastrado da Getnet (Automação › Conta fixa da Getnet; sem cadastro, Itaú Marco PJ)
  if(/getnet|pontual/.test(n)){ var g = destinoGetnet(s); return g ? {ok:true, destinoId:g.destino.id, conta:g.conta||"", cnpj:"", maq:"Getnet", descricao:rot} : {ok:false, motivo:"Sem destino cadastrado para a Getnet"}; }
  var ms = maqsDaRep(lp, rep), ativas = ms.filter(function(m){ return m.ativo; });
  if(rot){
    // 2. a maquininha dela que ela escolheu (nome do meio dentro do rótulo)
    var esc = ativas.find(function(m){ return n.indexOf(norm(m.nome))>=0; }) || (lp.meios||[]).find(function(m){ return m && m.ativo!==false && /maquininha/i.test(m.tipo||"") && norm(m.nome).length>3 && n.indexOf(norm(m.nome))>=0; });
    if(esc){ var c1 = cnpjDe(esc.cnpj || esc.cnpjId); if(!c1) return {ok:false, motivo:"Maquininha "+esc.nome+" sem CNPJ cadastrado"}; return porCnpj(c1, esc.nome, rot); }
    // 3. o CNPJ escrito na conta escolhida
    var c2 = cnpjDe(rot); if(c2) return porCnpj(c2, "", rot);
    return {ok:false, motivo:"Conta "+rot+" sem CNPJ: confira a maquininha"};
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

export { destinoMaqRep, maqsDaRep };
