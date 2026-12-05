// Sorelly Admin · montagem e bipagem — components/kits-novos-rep.js
// Extraído de sorelly_admin_montagem_bipagem.html sem alterar o corpo das funções.
import { passouPrazo } from "@/apps/montagem/domain/listagem-regras";
import { chamar, repCodDaConta } from "@/apps/montagem/lib/api";
import { BK } from "@/apps/montagem/lib/format";
import { recarregarModulos } from "@/apps/montagem/lib/sync-modulos";
import { OURO_APP } from "@/apps/montagem/mobile/bipagem";
import { use } from "@/apps/montagem/state/context";
import { Icon } from "@/apps/montagem/ui/icon";
import { MONO } from "@/apps/montagem/ui/input";
import { e, useState } from "@/shared/react";

var GRAD_OURO = "linear-gradient(135deg,#FFFFFF 0%,#F5E6BE 100%)";
var LINHA_CARD = "border-[#E9DDBB]";
var CorInfo = "#A67C12";

// 03/12/2026 (Marcus: "unificar"): o kit novo segue o mesmo prazo das outras portas (2 dias úteis antes da retirada, até 07:30), não mais as 48 h corridas
function foraDoPrazo(l, s){ return passouPrazo(l, Date.now(), s.cfg); }
// AGENDAR E RECUSAR O KIT NOVO (03/12/2026, Marcus: "não está indo os kits novos para o app delas"). Na conta de REPRESENTANTE o kit novo só é lido
// (o servidor manda só os dela) e a resposta vai pelo servidor (POST /representante/kits-novos), com a mesma regra das respostas do app antigo:
// agendou = marca o dia da entrega; recusou = volta para a Michele e conta para o bloqueio. Sem conta de representante (Diretoria, protótipo): recusa local, como antes.
// 03/12/2026 (Leonardo: "só marcar a data"; Mayara não conseguia marcar a entrega de hoje): o kit novo já chega montado pelo setor de Kits novos, então o Agendar
// NÃO põe mais o kit na listagem (a Montagem montava outro). Só grava o dia da entrega (hoje em diante), que aparece no quadro da Michele.
// Devolve uma promessa com true quando deu certo.
function responderNova(s, d, n, acao, data){
  if(!repCodDaConta()){
    if(acao==="recusar"){ d({type:"RECUSAR_NOVA", id:n.id}); return Promise.resolve(true); }
    d({type:"AVISO", txt:"O dia da entrega é marcado pela representante, na conta dela.", tom:"alerta"}); return Promise.resolve(false);
  }
  if(acao==="agendar" && !/^\d{4}-\d{2}-\d{2}$/.test(String(data||""))){ d({type:"AVISO", txt:"Escolha o dia da entrega.", tom:"alerta"}); return Promise.resolve(false); }
  // 03/12/2026 (Jaqueline entrou 5 vezes com toques repetidos): um envio por kit novo de cada vez; os toques no meio do envio são ignorados
  if(ENVIANDO_KN[n.id]) return Promise.resolve(false);
  ENVIANDO_KN[n.id] = 1;
  return chamar("POST", "/representante/kits-novos", acao==="agendar" ? {id:n.id, acao:acao, data:data} : {id:n.id, acao:acao}).then(function(r){
    delete ENVIANDO_KN[n.id];
    recarregarModulos(["kn"]);
    if(!r || !r.ok){ d({type:"AVISO", txt:(r && r.erro) || "Não foi possível registrar. Tente de novo.", tom:"alerta"}); return false; }
    d({type:"AVISO", txt:acao==="agendar" ? "Entrega de "+n.nome+" marcada para "+fmtDataISO(data)+"." : "Kit novo recusado. Ele volta para a Michele.", tom:"ok"});
    return true;
  }).catch(function(x){ delete ENVIANDO_KN[n.id]; d({type:"AVISO", txt:(x && x.message) || "Sem conexão. Tente de novo.", tom:"alerta"}); return false; });
}
var ENVIANDO_KN = {};
function hojeISO(){ var h = new Date(); return h.getFullYear()+"-"+String(h.getMonth()+1).padStart(2,"0")+"-"+String(h.getDate()).padStart(2,"0"); }
function linhaInfoNova(label, valor, primeiro){
  return e("div",{key:label, className:"flex flex-col gap-0.5 py-1.5"+(primeiro?"":" border-t "+LINHA_CARD)},
    e("p",{className:"text-[10px] font-bold uppercase tracking-wide", style:{color:CorInfo}}, label),
    valor ? e("p",{className:"text-[13px] font-semibold leading-snug text-[#111827]"}, valor)
          : e("p",{className:"text-[12.5px] font-semibold text-amber-700"}, "Pendente"));
}
// Mensagem de apresentação que a representante manda à revendedora nova assim que aceita o kit (abre no SorellyChat)
function mensagemApresentacao(n, rep){
  var nome = String(n.nome||"").split(" ")[0];
  return ["Oi, "+nome+"! Tudo bem? 💛", "",
    "Aqui é a "+rep+", sua representante da *Sorelly Joias*. Vou levar o seu kit de semijoias e te acompanhar daqui pra frente.", "",
    "Pra combinar a entrega, me diz:",
    "*1.* Qual o melhor *dia e horário* pra te atender?",
    "*2.* Prefere que eu vá na sua *casa* ou no *trabalho*?", "",
    "Qualquer dúvida é só me chamar aqui. 😊"].join(String.fromCharCode(10));
}
function fmtDataISO(iso){ if(!iso) return ""; var p = iso.split("-"); return p[2]+"/"+p[1]; }
function CardNova(p){
  var n = p.n, d = p.d, s = p.s;
  var ab = useState(false), aberto = ab[0], setAberto = ab[1];
  var marcada = n.agendamentoApp && n.agendamentoApp.data;
  var dt = useState(marcada || hojeISO()), dia = dt[0], setDia = dt[1];
  var onMarcar = function(){ responderNova(s, d, n, "agendar", dia).then(function(ok){ if(!ok) return; setAberto(false); if(!marcada && p.onAceitou) p.onAceitou(n, mensagemApresentacao(n, p.rep)); }); };
  return e("div",{className:"overflow-hidden rounded-2xl border "+LINHA_CARD, style:{background:GRAD_OURO}},
    e("div",{className:"flex items-center justify-between gap-2 px-3.5 py-3"},
      e("div",{className:"min-w-0 flex-1"},
        e("b",{className:"block truncate text-[17px] font-extrabold tracking-tight text-[#111827]"}, n.nome),
        e("span",{className:"text-[11px] text-[#6B7280]"}, n.bairro+", "+n.cidade+(n.expositor?" · kit + expositor":""))),
      e("span",{className:MONO+" shrink-0 text-[14px] font-bold"}, BK(n.valor))),
    n.fone && e("div",{className:"flex items-center justify-between gap-2 border-t "+LINHA_CARD+" px-3.5 py-2"},
      e("span",{className:MONO+" text-[14px] font-bold text-[#4B3B14]"}, n.fone),
      e("a",{href:"https://wa.me/55"+n.fone.replace(/\D/g,""), target:"_blank", rel:"noreferrer", "aria-label":"WhatsApp de "+n.nome,
        className:"grid size-8 shrink-0 place-items-center rounded-full bg-emerald-500 text-white"}, e(Icon,{n:"whats", s:14}))),
    e("div",{className:"flex flex-col border-t "+LINHA_CARD+" px-3.5 py-1"},
      linhaInfoNova("Profissão", n.profissao, true),
      linhaInfoNova("Endereço residencial", n.endereco || (n.bairro ? n.bairro+", "+n.cidade : "")),
      linhaInfoNova("Endereço de trabalho", n.trab ? n.trab+(n.trabEnd?" · "+n.trabEnd:"") : n.trabEnd),
      linhaInfoNova("Disponibilidade pra atendimento", n.disp)),
    n.status==="na listagem"
      ? e("div",{className:"border-t "+LINHA_CARD+" px-3.5 py-2.5"}, e("span",{className:"text-[12px] font-semibold text-emerald-700"},"✓ Na listagem"))
      : e("div",{className:"flex flex-col gap-2 border-t "+LINHA_CARD+" p-2.5"},
          marcada && e("span",{className:"text-[11px] font-semibold text-emerald-700"},"✓ Entrega marcada para "+fmtDataISO(marcada)+" (toque em Agendar para trocar o dia)"),
          e("div",{className:"flex gap-2"},
            e("button",{onClick:function(){ setAberto(!aberto); }, className:"h-10 flex-1 rounded-xl text-[13px] font-bold "+OURO_APP},"Agendar"),
            e("button",{onClick:function(){ responderNova(s, d, n, "recusar"); }, title:"A recusa entra na sua avaliação",
              className:"h-10 rounded-xl px-3 text-[13px] font-bold text-white", style:{background:"#DC2626"}},"Recusar")),
          aberto && e("div",{className:"flex flex-col gap-1.5 rounded-xl border "+LINHA_CARD+" bg-white p-2.5"},
            e("label",{htmlFor:"dia-"+n.id, className:"text-[11px] font-bold", style:{color:CorInfo}},"Dia da entrega"),
            e("input",{id:"dia-"+n.id, type:"date", value:dia, min:hojeISO(), onChange:function(ev){ setDia(ev.target.value); },
              className:"h-6 rounded-lg border "+LINHA_CARD+" px-2 text-[11px] text-[#111827]"}),
            e("p",{className:"text-[11px] text-[#6B7280]"},"O kit já vem montado pelo setor de Kits novos. Não entra na listagem."),
            e("button",{disabled:!dia, onClick:onMarcar, className:"h-6 rounded-lg text-[11px] font-bold disabled:opacity-40 "+OURO_APP},"Marcar entrega"))));
}
function KitsNovosRep(p){
  var cx = use(), s = cx.state, d = cx.dispatch, l = p.l;
  var minhas = (s.novas||[]).filter(function(n){return n.rep===l.rep && n.status!=="aguardando";});
  if(!minhas.length) return e("div",{className:"rounded-2xl bg-[#1C1C1E] p-4 text-center text-[13px] text-[#8E8E93]"},"Nenhuma revendedora nova direcionada para você.");
  return e("div",{className:"flex flex-col gap-2.5"},
    minhas.map(function(n){ return e(CardNova,{key:n.id, n:n, d:d, s:s, rep:l.rep, onAceitou:p.onAceitou}); }),
    minhas.some(function(n){return n.status==="direcionada";}) && e("p",{className:"px-1 text-[11.5px] text-[#8E8E93]"},"Recusar kit novo entra na sua avaliação. Com "+s.cfg.recusasBloqueio+" recusas você deixa de receber revendedoras novas."));
}

export { foraDoPrazo, KitsNovosRep, mensagemApresentacao, responderNova };
