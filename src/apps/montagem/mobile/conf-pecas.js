// Sorelly Admin — mobile/conf-pecas.js
// Conferência das peças do kit, no app da representante (a leitura pela câmera fica para o app de verdade; aqui se toca na peça ou se digita o código) (kit novo e acerto + kit). Depois de explicar as regras ela clica em
// "Liberar kit", vê o resumo (condicionais, peças e valor) e "Começar a bipar". Cada peça lida ganha o OK; código que não é do kit dá erro.
// Ao finalizar, o que faltou (ou veio a mais) sobe como erro de quem bipou o kit na empresa. No computador não há leitor de código de barras:
// ficam o campo para digitar o código e o botão de simular a leitura (para testar).
import { condicionaisDoKit, descBonita, itensDe, resultado, rotuloUnidade, totaisDe, totaisKit, unidadesLinhas } from "@/apps/montagem/domain/conferencia-pecas";
import { nomeDe } from "@/apps/montagem/domain/equipe";
import { useCondsReais } from "@/apps/montagem/mobile/conds-reais";
import { LeitorCamera } from "@/apps/montagem/mobile/leitor-camera";
import { Icon } from "@/apps/montagem/ui/icon";
import { MONO } from "@/apps/montagem/ui/input";
import { e, useState } from "@/shared/react";
import React from "react";

var BR = function(n){ return "R$ "+Number(n||0).toLocaleString("pt-BR",{minimumFractionDigits:2, maximumFractionDigits:2}); };
var BTN = "h-12 w-full rounded-2xl bg-[#C9A13B] text-[14px] font-bold txt-branco disabled:opacity-40";
// 03/11/2026 (Marcus): ainda não dá para bipar. Por enquanto a representante só CONFIRMA A QUANTIDADE de peças de cada condicional. Quando a bipagem estiver pronta, trocar para true (o código de bipar continua abaixo).
// 24/11/2026 (Marcus: "precisa ter a câmera para bipar; se não bipar, digita o código"): bipagem LIGADA de novo, com a câmera (mobile/leitor-camera.js) e o campo para digitar o código. A peça não se marca mais só com um toque.
var BIPAR_ATIVO = true;
var CARD = "rounded-2xl bg-white p-3 ring-1 ring-[#E5E7EB]";

function ConfPecas(p){
  var s = p.s, d = p.d, k = p.k, conf = (s.confBip||{})[k.id] || {};
  var real = useCondsReais(s, d, k);   // condicionais reais da DevMaster (05/11/2026)
  var conds = condicionaisDoKit(k), tot = totaisKit(conds);
  var cd = useState(""), codigo = cd[0], setCodigo = cd[1];
  var nt = useState(""), notaTxt = nt[0], setNotaTxt = nt[1];   // peças que faltaram, anotadas pela representante (opcional)
  var qt = useState({}), contadas = qt[0], setContadas = qt[1];   // quantidade contada de cada condicional (sem bipagem)
  var ab = useState(null), aberta = ab[0], setAberta = ab[1], cf = useState(false), confirmar = cf[0], setConfirmar = cf[1];
  var mc = useState(false), soContagem = mc[0], setSoContagem = mc[1];   // 26/11/2026 (Marcus): botão "Conferir só por contagem" no lugar da câmera
  var cm = useState(true), camera = cm[0], setCamera = cm[1];   // a câmera abre sozinha ao começar a bipar; "Fechar a câmera" deixa só o campo de digitar
  var bipadora = k.bipId ? nomeDe(k.bipId) : "—", montadora = k.montId ? nomeDe(k.montId) : "—";
  var lido = function(c, i){ return Math.min(i.qtd, (conf.lidos||{})[c.numero+"|"+i.codigo]||0); };
  var lidas = conds.reduce(function(t,c){ return t+itensDe(c).reduce(function(x,i){ return x+lido(c,i); },0); },0);
  var bipar = function(c){ if(!c) return; d({type:"CONF_BIPAR", kitId:k.id, codigo:c}); };
  var proxima = function(){ var r = null; conds.some(function(c){ return itensDe(c).some(function(i){ if(lido(c,i)<i.qtd){ r = i; return true; } return false; }); }); return r; };

  // Resumo em UMA tabela alinhada (Marcus, 24/11/2026: "tudo tem que ficar mais alinhado"): colunas fixas, nada quebra de linha, total no rodapé.
  var GRADE = "grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem_6.5rem] items-center gap-x-2 px-3";
  var cel = "whitespace-nowrap text-right "+MONO;
  var resumo = e("div",{className:"flex flex-col gap-2"},
    e("div",{className:"overflow-hidden rounded-xl bg-[#F9FAFB] ring-1 ring-[#E5E7EB]"},
      e("div",{className:GRADE+" h-8 bg-[#F3F4F6] text-[11px] font-bold uppercase tracking-wide text-[#6B7280]"},
        e("span",null,"Condicional"), e("span",{className:"text-right"},"Modelos"), e("span",{className:"text-right"},"Peças"), e("span",{className:"text-right"},"Valor")),
      conds.map(function(c){ var t = totaisDe(c); return e("div",{key:c.numero, className:GRADE+" min-h-9 border-t border-[#E5E7EB] text-[13px] text-[#111827]"},
        e("b",{className:"whitespace-nowrap"}, c.numero), e("span",{className:cel}, t.modelos), e("span",{className:cel}, t.pecas), e("span",{className:cel}, BR(t.valor))); }),
      e("div",{className:GRADE+" min-h-9 border-t-2 border-[#D1D5DB] bg-[#F3F4F6] text-[13px] font-bold text-[#111827]"},
        e("span",{className:"whitespace-nowrap"},"Total"), e("span",{className:cel}, tot.modelos), e("span",{className:cel}, tot.pecas), e("span",{className:cel}, BR(tot.valor)))),
    e("p",{className:"text-[11.5px] text-[#6B7280]"},"Bipado na empresa por "+bipadora+" · montado por "+montadora));

  // sem condicional real da DevMaster não há o que conferir (nada de peça inventada)
  if(!conds.length) return e("p",{className:"rounded-xl bg-[#FEE2E2] px-3 py-2 text-[12.5px] font-semibold text-[#991B1B]"}, real.aviso || "Sem condicional da DevMaster para este kit.");
  // 1) liberar
  if(!conf.lib) return e("div",{className:"flex flex-col gap-2.5"},
    e("p",{className:"text-[12.5px] text-[#374151]"},"Depois de explicar as regras para a revendedora, libere o kit para entregar e conferir as peças."), resumo,
    e("button",{onClick:function(){ d({type:"CONF_LIBERAR", kitId:k.id}); }, className:BTN},"Liberar kit"));
  // 2) sem bipagem: a representante digita quantas peças contou em cada condicional
  if(!conf.ini && (!BIPAR_ATIVO || soContagem)){
    var total = contadas.total, temTotal = total!==undefined && total!=="";
    var muda = function(v){ setContadas({total: v==="" ? "" : Math.max(0, parseInt(v, 10)||0)}); };
    return e("div",{className:"flex flex-col gap-2.5"},
      e("p",{className:"rounded-xl bg-[#F6EFDF] px-3 py-2 text-center text-[13px] font-bold text-[#161616]"},"✓ Kit liberado"),
      e("p",{className:"text-[13px] text-[#374151]"},"Conte todas as peças do kit juntas, misturadas, e digite o total."),
      e("div",{className:CARD+" flex items-center justify-between gap-2"},
        e("span",{className:"flex min-w-0 flex-col"}, e("b",{className:"text-[13px] text-[#111827]"},"Total de peças do kit"), e("span",{className:MONO+" text-[12px] text-[#6B7280]"},"esperadas "+tot.pecas+" peças")),
        e("span",{className:"flex shrink-0 items-center gap-1.5"},
          e("button",{type:"button", "aria-label":"Menos uma peça", onClick:function(){ muda((total||0)-1); }, className:"grid size-9 place-items-center rounded-lg bg-[#F3F4F6] text-[16px] font-bold text-[#111827]"},"−"),
          e("input",{value:temTotal ? total : "", inputMode:"numeric", placeholder:"0", "aria-label":"Total de peças contadas", onChange:function(ev){ muda(ev.target.value.replace(/\D/g,"")); }, className:"h-10 w-20 rounded-lg bg-white px-2 text-center text-[14px] font-bold text-[#111827] outline-none ring-1 ring-[#E5E7EB] "+MONO}),
          e("button",{type:"button", "aria-label":"Mais uma peça", onClick:function(){ muda((total||0)+1); }, className:"grid size-9 place-items-center rounded-lg bg-[#F3F4F6] text-[16px] font-bold text-[#111827]"},"+"))),
      e("button",{disabled:!temTotal, onClick:function(){ d({type:"CONF_QTD", kitId:k.id, total:total}); }, className:BTN},"Confirmar a quantidade"),
      !temTotal && e("p",{className:"text-center text-[12px] text-[#6B7280]"},"Digite o total de peças contadas."));
  }
  // 2) começar a bipar
  if(!conf.ini) return e("div",{className:"flex flex-col gap-2.5"},
    e("p",{className:"rounded-xl bg-[#F6EFDF] px-3 py-2 text-center text-[13px] font-bold text-[#161616]"},"✓ Kit liberado"), resumo,
    e("button",{onClick:function(){ d({type:"CONF_INICIAR", kitId:k.id}); }, className:BTN},"Começar a bipar com a câmera"),
    e("button",{onClick:function(){ setSoContagem(true); }, className:"h-12 w-full rounded-2xl bg-[#3F3F46] text-[14px] font-bold txt-branco"},"Conferir só por contagem"));
  // 4) resultado
  if(conf.fim){ var r = conf.resultado; return e("div",{className:"flex flex-col gap-2.5"},
    r.erros===0 ? e("div",{className:"flex flex-col gap-1 rounded-xl bg-[#DCFCE7] px-3 py-2.5"}, e("b",{className:"text-[13px] text-[#15803D]"},"Conferência concluída: "+r.lidas+" de "+r.esperadas+" peças, sem faltas."), r.nSobras>0 && e("span",{className:"text-[12px] text-[#92400E]"}, r.porQuantidade ? "Sobraram "+r.nSobras+" peça(s) no total." : "Peça(s) de outro kit (ficaram com a revendedora, só registrado): "+r.sobras.map(function(x){ return x.codigo; }).join(", ")))
    : e("div",{className:"flex flex-col gap-1.5 rounded-xl bg-[#FEE2E2] px-3 py-2.5"},
        e("b",{className:"text-[13px] text-[#991B1B]"}, r.porQuantidade ? "Quantidade conferida: "+r.lidas+" de "+r.esperadas+" peças" : "Conferência concluída com "+r.erros+(r.erros===1 ? " erro" : " erros")),
        r.nFaltas>0 && e("span",{className:"text-[12px] text-[#991B1B]"}, r.porQuantidade ? "Faltaram "+r.nFaltas+" peça(s) no total." : "Faltaram "+r.nFaltas+" peça(s): "+r.faltas.map(function(f){ return Array(Math.max(1, f.qtd||1)).fill(f.codigo).join(", "); }).join(", ")),
        r.nSobras>0 && e("span",{className:"text-[12px] text-[#92400E]"},"Peça(s) de outro kit (ficaram com a revendedora, só registrado): "+r.sobras.map(function(x){ return x.codigo; }).join(", ")),
        e("span",{className:"text-[11.5px] text-[#991B1B]"}, "Registrado como erro de "+bipadora+" (quem bipou o kit) no Consolidado e na Listagem.")),
    r.porQuantidade && r.erros>0 && e("div",{className:CARD+" flex flex-col gap-2"},
      e("b",{className:"text-[13px] text-[#111827]"},"Sabe quais peças faltaram?"),
      conf.nota ? e("p",{className:"text-[13px] text-[#374151]"},"Anotado: "+conf.nota)
        : e(React.Fragment,null,
            e("p",{className:"text-[12.5px] text-[#6B7280]"},"Se souber, anote os códigos ou os nomes. É opcional."),
            e("input",{value:notaTxt, maxLength:200, placeholder:"Ex.: AB123, CD456", "aria-label":"Peças que faltaram", onChange:function(ev){ setNotaTxt(ev.target.value); }, className:"h-10 rounded-lg bg-white px-3 text-[13px] text-[#111827] outline-none ring-1 ring-[#E5E7EB]"}),
            e("button",{disabled:!notaTxt.trim(), onClick:function(){ d({type:"CONF_NOTA", kitId:k.id, nota:notaTxt.trim()}); setNotaTxt(""); }, className:"h-10 rounded-xl bg-[#3F3F46] text-[13px] font-bold txt-branco disabled:opacity-40"},"Salvar anotação"))),
    p.onContinuar && e("button",{onClick:p.onContinuar, className:BTN},"Continuar"),
    e("button",{onClick:function(){ d({type:"CONF_REINICIAR", kitId:k.id}); }, className:"h-9 rounded-xl bg-[#F3F4F6] text-[12px] font-semibold text-[#6B7280]"},"Contar de novo")); }
  // 3) bipando
  var ult = conf.ultimo, pct = tot.pecas ? Math.round(lidas/tot.pecas*100) : 0, falta = tot.pecas-lidas;
  var aviso = !ult ? null : ult.tipo==="ok" ? ["#DCFCE7","#15803D","✓ OK · "+ult.codigo+" · "+descBonita(ult.desc)]
    : ult.tipo==="repetida" ? ["#FEF3C7","#92400E","Já conferida: "+ult.codigo+". Peça lida de novo, não conta."]
    : ["#FEF3C7","#92400E","Peça "+ult.codigo+" não é deste kit. Pode deixar com a revendedora: fica só registrado."];
  return e("div",{className:"flex flex-col gap-2.5"},
    e("div",{className:"flex flex-col gap-1"},
      e("div",{className:"flex items-center justify-between text-[12.5px] font-bold text-[#111827]"}, e("span",null,"Conferidas "+lidas+" de "+tot.pecas), e("span",{className:MONO},pct+"%")),
      e("span",{className:"h-2 overflow-hidden rounded-full bg-[#E5E7EB]"}, e("span",{className:"block h-full rounded-full bg-[#16A34A]", style:{width:pct+"%"}}))),
    camera ? e(LeitorCamera,{aoLer:bipar, aoFechar:function(){ setCamera(false); }})
      : e("button",{type:"button", onClick:function(){ setCamera(true); }, className:BTN},"Abrir a câmera para bipar"),
    e("p",{className:"text-[12px] text-[#6B7280]"},"Aponte a câmera para as listras da etiqueta de cada peça. Se a etiqueta não ler, digite o código da peça (ex.: CL2542). Peça que não é deste kit: pode deixar com a revendedora, só fica registrado."),
    e("form",{onSubmit:function(ev){ ev.preventDefault(); bipar(codigo); setCodigo(""); }, className:"flex gap-1.5"},
      e("input",{value:codigo, onChange:function(ev){ setCodigo(ev.target.value); }, placeholder:"ou digite o código da peça", autoCapitalize:"characters", className:"h-10 min-w-0 flex-1 rounded-lg bg-white px-3 text-[13px] text-[#111827] outline-none ring-1 ring-black/10"}),
      e("button",{type:"submit", className:"h-10 shrink-0 rounded-lg bg-[#C9A13B] px-4 text-[12.5px] font-bold txt-branco"},"Bipar")),
    aviso && e("p",{className:"rounded-xl px-3 py-2 text-[12.5px] font-bold", style:{background:aviso[0], color:aviso[1]}}, aviso[2]),
    conds.map(function(c){ var its = itensDe(c), feitas = its.reduce(function(t,i){ return t+lido(c,i); },0), tp = its.reduce(function(t,i){ return t+i.qtd; },0), on = aberta===c.numero || (aberta===null && conds.length===1);
      return e("div",{key:c.numero, className:CARD+" flex flex-col gap-1.5 p-2!"},
        e("button",{onClick:function(){ setAberta(on ? "" : c.numero); }, className:"flex items-center gap-2 px-1 py-1 text-left"},
          e("b",{className:"flex-1 text-[13px] text-[#111827]"},"Condicional "+c.numero), e("span",{className:MONO+" text-[12px] font-bold "+(feitas===tp ? "text-[#15803D]" : "text-[#6B7280]")}, feitas+"/"+tp),
          e(Icon,{n:on ? "chevrondown" : "chevron", s:14, className:"text-[#6B7280]"})),
        on && c.grupos.map(function(g){ var gf = g.itens.reduce(function(t,i){ return t+lido(c,i); },0), gt = g.itens.reduce(function(t,i){ return t+i.qtd; },0);
          return e("div",{key:g.cod, className:"flex flex-col gap-1"},
            e("p",{className:"mt-1 flex items-center justify-between rounded-lg bg-[#F3F4F6] px-2 py-1 text-[11px] font-bold text-[#6B7280]"}, e("span",null,g.nome), e("span",{className:MONO}, gf+"/"+gt)),
            g.itens.map(function(i){ var l = lido(c,i);   // uma linha por unidade (03/12/2026, Marcus): o mesmo código com 2 unidades aparece em 2 linhas, nunca agrupado
              return unidadesLinhas(i, l).map(function(un){ var ok = un.ok;
              return e("div",{key:i.codigo+"#"+un.u,
                className:"flex items-start gap-2 rounded-lg px-2 py-1.5 text-left "+(ok ? "bg-[#F0FDF4]" : "bg-white ring-1 ring-[#F3F4F6]")},
                e("span",{className:"mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-black "+(ok ? "bg-[#16A34A] txt-branco" : "bg-[#E5E7EB] text-[#9CA3AF]")}, ok ? "✓" : ""),
                e("span",{className:"min-w-0 flex-1"}, e("b",{className:MONO+" block text-[12px] text-[#111827]"}, i.codigo+(i.qtd>1 ? "  "+rotuloUnidade(un) : "")), e("span",{className:"block text-[11px] leading-tight text-[#6B7280]"}, descBonita(i.desc))),
                e("span",{className:"flex shrink-0 flex-col items-end"}, e("b",{className:MONO+" text-[11.5px] "+(ok ? "text-[#15803D]" : "text-[#6B7280]")}, ok ? "1/1" : "0/1"), e("span",{className:MONO+" text-[10.5px] text-[#6B7280]"}, BR(i.valor)))); }); })); })); }),
    (conf.erros||[]).length>0 && e("div",{className:"flex flex-col gap-1 rounded-xl bg-[#FEF3C7] px-3 py-2"},
      e("b",{className:"text-[12.5px] text-[#92400E]"},"Peças de outro kit — pode deixar, só registrado ("+conf.erros.length+")"), e("span",{className:MONO+" text-[12px] text-[#92400E]"}, conf.erros.map(function(x){ return x.codigo; }).join(", "))),
    !confirmar ? e("button",{onClick:function(){ setConfirmar(true); }, className:BTN},"Finalizar a conferência")
    : e("div",{className:"flex flex-col gap-2 rounded-2xl bg-[#FEF3C7] p-3"},
        e("p",{className:"text-[12.5px] font-bold text-[#92400E]"}, falta>0 ? "Ainda faltam "+falta+" peça(s). Ao finalizar elas viram ERRO de "+bipadora+"." : "Tudo conferido. Finalizar?"),
        e("div",{className:"flex gap-2"},
          e("button",{onClick:function(){ setConfirmar(false); }, className:"h-10 flex-1 rounded-xl bg-white text-[12.5px] font-bold text-[#111827] ring-1 ring-[#E5E7EB]"},"Voltar"),
          e("button",{onClick:function(){ setConfirmar(false); d({type:"CONF_FINALIZAR", kitId:k.id}); }, className:"h-10 flex-1 rounded-xl bg-[#C9A13B] text-[12.5px] font-bold txt-branco"},"Sim, finalizar"))));
}

// Contagem do TOTAL de peças, dentro da própria tela (Marcus, 03/11/2026): a representante conta tudo junto, sem sair da tela da entrega. Sem bipagem por enquanto (BIPAR_ATIVO).
function ContagemTotal(p){
  var s = p.s, d = p.d, k = p.k, conf = (s.confBip||{})[k.id] || {}, tot = totaisKit(condicionaisDoKit(k)), r = conf.fim ? conf.resultado : null;
  var vt = useState(""), valor = vt[0], setValor = vt[1], nt = useState(""), notaTxt = nt[0], setNotaTxt = nt[1];
  var tem = valor!=="" && valor!==undefined, muda = function(v){ setValor(v==="" ? "" : Math.max(0, parseInt(v, 10)||0)); };
  if(r) return e("div",{className:"flex flex-col gap-2"},
    e("div",{className:"flex flex-col gap-1 rounded-xl px-3 py-2.5 "+(r.erros ? "bg-[#FEE2E2]" : "bg-[#F6EFDF]")},
      e("b",{className:"text-[13px] "+(r.erros ? "text-[#991B1B]" : "text-[#161616]")}, "Quantidade conferida: "+r.lidas+" de "+r.esperadas+" peças"),
      r.nFaltas>0 && e("span",{className:"text-[12.5px] text-[#991B1B]"},"Faltaram "+r.nFaltas+" peça(s) no total."),
      r.nSobras>0 && e("span",{className:"text-[12.5px] text-[#92400E]"},"Sobraram "+r.nSobras+" peça(s) no total."),
      r.erros>0 && e("span",{className:"text-[12px] text-[#991B1B]"},k.bipId ? "Registrado como erro de "+nomeDe(k.bipId)+" (quem bipou o kit)." : "Registrado como erro de bipagem. O kit está sem o nome de quem bipou.")),
    r.porQuantidade && r.erros>0 && (conf.nota
      ? e("p",{className:"text-[13px]"},"Peças que faltaram, anotadas: "+conf.nota)
      : e("div",{className:"flex flex-col gap-1.5"},
          e("p",{className:"text-[12.5px]"},"Sabe quais peças faltaram? Anote (opcional)."),
          e("input",{value:notaTxt, maxLength:200, placeholder:"Ex.: AB123, CD456", "aria-label":"Peças que faltaram", onChange:function(ev){ setNotaTxt(ev.target.value); }, className:"h-10 rounded-lg bg-white px-3 text-[13px] text-[#111827] outline-none ring-1 ring-[#E5E7EB]"}),
          e("button",{disabled:!notaTxt.trim(), onClick:function(){ d({type:"CONF_NOTA", kitId:k.id, nota:notaTxt.trim()}); setNotaTxt(""); }, className:"h-10 rounded-xl bg-[#3F3F46] text-[13px] font-bold txt-branco disabled:opacity-40"},"Salvar anotação"))),
    e("button",{onClick:function(){ d({type:"CONF_REINICIAR", kitId:k.id}); setValor(""); }, className:"h-9 rounded-xl bg-[#F3F4F6] text-[12.5px] font-semibold text-[#6B7280]"},"Contar de novo"));
  return e("div",{className:"flex flex-col gap-2"},
    e("p",{className:"text-[13px]"},"Conte todas as peças do kit juntas, misturadas, e digite o total."),
    e("div",{className:"flex items-center justify-between gap-2"},
      e("span",{className:"flex min-w-0 flex-col"}, e("b",{className:"text-[13px]"},"Total de peças"), e("span",{className:MONO+" text-[12px]"},"esperadas "+tot.pecas)),
      e("span",{className:"flex shrink-0 items-center gap-1.5"},
        e("button",{type:"button", "aria-label":"Menos uma peça", onClick:function(){ muda((valor||0)-1); }, className:"grid size-9 place-items-center rounded-lg bg-[#F3F4F6] text-[16px] font-bold text-[#111827]"},"−"),
        e("input",{value:tem ? valor : "", inputMode:"numeric", placeholder:"0", "aria-label":"Total de peças contadas", onChange:function(ev){ muda(ev.target.value.replace(/\D/g,"")); }, className:"h-10 w-20 rounded-lg bg-white px-2 text-center text-[14px] font-bold text-[#111827] outline-none ring-1 ring-[#E5E7EB] "+MONO}),
        e("button",{type:"button", "aria-label":"Mais uma peça", onClick:function(){ muda((valor||0)+1); }, className:"grid size-9 place-items-center rounded-lg bg-[#F3F4F6] text-[16px] font-bold text-[#111827]"},"+"))),
    e("button",{disabled:!tem, onClick:function(){ d({type:"CONF_QTD", kitId:k.id, total:valor}); }, className:"h-10 rounded-xl bg-[#C9A13B] text-[13px] font-bold txt-branco disabled:opacity-40"},"Confirmar a quantidade"));
}

export { ConfPecas, ContagemTotal };
