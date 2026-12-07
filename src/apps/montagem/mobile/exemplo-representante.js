// ACERTO DE EXEMPLO ISOLADO NA ENTRADA DA REPRESENTANTE (Marcus, 28/11/2026): abre pelo endereço /inicio?exemplo=1, dentro do mesmo app que a conta dela usa.
// O estado do exemplo vive SÓ NESTA TELA (useReducer próprio): nada vai para a listagem real, o Financeiro, o rascunho nem o servidor. Ao sair, tudo some.
// 30/11/2026 (Marcus): seletor dos 4 cenários (A completo, B parcial, C sem novo kit, D com multas) e "Restaurar exemplo"; o cenário fica no endereço (?cen=).
import "@/apps/montagem/mobile/exemplo-dados";
import { CENARIOS, ETAPAS, cenarioAtual, etapaAtual, guardarCenario, guardarEtapa, montarCz } from "@/apps/montagem/mobile/exemplo-cenarios";
import { AppRepresentante } from "@/apps/montagem/mobile/representante";
import { DEMO_REV } from "@/apps/montagem/domain/acerto-exemplo";
import { Ctx, use } from "@/apps/montagem/state/context";
import { reducer } from "@/apps/montagem/state/reducer";
import { e, useReducer, useState } from "@/shared/react";

// Contas e chaves Pix FICTÍCIAS (mesma estrutura do cadastro oficial do Financeiro): o exemplo nunca lê nem mostra chave real.
var CADASTRO_EXEMPLO = {saldosContas:{blocos:[{id:"59", nome:"Serenity · 59"}, {id:"34", nome:"Sorelly Atac · 34"}], contas:[{id:"cx-ex-59", nome:"Sicredi Serenity 59", bloco:"59", numerarioNome:"Serenity - Sicredi"}, {id:"cx-ex-34", nome:"Safra 34", bloco:"34", numerarioNome:"Atacadista - Safra"}]},
  px:{contas:[{label:"PIX - SICREDI - SERENITY - 59", caixaId:"cx-ex-59", chave:"00.000.000/0001-91", chaveTipo:"CNPJ"}, {label:"PIX - SAFRA - 34", caixaId:"cx-ex-34", chave:"11111111-2222-4333-8444-555555555555", chaveTipo:"ALEATORIA"}]}};
function baseExemplo(s){
  var h = new Date(), iso = h.getFullYear()+"-"+String(h.getMonth()+1).padStart(2,"0")+"-"+String(h.getDate()).padStart(2,"0");
  return Object.assign({}, s, CADASTRO_EXEMPLO, {gr:Object.assign({}, s.gr||{}, {seq:50, creditos:[{id:"CGX1", em:Date.now()-2592000000, revendedora:DEMO_REV, cod:"B1180", valor:35, obs:"Garantia do acerto anterior", por:"Garantias", origem:"Garantias", usado:{em:Date.now()-1296000000, kitId:"anterior", acertoId:"ant", por:"Acerto (app)"}}]}), listagens:[{id:"LEXEMPLO", rep:"Sorelly", destino:"Curitiba", viagem:false, horario:"10:00", data:iso, fechada:false, retiradas:[]}], kits:[], lancFin:[], registros:[]});
}
// cada cenário nasce num estado novo (a chave faz a tela e o estado recomeçarem do zero)
function Cenario(p){   // etapa: leva a tela direto para o ponto do fluxo (representante.js, efeito "ETAPAS DO EXEMPLO")
  var s0 = use().state, r = useReducer(reducer, s0, baseExemplo), l = r[0].listagens[0], cz = montarCz(p.cen);
  return e(Ctx.Provider,{value:{state:r[0], dispatch:r[1]}},
    e(AppRepresentante,{l:l, exemplo:true, semMoldura:"cheia", vendasExemplo:cz.vendas, etapaExemplo:p.etapa||"", abrir:{rev:DEMO_REV, n:"ex-"+p.cen+"-"+p.v, cenario:cz}}));
}
function ExemploRep(){
  var cs = useState(cenarioAtual), cen = cs[0], setCen = cs[1], vs = useState(0), v = vs[0], setV = vs[1], es = useState(etapaAtual), etapa = es[0], setEtapa = es[1];
  window.__exemploCen = cen;
  var trocaEtapa = function(x){ guardarEtapa(x); setEtapa(x); setV(v+1); };   // a etapa nasce num estado novo, como o cenário
  var troca = function(id){ guardarCenario(id); setCen(id); setV(v+1); };
  return e("div",{className:"fixed inset-0 z-[60] flex flex-col", style:{height:"100dvh", background:"#F2F3F5"}},
    e("div",{className:"flex h-8 flex-none items-center justify-between gap-2 bg-[#92400E] px-3 text-[13px] font-semibold text-white"},
      e("span",{className:"shrink-0"},"Exemplo fictício"),
      e("select",{value:cen, "aria-label":"Cenário do exemplo", onChange:function(ev){ troca(ev.target.value); }, className:"h-6 min-w-0 flex-1 rounded-md bg-white px-1 text-[13px] font-semibold text-[#3B2F0B]"},
        Object.keys(CENARIOS).map(function(k){ return e("option",{key:k, value:k}, CENARIOS[k].nome); })),
      e("button",{type:"button", onClick:function(){ window.__exemploNovo = Date.now(); guardarCenario(cen); setV(v+1); }, className:"h-8 shrink-0 cursor-pointer px-1 text-[13px] font-semibold text-white underline"}, "Restaurar"),
      e("button",{type:"button", onClick:function(){ window.location.href = window.location.pathname; }, className:"h-8 shrink-0 cursor-pointer px-1 text-[13px] font-semibold text-white underline"}, "Sair")),
    e("div",{className:"flex h-8 flex-none items-center gap-2 bg-[#92400E] px-3 text-[13px] font-semibold text-white"},
      e("span",{className:"shrink-0"},"Etapa"),
      e("select",{value:etapa, "aria-label":"Etapa do exemplo", onChange:function(ev){ trocaEtapa(ev.target.value); }, className:"h-6 min-w-0 flex-1 rounded-md bg-white px-1 text-[13px] font-semibold text-[#3B2F0B]"},
        ETAPAS.map(function(x){ return e("option",{key:x[0], value:x[0]}, x[1]); }))),
    e("main",{className:"mx-auto flex min-h-0 w-full max-w-[430px] flex-1 flex-col"}, e(Cenario,{key:cen+v, cen:cen, v:v, etapa:etapa})));
}
export { ExemploRep };
