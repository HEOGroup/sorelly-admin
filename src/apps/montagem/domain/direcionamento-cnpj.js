// Sorelly Admin · montagem — domain/direcionamento-cnpj.js
// DIRECIONAMENTO AUTOMÁTICO PELO CNPJ DO LINK (Marcus, 05/12/2026). Função PURA, no mesmo formato de dpPlanoMaqUnica: devolve {ok, divisoes, ...} ou {ok:false, motivo}. Nada grava.
// Regra aprovada: acerto com Link de pagamento no CNPJ 59 (Serenity) e Pix aguardando direcionamento ⇒ o Pix vai para a conta do CNPJ 59 com o saldo MAIS NEGATIVO (saldo atualizado de Saldos das contas).
// 59 ligado em 05/12/2026; 34, 46 e 67 ligados no mesmo dia por ordem do Marcus (mesma regra: conta do mesmo CNPJ com o saldo mais negativo).
// Dois CNPJs diferentes entre os links do mesmo acerto = manual. Sem conta negativa ou sem saldo confiável = manual (não existe prioridade aprovada). Nunca mexe em Pix já direcionado ou pago.
import { dataReferencia, posicaoEm } from "@/apps/montagem/domain/saldos-contas";
import { contaTempVenceu } from "@/apps/montagem/domain/validade-conta";
import { contaEmpresaPix } from "@/apps/montagem/domain/elegibilidade-pix";   // 18/12/2026 (rodada 9): a mesma elegibilidade da seleção manual (os numerários vêm do mapa registrado por definirNumerariosPix)

var REGRAS_CNPJ = {"59":{ativa:true, nome:"Link CNPJ 59", aprovada:"2026-12-05"}, "34":{ativa:true, nome:"Link CNPJ 34", aprovada:"2026-12-05"}, "46":{ativa:true, nome:"Link CNPJ 46", aprovada:"2026-12-05"}, "67":{ativa:true, nome:"Link CNPJ 67", aprovada:"2026-12-05"}};
var norm = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim(); };
var r2 = function(n){ return Math.round(n*100)/100; };
var cnpjDoTexto = function(t){ var m = String(t||"").match(/CNPJ\s*(34|46|59|67)/i); return m ? m[1] : ""; };
// conta do atendimento interno vem com o rótulo do Pix ("LINK - SICREDI - SERENITY - 59"): mesma leitura de cnpjDoTexto de pix-regras.js
var cnpjDaLabel = function(t){ var s = String(t||"").toUpperCase(), m = s.match(/(?:^|[^0-9])(34|46|59|67)(?![0-9])/); return m ? m[1] : /AXIS/.test(s) ? "67" : /SERENITY/.test(s) ? "59" : ""; };
var diaLocal = function(ts){ var d = new Date(ts); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0"); };

// links do acerto e o CNPJ de cada um: (a) linhas de link do lançamento do pedido, com "CNPJ NN" na conta; (b) links pagos em Link de pagamento (solicitações) da mesma revendedora, ligados ao acerto pelo código ou pela data do acerto
function linksDoAcerto(s, p){
  var out = [], lf = (s.lancFin||[]).find(function(l){ return l.id==="LFR_P"+p.kitId || (p.internoId && l.internoId===p.internoId); });
  if(lf) (lf.linhas||[]).forEach(function(q){ if(q.forma!=="link" || q.isento) return; (q.partes||[]).forEach(function(pt){ var c = lf.internoId ? cnpjDaLabel(pt.descricao) : cnpjDoTexto(pt.descricao); out.push({origem:"lancamento", ref:lf.id+"|"+(q.pid||""), valor:Number(pt.valor)||0, cnpj:c}); }); });
  var lp = s.lp || {}, meios = {}; (lp.meios||[]).forEach(function(m){ meios[m.id] = m; });
  var nome = norm(p.revendedora || p.quem), dia = p.recebidoEm ? diaLocal(p.recebidoEm) : "";
  (lp.solicitacoes||[]).forEach(function(x){ if(x.status!=="pago" || norm(x.revendedora)!==nome) return;
    var ligado = (x.acertoId && x.acertoId===p.kitId) || (!x.acertoId && x.dataAcerto && dia && x.dataAcerto===dia);
    if(!ligado) return; var m = meios[x.meioId]; out.push({origem:"link-pagamento", ref:x.id, valor:Number(x.valor)||0, cnpj:m && m.cnpjId ? String(m.cnpjId) : cnpjDoTexto(x.meioId)}); });
  // (c) link que a representante mandou junto com o Pix (p.pagos, conta "LINK - SICREDI - SERENITY - 59"): 07/12/2026, caso Joyce/Jessica acerto 000495. Antes só (a) e (b) eram lidos e o Pix ficava na fila.
  // só pedido da representante: no atendimento interno o link já vem do lançamento (a), que é a fonte certa
  if(p.origem==="rep") (p.pagos||[]).forEach(function(g, i){ if(!g || g.forma!=="link" || !((Number(g.valor)||0)>0.004)) return; var c = String(g.cnpj||"").match(/(34|46|59|67)/); out.push({origem:"pedido", ref:(p.id||"")+"|pagos#"+i, valor:Number(g.valor)||0, cnpj:c ? c[1] : cnpjDaLabel(g.obs)}); });
  // o mesmo link pode aparecer nos dois lugares: conta uma vez só (pelo valor e CNPJ)
  var vistos = {}; return out.filter(function(x){ var k = x.cnpj+"|"+r2(x.valor); if(vistos[k]) return false; vistos[k] = 1; return true; });
}
// contas elegíveis do CNPJ com o saldo de hoje (mesma lista do seletor de contas do Direcionar: sem bloqueada, caixa nem rotativa)
function contasDoCnpj(s, cnpj, hojeIso){
  var sc = s.saldosContas; if(!sc) return []; var ref = dataReferencia(sc, hojeIso); if(!ref) return [];
  var out = []; posicaoEm(sc, ref).blocos.forEach(function(b){ if(String(b.id)!==String(cnpj)) return; b.contas.forEach(function(x){ if(!contaEmpresaPix(s, x.conta).ok) return; out.push({nome:x.conta.nome, saldo:typeof x.saldo==="number" ? r2(x.saldo) : null, lancado:x.lancado!==false}); }); });   // lancado (07/12/2026): false = a conta nunca teve saldo informado (o 0 é só ausência)
  return out;
}
function dpPlanoLinkCnpj(s, id, hojeIso){
  var dp = s.dp, p = dp ? (dp.pix||[]).find(function(x){ return x.id===id; }) : null;
  if(!p || p.origem!=="rep" || p.status!=="fila") return {ok:false, motivo:""};
  var cfg = Object.assign({}, dp.auto || {}); if(cfg.linkCnpj===false) return {ok:false, motivo:"Regra do link por CNPJ desligada"};
  var partes = ((p.partes||[]).length ? p.partes : [{forma:p.forma||"pix", valor:p.valor}]).filter(function(z){ return z.forma!=="desconto" && (Number(z.valor)||0)>0.004; });
  if(!partes.length || !partes.every(function(z){ return (z.forma||"pix")==="pix"; })) return {ok:false, motivo:""};   // só Pix: cartão e link seguem as outras regras
  if(((p.recebimentos||[]).filter(function(r){ return r && !r.estornado; })).length) return {ok:false, motivo:"Já tem pagamento recebido"};
  var links = linksDoAcerto(s, p); if(!links.length) return {ok:false, motivo:"Acerto sem link de pagamento"};
  if(links.some(function(l){ return !l.cnpj; })) return {ok:false, motivo:"Link sem CNPJ identificado"};
  var cnpjs = links.map(function(l){ return l.cnpj; }).filter(function(c, i, a){ return a.indexOf(c)===i; });
  if(cnpjs.length>1) return {ok:false, motivo:"Links de CNPJs diferentes ("+cnpjs.join(" e ")+"): direcionamento manual"};
  var cnpj = cnpjs[0], rg = REGRAS_CNPJ[cnpj]; if(!rg || !rg.ativa) return {ok:false, motivo:"Regra do CNPJ "+cnpj+" ainda não aprovada"};
  var d = ((s.cp && s.cp.destinos) || []).find(function(x){ return x.ativo!==false && x.tipo==="CNPJ" && String(x.cnpjId)===cnpj; });
  if(!d) return {ok:false, motivo:"Sem destino ativo para o CNPJ "+cnpj};
  var contas = contasDoCnpj(s, cnpj, hojeIso); if(!contas.length) return {ok:false, motivo:"Sem conta elegível do CNPJ "+cnpj};
  var comSaldo = contas.filter(function(c){ return c.saldo!==null; }); if(comSaldo.length<contas.length) return {ok:false, motivo:"Saldo de conta do CNPJ "+cnpj+" indisponível"};
  var neg = comSaldo.filter(function(c){ return c.saldo<0; }).sort(function(a, b){ return a.saldo-b.saldo; });
  if(!neg.length) return {ok:false, motivo:"Nenhuma conta do CNPJ "+cnpj+" está negativa: sem prioridade aprovada, direcionamento manual"};
  if(neg.length>1 && neg[0].saldo===neg[1].saldo) return {ok:false, motivo:"Empate de saldo entre contas do CNPJ "+cnpj};
  var esc = neg[0], link = links[0];
  return {ok:true, regra:"link-cnpj-"+cnpj, cnpj:cnpj, conta:esc.nome, saldo:esc.saldo, contasConsideradas:comSaldo, link:link, links:links,
    divisoes:partes.map(function(z, i){ return {destinoId:d.id, valor:r2(Number(z.valor)), regra:13, conta:esc.nome, via:"pix", parte:(z.id || "pix#"+i)}; }),
    texto:"Link CNPJ "+cnpj+" → "+esc.nome+" (saldo "+esc.saldo.toFixed(2).replace(".", ",")+")"};
}

// ── PIX DA REPRESENTANTE: UMA PORTA SÓ PARA AS REGRAS AUTOMÁTICAS (direção, 06/12/2026). Mesmo formato de dpPlanoLinkCnpj: {ok, divisoes, regra, texto} ou {ok:false, motivo}. Nada grava.
// Ordem: (1) representante desligada = fila; (2) LIMITE GERAL: Pix acima de R$ 1.500,00, ou Pix do mesmo acerto que somam mais que isso, = autorização humana (vale sobre tudo, também sobre conta fixa);
// (3) acerto com cartão na Getnet da Sorelly + conta fixa da Getnet ligada = conta fixa da Getnet; (4) acerto com maquininha ou link de UM CNPJ = conta do mesmo CNPJ (a fixa da representante, se ela for desse CNPJ e a regra dela for "Conta fixa"; senão a mais negativa);
// (5) acerto só com Pix = conta do Pix exclusivo da representante (dp.contasRepExtra[rep].temp, com a validade de domain/validade-conta.js). Conta de terceiro (prestador, fornecedor, representante) nunca é automática.
// Sem regra válida, com conflito ou com dado faltando: o pedido fica na fila do Direcionar. Nunca mexe em Pix já direcionado ou pago. Direcionar NÃO é confirmar recebimento.
var LIMITE_PIX_AUTO = 1500;
var nomeRep = function(t){ return norm(String(t||"").replace(/^Representante\s+/i, "")); };
var mesmaRep = function(a, b){ a = nomeRep(a); b = nomeRep(b); return !!a && !!b && (a===b || a.indexOf(b+" ")===0 || b.indexOf(a+" ")===0); };
var brl = function(v){ return "R$ "+Number(v).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); };
// configuração da representante: {chave, fixaId, extra}
function cfgDaRep(dp, rep){
  var cr = (dp && dp.contasRep) || {}, cx = (dp && dp.contasRepExtra) || {};
  var k = Object.keys(cr).concat(Object.keys(cx)).filter(function(q){ return mesmaRep(q, rep); })[0] || "";
  return {chave:k, fixaId:k ? cr[k] || "" : "", extra:(k && cx[k]) || {}};
}
var repLigada = function(dp, rep){ return cfgDaRep(dp, rep).extra.desligada!==true; };
var partesPix = function(p){ return ((p.partes||[]).length ? p.partes : [{forma:p.forma||"pix", valor:p.valor}]).filter(function(z){ return z.forma!=="desconto" && (Number(z.valor)||0)>0.004; }); };
var temCartao = function(p){ return partesPix(p).some(function(z){ return z.forma==="maquininha"; }); };
// maquininhas ativas da representante com CNPJ (Link de pagamento › vínculos): mesma leitura de dpMaqsDaRep, sem importar o motor (evita import em círculo)
function maqsAtivasDaRep(lp, rep){
  if(!lp) return []; var ids = [];
  (lp.vinculos||[]).forEach(function(v){ if(v.maquininhaId && mesmaRep(v.representante, rep) && ids.indexOf(v.maquininhaId)<0) ids.push(v.maquininhaId); });
  return ids.map(function(id){ var m = (lp.meios||[]).find(function(x){ return x.id===id; }); if(!m || m.ativo===false) return null; var q = String(m.cnpjId||"").match(/(34|46|59|67)/); return {id:id, nome:m.nome||"Maquininha", cnpj:q ? q[1] : ""}; }).filter(Boolean);
}
// maquininha, link e Getnet do MESMO acerto: {cnpjs:[..], origem:"link"|"maquininha"|"", getnet, erro, links}
function equipamentosDoAcerto(s, p){
  var dp = s.dp || {}, dests = (s.cp && s.cp.destinos) || [], links = linksDoAcerto(s, p), cnpjs = [], getnet = false, erro = "", origem = "", temMaq = false;
  var poe = function(c, o){ if(cnpjs.indexOf(c)<0) cnpjs.push(c); if(!origem) origem = o; if(o==="maquininha") temMaq = true; };
  links.forEach(function(l){ if(!l.cnpj) erro = erro || "Link sem CNPJ identificado"; else poe(l.cnpj, "link"); });
  // cartão do acerto: outro pedido de cartão do mesmo acerto, ou cartão já lançado no acerto (contexto que a representante mandou)
  var cartoes = (dp.pix||[]).filter(function(x){ return x.id!==p.id && x.origem==="rep" && p.kitId && x.kitId===p.kitId && x.status!=="cancelado" && temCartao(x); });
  var soCtx = !cartoes.length && (p.pagos||[]).some(function(g){ return g.forma==="credito" || g.forma==="getnet" || g.forma==="debito" || g.forma==="maquininha"; });
  var semDestino = soCtx;
  cartoes.forEach(function(x){
    var ds = x.status==="fila" ? [] : (x.divisoes||[]).map(function(d){ return dests.find(function(z){ return z.id===d.destinoId; }); }).filter(Boolean);
    if(!ds.length){ semDestino = true; return; }
    ds.forEach(function(d){ if(d.tipo==="CNPJ" && d.cnpjId) poe(String(d.cnpjId), "maquininha"); else if(/getnet|pontual/i.test(d.nome||"")) getnet = true; else erro = erro || "Cartão do acerto em conta sem CNPJ: direcionamento manual"; }); });
  if(semDestino){   // cartão ainda sem destino: vale a maquininha da representante, se for uma só; sem maquininha própria, o cartão passa na Getnet da Sorelly
    var ms = maqsAtivasDaRep(s.lp, p.repOrigem);
    if(!ms.length) getnet = true; else if(ms.length>1) erro = erro || "Representante com "+ms.length+" maquininhas ativas: direcionamento manual"; else if(!ms[0].cnpj) erro = erro || "Maquininha sem CNPJ cadastrado"; else poe(ms[0].cnpj, "maquininha"); }
  return {cnpjs:cnpjs, origem:origem, getnet:getnet, erro:erro, links:links, temMaq:temMaq};
}
// Pix já direcionados a cada conta do CNPJ e ainda sem recebimento (entram na conta do saldo: o que já vai chegar não conta como buraco)
function pendentesDoCnpj(s, destinoId){
  var out = {}; (((s.dp || {}).pix) || []).forEach(function(x){ if(x.status!=="direcionado" || ((x.recebimentos||[]).filter(function(r){ return r && !r.estornado && !r.estornadoEm; })).length) return;
    (x.divisoes||[]).forEach(function(d){ if(d.destinoId===destinoId && d.conta && (d.via||"pix")==="pix") out[d.conta] = r2((out[d.conta]||0)+(Number(d.valor)||0)); }); });
  return out;
}
// conta fixa da Getnet: a escolhida na tela (dp.auto.getnetDestino) ou, sem escolha, o Itaú Marco PJ do cadastro de destinos
function destinoGetnet(s){
  var g = ((s.dp || {}).auto || {}).getnetDestino || {}, dests = (s.cp && s.cp.destinos) || [];
  var d = g.destinoId ? dests.find(function(x){ return x.id===g.destinoId && x.ativo!==false; }) : dests.find(function(x){ var n = norm(x.nome); return x.ativo!==false && n.indexOf("itau")>=0 && n.indexOf("marco")>=0 && n.indexOf("pj")>=0; });
  return d ? {destino:d, conta:g.destinoId ? g.conta || "" : ""} : null;
}
// conta do CNPJ com o saldo MAIS NEGATIVO (saldo de hoje + Pix já direcionados e ainda sem recebimento). Mesma escolha para representante e atendimento interno.
function maisNegativaDoCnpj(s, cnpj, destinoId, contas){
  if(!contas.length) return {ok:false, motivo:"Sem conta elegível do CNPJ "+cnpj+" (saldo de hoje não lançado)"};
  var comSaldo = contas.filter(function(c){ return c.saldo!==null; }); if(comSaldo.length<contas.length) return {ok:false, motivo:"Saldo de conta do CNPJ "+cnpj+" indisponível"};
  var pend = pendentesDoCnpj(s, destinoId), ef = comSaldo.map(function(c){ return {nome:c.nome, saldo:c.saldo, efetivo:r2(c.saldo+(pend[c.nome]||0))}; });
  var neg = ef.filter(function(c){ return c.efetivo<0; }).sort(function(a, b){ return a.efetivo-b.efetivo; });
  if(!neg.length) return {ok:false, motivo:"Nenhuma conta do CNPJ "+cnpj+" está negativa: sem prioridade aprovada, direcionamento manual"};
  if(neg.length>1 && neg[0].efetivo===neg[1].efetivo) return {ok:false, motivo:"Empate de saldo entre contas do CNPJ "+cnpj};
  return {ok:true, conta:neg[0], pend:pend, ef:ef};
}
var ehTerceiro = function(d){ return !!d && (d.tipo==="PRESTADOR" || d.tipo==="FORNECEDOR" || d.tipo==="REPRESENTANTE"); };
function dpPlanoPixRep(s, id, hojeIso, agoraMs){
  var dp = s.dp, p = dp ? (dp.pix||[]).find(function(x){ return x.id===id; }) : null;
  if(!p || p.origem!=="rep" || p.status!=="fila") return {ok:false, motivo:""};
  var partes = partesPix(p);
  if(!partes.length || !partes.every(function(z){ return (z.forma||"pix")==="pix"; })) return {ok:false, motivo:""};   // só Pix: cartão e link seguem as outras regras
  if(((p.recebimentos||[]).filter(function(r){ return r && !r.estornado; })).length) return {ok:false, motivo:"Já tem pagamento recebido"};
  var cfg = dp.auto || {}, cr = cfgDaRep(dp, p.repOrigem), rep = p.repOrigem || "representante";
  if(cr.extra.desligada===true) return {ok:false, motivo:"Regras automáticas desligadas para "+rep};
  // (2) limite geral: prevalece sobre todas as automações
  var total = r2(partes.reduce(function(t, z){ return t+Number(z.valor); }, 0));
  if(total>LIMITE_PIX_AUTO+0.004) return {ok:false, limite:true, motivo:"Pix acima de "+brl(LIMITE_PIX_AUTO)+": autorização humana obrigatória"};
  var somaAc = r2((dp.pix||[]).filter(function(x){ return x.origem==="rep" && p.kitId && x.kitId===p.kitId && x.status!=="cancelado"; }).reduce(function(t, x){ return t+partesPix(x).filter(function(z){ return (z.forma||"pix")==="pix"; }).reduce(function(q, z){ return q+Number(z.valor); }, 0); }, 0));
  if(somaAc>LIMITE_PIX_AUTO+0.004) return {ok:false, limite:true, motivo:"Os Pix deste acerto somam "+brl(somaAc)+", acima de "+brl(LIMITE_PIX_AUTO)+": autorização humana obrigatória"};
  var dests = (s.cp && s.cp.destinos) || [];
  var monta = function(d, conta, regra, texto, mais){ return Object.assign({ok:true, regra:regra, conta:conta || "", texto:texto, origemRegra:mais.origemRegra,
    divisoes:partes.map(function(z, i){ return {destinoId:d.id, valor:r2(Number(z.valor)), regra:mais.n, conta:conta || "", via:"pix", parte:(z.id || "pix#"+i)}; })}, mais.extra || {}); };
  var eq = equipamentosDoAcerto(s, p);
  if(eq.erro) return {ok:false, motivo:eq.erro};
  // (3) Getnet da Sorelly
  if(eq.getnet){
    if(cfg.getnetFixa===true){ var g = destinoGetnet(s); if(!g) return {ok:false, motivo:"Conta fixa da Getnet sem destino ativo no cadastro"};
      return monta(g.destino, g.conta, "getnet-fixa", "Conta fixa Getnet → "+g.destino.nome+(g.conta ? " · "+g.conta : ""), {n:11, origemRegra:"getnet"}); }
    if(!eq.cnpjs.length) return {ok:false, motivo:"Acerto com cartão na Getnet e conta fixa da Getnet desligada: direcionamento manual"};
  }
  // (4) Pix associado à maquininha ou ao link do mesmo acerto
  if(eq.cnpjs.length){
    if(cfg.linkCnpj===false) return {ok:false, motivo:"Regra do Pix associado à maquininha ou link desligada"};
    if(eq.cnpjs.length>1) return {ok:false, motivo:"Maquininha e link de CNPJs diferentes ("+eq.cnpjs.join(" e ")+"): direcionamento manual"};
    var cnpj = eq.cnpjs[0], rg = REGRAS_CNPJ[cnpj]; if(!rg || !rg.ativa) return {ok:false, motivo:"Regra do CNPJ "+cnpj+" ainda não aprovada"};
    var d = dests.find(function(x){ return x.ativo!==false && x.tipo==="CNPJ" && String(x.cnpjId)===cnpj; });
    if(!d) return {ok:false, motivo:"Sem destino ativo para o CNPJ "+cnpj};
    var deOnde = eq.origem==="maquininha" ? "Maquininha" : "Link", contas = contasDoCnpj(s, cnpj, hojeIso);
    if(cr.extra.pixAssoc==="fixa" && cr.fixaId===d.id && cr.extra.conta){   // conta fixa da representante, do MESMO CNPJ
      if(contas.length && !contas.some(function(c){ return c.nome===cr.extra.conta; })) return {ok:false, motivo:"Conta fixa de "+rep+" bloqueada ou inelegível: direcionamento manual"};
      return monta(d, cr.extra.conta, "conta-fixa-cnpj-"+cnpj, deOnde+" CNPJ "+cnpj+" → conta fixa "+cr.extra.conta, {n:11, origemRegra:eq.origem, extra:{cnpj:cnpj, link:eq.links[0] || null}}); }
    var esc = maisNegativaDoCnpj(s, cnpj, d.id, contas); if(!esc.ok) return esc;
    var neg = [esc.conta], pend = esc.pend, ef = esc.ef;
    return monta(d, neg[0].nome, (eq.origem==="maquininha" ? "maquininha-cnpj-" : "link-cnpj-")+cnpj, deOnde+" CNPJ "+cnpj+" → "+neg[0].nome+" (saldo "+neg[0].saldo.toFixed(2).replace(".", ",")+")",
      {n:13, origemRegra:eq.origem, extra:{cnpj:cnpj, saldo:neg[0].saldo, pendente:pend[neg[0].nome]||0, contasConsideradas:ef, link:eq.links[0] || null, links:eq.links}});
  }
  // (5) Pix exclusivo: acerto sem maquininha e sem link
  if(cfg.pixExclusivo===false) return {ok:false, motivo:"Regra do Pix exclusivo desligada"};
  var t = cr.extra.temp;
  if(!t || !t.destinoId) return {ok:false, motivo:"Sem conta de Pix exclusivo para "+rep};
  if(contaTempVenceu(t, agoraMs)) return {ok:false, motivo:"Conta de Pix exclusivo de "+rep+" venceu"};
  var dx = dests.find(function(x){ return x.id===t.destinoId && x.ativo!==false; });
  if(!dx) return {ok:false, motivo:"Conta de Pix exclusivo de "+rep+" inativa no cadastro"};
  if(ehTerceiro(dx)) return {ok:false, motivo:"Conta de Pix exclusivo de "+rep+" é de terceiro: direcionamento manual"};
  if(dx.tipo==="CNPJ" && t.conta){ var cs = contasDoCnpj(s, String(dx.cnpjId), hojeIso); if(cs.length && !cs.some(function(c){ return c.nome===t.conta; })) return {ok:false, motivo:"Conta de Pix exclusivo de "+rep+" bloqueada ou inelegível: direcionamento manual"}; }
  return monta(dx, t.conta || "", "pix-exclusivo", "Pix exclusivo de "+rep+" → "+dx.nome+(t.conta ? " · "+t.conta : ""), {n:11, origemRegra:"exclusivo", extra:{cnpj:dx.tipo==="CNPJ" ? String(dx.cnpjId) : ""}});
}
// ── REGRAS NA CHEGADA, 1ª ETAPA (direção, 07/12/2026): o SERVIDOR aplica só a regra do Pix associado ao link ou à maquininha de UM CNPJ, para representante E atendimento interno.
// Nada de Pix exclusivo, Getnet fixa, prestador ou conta fixa nova: o que não for link/maquininha de um CNPJ fica na fila para uma pessoa. Mesmo formato {ok, divisoes, texto} ou {ok:false, motivo}. Nada grava.
// Complemento (outro Pix do MESMO acerto já direcionado a UMA conta só, do mesmo CNPJ e ainda elegível) herda essa conta; com duas contas diferentes, vale a mais negativa.
var FORMAS_CARTAO = ["credito", "debito", "maquininha", "cartao", "getnet"];
var LIMITE_DINHEIRO_PCT = 70, LIMITE_DINHEIRO_TOTAL = 3000;   // exceção aprovada do atendimento interno (pix-regras.js, ex_dinheiro_grande): muito dinheiro e valor alto = perguntar à empresa
function lfDoInterno(s, p){ return (s.lancFin||[]).find(function(l){ return p.internoId && l.internoId===p.internoId; }) || null; }
function equipamentosInterno(s, p){
  var links = linksDoAcerto(s, p), cnpjs = [], erro = "", origem = "", getnet = false;
  var poe = function(c, o){ if(cnpjs.indexOf(c)<0) cnpjs.push(c); if(!origem) origem = o; };
  links.forEach(function(l){ if(!l.cnpj) erro = erro || "Link sem CNPJ identificado"; else poe(l.cnpj, "link"); });
  var lf = lfDoInterno(s, p);
  if(lf) (lf.linhas||[]).forEach(function(q){ if(FORMAS_CARTAO.indexOf(q.forma)<0 || q.isento) return; (q.partes||[]).forEach(function(pt){ var c = cnpjDaLabel(pt.descricao);
    if(c) poe(c, "maquininha"); else if(/getnet|pontual/i.test(pt.descricao||"") || q.forma==="getnet") getnet = true; else erro = erro || "Cartão do acerto sem CNPJ identificado: direcionamento manual"; }); });
  return {cnpjs:cnpjs, origem:origem, getnet:getnet, erro:erro, links:links};
}
// conta herdada do Pix anterior do mesmo acerto: {conta} quando é UMA só, do destino do CNPJ e ainda elegível; senão null
function contaHerdada(s, p, destinoId, contas){
  var irmaos = ((s.dp && s.dp.pix) || []).filter(function(x){ return x.id!==p.id && x.status==="direcionado" && ((p.internoId && x.internoId===p.internoId) || (!p.internoId && p.kitId && x.kitId===p.kitId)); });
  var ks = {}; irmaos.forEach(function(x){ (x.divisoes||[]).forEach(function(d){ if((d.via||"pix")==="pix" && (Number(d.valor)||0)>0.004) ks[d.destinoId+"|"+(d.conta||"")] = {destinoId:d.destinoId, conta:d.conta||""}; }); });
  var l = Object.keys(ks).map(function(k){ return ks[k]; }); if(l.length!==1) return null;
  var h = l[0]; if(h.destinoId!==destinoId || !h.conta || !contas.some(function(c){ return c.nome===h.conta; })) return null;
  return h;
}
function dpPlanoChegada(s, id, hojeIso, agoraMs){
  var dp = s.dp, p = dp ? (dp.pix||[]).find(function(x){ return x.id===id; }) : null;
  if(!p || p.status!=="fila" || (p.origem!=="rep" && p.origem!=="interno")) return {ok:false, motivo:""};
  var partes = partesPix(p);
  if(!partes.length || !partes.every(function(z){ return (z.forma||"pix")==="pix"; })) return {ok:false, motivo:""};   // só Pix
  if(((p.recebimentos||[]).filter(function(r){ return r && !r.estornado; })).length) return {ok:false, motivo:"Já tem pagamento recebido"};
  var dests = (s.cp && s.cp.destinos) || [], pl, cnpj, d, contas, eq;
  if(p.origem==="rep"){
    pl = dpPlanoPixRep(s, id, hojeIso, agoraMs); if(!pl.ok) return pl;
    if(pl.origemRegra!=="link" && pl.origemRegra!=="maquininha") return {ok:false, motivo:"Regra fora da 1ª etapa ("+pl.regra+"): direcionamento manual"};
    cnpj = pl.cnpj; d = dests.find(function(x){ return x.id===(pl.divisoes[0] || {}).destinoId; }); contas = contasDoCnpj(s, cnpj, hojeIso);
    // conta fixa da representante NÃO passa à frente da mais negativa do CNPJ (direção, 07/12/2026: "nenhuma regra antiga ou conta fixa deve sobrepor essa prioridade")
    if(!/^(link|maquininha)-cnpj-/.test(pl.regra)){ if(!d) return {ok:false, motivo:"Sem destino ativo para o CNPJ "+cnpj};
      var ef = maisNegativaDoCnpj(s, cnpj, d.id, contas); if(!ef.ok) return ef;
      pl = Object.assign({}, pl, {regra:(pl.origemRegra==="maquininha" ? "maquininha-cnpj-" : "link-cnpj-")+cnpj, conta:ef.conta.nome, saldo:ef.conta.saldo, contasConsideradas:ef.ef,
        texto:(pl.origemRegra==="maquininha" ? "Maquininha" : "Link")+" CNPJ "+cnpj+" → "+ef.conta.nome+" (saldo "+ef.conta.saldo.toFixed(2).replace(".", ",")+")",
        divisoes:partes.map(function(z, i){ return {destinoId:d.id, valor:r2(Number(z.valor)), regra:13, conta:ef.conta.nome, via:"pix", parte:(z.id || "pix#"+i)}; })}); }
  } else {
    if(((dp.auto || {}).linkCnpj)===false) return {ok:false, motivo:"Regra do Pix associado à maquininha ou link desligada"};
    var somaAc = r2((dp.pix||[]).filter(function(x){ return x.origem==="interno" && x.internoId===p.internoId && x.status!=="cancelado"; }).reduce(function(t, x){ return t+partesPix(x).filter(function(z){ return (z.forma||"pix")==="pix"; }).reduce(function(q, z){ return q+Number(z.valor); }, 0); }, 0));
    if(somaAc>=LIMITE_PIX_AUTO-0.004) return {ok:false, limite:true, motivo:"Pix do acerto somam "+brl(somaAc)+" (a partir de "+brl(LIMITE_PIX_AUTO)+"): autorização humana obrigatória"};
    var lf = lfDoInterno(s, p), tot = 0, din = 0; if(lf) (lf.linhas||[]).forEach(function(q){ if(q.isento) return; var v = Number(q.valor)||0; tot += v; if(q.forma==="dinheiro") din += v; });
    if(tot>=LIMITE_DINHEIRO_TOTAL-0.004 && din*100>=LIMITE_DINHEIRO_PCT*tot) return {ok:false, motivo:"Muito dinheiro e valor alto: perguntar à empresa"};
    eq = equipamentosInterno(s, p);
    if(eq.erro) return {ok:false, motivo:eq.erro};
    if(!eq.cnpjs.length) return {ok:false, motivo:eq.getnet ? "Cartão na Getnet: direcionamento manual" : "Acerto sem link nem maquininha: fora da 1ª etapa"};
    if(eq.getnet) return {ok:false, motivo:"Cartão na Getnet e link ou maquininha de CNPJ no mesmo acerto: direcionamento manual"};
    if(eq.cnpjs.length>1) return {ok:false, motivo:"Maquininha e link de CNPJs diferentes ("+eq.cnpjs.join(" e ")+"): direcionamento manual"};
    cnpj = eq.cnpjs[0]; var rg = REGRAS_CNPJ[cnpj]; if(!rg || !rg.ativa) return {ok:false, motivo:"Regra do CNPJ "+cnpj+" ainda não aprovada"};
    d = dests.find(function(x){ return x.ativo!==false && x.tipo==="CNPJ" && String(x.cnpjId)===cnpj; });
    if(!d) return {ok:false, motivo:"Sem destino ativo para o CNPJ "+cnpj};
    contas = contasDoCnpj(s, cnpj, hojeIso);
    var esc = maisNegativaDoCnpj(s, cnpj, d.id, contas), deOnde = eq.origem==="maquininha" ? "Maquininha" : "Link";
    pl = esc.ok ? {ok:true, regra:(eq.origem==="maquininha" ? "maquininha-cnpj-" : "link-cnpj-")+cnpj, conta:esc.conta.nome, saldo:esc.conta.saldo, cnpj:cnpj, origemRegra:eq.origem, contasConsideradas:esc.ef, link:eq.links[0] || null, links:eq.links,
      texto:deOnde+" CNPJ "+cnpj+" → "+esc.conta.nome+" (saldo "+esc.conta.saldo.toFixed(2).replace(".", ",")+")",
      divisoes:partes.map(function(z, i){ return {destinoId:d.id, valor:r2(Number(z.valor)), regra:13, conta:esc.conta.nome, via:"pix", parte:(z.id || "pix#"+i)}; })} : esc;
    if(!pl.ok) return pl;
  }
  // complemento: herda a conta do Pix anterior do mesmo acerto, no lugar da mais negativa (só depois de todas as travas acima passarem)
  var h = d ? contaHerdada(s, p, d.id, contas) : null;
  if(h) return Object.assign({}, pl, { regra:"complemento-cnpj-"+cnpj, conta:h.conta, herdada:true, saldo:undefined,
    texto:"Complemento do acerto → "+h.conta+" (mesma conta do Pix anterior, CNPJ "+cnpj+")",
    divisoes:partes.map(function(z, i){ return {destinoId:d.id, valor:r2(Number(z.valor)), regra:13, conta:h.conta, via:"pix", parte:(z.id || "pix#"+i)}; })});
  return pl;
}
export { dpPlanoChegada, equipamentosInterno, contaHerdada };
export { REGRAS_CNPJ, LIMITE_PIX_AUTO, linksDoAcerto, contasDoCnpj, dpPlanoLinkCnpj, dpPlanoPixRep, equipamentosDoAcerto, cfgDaRep, repLigada, destinoGetnet, mesmaRep, partesPix };
