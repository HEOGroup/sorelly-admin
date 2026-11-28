// ACERTO DE EXEMPLO ISOLADO NA ENTRADA DA REPRESENTANTE (Marcus, 28/11/2026): abre pelo endereço /inicio?exemplo=1, dentro do mesmo app que a conta dela usa.
// O estado do exemplo vive SÓ NESTA TELA (useReducer próprio): nada vai para a listagem real, o Financeiro, o rascunho nem o servidor. Ao sair, tudo some.
import { AppRepresentante } from "@/apps/montagem/mobile/representante";
import { Ctx, use } from "@/apps/montagem/state/context";
import { reducer } from "@/apps/montagem/state/reducer";
import { e, useReducer } from "@/shared/react";

function baseExemplo(s){
  var h = new Date(), iso = h.getFullYear()+"-"+String(h.getMonth()+1).padStart(2,"0")+"-"+String(h.getDate()).padStart(2,"0");
  return Object.assign({}, s, {listagens:[{id:"LEXEMPLO", rep:"Sorelly", destino:"Curitiba", viagem:false, horario:"10:00", data:iso, fechada:false, retiradas:[]}], kits:[], lancFin:[], registros:[]});
}
function ExemploRep(){
  var s0 = use().state, r = useReducer(reducer, s0, baseExemplo);
  var l = r[0].listagens[0];
  return e(Ctx.Provider,{value:{state:r[0], dispatch:r[1]}},
    e("div",{className:"fixed inset-0 z-[60] flex flex-col", style:{height:"100dvh", background:"#F2F3F5"}},
      e("div",{className:"flex h-8 flex-none items-center justify-between gap-2 bg-[#92400E] px-3 text-[13px] font-semibold text-white"},
        e("span",null,"Exemplo fictício: nada é gravado"),
        e("button",{type:"button", onClick:function(){ window.location.href = window.location.pathname; }, className:"h-8 cursor-pointer px-2 text-[13px] font-semibold text-white underline"}, "Sair")),
      e("main",{className:"mx-auto flex min-h-0 w-full max-w-[430px] flex-1 flex-col"}, e(AppRepresentante,{l:l, exemplo:true, semMoldura:"cheia"}))));
}
export { ExemploRep };
