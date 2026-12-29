// Sorelly Admin · montagem — components/tabela-planilha.js
// Tabela no estilo planilha (pedido do Marcus, 26/10/2026): o filtro fica NA coluna (clicou no título: ordenar de A a Z, de Z a A, buscar e marcar valores),
// cada coluna tem a largura do maior conteúdo e nada é abreviado. Opção de agrupar as linhas por uma coluna.
// detalhe(linha) = o que abre logo embaixo da linha ao clicar (e fecha ao clicar de novo); começa tudo fechado.
// totalSimples: true = a linha de total (totalLinha) fica igual às linhas normais: mesmas bordas da grade, sem negrito e sem fundo verde (RH › Horas extras, 17/11/2026).
// semMao: true = sem cursor de mão de arrastar (linha clicável usa o cursor de clicar); arrastar para o lado continua funcionando (RH › Colaboradores, 17/11/2026).
// Opções novas (26/10/2026, tela Revendedoras): centro (células centralizadas, linhas finas), totalLinha(linhas) = células da linha de TOTAL acima do cabeçalho, linhaGrupo(valor, linhas) = {span, rotulo, resto[]}, onFiltradas(linhas) avisa quem está em volta, cols[].fmt(v, linha), cols[].cor(linha) e cols[].max (largura máxima em px; o que passar corta com … e aparece inteiro ao passar o mouse). clsGrupo (08/12/2026, Conferência de pagamentos): classes a mais na linha do grupo (ex.: azul compacto).
// cabAcima: [[{t, span, sep, cor}, ...], ...] (cor = tom que pinta a barra do grupo; junto com cols[].corFundo dá o "cor sim, cor não" de Kits novos, 24/11/2026)
// cabAcima: [[{t, span, sep}, ...], ...] = barras de grupo em cima do cabeçalho das colunas, uma linha por barra (ex.: título e Padrão | Prata; Metas › Regras). O degradê dourado cobre todas.
// cheia: true faz a tabela ocupar a altura toda do lugar onde está (as linhas se esticam por igual); serve para alinhar com o bloco ao lado (Metas › Regras).
// soNoTexto: true (com aoClicar) = só o CURSOR muda: em cima da letra é o de clicar e fora da letra é a mãozinha de arrastar a planilha. O clique vale na linha INTEIRA (arrastar sem soltar não abre; só o clique parado abre). Contas a pagar, 12/11/2026.
// semLimpar: true esconde o botão "Limpar filtros e ordem" (a coluna filtrada já fica de outra cor; o menu da coluna tem "Limpar o filtro desta coluna"). maozinha: true = cursor de mão de arrastar na planilha toda (Contas a pagar, 12/11/2026). No filtro da coluna, Enter na busca deixa só o que a busca achou e fecha o menu.
// semFiltro: true tira o funil (filtro e ordem) do título das colunas (Metas › Regras, 02/11/2026). cols[].semFiltro: o mesmo, só nessa coluna (e título com margem mínima; Produção, dias do mês, 22/11/2026).
// larguraTabela = "812rem" (04/12/2026, Preferências › Listagem): largura TOTAL da tabela de colunas fixas (w), a soma das colunas; sem isso o layout fixo espremia tudo na largura da tela. A planilha rola para o lado por dentro.
// cols[].w = largura FIXA da coluna (ex.: "9rem"): a tabela passa a usar layout fixo e várias tabelas com as mesmas larguras ficam alinhadas umas embaixo das outras (Chaves Pix, 12/11/2026).
// cols[].fixa = true (ou "8rem" = distância da esquerda, para duas colunas fixas): a coluna fica fixa à esquerda; a cor de fundo vem de --bgl da linha (linhaCls) ou do padrão quando a planilha rola para o lado (use na primeira coluna; Contas bancárias, 12/11/2026).
// alturaMax = "calc(100vh - 8rem)": a planilha rola por dentro e o cabeçalho (nomes das colunas) fica fixo no topo (Contas bancárias, 12/11/2026).
// cols[].fixaDir = "0" (ou "9rem - 2px" = distância da direita; some 2 px por coluna para uma entrar por baixo da outra): a coluna fica fixa no lado DIREITO quando a planilha rola (resultado sempre à vista; Contas bancárias, 12/11/2026).
// barraGrossa: true = barra de rolagem grossa e visível (planilhas largas). cols[].bordaGrossa: true = a borda da coluna travada fica grossa e branca, para ver que só o meio se mexe (Contas bancárias, 12/11/2026).
// cols[].bordaFora = "esq" | "dir": borda branca de fora da coluna travada da ponta (contorna o bloco travado). O cabeçalho das colunas travadas ganha também a linha branca de cima.
// cols[].sep = true: linha de divisão grossa à esquerda da coluna (separa grupos de colunas; Metas › Regras).
// cols[].render(valor, linha) = elemento no lugar do texto da célula (ex.: campo para digitar; Metas › Campanha).
// detUnico: true = abrir uma linha fecha a que estava aberta (uma por vez; Comissões › Pix representante, 23/11/2026).
// aoSemDetalhe(linha): clique numa linha cujo detalhe devolve null (Conferência de pagamentos, 08/12/2026).
// detAberto(linha) = true: o detalhe dessa linha já nasce aberto (o clique fecha). detalhe(linha) pode devolver null: a linha não abre. cols[].render recebe (valor, linha, aberta). (Comissões, 12/11/2026)
// linhaCls(linha): classe extra para a linha (Fotos de catálogo, 11/11/2026: o dia de começar pulsa).
// cols[].corFundo = cor (com transparência) que pinta o título inteiro da coluna (grupos de colunas por cor; Faturas, 16/11/2026). totalCab(linhas) = linha de TOTAL logo EMBAIXO dos títulos, como primeira linha do corpo (Faturas, 16/11/2026).
// totalRodape(linhas) = células da linha de TOTAL no FIM da tabela (embaixo, na fonte normal da tabela, uma linha só; Pedidos › resumo por mês, 16/11/2026).
// semContagem: true tira o "N de N" de cima da tabela (Metas, 02/11/2026).
// cols[].pulso = true: só o título dessa coluna pulsa bem de leve (Contas bancárias: título de HOJE na edição, 12/11/2026).
// cols[].acao = {rotulo, titulo, onClick}: botãozinho no canto do título da coluna (ex.: "+" para abrir mais colunas; Metas › Revendedoras, 02/11/2026).
// Grupos que abrem e fecham (03/11/2026, Atendimento interno › Listagens): grupoAberto(valor) = true/false, aoGrupo(valor) = clicou na linha do grupo, grupoEsquerda: true = texto da linha do grupo no começo (não centralizado).
// limite (10/11/2026, Marketing › Fotos de catálogo, 17 mil linhas): mostra só as N primeiras linhas (com agrupar, N por grupo aberto) e um botão "Mostrar mais N" embaixo; filtro e ordem valem para a lista inteira. faixaFina: true deixa a linha de grupo baixa (24 px, 11 px).
// cols[].faixa = cor (sombra interna de 3 px no topo do título); funciona também dentro do BlocoPainel, que força a cor das bordas (Faturamento › Resultado do mês, 16/11/2026).
// cols[].corTopo = cor da faixa de 3 px no topo do título da coluna (separa grupos de colunas por cor; Fotos de catálogo, 10/11/2026).
// PADRÃO (11/11/2026): a tabela é ESCURA (layout D, sem dourado), com filtro e ordem no cabeçalho de cada coluna. É a PEÇA ÚNICA de tabela do sistema (trava dura 2k).
// escura: não precisa mais escrever (é o padrão). dourada: true = volta ao topo dourado antigo; SÓ para tela velha, a trava reprova uso novo.
// grade: true = linhas finas também entre as colunas (grade completa, como planilha; Fotos de catálogo, 10/11/2026).
// compacta: true = a tabela tem só a largura do conteúdo, encostada à esquerda, alinhada ao título (em tela larga as colunas não se esticam; Fotos de catálogo, 10/11/2026).
// cols: [{k, t}] (k = chave do valor na linha, t = título). linhas: objetos. aoClicar(linha). agrupar: chave da coluna ou "". rotuloGrupo(valor, qtd): texto da linha de grupo.
import { createPortal } from "react-dom";
import { e, useEffect, useMemo, useRef, useState } from "@/shared/react";

var CMP = new Intl.Collator("pt-BR", {numeric:true, sensitivity:"base"});
// fina: true = linha baixa (24 px) com letra de 11 px (Marcus, 19/11/2026, Fila de montagem: "linhas bem mais compactas e fonte menor")
var FINA_TD = "h-6 whitespace-nowrap border-b border-border px-2 py-0 text-[11px] leading-none";   // padrao-ok: pedido do Marcus em 19/11/2026
var vazio = function(v){ return v===undefined || v===null || v===""; };
var texto = function(v, c){ return vazio(v) ? "(vazio)" : (c && c.fmt ? String(c.fmt(v)) : String(v)); };
var LIMITE_LISTA = 300;   // valores mostrados na lista do filtro; a busca refina o resto


// FILTRO DE DATA (Marcus, 16/11/2026: "quando clica em data tem que abrir opção de filtro melhor, por mês, ano e tudo"): coluna com data:true (valor AAAA-MM-DD) ganha atalhos (Hoje, 7 dias, 30 dias, Este mês, Mês passado, Este ano), De/Até e a lista em árvore Ano > Mês > Dia.
var MES_ABREV = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
var isoLocal = function(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0"); };
function ArvoreData(p){
  var todos = p.valores, marc = p.filtro, c = p.col, sa = useState({}), abertos = sa[0], setAbertos = sa[1], sd = useState({de:"", ate:""}), faixa = sd[0], setFaixa = sd[1];
  var datas = todos.filter(function(v){ return /^\d{4}-\d{2}-\d{2}$/.test(String(v)); }), semData = todos.filter(function(v){ return !/^\d{4}-\d{2}-\d{2}$/.test(String(v)); });
  var arv = {}; datas.forEach(function(v){ var a = v.slice(0, 4), m = v.slice(5, 7); ((arv[a] = arv[a] || {})[m] = arv[a][m] || []).push(v); });
  var anos = Object.keys(arv).sort().reverse();
  var marcado = function(v){ return !marc || marc.has(v); };
  var aplica = function(lista){ var s = new Set(lista); p.aoFiltrar(s.size===todos.length ? null : s); };
  var porIntervalo = function(de, ate){ aplica(datas.filter(function(v){ return (!de || v>=de) && (!ate || v<=ate); })); };
  var hoje = new Date(), iso = isoLocal(hoje), dias = function(n){ var d = new Date(hoje); d.setDate(d.getDate()-n); return isoLocal(d); };
  var ini = function(a, m){ return a+"-"+String(m).padStart(2, "0")+"-01"; }, mesAnt = new Date(hoje.getFullYear(), hoje.getMonth()-1, 1), fimMesAnt = new Date(hoje.getFullYear(), hoje.getMonth(), 0);
  var atalhos = [["Hoje", function(){ porIntervalo(iso, iso); }], ["7 dias", function(){ porIntervalo(dias(6), iso); }], ["30 dias", function(){ porIntervalo(dias(29), iso); }], ["Este mês", function(){ porIntervalo(ini(hoje.getFullYear(), hoje.getMonth()+1), iso); }],
    ["Mês passado", function(){ porIntervalo(isoLocal(mesAnt), isoLocal(fimMesAnt)); }], ["Este ano", function(){ porIntervalo(hoje.getFullYear()+"-01-01", iso); }]];
  var estado = function(lista){ var n = lista.filter(marcado).length; return n===0 ? 0 : n===lista.length ? 2 : 1; };
  var alterna = function(lista){ var s = new Set(marc || todos); if(estado(lista)===2) lista.forEach(function(v){ s.delete(v); }); else lista.forEach(function(v){ s.add(v); }); p.aoFiltrar(s.size===todos.length ? null : s); };
  var caixa = function(lista, rot, nivel, chave, filhos){ var st = estado(lista), aberto = !!abertos[chave];
    return e("div",{key:chave},
      e("div",{className:"flex h-8 items-center gap-1 text-[13px] hover:bg-white/10", style:{paddingLeft:(8+nivel*16)+"px"}},
        filhos ? e("button",{type:"button", "aria-label":aberto ? "Recolher" : "Abrir", onClick:function(){ setAbertos(function(o){ var n = Object.assign({}, o); n[chave] = !o[chave]; return n; }); }, className:"grid size-6 place-items-center"}, aberto ? "▾" : "▸") : e("span",{className:"size-6"}),
        e("label",{className:"flex flex-1 cursor-pointer items-center gap-2"}, e("input",{type:"checkbox", checked:st===2, ref:function(el){ if(el) el.indeterminate = st===1; }, onChange:function(){ alterna(lista); }, className:"size-4 shrink-0 accent-[#E8B84B]"}), e("span",{className:"whitespace-nowrap"}, rot))),
      aberto && filhos);
  };
  var inp = "h-8 w-full rounded-md border border-white/40 bg-white/10 px-2 text-[13px] text-white [color-scheme:dark]";
  return e("div",{className:"flex flex-col"},
    e("div",{className:"flex flex-wrap gap-1 px-3 py-1"}, atalhos.map(function(a){ return e("button",{key:a[0], type:"button", onClick:a[1], className:"h-8 rounded-md border border-white/40 bg-white/10 px-2 text-[13px] hover:bg-white/20"}, a[0]); })),
    e("div",{className:"grid grid-cols-2 gap-2 px-3 py-1"},
      e("label",{className:"flex flex-col text-[11px] font-bold uppercase"}, "De", e("input",{type:"date", value:faixa.de, onChange:function(ev){ var f = {de:ev.target.value, ate:faixa.ate}; setFaixa(f); porIntervalo(f.de, f.ate); }, className:inp})),
      e("label",{className:"flex flex-col text-[11px] font-bold uppercase"}, "Até", e("input",{type:"date", value:faixa.ate, onChange:function(ev){ var f = {de:faixa.de, ate:ev.target.value}; setFaixa(f); porIntervalo(f.de, f.ate); }, className:inp}))),
    e("div",{className:"flex items-center gap-3 border-y border-white/25 bg-white/10 px-3 py-1 text-[11px]"}, e("button",{type:"button", onClick:function(){ p.aoFiltrar(null); }, className:"whitespace-nowrap font-semibold text-white underline hover:text-primary"}, "Selecionar tudo"), e("button",{type:"button", onClick:function(){ p.aoFiltrar(new Set()); }, className:"whitespace-nowrap font-semibold text-white underline hover:text-primary"}, "Desmarcar tudo")),
    e("div",{className:"max-h-64 overflow-y-auto"},
      anos.map(function(a){ var lista = [].concat.apply([], Object.keys(arv[a]).map(function(m){ return arv[a][m]; }));
        return caixa(lista, a, 0, "a"+a, Object.keys(arv[a]).sort().reverse().map(function(m){ var dm = arv[a][m].slice().sort().reverse();
          return caixa(dm, MES_ABREV[+m-1]+"/"+a.slice(2), 1, "m"+a+m, dm.map(function(v){ return caixa([v], texto(v, c), 2, "d"+v, null); })); })); }),
      semData.map(function(v){ return caixa([v], texto(v, c), 0, "v"+String(v), null); })));
}

function MenuColuna(p){
  var c = p.col, sb = useState(""), busca = sb[0], setBusca = sb[1], ref = useRef(null), anc = useRef(null), sp = useState(null), pos = sp[0], setPos = sp[1];
  // o menu sai da tabela e abre no <body> (portal): nenhuma borda da planilha corta nem achata o menu (Contas a pagar, 12/11/2026). Abre embaixo do título da coluna e, se passar da borda da tela, encosta nela.
  useEffect(function(){ var th = anc.current && anc.current.closest("th"); if(th){ var r0 = th.getBoundingClientRect(); setPos({top:Math.max(8, Math.min(r0.bottom+2, window.innerHeight-488)), left:Math.max(8, Math.min(r0.left, window.innerWidth-296))}); } }, []);
  // 17/11/2026 (Marcus: "ele se mexe tudo"): o menu abre JÁ na posição final e não se mexe mais. Altura máxima reservada = 480 px (itens + lista de 256 px + "Limpar o filtro desta coluna"); se a tela for mais baixa, o menu encosta no topo e rola por dentro.

  var todos = p.valores, marc = p.filtro;   // marc = Set dos valores marcados, ou null = todos
  var semAc = function(t){ return c.semAcento ? String(t).normalize("NFD").replace(/[̀-ͯ]/g, "") : String(t); };   // cols[].semAcento (30/11/2026): a busca ignora acentos nessa coluna
  var vis = todos.filter(function(v){ return !busca || semAc(texto(v, c)).toLowerCase().indexOf(semAc(busca).toLowerCase())>=0; });
  var tudoMarcado = !marc || vis.every(function(v){ return marc.has(v); });
  var alterna = function(v){ var s = new Set(marc || todos); if(s.has(v)) s.delete(v); else s.add(v); p.aoFiltrar(s.size===todos.length ? null : s); };
  // COM BUSCA escrita, "Selecionar o que aparece" deixa marcado SÓ o que a busca achou (igual ao Google Planilhas): escreveu "marcus" e clicou = só as linhas do Marcus. Clicar de novo, já só com elas marcadas, volta a mostrar tudo (Marcus, 12/11/2026).
  var todosVis = function(){ if(busca){ var so = marc && marc.size===vis.length && vis.every(function(v){ return marc.has(v); }); p.aoFiltrar(so || vis.length===todos.length ? null : new Set(vis)); return; } var s = new Set(marc || todos); if(tudoMarcado){ vis.forEach(function(v){ s.delete(v); }); } else vis.forEach(function(v){ s.add(v); }); p.aoFiltrar(s.size===todos.length ? null : s); };
  var fina = !!p.fina;   // tabela fina = menu fino (24 px, letra 11 px); as outras seguem 32 px e 13 px
  var item = fina ? "flex h-6 w-full items-center gap-2 px-2 text-left text-[11px] hover:bg-white/10" : "flex h-8 w-full items-center gap-2 px-3 text-left text-[13px] hover:bg-white/10";   // padrao-ok: menu do filtro fino, como a tabela fina (Marcus, 20/11/2026)
  var selTudo = function(){ p.aoFiltrar(busca && vis.length!==todos.length ? new Set(vis) : null); };   // sem busca: tudo marcado; com busca: só o que a busca achou (regra de 12/11/2026)
  var desTudo = function(){ if(busca){ var s = new Set(marc || todos); vis.forEach(function(v){ s.delete(v); }); p.aoFiltrar(s.size===todos.length ? null : s); } else p.aoFiltrar(new Set()); };   // sem busca: nada marcado (depois é só marcar os que quer); com busca: desmarca só o que a busca achou
  var tituloF = function(t0){ return e("div",{key:"tf", className:"flex shrink-0 items-center justify-center px-2 text-[11px] font-bold text-white", style:{height:"24px", background:"var(--bloco-titulo)"}}, t0); };   // padrao-ok: barra de título do menu do filtro (24 px), no azul do sistema
  var faixaF = function(t0){ return e("div",{key:"f"+t0, className:"flex shrink-0 items-center justify-center border-y border-white/25 bg-white/10 px-2 text-[11px] font-semibold text-white", style:{height:"18px"}}, t0); };   // padrao-ok: faixa de seção do menu do filtro (18 px), igual às faixas da janela Lançar recebimento
  var menu = e("div",{ref:ref, role:"dialog", "aria-label":"Filtro da coluna "+c.t, onPointerDown:function(ev){ ev.stopPropagation(); }, style:pos ? {top:pos.top, left:pos.left, background:"#1b3463", borderColor:"var(--bloco-titulo)"} : {visibility:"hidden"}, className:"fixed z-50 flex "+(fina ? "w-64" : "w-72")+" max-h-[calc(100vh-1rem)] overflow-y-auto flex-col rounded-md border-2 pb-1 text-left font-normal normal-case tracking-normal text-white shadow-xl"},
    tituloF("Filtro · "+c.t),
    faixaF("Ordenar"),
    e("button",{type:"button", className:item+(p.ordem && p.ordem.dir===1 ? " text-primary" : ""), onClick:function(){ p.aoOrdenar(1); }}, "Ordenar de A a Z"),
    e("button",{type:"button", className:item+(p.ordem && p.ordem.dir===-1 ? " text-primary" : ""), onClick:function(){ p.aoOrdenar(-1); }}, "Ordenar de Z a A"),
    p.ordem && e("button",{type:"button", className:item, onClick:function(){ p.aoOrdenar(0); }}, "Tirar a ordenação"),
    faixaF(c.data ? "Datas" : "Buscar"),
    c.data ? e(ArvoreData,{col:c, valores:todos, filtro:marc, aoFiltrar:p.aoFiltrar}) : e("div",{className:"px-3 py-1"}, e("input",{type:"search", autoFocus:true, value:busca, placeholder:"Buscar", onChange:function(ev){ setBusca(ev.target.value); }, onKeyDown:function(ev){ if(ev.key==="Enter"){ ev.preventDefault(); if(busca) p.aoFiltrar(vis.length===todos.length ? null : new Set(vis)); if(p.aoFechar) p.aoFechar(); } }, className:(fina ? "h-6 text-[11px]" : "h-8 text-[13px]")+" w-full rounded-md border border-white/40 bg-white/10 px-2.5 text-white outline-none placeholder:text-white/70 focus-visible:ring-2 focus-visible:ring-white"})),   // padrao-ok: busca do menu fino (24 px)
    !c.data && e("div",{className:item+" justify-between border-y border-white/25 bg-white/10"}, e("span",{className:"flex gap-3"}, e("button",{type:"button", onClick:selTudo, className:"whitespace-nowrap font-semibold text-white underline hover:text-primary"}, "Selecionar tudo"), e("button",{type:"button", onClick:desTudo, className:"whitespace-nowrap font-semibold text-white underline hover:text-primary"}, "Desmarcar tudo")), e("span",{className:"whitespace-nowrap text-[11px]"}, vis.length+(vis.length===1 ? " valor" : " valores"))),
    !c.data && e("div",{className:"max-h-64 overflow-y-auto"},
      vis.slice(0, LIMITE_LISTA).map(function(v){ return e("label",{key:String(v), className:item+" cursor-pointer border-b border-white/20"}, e("input",{type:"checkbox", checked:!marc || marc.has(v), onChange:function(){ alterna(v); }, className:"size-4 shrink-0 accent-[#E8B84B]"}), e("span",{className:"whitespace-nowrap"}, texto(v, c))); }),
      vis.length>LIMITE_LISTA && e("div",{className:"px-3 py-1 text-[11px] text-white"}, "Mostrando "+LIMITE_LISTA+" de "+vis.length+". Use a busca para achar o resto."),
      !vis.length && e("div",{className:"px-3 py-1 text-[11px] text-white"}, "Nada encontrado.")),
    marc && e("div",{className:"mt-1 border-t border-white/25 pt-1"}, e("button",{type:"button", className:item, onClick:function(){ p.aoFiltrar(null); }}, "Limpar o filtro desta coluna")));
  return e("span",{ref:anc, className:"hidden"}, createPortal(menu, document.body));
}

// bordas das colunas travadas (Contas bancárias, 12/11/2026): as linhas BRANCAS de 3 px são peças dentro da célula, por CIMA das linhas da grade (nenhuma linha passa por cima delas); só a linha fininha de separação fica como sombra.
// cols[].bordaGrossa = linha branca do lado de dentro; cols[].bordaFora = "esq" | "dir" = linha branca do lado de fora; o cabeçalho das colunas travadas ganha a linha branca de cima.
function sombraFixa(c, lado){ if(c.bordaGrossa || c.moldura) return "none"; return lado==="esq" ? "inset -1px 0 0 rgba(255,255,255,.3)" : "inset 1px 0 0 rgba(255,255,255,.3)"; }
function bordasFixas(c, topo){ var o = [], t0 = topo ? 0 : -1, b = function(k, st){ o.push(e("span",{key:k, "aria-hidden":true, className:"pointer-events-none absolute z-20 bg-white", style:st})); };
  if(c.fixa && c.bordaGrossa) b("ie", {top:t0, bottom:-1, right:0, width:3});
  if(c.fixa && c.bordaFora==="esq") b("fe", {top:t0, bottom:-1, left:0, width:3});
  if(c.fixaDir!==undefined && c.bordaGrossa) b("id", {top:t0, bottom:-1, left:0, width:3});
  if(c.fixaDir!==undefined && c.bordaFora==="dir") b("fd", {top:t0, bottom:-1, right:0, width:3});
  if(c.moldura){ b("ml", {top:t0, bottom:-1, left:0, width:3}); b("mr", {top:t0, bottom:-1, right:0, width:3}); }   // moldura = linha branca só em volta desta coluna (Saldos das contas: o dia atual, 18/11/2026)
  if(topo && (c.moldura || ((c.fixa || c.fixaDir!==undefined) && !c.semTopo))) b("tp", {top:0, left:0, right:0, height:3});
  return o; }

function TabelaPlanilha(p){
  var escura = !p.dourada;   // layout D por padrão (11/11/2026)
  var sf = useState(p.filtroInicial || {}), filtros = sf[0], setFiltros = sf[1];
  var so = useState(p.ordemInicial || null), ordem = so[0], setOrdem = so[1];   // {k, dir}; ordemInicial/aoMudarOrdem/aoMudarFiltros (06/12/2026): quem remonta a tabela (ir e voltar entre telas) guarda e devolve a ordem e os filtros de coluna
  useEffect(function(){ if(p.aoMudarOrdem) p.aoMudarOrdem(ordem); }, [ordem]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ if(p.aoMudarFiltros) p.aoMudarFiltros(filtros); }, [filtros]);   // eslint-disable-line react-hooks/exhaustive-deps
  var spg = useState(1), pag = spg[0], setPag = spg[1];
  // 04/12/2026 (Preferências › Listagem), tudo opcional e só para quem pede:
  // cabFixo: "22px" = altura de cada linha do cabeçalho; com alturaMax, as barras de grupo (cabAcima) e os títulos ficam TODOS presos no topo, um embaixo do outro. Barra com fixa:true também fica presa à esquerda.
  // cabAcima[][].aoClicar / .ativo / .dica = a barra do grupo vira botão (abre o resumo do grupo; não ordena nem filtra).
  // rolagemContinua (com limite): sem rodapé "Mostrar mais"; o próximo lote entra sozinho perto do fim da rolagem. chaveLote: mudou = volta ao primeiro lote e ao topo.
  // preencher: a grade continua até o fim da área com linhas vazias (sem dado; não são registros).
  var svz = useState(0), nVazias = svz[0], setVazias = svz[1], sentRef = useRef(null), maisRef = useRef(false), pediuRef = useRef(-1), nVisRef = useRef(0);
  var sdr = useState(null), levando = sdr[0], setLevando = sdr[1], sal = useState(null), alvoDrop = sal[0], setAlvoDrop = sal[1];   // mover coluna: qual está sendo levada e sobre qual está passando
  var sa = useState(null), aberto = sa[0], setAberto = sa[1], sdt = useState({}), detAbertos = sdt[0], setDetAbertos = sdt[1];
  // MODO CELULAR (17/11/2026, Marcus: "a tela não pode ficar jogando para o lado no celular"): abaixo de 640 px cada linha vira um CARTÃO (sem rolar para o lado). semCartoes: true = mantém a tabela.
  var scel = useState(function(){ return typeof window!=="undefined" && !!window.matchMedia && window.matchMedia("(max-width: 639px)").matches; }), celular = scel[0] && !p.semCartoes, setCelular = scel[1];
  // 02/12/2026 (Listagens): coluna com soCelular só aparece no cartão do celular (no computador o dado vai na linhaAntes)
  if(!celular && p.cols.some(function(c){ return c.soCelular; })) p = Object.assign({}, p, {cols:p.cols.filter(function(c){ return !c.soCelular; })});
  useEffect(function(){ if(!window.matchMedia) return undefined; var mq = window.matchMedia("(max-width: 639px)"), f = function(){ setCelular(mq.matches); }; f(); if(mq.addEventListener) mq.addEventListener("change", f); else mq.addListener(f); return function(){ if(mq.removeEventListener) mq.removeEventListener("change", f); else mq.removeListener(f); }; }, [setCelular]);
  var raiz = useRef(null), wrapRef = useRef(null), arr = useRef({on:false, moveu:false, x:0, l:0});
  var desce = function(ev){ if(ev.button!==0) return; if(ev.target.closest && ev.target.closest("input, select, textarea, label, button, a, [role=dialog]")) return; var w = wrapRef.current; if(!w || w.scrollWidth<=w.clientWidth+4) return; arr.current = {on:true, moveu:false, x:ev.clientX, l:w.scrollLeft}; w.setAttribute("data-arrastando", "1"); document.body.style.userSelect = "none"; ev.stopPropagation(); };
  // mãozinha de arrastar SÓ quando a tabela rola para o lado (Marcus, 16/11/2026: "isso é só quando o negócio rola, senão não tem nada a ver")
  var maoSoSeRola = function(ev){ var w = wrapRef.current; if(!w || arr.current.on || p.maozinha || p.semMao) return; var rola = w.scrollWidth>w.clientWidth+4, sobre = ev.type==="mousemove" && ev.target.closest && ev.target.closest("input, select, textarea, label, button, a"); w.style.cursor = (rola && !sobre && ev.type==="mousemove") ? "grab" : ""; };
  var clicou = function(ev){ if(arr.current.moveu){ ev.preventDefault(); ev.stopPropagation(); arr.current.moveu = false; } };
  useEffect(function(){
    var mv = function(ev){ var a = arr.current; if(!a.on || !wrapRef.current) return; var dx = ev.clientX-a.x; if(!a.moveu && Math.abs(dx)<4) return; if(!a.moveu){ a.moveu = true; wrapRef.current.style.cursor = "grabbing"; document.body.style.userSelect = "none"; } wrapRef.current.scrollLeft = a.l-dx; };
    var up = function(){ var a = arr.current; if(!a.on) return; a.on = false; if(wrapRef.current){ wrapRef.current.style.cursor = ""; wrapRef.current.removeAttribute("data-arrastando"); } document.body.style.userSelect = ""; };
    window.addEventListener("mousemove", mv); window.addEventListener("mouseup", up);
    return function(){ window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); };
  }, []);
  useEffect(function(){ var fecha = function(ev){ if(raiz.current && !raiz.current.contains(ev.target) && !(ev.target.closest && ev.target.closest("[role=dialog]"))) setAberto(null); }; document.addEventListener("pointerdown", fecha); return function(){ document.removeEventListener("pointerdown", fecha); }; }, []);
  var valores = useMemo(function(){ var r = {}; p.cols.forEach(function(c){ if(c.k!==String(aberto).split("@").pop()) return; var m = new Map(); p.linhas.forEach(function(l){ var v = vazio(l[c.k]) ? "" : l[c.k]; m.set(v, true); }); r[c.k] = Array.from(m.keys()).sort(function(a, b){ return CMP.compare(String(a), String(b)); }); }); return r; }, [p.linhas, p.cols, aberto]);
  var linhas = useMemo(function(){
    var l = p.linhas.filter(function(x){ return p.cols.every(function(c){ var f = filtros[c.k]; return !f || f.has(vazio(x[c.k]) ? "" : x[c.k]); }); });
    var ks = []; if(p.agrupar) ks.push({k:p.agrupar, dir:1}); if(ordem && ordem.k!==p.agrupar) ks.push(ordem); else if(ordem && p.agrupar) ks[0].dir = ordem.dir;
    if(ks.length) l = l.slice().sort(function(a, b){ for(var i=0;i<ks.length;i++){ var r = CMP.compare(String(a[ks[i].k] ?? ""), String(b[ks[i].k] ?? "")); if(r) return r*ks[i].dir; } return 0; });
    return l;
  }, [p.linhas, p.cols, filtros, ordem, p.agrupar]);
  useEffect(function(){ setPag(1); pediuRef.current = -1; if(p.rolagemContinua && wrapRef.current) wrapRef.current.scrollTop = 0; }, [filtros, ordem, p.chaveLote]);   // eslint-disable-line react-hooks/exhaustive-deps -- só filtro, ordem ou lote novo reiniciam
  var pagOn = !!(p.paginas && p.limite), nPag = pagOn ? Math.max(1, Math.ceil(linhas.length/p.limite)) : 1, pagAtual = Math.min(pag, nPag);
  var lim = (p.limite && !pagOn) ? p.limite*pag : 0, agrupado = !!(lim && p.agrupar && p.grupoAberto), vis = linhas, temMais = false;
  if(agrupado){   // com grupos, o limite vale POR GRUPO aberto (senão o primeiro grupo comia todas as linhas); grupo fechado entra com UMA linha, só para desenhar o título
    var cont = {}, visto = {}; vis = [];
    linhas.forEach(function(l){ var g = l[p.agrupar]; if(!p.grupoAberto(g)){ if(!visto[g]){ visto[g] = 1; vis.push(l); } return; } cont[g] = (cont[g] || 0)+1; if(cont[g]<=lim) vis.push(l); else temMais = true; });
  } else if(lim && linhas.length>lim){ vis = linhas.slice(0, lim); temMais = true; }
  if(pagOn && !agrupado) vis = linhas.slice((pagAtual-1)*p.limite, pagAtual*p.limite);
  useEffect(function(){ if(p.onFiltradas) p.onFiltradas(linhas); }, [linhas]);   // eslint-disable-line react-hooks/exhaustive-deps
  maisRef.current = !!(p.rolagemContinua && temMais); nVisRef.current = vis.length;
  var nVis = vis.length;
  useEffect(function(){   // rolagem contínua: pede o próximo lote UMA vez por tamanho de lista (sem repetir nem pular: a lista sempre começa da primeira linha)
    if(!p.rolagemContinua) return undefined;
    var w = wrapRef.current, pede = function(){ if(!maisRef.current || pediuRef.current===nVisRef.current) return; pediuRef.current = nVisRef.current; setPag(function(n){ return n+1; }); };
    var perto = function(){ if(w && w.scrollTop+w.clientHeight>=w.scrollHeight-600) pede(); };
    var io = null, s0 = sentRef.current;
    if(s0 && typeof IntersectionObserver!=="undefined"){ io = new IntersectionObserver(function(es){ if(es.some(function(x){ return x.isIntersecting; })) pede(); }); io.observe(s0); }
    if(w) w.addEventListener("scroll", perto, {passive:true});
    perto();
    return function(){ if(w) w.removeEventListener("scroll", perto); if(io) io.disconnect(); };
  }, [p.rolagemContinua, celular, nVis, temMais, setPag]);
  useEffect(function(){   // preencher: quantas linhas vazias cabem entre a última linha e o fim da área
    if(!p.preencher) return undefined;
    var w = wrapRef.current; if(!w) return undefined;
    var mede = function(){ var tb = w.querySelector("table"); if(!tb) return; var vz = tb.querySelectorAll("tr[data-vazia]"), ref = vz[0] || tb.querySelector("tbody tr"), hl = ref ? ref.offsetHeight : 0; if(!hl) return;
      var n = maisRef.current ? 0 : Math.max(0, Math.min(200, Math.floor((w.clientHeight-(tb.offsetHeight-vz.length*hl)-1)/hl)));
      setVazias(function(a){ return a===n ? a : n; }); };
    mede(); var ro = typeof ResizeObserver!=="undefined" ? new ResizeObserver(mede) : null; if(ro) ro.observe(w);
    return function(){ if(ro) ro.disconnect(); };
  }, [p.preencher, celular, nVis, temMais, nVazias, setVazias]);
  var topoCab = (p.cabFixo && p.cabAcima && p.cabAcima.length) ? "calc("+p.cabFixo+" * "+p.cabAcima.length+")" : 0;   // os títulos ficam presos logo abaixo das barras de grupo
  // linha branca de BAIXO dos blocos travados (fecha o contorno): largura = soma das larguras (rem) das colunas travadas de cada lado
  var remDe = function(w){ var m = /^([\d.]+)rem$/.exec(String(w||"")); return m ? Number(m[1]) : 0; };
  var wEsq = p.cols.filter(function(c){ return c.fixa && !c.semTopo; }).reduce(function(s2, c){ return s2+remDe(c.w); }, 0), wDir = p.cols.filter(function(c){ return c.fixaDir!==undefined && !c.semTopo && !c.moldura; }).reduce(function(s2, c){ return s2+remDe(c.w); }, 0);
  var barrasMoldura = p.cols.filter(function(c){ return c.moldura && c.fixaDir!==undefined; }).map(function(c){ return e("span",{key:"bm"+c.k, "aria-hidden":true, className:"pointer-events-none absolute bottom-0 z-30 h-[3px] bg-white", style:{right:(c.fixaDir==="0" ? "0" : "calc("+c.fixaDir+")"), width:c.w}}); });
  var barrasBase = barrasMoldura.concat([wEsq>0 && e("span",{key:"be", "aria-hidden":true, className:"pointer-events-none absolute bottom-0 left-0 z-30 h-[3px] bg-white", style:{width:wEsq+"rem"}}), wDir>0 && e("span",{key:"bd", "aria-hidden":true, className:"pointer-events-none absolute bottom-0 right-0 z-30 h-[3px] bg-white", style:{width:wDir+"rem"}})]);
  var centro = true, cel = " text-center";   // 02/11/2026 (Marcus): toda tabela centralizada, sem linhas verticais
  var nFiltros = Object.keys(filtros).filter(function(k){ return filtros[k]; }).length;
  var ncols = p.cols.length, corpo = [], ultimo, topo = [], base = [], sep = !!(p.cabSoAberto && agrupado);   // sep: TODAS as faixas de categoria em cima; a linha de títulos e os códigos das abertas embaixo
  var cabTx = p.semCaixaAlta ? "text-[11px] font-semibold" :"text-[11px] font-semibold uppercase tracking-[.05em]";   // semCaixaAlta: true = títulos das colunas em letra normal, 11 px (Top 50, 17/11/2026, pedido do Marcus)
  // cabAlto (opcional, 07/12/2026, Regras automáticas): chaves das colunas cujo título ocupa TODAS as linhas do cabeçalho (rowspan), sem barra de grupo vazia em cima. Sem ele nada muda.
  var alto = p.cabAlto && p.cabAcima && p.cabAcima.length ? p.cabAlto : null, nAlto = alto ? p.cabAcima.length+1 : 0;
  // 1ª linha do cabeçalho com cabAlto: na ordem das colunas, título alto (rowspan) ou barra de grupo (as barras cobrem só as colunas que não são altas)
  var comAlto = function(lin, barra){ var ths = [].concat(linhaCab("alto", true).props.children), out = [], ai = 0, gi = 0, k = 0;
    while(k<p.cols.length){ if(alto.indexOf(p.cols[k].k)>=0){ out.push(ths[ai++]); k++; continue; } var g = lin[gi]; if(!g) break; out.push(barra(g, gi)); gi++; k += g.span || 1; }
    return out; };
  var linhaCab = function(chave, so){ return e("tr",{key:chave}, p.cols.filter(function(c){ return !alto || (so ? alto.indexOf(c.k)>=0 : alto.indexOf(c.k)<0); }).map(function(c){
          var f = !!filtros[c.k], o = ordem && ordem.k===c.k ? ordem.dir : 0, idm = (p.cabPorGrupo ? chave+"@" : "")+c.k;
          return e("th",{key:c.k, rowSpan:so ? nAlto : undefined, draggable:!!(p.aoMoverColuna && !c.fixa && c.k!=="acao"), "data-arrasto":levando===c.k ? "1" : undefined, "data-alvo":(levando && alvoDrop===c.k && levando!==c.k) ? "1" : undefined,
            onDragStart:(p.aoMoverColuna && !c.fixa) ? function(ev){ ev.dataTransfer.setData("text/plain", c.k); ev.dataTransfer.effectAllowed = "move"; setLevando(c.k);
              // figura que acompanha o mouse: bloco SÓLIDO com o nome da coluna (a do navegador é transparente)
              try{ var fig = document.createElement("div"); fig.textContent = c.t; fig.style.cssText = "position:fixed;top:-100px;left:-100px;padding:0 16px;height:32px;line-height:32px;background:#2563eb;color:#fff;font:600 13px Inter,sans-serif;border:2px solid #fff;border-radius:6px;white-space:nowrap"; document.body.appendChild(fig); ev.dataTransfer.setDragImage(fig, 20, 16); setTimeout(function(){ document.body.removeChild(fig); }, 0); }catch(x){} } : undefined,
            onDragEnd:p.aoMoverColuna ? function(){ setLevando(null); setAlvoDrop(null); } : undefined,
            onDragOver:(p.aoMoverColuna && !c.fixa) ? function(ev){ ev.preventDefault(); if(alvoDrop!==c.k) setAlvoDrop(c.k); } : undefined, onDrop:(p.aoMoverColuna && !c.fixa) ? function(ev){ ev.preventDefault(); var de = ev.dataTransfer.getData("text/plain"); setLevando(null); setAlvoDrop(null); if(de) p.aoMoverColuna(de, c.k); } : undefined, style:Object.assign({}, c.corTopo ? {borderTop:"3px solid "+c.corTopo} : {}, c.faixa ? {boxShadow:"inset 0 3px 0 "+c.faixa} : {}, c.corFundo ? {boxShadow:"inset 0 0 0 100px "+c.corFundo} : {}, c.w ? {width:c.w, minWidth:c.w} : {}, p.alturaMax ? {position:"sticky", top:topoCab, zIndex:5} : {}, c.fixaDir!==undefined ? {position:"sticky", right:(c.fixaDir==="0" ? 0 : "calc("+c.fixaDir+")"), zIndex:15, boxShadow:sombraFixa(c, "dir", true), top:(p.alturaMax ? topoCab : undefined)} : {}, c.fixa ? {top:(p.alturaMax ? topoCab : undefined), position:"sticky", left:(typeof c.fixa==="string" && c.fixa!=="0" ? "calc("+c.fixa+" - 1px)" : 0), zIndex:15, boxShadow:sombraFixa(c, "esq", true)} : {}), className:"relative h-[30px] cursor-default border-b border-border bg-transparent p-0 text-center"+(c.pulso ? " pulso-leve" : "")+(p.grade ? (escura ? " border-x border-x-white/15" : " border-x border-x-[#1a1306]/25") : "")+(c.sep ? (escura ? " border-l-2 border-l-[#E8B84B]" : " border-l-2 border-l-[#1a1306]") : "")},
            (p.semFiltro || c.semFiltro) ? e("div",{className:"flex h-[30px] w-full items-center justify-center whitespace-nowrap "+(c.semFiltro ? "px-0.5" : "px-2.5")+" "+cabTx+" "+(escura ? "text-foreground" : "text-[#1a1306]")}, c.t) : e("button",{type:"button", onClick:function(){ setAberto(aberto===idm ? null : idm); }, title:"Filtrar e ordenar "+c.t, className:"flex h-[30px] w-full items-center justify-center gap-1.5 whitespace-nowrap px-2.5 "+cabTx+" cursor-default "+(escura ? "hover:bg-white/10 " : "hover:bg-black/10 ")+(f ? (escura ? "bg-[#E8B84B]/25 text-[#F5E7BE]" : "bg-[#1a1306] text-[#F5E7BE]") : (escura ? "text-foreground" : "text-[#1a1306]"))},
              c.t, o!==0 && e("span",{"aria-hidden":true}, o===1 ? "▲" : "▼"), e("span",{"aria-hidden":true, className:f ? "" : "opacity-60"}, f ? "◆" : "▾")),
            c.acao && e("button",{type:"button", title:c.acao.titulo, "aria-label":c.acao.titulo, onClick:function(ev){ ev.stopPropagation(); c.acao.onClick(); }, className:"absolute right-1 top-1 grid size-6 place-items-center rounded text-[13px] font-bold "+(escura ? "text-foreground hover:bg-white/15" : "text-[#1a1306] hover:bg-black/15")}, c.acao.rotulo),
            aberto===idm && e(MenuColuna,{col:c, fina:p.fina, valores:valores[c.k], filtro:filtros[c.k] || null, ordem:ordem && ordem.k===c.k ? ordem : null,
              aoFechar:function(){ setAberto(null); }, aoFiltrar:function(s){ var n = Object.assign({}, filtros); if(s) n[c.k] = s; else delete n[c.k]; setFiltros(n); },
              aoOrdenar:function(d){ setOrdem(d ? {k:c.k, dir:d} : null); setAberto(null); }}), bordasFixas(c, true));
        })); };
  // mesclar: {por:function(l){...}, cols:["k"...]}: linhas seguidas com o mesmo valor de por juntam a célula dessas colunas numa só (Direcionados, 26/11/2026)
  var mesc = p.mesclar ? (function(){ var ini = [], i0 = 0; vis.forEach(function(l, i){ if(i>0 && p.mesclar.por(l)===p.mesclar.por(vis[i-1])){ ini[i0]++; ini[i] = 0; } else { i0 = i; ini[i] = 1; } }); return ini; })() : null;
  vis.forEach(function(l, i){
    if(p.agrupar && l[p.agrupar]!==ultimo){ ultimo = l[p.agrupar]; var q = 0; for(var j=i;j<vis.length && vis[j][p.agrupar]===ultimo;j++) q++;
      var gl = p.linhaGrupo ? p.linhaGrupo(ultimo, vis.slice(i, i+q), linhas) : null, gv = ultimo;   // 3º argumento (08/12/2026, Kits novos): a lista inteira já filtrada, para contar o grupo mesmo com limite de linhas
      var secG = p.secaoGrupo ? p.secaoGrupo(ultimo, vis, i) : null;   // secaoGrupo(valor, linhas, i) (03/12/2026, Listagens): linha de resumo ANTES do grupo (ex.: a de cada dia); devolve o conteúdo ou null
      if(p.espacoGrupo && i>0) corpo.push(e("tr",{key:"sp"+i, "aria-hidden":true, className:"snap-start"}, e("td",{colSpan:ncols, "data-espaco":"", className:p.espacoGrupo})));   // espacoGrupo (03/12/2026, Listagens): linha de espaço entre um grupo e o outro, em linha própria (os lados do bloco não atravessam o espaço)
      if(secG) corpo.push(e("tr",{key:"sec"+i}, e("td",{colSpan:ncols, "data-secao":"", className:"text-center"}, secG)));
      if(secG && p.espacoGrupo) corpo.push(e("tr",{key:"esp-dia-"+i, "aria-hidden":true, className:"snap-start"}, e("td",{colSpan:ncols, "data-espaco":"", className:p.espacoGrupo})));   // a linha de resumo fica separada da primeira listagem por um espaço, igual entre as listagens
      (sep ? topo : corpo).push(gl ? e("tr",{key:"g"+i, onClick:p.aoGrupo ? function(){ p.aoGrupo(gv); } : undefined, className:p.aoGrupo ? "cursor-pointer hover:brightness-125" : undefined}, e("td",{colSpan:gl.span, style:(p.cols[0] && p.cols[0].fixa) ? {position:"sticky", left:0, zIndex:10, background:"#2a2c33"} : undefined, className:(p.faixaFina ? "h-6 text-[11px] uppercase tracking-[.05em]" : "h-8 text-[13px]")+" whitespace-nowrap border-b border-border "+(escura ? "bg-white/10" : "bg-[#B8862B]/25")+(p.clsGrupo ? " "+p.clsGrupo : "")+" px-2.5 font-semibold"+(p.grupoEsquerda ? " text-left" : cel)}, gl.rotulo), (gl.resto||[]).map(function(x, j){ var ob = x && x.span && x.node!==undefined, sp2 = ob ? x.span : undefined; if(ob) x = x.node; return e("td",{key:j, colSpan:sp2, className:"h-8 whitespace-nowrap border-b border-border "+(escura ? "bg-white/10" : "bg-[#B8862B]/25")+(p.clsGrupo ? " "+p.clsGrupo : "")+" px-2.5 text-[13px] font-semibold tabular-nums"+cel}, x); })) // padrao-ok: linha do grupo com o texto no começo (pedido do Marcus, 03/11/2026, Atendimento interno › Listagens)
        : e("tr",{key:"g"+i}, e("td",{colSpan:ncols, className:"h-8 whitespace-nowrap border-b border-border bg-white/10 px-2.5 text-[13px] font-semibold"+cel}, p.rotuloGrupo ? p.rotuloGrupo(ultimo, q) : texto(ultimo)+" · "+q))); }
    if(p.cabPorGrupo && p.agrupar && (i===0 || l[p.agrupar]!==vis[i-1][p.agrupar])) corpo.push(linhaCab("cab"+i));   // cabPorGrupo (03/12/2026, Listagens): a linha de títulos das colunas se repete dentro de cada bloco, logo abaixo do título do grupo
    if(p.agrupar && p.grupoAberto && !p.grupoAberto(l[p.agrupar])) return;   // grupo fechado: só a linha do grupo aparece
    var chv = p.chave ? l[p.chave] : i, aberta = !!(p.detalhe && (detAbertos[chv]!==undefined ? detAbertos[chv] : (p.detAberto && p.detAberto(l)))), det = aberta ? p.detalhe(l) : null; if(!det) aberta = false;
    var alterna = function(){ if(p.aoSemDetalhe && !p.detalhe(l)){ p.aoSemDetalhe(l); return; } var n = p.detUnico ? {} : Object.assign({}, detAbertos); n[chv] = !aberta; setDetAbertos(n); };
    // linhaAntes(l) = {conteudo, cls, espaco} (02/12/2026, Listagens: a revendedora em cima e o kit dela embaixo, no mesmo bloco): linha inteira antes da linha; espaco = faixa vazia que separa os blocos
    var la = p.linhaAntes ? p.linhaAntes(l) : null;
    if(la && la.espaco) (sep ? base : corpo).push(e("tr",{key:"e"+chv, "aria-hidden":true}, e("td",{colSpan:ncols, "data-espaco":"", className:"h-1.5 border-0 bg-transparent p-0"})));
    if(la) (sep ? base : corpo).push(e("tr",{key:"a"+chv, onClick:p.aoClicar ? function(){ p.aoClicar(l); } : undefined, className:p.aoClicar ? "cursor-pointer hover:brightness-125" : undefined}, e("td",{colSpan:ncols, "data-linha-antes":"", className:la.cls || ""}, la.conteudo)));
    (sep ? base : corpo).push(e("tr",{key:chv, onClick:p.detalhe && !p.semCliqueDetalhe ? alterna : p.aoClicar ? function(){ p.aoClicar(l); } : undefined, "aria-expanded":p.detalhe ? aberta : undefined, className:(((p.detalhe && !p.semCliqueDetalhe) || p.aoClicar) ? ((p.semMao || !(centro || p.soNoTexto)) ? "cursor-pointer" : "cursor-grab")+" hover:bg-white/10"+(aberta ? (escura ? " bg-white/10" : " bg-[#B8862B]/20") : "") : "")+(p.linhaCls ? " "+(p.linhaCls(l) || "") : "")},
      p.cols.map(function(c, ci){ var ms = mesc && p.mesclar.cols.indexOf(c.k)>=0; if(ms && mesc[i]===0) return null; var tx = vazio(l[c.k]) ? "" : (c.fmt ? c.fmt(l[c.k], l) : String(l[c.k])); if(p.detalhe && !p.semCliqueDetalhe && ci===0) tx = (aberta ? "▾ " : "▸ ")+tx; return e("td",{key:c.k, rowSpan:ms ? mesc[i] : undefined, "data-fixa":(c.fixa || c.fixaDir!==undefined) ? "" : undefined, style:Object.assign({}, c.w ? {width:c.w, minWidth:c.w} : {}, c.fixa ? {position:"sticky", left:(typeof c.fixa==="string" && c.fixa!=="0" ? "calc("+c.fixa+" - 1px)" : 0), zIndex:10, background:"var(--bgl,#1c1d21)", boxShadow:sombraFixa(c, "esq")} : {}, c.fixaDir!==undefined ? {position:"sticky", right:(c.fixaDir==="0" ? 0 : "calc("+c.fixaDir+")"), zIndex:10, background:"var(--bgl,#1c1d21)", boxShadow:sombraFixa(c, "dir")} : {}), className:(p.fina ? FINA_TD : "h-8 whitespace-nowrap border-b border-border px-2.5 text-[13px]")+(p.grade ? " border-x !border-white/25" : "")+cel+(c.sep ? " border-l-2 border-l-[#E8B84B]" : "")+(c.cor ? " "+c.cor(l) : "")}, c.max && tx!=="" ? e("span",{title:tx, style:{display:"block", maxWidth:c.max, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", margin:"0 auto"}}, tx) : /* padrao-ok: corte com … só nas colunas que pedem max (Kits novos, Marcus 26/11/2026) */ c.render ? c.render(l[c.k], l, aberta) : (p.soNoTexto && p.aoClicar && tx!=="" ? e("span",{className:"cursor-pointer"}, tx) : tx), bordasFixas(c, false)); })));
    if(aberta) corpo.push(e("tr",{key:"d"+chv}, e("td",{colSpan:ncols, className:"border-b border-border bg-black/25 p-2"}, det)));
  });
  if(sep) corpo = topo.concat(base.length ? [linhaCab("cab")] : [], base);
  var extras = [], clsTd = (p.fina ? FINA_TD : "h-8 whitespace-nowrap border-b border-border px-2.5 text-[13px]")+(p.grade ? " border-x !border-white/25" : "");
  if(p.rolagemContinua && temMais && !celular) extras.push(e("tr",{key:"__mais", ref:sentRef, "data-carregando":"", style:{overflowAnchor:"none"}}, e("td",{colSpan:ncols, className:clsTd+" text-center", style:{background:"var(--bloco-titulo)"}}, e("span",{className:"sticky left-2 float-left"}, "Carregando mais linhas…"))));
  for(var vz = 0; vz<nVazias && p.preencher && !celular; vz++) extras.push(e("tr",{key:"__v"+vz, "aria-hidden":true, "data-vazia":""}, p.cols.map(function(c){ return e("td",{key:c.k, "data-fixa":(c.fixa || c.fixaDir!==undefined) ? "" : undefined, style:Object.assign({}, c.fixa ? {position:"sticky", left:(typeof c.fixa==="string" && c.fixa!=="0" ? "calc("+c.fixa+" - 1px)" : 0), zIndex:10, background:"var(--bgl,#1c1d21)", boxShadow:sombraFixa(c, "esq")} : {}, c.fixaDir!==undefined ? {position:"sticky", right:(c.fixaDir==="0" ? 0 : "calc("+c.fixaDir+")"), zIndex:10, background:"var(--bgl,#1c1d21)", boxShadow:sombraFixa(c, "dir")} : {}), className:clsTd+" text-center"+(c.sep ? " border-l-2 border-l-[#E8B84B]" : "")}); })));
  if(extras.length) corpo = (corpo.length ? corpo : [e("tr",{key:"__vazio"}, e("td",{colSpan:ncols, className:clsTd+" text-center"}, e("span",{className:"sticky left-2 float-left"}, p.vazio || "Nenhum registro.")))]).concat(extras);
  var cartoesEl = null;
  if(celular){
    var lista = [], ult2;
    var conteudo = function(c, l, aberta){ var tx = vazio(l[c.k]) ? "" : (c.fmt ? c.fmt(l[c.k], l) : String(l[c.k])); var r = c.render ? c.render(l[c.k], l, aberta) : tx; return (r===null || r===undefined || r===false || r==="") ? (p.tracoVazio || null) : r; };
    vis.forEach(function(l, i){
      if(p.agrupar && l[p.agrupar]!==ult2){ ult2 = l[p.agrupar]; var q2 = 0; for(var j2=i;j2<vis.length && vis[j2][p.agrupar]===ult2;j2++) q2++;
        var gv2 = ult2, gl2 = p.linhaGrupo ? p.linhaGrupo(ult2, vis.slice(i, i+q2)) : null;
        lista.push(e("div",{key:"g"+i, onClick:p.aoGrupo ? function(){ p.aoGrupo(gv2); } : undefined, className:"border-b border-border bg-white/10 px-2.5 py-1.5 text-center text-[13px] font-semibold"+(p.aoGrupo ? " cursor-pointer" : "")}, gl2 ? gl2.rotulo : (p.rotuloGrupo ? p.rotuloGrupo(ult2, q2) : texto(ult2)+" · "+q2))); }
      if(p.agrupar && p.grupoAberto && !p.grupoAberto(l[p.agrupar])) return;
      var chv2 = p.chave ? l[p.chave] : i, aberta2 = !!(p.detalhe && (detAbertos[chv2]!==undefined ? detAbertos[chv2] : (p.detAberto && p.detAberto(l)))), det2 = aberta2 ? p.detalhe(l) : null; if(!det2) aberta2 = false;
      var alterna2 = function(){ var n2 = p.detUnico ? {} : Object.assign({}, detAbertos); n2[chv2] = !aberta2; setDetAbertos(n2); };
      var itens = p.cols.map(function(c){ return {c:c, v:conteudo(c, l, aberta2)}; }).filter(function(x){ return x.v!==null; });
      var acoes = itens.filter(function(x){ return x.c.k==="acao"; }), dados = itens.filter(function(x){ return x.c.k!=="acao"; }), titulo = dados.find(function(x){ return x.c.titulo; }) || dados[0], resto = dados.filter(function(x){ return x!==titulo; });   // c.titulo: true = a coluna que vira o título do cartão
      lista.push(e("div",{key:chv2, onClick:p.detalhe && !p.semCliqueDetalhe ? alterna2 : p.aoClicar ? function(){ p.aoClicar(l); } : undefined, className:"flex flex-col gap-1.5 border-b border-border px-2.5 py-2"+(((p.detalhe && !p.semCliqueDetalhe) || p.aoClicar) ? " cursor-pointer" : "")+(p.linhaCls ? " "+(p.linhaCls(l) || "") : "")},
        titulo && e("div",{className:"break-words text-center text-[13px] font-bold"+(titulo.c.cor ? " "+titulo.c.cor(l) : "")}, (p.detalhe && !p.semCliqueDetalhe ? (aberta2 ? "▾ " : "▸ ") : ""), titulo.v),
        resto.length>0 && e("div",{className:"grid grid-cols-2 gap-x-3 gap-y-1.5"}, resto.map(function(x){ return e("div",{key:x.c.k, className:"min-w-0 text-center"},
          e("p",{className:"text-[11px] font-semibold text-foreground"}, x.c.tCel || x.c.t),
          e("div",{className:"break-words text-[13px]"+(x.c.cor ? " "+x.c.cor(l) : "")}, x.v)); })),
        acoes.length>0 && e("div",{className:"flex flex-wrap items-center justify-center gap-2"}, acoes.map(function(x){ return e("div",{key:x.c.k}, x.v); }))));
      if(aberta2) lista.push(e("div",{key:"d"+chv2, className:"border-b border-border bg-black/25 p-2"}, det2));
    });
    var colRod = 0, rod = p.totalRodape ? p.totalRodape(linhas).map(function(x){ var t = (p.cols[colRod] || {}).t, junta = x && x.span && x.t!==undefined; colRod += junta ? x.span : 1; return {t:junta ? "" : t, v:junta ? x.t : x}; }).filter(function(x){ return x.v!==null && x.v!==undefined && x.v!=="" && x.v!==false; }) : [];
    cartoesEl = e("div",{className:"overflow-hidden rounded-lg border border-border", style:{background:"#1c1d21"}},
      lista.length ? lista : e("p",{className:"px-2.5 py-2 text-center text-[13px]"}, p.vazio || "Nenhum registro."),
      (p.rolagemContinua && temMais) && e("div",{ref:sentRef, className:"px-2.5 py-1 text-center text-[11px] text-white", style:{background:"var(--bloco-titulo)"}}, "Carregando mais linhas…"),
      rod.length>0 && e("div",{className:"grid grid-cols-2 gap-x-3 gap-y-1.5 border-t-2 border-white/30 bg-white/5 px-2.5 py-2"}, rod.map(function(x, j){ return e("div",{key:j, className:"min-w-0 text-center"}, e("p",{className:"text-[11px] font-semibold uppercase tracking-[.05em] text-foreground"}, x.t), e("div",{className:"break-words text-[13px] font-semibold tabular-nums"}, x.v)); })));
  }
  return e("div",{ref:raiz, className:"flex flex-col gap-2"+(p.cheia ? " h-full" : "")},
    (!p.semContagem || ((nFiltros>0 || ordem) && !p.semLimpar)) && e("div",{className:"flex flex-wrap items-center gap-3 text-[13px]"},
      !p.semContagem && e("span",{className:"font-semibold"}, linhas.length.toLocaleString("pt-BR")+" de "+p.linhas.length.toLocaleString("pt-BR")),
      (nFiltros>0 || ordem) && !p.semLimpar && e("button",{type:"button", onClick:function(){ setFiltros({}); setOrdem(null); }, className:"h-8 rounded-md border border-border bg-card px-3 text-[13px] hover:bg-white/10"}, "Limpar filtros e ordem")),
    celular ? cartoesEl : (    e("div",{className:"relative"+(p.cheia ? " min-h-0 flex-1" : "")}, e("div",{ref:wrapRef, onMouseDown:desce, onClickCapture:clicou, onMouseMove:maoSoSeRola, onMouseLeave:maoSoSeRola, "data-sem-arrastar":"", style:p.cheia ? {height:"100%"} : (p.alturaMax ? {maxHeight:p.alturaMax, overflowY:"auto"} : undefined), className:"overflow-x-auto rounded-lg border border-border"+(p.barraGrossa ? " barra-grossa" : p.barraFina ? " barra-fina" : "")+(p.compacta ? " w-fit max-w-full" : "")+((centro || p.maozinha) ? " cursor-grab [&[data-arrastando]_*]:!cursor-grabbing" : "")},
      e("table",{className:(p.compacta || p.larguraTabela ? "" : "w-full ")+"border-collapse text-[13px]"+(p.cols.some(function(c){ return c.w; }) ? " table-fixed" : ""), style:{width:p.larguraTabela || undefined, height:p.cheia ? "100%" : undefined, background:escura ? "#1c1d21" : "linear-gradient(90deg,#9A6F1E,#E8B84B 48%,#F5E7BE) left "+(p.totalLinha ? 33 : 0)+"px/100% "+(30*(1+(p.cabAcima ? p.cabAcima.length : 0)))+"px no-repeat"}},   // topo dourado: UM degradê do começo ao fim da tabela (02/11/2026)
        (p.larguraTabela || (p.cabPorGrupo && p.agrupar && p.cols.some(function(c){ return c.w; }))) ? e("colgroup",null, p.cols.map(function(c){ return e("col",{key:c.k, style:{width:c.w}}); })) : null,   // larguraTabela: cada coluna com a sua largura (a 1ª linha, a das barras de grupo, não diz a largura das colunas)
        (p.cabPorGrupo && p.agrupar && vis.length) ? null   // cabPorGrupo: sem cabeçalho no topo da tabela (ele fica dentro de cada grupo)
        : (p.cabSoAberto && p.agrupar && p.grupoAberto) ? null  // cabSoAberto: cabeçalho fora do topo: só aparece no corpo, depois dos grupos fechados e antes dos abertos (Marcus, 10/11/2026)
        : e("thead",null, p.totalLinha && e("tr",null, p.totalLinha(linhas).map(function(x, j){ return e("th",{key:j, colSpan:x && x.span ? x.span : 1, className:(p.totalSimples ? "h-8 whitespace-nowrap border-b border-border px-2.5 text-[13px] tabular-nums cursor-grab"+(p.grade ? " border-x !border-white/25" : "") : "h-8 whitespace-nowrap border-b border-border bg-[#4ade80]/15 px-2.5 text-[13px] font-semibold tabular-nums cursor-grab")+cel}, x && x.span ? x.t : x); })), (p.cabAcima || []).map(function(lin, i){ var barra = function(g, j){ var clicaG = g.aoClicar ? function(ev){ ev.stopPropagation(); g.aoClicar(); } : undefined; return e("th",{key:j, colSpan:g.span || 1, onClick:clicaG, title:g.dica || undefined, role:g.aoClicar ? "button" : undefined, tabIndex:g.aoClicar ? 0 : undefined, "aria-expanded":g.aoClicar ? !!g.ativo : undefined, onKeyDown:g.aoClicar ? function(ev){ if(ev.key==="Enter" || ev.key===" "){ ev.preventDefault(); g.aoClicar(); } } : undefined, "data-barra":"", "data-ativo":g.ativo ? "" : undefined, style:Object.assign({}, g.cor ? {boxShadow:"inset 0 0 0 100px "+g.cor} : {}, (p.cabFixo && p.alturaMax) ? {position:"sticky", top:"calc("+p.cabFixo+" * "+i+")", zIndex:(g.fixa ? 16 : 6)} : {}, (p.cabFixo && g.fixa) ? {left:0} : {}), className:(g.aoClicar ? "cursor-pointer hover:brightness-125 " : "")+"h-[30px] whitespace-nowrap border-b px-2.5 text-center "+cabTx+" "+(escura ? "border-white/15 text-foreground" : "border-[#1a1306]/25 text-[#1a1306]")+(g.sep ? (escura ? " border-l-2 border-l-[#E8B84B]" : " border-l-2 border-l-[#1a1306]") : "")}, g.t, g.aoClicar && e("span",{"aria-hidden":true, className:"ml-1"}, g.ativo ? "▾" : "▸")); }; return e("tr",{key:"ca"+i}, i===0 && alto ? comAlto(lin, barra) : lin.map(barra)); }), linhaCab("cab")),
        e("tbody",null,
          p.totalCab && corpo.length>0 && e("tr",{key:"total-cab"}, p.totalCab(linhas).map(function(x, j){ return e("td",{key:j, className:"h-8 whitespace-nowrap border-b-2 border-white/30 bg-white/5 px-2.5 text-[13px] font-semibold tabular-nums"+cel}, x); })),
          corpo.length ? corpo : e("tr",null, e("td",{colSpan:ncols, className:"h-8 px-2.5 text-center text-[13px] text-muted-foreground"}, p.vazio || "Nenhum registro."))),
        p.totalRodape && e("tfoot",null, e("tr",null, p.totalRodape(linhas).map(function(x, j){ var cj = p.cols[j], fx = cj && cj.fixa, junta = x && x.span && x.t!==undefined; return e("td",{key:j, colSpan:junta ? x.span : undefined, style:fx ? {position:"sticky", left:(typeof fx==="string" && fx!=="0" ? "calc("+fx+" - 1px)" : 0), zIndex:25, background:"var(--bloco-colunas,#1c1d21)"} : undefined, className:"h-8 whitespace-nowrap border-t-2 border-white/30 bg-white/5 px-2.5 text-[13px] font-semibold tabular-nums"+(p.alturaMax ? " sticky bottom-0 z-20" : "")+(p.grade ? " border-x border-x-white/15 border-b" : "")+cel}, junta ? x.t : x); }))))), barrasBase)),
    (pagOn && (nPag>1 || p.aoMudarLimite)) && e("div",{className:"flex flex-nowrap items-center justify-between gap-3 whitespace-nowrap px-1 text-[11px]"},   // RODAPÉ SIMPLES, UMA LINHA, PEQUENO (Marcus, 16/11/2026): esquerda = faixa · centro = páginas (só se há mais de uma) · direita = linhas por página. padrao-ok: controles menores a pedido do Marcus
      e("span",{className:"min-w-0 flex-1"}, ((pagAtual-1)*p.limite+1).toLocaleString("pt-BR")+" a "+Math.min(pagAtual*p.limite, linhas.length).toLocaleString("pt-BR")+" de "+linhas.length.toLocaleString("pt-BR")),
      nPag>1 && e("div",{className:"flex items-center gap-1"},
        e("button",{type:"button", disabled:pagAtual<=1, title:"Primeira página", "aria-label":"Primeira página", onClick:function(){ setPag(1); }, className:"grid size-6 place-items-center rounded border border-border text-[11px] hover:bg-white/10 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"}, "«"),
        e("button",{type:"button", disabled:pagAtual<=1, title:"Página anterior", "aria-label":"Página anterior", onClick:function(){ setPag(pagAtual-1); }, className:"grid size-6 place-items-center rounded border border-border text-[11px] hover:bg-white/10 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"}, "‹"),
        /* padrao-ok: campo menor a pedido do Marcus */ e("input",{type:"number", min:1, max:nPag, value:pagAtual, "aria-label":"Página", onChange:function(ev){ var n = Math.round(Number(ev.target.value)); if(n>=1 && n<=nPag) setPag(n); }, className:"h-6 w-10 rounded border border-border bg-card px-1 text-center text-[11px] tabular-nums"}),
        e("span",null, "/ "+nPag.toLocaleString("pt-BR")),
        e("button",{type:"button", disabled:pagAtual>=nPag, title:"Próxima página", "aria-label":"Próxima página", onClick:function(){ setPag(pagAtual+1); }, className:"grid size-6 place-items-center rounded border border-border text-[11px] hover:bg-white/10 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"}, "›"),
        e("button",{type:"button", disabled:pagAtual>=nPag, title:"Última página", "aria-label":"Última página", onClick:function(){ setPag(nPag); }, className:"grid size-6 place-items-center rounded border border-border text-[11px] hover:bg-white/10 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"}, "»")),
      e("div",{className:"flex flex-1 items-center justify-end"},
        /* padrao-ok: campo menor a pedido do Marcus */ p.aoMudarLimite && e("select",{value:p.limite, title:"Linhas por página", "aria-label":"Linhas por página", onChange:function(ev){ setPag(1); p.aoMudarLimite(Number(ev.target.value)); }, className:"h-6 w-16 rounded border border-border bg-card px-1 text-[11px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary"}, (p.opcoesLimite || [50, 100, 200, 500]).map(function(n0){ return e("option",{key:n0, value:n0}, n0); })))),
    (lim>0 && temMais && !p.rolagemContinua) && e("div",{className:"flex flex-wrap items-center justify-center gap-3 text-[13px]"},
      e("span",null, agrupado ? "Mostrando "+lim.toLocaleString("pt-BR")+" linhas em cada grupo aberto" : "Mostrando "+vis.length.toLocaleString("pt-BR")+" de "+linhas.length.toLocaleString("pt-BR")),
      e("button",{type:"button", onClick:function(){ setPag(pag+1); }, className:"h-[30px] whitespace-nowrap rounded-md border border-white/60 bg-white/10 px-2.5 text-[11px] font-semibold text-white hover:bg-white/25"}, "Mostrar mais "+p.limite.toLocaleString("pt-BR"))));
}
export { TabelaPlanilha };
