// Sorelly Admin · montagem — pages/producao/ProdPagamentoProducao.js
// Produção › PAGAMENTO POR PRODUÇÃO (Marcus, 19/11/2026: "faz uma tela da produção externa de pagamento por produção"; 22/11/2026: "dinheiro de novembro, peças de novembro e com ela agora é tudo aqui"):
// de cima para baixo: (1) escolha da pessoa e do mês; (2) três resumos lado a lado (Dinheiro, Peças, Com ela agora); (3) UMA linha por dia produzido: peças, valor da peça (R$ 0,45 de 16/11 em diante; antes, diária), valor do dia, ciclo (terça a segunda), quinta-feira do pagamento e situação;
// (4) Pagamentos da produção por ciclo (enviar ao Financeiro). INTERNAS (Marcus, 22/11/2026: "teria que ter a parte de pagamento por produção das internas, e no filtro alteraria para cada funcionária interna"): a mesma tela vale para cada funcionária interna; aí cada dia mostra o BÔNUS do dia (R$ 15, R$ 20 ou R$ 25, meta de 300 peças) e NÃO existe "bônus do mês": cada dia vale por si e a soma dos dias é o que ela recebe, EM DINHEIRO, no dia 12 do mês seguinte (ou segunda-feira, se cair no fim de semana); o bloco "Pagamentos da produção" envia isso ao Contas a pagar (forma Dinheiro). O ciclo de quinta-feira é só da produção externa. SEM botão "Marcar pago" (Marcus, 22/11/2026): o pago vem do Contas a pagar; a situação aqui só lê o que já estava baixado em pr.diasPagos. Só a diretoria.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { CASA_PECA_DESDE, precoPecaCasa, periodoCasa, diaDaSemana, faixasDe, eCasa, formatarDia, formatarInteiro, formatarReais, hojeSP, intervaloPeriodo, linhasDoPeriodo, dataPagBonus, ehExterna, listaExternas, nomeMes, premiacaoDoMes, quartaDaSemana, resumoExterna, somaDias, valorDiaCasa } from "@/apps/montagem/domain/producao";
import { AbaProdPagamentos } from "@/apps/montagem/pages/producao/ProdPagamentos";
import { Aviso, FaixaAzul, MenuFaixa, MIUDA, Raiz, emCasca, usePr } from "@/apps/montagem/pages/producao/visualProd";
import { e, useState } from "@/shared/react";

var cols0 = function(cols, f){ return cols.map(f); };
var cap = function(t){ return t ? t.charAt(0).toUpperCase()+t.slice(1) : t; };
var n0 = function(v){ return formatarInteiro(v); };

function AbaProdPagamentoProducao(props){
  var x = usePr(), pr = x.pr, hoje = hojeSP(), sP = useState(props && props.soTotal ? "t|"+props.soTotal : "e|Davila Aline"), sM = useState(hoje.slice(0, 7));   // props.soTotal ("ext" ou "int") e props.mes: o Fechamento (visão Consolidado) mostra só os totais do grupo, sem a barra
  if(!x.admin && !x.leitura) return e(Raiz,null, e(BlocoPainel,{titulo:"Fechamento", compacto:true}, e(Aviso,null, "Somente a diretoria acessa.")));
  var externas = listaExternas(pr), mes = (props && props.mes) || sM[0], ym = mes.split("-").map(Number), pm = premiacaoDoMes(pr, ym[0], ym[1]);
  var internas = (pr.funcionarias || []).filter(function(f){ return f.ativa; }).sort(function(x1, x2){ return x1.posicao-x2.posicao; }).map(function(f){ return f.nome; }).filter(function(n){ return !ehExterna(n); });   // as funcionárias internas ativas do Cadastro (sem a Dávila, a Leci e o Didi, que só têm produção externa) (não os nomes soltos dos lançamentos); quem também faz produção externa (Crisbele...) aparece nos dois grupos
  // a chave tem o grupo na frente porque a mesma pessoa pode estar nos dois; "t|" = visão do TOTAL de todas (Marcus, 24/11/2026: "coloca também por total")
  var grupos = [{t:"Total", itens:[["t|ext", "Total · Produção externa"], ["t|int", "Total · Internas"]]}, {t:"Produção externa", itens:externas.map(function(n){ return ["e|"+n, n]; })}, internas.length>0 && {t:"Internas", itens:internas.map(function(n){ return ["i|"+n, n]; })}].filter(Boolean);
  var chaves = []; grupos.forEach(function(g){ g.itens.forEach(function(o){ chaves.push(o[0]); }); });
  var chave = chaves.indexOf(sP[0])>=0 ? sP[0] : chaves[2], func = chave.slice(2), interna = chave.charAt(0)==="i", total = chave.charAt(0)==="t";
  var meses = [], my = Number(hoje.slice(0, 4)), mm = Number(hoje.slice(5, 7));   // últimos 12 meses, do mais novo para o mais antigo
  for(var im=0; im<12; im++){ meses.push([my+"-"+(mm<10 ? "0" : "")+mm, cap(nomeMes(my, mm))]); mm--; if(mm<1){ mm = 12; my--; } }
  var faixa = e(FaixaAzul,null,
    props && props.extraFaixa,   // seletor "Visão" da tela Fechamento
    e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Pessoa", e(MenuFaixa,{aria:"Pessoa", valor:chave, grupos:grupos, onChange:function(v){ sP[1](v); }})),
    e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Mês", e(MenuFaixa,{aria:"Mês", valor:mes, grupos:[{t:"", itens:meses}], larg:"w-36", onChange:function(v){ sM[1](v); }})));
  var iv = intervaloPeriodo("mes", mes+"-01"), dp = pr.diasPagos || {}, porDia = {};
  linhasDoPeriodo(pr, iv.from, iv.to, null).filter(eCasa).forEach(function(l){ var q = Number(l.qtd) || 0; if(q>0 && String(l.func).trim().toLowerCase()===String(func).trim().toLowerCase()) porDia[l.dia] = (porDia[l.dia] || 0)+q; });
  var linhas = Object.keys(porDia).sort().map(function(d){
    var pago = !!dp[func+"|"+d], pagarEm = quartaDaSemana(d), pe = periodoCasa(d);   // ciclo de terça a segunda, paga na quinta (22/11/2026); período fechado de 01/12 a 20/12/2026 paga até 29/12 (30/11/2026)
    return {id:d, dia:d, quando:formatarDia(d)+" · "+cap(diaDaSemana(d)), semana:pe ? formatarDia(pe.de).slice(0, 5)+" a "+formatarDia(pe.ate).slice(0, 5) : formatarDia(somaDias(pagarEm, -9)).slice(0, 5)+" a "+formatarDia(somaDias(pagarEm, -3)).slice(0, 5), pagarEm:formatarDia(pagarEm), pecas:porDia[d],
      porPeca:d<CASA_PECA_DESDE ? "Diária" : formatarReais(precoPecaCasa(func, d)), valor:valorDiaCasa(pr, func, d), pago:pago, situ:pago ? "Pago" : pagarEm<hoje ? "Atrasado" : "A pagar"};
  });
  var cols = [{k:"quando", t:"Dia"}, {k:"semana", t:"Ciclo"}, {k:"pagarEm", t:"Pagar em"}, {k:"pecas", t:"Peças", fmt:formatarInteiro}, {k:"porPeca", t:"Valor da peça"},
    {k:"valor", t:"Valor do dia", fmt:formatarReais}, {k:"situ", t:"Situação", cor:function(r){ return r.pago ? "text-success" : r.situ==="Atrasado" ? "text-danger" : "text-warning"; }}];
  var soma = function(ls, f){ return ls.reduce(function(t, r){ return t+(f(r) || 0); }, 0); };
  var totalRodape = function(ls){ return cols.map(function(c, i){
    if(i===0) return "TOTAL · "+ls.length;
    if(c.k==="pecas") return formatarInteiro(soma(ls, function(r){ return r.pecas; }));
    if(c.k==="valor") return formatarReais(soma(ls, function(r){ return r.valor; }));
    if(c.k==="situ") return "Pago "+formatarReais(soma(ls, function(r){ return r.pago ? r.valor : 0; }))+" · Falta "+formatarReais(soma(ls, function(r){ return r.pago ? 0 : r.valor; }));
    return ""; }); };
  // três resumos (vieram da Produção externa em 22/11/2026): cor só no estado (verde recebeu, amarelo falta)
  var r = resumoExterna(pr, ym[0], ym[1], func), nome = nomeMes(ym[0], ym[1]).toLowerCase()+" · "+func.split(" ")[0];
  var bloco = function(chave, titulo, itens){ return e(BlocoPainel,{key:chave, titulo:titulo, compacto:true}, e(TabelaPlanilha,{fina:true, cols:[{k:"r", t:"Item"}, {k:"v", t:"Valor", cor:function(l){ return l.cor || ""; }}], linhas:itens.map(function(l, i){ return {id:chave+i, r:l[0], v:l[1], cor:l[2]}; }), chave:"id", grade:true, semContagem:true, semLimpar:true, semFiltro:true})); };
  var barra = e(BlocoPainel,{key:"barra", titulo:"Fechamento · valores por dia · "+nomeMes(ym[0], ym[1]), dir:total ? "Total" : func, compacto:true}, faixa);
  if(total){
    // TOTAL de todas as pessoas do grupo no mês: uma linha por pessoa (Marcus, 24/11/2026)
    var ehExtT = func==="ext", linhasT, colsT;
    if(ehExtT){
      linhasT = externas.map(function(n){ var rt = resumoExterna(pr, ym[0], ym[1], n); return {id:n, pessoa:n, pecas:rt.pecas, valor:rt.valor, recebido:rt.recebido, aReceber:rt.aReceber, comEla:rt.comEla}; }).filter(function(l){ return l.pecas>0 || l.valor>0 || l.comEla>0; });
      colsT = [{k:"pessoa", t:"Pessoa"}, {k:"pecas", t:"Peças feitas", fmt:formatarInteiro}, {k:"valor", t:"Valor do mês", fmt:formatarReais}, {k:"recebido", t:"Já recebeu", fmt:formatarReais, cor:function(){ return "text-success"; }}, {k:"aReceber", t:"A receber", fmt:formatarReais, cor:function(r){ return r.aReceber>0 ? "text-warning" : "text-success"; }}, {k:"comEla", t:"Com ela agora", fmt:formatarInteiro}];
    } else {
      linhasT = pm.linhas.filter(function(l){ return internas.indexOf(l.nome)>=0 && ((l.pecas || 0)>0 || (l.valor || 0)>0); }).map(function(l){ return {id:l.nome, pessoa:l.nome, pecas:l.pecas || 0, valor:l.valor || 0}; });
      colsT = [{k:"pessoa", t:"Pessoa"}, {k:"pecas", t:"Peças do mês", fmt:formatarInteiro}, {k:"valor", t:"Valor dos dias", fmt:formatarReais}];
    }
    var somaT = function(ls, k){ return ls.reduce(function(t, r){ return t+(Number(r[k]) || 0); }, 0); };
    var rodapeT = function(ls){ return colsT.map(function(c, i){ return i===0 ? "TOTAL · "+ls.length : c.k==="pecas" || c.k==="comEla" ? formatarInteiro(somaT(ls, c.k)) : c.fmt ? formatarReais(somaT(ls, c.k)) : ""; }); };
    return emCasca(props && props.semRaiz, MIUDA, props && props.semBarra ? null : barra,
      e(BlocoPainel,{titulo:ehExtT ? "Total da produção externa" : "Total das internas", compacto:true},
        e(TabelaPlanilha,{key:"tt"+func+mes, fina:true, cols:colsT, linhas:linhasT, chave:"id", grade:true, semContagem:true, semLimpar:true, totalRodape:rodapeT, vazio:"Nenhuma produção neste mês."})));
  }
  // SERENITY e CASA são produções diferentes (Marcus, 24/11/2026): quem faz as duas (Crisbele) vê DUAS tabelas na mesma tela, uma em cima da outra. Em cima: Serenity, paga pela produção (bônus do dia, dinheiro dia 12). Embaixo: Casa, paga R$ 0,45 por peça (Pix na quinta).
  var ehI = internas.indexOf(func)>=0, ehE = externas.indexOf(func)>=0, doisLados = ehI && ehE, preI = doisLados ? "Empresa · " : "", preE = doisLados ? "Casa · " : "", secI = [];
  if(ehI){
    var li = pm.linhas.filter(function(l){ return l.nome===func; })[0] || {porDia:{}, bonusDia:{}, pecas:0, valor:0, f15:0, f20:0, f25:0};
    var dataPag = dataPagBonus(ym[0], ym[1]), mesFechado = mes<hoje.slice(0, 7);   // as internas recebem EM DINHEIRO, dia 12 do mês seguinte (segunda-feira se cair no fim de semana)
    var pagoBonus = (pr.pagos || {})["bonus|"+func+"|"+mes], situBonus = !mesFechado ? "Em andamento" : pagoBonus ? "Pago" : "A pagar";
    var diasI = Object.keys(li.porDia || {}).sort().filter(function(d){ return li.porDia[d]>0; });
    var linhasI = diasI.map(function(d){ var b = (li.bonusDia || {})[d] || 0; return {id:d, quando:formatarDia(d)+" · "+cap(diaDaSemana(d)), pagarEm:formatarDia(dataPag), pecas:li.porDia[d], faixa:b>0 ? formatarReais(b) : "Abaixo da meta", bonus:b, situ:situBonus}; });
    var colsI = [{k:"quando", t:"Dia"}, {k:"pagarEm", t:"Pagar em"}, {k:"pecas", t:"Peças", fmt:formatarInteiro}, {k:"faixa", t:"Faixa"}, {k:"bonus", t:"Valor do dia", fmt:formatarReais, cor:function(r){ return r.bonus>0 ? "text-success" : ""; }},
      {k:"situ", t:"Situação", cor:function(r){ return r.situ==="Pago" ? "text-success" : r.situ==="A pagar" ? "text-warning" : ""; }}];
    var totalI = function(ls){ return cols0(colsI, function(c, i){ return i===0 ? "TOTAL · "+ls.length : c.k==="pecas" ? formatarInteiro(soma(ls, function(r){ return r.pecas; })) : c.k==="bonus" ? formatarReais(soma(ls, function(r){ return r.bonus; })) : ""; }); };
    var nomeI = nomeMes(ym[0], ym[1]).toLowerCase()+" · "+func.split(" ")[0], dBr = dataPag.slice(8)+"/"+dataPag.slice(5, 7)+"/"+dataPag.slice(0, 4), diasTrab = diasI.length;
    var sumI = doisLados ? bloco("sI", preI+"Resumo de "+nomeI, [["Valor dos dias", formatarReais(li.valor || 0)], ["Já recebeu", formatarReais(pagoBonus ? (li.valor || 0) : 0), "text-success"], ["A receber", formatarReais(pagoBonus ? 0 : (li.valor || 0)), pagoBonus ? "text-success" : "text-warning"], ["Pagar em dinheiro", dBr], ["Peças do mês", n0(li.pecas || 0)], ["Dias com produção", n0(diasTrab)]]) :
      e("div",{key:"gridI", className:"grid grid-cols-1 items-stretch gap-0 md:grid-cols-3"},
        bloco("d", preI+"Dinheiro de "+nomeI, [["Valor dos dias", formatarReais(li.valor || 0)], ["Já recebeu", formatarReais(pagoBonus ? (li.valor || 0) : 0), "text-success"], ["A receber", formatarReais(pagoBonus ? 0 : (li.valor || 0)), pagoBonus ? "text-success" : "text-warning"], ["Pagar em dinheiro", dBr]]),
        bloco("p", preI+"Peças de "+nomeI, [["Peças do mês", n0(li.pecas || 0)], ["Dias com produção", n0(diasTrab)], ["Média por dia", diasTrab ? n0(Math.round((li.pecas || 0)/diasTrab)) : "—"], ["Faixas (R$ 15 · 20 · 25)", (li.faixas || faixasDe(func)).slice().reverse().map(function(f){ return f.min; }).join(" · ")+" peças"+(li.supervisora ? " · supervisora" : "")]]),
        bloco("c", preI+"Dias que valeram", [["Dias de R$ 15,00", n0(li.f15 || 0)], ["Dias de R$ 20,00", n0(li.f20 || 0)], ["Dias de R$ 25,00", n0(li.f25 || 0)], ["Situação", situBonus, situBonus==="Pago" ? "text-success" : situBonus==="A pagar" ? "text-warning" : ""]]));
    secI = [sumI,
      e(BlocoPainel,{key:"diasI", titulo:preI+"Dias produzidos", compacto:true},
        e(TabelaPlanilha,{key:"pi"+func+mes, fina:true, cols:colsI, linhas:linhasI, chave:"id", grade:true, semContagem:true, semLimpar:true, totalRodape:totalI, vazio:"Nenhuma produção neste mês."})),
      e(AbaProdPagamentos,{key:"gi"+func, func:func, interna:true, modo:"int", titulo:preI+"Pagamentos da produção", semRaiz:true})];
  }
  var sumE = doisLados ? bloco("sE", preE+"Resumo de "+nome, [["Valor do mês", formatarReais(r.valor)], ["Já recebeu", formatarReais(r.recebido), "text-success"], ["A receber", formatarReais(r.aReceber), r.aReceber>0 ? "text-warning" : "text-success"], ["Pagar por Pix", "Toda quinta-feira"], ["Peças feitas e devolvidas", n0(r.pecas)], ["Com ela agora", n0(r.comEla), r.comEla>0 ? "text-warning" : "text-success"]]) : null;
  var secE = !ehE && ehI ? [] : [
    sumE || e("div",{key:"gridE", className:"grid grid-cols-1 items-stretch gap-0 md:grid-cols-3"},
      bloco("d", preE+"Dinheiro de "+nome, [["Valor do mês", formatarReais(r.valor)], ["Já recebeu", formatarReais(r.recebido), "text-success"], ["A receber", formatarReais(r.aReceber), r.aReceber>0 ? "text-warning" : "text-success"], ["Enviado ao Financeiro", formatarReais(r.enviadoFin)]]),
      bloco("p", preE+"Peças de "+nome, [["Peças feitas e devolvidas", n0(r.pecas)], ["Dias com produção", n0(r.diasPecas)], ["Média por dia", r.diasPecas ? n0(Math.round(r.pecas/r.diasPecas)) : "—"], ["Valor por peça", formatarReais(precoPecaCasa(nome, hojeSP()))]]),
      bloco("c", preE+"Com ela agora", [["Enviadas a ela", n0(r.enviadoPecas)], ["Devolvidas à Sorelly", n0(r.devolvidoPecas), "text-success"], ["Com ela agora", n0(r.comEla), r.comEla>0 ? "text-warning" : "text-success"], ["Códigos com ela", n0(r.codigosComEla)]])),
    e(BlocoPainel,{key:"diasE", titulo:preE+"Dias produzidos", compacto:true},
      e(TabelaPlanilha,{key:"pp"+func+mes, fina:true, cols:cols, linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true, totalRodape:totalRodape, vazio:"Nenhuma produção externa neste mês."})),
    e(AbaProdPagamentos,{key:"g"+func, func:func, modo:"ext", titulo:preE+"Pagamentos da produção", semRaiz:true})];
  if(doisLados){
    // EMPRESA à esquerda e CASA à direita, lado a lado, cada linha com a MESMA altura (Marcus, 24/11/2026: "os blocos de casa do lado direito e da empresa do lado esquerdo")
    var celulas = []; for(var ic=0; ic<3; ic++){ celulas.push(e("div",{key:"ci"+ic, className:"flex min-w-0 flex-col [&>div]:flex-1 [&_section]:flex-1"}, secI[ic])); celulas.push(e("div",{key:"ce"+ic, className:"flex min-w-0 flex-col [&>div]:flex-1 [&_section]:flex-1"}, secE[ic])); }
    return emCasca(props && props.semRaiz, MIUDA, barra, e("div",{key:"lado", className:"grid grid-cols-1 items-stretch gap-x-0 gap-y-[3px] bg-white lg:grid-cols-2"}, celulas));
  }
  return emCasca(props && props.semRaiz, MIUDA, barra, secI, secE);
}
export { AbaProdPagamentoProducao };
