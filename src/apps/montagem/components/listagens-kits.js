// Sorelly Admin · montagem — components/listagens-kits.js
// LISTAGENS, REVISÃO POR CARDS E IMPRESSÃO (20/12/2026, Marcus). Fica dentro da tela "Simulação inteligente de kits": dias (um aberto por vez) → listagem → cards das revendedoras → Ver, Imprimir ou Baixar as selecionadas.
// Nenhuma conta de kit aqui: cada card pede ao motor (GET /api/motor-kits, o mesmo da tela) e mostra o que ele devolveu. Valor digitado = novo pedido ao motor com esse valor.
// Seleção, valor escolhido e marca Impressa são coisas diferentes. Seleção e valores ficam na memória por listagem (voltar ao dia retoma); valor escolhido também fica salvo no servidor; Impressa só muda no check da listagem.
import { JanelaCentral } from "@/apps/montagem/components/ficha-cadastro";
import { documentoDeFichas, modeloDaFicha, modeloSoCondicional } from "@/apps/montagem/domain/ficha-kit";
import { apiBase, chamar, token } from "@/apps/montagem/lib/api";
import { BKC } from "@/apps/montagem/lib/format";
import { useRef } from "react";
import { e, useEffect, useState } from "@/shared/react";

var BTN = "inline-flex h-[22px] cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded border border-[#9fb2d3] bg-white px-2 text-[10px] font-semibold text-[#1F3358] hover:bg-[#eef3fb] disabled:cursor-not-allowed disabled:opacity-40";
var BTN_P = BTN+" !border-[#1F3358] !bg-[#1F3358] !text-white hover:!bg-[#2a4678]";
var BTN_I = "inline-flex h-[18px] cursor-pointer items-center rounded border border-[#c9d3e6] bg-white px-1.5 text-[10px] text-[#1F3358] hover:bg-[#eef3fb] disabled:cursor-not-allowed disabled:opacity-40";
var SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
var MIN = 1000, MAX = 25000;   // teto absoluto do kit: domain/teto-kit.js
// tipo registrado na listagem (tipoKit do cadastro): nunca deduzido. [texto, cor]
var TIPOS = {acerto_kit:["Acerto + kit", "az"], kit_novo:["Kit novo", "vd"], kit_novo_exp:["Kit novo", "vd"], condicional:["Só condicional — vai sair", "vm"], saiu:["Só condicional — vai sair", "vm"], reposicao:["Reposição", "az"]};
var COR = {az:"bg-[#dbe7fb] text-[#1F3358]", vd:"bg-[#e3f5e9] text-[#17803d]", vm:"bg-[#fdecec] text-[#b42318]", cz:"bg-[#eceff5] text-[#5b667a]"};
var semKit = function(tipo){ return tipo==="condicional" || tipo==="saiu"; };
var ehNovo = function(tipo){ return tipo==="kit_novo" || tipo==="kit_novo_exp"; };

var hojeIso = function(){ var d = new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0"); };
var tituloDia = function(iso, hoje){ var d = new Date(iso+"T12:00:00"); return iso.slice(8, 10)+"/"+iso.slice(5, 7)+" · "+SEMANA[d.getDay()]+(iso===hoje ? " · Hoje" : ""); };
var hora = function(h){ var m = /^(\d{1,2}):(\d{2})/.exec(String(h || "")); return m ? String(Number(m[1])).padStart(2, "0")+"h"+(m[2]==="00" ? "" : m[2]) : "-"; };
var atend = function(n){ return n+(n===1 ? " atendimento" : " atendimentos"); };
var identificacao = function(l){ var d = new Date(l.data+"T12:00:00"), s = SEMANA[d.getDay()]; return s.charAt(0).toUpperCase()+s.slice(1)+", "+l.data.slice(8, 10)+"/"+l.data.slice(5, 7)+" · "+hora(l.horario)+" · "+atend(l.n); };
var quando = function(l){ return l ? String(l.data).slice(8, 10)+"/"+String(l.data).slice(5, 7)+(l.horario ? " · "+hora(l.horario) : "") : ""; };
var diaMes = function(d){ return String(d).slice(8, 10)+"/"+String(d).slice(5, 7); };
var reais = function(n){ return n===null || n===undefined ? "" : BKC(n); };
var valorTxt = function(n){ return Number(n).toLocaleString("pt-BR", {minimumFractionDigits:0, maximumFractionDigits:2}); };
var lerValor = function(t){ var s = String(t || "").replace(/[^\d.,]/g, ""); return Number(s.replace(/\./g, "").replace(",", ".")); };
var porHorario = function(l){ return l.map(function(x, i){ return {x:x, i:i}; }).sort(function(a, b){ return String(a.x.horario).localeCompare(String(b.x.horario)) || a.i-b.i; }).map(function(o){ return o.x; }); };
function agrupar(listagens){
  var hoje = hojeIso(), mapa = {}; listagens.forEach(function(l){ (mapa[l.data] = mapa[l.data] || []).push(l); });
  var dias = Object.keys(mapa).sort(), f = function(d){ return {dia:d, itens:porHorario(mapa[d])}; };
  return {hoje:hoje, dias:dias.filter(function(d){ return d>=hoje; }).map(f).concat(dias.filter(function(d){ return d<hoje; }).reverse().map(f))};
}
var urlMotor = function(cod, valor){ return "/motor-kits?cod="+cod+"&cenario=equilibrado&valor="+(valor || 0)+"&ciclos=0&suspender=1&destino=redistribuir"+(valor>0 ? "&listagem=1" : ""); };   // o mesmo pedido da tela (INICIO), com o valor escolhido
var mediaTxt = function(o){ var n = o.usados || 0; return reais(o.media)+" · "+(n===0 && o.appUsado ? "só a venda do app" : "média de "+n+(n===1 ? " acerto" : " acertos")+(o.appUsado ? " + app" : "")); };

function imprimirHtml(html){   // janela de impressão do navegador, só quando a pessoa clica em Imprimir
  var f = document.createElement("iframe"); f.setAttribute("title", "Impressão das fichas"); f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  f.onload = function(){ setTimeout(function(){ try { f.contentWindow.focus(); f.contentWindow.print(); } catch(x){ /* sem janela de impressão */ } setTimeout(function(){ f.remove(); }, 60000); }, 800); };
  f.srcdoc = html; document.body.appendChild(f);
}
async function pdfBlob(html, formato){
  var r = await fetch(apiBase()+"/motor-kits/pdf", {method:"POST", headers:{"content-type":"application/json", authorization:"Bearer "+token()}, body:JSON.stringify({html:html, formato:formato})});
  if(!r.ok){ var j = await r.json().catch(function(){ return {}; }); throw new Error(j.erro || "Erro "+r.status); }
  return r.blob();
}
function salvaBlob(b, nome){ var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = nome+".pdf"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000); }

// ---------- CARD DA REVENDEDORA ----------
function Linha(p){ return e("div",{className:"leading-tight"}, e("b",null, p.t+" "), e("span",null, p.children)); }
function Card(p){
  var c = p.c, r = p.r, b = c.base, u = p.usado, m = c.manual, t = TIPOS[r.tipo] || [r.tipo ? "Tipo: "+r.tipo : "Tipo não registrado", "cz"], sai = semKit(r.tipo), novo = ehNovo(r.tipo);
  var pronto = c.st==="ok" && b, calc = m && m.st==="calc", errM = m && m.st==="erro", ajustado = pronto && m && m.st==="ok" && m.r;
  var vendas = pronto ? (b.oficial.acertos || []).slice(0, 4) : [], app = pronto && b.oficial.app && b.oficial.app.venda>0 ? b.oficial.app.venda : 0, media = pronto && b.oficial.media!==null && b.oficial.media!==undefined;
  var semHist = pronto && !vendas.length && !app && !r.folha && !media, temKit = pronto && b.atual && b.atual.valor>0;
  var usadoV = u ? u.rec.orcamento : null;
  return e("div",{className:"flex flex-col gap-1 rounded border bg-white p-2 text-[10px] text-[#1b2433] "+(p.marcada ? "border-[#7da0d8]" : "border-[#d5dbe8] opacity-70")},
    e("div",{className:"flex items-start gap-1.5"},
      e("input",{type:"checkbox", checked:p.marcada, "aria-label":"Selecionar "+r.nome, onChange:function(ev){ p.aoMarcar(ev.target.checked); }, className:"mt-0.5 size-3.5 shrink-0 cursor-pointer accent-[#1F3358]"}),
      e("div",{className:"min-w-0 flex-1"}, e("div",{className:"text-[11px] font-bold leading-tight text-[#1F3358] [overflow-wrap:anywhere]"}, r.nome), e("div",{className:"mt-0.5 flex flex-wrap items-center gap-1"}, e("span",{className:"rounded px-1.5 py-px text-[10px] font-bold "+COR[t[1]]}, t[0]), e("span",{className:"text-[#5b667a]"}, r.cod))),
      e("div",{className:"flex shrink-0 gap-1"},
        e("button",{type:"button", disabled:!p.livre, title:"Ver só esta ficha", onClick:p.aoVer, className:BTN_I}, "Ver"),
        e("button",{type:"button", disabled:!p.livre, title:"Baixar só esta ficha em PDF", onClick:p.aoBaixar, className:BTN_I}, "Baixar"))),
    sai && e("div",{className:"font-semibold leading-tight text-[#b42318]"}, "Retirar a condicional. Sem montagem de kit."),
    !sai && c.st==="carregando" && e("div",{role:"status", className:"py-1 text-center font-semibold text-[#8a5a00]"}, "Lendo o motor…"),
    !sai && c.st==="erro" && e("div",{role:"alert", className:"py-1 text-center font-semibold text-[#b42318]"}, (c.erro || "O motor não respondeu.")+" ", e("button",{type:"button", onClick:p.aoTentar, className:BTN_I}, "Tentar de novo")),
    pronto && !sai && e("div",{className:"flex flex-col gap-0.5"},
      (temKit || !novo) && !semHist && e(Linha,{t:"👜 Kit atual:"}, temKit ? reais(b.atual.valor)+(b.atual.aberto===false ? " (último kit)" : "") : "sem kit"),
      semHist && e("div",{className:"leading-tight text-[#5b667a]"}, novo ? "Sem histórico anterior." : "Sem histórico de vendas."),
      vendas.length>0 && e(Linha,{t:"🛒 Últimas vendas:"}, vendas.map(function(a){ return diaMes(a.d)+" "+reais(a.v); }).join(" · ")),
      !semHist && (!novo || r.folha || app) && e("div",{className:"flex flex-wrap gap-x-3 leading-tight"}, (!novo || r.folha) && e("span",null, e("b",null, "🧾 Folha: "), r.folha ? reais(r.folha) : "sem dado"), (!novo || app) && e("span",null, e("b",null, "📱 App: "), app ? reais(app) : "sem venda")),
      media && e(Linha,{t:"📊 Média:"}, mediaTxt(b.oficial)),
      e(Linha,{t:"🎁 Kit sugerido:"}, e("b",null, reais(b.rec.orcamento))),
      r.valor>0 && Math.abs(r.valor-b.rec.orcamento)>=1 && e("div",{className:"leading-tight text-[#5b667a]"}, "Valor já lançado na listagem: "+reais(r.valor)),
      e("div",{className:"mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-[#e3e8f0] pt-1"},
        e("label",{className:"flex items-center gap-1 font-bold"}, "Valor para montar: R$",
          e("input",{type:"text", inputMode:"decimal", value:c.texto, "aria-label":"Valor para montar de "+r.nome, onChange:function(ev){ p.aoValor(ev.target.value); }, className:"h-[22px] w-[78px] rounded border border-[#9fb2d3] bg-white px-1 text-right text-[11px] font-bold text-[#1b2433]"})),
        calc ? e("span",{role:"status", className:"font-semibold text-[#8a5a00]"}, "Recalculando…") : u && !errM && e("span",null, e("b",null, "Total de peças: "), u.rec.pecas),
        (ajustado || calc || errM) && e("button",{type:"button", onClick:p.aoVoltar, title:"Voltar ao valor sugerido pelo motor", className:BTN_I}, "Usar a sugestão"),
        ajustado && !calc && e("span",{className:"font-bold text-[#8a5a00]"}, "ajustado manualmente · sugestão "+reais(b.rec.orcamento))),
      errM && e("div",{role:"alert", className:"font-semibold text-[#b42318]"}, m.erro || "Não consegui recalcular."),
      u && !calc && !errM && ajustado && Math.abs(usadoV-m.valor)>=1 && e("div",{className:"font-bold text-[#b42318]"}, "Valor usado no cálculo: "+reais(usadoV)+" (digitado "+reais(m.valor)+")")));
}

// ---------- VISUALIZADOR DO PDF (Ver) ----------
function Visualizador(p){
  var s1 = useState(null), pdf = s1[0], setPdf = s1[1], s2 = useState(""), msg = s2[0], setMsg = s2[1], s3 = useState(false), gerando = s3[0], setGerando = s3[1];
  var html = p.doc ? p.doc.html : "";
  useEffect(function(){
    if(!html){ return undefined; }
    var vivo = true, url = ""; setGerando(true); setMsg("");
    pdfBlob(html, p.formato).then(function(b){ if(!vivo) return; url = URL.createObjectURL(b); setPdf({html:html, blob:b, url:url}); setGerando(false); }, function(x){ if(vivo){ setGerando(false); setMsg((x && x.message) || "Não consegui gerar o PDF."); } });
    return function(){ vivo = false; if(url) setTimeout(function(){ URL.revokeObjectURL(url); }, 3000); };
  }, [html, p.formato]);
  var atual = pdf && pdf.html===html ? pdf : null, travado = !!p.bloqueio || !html;
  var baixa = function(){ if(atual){ salvaBlob(atual.blob, p.nome); return; } setMsg("Gerando o PDF…"); pdfBlob(html, p.formato).then(function(b){ salvaBlob(b, p.nome); setMsg("PDF baixado."); }, function(x){ setMsg((x && x.message) || "Não consegui gerar o PDF."); }); };
  return e(JanelaCentral,{rotulo:"Ver PDF das fichas", titulo:"Ver PDF das fichas", sub:p.sub, larg:1100, alt:"min(94vh, 920px)", fechar:p.fechar},
    e("div",{className:"flex min-h-0 flex-1 flex-col gap-2 p-3"},
      e("div",{className:"flex flex-wrap items-center gap-2"},
        e("span",{role:"status", className:"text-[11px] font-bold "+(travado ? "text-warning" : "text-success")}, p.bloqueio || (!html ? "Nada para mostrar." : gerando && !atual ? "Gerando o PDF…" : p.doc.feitos+(p.doc.feitos===1 ? " ficha pronta" : " fichas prontas"))),
        e("select",{value:p.formato, "aria-label":"Formato da folha", onChange:function(ev){ p.aoFormato(ev.target.value); }, className:"h-[22px] rounded border border-white/25 bg-white/10 px-1 text-[10px] font-semibold text-white"}, e("option",{value:"P", className:"text-black"}, "A4 em pé"), e("option",{value:"L", className:"text-black"}, "A4 paisagem")),
        e("button",{type:"button", disabled:travado, onClick:function(){ imprimirHtml(html); }, className:"h-[22px] rounded border border-primary bg-primary px-3 text-[10px] font-bold text-primary-foreground disabled:opacity-40"}, "Imprimir"),
        e("button",{type:"button", disabled:travado, onClick:baixa, className:"h-[22px] rounded border border-white/25 bg-white/10 px-3 text-[10px] font-bold text-white disabled:opacity-40"}, "Baixar"),
        e("button",{type:"button", onClick:p.fechar, className:"h-[22px] rounded border border-white/25 bg-white/10 px-3 text-[10px] font-bold text-white"}, "Fechar"),
        msg && e("span",{role:"status", className:"text-[10px] font-semibold"}, msg)),
      atual && !travado ? e("iframe",{title:"PDF das fichas", src:atual.url, className:"min-h-0 w-full flex-1 rounded border border-white/25 bg-white"}) : e("div",{className:"flex flex-1 items-center justify-center rounded border border-white/25 text-[11px]"}, travado ? (p.bloqueio || "Nada para mostrar.") : "Gerando o PDF…")));
}

// ---------- PAINEL DE UMA LISTAGEM ----------
function PainelCards(p){
  var det = p.det, l = det.listagem, rs = det.revendedoras, sel = p.sel, cartoes = p.cartoes;
  var s1 = useState(null), visao = s1[0], setVisao = s1[1], s2 = useState(""), msg = s2[0], setMsg = s2[1], formato = p.formato, setFormato = p.aoFormato;
  var livreDe = function(r){ if(semKit(r.tipo)) return true; var c = cartoes[r.cod]; return !!c && c.st==="ok" && (!c.manual || c.manual.st==="ok"); };
  var erroDe = function(r){ var c = cartoes[r.cod]; return !semKit(r.tipo) && !!c && (c.st==="erro" || (c.manual && c.manual.st==="erro")); };
  var sim = function(r){ var c = cartoes[r.cod]; return c.manual && c.manual.r ? c.manual.r : c.base; };
  var marcadas = rs.filter(function(r){ return sel[r.cod]; });
  var bloqueioDe = function(lista){   // só olha as fichas do escopo pedido
    if(!lista.length) return "Marque ao menos uma revendedora.";
    var er = lista.filter(erroDe), pe = lista.filter(function(r){ return !livreDe(r); });
    return er.length ? "Com erro: "+er.map(function(r){ return r.nome; }).join(", ")+"." : pe.length ? "Aguardando "+pe.length+(pe.length===1 ? " ficha" : " fichas")+" (motor lendo ou recalculando)." : "";
  };
  var documento = function(lista, f){   // sempre do que está na tela agora: nunca guarda resultado antigo
    var falhas = [], modelos = [], meta = {rep:l.rep, atendimentos:atend(l.n), quando:quando(l)};
    lista.forEach(function(r){ try { modelos.push(semKit(r.tipo) ? modeloSoCondicional(Object.assign({cod:r.cod, nome:r.nome}, meta)) : modeloDaFicha(sim(r), Object.assign({listagem:true, folha:r.folha}, meta))); } catch(x){ falhas.push({nome:r.nome, erro:(x && x.message) || "ficha não gerada"}); } });
    return {html:documentoDeFichas(modelos, {formato:f, titulo:"Fichas de montagem · "+l.rep+" · "+quando(l), falhas:falhas}), falhas:falhas, feitos:modelos.length};
  };
  var nomeArq = "fichas-montagem-"+String(l.rep).toLowerCase().replace(/[^a-z0-9]+/g, "-")+"-"+l.data;
  var baixa = function(lista, nome){ var d = documento(lista, formato); if(d.falhas.length){ setMsg("Não baixei: "+d.falhas.length+" ficha(s) com falha."); return; } setMsg("Gerando o PDF…"); pdfBlob(d.html, formato).then(function(b){ salvaBlob(b, nome); setMsg("PDF baixado."); }, function(x){ setMsg((x && x.message) || "Não consegui gerar o PDF."); }); };
  var bloqTopo = bloqueioDe(marcadas);
  var escopo = visao ? rs.filter(function(r){ return visao.cods.indexOf(r.cod)>=0; }) : [], bloqVisao = visao ? bloqueioDe(escopo) : "", docVisao = visao && !bloqVisao ? documento(escopo, formato) : null;
  var ver = function(lista){ setMsg(""); setVisao({cods:lista.map(function(r){ return r.cod; }), unica:lista.length===1 && rs.length>1}); };
  return e("div",{className:"flex min-w-0 flex-1 flex-col gap-2 [flex-basis:520px]"},
    e("div",{className:"flex flex-col gap-1 rounded border border-[#b9cbe8] bg-[#eef3fb] px-2 py-1.5"},
      e("div",{className:"flex flex-wrap items-center gap-2"}, e("span",{className:"text-[13px] font-bold leading-tight text-[#1F3358]"}, l.rep), e("span",{className:"rounded bg-white px-2 py-0.5 text-[11px] font-bold text-[#1F3358]", role:"status"}, marcadas.length+" de "+rs.length+" selecionadas")),
      e("div",{className:"text-[11px] font-semibold"}, identificacao(l)),
      e("div",{className:"flex flex-wrap items-center gap-1.5"},
        e("button",{type:"button", onClick:function(){ p.aoSelecionar(true); }, className:BTN}, "Selecionar todas"),
        e("button",{type:"button", onClick:function(){ p.aoSelecionar(false); }, className:BTN}, "Desmarcar todas"),
        e("select",{value:formato, "aria-label":"Formato da folha", onChange:function(ev){ setFormato(ev.target.value); }, className:"h-[22px] rounded border border-[#9fb2d3] bg-white px-1 text-[10px] font-semibold text-[#1F3358]"}, e("option",{value:"P"}, "A4 em pé"), e("option",{value:"L"}, "A4 paisagem")),
        e("button",{type:"button", disabled:!!bloqTopo, onClick:function(){ ver(marcadas); }, className:BTN_P}, "Ver PDF"),
        e("button",{type:"button", disabled:!!bloqTopo, onClick:function(){ baixa(marcadas, nomeArq); }, className:BTN_P}, "Baixar PDF"))),
    (bloqTopo && marcadas.length>0 || msg) && e("div",{role:"status", className:"px-1 text-[10px] font-semibold "+(rs.some(erroDe) ? "text-[#b42318]" : "text-[#8a5a00]")}, msg || bloqTopo),
    e("div",{className:"grid items-start gap-2 [grid-template-columns:repeat(auto-fill,minmax(310px,1fr))]"},
      rs.map(function(r){ var c = cartoes[r.cod] || {st:"carregando", texto:"", manual:null};
        return e(Card,{key:r.cod, r:r, c:c, usado:c.st==="ok" ? sim(r) : null, marcada:!!sel[r.cod], livre:livreDe(r),
          aoMarcar:function(v){ p.aoMarcar(r.cod, v); }, aoValor:function(t){ p.aoValor(r.cod, t); }, aoVoltar:function(){ p.aoVoltar(r.cod); }, aoTentar:function(){ p.aoTentar(r.cod); },
          aoVer:function(){ ver([r]); }, aoBaixar:function(){ baixa([r], "ficha-"+r.cod); }}); })),
    visao && e(Visualizador,{doc:docVisao, bloqueio:bloqVisao, formato:formato, aoFormato:setFormato, nome:visao.unica ? "ficha-"+visao.cods[0] : nomeArq, sub:l.rep+" · "+quando(l)+" · "+(visao.unica ? escopo[0] && escopo[0].nome : escopo.length+" de "+rs.length), fechar:function(){ setVisao(null); }}));
}

// ---------- DIAS (um aberto por vez) ----------
function Dias(p){
  var s2 = useState(""), erro = s2[0], setErro = s2[1];
  var marca = function(l, v){ setErro(""); p.aoMarcar(l.id, v); chamar("POST", "/motor-kits/listagens", {id:l.id, impressa:v}).catch(function(x){ p.aoMarcar(l.id, !v); setErro((x && x.message) || "Não salvei a marca Impressa."); }); };
  var linha = function(l){
    var on = l.id===p.aberta, abre = function(){ p.aoAbrir(l.id); };
    return e("div",{key:l.id, role:"button", tabIndex:0, "aria-pressed":on, onClick:abre, onKeyDown:function(ev){ if(ev.key==="Enter" || ev.key===" "){ ev.preventDefault(); abre(); } },
      className:"flex cursor-pointer items-center gap-2 rounded border px-2 py-1 text-[10px] "+(on ? "border-[#1F3358] bg-[#dbe7fb]" : "border-[#d5dbe8] bg-white hover:bg-[#eef3fb]")},
      e("span",{className:"w-9 shrink-0 text-center font-bold text-[#1F3358]"}, hora(l.horario)),
      e("span",{className:"min-w-0 flex-1 leading-tight"}, e("b",{className:"text-[11px]"}, l.rep), (l.destino && l.destino!=="Curitiba") ? " · "+l.destino : ""),
      e("span",{className:"shrink-0"}, atend(l.n)),
      e("label",{onClick:function(ev){ ev.stopPropagation(); }, className:"flex shrink-0 cursor-pointer items-center gap-1 "+(l.impressa ? "font-semibold text-[#17803d]" : "text-[#5b667a]")},
        e("input",{type:"checkbox", checked:!!l.impressa, "aria-label":"Impressa: "+l.rep+" "+quando(l), onChange:function(ev){ marca(l, ev.target.checked); }, className:"size-3 cursor-pointer accent-[#17803d]"}), l.impressa ? "✓ Impressa" : "Não impressa"));
  };
  var dia = function(d){
    var on = d.dia===p.dia;
    return e("section",{key:d.dia, "aria-label":tituloDia(d.dia, p.hoje), className:"flex flex-col gap-1"},
      e("button",{type:"button", "aria-expanded":on, onClick:function(){ if(!on) p.aoDia(d.dia); }, className:"flex h-[22px] w-full items-center rounded px-2 text-left text-[10px] font-bold text-[#1F3358] "+(on ? "cursor-default bg-[#c7d9f5]" : "cursor-pointer bg-[#dbe7fb] hover:bg-[#c7d9f5]")},
        (on ? "▾ " : "▸ ")+tituloDia(d.dia, p.hoje)+" · "+d.itens.length+(d.itens.length===1 ? " listagem" : " listagens")),
      on && e("div",{className:"flex flex-col gap-1"}, d.itens.map(linha)));
  };
  return e("div",{className:"flex w-[340px] shrink-0 flex-col gap-1.5"},
    erro && e("div",{role:"alert", className:"rounded bg-[#fdecec] px-2 py-0.5 text-center text-[10px] font-semibold text-[#b42318]"}, erro),
    p.dias.map(dia));
}

function PainelListagens(){
  var s1 = useState([]), listagens = s1[0], setListagens = s1[1], s2 = useState(""), aviso = s2[0], setAviso = s2[1], s3 = useState(""), aberta = s3[0], setAberta = s3[1], s4 = useState({}), E = s4[0], setE = s4[1];
  var s5 = useState(""), dia = s5[0], setDia = s5[1], s6 = useState("P"), formato = s6[0], setFormato = s6[1], s7 = useState(null), alturaMin = s7[0], setAlturaMin = s7[1], s8 = useState(false), lido = s8[0], setLido = s8[1];
  var cache = useRef({}), seq = useRef({}), tempo = useRef({}), ultima = useRef({}), Er = useRef({}), raiz = useRef(null), vivo = useRef(true);
  Er.current = E;
  var mexe = function(id, fn){ setE(function(o){ if(!o[id]) return o; var n = Object.assign({}, o); n[id] = fn(o[id]); return n; }); };
  var atualiza = function(id, cod, patch){ mexe(id, function(x){ if(!x.cartoes[cod]) return x; var c = Object.assign({}, x.cartoes); c[cod] = Object.assign({}, c[cod], patch); return Object.assign({}, x, {cartoes:c}); }); };
  useEffect(function(){ vivo.current = true; return function(){ vivo.current = false; Object.keys(tempo.current).forEach(function(k){ clearTimeout(tempo.current[k]); }); }; }, []);
  useEffect(function(){ chamar("GET", "/motor-kits/listagens").then(function(j){ if(vivo.current){ setListagens((j && j.listagens) || []); setLido(true); } }, function(x){ if(vivo.current){ setAviso((x && x.message) || "Não li as listagens."); setLido(true); } }); }, []);
  // fundo claro até o fim da tela: altura mínima = o que sobra da janela abaixo do topo desta área
  useEffect(function(){
    var mede = function(){ var el = raiz.current; if(!el || !el.offsetParent) return; var t = el.getBoundingClientRect().top; setAlturaMin(Math.max(260, Math.round(window.innerHeight-t-4))); };
    mede(); var tm = setTimeout(mede, 400); window.addEventListener("resize", mede); return function(){ clearTimeout(tm); window.removeEventListener("resize", mede); };
  }, [lido]);
  var salva = function(id, cod, valor){ chamar("POST", "/motor-kits/listagens", {id:id, cod:cod, valor:valor}).catch(function(x){ setAviso((x && x.message) || "Não salvei o valor escolhido."); }); };
  // valor digitado: espera 450 ms parado, pede ao motor e só aceita a resposta do ÚLTIMO valor (seq)
  var recalcula = function(id, cod, n, salvar){
    var k = id+"|"+cod, q = (seq.current[k] = (seq.current[k] || 0)+1); clearTimeout(tempo.current[k]);
    atualiza(id, cod, {manual:{st:"calc", valor:n, r:null}});
    tempo.current[k] = setTimeout(function(){
      chamar("GET", urlMotor(cod, n)).then(function(r){ if(seq.current[k]!==q) return; atualiza(id, cod, {manual:{st:"ok", valor:n, r:r}}); if(salvar) salva(id, cod, n); }, function(x){ if(seq.current[k]!==q) return; atualiza(id, cod, {manual:{st:"erro", valor:n, r:null, erro:(x && x.message) || "O motor não respondeu."}}); });
    }, salvar ? 450 : 0);
  };
  var chegou = function(id, cod, b, valores){   // motor respondeu com a sugestão: preenche o campo; valor salvo antes volta e é recalculado
    var sug = b.rec.orcamento, sv = valores && valores[cod], temSalvo = sv>0 && Math.abs(sv-sug)>=0.5;
    atualiza(id, cod, {st:"ok", base:b, texto:valorTxt(temSalvo ? sv : sug), manual:null});
    if(temSalvo) recalcula(id, cod, sv, false);
  };
  var carrega = function(id){   // lê a listagem uma vez; voltar a ela retoma seleção, valores e marcas
    if(Er.current[id]) return;
    Er.current = Object.assign({}, Er.current); Er.current[id] = {carregando:true};
    setAviso("Lendo a listagem…");
    chamar("GET", "/motor-kits/listagens?id="+encodeURIComponent(id)).then(function(j){
      if(!vivo.current) return; setAviso("");
      var s = {}, c = {}, fila = []; j.revendedoras.forEach(function(r){ s[r.cod] = true; c[r.cod] = semKit(r.tipo) ? {st:"semkit", texto:"", manual:null} : {st:"carregando", base:null, texto:"", manual:null}; });
      setE(function(o){ var n = Object.assign({}, o); n[id] = {det:j, sel:s, cartoes:c}; return n; });
      j.revendedoras.forEach(function(r){ if(semKit(r.tipo)) return; if(cache.current[r.cod]) setTimeout(function(){ chegou(id, r.cod, cache.current[r.cod], j.valores); }, 0); else fila.push(r); });
      var vez = 0, trabalha = function(){ if(vez>=fila.length) return undefined; var r = fila[vez++]; return chamar("GET", urlMotor(r.cod, 0)).then(function(b){ cache.current[r.cod] = b; chegou(id, r.cod, b, j.valores); }, function(x){ atualiza(id, r.cod, {st:"erro", erro:(x && x.message) || "O motor não respondeu."}); }).then(trabalha); };
      [0, 1, 2, 3].forEach(trabalha);
    }, function(x){ if(vivo.current){ delete Er.current[id]; setAviso((x && x.message) || "Não li a listagem."); } });
  };
  var g = agrupar(listagens);
  var abre = function(id, d){ setAberta(id); ultima.current[d] = id; carrega(id); };
  var trocaDia = function(d){ var item = g.dias.filter(function(x){ return x.dia===d; })[0]; if(!item) return; setDia(d); abre(ultima.current[d] || item.itens[0].id, d); };   // abre a última listagem vista naquele dia (ou a primeira)
  useEffect(function(){ if(!dia && g.dias.length) trocaDia((g.dias.filter(function(x){ return x.dia>=g.hoje; })[0] || g.dias[0]).dia); });
  var cur = aberta && E[aberta] && E[aberta].det ? E[aberta] : null;
  var aoValor = function(cod, t){
    var id = aberta, k = id+"|"+cod, b = cache.current[cod], n = lerValor(t), sug = b ? b.rec.orcamento : 0; atualiza(id, cod, {texto:t}); clearTimeout(tempo.current[k]);
    var para = function(patch){ seq.current[k] = (seq.current[k] || 0)+1; atualiza(id, cod, patch); };
    if(!(n>0)){ para({manual:{st:"erro", valor:0, r:null, erro:"Informe o valor do kit."}}); return; }
    if(Math.abs(n-sug)<0.5){ para({manual:null}); salva(id, cod, null); return; }
    if(n<MIN || n>MAX){ para({manual:{st:"erro", valor:n, r:null, erro:"Use um valor de "+BKC(MIN)+" a "+BKC(MAX)+"."}}); return; }
    recalcula(id, cod, n, true);
  };
  var aoVoltar = function(cod){ var id = aberta, k = id+"|"+cod, b = cache.current[cod]; if(!b) return; seq.current[k] = (seq.current[k] || 0)+1; clearTimeout(tempo.current[k]); atualiza(id, cod, {texto:valorTxt(b.rec.orcamento), manual:null}); salva(id, cod, null); };
  var aoTentar = function(cod){ var id = aberta; atualiza(id, cod, {st:"carregando", erro:""}); chamar("GET", urlMotor(cod, 0)).then(function(b){ cache.current[cod] = b; chegou(id, cod, b, cur && cur.det.valores); }, function(x){ atualiza(id, cod, {st:"erro", erro:(x && x.message) || "O motor não respondeu."}); }); };
  var aoSelecionar = function(v){ mexe(aberta, function(x){ var s = {}; x.det.revendedoras.forEach(function(r){ s[r.cod] = v; }); return Object.assign({}, x, {sel:s}); }); };
  var aoMarcar = function(cod, v){ mexe(aberta, function(x){ var s = Object.assign({}, x.sel); s[cod] = v; return Object.assign({}, x, {sel:s}); }); };
  var marcaImpressa = function(id, v){ setListagens(function(o){ return o.map(function(l){ return l.id===id ? Object.assign({}, l, {impressa:v}) : l; }); }); };
  return e("div",{ref:raiz, style:alturaMin ? {minHeight:alturaMin+"px"} : undefined, className:"flex flex-col gap-2 bg-[#f4f6fb] p-2 text-[#1b2433] [&_*]:!normal-case"},
    aviso && e("div",{role:aviso==="Lendo a listagem…" ? "status" : "alert", className:"px-1 text-[10px] font-semibold "+(aviso==="Lendo a listagem…" ? "text-[#8a5a00]" : "text-[#b42318]")}, aviso),
    lido && !g.dias.length && e("div",{className:"py-3 text-center text-[11px]"}, "Nenhuma listagem encontrada."),
    g.dias.length>0 && e("div",{className:"flex flex-wrap items-start gap-3"},
      e(Dias,{dias:g.dias, hoje:g.hoje, dia:dia, aberta:aberta, aoDia:trocaDia, aoAbrir:function(id){ abre(id, dia); }, aoMarcar:marcaImpressa}),
      cur && e(PainelCards,{key:aberta, det:cur.det, cartoes:cur.cartoes, sel:cur.sel, formato:formato, aoFormato:setFormato, aoSelecionar:aoSelecionar, aoMarcar:aoMarcar, aoValor:aoValor, aoVoltar:aoVoltar, aoTentar:aoTentar})));
}
export { PainelListagens };
