// Sorelly Admin — mobile/assinatura.js
// Tela de fechamento com assinatura digital da revendedora: usada ao finalizar um acerto (deixou o kit) e na entrega de kit novo.
// modo "unico": um check só ("li e entendi as regras"). modo "lista": a representante vai lendo e marcando regra por regra.
import { AssinaturaDigital } from "@/apps/montagem/mobile/campos";
import { Icon } from "@/apps/montagem/ui/icon";
import { MONO } from "@/apps/montagem/ui/input";
import { e, useEffect, useState } from "@/shared/react";
import React from "react";

// PADRÃO CLARO (30/11/2026, Marcus): mesmo desenho da calculadora e da bipagem: cabeçalho preto #101010 com título dourado, blocos brancos com borda #DCC99A e barra bege #F0E7D0.
var ARROW = "grid size-8 shrink-0 place-items-center text-[#E5C66D]";
var TITULO = "text-[13px] font-bold uppercase tracking-[.18em] text-[#E5C66D]";
var CARTAO = "overflow-hidden rounded-lg border border-[#DCC99A] bg-white";
var BT_OURO = "min-h-[44px] w-full rounded-lg bg-[#C9A13B] text-[13px] font-semibold text-[#101010] disabled:opacity-40", BT_BORDA = "min-h-[40px] w-full rounded-lg border border-[#DCC99A] bg-white text-[12px] font-medium text-[#806421]";

// Cartão numerado de um passo: fica apagado e sem clique enquanto o passo anterior não terminou.
function CartaoPasso(p){
  return e("div",{className:CARTAO+(p.travado ? " pointer-events-none opacity-45" : "")},
    e("div",{className:"flex min-h-8 items-center gap-2 border-b border-[#DCC99A] bg-[#F0E7D0] px-2"},
      e("b",{className:"min-w-0 flex-1 text-[13px] font-semibold text-[#806421]"}, p.titulo),
      p.direita && e("span",{className:"shrink-0 text-[11px] font-semibold text-[#806421]"}, p.direita),
      p.ok && e("span",{className:"grid size-5 shrink-0 place-items-center rounded-full bg-[#16803D] text-white", "aria-label":"Concluído"}, e(Icon,{n:"check", s:11}))),
    e("div",{className:"flex flex-col gap-2 p-2 text-[12px] leading-snug text-[#171717]"}, p.children));
}

// ACERTO SEM ASSINATURA (Marcus, 24/11/2026): só em caso esporádico, AUTORIZADO por Marcus, Nickolas ou Lucas. Fica gravado quem autorizou, quem entregou a maleta, o motivo e a hora. O kit novo continua exigindo a assinatura dela.
var AUTORIZAM = ["Marcus", "Nickolas", "Lucas"], ENTREGOU = ["Marido", "Familiar", "Vizinho ou portaria", "Outra pessoa"];
var CAMPO_SA = "h-9 w-full rounded-lg border border-[#DCC99A] !bg-white px-2 text-[12px] text-[#171717] outline-none";

function TelaAssinatura(p){
  var sa = useState({ligado:false, quem:"", entregou:"", nome:"", motivo:""}), semA = sa[0], setSemA = function(k, v){ var o = Object.assign({}, semA); o[k] = v; sa[1](o); };
  var semOk = semA.ligado && !!semA.quem && !!semA.entregou && !!semA.nome.trim() && semA.motivo.trim().length>=5;
  var as = useState(null), assinatura = as[0], setAssinatura = as[1];
  var ck = useState({}), checks = ck[0], setChecks = ck[1];
  var ci = useState(false), ciente = ci[0], setCiente = ci[1];
  var lista = p.modo==="lista", regras = p.regras || [];
  var marcadas = regras.filter(function(r,i){ return checks[i]; }).length;
  var regrasOk = lista ? (regras.length>0 && marcadas===regras.length) : ciente;
  var antesOk = p.antesOk !== false;
  var nAntes = (p.passosAntes || []).length;
  var pronto = semA.ligado ? semOk : (antesOk && regrasOk && !!assinatura);
  var gr = useState(false), gravando = gr[0], setGravando = gr[1];   // processamento: o botão trava no primeiro toque (sem clique duplo)
  useEffect(function(){ if(p.erro) setGravando(false); }, [p.erro]);   // 30/11/2026: gravação sem confirmação do servidor: o botão destrava para tentar de novo (quem chama não grava duas vezes)
  var alterna = function(i){ var o = Object.assign({}, checks); o[i] = !o[i]; setChecks(o); };
  return e(React.Fragment,null,
    e("div",{className:"sticky -top-2 z-20 !-mx-2 !mb-1 !flex !flex-col !gap-1 !rounded-none !bg-[#EFF0F2] !px-2 !pb-1 !pt-2 !text-[#171717] !shadow-none"},
      e("div",{className:"flex flex-col gap-0.5 rounded-lg bg-[#101010] px-3 py-1.5"},
        e("div",{className:"flex items-center gap-2"},
          e("button",{onClick:p.onVoltar, "aria-label":"Voltar", className:ARROW}, e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
          e("b",{className:TITULO+" min-w-0 flex-1 truncate"}, p.titulo)),
        p.nome && e("p",{className:"truncate pl-10 text-[15px] font-semibold text-[#FFFFFF]"}, p.nome))),
    e("div",{className:"mt-1 flex flex-col gap-2 pb-4"},
      p.resumo && e("table",{className:"w-full table-fixed border-collapse overflow-hidden rounded-lg border border-[#DCC99A] bg-white text-[12px] leading-[16px] tabular-nums"}, e("tbody",null,
        p.resumo.map(function(l,i){ return e("tr",{key:i},
          e("td",{className:"border border-[#DCC99A] px-2 py-1 align-middle text-[#64748B]"}, l[0]),
          e("td",{className:"border border-[#DCC99A] px-2 py-1 text-right align-middle font-medium whitespace-nowrap "+(l[2]||"text-[#171717]")}, l[1])); }))),
      p.passosAntes,
      e(CartaoPasso,{n:nAntes+1, titulo: lista ? "Regras da revendedora: leia e marque uma por uma" : "Regras da revendedora", ok:regrasOk, travado:!antesOk,
          direita: lista ? marcadas+"/"+regras.length : null},
        p.onAbrirRegras && e("button",{type:"button", onClick:p.onAbrirRegras, className:BT_BORDA+" flex items-center justify-center gap-2"}, e(Icon,{n:"book", s:14}), "Abrir regras"),
        p.onAbrirRegras && e("p",{className:"text-[11px] text-[#64748B]"}, "As regras também ficam no app dela, em Regras e comissões. Ela pode ler de novo quando quiser."),
        lista
          ? regras.map(function(r,i){ return e("label",{key:i, className:"flex items-start gap-2 rounded-lg border border-[#DCC99A] px-2 py-1.5 "+(checks[i] ? "bg-[#EAF5ED]" : "bg-white")},
              e("input",{type:"checkbox", checked:!!checks[i], onChange:function(){ alterna(i); }, className:"mt-0.5 size-4 shrink-0 accent-[#C9A13B]"}),
              e("span",null, e("b",{className:"text-[#171717]"}, r.t+". "), r.x)); })
          : e(React.Fragment,null,
              !p.onAbrirRegras && regras.map(function(r,i){ return e("p",{key:i}, e("b",{className:"text-[#111827]"}, r.t+". "), r.x); }),   // com o botão "Abrir as regras" o texto não é repetido aqui (Marcus, 03/11/2026)
              e("label",{className:"flex items-center gap-2 rounded-lg border border-[#DCC99A] px-2 py-1.5 text-[12px] font-medium "+(ciente ? "bg-[#EAF5ED] text-[#16803D]" : "bg-white text-[#171717]")},
                e("input",{type:"checkbox", checked:ciente, onChange:function(ev){ setCiente(ev.target.checked); }, className:"size-5 shrink-0 accent-[#C9A13B]"}),
                "A revendedora leu e entendeu as regras passadas"))),
      e(CartaoPasso,{n:nAntes+2, titulo:"Assinatura", ok:!!assinatura, travado:!(antesOk && regrasOk)},
        e(AssinaturaDigital,{onChange:setAssinatura, legenda:p.nome ? "Assinatura de "+p.nome : ""}),
        e("p",{className:"text-[11px] text-[#64748B]"}, "A assinatura fica gravada com a data e a versão das regras que ela leu.")),
      p.semAssinatura && p.semAssinatura.permitido && e(CartaoPasso,{n:nAntes+3, titulo:"Revendedora não atendeu", ok:semOk, travado:false},   // só aparece quando a regra permite; nada de bloco colorido
        e("label",{className:"flex items-center gap-2 text-[12px] font-medium text-[#B45309]"},
          e("input",{type:"checkbox", checked:semA.ligado, onChange:function(ev){ setSemA("ligado", ev.target.checked); }, className:"size-5 shrink-0 accent-[#C9A13B]"}),
          "Finalizar sem a assinatura (só com autorização)"),
        semA.ligado && e(React.Fragment,null,
          e("select",{value:semA.quem, "aria-label":"Quem autorizou", onChange:function(ev){ setSemA("quem", ev.target.value); }, className:CAMPO_SA}, [e("option",{key:"", value:""}, "Autorizado por")].concat(AUTORIZAM.map(function(n){ return e("option",{key:n, value:n}, n); }))),
          e("select",{value:semA.entregou, "aria-label":"Quem entregou a maleta", onChange:function(ev){ setSemA("entregou", ev.target.value); }, className:CAMPO_SA}, [e("option",{key:"", value:""}, "Quem entregou a maleta")].concat(ENTREGOU.map(function(n){ return e("option",{key:n, value:n}, n); }))),
          e("input",{value:semA.nome, placeholder:"Nome de quem entregou", onChange:function(ev){ setSemA("nome", ev.target.value); }, className:CAMPO_SA}),
          e("input",{value:semA.motivo, placeholder:"Motivo (obrigatório)", onChange:function(ev){ setSemA("motivo", ev.target.value); }, className:CAMPO_SA}))),
      p.erro && e("p",{role:"alert", className:"rounded-lg border border-[#B91C1C]/40 bg-[#FBEAEA] px-2 py-1.5 text-[12px] font-medium text-[#B91C1C]"}, p.erro),
      e("button",{disabled:!pronto || gravando, onClick:function(){ if(gravando) return; setGravando(true); if(semA.ligado) p.onConcluir({assinatura:null, regrasLidas:false, semAssinatura:{autorizadoPor:semA.quem, entreguePor:semA.entregou, entregueNome:semA.nome.trim(), motivo:semA.motivo.trim(), em:new Date().toISOString()}}); else p.onConcluir({assinatura:assinatura, regrasLidas:regras.map(function(r){return r.t;})}); },
        className:BT_OURO}, gravando ? "Gravando..." : (p.rotuloBotao || "Concluir")),
      !pronto && e("p",{className:"text-center text-[11px] text-[#64748B]"},
        semA.ligado ? "Preencha quem autorizou, quem entregou, o nome e o motivo." : !antesOk ? "Complete o passo anterior para liberar as regras." : !regrasOk ? "Marque as regras para liberar a assinatura." : "Falta a assinatura da revendedora.")));
}

export { CartaoPasso, TelaAssinatura };
