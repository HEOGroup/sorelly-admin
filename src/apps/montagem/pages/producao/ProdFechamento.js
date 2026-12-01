// Sorelly Admin · montagem — pages/producao/ProdFechamento.js
// Produção › FECHAMENTO POR PESSOA (Marcus, 28/11/2026): abrir um mês, escolher uma pessoa e ver QUAL trabalho ela fez, QUEM conferiu, QUANTO ela tem a receber, COMO o sistema chegou ao valor e o QUE já foi pago.
// As contas ficam em domain/producao-fechamento.js (só lê o estado s.pr, usa as regras de sempre). Duas origens: EXEMPLO (dados fictícios, vive só nesta tela, dá para conferir e reabrir lote à vontade) e DADOS REAIS (só leitura das contas; conferir e reabrir grava de verdade).
// Três frentes por pessoa: Externa (R$ por peça aprovada, lote = nota de devolução), Serenity (bônus por dia) e Sorelly (só anota peças). Mesmo visual da tela Pagamento por produção (BlocoPainel, TabelaPlanilha, MenuFaixa). Só a diretoria.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { formatarDia, formatarInteiro, formatarReais, hojeSP, nomeMes, pagamentosDaProducao, pessoaDaProducao, precoPecaCasa } from "@/apps/montagem/domain/producao";
import { chaveLote, fechamentoDoMes, notaDe } from "@/apps/montagem/domain/producao-fechamento";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { AbaProdPagamentos } from "@/apps/montagem/pages/producao/ProdPagamentos"; // performance-ok: os pagamentos por ciclo (envio ao Financeiro) já existiam na tela Pagamento por produção; agora ficam no Fechamento por pessoa
import { usePf } from "@/apps/montagem/pages/pf/ui"; // performance-ok: só lê os pedidos do Financeiro para conferir o que a Produção marcou como pago (mesmo uso de ProdPagamentos)
import { Aviso, BtFaixa, FaixaAzul, MenuFaixa, MIUDA, Raiz, emCasca, usePr } from "@/apps/montagem/pages/producao/visualProd";
import { e, useState } from "@/shared/react";

var cap = function(t){ return t ? t.charAt(0).toUpperCase()+t.slice(1) : t; };
var soma = function(ls, k){ return ls.reduce(function(t, r){ return t+(Number(r[k]) || 0); }, 0); };
var cor$ = function(v){ return v>0 ? "text-success" : v<0 ? "text-danger" : ""; };

// Amanda Gonçalves e Amanda de Miranda são a mesma pessoa; Amanda de Oliveira é OUTRA funcionária (Marcus, 02/12/2026): a tela mostra uma linha por pessoa; cada frente guarda o nome de origem (`origem`) para as contas e a conferência dos lotes continuarem iguais. O histórico não muda.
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

var verde = "text-success", laranja = "text-warning", vermelho = "text-danger";
// indicador compacto (sem tabela ITEM e VALOR): nome à esquerda, valor à direita em destaque
function Indicadores(p){
  // os oito blocos de cima são tabelas padronizadas (TabelaPlanilha, mesma fonte e linha das outras telas); it = [texto, valor, cor, clique, 3ª coluna]; p.cab = nomes das colunas
  var cab = p.cab || ["Indicador", "Resultado"], ks = ["a", "b", "c"], cor = function(r){ return r.cor || ""; };
  var cols = cab.map(function(t, i){ return {k:ks[i], t:t, cor:i>0 ? cor : undefined}; });
  var linhas = p.itens.map(function(it, i){ return {id:"i"+i, a:it[0], b:it[1], c:it[4], cor:it[2], clk:it[3]}; });
  return e(BlocoPainel,{titulo:p.titulo, compacto:true},
    e(TabelaPlanilha,{fina:true, cols:cols, linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true, semFiltro:true, aoClicar:linhas.some(function(l){ return l.clk; }) ? function(l){ if(l.clk) l.clk(); } : undefined, totalRodape:p.total ? function(){ return p.total; } : undefined}),
    p.rodape);
}
// dois blocos de 50% por faixa (Marcus, 02/12/2026), 5 px entre eles; no celular empilham; blocos da mesma faixa têm a mesma altura
function Faixa2(p){ return e("div",{className:"grid grid-cols-1 items-stretch gap-[5px] md:grid-cols-2"}, p.children); }

function AbaProdFechamentoPessoa(props){
  // FECHAMENTO (02/12/2026, Marcus: reorganização definitiva): uma barra só (Visão, Mês, Pessoa, Copiar relatório); Geral = indicadores, consolidado por pessoa e vencimentos; Por pessoa = resumo, regras, produção detalhada, pagamentos e conferência/liberação.
  // Só apresentação: contas em domain/producao-fechamento.js e domain/producao.js. Abre no mês que FECHOU (em dezembro/2026: novembro), com dados reais.
  var x = usePr(), cf = usePf(), hoje = hojeSP(), mesAnterior = (function(){ var a = Number(hoje.slice(0, 4)), m = Number(hoje.slice(5, 7))-1; if(m<1){ m = 12; a--; } return a+"-"+(m<10 ? "0" : "")+m; })();
  var modo = (props && props.modo) || "pessoa", veValores = !!(props && props.veValores);
  var sM = useState((props && props.mesInicial) || mesAnterior), sPl = useState((props && props.pessoa) || ""), sMsg = useState(""), sFil = useState("todas"), sDet = useState(""), sCopia = useState(false);
  if(!x.admin && !x.leitura && !x.confere) return e(Raiz,null, e(BlocoPainel,{titulo:"Fechamento", compacto:true}, e(Aviso,null, "Somente a diretoria e quem confere acessam.")));
  var pessoaSel = props && props.pessoa!==undefined ? props.pessoa : sPl[0], setPessoa = (props && props.setPessoa) || sPl[1];
  var pr = x.pr, ym = sM[0].split("-").map(Number), hojeRef = hoje;
  var f = fechamentoDoMes(pr, ym[0], ym[1], hojeRef), grupos = juntaPessoas(f.pessoas), nomes = grupos.map(function(p){ return p.nome; });
  var escolhida = modo==="geral" ? "todas" : nomes.indexOf(pessoaSel)>=0 ? pessoaSel : ((grupos.filter(function(p){ return p.devido>0.004; })[0] || grupos[0] || {nome:"todas"}).nome), podeGravar = x.admin || x.confere;
  // CONFERÊNCIA COM O FINANCEIRO: dia marcado como pago na Produção, mas o pedido do Financeiro ainda tem parcela pendente (caso do complemento da Amanda: R$ 273,15). Só aponta; não muda nada.
  var pedidosPf = (cf.pf && cf.pf.pedidos) || [], todosPag = pagamentosDaProducao(pr, hojeRef), noMes = function(q){ return (q.dias && q.dias.length && q.dias[0].slice(0, 7)===sM[0]) || (!q.dias.length && String(q.id).slice(-7)===sM[0]); };
  var pendFin = []; todosPag.filter(function(q){ return q.pago && q.tipo==="Produção externa" && noMes(q); }).forEach(function(q){ [q.envio, q.envio2].forEach(function(env){ var ped = env && pedidosPf.filter(function(z){ return z.numero===env.numero; })[0], pend = ped ? (ped.parcelas||[]).filter(function(z){ return z.status!=="Pago"; }) : []; if(pend.length) pendFin.push({pessoa:q.pessoa, valor:Math.round(pend.reduce(function(t, z){ return t+(Number(z.valor)||0); }, 0)*100)/100, venc:pend[0].venc, numero:env.numero}); }); });
  var abertos = todosPag.filter(function(q){ return !q.pago && q.valor>0.004 && noMes(q); });   // pagamentos em aberto do mês (os mesmos do Direcionar)
  var meses = [], my = Number(hoje.slice(0, 4)), mm = Number(hoje.slice(5, 7));
  for(var im=0; im<12; im++){ meses.push([my+"-"+(mm<10 ? "0" : "")+mm, cap(nomeMes(my, mm))]); mm--; if(mm<1){ mm = 12; my--; } }
  var acao = function(op, dados){ var ok = x.exec(op, dados); sMsg[1](ok ? "Feito." : "Nada foi mudado."); return ok; };   // conferir, reabrir e liberar gravam de verdade pelo estado da produção
  var r2 = function(n){ return Math.round(n*100)/100; };
  var infoDe = function(p){
    var mine = abertos.filter(function(q){ return q.pessoa===p.nome; }), aberto = r2(mine.reduce(function(t, q){ return t+q.valor; }, 0));
    var ext = mine.filter(function(q){ return q.tipo==="Produção externa"; }), venc = mine.map(function(q){ return q.data; }).sort()[0] || "";
    var lib = !ext.length ? "—" : ext.every(function(q){ return q.liberado; }) ? "Liberada" : ext.some(function(q){ return q.liberado; }) ? "Parcial" : "Aguardando o RH";
    var conf = p.devido<=0.004 && !p.frentes.some(function(fr){ return fr.tipo!=="sorelly" && fr.devido>0; }) ? "Sem pagamento" : p.semConferencia>0.004 ? "Pendente · "+formatarReais(p.semConferencia) : "Conferida";
    var cred = r2(mine.reduce(function(t, q){ return t+(q.credito||0); }, 0)), dif = r2(p.saldo-cred-aberto), pfV = r2(pendFin.filter(function(z){ return z.pessoa===p.nome; }).reduce(function(t, z){ return t+z.valor; }, 0));
    var bate = pfV>0.004 ? "Diverge "+formatarReais(pfV) : Math.abs(dif)>=0.005 ? "Diverge "+formatarReais(dif) : Math.abs(cred)>=0.005 ? "Confere ("+(cred>0 ? "desconto " : "acréscimo ")+formatarReais(Math.abs(cred))+")" : "Confere";
    return {venc:venc, lib:lib, conf:conf, bate:bate, aberto:aberto};
  };
  var corLib = function(l){ return l==="Liberada" ? verde : l==="—" ? "" : laranja; }, corConf = function(c){ return c==="Conferida" ? verde : c==="Sem pagamento" ? "" : laranja; }, corBate = function(b){ return b.indexOf("Confere")===0 ? verde : vermelho; };
  // ---------- barra única ----------
  var infosG = grupos.map(function(p){ return {p:p, i:infoDe(p)}; });
  var copiar = function(){
    var linhas = ["*Fechamento da produção · "+f.rotulo+"*"];
    if(modo==="geral") infosG.filter(function(o){ return o.p.devido>0.004 || o.p.pago>0.004; }).forEach(function(o){ linhas.push("• "+o.p.nome+": devido "+formatarReais(o.p.devido)+" · pago "+formatarReais(o.p.pago)+" · saldo "+formatarReais(o.p.saldo)+(o.i.venc ? " · vence "+brDia(o.i.venc) : "")+" · "+o.i.conf+" · RH: "+o.i.lib); });
    else { var o = infosG.filter(function(z){ return z.p.nome===escolhida; })[0]; if(o){ linhas.push(o.p.nome, "Peças: "+formatarInteiro(o.p.aprovada), "Valor devido: "+formatarReais(o.p.devido), "Já recebido: "+formatarReais(o.p.pago), "Saldo a receber: "+formatarReais(o.p.saldo), "Próximo pagamento: "+(o.i.venc ? formatarDia(o.i.venc) : "—"), "Conferência: "+o.i.conf, "Liberação do RH: "+o.i.lib); } }
    var t = linhas.join("\n"); try{ navigator.clipboard.writeText(t).then(function(){ sCopia[1](true); setTimeout(function(){ sCopia[1](false); }, 2500); }); }catch(er){ window.prompt("Copie o relatório:", t); }
  };
  var pessoaGrupos = [{t:"", itens:nomes.map(function(n){ return [n, n]; })}];
  var barra = e("div",{key:"barra", className:"overflow-hidden border-2 border-white"},
    e("div",{className:"bg-[var(--bloco-titulo)] py-0.5 text-center text-[13px] font-bold text-white"}, "Fechamento de produção"),
    e(FaixaAzul,null,
      e("label",{className:"flex items-center gap-2 text-[11px] font-semibold text-white"}, "Mês", e(MenuFaixa,{aria:"Mês", valor:sM[0], grupos:[{t:"", itens:meses}], larg:"w-36", onChange:function(v){ sM[1](v); }})),
      props && props.extraFaixa,   // seletor "Visão" (Geral ou Por pessoa)
      modo==="pessoa" && nomes.length>0 && e("label",{className:"flex items-center gap-2 text-[11px] font-semibold text-white"}, "Pessoa", e(MenuFaixa,{aria:"Pessoa", valor:escolhida, grupos:pessoaGrupos, larg:"w-52", onChange:function(v){ setPessoa(v); sMsg[1](""); sDet[1](""); }})),
      modo==="geral" && e("label",{className:"flex items-center gap-2 text-[11px] font-semibold text-white"}, "Mostrar", e(MenuFaixa,{aria:"Mostrar", valor:sFil[0], grupos:[{t:"", itens:[["todas", "Todas"], ["recebem", "Só quem recebe"], ["pendentes", "Só pendentes"]]}], larg:"w-36", onChange:function(v){ sFil[1](v); }})),
      sMsg[0] && e("span",{className:"text-[11px] font-semibold text-white"}, sMsg[0]),
      e("span",{className:"flex-1"}),
      e(BtFaixa,{onClick:copiar, titulo:"Copia o relatório para colar no WhatsApp"}, sCopia[0] ? "Copiado ✓" : "Copiar relatório")));
  var corpo = function(blocos){ return emCasca(props && props.semRaiz, MIUDA, e("div",{key:"tudo", className:"flex flex-col gap-[5px] [&_section]:!border [&_section]:!border-white/30 [&_section]:!rounded-none"}, barra, blocos)); };
  if(!grupos.length) return corpo(e(BlocoPainel,{key:"vazio", titulo:"Produção de "+f.rotulo, compacto:true}, e(Aviso,null, "Nenhuma produção neste mês.")));

  // ---------- GERAL ----------
  if(modo==="geral"){
    var recebem = infosG.filter(function(o){ return o.p.devido>0.004 || o.p.pago>0.004 || o.p.saldo>0.004; }), pendentes = infosG.filter(function(o){ return o.p.saldo>0.004 || o.p.semConferencia>0.004; });
    var vis = sFil[0]==="recebem" ? recebem : sFil[0]==="pendentes" ? pendentes : infosG;
    var porData = {}, nova = function(d){ return porData[d] || (porData[d] = {id:d, data:brDia(d), qtd:0, valor:0, lib:0, ag:0, pf:0}); };
    pendFin.forEach(function(z){ var a = nova(z.venc); a.pf = r2(a.pf+z.valor); });
    abertos.forEach(function(q){ var a = nova(q.data); a.qtd++; a.valor = r2(a.valor+q.valor); if(q.tipo!=="Produção externa" || q.liberado) a.lib = r2(a.lib+q.valor); else a.ag = r2(a.ag+q.valor); });
    var linhasV = Object.keys(porData).sort().map(function(k){ var a = porData[k]; a.prev = r2(a.valor+a.pf); return a; });
    var semConfTot = soma(grupos, "semConferencia");
    var somaFr = function(t){ return grupos.reduce(function(s2, p){ return s2+p.frentes.filter(function(fr){ return fr.tipo===t; }).reduce(function(a, fr){ return a+fr.aprovada; }, 0); }, 0); };   // peças por frente: só soma o que a tela já lê
    var sitC = function(q){ return q.pago ? ["Pago", verde] : q.tipo!=="Produção externa" ? ["A pagar em dinheiro", laranja] : q.liberado ? ["Liberado pelo RH, a pagar", laranja] : ["Aguardando o RH", laranja]; };
    var linhasC = todosPag.filter(function(q){ return noMes(q); }).sort(function(a, b){ return a.data<b.data ? -1 : a.data>b.data ? 1 : 0; }).map(function(q, k){ var st = sitC(q); return {id:"c"+k, pessoa:q.pessoa, tipo:q.tipo || "—", venc:formatarDia(q.data), valor:q.pago ? q.total : q.valor, sit:st[0], _cor:st[1], pedido:(q.envio && q.envio.numero) || "—"}; });
    var cols = [{k:"pessoa", t:"Pessoa", w:"15%"}, {k:"frentes", t:"Frente", w:"17%"}, {k:"aprovada", t:"Produção", fmt:formatarInteiro}, {k:"devido", t:"Valor devido", fmt:formatarReais}, {k:"pago", t:"Já pago", fmt:formatarReais, cor:function(r){ return r.pago>0 ? verde : ""; }}, {k:"saldo", t:"Saldo", fmt:formatarReais, cor:function(r){ return r.saldo>0 ? laranja : verde; }},
      {k:"venc", t:"Vencimento"}, {k:"conf", t:"Conferência", cor:function(r){ return corConf(r.conf); }}, {k:"lib", t:"Liberação RH", cor:function(r){ return corLib(r.lib); }}];
    var linhasT = vis.map(function(o){ var p = o.p; return {id:p.nome, pessoa:p.nome, frentes:p.frentes.map(function(fr){ return fr.rotulo; }).filter(function(v, k, a){ return a.indexOf(v)===k; }).join(" · "), aprovada:p.aprovada, devido:p.devido, pago:p.pago, saldo:p.saldo, venc:brDia(o.i.venc), conf:o.i.conf, lib:o.i.lib}; });
    return corpo([
      e(Faixa2,{key:"ind"},
        e(Indicadores,{key:"rp", titulo:"Resultado da produção", cab:["Indicador", "Resultado"], itens:[["Produção interna", formatarInteiro(somaFr("sorelly"))], ["Produção Serenity", formatarInteiro(somaFr("serenity"))], ["Produção externa", formatarInteiro(somaFr("externa"))], ["Colaboradoras", formatarInteiro(grupos.length)], ["Total produzido", formatarInteiro(soma(grupos, "aprovada"))]]}),
        e(Indicadores,{key:"rf", titulo:"Resultado financeiro", cab:["Indicador", "Valor"], itens:[["Valor devido", formatarReais(soma(grupos, "devido"))], ["Total pago", formatarReais(soma(grupos, "pago")), soma(grupos, "pago")>0 ? verde : ""], ["Saldo a pagar", formatarReais(soma(grupos, "saldo")), soma(grupos, "saldo")>0 ? laranja : verde], ["Valor sem conferência", formatarReais(semConfTot), semConfTot>0 ? laranja : verde], ["Total previsto para pagamento", formatarReais(soma(linhasV, "prev")), laranja]]})),
      e(BlocoPainel,{key:"todas", titulo:"Consolidado por pessoa · clique no nome para abrir", dir:vis.length+(vis.length===1 ? " pessoa" : " pessoas"), compacto:true},
        e(TabelaPlanilha,{key:"tt"+sM[0]+sFil[0], fina:true, cols:cols, linhas:linhasT, chave:"id", grade:true, semContagem:true, semLimpar:true, vazio:"Nenhuma pessoa neste filtro.", aoClicar:function(r){ if(props && props.irPessoa) props.irPessoa(r.id); },
          totalRodape:function(ls){ return cols.map(function(c, i){ return i===0 ? "TOTAL · "+ls.length : c.k==="aprovada" ? formatarInteiro(soma(ls, c.k)) : c.k==="devido" || c.k==="pago" || c.k==="saldo" ? formatarReais(soma(ls, c.k)) : ""; }); }})),
      e(BlocoPainel,{key:"venc", titulo:"Vencimentos", compacto:true},
        e(TabelaPlanilha,{key:"vv"+sM[0], fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id", vazio:"Nada em aberto neste mês.",
          cols:[{k:"data", t:"Data"}, {k:"qtd", t:"Quantidade de pagamentos", fmt:formatarInteiro}, {k:"valor", t:"Valor", fmt:formatarReais}, {k:"lib", t:"Liberado pelo RH", fmt:formatarReais, cor:function(r){ return r.lib>0 ? verde : ""; }}, {k:"ag", t:"Aguardando liberação", fmt:formatarReais, cor:function(r){ return r.ag>0 ? laranja : ""; }}, {k:"pf", t:"Divergências financeiras", fmt:formatarReais, cor:function(r){ return r.pf>0 ? vermelho : ""; }}, {k:"prev", t:"Total previsto", fmt:formatarReais}],
          linhas:linhasV, totalRodape:function(ls){ return ["TOTAL", formatarInteiro(soma(ls, "qtd")), formatarReais(soma(ls, "valor")), formatarReais(soma(ls, "lib")), formatarReais(soma(ls, "ag")), formatarReais(soma(ls, "pf")), formatarReais(soma(ls, "prev"))]; }})),
      e(BlocoPainel,{key:"ciclo", titulo:"Pagamentos do ciclo", compacto:true},
        e(TabelaPlanilha,{key:"cc"+sM[0], fina:true, grade:true, semContagem:true, semLimpar:true, chave:"id", vazio:"Nenhum pagamento neste mês.",
          cols:[{k:"pessoa", t:"Pessoa"}, {k:"tipo", t:"Frente"}, {k:"venc", t:"Vencimento"}, {k:"valor", t:"Valor", fmt:formatarReais}, {k:"sit", t:"Situação", cor:function(r){ return r._cor; }}, {k:"pedido", t:"Pedido no Financeiro"}],
          linhas:linhasC, totalRodape:function(ls){ return ["TOTAL · "+ls.length, "", "", formatarReais(soma(ls, "valor")), "", ""]; }}))]);
  }

  // ---------- POR PESSOA ----------
  var pessoa = grupos.filter(function(p){ return p.nome===escolhida; })[0], info = infoDe(pessoa), blocos = [];
  var porDiaP = {}; pessoa.frentes.forEach(function(fr){ fr.linhas.forEach(function(l){ if(l.aprovada>0) porDiaP[l.dia] = (porDiaP[l.dia] || 0)+l.aprovada; }); });
  var diasP = Object.keys(porDiaP).sort(), nDias = diasP.length, maior = diasP.reduce(function(t, d){ return Math.max(t, porDiaP[d]); }, 0);
  var primeiro = nome1(pessoa.nome), financeiro = info.bate;
  // BLOCO 1 — resumo individual
  // ordem da tela (Marcus, 02/12/2026): Financeiro | Produção; Conferência | Situação; Produção detalhada; Anteriores | Pendentes; Calendário; Regras. Montada no fim, quando os números da conferência já existem
  var blFin = e(Indicadores,{key:"fin", titulo:"Resultado financeiro · "+primeiro, itens:[["Valor devido", formatarReais(pessoa.devido)], ["Já recebido", formatarReais(pessoa.pago), pessoa.pago>0 ? verde : ""], ["Saldo a receber", formatarReais(pessoa.saldo), pessoa.saldo>0 ? laranja : verde], ["Próximo pagamento", info.venc ? formatarDia(info.venc) : "—"]]});
  var blProd = e(Indicadores,{key:"produt", titulo:"Resultado da produção", itens:[["Total produzido", formatarInteiro(pessoa.aprovada)], ["Dias com produção", formatarInteiro(nDias)], ["Média diária", nDias ? formatarInteiro(Math.round(pessoa.aprovada/nDias)) : "—"], ["Maior produção diária", formatarInteiro(maior)]]});
  // BLOCO 2 — regras de remuneração, uma regra por linha (textos pelas regras aprovadas de 01/12/2026)
  var regraDe = function(fr){
    if(fr.tipo==="externa"){ var v = precoPecaCasa(fr.origem, "2026-12-01"); return ["Domiciliar", "Até 30/11: R$ 0,45 por peça", "Desde 01/12: "+formatarReais(v)+" por peça"+(v<0.4 ? "" : " (Dávila, Leci e Lígia)"), "1º ciclo: 01/12 a 20/12", "Depois: dia 21 ao dia 20", "Saldo de novembro: 08/12", "Depois: até o dia 30"]; }
    if(fr.tipo==="serenity") return ["Interna Serenity", "Bônus por dia: 300 peças R$ 15,00", "350 peças R$ 20,00", "400 ou mais peças R$ 25,00", "Supervisora: 100 peças a menos", "Menos de 100 peças o dia não conta", fr.pagaEm];
    return ["Interna Sorelly", "Só anota as peças; não paga produção", "Salário e demais verbas ficam na folha do RH"];
  };
  var vistas = {}, itensRegras = [];
  pessoa.frentes.filter(function(fr){ var k = fr.tipo+"|"+(fr.tipo==="externa" ? precoPecaCasa(fr.origem, "2026-12-01") : ""); if(vistas[k]) return false; vistas[k] = 1; return true; }).forEach(function(fr){ regraDe(fr).forEach(function(t, j){ itensRegras.push([t, ""]); }); });
  var blRegras = e(Indicadores,{key:"regras", titulo:"Regras de remuneração", cab:["Regra"], itens:itensRegras});
  // BLOCO 3 — produção detalhada (uma linha por código, dia só na primeira; clicar abre responsável e cálculo)
  var lin = []; pessoa.frentes.forEach(function(fr){ fr.linhas.forEach(function(l, i){ lin.push({fr:fr, l:l, i:i}); }); });
  lin.sort(function(a, b){ return a.l.dia<b.l.dia ? -1 : a.l.dia>b.l.dia ? 1 : a.l.codigo<b.l.codigo ? -1 : 1; });
  var diaAnt = "", linhasD = lin.map(function(o, k){
    var l = o.l, nt = notaDe(pr, l.lote), it = nt && (nt.itens||[]).filter(function(z){ return z.codigo===l.codigo; })[0], mostra = l.dia!==diaAnt; diaAnt = l.dia;
    var prod = it ? Number(it.produzidas)||0 : l.aprovada, sem = it ? Number(it.semProduzir)||0 : Math.max(0, l.entregue-l.aprovada), def = it ? Number(it.defeito)||0 : 0;
    return {id:"d"+k, dia:mostra ? formatarDia(l.dia) : "", codigo:l.codigo, nota:l.lote || "—", entregue:l.entregue, prod:prod, sem:sem, def:def, unit:l.unitario!=null ? formatarReais(l.unitario) : "—", valor:l.valor, conf:l.conferiu ? "Conferido" : "Pendente", ok:!!l.conferiu, _o:o};
  });
  var colsD = [{k:"dia", t:"Dia"}, {k:"codigo", t:"Código"}, {k:"nota", t:"Nota"}, {k:"entregue", t:"Entregues", fmt:formatarInteiro}, {k:"prod", t:"Produzidas", fmt:formatarInteiro}, {k:"sem", t:"Sem produzir", fmt:formatarInteiro}, {k:"def", t:"Defeito", fmt:formatarInteiro}, {k:"unit", t:"Valor unitário"}, {k:"valor", t:"Valor total", fmt:formatarReais}, {k:"conf", t:"Conferência", cor:function(r){ return r.ok ? verde : laranja; }}];
  var blDet = (e(BlocoPainel,{key:"prod", titulo:"Produção detalhada", dir:"clique na linha para ver o responsável e o cálculo", compacto:true},
    e(TabelaPlanilha,{key:"pd"+pessoa.nome+sM[0], fina:true, cols:colsD, linhas:linhasD, chave:"id", grade:true, semContagem:true, semLimpar:true, semFiltro:true, vazio:"Nenhuma produção neste mês.",
      detalhe:function(r){ var o = r._o, l = o.l; return e("div",{className:"px-3 py-1 text-left text-[11px] text-white"}, o.fr.rotulo+(pessoa.origens.length>1 ? " · "+o.fr.origem : "")+" · "+(l.conferiu ? "Conferido por "+l.conferiu+(l.conferidoEm ? " em "+formatarDia(l.conferidoEm) : "") : "Conferência pendente")+" · "+l.motivo); },
      totalRodape:function(ls){ return colsD.map(function(c, i){ return i===0 ? "TOTAL · "+ls.length : ["entregue", "prod", "sem", "def"].indexOf(c.k)>=0 ? formatarInteiro(soma(ls, c.k)) : c.k==="valor" ? formatarReais(soma(ls, "valor")) : ""; }); }})));
  // BLOCO 4 — calendário, pagamentos anteriores e pendentes (blocos pequenos; a linha abre os detalhes do pagamento)
  var mesPag = todosPag.filter(function(q){ return q.pessoa===pessoa.nome && noMes(q); }).sort(function(a, b){ return a.data<b.data ? -1 : 1; });
  var situDe = function(q){ return q.pago ? ["Pago", verde] : q.tipo!=="Produção externa" ? ["A pagar em dinheiro", laranja] : q.liberado ? ["Liberado pelo RH, a pagar", laranja] : ["Aguardando o RH", laranja]; };
  var abre = function(q){ return veValores && q.tipo ? function(){ sDet[1](sDet[0]===q.id ? "" : q.id); } : null; };
  var umPag = function(q, mostraSit){ var s = situDe(q); return [formatarDia(q.data), formatarReais(q.pago ? q.total : q.valor), s[1], abre(q), mostraSit ? s[0] : undefined]; };
  var vazioPag = function(t){ return [[t, "", "", null]]; };
  var pagsPessoa = todosPag.filter(function(q){ return q.pessoa===pessoa.nome; });
  var anteriores = pagsPessoa.filter(function(q){ return q.pago; }).sort(function(a, b){ return a.data<b.data ? 1 : -1; }).slice(0, 5), pendentes = pagsPessoa.filter(function(q){ return !q.pago && q.valor>0.004; }).sort(function(a, b){ return a.data<b.data ? -1 : 1; });
  var blCal = e(Indicadores,{key:"cal", titulo:"Calendário de pagamentos", cab:["Vencimento", "Valor", "Situação"], itens:mesPag.length ? mesPag.map(function(q){ return umPag(q, true); }) : vazioPag("Sem pagamentos neste mês")});
  var vlr = function(q){ return q.pago ? q.total : q.valor; };
  var blAnt = e(Indicadores,{key:"ant", titulo:"Pagamentos anteriores", cab:["Vencimento", "Valor"], itens:anteriores.length ? anteriores.map(function(q){ return umPag(q, false); }) : vazioPag("Nenhum pagamento anterior"), total:["Total pago", formatarReais(r2(anteriores.reduce(function(t, q){ return t+vlr(q); }, 0)))]});
  var blPend = e(Indicadores,{key:"pend", titulo:"Pagamentos pendentes", cab:["Vencimento", "Valor", "Situação"], itens:pendentes.length ? pendentes.map(function(q){ return umPag(q, true); }) : vazioPag("Nenhum pagamento pendente"), total:["Total pendente", formatarReais(r2(pendentes.reduce(function(t, q){ return t+q.valor; }, 0))), ""]});
  var aberto = pagsPessoa.filter(function(q){ return q.id===sDet[0]; })[0];
  var blAberto = aberto && (e(AbaProdPagamentos, aberto.tipo==="Produção externa" ? {key:"det"+aberto.id, func:aberto.func, modo:"ext", titulo:"Detalhes · "+aberto.func, semRaiz:true} : {key:"det"+aberto.id, func:aberto.func, interna:true, modo:"int", titulo:"Detalhes · "+aberto.func, semRaiz:true}));
  // BLOCO 5 — conferência e liberação do RH (um bloco só)
  var pendKeys = [], feitoKeys = [];
  pessoa.frentes.forEach(function(fr){
    var unidade = fr.tipo==="serenity" ? "SERENITY" : "SORELLY", chaveDe = function(l){ return fr.tipo==="externa" ? chaveLote("externa", fr.origem, l.dia) : chaveLote("interna", fr.origem, l.dia, unidade); };
    fr.linhas.forEach(function(l){ if(!l.lote && l.codigo!=="Diária"){ var k = chaveDe(l); if(l.conferiu){ if(feitoKeys.indexOf(k)<0) feitoKeys.push(k); } else if(pendKeys.indexOf(k)<0) pendKeys.push(k); } });
  });
  var notasConf = {}, notasPend = {}; pessoa.frentes.forEach(function(fr){ fr.linhas.forEach(function(l){ if(l.lote){ if(l.conferiu) notasConf[l.lote] = 1; else notasPend[l.lote] = 1; } }); });
  var nConf = feitoKeys.length+Object.keys(notasConf).length, nPend = pendKeys.length+Object.keys(notasPend).length;
  var pagsLib = todosPag.filter(function(q){ return q.tipo==="Produção externa" && q.pessoa===pessoaDaProducao(pessoa.nome) && !q.pago && q.valor>0.004; });
  var aLiberar = pagsLib.filter(function(q){ return !q.liberado; }), aRetirar = pagsLib.filter(function(q){ return q.liberado; }), podeLiberar = x.admin || x.libera;
  var botoesLote = e("div",{className:"flex flex-wrap items-center gap-1 px-2 py-1"},
    podeGravar && e(BtFaixa,{disabled:!pendKeys.length, titulo:"Marca como conferidos os lotes sem nota. Não muda valor.", onClick:function(){ pendKeys.forEach(function(k){ acao("lote_conferir", {chave:k, por:x.por}); }); }}, "Conferir pendentes ("+pendKeys.length+")"),
    podeGravar && e(BtFaixa,{disabled:!feitoKeys.length, titulo:"Tira a conferência dos lotes sem nota. Não muda valor. Lote já pago não reabre.", onClick:function(){ feitoKeys.forEach(function(k){ acao("lote_reabrir", {chave:k}); }); }}, "Reabrir conferidos ("+feitoKeys.length+")"));
  var botoesLib = e("div",{className:"flex flex-wrap items-center gap-1 px-2 py-1"},
    podeLiberar && pagsLib.length>0 && e(BtFaixa,{disabled:!aLiberar.length, titulo:"O RH confere o fechamento e libera o pagamento. Só então o valor aparece no Direcionar.", onClick:function(){ aLiberar.forEach(function(q){ acao("pag_liberar", {id:q.id, por:x.por}); }); }}, "Liberar para o Financeiro ("+aLiberar.length+")"),
    podeLiberar && pagsLib.length>0 && e(BtFaixa,{disabled:!aRetirar.length, titulo:"Tira a liberação: o valor sai do Direcionar até o RH liberar de novo.", onClick:function(){ aRetirar.forEach(function(q){ acao("pag_retirar", {id:q.id}); }); }}, "Retirar liberação ("+aRetirar.length+")"));
  var disponivel = r2(aLiberar.reduce(function(t, q){ return t+q.valor; }, 0));
  var blConf = e(Indicadores,{key:"conf", titulo:"Conferência dos lotes", rodape:botoesLote, itens:[["Lotes conferidos", formatarInteiro(nConf), nConf>0 ? verde : ""], ["Lotes pendentes", formatarInteiro(nPend), nPend>0 ? laranja : verde], ["Valor sem conferência", formatarReais(pessoa.semConferencia), pessoa.semConferencia>0 ? laranja : verde]]});
  var blSit = e(Indicadores,{key:"sit", titulo:"Situação geral", rodape:botoesLib, itens:[["Conferência", info.conf, corConf(info.conf)], ["Liberação do RH", info.lib, corLib(info.lib)], ["Situação financeira", financeiro, corBate(financeiro)]]});
  blocos = [e(Faixa2,{key:"f1"}, blFin, blProd), e(Faixa2,{key:"f2"}, blConf, blSit), blDet, e(Faixa2,{key:"f4"}, blAnt, blPend), blCal, blAberto, blRegras].filter(Boolean);
  return corpo(blocos);
}

// FECHAMENTO (02/12/2026, Marcus): UMA tela, duas visões: Geral e Por pessoa. Quem só confere (producao_confere) abre só a visão Por pessoa, sem os valores de pagamento, como antes.
function AbaProdFechamento(props){
  var x = usePr(), sV = useState("geral"), sPe = useState("");
  var veValores = x.admin || temAutorizacao("producao_ver", x.s.usuario) || temAutorizacao("producao_externa", x.s.usuario);
  var visao = veValores ? sV[0] : "pessoa";
  var seletor = veValores ? e("label",{key:"visao", className:"flex items-center gap-2 text-[11px] font-semibold text-white"}, "Visão", e(MenuFaixa,{aria:"Visão", valor:visao, larg:"w-32", grupos:[{t:"", itens:[["geral", "Geral"], ["pessoa", "Por pessoa"]]}], onChange:function(v){ sV[1](v); }})) : null;
  var p = Object.assign({}, props || {}, {extraFaixa:seletor, modo:visao, pessoa:sPe[0], setPessoa:sPe[1], veValores:!!veValores, irPessoa:function(n){ sPe[1](n); sV[1]("pessoa"); }});
  return e(AbaProdFechamentoPessoa, p);
}
export { AbaProdFechamento, AbaProdFechamentoPessoa };
