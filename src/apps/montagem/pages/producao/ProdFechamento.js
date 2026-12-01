// Sorelly Admin · montagem — pages/producao/ProdFechamento.js
// Produção › FECHAMENTO POR PESSOA (Marcus, 28/11/2026): abrir um mês, escolher uma pessoa e ver QUAL trabalho ela fez, QUEM conferiu, QUANTO ela tem a receber, COMO o sistema chegou ao valor e o QUE já foi pago.
// As contas ficam em domain/producao-fechamento.js (só lê o estado s.pr, usa as regras de sempre). Duas origens: EXEMPLO (dados fictícios, vive só nesta tela, dá para conferir e reabrir lote à vontade) e DADOS REAIS (só leitura das contas; conferir e reabrir grava de verdade).
// Três frentes por pessoa: Externa (R$ por peça aprovada, lote = nota de devolução), Serenity (bônus por dia) e Sorelly (só anota peças). Mesmo visual da tela Pagamento por produção (BlocoPainel, TabelaPlanilha, MenuFaixa). Só a diretoria.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { formatarDia, formatarInteiro, formatarReais, hojeSP, nomeMes, pagamentosDaProducao, pessoaDaProducao, prReduz } from "@/apps/montagem/domain/producao";
import { EXEMPLO, chaveLote, fechamentoDoMes, prExemplo } from "@/apps/montagem/domain/producao-fechamento";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { AbaProdPagamentoProducao } from "@/apps/montagem/pages/producao/ProdPagamentoProducao"; // performance-ok: o Estoque e o Fechamento juntam telas antigas do mesmo setor (01/12/2026); as rotas antigas deixaram de existir, então não há pacote repetido
import { Aviso, BtFaixa, FaixaAzul, MenuFaixa, MIUDA, Raiz, emCasca, usePr } from "@/apps/montagem/pages/producao/visualProd";
import { e, useState } from "@/shared/react";

var cap = function(t){ return t ? t.charAt(0).toUpperCase()+t.slice(1) : t; };
var soma = function(ls, k){ return ls.reduce(function(t, r){ return t+(Number(r[k]) || 0); }, 0); };
var cor$ = function(v){ return v>0 ? "text-success" : v<0 ? "text-danger" : ""; };

function AbaProdFechamentoPessoa(props){
  var x = usePr(), hoje = hojeSP(), sO = useState("exemplo"), sEx = useState(prExemplo), sP = useState((props && props.pessoa) || "todas"), sM = useState(hoje.slice(0, 7)), sMsg = useState("");
  if(!x.admin && !x.leitura && !x.confere) return e(Raiz,null, e(BlocoPainel,{titulo:"Fechamento", compacto:true}, e(Aviso,null, "Somente a diretoria e quem confere acessam.")));
  var exemplo = sO[0]==="exemplo", pr = exemplo ? sEx[0] : x.pr, ym = exemplo ? [EXEMPLO.ano, EXEMPLO.mes] : sM[0].split("-").map(Number), hojeRef = exemplo ? EXEMPLO.hoje : hoje;
  var f = fechamentoDoMes(pr, ym[0], ym[1], hojeRef), nomes = f.pessoas.map(function(p){ return p.nome; });
  var escolhida = nomes.indexOf(sP[0])>=0 ? sP[0] : "todas", podeGravar = exemplo || x.admin || x.confere;
  var meses = [], my = Number(hoje.slice(0, 4)), mm = Number(hoje.slice(5, 7));
  for(var im=0; im<12; im++){ meses.push([my+"-"+(mm<10 ? "0" : "")+mm, cap(nomeMes(my, mm))]); mm--; if(mm<1){ mm = 12; my--; } }
  // conferir e reabrir: no EXEMPLO a ação roda aqui mesmo (sem tocar em nada real); nos DADOS REAIS grava pelo estado da produção
  var acao = function(op, dados){
    if(exemplo){ var r = prReduz({pr:sEx[0]}, Object.assign({type:"PR", op:op, por:"Você (exemplo)", admin:true, agora:EXEMPLO.hoje}, dados)); if(r.patch && r.patch.pr) sEx[1](r.patch.pr); sMsg[1](r.msg || ""); return !!(r.patch && r.patch.pr); }
    var ok = x.exec(op, dados); sMsg[1](ok ? "Feito." : "Nada foi mudado."); return ok;
  };
  var origemGrupos = [{t:"", itens:[["exemplo", "Exemplo (dados fictícios)"], ["real", "Dados reais (leitura)"]]}];
  var pessoaGrupos = [{t:"", itens:[["todas", "Todas as pessoas"]].concat(nomes.map(function(n){ return [n, n]; }))}];
  var faixa = e(FaixaAzul,null,
    props && props.extraFaixa,   // seletor "Visão" da tela Fechamento (conferência por pessoa ou valores por dia)
    e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Origem", e(MenuFaixa,{aria:"Origem", valor:sO[0], grupos:origemGrupos, larg:"w-56", onChange:function(v){ sO[1](v); sP[1]("todas"); sMsg[1](""); }})),
    exemplo ? e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Mês", e("span",{className:"text-[11px]"}, cap(nomeMes(EXEMPLO.ano, EXEMPLO.mes))+" · hoje "+formatarDia(EXEMPLO.hoje)))
      : e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Mês", e(MenuFaixa,{aria:"Mês", valor:sM[0], grupos:[{t:"", itens:meses}], larg:"w-36", onChange:function(v){ sM[1](v); sP[1]("todas"); }})),
    e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Pessoa", e(MenuFaixa,{aria:"Pessoa", valor:escolhida, grupos:pessoaGrupos, larg:"w-56", onChange:function(v){ sP[1](v); sMsg[1](""); }})),
    exemplo && e(BtFaixa,{onClick:function(){ sEx[1](prExemplo()); sMsg[1]("Exemplo refeito."); }, titulo:"Volta o exemplo ao começo"}, "Refazer o exemplo"),
    sMsg[0] && e("span",{className:"text-[11px] font-semibold text-white"}, sMsg[0]));
  var barra = e(BlocoPainel,{key:"barra", titulo:"Fechamento da produção · "+f.rotulo, dir:escolhida==="todas" ? "Todas" : escolhida, compacto:true}, faixa);

  // ---------- visão de TODAS as pessoas ----------
  if(escolhida==="todas"){
    var linhasT = f.pessoas.map(function(p){ return {id:p.nome, pessoa:p.nome, frentes:p.frentes.map(function(fr){ return fr.rotulo; }).join(" · "), entregue:p.entregue, aprovada:p.aprovada, devido:p.devido, pago:p.pago, saldo:p.saldo, semConf:p.semConferencia}; });
    var colsT = [{k:"pessoa", t:"Pessoa"}, {k:"frentes", t:"Frentes"}, {k:"entregue", t:"Peças entregues", fmt:formatarInteiro}, {k:"aprovada", t:"Peças aprovadas", fmt:formatarInteiro}, {k:"devido", t:"Total devido", fmt:formatarReais},
      {k:"pago", t:"Já pago", fmt:formatarReais, cor:function(r){ return r.pago>0 ? "text-success" : ""; }}, {k:"saldo", t:"Saldo a pagar", fmt:formatarReais, cor:function(r){ return r.saldo>0 ? "text-warning" : "text-success"; }},
      {k:"semConf", t:"Sem conferência", fmt:formatarReais, cor:function(r){ return r.semConf>0 ? "text-warning" : ""; }}];
    var rodT = function(ls){ return colsT.map(function(c, i){ return i===0 ? "TOTAL · "+ls.length : i===1 ? "" : c.k==="entregue" || c.k==="aprovada" ? formatarInteiro(soma(ls, c.k)) : formatarReais(soma(ls, c.k==="semConf" ? "semConf" : c.k)); }); };
    return emCasca(props && props.semRaiz, MIUDA, barra,
      e(BlocoPainel,{key:"todas", titulo:"Quem tem a receber · clique numa pessoa para abrir", compacto:true},
        e(TabelaPlanilha,{key:"tt"+sO[0]+sM[0], fina:true, cols:colsT, linhas:linhasT, chave:"id", grade:true, semContagem:true, semLimpar:true, totalRodape:rodT, vazio:"Nenhuma produção neste mês.", aoClicar:function(r){ sP[1](r.id); }})));
  }

  // ---------- visão de UMA pessoa: um conjunto de blocos por frente ----------
  var pessoa = f.pessoas.filter(function(p){ return p.nome===escolhida; })[0], blocos = [barra];
  var resumoPessoa = e(BlocoPainel,{key:"resumo", titulo:"Resumo de "+pessoa.nome, compacto:true},
    e(TabelaPlanilha,{key:"rs"+pessoa.nome, fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id",
      cols:[{k:"frente", t:"Frente"}, {k:"entregue", t:"Peças entregues", fmt:formatarInteiro}, {k:"aprovada", t:"Peças aprovadas", fmt:formatarInteiro}, {k:"devido", t:"Total devido", fmt:formatarReais}, {k:"pago", t:"Já pago", fmt:formatarReais, cor:function(r){ return r.pago>0 ? "text-success" : ""; }}, {k:"saldo", t:"Saldo a pagar", fmt:formatarReais, cor:function(r){ return r.saldo>0 ? "text-warning" : "text-success"; }}],
      linhas:pessoa.frentes.map(function(fr){ return {id:fr.tipo, frente:fr.rotulo, entregue:fr.entregue, aprovada:fr.aprovada, devido:fr.devido, pago:fr.pago, saldo:fr.saldo}; }),
      totalRodape:function(ls){ return ["TOTAL", formatarInteiro(soma(ls, "entregue")), formatarInteiro(soma(ls, "aprovada")), formatarReais(soma(ls, "devido")), formatarReais(soma(ls, "pago")), formatarReais(soma(ls, "saldo"))]; }}));
  blocos.push(resumoPessoa);
  pessoa.frentes.forEach(function(fr){
    var unidade = fr.tipo==="serenity" ? "SERENITY" : "SORELLY", chaveDe = function(l){ return fr.tipo==="externa" ? chaveLote("externa", pessoa.nome, l.dia) : chaveLote("interna", pessoa.nome, l.dia, unidade); };
    var lotes = {}; fr.linhas.forEach(function(l){ if(!l.lote && l.codigo!=="Diária") lotes[chaveDe(l)] = l.conferiu ? "feito" : "pendente"; });
    var pendentes = Object.keys(lotes).filter(function(k){ return lotes[k]==="pendente"; }), feitos = Object.keys(lotes).filter(function(k){ return lotes[k]==="feito"; });
    var botoes = podeGravar ? e("div",{className:"flex items-center gap-1"},
      e(BtFaixa,{disabled:!pendentes.length, titulo:"Marca como conferidos os lotes sem nota. Não muda valor.", onClick:function(){ pendentes.forEach(function(k){ acao("lote_conferir", {chave:k, por:exemplo ? "Você (exemplo)" : x.por}); }); }}, "Conferir pendentes ("+pendentes.length+")"),
      e(BtFaixa,{disabled:!feitos.length, titulo:"Tira a conferência dos lotes sem nota. Não muda valor. Lote já pago não reabre.", onClick:function(){ feitos.forEach(function(k){ acao("lote_reabrir", {chave:k}); }); }}, "Reabrir conferidos ("+feitos.length+")")) : null;
    var itens = [["Regra", fr.regra], ["Peças entregues", formatarInteiro(fr.entregue)], ["Peças aprovadas", formatarInteiro(fr.aprovada)], [fr.tipo==="externa" ? "Valor das peças aprovadas" : fr.tipo==="serenity" ? "Bônus dos dias" : "Valor da produção", formatarReais(fr.bruto)]]
      .concat(fr.ajustes.map(function(a){ return ["Ajuste · "+a.motivo, formatarReais(a.valor), cor$(a.valor)]; }))
      .concat([["Total devido", formatarReais(fr.devido)], ["Já pago", formatarReais(fr.pago), fr.pago>0 ? "text-success" : ""], ["Saldo a pagar", formatarReais(fr.saldo), fr.saldo>0 ? "text-warning" : "text-success"], ["Quando paga", fr.pagaEm]])
      .concat(fr.semConferencia>0 ? [["Valor ainda sem conferência", formatarReais(fr.semConferencia), "text-warning"]] : []);
    blocos.push(e(BlocoPainel,{key:"c"+fr.tipo, titulo:fr.rotulo+" · como chegou ao valor", compacto:true},
      e(TabelaPlanilha,{key:"sm"+fr.tipo+pessoa.nome, fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id", cols:[{k:"i", t:"Item"}, {k:"v", t:"Valor", cor:function(r){ return r.cor || ""; }}],
        linhas:itens.map(function(it, i){ return {id:fr.tipo+i, i:it[0], v:it[1], cor:it[2]}; })})));
    var cols = [{k:"quando", t:"Dia"}, {k:"codigo", t:"Código"}, {k:"lote", t:"Lote"}, {k:"entregue", t:"Entregue", fmt:formatarInteiro}, {k:"aprovada", t:"Aprovada", fmt:formatarInteiro},
      {k:"unit", t:"Valor da peça"}, {k:"valor", t:"Valor", fmt:formatarReais}, {k:"conferiu", t:"Conferiu", cor:function(r){ return r.confOk ? "" : "text-warning"; }},
      {k:"situ", t:"Situação", cor:function(r){ return r.situ==="Pago" ? "text-success" : r.situ==="A pagar" ? "text-warning" : ""; }}, {k:"motivo", t:"Como foi calculado"}];
    var linhas = fr.linhas.map(function(l, i){ return {id:fr.tipo+"|"+i, quando:formatarDia(l.dia), codigo:l.codigo, lote:l.lote || "Sem nota", entregue:l.entregue, aprovada:l.aprovada, unit:l.unitario!=null ? formatarReais(l.unitario) : "—", valor:l.valor,
      conferiu:l.conferiu || "Pendente", confOk:!!l.conferiu, situ:fr.tipo==="sorelly" ? "Sem pagamento" : l.pago ? "Pago" : l.valor>0 ? "A pagar" : "Sem valor", motivo:l.motivo}; });
    var rod = function(ls){ return cols.map(function(c, i){ return i===0 ? "TOTAL · "+ls.length : c.k==="entregue" || c.k==="aprovada" ? formatarInteiro(soma(ls, c.k)) : c.k==="valor" ? formatarReais(soma(ls, "valor")) : ""; }); };
    blocos.push(e(BlocoPainel,{key:"t"+fr.tipo, titulo:fr.rotulo+" · trabalho realizado", acao:botoes, compacto:true},
      e(TabelaPlanilha,{key:"tr"+fr.tipo+pessoa.nome+sO[0], fina:true, cols:cols, linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true, totalRodape:rod, vazio:"Nenhum trabalho neste mês."})));
  });
  // LIBERAÇÃO DO RH (Marcus, 01/12/2026, padrão das bonificações de kits): a domiciliar só vai a Negociações e ao Direcionar depois que o RH libera
  var pagsLib = pagamentosDaProducao(pr, hojeRef).filter(function(q){ return q.tipo==="Produção externa" && q.pessoa===pessoaDaProducao(pessoa.nome) && !q.pago && q.valor>0.004; });
  if(pagsLib.length){
    var aLiberar = pagsLib.filter(function(q){ return !q.liberado; }), aRetirar = pagsLib.filter(function(q){ return q.liberado; }), podeLiberar = exemplo || x.admin || x.libera;
    var botoesLib = podeLiberar ? e("div",{className:"flex items-center gap-1"},
      e(BtFaixa,{disabled:!aLiberar.length, titulo:"O RH confere o fechamento e libera o pagamento. Só então o valor aparece no Direcionar.", onClick:function(){ aLiberar.forEach(function(q){ acao("pag_liberar", {id:q.id, por:exemplo ? "Você (exemplo)" : x.por}); }); }}, "Liberar para o Financeiro ("+aLiberar.length+")"),
      e(BtFaixa,{disabled:!aRetirar.length, titulo:"Tira a liberação: o valor sai do Direcionar até o RH liberar de novo.", onClick:function(){ aRetirar.forEach(function(q){ acao("pag_retirar", {id:q.id}); }); }}, "Retirar liberação ("+aRetirar.length+")")) : null;
    var linhasLib = pagsLib.map(function(q){ return {id:q.id, paga:formatarDia(q.data), nome:q.func, valor:q.valor, situ:q.liberado ? "Liberado por "+q.liberado.por : "Aguardando o RH", ok:!!q.liberado}; });
    blocos.push(e(BlocoPainel,{key:"liberacao", titulo:"Liberação para o Financeiro", acao:botoesLib, compacto:true},
      e(TabelaPlanilha,{key:"lib"+pessoa.nome+sO[0], fina:true, grade:true, semContagem:true, semLimpar:true, chave:"id", cols:[{k:"nome", t:"Nome na produção"}, {k:"paga", t:"Pagamento em"}, {k:"valor", t:"Valor", fmt:formatarReais}, {k:"situ", t:"Situação", cor:function(r){ return r.ok ? "text-success" : "text-warning"; }}], linhas:linhasLib,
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
