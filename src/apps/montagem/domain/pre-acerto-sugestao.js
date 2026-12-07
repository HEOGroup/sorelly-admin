// Sorelly Admin — domain/pre-acerto-sugestao.js (05/12/2026, pedido do Marcus: "simplificar o pré-acerto e sugerir penalidades")
// Penalidade de ATRASO e de REMARCAÇÃO nasce como SUGESTÃO. A representante confirma, edita ou não aplica. Só o que ela decidiu entra na conta do acerto.
// Não cria regra nova: os percentuais vêm do motor oficial (consignado.js: atrasoAcerto e a escada de remarcação da versão do kit).
// Peça pura (sem tela, sem banco). Ligação com a conta: aplicadasParaConta(estado) devolve {atrasoDias, vez}, que o motor já aceita (form.atrasoDias e p.vez).
// A multa por saldo não pago (multaPendente) NÃO passa por aqui: ela só nasce depois dos pagamentos lançados.
import { atrasoAcerto } from "@/apps/montagem/domain/consignado";
import { diasUteisDeAtraso, ocorrenciaPesa } from "@/apps/montagem/domain/ocorrencias-acerto";

var PRAZO_PADRAO = 5;            // dias úteis de carência depois do vencimento (regra de 11/11/2026)
var ANTECEDENCIA_LIVRE = 10;     // remarcar com 10 dias ou mais de antecedência: sem multa, uma vez por kit
var r2 = function(n){ return Math.round(n*100)/100; };
var dataBr = function(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso||""); return m ? m[3]+"/"+m[2]+"/"+m[1] : ""; };

function prazoDe(N){ return N && N.prazoAcertoDiasUteis!=null ? N.prazoAcertoDiasUteis : PRAZO_PADRAO; }
function escadaDe(versao, k){ var esc = (versao && versao.remarcacao) || []; return k>0 && esc.length ? esc[Math.min(k, esc.length)-1] : {comissaoPct:0, brindePct:0}; }
// Efeito de um valor EDITADO (07/12/2026): a tabela do pré-acerto mostra a redução do que foi aplicado, não a da sugestão. Mesmo motor (atrasoAcerto e a escada da versão).
function efeitoDe(versao, tipo, n){ if(tipo==="atraso"){ var N = versao && versao.novas; return N && n>0 ? atrasoAcerto(n, N) : {comissaoPct:0, brindePct:0, tudo:false}; } return escadaDe(versao, n); }

// VENCIMENTO da condicional DESTA revendedora (registro da revendedora do atendimento interno, módulo ri). Ordem: data corrigida à mão pela equipe, previsão de devolução da DevMaster (proximoDm),
// devolução (d) do Kit principal aberto. Nunca usa data genérica, ciclo de 30 dias, data de hoje nem vencimento de outra revendedora: sem data = sem sugestão.
function vencimentoDe(r){
  if(!r) return {data:"", origem:""};
  if(r.proximoManual) return {data:r.proximoManual, origem:"manual"};
  if(r.proximoDm) return {data:r.proximoDm, origem:"devmaster"};
  var kp = (r.conds||[]).filter(function(c){ return c && c.t==="Kit principal" && c.d; }).sort(function(a, b){ return a.d.localeCompare(b.d); })[0];
  return kp ? {data:kp.d, origem:"condicional"} : {data:"", origem:""};
}

// SUGESTÃO DE ATRASO. vencimento = data do acerto marcada para ESTA revendedora (nunca data genérica). Sem vencimento = sem sugestão e sem chute.
// Dentro da carência (até o 5º dia útil) = nenhuma sugestão. Do 6º dia útil: sugere os dias úteis considerados (a escada do motor cobra só os excedentes).
function sugerirAtraso(vencimento, hoje, versao, extras){
  var N = versao && versao.novas, prazo = prazoDe(N);
  if(!vencimento || !N) return {semData:!vencimento, dias:0, excedentes:0, sugerida:false, referencia:vencimento||"", motivo:""};
  var dias = Math.min(99, diasUteisDeAtraso(vencimento, hoje, extras)), exc = Math.max(0, dias-prazo);
  if(exc<1) return {semData:false, dias:dias, excedentes:0, sugerida:false, referencia:vencimento, motivo:"", prazo:prazo};
  var a = atrasoAcerto(dias, N);
  return {semData:false, dias:dias, excedentes:exc, sugerida:true, referencia:vencimento, prazo:prazo, comissaoPct:a.comissaoPct, brindePct:a.brindePct, tudo:!!a.tudo,
    motivo:"Acerto "+dias+" dias úteis depois de "+dataBr(vencimento)+": "+exc+" dia"+(exc>1 ? "s" : "")+" além dos "+prazo+" de carência"};
}

// CLASSIFICA as remarcações do ciclo. Só pesa a causada pela REVENDEDORA (ocorrencias-acerto: ocorrenciaPesa). Representante, Sorelly e motivo sério com prova não pesam.
// Aviso com 10 dias ou mais de antecedência (campo antecedenciaDias) isenta a primeira que se enquadrar, uma vez por kit.
function classificarRemarcacoes(lista){
  var usouAntecedencia = false;
  return (lista||[]).map(function(o, i){
    var pesa = ocorrenciaPesa(o), motivo = "";
    if(!pesa) motivo = o.motivo || (o.responsavel==="representante" ? "Alteração feita pela representante" : o.responsavel==="sorelly" ? "Alteração feita pela Sorelly" : o.responsavel==="motivo_serio" ? "Motivo sério com prova" : "Isenta");
    else if(!usouAntecedencia && (o.antecedenciaDias||0)>=ANTECEDENCIA_LIVRE){ pesa = false; usouAntecedencia = true; motivo = "Aviso com "+ANTECEDENCIA_LIVRE+" dias ou mais de antecedência (uma vez por kit)"; }
    return {indice:i, data:o.data||"", pesa:pesa, motivo:motivo, responsavel:o.responsavel||(o.isenta ? "representante" : "revendedora")};
  });
}

// SUGESTÃO DE REMARCAÇÃO para o próximo atendimento: a faixa vale pela QUANTIDADE de remarcações com multa (nunca soma de linhas).
function sugerirRemarcacao(lista, versao){
  var cls = classificarRemarcacoes(lista), cob = cls.filter(function(c){ return c.pesa; }), vez = cob.length;
  if(!vez) return {sugerida:false, vez:0, eventos:cls, motivo:""};
  var f = escadaDe(versao, vez), ult = cob[cob.length-1];
  return {sugerida:true, vez:vez, eventos:cls, referencia:ult.data, comissaoPct:f.comissaoPct, brindePct:f.brindePct,
    motivo:vez+"ª remarcação pedida pela revendedora"+(ult.data ? " em "+dataBr(ult.data) : "")};
}

// Junta tudo: o que o sistema SUGERE agora. itens = [{id, tipo, ...sugestão}]. "semPenalidades" = a tela inicial simples.
function sugerirPenalidades(d){
  var at = sugerirAtraso(d.vencimento, d.hoje, d.versao, d.extras), rem = sugerirRemarcacao(d.remarcacoes, d.versao), itens = [];
  if(at.sugerida) itens.push({id:"atraso:"+at.referencia, tipo:"atraso", referencia:at.referencia, motivo:at.motivo, dias:at.dias, prazo:at.prazo, comissaoPct:at.comissaoPct, brindePct:at.brindePct, tudo:at.tudo});
  if(rem.sugerida) itens.push({id:"remarcacao:"+rem.vez, tipo:"remarcacao", referencia:rem.referencia, motivo:rem.motivo, vez:rem.vez, comissaoPct:rem.comissaoPct, brindePct:rem.brindePct, tudo:false});
  return {itens:itens, semPenalidades:!itens.length, atraso:at, remarcacao:rem, semVencimento:!d.vencimento};
}

// Atalho para a tela: junta o que veio do servidor (rota /api/representante/multas: referencia = vencimento, remarcacoes.lista) com o que a representante já decidiu (kit.penalidades).
// Devolve {sugestoes, estado, vencimento}. Puro: a tela só guarda o estado quando ela decide ou toca em "Iniciar acerto".
function montarPenalidades(d){
  var hoje = d.hoje || (function(){ var t = new Date(); return t.getFullYear()+"-"+("0"+(t.getMonth()+1)).slice(-2)+"-"+("0"+t.getDate()).slice(-2); })();
  var rem = ((d.auto && d.auto.remarcacoes && d.auto.remarcacoes.lista) || []).map(function(c){ return {data:c.data, isenta:!!c.isenta, motivo:c.motivo || (c.autorizado ? "Autorizada por "+c.autorizado : "")}; });
  var vencimento = d.auto && d.auto.achou ? (d.auto.referencia||"") : "";
  var sugestoes = sugerirPenalidades({vencimento:vencimento, hoje:hoje, remarcacoes:rem, versao:d.versao, extras:d.extras});
  return {sugestoes:sugestoes, vencimento:vencimento, estado:reconciliar(d.estadoSalvo, sugestoes.itens, d.agora||0)};
}

// ───── DECISÃO DA REPRESENTANTE (estado guardado no kit: preAcerto.penalidades) ─────
// estado = {itens:[{id, tipo, sugerido:{...}, decisao:"pendente"|"confirmada"|"editada"|"naoAplicada", aplicado:{dias|vez}, por, em, justificativa}], historico:[{em, por, id, de, para, justificativa}]}
var VAZIO = {itens:[], historico:[]};
// Copia só o que muda (a lista, cada item e o histórico): as funções abaixo trocam campos do item, nunca o conteúdo de sugerido/aplicado.
function copia(o){ return Object.assign({}, o, {itens:(o.itens||[]).map(function(x){ return Object.assign({}, x); }), historico:(o.historico||[]).slice()}); }
function chaveDe(s){ return s.tipo==="atraso" ? {dias:s.dias} : {vez:s.vez}; }

// Alinha o estado com as sugestões de agora. Decisão já tomada fica. Se a sugestão MUDOU depois de confirmada, volta a pendente (nada muda sozinho na conta).
// Sugestão que deixou de existir e nunca foi decidida some; a que já foi decidida fica no histórico com o aviso.
function reconciliar(estado, sugeridas, agora){
  var est = copia(estado || VAZIO), mapa = {}; est.itens.forEach(function(x){ mapa[x.id] = x; });
  var ids = {};
  sugeridas.forEach(function(s){ ids[s.id] = true; var x = mapa[s.id];
    if(!x){ est.itens.push({id:s.id, tipo:s.tipo, sugerido:s, decisao:"pendente", aplicado:null, por:"", em:0, justificativa:""}); return; }
    var mudou = JSON.stringify(chaveDe(x.sugerido))!==JSON.stringify(chaveDe(s)) || x.sugerido.comissaoPct!==s.comissaoPct || x.sugerido.brindePct!==s.brindePct;
    if(mudou){ est.historico.push({em:agora||0, por:"sistema", id:s.id, de:descrever(x), para:"Nova sugestão do sistema", justificativa:"A sugestão mudou"}); x.sugerido = s; if(x.decisao==="confirmada") x.decisao = "pendente", x.aplicado = null; }
  });
  est.itens = est.itens.filter(function(x){ return ids[x.id] || x.decisao!=="pendente"; });
  return est;
}
function descrever(x){ return x.decisao==="pendente" ? "Sugerida" : x.decisao==="confirmada" ? "Confirmada" : x.decisao==="editada" ? "Editada" : "Não aplicada"; }

// decidir(estado, id, decisao, {aplicado, por, em, justificativa}). "confirmada" não pede justificativa. "editada" e "naoAplicada" pedem. Devolve {estado, erro}.
function decidir(estado, id, decisao, o){
  o = o || {}; var est = copia(estado || VAZIO), x = est.itens.find(function(i){ return i.id===id; });
  if(!x) return {estado:est, erro:"Penalidade não encontrada."};
  if(["confirmada", "editada", "naoAplicada", "pendente"].indexOf(decisao)<0) return {estado:est, erro:"Decisão inválida."};
  var just = String(o.justificativa||"").trim();
  // 06/12/2026 (diretoria): "Não aplicar" é um clique só, sem justificativa. O responsável, a data e a hora continuam gravados (por, em e histórico).
  // 06/12/2026 (diretoria, 2ª rodada): editar também não pede justificativa. Nenhuma ação da penalidade exige texto.
  if(decisao==="editada"){
    var ap = o.aplicado || {}, v = x.tipo==="atraso" ? ap.dias : ap.vez;
    if(!(v>=0) || v!==Math.floor(v)) return {estado:est, erro:"Informe um número inteiro."};
    if(v===(x.tipo==="atraso" ? x.sugerido.dias : x.sugerido.vez)) decisao = "confirmada";   // editar para o mesmo valor é confirmar
    else x.aplicado = x.tipo==="atraso" ? {dias:v} : {vez:v};
  }
  var antes = descrever(x);
  x.decisao = decisao; x.por = o.por||""; x.em = o.em||0; x.justificativa = just;
  if(decisao!=="editada") x.aplicado = decisao==="confirmada" ? chaveDe(x.sugerido) : null;
  est.historico.push({em:o.em||0, por:o.por||"", id:id, de:antes, para:descrever(x)+(decisao==="editada" ? " ("+(x.tipo==="atraso" ? x.aplicado.dias+" dias úteis" : x.aplicado.vez+" com multa")+")" : ""), justificativa:just});
  return {estado:est, erro:""};
}

// O QUE ENTRA NA CONTA: só confirmada ou editada. Pendente e não aplicada valem zero.
// Devolve o que o motor aceita: atrasoDias (form) e vez (p.vez). Percentuais saem do motor, nunca daqui.
function aplicadasParaConta(estado){
  var r = {atrasoDias:0, vez:0, pendentes:0};
  ((estado && estado.itens) || []).forEach(function(x){
    if(x.decisao==="pendente"){ r.pendentes++; return; }
    if(x.decisao==="naoAplicada") return;
    var ap = x.aplicado || chaveDe(x.sugerido);
    if(x.tipo==="atraso") r.atrasoDias = ap.dias||0; else r.vez = ap.vez||0;
  });
  return r;
}

// LINHA PARA O CONSOLIDADO (fiscalização da diretoria): tudo que foi sugerido, aplicado, alterado e retirado
function resumoParaConsolidado(estado){
  var its = (estado && estado.itens) || [], c = {sugeridas:its.length, confirmadas:0, editadas:0, retiradas:0, pendentes:0};
  its.forEach(function(x){ if(x.decisao==="confirmada") c.confirmadas++; else if(x.decisao==="editada") c.editadas++; else if(x.decisao==="naoAplicada") c.retiradas++; else c.pendentes++; });
  c.linhas = its.map(function(x){ var s = x.sugerido, ap = x.aplicado;
    return {tipo:x.tipo==="atraso" ? "Atraso" : "Remarcação", referencia:s.referencia, motivo:s.motivo, sugerido:x.tipo==="atraso" ? s.dias+" dias úteis" : s.vez+" com multa", aplicado:x.decisao==="pendente" ? "—" : x.decisao==="naoAplicada" ? "Nada" : x.tipo==="atraso" ? (ap||chaveDe(s)).dias+" dias úteis" : (ap||chaveDe(s)).vez+" com multa", situacao:descrever(x), por:x.por, em:x.em, justificativa:x.justificativa}; });
  return c;
}

export { PRAZO_PADRAO, prazoDe, efeitoDe, vencimentoDe, montarPenalidades, sugerirAtraso, classificarRemarcacoes, sugerirRemarcacao, sugerirPenalidades, reconciliar, decidir, aplicadasParaConta, resumoParaConsolidado, VAZIO };
