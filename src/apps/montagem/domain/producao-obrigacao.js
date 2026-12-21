// Sorelly Admin · montagem — domain/producao-obrigacao.js (20/12/2026)
// PRODUÇÃO CASA: ENTREGA LANÇADA = OBRIGAÇÃO DISPONÍVEL (decisão do Marcus, 20/12/2026).
// Não existe conferência nem liberação para gerar o direito de receber: o lançamento válido da entrega já é produção confirmada.
// Cada pessoa tem UMA obrigação por ciclo (entrega do dia 22 ao dia 21; o primeiro ciclo, de 01/12 a 21/12/2026; vencimento dia 29). Ela cresce a cada entrega, recebe pagamentos o ciclo todo e o dia 21 só encerra a competência.
//
// QUATRO FATOS SEPARADOS (nunca misturados):
//   entregue    = a peça saiu da produtora e foi lançada na Produção (pr.lancamentos, unidade CASA). Peça levada para casa NÃO é obrigação.
//   reconhecido = a entrega já entrou na obrigação do Financeiro (parcela do pedido do ciclo com a origem gravada em parcela.orig, ou pedido manual que cita a data da entrega).
//   pago        = dinheiro que saiu (lançamentos de pf, só Pix que vale), nunca pr.diasPagos.
//   conferido   = comprovante/conferência bancária do pagamento: assunto do Financeiro, independente de tudo acima.
// pr.diasPagos NÃO é mais mecanismo de "já enviado": a marca de pago que o Lucas pôs em 01 a 03/12 só neutralizava o envio automático e continua gravada, mas esta peça não depende dela.
//
// IDENTIDADE (nunca só nome, vencimento, valor, texto ou data de levar): origem da entrega = casa|<id da pessoa>|<dia da entrega>; pessoa = pr.pessoasCasa; fornecedor = pessoasCasa.fornId;
// ciclo = cicloMensal(dia da entrega); pedido e parcela guardam a origem. Cada origem entra no Financeiro UMA vez, qualquer que seja o número de execuções.
// Peça pura: não grava nada. Quem grava é o reducer do pf (op prod_casa_reconhecer), que repete a mesma trava.
import { cicloMensal } from "@/apps/montagem/domain/producao-ciclo";
import { eCasa, pessoaCasa, precoPecaCasa } from "@/apps/montagem/domain/producao";
import { datasEntregaDoPedido } from "@/apps/montagem/domain/pf";

var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
var semAc = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim(); };

/** Entregas lançadas na Produção Casa, uma por pessoa e dia, de 01/12/2026 em diante (ciclo mensal). → [{origem, pessoaChave, pessoaId, pessoa, fornId, func, dia, qtd, tarifa, valor, ciclo, venc}] */
function entregasDeCasa(pr, opts){
  var fornDe = opts && opts.fornDe, porKey = {}, out = [];
  Object.keys((pr && pr.lancamentos) || {}).sort().forEach(function(dia){
    var c = cicloMensal(dia); if(!c) return;
    (pr.lancamentos[dia] || []).forEach(function(l){
      var q = Number(l.qtd) || 0; if(!eCasa(l) || !l.func || q<=0) return;
      var p = pessoaCasa(pr, l.func), chave = p ? p.id : "n:"+semAc(l.func), k = chave+"|"+dia, x = porKey[k];
      if(!x){ var fid = p && p.fornId!=="" && p.fornId!=null ? Number(p.fornId) : (fornDe ? fornDe(l.func, p) : null);
        x = porKey[k] = {origem:"casa|"+chave+"|"+dia, pessoaChave:chave, pessoaId:p ? p.id : "", pessoa:p ? p.nome : l.func, fornId:fid>0 ? fid : null, func:l.func, dia:dia, qtd:0, ciclo:c.mes, venc:c.paga}; out.push(x); }
      x.qtd += q; });
  });
  out.forEach(function(x){ x.tarifa = precoPecaCasa({pessoaId:x.pessoaId, fornId:x.fornId, nome:x.func}, x.dia); x.valor = r2(x.qtd*x.tarifa); });
  return out;
}

/** O que o Financeiro já tem de uma pessoa: origens gravadas nas parcelas (reconhecimento automático) e pedidos manuais "levou…" (datas de entrega e total de peças, sem quantidade por dia).
 *  Pedidos manuais que citam a mesma data formam um GRUPO (a data 02/12 pode estar em dois pedidos): a quantidade só é comparada com a produção para o grupo inteiro. */
function coberturaDoForn(pf, fornId){
  var porOrigem = {}, porData = {}, legados = [], grupos = [];
  ((pf && pf.pedidos) || []).forEach(function(pd){
    if(pd.fornId!==fornId) return;
    (pd.parcelas || []).forEach(function(p, idx){ (p.orig || []).forEach(function(o){ var x = porOrigem[o.k] || (porOrigem[o.k] = {k:o.k, valor:0, qtd:0, pedId:pd.id, parcela:idx}); x.valor = r2(x.valor+(Number(o.valor)||0)); x.qtd += Number(o.qtd)||0; }); });
    if(!pd.prodCasa && /^Produção (externa|em casa)\s*·/.test(String(pd.numero||""))){
      var ds = datasEntregaDoPedido(pd), mp = /(\d+) peças ×/.exec(String(pd.descricao||""));
      ds.forEach(function(d){ (porData[d] = porData[d] || []).push({pedId:pd.id, numero:pd.numero}); });
      if(ds.length) legados.push({pedId:pd.id, datas:ds, pecas:mp ? Number(mp[1]) : null}); }
  });
  legados.forEach(function(L){
    var tocam = grupos.filter(function(g){ return L.datas.some(function(d){ return g.datas[d]; }); }), g = {datas:{}, pecas:0, semPecas:false, pedIds:[]};
    tocam.concat([{datas:L.datas.reduce(function(o, d){ o[d] = 1; return o; }, {}), pecas:L.pecas, semPecas:L.pecas==null, pedIds:[L.pedId]}]).forEach(function(x){ Object.keys(x.datas).forEach(function(d){ g.datas[d] = 1; }); g.pecas += x.pecas || 0; g.semPecas = g.semPecas || !!x.semPecas; g.pedIds = g.pedIds.concat(x.pedIds); });
    grupos = grupos.filter(function(x){ return tocam.indexOf(x)<0; }); grupos.push(g); });
  return {porOrigem:porOrigem, porData:porData, grupos:grupos};
}

/** Situação de cada entrega e as ações de reconhecimento que faltam. Idempotente: com tudo reconhecido, acoes = [].
 *  estado: reconhecida (origem gravada) · coberta-por-data (pedido manual cita a data) · a-reconhecer · sem-vinculo (pessoa sem fornecedor ligado).
 *  Correção de quantidade: se a entrega reconhecida subiu, entra só a diferença (origem "<origem>+n"); se desceu, vira DIVERGÊNCIA para tratamento explícito (nada é estornado nem compensado sozinho). */
function situacaoDoReconhecimento(pr, pf, opts){
  var entregas = entregasDeCasa(pr, opts), cobs = {}, acoes = {}, divergencias = [], semVinculo = [];
  entregas.forEach(function(e){
    if(e.fornId==null){ e.estado = "sem-vinculo"; semVinculo.push(e); return; }
    var cob = cobs[e.fornId] || (cobs[e.fornId] = coberturaDoForn(pf, e.fornId)), reg = 0, ajustes = 0;
    Object.keys(cob.porOrigem).forEach(function(k){ if(k===e.origem || k.indexOf(e.origem+"+")===0){ reg = r2(reg+cob.porOrigem[k].valor); if(k!==e.origem) ajustes++; } });
    var temOrigem = !!cob.porOrigem[e.origem];
    if(temOrigem){
      e.estado = "reconhecida"; e.reconhecido = reg; var delta = r2(e.valor-reg);
      if(delta>0.004){ e.estado = "a-reconhecer"; e.delta = delta; e.origemAcao = e.origem+"+"+(ajustes+1); e.qtdAcao = r2(e.qtd-(Object.keys(cob.porOrigem).filter(function(k){ return k===e.origem || k.indexOf(e.origem+"+")===0; }).reduce(function(t, k){ return t+cob.porOrigem[k].qtd; }, 0))); e.valorAcao = delta; }
      else if(delta<-0.004) divergencias.push({tipo:"produzido-menor-que-reconhecido", origem:e.origem, pessoa:e.pessoa, dia:e.dia, produzido:e.valor, reconhecido:reg, diferenca:delta});
      return; }
    if((cob.porData[e.dia] || []).length){ e.estado = "coberta-por-data"; e.pedidos = cob.porData[e.dia]; return; }
    e.estado = "a-reconhecer"; e.origemAcao = e.origem; e.qtdAcao = e.qtd; e.valorAcao = e.valor;
  });
  // Quantidade: cada grupo de pedidos manuais é comparado com a produção lançada nas mesmas datas, quando TODAS as datas do grupo têm lançamento. Sobrou peça na produção = entrega adicional (entra só a diferença).
  // Sem como comparar (data do pedido sem lançamento na Produção, ou pedido sem total de peças) = fica coberta pela data e vai para a lista de revisão; nunca duplica.
  Object.keys(cobs).forEach(function(fid){ cobs[fid].grupos.forEach(function(g){
    var ds = Object.keys(g.datas).sort(), ents = entregas.filter(function(e){ return String(e.fornId)===fid && g.datas[e.dia]; }); if(!ents.length) return;
    var todas = ds.every(function(d){ return ents.some(function(e){ return e.dia===d; }); }), ult = ents[ents.length-1];
    if(ents.some(function(e){ return e.estado==="reconhecida"; })){ divergencias.push({tipo:"data-no-pedido-manual-e-no-reconhecimento", pessoa:ult.pessoa, datas:ds, pedidos:g.pedIds, observacao:"a mesma data já entrou pelo reconhecimento e também aparece em pedido lançado à mão: revisar, nada é somado"}); return; }
    if(!todas || g.semPecas){ ents.forEach(function(e){ e.qtdNaoComparavel = true; }); divergencias.push({tipo:"cobertura-por-data-sem-quantidade", pessoa:ult.pessoa, datas:ds, pedidos:g.pedIds, observacao:todas ? "pedido sem total de peças" : "há data do pedido sem lançamento na Produção"}); return; }
    var prQtd = ents.reduce(function(t, e){ return t+e.qtd; }, 0), cob = cobs[fid], pref = ult.origem+"+L", rec = Object.keys(cob.porOrigem).filter(function(k){ return k.indexOf(pref)===0; }), recQtd = rec.reduce(function(t, k){ return t+cob.porOrigem[k].qtd; }, 0), diff = prQtd-g.pecas-recQtd;
    if(diff>0.5){ ult.estado = "a-reconhecer"; ult.parcial = true; ult.origemAcao = pref+(rec.length+1); ult.qtdAcao = diff; ult.valorAcao = r2(diff*ult.tarifa); ult.pedidos = g.pedIds; }
    else if(diff<-0.5) divergencias.push({tipo:"pedido-maior-que-producao-lancada", pessoa:ult.pessoa, datas:ds, pedidos:g.pedIds, produzidas:prQtd, nosPedidos:g.pecas, diferenca:-diff}); }); });
  entregas.filter(function(e){ return e.estado==="a-reconhecer"; }).forEach(function(e){
    var k = e.fornId+"|"+e.ciclo, g = acoes[k] || (acoes[k] = {fornId:e.fornId, ciclo:e.ciclo, venc:e.venc, pessoaId:e.pessoaId, pessoa:e.pessoa, origens:[], total:0});
    g.origens.push({k:e.origemAcao, dia:e.dia, qtd:e.qtdAcao, valor:e.valorAcao}); g.total = r2(g.total+e.valorAcao); });
  return {entregas:entregas, acoes:Object.keys(acoes).map(function(k){ return acoes[k]; }), divergencias:divergencias, semVinculo:semVinculo};
}

/** Resumo por pessoa e ciclo do que a Produção entregou e do que o Financeiro reconheceu (para a tela Fechamento e para o ensaio). */
function resumoDoCiclo(pr, pf, opts){
  var s = situacaoDoReconhecimento(pr, pf, opts), por = {};
  s.entregas.forEach(function(e){
    var k = (e.fornId==null ? e.pessoaChave : e.fornId)+"|"+e.ciclo, g = por[k] || (por[k] = {pessoa:e.pessoa, pessoaId:e.pessoaId, fornId:e.fornId, ciclo:e.ciclo, venc:e.venc, qtd:0, produzido:0, reconhecida:0, aReconhecer:0, coberta:0, semVinculo:0});
    g.qtd += e.qtd; g.produzido = r2(g.produzido+e.valor);
    if(e.estado==="reconhecida") g.reconhecida = r2(g.reconhecida+e.valor); else if(e.estado==="coberta-por-data") g.coberta = r2(g.coberta+e.valor); else if(e.estado==="a-reconhecer" && e.parcial){ g.coberta = r2(g.coberta+e.valor-e.valorAcao); g.aReconhecer = r2(g.aReconhecer+e.valorAcao); } else if(e.estado==="sem-vinculo") g.semVinculo = r2(g.semVinculo+e.valor); else g.aReconhecer = r2(g.aReconhecer+(e.valorAcao||e.valor)); });
  return {linhas:Object.keys(por).map(function(k){ return por[k]; }), divergencias:s.divergencias, semVinculo:s.semVinculo};
}

export { entregasDeCasa, coberturaDoForn, situacaoDoReconhecimento, resumoDoCiclo };
