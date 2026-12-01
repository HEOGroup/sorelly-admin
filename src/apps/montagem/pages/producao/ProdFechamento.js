// Sorelly Admin · montagem — pages/producao/ProdFechamento.js
// Produção › FECHAMENTO POR PESSOA (Marcus, 28/11/2026): abrir um mês, escolher uma pessoa e ver QUAL trabalho ela fez, QUEM conferiu, QUANTO ela tem a receber, COMO o sistema chegou ao valor e o QUE já foi pago.
// As contas ficam em domain/producao-fechamento.js (só lê o estado s.pr, usa as regras de sempre). Duas origens: EXEMPLO (dados fictícios, vive só nesta tela, dá para conferir e reabrir lote à vontade) e DADOS REAIS (só leitura das contas; conferir e reabrir grava de verdade).
// Três frentes por pessoa: Externa (R$ por peça aprovada, lote = nota de devolução), Serenity (bônus por dia) e Sorelly (só anota peças). Mesmo visual da tela Pagamento por produção (BlocoPainel, TabelaPlanilha, MenuFaixa). Só a diretoria.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { formatarDia, formatarInteiro, formatarReais, hojeSP, nomeMes, pagamentosDaProducao, pessoaDaProducao, prReduz } from "@/apps/montagem/domain/producao";
import { chaveLote, fechamentoDoMes } from "@/apps/montagem/domain/producao-fechamento";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { AbaProdPagamentoProducao } from "@/apps/montagem/pages/producao/ProdPagamentoProducao"; // performance-ok: o Estoque e o Fechamento juntam telas antigas do mesmo setor (01/12/2026); as rotas antigas deixaram de existir, então não há pacote repetido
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

function AbaProdFechamentoPessoa(props){
  // abre no mês que FECHOU (em 01/12/2026: novembro) e usa a data real do sistema; sem exemplo, sem dado fictício
  var x = usePr(), cf = usePf(), hoje = hojeSP(), mesAnterior = (function(){ var a = Number(hoje.slice(0, 4)), m = Number(hoje.slice(5, 7))-1; if(m<1){ m = 12; a--; } return a+"-"+(m<10 ? "0" : "")+m; })();
  var sP = useState((props && props.pessoa) || "todas"), sM = useState(mesAnterior), sMsg = useState("");
  if(!x.admin && !x.leitura && !x.confere) return e(Raiz,null, e(BlocoPainel,{titulo:"Fechamento", compacto:true}, e(Aviso,null, "Somente a diretoria e quem confere acessam.")));
  var pr = x.pr, ym = sM[0].split("-").map(Number), hojeRef = hoje;
  var f = fechamentoDoMes(pr, ym[0], ym[1], hojeRef), grupos = juntaPessoas(f.pessoas), nomes = grupos.map(function(p){ return p.nome; });
  var escolhida = nomes.indexOf(sP[0])>=0 ? sP[0] : "todas", podeGravar = x.admin || x.confere;
  // CONFERÊNCIA COM O FINANCEIRO: dia marcado como pago na Produção, mas o pedido do Financeiro ainda tem parcela pendente (caso do complemento da Amanda: R$ 273,15). Só aponta; não muda nada.
  var pedidosPf = (cf.pf && cf.pf.pedidos) || [], todosPag = pagamentosDaProducao(pr, hojeRef), noMes = function(q){ return (q.dias && q.dias.length && q.dias[0].slice(0, 7)===sM[0]) || (!q.dias.length && String(q.id).slice(-7)===sM[0]); };
  var pendFin = []; todosPag.filter(function(q){ return q.pago && q.tipo==="Produção externa" && noMes(q); }).forEach(function(q){ [q.envio, q.envio2].forEach(function(env){ var ped = env && pedidosPf.filter(function(z){ return z.numero===env.numero; })[0], pend = ped ? (ped.parcelas||[]).filter(function(z){ return z.status!=="Pago"; }) : []; if(pend.length) pendFin.push({pessoa:q.pessoa, valor:Math.round(pend.reduce(function(t, z){ return t+(Number(z.valor)||0); }, 0)*100)/100, venc:pend[0].venc, numero:env.numero}); }); });
  // pagamentos em aberto do mês (os mesmos do Direcionar): vencimento, liberação do RH e conferência do saldo
  var abertos = todosPag.filter(function(q){ return !q.pago && q.valor>0.004 && noMes(q); });
  var meses = [], my = Number(hoje.slice(0, 4)), mm = Number(hoje.slice(5, 7));
  for(var im=0; im<12; im++){ meses.push([my+"-"+(mm<10 ? "0" : "")+mm, cap(nomeMes(my, mm))]); mm--; if(mm<1){ mm = 12; my--; } }
  // conferir e reabrir: grava de verdade pelo estado da produção
  var acao = function(op, dados){ var ok = x.exec(op, dados); sMsg[1](ok ? "Feito." : "Nada foi mudado."); return ok; };
  var pessoaGrupos = [{t:"", itens:[["todas", "Todas as pessoas"]].concat(nomes.map(function(n){ return [n, n]; }))}];
  var faixa = e(FaixaAzul,null,
    props && props.extraFaixa,   // seletor "Visão" da tela Fechamento (conferência por pessoa ou valores por dia)
    e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Mês", e(MenuFaixa,{aria:"Mês", valor:sM[0], grupos:[{t:"", itens:meses}], larg:"w-36", onChange:function(v){ sM[1](v); sP[1]("todas"); }})),
    e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Pessoa", e(MenuFaixa,{aria:"Pessoa", valor:escolhida, grupos:pessoaGrupos, larg:"w-56", onChange:function(v){ sP[1](v); sMsg[1](""); }})),
    sMsg[0] && e("span",{className:"text-[11px] font-semibold text-white"}, sMsg[0]));
  var barra = e(BlocoPainel,{key:"barra", titulo:"Fechamento da produção · "+f.rotulo, dir:escolhida==="todas" ? "Todas" : escolhida, compacto:true}, faixa);

  // ---------- visão de TODAS as pessoas ----------
  if(escolhida==="todas"){
    var linhasT = grupos.map(function(p){
      var mine = abertos.filter(function(q){ return q.pessoa===p.nome; }), aberto = Math.round(mine.reduce(function(t, q){ return t+q.valor; }, 0)*100)/100;
      var ext = mine.filter(function(q){ return q.tipo==="Produção externa"; }), venc = mine.map(function(q){ return q.data; }).sort()[0] || "";
      var lib = !ext.length ? "—" : ext.every(function(q){ return q.liberado; }) ? "Liberada" : ext.some(function(q){ return q.liberado; }) ? "Parcial" : "Aguardando o RH";
      var conf = p.devido<=0.004 && !p.frentes.some(function(fr){ return fr.tipo!=="sorelly" && fr.devido>0; }) ? "Sem pagamento" : p.semConferencia>0.004 ? "Pendente · "+formatarReais(p.semConferencia) : "Conferida";
      var cred = Math.round(mine.reduce(function(t, q){ return t+(q.credito||0); }, 0)*100)/100, dif = Math.round((p.saldo-cred-aberto)*100)/100, pf0 = pendFin.filter(function(z){ return z.pessoa===p.nome; }), pfV = Math.round(pf0.reduce(function(t, z){ return t+z.valor; }, 0)*100)/100;
      var bate = pfV>0.004 ? "Diverge "+formatarReais(pfV) : Math.abs(dif)>=0.005 ? "Diverge "+formatarReais(dif) : Math.abs(cred)>=0.005 ? "Bate ("+(cred>0 ? "desconto " : "acréscimo ")+formatarReais(Math.abs(cred))+")" : "Bate";
      return {id:p.nome, pessoa:p.nome, frentes:p.frentes.map(function(fr){ return fr.rotulo; }).filter(function(v, i, a){ return a.indexOf(v)===i; }).join(" · "), aprovada:p.aprovada, devido:p.devido, pago:p.pago, saldo:p.saldo, venc:brDia(venc), conf:conf, lib:lib, bate:bate, _v:venc};
    });
    var colsT = [{k:"pessoa", t:"Pessoa"}, {k:"frentes", t:"Frentes"}, {k:"aprovada", t:"Peças produzidas", fmt:formatarInteiro}, {k:"devido", t:"Valor devido", fmt:formatarReais},
      {k:"pago", t:"Pagamentos anteriores", fmt:formatarReais, cor:function(r){ return r.pago>0 ? "text-success" : ""; }}, {k:"saldo", t:"Saldo a pagar", fmt:formatarReais, cor:function(r){ return r.saldo>0 ? "text-warning" : "text-success"; }},
      {k:"venc", t:"Vencimento"}, {k:"conf", t:"Conferência", cor:function(r){ return r.conf==="Conferida" ? "text-success" : r.conf==="Sem pagamento" ? "" : "text-warning"; }},
      {k:"lib", t:"Liberação do RH", cor:function(r){ return r.lib==="Liberada" ? "text-success" : r.lib==="—" ? "" : "text-warning"; }},
      {k:"bate", t:"Financeiro", cor:function(r){ return r.bate.indexOf("Bate")===0 ? "text-success" : "text-danger"; }}];
    var rodT = function(ls){ return colsT.map(function(c, i){ return i===0 ? "TOTAL · "+ls.length : c.k==="aprovada" ? formatarInteiro(soma(ls, c.k)) : c.k==="devido" || c.k==="pago" || c.k==="saldo" ? formatarReais(soma(ls, c.k)) : ""; }); };
    // vencimentos em aberto (o que o Direcionar vai mostrar), um por data
    var porData = {}, nova = function(d){ return porData[d] || (porData[d] = {id:d, data:brDia(d), qtd:0, valor:0, lib:0, ag:0, pf:0}); };
    pendFin.forEach(function(z){ var a = nova(z.venc); a.pf = Math.round((a.pf+z.valor)*100)/100; });
    abertos.forEach(function(q){ var a = nova(q.data); a.qtd++; a.valor = Math.round((a.valor+q.valor)*100)/100; if(q.tipo!=="Produção externa" || q.liberado) a.lib = Math.round((a.lib+q.valor)*100)/100; else a.ag = Math.round((a.ag+q.valor)*100)/100; });
    var linhasV = Object.keys(porData).sort().map(function(k){ var a = porData[k]; a.prev = Math.round((a.valor+a.pf)*100)/100; return a; });
    return emCasca(props && props.semRaiz, MIUDA, barra,
      e(BlocoPainel,{key:"todas", titulo:"Quem tem a receber · clique numa pessoa para abrir", compacto:true},
        e(TabelaPlanilha,{key:"tt"+sM[0], fina:true, cols:colsT, linhas:linhasT, chave:"id", grade:true, semContagem:true, semLimpar:true, totalRodape:rodT, vazio:"Nenhuma produção neste mês.", aoClicar:function(r){ sP[1](r.id); }})),
      e(BlocoPainel,{key:"venc", titulo:"Vencimentos em aberto de "+f.rotulo, compacto:true},
        e(TabelaPlanilha,{key:"vv"+sM[0], fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id", vazio:"Nada em aberto neste mês.",
          cols:[{k:"data", t:"Vencimento"}, {k:"qtd", t:"Pagamentos", fmt:formatarInteiro}, {k:"valor", t:"Valor em aberto", fmt:formatarReais}, {k:"lib", t:"Liberado pelo RH", fmt:formatarReais, cor:function(r){ return r.lib>0 ? "text-success" : ""; }}, {k:"ag", t:"Aguardando o RH", fmt:formatarReais, cor:function(r){ return r.ag>0 ? "text-warning" : ""; }}, {k:"pf", t:"Pago na Produção, pendente no Financeiro", fmt:formatarReais, cor:function(r){ return r.pf>0 ? "text-danger" : ""; }}, {k:"prev", t:"Previsto", fmt:formatarReais}],
          linhas:linhasV, totalRodape:function(ls){ return ["TOTAL", formatarInteiro(soma(ls, "qtd")), formatarReais(soma(ls, "valor")), formatarReais(soma(ls, "lib")), formatarReais(soma(ls, "ag")), formatarReais(soma(ls, "pf")), formatarReais(soma(ls, "prev"))]; }})));
  }

  // ---------- visão de UMA pessoa: um conjunto de blocos por frente ----------
  var pessoa = grupos.filter(function(p){ return p.nome===escolhida; })[0], blocos = [barra];
  var resumoPessoa = e(BlocoPainel,{key:"resumo", titulo:"Resumo de "+pessoa.nome, compacto:true},
    e(TabelaPlanilha,{key:"rs"+pessoa.nome, fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id",
      cols:[{k:"frente", t:"Frente"}, {k:"entregue", t:"Peças entregues", fmt:formatarInteiro}, {k:"aprovada", t:"Peças aprovadas", fmt:formatarInteiro}, {k:"devido", t:"Total devido", fmt:formatarReais}, {k:"pago", t:"Já pago", fmt:formatarReais, cor:function(r){ return r.pago>0 ? "text-success" : ""; }}, {k:"saldo", t:"Saldo a pagar", fmt:formatarReais, cor:function(r){ return r.saldo>0 ? "text-warning" : "text-success"; }}],
      linhas:pessoa.frentes.map(function(fr){ return {id:fr.tipo+"|"+fr.origem, frente:fr.rotulo+(pessoa.origens.length>1 ? " · "+fr.origem : ""), entregue:fr.entregue, aprovada:fr.aprovada, devido:fr.devido, pago:fr.pago, saldo:fr.saldo}; }),
      totalRodape:function(ls){ return ["TOTAL", formatarInteiro(soma(ls, "entregue")), formatarInteiro(soma(ls, "aprovada")), formatarReais(soma(ls, "devido")), formatarReais(soma(ls, "pago")), formatarReais(soma(ls, "saldo"))]; }}));
  blocos.push(resumoPessoa);
  pessoa.frentes.forEach(function(fr){
    var rotF = fr.rotulo+(pessoa.origens.length>1 ? " · "+fr.origem : ""), idF = fr.tipo+"|"+fr.origem;
    var unidade = fr.tipo==="serenity" ? "SERENITY" : "SORELLY", chaveDe = function(l){ return fr.tipo==="externa" ? chaveLote("externa", fr.origem, l.dia) : chaveLote("interna", fr.origem, l.dia, unidade); };
    var lotes = {}; fr.linhas.forEach(function(l){ if(!l.lote && l.codigo!=="Diária") lotes[chaveDe(l)] = l.conferiu ? "feito" : "pendente"; });
    var pendentes = Object.keys(lotes).filter(function(k){ return lotes[k]==="pendente"; }), feitos = Object.keys(lotes).filter(function(k){ return lotes[k]==="feito"; });
    var botoes = podeGravar ? e("div",{className:"flex items-center gap-1"},
      e(BtFaixa,{disabled:!pendentes.length, titulo:"Marca como conferidos os lotes sem nota. Não muda valor.", onClick:function(){ pendentes.forEach(function(k){ acao("lote_conferir", {chave:k, por:x.por}); }); }}, "Conferir pendentes ("+pendentes.length+")"),
      e(BtFaixa,{disabled:!feitos.length, titulo:"Tira a conferência dos lotes sem nota. Não muda valor. Lote já pago não reabre.", onClick:function(){ feitos.forEach(function(k){ acao("lote_reabrir", {chave:k}); }); }}, "Reabrir conferidos ("+feitos.length+")")) : null;
    var itens = [["Regra", fr.regra], ["Peças entregues", formatarInteiro(fr.entregue)], ["Peças aprovadas", formatarInteiro(fr.aprovada)], [fr.tipo==="externa" ? "Valor das peças aprovadas" : fr.tipo==="serenity" ? "Bônus dos dias" : "Valor da produção", formatarReais(fr.bruto)]]
      .concat(fr.ajustes.map(function(a){ return ["Ajuste · "+a.motivo, formatarReais(a.valor), cor$(a.valor)]; }))
      .concat([["Total devido", formatarReais(fr.devido)], ["Já pago", formatarReais(fr.pago), fr.pago>0 ? "text-success" : ""], ["Saldo a pagar", formatarReais(fr.saldo), fr.saldo>0 ? "text-warning" : "text-success"], ["Quando paga", fr.pagaEm]])
      .concat(fr.semConferencia>0 ? [["Valor ainda sem conferência", formatarReais(fr.semConferencia), "text-warning"]] : []);
    blocos.push(e(BlocoPainel,{key:"c"+idF, titulo:rotF+" · como chegou ao valor", compacto:true},
      e(TabelaPlanilha,{key:"sm"+idF, fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id", cols:[{k:"i", t:"Item"}, {k:"v", t:"Valor", cor:function(r){ return r.cor || ""; }}],
        linhas:itens.map(function(it, i){ return {id:idF+i, i:it[0], v:it[1], cor:it[2]}; })})));
    var cols = [{k:"quando", t:"Dia"}, {k:"codigo", t:"Código"}, {k:"lote", t:"Lote"}, {k:"entregue", t:"Entregue", fmt:formatarInteiro}, {k:"aprovada", t:"Aprovada", fmt:formatarInteiro},
      {k:"unit", t:"Valor da peça"}, {k:"valor", t:"Valor", fmt:formatarReais}, {k:"conferiu", t:"Conferiu", cor:function(r){ return r.confOk ? "" : "text-warning"; }},
      {k:"situ", t:"Situação", cor:function(r){ return r.situ==="Pago" ? "text-success" : r.situ==="A pagar" ? "text-warning" : ""; }}, {k:"motivo", t:"Como foi calculado"}];
    var linhas = fr.linhas.map(function(l, i){ return {id:idF+"|"+i, quando:formatarDia(l.dia), codigo:l.codigo, lote:l.lote || "Sem nota", entregue:l.entregue, aprovada:l.aprovada, unit:l.unitario!=null ? formatarReais(l.unitario) : "—", valor:l.valor,
      conferiu:l.conferiu || "Pendente", confOk:!!l.conferiu, situ:fr.tipo==="sorelly" ? "Sem pagamento" : l.pago ? "Pago" : l.valor>0 ? "A pagar" : "Sem valor", motivo:l.motivo}; });
    var rod = function(ls){ return cols.map(function(c, i){ return i===0 ? "TOTAL · "+ls.length : c.k==="entregue" || c.k==="aprovada" ? formatarInteiro(soma(ls, c.k)) : c.k==="valor" ? formatarReais(soma(ls, "valor")) : ""; }); };
    blocos.push(e(BlocoPainel,{key:"t"+idF, titulo:rotF+" · trabalho realizado", acao:botoes, compacto:true},
      e(TabelaPlanilha,{key:"tr"+idF+sM[0], fina:true, cols:cols, linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true, totalRodape:rod, vazio:"Nenhum trabalho neste mês."})));
  });
  // LIBERAÇÃO DO RH (Marcus, 01/12/2026, padrão das bonificações de kits): a domiciliar só vai a Negociações e ao Direcionar depois que o RH libera
  var pagsLib = pagamentosDaProducao(pr, hojeRef).filter(function(q){ return q.tipo==="Produção externa" && q.pessoa===pessoaDaProducao(pessoa.nome) && !q.pago && q.valor>0.004; });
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

// FECHAMENTO (01/12/2026, Marcus): UMA tela no lugar de Pagamento por produção e Fechamento por pessoa. O seletor "Visão" troca entre as duas partes; nada foi tirado de nenhuma:
// por pessoa = conferência dos lotes, resumo, trabalho realizado e Liberação do RH; por dia = valores por pessoa e por dia, pagamentos por ciclo (pagos e pendentes) e envio ao Financeiro.
// Permissão: quem só confere (producao_confere) abre só a visão por pessoa, como antes (não via Pagamento por produção).
function AbaProdFechamento(props){
  var x = usePr(), sV = useState("pessoa");
  var veValores = x.admin || temAutorizacao("producao_ver", x.s.usuario) || temAutorizacao("producao_externa", x.s.usuario);
  var visao = veValores ? sV[0] : "pessoa";
  var seletor = veValores ? e("label",{key:"visao", className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Visão", e(MenuFaixa,{aria:"Visão", valor:visao, larg:"w-60", grupos:[{t:"", itens:[["pessoa", "Conferência e liberação por pessoa"], ["dia", "Valores por dia e pagamentos"]]}], onChange:function(v){ sV[1](v); }})) : null;
  var p = Object.assign({}, props || {}, {extraFaixa:seletor});
  return visao==="dia" ? e(AbaProdPagamentoProducao, p) : e(AbaProdFechamentoPessoa, p);
}
export { AbaProdFechamento, AbaProdFechamentoPessoa };
