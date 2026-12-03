// Sorelly Admin · montagem — pages/GarantiaCreditos.js
// Garantia → Créditos (03/11/2026, Marcus): a tela tem UM botão "Lançar crédito" que abre um CARD DOURADO por cima de tudo com: Revendedora (menu suspenso: escreve para filtrar ou rola; DevMaster, revendedoras com kit ativo), Valor do crédito e Observações. O valor sobe sozinho para o acerto no app da representante (ela não digita nada).
// A lista vem de GET /revendedoras?basico=1 (só nome, código, representante e cidade). Sem servidor, usa os nomes que o sistema já conhece.
// Lógica e estado em domain/garantias-rev.js (s.gr.creditos, ação GR credito_add / credito_del / credito_usar).
import { Dinheiro, Pagina } from "@/apps/montagem/components/padrao";
import { Botao, CAMPO, Rotulo } from "@/apps/montagem/components/padrao-fin";
import { nomeDe } from "@/apps/montagem/domain/equipe";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { use } from "@/apps/montagem/state/context";
import { INPUT } from "@/apps/montagem/ui/input";
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { MenuMulti } from "@/apps/montagem/components/padrao-fin";
import { PAGINA_CHEIA, CLS_FINA_ESPACO, BarraTabela, CelulaBarra, CampoMini, BuscaMini, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { SeletorPeriodo, faixaDe } from "@/apps/montagem/pages/ContasPagarLista";   // performance-ok: o mesmo seletor de período de Contas a pagar, importado igual em ContasReceberLista
import { hojeIso, hojeYm } from "@/apps/montagem/domain/financeiro-familiar";
import { e, useEffect, useState } from "@/shared/react";

var IN = INPUT+" h-8! text-[13px]!";
var semAcento = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
var r2 = function(n){ return Math.round((n||0)*100)/100; };
var BR = function(n){ return "R$ "+Number(n||0).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); };
var dataBr = function(iso){ var d = String(iso||"").slice(0, 10).split("-").reverse().join("/"), h = String(iso||"").slice(11, 16); return d+(h ? " "+h : ""); };

// card dourado por cima de tudo: Revendedora (campo que abre um menu suspenso: dá para escrever e filtrar ou rolar) · Valor do crédito · Observações · Lançar
var MAX_MENU = 300;   // o menu rola; a lista inteira (≈2.000) só aparece conforme a pessoa escreve
function CardLancar(p){
  var qs = useState(""), q = qs[0], setQ = qs[1];
  var mn = useState(false), menu = mn[0], setMenu = mn[1];
  var sl = useState(null), escolhida = sl[0], setEscolhida = sl[1];
  var vl = useState(""), valor = vl[0], setValor = vl[1];
  var ob = useState(""), obs = ob[0], setObs = ob[1];
  var nq = semAcento(q).trim();
  var achadas = p.base.filter(function(r){ return !nq || semAcento(r.nome).indexOf(nq)>=0 || String(r.cod||"").indexOf(q.trim())===0; });
  var pode = !!escolhida && Number(valor)>0;
  return e("div",{className:"fixed inset-0 z-50 grid place-items-center bg-black/65 p-3", onClick:p.fechar},
    e("div",{onClick:function(ev){ ev.stopPropagation(); setMenu(false); }, className:"flex w-full max-w-md flex-col gap-3 rounded-2xl p-4 text-center ring-2 ring-[#C9A13B]", style:{background:"linear-gradient(180deg, rgba(201,161,59,.22), rgba(21,21,23,.98) 45%)"}},
      e("div",{className:"relative"}, e("h2",{className:"font-heading text-lg font-bold"}, "Lançar crédito de garantia"),
        e("button",{type:"button", onClick:p.fechar, "aria-label":"Fechar", className:"absolute right-0 top-0 grid size-8 place-items-center rounded-lg bg-muted/50 hover:bg-white/15"}, "×")),
      e("div",{className:"relative min-w-0", onClick:function(ev){ ev.stopPropagation(); }}, e(Rotulo,{t:"Revendedora", id:"gcrev"}),
        e("input",{id:"gcrev", value:escolhida ? escolhida.nome : q, autoComplete:"off", placeholder:"Escreva ou escolha na lista", onClick:function(){ setMenu(true); }, onFocus:function(){ setMenu(true); },
          onChange:function(ev){ setEscolhida(null); setQ(ev.target.value); setMenu(true); }, className:CAMPO+" text-center"}),
        menu && e("div",{className:"absolute left-0 right-0 top-full z-10 mt-1 max-h-52 overflow-y-auto rounded-md border border-border bg-card shadow-xl", role:"listbox"},
          p.carregando && e("p",{className:"px-2 py-2 text-[13px]"}, "Buscando as revendedoras…"),
          !p.carregando && achadas.length===0 && e("p",{className:"px-2 py-2 text-[13px]"}, "Nenhuma revendedora com kit ativo com esse nome."),
          achadas.slice(0, MAX_MENU).map(function(r){
            return e("button",{key:r.cod+"|"+r.nome, type:"button", role:"option", onClick:function(){ setEscolhida(r); setQ(""); setMenu(false); }, className:"flex min-h-8 w-full flex-col items-center justify-center border-b border-white/10 px-2 py-1 text-[13px] hover:bg-white/10"},
              e("b",{className:"font-semibold"}, r.nome), e("span",{className:"text-[11px]"}, [r.representante, r.cidade].filter(Boolean).join(" · "))); }),
          achadas.length>MAX_MENU && e("p",{className:"px-2 py-2 text-[13px]"}, "Escreva mais letras do nome para filtrar."))),
      e("div",{className:"min-w-0"}, e(Rotulo,{t:"Valor do crédito", id:"gcval"}), e(Dinheiro,{value:valor, out:"ponto", label:"Valor do crédito", onChange:setValor, className:"w-full h-8!"})),
      e("div",{className:"min-w-0"}, e(Rotulo,{t:"Observações", id:"gcobs"}), e("input",{id:"gcobs", value:obs, placeholder:"Opcional", onChange:function(ev){ setObs(ev.target.value); }, className:CAMPO+" text-center"})),
      e(Botao,{principal:true, desabilitado:!pode, onClick:function(){ if(pode) p.lancar({revendedora:escolhida.nome, cod:escolhida.cod, valor:Number(valor), obs:obs}); }}, "Lançar crédito")));
}

function AbaGarantiaCreditos(){
  var cx = use(), s = cx.state, creditos = ((s.gr && s.gr.creditos) || []).slice().reverse();
  var lst = useState(null), lista = lst[0], setLista = lst[1];
  var ab = useState(false), aberto = ab[0], setAberto = ab[1];
  var anoAtual = Number(hojeYm().slice(0, 4)), hoje0 = hojeIso();
  var sb = useState(""), busca = sb[0], setBusca = sb[1], ss = useState("todas"), sit = ss[0], setSit = ss[1], sq = useState(""), por = sq[0], setPor = sq[1], sc = useState([]), ocultas = sc[0], setOcultas = sc[1];
  var sp = useState({modo:"meses", filtra:false, atras:false, dDe:hojeYm()+"-01", dAte:hoje0, mDe:hojeYm(), mAte:hojeYm(), aDe:anoAtual, aAte:anoAtual}), per = sp[0], setPerRaw = sp[1];
  var setPer = function(m){ setPerRaw(function(o){ return Object.assign({}, o, m); }); };
  useEffect(function(){ if(!apiAtiva()){ setLista([]); return; } chamar("GET", "/revendedoras?basico=1").then(function(d){ setLista((d && d.itens) || []); }).catch(function(){ setLista([]); }); }, []);
  // sem servidor (ou lista vazia): os nomes que o sistema já conhece (kits do dia e fichas das revendedoras)
  var locais = (function(){ var m = {}; (s.kits||[]).forEach(function(k){ if(k.rev) m[k.rev] = {cod:"", nome:k.rev, representante:""}; }); Object.keys(s.perfisRev||{}).forEach(function(n){ if(!m[n]) m[n] = {cod:"", nome:n, representante:""}; }); return Object.keys(m).map(function(n){ return m[n]; }); })();
  var base = lista && lista.length ? lista : locais;
  var lancar = function(d){ cx.dispatch({type:"GR", op:"credito_add", revendedora:d.revendedora, cod:d.cod, valor:d.valor, obs:d.obs, por:nomeDe(s.usuario)}); setAberto(false); };
  var excluir = function(c){ if(window.confirm("Excluir o crédito de "+c.revendedora+"?")) cx.dispatch({type:"GR", op:"credito_del", id:c.id, por:nomeDe(s.usuario)}); };
  var faixa = faixaDe(per), nb = semAcento(busca).trim();
  var quemLancou = []; creditos.forEach(function(c){ if(c.por && quemLancou.indexOf(c.por)<0) quemLancou.push(c.por); });
  var linhas = creditos.filter(function(c){
    var dia = String(c.em||"").slice(0, 10);
    if(sit==="disp" && c.usado) return false;
    if(sit==="usado" && !c.usado) return false;
    if(por && c.por!==por) return false;
    if(faixa && (dia<faixa[0] || dia>faixa[1])) return false;
    return !nb || semAcento(c.revendedora).indexOf(nb)>=0 || semAcento(c.obs).indexOf(nb)>=0; }).map(function(c){
    return {id:c.id, c:c, em:dataBr(c.em), rev:c.revendedora, valor:Number(c.valor||0), obs:c.obs || "—", por:c.por || "—", sit:c.usado ? "Usado no acerto" : "Disponível"}; });
  var todas = [{k:"em", t:"Lançado em"}, {k:"rev", t:"Revendedora"}, {k:"valor", t:"Crédito", fmt:BR}, {k:"obs", t:"Observação"}, {k:"por", t:"Lançou"}, {k:"sit", t:"Situação", cor:function(l){ return l.c.usado ? "" : "text-green-400"; }}, {k:"acao", t:"Excluir"}];
  var cols = todas.filter(function(c){ return ocultas.indexOf(c.k)<0; }).map(function(c){
    return c.k==="acao" ? {k:"acao", t:"Excluir", render:function(v, l){ return l.c.usado ? "—" : e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); excluir(l.c); }, className:"font-semibold text-red-400 hover:underline"}, "Excluir"); }} : c; });
  var rodape = function(ls){ return cols.map(function(c, j){ return j===0 ? "Total" : c.k==="rev" ? ls.length+(ls.length===1 ? " crédito" : " créditos") : c.k==="valor" ? BR(r2(ls.reduce(function(t, l){ return t+l.valor; }, 0))) : ""; }); };
  return e(Pagina,{className:PAGINA_CHEIA},
    aberto && e(CardLancar,{base:base, carregando:lista===null, fechar:function(){ setAberto(false); }, lancar:lancar}),
    e(BlocoPainel,{titulo:"Créditos de garantia", compacto:true},
      e(BarraTabela,null,
        e("div",{role:"button", tabIndex:0, title:"Lançar um crédito de garantia", onClick:function(){ setAberto(true); }, onKeyDown:function(ev){ if(ev.key==="Enter" || ev.key===" "){ ev.preventDefault(); setAberto(true); } }, className:"flex w-44 min-w-0 cursor-pointer items-center justify-center bg-[#E8B84B] px-3 text-center text-[11px] font-semibold text-[#1a1306] outline-none hover:brightness-110 active:brightness-90 focus-visible:ring-2 focus-visible:ring-white"}, "+ Lançar crédito"),   // padrao-ok: botão dourado do tamanho da busca, a pedido do Marcus (27/11/2026)
        e(CelulaBarra,{rotulo:"Buscar"}, e(BuscaMini,{larg:"w-44", valor:busca, aoMudar:setBusca, ph:"Revendedora ou observação", rotulo:"Buscar nos créditos"})),
        e(CelulaBarra,{rotulo:"Situação"}, e(CampoMini,{valor:sit, aoMudar:setSit, rotulo:"Situação", ops:[["todas", "Todas"], ["disp", "Disponíveis"], ["usado", "Usados no acerto"]]})),
        e(CelulaBarra,{rotulo:"Período"}, e(SeletorPeriodo,{anoAtual:anoAtual, anos:[], carr:{}, per:per, setPer:setPer, comAtraso:false})),
        e(CelulaBarra,{rotulo:"Lançado por"}, e(CampoMini,{valor:por, aoMudar:setPor, rotulo:"Lançado por", ops:[["", "Todos"]].concat(quemLancou.map(function(n){ return [n, n]; }))})),
        e(CelulaBarra,{rotulo:"Colunas"}, e(MenuMulti,{cls:"w-20 [&>button]:h-[18px] [&>button]:px-1", rodape:{rotulo:"Voltar ao padrão", onClick:function(){ setOcultas([]); }}, opcoes:todas.map(function(c){ return [c.k, c.t]; }), valor:todas.filter(function(c){ return ocultas.indexOf(c.k)<0; }).map(function(c){ return c.k; }), onChange:function(l){ setOcultas(todas.map(function(c){ return c.k; }).filter(function(k){ return l.indexOf(k)<0; })); }, plural:"colunas", vazio:"Nenhuma coluna"}))),
      e("div",{ref:refCheia(), className:CLS_FINA_ESPACO}, e(TabelaPlanilha,{fina:true, cols:cols, alturaMax:"calc(100vh - 6.6rem)", linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true, semMao:true, limite:6000, totalRodape:rodape, vazio:"Nenhum crédito neste filtro."}))));
}

export { AbaGarantiaCreditos };
