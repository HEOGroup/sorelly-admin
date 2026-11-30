// Sorelly Admin — domain/resumo-acerto.js
// RESUMO GERAL DO ACERTO (Marcus, 30/11/2026): monta o resumo e as duas mensagens (cliente e empresa) SÓ a partir do acerto GRAVADO (registro em s.acertosConsignado, com a memória de cálculo).
// Nada é recalculado aqui e nada lê o formulário da tela: o que aparece é o que foi gravado. Este arquivo é PURO (sem React): a tela e o teste usam as mesmas funções.
import { reais } from "@/apps/montagem/domain/consignado";

var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
var dataBR = function(iso){ return iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : ""; };
var NOME_FORMA = {pix:"Pix", pix_representante:"Pix", link:"Link", credito:"Cartão de crédito", debito:"Cartão de débito", dinheiro:"Dinheiro", acerto_loja:"Acerto na loja"};
function formaTxt(p){ var n = NOME_FORMA[p.forma] || p.descricao || "Pagamento"; return n+(p.forma==="credito" && p.parcelas>1 ? " "+p.parcelas+"x" : ""); }

// ctx.estPag(pagamento) → {pago, aguardando, conta} ou null (pagamento sem pedido ao Financeiro: dinheiro vale como confirmado); ctx.entrega = {estado:"pendente"|"entregue"|"nao", motivo, texto}
function resumoDoRegistro(reg, ctx){
  ctx = ctx || {}; var m = reg.memoria || {}, f = reg.formSnapshot || {}, bip = (f.devolucaoBip && f.devolucaoBip.resumo) || null, pags = reg.pagamentos || [];
  var est = ctx.estPag || function(){ return null; };
  var conf = 0, aguard = 0;
  var linhasPag = pags.map(function(p){
    var v = Math.max(0, r2((p.valor||0)-(p.divida||0))), es = est(p), status;
    if(p.forma==="acerto_loja") status = "pendente"; else if(es && !es.pago){ aguard += v; status = "aguardando"; } else { conf += v; status = "confirmado"; }
    return {forma:formaTxt(p), valor:r2(p.valor), parteAcerto:v, dividaPaga:r2(p.divida||0), data:p.data||"", status:status, conta:es && es.conta ? es.conta : ""};
  });
  conf = r2(conf); aguard = r2(aguard);
  var divAnt = r2(m.dividaAnterior), divPaga = r2(m.abateDivida), divSaldo = Math.max(0, r2(divAnt-divPaga));
  var total = r2(reg.totalAPagar != null ? reg.totalAPagar : m.totalAPagar), pago = r2(m.pagoNoAcerto != null ? m.pagoNoAcerto : 0), saldo = Math.max(0, r2(m.restante != null ? m.restante : total-pago));
  var prox = reg.pecasProxCodigos || [], liberadas = reg.pecasProxLiberadas != null ? reg.pecasProxLiberadas : (m.pecasProximoMes||0);
  var brindes = (reg.brindesLancados || []).length, exc = r2(reg.excedenteBrinde);
  var conds = (reg.condicionaisSelecionadas || []).map(String);
  var devolvidas = bip ? bip.voltaram : null, naoDev = bip ? Math.max(0, (bip.saiu||0)-(bip.voltaram||0)) : (reg.pecasADevolver != null ? reg.pecasADevolver : null);
  var tr = m.trocasAjuste || 0;
  var entrega = ctx.entrega || {estado:"pendente"};
  var entregaTxt = entrega.estado==="entregue" ? "Entregue e assinada" : entrega.estado==="nao" ? "Não entregue: "+(entrega.motivo||"sem motivo")+(entrega.texto ? " ("+entrega.texto+")" : "") : "Pendente";
  var materiais = r2(m.materiais), bolsinhas = r2(m.kitApoio), tags = r2(m.tags), taxa = r2(m.taxaDeslocamento), multas = r2((m.multaPendente||0)+(m.multaAtrasoQuitacao||0));
  return {
    id:reg.id, nome:reg.rev, rep:reg.rep||"", data:reg.data||"", hora:reg.hora||"", prata:reg.modalidade==="prata",
    pendente:saldo>0.009, saldo:saldo, total:total, pago:pago, confirmado:conf, aguardando:aguard, dividaAnterior:divAnt, dividaPaga:divPaga, dividaSaldo:divSaldo,
    venda:r2(m.vendaDigitada != null ? m.vendaDigitada : reg.vendaBruta), trocas:r2(tr), garantiaUsada:r2(reg.garantiaUsada != null ? reg.garantiaUsada : m.garantiaUsada), garantiaSobra:r2(reg.creditoGarantiaSobra),
    vendaLiquida:r2(m.vendaLiquida), comissaoPct:m.comissaoPct, comissao:r2(m.comissao), valorAcerto:r2(m.valorAcerto), taxa:taxa, materiais:materiais, bolsinhas:bolsinhas, tags:tags, multas:multas, excedente:exc,
    conds:conds, pecasConds:f.devolucaoBip && f.devolucaoBip.resumo ? f.devolucaoBip.resumo.saiu : null, devolvidas:devolvidas, naoDevolvidas:naoDev, vendidas:bip ? bip.vendidas : (reg.pecasVendidas != null ? reg.pecasVendidas : null),
    brindes:brindes, brindeCodigos:(reg.brindesLancados||[]).map(function(b){ return b.codigo; }), prox:prox, proxLiberadas:liberadas,
    pagamentos:linhasPag, recusouNegociar:!!reg.recusouNegociar, acordo:!!reg.acordo, entrega:entrega, entregaTxt:entregaTxt, trocasLista:reg.trocas||[], tagsLista:null
  };
}

// linhas das tabelas da tela: cada tabela = {titulo, cab, linhas:[[rótulo, valor, classe de cor, forte]]}; classe de cor: "ok", "erro", "espera", "ouro" (a tela traduz para as cores do padrão)
function tabelasDoResumo(x){
  var T = [], sinal = function(v){ return (v>0 ? "+ " : "− ")+reais(Math.abs(v)); };
  T.push({titulo:"Condicionais e peças", linhas:[
    ["Data do acerto", dataBR(x.data)+(x.hora ? " · "+x.hora : "")],
    ["Condicionais conferidas", x.conds.length ? x.conds.join(", ") : "—"],
    x.pecasConds!=null && ["Peças que saíram", String(x.pecasConds)],
    x.devolvidas!=null && ["Peças devolvidas", String(x.devolvidas)],
    x.naoDevolvidas!=null && ["Peças não devolvidas", String(x.naoDevolvidas), x.naoDevolvidas>0 ? "espera" : ""],
    x.vendidas!=null && ["Peças vendidas", String(x.vendidas)]]});
  T.push({titulo:"Resumo financeiro", linhas:[
    ["Venda bruta", reais(x.venda)],
    x.trocas!==0 && ["Trocas", sinal(x.trocas)],
    x.garantiaUsada>0.009 && ["Crédito de garantia", "− "+reais(x.garantiaUsada)],
    ["Venda líquida", reais(x.vendaLiquida), "", true],
    ["Comissão ("+x.comissaoPct+"%)", reais(x.comissao)],
    ["Valor do acerto", reais(x.valorAcerto)],
    x.taxa>0 && ["Taxa de deslocamento", "+ "+reais(x.taxa)],
    x.materiais>0 && ["Materiais", "+ "+reais(x.materiais)],
    x.bolsinhas>0 && ["Bolsinhas", "+ "+reais(x.bolsinhas)],
    x.tags>0 && ["Tags danificadas", "+ "+reais(x.tags)],
    x.excedente>0 && ["Brinde a mais", "+ "+reais(x.excedente)],
    x.multas>0 && ["Multas", "+ "+reais(x.multas)],
    ["Total do acerto", reais(x.total), "ouro", true]]});
  T.push({titulo:"Brindes e próximo mês", linhas:[
    ["Brindes", x.brindes ? x.brindes+" peça(s)" : "Nenhum"],
    ["Peças do próximo mês", x.proxLiberadas ? x.prox.length+" de "+x.proxLiberadas+" liberada(s)" : "Nenhuma liberada"],
    ["Entrega do novo kit", x.entregaTxt, x.entrega.estado==="entregue" ? "ok" : x.entrega.estado==="nao" ? "erro" : "espera"]]});
  if(x.pagamentos.length) T.push({titulo:null, cab:["Pagamento", "Valor"], linhas:x.pagamentos.map(function(p){ return [p.forma+(p.conta ? " · "+p.conta : "")+(p.status==="aguardando" ? " · aguardando" : p.status==="pendente" ? " · pendente" : ""), reais(p.valor), p.status==="aguardando" ? "espera" : p.status==="pendente" ? "erro" : ""]; })});
  T.push({titulo:"Situação do pagamento", linhas:[
    ["Total pago no acerto", reais(x.pago)],
    x.confirmado>0.009 && ["Total confirmado", reais(x.confirmado), "ok"],
    x.aguardando>0.009 && ["Aguardando confirmação", reais(x.aguardando), "espera"],
    ["Pendência financeira", x.pendente ? reais(x.saldo) : "R$ 0,00 · quitado", x.pendente ? "erro" : "ok", true]]});
  if(x.pendente) T.push({titulo:"Negociação", linhas:[["Situação", x.acordo ? "Registrada" : x.recusouNegociar ? "Recusada" : "Não feita"]]});
  if(x.dividaAnterior>0.009) T.push({titulo:"Dívida anterior", linhas:[["Dívida anterior", reais(x.dividaAnterior)], ["Pago nesta visita", reais(x.dividaPaga)], ["Saldo da dívida", reais(x.dividaSaldo), x.dividaSaldo>0.009 ? "erro" : "ok", true]]});
  return T.map(function(t){ return Object.assign({}, t, {linhas:t.linhas.filter(Boolean)}); });
}

// Mensagem para a CLIENTE (WhatsApp): só o que é dela. Sem custo, sem comissão da representante, sem conta bancária nem comprovante.
function textoCliente(x){
  var pg = x.pagamentos.map(function(p){ return "• "+p.forma+": "+reais(p.valor)+(p.data ? " ("+dataBR(p.data)+")" : ""); });
  var l = [
    "Olá, *"+String(x.nome||"").split(" ")[0]+"*! Segue o resumo do seu acerto"+(x.prata ? " (*Kit 100% Prata*)" : "")+" ✨",
    "🗓️ *Data:* "+dataBR(x.data),
    "",
    "🛍️ *Vendas:* "+reais(x.venda),
    x.trocas!==0 ? "🔄 *Trocas:* "+(x.trocas>0 ? "+ " : "− ")+reais(Math.abs(x.trocas)) : null,
    x.garantiaUsada>0.009 ? "🛡️ *Crédito de garantia:* − "+reais(x.garantiaUsada) : null,
    "📊 *Comissão:* "+x.comissaoPct+"%",
    "💎 *Valor do acerto:* "+reais(x.valorAcerto),
    x.taxa>0 ? "🚚 *Taxa de deslocamento:* "+reais(x.taxa) : null,
    x.excedente>0 ? "🎁 *Brinde a mais:* "+reais(x.excedente) : null,
    x.tags>0 ? "🏷️ *Tags danificadas:* "+reais(x.tags) : null,
    x.bolsinhas>0 ? "👜 *Bolsinhas:* "+reais(x.bolsinhas) : null,
    x.materiais>0 ? "📦 *Materiais não devolvidos:* "+reais(x.materiais) : null,
    x.multas>0 ? "⚠️ *Multas:* "+reais(x.multas) : null,
    "💰 *Total a pagar:* "+reais(x.total),
    "",
    pg.length ? "💳 *Pagamentos:*" : "Nenhum pagamento lançado."].concat(pg).concat([
    x.pendente ? "⚠️ *Valor restante:* "+reais(x.saldo) : "✅ *Acerto quitado*",
    x.aguardando>0.009 ? "⏳ *Aguardando confirmação:* "+reais(x.aguardando) : null,
    x.dividaAnterior>0.009 ? "📌 *Dívida anterior:* "+reais(x.dividaAnterior)+" · paga agora "+reais(x.dividaPaga)+" · saldo "+reais(x.dividaSaldo) : null,
    "",
    "🎁 *Brindes:* "+(x.brindes ? x.brindes+" peça(s)" : "nenhum"),
    x.proxLiberadas>0 ? "🗓️ *Peças liberadas para o próximo mês:* "+x.proxLiberadas+(x.prox.length ? " ("+x.prox.join(", ")+")" : "") : null,
    "",
    "Obrigada pela parceria! 💛 *Sorelly Joias*"]);
  return l.filter(function(t){ return t!==null && t!==undefined && t!==false; }).join("\n");
}

// Mensagem para a EMPRESA (grupo): completa e operacional. Diz quando a entrega do próximo kit ainda está pendente.
function textoEmpresa(x){
  var pg = x.pagamentos.map(function(p){ return "• "+p.forma+" "+reais(p.valor)+(p.dividaPaga>0 ? " (dívida anterior "+reais(p.dividaPaga)+")" : "")+" — "+(p.status==="confirmado" ? "CONFIRMADO" : p.status==="aguardando" ? "AGUARDANDO CONFIRMAÇÃO" : "PENDENTE")+(p.conta ? " · "+p.conta : ""); });
  var l = [
    "*ACERTO FECHADO* — "+x.nome+(x.prata ? " · KIT 100% PRATA" : ""),
    "Representante: "+(x.rep||"—")+" · Revendedora: "+x.nome+" · "+dataBR(x.data)+(x.hora ? " "+x.hora : ""),
    "Acerto: "+x.id,
    "Condicionais conferidas: "+(x.conds.length ? x.conds.join(", ") : "—")+(x.pecasConds!=null ? " ("+x.pecasConds+" peças)" : ""),
    "Peças: vendidas "+(x.vendidas!=null ? x.vendidas : "—")+" · devolvidas "+(x.devolvidas!=null ? x.devolvidas : "—")+" · não devolvidas "+(x.naoDevolvidas!=null ? x.naoDevolvidas : "—"),
    "Venda bruta "+reais(x.venda)+(x.trocas!==0 ? " · trocas "+(x.trocas>0 ? "+" : "−")+reais(Math.abs(x.trocas)) : "")+(x.garantiaUsada>0.009 ? " · garantia −"+reais(x.garantiaUsada) : "")+" · líquida "+reais(x.vendaLiquida),
    "Comissão "+x.comissaoPct+"% = "+reais(x.comissao)+" · valor do acerto "+reais(x.valorAcerto),
    (x.taxa>0 || x.materiais>0 || x.bolsinhas>0 || x.tags>0 || x.excedente>0 || x.multas>0) ? "Cobranças: "+[x.taxa>0 && "taxa "+reais(x.taxa), x.materiais>0 && "materiais "+reais(x.materiais), x.bolsinhas>0 && "bolsinhas "+reais(x.bolsinhas), x.tags>0 && "tags "+reais(x.tags), x.excedente>0 && "brinde a mais "+reais(x.excedente), x.multas>0 && "multas "+reais(x.multas)].filter(Boolean).join(" · ") : null,
    "*Total do acerto "+reais(x.total)+"*",
    pg.length ? "Pagamentos:" : "Pagamentos: nenhum lançado"].concat(pg).concat([
    "Pago no acerto "+reais(x.pago)+" · confirmado "+reais(x.confirmado)+" · aguardando "+reais(x.aguardando)+" · "+(x.pendente ? "PENDÊNCIA "+reais(x.saldo)+(x.acordo ? " (acordo salvo)" : x.recusouNegociar ? " (não quis negociar — NP 48h úteis)" : "") : "QUITADO"),
    x.dividaAnterior>0.009 ? "Dívida anterior: "+reais(x.dividaAnterior)+" · paga "+reais(x.dividaPaga)+" · saldo "+reais(x.dividaSaldo) : null,
    "Garantia: "+(x.garantiaUsada>0.009 ? "usada "+reais(x.garantiaUsada) : "sem uso")+(x.garantiaSobra>0.009 ? " · sobra "+reais(x.garantiaSobra) : ""),
    "Brindes: "+(x.brindes ? x.brindes+" peça(s) — "+x.brindeCodigos.join(", ") : "nenhum"),
    "Peças do próximo mês: "+(x.proxLiberadas ? x.prox.length+" de "+x.proxLiberadas+(x.prox.length ? " — "+x.prox.join(", ") : "") : "nenhuma liberada"),
    "Entrega do próximo kit: "+(x.entrega.estado==="pendente" ? "PENDENTE (ainda não entregue)" : x.entregaTxt)]);
  return l.filter(function(t){ return t!==null && t!==undefined && t!==false; }).join("\n");
}

export { resumoDoRegistro, tabelasDoResumo, textoCliente, textoEmpresa };
