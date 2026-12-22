// Sorelly Admin · montagem — domain/etapas-direcionar.js
// ETAPAS DO PAGAMENTO (Direcionado → Conferência → Confirmado), peça PURA (sem tela). Saiu de pages/pf/ConferenciaSocios.js em 20/12/2026 para o SERVIDOR usar a MESMA conta da tela
// (trava de saldo dos fornecedores, src/server/trava-saldo-fornecedor.js). Comportamento idêntico ao de antes; só leitura, nada é gravado.
import { etapaParte, lfIdDoPedido, pedidoSemLinha } from "@/apps/montagem/domain/rep-creditos";
import { linhasPixCiclo } from "@/apps/montagem/domain/pf-negociacao";
import { ehArquivo } from "@/apps/montagem/lib/arquivo";
import { avisosDivergencia } from "@/apps/montagem/domain/posicao-fornecedor";

var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
// partes do lançamento ligadas ao pedido: as linhas do pedido interno (p.linhas) ou as do pedido da representante (pid); senão todas
var partesDe = function(p, lf){ if(!lf || !Array.isArray(lf.linhas) || pedidoSemLinha(p, lf)) return [];   // pedido sem linha no lançamento não usa a parte de outro pedido
  var ls = lf.linhas.map(function(q, li){ return {q:q, li:li}; }).filter(function(x){ return x.q && !x.q.isento; });
  if(p.internoId && Array.isArray(p.linhas)) ls = ls.filter(function(x){ return p.linhas.indexOf(x.li)>=0; });
  else if(p.pid && ls.some(function(x){ return x.q.pid===p.pid; })) ls = ls.filter(function(x){ return x.q.pid===p.pid; });
  return [].concat.apply([], ls.map(function(x){ return (x.q.partes || []).map(function(pt, pj){ return {pt:pt, q:x.q, k:lf.id+"|"+x.li+"."+pj}; }); })); };
// ETAPAS NA EMPRESA E NOS SÓCIOS (10/12/2026, Marcus): Direcionado → Conferência → Confirmados, com a MESMA regra da visão CNPJ (etapaParte). Só leitura; nada é gravado.
// pedido#divisão → {et, mao} (mao = etapa movida à mão no Direcionar)
function etapasDirecionar(ctx){
  var lfRep = {}, lfId = {}, out = {}, usadas = {}, tp = {}; ((ctx && ctx.destinos) || []).forEach(function(z){ if(z) tp[z.id] = z.tipo; });
  ((ctx && ctx.lancFin) || []).forEach(function(l){ if(!l || l.cancelado || l.demo) return; lfId[l.id] = l; if(l.pedidoRep) lfRep[l.pedidoRep] = l; });
  ((ctx && ctx.dp) || []).forEach(function(p){ if(!p || (p.status!=="direcionado" && p.status!=="agendamento")) return;
    var lf = (p.kitId && lfRep[p.kitId]) || lfId[lfIdDoPedido(p.id)], partes = partesDe(p, lf);
    (Array.isArray(p.divisoes) ? p.divisoes : []).forEach(function(d, k){ if(!d) return;   // divisão nula (dado malformado) não derruba a conta
      var v = Number(d.valor) || 0, livre = partes.filter(function(x){ return !usadas[x.k] && Math.abs((Number(x.pt.valor) || 0)-v)<0.01; });
      var mp = livre.filter(function(x){ return !d.conta || String(x.pt.descricao || "").indexOf(d.conta)>=0; })[0] || livre[0]; if(mp) usadas[mp.k] = true;
      out[p.id+"#"+k] = {et:etapaParte(mp ? mp.pt : null, lf, p), mao:!!(p.etapaManual && p.etapaManual.et>=0), valor:v, conta:d.conta || "", tipo:tp[d.destinoId] || ""};
      // 20/12/2026: nenhuma parte do acerto tem o valor da divisão. Com UMA divisão e UMA parte a correspondência é inequívoca: vale a etapa da parte, sem passar de Conferência
      // (divergência nunca confirma sozinha), e sai sinalizada. Nunca rebaixa o que a regra de hoje já dá.
      if(!mp && v>0 && partes.length===1 && !usadas[partes[0].k] && (p.divisoes || []).filter(function(z){ return Number(z && z.valor)>0; }).length===1){
        usadas[partes[0].k] = true; var o1 = out[p.id+"#"+k]; o1.et = Math.max(o1.et, Math.min(2, etapaParte(partes[0].pt, lf, p))); o1.parteDiverge = {valorParte:Number(partes[0].pt.valor) || 0}; } }); });
  // PIX JÁ PAGO (22/12/2026, Lucas): confirmado sozinho, sem divisão. O lançamento do fornecedor nasce da parte (origem "pedido#p<linha>.<parte>") e a etapa é a da parte
  ((ctx && ctx.dp) || []).forEach(function(p){ if(!p || p.status!=="direcionado" || !p.semDirecionamento || (p.divisoes || []).length) return;
    var lf = (p.kitId && lfRep[p.kitId]) || lfId[lfIdDoPedido(p.id)]; if(!lf) return;
    partesDe(p, lf).forEach(function(x){ if(x.q.forma && x.q.forma!=="pix") return; out[p.id+"#p"+x.k.split("|")[1]] = {et:etapaParte(x.pt, lf, p), mao:!!(p.etapaManual && p.etapaManual.et>=0), valor:Number(x.pt.valor) || 0, conta:"", tipo:tp[x.pt.destinoId] || ""}; }); });
  // Pix de representante lançado pela própria parte do acerto (origemPix "LF:acerto|linha.parte", 10/12/2026): a etapa é a da parte
  ((ctx && ctx.lancFin) || []).forEach(function(lf){ if(!lf || lf.cancelado || lf.demo || !Array.isArray(lf.linhas)) return;
    lf.linhas.forEach(function(q, li){ (q && !q.isento ? q.partes || [] : []).forEach(function(pt, pj){ out["LF:"+lf.id+"|"+li+"."+pj] = {et:etapaParte(pt, lf, null), mao:false}; }); }); });
  return out;
}
// pagamento da negociação (pf.lancamentos). Antes de novembro não havia passo de conferência: o manual sem comprovante segue contando como confirmado.
var SEM_CONFERENCIA_ANTES_DE = "2026-11-01";
// divisão do Direcionar ligada ao lançamento. O Pix repartido pelas janelas do ciclo (Produção Casa) vira um lançamento por janela: origem "pedido#n", "pedido#n~2"...
// Todas as fatias valem a MESMA divisão (mesma etapa), e o valor da divisão inteira nunca é comparado com o de uma fatia (senão toda fatia sairia "valor difere").
function divisaoDoLanc(l, etDir){
  var o = l && l.origemPix ? String(l.origemPix) : "", d = o && etDir ? (etDir[o] || etDir[o.split("~")[0]]) : null; if(!d) return null;
  return l.ciclo || o.indexOf("~")>=0 ? Object.assign({}, d, {valor:null}) : d;
}
function etapaLanc(l, etDir){
  if(!l || l.auto || l.conferido) return 3;
  var comp = !!(l.arqKey || l.arqId || l.arqNome || ehArquivo(l.arqData)), d = divisaoDoLanc(l, etDir);
  // 20/12/2026 (Marcus): confirmação do Direcionar abate o Resumo só quando o valor bate; com divergência fica em Conferência, sinalizada (nunca vale simplesmente a etapa mais avançada)
  if(d && d.et===3 && avisosDivergencia(l, d).length) return 2;
  if(d) return d.mao || d.et===3 ? d.et : Math.max(d.et, comp ? 2 : 1);
  if(l.origemPix || l.aguardaComp) return comp ? 2 : 1;
  return !comp && String(l.data) < SEM_CONFERENCIA_ANTES_DE ? 3 : 2;
}
// avisos de divergência (valor ou conta) entre o lançamento e a divisão do Direcionar: só leitura, para sinalizar na tela
function avisosLanc(l, etDir, extra){ var d = divisaoDoLanc(l, etDir); return (d ? avisosDivergencia(l, d) : []).concat(extra || []); }
// linha que junta mais de um lançamento (Pix único): fica na etapa mais atrasada deles
var etapaLinha = function(x, etDir){ return Math.min.apply(null, (x.uniLancs || [x.l]).map(function(l){ return etapaLanc(l, etDir); })); };
// uma data de pagamento dividida nas três etapas, pelas MESMAS linhas que o detalhe mostra
function etapasDoCiclo(pf, cd, pixDp, etDir, comProvisorios){
  var s = [0, 0, 0, 0];
  linhasPixCiclo(pf, cd, pixDp).forEach(function(x){ if(!(x.l && x.l.retirado)) s[etapaLinha(x, etDir)] += Number(x.valor) || 0; });
  // comProvisorios = só para EXIBIR no Resumo (a posição e a trava seguem com 4 argumentos + reservaSemVinculo, sem dobrar): divisão direcionada a ESTA obrigação
  // que ainda não virou lançamento entra na etapa dela (Direcionado ou Conferência), nunca em Confirmado
  if(comProvisorios) provisoriosDoCiclo(pf, cd, pixDp, etDir).forEach(function(x){ if(x.candidatoManual==null) s[x.et] += x.valor; });
  return {vDir:r2(s[1]), vConf:r2(s[2]), vOk:r2(s[3])};
}
// referência PROVISÓRIA: divisões do Direcionar com a janela desta obrigação, destino de fornecedor/prestador/representante e sem lançamento vivo de mesma origem (pedido#divisão).
// O lançamento, quando nasce, toma o lugar dela pelo mesmo id. candidatoManual = lançamento manual da mesma data com o mesmo valor (só indício: não soma, a tela mostra para a pessoa ligar).
function provisoriosDoCiclo(pf, cd, pixDp, etDir){
  var vinc = {}, out = [], usado = {}, TIPOS = {FORNECEDOR:1, PRESTADOR:1, REPRESENTANTE:1}; ((pf && pf.lancamentos) || []).forEach(function(l){ if(l && !l.retirado && l.origemPix) vinc[String(l.origemPix).split("~")[0]] = 1; });
  var manuais = ((cd && cd.lancs) || []).filter(function(l){ return l && !l.origemPix && !l.auto && !l.retirado; });
  (pixDp || []).forEach(function(p){ if(!p || (p.status!=="direcionado" && p.status!=="agendamento") || p.exemplo || p.demo || p.fechadoPorSaldo) return;
    (p.divisoes || []).forEach(function(d, k){ var o = p.id+"#"+k, v = Number(d && d.valor) || 0, e = etDir && etDir[o];
      if(!d || d.janela!==cd.chave || !(v>0) || String(d.via || p.forma || "pix")!=="pix" || vinc[o] || !e || !TIPOS[e.tipo]) return;   // sem o tipo do destino (cadastro não carregado) não mostra nada
      var c = manuais.filter(function(l){ return !usado[l.id] && Math.abs((Number(l.valor) || 0)-v)<0.01; })[0]; if(c) usado[c.id] = true;
      out.push({origem:o, valor:v, et:e.et>=2 ? 2 : 1, semLancamento:true, confirmadoNoDirecionar:e.et>=3, candidatoManual:c ? c.id : null}); }); });
  return out;
}

export { partesDe, etapasDirecionar, divisaoDoLanc, etapaLanc, avisosLanc, etapaLinha, etapasDoCiclo, provisoriosDoCiclo, SEM_CONFERENCIA_ANTES_DE };
