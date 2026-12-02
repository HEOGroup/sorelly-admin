// Sorelly Admin · montagem — components/seletor-conta-abas.js
// Seletor da conta do Pix no Direcionar (Marcus, 01/12/2026): abre para baixo com três abas: Sugestões | Pagamentos | Contas.
// Sugestões = destinos indicados pela Central. Pagamentos = mesma lista do painel "Pagamentos para fornecedores" (Fornecedor, Falta, Limite).
// Contas = uma linha recolhida por CNPJ; clicar no CNPJ só expande, clicar na conta escolhe. Família: Família > titular > destino.
// onEscolher(destinoId, conta, no): `no` leva janela, motivo e obrigacaoId (id do fechamento, para separar dois fechamentos do mesmo fornecedor).
import { createPortal } from "react-dom";
import { CAMPO } from "@/apps/montagem/components/padrao-fin";
import { nomePropio as bonito } from "@/apps/montagem/lib/nome-conta";
import { e, Fragment, useEffect, useState } from "@/shared/react";

var ABAS = ["Sugestões", "Pagamentos", "Contas"];
var norm = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
var LIN = "flex min-h-[22px] w-full items-center gap-2 border-b border-white/15 px-2 text-[11px] leading-tight hover:bg-[#B8862B]/30";

function SeletorContaAbas(p){
  var st = useState(null), aberto = st[0], setAberto = st[1];   // {r:{l,b,w}, aba, q, exp:{chave:true}}
  useEffect(function(){
    if(!aberto) return;
    var esc = function(ev){ if(ev.key==="Escape") setAberto(null); };
    window.addEventListener("keydown", esc); return function(){ window.removeEventListener("keydown", esc); };
  }, [aberto]);
  var abre = function(ev){ if(aberto){ setAberto(null); return; } var r = ev.currentTarget.getBoundingClientRect(); setAberto({r:{l:r.left, b:r.bottom, w:r.width}, aba:0, q:"", exp:{}, foco:null}); };
  var escolhe = function(id, conta, no){ setAberto(null); p.onEscolher(id, conta || "", no || {}); };
  var q = aberto ? norm(aberto.q) : "";
  var largura = aberto ? Math.min(window.innerWidth-8, Math.max(aberto.r.w, 600)) : 0;

  var corpoSug = function(){
    var l = (p.sugestoes || []).filter(function(x){ return !q || norm(x.nome+" "+x.motivo).indexOf(q)>=0; });
    // Contas negativas (Marcus, 02/12/2026): sempre abaixo das sugestões, da mais negativa para a menos negativa; a conta que já é sugestão não repete
    var jaSug = {}; (p.sugestoes || []).forEach(function(x){ jaSug[x.destinoId+"|"+(x.conta || "")] = 1; });
    var neg = (p.negativas || []).filter(function(x){ return !jaSug[x.destinoId+"|"+(x.conta || "")] && (!q || norm(x.nome).indexOf(q)>=0); });
    if(!l.length && !neg.length) return e("p",{className:"px-2 py-2 text-center text-[11px]"}, "Sem sugestão para este Pix. Veja Pagamentos ou Contas.");
    var VERM = {color:"var(--negativo)"};
    // Sugestão compacta (Marcus, 01/12/2026): UMA linha por sugestão: conta completa à esquerda, motivo curto em fonte menor e à direita o saldo devedor da conta (sem saldo negativo, o valor do Pix)
    return l.map(function(x, i){ return e("button",{key:"s"+i, type:"button", title:(x.nome+(x.motivo ? " · "+x.motivo : "")), onClick:function(){ escolhe(x.destinoId, x.conta, x); }, className:LIN+" min-h-[24px]"},
      e("span",{className:"shrink-0 whitespace-nowrap text-left text-[11px] font-semibold"}, x.nome),
      e("span",{className:"min-w-0 flex-1 break-words text-left text-[11px] text-white/80"}, x.motivoCurto || x.motivo ? "·  "+(x.motivoCurto || x.motivo) : ""),
      x.saldo!=null && x.saldo<0 ? e("span",{className:"shrink-0 whitespace-nowrap text-right text-[11px] tabular-nums", style:VERM}, p.fmtNeg(x.saldo)) : e("span",{className:"shrink-0 whitespace-nowrap text-right text-[11px] tabular-nums"}, x.valor!=null ? p.fmt(x.valor) : "")); })
      .concat(neg.map(function(x, i){ return e("button",{key:"n"+i, type:"button", title:x.nome+" · conta negativa", onClick:function(){ escolhe(x.destinoId, x.conta, {motivo:"Conta negativa · saldo "+p.fmtNeg(x.saldo)}); }, className:LIN+" min-h-[22px]"},
        e("span",{className:"min-w-0 flex-1 break-words text-left text-[11px]"}, x.nome),
        e("span",{className:"shrink-0 whitespace-nowrap text-right text-[11px] tabular-nums", style:VERM}, p.fmtNeg(x.saldo))); }));
  };
  var corpoPag = function(){
    // Marcus, 02/12/2026: só o valor restante e só quem tem valor pendente (quitado não aparece); bloco compacto
    var l = (p.pagamentos || []).filter(function(x){ return x.falta>0.005 && (!q || norm(x.nome).indexOf(q)>=0); });
    var COLS = "grid w-full grid-cols-[minmax(0,1fr)_3rem_6rem] items-center border-b border-white/15 text-[11px] leading-tight ";
    var cab = e("div",{key:"cab", className:COLS+"bg-[#1F3358] font-semibold"}, e("span",{className:"px-2 py-px text-left"}, "Fornecedor / prestador"), ["Limite", "Restante"].map(function(t){ return e("span",{key:t, className:"whitespace-nowrap px-2 py-px text-right"}, t); }));
    if(!l.length) return [cab, e("p",{key:"v", className:"px-2 py-1 text-center text-[11px]"}, "Nenhuma obrigação pendente até o fim do mês.")];
    var linhaPag = function(x){ var pode = !!x.destinoId;
      return e("button",{key:x.id, type:"button", disabled:!pode, title:pode ? "Enviar o Pix para "+x.nome : "Sem destino cadastrado para "+x.nome, onClick:function(){ escolhe(x.destinoId, "", {janela:x.janela || "", obrigacaoId:x.id, motivo:"Conta a pagar · falta "+p.fmt(x.falta)}); }, className:COLS+"min-h-[18px] "+(pode ? "hover:bg-[#B8862B]/30" : "opacity-50")},
        e("span",{className:"min-w-0 break-words px-2 py-px text-left"}, x.nome), e("span",{className:"whitespace-nowrap px-2 py-px text-right tabular-nums"}, x.limite || "—"), e("span",{className:"whitespace-nowrap px-2 py-px text-right tabular-nums"}, p.fmt(x.falta))); };
    // Lucas, 01 e 02/12/2026: fornecedores, prestadores e representantes no mesmo lugar, cada grupo com uma linha separando
    var forn = l.filter(function(x){ return !x.prestador; }), prest = l.filter(function(x){ return x.prestador && !x.representante; }), reps = l.filter(function(x){ return x.representante; });
    var divisa = function(k, t, lista){ return lista.length ? [e("div",{key:k, className:"w-full border-b-2 border-[#B8862B] bg-[#1F3358] px-2 py-px text-left text-[11px] font-semibold leading-tight"}, t)] : []; };
    return [cab].concat(forn.map(linhaPag), forn.length ? divisa("dp", "Prestadores", prest) : [], prest.map(linhaPag), (forn.length || prest.length) ? divisa("dr", "Representantes", reps) : [], reps.map(linhaPag));
  };
  // Contas em escada (Marcus, 01/12/2026): grupo sem valor; o saldo aparece só no destino final. Com busca, a escada abre inteira e fica só o caminho que bate.
  var rotFolha = function(no, trilha){
    var fam = /fam[ií]lia/i.test(trilha[0] || ""), nome = bonito(no.cols ? no.cols[0] : no.nome), titular = fam ? trilha[1] : "";
    if(titular && norm(nome).slice(-norm(titular).length-1)===" "+norm(titular)) nome = nome.slice(0, nome.length-String(titular).length-1);   // "Greicy Anamaria" sob o titular Anamaria vira "Greicy"
    return titular ? nome+" · "+bonito(titular) : nome; };
  var filtra = function(no, trilha){
    if(!q) return no;
    if(!no.itens) return norm(rotFolha(no, trilha)+" "+(no.cols || []).join(" ")).indexOf(q)>=0 ? no : null;
    if(norm(no.nome).indexOf(q)>=0) return no;
    var f = no.itens.map(function(x){ return filtra(x, trilha.concat([no.nome])); }).filter(Boolean); return f.length ? Object.assign({}, no, {itens:f}) : null;
  };
  var arvore = function(no, nivel, chave, trilha){
    var pad = {paddingLeft:8+nivel*14};
    if(no.itens){ var k = chave+"/"+no.nome, topo = nivel===0, on = q ? true : topo ? aberto.foco===k : !!aberto.exp[k];
      return [e("button",{key:k, type:"button", "aria-expanded":on, onClick:function(){ if(q) return; if(topo){ setAberto(Object.assign({}, aberto, {foco:on ? null : k})); return; } var x = Object.assign({}, aberto.exp); x[k] = !on; setAberto(Object.assign({}, aberto, {exp:x})); }, style:pad, className:LIN+" font-semibold"}, e("span",{className:"min-w-0 flex-1 text-left"}, (on ? "▾ " : "▸ ")+bonito(no.nome).replace(/ · /g, " - ")), e("span",{"aria-hidden":true, className:"shrink-0"}, ""))]
        .concat(on ? no.itens.map(function(f){ return arvore(f, nivel+1, k, trilha.concat([no.nome])); }) : []); }
    return e("button",{key:chave+"/"+no.nome+(no.id||""), type:"button", onClick:function(){ escolhe(no.id, no.conta, no); }, style:pad, className:LIN},
      e("span",{className:"min-w-0 flex-1 text-left"}, rotFolha(no, trilha)),
      no.cols && no.cols[1] ? e("span",{className:"shrink-0 text-right tabular-nums", style:no.cores && no.cores[1] ? {color:no.cores[1]} : undefined}, no.cols[1]) : null);
  };
  var corpoContas = function(){
    var n = (p.contas || []).filter(function(no){ return q || !aberto.foco || aberto.foco==="c/"+no.nome; }).map(function(no){ return filtra(no, []); }).filter(Boolean);
    if(!n.length) return e("p",{className:"px-2 py-2 text-center text-[11px]"}, p.carregando ? "Carregando contas…" : "Nenhuma conta encontrada.");
    return n.map(function(no){ return arvore(no, 0, "c", []); });
  };
  var corpo = !aberto ? null : aberto.aba===0 ? corpoSug() : aberto.aba===1 ? corpoPag() : corpoContas();
  var painel = aberto && e("div",{className:"fixed z-[95] overflow-hidden rounded-md border border-[#6f8fbf] bg-[#15213a] text-white shadow-lg", style:{left:Math.max(4, Math.min(aberto.r.l, window.innerWidth-largura-4)), top:aberto.r.b+1, width:largura}, onClick:function(ev){ ev.stopPropagation(); }},
    e("div",{className:"grid grid-cols-3 border-b border-white/15 bg-[#1F3358] text-[11px] font-semibold"}, ABAS.map(function(t, i){ return e("button",{key:t, type:"button", onClick:function(){ setAberto(Object.assign({}, aberto, {aba:i, q:""})); }, className:"h-5 border-r border-white/15 last:border-r-0 "+(aberto.aba===i ? "bg-[#2d4a7c] shadow-[inset_0_-2px_0_#B8862B]" : "hover:bg-white/10")}, t); })),
    e("div",{className:"relative border-b border-white/15 px-0.5 py-px"}, e("input",{type:"text", autoFocus:true, value:aberto.q, placeholder:"Buscar em "+ABAS[aberto.aba], "aria-label":"Buscar em "+ABAS[aberto.aba], onChange:function(ev){ setAberto(Object.assign({}, aberto, {q:ev.target.value})); }, className:"h-5 w-full rounded border border-[#5b7db5] bg-[#2a4272] px-6 text-center text-[11px] text-white outline-none placeholder:text-[#9fc3ee]"}), aberto.q ? e("button",{type:"button", "aria-label":"Limpar a busca", onClick:function(){ setAberto(Object.assign({}, aberto, {q:""})); }, className:"absolute right-1.5 top-1/2 grid h-4 w-4 -translate-y-1/2 place-items-center text-[13px] leading-none hover:bg-white/10"}, "×") : null),
    e("div",{className:"max-h-72 overflow-y-auto overflow-x-hidden"}, corpo));
  return e(Fragment,null,
    e("button",{type:"button", "aria-label":p.rotulo, title:p.texto, onClick:abre, className:CAMPO+" !h-auto !min-h-[22px] !py-0 !text-[13px] font-normal w-full min-w-0 max-w-full items-center gap-2 flex relative justify-center pr-6 text-center"}, e("span",{className:"min-w-0 flex-1 leading-[20px] break-words"+(p.vazio ? " text-foreground/70" : "")}, p.texto), e("span",{"aria-hidden":true, className:"absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] leading-none"}, "▾")),
    aberto && createPortal(e(Fragment,null, e("div",{className:"fixed inset-0 z-[90]", onClick:function(){ setAberto(null); }}), painel), document.body));
}

export { SeletorContaAbas };
