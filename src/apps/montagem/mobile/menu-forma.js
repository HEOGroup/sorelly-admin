// Menu suspenso das formas de pagamento do acerto: mesmo visual do menu de brindes (27/11/2026, Marcus).
import { Icon } from "@/apps/montagem/ui/icon";
import { e, useState } from "@/shared/react";

export function MenuForma(p){
  var s = useState(false), aberto = s[0], setAberto = s[1];
  var atual = (p.opcoes || []).find(function(o){ return o.k === p.value; });
  return e("div", {className:p.compacto ? "relative w-[4.5rem] shrink-0" : "relative"},
    e("button", {type:"button", "aria-label":p.label, "aria-expanded":aberto, onClick:function(){ setAberto(!aberto); },
        className:"flex h-8 w-full items-center justify-between gap-2 rounded-lg border-2 border-[#C9A13B] bg-white px-2 text-left text-[13px] text-[#111827] outline-none"},
      e("span", {className:"min-w-0 flex-1"}, atual ? atual.label : "Escolha a forma"),
      e(Icon, {n:aberto ? "chevrondown" : "chevron", s:15, className:"text-[#7A5D12]"})),
        aberto && e("div", {className:(p.compacto ? "absolute left-0 top-full w-full" : "relative")+" z-30 mt-1 flex max-h-[216px] flex-col overflow-y-auto rounded-lg border-2 border-[#C9A13B] bg-white shadow-2xl"},
      (p.opcoes || []).map(function(o){
        return e("button", {key:o.k, type:"button", onClick:function(){ setAberto(false); p.onChange(o.k); },
            className:"flex min-h-8 w-full items-center px-2 text-left text-[13px] hover:bg-[#F6EFDF] "+(o.k === p.value ? "bg-[#F6EFDF] font-bold text-[#7A5D12]" : "text-[#111827]")}, o.label);
      })));
}
