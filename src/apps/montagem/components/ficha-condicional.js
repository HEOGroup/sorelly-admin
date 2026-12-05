// Sorelly Admin · montagem e bipagem — components/ficha-condicional.js
// FICHA DA CONFERÊNCIA DE CONDICIONAIS dentro da Listagens (01/12/2026, Marcus: "a funcionária não alterna entre duas telas"). Veio de pages/Condicionais.js (a tela saiu do menu); as regras e as ações são as MESMAS:
//   COND_CHK_PRE (Achei / Desfazer), COND_FALTA (pedido de impressão à Deysiane), COND_ADD_NUM (número à mão) e LIBERAR_COND (libera o kit para a fila de montagem). Os números vêm da DevMaster pelo CÓDIGO da cliente (kit.codRev), nunca pelo nome.
// Visual do Consolidado: fundo azul-marinho do sistema (nunca preto), barra #2D5190, letra de 10 px, status só pela cor do texto.
// Quem não tem a permissão "Condicionais" (RH → Acessos) só VÊ a ficha: nenhum botão de gravar aparece (antes ela nem abria a tela).
import { condEstado, condResumoPre } from "@/apps/montagem/domain/condicionais";
import { TIPO_KIT } from "@/apps/montagem/domain/status";
import { BlocoPainel, PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { CLS_FINA_ESPACO } from "@/apps/montagem/components/planilha-cheia";
import { F_LIN, FBloco, TAB_PAL } from "@/apps/montagem/components/visual-consolidado";
import { nomeDe } from "@/apps/montagem/domain/equipe";
import { MONO } from "@/apps/montagem/ui/input";
import { e, useState } from "@/shared/react";

var dia = function(iso){ return iso ? String(iso).slice(8, 10)+"/"+String(iso).slice(5, 7)+"/"+String(iso).slice(0, 4) : "—"; };
var diaCurto = function(iso){ return iso ? String(iso).slice(8, 10)+"/"+String(iso).slice(5, 7) : ""; };
var parar = function(ev){ ev.stopPropagation(); };   // botão dentro da linha não abre a ficha
// cor SÓ do texto (sem retângulo): conferida e liberada verde, impressa azul, falta vermelha, a conferir amarela
var COR_ST = {"Conferida":"text-success", "Liberada":"text-success", "Impressa":"text-primary", "Falta":"text-destructive", "A conferir":"text-warning"};
var corSit = function(sit){ return COR_ST[sit] || (/falta/.test(sit) ? "text-destructive" : ""); };

// Botões e campo SEM fundo cinza (Marcus, 16/11/2026): contorno branco fino sobre o fundo da janela; o principal leva o azul do bloco.
var BT = "inline-flex h-[18px] min-w-24 items-center justify-center whitespace-nowrap rounded border px-3.5 text-[10px] font-medium text-white hover:bg-white/10 disabled:opacity-40 ";
function Botao(p){
  return e("button",{type:"button", onClick:p.onClick, disabled:p.desabilitado, title:p.title, "aria-label":p.rotulo, className:(p.estreito ? BT.replace("min-w-24", "w-8 min-w-0").replace("px-3.5", "px-0") : p.pequeno ? BT.replace("min-w-24", "min-w-12").replace("px-3.5", "px-1.5") : BT)+(p.principal ? "border-white bg-[var(--bloco-titulo)] hover:brightness-125" : "border-white/40 bg-transparent")}, p.children);
}
var CAMPO = "h-[18px] min-w-0 rounded border border-white/40 bg-transparent px-2 text-[10px] text-foreground outline-none placeholder:text-white/60 focus-visible:ring-1 focus-visible:ring-white/70";
// botões dentro da tabela, centralizados na célula (Marcus: "Achei e Falta têm que ficar como botão")
function CelaBotoes(p){
  return e("div",{className:"flex h-[18px] items-center justify-center gap-1.5", onClick:parar},
    p.itens.filter(Boolean).map(function(b, i){
      return e("button",{key:i, type:"button", disabled:b.desabilitado, title:b.title, onClick:b.onClick, className:"inline-flex h-[18px] min-w-20 items-center justify-center whitespace-nowrap rounded border px-2 text-[10px] font-medium text-white hover:bg-white/10 disabled:opacity-40 "+(b.principal ? "border-white bg-[var(--bloco-titulo)] hover:brightness-125" : "border-white/40 bg-transparent")}, b.t); }));
}

// Número que a DevMaster não trouxe, digitado à mão (já entra conferido: ela só digita o que já está com ela em mãos).
// PROTEÇÃO CONTRA CRUZAMENTO (01/12/2026): o mesmo número de condicional não entra em duas revendedoras. Se ele já está na conferência de OUTRO kit, o sistema avisa e não grava.
function AddNum(p){
  var vs = useState(""), v = vs[0], setV = vs[1], av = useState(""), aviso = av[0], setAviso = av[1];
  var add = function(){
    var n = v.trim(); if(!n) return;
    var outro = (p.kits || []).find(function(x){ return x.id!==p.id && ((x.cond && x.cond.nums) || []).indexOf(n)>=0; });
    if(outro){ setAviso("O número "+n+" já está na conferência de "+outro.rev+". Confira o número."); return; }
    setAviso(""); p.d({type:"COND_ADD_NUM", id:p.id, num:n}); setV("");
    if(p.aoFechar) p.aoFechar();   // adicionou: recolhe o campo
  };
  return e("div",{className:p.linha ? "flex items-center gap-2" : "flex flex-wrap items-center justify-center gap-2"},
    e("input",{value:v, onChange:function(ev){ setV(ev.target.value); setAviso(""); }, onKeyDown:function(ev){ if(ev.key==="Enter") add(); }, placeholder:"Número", "aria-label":"Número da condicional à mão", className:CAMPO+(p.linha ? " w-28" : " w-40")}),
    e(Botao,{desabilitado:!v.trim(), onClick:add}, "Adicionar"),
    p.aoFechar && e(Botao,{onClick:p.aoFechar}, "Cancelar"),
    aviso && e("span",{role:"alert", className:"text-destructive"}, aviso));
}

// FICHA da revendedora: abre ao clicar na linha. lista = [{k, l}] (as linhas da Listagens com condicional), para Anterior / Próxima.
function FichaCondicional(p){
  var k = p.k, l = p.l, d = p.d, pode = p.pode, res = condResumoPre(k), nums = res.nums, lib = res.lib, ok = res.ok, sit = res.sit;
  var idx = p.lista.findIndex(function(x){ return x.k.id===k.id; }), ant = idx>0 ? p.lista[idx-1] : null, prox = idx>=0 && idx<p.lista.length-1 ? p.lista[idx+1] : null;
  var cel = function(rot, valor, cor){ return e("div",{key:rot, className:"min-w-0 border-b border-r border-white/25 px-3 py-1 text-center"}, e("p",{className:"font-normal"}, rot), e("p",{className:"font-normal "+(cor || "")}, valor)); };
  var celulas = e("div",{className:"grid grid-cols-2 border-b border-white/25 md:grid-cols-5 [&>div:nth-child(5n)]:md:border-r-0"},
    cel("Revendedora", k.rev), cel("Representante", l ? l.rep : "—"), cel("Listagem", l ? diaCurto(l.data)+" · "+l.horario : "—"), cel("Tipo", (TIPO_KIT[k.tipoKit] || TIPO_KIT.acerto_kit)[1]),
    cel("Código DevMaster", k.codRev ? String(k.codRev) : "Sem código", k.codRev ? "" : "text-destructive"));
  var linhas = nums.map(function(n){
    var st = condEstado(k, n), s0 = st.p ? "Conferida" : st.imp ? "Impressa" : st.falta ? "Falta" : "A conferir";
    return {id:n, n:n, prev:(k.cond.prev||{})[n] || "—", sit:s0, st:st};
  });
  var cols = [
    {k:"n", t:"Condicional", render:function(v){ return e("span",{className:MONO+" tabular-nums"}, v); }},
    {k:"prev", t:"Devolução", fmt:function(v){ return v==="—" ? v : dia(v); }},
    {k:"sit", t:"Situação", cor:function(r){ return corSit(r.sit); }},
    {k:"acao", t:"Conferir", render:function(v, r){
      if(lib || !pode) return "";
      return e(CelaBotoes,{itens:[
        {t:r.st.p ? "Desfazer" : "Achei", onClick:function(){ d({type:"COND_CHK_PRE", id:k.id, num:r.n, v:!r.st.p}); }},
        !r.st.p && {t:r.st.falta ? "Pedida" : "Falta", desabilitado:r.st.falta, onClick:function(){ d({type:"COND_FALTA", id:k.id, num:r.n, por:p.usuario}); }}]}); }}];
  var achar = function(){ nums.forEach(function(n){ var st = condEstado(k, n); if(!st.p && !st.falta) d({type:"COND_CHK_PRE", id:k.id, num:n, v:true}); }); };
  var liberar = function(){ d({type:"LIBERAR_COND", ids:[k.id], por:p.usuario}); var seg = p.lista.slice(idx+1).filter(function(x){ return x.k.status==="precond"; })[0]; if(seg) p.ir(seg.k.id); else p.fechar(); };
  var nova = (k.cond && k.cond.novaDm) || [];
  return e("div",{className:"fixed inset-0 z-[80] flex justify-center overflow-y-auto bg-[#0b1530]/85 p-3 md:p-6", onClick:function(ev){ if(ev.target===ev.currentTarget) p.fechar(); }},
    e("div",{style:{"--bloco-titulo":"#2D5190"}, className:PADRAO_BLOCOS+" m-auto w-full max-w-3xl text-[10px] [&_*]:!normal-case"},
      e(BlocoPainel,{titulo:k.rev+" · "+(l ? l.rep+" · "+diaCurto(l.data)+" · "+l.horario : ""), dir:e("span",{className:corSit(sit)}, sit+" · "+res.feitas+" de "+nums.length)},
        e("div",{className:"border-x border-b border-white/[.38] bg-[#172643]"},
          celulas,
          e("p",{className:"border-b border-white/25 px-3 py-1 text-center font-normal"}, "Condicionais que voltam no acerto"),
          nums.length ? e("div",{className:CLS_FINA_ESPACO+TAB_PAL, style:{"--lh":"22px"}}, e(TabelaPlanilha,{fina:true, semCaixaAlta:true, semContagem:true, semFiltro:true, semLimpar:true, semMao:true, grade:true, chave:"id", cols:cols, linhas:linhas})) : e("p",{className:"px-3 py-3 text-center"}, "Nenhuma condicional aberta para conferir."),
          nova.length>0 && e("p",{className:"border-t border-white/25 px-3 py-1 text-center"}, "Condicional nova deste kit (fica fora da conferência): ", e("b",{className:MONO+" font-normal"}, nova.join("   "))),
          !lib && pode && e("div",{className:"flex flex-wrap items-center justify-center gap-2 border-t border-white/25 px-3 py-1.5"}, e("span",null, "Número que não veio da DevMaster:"), e(AddNum,{id:k.id, d:d, kits:p.kits})),
          e("div",{className:"flex flex-wrap items-center justify-between gap-2 border-t border-white/25 px-3 py-1.5"},
            e("div",{className:"flex gap-2"}, e(Botao,{desabilitado:!ant, onClick:function(){ p.ir(ant.k.id); }}, "‹ Anterior"), e(Botao,{desabilitado:!prox, onClick:function(){ p.ir(prox.k.id); }}, "Próxima ›")),
            e("div",{className:"flex gap-2"},
              !lib && pode && !ok && nums.length>0 && e(Botao,{onClick:achar}, "Achei todas"),
              !lib && pode && e(Botao,{principal:true, desabilitado:!ok, title:ok ? "" : "Confira todas antes de liberar", onClick:liberar}, "Liberar"),
              e(Botao,{estreito:true, rotulo:"Fechar", title:"Fechar", onClick:p.fechar}, "✕")))))));
}


// PAINEL DE CONDICIONAIS dentro da Ficha da revendedora (02/12/2026, Marcus: "a funcionária confere e confirma sem abrir outra tela"). Mesmas ações do reducer da FichaCondicional acima
// (COND_CHK_PRE, COND_FALTA, COND_ADD_NUM, LIBERAR_COND) e mesma permissão (pode). Confirmar = LIBERAR_COND: grava quem (cond.liberadoPor) e quando (cond.liberadoEm). Sem a permissão, só leitura.
// Kit sem condicional aberta não trava (regra do reducer: só vai para a conferência o kit que ganhou número novo); se a DevMaster ainda não foi consultada, o painel avisa em vez de dar por confirmado.
var quandoCurto = function(ts){ var d0 = new Date(ts); if(!isFinite(d0.getTime())) return ""; var z = function(n){ return String(n).padStart(2, "0"); }; return z(d0.getDate())+"/"+z(d0.getMonth()+1)+" · "+z(d0.getHours())+":"+z(d0.getMinutes()); };
function PainelCondicionais(p){
  var k = p.k, d = p.d, pode = p.pode, res = condResumoPre(k), nums = res.nums, lib = res.lib, c = k.cond || {};
  var ab = useState(false), abrirAdd = ab[0], setAbrirAdd = ab[1];   // 03/12/2026: o campo de "adicionar condicional" fica recolhido; o + do cabeçalho abre
  var linha = function(n){
    var st = condEstado(k, n), sit = st.p ? "Conferida" : st.imp ? "Impressa" : st.falta ? "Falta" : "A conferir";
    // 03/12/2026 (Marcus): cada condicional é UMA linha em 4 colunas fixas (Número · Devolução · Situação · Ações), separada da seguinte por uma borda mais clara.
    // Situação: Conferida (verde), Falta (vermelho), Impressa e A conferir (pendente). Falta tem "Achei" (marca conferida) e "Reabrir" (volta para A conferir); Conferida tem "Desfazer".
    // 03/12/2026 (Marcus: "botões menores; se é Falta tem que imprimir"): botões pequenos; condicional em Falta ganha "Imprimi" (COND_IMPRESSA) até ser impressa
    var acoes = !lib && pode && (st.p ? [e(Botao,{pequeno:true, key:"d", title:"Voltar para A conferir", onClick:function(){ d({type:"COND_CHK_PRE", id:k.id, num:n, v:false}); }}, "Desfazer")]
      : st.falta ? [e(Botao,{pequeno:true, key:"a", title:"Achou: marcar como conferida", onClick:function(){ d({type:"COND_CHK_PRE", id:k.id, num:n, v:true}); }}, "Achei"),
        !st.imp && e(Botao,{pequeno:true, key:"i", title:"Falta: imprimir e marcar como impressa", onClick:function(){ d({type:"COND_IMPRESSA", id:k.id, num:n, por:p.usuario}); }}, "Imprimi"),
        e(Botao,{pequeno:true, key:"r", title:"Tirar a marca de Falta e voltar para A conferir", onClick:function(){ d({type:"COND_FALTA_DESFAZ", id:k.id, num:n}); }}, "Reabrir")]
      : [e(Botao,{pequeno:true, key:"a", onClick:function(){ d({type:"COND_CHK_PRE", id:k.id, num:n, v:true}); }}, "Achei"), e(Botao,{pequeno:true, key:"f", onClick:function(){ d({type:"COND_FALTA", id:k.id, num:n, por:p.usuario}); }}, "Falta")]);
    return e("div",{key:n, className:"grid grid-cols-[4.5rem_4.5rem_7.5rem_minmax(5.5rem,1fr)_10rem] items-stretch border-b border-white/30 bg-[#172643] text-center text-[11px] min-h-7"},
      e("span",{className:MONO+" flex items-center justify-center tabular-nums border-r border-white/[.18] py-px font-semibold"}, n), e("span",{className:"flex items-center justify-center border-r border-white/[.18] py-px"}, (c.prev||{})[n] ? diaCurto((c.prev||{})[n]) : "—"), e("span",{className:"flex items-center justify-center whitespace-nowrap border-r border-white/[.18] py-px"}, tipoCond(k, n)), e("span",{className:"flex items-center justify-center border-r border-white/[.18] font-semibold "+corSit(sit)}, sit),
      e("span",{className:"flex items-center justify-center gap-2 px-2 py-1"}, acoes || null));
  };
  var achar = function(){ nums.forEach(function(n){ var st = condEstado(k, n); if(!st.p && !st.falta) d({type:"COND_CHK_PRE", id:k.id, num:n, v:true}); }); };
  var aviso = function(txt, cor){ return e("div",{className:F_LIN+" "+(cor || "")}, txt); };
  // + pequeno no cabeçalho (à direita) abre o campo de número; Adicionar ou Cancelar recolhem de novo
  var maisBt = !lib && pode && e("button",{type:"button", title:"Adicionar condicional", "aria-label":"Adicionar condicional", onClick:function(){ setAbrirAdd(!abrirAdd); }, className:"grid size-[22px] place-items-center rounded border border-white/60 text-[11px] leading-none text-white hover:bg-white/20"}, "+");
  return e(FBloco,{semBorda:true, t:"CONDICIONAIS"},
    nums.length>0 && e("div",{className:"grid grid-cols-[4.5rem_4.5rem_7.5rem_minmax(5.5rem,1fr)_10rem] border-b border-white/[.18] bg-[var(--bloco-titulo)] font-semibold text-center text-[11px] min-h-6 items-center"}, e("span",null,"Número"), e("span",null,"Devolução"), e("span",null,"Tipo"), e("span",null,"Situação"), e("span",null,"Conferir")),
    nums.map(linha),
    // 03/12/2026 (Marcus): o + abre a nova condicional como uma linha a mais da própria tabela (embaixo das outras), não no topo
    abrirAdd && !lib && pode && e("div",{className:"flex min-h-7 flex-nowrap items-center justify-center gap-2 whitespace-nowrap border-b border-white/30 bg-[#172643] px-2 py-1 text-center text-[11px]"}, e(AddNum,{id:k.id, d:d, kits:p.kits, linha:true, aoFechar:function(){ setAbrirAdd(false); }})),
    nums.length===0 && (c.condBuscaEm ? aviso("Sem condicionais abertas: o kit segue para a montagem sem conferência (regra atual).") : aviso("Condicionais ainda não consultadas na DevMaster: sem confirmação automática.", "text-warning")),
    lib && c.liberadoEm && aviso("Confirmadas por "+(c.liberadoPor ? nomeDe(c.liberadoPor) : "—")+" em "+(quandoCurto(c.liberadoEm) || "Sem horário"), "text-success"),
    // RODAPÉ (03/12/2026, Marcus): uma linha só, à direita: Achei todas | Confirmar condicionais (Achei todas ≠ Confirmar; mesma lógica de antes).
    !lib && pode && e("div",{className:F_LIN+" min-h-8 flex-1 flex-nowrap items-center justify-end gap-2 whitespace-nowrap border-b-0 px-2 py-1"},
      maisBt,
      nums.length>0 && !res.ok && e(Botao,{onClick:achar}, "Achei todas"),
      e(Botao,{principal:true, desabilitado:!res.ok, title:res.ok ? "Confirmar as condicionais e liberar o kit para a montagem" : "Confira todas antes de confirmar", onClick:function(){ d({type:"LIBERAR_COND", ids:[k.id], por:p.usuario}); }}, "Confirmar condicionais")),
    !lib && !pode && aviso("Só quem tem a permissão Condicionais confirma.", "text-warning"));
}

/** Tipo da condicional (03/12/2026, Marcus: "uma coluna que diz se é expositor, joias..."): vem da DevMaster (cond.tipo[número]); sem informação mostra "—". */
var TIPO_COND = {"Expositor":"Expositor", "Encomenda":"Encomenda", "Reposição":"Reposição", "Kit principal":"Kit principal", "Kit novo":"Kit novo", "Reposição / peças do próximo mês":"Próximo mês"};
function tipoCond(k, n){ var t = k && k.cond && k.cond.tipo ? k.cond.tipo[n] : ""; return t ? (TIPO_COND[t] || t) : "—"; }

export { FichaCondicional, PainelCondicionais, CelaBotoes, Botao, COR_ST, corSit, tipoCond };
