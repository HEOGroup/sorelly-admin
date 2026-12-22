// Sorelly Admin · montagem — domain/pix-ja-pago-fornecedor.js
// PIX JÁ PAGO EM CONTA DE FORNECEDOR OU PRESTADOR ENTRA EM NEGOCIAÇÕES (22/12/2026, Lucas, acerto 1168: Pix da Rafaela na Ellos).
// O Pix que a representante manda JÁ PAGO é confirmado sozinho, sem divisão no Direcionar (semDirecionamento). A ponte de Negociações (reducer, case "DP", op "confirma") só lê
// as divisões: o Pix ficava no acerto com a conta do fornecedor e não aparecia na relação dele. Aqui, quando a conta da parte é escolhida, o lançamento nasce pelo MESMO caminho
// da confirmação (pfReduz "pix_dir", que recusa o repetido e o já lançado à mão). Nasce em Conferência; vira Confirmado quando a parte é confirmada (domain/etapas-direcionar.js).
// Conta trocada, retirada ou com outro valor: o lançamento acompanha (retirado com histórico, nunca apagado), como na edição do acerto (domain/edicao-pf.js).
// Representante fica de fora: o Pix dela já é lido por domain/rep-creditos.js (origem "LF:…"). Sócio também: domain/pix-ja-pago-familia.js.
// Origem = <pedido>#p<linha>.<parte>, a mesma da auditoria (domain/auditoria-financeira.js). Reabrir o pedido retira (pix_dir_desfaz pega tudo que começa com "<pedido>#").
// Peça pura: sem tela e sem banco. Usada pelo reducer e pelo servidor (src/server/edicao-acerto.js).
import { pfReduz, ehRepresentante } from "@/apps/montagem/domain/pf";
import { destinoDaDescricao } from "@/apps/montagem/domain/beneficiarios-pix";
import { MOTIVO_EDICAO_PF, alvosPf } from "@/apps/montagem/domain/edicao-pf";
import { ehArquivo } from "@/apps/montagem/lib/arquivo";

var ORIGEM_JA_PAGO = /^(.+)#p(\d+)\.(\d+)$/;
var r2 = function(v){ return Math.round((Number(v)||0)*100)/100; };
var din = function(v){ return "R$ "+r2(v).toFixed(2).replace(".", ","); };
var diaDe = function(ts){ if(!ts) return ""; var d = new Date(Number(ts)-3*3600e3); return isNaN(d) ? "" : d.toISOString().slice(0, 10); };

/** pedido confirmado sozinho (Pix já pago), sem divisão no Direcionar */
function ehPixJaPago(p){ return !!p && !p.demo && !p._apagado && p.status==="direcionado" && !!p.semDirecionamento && !(p.divisoes || []).length; }
/** o lançamento do acerto é o deste pedido? (a cópia LFR_<acerto> do navegador não tem o vínculo e fica de fora) */
function pedidoDoLf(p, lf){ return !!lf && !lf.cancelado && !lf.demo && ((!!p.kitId && lf.pedidoRep===p.kitId) || (!!p.internoId && lf.internoId===p.internoId)); }

/** partes de Pix deste pedido no lançamento do acerto: [{li, pj, q, pt}] */
function partesJaPagas(p, lf){
  var out = []; if(!ehPixJaPago(p) || !pedidoDoLf(p, lf)) return out;
  (lf.linhas || []).forEach(function(q, li){
    if(!q || q.isento || (q.forma && q.forma!=="pix")) return;
    if(p.pid ? q.pid!==p.pid : !(Array.isArray(p.linhas) && p.linhas.indexOf(li)>=0)) return;
    (q.partes || []).forEach(function(pt, pj){ if(pt && !pt.brinde && r2(pt.valor)>0) out.push({li:li, pj:pj, q:q, pt:pt}); }); });
  return out;
}
var destinoDe = function(pt, destinos){ return (pt.destinoId && (destinos || []).filter(function(z){ return z && z.id===pt.destinoId; })[0]) || (pt.descricao ? destinoDaDescricao(destinos || [], pt.descricao) : null) || null; };

/** destinos escolhidos nos Pix já pagos deste lançamento (só com as Contas): a trava dos módulos usa para saber se Negociações precisa estar carregada */
function destinosJaPagos(dps, lf, destinos){ return [].concat.apply([], (dps || []).map(function(p){ return partesJaPagas(p, lf).map(function(x){ return destinoDe(x.pt, destinos); }).filter(Boolean); })); }

/**
 * Deixa Negociações igual às contas de hoje dos Pix já pagos deste lançamento do acerto.
 * pf = Negociações; cp = Contas; dps = pedidos do Direcionar; lf = lançamento do acerto; o = {por, data (AAAA-MM-DD)}. Devolve {pf, mud:[texto]}; mud vazio = o pf é o mesmo objeto.
 */
function acertarPixJaPago(pf, cp, dps, lf, o){
  var destinos = (cp && cp.destinos) || [], nada = {pf:pf, mud:[]};
  if(!pf || !Array.isArray(pf.lancamentos) || !Array.isArray(pf.fornecedores) || !destinos.length || !lf) return nada;   // sem as Contas não dá para saber de quem é: não lança nem retira
  var por = (o && o.por) || "", hoje = (o && o.data) || diaDe(Date.now()), mud = [], itens = [], mexeu = false, lancs = pf.lancamentos.slice();
  var troca = function(i, patch, txt){ lancs[i] = Object.assign({}, lancs[i], patch, {hist:(lancs[i].hist || []).concat([{em:hoje, por:por, antes:txt}])}); mexeu = true; mud.push(txt); };
  (dps || []).forEach(function(p){
    if(!ehPixJaPago(p) || !pedidoDoLf(p, lf)) return;
    var alvo = {}, id = function(li, pj){ return p.pid ? "."+pj : li+"."+pj; };   // com código de pagamento a linha é única: a posição pode mudar quando outra forma sai do acerto
    partesJaPagas(p, lf).forEach(function(x){ var dest = destinoDe(x.pt, destinos); if(!dest) return;
      var z = alvosPf(pf, cp, {status:"direcionado", divisoes:[{destinoId:dest.id, valor:x.pt.valor, via:"pix"}]})[0];   // a mesma escolha do cadastro que a confirmação e a edição do acerto fazem
      var fo = z && pf.fornecedores.filter(function(f){ return f.id===z.fornId; })[0]; if(!fo || ehRepresentante(fo)) return;
      alvo[id(x.li, x.pj)] = Object.assign({fornId:fo.id, valor:r2(x.pt.valor), origem:p.id+"#p"+x.li+"."+x.pj, dest:dest}, x); });
    var feito = {};
    lancs.forEach(function(l, i){ var m = l && ORIGEM_JA_PAGO.exec(String(l.origemPix || "")); if(!m || m[1]!==p.id) return;
      var k = id(+m[2], +m[3]), a = alvo[k], meu = !!a && String(a.fornId)===String(l.fornId);
      if(l.retirado){ if(meu && !feito[k] && l.retiradoMotivo===MOTIVO_EDICAO_PF){ feito[k] = 1; troca(i, {retirado:false, retiradoEm:"", retiradoPor:"", retiradoMotivo:"", valor:a.valor, origemPix:a.origem}, "Pix já pago voltou para esta conta: o mesmo lançamento volta a valer · "+din(a.valor)); }
        else if(meu && l.retiradoMotivo!=="reabertura") feito[k] = 1;   // retirado pelo Financeiro (destino corrigido): não volta sozinho
        return; }
      if(!meu){ troca(i, {retirado:true, retiradoEm:hoje, retiradoPor:por, retiradoMotivo:MOTIVO_EDICAO_PF}, "Conta do Pix já pago trocada no acerto: "+din(l.valor)+" saiu daqui"); return; }
      feito[k] = 1;
      if(l.origemPix!==a.origem){ lancs[i] = Object.assign({}, l, {origemPix:a.origem}); mexeu = true; mud.push("Vínculo atualizado"); }
      if(Math.abs(r2(l.valor)-a.valor)>0.004) troca(i, {valor:a.valor, valorAntesEdicao:l.valorAntesEdicao!=null ? l.valorAntesEdicao : r2(l.valor)}, "Valor do Pix já pago no acerto: de "+din(l.valor)+" para "+din(a.valor)); });
    Object.keys(alvo).forEach(function(k){ if(feito[k]) return; var a = alvo[k], c = a.pt.comprovante || null, url = c && ehArquivo(c.url) ? c.url : "";
      itens.push({origemPix:a.origem, lf:a.q.pid ? {repId:lf.id, pid:a.q.pid} : {internoId:lf.internoId, li:a.li, k:a.pj}, fornId:a.fornId, chave:"", valor:a.valor,
        data:/^\d{4}-\d{2}-\d{2}$/.test(a.q.data || "") ? a.q.data : diaDe(p.confirmadoEm) || hoje, revendedora:lf.nome || p.revendedora || p.quem || "", conta:a.dest.nome, por:por,
        arqNome:c ? c.nome || "comprovante" : "", arqData:url, hist:"Pix já pago: entrou sozinho pela conta escolhida no acerto"}); }); });
  if(!mexeu && !itens.length) return nada;
  var base = mexeu ? Object.assign({}, pf, {lancamentos:lancs}) : pf, r = itens.length ? pfReduz({pf:base}, {op:"pix_dir", itens:itens, mq:[]}) : null;
  if(r && r.patch && r.patch.pf) mud.push(itens.length+" Pix já pago(s) lançado(s) em Negociações");
  else { if(!mexeu) return nada; r = pfReduz({pf:base}, {op:"mut", fn:function(){ return "Pix já pago"; }}); }   // só refaz os ajustes e as parcelas pagas
  return r.patch && r.patch.pf ? {pf:r.patch.pf, mud:mud} : nada;
}

export { ORIGEM_JA_PAGO, ehPixJaPago, pedidoDoLf, partesJaPagas, destinosJaPagos, acertarPixJaPago };
