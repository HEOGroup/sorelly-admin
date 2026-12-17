// Sorelly Admin · montagem — pages/pf/Fornecedores.js
// Tela "Fornecedores" (v-config do HTML original): cadastro base com categoria, ciclo de acerto e a conta em aberto (sem NF) derivada dos pedidos.
// Contas em domain/pf.js (contaForn, cicloLabel...); aqui só desenha. Janela "Novo fornecedor / Editar" igual ao m-forn do HTML.
import { Ph } from "@/apps/montagem/components/chat/chat-ui";
import { CampoCadastro, abrirNaEmpresa, useFichasCadastro } from "@/apps/montagem/components/campo-cadastro";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { FORN_CATS, PREST_CATS, REP_CAT, VINCULOS, ehPrestador, ehRepresentante, cicloDe, cicloLabel, contaForn, cortesDoPreset, limpaCortes, mesAtual, previewCiclo } from "@/apps/montagem/domain/pf";
import { INPUT, MONO } from "@/apps/montagem/ui/input";
import { e, useState } from "@/shared/react";
import { CARD, Modal, Sel, brl, dbr, op, usePf } from "./ui";

var PERS = [["d10","A cada 10 dias","3 acertos no mês"], ["d15","A cada 15 dias","2 acertos no mês"], ["mensal","Mensal","1 acerto no mês"], ["custom","Livre","datas manuais"], ["venc","No vencimento","data da parcela"]];
var PRAZOS = [[0,"No próprio dia do corte"], [1,"1 dia após"], [2,"2 dias após"], [3,"3 dias após"], [5,"5 dias após"], [7,"7 dias após"], [10,"10 dias após"]];
var LBL = "text-[12px] font-semibold";
var BTN = "inline-flex items-center gap-1.5 rounded-lg bg-linear-to-br from-[#3B82F6] to-[#1D4ED8] px-4 py-2 text-[13px] font-bold text-white";

// janela de cadastro: f = fornecedor a editar (ou null = novo)
function ModalForn(p){
  var c = p.c, f = p.f, rep = !!p.rep, prest = !!p.prest || rep, QUEM = rep ? "representante" : prest ? "prestador" : "fornecedor", cats = rep ? [REP_CAT] : prest ? PREST_CATS : FORN_CATS,   // rep (02/12/2026): representante = prestador com a categoria Representante
  ini = f ? cicloDe(f) : {periodicidade:"mensal", cortes:[31], prazoDias:0};
  var sNome = useState(f ? f.nome : ""), sCat = useState(f ? f.cat : cats[0]), sVin = useState(f && f.vinculo ? f.vinculo : "externo"), sPer = useState(ini.periodicidade), sCor = useState(ini.cortes.map(String)), sPrazo = useState(ini.prazoDias||0);
  var sFic = useState(null), ficha = sFic[0], fichas = useFichasCadastro(c.s, !f);   // 15/12/2026: negociação nova de quem já tem cadastro usa a mesma identidade
  var nome = sNome[0], cat = sCat[0], vinc = sVin[0], per = sPer[0], cortes = sCor[0], prazo = sPrazo[0];
  var setPer = function(pp){ sPer[1](pp); if(pp!=="custom" && pp!=="venc") sCor[1](cortesDoPreset(pp, mesAtual()).map(String)); };   // ao escolher um ciclo pronto, preenche os cortes; "Livre" mantém os atuais
  var setCorte = function(i, v){ var n = cortes.slice(); n[i] = v; sCor[1](n); sPer[1]("custom"); };
  var limpos = limpaCortes(cortes), prev = limpos.length ? previewCiclo(limpos, prazo) : [];
  var salvar = function(){
    if(!nome.trim()){ window.alert("Informe o nome do "+QUEM+"."); return; }
    var ciclo = {periodicidade:per, cortes:limpos.length ? limpos : [31], prazoDias:parseInt(prazo)||0};
    if(f) op(c, "forn_set", {id:f.id, patch:prest ? {nome:nome, cat:cat, vinculo:vinc, ciclo:ciclo} : {nome:nome, cat:cat, ciclo:ciclo}});
    else { var lig = abrirNaEmpresa(c.s, fichas, ficha, nome, prest ? "prestador" : "fornecedor"); if(!lig) return;
      op(c, "forn_add", Object.assign(prest ? {nome:nome, cat:cat, tipo:"prestador", vinculo:vinc, ciclo:ciclo} : {nome:nome, cat:cat, ciclo:ciclo}, lig)); }
    p.fechar();
  };
  var excluir = function(){
    if(c.pf.pedidos.some(function(x){ return x.fornId===f.id; })){ window.alert("Este cadastro tem pedidos lançados. Exclua os pedidos primeiro."); return; }
    if(!window.confirm("Excluir este cadastro e seus pagamentos?")) return;
    op(c, "forn_del", {id:f.id}); p.fechar();
  };
  return e(Modal,{t:(f ? "Editar " : "Novo ")+QUEM, sub:prest ? "Quem presta serviço e recebe por fora: vínculo, tipo de serviço e ciclo de pagamento." : "Nome, categoria, ciclo de acerto e a conta em aberto deste fornecedor.", fechar:p.fechar},
    e("div",{className:"grid grid-cols-1 gap-3 sm:grid-cols-2"},
      !f && e("label",{className:"flex flex-col gap-1 "+LBL}, "Cadastro", e(CampoCadastro,{className:INPUT+" w-full cursor-pointer", fichas:fichas, valor:ficha ? ficha.id : "", aoMudar:function(x){ sFic[1](x); sNome[1](x ? x.nome : ""); }})),
      e("label",{className:"flex flex-col gap-1 "+LBL}, (prest ? "Nome do prestador" : "Nome do fornecedor"), e("input",{value:nome, placeholder:"Ex.: Pontual", "aria-label":"Nome do fornecedor", className:INPUT+" h-10!", onChange:function(ev){ sNome[1](ev.target.value); }})),
      e("label",{className:"flex flex-col gap-1 "+LBL}, prest ? "Tipo de serviço" : "Categoria", e(Sel,{value:cat, label:"Categoria", className:"w-full", onChange:sCat[1]}, cats.map(function(x){ return e("option",{key:x, value:x}, x); }))),
      prest && e("label",{className:"flex flex-col gap-1 "+LBL}, "Vínculo com a Sorelly", e(Sel,{value:vinc, label:"Vínculo", className:"w-full", onChange:sVin[1]}, VINCULOS.map(function(x){ return e("option",{key:x[0], value:x[0]}, x[1]); })))),
    // CONTROLE POR PEDIDO (19/11/2026): desligado por padrão; liga/desliga na hora e fica no histórico. Desligar não apaga vínculos
    f && !prest && e("label",{className:"flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-black/25 px-3 py-2 text-[13px] font-semibold ring-1 ring-white/10"},
      e("input",{type:"checkbox", checked:!!(c.pf.fornecedores.find(function(x){ return x.id===f.id; }) || f).porPedido, disabled:!c.edita, onChange:function(ev){ op(c, "forn_por_pedido", {id:f.id, ativo:ev.target.checked}); }}),
      "Permitir identificação de pagamentos e relatórios por pedido"),

    e("div",{className:"mt-1 flex items-center gap-2 border-t border-border pt-3 text-[11px] font-bold uppercase tracking-[.12em] text-primary"}, e(Ph,{n:"calendar-blank", s:15}), "Ciclo de acerto — como este fornecedor é pago"),
    e("span",{className:LBL}, "Periodicidade"),
    e("div",{className:"grid grid-cols-2 gap-2 sm:grid-cols-5"}, PERS.map(function(x){
      var on = per===x[0];
      return e("button",{key:x[0], type:"button", onClick:function(){ setPer(x[0]); }, className:"rounded-xl px-3 py-2 text-center text-[13px] font-bold ring-1 "+(on ? "bg-linear-to-br from-[#3B82F6]/50 to-[#1D4ED8]/40 text-white ring-[#3B82F6]" : "bg-muted/40 text-white ring-border hover:bg-white/10")},
        x[1], e("span",{className:"block text-[11.5px] font-medium opacity-80"}, x[2])); })),

    // "No vencimento" (Lucas, 24/11/2026): cada parcela é paga na própria data de vencimento; não usa dias de corte e vale mais que as datas feitas à mão
    per==="venc" ? e("div",{className:"rounded-xl bg-background/40 p-3 text-center text-[13px] font-semibold ring-1 ring-white/10"}, "Cada parcela é paga na data de vencimento lançada no pedido.") :
    e("div",{className:"flex flex-col gap-2 rounded-xl bg-background/40 p-3 ring-1 ring-white/10"},
      e("span",{className:LBL}, "Dias de corte no mês — cada corte fecha uma janela e gera um PIX"),
      e("div",{className:"grid grid-cols-2 gap-2 sm:grid-cols-4"}, cortes.map(function(v, i){
        return e("div",{key:i, className:"flex items-center gap-1.5"},
          e("input",{type:"number", min:1, max:31, value:v, "aria-label":"Dia de corte "+(i+1), className:INPUT+" h-10! w-full "+MONO, onChange:function(ev){ setCorte(i, ev.target.value); }}),
          e("button",{type:"button", "aria-label":"Remover corte", title:"Remover corte", onClick:function(){ sCor[1](cortes.filter(function(_, j){ return j!==i; })); }, className:"grid size-9 shrink-0 place-items-center rounded-lg bg-muted/50 hover:bg-destructive/20 hover:text-destructive"}, e(Ph,{n:"x", s:14}))); })),
      e("button",{type:"button", onClick:function(){ sCor[1](cortes.concat(["31"])); sPer[1]("custom"); }, className:"inline-flex w-fit items-center gap-1 rounded-lg bg-muted/50 px-3 py-1.5 text-[12.5px] font-bold hover:bg-white/15"}, e(Ph,{n:"plus", s:13}), "Adicionar corte"),
      e("div",{className:"grid grid-cols-1 gap-3 sm:grid-cols-2"},
        e("label",{className:"flex flex-col gap-1 "+LBL}, "Pagamento após o corte", e(Sel,{value:String(prazo), label:"Pagamento após o corte", className:"w-full", onChange:function(v){ sPrazo[1](parseInt(v)||0); }}, PRAZOS.map(function(x){ return e("option",{key:x[0], value:String(x[0])}, x[1]); }))),
        e("p",{className:"self-end pb-2 text-[12.5px] text-muted-foreground"}, "O dia 31 vira o último dia em meses menores.")),
      e("div",{className:"rounded-lg bg-muted/30 px-3 py-2 text-[13px]"},
        !limpos.length ? e("span",{className:"font-semibold text-[#F59E0B]"}, "Defina ao menos um dia de corte.") : [
          e("div",{key:"h", className:"mb-1 flex justify-between border-b-2 border-border pb-1.5"}, e("b",null, "Pré-visualização em "+mesAtual().split("-").reverse().join("/")), e("b",null, limpos.length+" acerto(s)")),
          prev.map(function(x){ return e("div",{key:x.ordem, className:"flex justify-between py-0.5"}, e("span",null, x.ordem+"ª janela — fecha "+dbr(x.fim)), e("b",{className:"text-[#22C55E]"}, "pagar "+dbr(x.limite))); })])),
    e("p",{className:"text-[12.5px] text-muted-foreground"}, "Valores, prazos e saldo em aberto deste fornecedor são calculados a partir dos pedidos e parcelas lançados na aba Negociações."),
    e("div",{className:"flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3"},
      f && e("button",{type:"button", onClick:excluir, className:"mr-auto inline-flex items-center gap-1.5 rounded-lg bg-destructive/20 px-4 py-2 text-[13px] font-bold text-destructive hover:bg-destructive/30"}, e(Ph,{n:"trash", s:14}), "Excluir cadastro"),
      e("button",{type:"button", onClick:p.fechar, className:"rounded-lg bg-muted/50 px-4 py-2 text-[13px] font-bold hover:bg-white/15"}, "Cancelar"),
      e("button",{type:"button", onClick:salvar, className:BTN}, "Salvar "+QUEM)));
}

// lista de fornecedores OU de prestadores de serviço (separados): prest = true mostra só quem presta serviço e recebe por fora
function ListaCad(p){
  var c = usePf(), pf = c.pf, st = useState(null), modal = st[0], rep = !!p.rep, prest = !!p.prest || rep;   // rep (Lucas, 02/12/2026): Representantes saem da lista de prestadores
  if(!pf) return null;
  var lista = pf.fornecedores.filter(function(f){ return ehPrestador(f)===prest && ehRepresentante(f)===rep; });
  var vinc = function(v){ var x = VINCULOS.filter(function(y){ return y[0]===v; })[0]; return x ? x[1] : "—"; };
  // 02/12/2026: lista na TabelaPlanilha (filtro e ordem em cada coluna), no lugar da tabela feita à mão
  var linhas = lista.map(function(f){ var ct = contaForn(pf, f.id); return {id:f.id, f:f, nome:f.nome, vinculo:vinc(f.vinculo), cat:f.cat, ciclo:cicloLabel(f), total:ct.total, prox:ct.dMin ? dbr(ct.dMin) : "—"}; });
  var tt = rep ? "Representantes" : prest ? "Prestadores de serviço" : "Fornecedores";
  var cols = [{k:"nome", t:rep ? "Representante" : prest ? "Prestador" : "Fornecedor"}].concat(prest ? [{k:"vinculo", t:"Vínculo"}] : [], [{k:"cat", t:prest ? "Serviço" : "Categoria"}, {k:"ciclo", t:prest ? "Ciclo de pagamento" : "Ciclo de acerto"},
    {k:"total", t:prest ? "A pagar" : "A pagar (sem NF)", render:function(v){ return e("span",{className:MONO}, brl(v)); }}, {k:"prox", t:"Próxima data"}],
    c.edita ? [{k:"id", t:"Editar", semFiltro:true, render:function(v, l){ return e("button",{type:"button", onClick:function(){ st[1]({f:l.f}); }, className:"inline-flex h-6 items-center gap-1 rounded-md bg-muted/50 px-2 text-[11px] font-semibold hover:bg-white/15"}, e(Ph,{n:"pencil-simple", s:12}), "Editar"); }}] : []);
  return e("div",{className:"flex flex-col gap-4"},
    e("div",{className:CARD+" flex flex-wrap items-center gap-3"},
      e("div",null, e("h1",{className:"font-heading text-[13px] font-bold tracking-wide"}, tt)),
      e("div",{className:"flex-1"}),
      c.edita && e("button",{type:"button", onClick:function(){ st[1]({f:null}); }, className:BTN}, e(Ph,{n:"plus", s:15}), rep ? "Novo representante" : prest ? "Novo prestador" : "Novo fornecedor")),
    e(TabelaPlanilha,{key:tt, fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, cols:cols, linhas:linhas, chave:"id", vazio:rep ? "Nenhum representante cadastrado." : prest ? "Nenhum prestador cadastrado." : "Nenhum fornecedor cadastrado."}),
    modal && e(ModalForn,{key:modal.f ? modal.f.id : "novo", c:c, f:modal.f, prest:prest, rep:rep, fechar:function(){ st[1](null); }}));
}
// Cadastro único (22/10/2026, pedido do Marcus): fornecedores e prestadores de serviço juntos; o tipo é escolhido dentro da tela
function AbaPfCadastro(){
  var st = useState("forn"), tipo = st[0], setTipo = st[1];
  return e("div",{className:"flex flex-col gap-2"},
    e("div",{className:"flex items-center gap-2"}, e("span",{className:"text-[11px] font-medium text-foreground"}, "Tipo"), e("div",{role:"group", className:"inline-flex overflow-hidden rounded-md border border-border"}, [["forn","Fornecedores"],["prest","Prestadores de serviço"],["rep","Representantes"]].map(function(o, i){ var on = o[0]===tipo;
      return e("button",{key:o[0], type:"button", "aria-pressed":on, onClick:function(){ setTipo(o[0]); }, className:"h-8 whitespace-nowrap px-3 text-[13px] "+(i ? "border-l border-border " : "")+(on ? "bg-primary/20 font-semibold text-primary" : "text-foreground hover:bg-white/10")}, o[1]); }))),
    e(ListaCad,{key:tipo, prest:tipo==="prest", rep:tipo==="rep"}));
}
function AbaPfForn(){ return e(ListaCad,{prest:false}); }
function AbaPfPrest(){ return e(ListaCad,{prest:true}); }
export { AbaPfForn, AbaPfPrest, AbaPfCadastro, ModalForn };
