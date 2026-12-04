// Sorelly Admin · montagem — pages/preferencias-kit/moldura.js
// Moldura única das abas de Preferências (Listagem e Configurações; os Relatórios viraram resumos dentro da Listagem em 04/12/2026), 03/12/2026 (Marcus: "padronização definitiva do módulo Preferências").
// Mesmo desenho do Consolidado e das Listagens (pages/Painel.js): bloco azul com título à esquerda e ações à direita, linha de origem dos dados, abas na largura toda,
// barra de filtros em forma de tabela e, embaixo, o conteúdo. Os filtros (Busca, Estado, Cidade, Situação, Fonte e Período) valem para Listagem e Relatórios.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { Pagina } from "@/apps/montagem/components/padrao";
import { BarraTabela, BuscaMini, CLS_FINA_ESPACO, PAGINA_CHEIA } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { FichaJanela, SelConsolidado, TAB_PAL, celulaBarra } from "@/apps/montagem/components/visual-consolidado";
import { e } from "@/shared/react";

// botão do topo, do mesmo tamanho do menu suspenso do Consolidado (18 px, 10 px, peso regular)
var BTN_TOPO = "inline-flex h-[18px] items-center justify-center whitespace-nowrap rounded border border-white/25 bg-white/10 px-1.5 text-[10px] font-normal normal-case text-white hover:bg-white/20 max-md:h-7 max-md:text-[11px]";   // padrao-ok: no celular o botão sobe para 28 px (alvo de toque; pedido do Marcus, 03/12/2026)
var F0 = {busca:"", estado:"", cidade:"", situacao:"", fonte:"", desde:"", ate:"", rep:""};
var norm = function(t){ return String(t==null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };
var dig = function(t){ return String(t||"").replace(/\D/g, ""); };
var temFiltro = function(f){ return Object.keys(F0).some(function(k){ return !!f[k]; }); };

// uma linha de pkLinhasSistema passa pelos filtros? (mesmos critérios de pkFiltrar, em domain/preferencias-kit.js, e o de representante que a Listagem já tinha)
function passaFiltro(l, f){
  var r = l.rev, q = norm(f.busca), dq = dig(f.busca);
  if(q && !(norm(l.nome).indexOf(q)>=0 || (dq.length>=3 && r && (dig(r.telefone).indexOf(dq)>=0 || dig(r.idExterno || r.id).indexOf(dq)>=0)) || (r && norm(r.cidade).indexOf(q)>=0))) return false;
  if(f.rep && l.rep!==f.rep) return false;
  if(f.estado && !(r && norm(r.estado)===norm(f.estado))) return false;
  if(f.cidade && !(r && norm(r.cidade)===norm(f.cidade))) return false;
  if(f.situacao==="com" && l.situacao==="sem") return false;
  if(f.situacao && ["sem", "pendente", "montado"].indexOf(f.situacao)>=0 && l.situacao!==f.situacao) return false;
  if(f.fonte && l.fonte!==f.fonte) return false;
  var dia = l.atualizadoEm ? String(l.atualizadoEm).slice(0, 10) : "";
  if(f.desde && !(dia && dia>=f.desde)) return false;
  if(f.ate && !(dia && dia<=f.ate)) return false;
  return true;
}

// barra de filtros da Listagem (04/12/2026): Busca, Representante, Estado e Preferências. Cidade, Fonte, Situação do kit e Período saíram de vez (pedido do Marcus).
// reg = {estados}; reps = nomes das representantes; resumo / setResumo = "Resumo geral" que abre e recolhe por cima da tabela
var DA_LISTA = ["busca", "rep", "estado", "situacao"];
function FiltrosPref(p){
  var f = p.f, set = function(k){ return function(v){ var c = Object.assign({}, f); c[k] = v; p.setF(c); }; };
  var ops = function(lista, todos){ return [["", todos]].concat((lista || []).map(function(x){ return [x, x]; })); };
  return e(BarraTabela,null,
    celulaBarra("Busca", e(BuscaMini,{valor:f.busca, aoMudar:set("busca"), rotulo:"Buscar por nome, código, telefone ou cidade", ph:"Nome, código ou telefone", larg:"w-44"})),
    celulaBarra("Representante", e(SelConsolidado,{valor:f.rep, aoMudar:set("rep"), rotulo:"Representante", ops:ops(p.reps, "Todas")})),
    celulaBarra("Estado", e(SelConsolidado,{valor:f.estado, aoMudar:set("estado"), rotulo:"Estado", ops:ops(p.reg.estados, "Todos")})),
    celulaBarra("Preferências", e(SelConsolidado,{valor:f.situacao, aoMudar:set("situacao"), rotulo:"Preferências", ops:[["", "Todas"], ["com", "Preencheu"], ["sem", "Sem resposta"]]})),
    p.setResumo && celulaBarra("Resumo geral", e("button",{type:"button", "aria-expanded":!!p.resumo, onClick:function(){ p.setResumo(p.resumo ? null : "geral"); }, className:BTN_TOPO}, p.resumo ? "Recolher" : "Abrir")),
    DA_LISTA.some(function(k){ return !!f[k]; }) && celulaBarra("Filtros", e("button",{type:"button", onClick:function(){ p.setF(F0); }, className:BTN_TOPO}, "Limpar")),
    ladoDireito(p.abasEl));
}

// abas em três células de tabela coladas (Listagem | Relatórios | Configurações), no fim da barra de filtros: a célula inteira clica, borda branca fina, a ativa em azul mais claro (04/12/2026, Marcus).
// São div (não botão) para a barra azul não forçar o tamanho de botão nelas.
function AbasPref(p){
  return e("div",{role:"tablist", className:"flex items-stretch self-stretch border-l border-white/25"}, p.abas.map(function(a){ var on = a[0]===p.aba, ir = function(){ p.onMudar(a[0]); };
    return e("div",{key:a[0], role:"tab", tabIndex:0, "aria-selected":on, onClick:ir, onKeyDown:function(ev){ if(ev.key==="Enter" || ev.key===" "){ ev.preventDefault(); ir(); } },
      className:"flex min-w-[84px] cursor-pointer select-none items-center justify-center whitespace-nowrap border-r border-white/25 px-3 text-[10px] text-white max-md:min-h-7 "+(on ? "bg-[#3F72C0] font-bold" : "bg-transparent font-normal hover:bg-white/10")}, a[1]); }));
}
// lado direito da barra: empurra as abas para o fim da linha
var ladoDireito = function(el){ return el && e("div",{className:"ml-auto flex items-stretch"}, el); };

// escolha entre poucas seções (Configurações: Formulário do app | Importar): botões de 18 px, o ativo em azul com borda branca
function SegMini(p){
  return e("div",{role:"group", className:"flex items-center gap-1"}, p.ops.map(function(o){ var on = o[0]===p.valor;
    return e("button",{key:o[0], type:"button", "aria-pressed":on, onClick:function(){ p.aoMudar(o[0]); }, className:"inline-flex h-[18px] items-center whitespace-nowrap rounded border px-2 text-[10px] font-normal text-white max-md:h-7 "+(on ? "border-white bg-[#2d5190] [&:not(:disabled)]:!border-white [&:not(:disabled)]:!bg-[#2d5190]" : "border-white/25 bg-white/10 hover:bg-white/20")}, o[1]); }));   // padrao-ok: 28 px no celular (alvo de toque; 03/12/2026)
}

// moldura: acoes = botões do canto direito do título; info = origem dos dados (só no celular, em faixa azul; no PC vai no título); filtros = barra de filtros com as abas; children = conteúdo
function MolduraPref(p){
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    e("div",{className:"flex min-h-0 flex-1 flex-col [&_section]:!rounded-none [&_section]:!border [&_section]:!border-white/30 [&_section:not(:first-child)]:!-mt-px [&_.rounded-lg]:!rounded-none"},
      e(BlocoPainel,{titulo:"Preferências", compacto:true, tituloEsq:true, dir:p.acoes},
        p.info && e("p",{className:"border-b border-white/25 bg-[var(--bloco-titulo)] px-3 py-0.5 text-left text-[10px] font-normal text-white md:hidden"}, p.info),
        p.filtros),
      e(BlocoPainel,{titulo:"Conteúdo", compacto:true, semBarra:true}, p.children)));
}

// janela de consulta e edição do módulo: a ficha do Consolidado (FichaJanela). colunas = blocos lado a lado; rodape = botões embaixo
function JanelaPref(p){
  return e(FichaJanela,{t:p.t, dir:p.sub && e("span",{className:"text-[10px] font-normal"}, p.sub), fechar:p.fechar, largo:true, colunas:[
    e("div",{key:"g", className:"grid items-start gap-1 p-1", style:{gridTemplateColumns:"repeat(auto-fit, minmax(min(100%, 18rem), 1fr))"}}, p.colunas),
    p.rodape && e("div",{key:"r", className:"flex flex-wrap items-center justify-center gap-1.5 border-t border-white/[.38] bg-[#2D5190] px-2 py-1"}, p.rodape)]});
}

// zoom das tabelas (0,85 como nas Listagens; no celular 1) e rolagem por dentro até o fim da janela (só no PC; no celular a página rola)
var zoomTabela = function(){ return typeof window!=="undefined" && window.innerWidth<768 ? 1 : 0.85; };
function refRolagem(el){
  if(!el) return;
  var aj = function(){ if(window.innerWidth<768){ el.style.height = ""; return; } el.style.height = Math.max(160, Math.floor(window.innerHeight-el.getBoundingClientRect().top-2))+"px"; };
  aj(); setTimeout(aj, 150);
  if(!el.__aj){ el.__aj = aj; window.addEventListener("resize", function(){ if(el.__aj) el.__aj(); }); } else el.__aj = aj;
}

// tabela fina do padrão (linha de 22 px, zoom como nas Listagens)
function TabFina(p){
  return e("div",{style:{"--lh":"22px", zoom:zoomTabela()}, className:CLS_FINA_ESPACO+TAB_PAL+" [&_tr]:!cursor-default [&_td]:!cursor-default"},
    e(TabelaPlanilha,Object.assign({fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true}, p)));
}

export { AbasPref, ladoDireito, SegMini, TabFina, zoomTabela, refRolagem, MolduraPref, FiltrosPref, JanelaPref, BTN_TOPO, F0, passaFiltro, temFiltro, norm };
