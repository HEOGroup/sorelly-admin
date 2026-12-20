// Sorelly Admin · montagem — pages/producao/ProdFechamento.js
// Produção › FECHAMENTO POR PESSOA (Marcus, 28/11/2026): abrir um mês, escolher uma pessoa e ver QUAL trabalho ela fez, QUEM conferiu, QUANTO ela tem a receber, COMO o sistema chegou ao valor e o QUE já foi pago.
// As contas ficam em domain/producao-fechamento.js (só lê o estado s.pr, usa as regras de sempre). Duas origens: EXEMPLO (dados fictícios, vive só nesta tela, dá para conferir e reabrir lote à vontade) e DADOS REAIS (só leitura das contas; conferir e reabrir grava de verdade).
// Três frentes por pessoa: Externa (R$ por peça aprovada, lote = nota de devolução), Serenity (bônus por dia) e Sorelly (só anota peças). Mesmo visual da tela Pagamento por produção (BlocoPainel, TabelaPlanilha, MenuFaixa). Só a diretoria.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { BarraTabela } from "@/apps/montagem/components/planilha-cheia";
import { SelConsolidado, TAB_PAL, celulaBarra, Rodape } from "@/apps/montagem/components/visual-consolidado";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { formatarDia, formatarInteiro, formatarReais, hojeSP, nomeMes, pagamentosDaProducao, pessoaCasa, pessoaDaProducao } from "@/apps/montagem/domain/producao";
import { consolidarProducaoPf, linhasProducaoPf } from "@/apps/montagem/domain/pf-mes";
import { fechamentoDoMes } from "@/apps/montagem/domain/producao-fechamento";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { AbaProdPagamentos } from "@/apps/montagem/pages/producao/ProdPagamentos"; // performance-ok: os pagamentos por ciclo (envio ao Financeiro) já existiam na tela Pagamento por produção; agora ficam no Fechamento por pessoa
import { usePf } from "@/apps/montagem/pages/pf/ui"; // performance-ok: só lê os pedidos do Financeiro para conferir o que a Produção marcou como pago (mesmo uso de ProdPagamentos)
import { Aviso, Raiz, emCasca, usePr } from "@/apps/montagem/pages/producao/visualProd";
import { e, useRef, useState } from "@/shared/react";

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
// VISÃO hierárquica (Marcus, 03/12/2026): Geral, Externa, Serenity e Sorelly; cada modalidade abre a lista de quem produz nela (ordem alfabética) e clicar na pessoa abre o fechamento COMPLETO dela. Mesmo desenho do menu SelConsolidado (18 px, 10 px).
function SelVisao(p){
  var st = useState(false), ab = st[0], setAb = st[1], sx = useState(""), exp = sx[0], setExp = sx[1], ref = useRef(null);
  var r = ab && ref.current ? ref.current.getBoundingClientRect() : null, item = "block w-full whitespace-nowrap px-2 py-0.5 text-left text-[10px] font-normal text-white hover:bg-white/15";
  return e("div",{className:"relative inline-flex"},
    e("button",{ref:ref, type:"button", "aria-haspopup":"tree", "aria-expanded":ab, "aria-label":"Visão", title:"Visão", onClick:function(){ setAb(!ab); }, onKeyDown:function(ev){ if(ev.key==="Escape") setAb(false); }, style:{height:"18px"}, className:"flex items-center gap-1 whitespace-nowrap rounded border border-white/25 bg-white/10 px-1.5 text-[10px] font-normal text-white outline-none focus-visible:ring-1 focus-visible:ring-white/70"}, e("span",null, p.atual), e("span",{"aria-hidden":"true", className:"text-[10px]"}, "▾")),
    ab && e("div",{className:"fixed inset-0 z-40", onClick:function(){ setAb(false); }}),
    ab && e("div",{role:"tree", style:r ? {position:"fixed", left:r.left, top:r.bottom, minWidth:r.width, maxHeight:Math.max(160, window.innerHeight-r.bottom-12)} : undefined, className:"z-50 overflow-y-auto border border-white/30 bg-[var(--bloco-colunas)] shadow-lg"},
      p.geral && e("button",{type:"button", role:"treeitem", onClick:function(){ p.aoGeral(); setAb(false); }, className:item+(p.valorGeral ? " bg-[#2d5190]" : "")}, "Geral"),
      p.grupos.map(function(g){ var aberto = exp===g.id; return e("div",{key:g.id},
        e("button",{type:"button", role:"treeitem", "aria-expanded":aberto, onClick:function(){ setExp(aberto ? "" : g.id); }, className:item+" flex items-center justify-between gap-3"}, e("span",null, g.rotulo), e("span",{"aria-hidden":"true"}, aberto ? "▾" : "▸")),
        aberto && g.nomes.map(function(n){ return e("button",{key:n, type:"button", role:"treeitem", onClick:function(){ p.aoPessoa(n); setAb(false); }, className:item+" pl-5"+(!p.valorGeral && p.pessoa===n ? " bg-[#2d5190]" : "")}, n); })); })));
}
// rodapé de totalização colado na extremidade inferior do bloco (o bloco é coluna flexível; mt-auto empurra para baixo)
function rodapeBaixo(t){ return e("div",{className:"mt-auto flex flex-col"}, e(Rodape,null, e("span",{className:"w-full text-center font-semibold"}, t))); }
function Indicadores(p){
  // os oito blocos de cima são tabelas padronizadas (TabelaPlanilha, mesma fonte e linha das outras telas); it = [texto, valor, cor, clique, 3ª coluna]; p.cab = nomes das colunas
  var cab = p.cab || ["Indicador", "Resultado"], ks = ["a", "b", "c"], cor = function(r){ return r.cor || ""; };
  var cols = cab.map(function(t, i){ return {k:ks[i], t:t, cor:i>0 ? cor : undefined}; });
  var linhas = p.itens.map(function(it, i){ return {id:"i"+i, a:it[0], b:it[1], c:it[4], cor:it[2], clk:it[3]}; });
  return e(BlocoPainel,{titulo:p.titulo, compacto:true},
    e(TabelaPlanilha,{fina:true, cols:cols, linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true, semFiltro:true, semMao:true, aoClicar:linhas.some(function(l){ return l.clk; }) ? function(l){ if(l.clk) l.clk(); } : undefined}),
    p.rodape,
    p.total && rodapeBaixo(p.total[0]+" · "+p.total[1]));
}
// quatro blocos de 25% lado a lado (Marcus, 02/12/2026), 5 px entre eles; no tablet dois por linha, no celular um; blocos da mesma faixa têm a mesma altura
function Faixa3(p){ return e("div",{className:"grid grid-cols-1 items-stretch gap-0 md:grid-cols-3"}, p.children); }

function AbaProdFechamentoPessoa(props){
  // FECHAMENTO SIMPLIFICADO (02/12/2026, Marcus: "simplificação definitiva"): topo igual ao Consolidado dos representantes (Mês, Visão, Pessoa/Mostrar, Relatório); QUATRO blocos de 25% (Geral: produção, financeiro, vencimentos e pagamentos, regras e ciclos; Por pessoa: produção, financeiro, pagamentos numa tabela só, regras), depois a produção detalhada em 100%. Sem conferência de lote e sem liberação do RH: o valor segue sozinho ao Financeiro quando o ciclo fecha (domain/producao.js, cicloFechado). Registros antigos continuam no banco.
  // Só apresentação: contas em domain/producao-fechamento.js e domain/producao.js. Abre no mês que FECHOU (em dezembro/2026: novembro), com dados reais.
  var x = usePr(), cf = usePf(), hoje = hojeSP(), mesAnterior = (function(){ var a = Number(hoje.slice(0, 4)), m = Number(hoje.slice(5, 7))-1; if(m<1){ m = 12; a--; } return a+"-"+(m<10 ? "0" : "")+m; })();
  var modo = (props && props.modo) || "pessoa", veValores = !!(props && props.veValores);
  var sM = useState((props && props.mesInicial) || mesAnterior), sPl = useState((props && props.pessoa) || ""), sDet = useState(""), sLd = useState(null), sCopia = useState(false);
  if(!x.admin && !x.leitura && !x.confere) return e(Raiz,null, e(BlocoPainel,{titulo:"Fechamento", compacto:true}, e(Aviso,null, "Somente a diretoria e quem confere acessam.")));
  var pessoaSel = props && props.pessoa!==undefined ? props.pessoa : sPl[0], setPessoa = (props && props.setPessoa) || sPl[1];
  var pr = x.pr, ym = sM[0].split("-").map(Number), hojeRef = hoje;
  var f = fechamentoDoMes(pr, ym[0], ym[1], hojeRef), grupos = juntaPessoas(f.pessoas);
  // PRODUÇÃO CASA (Marcus, 20/12/2026): o PAGO e o SALDO da frente externa vêm da obrigação do ciclo no Financeiro (uma por produtora e ciclo), não da marca antiga de "dia pago" da Produção. Sem vínculo com o Financeiro, fica como estava.
  var cicloCasa = consolidarProducaoPf(linhasProducaoPf(cf.pf || {fornecedores:[], pedidos:[], lancamentos:[]}, null)).filter(function(g){ return g.ciclo===sM[0]; }), casaDe = function(nome){ var pc = pessoaCasa(pr, nome); return pc && pc.fornId!=null ? cicloCasa.filter(function(g){ return g.fornId===pc.fornId; })[0] || null : null; };
  grupos = grupos.map(function(p){ var g = casaDe(p.nome), ex = p.frentes.filter(function(fr){ return fr.tipo==="externa"; }); if(!g || !ex.length) return p;
    var antes = Math.round(ex.reduce(function(t, fr){ return t+(fr.pago||0); }, 0)*100)/100, pg = Math.round((p.pago-antes+g.pago)*100)/100;
    return Object.assign({}, p, {pago:pg, saldo:Math.max(0, Math.round((p.devido-pg)*100)/100), venceCasa:g.ate}); });
  var nomes = grupos.map(function(p){ return p.nome; });
  var escolhida = modo==="geral" ? "todas" : nomes.indexOf(pessoaSel)>=0 ? pessoaSel : ((grupos.filter(function(p){ return p.devido>0.004; })[0] || grupos[0] || {nome:"todas"}).nome);
  // CONFERÊNCIA COM O FINANCEIRO: dia marcado como pago na Produção, mas o pedido do Financeiro ainda tem parcela pendente (caso do complemento da Amanda: R$ 273,15). Só aponta; não muda nada.
  var pedidosPf = (cf.pf && cf.pf.pedidos) || [], todosPag = pagamentosDaProducao(pr, hojeRef), noMes = function(q){ return (q.dias && q.dias.length && q.dias[0].slice(0, 7)===sM[0]) || (!q.dias.length && String(q.id).slice(-7)===sM[0]); };
  var pendFin = []; /* 20/12/2026: a marca antiga de "dia pago" da Produção externa não decide mais nada; o pago vem do Financeiro (obrigação do ciclo) */ todosPag.filter(function(q){ return false && q.pago && q.tipo==="Produção externa" && noMes(q); }).forEach(function(q){ [q.envio, q.envio2].forEach(function(env){ var ped = env && pedidosPf.filter(function(z){ return z.numero===env.numero; })[0], pend = ped ? (ped.parcelas||[]).filter(function(z){ return z.status!=="Pago"; }) : []; if(pend.length) pendFin.push({pessoa:q.pessoa, valor:Math.round(pend.reduce(function(t, z){ return t+(Number(z.valor)||0); }, 0)*100)/100, venc:pend[0].venc, numero:env.numero}); }); });
  var abertos = todosPag.filter(function(q){ return q.tipo!=="Produção externa" && !q.pago && q.valor>0.004 && noMes(q); });   // pagamentos em aberto do mês (os mesmos do Direcionar)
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
  var gruposVisao = [["externa", "Externa"], ["serenity", "Serenity"], ["sorelly", "Sorelly"]].map(function(t){ return {id:t[0], rotulo:t[1], nomes:nomes.filter(function(n){ return grupos.filter(function(g){ return g.nome===n; })[0].frentes.some(function(fr){ return fr.tipo===t[0]; }); }).sort(function(a, b){ return a.localeCompare(b, "pt-BR"); })}; }).filter(function(g){ return g.nomes.length>0; });
  var barra = e(BlocoPainel,{key:"barra", titulo:"Fechamento de produção", compacto:true},
    e(BarraTabela,null,
      celulaBarra("Mês", sel("Mês", sM[0], meses, function(v){ sM[1](v); sDet[1](""); })),
      props && props.seletorVisao && celulaBarra("Visão", e(SelVisao,{atual:modo==="geral" ? "Geral" : escolhida, geral:!!props.veValores, valorGeral:modo==="geral", pessoa:escolhida, grupos:gruposVisao, aoGeral:props.setGeral, aoPessoa:function(n){ setPessoa(n); sDet[1](""); sLd[1](null); }})),   // Visão hierárquica: Geral · Externa · Serenity · Sorelly
      celulaBarra("Relatório", e("button",{type:"button", onClick:copiar, title:"Copia o relatório para colar no WhatsApp", style:{height:"18px"}, className:"flex items-center whitespace-nowrap rounded border border-white/25 bg-white/10 px-1.5 text-[10px] font-normal text-white outline-none hover:bg-white/25 focus-visible:ring-1 focus-visible:ring-white/70"}, sCopia[0] ? "Copiado ✓" : "Copiar relatório"))));
  var corpo = function(blocos){ return emCasca(props && props.semRaiz, "", e("div",{key:"tudo", style:{"--lh":"22px"}, className:"flex flex-col gap-0 border-l border-t border-white [&_*]:!normal-case [&_section]:!rounded-none [&_section]:!border-0 [&_section]:!border-b [&_section]:!border-r [&_section]:!border-solid [&_section]:!border-white"+TAB_PAL}, barra, blocos)); };
  if(!grupos.length) return corpo(e(BlocoPainel,{key:"vazio", titulo:"Produção de "+f.rotulo, compacto:true}, e(Aviso,null, "Nenhuma produção neste mês.")));

  // textos de regra com os valores vindos do código (nunca número fixo na tela)

  // ---------- ESTRUTURA ÚNICA (Marcus, 03/12/2026): faixa 1 = a empresa no mês (nunca muda com a pessoa); faixa 2 (só Por pessoa) = a pessoa escolhida; faixa 3 = produção diária em matriz. Tudo ligado por linhas brancas finas, sem espaço entre blocos ----------
  var pessoa = modo==="pessoa" ? (grupos.filter(function(p){ return p.nome===escolhida; })[0] || null) : null;
  var ld = sLd[0];
  var frS = function(L, t, k){ return r2(L.reduce(function(a, p){ return a+p.frentes.filter(function(fr){ return fr.tipo===t; }).reduce(function(b, fr){ return b+(fr[k] || 0); }, 0); }, 0)); };
  var vlr = function(q){ return q.pago ? q.total : q.valor; };
  var doGrupo = function(L, z){ return L.some(function(p){ return p.nome===(z.pessoa || z.nome); }); };
  // bloco Pagamentos (igual nas duas faixas): uma linha por vencimento; rodapé = total pendente
  var blocoPag = function(L, ch){
    var m = {}, nova = function(d){ return m[d] || (m[d] = {id:d, data:formatarDia(d), qtd:0, valor:0, pend:0, pagos:0, pf:0, q0:null}); };
    todosPag.filter(function(q){ return q.tipo!=="Produção externa" && doGrupo(L, q) && (noMes(q) || (!q.pago && q.valor>0.004)); }).forEach(function(q){ var a = nova(q.data); if(!a.q0) a.q0 = q; a.qtd++; a.valor = r2(a.valor+vlr(q)); if(q.pago) a.pagos++; else a.pend = r2(a.pend+q.valor); });
    cicloCasa.filter(function(g){ return L.some(function(p){ var c = casaDe(p.nome); return c && c.id===g.id; }); }).forEach(function(g){ var a = nova(g.ate); a.qtd++; a.valor = r2(a.valor+g.aPagar); a.pend = r2(a.pend+g.saldo); if(g.saldo<=0.005) a.pagos++; else if(g.pago>0.005) a.parcial = true; a.casa = true; });
    pendFin.filter(function(z){ return doGrupo(L, z); }).forEach(function(z){ var a = nova(z.venc); a.pf = r2(a.pf+z.valor); a.valor = r2(a.valor+z.valor); a.pend = r2(a.pend+z.valor); });
    var linhas = Object.keys(m).sort().map(function(k){ var a = m[k]; a.sit = a.pf>0 ? "Divergência" : (a.qtd>0 && a.pagos===a.qtd) ? "Pago" : (a.pagos>0 || a.parcial) ? "Parcial" : a.q0 ? sitDe(a.q0)[0] : a.casa ? "Em aberto" : "Pendente"; a.corSit = a.pf>0 ? vermelho : a.sit==="Pago" ? verde : laranja; return a; });
    var pend = r2(linhas.reduce(function(t, a){ return t+a.pend; }, 0));
    return e(BlocoPainel,{key:ch+"-pag", titulo:"Pagamentos", compacto:true},   /* 20/12/2026: a chave "pp" repetia a do bloco de indicadores (ch "p" + "p") e o React avisava de duas chaves iguais */
      e(TabelaPlanilha,{key:ch+sM[0]+escolhida, fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, semMao:!(ch==="pp" && veValores), chave:"id", vazio:"Nenhum pagamento neste mês.",
        cols:[{k:"data", t:"Vencimento"}, {k:"qtd", t:"Pagamentos", fmt:formatarInteiro}, {k:"valor", t:"Valor", fmt:formatarReais}, {k:"sit", t:"Situação", cor:function(r){ return r.corSit; }}],
        linhas:linhas, aoClicar:ch==="pp" && veValores ? function(r){ if(r.q0) sDet[1](sDet[0]===r.q0.id ? "" : r.q0.id); } : undefined}),
      rodapeBaixo("Total pendente · "+formatarReais(pend)));
  };
  var nDias = 0, pagsPessoa = [];
  if(pessoa){
    var diasP = {}; pessoa.frentes.forEach(function(fr){ fr.linhas.forEach(function(l){ if(l.aprovada>0) diasP[l.dia] = 1; }); }); nDias = Object.keys(diasP).length;
    pagsPessoa = todosPag.filter(function(q){ return q.pessoa===pessoa.nome; });
  }
  // os QUATRO blocos (mesma função para a empresa e para a pessoa: layout igual sempre)
  var tres = function(L, ch, indiv){
    return e(Faixa3,{key:"f"+ch},
      e(Indicadores,{key:ch+"p", titulo:"Resultado da produção", cab:["Indicador", "Resultado"], itens:[["Produção Sorelly", formatarInteiro(frS(L, "sorelly", "aprovada"))], ["Produção Serenity", formatarInteiro(frS(L, "serenity", "aprovada"))], ["Produção domiciliar", formatarInteiro(frS(L, "externa", "aprovada"))], indiv ? ["Dias com produção", formatarInteiro(nDias)] : ["Colaboradoras", formatarInteiro(L.length)]], total:["Total produzido", formatarInteiro(soma(L, "aprovada"))]}),
      e(Indicadores,{key:ch+"f", titulo:"Resultado financeiro", cab:["Indicador", "Valor"], itens:[["Bônus pela empresa", formatarReais(frS(L, "serenity", "devido"))], ["Bônus domiciliar", formatarReais(frS(L, "externa", "devido"))], ["Total devido", formatarReais(soma(L, "devido"))], ["Total pago", formatarReais(soma(L, "pago")), soma(L, "pago")>0 ? verde : ""]], total:["Saldo a pagar", formatarReais(soma(L, "saldo"))]}),
      blocoPag(L, indiv ? "pp" : "pg"));
  };
  // faixa 3: produção diária em matriz (uma coluna por dia do mês; clicar num número abre os lançamentos do dia)
  var nd = new Date(ym[0], ym[1], 0).getDate(), diasMes = []; for(var di = 1; di<=nd; di++) diasMes.push(sM[0]+"-"+(di<10 ? "0" : "")+di);
  var mapaDe = function(p, t){ var m = {}; p.frentes.forEach(function(fr){ if(t && fr.tipo!==t) return; fr.linhas.forEach(function(l){ if(l.aprovada>0) m[l.dia] = (m[l.dia] || 0)+l.aprovada; }); }); return m; };
  var linhaMat = function(id, nome, p, t){ var m = mapaDe(p, t), r = {id:id, nome:nome, total:0, _p:p, _t:t}; diasMes.forEach(function(dd){ r["d"+dd] = m[dd] || 0; r.total += m[dd] || 0; }); return r; };
  var rowsMat = modo==="geral" ? grupos.map(function(p){ return linhaMat(p.nome, p.nome, p, ""); }).sort(function(a, b){ return b.total-a.total; }) : (pessoa ? [["sorelly", "Sorelly"], ["serenity", "Serenity"], ["externa", "Domiciliar"]].map(function(t){ return linhaMat(t[0], t[1], pessoa, t[0]); }) : []);
  var colsM = [{k:"nome", t:modo==="geral" ? "Funcionária" : "Modalidade", w:"10rem", fixa:true, semFiltro:modo!=="geral"}, {k:"total", t:"Total", w:"5rem", fixa:"10rem", semFiltro:true, fmt:formatarInteiro}].concat(diasMes.map(function(dd){
    return {k:"d"+dd, t:dd.slice(8), w:(80/nd)+"%", semFiltro:true, render:function(v, r){ return v ? e("span",{role:"button", tabIndex:0, title:"Ver os lançamentos do dia", onClick:function(ev){ ev.stopPropagation(); sLd[1](ld && ld.pessoa===r._p.nome && ld.tipo===r._t && ld.dia===dd ? null : {pessoa:r._p.nome, tipo:r._t, dia:dd}); }, className:"block w-full cursor-pointer text-center tabular-nums hover:bg-white/10"}, String(v)) : e("span",{className:"block w-full text-center"}, "—"); }}; }));
  var blMat = e(BlocoPainel,{key:"mat", titulo:modo==="geral" ? "Produção diária · "+f.rotulo+" · clique no nome para abrir a pessoa" : "Produção diária · "+(pessoa ? pessoa.nome : ""), compacto:true},
    e(TabelaPlanilha,{key:"mat"+modo+escolhida+sM[0], fina:true, cols:colsM, linhas:rowsMat, chave:"id", grade:true, barraFina:true, semContagem:true, semLimpar:true, vazio:"Nenhuma produção neste mês.", aoClicar:modo==="geral" ? function(r){ if(props && props.irPessoa) props.irPessoa(r.id); } : undefined,
      totalRodape:function(ls){ return colsM.map(function(c, i){ if(i===0) return "Total geral"; var t = soma(ls, c.k); return c.k==="total" ? formatarInteiro(t) : (t ? String(t) : "—"); }); }}));
  // lançamentos do dia escolhido na matriz
  var blLd = null, ppLd = ld && grupos.filter(function(p){ return p.nome===ld.pessoa; })[0];
  if(ppLd){
    var lsLd = []; ppLd.frentes.forEach(function(fr){ if(ld.tipo && fr.tipo!==ld.tipo) return; fr.linhas.forEach(function(l, k){ if(l.dia===ld.dia) lsLd.push({id:fr.tipo+k, frente:fr.rotulo+(ppLd.origens.length>1 ? " · "+fr.origem : ""), codigo:l.codigo || "—", entregue:l.entregue || 0, prod:l.aprovada, motivo:l.motivo || "—"}); }); });
    blLd = e(BlocoPainel,{key:"ld", titulo:"Lançamentos · "+ppLd.nome+" · "+formatarDia(ld.dia), compacto:true},
      e(TabelaPlanilha,{key:"ld"+ld.pessoa+ld.tipo+ld.dia, fina:true, grade:true, semContagem:true, semLimpar:true, semFiltro:true, chave:"id", vazio:"Sem lançamentos.", cols:[{k:"frente", t:"Frente de produção"}, {k:"codigo", t:"Código"}, {k:"entregue", t:"Entregues", fmt:formatarInteiro}, {k:"prod", t:"Produzidas", fmt:formatarInteiro}, {k:"motivo", t:"Motivo"}], linhas:lsLd,
        totalRodape:function(rs){ return ["Total", "", formatarInteiro(soma(rs, "entregue")), formatarInteiro(soma(rs, "prod")), ""]; }}));
  }
  var faixa1 = tres(grupos, "g", false);
  if(modo==="geral" || !pessoa) return corpo([faixa1, blMat, blLd].filter(Boolean));
  // detalhes do pagamento escolhido na tabela de pagamentos (pedido, conta e baixa do Financeiro)
  var aberto = pagsPessoa.filter(function(q){ return q.id===sDet[0]; })[0];
  var blAberto = aberto && (e(AbaProdPagamentos, aberto.tipo==="Produção externa" ? {key:"det"+aberto.id, func:aberto.func, modo:"ext", titulo:"Detalhes · "+aberto.func, semRaiz:true} : {key:"det"+aberto.id, func:aberto.func, interna:true, modo:"int", titulo:"Detalhes · "+aberto.func, semRaiz:true}));
  return corpo([tres([pessoa], "p", true), blMat, blLd, blAberto].filter(Boolean));
}


// FECHAMENTO (02/12/2026, Marcus): UMA tela, duas visões: Geral e Por pessoa. Quem só confere (producao_confere) abre só a visão Por pessoa, sem os valores de pagamento, como antes.
function AbaProdFechamento(props){
  var x = usePr(), sPe = useState("");
  var veValores = x.admin || temAutorizacao("producao_ver", x.s.usuario) || temAutorizacao("producao_externa", x.s.usuario);
  var visao = veValores && !sPe[0] ? "geral" : "pessoa";
  var p = Object.assign({}, props || {}, {seletorVisao:true, modo:visao, pessoa:sPe[0], setPessoa:sPe[1], setGeral:function(){ sPe[1](""); }, veValores:!!veValores, irPessoa:function(n){ sPe[1](n); }});
  return e(AbaProdFechamentoPessoa, p);
}
export { AbaProdFechamento, AbaProdFechamentoPessoa, Indicadores };
