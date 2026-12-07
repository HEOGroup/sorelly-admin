// Sorelly Admin · montagem — mobile/pre-acerto-simples.js (05/12/2026, pedido do Marcus: pré-acerto simples; redesenho de 06/12/2026, diretoria)
// Tela inicial do atendimento da representante. Sem penalidade: vencimento, "Sem penalidades", "+ Adicionar" e "Iniciar acerto".
// Com penalidade sugerida: tabela SÓ com Penalidade, Comissão, Brindes, Situação (nenhum botão nem texto entre as linhas).
// Embaixo: "Não aplicar" | "Editar" (50% cada) e "Iniciar acerto" (100%). Os três usam a mesma peça de botão. Nada pede justificativa.
// Não aplicar = um clique: descarta todas as sugestões ainda pendentes. Editar = um botão geral: escolhe a penalidade, ajusta, Confirmar / Retirar / Cancelar.
// PADRONIZAÇÃO DE 07/12/2026 (diretoria): as medidas são as do bloco "Vendas e pagamentos" (referência visual oficial da calculadora):
// caixa branca com borda dourada fina, cabeçalho bege 11 px, linhas de 32 px com texto 13 px normal, valores à direita; botão principal 40 px.
// Edição = tabela "Descrição | Valor" com o campo pequeno dentro da coluna Valor (nada de campo da largura da tela).
// Peça independente: não grava nada. Quem usa recebe as decisões por callbacks e guarda com domain/pre-acerto-sugestao.js (decidir, reconciliar).
import { e, useState } from "@/shared/react";
import { PRAZO_PADRAO, efeitoDe } from "@/apps/montagem/domain/pre-acerto-sugestao";

var CAIXA = "flex flex-col overflow-hidden rounded-lg border border-[#C9A13B]/60 bg-white text-[#111827]";
var BARRA = "flex min-h-8 items-center justify-between gap-2 bg-[#F3EAD3] px-2.5 text-[11px] font-semibold text-[#8A6A12]";
var TH = "h-7 whitespace-nowrap bg-[#F3EAD3] px-1.5 text-[11px] font-semibold text-[#8A6A12]";
var TD = "h-8 whitespace-nowrap border-t border-[#C9A13B]/40 px-1.5 text-[13px]";
var NUM = TD+" text-right tabular-nums";
var TD4 = TD.replace("px-1.5", "px-1"), NUM4 = NUM.replace("px-1.5", "px-1"), TH4 = TH.replace("px-1.5", "px-1");   // tabela de 4 colunas cabe em 360 px sem rolagem lateral
var CAMPO_NUM = "h-7 w-14 rounded-md bg-white px-1.5 text-right text-[13px] tabular-nums text-[#111827] outline-none ring-1 ring-[#C9A13B]/60";
var CAMPO_SEL = "h-7 max-w-full rounded-md bg-white px-1 text-[13px] text-[#111827] outline-none ring-1 ring-[#C9A13B]/60";
// UMA peça de botão (40 px, 13 px, mesmo arredondamento): dourado cheio = ação principal; bege com borda dourada = as outras.
var BTN = "h-10 w-full rounded-lg text-[13px] font-semibold disabled:opacity-40";
var BTN_OURO = BTN+" bg-[#C9A13B] txt-branco", BTN_BEGE = BTN+" bg-[#F3EAD3] text-[#3B2F0B] ring-1 ring-[#C9A13B]/60";
// Ação secundária compacta (Cancelar da edição, Restaurar automático, Ver detalhes, + Adicionar)
var PASSO = "grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white text-[13px] font-semibold text-[#5B4410] ring-1 ring-[#C9A13B]/60 disabled:opacity-40";   // − e + ao lado do número (mesma altura do campo)
var MINI = "h-7 shrink-0 rounded-md bg-white px-2.5 text-[11px] font-semibold text-[#5B4410] ring-1 ring-[#C9A13B]/60 disabled:opacity-40";
var DICA = "block text-[11px] text-[#8A6A12]";
var dataBr = function(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso||""); return m ? m[3]+"/"+m[2]+"/"+m[1] : ""; };
var diaMes = function(iso){ return dataBr(iso).slice(0, 5); };
var pp = function(n){ return n>0 ? "−"+n+" p.p." : "0 p.p."; };
var pc = function(n){ return n>0 ? "−"+n+"%" : "0%"; };
var rotulo = function(x){ var r = diaMes(x.sugerido.referencia); return (x.tipo==="atraso" ? "Atraso" : "Remarcação")+(r ? " · "+r : ""); };
var inicial = function(y){ return String(y.aplicado ? (y.tipo==="atraso" ? y.aplicado.dias : y.aplicado.vez) : (y.tipo==="atraso" ? y.sugerido.dias : y.sugerido.vez)); };
var inteiro = function(t){ var n = Number(t); return t!=="" && isFinite(n) && n>=0 && n===Math.floor(n) ? n : null; };
var linhaDV = function(k, desc, valor, dica){ return e("tr",{key:k}, e("td",{className:TD+" whitespace-normal"}, desc, dica ? e("span",{className:DICA}, dica) : null), e("td",{className:NUM}, valor)); };
var campoNum = function(val, rot, set){ return e("input",{value:val, inputMode:"numeric", "aria-label":rot, onChange:function(ev){ set(ev.target.value.replace(/\D/g, "").slice(0, 2)); }, className:CAMPO_NUM}); };
var cabDV = function(){ return e("thead",null, e("tr",null, e("th",{className:TH+" text-left"}, "Descrição"), e("th",{className:TH+" text-right"}, "Valor"))); };

// Editar geral: tabela Descrição | Valor. Atraso mostra vencimento, dias úteis decorridos (editável), carência e dias sujeitos à multa (vêm do motor).
function EditorPenalidades(p){
  var itens = p.itens, a1 = useState(itens[0].id), id = a1[0], setId = a1[1];
  var x = itens.filter(function(i){ return i.id===id; })[0] || itens[0], atraso = x.tipo==="atraso";
  var a2 = useState(inicial(x)), val = a2[0], setVal = a2[1];
  var n = inteiro(val), prazo = x.sugerido.prazo!=null ? x.sugerido.prazo : p.prazo;
  var troca = function(novo){ setId(novo); setVal(inicial(itens.filter(function(i){ return i.id===novo; })[0])); };
  var feito = function(decisao, dados){ p.aoDecidir(x.id, decisao, dados); p.aoSair(); };   // confirmar ou retirar fecha a edição
  var sug = atraso ? x.sugerido.dias : x.sugerido.vez, difere = n!=null && n!==sug;
  return e("div",{className:"flex flex-col gap-1.5"},
    e("div",{className:CAIXA},
      e("div",{className:BARRA}, e("span",null, "Editar penalidade"), e("button",{type:"button", onClick:p.aoSair, className:MINI}, "Cancelar")),
      e("table",{className:"w-full border-collapse"}, cabDV(),
        e("tbody",null,
          itens.length>1 && e("tr",{key:"pen"}, e("td",{className:TD}, "Penalidade"), e("td",{className:TD+" text-right"},
            e("select",{value:x.id, onChange:function(ev){ troca(ev.target.value); }, "aria-label":"Penalidade", className:CAMPO_SEL}, itens.map(function(y){ return e("option",{key:y.id, value:y.id}, rotulo(y)); })))),
          atraso ? [
            linhaDV("venc", "Vencimento original", diaMes(x.sugerido.referencia) || "Sem data"),
            linhaDV("dec", "Dias úteis decorridos", campoNum(val, "Dias úteis decorridos", setVal), difere ? "sugerido "+sug : ""),
            prazo!=null && linhaDV("car", "Carência", prazo+" dias"),
            prazo!=null && linhaDV("suj", "Dias sujeitos à multa", n==null ? "—" : String(Math.max(0, n-prazo)))
          ] : [
            linhaDV("ult", "Última remarcação", diaMes(x.sugerido.referencia) || "Sem data"),
            linhaDV("vez", "Remarcações com multa", campoNum(val, "Remarcações com multa", setVal), difere ? "sugerido "+sug : "")
          ]))),
    e("div",{className:"grid grid-cols-2 gap-1.5"},
      e("button",{type:"button", onClick:function(){ feito("naoAplicada", {aplicado:atraso ? {dias:0} : {vez:0}, justificativa:""}); }, className:BTN_BEGE}, "Retirar"),
      e("button",{type:"button", disabled:n==null, onClick:function(){ feito("editada", {aplicado:atraso ? {dias:n} : {vez:n}, justificativa:""}); }, className:BTN_OURO}, "Confirmar")));
}

// p: {nome, vencimento (ISO), sugestoes, estado (preAcerto.penalidades), aoDecidir(id, decisao, dados), aoNaoAplicarTodas(), aoAdicionar(), aoIniciar(), textoIniciar, semIniciar, aoSair(), aoFechar()}
function PreAcertoSimples(p){
  var itens = (p.estado && p.estado.itens) || [], pend = itens.filter(function(x){ return x.decisao==="pendente"; }).length;
  var a1 = useState(false), edita = a1[0], setEdita = a1[1];
  var prazo = p.sugestoes && p.sugestoes.atraso && p.sugestoes.atraso.prazo!=null ? p.sugestoes.atraso.prazo : PRAZO_PADRAO;
  var venc = p.vencimento ? "Vencimento "+dataBr(p.vencimento) : "Sem vencimento";
  var sai = function(){ setEdita(false); if(p.aoSair) p.aoSair(); };   // confirmar ou cancelar volta à tabela; dentro da calculadora recolhe o bloco
  var linha = function(x){ var dc = x.decisao, s = dc==="editada" && x.aplicado && p.versao ? efeitoDe(p.versao, x.tipo, x.tipo==="atraso" ? x.aplicado.dias : x.aplicado.vez) : x.sugerido;   // editada: mostra a redução do valor aplicado
    var sit = dc==="pendente" ? "Aguardando" : dc==="confirmada" ? "Confirmada" : dc==="editada" ? "Editada" : "Não aplicada";
    return e("tr",{key:x.id},
      e("td",{className:TD4}, rotulo(x)),
      e("td",{className:NUM4}, s.tudo ? "Tudo" : pp(s.comissaoPct)),
      e("td",{className:NUM4}, s.tudo ? "Tudo" : pc(s.brindePct)),
      e("td",{className:TD4+" "+(dc==="confirmada" || dc==="editada" ? "font-semibold text-[#15803D]" : dc==="pendente" ? "font-semibold text-[#B45309]" : "")}, sit)); };
  return e("div",{className:"flex flex-col gap-1.5 "+(p.semIniciar ? "p-0.5" : "p-1")},
    edita && itens.length>0
      ? e(EditorPenalidades,{itens:itens, prazo:prazo, aoDecidir:p.aoDecidir, aoSair:sai})
      : e("div",{className:CAIXA},
          e("div",{className:BARRA},
            e("span",null, "Penalidades"),   // o nome já aparece no título da tela
            e("div",{className:"flex items-center gap-1"},
              e("button",{type:"button", onClick:p.aoAdicionar, className:MINI}, "+ Adicionar"),
              p.aoFechar && e("button",{type:"button", "aria-label":"Fechar multas do acerto", onClick:p.aoFechar, className:MINI}, "Fechar"))),
          e("table",{className:"w-full border-collapse"},
            itens.length>0 && e("thead",null, e("tr",null, [["Penalidade","text-left"],["Comissão","text-right"],["Brindes","text-right"],["Situação","text-left"]].map(function(t){ return e("th",{key:t[0], className:TH4+" "+t[1]}, t[0]); }))),
            !itens.length && e("tbody",null, e("tr",null, e("td",{colSpan:4, className:TD+" text-center"}, !p.semIniciar && venc+" · ", e("span",{className:"font-semibold text-[#15803D]"}, "Sem penalidades")))),
            itens.length>0 && e("tbody",null, itens.map(linha)))),
    itens.length>0 && !edita && e("div",{className:"grid grid-cols-2 gap-1.5"},
      e("button",{type:"button", disabled:pend===0, onClick:function(){ p.aoNaoAplicarTodas(); sai(); }, className:BTN_BEGE}, "Não aplicar"),
      e("button",{type:"button", onClick:function(){ setEdita(true); }, className:BTN_BEGE}, "Editar")),
    !p.semIniciar && !edita && e("button",{type:"button", onClick:p.aoIniciar, className:BTN_OURO}, p.textoIniciar || "Iniciar acerto"));
}
// BLOCO MULTAS DA CALCULADORA (07/12/2026, diretoria: "simplificação definitiva"). Mesma filosofia, mesmas peças e mesmos botões do pré-acerto.
// Resumo: uma tabela (Redução da comissão, Redução dos brindes, Multa financeira) + Não aplicar | Editar.
// Editar (2ª rodada de 07/12/2026): tabela Descrição | Valor com 3 linhas (Remarcação − n +, Atraso − n +, Multa financeira R$) num rascunho só;
// embaixo Cancelar | Confirmar. Sem sugestão, carência, detalhes nem justificativa na tela (as regras continuam no motor).
// Não grava nada: quem usa aplica pelo motor oficial (aoConfirmar recebe {dias, vez, multa, restaurar, tocado:{dias, vez, multa}}).
var reais = function(t){ var n = Number(String(t||"").replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".")); return isFinite(n) && n>=0 ? Math.round(n*100)/100 : null; };
function MultasResumo(p){
  var a1 = useState(null), rs = a1[0], setRs = a1[1];
  var at = p.atual || {};
  // 07/12/2026 (diretoria): sugestão ainda aguardando abre com o valor SUGERIDO no campo (antes abria 0 e 0) e já conta como escolhida: Confirmar aplica, Cancelar não muda nada.
  // Penalidade já confirmada, editada ou retirada abre com o valor que vale na conta (a decisão dela é preservada).
  var pn = p.pendente || {}, sg = p.sugerido || {};
  var ini = function(k){ return pn[k] && sg[k]!=null ? sg[k] : (at[k]||0); };
  var abre = function(){ setRs({dias:String(ini("dias")), vez:String(ini("vez")), multa:String((at.multa||0).toFixed(2)).replace(".", ","), restaurar:false, tocado:{dias:!!pn.dias, vez:!!pn.vez}}); };
  var muda = function(k, v){ setRs(function(o){ var n = Object.assign({}, o, {restaurar:false}); n[k] = v; n.tocado = Object.assign({}, o.tocado); n.tocado[k] = true; return n; }); };
  var vd = rs && inteiro(rs.dias), vv = rs && inteiro(rs.vez), vm = rs && reais(rs.multa), ok = rs && vd!=null && vv!=null && vm!=null;
  var confirma = function(){ p.aoConfirmar({dias:vd, vez:vv, multa:vm, restaurar:rs.restaurar, tocado:rs.tocado}); setRs(null); };
  var nada = !p.tudo && !(p.comissaoPct>0) && !(p.brindePct>0) && !(at.vez>0) && !(at.dias>0);
  var res = function(r, v, forte){ return e("tr",{key:r}, e("td",{className:TD}, r), e("td",{className:NUM+(forte ? " font-semibold text-[#B45309]" : "")}, v)); };
  // EDIÇÃO (07/12/2026, diretoria, 2ª rodada): só 3 linhas. Remarcação e Atraso com − [n] + (também aceita digitar); Multa financeira em R$.
  // Atraso = o MESMO número que o motor usa (dias úteis contados desde o vencimento; a carência de 5 dias úteis e os percentuais continuam no motor).
  var passo = function(k, rot){ var n = inteiro(rs[k]) || 0, poe = function(v){ muda(k, String(Math.max(0, Math.min(99, v)))); };
    return e("div",{className:"inline-flex items-center gap-1"},
      e("button",{type:"button", "aria-label":"Menos "+rot.toLowerCase(), disabled:n<=0, onClick:function(){ poe(n-1); }, className:PASSO}, "−"),
      e("input",{value:rs[k], inputMode:"numeric", "aria-label":rot, onChange:function(ev){ muda(k, ev.target.value.replace(/\D/g, "").slice(0, 2)); }, className:CAMPO_NUM.replace("w-14", "w-10").replace("text-right", "text-center")}),
      e("button",{type:"button", "aria-label":"Mais "+rot.toLowerCase(), disabled:n>=99, onClick:function(){ poe(n+1); }, className:PASSO}, "+")); };
  if(rs) return e("div",{className:"flex flex-col gap-1.5"},
    e("div",{className:CAIXA},
      e("table",{className:"w-full border-collapse"}, cabDV(),
        e("tbody",null,
          linhaDV("vez", "Remarcação", passo("vez", "Remarcação")),
          linhaDV("dias", "Atraso", passo("dias", "Atraso"))))),   // 07/12/2026 (4ª rodada): a multa sobre o pendente não se edita aqui (regra à parte; o rascunho mantém o valor, sem tocar)
    e("div",{className:"grid grid-cols-2 gap-1.5"},
      e("button",{type:"button", onClick:function(){ setRs(null); }, className:BTN_BEGE}, "Cancelar"),
      e("button",{type:"button", disabled:!ok, onClick:confirma, className:BTN_OURO}, "Confirmar")));
  return e("div",{className:"flex flex-col gap-1.5"},
    e("div",{className:CAIXA},
      e("table",{className:"w-full border-collapse"},
        e("thead",null, e("tr",null, e("th",{className:TH+" text-left"}, "Penalidades aplicadas"), e("th",{className:TH+" text-right"}, "Resultado"))),
        e("tbody",null,
          // 07/12/2026 (diretoria, 4ª rodada): Remarcações, Atraso, Redução da comissão, Redução dos brindes, nesta ordem; números do motor (atual = o que vale na conta).
          // aguardando confirmação: número sugerido com "sugerido" em laranja; as reduções embaixo continuam só com o que já vale na conta
          pn.vez && sg.vez!=null ? res("Remarcações", sg.vez+" · sugerido", true) : res("Remarcações", String(at.vez||0)),
          pn.dias && sg.dias!=null ? res("Atraso", sg.dias+(sg.dias===1 ? " dia útil" : " dias úteis")+" · sugerido", true) : res("Atraso", (at.dias||0)+((at.dias||0)===1 ? " dia útil" : " dias úteis")),
          res("Redução da comissão", p.tudo ? "Toda a comissão" : p.comissaoPct>0 ? "−"+p.comissaoPct+" p.p." : "Sem redução", p.tudo || p.comissaoPct>0),
          res("Redução dos brindes", p.tudo ? "Todo o brinde" : p.brindePct>0 ? "−"+p.brindePct+"%" : "Sem redução", p.tudo || p.brindePct>0)))),
          // multa sobre o valor pendente = regra à parte (04/12/2026): mostrada e editada em Vendas e pagamentos, na linha da cobrança (07/12/2026, Marcus: "Devolver a edição")
    e("div",{className:"grid grid-cols-2 gap-1.5"},
      e("button",{type:"button", disabled:nada && !pn.dias && !pn.vez, onClick:p.aoNaoAplicar, className:BTN_BEGE}, "Não aplicar"),
      e("button",{type:"button", onClick:abre, className:BTN_BEGE}, "Editar")));
}
export { PreAcertoSimples, MultasResumo };
