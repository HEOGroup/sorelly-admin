// Sorelly Admin · montagem — pages/CondicionaisEstoque.js
// Setor "Condicionais e estoque" (04/12/2026, Marcus): controle geral das condicionais abertas (atendimento interno e representantes) e o estoque
// de todos os almoxarifados, lidos da BASE PRÓPRIA (sincronizada com a DevMaster a cada 2 minutos em horário comercial; servidor: src/server/condicionais-estoque.js).
// Nenhuma chamada à DevMaster nas telas: consulta e cobrança param de depender da velocidade dela.
//   Condicionais: lista de todas as abertas; clicar na linha abre as peças da condicional.
//   Estoque: um produto por linha, uma coluna por almoxarifado, e o que está fora em condicional (interno e representantes).
// Padrão visual: receita da seção 7 de docs/design/PADRAO-VISUAL.md (Pagina cheia, BlocoPainel compacto, barra em tabela, TabelaPlanilha fina).
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { BotaoMini, COMPACTA } from "@/apps/montagem/pages/pf/Lancamentos"; // performance-ok: constante e botão de tela vizinha do mesmo setor; extrair é refatoração fora desta entrega
import { Pagina } from "@/apps/montagem/components/padrao";
import { inteiro } from "@/apps/montagem/components/padrao-fin";
import { AvisoMini, BarraTabela, BuscaMini, CampoMini, CelulaBarra, CLS_FINA_ESPACO, PAGINA_CHEIA, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { BKC, descBonita } from "@/apps/montagem/lib/format";
import { useLocation, useNavigate } from "react-router-dom";
import { caminhoDaAba } from "@/apps/montagem/router/slugs";
import { e, useEffect, useMemo, useRef, useState } from "@/shared/react";
import { DetalheOperacao } from "@/apps/montagem/pages/DetalheOperacao"; // performance-ok: detalhe da operação é aberto sob demanda dentro da lista; mesmo setor

var norm = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
var dia = function(s){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s||""); return m ? m[3]+"/"+m[2]+"/"+m[1] : ""; };
var quando = function(iso){ if(!iso) return "ainda não sincronizado"; var d = new Date(iso); return "atualizado "+d.toLocaleDateString("pt-BR", {day:"2-digit", month:"2-digit"})+" às "+d.toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"}); };
var isoDe = function(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0"); };
var hojeIso = function(){ return isoDe(new Date()); };
var maisDias = function(n){ var d = new Date(); d.setDate(d.getDate()+n); return isoDe(d); };
var fone = function(v){ var d = String(v||"").replace(/\D/g, ""); if(d.length>11 && d.slice(0, 2)==="55") d = d.slice(2); return d.length===11 ? "("+d.slice(0, 2)+") "+d.slice(2, 7)+"-"+d.slice(7) : d.length===10 ? "("+d.slice(0, 2)+") "+d.slice(2, 6)+"-"+d.slice(6) : String(v||""); };
var soma = function(l, k){ return l.reduce(function(t, x){ return t+(x[k]||0); }, 0); };
var qtd = function(v){ return (Math.round((v||0)*100)/100).toLocaleString("pt-BR"); };
var vermelhoSeNeg = function(k){ return function(l){ return l[k]<0 ? "text-destructive" : ""; }; };
var unicos = function(l, k){ var o = []; l.forEach(function(x){ if(x[k] && o.indexOf(x[k])<0) o.push(x[k]); }); return o.sort(function(a, b){ return a.localeCompare(b, "pt-BR"); }); };
var CLS_TABELA = CLS_FINA_ESPACO;
var NADA = [];   // lista vazia fixa (uma nova a cada desenho refaria os useMemo)
// linha de total do rodapé: UMA célula por coluna (o totalRodape da TabelaPlanilha não junta colunas); primeira = texto, as somadas = valor, o resto vazio
var rodapeCols = function(cols, rotulo, somas){ return cols.map(function(c, i){ return i===0 ? rotulo : somas[c.k]!==undefined ? somas[c.k] : ""; }); };
var semServidor = function(titulo){ return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"}, e(BlocoPainel,{titulo:titulo, compacto:true}, e(BarraTabela,null, e(CelulaBarra,{rotulo:"Aviso"}, e(AvisoMini,{erro:true}, "Esta tela lê o servidor. Entre no sistema com o servidor ligado."))))); };

// ── CONDICIONAIS ──
var COLS_COND = [{k:"id", t:"Condicional"}, {k:"emissao", t:"Emissão", fmt:dia}, {k:"previsao", t:"Previsão de devolução", fmt:function(v){ return v ? dia(v) : "Sem previsão"; },
    cor:function(l){ return !l.previsao ? "" : l.previsao<hojeIso() ? "text-destructive font-semibold" : l.previsao<=maisDias(7) ? "text-warning font-semibold" : ""; }},
  {k:"cliente", t:"Código"}, {k:"nome", t:"Revendedora"}, {k:"situacao", t:"Cadastro"}, {k:"cidade", t:"Cidade"}, {k:"celular", t:"Celular", fmt:fone},
  {k:"origem", t:"Origem"}, {k:"tipo", t:"Tipo"}, {k:"vendedor", t:"Vendedor"}, {k:"representante", t:"Representante da revendedora"},
  {k:"pecas", t:"Peças", fmt:inteiro}, {k:"valor", t:"Valor", fmt:BKC}, {k:"saldo", t:"Saldo", fmt:BKC}, {k:"obs", t:"Observação"}];
var COLS_PECAS = [{k:"codigo", t:"Código"}, {k:"barras", t:"Código de barras"}, {k:"descricao", t:"Peça"}, {k:"grupo", t:"Grupo"}, {k:"qtd", t:"Quantidade", fmt:qtd},
  {k:"valor", t:"Valor unitário", fmt:BKC}, {k:"total", t:"Total", fmt:BKC}, {k:"voltou", t:"Voltou", fmt:qtd}, {k:"vendido", t:"Vendido", fmt:qtd}];
var DEVOL = [["", "Todas"], ["vencida", "Vencidas"], ["7", "Vencem em até 7 dias"], ["30", "Vencem em até 30 dias"], ["sem", "Sem previsão"]];

function PecasDaCondicional(p){
  var st = useState(null), dados = st[0], setDados = st[1];
  useEffect(function(){
    var vivo = true;
    chamar("GET", "/condicionais-estoque?v=pecas&cond="+encodeURIComponent(p.cond)).then(function(r){ if(vivo) setDados(r); }).catch(function(x){ if(vivo) setDados({erro:x.message}); });
    return function(){ vivo = false; };
  }, [p.cond, setDados]);
  var rodape = useMemo(function(){ return function(ls){ return rodapeCols(COLS_PECAS, "total · "+inteiro(ls.length)+(ls.length===1 ? " linha" : " linhas"), {qtd:qtd(soma(ls, "qtd")), total:BKC(soma(ls, "total")), voltou:qtd(soma(ls, "voltou")), vendido:qtd(soma(ls, "vendido"))}); }; }, []);
  if(!dados) return e(AvisoMini,null, "Lendo as peças…");
  if(dados.erro) return e(AvisoMini,{erro:true}, dados.erro);
  return e("div",{className:CLS_TABELA}, e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, compacta:true, cols:COLS_PECAS, linhas:dados.itens, chave:"id", totalRodape:rodape, vazio:"Nenhuma peça nesta condicional."}));
}

function AbaCondicionaisCentral(){
  var sd = useState(null), dados = sd[0], setDados = sd[1];
  var se = useState(""), erro = se[0], setErro = se[1];
  var sb = useState(""), busca = sb[0], setBusca = sb[1];
  var so = useState(""), origem = so[0], setOrigem = so[1];
  var stp = useState(""), tipo = stp[0], setTipo = stp[1];
  var sv = useState(""), devol = sv[0], setDevol = sv[1];
  useAoAbrirEVoltar(function(){ if(!apiAtiva()) return; chamar("GET", "/condicionais-estoque?v=condicionais").then(function(r){ setDados(r); setErro(""); }).catch(function(x){ setErro(x.message); }); }, [], 60000);
  var todas = dados ? dados.itens : NADA;
  var origens = useMemo(function(){ return unicos(todas, "origem"); }, [todas]);
  var tipos = useMemo(function(){ return unicos(todas, "tipo"); }, [todas]);
  var linhas = useMemo(function(){
    var q = norm(busca).trim(), h = hojeIso(), d7 = maisDias(7), d30 = maisDias(30);
    return todas.filter(function(l){
      if(origem && l.origem!==origem) return false;
      if(tipo && l.tipo!==tipo) return false;
      if(devol==="sem" && l.previsao) return false;
      if(devol==="vencida" && !(l.previsao && l.previsao<h)) return false;
      if(devol==="7" && !(l.previsao && l.previsao>=h && l.previsao<=d7)) return false;
      if(devol==="30" && !(l.previsao && l.previsao>=h && l.previsao<=d30)) return false;
      return !q || norm(l.id+" "+l.cliente+" "+l.nome+" "+l.vendedor+" "+l.representante+" "+l.cidade+" "+l.celular).indexOf(q)>=0;
    });
  }, [todas, busca, origem, tipo, devol]);
  var rodape = useMemo(function(){ return function(ls){ return rodapeCols(COLS_COND, "total · "+inteiro(ls.length)+(ls.length===1 ? " condicional" : " condicionais"), {nome:inteiro(unicos(ls, "cliente").length)+" revendedoras", pecas:inteiro(soma(ls, "pecas")), valor:BKC(soma(ls, "valor")), saldo:BKC(soma(ls, "saldo"))}); }; }, []);
  var detalhe = useMemo(function(){ return function(l){ return e(PecasDaCondicional,{cond:l.id}); }; }, []);
  if(!apiAtiva()) return semServidor("Condicionais abertas");
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    e(BlocoPainel,{titulo:"Condicionais abertas", compacto:true},
      e(BarraTabela,null,
        e(CelulaBarra,{rotulo:"Buscar"}, e(BuscaMini,{valor:busca, aoMudar:setBusca, adiar:300, ph:"Revendedora, código, condicional...", rotulo:"Buscar nas condicionais"})),
        e(CelulaBarra,{rotulo:"Origem"}, e(CampoMini,{valor:origem, aoMudar:setOrigem, rotulo:"Origem", ops:[["", "Todas"]].concat(origens.map(function(o){ return [o, o]; }))})),
        e(CelulaBarra,{rotulo:"Tipo"}, e(CampoMini,{valor:tipo, aoMudar:setTipo, rotulo:"Tipo", ops:[["", "Todos"]].concat(tipos.map(function(o){ return [o, o]; }))})),
        e(CelulaBarra,{rotulo:"Devolução"}, e(CampoMini,{valor:devol, aoMudar:setDevol, rotulo:"Devolução", ops:DEVOL})),
        e(CelulaBarra,{rotulo:"Cópia da DevMaster"}, erro ? e(AvisoMini,{erro:true}, erro) : e(AvisoMini,null, dados ? quando(dados.em) : "Lendo…"))),
      e("div",{ref:refCheia(), className:CLS_TABELA},
        e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, detUnico:true, cols:COLS_COND, linhas:linhas, chave:"id", detalhe:detalhe,
          alturaMax:"calc(100vh - 6.6rem)", limite:500, totalRodape:rodape, vazio:dados ? "Nenhuma condicional neste filtro." : "Lendo as condicionais…"}))));
}

// ── ESTOQUE ──
var MOSTRAR = [["", "Todos os produtos"], ["estoque", "Com estoque"], ["negativo", "Estoque negativo"], ["condicional", "Em condicional"], ["semestoque", "Em condicional sem estoque"]];
var SPED = "99";   // almoxarifado Sped: coluna própria, fora do "total em estoque" até o Marcus confirmar se soma (04/12/2026: ele disse que não é só fiscal)
// O que está em condicional JÁ SAIU do estoque da empresa (Marcus, 04/12/2026: "o que tá com a revendedora tá no estoque dela; quando ela devolve, devolve as peças").
// Por isso "Total geral" = total em estoque + em condicional (interno e representantes).

function AbaEstoqueCentral(){
  var sd = useState(null), dados = sd[0], setDados = sd[1];
  var se = useState(""), erro = se[0], setErro = se[1];
  var sb = useState(""), busca = sb[0], setBusca = sb[1];
  var sg = useState(""), grupo = sg[0], setGrupo = sg[1];
  var sm = useState("estoque"), mostrar = sm[0], setMostrar = sm[1];
  useAoAbrirEVoltar(function(){ if(!apiAtiva()) return; chamar("GET", "/condicionais-estoque?v=estoque").then(function(r){ setDados(r); setErro(""); }).catch(function(x){ setErro(x.message); }); }, [], 60000);
  var almox = dados ? dados.almox : NADA;
  // linha compacta do servidor → objeto da tabela: [código, descrição, grupo, preço, custo, referência, saldos..., interno, representantes]
  var todas = useMemo(function(){
    if(!dados) return [];
    var na = dados.almox.length;
    return dados.linhas.map(function(r){
      var o = {id:r[0], descricao:descBonita(r[1]), grupo:r[2], preco:r[3], custo:r[4], ref:r[5], interno:r[6+na], rep:r[7+na], estoque:0};
      dados.almox.forEach(function(a, i){ o["a"+a.cod] = r[6+i]; if(a.cod!==SPED) o.estoque += r[6+i]; });
      o.cond = o.interno+o.rep; o.geral = o.estoque+o.cond; o.vEstoque = o.estoque*o.preco; o.cEstoque = o.estoque*o.custo; o.vCond = o.cond*o.preco; o.vGeral = o.geral*o.preco; o.cGeral = o.geral*o.custo;
      return o;
    });
  }, [dados]);
  var grupos = useMemo(function(){ return unicos(todas, "grupo"); }, [todas]);
  var cols = useMemo(function(){
    return [{k:"id", t:"Código"}, {k:"descricao", t:"Produto"}, {k:"grupo", t:"Grupo"}, {k:"ref", t:"Referência do fornecedor"}, {k:"preco", t:"Preço", fmt:BKC}, {k:"custo", t:"Custo", fmt:BKC}]
      .concat(almox.map(function(a){ return {k:"a"+a.cod, t:a.nome, fmt:qtd, cor:vermelhoSeNeg("a"+a.cod)}; }),
        [{k:"estoque", t:"Total em estoque (sem Sped)", fmt:qtd, cor:vermelhoSeNeg("estoque")}, {k:"interno", t:"Em condicional (interno)", fmt:qtd}, {k:"rep", t:"Em condicional (representantes)", fmt:qtd},
          {k:"geral", t:"Total geral (estoque + condicional)", fmt:qtd, cor:vermelhoSeNeg("geral")},
          {k:"vEstoque", t:"Estoque a preço de venda", fmt:BKC}, {k:"cEstoque", t:"Estoque a custo", fmt:BKC}, {k:"vCond", t:"Condicional a preço de venda", fmt:BKC},
          {k:"vGeral", t:"Total geral a preço de venda", fmt:BKC}, {k:"cGeral", t:"Total geral a custo", fmt:BKC}]);
  }, [almox]);
  var linhas = useMemo(function(){
    var q = norm(busca).trim();
    return todas.filter(function(l){
      if(grupo && l.grupo!==grupo) return false;
      if(mostrar==="estoque" && !(l.estoque>0)) return false;
      if(mostrar==="negativo" && !almox.some(function(a){ return l["a"+a.cod]<0; })) return false;
      if(mostrar==="condicional" && !(l.cond>0)) return false;
      if(mostrar==="semestoque" && !(l.cond>0 && l.estoque<=0)) return false;
      return !q || norm(l.id+" "+l.descricao+" "+l.ref).indexOf(q)>=0;
    });
  }, [todas, busca, grupo, mostrar, almox]);
  var rodape = useMemo(function(){ return function(ls){
    var somas = {estoque:qtd(soma(ls, "estoque")), interno:qtd(soma(ls, "interno")), rep:qtd(soma(ls, "rep")), vEstoque:BKC(soma(ls, "vEstoque")), cEstoque:BKC(soma(ls, "cEstoque")), vCond:BKC(soma(ls, "vCond")), geral:qtd(soma(ls, "geral")), vGeral:BKC(soma(ls, "vGeral")), cGeral:BKC(soma(ls, "cGeral"))};
    almox.forEach(function(a){ somas["a"+a.cod] = qtd(soma(ls, "a"+a.cod)); });
    return rodapeCols(cols, "total · "+inteiro(ls.length)+(ls.length===1 ? " produto" : " produtos"), somas); }; }, [almox, cols]);
  if(!apiAtiva()) return semServidor("Estoque da DevMaster");
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    e(BlocoPainel,{titulo:"Estoque da DevMaster", compacto:true},
      e(BarraTabela,null,
        e(CelulaBarra,{rotulo:"Buscar"}, e(BuscaMini,{valor:busca, aoMudar:setBusca, adiar:300, ph:"Código, produto, referência...", rotulo:"Buscar no estoque"})),
        e(CelulaBarra,{rotulo:"Grupo"}, e(CampoMini,{valor:grupo, aoMudar:setGrupo, rotulo:"Grupo", ops:[["", "Todos"]].concat(grupos.map(function(o){ return [o, o]; }))})),
        e(CelulaBarra,{rotulo:"Mostrar"}, e(CampoMini,{valor:mostrar, aoMudar:setMostrar, rotulo:"Mostrar", ops:MOSTRAR})),
        e(CelulaBarra,{rotulo:"Cópia da DevMaster"}, erro ? e(AvisoMini,{erro:true}, erro) : e(AvisoMini,null, dados ? quando(dados.em) : "Lendo…"))),
      e("div",{ref:refCheia(), className:CLS_TABELA},
        e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, cols:cols, linhas:linhas, chave:"id",
          alturaMax:"calc(100vh - 6.6rem)", limite:500, totalRodape:rodape, vazio:dados ? "Nenhum produto neste filtro." : "Lendo o estoque…"}))));
}

// ── VENDAS e NOTAS FISCAIS (05/12/2026, Marcus: "Faturamento e Estoque"; servidor: src/server/vendas-faturamento.js, só leitura) ──
// Vendas = uma linha por operação comercial, juntando o acerto do Admin e a venda da DevMaster (elo: condicional do acerto → item da venda). Notas = uma linha por documento; ORC fica separado.
var MESES = (function(){ var o = [["2026", "Todo 2026"]], h = new Date(), m = h.getFullYear()===2026 ? h.getMonth()+1 : 12; for(var i=m; i>=1; i--) o.push(["2026-"+String(i).padStart(2, "0"), ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][i-1]+" de 2026"]); return o; })();
var MES_ATUAL = (function(){ var h = new Date(); return h.getFullYear()===2026 ? "2026-"+String(h.getMonth()+1).padStart(2, "0") : "2026-12"; })();
var corSit = function(l){ return l.situacao==="Divergente" ? "text-destructive font-semibold" : l.situacao==="Vinculada" ? "text-success" : l.situacao==="Só Admin" || /^Só DevMaster/.test(l.situacao) ? "text-warning" : ""; };
var diaOuVazio = function(v){ return v ? dia(v) : ""; };
// valores por etapa do Direcionar (Na fila → Direcionados → Conferência → Confirmados; Conciliado = confirmado que bateu com a movimentação da DevMaster); sem acerto no Admin a célula fica vazia
var dinOuVazio = function(v){ return v == null ? "" : BKC(v); };
var corPag = function(k, cls){ return function(l){ return l[k] > 0.004 ? cls : ""; }; };
var COLS_VENDAS = [{k:"venda", t:"Venda", fmt:function(v){ return v || "—"; }}, {k:"dataAcerto", t:"Acerto", fmt:diaOuVazio},
  {k:"dataFat", t:"Faturamento", fmt:diaOuVazio}, {k:"cliente", t:"Código"}, {k:"revendedora", t:"Revendedora"}, {k:"representante", t:"Representante", fmt:function(v, l){ return v || (l.origem==="Atendimento interno" ? "Atendimento interno" : ""); }},
  {k:"pecas", t:"Peças", fmt:inteiro}, {k:"vendido", t:"Vendido", fmt:BKC}, {k:"aPagar", t:"A pagar", fmt:dinOuVazio, cor:function(l){ return l.pagAcima>0 ? "text-warning font-semibold" : ""; }}, {k:"vFila", t:"Na fila", fmt:dinOuVazio, cor:corPag("vFila", "text-success")}, {k:"vDirecionado", t:"Direcionados", fmt:dinOuVazio, cor:corPag("vDirecionado", "text-sky-300")}, {k:"vConferencia", t:"Conferência", fmt:dinOuVazio, cor:corPag("vConferencia", "text-fuchsia-300")},
  {k:"vConfirmado", t:"Confirmados", fmt:dinOuVazio, cor:corPag("vConfirmado", "text-success")}, {k:"vConciliado", t:"Conciliados", fmt:dinOuVazio, cor:corPag("vConciliado", "text-success")}, {k:"vFalta", t:"Falta pagar", fmt:dinOuVazio, cor:corPag("vFalta", "text-warning")}, {k:"etapa", t:"Etapa"}, {k:"situacao", t:"Situação", cor:corSit}];
var SIT_VENDAS = [["", "Todas"], ["Vinculada", "Vinculadas"], ["Só Admin", "Só no Admin"], ["Só DevMaster", "Só na DevMaster"], ["Divergente", "Divergentes"]];

// DETALHAMENTO DA VENDA (05/12/2026, Marcus): título, identificação, três tabelas lado a lado (Resumo 40% · Pagamentos 30% · Documentos 30%) e as peças embaixo. Só visual.
// PEÇAS DO QUADRO (05/12/2026): o mesmo quadro de blocos serve ao detalhe de Vendas e ao de Notas fiscais (pages/NotasFiscaisCentral.js): moldura branca, linhas de 22 px, blocos sem espaço, linhas vazias completam o bloco menor.
var CLS_QUADRO = "flex w-full flex-col gap-0 border-x-[3.5px] border-b-[3.5px] border-white [&_table]:!border-collapse [&_td]:!border [&_th]:!border [&_td]:!border-white/30 [&_th]:!border-white/30 [&_tbody_td]:!h-[22px] [&_tfoot_td]:!h-[22px] [&_th]:!h-[22px] [&_td]:!px-1 [&_th]:!px-1 [&_td]:!whitespace-nowrap [&_th]:!whitespace-nowrap";   
var vazias = function(ls, n){ var o = ls.slice(); for(var i=ls.length; i<n; i++) o.push({id:"vz"+i}); return o; };   // linhas vazias completam o bloco menor: todas as colunas com o mesmo número de linhas
var tabelaQuadro = function(cols, linhas, rod, vazio, nl, extra){ if(nl) linhas = vazias(linhas, nl); return e(TabelaPlanilha,Object.assign({escura:true, grade:true, semMao:true, centro:true, semContagem:true, semLimpar:true, semFiltro:true, fina:true, semCaixaAlta:true, cols:cols, linhas:linhas, chave:"id", totalRodape:rod, vazio:vazio}, extra || {})); };
var fonteDados = function(d){ var h = d.baseEm ? new Date(d.baseEm) : null, p = d.pendencias; return d.fonte==="base" ? "Base própria"+(h ? " · "+h.toLocaleDateString("pt-BR", {day:"2-digit", month:"2-digit"})+" "+h.toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"}) : "")+(p && p.ultimaFalhou ? " · última sincronização falhou" : "")+(p && p.itens ? " · "+p.itens+" sem itens" : "") : "DevMaster ao vivo"; };   // de onde vêm os dados desta tela (base própria = cópia no Postgres; ao vivo = a cópia ainda não está pronta)
var PEDIDO = {v:null};   // pedido de navegação entre Vendas e Notas fiscais (05/12/2026): quem clica guarda aqui o que abrir e troca de aba; a aba nova lê e apaga
var bloco = function(t, filho, extra){ return e(BlocoPainel,{titulo:t, compacto:true, dir:extra && extra.dir, cls:COMPACTA+" !rounded-none !border-0 [&>div:first-child]:!py-1 "+(extra && extra.cls || "")}, filho); };

// ── DETALHE EM TELA CHEIA (05/12/2026, Marcus): o detalhe de uma venda ou operação ocupa a tela toda no lugar da lista e fecha no X ──
// A lista continua montada (só escondida): filtros, ordem de colunas, página e rolagem ficam como estavam; fechar não recarrega nada nem consulta a DevMaster.
// O detalhe aberto vive no histórico do navegador (location.state.sd): o botão Voltar fecha o detalhe; ir de Vendas para Notas fiscais e fechar lá volta ao detalhe de Vendas.
// MEMORIA guarda filtros fora do React: quem chega pelo histórico (Voltar de outra tela) encontra mês, busca e filtros como deixou; quem entra pelo menu começa limpo.
var MEMORIA = {};
// Listas já lidas ficam na memória da página por 3 minutos (o mesmo prazo do servidor): ir de Vendas para Notas fiscais e voltar, ou fechar o detalhe, não busca de novo (06/12/2026). Ao abrir pelo menu depois do prazo, busca.
var CACHE_LISTA = {}, TTL_LISTA = 180000;
var listaEmCache = function(chave){ var c = CACHE_LISTA[chave]; return c && Date.now()-c.em<TTL_LISTA ? c.r : null; };
var guardarLista = function(chave, r){ CACHE_LISTA[chave] = {r:r, em:Date.now()}; return r; };
var ROLAVEIS = "main, body, html, [class*=overflow], [style*=overflow]";
var guardarRolagem = function(){ var o = []; if(window.scrollY>0) o.push([window, window.scrollY]); [].slice.call(document.querySelectorAll(ROLAVEIS)).forEach(function(el){ if(el.scrollTop>0) o.push([el, el.scrollTop]); }); return o; };
var aplicarRolagem = function(l){ l.forEach(function(x){ if(x[0]===window) window.scrollTo(0, x[1]); else x[0].scrollTop = x[1]; }); };
function useDetalheCheio(tela){
  var loc = useLocation(), ir = useNavigate(), salvo = useRef(null), antes = useRef(null);
  var sd = loc.state && loc.state.sd && loc.state.sd.tela===tela ? loc.state.sd : null;
  var abrir = function(x){ salvo.current = guardarRolagem(); ir(loc.pathname+loc.search, {replace:false, state:{sd:Object.assign({tela:tela}, x)}}); };   // replace:false de propósito: o roteador troca em vez de empilhar quando o endereço é o mesmo, e aí o Voltar sairia da tela
  var fechar = function(){ if(window.history.length>1) ir(-1); else ir(loc.pathname+loc.search, {replace:true, state:null}); };
  var abertoAgora = !!sd;
  useEffect(function(){
    var r1 = 0, r2 = 0;
    if(abertoAgora){ r1 = window.requestAnimationFrame(function(){ window.scrollTo(0, 0); [].slice.call(document.querySelectorAll("main")).forEach(function(el){ el.scrollTop = 0; }); }); }
    else if(antes.current && salvo.current){ var s = salvo.current; r1 = window.requestAnimationFrame(function(){ r2 = window.requestAnimationFrame(function(){ aplicarRolagem(s); }); }); }
    antes.current = abertoAgora;
    return function(){ window.cancelAnimationFrame(r1); window.cancelAnimationFrame(r2); };
  }, [abertoAgora]);
  return {sd:sd, abrir:abrir, fechar:fechar, memoria:sd ? (MEMORIA[tela] || {}) : {}};
}
// barra de título FIXA do detalhe em tela cheia, com o X no canto direito
var cabecalhoCheio = function(titulo, aoFechar){ return e("div",{className:"sticky top-0 z-30 bg-[var(--bloco-titulo)]"}, bloco(titulo, null, {dir:e(BotaoMini,{onClick:aoFechar, title:"Fechar e voltar à lista"}, "✕")})); };
function AbaVendasCentral(){
  var cheio = useDetalheCheio("vendas"), sd = cheio.sd, M = cheio.memoria, ir = useNavigate();   // sd: detalhe aberto (vem do histórico); M: filtros guardados quando se chega por Voltar ou por outra tela
  var sm = useState(sd && sd.mes ? sd.mes : M.mes || MES_ATUAL), mes = sm[0], setMes = sm[1];
  var sdd = useState(function(){ return listaEmCache("vendas|"+mes); }), dados = sdd[0], setDados = sdd[1], se = useState(""), erro = se[0], setErro = se[1];
  var sb = useState(M.busca || ""), busca = sb[0], setBusca = sb[1], ss = useState(M.sit || ""), sit = ss[0], setSit = ss[1], so = useState(M.origem || ""), origem = so[0], setOrigem = so[1];
  useEffect(function(){ MEMORIA.vendas = Object.assign({}, MEMORIA.vendas, {mes:mes, busca:busca, sit:sit, origem:origem}); }, [mes, busca, sit, origem]);
  var guardarOrdem = useMemo(function(){ return function(o){ MEMORIA.vendas = Object.assign({}, MEMORIA.vendas, {ordem:o}); }; }, []), guardarFiltros = useMemo(function(){ return function(f){ MEMORIA.vendas = Object.assign({}, MEMORIA.vendas, {filtros:f}); }; }, []);
  useAoAbrirEVoltar(function(){ if(!apiAtiva()) return; var c = listaEmCache("vendas|"+mes); if(c){ setDados(c); setErro(""); return; } setDados(null); chamar("GET", "/vendas-faturamento?v=vendas&mes="+mes).then(function(r){ setDados(guardarLista("vendas|"+mes, r)); setErro(""); }).catch(function(x){ setErro(x.message); }); }, [mes], 120000);
  var todas = dados ? dados.itens : NADA;
  var origens = useMemo(function(){ return unicos(todas, "origem"); }, [todas]);
  var linhas = useMemo(function(){
    var q = norm(busca).trim();
    return todas.filter(function(l){
      if(sit && l.situacao.indexOf(sit)!==0) return false;
      if(origem && l.origem!==origem) return false;
      return !q || norm(l.venda+" "+l.cliente+" "+l.revendedora+" "+l.representante+" "+l.vendedor+" "+l.nota).indexOf(q)>=0;
    });
  }, [todas, busca, sit, origem]);
  var rodape = useMemo(function(){ return function(ls){ return rodapeCols(COLS_VENDAS, inteiro(ls.length)+(ls.length===1 ? " venda" : " vendas"), {revendedora:inteiro(unicos(ls, "revendedora").length)+" revendedoras", pecas:inteiro(soma(ls, "pecas")), vendido:BKC(soma(ls, "vendido")), acerto:BKC(soma(ls, "acerto")), aPagar:BKC(soma(ls, "aPagar")), vFila:BKC(soma(ls, "vFila")), vDirecionado:BKC(soma(ls, "vDirecionado")), vConferencia:BKC(soma(ls, "vConferencia")), vConfirmado:BKC(soma(ls, "vConfirmado")), vConciliado:BKC(soma(ls, "vConciliado")), vFalta:BKC(soma(ls, "vFalta"))}); }; }, []);
  var abrir = cheio.abrir;
  var aoClicar = useMemo(function(){ return function(l){ abrir({id:l.id, mes:mes}); }; }, [abrir, mes]);
  if(!apiAtiva()) return semServidor("Vendas");
  var linhaAberta = sd ? todas.find(function(l){ return l.id===sd.id; }) : null;
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    sd ? cabecalhoCheio("Detalhamento da venda — "+(linhaAberta ? (linhaAberta.venda || "sem venda na DevMaster") : sd.id.replace(/^dm/, "")), cheio.fechar) : null,
    sd ? (linhaAberta ? e(DetalheOperacao,{key:linhaAberta.id, modo:"vendas", venda:linhaAberta.venda, vd:linhaAberta, irOutra:linhaAberta.venda ? {texto:"Abrir em Notas fiscais", fn:function(d){ ir(caminhoDaAba("nfcentral"), {state:{sd:{tela:"notas", op:"op"+linhaAberta.venda, doc:d ? d.id : "", mes:String((d && d.emissao) || linhaAberta.dataFat || "").slice(0, 7) || MES_ATUAL}}}); }} : null}) : e("div",{className:CLS_QUADRO+" p-2"}, erro ? e(AvisoMini,{erro:true}, erro) : e(AvisoMini,null, dados ? "Venda não encontrada neste mês." : "Lendo a venda…"))) : null,
    e(BlocoPainel,{titulo:"Vendas", compacto:true, cls:sd ? "!hidden" : ""},
      e(BarraTabela,null,
        e(CelulaBarra,{rotulo:"Buscar"}, e(BuscaMini,{valor:busca, aoMudar:setBusca, adiar:300, ph:"Venda, revendedora, código, nota...", rotulo:"Buscar nas vendas"})),
        e(CelulaBarra,{rotulo:"Mês da venda (sem venda: do acerto)"}, e(CampoMini,{valor:mes, aoMudar:setMes, rotulo:"Mês", ops:MESES})),
        e(CelulaBarra,{rotulo:"Situação"}, e(CampoMini,{valor:sit, aoMudar:setSit, rotulo:"Situação", ops:SIT_VENDAS})),
        e(CelulaBarra,{rotulo:"Origem"}, e(CampoMini,{valor:origem, aoMudar:setOrigem, rotulo:"Origem", ops:[["", "Todas"]].concat(origens.map(function(o){ return [o, o]; }))})),
        e(CelulaBarra,{rotulo:"Dados"}, erro ? e(AvisoMini,{erro:true}, erro) : e(AvisoMini,null, dados ? fonteDados(dados) : "Lendo as vendas…"))),
      e("div",{ref:refCheia(), className:CLS_TABELA},
        e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, cols:COLS_VENDAS, linhas:linhas, chave:"id", aoClicar:aoClicar, ordemInicial:M.ordem, filtroInicial:M.filtros, aoMudarOrdem:guardarOrdem, aoMudarFiltros:guardarFiltros,
          alturaMax:"calc(100vh - 6.6rem)", limite:500, totalRodape:rodape, vazio:dados ? "Nenhuma venda neste filtro." : "Lendo as vendas…"}))));
}

// A aba Notas fiscais mora em pages/NotasFiscaisCentral.js (usa as peças exportadas daqui).
export { listaEmCache, guardarLista, AbaCondicionaisCentral, AbaEstoqueCentral, AbaVendasCentral, useDetalheCheio, cabecalhoCheio, fonteDados, MEMORIA, rodapeCols, semServidor, quando, norm, dia, soma, qtd, unicos, MESES, MES_ATUAL, NADA, CLS_TABELA, CLS_QUADRO, PEDIDO, bloco, tabelaQuadro, vazias };
