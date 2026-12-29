// Sorelly Admin · montagem — domain/producao-reconciliar.js (29/12/2026)
// PRODUÇÃO CASA: RECONCILIAÇÃO AUTOMÁTICA ENTREGA → OBRIGAÇÃO. Peça PURA (sem tela, sem banco, sem data do relógio): recebe a Produção (pr) e Negociações (pf)
// e devolve a lista de OPERAÇÕES que faltam. A mesma função serve ao navegador (AutoProducao) e ao servidor (src/server/producao-reconhecer.js), então a obrigação
// nasce da entrega mesmo que ninguém abra Negociações, Pagamentos da produção nem o Direcionar.
//
// O QUE ELA GARANTE
//   identidade   origem = casa|<id da pessoa em pr.pessoasCasa>|<dia da entrega>. Nunca posição na lista, nome, valor ou data de lançamento.
//   idempotência rodar de novo com o mesmo estado devolve zero operações; aplicar a mesma operação duas vezes acrescenta zero (o reducer confere a origem gravada).
//   incremento   nova entrega no mesmo dia soma só as peças novas ("origem+n"); a parte já reconhecida não é recontada.
//   tarifa       vale a tarifa da DATA DA ENTREGA no momento do reconhecimento. Mudança de tarifa depois NÃO reprecifica o que já foi reconhecido: a comparação é por QUANTIDADE.
//   ajuste       a entrega diminuiu ou foi cancelada: operação prod_casa_ajustar (origem negativa + histórico antes/depois/motivo). O registro original fica.
//                Ciclo já fechado, parcela paga ou valor já pago: NADA é alterado; vira pendência para decisão.
//   vínculo      só o vínculo gravado (pr.pessoasCasa.fornId apontando para um cadastro que existe em Negociações). Sem ele: nenhuma obrigação, e a entrega entra na lista de pendências.
//                Nunca liga por semelhança de nome.
//   histórico    pedido lançado à mão ("levou …") continua valendo como está: a data que ele cita não é reconhecida de novo; ciclo quitado não é reaberto.
import { cicloMensal } from "@/apps/montagem/domain/producao-ciclo";
import { situacaoDoReconhecimento } from "@/apps/montagem/domain/producao-obrigacao";
import { janelasDoCiclo, pagoJanela } from "@/apps/montagem/domain/pf";

var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
/** CORTE DO AUTOMÁTICO (29/12/2026): o navegador e o servidor só reconhecem ou ajustam sozinhos entrega com data DESTE dia em diante (começo do ciclo 01/2027).
 *  O ciclo de transição (01/12 a 21/12/2026) foi fechado por pedidos lançados à mão e está quitado: nada nele nasce, muda ou reabre sozinho, mesmo que alguém lance a grade depois. Fica na lista `antesDoCorte`. */
var PRODUCAO_CASA_AUTO_DESDE = "2026-12-22";
/** Dias sem entrega da casa na grade a partir dos quais o sinal avisa. */
var DIAS_SEM_ENTREGA_ALERTA = 5;
var baseDe = function(k){ return String(k||"").split("+")[0]; };

/** O que Negociações já reconheceu, por origem-base (só pedidos do reconhecimento automático). → {"fornId|base": {fornId, base, dia, qtd, valor, n, temBase, pedId, ciclo, parcelas:[{status}]}} */
function reconhecidoPorBase(pf){
  var out = {};
  ((pf && pf.pedidos) || []).forEach(function(pd){ if(!pd || !pd.prodCasa) return;
    (pd.parcelas || []).forEach(function(p){ (p.orig || []).forEach(function(o){ if(!o || !o.k || /\+L\d+$/.test(o.k)) return;   // "+L" = complemento de pedido lançado à mão: tratado pela cobertura por data
      var b = baseDe(o.k), x = out[pd.fornId+"|"+b] || (out[pd.fornId+"|"+b] = {fornId:pd.fornId, base:b, dia:"", qtd:0, valor:0, n:0, temBase:false, pedId:pd.id, ciclo:pd.prodCasa.ciclo, parcelas:[]});
      x.qtd = r2(x.qtd+(Number(o.qtd)||0)); x.valor = r2(x.valor+(Number(o.valor)||0)); if(o.k!==b) x.n++; else { x.temBase = true; x.pedId = pd.id; x.ciclo = pd.prodCasa.ciclo; x.dia = o.dia || x.dia; x.parcelas.push(p); }
      if(!x.dia && o.dia) x.dia = o.dia; }); }); });
  return out;
}
/** Total e pago da obrigação do ciclo no Financeiro (para saber se um ajuste para baixo deixaria o pago maior que o devido). */
function cicloNoFinanceiro(pf, fornId, ciclo){
  var js = janelasDoCiclo(pf, fornId, ciclo), total = 0, pago = 0;
  js.forEach(function(x){ total = r2(total+x.valor); pago = r2(pago+Math.min(pagoJanela(pf, x.j.chave), x.j.total)); });
  return {total:total, pago:pago};
}

/**
 * reconciliarProducaoCasa(pr, pf, {hoje, por})
 * → {ops:[ação do pfReduz], pendencias:[…], semVinculo:[…], informacoes:[…], entregas:[…], total:{reconhecer, ajustar}}
 * hoje (AAAA-MM-DD) é obrigatório para decidir "ciclo fechado"; sem ele, todo ajuste para baixo vira pendência (falha fechada).
 */
function reconciliarProducaoCasa(pr, pf, opts){
  var o = opts || {}, hoje = /^\d{4}-\d{2}-\d{2}$/.test(String(o.hoje||"")) ? o.hoje : "", por = o.por || "", desde = /^\d{4}-\d{2}-\d{2}$/.test(String(o.desde||"")) ? o.desde : "", antigas = [];
  var vazio = {ops:[], pendencias:[], semVinculo:[], informacoes:[], entregas:[], total:{reconhecer:0, ajustar:0}};
  if(!pr || !pr.lancamentos || !pf || !Array.isArray(pf.pedidos) || !Array.isArray(pf.fornecedores)) return Object.assign(vazio, {naoCarregado:true});
  var existe = {}; pf.fornecedores.forEach(function(f){ if(f) existe[f.id] = f; });
  var sit = situacaoDoReconhecimento(pr, pf), rec = reconhecidoPorBase(pf), grupos = {}, pend = [], info = [], semV = [], ajustes = [], vistos = {};
  var entra = function(e, k, qtd, valor){ var g = grupos[e.fornId+"|"+e.ciclo] || (grupos[e.fornId+"|"+e.ciclo] = {type:"PF", op:"prod_casa_reconhecer", por:por, fornId:e.fornId, ciclo:e.ciclo, venc:e.venc, pessoa:e.pessoa, pessoaId:e.pessoaId, data:hoje || e.dia, origens:[]});
    g.origens.push({k:k, dia:e.dia, qtd:qtd, valor:r2(valor)}); };
  var ajusta = function(x, e, qtdAgora){
    var unit = x.qtd>0 ? x.valor/x.qtd : 0, depoisV = r2(qtdAgora*unit), delta = r2(depoisV-x.valor), c = cicloMensal(x.dia);
    var base = {tipo:"ajuste-bloqueado", origem:x.base, fornId:x.fornId, pessoa:e ? e.pessoa : (existe[x.fornId] || {}).nome || "", dia:x.dia, ciclo:x.ciclo, antes:{qtd:x.qtd, valor:x.valor}, depois:{qtd:qtdAgora, valor:depoisV}, diferenca:delta};
    if(desde && x.dia && x.dia<desde){ pend.push(Object.assign(base, {motivo:"anterior ao corte do automático"})); return; }
    if(!hoje || !c || hoje>c.ate){ pend.push(Object.assign(base, {motivo:"ciclo fechado"})); return; }
    if(x.parcelas.some(function(p){ return p.status==="Pago"; })){ pend.push(Object.assign(base, {motivo:"parcela paga"})); return; }
    var cf = cicloNoFinanceiro(pf, x.fornId, x.ciclo); if(cf.pago>r2(cf.total+delta)+0.005){ pend.push(Object.assign(base, {motivo:"valor já pago"})); return; }
    ajustes.push({type:"PF", op:"prod_casa_ajustar", por:por, fornId:x.fornId, origem:x.base, k:x.base+"+"+(x.n+1), dia:x.dia, qtd:r2(qtdAgora-x.qtd), valor:delta, antes:base.antes, depois:base.depois, motivo:qtdAgora>0 ? "quantidade corrigida na Produção" : "entrega cancelada na Produção", data:hoje});
  };
  sit.entregas.forEach(function(e){
    if(e.estado==="sem-vinculo" || !existe[e.fornId]){ semV.push({origem:e.origem, pessoa:e.pessoa, pessoaId:e.pessoaId, func:e.func, dia:e.dia, ciclo:e.ciclo, qtd:e.qtd, tarifa:e.tarifa, valor:e.valor, motivo:e.fornId==null ? "pessoa sem cadastro financeiro ligado" : "cadastro financeiro "+e.fornId+" não existe em Negociações"}); return; }
    var x = rec[e.fornId+"|"+e.origem]; if(x) vistos[e.fornId+"|"+e.origem] = 1;
    if(desde && e.dia<desde){ if(e.estado==="a-reconhecer" || (x && x.temBase && Math.abs(e.qtd-x.qtd)>0.0001)) antigas.push({origem:e.origem, pessoa:e.pessoa, dia:e.dia, ciclo:e.ciclo, qtd:e.qtd, valor:e.valor, estado:e.estado}); return; }   // antes do corte: nada automático
    if(x && x.temBase){   // já reconhecida: compara QUANTIDADE (tarifa nova não reprecifica)
      var dq = r2(e.qtd-x.qtd);
      if(dq>0.0001) entra(e, e.origem+"+"+(x.n+1), dq, dq*e.tarifa);
      else if(dq<-0.0001) ajusta(x, e, e.qtd);
      else if(Math.abs(e.valor-x.valor)>0.005) info.push({tipo:"tarifa-nao-reprecifica", origem:e.origem, pessoa:e.pessoa, dia:e.dia, reconhecido:x.valor, pelaTarifaDeHoje:e.valor});
      return; }
    if(e.estado==="a-reconhecer") entra(e, e.origemAcao, e.qtdAcao, e.valorAcao);   // entrega nova, ou sobra sobre pedido lançado à mão ("+L")
  });
  // entrega reconhecida que SUMIU da Produção (dia apagado ou zerado) = cancelamento
  Object.keys(rec).forEach(function(k){ var x = rec[k]; if(vistos[k] || !x.temBase || !(x.qtd>0.0001 || Math.abs(x.valor)>0.005)) return; ajusta(x, null, 0); });
  sit.divergencias.forEach(function(d){ if(d.tipo!=="produzido-menor-que-reconhecido") pend.push(d); });   // a queda de quantidade já virou ajuste ou pendência acima
  var ops = Object.keys(grupos).sort().map(function(k){ return grupos[k]; }).concat(ajustes);
  return {ops:ops, pendencias:pend, semVinculo:semV, informacoes:info, antesDoCorte:antigas, entregas:sit.entregas,
    total:{reconhecer:r2(Object.keys(grupos).reduce(function(t, k){ return t+grupos[k].origens.reduce(function(s, z){ return s+z.valor; }, 0); }, 0)), ajustar:r2(ajustes.reduce(function(t, a){ return t+a.valor; }, 0))}};
}

/** Aplica as operações num pf em memória com o reducer oficial. Não grava nada. → {pf, aplicadas, semEfeito:[{op, msg}]} (sem efeito = já estava aplicada ou foi recusada pelo reducer). */
function aplicarReconciliacao(pf, ops, pfReduz){
  var atual = pf, aplicadas = 0, semEfeito = [];
  (ops || []).forEach(function(a){ var r = pfReduz({pf:atual}, a); if(r && r.patch && r.patch.pf){ atual = r.patch.pf; aplicadas++; } else semEfeito.push({op:a.op, fornId:a.fornId, msg:(r && r.msg) || ""}); });
  return {pf:atual, aplicadas:aplicadas, semEfeito:semEfeito};
}

/** Até o estado parar de mudar (no máximo `voltas`): reconcilia, aplica e reconcilia de novo. Serve ao servidor e ao ensaio. → {pf, rodadas:[{ops, aplicadas}], final} (final.ops vazio = estável). */
function reconciliarAteEstabilizar(pr, pf, opts, pfReduz, voltas){
  var atual = pf, rodadas = [], final = null;
  for(var i = 0; i<(voltas || 3); i++){ final = reconciliarProducaoCasa(pr, atual, opts); if(!final.ops.length) break; var ap = aplicarReconciliacao(atual, final.ops, pfReduz); rodadas.push({ops:final.ops, aplicadas:ap.aplicadas, semEfeito:ap.semEfeito}); if(!ap.aplicadas) break; atual = ap.pf; final = null; }
  return {pf:atual, rodadas:rodadas, final:final || reconciliarProducaoCasa(pr, atual, opts)};
}

/**
 * SINAL DA ENTRADA DAS ENTREGAS (29/12/2026). A obrigação só nasce do que está na grade da Produção (pr.lancamentos, unidade CASA). Se a equipe registra as entregas fora do sistema,
 * nada é reconhecido e ninguém percebe: este sinal diz, com dados, se a grade está parada. Só lê.
 * → {ultimaEntrega, diasSemEntrega, ciclo, cicloDe, cicloAte, entregasNoCiclo, pecasNoCiclo, alerta, texto}   (alerta = grade sem entrega há DIAS_SEM_ENTREGA_ALERTA dias ou mais, ou ciclo aberto sem nenhuma entrega depois desse prazo)
 */
function sinalEntregasCasa(pr, hoje){
  var c = cicloMensal(hoje), dias = Object.keys((pr && pr.lancamentos) || {}).filter(function(d){ return /^\d{4}-\d{2}-\d{2}$/.test(d) && d<=hoje && (pr.lancamentos[d] || []).some(function(l){ return l && l.unidade==="CASA" && l.func && Number(l.qtd)>0; }); }).sort();
  var ult = dias[dias.length-1] || "", sem = ult ? Math.round((Date.parse(hoje+"T12:00:00Z")-Date.parse(ult+"T12:00:00Z"))/864e5) : null, n = 0, pc = 0;
  if(c) dias.forEach(function(d){ if(d<c.de || d>c.ate) return; pr.lancamentos[d].forEach(function(l){ if(l && l.unidade==="CASA" && l.func && Number(l.qtd)>0){ n++; pc += Number(l.qtd); } }); });
  var noCiclo = c ? Math.round((Date.parse(hoje+"T12:00:00Z")-Date.parse(c.de+"T12:00:00Z"))/864e5) : 0, br = function(d){ return d.split("-").reverse().join("/"); };
  var parada = sem==null || sem>=DIAS_SEM_ENTREGA_ALERTA, vazio = !!c && n===0 && noCiclo>=DIAS_SEM_ENTREGA_ALERTA, alerta = parada || vazio;
  var texto = !alerta ? "" : (ult ? "Grade sem entrega da casa desde "+br(ult)+" ("+sem+" dias)" : "Grade sem entrega da casa")+(vazio ? " · ciclo "+c.mes.slice(5)+"/"+c.mes.slice(0, 4)+" sem entrega lançada" : "");
  return {ultimaEntrega:ult, diasSemEntrega:sem, ciclo:c ? c.mes : "", cicloDe:c ? c.de : "", cicloAte:c ? c.ate : "", entregasNoCiclo:n, pecasNoCiclo:pc, alerta:alerta, texto:texto};
}

export { reconciliarProducaoCasa, aplicarReconciliacao, reconciliarAteEstabilizar, reconhecidoPorBase, sinalEntregasCasa, PRODUCAO_CASA_AUTO_DESDE, DIAS_SEM_ENTREGA_ALERTA };
