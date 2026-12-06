// Sorelly Admin · montagem — mobile/pre-acerto-simples.js (05/12/2026, pedido do Marcus: pré-acerto simples)
// Tela inicial do atendimento da representante. Sem penalidade: nome, vencimento, "Sem penalidades", "+ Adicionar" e "Iniciar acerto".
// Com penalidade sugerida: tabela compacta (Penalidade, Comissão, Brindes, Situação) e botões Confirmar, Editar, Não aplicar.
// Visual: mesmas peças do pré-acerto antigo (ESTILO_PRE: cabeçalho bege, borda dourada, tabela com grade). Mudou só a função, não a cara.
// Peça independente: não grava nada. Quem usa recebe as decisões por callbacks e guarda com domain/pre-acerto-sugestao.js (decidir, reconciliar).
import { e, useState } from "@/shared/react";
import { ESTILO_PRE } from "@/apps/montagem/mobile/pre-acerto-rep";

var BORDA = ESTILO_PRE.BORDA, CAB = ESTILO_PRE.CAB, TH = ESTILO_PRE.TH, TD = ESTILO_PRE.TD, CAMPO = ESTILO_PRE.CAMPO, ESCURO = ESTILO_PRE.BTN_ESCURO, CLARO = ESTILO_PRE.BTN_CLARO;
var dataBr = function(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso||""); return m ? m[3]+"/"+m[2]+"/"+m[1] : ""; };
var pp = function(n){ return n>0 ? "−"+n+" p.p." : "0 p.p."; };
var pc = function(n){ return n>0 ? "−"+n+"%" : "0%"; };

// Uma penalidade = um <tbody> com a linha da tabela, a linha do motivo com os botões e, se aberto, o formulário.
function Sugestao(p){
  var x = p.item, s = x.sugerido, a1 = useState(null), modo = a1[0], setModo = a1[1], a2 = useState(""), val = a2[0], setVal = a2[1], a3 = useState(""), just = a3[0], setJust = a3[1];
  var atraso = x.tipo==="atraso", unidade = atraso ? "dias úteis" : "com multa", sugeridoN = atraso ? s.dias : s.vez;
  var abre = function(m){ setModo(m); setJust(""); setVal(String(x.aplicado ? (atraso ? x.aplicado.dias : x.aplicado.vez) : sugeridoN)); };
  var n = Number(val), valido = val!=="" && isFinite(n) && n>=0 && n===Math.floor(n);
  var ok = !!just.trim() && (modo!=="edit" || valido);
  var sai = function(){ if(p.aoSair) p.aoSair(); };   // dentro da calculadora: confirmar ou cancelar recolhe o bloco
  var confirma = function(){ p.aoDecidir(x.id, modo==="edit" ? "editada" : "naoAplicada", {aplicado:atraso ? {dias:n} : {vez:n}, justificativa:just.trim()}); setModo(null); sai(); };
  // 06/12/2026 (diretoria): "Não aplicar" = um clique. Tira a penalidade da conta, fecha a edição, sem justificativa, sem outra pergunta. Quem, quando e a hora ficam no registro.
  var naoAplica = function(){ p.aoDecidir(x.id, "naoAplicada", {aplicado:atraso ? {dias:0} : {vez:0}, justificativa:""}); setModo(null); sai(); };
  var situacao = x.decisao==="pendente" ? "Aguardando" : x.decisao==="confirmada" ? "Confirmada" : x.decisao==="editada" ? "Editada: "+(atraso ? x.aplicado.dias : x.aplicado.vez)+" "+unidade : "Não aplicada";
  var corSit = x.decisao==="confirmada" ? "text-[#15803D]" : x.decisao==="pendente" ? "text-[#B45309]" : "";
  var ref = dataBr(s.referencia);
  var pendente = x.decisao==="pendente";
  // 06/12/2026 (Marcus): decidida = só a tabela resumida (Editar compacto na Situação); o texto de carência e o "Não aplicar" moram dentro do Editar
  return e("tbody",null,
    e("tr",null,
      e("td",{className:TD+" font-bold"}, (atraso ? "Atraso" : "Remarcação")+(ref ? " · "+ref : "")),
      e("td",{className:TD+" text-center tabular-nums"}, s.tudo ? "Tudo" : pp(s.comissaoPct)),
      e("td",{className:TD+" text-center tabular-nums"}, s.tudo ? "Tudo" : pc(s.brindePct)),
      e("td",{className:TD+" text-center"},
        e("span",{className:"font-bold "+corSit}, situacao),
        !pendente && !modo && e("button",{type:"button", onClick:function(){ abre("edit"); }, className:"ml-1 h-5 rounded-md bg-white px-1.5 text-[11px] font-bold text-[#1F1A10] ring-1 ring-[#C9A13B]/50"}, "Editar"))),
    pendente && !modo && e("tr",null,
      e("td",{colSpan:4, className:TD+" h-auto py-1"},   // aguardando: só os três botões compactos; o texto de carência fica dentro do Editar
        e("div",{className:"flex justify-end gap-1"},
          e("button",{type:"button", onClick:function(){ p.aoDecidir(x.id, "confirmada", {}); sai(); }, className:ESCURO}, "Confirmar"),
          e("button",{type:"button", onClick:function(){ abre("edit"); }, className:CLARO}, "Editar"),
          e("button",{type:"button", onClick:naoAplica, className:CLARO}, "Não aplicar")))),
    modo && e("tr",null,
      e("td",{colSpan:4, className:"border border-[#C9A13B]/60 bg-[#FBF6E8] p-1.5"},
        e("div",{className:"flex flex-col gap-1.5"},
          e("p",{className:"text-[11px]"}, s.motivo),
          modo==="edit" && e("input",{value:val, inputMode:"numeric", onChange:function(ev){ setVal(ev.target.value.replace(/\D/g, "")); }, placeholder:atraso ? "Dias úteis de atraso" : "Remarcações com multa", "aria-label":atraso ? "Dias úteis de atraso" : "Remarcações com multa", className:CAMPO}),
          e("input",{value:just, onChange:function(ev){ setJust(ev.target.value); }, placeholder:"Justificativa", "aria-label":"Justificativa", className:CAMPO}),
          e("div",{className:"grid gap-1.5 "+(modo==="edit" && x.decisao!=="naoAplicada" ? "grid-cols-3" : "grid-cols-2")},   // botões do formulário: mesma altura do campo (h-8) e mesma largura
            e("button",{type:"button", onClick:function(){ setModo(null); sai(); }, className:CLARO+" !h-8"}, "Cancelar"),
            modo==="edit" && x.decisao!=="naoAplicada" && e("button",{type:"button", onClick:naoAplica, className:CLARO+" !h-8"}, "Não aplicar"),
            e("button",{type:"button", disabled:!ok, onClick:confirma, className:ESCURO+" !h-8"}, "Confirmar"))))));
}

// p: {nome, vencimento (ISO), sugestoes:{itens, semPenalidades, semVencimento}, estado (preAcerto.penalidades), aoDecidir(id, decisao, dados), aoAdicionar(), aoIniciar(), textoIniciar, semIniciar, aoSair(), aoFechar()}
function PreAcertoSimples(p){
  var su = p.sugestoes || {itens:[], semPenalidades:true}, itens = (p.estado && p.estado.itens) || [], pend = itens.filter(function(x){ return x.decisao==="pendente"; }).length;
  var venc = p.vencimento ? "Vencimento do acerto: "+dataBr(p.vencimento) : "Sem data de vencimento";
  return e("div",{className:"flex flex-col gap-1 "+(p.semIniciar ? "p-0.5" : "p-1.5")},
    e("div",{className:BORDA},
      e("div",{className:ESTILO_PRE.CAB},
        e("span",null, "Penalidades"),   // o nome já aparece no título da tela
        e("div",{className:"flex items-center gap-1"},
          e("button",{type:"button", onClick:p.aoAdicionar, className:ESCURO+" min-w-[4.75rem]"}, "+ Adicionar"),
          p.aoFechar && e("button",{type:"button", "aria-label":"Fechar multas do acerto", onClick:p.aoFechar, className:CLARO+" min-w-[4.75rem]"}, "Fechar ×"))),
      e("table",{className:"w-full border-collapse"},
        itens.length>0 && e("thead",null, e("tr",null, ["Penalidade","Comissão","Brindes","Situação"].map(function(t){ return e("th",{key:t, className:TH}, t); }))),
        !itens.length && e("tbody",null, e("tr",null, e("td",{colSpan:4, className:TD+" text-center"}, !p.semIniciar && venc+" · ", e("b",{className:"text-[#15803D]"}, "Sem penalidades")))),
        itens.map(function(x){ return e(Sugestao,{key:x.id, item:x, aoDecidir:p.aoDecidir, aoSair:p.aoSair}); }),
        null)),   // vencimento só aparece sem penalidade; com penalidade a data de referência já está na linha
    !p.semIniciar && e("button",{type:"button", onClick:p.aoIniciar, className:"h-8 rounded-md bg-[#C9A13B] text-[11px] font-bold txt-branco"}, p.textoIniciar || "Iniciar acerto"));
}
export { PreAcertoSimples };
