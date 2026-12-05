// Sorelly Admin · montagem — pages/preferencias-kit/Resumo.js
// Resumos de Preferências DENTRO da Listagem (04/12/2026, Marcus: Listagem e Relatórios viraram uma tela só; a aba Relatórios saiu).
// "Resumo geral" abre pelo botão da barra de filtros; o resumo de UMA categoria abre pela barra azul dela na tabela (Anéis, Colares...).
// A conta é a mesma de antes (pkAnalise, domain/preferencias-kit.js), feita sobre TODAS as revendedoras que passam nos filtros da tabela (não só as que já apareceram na rolagem).
// Bases, sempre escritas: ativas no filtro = linhas da tabela · preencheram = responderam o formulário · % da opção = sobre quem respondeu a categoria (escolha múltipla passa de 100%).
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { pkAnalise } from "@/apps/montagem/domain/preferencias-kit";
import { BK } from "@/apps/montagem/lib/format";
import { BTN_TOPO, TabFina } from "@/apps/montagem/pages/preferencias-kit/moldura";
import { BarraPct, pct1 } from "@/apps/montagem/pages/preferencias-kit/visual";
import { e, useMemo } from "@/shared/react";

var MIN_BASE = 20;   // menos respostas que isso = base pequena (a leitura da categoria não é segura)
var VERDE = "text-[#4ADE80]", VERMELHO = "text-[#F87171]", AMARELO = "text-[#FBBF24]";
var NADA = "—";
var parte = function(n, base){ return base ? pct1(n/base*100) : NADA; };
var metais = function(rg){ return rg ? pct1(rg.ouro)+" / "+pct1(rg.prata) : NADA; };
var UNICA = {vende:1, metal:1};   // perguntas de uma resposta só (as outras são de escolha múltipla)

// detalhe de uma categoria: uma tabela por pergunta, com quantas escolheram cada opção e a divisão de metal
function DetalheCategoria(p){
  var c = p.c;
  return e("div",{className:"flex flex-col gap-px bg-[var(--bloco-titulo)] p-px"}, c.campos.map(function(cp){
    var metal = cp.opcoes.some(function(o){ return o.metais; }), nao = cp.opcoes.some(function(o){ return o.naoVende>0; });
    var linhas = cp.opcoes.map(function(o){
      var m = function(n){ var x = (o.metais||[]).find(function(z){ return z.value===n; }); return x ? pct1(x.pct) : NADA; };
      return {opcao:o.value, total:o.total, pctTxt:pct1(o.pct), pct:o.pct, ouro:m("Ouro"), prata:m("Prata"), ambos:m("Ouro + Prata"), nao:o.naoVende ? String(o.naoVende) : NADA};
    });
    var cols = [{k:"opcao", t:"Opção"}, {k:"total", t:"Revendedoras"}, {k:"pctTxt", t:"De quem respondeu a categoria"}, {k:"barra", t:"Proporção", semFiltro:true, render:function(_, l){ return e("div",{className:"mx-auto w-24"}, e(BarraPct,{pct:l.pct, rot:l.opcao+": "+l.pctTxt})); }}]
      .concat(metal ? [{k:"ouro", t:"Ouro"}, {k:"prata", t:"Prata"}, {k:"ambos", t:"Ouro + prata"}] : [], nao ? [{k:"nao", t:"Não vendem"}] : []);
    return e("div",{key:cp.key, className:"flex flex-col"},
      e("div",{className:"border-b border-white/25 bg-[var(--bloco-titulo)] px-2 text-center text-[10px] font-bold leading-[18px] text-white"}, c.title+" · "+cp.label+" · base: "+c.total+(UNICA[cp.key] ? "" : " · escolha múltipla (a soma passa de 100%)")),
      e(TabFina,{chave:"opcao", cols:cols, linhas:linhas}));
  }));
}

// p.topo = altura do cabeçalho da tabela (px) · p.s = estado com as revendedoras do app · p.linhas = linhas da tabela depois de TODOS os filtros · p.resumo = "geral" ou a chave da categoria · p.abrir(chave|null) · p.dinheiro
function PainelResumo(p){
  var s = p.s, linhas = p.linhas, alvo = p.resumo;
  var an = useMemo(function(){
    var revs = [], visto = {};
    linhas.forEach(function(l){ var r = l.rev; if(r && !visto[r.id]){ visto[r.id] = 1; revs.push(r); } });
    return pkAnalise(Object.assign({}, s, {pk:Object.assign({}, s.pk, {revendedoras:revs})}), {});
  }, [linhas, s]);
  var total = linhas.length, com = linhas.filter(function(l){ return l.preenchido; }).length, sem = total-com;
  var cat = alvo!=="geral" ? an.categorias.find(function(c){ return c.key===alvo; }) : null;
  var media = function(lista){ var v = lista.map(function(l){ return l.vApp; }).filter(function(x){ return typeof x==="number"; }); return v.length ? {m:v.reduce(function(a, b){ return a+b; }, 0)/v.length, n:v.length} : null; };
  var linhaVenda = function(rot, lista){ var m = media(lista); return {ind:rot, val:m ? BK(m.m) : NADA, base:m ? m.n.toLocaleString("pt-BR")+" com venda lida no app" : "Sem venda lida no app"}; };
  var corpo;
  if(cat){
    var respC = cat.total, vende = (cat.campos.find(function(cp){ return cp.key==="vende"; }) || {opcoes:[]}).opcoes;
    var qt = function(v){ var o = vende.find(function(x){ return x.value===v; }); return o ? String(o.total) : NADA; };
    corpo = [
      e(TabFina,{key:"b", chave:"k", semFiltro:true, cols:[{k:"ativas", t:"Ativas no filtro"}, {k:"com", t:"Preencheram o formulário"}, {k:"resp", t:"Responderam esta categoria"}, {k:"semR", t:"Sem resposta nesta categoria"}, {k:"vendem", t:"Vendem"}, {k:"nao", t:"Não vendem"}, {k:"metal", t:"Ouro / Prata"},
        {k:"base", t:"Base", cor:function(l){ return l.pouca ? AMARELO : VERDE; }}],
        linhas:[{k:"1", ativas:total, com:com, resp:respC, semR:total-respC, vendem:qt("Vende"), nao:qt("Não vende"), metal:metais(cat.resumoGeral), pouca:respC<MIN_BASE, base:respC<MIN_BASE ? "Poucas respostas (menos de "+MIN_BASE+")" : "Suficiente"}]}),
      cat.campos.length ? e(DetalheCategoria,{key:"d", c:cat}) : null];
  } else {
    var geral = [
      {ind:"Revendedoras com kit ativo no filtro", val:total.toLocaleString("pt-BR"), base:NADA},
      {ind:"Preencheram as preferências", val:com.toLocaleString("pt-BR"), base:parte(com, total)+" das ativas no filtro", cor:VERDE},
      {ind:"Sem resposta", val:sem.toLocaleString("pt-BR"), base:parte(sem, total)+" das ativas no filtro", cor:sem ? VERMELHO : ""},
      {ind:"Ouro / Prata (média de quem informou)", val:metais(an.resumoGeral), base:"Quem preencheu"}]
      .concat(p.dinheiro ? [linhaVenda("Venda no app (média) de quem preencheu", linhas.filter(function(l){ return l.preenchido; })), linhaVenda("Venda no app (média) de quem não respondeu", linhas.filter(function(l){ return !l.preenchido; }))] : []);
    var cats = an.categorias.filter(function(c){ return c.type!=="observacoes" && (c.enabled!==false || c.total>0); }).map(function(c){
      var vd = (c.campos.find(function(cp){ return cp.key==="vende"; }) || {opcoes:[]}).opcoes, q = function(v){ var o = vd.find(function(x){ return x.value===v; }); return o ? String(o.total) : NADA; };
      var tops = c.campos.filter(function(cp){ return cp.key!=="vende" && cp.opcoes[0] && cp.opcoes[0].total>0; }).map(function(cp){ return (c.campos.length>1 ? cp.label+": " : "")+cp.opcoes[0].value+" ("+pct1(cp.opcoes[0].pct)+")"; });
      return {key:c.key, nome:c.title, resp:c.total, part:parte(c.total, com), semR:total-c.total, vendem:q("Vende"), nao:q("Não vende"), metal:metais(c.resumoGeral), prin:tops.join(" | ") || NADA, pouca:c.total<MIN_BASE, base:c.total<MIN_BASE ? "Poucas respostas" : "Suficiente"};
    });
    corpo = [
      e(BlocoPainel,{key:"g", titulo:"Indicadores", compacto:true}, e(TabFina,{chave:"ind", semFiltro:true, cols:[{k:"ind", t:"Indicador"}, {k:"val", t:"Valor", cor:function(l){ return l.cor || ""; }}, {k:"base", t:"Base"}], linhas:geral})),
      e(BlocoPainel,{key:"c", titulo:"Categorias (clique na linha para abrir a categoria)", compacto:true}, e(TabFina,{chave:"key", aoClicar:function(l){ p.abrir(l.key); }, cols:[{k:"nome", t:"Categoria"}, {k:"resp", t:"Responderam"}, {k:"part", t:"De quem preencheu"}, {k:"semR", t:"Sem resposta"}, {k:"vendem", t:"Vendem"}, {k:"nao", t:"Não vendem"},
        {k:"metal", t:"Ouro / Prata"}, {k:"prin", t:"Mais escolhida"}, {k:"base", t:"Base", cor:function(l){ return l.pouca ? AMARELO : VERDE; }}], linhas:cats}))];
  }
  return e("div",{role:"region", "aria-label":"Resumo das preferências", style:{top:p.topo || 0}, className:"absolute inset-x-0 z-30 flex max-h-[70%] flex-col border-b-2 border-white bg-[#1b3463] shadow-xl"},   // abre ABAIXO do cabeçalho da tabela: as barras das categorias continuam à mão para trocar de resumo
    e("div",{className:"flex shrink-0 items-center justify-between gap-2 border-b border-white/25 bg-[var(--bloco-titulo)] px-2 py-0.5"},
      e("span",{className:"text-[10px] font-bold text-white"}, cat ? "Resumo · "+cat.title : "Resumo geral"),
      e("span",{className:"flex items-center gap-1"},
        cat && e("button",{type:"button", onClick:function(){ p.abrir("geral"); }, className:BTN_TOPO}, "Resumo geral"),
        e("button",{type:"button", onClick:function(){ p.abrir(null); }, className:BTN_TOPO}, "Recolher"))),
    e("div",{className:"min-h-0 flex-1 overflow-y-auto"}, alvo!=="geral" && !cat ? e("p",{className:"px-3 py-2 text-center text-[11px] text-white"}, "Nenhuma resposta nesta categoria com os filtros atuais.") : corpo));
}

export { PainelResumo };
