// Sorelly Admin · montagem — pages/producao/ProdFechamento.js
// Produção › FECHAMENTO POR PESSOA (Marcus, 28/11/2026): abrir um mês, escolher uma pessoa e ver QUAL trabalho ela fez, QUEM conferiu, QUANTO ela tem a receber, COMO o sistema chegou ao valor e o QUE já foi pago.
// As contas ficam em domain/producao-fechamento.js (só lê o estado s.pr, usa as regras de sempre). Duas origens: EXEMPLO (dados fictícios, vive só nesta tela, dá para conferir e reabrir lote à vontade) e DADOS REAIS (só leitura das contas; conferir e reabrir grava de verdade).
// Três frentes por pessoa: Externa (R$ por peça aprovada, lote = nota de devolução), Serenity (bônus por dia) e Sorelly (só anota peças). Mesmo visual da tela Pagamento por produção (BlocoPainel, TabelaPlanilha, MenuFaixa). Só a diretoria.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { formatarDia, formatarInteiro, formatarReais, hojeSP, nomeMes, pagamentosDaProducao, pessoaDaProducao } from "@/apps/montagem/domain/producao";
import { chaveLote, fechamentoDoMes } from "@/apps/montagem/domain/producao-fechamento";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { AbaProdPagamentoProducao } from "@/apps/montagem/pages/producao/ProdPagamentoProducao"; // performance-ok: o Estoque e o Fechamento juntam telas antigas do mesmo setor (01/12/2026); as rotas antigas deixaram de existir, então não há pacote repetido
import { AbaProdPagamentos } from "@/apps/montagem/pages/producao/ProdPagamentos"; // performance-ok: os pagamentos por ciclo (envio ao Financeiro) já existiam na tela Pagamento por produção; agora ficam no Fechamento por pessoa
import { usePf } from "@/apps/montagem/pages/pf/ui"; // performance-ok: só lê os pedidos do Financeiro para conferir o que a Produção marcou como pago (mesmo uso de ProdPagamentos)
import { Aviso, BtFaixa, FaixaAzul, MenuFaixa, MIUDA, Raiz, emCasca, usePr } from "@/apps/montagem/pages/producao/visualProd";
import { e, useState } from "@/shared/react";

var cap = function(t){ return t ? t.charAt(0).toUpperCase()+t.slice(1) : t; };
var soma = function(ls, k){ return ls.reduce(function(t, r){ return t+(Number(r[k]) || 0); }, 0); };
var cor$ = function(v){ return v>0 ? "text-success" : v<0 ? "text-danger" : ""; };

// Amanda de Oliveira e Amanda de Miranda são a MESMA pessoa (Marcus, 01/12/2026): a tela mostra uma linha só; cada frente guarda o nome de origem (`origem`) para as contas e a conferência dos lotes continuarem iguais. O histórico não muda.
function juntaPessoas(lista){
  var por = {}, ordem = [];
  lista.forEach(function(p){
    var g = pessoaDaProducao(p.nome), a = por[g] || (por[g] = {nome:g, origens:[], frentes:[], entregue:0, aprovada:0, devido:0, pago:0, saldo:0, semConferencia:0}); if(!por[g].ok){ por[g].ok = 1; ordem.push(g); }
    a.origens.push(p.nome); p.frentes.forEach(function(fr){ a.frentes.push(Object.assign({}, fr, {origem:p.nome})); });
    ["entregue", "aprovada", "devido", "pago", "saldo", "semConferencia"].forEach(function(k){ a[k] = Math.round((a[k]+p[k])*100)/100; }); });
  return ordem.map(function(g){ return por[g]; });
}
var brDia = function(d){ return d ? d.slice(8)+"/"+d.slice(5, 7) : "—"; };
var nome1 = function(n){ return String(n || "").split(" ")[0]; };

function AbaProdFechamentoPessoa(props){
  // FECHAMENTO (02/12/2026, Marcus): duas visões na mesma tela. CONSOLIDADO = todas as colaboradoras juntas (indicadores, quem recebe, vencimentos, totais). POR PESSOA = escolhe a colaboradora e vê resultados, regras, calendário, produção diária, pagamentos anteriores, saldo, conferência e liberação.
  // Abre no mês que FECHOU (em dezembro/2026: novembro), com dados reais e a data real do sistema. Só a apresentação mudou: as contas são as de domain/producao-fechamento.js e domain/producao.js.
  var x = usePr(), cf = usePf(), hoje = hojeSP(), mesAnterior = (function(){ var a = Number(hoje.slice(0, 4)), m = Number(hoje.slice(5, 7))-1; if(m<1){ m = 12; a--; } return a+"-"+(m<10 ? "0" : "")+m; })();
  var modo = (props && props.modo) || "pessoa", veValores = !!(props && props.veValores);
  var sM = useState((props && props.mesInicial) || mesAnterior), sPl = useState((props && props.pessoa) || ""), sMsg = useState("");
  if(!x.admin && !x.leitura && !x.confere) return e(Raiz,null, e(BlocoPainel,{titulo:"Fechamento", compacto:true}, e(Aviso,null, "Somente a diretoria e quem confere acessam.")));
  var pessoaSel = props && props.pessoa!==undefined ? props.pessoa : sPl[0], setPessoa = (props && props.setPessoa) || sPl[1];
  var pr = x.pr, ym = sM[0].split("-").map(Number), hojeRef = hoje;
  var f = fechamentoDoMes(pr, ym[0], ym[1], hojeRef), grupos = juntaPessoas(f.pessoas), nomes = grupos.map(function(p){ return p.nome; });
  var escolhida = modo==="consolidado" ? "todas" : nomes.indexOf(pessoaSel)>=0 ? pessoaSel : ((grupos.filter(function(p){ return p.devido>0.004; })[0] || grupos[0] || {nome:"todas"}).nome), podeGravar = x.admin || x.confere;
  // CONFERÊNCIA COM O FINANCEIRO: dia marcado como pago na Produção, mas o pedido do Financeiro ainda tem parcela pendente (caso do complemento da Amanda: R$ 273,15). Só aponta; não muda nada.
  var pedidosPf = (cf.pf && cf.pf.pedidos) || [], todosPag = pagamentosDaProducao(pr, hojeRef), noMes = function(q){ return (q.dias && q.dias.length && q.dias[0].slice(0, 7)===sM[0]) || (!q.dias.length && String(q.id).slice(-7)===sM[0]); };
  var pendFin = []; todosPag.filter(function(q){ return q.pago && q.tipo==="Produção externa" && noMes(q); }).forEach(function(q){ [q.envio, q.envio2].forEach(function(env){ var ped = env && pedidosPf.filter(function(z){ return z.numero===env.numero; })[0], pend = ped ? (ped.parcelas||[]).filter(function(z){ return z.status!=="Pago"; }) : []; if(pend.length) pendFin.push({pessoa:q.pessoa, valor:Math.round(pend.reduce(function(t, z){ return t+(Number(z.valor)||0); }, 0)*100)/100, venc:pend[0].venc, numero:env.numero}); }); });
  var abertos = todosPag.filter(function(q){ return !q.pago && q.valor>0.004 && noMes(q); });   // pagamentos em aberto do mês (os mesmos do Direcionar)
  var meses = [], my = Number(hoje.slice(0, 4)), mm = Number(hoje.slice(5, 7));
  for(var im=0; im<12; im++){ meses.push([my+"-"+(mm<10 ? "0" : "")+mm, cap(nomeMes(my, mm))]); mm--; if(mm<1){ mm = 12; my--; } }
  // conferir e reabrir: grava de verdade pelo estado da produção
  var acao = function(op, dados){ var ok = x.exec(op, dados); sMsg[1](ok ? "Feito." : "Nada foi mudado."); return ok; };
  var r2 = function(n){ return Math.round(n*100)/100; };
  // vencimento, liberação do RH, conferência e conferência do Financeiro de cada pessoa
  var infoDe = function(p){
    var mine = abertos.filter(function(q){ return q.pessoa===p.nome; }), aberto = r2(mine.reduce(function(t, q){ return t+q.valor; }, 0));
    var ext = mine.filter(function(q){ return q.tipo==="Produção externa"; }), venc = mine.map(function(q){ return q.data; }).sort()[0] || "";
    var lib = !ext.length ? "—" : ext.every(function(q){ return q.liberado; }) ? "Liberada" : ext.some(function(q){ return q.liberado; }) ? "Parcial" : "Aguardando o RH";
    var conf = p.devido<=0.004 && !p.frentes.some(function(fr){ return fr.tipo!=="sorelly" && fr.devido>0; }) ? "Sem pagamento" : p.semConferencia>0.004 ? "Pendente · "+formatarReais(p.semConferencia) : "Conferida";
    var cred = r2(mine.reduce(function(t, q){ return t+(q.credito||0); }, 0)), dif = r2(p.saldo-cred-aberto), pfV = r2(pendFin.filter(function(z){ return z.pessoa===p.nome; }).reduce(function(t, z){ return t+z.valor; }, 0));
    var bate = pfV>0.004 ? "Diverge "+formatarReais(pfV) : Math.abs(dif)>=0.005 ? "Diverge "+formatarReais(dif) : Math.abs(cred)>=0.005 ? "Bate ("+(cred>0 ? "desconto " : "acréscimo ")+formatarReais(Math.abs(cred))+")" : "Bate";
    return {venc:venc, lib:lib, conf:conf, bate:bate, aberto:aberto};
  };
  var bl = function(chave, titulo, itens){ return e(BlocoPainel,{key:chave, titulo:titulo, compacto:true}, e(TabelaPlanilha,{fina:true, cols:[{k:"r", t:"Item"}, {k:"v", t:"Valor", cor:function(l){ return l.cor || ""; }}], linhas:itens.map(function(l, i){ return {id:chave+i, r:l[0], v:l[1], cor:l[2]}; }), chave:"id", grade:true, semContagem:true, semLimpar:true, semFiltro:true})); };
  var grade3 = function(chave, a, b, c){ return e("div",{key:chave, className:"grid grid-cols-1 items-stretch gap-0 md:grid-cols-3"}, a, b, c); };
  var pessoaGrupos = [{t:"", itens:nomes.map(function(n){ return [n, n]; })}];
  var faixa = e(FaixaAzul,null,
    props && props.extraFaixa,   // seletor "Visão" da tela Fechamento (Consolidado ou Por pessoa)
    e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Mês", e(MenuFaixa,{aria:"Mês", valor:sM[0], grupos:[{t:"", itens:meses}], larg:"w-36", onChange:function(v){ sM[1](v); }})),
    modo==="pessoa" && nomes.length>0 && e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Pessoa", e(MenuFaixa,{aria:"Pessoa", valor:escolhida, grupos:pessoaGrupos, larg:"w-56", onChange:function(v){ setPessoa(v); sMsg[1](""); }})),
    sMsg[0] && e("span",{className:"text-[11px] font-semibold text-white"}, sMsg[0]));
  var barra = e(BlocoPainel,{key:"barra", titulo:"Fechamento da produção · "+f.rotulo, dir:modo==="consolidado" ? "Consolidado" : escolhida, compacto:true}, faixa);
  if(!grupos.length) return emCasca(props && props.semRaiz, MIUDA, barra, e(BlocoPainel,{key:"vazio", titulo:"Produção de "+f.rotulo, compacto:true}, e(Aviso,null, "Nenhuma produção neste mês.")));

  // ---------- CONSOLIDADO: todas as colaboradoras juntas ----------
  if(modo==="consolidado"){
    var recebem = grupos.filter(function(p){ return p.devido>0.004 || p.pago>0.004 || p.saldo>0.004; }), soAnotam = grupos.filter(function(p){ return recebem.indexOf(p)<0; });
    var linhasT = recebem.map(function(p){ var i = infoDe(p); return {id:p.nome, pessoa:p.nome, frentes:p.frentes.map(function(fr){ return fr.rotulo; }).filter(function(v, k, a){ return a.indexOf(v)===k; }).join(" · "), aprovada:p.aprovada, devido:p.devido, pago:p.pago, saldo:p.saldo, venc:brDia(i.venc), conf:i.conf, lib:i.lib, bate:i.bate}; });
    var colsT = [{k:"pessoa", t:"Pessoa"}, {k:"frentes", t:"Frentes"}, {k:"aprovada", t:"Peças produzidas", fmt:formatarInteiro}, {k:"devido", t:"Valor devido", fmt:formatarReais},
      {k:"pago", t:"Pagamentos anteriores", fmt:formatarReais, cor:function(r){ return r.pago>0 ? "text-success" : ""; }}, {k:"saldo", t:"Saldo a pagar", fmt:formatarReais, cor:function(r){ return r.saldo>0 ? "text-warning" : "text-success"; }},
      {k:"venc", t:"Vencimento"}, {k:"conf", t:"Conferência", cor:function(r){ return r.conf==="Conferida" ? "text-success" : r.conf==="Sem pagamento" ? "" : "text-warning"; }},
      {k:"lib", t:"Liberação do RH", cor:function(r){ return r.lib==="Liberada" ? "text-success" : r.lib==="—" ? "" : "text-warning"; }},
      {k:"bate", t:"Financeiro", cor:function(r){ return r.bate.indexOf("Bate")===0 ? "text-success" : "text-danger"; }}];
    var rodT = function(ls){ return colsT.map(function(c, i){ return i===0 ? "TOTAL · "+ls.length : c.k==="aprovada" ? formatarInteiro(soma(ls, c.k)) : c.k==="devido" || c.k==="pago" || c.k==="saldo" ? formatarReais(soma(ls, c.k)) : ""; }); };
    // vencimentos em aberto (o que o Direcionar vai mostrar), um por data
    var porData = {}, nova = function(d){ return porData[d] || (porData[d] = {id:d, data:brDia(d), qtd:0, valor:0, lib:0, ag:0, pf:0}); };
    pendFin.forEach(function(z){ var a = nova(z.venc); a.pf = r2(a.pf+z.valor); });
    abertos.forEach(function(q){ var a = nova(q.data); a.qtd++; a.valor = r2(a.valor+q.valor); if(q.tipo!=="Produção externa" || q.liberado) a.lib = r2(a.lib+q.valor); else a.ag = r2(a.ag+q.valor); });
    var linhasV = Object.keys(porData).sort().map(function(k){ var a = porData[k]; a.prev = r2(a.valor+a.pf); return a; });
    var semConfTot = soma(grupos, "semConferencia"), pendentesN = recebem.filter(function(p){ return p.semConferencia>0.004; }).length;
    var indic = grade3("ind",
      bl("i1", "Totais de "+f.rotulo, [["Valor devido", formatarReais(soma(grupos, "devido"))], ["Pagamentos anteriores", formatarReais(soma(grupos, "pago")), soma(grupos, "pago")>0 ? "text-success" : ""], ["Saldo a pagar", formatarReais(soma(grupos, "saldo")), soma(grupos, "saldo")>0 ? "text-warning" : "text-success"], ["Valor sem conferência", formatarReais(semConfTot), semConfTot>0 ? "text-warning" : "text-success"]]),
      bl("i2", "Colaboradoras", [["Recebem pela produção", formatarInteiro(recebem.length)], ["Só anotam peças", formatarInteiro(soAnotam.length)], ["Peças produzidas", formatarInteiro(soma(grupos, "aprovada"))], ["Com conferência pendente", formatarInteiro(pendentesN), pendentesN>0 ? "text-warning" : "text-success"]]),
      bl("i3", "Vencimentos", linhasV.length ? linhasV.map(function(a){ return [a.data+" · "+a.qtd+(a.qtd===1 ? " pagamento" : " pagamentos"), formatarReais(a.prev)]; }).concat([["Total previsto", formatarReais(soma(linhasV, "prev")), "text-warning"]]) : [["Nada em aberto", "—"]]));
    var blocosC = [barra, indic,
      e(BlocoPainel,{key:"todas", titulo:"Quem recebe · clique numa pessoa para abrir", compacto:true},
        e(TabelaPlanilha,{key:"tt"+sM[0], fina:true, cols:colsT, linhas:linhasT, chave:"id", grade:true, semContagem:true, semLimpar:true, totalRodape:rodT, vazio:"Nenhuma colaboradora com valor neste mês.", aoClicar:function(r){ if(props && props.irPessoa) props.irPessoa(r.id); }})),
      e(BlocoPainel,{key:"venc", titulo:"Vencimentos em aberto de "+f.rotulo, compacto:true},
        e(TabelaPlanilha,{key:"vv"+sM[0], fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id", vazio:"Nada em aberto neste mês.",
          cols:[{k:"data", t:"Vencimento"}, {k:"qtd", t:"Pagamentos", fmt:formatarInteiro}, {k:"valor", t:"Valor em aberto", fmt:formatarReais}, {k:"lib", t:"Liberado pelo RH", fmt:formatarReais, cor:function(r){ return r.lib>0 ? "text-success" : ""; }}, {k:"ag", t:"Aguardando o RH", fmt:formatarReais, cor:function(r){ return r.ag>0 ? "text-warning" : ""; }}, {k:"pf", t:"Pago na Produção, pendente no Financeiro", fmt:formatarReais, cor:function(r){ return r.pf>0 ? "text-danger" : ""; }}, {k:"prev", t:"Previsto", fmt:formatarReais}],
          linhas:linhasV, totalRodape:function(ls){ return ["TOTAL", formatarInteiro(soma(ls, "qtd")), formatarReais(soma(ls, "valor")), formatarReais(soma(ls, "lib")), formatarReais(soma(ls, "ag")), formatarReais(soma(ls, "pf")), formatarReais(soma(ls, "prev"))]; }}))];
    // totais por grupo (blocos que existiam em Pagamento por produção): só para quem vê valores
    if(veValores){ blocosC.push(e(AbaProdPagamentoProducao,{key:"totE", soTotal:"ext", mes:sM[0], semBarra:true, semRaiz:true})); blocosC.push(e(AbaProdPagamentoProducao,{key:"totI", soTotal:"int", mes:sM[0], semBarra:true, semRaiz:true})); }
    if(soAnotam.length) blocosC.push(e(BlocoPainel,{key:"anotam", titulo:"Só anotam peças (sem pagamento pela produção)", dir:soAnotam.length+" pessoas", compacto:true},
      e(TabelaPlanilha,{key:"an"+sM[0], fina:true, alturaMax:"150px", cols:[{k:"pessoa", t:"Pessoa"}, {k:"frentes", t:"Frentes"}, {k:"aprovada", t:"Peças produzidas", fmt:formatarInteiro}], chave:"id", grade:true, semContagem:true, semLimpar:true,
        linhas:soAnotam.map(function(p){ return {id:p.nome, pessoa:p.nome, frentes:p.frentes.map(function(fr){ return fr.rotulo; }).filter(function(v, k, a){ return a.indexOf(v)===k; }).join(" · "), aprovada:p.aprovada}; }),
        totalRodape:function(ls){ return ["TOTAL · "+ls.length, "", formatarInteiro(soma(ls, "aprovada"))]; }})));
    return emCasca(props && props.semRaiz, MIUDA, blocosC);
  }

  // ---------- POR PESSOA: resultados, regras, calendário, produção diária, pagamentos anteriores, saldo, conferência e liberação ----------
  var pessoa = grupos.filter(function(p){ return p.nome===escolhida; })[0], info = infoDe(pessoa), blocos = [barra], confLinhas = [], regras = [], diaria = [], pagBlocos = [];
  var diasProd = {}; pessoa.frentes.forEach(function(fr){ fr.linhas.forEach(function(l){ if(l.entregue>0) diasProd[l.dia] = 1; }); });
  var nDias = Object.keys(diasProd).length, primeiro = nome1(pessoa.nome);
  pessoa.frentes.forEach(function(fr){
    var rotF = fr.rotulo+(pessoa.origens.length>1 ? " · "+fr.origem : ""), idF = fr.tipo+"|"+fr.origem;
    var unidade = fr.tipo==="serenity" ? "SERENITY" : "SORELLY", chaveDe = function(l){ return fr.tipo==="externa" ? chaveLote("externa", fr.origem, l.dia) : chaveLote("interna", fr.origem, l.dia, unidade); };
    var lotes = {}; fr.linhas.forEach(function(l){ if(!l.lote && l.codigo!=="Diária") lotes[chaveDe(l)] = l.conferiu ? "feito" : "pendente"; });
    var pendentes = Object.keys(lotes).filter(function(k){ return lotes[k]==="pendente"; }), feitos = Object.keys(lotes).filter(function(k){ return lotes[k]==="feito"; });
    var botoes = podeGravar ? e("span",{className:"inline-flex items-center justify-center gap-1"},
      e(BtFaixa,{disabled:!pendentes.length, titulo:"Marca como conferidos os lotes sem nota. Não muda valor.", onClick:function(){ pendentes.forEach(function(k){ acao("lote_conferir", {chave:k, por:x.por}); }); }}, "Conferir pendentes ("+pendentes.length+")"),
      e(BtFaixa,{disabled:!feitos.length, titulo:"Tira a conferência dos lotes sem nota. Não muda valor. Lote já pago não reabre.", onClick:function(){ feitos.forEach(function(k){ acao("lote_reabrir", {chave:k}); }); }}, "Reabrir conferidos ("+feitos.length+")")) : "—";
    confLinhas.push({id:idF, frente:rotF, lotes:Object.keys(lotes).length, feitos:feitos.length, pend:pendentes.length, sem:fr.semConferencia, ac:botoes});
    var itens = [["Regra", fr.regra], ["Quando paga", fr.pagaEm], ["Peças entregues", formatarInteiro(fr.entregue)], ["Peças aprovadas", formatarInteiro(fr.aprovada)], [fr.tipo==="externa" ? "Valor das peças aprovadas" : fr.tipo==="serenity" ? "Bônus dos dias" : "Valor da produção", formatarReais(fr.bruto)]]
      .concat(fr.ajustes.map(function(a){ return ["Ajuste · "+a.motivo, formatarReais(a.valor), cor$(a.valor)]; }))
      .concat([["Total devido", formatarReais(fr.devido)]]);
    regras.push(e(BlocoPainel,{key:"c"+idF, titulo:"Regra de remuneração e cálculo · "+rotF, compacto:true},
      e(TabelaPlanilha,{key:"sm"+idF, fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id", cols:[{k:"i", t:"Item"}, {k:"v", t:"Valor", cor:function(r){ return r.cor || ""; }}],
        linhas:itens.map(function(it, i){ return {id:idF+i, i:it[0], v:it[1], cor:it[2]}; })})));
    var cols = [{k:"quando", t:"Dia"}, {k:"codigo", t:"Código"}, {k:"lote", t:"Lote"}, {k:"entregue", t:"Entregue", fmt:formatarInteiro}, {k:"aprovada", t:"Aprovada", fmt:formatarInteiro},
      {k:"unit", t:"Valor da peça"}, {k:"valor", t:"Valor", fmt:formatarReais}, {k:"conferiu", t:"Conferiu", cor:function(r){ return r.confOk ? "" : "text-warning"; }},
      {k:"situ", t:"Situação", cor:function(r){ return r.situ==="Pago" ? "text-success" : r.situ==="A pagar" ? "text-warning" : ""; }}, {k:"motivo", t:"Como foi calculado"}];
    var linhas = fr.linhas.map(function(l, i){ return {id:idF+"|"+i, quando:formatarDia(l.dia), codigo:l.codigo, lote:l.lote || "Sem nota", entregue:l.entregue, aprovada:l.aprovada, unit:l.unitario!=null ? formatarReais(l.unitario) : "—", valor:l.valor,
      conferiu:l.conferiu || "Pendente", confOk:!!l.conferiu, situ:fr.tipo==="sorelly" ? "Sem pagamento" : l.pago ? "Pago" : l.valor>0 ? "A pagar" : "Sem valor", motivo:l.motivo}; });
    var rod = function(ls){ return cols.map(function(c, i){ return i===0 ? "TOTAL · "+ls.length : c.k==="entregue" || c.k==="aprovada" ? formatarInteiro(soma(ls, c.k)) : c.k==="valor" ? formatarReais(soma(ls, "valor")) : ""; }); };
    diaria.push(e(BlocoPainel,{key:"t"+idF, titulo:"Produção diária · "+rotF, compacto:true},
      e(TabelaPlanilha,{key:"tr"+idF+sM[0], fina:true, cols:cols, linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true, totalRodape:rod, vazio:"Nenhum trabalho neste mês."})));
    if(veValores && fr.tipo!=="sorelly") pagBlocos.push(e(AbaProdPagamentos, fr.tipo==="externa" ? {key:"pg"+idF, func:fr.origem, modo:"ext", titulo:"Pagamentos da produção · "+rotF, semRaiz:true} : {key:"pg"+idF, func:fr.origem, interna:true, modo:"int", titulo:"Pagamentos da produção · "+rotF, semRaiz:true}));
  });
  // (1) resultados no topo
  var corLib = info.lib==="Liberada" ? "text-success" : info.lib==="—" ? "" : "text-warning", corConf = info.conf==="Conferida" ? "text-success" : info.conf==="Sem pagamento" ? "" : "text-warning";
  blocos.push(grade3("topo",
    bl("t1", "Valores de "+primeiro, [["Valor devido", formatarReais(pessoa.devido)], ["Pagamentos anteriores", formatarReais(pessoa.pago), pessoa.pago>0 ? "text-success" : ""], ["Saldo a pagar", formatarReais(pessoa.saldo), pessoa.saldo>0 ? "text-warning" : "text-success"], ["Valor sem conferência", formatarReais(pessoa.semConferencia), pessoa.semConferencia>0 ? "text-warning" : "text-success"]]),
    bl("t2", "Produção de "+primeiro, [["Peças entregues", formatarInteiro(pessoa.entregue)], ["Peças aprovadas", formatarInteiro(pessoa.aprovada)], ["Dias com produção", formatarInteiro(nDias)], ["Média por dia", nDias ? formatarInteiro(Math.round(pessoa.aprovada/nDias)) : "—"]]),
    bl("t3", "Situação de "+primeiro, [["Próximo vencimento", info.venc ? formatarDia(info.venc) : "—"], ["Conferência", info.conf, corConf], ["Liberação do RH", info.lib, corLib], ["Conferência do Financeiro", info.bate, info.bate.indexOf("Bate")===0 ? "text-success" : "text-danger"]])));
  // (2) regras de remuneração
  regras.forEach(function(b){ blocos.push(b); });
  // (3) calendário de pagamento
  var mesPag = todosPag.filter(function(q){ return q.pessoa===pessoa.nome && noMes(q); });
  blocos.push(e(BlocoPainel,{key:"cal", titulo:"Calendário de pagamento", compacto:true},
    e(TabelaPlanilha,{key:"cal"+pessoa.nome+sM[0], fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id", vazio:"Nenhum pagamento neste mês.",
      cols:[{k:"venc", t:"Vencimento"}, {k:"tipo", t:"Tipo"}, {k:"detalhe", t:"Dias do ciclo"}, {k:"total", t:"Total do ciclo", fmt:formatarReais}, {k:"valor", t:"A pagar", fmt:formatarReais, cor:function(r){ return r.valor>0 ? "text-warning" : ""; }}, {k:"situ", t:"Situação", cor:function(r){ return r.ok ? "text-success" : "text-warning"; }}],
      linhas:mesPag.slice().sort(function(a, b){ return a.data<b.data ? -1 : 1; }).map(function(q){ return {id:q.id, venc:formatarDia(q.data), tipo:q.tipo, detalhe:q.detalhe, total:q.total, valor:q.valor, situ:q.pago ? "Pago" : q.tipo!=="Produção externa" ? "A pagar em dinheiro" : q.liberado ? "Liberado pelo RH" : "Aguardando o RH", ok:!!q.pago || !!q.liberado}; }),
      totalRodape:function(ls){ return ["TOTAL · "+ls.length, "", "", formatarReais(soma(ls, "total")), formatarReais(soma(ls, "valor")), ""]; }})));
  pagBlocos.forEach(function(b){ blocos.push(b); });
  // (4) produção diária
  diaria.forEach(function(b){ blocos.push(b); });
  // (5) pagamentos anteriores
  var dp = pr.diasPagos || {}, ant = [], mesBr = cap(f.rotulo);
  Object.keys(dp).forEach(function(k){ var pp = k.split("|"); if(String(pp[1]).slice(0, 7)===sM[0] && pessoa.origens.some(function(o){ return String(o).trim().toLowerCase()===String(pp[0]).trim().toLowerCase(); })) ant.push({id:k, tipo:"Produção externa", ref:formatarDia(pp[1]), em:dp[k].em || "", por:dp[k].por || "", valor:Number(dp[k].valor) || 0}); });
  pessoa.origens.forEach(function(o){ var pg = (pr.pagos||{})["bonus|"+o+"|"+sM[0]]; if(pg) ant.push({id:"b|"+o, tipo:"Bônus Serenity", ref:mesBr, em:pg.em || "", por:pg.por || "", valor:Number(pg.valor) || 0}); });
  ant.sort(function(a, b){ return a.em<b.em ? 1 : a.em>b.em ? -1 : 0; });
  blocos.push(e(BlocoPainel,{key:"ant", titulo:"Pagamentos anteriores", compacto:true},
    e(TabelaPlanilha,{key:"ant"+pessoa.nome+sM[0], fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id", vazio:"Nenhum pagamento anterior neste mês.",
      cols:[{k:"tipo", t:"Tipo"}, {k:"ref", t:"Referente a"}, {k:"emBr", t:"Pago em"}, {k:"por", t:"Por"}, {k:"valor", t:"Valor", fmt:formatarReais, cor:function(){ return "text-success"; }}],
      linhas:ant.map(function(a){ return Object.assign({}, a, {emBr:a.em ? formatarDia(a.em) : "—", por:a.por || "—"}); }), totalRodape:function(ls){ return ["TOTAL · "+ls.length, "", "", "", formatarReais(soma(ls, "valor"))]; }})));
  // (6) saldo
  blocos.push(e(BlocoPainel,{key:"resumo", titulo:"Saldo de "+pessoa.nome, compacto:true},
    e(TabelaPlanilha,{key:"rs"+pessoa.nome, fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id",
      cols:[{k:"frente", t:"Frente"}, {k:"entregue", t:"Peças entregues", fmt:formatarInteiro}, {k:"aprovada", t:"Peças aprovadas", fmt:formatarInteiro}, {k:"devido", t:"Total devido", fmt:formatarReais}, {k:"pago", t:"Já pago", fmt:formatarReais, cor:function(r){ return r.pago>0 ? "text-success" : ""; }}, {k:"saldo", t:"Saldo a pagar", fmt:formatarReais, cor:function(r){ return r.saldo>0 ? "text-warning" : "text-success"; }}],
      linhas:pessoa.frentes.map(function(fr){ return {id:fr.tipo+"|"+fr.origem, frente:fr.rotulo+(pessoa.origens.length>1 ? " · "+fr.origem : ""), entregue:fr.entregue, aprovada:fr.aprovada, devido:fr.devido, pago:fr.pago, saldo:fr.saldo}; }),
      totalRodape:function(ls){ return ["TOTAL", formatarInteiro(soma(ls, "entregue")), formatarInteiro(soma(ls, "aprovada")), formatarReais(soma(ls, "devido")), formatarReais(soma(ls, "pago")), formatarReais(soma(ls, "saldo"))]; }})));
  // (7) conferência dos lotes
  blocos.push(e(BlocoPainel,{key:"conf", titulo:"Conferência dos lotes", compacto:true},
    e(TabelaPlanilha,{key:"cf"+pessoa.nome+sM[0]+confLinhas.map(function(l){ return l.pend; }).join("."), fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id",
      cols:[{k:"frente", t:"Frente"}, {k:"lotes", t:"Lotes sem nota", fmt:formatarInteiro}, {k:"feitos", t:"Conferidos", fmt:formatarInteiro, cor:function(r){ return r.feitos>0 ? "text-success" : ""; }}, {k:"pend", t:"Pendentes", fmt:formatarInteiro, cor:function(r){ return r.pend>0 ? "text-warning" : ""; }}, {k:"sem", t:"Valor sem conferência", fmt:formatarReais, cor:function(r){ return r.sem>0 ? "text-warning" : ""; }}, {k:"ac", t:"Ação", render:function(v, r){ return r.ac; }}],
      linhas:confLinhas})));
  // (8) liberação do RH (Marcus, 01/12/2026, padrão das bonificações de kits): a domiciliar só vai a Negociações e ao Direcionar depois que o RH libera
  var pagsLib = todosPag.filter(function(q){ return q.tipo==="Produção externa" && q.pessoa===pessoaDaProducao(pessoa.nome) && !q.pago && q.valor>0.004; });
  if(pagsLib.length){
    var aLiberar = pagsLib.filter(function(q){ return !q.liberado; }), aRetirar = pagsLib.filter(function(q){ return q.liberado; }), podeLiberar = x.admin || x.libera;
    var botoesLib = podeLiberar ? e("div",{className:"flex items-center gap-1"},
      e(BtFaixa,{disabled:!aLiberar.length, titulo:"O RH confere o fechamento e libera o pagamento. Só então o valor aparece no Direcionar.", onClick:function(){ aLiberar.forEach(function(q){ acao("pag_liberar", {id:q.id, por:x.por}); }); }}, "Liberar para o Financeiro ("+aLiberar.length+")"),
      e(BtFaixa,{disabled:!aRetirar.length, titulo:"Tira a liberação: o valor sai do Direcionar até o RH liberar de novo.", onClick:function(){ aRetirar.forEach(function(q){ acao("pag_retirar", {id:q.id}); }); }}, "Retirar liberação ("+aRetirar.length+")")) : null;
    var linhasLib = pagsLib.map(function(q){ return {id:q.id, paga:formatarDia(q.data), nome:q.func, valor:q.valor, situ:q.liberado ? "Liberado por "+q.liberado.por : "Aguardando o RH", ok:!!q.liberado}; });
    blocos.push(e(BlocoPainel,{key:"liberacao", titulo:"Liberação para o Financeiro", acao:botoesLib, compacto:true},
      e(TabelaPlanilha,{key:"lib"+pessoa.nome+sM[0], fina:true, grade:true, semContagem:true, semLimpar:true, chave:"id", cols:[{k:"nome", t:"Nome na produção"}, {k:"paga", t:"Pagamento em"}, {k:"valor", t:"Valor", fmt:formatarReais}, {k:"situ", t:"Situação", cor:function(r){ return r.ok ? "text-success" : "text-warning"; }}], linhas:linhasLib,
        totalRodape:function(ls){ return ["TOTAL · "+ls.length, "", formatarReais(soma(ls, "valor")), ""]; }})));
  }
  return emCasca(props && props.semRaiz, MIUDA, blocos);
}

// FECHAMENTO (02/12/2026, Marcus): UMA tela, duas visões. Consolidado = todas as colaboradoras (indicadores, quem recebe, vencimentos, totais); Por pessoa = resultados, regras, calendário, produção diária, pagamentos anteriores, saldo, conferência e liberação do RH.
// Permissão: quem só confere (producao_confere) abre só a visão Por pessoa, sem os blocos de valores e de pagamentos, como antes (não via Pagamento por produção).
function AbaProdFechamento(props){
  var x = usePr(), sV = useState("consolidado"), sPe = useState("");
  var veValores = x.admin || temAutorizacao("producao_ver", x.s.usuario) || temAutorizacao("producao_externa", x.s.usuario);
  var visao = veValores ? sV[0] : "pessoa";
  var seletor = veValores ? e("label",{key:"visao", className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Visão", e(MenuFaixa,{aria:"Visão", valor:visao, larg:"w-40", grupos:[{t:"", itens:[["consolidado", "Consolidado"], ["pessoa", "Por pessoa"]]}], onChange:function(v){ sV[1](v); }})) : null;
  var p = Object.assign({}, props || {}, {extraFaixa:seletor, modo:visao, pessoa:sPe[0], setPessoa:sPe[1], veValores:!!veValores, irPessoa:function(n){ sPe[1](n); sV[1]("pessoa"); }});
  return e(AbaProdFechamentoPessoa, p);
}
export { AbaProdFechamento, AbaProdFechamentoPessoa };
