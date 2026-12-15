// Sorelly Admin · montagem — pages/app-marketing/MuralNovidades.js
// Marketing › Mural de novidades (03/12/2026, pedido do Marketing pelo Leonardo): comunicados, lançamentos e funcionalidades que as revendedoras leem no app, em "Novidades".
// Mesmo funcionamento do admin antigo (dados lá, pela ponte /api/app-marketing): rascunho, publicada e arquivada; capa; texto com negrito, listas e links; botão que abre uma tela do app ou um link;
// "Publicar em" (aparece no app a partir dessa hora) e "Expira em" (some do app depois dessa hora).
// Modal na tela inicial do app (14/12/2026, Leonardo; simplificado em 15/12/2026): uma novidade publicada abre sozinha num modal ao entrar no app.
// Um modal por vez e cada revendedora vê uma vez. Fica até "Tirar do modal"; pôr outra novidade troca sozinho. Regras no backend antigo (usecases/mural/modal.ts).
import { BlocoPainel, PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
import { Janela } from "@/apps/montagem/components/padrao";
import { Botao, CampoSel, Rotulo } from "@/apps/montagem/components/padrao-fin";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { api, Campo, campoParaIso, dataHora, enviarParaS3, Erro, isoParaCampo, useRotasApp, Vazio } from "@/apps/montagem/pages/app-marketing/comum";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import { e, useEffect, useRef, useState } from "@/shared/react";

var CATEGORIAS = [["COMUNICADO", "Comunicado"], ["LANCAMENTO", "Lançamento"], ["FUNCIONALIDADE", "Funcionalidade"]];
var SITUACOES = [["DRAFT", "Rascunho"], ["PUBLISHED", "Publicada"], ["ARCHIVED", "Arquivada"]];
var nome = function(lista, v){ var x = lista.filter(function(i){ return i[0]===v; })[0]; return x ? x[1] : (v || "—"); };
var TIPOS_CAPA = ["image/jpeg", "image/png", "image/webp"];
var SEL_AZUL = "h-7 cursor-pointer rounded-md border border-white/30 bg-white/20 px-1.5 text-center text-[13px] text-white outline-none [text-align-last:center] hover:bg-white/30 focus-visible:ring-2 focus-visible:ring-white";
var semTags = function(h){ var d = document.createElement("div"); d.innerHTML = h || ""; return (d.textContent || "").replace(/\s+/g, " ").trim(); };

// editor de texto simples (o app mostra o texto em HTML, como no admin antigo): subtítulo, negrito, itálico, sublinhado, listas e link
function EditorTexto(p){
  var ref = useRef(null);
  useEffect(function(){ if(ref.current) ref.current.innerHTML = p.inicial || ""; }, []);   // eslint-disable-line react-hooks/exhaustive-deps -- só ao abrir; depois o texto é da pessoa
  var mudou = function(){ if(ref.current) p.onChange(ref.current.innerHTML); };
  var cmd = function(c, v){ if(ref.current) ref.current.focus(); document.execCommand(c, false, v); mudou(); };
  var link = function(){ var u = window.prompt("Endereço do link (https://...):", "https://"); if(u && /^https?:\/\/\S+$/i.test(u.trim())) cmd("createLink", u.trim()); };
  // colar = só o texto (sem cores e fontes de outros programas)
  var colar = function(ev){ ev.preventDefault(); var t = (ev.clipboardData || window.clipboardData).getData("text/plain"); document.execCommand("insertText", false, t); mudou(); };
  var bt = [["Subtítulo", function(){ cmd("formatBlock", "h2"); }], ["Texto normal", function(){ cmd("formatBlock", "p"); }], ["Negrito", function(){ cmd("bold"); }], ["Itálico", function(){ cmd("italic"); }],
    ["Sublinhado", function(){ cmd("underline"); }], ["Lista", function(){ cmd("insertUnorderedList"); }], ["Lista numerada", function(){ cmd("insertOrderedList"); }], ["Link", link]];
  return e("div",{className:"min-w-0"},
    e(Rotulo,{t:"Conteúdo", id:"mv-conteudo"}),
    e("div",{className:"flex flex-wrap justify-center gap-1 rounded-t-md border border-b-0 border-border bg-white/5 p-1"}, bt.map(function(b){
      return e("button",{key:b[0], type:"button", onMouseDown:function(ev){ ev.preventDefault(); }, onClick:b[1], className:"h-6 rounded border border-border px-2 text-[11px] text-foreground hover:bg-white/10"}, b[0]); })),
    e("div",{ref:ref, id:"mv-conteudo", role:"textbox", "aria-multiline":true, contentEditable:true, suppressContentEditableWarning:true, onInput:mudou, onBlur:mudou, onPaste:colar,
      className:"min-h-40 max-h-80 overflow-y-auto rounded-b-md border border-border bg-card px-3 py-2 text-left text-[13px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary [&_a]:text-primary [&_a]:underline [&_h2]:font-bold [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"}));
}

function JanelaNovidade(p){
  var n = p.item || {}, rotas = useRotasApp();
  var acaoIni = !n.botaoLink ? "nenhuma" : /^https?:\/\//i.test(n.botaoLink) ? "url" : "deep_link";
  var sf = useState({titulo:n.titulo || "", resumo:n.resumo || "", categoria:n.categoria || "COMUNICADO", conteudo:n.conteudo || "", botaoTexto:n.botaoTexto || "", acao:acaoIni,
    tela:acaoIni==="deep_link" ? n.botaoLink : "", url:acaoIni==="url" ? n.botaoLink : "", publicadoEm:isoParaCampo(n.publicadoEm), expiraEm:isoParaCampo(n.expiraEm), imagemUrl:n.imagemUrl || ""}), f = sf[0];
  var sa = useState(null), arq = sa[0], setArq = sa[1], se = useState(""), erro = se[0], setErro = se[1], so = useState(false), ocupado = so[0], setOcupado = so[1], ref = useRef(null);
  var set = function(k, v){ sf[1](function(a){ var x = Object.assign({}, a); x[k] = v; return x; }); };
  var tirouCapa = !!n.imagemUrl && !f.imagemUrl && !arq;
  var sm = useState(n.modal || null), modal = sm[0], setModal = sm[1];
  var publicada = n.status==="PUBLISHED", noModal = !!(modal && modal.ativo);
  var outro = !noModal && p.modalAtivo && p.modalAtivo.id!==n.id ? p.modalAtivo : null;
  // pôr e tirar do modal gravam na hora (não dependem do Salvar); pôr esta troca a que estiver no modal
  var mexerModal = function(ativar){
    var pergunta = !ativar ? "Tirar esta novidade do modal do app?"
      : outro ? "Trocar o modal do app?\n\nSai: \""+outro.titulo+"\"\nEntra: \""+n.titulo+"\"\n\nCada revendedora vê uma vez ao abrir o app."
      : "Mostrar esta novidade no modal do app?\n\nCada revendedora vê uma vez ao abrir o app.";
    if(!window.confirm(pergunta)) return;
    setErro(""); setOcupado(true);
    (ativar ? api("POST", "/admin/novidades/"+n.id+"/modal", {}) : api("DELETE", "/admin/novidades/"+n.id+"/modal"))
      .then(function(x){ setModal(x.modal || null); setOcupado(false); p.aoSalvar(); }, function(x){ setErro(x.message); setOcupado(false); });
  };
  // bloco "Modal do app": um estado por vez, uma ação só
  var blocoModal = n.id && e("div",{className:"flex flex-col items-center gap-1.5 rounded-md border p-2 "+(noModal ? "border-success/60 bg-success/10" : "border-border bg-white/5")},
    e("p",{className:"text-center text-[13px] font-semibold text-foreground"}, "Modal na tela inicial do app"),
    noModal ? e("p",{className:"text-center text-[13px] text-success"}, "No app desde "+dataHora(modal.inicioEm)+". Cada revendedora vê uma vez.")
    : !publicada ? e("p",{className:"text-center text-[11px] text-foreground"}, "Publique a novidade para colocar no modal.")
    : outro ? e("p",{className:"text-center text-[11px] text-foreground"}, "Agora o modal mostra \""+outro.titulo+"\".")
    : e("p",{className:"text-center text-[11px] text-foreground"}, "Abre sozinho ao entrar no app. Cada revendedora vê uma vez."),
    noModal ? e(Botao,{desabilitado:ocupado, onClick:function(){ mexerModal(false); }}, "Tirar do modal")
    : publicada && e(Botao,{principal:true, desabilitado:ocupado, onClick:function(){ mexerModal(true); }}, outro ? "Trocar por esta" : "Mostrar no modal"));
  var salvar = async function(status){
    if(f.titulo.trim().length < 3){ setErro("O título precisa de pelo menos 3 letras."); return; }
    if(!semTags(f.conteudo)){ setErro("Escreva o conteúdo da novidade."); return; }
    if(f.acao==="deep_link" && !f.tela){ setErro("Escolha a tela do app que o botão abre."); return; }
    if(f.acao==="url" && !/^https?:\/\/\S+$/i.test(f.url.trim())){ setErro("Informe um link válido (começando com http:// ou https://)."); return; }
    if(f.acao!=="nenhuma" && !f.botaoTexto.trim()){ setErro("Escreva o texto do botão."); return; }
    var corpo = {titulo:f.titulo.trim(), resumo:f.resumo.trim(), categoria:f.categoria, conteudo:f.conteudo,
      botaoTexto:f.acao==="nenhuma" ? null : f.botaoTexto.trim(), botaoLink:f.acao==="nenhuma" ? null : f.acao==="url" ? f.url.trim() : f.tela};
    if(status) corpo.status = status;
    var pub = campoParaIso(f.publicadoEm), exp = campoParaIso(f.expiraEm);
    if(pub) corpo.publicadoEm = pub;
    if(exp) corpo.expiraEm = exp;
    if(tirouCapa){ corpo.imagemUrl = ""; corpo.objectKey = ""; }
    setErro(""); setOcupado(true);
    try {
      var x = n.id ? await api("PATCH", "/admin/novidades/"+n.id, corpo) : await api("POST", "/admin/novidades", Object.assign({status:"DRAFT"}, corpo));
      if(arq){
        var pre = await api("POST", "/admin/novidades/"+x.id+"/cover/presign", {filename:arq.name, contentType:arq.type});
        await enviarParaS3(pre.uploadUrl, arq, arq.type);
        x = await api("PATCH", "/admin/novidades/"+x.id, {imagemUrl:pre.cdnUrl, objectKey:pre.objectKey});
      }
      p.aoSalvar(); p.fechar();
    } catch(err){ setErro(err.message); setOcupado(false); }
  };
  var excluir = function(){ if(!window.confirm("Excluir a novidade \""+n.titulo+"\"? Ela sai do app e não pode ser desfeito.")) return; setOcupado(true); api("DELETE", "/admin/novidades/"+n.id).then(function(){ p.aoSalvar(); p.fechar(); }, function(x){ setErro(x.message); setOcupado(false); }); };
  var capaVer = arq ? URL.createObjectURL(arq) : f.imagemUrl;
  var esquerda = e("div",{key:"a", className:"flex flex-col gap-2"},
    e(Campo,{t:"Título", id:"mv-titulo", value:f.titulo, max:200, onChange:function(v){ set("titulo", v); }}),
    e(Campo,{t:"Resumo (opcional)", id:"mv-resumo", value:f.resumo, max:400, onChange:function(v){ set("resumo", v); }}),
    e(CampoSel,{t:"Categoria", id:"mv-cat", value:f.categoria, opcoes:CATEGORIAS, onChange:function(v){ set("categoria", v); }}),
    e(EditorTexto,{inicial:n.conteudo || "", onChange:function(v){ set("conteudo", v); }}));
  var direita = e("div",{key:"b", className:"flex flex-col gap-2"},
    e(Rotulo,{t:"Imagem de capa", id:"mv-capa"}),
    capaVer ? e("img",{src:capaVer, alt:"Capa", loading:"lazy", decoding:"async", className:"max-h-48 w-full rounded-md object-contain"}) : e("p",{className:"text-center text-[13px] text-foreground"}, "Sem capa."),
    e("div",{className:"flex flex-wrap justify-center gap-2"},
      e("input",{ref:ref, id:"mv-capa", type:"file", accept:TIPOS_CAPA.join(","), className:"hidden", onChange:function(ev){ var a = (ev.target.files || [])[0]; ev.target.value = ""; if(!a) return; if(TIPOS_CAPA.indexOf(a.type)<0){ setErro("A capa precisa ser JPG, PNG ou WebP."); return; } setErro(""); setArq(a); }}),
      e(Botao,{onClick:function(){ if(ref.current) ref.current.click(); }}, capaVer ? "Trocar a capa" : "Escolher a capa"),
      capaVer && e(Botao,{onClick:function(){ setArq(null); set("imagemUrl", ""); }}, "Tirar a capa")),
    e(CampoSel,{t:"Ao tocar no botão", id:"mv-acao", value:f.acao, opcoes:[["nenhuma", "Sem botão"], ["deep_link", "Abrir uma tela do app"], ["url", "Abrir um link"]], onChange:function(v){ set("acao", v); }}),
    f.acao!=="nenhuma" && e(Campo,{t:"Texto do botão", id:"mv-btxt", value:f.botaoTexto, max:100, ph:"Ex.: Saiba mais", onChange:function(v){ set("botaoTexto", v); }}),
    f.acao==="deep_link" && e(CampoSel,{t:"Tela do app", id:"mv-tela", value:f.tela, opcoes:[["", "Escolha a tela"]].concat(rotas.map(function(r){ return [r.valor, r.rotulo]; })), onChange:function(v){ set("tela", v); }}),
    f.acao==="url" && e(Campo,{t:"Link", id:"mv-url", value:f.url, max:500, ph:"https://", onChange:function(v){ set("url", v); }}),
    e("div",{className:"grid grid-cols-2 gap-2"},
      e(Campo,{t:"Publicar em", id:"mv-pub", tipo:"datetime-local", value:f.publicadoEm, onChange:function(v){ set("publicadoEm", v); }}),
      e(Campo,{t:"Expira em", id:"mv-exp", tipo:"datetime-local", value:f.expiraEm, onChange:function(v){ set("expiraEm", v); }})),
    e("p",{className:"text-center text-[11px] text-foreground"}, "Horário de Brasília. Sem data de publicação, vale a hora em que publicar."),
    blocoModal);
  return e(Janela,{t:n.id ? "Editar novidade" : "Nova novidade", sub:n.id ? nome(SITUACOES, n.status)+(n.publicadoEm ? " · publicada em "+dataHora(n.publicadoEm) : "") : "Aparece no app em Novidades depois de publicada", fechar:p.fechar, colunas:[esquerda, direita],
    rodape:[e(Erro,{key:"e"}, erro),
      n.id && e(Botao,{key:"x", desabilitado:ocupado, onClick:excluir}, "Excluir"),
      publicada && e(Botao,{key:"r", desabilitado:ocupado, onClick:function(){ salvar("ARCHIVED"); }}, "Arquivar"),
      e(Botao,{key:"f", desabilitado:ocupado, onClick:p.fechar}, "Cancelar"),
      e(Botao,{key:"s", desabilitado:ocupado, onClick:function(){ salvar(n.id ? null : "DRAFT"); }}, ocupado ? "Salvando..." : publicada ? "Salvar" : "Salvar rascunho"),
      !publicada && e(Botao,{key:"p", principal:true, desabilitado:ocupado, onClick:function(){ salvar("PUBLISHED"); }}, "Publicar")]});
}

function AbaMuralNovidades(){
  var sl = useState(null), lista = sl[0], setLista = sl[1], se = useState(""), erro = se[0], setErro = se[1];
  var ss = useState(""), sit = ss[0], setSit = ss[1], sj = useState(null), jan = sj[0], setJan = sj[1];
  var carregar = function(){ api("GET", "/admin/novidades").then(function(l){ setLista(l || []); setErro(""); }, function(x){ setErro(x.message); }); };
  useAoAbrirEVoltar(carregar, []);
  var todas = lista || [], conta = function(s){ return todas.filter(function(n){ return n.status===s; }).length; };
  var modalAtivo = todas.filter(function(n){ return n.modal && n.modal.ativo; })[0] || null;
  var linhas = todas.filter(function(n){ return !sit || n.status===sit; }).map(function(n){
    return {id:n.id, capa:n.imagemUrl || "", titulo:n.titulo, resumo:n.resumo || semTags(n.conteudo).slice(0, 160), categoria:nome(CATEGORIAS, n.categoria), situacao:nome(SITUACOES, n.status),
      publicacao:n.publicadoEm ? dataHora(n.publicadoEm) : "Não publicada", expira:n.expiraEm ? dataHora(n.expiraEm) : "—",
      modal:!n.modal ? "—" : n.modal.ativo ? "No app agora" : n.modal.fimEm ? "Saiu em "+dataHora(n.modal.fimEm) : "—", item:n}; });
  var cols = [
    {k:"capa", t:"Capa", semFiltro:true, fmt:function(v){ return v ? "Sim" : "—"; }, render:function(v){ return v ? e("img",{src:v, alt:"Capa", loading:"lazy", className:"mx-auto h-7 w-7 rounded object-cover"}) : "—"; }},
    {k:"titulo", t:"Novidade"}, {k:"resumo", t:"Resumo"}, {k:"categoria", t:"Categoria"},
    {k:"situacao", t:"Situação", cor:function(l){ return l.item.status==="PUBLISHED" ? "text-success" : ""; }}, {k:"publicacao", t:"Publicação"}, {k:"expira", t:"Expira em"},
    {k:"modal", t:"Modal do app", cor:function(l){ return l.item.modal && l.item.modal.ativo ? "text-success" : ""; }}];
  return e("div",{className:PADRAO_BLOCOS+" -mx-4 -mt-5 flex flex-col gap-2.5 md:-mx-5"},
    e(BlocoPainel,{titulo:"Mural de novidades", compacto:true},
      e("div",{className:"flex flex-wrap items-center gap-x-3 gap-y-1 border-b-2 border-[var(--bloco-titulo)] bg-[var(--bloco-titulo)] px-2 py-1"},
        e("select",{value:sit, "aria-label":"Situação", onChange:function(ev){ setSit(ev.target.value); }, className:SEL_AZUL+" w-56"},
          [["", "Todas ("+todas.length+")"]].concat(SITUACOES.map(function(s){ return [s[0], s[1]+" ("+conta(s[0])+")"]; })).map(function(x){ return e("option",{key:x[0], value:x[0], className:"bg-card"}, x[1]); })),
        e("span",{className:"flex flex-1 justify-center"}, lista===null ? null : modalAtivo
          ? e("button",{type:"button", title:"Abrir a novidade que está no modal", onClick:function(){ setJan(modalAtivo); }, className:"h-6 rounded-md border border-success/60 bg-success/15 px-3 text-[13px] font-semibold text-success hover:bg-success/25"}, "No modal do app: "+modalAtivo.titulo)
          : e("span",{className:"text-[13px] text-white"}, "Modal do app: nenhuma novidade")),
        e(Botao,{principal:true, onClick:function(){ setJan({}); }}, "Nova novidade")),
      erro && e("div",{className:"p-2"}, e(Erro,null, erro)),
      lista===null && !erro ? e(Vazio,null, "Carregando as novidades...") :
        e(TabelaPlanilha,{cols:cols, linhas:linhas, chave:"id", grade:true, semMao:true, semContagem:true, alturaMax:"calc(100vh - 9rem)", aoClicar:function(l){ setJan(l.item); }, vazio:"Nenhuma novidade. Use o botão Nova novidade."})),
    jan && e(JanelaNovidade,{key:jan.id || "nova", item:jan.id ? jan : null, modalAtivo:modalAtivo, fechar:function(){ setJan(null); }, aoSalvar:carregar}));
}

export { AbaMuralNovidades };
