// Sorelly Admin · montagem — mobile/pre-acerto-rep.js
// Pré-acerto (02/11/2026; refeito em 30/11/2026, Marcus): PRIMEIRA etapa do acerto. A representante confere só as penalidades: remarcações e atraso.
// Ela informa FATOS (quem causou, motivo, data original, dias); o sistema calcula os percentuais (versão vigente: domain/consignado.js). Nada de regra fixa aqui.
// Corrigir ou excluir ocorrência pede justificativa e guarda o original (reducer: KIT_REMARCAR_EDITAR, KIT_REMARCAR_REMOVER, KIT_PRE_ACERTO).
import { MOTIVOS_ISENCAO, atrasoAcerto, hojeIso, linhasAtraso, vezCobravel } from "@/apps/montagem/domain/consignado";
import { RESPONSAVEIS, responsavelDe, diasUteisDeAtraso } from "@/apps/montagem/domain/ocorrencias-acerto";
import { BK as BRL } from "@/apps/montagem/lib/format";
var MONO = "tabular-nums";   // 30/11/2026 (Marcus): números na mesma fonte do resto, sem monoespaçada
import { Icon } from "@/apps/montagem/ui/icon";
import { e, useState } from "@/shared/react";

var CAMPO = "h-8 w-full rounded-md bg-white px-2 text-[11px] text-[#1F1A10] outline-none ring-1 ring-[#C9A13B]/50";
var BORDA = "border border-[#C9A13B]/60 bg-white";
var CAB = "flex h-8 items-center justify-between bg-[#F3EAD3] px-2 text-[11px] font-bold text-[#8A6A12]";
var TH = "h-6 border border-[#C9A13B]/60 bg-[#F3EAD3] px-1 text-[11px] font-bold text-[#8A6A12]";
var TD = "h-8 border border-[#C9A13B]/60 bg-white px-1 text-[11px] text-[#1F1A10]";
var BTN_IC = "grid size-6 place-items-center rounded-md bg-white text-[#1F1A10] ring-1 ring-[#C9A13B]/50";
var NUM = MONO+" whitespace-nowrap text-right font-bold";

function dataBr(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso||""); return m ? m[3]+"/"+m[2]+"/"+m[1] : ""; }
function pp(n){ return n>0 ? "−"+n+" p.p." : "0 p.p."; }
function pc(n){ return n>0 ? "−"+n+"%" : "0%"; }

// Tabela de resultado (também usada no bloco "Multas do acerto", que desde 04/12/2026 também edita). rem e at vêm do motor oficial (versão do kit).
function TabelaPenalidades(p){
  var rem = p.rem || {comissaoPct:0, brindePct:0}, at = p.at || {comissaoPct:0, brindePct:0, tudo:false};
  var tC = at.tudo ? "Tudo" : pp(Math.min(100, rem.comissaoPct+at.comissaoPct)), tB = at.tudo ? "Tudo" : pc(Math.min(100, rem.brindePct+at.brindePct));
  var lin = function(k, m, c, b, forte){ var f = forte ? " bg-[#FBF6E8] font-bold" : ""; return e("tr",{key:k}, e("td",{className:TD+f}, m), e("td",{className:TD+" "+NUM+f}, c), e("td",{className:TD+" "+NUM+f}, b)); };
  return e("table",{className:"w-full table-fixed border-collapse"},
    e("thead",null, e("tr",null, e("th",{className:TH+" text-left"}, "Motivo"), e("th",{className:TH+" w-[84px] text-right"}, "Comissão"), e("th",{className:TH+" w-[64px] text-right"}, "Brindes"))),
    e("tbody",null, lin("r", "Remarcações", pp(rem.comissaoPct), pc(rem.brindePct)), lin("a", "Atraso", at.tudo ? "Tudo" : pp(at.comissaoPct), at.tudo ? "Tudo" : pc(at.brindePct)), lin("t", "Total", tC, tB, true)));
}

function PreAcertoRep(p){
  var kit = p.kit, versao = p.versao, N = versao && versao.novas, escada = (versao && versao.remarcacao) || [];
  var pa0 = kit.preAcerto || {}, hoje = hojeIso(), lista = kit.remarcacoesLista || [];
  var a1 = useState(function(){ if(pa0.conferido || pa0.confirmada || pa0.atrasoDias) return pa0.atrasoDias||0; var d0 = pa0.dataOriginal || (pa0.auto && pa0.auto.referencia) || p.previstaIso; return d0 ? Math.min(99, diasUteisDeAtraso(d0, hoje)) : 0; }), dias = a1[0], setDias = a1[1];
  var a2 = useState(pa0.dataOriginal || (pa0.auto && pa0.auto.referencia) || p.previstaIso || ""), dataOrig = a2[0], setDataOrig = a2[1];
  var a3 = useState(false), info = a3[0], setInfo = a3[1];
  var a4 = useState(null), ac = a4[0], setAc = a4[1];   // formulário aberto: {i:-1 novo | índice, tipo:"edit"|"del", resp, motivo, outro, prova, data}
  var a5 = useState(""), just = a5[0], setJust = a5[1];       // justificativa da ocorrência
  var a6 = useState(""), justAtr = a6[0], setJustAtr = a6[1]; // justificativa do atraso
  // MODO LIVRE (04/12/2026, Marcus: multas livres; substitui as travas de 02/11 e 26/11/2026): a representante adiciona, edita, retira e restaura a multa a qualquer momento, antes, durante e depois do acerto. Toda mudança pede justificativa e fica no histórico.
  // Em modo livre a referência de atraso é o que o SISTEMA calculou (pa0.auto), não a contagem até hoje (depois do acerto os dias não podem continuar crescendo).
  var livre = !!p.livre, auto0 = pa0.auto || null;
  var calcDias = livre && auto0 ? (auto0.atrasoDias||0) : (dataOrig ? Math.min(99, diasUteisDeAtraso(dataOrig, hoje)) : null);
  var mudouAtr = dias!==(pa0.atrasoDias||0) || dataOrig!==(pa0.dataOriginal || (auto0 && auto0.referencia) || p.previstaIso || "");
  var pedeJustAtr = livre ? mudouAtr : ((calcDias!=null && dias!==calcDias) || (!!pa0.conferido && ((pa0.atrasoDias||0)!==dias || (pa0.dataOriginal||"")!==dataOrig)));
  var escadaDe = function(k){ return k>0 && escada.length ? escada[Math.min(k, escada.length)-1] : {comissaoPct:0, brindePct:0}; };
  var rem = escadaDe(vezCobravel(lista));   // faixa pela QUANTIDADE de remarcações com multa (nunca soma de linhas)
  var at = N ? atrasoAcerto(dias, N) : {comissaoPct:0, brindePct:0, tudo:false};
  var rObj = ac ? (responsavelDe(ac.resp) || RESPONSAVEIS[0]) : RESPONSAVEIS[0], isentaForm = !rObj.pesa;
  var motivoFinal = ac ? (ac.motivo==="Outro" ? (ac.outro||"").trim() : ac.motivo) : "";
  var abrirNovo = function(){ setJust(""); setAc({i:-1, tipo:"edit", resp:"revendedora", motivo:MOTIVOS_ISENCAO[0], outro:"", prova:false, data:hoje}); };
  var abrirEdit = function(i){ var r = lista[i], rr = r.responsavel || (r.isenta ? "representante" : "revendedora"), mo = r.motivo || MOTIVOS_ISENCAO[0], conhecido = MOTIVOS_ISENCAO.indexOf(mo)>=0;
    setJust(""); setAc({i:i, tipo:"edit", resp:rr, motivo:conhecido ? mo : "Outro", outro:conhecido ? "" : mo, prova:!!r.prova, data:r.data||""}); };
  var abrirDel = function(i){ setJust(""); setAc({i:i, tipo:"del"}); };
  var abrirRest = function(){ setJust(""); setAc({i:-2, tipo:"rest"}); };
  // restaurar = volta ao que o sistema calculou (remarcações com multa, isentas e dias de atraso); o que ela mudou fica no histórico com a justificativa
  var restaurar = function(){ var cob = auto0.cobraveis||0, isn = auto0.isentas||0, d0 = auto0.atrasoDias||0;
    p.d({type:"KIT_MULTAS", id:kit.id, atrasoDias:d0, cobraveis:cob, isentas:isn, confirmada:true, restaurar:true, auto:auto0, por:p.por||"", justificativa:just.trim(),
      edicao:{campo:"restaurar", de:vezCobravel(lista)+" com multa, "+(lista.length-vezCobravel(lista))+" isentas, "+(pa0.atrasoDias||0)+" dias", para:cob+" com multa, "+isn+" isentas, "+d0+" dias", justificativa:just.trim(), origem:"manual"}});
    setDias(d0); setAc(null); setJust(""); };
  var salvarOc = function(){
    if(ac.i<0) p.d({type:"KIT_REMARCAR", id:kit.id, responsavel:ac.resp, isenta:isentaForm, motivo:isentaForm ? motivoFinal : "", prova:!!(rObj.prova && ac.prova), data:ac.data||"", justificativa:just.trim(), por:p.por||""});
    else p.d({type:"KIT_REMARCAR_EDITAR", id:kit.id, indice:ac.i, responsavel:ac.resp, motivo:isentaForm ? motivoFinal : "", prova:!!(rObj.prova && ac.prova), data:ac.data||"", justificativa:just.trim(), por:p.por||""});
    setAc(null); setJust(""); };
  var excluirOc = function(){ p.d({type:"KIT_REMARCAR_REMOVER", id:kit.id, indice:ac.i, justificativa:just.trim(), por:p.por||""}); setAc(null); setJust(""); };
  var okForm = ac && ac.tipo==="edit" && (!isentaForm || motivoFinal) && (!rObj.prova || ac.prova) && (ac.i<0 && !livre ? true : !!just.trim());
  var set = function(k, v){ setAc(function(o){ var n = Object.assign({}, o); n[k] = v; return n; }); };
  var linhas = lista.map(function(r, i){
    return e("tr",{key:"r"+i},
      e("td",{className:TD+" text-center font-semibold"}, (i+1)+"ª"),
      e("td",{className:TD+" whitespace-nowrap text-center"}, dataBr(r.data) || "—"),
      e("td",{className:TD+" text-center font-semibold "+(r.isenta ? "text-[#15803D]" : "text-[#B91C1C]")}, (r.isenta ? "Isenta" : "Com multa")+(r.original ? " *" : "")),
      e("td",{className:TD+" px-0"}, e("div",{className:"flex items-center justify-center gap-1"},
        e("button",{type:"button", onClick:function(){ abrirEdit(i); }, "aria-label":"Editar a "+(i+1)+"ª remarcação", className:BTN_IC}, e(Icon,{n:"pencil", s:12})),
        e("button",{type:"button", onClick:function(){ abrirDel(i); }, "aria-label":"Excluir a "+(i+1)+"ª remarcação", className:BTN_IC}, e(Icon,{n:"trash", s:12}))))); });
  var botoes = function(txt, ok, fn){ return e("div",{key:"b", className:"grid grid-cols-2 gap-1.5"},
    e("button",{type:"button", onClick:function(){ setAc(null); }, className:"h-8 rounded-md bg-white text-[11px] font-bold ring-1 ring-[#C9A13B]/50"}, "Cancelar"),
    e("button",{type:"button", disabled:!ok, onClick:fn, className:"h-8 rounded-md bg-[#1F1A10] text-[11px] font-bold txt-branco disabled:opacity-40"}, txt)); };
  var formOc = ac && e("div",{key:"form", className:"flex flex-col gap-1.5 border-t border-[#C9A13B]/60 bg-[#FBF6E8] p-2"},
    ac.tipo==="rest"
      ? [e("p",{key:"t", className:"text-[11px] font-bold"}, "Restaurar o cálculo automático? Remarcações e atraso voltam ao que o sistema calculou ("+(auto0.cobraveis||0)+" com multa, "+(auto0.isentas||0)+" isentas, "+(auto0.atrasoDias||0)+" dias de atraso)."),
         e("input",{key:"j", value:just, onChange:function(ev){ setJust(ev.target.value); }, placeholder:"Justificativa", "aria-label":"Justificativa da restauração", className:CAMPO}),
         botoes("Restaurar", !!just.trim(), restaurar)]
    : ac.tipo==="del"
      ? [e("p",{key:"t", className:"text-[11px] font-bold"}, "Excluir a "+(ac.i+1)+"ª remarcação da conferência? O registro original fica guardado no histórico."),
         e("input",{key:"j", value:just, onChange:function(ev){ setJust(ev.target.value); }, placeholder:"Justificativa", "aria-label":"Justificativa da exclusão", className:CAMPO}),
         botoes("Excluir", !!just.trim(), excluirOc)]
      : [e("p",{key:"t", className:"text-[11px] font-bold"}, ac.i<0 ? "Nova remarcação" : "Editar a "+(ac.i+1)+"ª remarcação"),
         e("div",{key:"g", className:"grid grid-cols-2 gap-1.5"},
           e("select",{value:ac.resp, onChange:function(ev){ set("resp", ev.target.value); }, "aria-label":"Quem causou a remarcação", className:CAMPO}, RESPONSAVEIS.map(function(r0){ return e("option",{key:r0.id, value:r0.id}, r0.nome+(r0.pesa ? " · com multa" : " · isenta")); })),
           e("div",{className:"relative"},
             e("span",{className:"pointer-events-none flex h-8 items-center justify-between rounded-md bg-white px-2 text-[11px] ring-1 ring-[#C9A13B]/50"}, e("span",{className:"whitespace-nowrap"}, dataBr(ac.data) || "DD/MM/AAAA"), e(Icon,{n:"calendario", s:12, className:"text-[#8A6A12]"})),
             e("input",{type:"date", value:ac.data||"", max:hoje, onChange:function(ev){ set("data", ev.target.value); }, "aria-label":"Data da remarcação", className:"absolute inset-0 size-full cursor-pointer opacity-0"}))),
         isentaForm && e("select",{key:"m", value:ac.motivo, onChange:function(ev){ set("motivo", ev.target.value); }, "aria-label":"Motivo da isenção", className:CAMPO}, MOTIVOS_ISENCAO.map(function(m){ return e("option",{key:m, value:m}, m); })),
         isentaForm && ac.motivo==="Outro" && e("input",{key:"o", value:ac.outro, onChange:function(ev){ set("outro", ev.target.value); }, placeholder:"Qual o motivo", className:CAMPO}),
         rObj.prova && e("label",{key:"p", className:"flex min-h-6 items-center gap-2 text-[11px] font-semibold"}, e("input",{type:"checkbox", checked:!!ac.prova, onChange:function(ev){ set("prova", ev.target.checked); }, className:"size-4"}), "Comprovação apresentada"),
         (ac.i>=0 || livre) && e("input",{key:"j", value:just, onChange:function(ev){ setJust(ev.target.value); }, placeholder:ac.i>=0 ? "Justificativa da correção" : "Justificativa", "aria-label":ac.i>=0 ? "Justificativa da correção" : "Justificativa da multa", className:CAMPO}),
         botoes(ac.i<0 ? "Adicionar" : "Salvar", !!okForm, salvarOc)]);
  var passo = function(v){ return e("button",{type:"button", onClick:function(){ setDias(Math.max(0, Math.min(99, dias+v))); }, "aria-label":v>0 ? "Mais um dia" : "Menos um dia", className:"grid size-6 place-items-center rounded-md bg-white text-[13px] font-bold leading-none text-[#1F1A10] ring-1 ring-[#C9A13B]/50"}, v>0 ? "+" : "−"); };
  var bloqueia = !dataOrig || (pedeJustAtr && !justAtr.trim());
  return e("div",{className:p.embutido ? "flex flex-col gap-1.5 bg-white p-1.5" : "flex flex-col gap-1.5 p-1.5"},
    e("div",{className:BORDA},
      e("div",{className:CAB}, e("span",null, "Remarcações"),
        e("button",{type:"button", onClick:abrirNovo, className:"h-6 rounded-md bg-[#1F1A10] px-2 text-[11px] font-bold txt-branco"}, "+ Adicionar")),
      e("table",{className:"w-full table-fixed border-collapse"},
        e("thead",null, e("tr",null, e("th",{className:TH+" w-[36px]"}, "Nº"), e("th",{className:TH}, "Data"), e("th",{className:TH}, "Classificação"), e("th",{className:TH+" w-[64px]"}, ""))),
        e("tbody",null, linhas.length ? linhas : e("tr",null, e("td",{colSpan:4, className:TD+" text-center"}, "Nenhuma remarcação")))),
      formOc),
    N && e("div",{className:BORDA},
      e("div",{className:CAB}, e("span",null, "Atraso do acerto")),
      e("table",{className:"w-full table-fixed border-collapse"},
        e("thead",null, e("tr",null, e("th",{className:TH}, "Data original"), e("th",{className:TH}, "Dias úteis do sistema"), e("th",{className:TH}, "Dias úteis considerados"))),
        e("tbody",null, e("tr",null,
          e("td",{className:TD+" px-1"}, e("div",{className:"relative"},
            e("span",{className:"pointer-events-none flex h-6 items-center justify-center gap-1 whitespace-nowrap"}, dataBr(dataOrig) || "DD/MM/AAAA", e(Icon,{n:"calendario", s:11, className:"text-[#8A6A12]"})),
            e("input",{type:"date", value:dataOrig, max:hoje, onChange:function(ev){ var v = ev.target.value; setDataOrig(v); if(v) setDias(Math.min(99, diasUteisDeAtraso(v, hoje))); }, "aria-label":"Data original do acerto", className:"absolute inset-0 size-full cursor-pointer opacity-0"}))),
          e("td",{className:TD+" text-center font-bold "+MONO}, calcDias==null ? "—" : String(calcDias)),
          e("td",{className:TD+" px-1"}, e("div",{className:"flex items-center justify-center gap-1"}, passo(-1), e("b",{className:MONO+" w-6 text-center text-[11px]"}, String(dias)), passo(1))))))),
    pedeJustAtr && e("input",{value:justAtr, onChange:function(ev){ setJustAtr(ev.target.value); }, placeholder:"Justificativa da correção do atraso", "aria-label":"Justificativa da correção do atraso", className:CAMPO}),
    e("div",{className:BORDA}, e("div",{className:CAB}, e("span",null, "Resultado das penalidades"),
        e("button",{type:"button", onClick:function(){ setInfo(!info); }, "aria-label":"Explicação das multas", "aria-expanded":info, className:"grid size-6 place-items-center rounded-full font-serif text-[12px] font-bold italic "+(info ? "bg-[#1F1A10] txt-branco" : "bg-white text-[#1F1A10] ring-1 ring-[#C9A13B]/50")}, "i")),
      e(TabelaPenalidades,{rem:rem, at:at})),
    info && e("div",{className:BORDA+" flex flex-col gap-1 p-2 text-[11px]"},
      e("p",{className:"font-bold"}, "Remarcação com multa (comissão em p.p. · brinde em %)"),
      escada.map(function(t, i, arr){ return e("div",{key:"e"+i, className:"flex justify-between gap-2"}, e("span",null, (i+1)+"ª"+(i===arr.length-1 ? " em diante" : "")), e("b",{className:MONO}, pp(t.comissaoPct)+" · "+pc(t.brindePct))); }),
      e("p",null, "A faixa vale pela quantidade de remarcações com multa. Remarcação isenta (causada pela representante, pela Sorelly ou por motivo sério com prova) não pesa."),
      N && e("p",{className:"pt-1 font-bold"}, "Atraso do acerto (dias úteis após a tolerância)"),
      N && linhasAtraso(N).map(function(t, i){ return e("div",{key:"a"+i, className:"flex justify-between gap-2"}, e("span",null, t[0]), e("b",{className:MONO}, t[1])); }),
      N && e("p",null, "Os dias úteis são contados da data original do acerto até hoje. Depois do "+(N.juridicoDiasUteis||30)+"º dia útil perde toda a comissão e todo o brinde.")),
    at.tudo && e("p",{className:"text-center text-[11px] font-bold"}, "Depois do "+(N.juridicoDiasUteis||30)+"º dia útil: perde toda a comissão e todo o brinde (jurídico)."),
    livre
      ? e("div",{key:"livre", className:"flex flex-col gap-1.5"},
          mudouAtr && e("button",{type:"button", disabled:bloqueia, onClick:function(){ p.d({type:"KIT_PRE_ACERTO", id:kit.id, atrasoDias:dias, dataOriginal:dataOrig, diasCalculados:calcDias, justificativa:justAtr.trim(), origem:"manual", por:p.por||""}); setJustAtr(""); },
            className:"h-8 rounded-md bg-[#C9A13B] text-[11px] font-bold txt-branco disabled:opacity-40"}, !dataOrig ? "Informe a data original" : !justAtr.trim() ? "Escreva a justificativa do atraso" : "Salvar atraso"),
          auto0 && !ac && e("button",{type:"button", onClick:abrirRest, className:"h-8 rounded-md bg-white text-[11px] font-bold ring-1 ring-[#C9A13B]/50"}, "Restaurar cálculo automático"))
      : e("button",{type:"button", disabled:bloqueia, onClick:function(){ p.d({type:"KIT_PRE_ACERTO", id:kit.id, atrasoDias:dias, dataOriginal:dataOrig, diasCalculados:calcDias, justificativa:justAtr.trim(), origem:"manual", por:p.por||""}); p.onSalvar(); },
          className:"h-8 rounded-md bg-[#C9A13B] text-[11px] font-bold txt-branco disabled:opacity-40"}, !dataOrig ? "Informe a data original" : pedeJustAtr && !justAtr.trim() ? "Escreva a justificativa" : (p.textoSalvar || "Confirmar e iniciar acerto")));
}
// MULTA SOBRE O VALOR PENDENTE (04/12/2026, multas livres): mostra o que o sistema calculou (Automática) e o que vale (Aplicada). Ela adiciona, edita, retira e restaura, sempre com justificativa.
// aoMudar(valor, justificativa): valor = número em R$ (0 = retirada) ou null (restaurar o cálculo automático). Quem chama decide onde grava (formulário do acerto ou ajuste do acerto finalizado).
function parseReais(t){ var n = Number(String(t||"").replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".")); return isFinite(n) && n>=0 ? Math.round(n*100)/100 : null; }
function MultaValorRep(p){
  var a1 = useState(null), modo = a1[0], setModo = a1[1], a2 = useState(""), val = a2[0], setVal = a2[1], a3 = useState(""), just = a3[0], setJust = a3[1];
  var auto = p.auto||0, atual = p.atual||0, editada = !!p.editada, num = parseReais(val);
  var abre = function(m){ setJust(""); setVal(m==="edit" ? String(atual).replace(".", ",") : ""); setModo(m); };
  var ok = !!just.trim() && (modo!=="edit" || num!=null);
  var sai = function(){ if(p.aoSair) p.aoSair(); };   // dentro da calculadora: confirmar ou cancelar recolhe o bloco (05/12/2026)
  var confirma = function(){ p.aoMudar(modo==="rest" ? null : modo==="ret" ? 0 : num, just.trim()); setModo(null); setJust(""); setVal(""); sai(); };
  var BT = "h-8 min-w-0 flex-1 rounded-md bg-white px-1 text-[11px] font-bold ring-1 ring-[#C9A13B]/50";
  var linha = function(r, v, forte){ return e("tr",{key:r}, e("td",{className:TD+" text-left"+(forte ? " font-bold" : "")}, r), e("td",{className:TD+" "+NUM}, v)); };
  return e("div",{className:BORDA},
    e("div",{className:CAB}, e("span",null, "Multa sobre o valor pendente"),
      !modo && auto===0 && atual===0 && !editada && e("button",{type:"button", onClick:function(){ abre("edit"); }, className:"h-6 rounded-md bg-[#1F1A10] px-2 text-[11px] font-bold txt-branco"}, "+ Adicionar")),   // sem multa: o botão mora no cabeçalho, no mesmo padrão de Remarcações (05/12/2026)
    !(auto===0 && atual===0 && !editada) && e("table",{className:"w-full table-fixed border-collapse"}, e("tbody",null,   // 05/12/2026: sem multa não mostra tabela zerada
      linha("Calculada pelo sistema", BRL(auto)), linha("Aplicada neste acerto", BRL(atual), true), linha("Situação", editada ? "Editada pela representante" : "Automática"))),
    !modo && !(auto===0 && atual===0 && !editada) && e("div",{className:"flex gap-1.5 p-1.5"},
      e("button",{type:"button", onClick:function(){ abre("edit"); }, className:BT}, atual>0 ? "Editar" : "Adicionar multa"),
      atual>0 && e("button",{type:"button", onClick:function(){ abre("ret"); }, className:BT}, "Retirar"),
      editada && e("button",{type:"button", onClick:function(){ abre("rest"); }, className:BT}, "Restaurar")),
    modo && e("div",{className:"flex flex-col gap-1.5 border-t border-[#C9A13B]/60 bg-[#FBF6E8] p-2"},
      e("p",{className:"text-[11px] font-bold"}, modo==="edit" ? (atual>0 ? "Editar a multa" : "Adicionar multa") : modo==="ret" ? "Retirar a multa de "+BRL(atual)+"?" : "Restaurar o cálculo automático ("+BRL(auto)+")?"),
      modo==="edit" && e("input",{value:val, inputMode:"decimal", onChange:function(ev){ setVal(ev.target.value); }, placeholder:"Valor da multa em R$", "aria-label":"Valor da multa", className:CAMPO}),
      e("input",{value:just, onChange:function(ev){ setJust(ev.target.value); }, placeholder:"Justificativa", "aria-label":"Justificativa da multa", className:CAMPO}),
      e("div",{className:"grid grid-cols-2 gap-1.5"},
        e("button",{type:"button", onClick:function(){ setModo(null); sai(); }, className:"h-8 rounded-md bg-white text-[11px] font-bold ring-1 ring-[#C9A13B]/50"}, "Cancelar"),
        e("button",{type:"button", disabled:!ok, onClick:confirma, className:"h-8 rounded-md bg-[#1F1A10] text-[11px] font-bold txt-branco disabled:opacity-40"}, modo==="edit" ? "Confirmar" : modo==="ret" ? "Retirar" : "Restaurar"))));
}
// HISTÓRICO das multas (quem, quando, de, para, justificativa). itens = [{em, por, txt, just}] em qualquer ordem; mostra do mais novo para o mais antigo.
function HistoricoMultas(p){
  var a1 = useState(false), aberto = a1[0], setAberto = a1[1], its = (p.itens||[]).slice().sort(function(x, y){ return (y.em||0)-(x.em||0); });
  if(!its.length) return null;
  return e("div",{className:BORDA},
    e("button",{type:"button", "aria-expanded":aberto, onClick:function(){ setAberto(!aberto); }, className:CAB+" w-full"}, e("span",null, "Histórico das multas ("+its.length+")"), e(Icon,{n:aberto ? "chevrondown" : "chevron", s:12})),
    aberto && e("div",{className:"flex flex-col"}, its.map(function(x, i){ var dt = new Date(x.em||0);
      return e("div",{key:"h"+i, className:"flex flex-col gap-0.5 border-t border-[#C9A13B]/40 bg-white px-2 py-1 text-[11px] text-[#1F1A10]"},
        e("span",{className:"font-bold"}, x.txt), e("span",null, (x.em ? dt.toLocaleDateString("pt-BR")+" "+dt.toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"})+" · " : "")+(x.por||"—")+(x.just ? " · "+x.just : ""))); })));
}
// junta, num só lista, o que mudou nas multas: edições do pré-acerto (kit), correções da multa sobre o pendente feitas antes de finalizar (formulário) e ajustes financeiros do acerto finalizado
function itensHistoricoMultas(kit, form, registro){
  var t = function(v){ var d = v ? new Date(v).getTime() : 0; return isFinite(d) ? d : 0; }, nomeCampo = {remarcacoes:"Remarcações", remarcacao:"Remarcação", atraso:"Atraso", dataOriginal:"Data original", restaurar:"Cálculo automático", multa_pendente:"Multa sobre o pendente"}, o = [];
  ((kit && kit.preAcerto && kit.preAcerto.edicoes) || []).forEach(function(x){ o.push({em:t(x.em), por:x.por, txt:(nomeCampo[x.campo] || x.campo)+": "+x.de+" → "+x.para, just:x.justificativa}); });
  ((registro && registro.ajustesMulta) || []).forEach(function(x){ o.push({em:x.em, por:x.por, txt:"Ajuste do acerto: devido "+BRL(x.de.devido)+" → "+BRL(x.para.devido)+(x.credito>0 ? " · crédito "+BRL(x.credito) : "")+(x.semRecalculo ? " · valor não recalculado" : ""), just:x.justificativa}); });
  return o;
}
var ESTILO_PRE = {BORDA:BORDA, CAB:CAB, TH:TH, TD:TD, NUM:NUM, CAMPO:CAMPO, BTN_ESCURO:"h-6 rounded-md bg-[#1F1A10] px-2 text-[11px] font-bold txt-branco disabled:opacity-40", BTN_CLARO:"h-6 rounded-md bg-white px-2 text-[11px] font-bold text-[#1F1A10] ring-1 ring-[#C9A13B]/50"};   // 05/12/2026: peças de estilo do pré-acerto para quem monta bloco no mesmo padrão
export { PreAcertoRep, TabelaPenalidades, MultaValorRep, HistoricoMultas, itensHistoricoMultas, ESTILO_PRE };
