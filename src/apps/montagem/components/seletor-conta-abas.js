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
var LIN = "flex min-h-5 w-full items-center gap-2 border-b border-white/30 px-2 text-[11px] leading-tight hover:bg-[#B8862B]/30";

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
  var largura = aberto ? Math.min(window.innerWidth-8, Math.max(aberto.r.w, 440)) : 0;

  var corpoSug = function(){
    var l = (p.sugestoes || []).filter(function(x){ return !q || norm(x.nome+" "+x.motivo).indexOf(q)>=0; });
    if(!l.length) return e("p",{className:"px-2 py-2 text-center text-[11px]"}, "Sem sugestão para este Pix. Veja Pagamentos ou Contas.");
    return l.map(function(x, i){ return e("button",{key:"s"+i, type:"button", title:x.motivo || "", onClick:function(){ escolhe(x.destinoId, x.conta, x); }, className:LIN},
      e("span",{className:"min-w-0 flex-1 py-0.5 text-left"}, e("span",{className:"flex justify-between gap-2"}, e("span",{className:"font-semibold"}, x.nome), e("span",{className:"shrink-0 tabular-nums"}, x.valor!=null ? p.fmt(x.valor) : "")), x.motivo ? e("span",{className:"block break-words text-[11px] text-white/80"}, x.motivo) : null)); });
  };
  var corpoPag = function(){
    var l = (p.pagamentos || []).filter(function(x){ return !q || norm(x.nome).indexOf(q)>=0; });
    var cab = e("div",{key:"cab", className:"grid grid-cols-[minmax(0,1fr)_6rem_4rem] border-b border-white/30 bg-[var(--bloco-colunas)] text-[11px] font-semibold"}, e("span",{className:"px-2 py-0.5 text-left"}, "Fornecedor"), e("span",{className:"px-2 py-0.5 text-right"}, "Falta"), e("span",{className:"px-2 py-0.5 text-right"}, "Limite"));
    if(!l.length) return [cab, e("p",{key:"v", className:"px-2 py-2 text-center text-[11px]"}, "Nenhum fornecedor com saldo aberto.")];
    return [cab].concat(l.map(function(x){ var pode = !!x.destinoId;
      return e("button",{key:x.id, type:"button", disabled:!pode, title:pode ? "Enviar o Pix para "+x.nome : "Sem destino cadastrado para "+x.nome, onClick:function(){ escolhe(x.destinoId, "", {janela:"", obrigacaoId:x.id, motivo:"Conta a pagar · falta "+p.fmt(x.falta)}); }, className:"grid w-full grid-cols-[minmax(0,1fr)_6rem_4rem] items-center border-b border-white/30 text-[11px] leading-tight "+(pode ? "hover:bg-[#B8862B]/30" : "opacity-50")},
        e("span",{className:"min-w-0 break-words px-2 py-0.5 text-left"}, x.nome), e("span",{className:"px-2 py-0.5 text-right tabular-nums"}, p.fmt(x.falta)), e("span",{className:"px-2 py-0.5 text-right tabular-nums"}, x.limite || "—")); }));
  };
  // Contas: árvore recolhida; com busca, tudo abre e só ficam os caminhos que batem
  var filtra = function(no){
    if(!q) return no;
    if(!no.itens) return norm(no.nome+" "+(no.cols || []).join(" ")).indexOf(q)>=0 ? no : null;
    if(norm(no.nome).indexOf(q)>=0) return no;
    var f = no.itens.map(filtra).filter(Boolean); return f.length ? Object.assign({}, no, {itens:f}) : null;
  };
  var arvore = function(no, nivel, chave){
    var pad = {paddingLeft:8+nivel*12};
    if(no.itens){ var k = chave+"/"+no.nome, topo = nivel===0, on = topo ? aberto.foco===k : !!aberto.exp[k];
      return [e("button",{key:k, type:"button", "aria-expanded":on, onClick:function(){ if(topo){ setAberto(Object.assign({}, aberto, {foco:on ? null : k})); return; } var x = Object.assign({}, aberto.exp); x[k] = !on; setAberto(Object.assign({}, aberto, {exp:x})); }, style:pad, className:LIN+" justify-between font-semibold"}, e("span",{className:"text-left"}, (on ? "▾ " : "▸ ")+bonito(no.nome).replace(/ · /g, " - ")), e("span",{className:"font-normal tabular-nums"}, topo && on ? null : no.saldo!=null ? p.fmt(no.saldo) : no.itens.length)) ]
        .concat(on ? no.itens.map(function(f){ return arvore(f, nivel+1, k); }) : []); }
    return e("button",{key:chave+"/"+no.nome+(no.id||""), type:"button", onClick:function(){ escolhe(no.id, no.conta, no); }, style:pad, className:LIN+" justify-between"},
      e("span",{className:"min-w-0 flex-1 text-left"}, bonito(no.cols ? no.cols[0] : no.nome)),
      no.cols && no.cols[1] ? e("span",{className:"shrink-0 text-right tabular-nums", style:no.cores && no.cores[1] ? {color:no.cores[1]} : undefined}, no.cols[1]) : null);
  };
  // busca: só o destino final, numa linha (nome · titular + saldo); sem grupos, contadores nem saldo repetido
  var folhas = function(no, trilha, out){
    if(no.itens){ no.itens.forEach(function(x){ folhas(x, trilha.concat([no.nome]), out); }); return out; }
    var fam = /fam[ií]lia/i.test(trilha[0] || ""), nome = bonito(no.cols ? no.cols[0] : no.nome), titular = fam ? trilha[1] : "";
    if(titular && norm(nome).slice(-norm(titular).length-1)===" "+norm(titular)) nome = nome.slice(0, nome.length-String(titular).length-1);   // "Greicy Anamaria" sob o titular Anamaria vira "Greicy"
    var rot = fam ? (titular ? nome+" · "+bonito(titular) : nome) : (trilha[0] ? bonito(trilha[0]).replace(/ · /g, " - ")+" - "+nome : nome);
    out.push({no:no, rot:rot, saldo:no.cols && no.cols[1] ? no.cols[1] : "", cor:no.cores && no.cores[1] ? no.cores[1] : null, k:trilha.join("/")+"/"+nome+(no.id || "")}); return out; };
  var corpoContas = function(){
    if(q){
      var ach = []; (p.contas || []).forEach(function(no){ folhas(no, [], ach); });
      ach = ach.filter(function(x){ return norm(x.rot).indexOf(q)>=0; });
      if(!ach.length) return e("p",{className:"px-2 py-2 text-center text-[11px]"}, p.carregando ? "Carregando contas…" : "Nenhuma conta encontrada.");
      return ach.map(function(x){ return e("button",{key:x.k, type:"button", onClick:function(){ escolhe(x.no.id, x.no.conta, x.no); }, className:LIN+" justify-between"}, e("span",{className:"min-w-0 flex-1 text-left"}, x.rot), x.saldo ? e("span",{className:"shrink-0 text-right tabular-nums", style:x.cor ? {color:x.cor} : undefined}, x.saldo) : null); });
    }
    var n = (p.contas || []).filter(function(no){ return !aberto.foco || aberto.foco==="c/"+no.nome; });
    if(!n.length && p.carregando) return e("p",{className:"px-2 py-2 text-center text-[11px]"}, "Carregando contas…");
    if(!n.length) return e("p",{className:"px-2 py-2 text-center text-[11px]"}, "Nenhuma conta encontrada.");
    return n.map(function(no){ return arvore(no, 0, "c"); });
  };
  var corpo = !aberto ? null : aberto.aba===0 ? corpoSug() : aberto.aba===1 ? corpoPag() : corpoContas();
  var painel = aberto && e("div",{className:"fixed z-[95] overflow-hidden rounded-none border-2 border-white/60 bg-[#15213a] text-white shadow-lg", style:{left:Math.max(4, Math.min(aberto.r.l, window.innerWidth-largura-4)), top:aberto.r.b+2, width:largura}, onClick:function(ev){ ev.stopPropagation(); }},
    e("div",{className:"grid grid-cols-3 border-b border-white/30 bg-[#1F3358] text-[11px] font-semibold"}, ABAS.map(function(t, i){ return e("button",{key:t, type:"button", onClick:function(){ setAberto(Object.assign({}, aberto, {aba:i, q:""})); }, className:"h-5 border-r border-white/30 last:border-r-0 "+(aberto.aba===i ? "bg-[#2d4a7c] shadow-[inset_0_-2px_0_#B8862B]" : "hover:bg-white/10")}, t); })),
    e("div",{className:"relative border-b border-white/30 p-0.5"}, e("input",{type:"text", autoFocus:true, value:aberto.q, placeholder:"Buscar em "+ABAS[aberto.aba], "aria-label":"Buscar em "+ABAS[aberto.aba], onChange:function(ev){ setAberto(Object.assign({}, aberto, {q:ev.target.value})); }, className:"h-5 w-full rounded border border-[#5b7db5] bg-[#2a4272] px-6 text-center text-[11px] text-white outline-none placeholder:text-[#9fc3ee]"}), aberto.q ? e("button",{type:"button", "aria-label":"Limpar a busca", onClick:function(){ setAberto(Object.assign({}, aberto, {q:""})); }, className:"absolute right-1.5 top-1/2 grid h-4 w-4 -translate-y-1/2 place-items-center text-[13px] leading-none hover:bg-white/10"}, "×") : null),
    e("div",{className:"max-h-72 overflow-y-auto overflow-x-hidden"}, corpo));
  return e(Fragment,null,
    e("button",{type:"button", "aria-label":p.rotulo, title:p.texto, onClick:abre, className:CAMPO+" !h-auto !min-h-[22px] !py-0 !text-[13px] font-normal w-full min-w-0 max-w-full items-center gap-2 flex relative justify-center pr-6 text-center"}, e("span",{className:"min-w-0 flex-1 leading-[20px] break-words"+(p.vazio ? " text-foreground/70" : "")}, p.texto), e("span",{"aria-hidden":true, className:"absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] leading-none"}, "▾")),
    aberto && createPortal(e(Fragment,null, e("div",{className:"fixed inset-0 z-[90]", onClick:function(){ setAberto(null); }}), painel), document.body));
}

export { SeletorContaAbas };
