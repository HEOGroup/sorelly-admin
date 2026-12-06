// Sorelly Admin · montagem — domain/direcionamento-cnpj.js
// DIRECIONAMENTO AUTOMÁTICO PELO CNPJ DO LINK (Marcus, 05/12/2026). Função PURA, no mesmo formato de dpPlanoMaqUnica: devolve {ok, divisoes, ...} ou {ok:false, motivo}. Nada grava.
// Regra aprovada: acerto com Link de pagamento no CNPJ 59 (Serenity) e Pix aguardando direcionamento ⇒ o Pix vai para a conta do CNPJ 59 com o saldo MAIS NEGATIVO (saldo atualizado de Saldos das contas).
// 59 ligado em 05/12/2026; 34, 46 e 67 ligados no mesmo dia por ordem do Marcus (mesma regra: conta do mesmo CNPJ com o saldo mais negativo).
// Dois CNPJs diferentes entre os links do mesmo acerto = manual. Sem conta negativa ou sem saldo confiável = manual (não existe prioridade aprovada). Nunca mexe em Pix já direcionado ou pago.
import { dataReferencia, posicaoEm } from "@/apps/montagem/domain/saldos-contas";

var REGRAS_CNPJ = {"59":{ativa:true, nome:"Link CNPJ 59", aprovada:"2026-12-05"}, "34":{ativa:true, nome:"Link CNPJ 34", aprovada:"2026-12-05"}, "46":{ativa:true, nome:"Link CNPJ 46", aprovada:"2026-12-05"}, "67":{ativa:true, nome:"Link CNPJ 67", aprovada:"2026-12-05"}};
var norm = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim(); };
var r2 = function(n){ return Math.round(n*100)/100; };
var cnpjDoTexto = function(t){ var m = String(t||"").match(/CNPJ\s*(34|46|59|67)/i); return m ? m[1] : ""; };
var rotativo = function(n){ return /rotativo/i.test(String(n||"")); };
var diaLocal = function(ts){ var d = new Date(ts); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0"); };

// links do acerto e o CNPJ de cada um: (a) linhas de link do lançamento do pedido, com "CNPJ NN" na conta; (b) links pagos em Link de pagamento (solicitações) da mesma revendedora, ligados ao acerto pelo código ou pela data do acerto
function linksDoAcerto(s, p){
  var out = [], lf = (s.lancFin||[]).find(function(l){ return l.id==="LFR_P"+p.kitId || (p.internoId && l.internoId===p.internoId); });
  if(lf) (lf.linhas||[]).forEach(function(q){ if(q.forma!=="link" || q.isento) return; (q.partes||[]).forEach(function(pt){ var c = cnpjDoTexto(pt.descricao); out.push({origem:"lancamento", ref:lf.id+"|"+(q.pid||""), valor:Number(pt.valor)||0, cnpj:c}); }); });
  var lp = s.lp || {}, meios = {}; (lp.meios||[]).forEach(function(m){ meios[m.id] = m; });
  var nome = norm(p.revendedora || p.quem), dia = p.recebidoEm ? diaLocal(p.recebidoEm) : "";
  (lp.solicitacoes||[]).forEach(function(x){ if(x.status!=="pago" || norm(x.revendedora)!==nome) return;
    var ligado = (x.acertoId && x.acertoId===p.kitId) || (!x.acertoId && x.dataAcerto && dia && x.dataAcerto===dia);
    if(!ligado) return; var m = meios[x.meioId]; out.push({origem:"link-pagamento", ref:x.id, valor:Number(x.valor)||0, cnpj:m && m.cnpjId ? String(m.cnpjId) : cnpjDoTexto(x.meioId)}); });
  // o mesmo link pode aparecer nos dois lugares: conta uma vez só (pelo valor e CNPJ)
  var vistos = {}; return out.filter(function(x){ var k = x.cnpj+"|"+r2(x.valor); if(vistos[k]) return false; vistos[k] = 1; return true; });
}
// contas elegíveis do CNPJ com o saldo de hoje (mesma lista do seletor de contas do Direcionar: sem bloqueada, caixa nem rotativa)
function contasDoCnpj(s, cnpj, hojeIso){
  var sc = s.saldosContas; if(!sc) return []; var ref = dataReferencia(sc, hojeIso); if(!ref) return [];
  var out = []; posicaoEm(sc, ref).blocos.forEach(function(b){ if(String(b.id)!==String(cnpj)) return; b.contas.forEach(function(x){ if(x.conta.bloqueada || x.conta.tipo==="CAIXA" || rotativo(x.conta.nome)) return; out.push({nome:x.conta.nome, saldo:typeof x.saldo==="number" ? r2(x.saldo) : null}); }); });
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
export { REGRAS_CNPJ, linksDoAcerto, contasDoCnpj, dpPlanoLinkCnpj };
