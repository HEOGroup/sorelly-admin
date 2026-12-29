// Sorelly Admin · montagem — domain/limite-producao-casa.js (29/12/2026)
// TRAVA DE SALDO DA PRODUÇÃO CASA. Peça PURA (sem tela, sem banco): devolve, por produtora, o reconhecido, o pago, o reservado e o disponível para direcionar,
// e responde "pode direcionar este valor?". A trava dos fornecedores (limite-fornecedor.js) deixa a Produção Casa de fora de propósito (posicao-estado.js, fornDoDest:
// "Produção Casa tem regra própria"), então até aqui uma produtora podia receber Pix acima da obrigação reconhecida.
//   reconhecido = soma das obrigações dos ciclos (pedido do reconhecimento automático e pedido lançado à mão "levou …"), pela MESMA leitura de Negociações (janelasDoCiclo)
//   pago        = Pix que vale (não retirado) + desconto de maquininha nas janelas do ciclo, limitado ao devido de cada janela
//   crédito     = pago acima do devido em alguma janela do ciclo (abate o disponível dos outros ciclos da mesma pessoa; nunca vira saldo a pagar)
//   reservado   = Pix do Direcionar para os destinos da pessoa que AINDA NÃO virou lançamento em Negociações (cada divisão conta uma vez, pela origem "pedido#n"; regras em reservasDaProdutora)
//   disponível  = máx(0, reconhecido − pago − crédito − reservado)      (a conta é a de posicaoCiclo, a mesma dos fornecedores)
// Entrega sem vínculo financeiro não entra em "reconhecido": sem obrigação reconhecida, o disponível é zero.
import { posicaoCiclo } from "@/apps/montagem/domain/posicao-fornecedor";
import { cicloDoPedido, janelasDoCiclo, pagoJanela } from "@/apps/montagem/domain/pf";
import { SEM_VINCULO_CONFIRMADO_DESDE } from "@/apps/montagem/domain/posicao-estado";

var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
var VIVO = {direcionado:1, agendamento:1};
var reais = function(n){ return "R$ "+r2(n).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
var lista = function(v){ return Array.isArray(v) ? v : []; };

/** Módulos que faltam para a conta (falha fechada: quem chama recusa ou avisa; nunca vira "sem limite"). */
function naoCarregados(est){
  var f = []; if(!est || !est.pf || !Array.isArray(est.pf.pedidos) || !Array.isArray(est.pf.lancamentos) || !Array.isArray(est.pf.fornecedores)) f.push("pf");
  if(!est || !est.cp || !Array.isArray(est.cp.destinos)) f.push("cp"); if(!est || !Array.isArray(est.dp)) f.push("dp"); return f;
}
/** Destinos do Direcionar que pagam esta produtora: os ligados pelo código (destino.fornId) e o destino gravado na pessoa (pr.pessoasCasa.destinoId). Nunca por nome. */
function destinosDaProdutora(est, fornId){
  var ids = {}; lista(est && est.cp && est.cp.destinos).forEach(function(z){ if(z && Number(z.fornId)===Number(fornId)) ids[z.id] = 1; });
  lista(est && est.pr && est.pr.pessoasCasa).forEach(function(p){ if(p && p.destinoId && p.fornId!=="" && p.fornId!=null && Number(p.fornId)===Number(fornId)) ids[p.destinoId] = 1; });
  return Object.keys(ids);
}
// dia (Brasília) de um carimbo do Direcionar: texto AAAA-MM-DD, ISO, ou número em segundos ou milissegundos
var diaDe = function(v){ if(!v) return ""; if(typeof v==="string" && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10); var n = Number(v), t = isFinite(n) && n>0 ? new Date(n<1e11 ? n*1000 : n) : new Date(v); return isNaN(t) ? "" : new Date(t.getTime()-3*3600e3).toISOString().slice(0, 10); };
var diasEntre = function(a, b){ return Math.abs((Date.parse(a+"T12:00:00Z")-Date.parse(b+"T12:00:00Z"))/864e5); };
/** Pix do Direcionar para a produtora que ainda NÃO tem lançamento em Negociações. `ignorar` = origens ("pedido#n") que a própria gravação está trocando. → [{origem, valor, status, confirmado}]
 *  As MESMAS regras da reserva "sem vínculo" dos fornecedores (posicao-estado.js, reservasSemVinculo): no Direcionar o pedido continua "direcionado" depois de confirmado, então
 *  (1) Pix ainda não confirmado sempre reserva; (2) Pix já confirmado só reserva se a confirmação é de SEM_VINCULO_CONFIRMADO_DESDE em diante e nenhum lançamento feito à mão
 *  (mesmo cadastro, mesmo valor, até 5 dias de distância) já o cobre: o que é mais antigo é achado de auditoria, nunca bloqueio automático. */
function reservasDaProdutora(est, fornId, ignorar){
  var ids = {}, vinc = {}, fora = {}, usado = {}, out = [], fid = Number(fornId); destinosDaProdutora(est, fid).forEach(function(id){ ids[id] = 1; });
  lista(est.pf.lancamentos).forEach(function(l){ if(l && !l.retirado && l.origemPix){ vinc[String(l.origemPix)] = 1; vinc[String(l.origemPix).split("~")[0]] = 1; } });
  var manuais = lista(est.pf.lancamentos).filter(function(l){ return l && !l.retirado && !l.origemPix && !l.auto && l.fornId===fid; });
  var coberto = function(valor, dia){ var c = manuais.filter(function(l){ return !usado[l.id] && Math.round((Number(l.valor) || 0)*100)===Math.round(valor*100) && (!dia || !l.data || diasEntre(String(l.data).slice(0, 10), dia)<=5); })[0]; if(c) usado[c.id] = 1; return !!c; };
  lista(ignorar).forEach(function(k){ fora[k] = 1; });
  lista(est.dp).forEach(function(p){ if(!p || p.exemplo || p.demo || !VIVO[p.status]) return;
    lista(p.divisoes).forEach(function(d, k){ var org = p.id+"#"+k; if(!d || !ids[d.destinoId] || vinc[org] || fora[org] || String(d.via || p.forma || "pix")!=="pix") return; var v = Number(d.valor) || 0; if(!(v>0)) return;
      var conf = !!(p.confirmadoEm || p.confirmadoRegistroEm || p.fechadoPorSaldo), dc = conf ? diaDe(p.confirmadoEm || p.confirmadoRegistroEm) : "";
      if(conf && ((dc && dc<SEM_VINCULO_CONFIRMADO_DESDE) || coberto(v, dc))) return;
      out.push({origem:org, valor:r2(v), status:p.status, confirmado:conf}); }); });
  return out;
}
/** Ciclos ("AAAA-MM") com obrigação da produtora em Negociações. */
function ciclosDaProdutora(pf, fornId){ var cs = {}; lista(pf.pedidos).forEach(function(pd){ if(!pd || pd.fornId!==fornId) return; var c = cicloDoPedido(pd); if(c) cs[c] = 1; }); return Object.keys(cs).sort(); }

/**
 * posicaoProducaoCasa(est, fornId, {ignorar})   est = {pf, cp, dp, pr?}
 * → {fornId, reconhecido, pago, credito, reservado, saldoDevedor, disponivel, ciclos:[{ciclo, venc, reconhecido, pago, saldo, credito}], reservas, semObrigacao} ou {naoCarregado:[…], disponivel:0}
 */
function posicaoProducaoCasa(est, fornId, opc){
  var falta = naoCarregados(est); if(falta.length) return {fornId:fornId, naoCarregado:falta, disponivel:0, reconhecido:0, pago:0, reservado:0, saldoDevedor:0};
  var pf = est.pf, fid = Number(fornId), ciclos = ciclosDaProdutora(pf, fid).map(function(c){
    var rec = 0, pago = 0, cred = 0, venc = "";
    janelasDoCiclo(pf, fid, c).forEach(function(x){ var pj = pagoJanela(pf, x.j.chave), aberto = Math.max(0, x.j.total-pj), sal = Math.min(x.valor, aberto);
      rec = r2(rec+x.valor); pago = r2(pago+(x.valor-sal)); cred = r2(cred+Math.max(0, pj-x.j.total)); if(x.j.limite>venc) venc = x.j.limite; });
    return {ciclo:c, venc:venc, reconhecido:rec, pago:pago, saldo:r2(rec-pago), credito:cred}; });
  var rec = 0, pago = 0, cred = 0; ciclos.forEach(function(c){ rec = r2(rec+c.reconhecido); pago = r2(pago+c.pago); cred = r2(cred+c.credito); });
  var reservas = reservasDaProdutora(est, fid, opc && opc.ignorar), resv = r2(reservas.reduce(function(t, x){ return t+x.valor; }, 0));
  var pos = posicaoCiclo({negociado:rec, ajustes:0, maquininha:0, direcionados:resv, conferencia:0, confirmados:r2(pago+cred)});
  return {fornId:fid, reconhecido:rec, pago:pago, credito:cred, reservado:resv, saldoDevedor:pos.saldoDevedor, disponivel:pos.disponivel, acimaDoSaldo:pos.acimaDoSaldo, ciclos:ciclos, reservas:reservas, semObrigacao:!ciclos.length};
}

/** Pode direcionar `valor` para a produtora? Acima do disponível só com autorização explícita da direção (opc.autorizado). → {ok, motivo, max, excesso, mensagem, posicao} */
function avaliarDirecionamentoCasa(est, fornId, valor, opc){
  var pos = posicaoProducaoCasa(est, fornId, opc), v = r2(valor), nome = ((lista(est && est.pf && est.pf.fornecedores).filter(function(f){ return f && f.id===Number(fornId); })[0]) || {}).nome || "a produtora";
  if(pos.naoCarregado) return {ok:false, motivo:"nao-carregado", max:0, excesso:v, mensagem:"Não foi possível conferir o saldo da Produção Casa ("+pos.naoCarregado.join(", ")+"). Atualize a tela.", posicao:pos};
  if(!(v>0)) return {ok:false, motivo:"valor", max:pos.disponivel, excesso:0, mensagem:"Informe o valor.", posicao:pos};
  if(v<=pos.disponivel+0.005) return {ok:true, motivo:"", max:pos.disponivel, excesso:0, mensagem:"", posicao:pos};
  var exc = r2(v-pos.disponivel);
  if(opc && opc.autorizado) return {ok:true, motivo:"autorizado", max:pos.disponivel, excesso:exc, mensagem:"", posicao:pos};
  return {ok:false, motivo:pos.semObrigacao ? "sem-obrigacao" : "acima-do-disponivel", max:pos.disponivel, excesso:exc, posicao:pos,
    mensagem:pos.semObrigacao ? "Sem produção reconhecida para "+nome+". Nada disponível para direcionar." : "Disponível para "+nome+": "+reais(pos.disponivel)+" (reconhecido "+reais(pos.reconhecido)+", pago "+reais(r2(pos.pago+pos.credito))+", reservado "+reais(pos.reservado)+"). O valor passa em "+reais(exc)+"."};
}

/** Posição de TODAS as produtoras com obrigação de ciclo ou com cadastro em pr.pessoasCasa. → [{fornId, nome, …posição}] */
function posicoesProducaoCasa(est){
  if(naoCarregados(est).length) return [];
  var ids = {}; lista(est.pf.pedidos).forEach(function(pd){ if(pd && cicloDoPedido(pd)) ids[pd.fornId] = 1; });
  lista(est.pr && est.pr.pessoasCasa).forEach(function(p){ if(p && p.fornId!=="" && p.fornId!=null && Number(p.fornId)>0) ids[Number(p.fornId)] = 1; });
  var nome = {}; est.pf.fornecedores.forEach(function(f){ if(f) nome[f.id] = f.nome; });
  return Object.keys(ids).map(Number).filter(function(id){ return nome[id]!==undefined; }).sort(function(a, b){ return a-b; }).map(function(id){ return Object.assign({nome:nome[id]}, posicaoProducaoCasa(est, id)); });
}

/** Formato de trava de gravação (o mesmo de aplicarLimiteFamilia): confere cada pedido do Direcionar que chegou (chaves "dp_…") e devolve os que passam do disponível.
 *  NÃO altera `novo`: quem chama (limite-fornecedor.js / trava-saldo-fornecedor.js, da frente DIRECIONAR) decide voltar o pedido ao guardado. → [{destino, fornId, nome, pedidos, aumento, disponivel, motivo}] */
function excessosDaProducaoCasa(est, guardado, novo, chaves, opc){
  if(naoCarregados(est).length) return [];
  var porForn = {}, fornDoDest = {}; lista(est.cp.destinos).forEach(function(z){ if(z && Number(z.fornId)>0) fornDoDest[z.id] = Number(z.fornId); });
  lista(est.pr && est.pr.pessoasCasa).forEach(function(p){ if(p && p.destinoId && Number(p.fornId)>0) fornDoDest[p.destinoId] = Number(p.fornId); });
  var ehCasa = {}; lista(est.pf.pedidos).forEach(function(pd){ if(pd && cicloDoPedido(pd)) ehCasa[pd.fornId] = 1; }); lista(est.pr && est.pr.pessoasCasa).forEach(function(p){ if(p && Number(p.fornId)>0) ehCasa[Number(p.fornId)] = 1; });
  var soma = function(p, fid){ return !p || !VIVO[p.status] ? 0 : lista(p.divisoes).reduce(function(t, d){ return t+(d && fornDoDest[d.destinoId]===fid && String(d.via || p.forma || "pix")==="pix" ? Number(d.valor) || 0 : 0); }, 0); };
  lista(chaves).filter(function(k){ return String(k).indexOf("dp_")===0; }).forEach(function(k){ var p = novo[k]; if(!p || !VIVO[p.status]) return;
    lista(p.divisoes).forEach(function(d){ var fid = d && fornDoDest[d.destinoId]; if(!fid || !ehCasa[fid]) return; var g = porForn[fid] || (porForn[fid] = {fornId:fid, destino:d.destinoId, pedidos:[], aumento:0});
      if(g.pedidos.indexOf(k)<0){ g.pedidos.push(k); g.aumento = r2(g.aumento+soma(novo[k], fid)-soma(guardado && guardado[k], fid)); } }); });
  // posição ANTES desta gravação: os pedidos que chegaram saem da lista e entram como estavam guardados (o aumento é comparado com o disponível de antes)
  var semNovos = function(g){ var ids = g.pedidos.map(function(k){ return (novo[k] || {}).id; }), antes = g.pedidos.map(function(k){ return guardado && guardado[k]; }).filter(Boolean);
    return posicaoProducaoCasa(Object.assign({}, est, {dp:lista(est.dp).filter(function(p){ return !p || ids.indexOf(p.id)<0; }).concat(antes)}), g.fornId); };
  return Object.keys(porForn).map(function(k){ return porForn[k]; }).filter(function(g){ return g.aumento>0.005; }).map(function(g){
    var pos = semNovos(g), nome = (est.pf.fornecedores.filter(function(f){ return f && f.id===g.fornId; })[0] || {}).nome || "";
    return g.aumento<=pos.disponivel+0.005 || (opc && opc.autorizado) ? null : {destino:g.destino, fornId:g.fornId, nome:nome, pedidos:g.pedidos, aumento:g.aumento, disponivel:pos.disponivel, motivo:"produção casa: "+reais(g.aumento)+" acima do disponível de "+reais(pos.disponivel)};
  }).filter(Boolean);
}

export { posicaoProducaoCasa, avaliarDirecionamentoCasa, posicoesProducaoCasa, excessosDaProducaoCasa, reservasDaProdutora, destinosDaProdutora };
