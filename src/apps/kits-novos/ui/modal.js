// Sorelly Admin · kits novos Curitiba — ui/modal.js
// Extraído de sorelly_admin_kits_novos_curitiba.html sem alterar o corpo das funções.
import { Btn } from "@/apps/kits-novos/ui/button";
import { Icon } from "@/apps/kits-novos/ui/icon";
import { e, useEffect, useRef } from "@/shared/react";

function Modal(p){
  var ref = useRef(null);
  useEffect(function(){
    var d = ref.current; if(!d) return;
    if(p.open && !d.open) d.showModal();
    if(!p.open && d.open) d.close();
  },[p.open]);
  return e("dialog",{ref:ref, onClose:p.onClose,
      className:"m-auto rounded-xl bg-popover p-0 text-popover-foreground ring-1 ring-foreground/10 backdrop:bg-black/60"},
    p.open && e("div",{className:(p.largo ? "w-[min(72rem,95vw)]" : p.medio ? "w-[min(56rem,95vw)]" : "w-[min(34rem,92vw)]")+" flex flex-col "+(p.medio ? "gap-3" : "gap-4")+" p-4 sm:p-5"},   // medio (30/11/2026): Nova revendedora em 4 colunas, mais baixa
      e("div",{className:"flex items-start justify-between gap-3"},
        e("div",null, e("h3",{className:"font-heading text-lg font-semibold tracking-wide"}, p.titulo),
          p.sub && e("p",{className:"text-sm text-muted-foreground"}, p.sub)),
        e("button",{type:"button", "aria-label":"Fechar", onClick:p.onClose, className:"grid size-9 place-items-center rounded-lg hover:bg-muted/50"}, e(Icon,{n:"x"}))),
      p.children,
      e("div",{className:"flex justify-end gap-2 border-t border-border pt-4"},
        e(Btn,{v:"ghost", onClick:p.onClose},"Cancelar"),
        e(Btn,{v:p.perigo?"destructive":"primary", ic:p.icone, disabled:p.desabilitado, onClick:p.onConfirmar}, p.confirmar))));
}

export { Modal };
