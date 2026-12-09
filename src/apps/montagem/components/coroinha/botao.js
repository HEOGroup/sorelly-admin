// Sorelly Admin · montagem — components/coroinha/botao.js
// Botão do COROINHA (01/12/2026, pedido do Leonardo): o ajudante do sistema, no canto direito da faixa de abas. Clicar abre a conversa (coroinha/painel.js).
// Leis de UX usadas: Destaque (único botão dourado com brilho na faixa), Alvo fácil (sempre no mesmo canto), Não interromper (o painel não cobre a tela inteira
// nem abre sozinho) e Velocidade percebida (o painel só é baixado no primeiro clique, a casca do sistema não fica mais pesada).
// 09/12/2026: o símbolo é só a estrela de IA (avatar.js), dourada como o texto do botão.
// Efeito discreto: um brilho atravessa o botão a cada 9 s e o ícone balança de leve ao passar o mouse. Quem pede menos animação no computador não vê nada se mexendo (theme.css).
// 09/12/2026: o painel é desenhado direto no corpo da página (portal). Dentro da barra ele ficava preso: a barra tem desfoque de fundo (backdrop-blur),
// que faz o "fixed" do painel valer só dentro dela, e o chat abria invisível.
import { createPortal } from "react-dom";
import { e, React, useState } from "@/shared/react";
import { apiAtiva } from "@/apps/montagem/lib/api";
import { AvatarCoroinhaIA } from "@/apps/montagem/components/coroinha/avatar";

var Painel = React.lazy(function(){ return import("@/apps/montagem/components/coroinha/painel"); });

// contexto: {setor, tela, telas:[...], setores:[...]} (só nomes; o painel junta o esqueleto da tela na hora de perguntar)
function BotaoCoroinha(p){
  var sa = useState(false), aberto = sa[0], setAberto = sa[1];
  var sc = useState(false), carregou = sc[0], setCarregou = sc[1];   // depois do primeiro clique o painel fica montado (a conversa não se perde ao fechar)
  var st = useState(62), topo = st[0], setTopo = st[1];   // o painel abre logo abaixo do botão (não cobre o botão)
  if(!apiAtiva()) return null;
  return e(React.Fragment,null,
    e("button",{type:"button", onClick:function(ev){ var r = ev.currentTarget.getBoundingClientRect(); setTopo(Math.round(r.bottom)+6); setCarregou(true); setAberto(!aberto); }, "aria-expanded":aberto, "aria-label":"Abrir o Coroinha, o ajudante do sistema", title:"Dúvida sobre esta tela? Pergunte ao Coroinha",
        className:"coroinha-botao relative mx-1.5 my-auto flex h-[24px] shrink-0 items-center gap-1.5 overflow-hidden rounded-md border px-2.5 text-[13px] font-semibold text-[#F5D68A] "+(aberto ? "border-[#E8B84B] bg-[#B8862B]/35" : "border-[#B8862B]/70 bg-[#B8862B]/15 hover:bg-[#B8862B]/30")},
      e(AvatarCoroinhaIA,{s:16, className:"coroinha-icone"}),
      e("span",{className:"hidden whitespace-nowrap sm:inline"}, "Pergunte ao Coroinha")),
    carregou && typeof document!=="undefined" && createPortal(e(React.Suspense,{fallback:null}, e(Painel,{aberto:aberto, fechar:function(){ setAberto(false); }, contexto:p.contexto || {}, nome:p.nome || "", topo:topo})), document.body));
}

export { BotaoCoroinha };
