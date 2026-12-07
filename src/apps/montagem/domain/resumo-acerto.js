// Sorelly Admin — domain/resumo-acerto.js
// RESUMO GERAL DO ACERTO (Marcus, 30/11/2026): monta o resumo e as duas mensagens (cliente e empresa) SÓ a partir do acerto GRAVADO (registro em s.acertosConsignado, com a memória de cálculo).
// Nada é recalculado aqui e nada lê o formulário da tela: o que aparece é o que foi gravado. Este arquivo é PURO (sem React): a tela e o teste usam as mesmas funções.
import { reais } from "@/apps/montagem/domain/consignado";

var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
var dataBR = function(iso){ return iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : ""; };
var NOME_FORMA = {pix:"Pix", pix_representante:"Pix", link:"Link", credito:"Cartão de crédito", debito:"Cartão de débito", dinheiro:"Dinheiro", acerto_loja:"Acerto na loja"};
function formaTxt(p){ var n = NOME_FORMA[p.forma] || p.descricao || "Pagamento"; return n+(p.forma==="credito" && p.parcelas>1 ? " "+p.parcelas+"x" : ""); }
var NOME_CURTO = {pix:"Pix", pix_representante:"Pix", link:"Link", credito:"Crédito", debito:"Débito", dinheiro:"Dinheiro", acerto_loja:"Acerto na loja"};
function formaCurta(p){ var n = NOME_CURTO[p.forma] || p.descricao || "Pagamento"; return n+(p.forma==="credito" && p.parcelas>1 ? " "+p.parcelas+"x" : ""); }
var ehBolsinha = function(cod){ return /^MP0063/i.test(String(cod||"")); };   // mesma separação do bloco Vendas e pagamentos (Materiais de apoio x Bolsinhas)

// ctx.estPag(pagamento) → {pago, aguardando, conta} ou null (pagamento sem pedido ao Financeiro: dinheiro vale como confirmado); ctx.entrega = {estado:"pendente"|"entregue"|"nao", motivo, texto}
function resumoDoRegistro(reg, ctx){
  ctx = ctx || {}; var m = reg.memoria || {}, f = reg.formSnapshot || {}, bip = (f.devolucaoBip && f.devolucaoBip.resumo) || null, pags = reg.pagamentos || [];
  var est = ctx.estPag || function(){ return null; };
  var conf = 0, aguard = 0;
  var linhasPag = pags.map(function(p){
    var v = Math.max(0, r2((p.valor||0)-(p.divida||0))), es = est(p), status;
    if(p.forma==="acerto_loja") status = "pendente"; else if(es && !es.pago){ aguard += v; status = "aguardando"; } else { conf += v; status = "confirmado"; }
    return {forma:formaTxt(p), curta:formaCurta(p), valor:r2(p.valor), parteAcerto:v, dividaPaga:r2(p.divida||0), data:p.data||"", status:status, conta:es && es.conta ? es.conta : ""};
  });
  conf = r2(conf); aguard = r2(aguard);
  var divAnt = r2(m.dividaAnterior), divPaga = r2(m.abateDivida), divSaldo = Math.max(0, r2(divAnt-divPaga));
  var total = r2(reg.totalAPagar != null ? reg.totalAPagar : m.totalAPagar), pago = r2(m.pagoNoAcerto != null ? m.pagoNoAcerto : 0), saldo = Math.max(0, r2(m.restante != null ? m.restante-divSaldo : total-pago));   // 07/12/2026: pendência só do ACERTO ATUAL (a memória guarda o restante junto com a dívida; o saldo da dívida tem a tabela dela)
  var prox = reg.pecasProxCodigos || [], liberadas = reg.pecasProxLiberadas != null ? reg.pecasProxLiberadas : (m.pecasProximoMes||0);
  var brindes = (reg.brindesLancados || []).length, exc = r2(reg.excedenteBrinde);
  var conds = (reg.condicionaisSelecionadas || []).map(String);
  var devolvidas = bip ? bip.voltaram : null, naoDev = bip ? Math.max(0, (bip.saiu||0)-(bip.voltaram||0)) : (reg.pecasADevolver != null ? reg.pecasADevolver : null);
  var tr = m.trocasAjuste || 0;
  var entrega = ctx.entrega || {estado:"pendente"};
  var entregaTxt = entrega.estado==="entregue" ? "Entregue e assinada" : entrega.estado==="nao" ? "Não entregue: "+(entrega.motivo||"sem motivo")+(entrega.texto ? " ("+entrega.texto+")" : "") : "Pendente";
  var materiais = r2(m.materiais), bolsinhas = r2(m.kitApoio), tags = r2(m.tags), taxa = r2(m.taxaDeslocamento), multas = r2((m.multaPendente||0)+(m.multaAtrasoQuitacao||0));
  // RESUMO ÚNICO (07/12/2026): peças vendidas uma por linha (gravadas pela bipagem em devolucaoBip.resumo.vendidasItens; acerto antigo sem a lista = null, nunca inventada), materiais x bolsinhas e brindes Normal x BB
  var vit = bip && Array.isArray(bip.vendidasItens) ? bip.vendidasItens : null, vendidasLista = null;
  if(vit){ vendidasLista = []; vit.forEach(function(i){ for(var u = 0; u<Math.max(1, Math.floor(i.qtd||1)); u++) vendidasLista.push({codigo:i.codigo, valor:r2(i.valor)}); }); }
  var bolsBip = r2(((bip && bip.materiaisItens) || []).reduce(function(t, i){ return t+(ehBolsinha(i.codigo) ? (Number(i.valor)||0)*Math.max(1, i.qtd||1) : 0); }, 0));
  var brL = reg.brindesLancados || [];
  return {
    id:reg.id, nome:reg.rev, rep:reg.rep||"", data:reg.data||"", hora:reg.hora||"", prata:reg.modalidade==="prata",
    pendente:saldo>0.009, saldo:saldo, total:total, pago:pago, confirmado:conf, aguardando:aguard, dividaAnterior:divAnt, dividaPaga:divPaga, dividaSaldo:divSaldo,
    venda:r2(m.vendaDigitada != null ? m.vendaDigitada : reg.vendaBruta), trocas:r2(tr), garantiaUsada:r2(reg.garantiaUsada != null ? reg.garantiaUsada : m.garantiaUsada), garantiaSobra:r2(reg.creditoGarantiaSobra),
    vendaLiquida:r2(m.vendaLiquida), comissaoPct:m.comissaoPct, comissao:r2(m.comissao), valorAcerto:r2(m.valorAcerto), taxa:taxa, materiais:materiais, bolsinhas:bolsinhas, tags:tags, multas:multas, excedente:exc,
    conds:conds, pecasConds:f.devolucaoBip && f.devolucaoBip.resumo ? f.devolucaoBip.resumo.saiu : null, devolvidas:devolvidas, naoDevolvidas:naoDev, vendidas:bip ? bip.vendidas : (reg.pecasVendidas != null ? reg.pecasVendidas : null),
    brindes:brindes, brindeCodigos:(reg.brindesLancados||[]).map(function(b){ return b.codigo; }), prox:prox, proxLiberadas:liberadas,
    vendidasLista:vendidasLista, apoio:Math.max(0, r2(materiais-bolsBip)), bolsinhasTot:r2(bolsBip+bolsinhas), penRem:r2(m.perdaRemarcacaoPct), penAtr:r2(m.perdaAtrasoPct),
    brindesNormal:brL.filter(function(b){ return b.cat!=="bb"; }).map(function(b){ return {codigo:b.codigo, valor:r2(b.valor)}; }), brindesBB:brL.filter(function(b){ return b.cat==="bb"; }).map(function(b){ return {codigo:b.codigo, valor:r2(b.valor)}; }),
    proxValores:Array.isArray(reg.pecasProxValores) ? reg.pecasProxValores : [],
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
  var pagAc = x.pagamentos.filter(function(p){ return p.parteAcerto>0.009; });   // 07/12/2026: pagamento só da dívida anterior fica na tabela da dívida, nunca aqui
  if(pagAc.length) T.push({titulo:null, cab:["Pagamento", "Valor"], linhas:pagAc.map(function(p){ return [p.forma+(p.conta ? " · "+p.conta : "")+(p.status==="aguardando" ? " · aguardando" : p.status==="pendente" ? " · pendente" : ""), reais(p.parteAcerto), p.status==="aguardando" ? "espera" : p.status==="pendente" ? "erro" : ""]; })});
  T.push({titulo:"Situação do pagamento", linhas:[
    ["Total pago no acerto", reais(x.pago)],
    x.confirmado>0.009 && ["Total confirmado", reais(x.confirmado), "ok"],
    x.aguardando>0.009 && ["Aguardando confirmação", reais(x.aguardando), "espera"],
    ["Pendência financeira", x.pendente ? reais(x.saldo) : "R$ 0,00 · quitado", x.pendente ? "erro" : "ok", true]]});
  if(x.pendente) T.push({titulo:"Negociação", linhas:[["Situação", x.acordo ? "Registrada" : x.recusouNegociar ? "Recusada" : "Não feita"]]});
  if(x.dividaAnterior>0.009) T.push({titulo:"Dívida anterior", linhas:[["Dívida anterior", reais(x.dividaAnterior)], ["Pago nesta visita", reais(x.dividaPaga)], ["Saldo da dívida", reais(x.dividaSaldo), x.dividaSaldo>0.009 ? "erro" : "ok", true]]});
  return T.map(function(t){ return Object.assign({}, t, {linhas:t.linhas.filter(Boolean)}); });
}

// RESUMO ÚNICO DO ACERTO PARA WHATSAPP (diretoria, 07/12/2026): UMA mensagem só, a mesma para representante, revendedora e empresa (saíram "Copiar para cliente" e "Copiar para empresa").
// Sai só do acerto GRAVADO (resumoDoRegistro). Sem id do acerto, conta bancária nem comprovante. Linha sem valor não aparece. Dívida anterior nunca entra no Total pago do acerto.
var juntarE = function(a){ return a.length<2 ? a.join("") : a.slice(0, -1).join(", ")+" e "+a[a.length-1]; };
var menos = function(v){ return "−"+reais(Math.abs(v)); }, mais = function(v){ return "+"+reais(Math.abs(v)); };
var ng = function(t){ return "*"+t+"*"; };
// bloco = grupos de linhas; linha vazia/falsa some; grupos separados por uma linha em branco (formato aprovado pelo Marcus em 07/12/2026)
function bloco(){ return [].slice.call(arguments).map(function(g){ return (g || []).filter(function(t){ return t!==null && t!==undefined && t!==false && t!==0 && t!==""; }).join("\n"); }).filter(Boolean).join("\n\n"); }
var linhaPeca = function(i){ return i.codigo+(Number(i.valor)>0 ? " — "+reais(i.valor) : ""); };   // peça sem preço gravado: só o código (nada inventado)
function textoResumo(x){
  var SEP = "━━━━━━━━━━━━━━", lista = x.vendidasLista, nVend = lista ? lista.length : x.vendidas, matNaoDev = lista && x.naoDevolvidas!=null ? Math.max(0, x.naoDevolvidas-lista.length) : 0;
  var pecas = function(n){ return n+(n===1 ? " peça" : " peças"); };
  var topo = bloco(["*Revendedora:* "+x.nome, x.rep ? "*Representante:* "+x.rep : null, "*Data:* "+dataBR(x.data)+(x.hora ? " às "+x.hora : "")],
    ["📦 *CONDICIONAIS*", x.conds.length ? juntarE(x.conds) : "Nenhuma", x.pecasConds!=null && "Total de peças: "+ng(x.pecasConds), x.devolvidas!=null && "Devolvidas: "+ng(x.devolvidas), nVend!=null && "Vendidas: "+ng(nVend), matNaoDev>0 && "Materiais não devolvidos: "+ng(matNaoDev)]);
  var pen = [x.penRem>0 && "remarcação "+ng("−"+x.penRem+" p.p."), x.penAtr>0 && "atraso "+ng("−"+x.penAtr+" p.p.")].filter(Boolean);
  var fin = bloco(["💰 *RESUMO FINANCEIRO*", "Venda bruta: "+ng(reais(x.venda)), x.trocas!==0 && "Trocas: "+ng(x.trocas>0 ? mais(x.trocas) : menos(x.trocas)), x.garantiaUsada>0.009 && "Crédito de garantia: "+ng(menos(x.garantiaUsada)),
      "Venda líquida: "+ng(reais(x.vendaLiquida)), "Comissão ("+x.comissaoPct+"%): "+ng(menos(x.comissao)), pen.length && "Penalidades na comissão: "+pen.join(" · "), "Valor do acerto: "+ng(reais(x.valorAcerto))],
    [x.taxa>0.009 && "Taxa de deslocamento: "+ng(mais(x.taxa)), x.apoio>0.009 && "Materiais de apoio: "+ng(mais(x.apoio)), x.bolsinhasTot>0.009 && "Bolsinhas: "+ng(mais(x.bolsinhasTot)), x.tags>0.009 && "Tags danificadas: "+ng(mais(x.tags)),
      x.excedente>0.009 && "Diferença de brindes: "+ng(mais(x.excedente)), x.multas>0.009 && "Multas: "+ng(mais(x.multas))],
    [ng("TOTAL DO ACERTO: "+reais(x.total))]);
  var pagAc = x.pagamentos.filter(function(p){ return p.parteAcerto>0.009; });
  var pag = bloco(["💳 *PAGAMENTOS DO ACERTO*"].concat(pagAc.length ? pagAc.map(function(p){ return p.curta+": "+ng(reais(p.parteAcerto))+(p.status==="aguardando" ? " (aguardando confirmação)" : p.status==="pendente" ? " (pendente)" : ""); }) : ["Nenhum pagamento lançado."]),
    ["Total pago: "+ng(reais(x.pago)), "Confirmado: "+ng(reais(x.confirmado)), "Aguardando: "+ng(reais(x.aguardando)), "Falta pagar: "+ng(reais(x.saldo))],
    [x.pendente ? "🔴 "+ng("VALOR EM ABERTO: "+reais(x.saldo)) : x.aguardando>0.009 ? "🟡 *PAGO, AGUARDANDO CONFIRMAÇÃO*" : "🟢 *ACERTO QUITADO*"]);
  var div = null;
  if(x.dividaAnterior>0.009){ var pagDv = x.pagamentos.filter(function(p){ return p.dividaPaga>0.009; });
    div = bloco(["📋 *DÍVIDA ANTERIOR*", "Valor pendente: "+ng(reais(x.dividaAnterior))].concat(pagDv.map(function(p){ return "Pago via "+p.curta+": "+ng(reais(p.dividaPaga))+(p.status==="aguardando" ? " (aguardando confirmação)" : ""); }))
      .concat([!pagDv.length && x.dividaPaga>0.009 && "Pago nesta visita: "+ng(reais(x.dividaPaga)), ng("Saldo restante: "+reais(x.dividaSaldo))])); }
  var vend = lista ? bloco(["🛍️ "+ng("PEÇAS VENDIDAS | "+pecas(lista.length))], lista.map(linhaPeca), [ng("Total das peças vendidas: "+reais(lista.reduce(function(t, i){ return t+i.valor; }, 0)))])
    : nVend ? bloco(["🛍️ "+ng("PEÇAS VENDIDAS | "+pecas(nVend)), "Lista das peças não gravada neste acerto."]) : null;
  var nB = x.brindesNormal.length+x.brindesBB.length;
  var bri = bloco(["🎁 "+ng("BRINDES"+(nB ? " | "+pecas(nB) : "")), !nB && "Nenhum"], x.brindesNormal.length && ["*Normal:*"].concat(x.brindesNormal.map(linhaPeca)), x.brindesBB.length && ["*BB:*"].concat(x.brindesBB.map(linhaPeca)));
  var en = x.entrega || {}, cN = (en.conds || []).map(function(c){ return String(c && c.numero ? c.numero : c); });
  var prox = bloco(["📅 "+ng("PEÇAS DO PRÓXIMO MÊS"+(x.proxLiberadas ? " | "+x.prox.length+" de "+x.proxLiberadas : ""))],
    x.proxLiberadas ? (x.prox.length ? x.prox.map(function(c, i){ return linhaPeca({codigo:c, valor:x.proxValores[i]}); }) : ["Nenhuma lançada"]) : ["Nenhuma liberada"],
    ["🚚 *NOVO KIT:* "+(en.estado==="entregue" ? "entregue e assinado" : en.estado==="nao" ? "não entregue ("+(en.motivo || "sem motivo")+(en.texto ? ", "+en.texto : "")+")" : "entrega pendente"), en.estado==="entregue" && cN.length ? "Condicionais: "+juntarE(cN) : null]);
  var cab = [SEP, "✅ *ACERTO FINALIZADO | SORELLY*", SEP, "", topo].join("\n");
  return [cab, fin, pag, div, vend, bri, prox].filter(Boolean).join("\n\n"+SEP+"\n\n")+"\n\n"+SEP+"\n*Sorelly Joias*";
}

export { resumoDoRegistro, tabelasDoResumo, textoResumo };

