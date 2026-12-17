// Sorelly Admin · montagem — mobile/busca-montadora.js
// BUSCA DA MONTADORA (10/12/2026, Marcus: "Montadora 2.0, montagem livre"). É a função principal da tela: acha qualquer revendedora e abre a montagem avulsa dela.
// Só leitura aqui: nada é criado nem gravado ao pesquisar ou abrir. O valor sugerido é o de domain/montagem-avulsa.js (mesma conta da tela de montagem).
import { nomeDe, papelDe } from "@/apps/montagem/domain/equipe";
import { kitsDela, montagens, novoIdAvulsa, sugestaoDeValor, totalPecas } from "@/apps/montagem/domain/montagem-avulsa";
import { BT_LINHA, BT_LINHA_VAZIO } from "@/apps/montagem/mobile/estilo-montagem";
import { chamar } from "@/apps/montagem/lib/api";
import { BK } from "@/apps/montagem/lib/format";
import { entradaMedia } from "@/apps/montagem/lib/vendas-mensais";
import { e, useEffect, useState } from "@/shared/react";

var quando = function(ms){ return ms ? new Date(ms).toLocaleDateString("pt-BR", {day:"2-digit", month:"2-digit"})+" "+new Date(ms).toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"}) : ""; };
var pecas = function(n){ return n+(n===1 ? " peça" : " peças"); };
var situacaoDe = function(m){ return (m.concluidaEm ? "Concluída" : "Em andamento")+" · "+pecas(totalPecas(m))+" · "+quando(m.concluidaEm || m.atualizadaEm || m.criadaEm)+" · "+nomeDe(m.montId); };
// alvo que a tela de montagem recebe: montagem guardada ou uma nova (só nasce no primeiro toque)
var alvoDe = function(r, id){ return {id:id || novoIdAvulsa(), cod:r.cod, nome:r.nome, rep:r.representante, repCod:r.repCod || "", ativa:!!r.ativa}; };
var alvoGuardado = function(m){ return {id:m.id, cod:m.cod, nome:m.nome, rep:m.rep, repCod:m.repCod || "", ativa:!!m.ativa}; };

function linhaMontagem(m, abrir, comNome){
  return e("button",{key:m.id, type:"button", onClick:function(){ abrir(alvoGuardado(m)); }, className:"flex w-full items-center gap-2 px-2.5 py-1.5 text-left outline-none active:bg-[#FBF7EC]"},
    e("span",{className:"min-w-0 flex-1"},
      comNome ? e("span",{className:"block break-words text-[15px] leading-snug text-[#111827]"}, m.nome) : null,
      e("span",{className:"block text-[13px] leading-snug tabular-nums "+(m.concluidaEm ? "text-[#15803D]" : "text-[#5B4410]")}, situacaoDe(m))),
    e("span",{"aria-hidden":true, className:"shrink-0 text-[17px] font-semibold text-[#8A6A12]"}, "›"));
}

// montagens já guardadas (tela inicial, sem texto na busca): as minhas; a supervisão vê todas. Em andamento primeiro; concluídas, as 10 mais recentes.
function MinhasMontagens(p){
  var s = p.s, sup = papelDe(s.usuario)==="supervisao";
  var todas = montagens(s).filter(function(m){ return sup || m.montId===s.usuario; });
  var abertas = todas.filter(function(m){ return !m.concluidaEm; }), feitas = todas.filter(function(m){ return m.concluidaEm; }).slice(0, 10);
  if(!todas.length) return e("p",{className:"px-1 text-[15px] text-[#4B5563]"}, "Busque a revendedora acima para montar o kit dela.");
  var bloco = function(t, l){ return l.length>0 && e("section",{className:"overflow-hidden rounded-xl bg-white ring-1 ring-[#DCC99A]"},
    e("h2",{className:"bg-[#F0E7D0] px-2.5 py-1 text-[15px] font-semibold leading-snug text-[#5B4410]"}, t),
    e("div",{className:"flex flex-col divide-y divide-[#EFE5CC]"}, l.map(function(m){ return linhaMontagem(m, p.abrir, true); }))); };
  return e("div",{className:"flex flex-col gap-2"}, bloco("Em andamento", abertas), bloco("Concluídas", feitas));
}

function BuscaMontadora(p){
  var termo = p.termo.trim(), s = p.s;
  var st = useState({q:"", itens:null, total:0, erro:""}), res = st[0];
  var sm = useState({}), medias = sm[0];
  useEffect(function(){
    if(termo.length<3) return undefined;
    var vivo = true, t = setTimeout(function(){
      chamar("GET", "/montagem/busca?q="+encodeURIComponent(termo)).then(function(j){
        if(!vivo) return;
        var itens = (j && j.itens) || []; st[1]({q:termo, itens:itens, total:(j && j.total) || 0, parcial:!!(j && j.parcial), erro:""});
        // média de vendas agrupada pela representante (a venda do app é lida pelo código dela)
        var lidas = itens.slice(0, 6).map(function(r){ return r.cod; }); sm[1](function(o){ var n = Object.assign({}, o); itens.slice(6).forEach(function(r){ if(!n[r.cod]) n[r.cod] = "abrir"; }); return n; });
        var grupos = {}; itens.forEach(function(r){ (grupos[r.repCod] = grupos[r.repCod] || []).push(r.cod); });
        Object.keys(grupos).forEach(function(rep){
          // valor e média pela leitura por ciclo, a mesma da montagem: só as 6 primeiras, para não pesar na DevMaster; nas outras o valor aparece ao abrir
          var cods = grupos[rep].filter(function(c){ return lidas.indexOf(c)>=0; }); if(!cods.length) return;
          var guarda = function(m){ if(vivo) sm[1](function(o){ var n = Object.assign({}, o); cods.forEach(function(c){ n[c] = m; }); return n; }); };
          chamar("GET", "/media-kit?ciclos=1&cods="+cods.join(",")+(rep ? "&reps="+encodeURIComponent(rep) : "")).then(guarda, function(){ guarda(null); });
        });
      }, function(x){ if(vivo) st[1]({q:termo, itens:[], total:0, erro:(x && x.message) || "A busca não respondeu."}); });
    }, 300);
    return function(){ vivo = false; clearTimeout(t); };
  }, [termo]);   // eslint-disable-line react-hooks/exhaustive-deps -- busca de novo só quando o texto muda

  var aviso = function(t){ return e("p",{className:"px-1 text-[15px] text-[#4B5563]"}, t); };
  if(termo.length<3) return aviso("Digite pelo menos 3 letras ou números.");
  if(res.q!==termo || !res.itens) return aviso("Buscando…");
  if(res.erro) return aviso(res.erro);
  var parcial = res.parcial ? aviso("O cadastro da DevMaster não respondeu: aparecem só as revendedoras com condicional aberto.") : null;
  if(!res.itens.length) return e("div",{className:"flex flex-col gap-2"}, parcial, aviso("Nenhuma revendedora encontrada."));

  var guardadas = montagens(s);
  return e("div",{className:"flex flex-col gap-2"},
    parcial,
    res.itens.map(function(r){
      var base = medias[r.cod], abrir = base==="abrir", sug = sugestaoDeValor({kits:kitsDela(s, r, p.desde), m:base===undefined || abrir ? undefined : base ? entradaMedia(base, r.cod) : null, ativa:r.ativa, cfg:s.cfg});
      var dela = guardadas.filter(function(m){ return m.cod===r.cod; }), aberta = dela.find(function(m){ return !m.concluidaEm && m.montId===s.usuario; });
      return e("section",{key:r.cod, className:"overflow-hidden rounded-xl bg-white ring-1 ring-[#DCC99A]"},
        e("div",{className:"bg-[#F0E7D0] px-2.5 py-1"},
          e("p",{className:"break-words text-[15px] font-semibold leading-snug text-[#111827]"}, r.nome),
          e("p",{className:"text-[13px] leading-snug text-[#5B4410]"}, r.representante+" · código "+r.cod)),
        e("div",{className:"flex flex-col gap-0.5 px-2.5 py-1.5"},
          sug.valor>0 ? e("p",{className:"text-[15px] font-semibold tabular-nums leading-snug text-[#111827]"}, "Valor sugerido: "+BK(sug.valor)) : null,
          e("p",{className:"text-[13px] leading-snug "+(sug.valor>0 || sug.estado==="lendo" ? "text-[#4B5563]" : "font-medium text-[#B91C1C]")}, abrir && sug.estado==="lendo" ? "O valor sugerido aparece ao abrir a montagem" : sug.texto),
          sug.media!==null ? e("p",{className:"text-[13px] tabular-nums leading-snug text-[#4B5563]"}, "Média de vendas: "+BK(sug.media)) : null,
          e("div",{className:"mt-1 flex gap-2"},
            e("button",{type:"button", onClick:function(){ p.abrir(aberta ? alvoGuardado(aberta) : alvoDe(r)); }, className:BT_LINHA+" flex-1"}, aberta ? "Continuar · "+pecas(totalPecas(aberta)) : "Montar"),
            aberta ? e("button",{type:"button", onClick:function(){ p.abrir(alvoDe(r)); }, className:BT_LINHA_VAZIO}, "Nova montagem") : null)),
        dela.length>0 && e("div",{className:"flex flex-col divide-y divide-[#EFE5CC] border-t border-[#EFE5CC]"}, dela.slice(0, 3).map(function(m){ return linhaMontagem(m, p.abrir, false); })));
    }),
    res.total>res.itens.length && aviso("Mostrando "+res.itens.length+" de "+res.total+". Digite mais para filtrar."));
}

export { BuscaMontadora, MinhasMontagens, alvoDe };
