// Sorelly Admin · montagem — pages/producao/ProdFechamento.js
// Produção › FECHAMENTO POR PESSOA (Marcus, 28/11/2026): abrir um mês, escolher uma pessoa e ver QUAL trabalho ela fez, QUEM conferiu, QUANTO ela tem a receber, COMO o sistema chegou ao valor e o QUE já foi pago.
// As contas ficam em domain/producao-fechamento.js (só lê o estado s.pr, usa as regras de sempre). Duas origens: EXEMPLO (dados fictícios, vive só nesta tela, dá para conferir e reabrir lote à vontade) e DADOS REAIS (só leitura das contas; conferir e reabrir grava de verdade).
// Três frentes por pessoa: Externa (R$ por peça aprovada, lote = nota de devolução), Serenity (bônus por dia) e Sorelly (só anota peças). Mesmo visual da tela Pagamento por produção (BlocoPainel, TabelaPlanilha, MenuFaixa). Só a diretoria.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { BarraTabela } from "@/apps/montagem/components/planilha-cheia";
import { SelConsolidado, TAB_PAL, celulaBarra } from "@/apps/montagem/components/visual-consolidado";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { ehSupervisora, faixasDe, formatarDia, formatarInteiro, formatarReais, hojeSP, nomeMes, pagamentosDaProducao, pessoaDaProducao, precoPecaCasa } from "@/apps/montagem/domain/producao";
import { fechamentoDoMes, notaDe } from "@/apps/montagem/domain/producao-fechamento";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { AbaProdPagamentos } from "@/apps/montagem/pages/producao/ProdPagamentos"; // performance-ok: os pagamentos por ciclo (envio ao Financeiro) já existiam na tela Pagamento por produção; agora ficam no Fechamento por pessoa
import { usePf } from "@/apps/montagem/pages/pf/ui"; // performance-ok: só lê os pedidos do Financeiro para conferir o que a Produção marcou como pago (mesmo uso de ProdPagamentos)
import { Aviso, Raiz, emCasca, usePr } from "@/apps/montagem/pages/producao/visualProd";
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
    e(TabelaPlanilha,{fina:true, cols:cols, linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true, semFiltro:true, semMao:true, aoClicar:linhas.some(function(l){ return l.clk; }) ? function(l){ if(l.clk) l.clk(); } : undefined, totalRodape:p.total ? function(){ return p.total; } : undefined}),
    p.rodape);
}
// quatro blocos de 25% lado a lado (Marcus, 02/12/2026), 5 px entre eles; no tablet dois por linha, no celular um; blocos da mesma faixa têm a mesma altura
function Faixa4(p){ return e("div",{className:"grid grid-cols-1 items-stretch gap-[5px] sm:grid-cols-2 lg:grid-cols-4"}, p.children); }

function AbaProdFechamentoPessoa(props){
  // FECHAMENTO SIMPLIFICADO (02/12/2026, Marcus: "simplificação definitiva"): topo igual ao Consolidado dos representantes (Mês, Visão, Pessoa/Mostrar, Relatório); QUATRO blocos de 25% (Geral: produção, financeiro, vencimentos e pagamentos, regras e ciclos; Por pessoa: produção, financeiro, pagamentos numa tabela só, regras), depois a produção detalhada em 100%. Sem conferência de lote e sem liberação do RH: o valor segue sozinho ao Financeiro quando o ciclo fecha (domain/producao.js, cicloFechado). Registros antigos continuam no banco.
  // Só apresentação: contas em domain/producao-fechamento.js e domain/producao.js. Abre no mês que FECHOU (em dezembro/2026: novembro), com dados reais.
  var x = usePr(), cf = usePf(), hoje = hojeSP(), mesAnterior = (function(){ var a = Number(hoje.slice(0, 4)), m = Number(hoje.slice(5, 7))-1; if(m<1){ m = 12; a--; } return a+"-"+(m<10 ? "0" : "")+m; })();
  var modo = (props && props.modo) || "pessoa", veValores = !!(props && props.veValores);
  var sM = useState((props && props.mesInicial) || mesAnterior), sPl = useState((props && props.pessoa) || ""), sFil = useState("todas"), sDet = useState(""), sCopia = useState(false);
  if(!x.admin && !x.leitura && !x.confere) return e(Raiz,null, e(BlocoPainel,{titulo:"Fechamento", compacto:true}, e(Aviso,null, "Somente a diretoria e quem confere acessam.")));
  var pessoaSel = props && props.pessoa!==undefined ? props.pessoa : sPl[0], setPessoa = (props && props.setPessoa) || sPl[1];
  var pr = x.pr, ym = sM[0].split("-").map(Number), hojeRef = hoje;
  var f = fechamentoDoMes(pr, ym[0], ym[1], hojeRef), grupos = juntaPessoas(f.pessoas), nomes = grupos.map(function(p){ return p.nome; });
  var escolhida = modo==="geral" ? "todas" : nomes.indexOf(pessoaSel)>=0 ? pessoaSel : ((grupos.filter(function(p){ return p.devido>0.004; })[0] || grupos[0] || {nome:"todas"}).nome);
  // CONFERÊNCIA COM O FINANCEIRO: dia marcado como pago na Produção, mas o pedido do Financeiro ainda tem parcela pendente (caso do complemento da Amanda: R$ 273,15). Só aponta; não muda nada.
  var pedidosPf = (cf.pf && cf.pf.pedidos) || [], todosPag = pagamentosDaProducao(pr, hojeRef), noMes = function(q){ return (q.dias && q.dias.length && q.dias[0].slice(0, 7)===sM[0]) || (!q.dias.length && String(q.id).slice(-7)===sM[0]); };
  var pendFin = []; todosPag.filter(function(q){ return q.pago && q.tipo==="Produção externa" && noMes(q); }).forEach(function(q){ [q.envio, q.envio2].forEach(function(env){ var ped = env && pedidosPf.filter(function(z){ return z.numero===env.numero; })[0], pend = ped ? (ped.parcelas||[]).filter(function(z){ return z.status!=="Pago"; }) : []; if(pend.length) pendFin.push({pessoa:q.pessoa, valor:Math.round(pend.reduce(function(t, z){ return t+(Number(z.valor)||0); }, 0)*100)/100, venc:pend[0].venc, numero:env.numero}); }); });
  var abertos = todosPag.filter(function(q){ return !q.pago && q.valor>0.004 && noMes(q); });   // pagamentos em aberto do mês (os mesmos do Direcionar)
  var meses = [], my = Number(hoje.slice(0, 4)), mm = Number(hoje.slice(5, 7));
  for(var im=0; im<12; im++){ meses.push([my+"-"+(mm<10 ? "0" : "")+mm, cap(nomeMes(my, mm))]); mm--; if(mm<1){ mm = 12; my--; } }
  var r2 = function(n){ return Math.round(n*100)/100; };
  // situação de cada pagamento (02/12/2026): o envio ao Financeiro é AUTOMÁTICO quando o ciclo fecha; não existe mais liberação do RH nem conferência de lote nesta tela
  var sitDe = function(q){
    if(q.pago) return ["Pago", verde];
    if(q.envio || q.envio2) return ["No Financeiro", laranja];
    if(q.tipo==="Produção externa" ? q.cicloFechado : !q.aberto) return ["A encaminhar", laranja];
    return ["Ciclo aberto", ""];
  };
  var infoDe = function(p){
    var mine = abertos.filter(function(q){ return q.pessoa===p.nome; }), aberto = r2(mine.reduce(function(t, q){ return t+q.valor; }, 0)), venc = mine.map(function(q){ return q.data; }).sort()[0] || "";
    var cred = r2(mine.reduce(function(t, q){ return t+(q.credito||0); }, 0)), dif = r2(p.saldo-cred-aberto), pfV = r2(pendFin.filter(function(z){ return z.pessoa===p.nome; }).reduce(function(t, z){ return t+z.valor; }, 0));
    var bate = pfV>0.004 ? "Diverge "+formatarReais(pfV) : Math.abs(dif)>=0.005 ? "Diverge "+formatarReais(dif) : Math.abs(cred)>=0.005 ? "Confere ("+(cred>0 ? "desconto " : "acréscimo ")+formatarReais(Math.abs(cred))+")" : "Confere";
    return {venc:venc, bate:bate, aberto:aberto};
  };
  var corBate = function(b){ return b.indexOf("Confere")===0 ? verde : vermelho; };
  // ---------- barra única (mesmo desenho do Consolidado dos representantes: rótulo em cima, menu de 18 px embaixo) ----------
  var infosG = grupos.map(function(p){ return {p:p, i:infoDe(p)}; });
  var copiar = function(){
    var linhas = ["*Fechamento da produção · "+f.rotulo+"*"];
    if(modo==="geral") infosG.filter(function(o){ return o.p.devido>0.004 || o.p.pago>0.004; }).forEach(function(o){ linhas.push("• "+o.p.nome+": devido "+formatarReais(o.p.devido)+" · pago "+formatarReais(o.p.pago)+" · saldo "+formatarReais(o.p.saldo)+(o.i.venc ? " · vence "+brDia(o.i.venc) : "")); });
    else { var o = infosG.filter(function(z){ return z.p.nome===escolhida; })[0]; if(o){ linhas.push(o.p.nome, "Peças: "+formatarInteiro(o.p.aprovada), "Valor devido: "+formatarReais(o.p.devido), "Já recebido: "+formatarReais(o.p.pago), "Saldo a receber: "+formatarReais(o.p.saldo), "Próximo pagamento: "+(o.i.venc ? formatarDia(o.i.venc) : "—")); } }
    var t = linhas.join("\n"); try{ navigator.clipboard.writeText(t).then(function(){ sCopia[1](true); setTimeout(function(){ sCopia[1](false); }, 2500); }); }catch(er){ window.prompt("Copie o relatório:", t); }
  };
  var sel = function(rotulo, valor, ops, aoMudar){ return e(SelConsolidado,{valor:valor, aoMudar:aoMudar, rotulo:rotulo, ops:ops}); };
  var barra = e(BlocoPainel,{key:"barra", titulo:"Fechamento de produção", compacto:true},
    e(BarraTabela,null,
      celulaBarra("Mês", sel("Mês", sM[0], meses, function(v){ sM[1](v); sDet[1](""); })),
      props && props.extraFaixa,   // célula "Visão" (Geral ou Por pessoa)
      modo==="pessoa" && nomes.length>0 && celulaBarra("Pessoa", sel("Pessoa", escolhida, nomes.map(function(n){ return [n, n]; }), function(v){ setPessoa(v); sDet[1](""); })),
      modo==="geral" && celulaBarra("Mostrar", sel("Mostrar", sFil[0], [["todas", "Todas"], ["recebem", "Só quem recebe"], ["pendentes", "Só pendentes"]], function(v){ sFil[1](v); })),
      celulaBarra("Relatório", e("button",{type:"button", onClick:copiar, title:"Copia o relatório para colar no WhatsApp", style:{height:"18px"}, className:"flex items-center whitespace-nowrap rounded border border-white/25 bg-white/10 px-1.5 text-[10px] font-normal text-white outline-none hover:bg-white/25 focus-visible:ring-1 focus-visible:ring-white/70"}, sCopia[0] ? "Copiado ✓" : "Copiar relatório"))));
  var corpo = function(blocos){ return emCasca(props && props.semRaiz, "", e("div",{key:"tudo", style:{"--lh":"22px"}, className:"flex flex-col gap-[5px] [&_*]:!normal-case [&_section]:!border [&_section]:!border-white/30 [&_section]:!rounded-none"+TAB_PAL}, barra, blocos)); };
  if(!grupos.length) return corpo(e(BlocoPainel,{key:"vazio", titulo:"Produção de "+f.rotulo, compacto:true}, e(Aviso,null, "Nenhuma produção neste mês.")));

  // textos de regra com os valores vindos do código (nunca número fixo na tela)
  var v45 = precoPecaCasa("", "2026-11-30"), vNovo = precoPecaCasa("zz", "2026-12-01"), vExc = precoPecaCasa("davila", "2026-12-01");

  // ---------- GERAL: quatro blocos de 25%, depois o Consolidado por pessoa ----------
  if(modo==="geral"){
    var recebem = infosG.filter(function(o){ return o.p.devido>0.004 || o.p.pago>0.004 || o.p.saldo>0.004; }), pendentes = infosG.filter(function(o){ return o.p.saldo>0.004; });
    var vis = sFil[0]==="recebem" ? recebem : sFil[0]==="pendentes" ? pendentes : infosG;
    var porData = {}, nova = function(d){ return porData[d] || (porData[d] = {id:d, data:brDia(d), qtd:0, valor:0, pf:0}); };
    pendFin.forEach(function(z){ var a = nova(z.venc); a.pf = r2(a.pf+z.valor); });
    abertos.forEach(function(q){ var a = nova(q.data); a.qtd++; a.valor = r2(a.valor+q.valor); });
    var linhasV = Object.keys(porData).sort().map(function(k){ var a = porData[k]; a.prev = r2(a.valor+a.pf); return a; });
    var somaFr = function(t){ return grupos.reduce(function(s2, p){ return s2+p.frentes.filter(function(fr){ return fr.tipo===t; }).reduce(function(a, fr){ return a+fr.aprovada; }, 0); }, 0); };   // peças por frente: só soma o que a tela já lê
    var cols = [{k:"pessoa", t:"Pessoa", w:"17%"}, {k:"frentes", t:"Frente", w:"19%"}, {k:"aprovada", t:"Produção", fmt:formatarInteiro}, {k:"devido", t:"Valor devido", fmt:formatarReais}, {k:"pago", t:"Já pago", fmt:formatarReais, cor:function(r){ return r.pago>0 ? verde : ""; }}, {k:"saldo", t:"Saldo", fmt:formatarReais, cor:function(r){ return r.saldo>0 ? laranja : verde; }},
      {k:"venc", t:"Vencimento"}, {k:"bate", t:"Situação financeira", cor:function(r){ return corBate(r.bate); }}];
    var linhasT = vis.map(function(o){ var p = o.p; return {id:p.nome, pessoa:p.nome, frentes:p.frentes.map(function(fr){ return fr.rotulo; }).filter(function(v, k, a){ return a.indexOf(v)===k; }).join(" · "), aprovada:p.aprovada, devido:p.devido, pago:p.pago, saldo:p.saldo, venc:brDia(o.i.venc), bate:o.i.bate}; });
    var regrasG = [["Domiciliar até 30/11/2026", formatarReais(v45)+" por peça"], ["Domiciliar desde 01/12/2026", formatarReais(vNovo)+" por peça"], ["Exceção individual", formatarReais(vExc)+": Dávila, Leci e Lígia"], ["Período do ciclo", "Entrega do dia 21 ao dia 20"], ["Primeiro ciclo", "01/12 a 20/12"], ["Regra de fechamento", "Fecha no dia 20; conferência de 21 a 25"], ["Encaminhamento", "Automático ao Financeiro, ao fechar"], ["Prazo de pagamento", "Até o dia 30"], ["Entregue até 30/11", "Pago em 08/12/2026"], ["Serenity", faixasDe("").map(function(z){ return z.min; }).join(" · ")+" peças por dia"]];
    return corpo([
      e(Faixa4,{key:"ind"},
        e(Indicadores,{key:"rp", titulo:"Resultado da produção", cab:["Indicador", "Resultado"], itens:[["Produção interna", formatarInteiro(somaFr("sorelly"))], ["Produção Serenity", formatarInteiro(somaFr("serenity"))], ["Produção domiciliar", formatarInteiro(somaFr("externa"))], ["Colaboradoras", formatarInteiro(grupos.length)], ["Total produzido", formatarInteiro(soma(grupos, "aprovada"))]]}),
        e(Indicadores,{key:"rf", titulo:"Resultado financeiro", cab:["Indicador", "Valor"], itens:[["Valor devido", formatarReais(soma(grupos, "devido"))], ["Total pago", formatarReais(soma(grupos, "pago")), soma(grupos, "pago")>0 ? verde : ""], ["Saldo a pagar", formatarReais(soma(grupos, "saldo")), soma(grupos, "saldo")>0 ? laranja : verde], ["Total previsto para pagamento", formatarReais(soma(linhasV, "prev")), laranja]]}),
        e(BlocoPainel,{key:"venc", titulo:"Vencimentos e pagamentos", compacto:true},
          e(TabelaPlanilha,{key:"vv"+sM[0], fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id", vazio:"Nada em aberto neste mês.",
            cols:[{k:"data", t:"Vencimento"}, {k:"qtd", t:"Pagamentos", fmt:formatarInteiro}, {k:"valor", t:"Valor", fmt:formatarReais}, {k:"pf", t:"Divergência", fmt:formatarReais, cor:function(r){ return r.pf>0 ? vermelho : ""; }}],
            linhas:linhasV, totalRodape:function(ls){ return ["Total", formatarInteiro(soma(ls, "qtd")), formatarReais(soma(ls, "valor")), formatarReais(soma(ls, "pf"))]; }})),
        e(Indicadores,{key:"rg", titulo:"Regras gerais de remuneração e ciclos", cab:["Regra", "Aplicação"], itens:regrasG.map(function(g){ return [g[0], g[1]]; })})),
      e(BlocoPainel,{key:"todas", titulo:"Consolidado por pessoa · clique no nome para abrir", dir:vis.length+(vis.length===1 ? " pessoa" : " pessoas"), compacto:true},
        e(TabelaPlanilha,{key:"tt"+sM[0]+sFil[0], fina:true, cols:cols, linhas:linhasT, chave:"id", grade:true, semContagem:true, semLimpar:true, vazio:"Nenhuma pessoa neste filtro.", aoClicar:function(r){ if(props && props.irPessoa) props.irPessoa(r.id); },
          totalRodape:function(ls){ return cols.map(function(c, i){ return i===0 ? "Total · "+ls.length : c.k==="aprovada" ? formatarInteiro(soma(ls, c.k)) : c.k==="devido" || c.k==="pago" || c.k==="saldo" ? formatarReais(soma(ls, c.k)) : ""; }); }}))]);
  }

  // ---------- POR PESSOA: quatro blocos de 25%, depois a produção detalhada em 100% ----------
  var pessoa = grupos.filter(function(p){ return p.nome===escolhida; })[0];
  var porDiaP = {}; pessoa.frentes.forEach(function(fr){ fr.linhas.forEach(function(l){ if(l.aprovada>0) porDiaP[l.dia] = (porDiaP[l.dia] || 0)+l.aprovada; }); });
  var diasP = Object.keys(porDiaP).sort(), nDias = diasP.length, maior = diasP.reduce(function(t, d){ return Math.max(t, porDiaP[d]); }, 0);
  var pecasF = function(t){ return pessoa.frentes.filter(function(fr){ return fr.tipo===t; }).reduce(function(a, fr){ return a+fr.aprovada; }, 0); }, devidoF = function(t){ return r2(pessoa.frentes.filter(function(fr){ return fr.tipo===t; }).reduce(function(a, fr){ return a+fr.devido; }, 0)); };
  // BLOCO 1 — resultado da produção
  var blProd = e(Indicadores,{key:"produt", titulo:"Resultado da produção", itens:[["Produção interna", formatarInteiro(pecasF("sorelly"))], ["Produção Serenity", formatarInteiro(pecasF("serenity"))], ["Produção domiciliar", formatarInteiro(pecasF("externa"))], ["Total produzido", formatarInteiro(pessoa.aprovada)], ["Dias com produção", formatarInteiro(nDias)], ["Média diária", nDias ? formatarInteiro(Math.round(pessoa.aprovada/nDias)) : "—"], ["Maior produção diária", formatarInteiro(maior)]]});
  // BLOCO 2 — resultado financeiro
  var blFin = e(Indicadores,{key:"fin", titulo:"Resultado financeiro", cab:["Indicador", "Valor"], itens:[["Bônus de produção pela empresa", formatarReais(devidoF("serenity"))], ["Bônus de produção domiciliar", formatarReais(devidoF("externa"))], ["Total devido", formatarReais(pessoa.devido)], ["Total recebido", formatarReais(pessoa.pago), pessoa.pago>0 ? verde : ""], ["Saldo a receber", formatarReais(pessoa.saldo), pessoa.saldo>0 ? laranja : verde]]});
  // BLOCO 3 — pagamentos: UMA tabela (vencimento, valor e situação); a linha abre os detalhes do pagamento
  var abre = function(q){ return veValores && q.tipo ? function(){ sDet[1](sDet[0]===q.id ? "" : q.id); } : null; };
  var pagsPessoa = todosPag.filter(function(q){ return q.pessoa===pessoa.nome; });
  var relev = pagsPessoa.filter(function(q){ return noMes(q) || (!q.pago && q.valor>0.004); }).sort(function(a, b){ return a.data<b.data ? -1 : a.data>b.data ? 1 : 0; });
  var vlr = function(q){ return q.pago ? q.total : q.valor; };
  var linhasPag = relev.map(function(q){ var s = sitDe(q); return [formatarDia(q.data), formatarReais(vlr(q)), s[1], abre(q), s[0]]; });
  var divPes = pendFin.filter(function(z){ return z.pessoa===pessoa.nome; });
  divPes.forEach(function(z){ linhasPag.push([formatarDia(z.venc), formatarReais(z.valor), vermelho, null, "Divergência"]); });
  var feitos = r2(relev.filter(function(q){ return q.pago; }).reduce(function(t, q){ return t+vlr(q); }, 0)), falta = r2(relev.filter(function(q){ return !q.pago; }).reduce(function(t, q){ return t+q.valor; }, 0)+divPes.reduce(function(t, z){ return t+z.valor; }, 0));
  var blPag = e(Indicadores,{key:"pag", titulo:"Pagamentos", cab:["Vencimento", "Valor", "Situação"], itens:(linhasPag.length ? linhasPag : [["Nenhum pagamento neste mês", "", "", null, ""]]).concat([["Realizados", formatarReais(feitos), feitos>0 ? verde : "", null, ""], ["Pendentes", formatarReais(falta), falta>0 ? laranja : verde, null, ""]])});
  // BLOCO 4 — regras de remuneração: só as que valem para esta pessoa (vigência e exceções individuais)
  var temAntigo = pessoa.frentes.some(function(fr){ return fr.tipo==="externa" && fr.linhas.some(function(l){ return l.dia<"2026-12-01"; }); });
  var vistas = {}, itensRegras = [];
  pessoa.frentes.filter(function(fr){ var k = fr.tipo+"|"+(fr.tipo==="externa" ? precoPecaCasa(fr.origem, "2026-12-01") : ""); if(vistas[k]) return false; vistas[k] = 1; return true; }).forEach(function(fr){
    if(fr.tipo==="externa"){
      var vA = precoPecaCasa(fr.origem, "2026-11-30"), vN = precoPecaCasa(fr.origem, "2026-12-01");
      itensRegras.push(["Modalidade", "Domiciliar"]);
      if(temAntigo) itensRegras.push(["Valor por peça até 30/11/2026", formatarReais(vA)]);
      itensRegras.push(["Valor por peça desde 01/12/2026", formatarReais(vN)]);
      if(vN===vA) itensRegras.push(["Exceção individual", "Mantém "+formatarReais(vA)+" por peça"]);
      itensRegras.push(["Período do ciclo", "Entrega do dia 21 ao dia 20"], ["Primeiro ciclo", "01/12 a 20/12"], ["Regra de fechamento", "Fecha no dia 20; conferência de 21 a 25"], ["Encaminhamento", "Automático ao Financeiro, ao fechar"], ["Prazo de pagamento", "Até o dia 30"]);
      if(temAntigo) itensRegras.push(["Entregue até 30/11", "Pago em 08/12/2026"]);
    } else if(fr.tipo==="serenity"){
      itensRegras.push(["Modalidade", "Interna Serenity"]);
      faixasDe(pessoa.nome).forEach(function(z){ itensRegras.push(["Faixa de "+z.min+" peças", formatarReais(z.valor)+" por dia"]); });
      if(ehSupervisora(pessoa.nome)) itensRegras.push(["Exceção individual", "Supervisora: faixas com menos peças"]);
      itensRegras.push(["Período do ciclo", "Mês fechado"], ["Prazo de pagamento", fr.pagaEm]);
    } else itensRegras.push(["Modalidade", "Interna Sorelly"], ["Produção paga", "Não, só anota as peças"], ["Salário e verbas", "Folha do RH"]);
  });
  var blRegras = e(Indicadores,{key:"regras", titulo:"Regras de remuneração", cab:["Regra", "Aplicação"], itens:itensRegras.map(function(g){ return [g[0], g[1]]; })});
  // produção detalhada (100% da largura; clicar na linha abre o responsável e o cálculo)
  var lin = []; pessoa.frentes.forEach(function(fr){ fr.linhas.forEach(function(l, i){ lin.push({fr:fr, l:l, i:i}); }); });
  lin.sort(function(a, b){ return a.l.dia<b.l.dia ? -1 : a.l.dia>b.l.dia ? 1 : a.l.codigo<b.l.codigo ? -1 : 1; });
  var linhasD = lin.map(function(o, k){
    var l = o.l, nt = notaDe(pr, l.lote), it = nt && (nt.itens||[]).filter(function(z){ return z.codigo===l.codigo; })[0];
    var prod = it ? Number(it.produzidas)||0 : l.aprovada, sem = it ? Number(it.semProduzir)||0 : Math.max(0, l.entregue-l.aprovada), def = it ? Number(it.defeito)||0 : 0;
    return {id:"d"+k, dia:formatarDia(l.dia), frente:o.fr.rotulo+(pessoa.origens.length>1 ? " · "+o.fr.origem : ""), codigo:l.codigo, entregue:l.entregue, prod:prod, sem:sem, def:def, unit:l.unitario!=null ? formatarReais(l.unitario) : "—", valor:l.valor, _o:o};
  });
  var colsD = [{k:"dia", t:"Data"}, {k:"frente", t:"Frente de produção"}, {k:"codigo", t:"Código"}, {k:"entregue", t:"Entregues", fmt:formatarInteiro}, {k:"prod", t:"Produzidas", fmt:formatarInteiro}, {k:"sem", t:"Sem produzir", fmt:formatarInteiro}, {k:"def", t:"Defeitos", fmt:formatarInteiro}, {k:"unit", t:"Valor unitário"}, {k:"valor", t:"Valor total", fmt:formatarReais}];
  var blDet = e(BlocoPainel,{key:"prod", titulo:"Produção detalhada", dir:"clique na linha para ver o cálculo", compacto:true},
    e(TabelaPlanilha,{key:"pd"+pessoa.nome+sM[0], fina:true, cols:colsD, linhas:linhasD, chave:"id", grade:true, semContagem:true, semLimpar:true, semFiltro:true, vazio:"Nenhuma produção neste mês.",
      detalhe:function(r){ var o = r._o, l = o.l; return e("div",{className:"px-3 py-1 text-left text-[10px] text-white"}, o.fr.rotulo+(pessoa.origens.length>1 ? " · "+o.fr.origem : "")+" · "+l.motivo); },
      totalRodape:function(ls){ return colsD.map(function(c, i){ return i===0 ? "Total · "+ls.length : ["entregue", "prod", "sem", "def"].indexOf(c.k)>=0 ? formatarInteiro(soma(ls, c.k)) : c.k==="valor" ? formatarReais(soma(ls, "valor")) : ""; }); }}));
  // detalhes do pagamento escolhido na tabela de pagamentos (pedido, conta e baixa do Financeiro)
  var aberto = pagsPessoa.filter(function(q){ return q.id===sDet[0]; })[0];
  var blAberto = aberto && (e(AbaProdPagamentos, aberto.tipo==="Produção externa" ? {key:"det"+aberto.id, func:aberto.func, modo:"ext", titulo:"Detalhes · "+aberto.func, semRaiz:true} : {key:"det"+aberto.id, func:aberto.func, interna:true, modo:"int", titulo:"Detalhes · "+aberto.func, semRaiz:true}));
  return corpo([e(Faixa4,{key:"f4"}, blProd, blFin, blPag, blRegras), blDet, blAberto].filter(Boolean));
}

// FECHAMENTO (02/12/2026, Marcus): UMA tela, duas visões: Geral e Por pessoa. Quem só confere (producao_confere) abre só a visão Por pessoa, sem os valores de pagamento, como antes.
function AbaProdFechamento(props){
  var x = usePr(), sV = useState("geral"), sPe = useState("");
  var veValores = x.admin || temAutorizacao("producao_ver", x.s.usuario) || temAutorizacao("producao_externa", x.s.usuario);
  var visao = veValores ? sV[0] : "pessoa";
  var seletor = veValores ? celulaBarra("Visão", e(SelConsolidado,{valor:visao, rotulo:"Visão", ops:[["geral", "Geral"], ["pessoa", "Por pessoa"]], aoMudar:function(v){ sV[1](v); }})) : null;
  var p = Object.assign({}, props || {}, {extraFaixa:seletor, modo:visao, pessoa:sPe[0], setPessoa:sPe[1], veValores:!!veValores, irPessoa:function(n){ sPe[1](n); sV[1]("pessoa"); }});
  return e(AbaProdFechamentoPessoa, p);
}
export { AbaProdFechamento, AbaProdFechamentoPessoa };
