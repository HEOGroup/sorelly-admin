// Sorelly Admin · montagem — components/coroinha/painel.js
// Conversa com o COROINHA (01/12/2026). Baixado só no primeiro clique no botão (coroinha/botao.js). Servidor: app/api/coroinha (GPT).
// Janela presa no canto direito, sem escurecer a tela: a pessoa continua vendo e usando a tela enquanto lê a explicação (não interromper).
// Abre com 3 perguntas prontas da tela aberta (menu enxuto); a resposta aparece aos poucos, enquanto chega (velocidade percebida); Esc ou ✕ fecha.
// A conversa fica só na memória desta página (recarregar começa de novo). Nada vai para o banco nem para o navegador.
// O que vai para o servidor: a pergunta, os PRINTS anexados (09/12/2026: 📎, colar com Ctrl+V ou arrastar; reduzidos aqui antes de ir), as últimas mensagens e o
// ESQUELETO da tela (títulos, colunas, botões, campos). O Coroinha consulta dados só pelo servidor, com o acesso de quem pergunta (src/server/coroinha-ferramentas.js).
// Enquanto consulta, o servidor manda um aviso entre \u0001 e \u0002 ("Consultando ..."), que aparece embaixo da resposta e some no fim.
// Quando o problema precisa do Leonardo, a resposta termina com "📋 Resumo para o Leonardo:" e aparece o botão "Copiar resumo".
// 09/12/2026 "Mostrar onde clicar": quando é dúvida de COMO FAZER, o servidor manda os passos entre \u0003 e \u0004 e aparece o botão "Mostrar onde clicar",
// que abre o guia em cima da tela (coroinha/guia.js). Também vai junto a lista de telas que a pessoa pode abrir (coroinha/navegar.js), para o Coroinha usar o nome exato.
import { e, useEffect, useRef, useState } from "@/shared/react";
import { apiBase, token } from "@/apps/montagem/lib/api";
import { AvatarCoroinhaIA } from "@/apps/montagem/components/coroinha/avatar";
import { listarTelas } from "@/apps/montagem/components/coroinha/navegar";

var OURO = "#E8B84B", OURO_CLARO = "#F5D68A";
var MAX_IMAGENS = 4, MARCA_RESUMO = /📋\s*\**\s*Resumo para o Leonardo\s*\**[ \t]*:?\**[ \t]*/;
var memoria = { msgs: [] };   // {papel:"eu"|"coroinha", texto, imagens?, erro?, aviso?}: dura enquanto a página estiver aberta

// ── Resumo para o Leonardo (10/12/2026): no formato do WhatsApp (*negrito*), com número da solicitação, nome completo e data e hora colocados AQUI (o GPT não inventa).
// Número: COR-DDMM-XXXX (dia e mês de Brasília + 4 letras sorteadas, sem letras que confundem). O suporte usa esse número para registrar o caso.
var LETRAS_ID = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function novoIdResumo(){
  var b = new Uint8Array(4); (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(b) : b.forEach(function(x, i){ b[i] = Math.floor(Math.random()*256); });
  var dm = new Date().toLocaleDateString("pt-BR", {timeZone:"America/Sao_Paulo", day:"2-digit", month:"2-digit"}).replace(/\D/g, "");
  return "COR-" + dm + "-" + [].map.call(b, function(x){ return LETRAS_ID[x % LETRAS_ID.length]; }).join("");
}
function comIdentificacao(texto, nome){
  var m = MARCA_RESUMO.exec(texto || ""); if(!m) return texto;
  var quando = new Date().toLocaleString("pt-BR", {timeZone:"America/Sao_Paulo", day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit"}).replace(",", " às");
  var cab = "📋 *Resumo para o Leonardo*\n*Solicitação:* " + novoIdResumo() + (nome ? "\n*Quem pediu:* " + nome : "") + "\n*Quando:* " + quando;
  var resto = texto.slice(m.index + m[0].length).split("\n").filter(function(l){ return !/^\s*\**\s*(ID|Solicitação|Quem pediu|Quando)\s*\**\s*:/i.test(l); }).join("\n");
  return texto.slice(0, m.index) + cab + "\n" + resto.replace(/^\n+/, "");
}

// ── Esqueleto da tela aberta: só rótulos (o servidor ainda limpa números e textos longos)
function esqueletoDaTela(){
  var fora = function(el){ return !!el.closest("aside, [role=tablist], [data-coroinha], [role=dialog]"); };
  var textos = function(sel, max, attr){
    var vistos = {}, out = [];
    [].forEach.call(document.querySelectorAll(sel), function(el){
      if(out.length>=max || fora(el) || !el.offsetParent) return;
      var t = String(attr ? (el.getAttribute(attr) || "") : (el.innerText || el.textContent || "")).replace(/\s+/g, " ").trim();
      if(t.length<2 || t.length>40 || vistos[t]) return;
      vistos[t] = 1; out.push(t);
    });
    return out;
  };
  try {
    return {
      titulos: textos("h1, h2, h3, [data-titulo]", 12),
      colunas: textos("th", 30),
      botoes: textos("button", 30),
      campos: textos("input[placeholder], textarea[placeholder]", 12, "placeholder").concat(textos("select[aria-label], input[aria-label]", 12, "aria-label")),
    };
  } catch(x){ return {}; }
}

// ── Print: reduz para no máximo 1600 px e JPEG (cerca de 300 KB), o bastante para ler o texto da tela
function reduzirImagem(arquivo){
  return new Promise(function(ok, falha){
    var url = URL.createObjectURL(arquivo), img = new Image();
    img.onload = function(){
      var k = Math.min(1, 1600/Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width*k)), h = Math.max(1, Math.round(img.height*k));
      var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      var g = cv.getContext("2d"); g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url); ok(cv.toDataURL("image/jpeg", 0.82));   // performance-ok: o print vai para o GPT (não existe link de arquivo); fica só na memória desta conversa, nunca é gravado
    };
    img.onerror = function(){ URL.revokeObjectURL(url); falha(new Error("imagem")); };
    img.src = url;
  });
}

// ── Texto da resposta: **negrito** e *negrito* (do resumo, formato WhatsApp) viram negrito; o resto fica como veio (quebras de linha e passos numerados)
function textoRico(t){
  return String(t || "").split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map(function(parte, i){
    var m = /^\*\*([^*\n]+)\*\*$/.exec(parte) || /^\*([^*\n]+)\*$/.exec(parte);
    return m ? e("b",{key:i, className:"font-semibold text-white"}, m[1]) : parte;
  });
}

function Pontinhos(){
  return e("span",{className:"inline-flex items-center gap-1 py-1", "aria-label":"A Sorelly IA está escrevendo"},
    [0, 1, 2].map(function(i){ return e("span",{key:i, className:"coroinha-pontinho size-1.5 rounded-full", style:{background:OURO_CLARO, animationDelay:(i*0.15)+"s"}}); }));
}

function Miniaturas(p){
  if(!p.imagens || !p.imagens.length) return null;
  return e("div",{className:"flex flex-wrap gap-1.5 "+(p.className || "")},
    p.imagens.map(function(src, i){
      return e("span",{key:i, className:"relative block"},
        e("a",{href:src, target:"_blank", rel:"noreferrer", title:"Ver o print"},
          e("img",{src:src, alt:"Print anexado "+(i+1), loading:"lazy", decoding:"async", className:"size-14 rounded-md border border-white/20 object-cover"})),
        p.tirar && e("button",{type:"button", onClick:function(){ p.tirar(i); }, "aria-label":"Tirar o print "+(i+1), title:"Tirar",
          className:"absolute -right-1.5 -top-1.5 grid size-[18px] place-items-center rounded-full border border-white/30 bg-[#111111] text-[10px] text-white hover:bg-red-500/80"}, "✕"));
    }));
}

function Mensagem(p){
  var m = p.m, eu = m.papel==="eu";
  var sc = useState(false), copiado = sc[0], setCopiado = sc[1];
  if(eu) return e("div",{className:"flex flex-col items-end gap-1"},
    e(Miniaturas,{imagens:m.imagens}),
    m.texto && e("div",{className:"max-w-[85%] whitespace-pre-wrap rounded-lg rounded-br-sm px-3 py-1.5 text-[13px] leading-snug text-white", style:{background:"rgba(184,134,43,.32)"}}, m.texto));
  var achado = p.pronta && m.texto ? MARCA_RESUMO.exec(m.texto) : null, iResumo = achado ? achado.index : -1;
  var copiar = function(){
    var t = m.texto.slice(iResumo).replace(/\*\*([^*\n]+)\*\*/g, "*$1*").trim();   // copia já no negrito do WhatsApp
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function(){ setCopiado(true); setTimeout(function(){ setCopiado(false); }, 2000); }, function(){ setCopiado(false); });
  };
  return e("div",{className:"flex items-start gap-2"},
    e("span",{className:"mt-0.5 grid size-6 shrink-0 place-items-center rounded-full", style:{background:"rgba(232,184,75,.16)", color:OURO_CLARO}}, e(AvatarCoroinhaIA,{s:13, parado:true})),
    e("div",{className:"min-w-0 flex-1 whitespace-pre-wrap rounded-lg rounded-tl-sm px-3 py-1.5 text-[13px] leading-relaxed text-white "+(m.erro ? "border border-red-400/60" : ""), style:{background:"rgba(255,255,255,.06)"}},
      m.texto ? textoRico(m.texto) : e(Pontinhos),
      m.aviso && e("p",{className:"mt-1 flex items-center gap-1.5 text-[11px] italic", style:{color:OURO_CLARO}}, m.texto && e(Pontinhos), m.aviso),
      m.guia && p.pronta && p.iniciarGuia && e("button",{type:"button", onClick:function(){ p.iniciarGuia(m.guia); }, title:"A Sorelly IA abre a tela e destaca onde clicar, passo a passo. Nada é gravado.",
        className:"mt-2 flex items-center gap-1.5 rounded-md px-2.5 text-[11px] font-semibold text-[#111111]", style:{height:24, background:OURO}},
        e(AvatarCoroinhaIA,{s:12, parado:true}), "Mostrar onde clicar"),
      iResumo>=0 && e("button",{type:"button", onClick:copiar, className:"mt-2 block rounded-md px-2.5 text-[11px] font-semibold text-[#111111]", style:{height:24, background:OURO}},
        copiado ? "Resumo copiado ✓" : "Copiar resumo para o Leonardo"),
      m.erro && p.tentar && e("button",{type:"button", onClick:p.tentar, className:"mt-1.5 block rounded-md border border-white/30 px-2 text-[11px] font-semibold text-white hover:bg-white/10", style:{height:22}}, "Tentar de novo")));
}

// ── O que vai de histórico: últimas 10 mensagens; prints antigos só até completar 4 no total (os mais recentes primeiro)
function historicoParaEnviar(antes, novas){
  var resta = MAX_IMAGENS - novas;
  return antes.filter(function(m){ return !m.erro && (m.texto || (m.imagens && m.imagens.length)); }).slice(-10).reverse().map(function(m){
    var imgs = (m.imagens || []).slice(0, Math.max(0, resta)); resta -= imgs.length;
    return imgs.length ? {papel:m.papel, texto:m.texto, imagens:imgs} : {papel:m.papel, texto:m.texto};
  }).reverse();
}

export default function PainelCoroinha(p){
  var c = p.contexto || {}, primeiro = String(p.nome || "").trim().split(/ +/)[0];
  var sm = useState(memoria.msgs), msgs = sm[0], setMsgsEstado = sm[1];
  var st = useState(""), texto = st[0], setTexto = st[1];
  var sa = useState([]), anexos = sa[0], setAnexos = sa[1];
  var sr = useState(false), arrastando = sr[0], setArrastando = sr[1];
  var so = useState(false), ocupado = so[0], setOcupado = so[1];
  var refLista = useRef(null), refCampo = useRef(null), refPedido = useRef(null), refArquivo = useRef(null);
  var setMsgs = function(f){ setMsgsEstado(function(ant){ var nova = typeof f==="function" ? f(ant) : f; memoria.msgs = nova; return nova; }); };

  useEffect(function(){
    if(!p.aberto) return;
    var t = setTimeout(function(){ if(refCampo.current) refCampo.current.focus(); }, 60);
    var esc = function(ev){ if(ev.key==="Escape") p.fechar(); };
    window.addEventListener("keydown", esc);
    return function(){ clearTimeout(t); window.removeEventListener("keydown", esc); };
  }, [p.aberto]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ var l = refLista.current; if(l) l.scrollTop = l.scrollHeight; }, [msgs, p.aberto]);
  useEffect(function(){ return function(){ if(refPedido.current) refPedido.current.abort(); }; }, []);

  var anexar = function(arquivos){
    var imgs = [].filter.call(arquivos || [], function(f){ return f && /^image\//.test(f.type); });
    if(!imgs.length) return false;
    Promise.all(imgs.slice(0, MAX_IMAGENS).map(function(f){ return reduzirImagem(f).catch(function(){ return null; }); })).then(function(l){
      setAnexos(function(a){ return a.concat(l.filter(Boolean)).slice(0, MAX_IMAGENS); });
      if(refCampo.current) refCampo.current.focus();
    });
    return true;
  };

  var perguntar = async function(pergunta, historico, imagens){
    var q = String(pergunta || "").trim(), imgs = (imagens || []).slice(0, MAX_IMAGENS);
    if((!q && !imgs.length) || ocupado) return;
    var antes = historico || msgs;
    setMsgs(antes.concat([{papel:"eu", texto:q, imagens:imgs.length ? imgs : undefined}, {papel:"coroinha", texto:""}])); setTexto(""); setAnexos([]); setOcupado(true);
    if(refCampo.current) refCampo.current.style.height = "auto";
    var muda = function(f){ setMsgs(function(l){ var c2 = l.slice(), u = c2.length-1; c2[u] = Object.assign({}, c2[u], f(c2[u])); return c2; }); };
    var ctrl = new AbortController(); refPedido.current = ctrl;
    try {
      var r = await fetch(apiBase()+"/coroinha", {method:"POST", signal:ctrl.signal, headers:{"content-type":"application/json", authorization:"Bearer "+token()},
        body:JSON.stringify({pergunta:q, imagens:imgs, historico:historicoParaEnviar(antes, imgs.length), contexto:Object.assign({}, c, {pagina:esqueletoDaTela(), todas:listarTelas()})})});
      if(!r.ok || !r.body){ var j = await r.json().catch(function(){ return {}; }); throw new Error(j.erro || "A Sorelly IA não conseguiu responder agora."); }
      var leitor = r.body.getReader(), dec = new TextDecoder(), resto = "";
      for(;;){
        var pd = await leitor.read(); if(pd.done) break;
        resto += dec.decode(pd.value, {stream:true});
        // separa os avisos (\u0001...\u0002) e o guia "mostrar onde clicar" (\u0003{json}\u0004) do texto da resposta; um pedaço cortado no meio espera o próximo
        var junta = "", aviso = null, guia = null;
        for(;;){
          var a1 = resto.indexOf("\u0001"), a3 = resto.indexOf("\u0003"), a = a1<0 ? a3 : a3<0 ? a1 : Math.min(a1, a3);
          if(a<0){ junta += resto; resto = ""; break; }
          junta += resto.slice(0, a);
          var b = resto.indexOf(a===a1 ? "\u0002" : "\u0004", a); if(b<0){ resto = resto.slice(a); break; }
          var miolo = resto.slice(a+1, b); resto = resto.slice(b+1);
          if(a===a1) aviso = miolo;
          else { try { var gj = JSON.parse(miolo); if(gj && Array.isArray(gj.passos) && gj.passos.length) guia = gj.passos; } catch(x){ /* guia quebrado: ignora */ } }
        }
        if(junta || aviso!==null || guia) (function(t, av, gu){ muda(function(m){ var f = {texto:m.texto+t}; if(av!==null) f.aviso = av; if(gu) f.guia = gu; return f; }); })(junta, aviso, guia);
      }
      muda(function(m){ return m.texto ? {aviso:"", texto:comIdentificacao(m.texto, String(p.nome || "").trim())} : {texto:"Não consegui pensar numa resposta. Pode perguntar de outro jeito?", erro:true, aviso:""}; });
    } catch(x){
      if(x && x.name==="AbortError") return;
      muda(function(){ return {texto:(x && x.message) || "Sem conexão com o servidor.", erro:true, aviso:""}; });
    } finally { if(refPedido.current===ctrl) refPedido.current = null; setOcupado(false); }
  };
  var enviar = function(){ perguntar(texto, null, anexos); };
  var tentarDeNovo = function(){   // refaz a última pergunta
    var i = msgs.length-1; while(i>=0 && msgs[i].papel!=="eu") i--; if(i<0) return;
    perguntar(msgs[i].texto, msgs.slice(0, i), msgs[i].imagens);
  };
  var novaConversa = function(){ if(refPedido.current) refPedido.current.abort(); setOcupado(false); setMsgs([]); setTexto(""); setAnexos([]); if(refCampo.current) refCampo.current.focus(); };

  var onde = [c.setor, c.tela].filter(Boolean).filter(function(x, i, a){ return a.indexOf(x)===i; }).join(" › ");
  var prontas = [
    c.tela ? "Como eu uso a tela " + c.tela + "?" : "Como eu uso esta tela?",
    c.setor ? "Para que serve o setor " + c.setor + "?" : "Para que serve este setor?",
    "Como eu acho uma tela que eu preciso?",
  ];
  var cheio = anexos.length>=MAX_IMAGENS;

  return e("section",{"data-coroinha":true, role:"complementary", "aria-label":"Sorelly IA, a ajudante do sistema", hidden:!p.aberto,
      onDragOver:function(ev){ if([].some.call(ev.dataTransfer.types || [], function(t){ return t==="Files"; })){ ev.preventDefault(); setArrastando(true); } },
      onDragLeave:function(ev){ if(!ev.currentTarget.contains(ev.relatedTarget)) setArrastando(false); },
      onDrop:function(ev){ ev.preventDefault(); setArrastando(false); anexar(ev.dataTransfer.files); },
      className:"coroinha-painel fixed bottom-3 right-2 z-[60] flex w-[400px] max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-xl border bg-[#111111] shadow-2xl sm:right-3",
      style:{top:p.topo || 62, borderColor:arrastando ? OURO : "rgba(232,184,75,.45)", display:p.aberto ? undefined : "none"}},
    // topo
    e("div",{className:"flex items-center gap-2 border-b border-white/10 px-3", style:{minHeight:44}},
      e("span",{className:"grid size-7 shrink-0 place-items-center rounded-full", style:{background:"rgba(232,184,75,.18)", color:OURO_CLARO}}, e(AvatarCoroinhaIA,{s:17})),
      e("div",{className:"min-w-0 flex-1 leading-tight"},
        e("p",{className:"text-[13px] font-bold text-white"}, "Sorelly IA"),
        e("p",{className:"text-[11px] text-white"}, onde ? "Você está em " + onde : "Ajudante do sistema")),
      msgs.length>0 && e("button",{type:"button", onClick:novaConversa, title:"Começar uma conversa nova", className:"shrink-0 rounded-md border border-white/20 px-2 text-[11px] font-semibold text-white hover:bg-white/10", style:{height:22}}, "Nova conversa"),
      e("button",{type:"button", onClick:p.fechar, "aria-label":"Fechar a Sorelly IA", title:"Fechar (Esc)", className:"grid size-6 shrink-0 place-items-center rounded-md text-[13px] text-white hover:bg-white/10"}, "✕")),
    // conversa
    e("div",{ref:refLista, className:"flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3 py-3"},
      msgs.length===0 && e("div",{className:"flex flex-col gap-2.5"},
        e(Mensagem,{m:{papel:"coroinha", texto:"Olá" + (primeiro ? ", " + primeiro : "") + ". Como posso ajudar?\nTire dúvidas sobre o sistema ou conte o que aconteceu. Se ajudar, anexe um print da tela."}}),
        e("p",{className:"mt-1 pl-8 text-[11px] font-semibold", style:{color:OURO_CLARO}}, "Sugestões"),
        e("div",{className:"flex flex-col gap-1.5 pl-8"},
          prontas.map(function(q){ return e("button",{key:q, type:"button", onClick:function(){ perguntar(q); },
            className:"rounded-lg border border-white/15 px-3 py-1.5 text-left text-[13px] leading-snug text-white transition-colors hover:border-[#E8B84B] hover:bg-[#B8862B]/20"}, q); }))),
      msgs.map(function(m, i){ var ultima = i===msgs.length-1; return e(Mensagem,{key:i, m:m, pronta:!(ultima && ocupado), iniciarGuia:p.iniciarGuia, tentar:m.erro && ultima && !ocupado ? tentarDeNovo : null}); })),
    // campo
    e("form",{className:"flex flex-col gap-2 border-t border-white/10 px-3 py-2.5", onSubmit:function(ev){ ev.preventDefault(); enviar(); }},
      e(Miniaturas,{imagens:anexos, tirar:function(i){ setAnexos(function(a){ return a.filter(function(x, j){ return j!==i; }); }); }}),
      e("div",{className:"flex items-end gap-2"},
        e("input",{ref:refArquivo, type:"file", accept:"image/*", multiple:true, hidden:true, onChange:function(ev){ anexar(ev.target.files); ev.target.value = ""; }}),
        e("button",{type:"button", disabled:cheio, onClick:function(){ if(refArquivo.current) refArquivo.current.click(); },
          "aria-label":"Anexar um print", title:cheio ? "No máximo " + MAX_IMAGENS + " prints por mensagem" : "Anexar print (ou cole com Ctrl+V)",
          className:"grid size-8 shrink-0 place-items-center rounded-lg border border-white/20 text-white transition-colors hover:border-[#E8B84B] hover:bg-[#B8862B]/20 disabled:opacity-40"},
          e("svg",{width:16, height:16, viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", strokeWidth:2, strokeLinecap:"round", strokeLinejoin:"round", "aria-hidden":true},
            e("path",{d:"m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"}))),
        e("textarea",{ref:refCampo, value:texto, rows:1, maxLength:1500, placeholder:anexos.length ? "Conte o que aconteceu no print" : "Escreva sua dúvida ou cole um print", "aria-label":"Escreva sua dúvida para a Sorelly IA",
          onChange:function(ev){ setTexto(ev.target.value); var t = ev.target; t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 96)+"px"; },
          onPaste:function(ev){ var cd = ev.clipboardData; if(cd && cd.files && cd.files.length && anexar(cd.files)) ev.preventDefault(); },
          onKeyDown:function(ev){ if(ev.key==="Enter" && !ev.shiftKey){ ev.preventDefault(); enviar(); } },
          className:"min-h-[32px] flex-1 resize-none rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-[13px] leading-snug text-white outline-none placeholder:text-white/60 focus:border-[#E8B84B]"}),
        e("button",{type:"submit", disabled:ocupado || (!texto.trim() && !anexos.length), "aria-label":"Enviar a pergunta", title:"Enviar (Enter)",
          className:"grid size-8 shrink-0 place-items-center rounded-lg text-[#111111] transition-opacity disabled:opacity-40", style:{background:OURO}},
          e("svg",{width:15, height:15, viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", strokeWidth:2.2, strokeLinecap:"round", strokeLinejoin:"round", "aria-hidden":true},
            e("path",{d:"m22 2-7 20-4-9-9-4Z"}), e("path",{d:"M22 2 11 13"})))),
      e("p",{className:"text-center text-[10px] text-white/60"}, "A Sorelly IA consulta só o que você tem acesso e não altera nada.")));
}
