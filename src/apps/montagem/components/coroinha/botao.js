// Sorelly Admin · montagem — components/coroinha/botao.js
// Botão do COROINHA (01/12/2026, pedido do Leonardo): o ajudante do sistema, no canto direito da faixa de abas. Clicar abre a conversa (coroinha/painel.js).
// Leis de UX usadas: Destaque (único botão dourado com brilho na faixa), Alvo fácil (sempre no mesmo canto), Não interromper (o painel não cobre a tela inteira
// nem abre sozinho) e Velocidade percebida (o painel só é baixado no primeiro clique, a casca do sistema não fica mais pesada).
// 09/12/2026: o símbolo é só a estrela de IA (avatar.js), dourada como o texto do botão.
// Efeito discreto: um brilho atravessa o botão a cada 9 s e o ícone balança de leve ao passar o mouse. Quem pede menos animação no computador não vê nada se mexendo (theme.css).
// 09/12/2026: o painel é desenhado direto no corpo da página (portal). Dentro da barra ele ficava preso: a barra tem desfoque de fundo (backdrop-blur),
// que faz o "fixed" do painel valer só dentro dela, e o chat abria invisível.
// 09/12/2026 "Mostrar onde clicar": a resposta pode trazer um guia (coroinha/guia.js). Enquanto o guia roda, o painel some para não tapar a tela;
// ao concluir, o painel volta com a conversa. O guia também é baixado só quando é usado.
// O botão existe em dois lugares (barra de cima e barra do setor) e o guia pode trocar de um para o outro ao abrir outra tela:
// por isso o estado (painel aberto, guia e passo do guia) fica aqui no módulo, e não dentro de um botão só.
import { createPortal } from "react-dom";
import { e, React, useEffect, useState } from "@/shared/react";
import { apiAtiva } from "@/apps/montagem/lib/api";
import { AvatarCoroinhaIA } from "@/apps/montagem/components/coroinha/avatar";

var Painel = React.lazy(function(){ return import("@/apps/montagem/components/coroinha/painel"); });
var Guia = React.lazy(function(){ return import("@/apps/montagem/components/coroinha/guia"); });

// ── Estado do Coroinha nesta página: {aberto, carregou, topo, guia:{passos, id, i}|null}
var loja = {aberto:false, carregou:false, topo:62, guia:null}, ouvintes = [];
function mudar(f){ loja = Object.assign({}, loja, f); ouvintes.slice().forEach(function(fn){ fn(loja); }); }
function useLoja(){
  var s = useState(loja), setL = s[1];
  useEffect(function(){ ouvintes.push(setL); setL(loja); return function(){ ouvintes = ouvintes.filter(function(x){ return x!==setL; }); }; }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return s[0];
}
function iniciarGuia(passos){ if(!passos || !passos.length) return; mudar({aberto:false, guia:{passos:passos, id:Date.now(), i:0}}); }
function fimGuia(concluiu){ mudar(concluiu ? {guia:null, aberto:true} : {guia:null}); }
function irPasso(n){ var g = loja.guia; if(!g || n<0) return; if(n>=g.passos.length){ fimGuia(true); return; } mudar({guia:Object.assign({}, g, {i:n})}); }
function passoAtual(){ return loja.guia ? loja.guia.i : -1; }
var fechar = function(){ mudar({aberto:false}); };

// contexto: {setor, tela, telas:[...], setores:[...]} (só nomes; o painel junta o esqueleto da tela na hora de perguntar)
function BotaoCoroinha(p){
  var l = useLoja();
  if(!apiAtiva()) return null;
  return e(React.Fragment,null,
    e("button",{type:"button", onClick:function(ev){ var r = ev.currentTarget.getBoundingClientRect(); mudar({topo:Math.round(r.bottom)+6, carregou:true, guia:null, aberto:!loja.aberto}); }, "aria-expanded":l.aberto, "aria-label":"Abrir a Sorelly IA, a ajudante do sistema", title:"Dúvida sobre esta tela? Pergunte à Sorelly IA",
        className:"coroinha-botao relative mx-1.5 my-auto flex h-[24px] shrink-0 items-center gap-1.5 overflow-hidden rounded-md border px-2.5 text-[13px] font-semibold text-[#F5D68A] "+(l.aberto ? "border-[#E8B84B] bg-[#B8862B]/35" : "border-[#B8862B]/70 bg-[#B8862B]/15 hover:bg-[#B8862B]/30")},
      e(AvatarCoroinhaIA,{s:16, className:"coroinha-icone"}),
      e("span",{className:"hidden whitespace-nowrap sm:inline"}, "Pergunte à Sorelly IA")),
    l.carregou && typeof document!=="undefined" && createPortal(e(React.Suspense,{fallback:null},
      e(Painel,{aberto:l.aberto, fechar:fechar, contexto:p.contexto || {}, nome:p.nome || "", topo:l.topo, iniciarGuia:iniciarGuia}),
      l.guia && e(Guia,{key:l.guia.id, passos:l.guia.passos, i:l.guia.i, ir:irPasso, atual:passoAtual, fim:fimGuia})), document.body));
}

export { BotaoCoroinha };
