// Sorelly Admin · montagem — pages/app-marketing/MuralCriativos.js
// Marketing › Mural de criativos (03/12/2026, pedido do Marketing pelo Leonardo): os grupos de artes que as revendedoras veem no app, em "Artes e criativos".
// Mesmo funcionamento do admin antigo (dados lá, pela ponte /api/app-marketing): grupo com nome, tags e capa; imagens enviadas ou por link; capa, renomear e remover.
// Todo grupo criado aparece no app na hora (não existe rascunho).
import { BlocoPainel, PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
import { Janela } from "@/apps/montagem/components/padrao";
import { Botao, MenuMulti, Rotulo } from "@/apps/montagem/components/padrao-fin";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { api, Campo, dataHora, enviarParaS3, Erro, Vazio } from "@/apps/montagem/pages/app-marketing/comum";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import { e, useEffect, useRef, useState } from "@/shared/react";

var TAGS = [["FERIADO", "Feriado"], ["CAMPANHA", "Campanha"], ["PROMOCAO", "Promoção"], ["SAZONAL", "Sazonal"], ["LANCAMENTO", "Lançamento"], ["DATA_COMEMORATIVA", "Data comemorativa"]];
var nomeTag = function(v){ var t = TAGS.filter(function(x){ return x[0]===v; })[0]; return t ? t[1] : v; };
var tagsTexto = function(l){ return l && l.length ? l.map(nomeTag).join(", ") : "—"; };
var TIPOS = ["image/jpeg", "image/png", "image/gif", "image/webp"], LIMITE = 10*1024*1024, MAX = 20;
var SEL_AZUL = "h-7 cursor-pointer rounded-md border border-white/30 bg-white/20 px-1.5 text-center text-[13px] text-white outline-none [text-align-last:center] hover:bg-white/30 focus-visible:ring-2 focus-visible:ring-white";
var BUSCA_AZUL = "h-7 w-56 rounded-md border border-white/30 bg-white/20 px-2 text-center text-[13px] text-white outline-none placeholder:text-white focus-visible:ring-2 focus-visible:ring-white";

// confere os arquivos escolhidos (tipo, tamanho, quantidade e nome repetido no grupo) antes de enviar
function conferir(arquivos, existentes){
  if(arquivos.length > MAX) return "Escolha no máximo "+MAX+" imagens por vez.";
  var nomes = (existentes || []).map(function(n){ return String(n||"").toLowerCase(); });
  for(var i = 0; i < arquivos.length; i++){
    var f = arquivos[i];
    if(TIPOS.indexOf(f.type) < 0) return "Formato não aceito: "+f.name+". Use JPG, PNG, GIF ou WebP.";
    if(f.size > LIMITE) return "A imagem "+f.name+" passa de 10 MB.";
    if(nomes.indexOf(f.name.toLowerCase()) >= 0) return "Já existe uma imagem chamada \""+f.name+"\" neste grupo.";
    nomes.push(f.name.toLowerCase());
  }
  return "";
}
// pede os endereços de envio, envia cada imagem e registra no grupo; devolve o grupo atualizado
async function enviarImagens(id, arquivos, aoAndar){
  var files = arquivos.map(function(f){ return {filename:f.name, contentType:f.type, size:f.size}; });
  var pre = await api("POST", "/marketing/groups/"+id+"/images/presign", {files:files});
  var ups = (pre && pre.uploads) || [];
  for(var i = 0; i < ups.length; i++){
    var f = arquivos.filter(function(a){ return a.name===ups[i].filename; })[0] || arquivos[i];
    if(aoAndar) aoAndar(i+1, ups.length);
    await enviarParaS3(ups[i].uploadUrl, f, f.type);
  }
  return api("POST", "/marketing/groups/"+id+"/images/finalize", {images:ups.map(function(u){
    var f = arquivos.filter(function(a){ return a.name===u.filename; })[0];
    return {objectKey:u.objectKey, cdnUrl:u.cdnUrl, filename:u.filename, contentType:f ? f.type : "image/jpeg", isReplacement:!!u.isReplacement}; })});
}

// janela do grupo: nome, tags, capa e as imagens
function JanelaGrupo(p){
  var sg = useState(null), g = sg[0], setG = sg[1], sn = useState(""), nome = sn[0], setNome = sn[1], st = useState([]), tags = st[0], setTags = st[1];
  var se = useState(""), erro = se[0], setErro = se[1], so = useState(""), ocupado = so[0], setOcupado = so[1], sl = useState(""), link = sl[0], setLink = sl[1];
  var ref = useRef(null);
  var receber = function(x){ setG(x); setNome(x.name); setTags(x.badges || []); };
  useEffect(function(){ api("GET", "/marketing/groups/"+p.id).then(receber, function(x){ setErro(x.message); }); }, [p.id]);   // eslint-disable-line react-hooks/exhaustive-deps -- só ao abrir (não apaga o que a pessoa está digitando)
  var fazer = function(rotulo, fn){ setErro(""); setOcupado(rotulo); return fn().then(function(x){ if(x && x.id) receber(x); p.aoMudar(); }, function(x){ setErro(x.message); }).then(function(){ setOcupado(""); }); };
  var salvar = function(){ if(!nome.trim()){ setErro("Informe o nome do grupo."); return; } fazer("Salvando", function(){ return api("PATCH", "/marketing/groups/"+p.id, {name:nome.trim(), coverUrl:g.coverUrl || null, badges:tags}); }); };
  var excluir = function(){ if(!window.confirm("Excluir o grupo \""+g.name+"\" e todas as imagens dele? O grupo sai do app e não pode ser desfeito.")) return; setOcupado("Excluindo"); api("DELETE", "/marketing/groups/"+p.id).then(function(){ p.aoMudar(); p.fechar(); }, function(x){ setErro(x.message); setOcupado(""); }); };
  var escolher = function(ev){
    var lista = Array.prototype.slice.call(ev.target.files || []); ev.target.value = "";
    if(!lista.length) return;
    var msg = conferir(lista, (g.images || []).map(function(i){ return i.name; })); if(msg){ setErro(msg); return; }
    fazer("Enviando", function(){ return enviarImagens(p.id, lista, function(n, de){ setOcupado("Enviando "+n+" de "+de); }); });
  };
  var porLink = function(){ var u = link.trim(); if(!/^https?:\/\/\S+$/i.test(u)){ setErro("Cole um link de imagem que comece com http:// ou https://."); return; } fazer("Adicionando", function(){ return api("POST", "/marketing/groups/"+p.id+"/images", {images:[{url:u}]}).then(function(x){ setLink(""); return x; }); }); };
  var capa = function(img){ fazer("Salvando", function(){ return api("PATCH", "/marketing/groups/"+p.id, {name:g.name, coverUrl:img.url, badges:g.badges || []}); }); };
  var renomear = function(img){
    var ext = (String(img.name||"").match(/\.[A-Za-z0-9]+$/) || [""])[0], base = String(img.name||"").slice(0, String(img.name||"").length-ext.length);
    var novo = window.prompt("Novo nome do arquivo (a extensão "+(ext || "")+" continua a mesma):", base); if(novo===null || !novo.trim() || novo.trim()===base) return;
    fazer("Renomeando", function(){ return api("PATCH", "/marketing/groups/"+p.id+"/images/"+img.id, {name:novo.trim()+ext}); });
  };
  var remover = function(img){ if(window.confirm("Remover \""+(img.name || "esta imagem")+"\"? Ela sai do app e não pode ser desfeito.")) fazer("Removendo", function(){ return api("DELETE", "/marketing/groups/"+p.id+"/images/"+img.id); }); };
  var copiar = function(img){ (navigator.clipboard ? navigator.clipboard.writeText(img.url) : Promise.reject()).catch(function(){ window.prompt("Copie o link:", img.url); }); };
  if(!g) return e(Janela,{t:"Grupo", fechar:p.fechar, colunas:[e("div",{key:"c"}, erro ? e(Erro,null, erro) : e(Vazio,null, "Carregando o grupo..."))]});
  var imgs = g.images || [];
  var dados = e("div",{key:"d", className:"flex flex-col gap-2"},
    e(Campo,{t:"Nome do grupo", id:"mc-nome", value:nome, max:120, onChange:setNome}),
    e("div",null, e(Rotulo,{t:"Tags", id:"mc-tags"}), e(MenuMulti,{t:"Tags", opcoes:TAGS, valor:tags, onChange:setTags, plural:"tags", vazio:"Nenhuma"})),
    e("p",{className:"text-[13px] text-foreground"}, imgs.length+(imgs.length===1 ? " imagem" : " imagens")+" · criado por "+(g.createdByName || "—")),
    g.coverUrl ? e("img",{src:g.coverUrl, alt:"Capa do grupo", loading:"lazy", decoding:"async", className:"max-h-56 w-full rounded-md object-contain"}) : e("p",{className:"text-[13px] text-foreground"}, "Sem capa. Use o botão Capa em uma das imagens."),
    e("div",{className:"flex flex-wrap justify-center gap-2"},
      e("input",{ref:ref, type:"file", multiple:true, accept:TIPOS.join(","), onChange:escolher, className:"hidden"}),
      e(Botao,{principal:true, desabilitado:!!ocupado, onClick:function(){ if(ref.current) ref.current.click(); }}, "Enviar imagens")),
    e("div",{className:"flex items-end gap-2"}, e(Campo,{t:"Ou cole o link de uma imagem", id:"mc-link", cls:"flex-1", value:link, ph:"https://", onChange:setLink}), e(Botao,{desabilitado:!!ocupado || !link.trim(), onClick:porLink}, "Adicionar")));
  var galeria = e("div",{key:"g", className:"grid grid-cols-2 gap-2 sm:grid-cols-3"},
    imgs.length ? imgs.map(function(img){
      var ehCapa = g.coverUrl===img.url;
      return e("figure",{key:img.id, className:"flex flex-col overflow-hidden rounded-md border "+(ehCapa ? "border-primary" : "border-border")},
        e("a",{href:img.url, target:"_blank", rel:"noopener noreferrer", className:"block bg-black/40"}, e("img",{src:img.url, alt:img.name || "Imagem", loading:"lazy", className:"h-32 w-full object-contain"})),
        e("figcaption",{className:"break-all px-1.5 py-1 text-center text-[11px] text-foreground"}, (ehCapa ? "Capa · " : "")+(img.name || "Imagem por link")),
        e("div",{className:"grid grid-cols-2 border-t border-border text-[11px]"},
          [["Capa", function(){ capa(img); }, ehCapa], ["Copiar link", function(){ copiar(img); }], ["Renomear", function(){ renomear(img); }, img.source!=="UPLOADED"], ["Remover", function(){ remover(img); }]].map(function(b){
            return e("button",{key:b[0], type:"button", disabled:!!ocupado || b[2], onClick:b[1], className:"h-6 border-b border-r border-border text-foreground hover:bg-white/10 disabled:opacity-40"}, b[0]); })));
    }) : e("div",{className:"col-span-full"}, e(Vazio,null, "Nenhuma imagem neste grupo.")));
  return e(Janela,{t:g.name, sub:"Aparece no app em Artes e criativos", fechar:p.fechar, colunas:[dados, galeria],
    rodape:[e(Erro,{key:"e"}, erro), ocupado && e("span",{key:"o", role:"status", className:"self-center text-[13px] font-semibold text-foreground"}, ocupado+"..."),
      e(Botao,{key:"x", desabilitado:!!ocupado, onClick:excluir}, "Excluir grupo"), e(Botao,{key:"f", onClick:p.fechar}, "Fechar"),
      e(Botao,{key:"s", principal:true, desabilitado:!!ocupado, onClick:salvar}, "Salvar")]});
}

// novo grupo: nome, tags e capa (opcional)
function JanelaNovo(p){
  var sn = useState(""), nome = sn[0], setNome = sn[1], st = useState([]), tags = st[0], setTags = st[1], sc = useState(null), arq = sc[0], setArq = sc[1];
  var se = useState(""), erro = se[0], setErro = se[1], so = useState(false), ocupado = so[0], setOcupado = so[1], ref = useRef(null);
  var criar = async function(){
    if(!nome.trim()){ setErro("Informe o nome do grupo."); return; }
    if(arq){ var m = conferir([arq], []); if(m){ setErro(m); return; } }
    setErro(""); setOcupado(true);
    try {
      var g = await api("POST", "/marketing/groups", {name:nome.trim(), coverUrl:null, badges:tags});
      if(arq){ var x = await enviarImagens(g.id, [arq]); var img = (x.images || []).filter(function(i){ return i.name===arq.name; })[0]; if(img) await api("PATCH", "/marketing/groups/"+g.id, {name:g.name, coverUrl:img.url, badges:g.badges || tags}); }
      p.aoCriar(g.id);
    } catch(x){ setErro(x.message); setOcupado(false); }
  };
  return e(Janela,{t:"Novo grupo", sub:"O grupo aparece no app assim que for criado", fechar:p.fechar, colunas:[e("div",{key:"c", className:"flex flex-col gap-2"},
      e(Campo,{t:"Nome do grupo", id:"mn-nome", value:nome, max:120, ph:"Ex.: Dia dos Namorados", onChange:setNome}),
      e("div",null, e(Rotulo,{t:"Tags", id:"mn-tags"}), e(MenuMulti,{t:"Tags", opcoes:TAGS, valor:tags, onChange:setTags, plural:"tags", vazio:"Nenhuma"})),
      e("div",{className:"flex flex-wrap items-center justify-center gap-2"},
        e("input",{ref:ref, type:"file", accept:TIPOS.join(","), className:"hidden", onChange:function(ev){ setArq((ev.target.files || [])[0] || null); ev.target.value = ""; }}),
        e(Botao,{onClick:function(){ if(ref.current) ref.current.click(); }}, arq ? "Trocar a capa" : "Escolher a capa"),
        arq && e("span",{className:"break-all text-[13px] text-foreground"}, arq.name),
        arq && e(Botao,{onClick:function(){ setArq(null); }}, "Tirar a capa")))],
    rodape:[e(Erro,{key:"e"}, erro), e(Botao,{key:"f", onClick:p.fechar, desabilitado:ocupado}, "Cancelar"), e(Botao,{key:"s", principal:true, onClick:criar, desabilitado:ocupado}, ocupado ? "Criando..." : "Criar grupo")]});
}

function AbaMuralCriativos(){
  var sl = useState(null), grupos = sl[0], setGrupos = sl[1], se = useState(""), erro = se[0], setErro = se[1];
  var sb = useState(""), busca = sb[0], setBusca = sb[1], st = useState(""), tag = st[0], setTag = st[1], sj = useState(""), jan = sj[0], setJan = sj[1];
  var carregar = function(){ api("GET", "/marketing/groups").then(function(l){ setGrupos(l || []); setErro(""); }, function(x){ setErro(x.message); }); };
  useAoAbrirEVoltar(carregar, []);
  var sem = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
  var linhas = (grupos || []).filter(function(g){ return (!busca || sem(g.name).indexOf(sem(busca)) >= 0) && (!tag || (g.badges || []).indexOf(tag) >= 0); })
    .map(function(g){ return {id:g.id, capa:g.coverUrl || "", nome:g.name, tags:tagsTexto(g.badges), imagens:g.imageCount, por:g.createdByName || "—", atualizado:dataHora(g.updatedAt)}; });
  var cols = [
    {k:"capa", t:"Capa", semFiltro:true, fmt:function(v){ return v ? "Sim" : "—"; }, render:function(v){ return v ? e("img",{src:v, alt:"Capa", loading:"lazy", className:"mx-auto h-7 w-7 rounded object-cover"}) : "—"; }},
    {k:"nome", t:"Grupo"}, {k:"tags", t:"Tags"}, {k:"imagens", t:"Imagens"}, {k:"por", t:"Criado por"}, {k:"atualizado", t:"Atualizado em"}];
  return e("div",{className:PADRAO_BLOCOS+" -mx-4 -mt-5 flex flex-col gap-2.5 md:-mx-5"},
    e(BlocoPainel,{titulo:"Mural de criativos", compacto:true},
      e("div",{className:"flex flex-wrap items-center gap-x-3 gap-y-1 border-b-2 border-[var(--bloco-titulo)] bg-[var(--bloco-titulo)] px-2 py-1"},
        e("input",{type:"search", value:busca, placeholder:"Buscar grupo", "aria-label":"Buscar grupo", onChange:function(ev){ setBusca(ev.target.value); }, className:BUSCA_AZUL}),
        e("select",{value:tag, "aria-label":"Tag", onChange:function(ev){ setTag(ev.target.value); }, className:SEL_AZUL+" w-48"}, [["", "Todas as tags"]].concat(TAGS).map(function(x){ return e("option",{key:x[0], value:x[0], className:"bg-card"}, x[1]); })),
        e("span",{className:"text-[13px] font-semibold text-white"}, linhas.length+(linhas.length===1 ? " grupo" : " grupos")),
        e("span",{className:"flex-1"}), e(Botao,{principal:true, onClick:function(){ setJan("novo"); }}, "Novo grupo")),
      erro && e("div",{className:"p-2"}, e(Erro,null, erro)),
      grupos===null && !erro ? e(Vazio,null, "Carregando os grupos...") :
        e(TabelaPlanilha,{cols:cols, linhas:linhas, chave:"id", grade:true, semMao:true, semContagem:true, alturaMax:"calc(100vh - 9rem)", aoClicar:function(l){ setJan(l.id); }, vazio:"Nenhum grupo. Use o botão Novo grupo."})),
    jan==="novo" && e(JanelaNovo,{fechar:function(){ setJan(""); }, aoCriar:function(id){ carregar(); setJan(id); }}),
    jan && jan!=="novo" && e(JanelaGrupo,{key:jan, id:jan, fechar:function(){ setJan(""); }, aoMudar:carregar}));
}

export { AbaMuralCriativos };
