// Sorelly Admin · montagem — domain/pf-negociacao.js
// Linhas de UMA negociação (data de pagamento de um fornecedor), sem tela: a Conferência de pagamentos (pages/pf/Lancamentos.js) e a página
// externa do fornecedor (src/server/negociacao-externa.js, 08/12/2026) usam a MESMA conta. Só de exibição: nada muda no banco.
import { cartoesLancamento, filtrarLancamentos, FORMAS, janelaPorChave, janelasDoForn, origemSaldoTxt, pixVale } from "@/apps/montagem/domain/pf";
import { nomeJanela } from "@/apps/montagem/domain/pf-mes";

var r2 = function(x){ return Math.round(x*100)/100; };

// Pix que passou do total de uma data e foi cobrir a seguinte (as linhas "Crédito" automáticas): a divisão sai em cima do ÚLTIMO Pix da data de origem (o que atravessou o total).
// Origem e destino calculam igual, então os dois lados mostram o mesmo Pix cortado em partes (Marcus, 21/11/2026)
function repartirPix(pf, chave){
  var todos = pf.lancamentos.filter(function(l){ return l.chave===chave; });
  // Pix preso à data (fixaData, 18/12/2026) fica no começo: o corte começa do fim, então ele é o último a ser cortado e aparece inteiro
  var reais = todos.filter(function(l){ return !l.auto && l.valor>0 && pixVale(l); }).sort(function(a, b){ return (b.fixaData ? 1 : 0)-(a.fixaData ? 1 : 0) || String(a.data).localeCompare(String(b.data)) || a.id-b.id; });
  var resta = {}; reais.forEach(function(l){ resta[l.id] = l.valor; });
  var saidas = todos.filter(function(l){ return l.auto && l.paraChave && l.valor<0; }).sort(function(a, b){ return String(a.paraChave).localeCompare(String(b.paraChave)); });
  var partes = [], sobra = {};
  saidas.forEach(function(s){
    var rest = r2(-s.valor);
    for(var i = reais.length-1; i>=0 && rest>0.004; i--){
      var l = reais[i], t = Math.min(rest, resta[l.id]); if(t<=0.004) continue;
      resta[l.id] = r2(resta[l.id]-t); rest = r2(rest-t); partes.push({l:l, par:s.par, para:s.paraChave, valor:t});
    }
    if(rest>0.004) sobra[s.par] = rest;   // sem Pix para cortar (ex.: veio de desconto): continua como linha de crédito
  });
  return {partes:partes, sobra:sobra, resta:resta};
}

// Pix de uma negociação, já cortados e unidos: [{id, l, valor, parte, k, n, uniLancs}]. k/n = "parte k de n" do Pix (n>=2 mostra no nome).
// pixDp = Pix do Direcionar ({id, uni:{gid}}): Pix unificado (uni.gid) vira UMA linha com a soma e um comprovante (Marcus, 08/12/2026, Nisis/Bruna R$ 655,95)
function linhasPixCiclo(pf, cd, pixDp){
  var res = filtrarLancamentos(cd.lancs, {}), minha = repartirPix(pf, cd.chave), cacheOrig = {}, out = [];
  res.lista.forEach(function(l){
    if(l.auto && l.paraChave && l.valor<0){   // saiu daqui para outra data: o Pix cortado já aparece lá; só sobra a linha se não havia Pix para cortar
      var sb = minha.sobra[l.par]; if(sb) out.push({id:String(l.id), l:l, valor:-sb}); return; }
    if(l.auto && l.deChave && l.valor>0){   // veio de outra data: mostra as partes do Pix de lá
      var orig = cacheOrig[l.deChave] || (cacheOrig[l.deChave] = repartirPix(pf, l.deChave));
      orig.partes.filter(function(x){ return x.par===l.par; }).forEach(function(x){
        var mesmas = orig.partes.filter(function(z){ return z.l===x.l; }), sobrou = orig.resta[x.l.id]>0.004;
        out.push({id:"p"+x.l.id+"-"+l.par, l:x.l, valor:x.valor, parte:true, k:(sobrou ? 2 : 1)+mesmas.indexOf(x), n:mesmas.length+(sobrou ? 1 : 0)}); });
      var sv = orig.sobra[l.par]; if(sv) out.push({id:String(l.id), l:l, valor:sv});
      return; }
    var mp = minha.partes.filter(function(x){ return x.l===l; }), ficou = minha.resta[l.id]!=null ? minha.resta[l.id] : l.valor;
    if(mp.length && ficou<=0.004) return;   // o Pix inteiro foi para outra data: aparece lá
    out.push({id:String(l.id), l:l, valor:ficou, k:1, n:mp.length+1});
  });
  var visto = {}, dp = pixDp || [];
  var gidDe = function(l){ var id = l && !l.auto && l.origemPix ? String(l.origemPix).split("#")[0] : "", z = id ? dp.find(function(y){ return y.id===id; }) : null; return z && z.uni && z.uni.gid ? z.uni.gid : ""; };
  for(var u = 0; u<out.length; u++){ var g = out[u].parte ? "" : gidDe(out[u].l); if(!g) continue;
    if(visto[g]==null){ visto[g] = u; out[u].uniLancs = [out[u].l]; out[u].gid = g; continue; }
    var pU = out[visto[g]]; pU.valor = r2(pU.valor+out[u].valor); pU.uniLancs.push(out[u].l); out.splice(u, 1); u--; }
  return out;
}

// o cartão (negociação) de uma chave "fornId|AAAA-MM-DD", com os totais da linha da Conferência: A pagar sem o crédito, Pago com o pago a mais, Falta < 0 = crédito
function cicloDaChave(pf, chave){
  var j = janelaPorChave(pf, chave); if(!j) return null;
  var g = cartoesLancamento(pf, j.mes).grupos.find(function(x){ return x.js.some(function(y){ return y.chave===chave; }); }), cd = g && g.cards.find(function(k){ return k.chave===chave; });
  if(!cd) return null;
  var ds = (cd.descSaiu||[]).reduce(function(t, x){ return t+x.valor; }, 0), aj = Math.max(0, (cd.ajuste||0)-ds), cred = aj+Math.max(0, cd.excesso||0);
  var mesmoMes = janelasDoForn(pf, g.f.id).filter(function(z){ return z.mes===j.mes; }), nome = nomeJanela(g.f.nome, mesmoMes, j), per = nome.slice(g.f.nome.length).trim();
  return {f:g.f, j:j, cd:cd, periodo:per ? per.replace(" à ", " a ") : "", total:r2(cd.total-aj), pago:r2(cd.pago+Math.max(0, cd.excesso||0)), falta:r2(cred>0.005 ? -cred : cd.aberto)};
}

// ── confirmação do fornecedor pelo link externo (08/12/2026) ──
// impressão do pagamento: valor + comprovante(s). Mudou depois da resposta = pede nova confirmação
function compDe(l){ return l ? String(l.arqKey || l.arqId || (String(l.arqData||"").indexOf("data:")===0 ? "dataurl:"+String(l.arqData).length : l.arqData) || l.arqNome || "") : ""; }
function fpLinha(x){ return Math.round((Number(x.valor)||0)*100)+"|"+(x.uniLancs || [x.l]).map(compDe).join(","); }
// estado atual da resposta de um pagamento (cada item do histórico é o estado inteiro): {conf, fpConf, tipos:["valor"|"conta"], ts}
// 08/12/2026 (Marcus): só "Confirmar" por linha; divergência = marcar Valor errado e/ou Conta errada (desmarcável). Formato antigo (acao ok/div) ainda é lido.
function respAtual(resp, id){ var h = resp && resp.pags && resp.pags[id], u = h && h.length ? h[h.length-1] : null; if(!u) return null;
  return u.conf!==undefined || u.tipos ? u : {conf:u.acao==="ok", fpConf:u.fp, tipos:[], ts:u.ts}; }
// confirmação: "ok" (vale), "alterado" (valor ou comprovante mudou depois de confirmar) ou ""
function confDe(r, fp){ return !r || !r.conf ? "" : r.fpConf===fp ? "ok" : "alterado"; }
var TIPOS_DIV = {valor:"Valor errado", conta:"Conta errada"};
// piloto (Marcus, 08/12/2026): só a Pontual tem o link externo por enquanto
function fxLiberado(f){ return !!f && /pontual/i.test(String(f.nome||"")); }

var bonito = function(n){ var t = String(n || "").trim(); if(t!==t.toUpperCase() || !/[A-ZÀ-Ú]/.test(t)) return t; return t.toLowerCase().replace(/(^|[\s(\-\/])([a-zà-ú])/g, function(m, a, b){ return a+b.toUpperCase(); }).replace(/ (De|Da|Do|Das|Dos|E) /g, function(m){ return m.toLowerCase(); }); };
var fmtPed = function(n){ var t = String(n==null ? "" : n).trim(); if(!t || /^[-—– ]+$/.test(t)) return "Sem número"; if(/\bNF\b/i.test(t)) return t; var m = t.match(/romaneio[^0-9]*0*(\d+)/i); if(m) return "Romaneio nº "+m[1]; m = t.match(/fatura[^0-9]*0*(\d+)\s*\*?$/i); if(m) return "Fatura nº "+m[1]; return bonito(t.replace(/\*+$/, "")); };
// PARCELAS DA NEGOCIAÇÃO (08/12/2026): as parcelas dos pedidos que compõem a janela (mesma lista do Resumo e do link externo do fornecedor)
function parcelasDaJanela(pf, chave){
  var jn = janelaPorChave(pf, chave);
  return ((jn && jn.itens) || []).map(function(it, i){ var pd = it.pd || {}, og = origemSaldoTxt(it.p); return {id:i, ped:fmtPed(pd.numero)+(og ? " · "+og : ""), parc:(it.idx+1)+" de "+((pd.parcelas || []).length || 1), venc:it.p.venc, forma:(FORMAS[it.p.forma] || {}).label || it.p.forma || "—", valor:it.p.valor, sit:it.p.status || "—"}; })
    .sort(function(a, b){ return String(a.venc).localeCompare(String(b.venc)) || String(a.ped).localeCompare(String(b.ped)); });
}
export { bonito, fmtPed, parcelasDaJanela, repartirPix, linhasPixCiclo, cicloDaChave, fpLinha, respAtual, confDe, TIPOS_DIV, fxLiberado };
