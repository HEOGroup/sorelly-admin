// Sorelly Admin · montagem — pages/preferencias-kit/Revendedoras.js
// Aba "Listagem" de Preferências: UMA tabela no padrão das Listagens (TabelaPlanilha, linha de 22 px, rolagem por dentro, cabeçalho fixo) e a ficha de consulta de cada revendedora.
// 03/12/2026 (Marcus: "padronização definitiva"): tela gerencial, SEM ação de montagem (a montagem é só pela tela Listagens); os filtros ficam na moldura (moldura.js).
// A ficha mostra os dados, as respostas por categoria e as observações; continuam a edição das respostas, dos dados, das observações e a limpeza das preferências.
import { CLS_FINA_ESPACO } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { FPar, Rodape, TAB_PAL, refAjuste } from "@/apps/montagem/components/visual-consolidado";
import { AVISO_CONFIANCA, ROTULO_FONTE, ROTULO_SITUACAO, formatarDataHora, pkBlocos, pkDetalhe, pkExibirResposta } from "@/apps/montagem/domain/preferencias-kit";
import { pkLinhasSistema } from "@/apps/montagem/domain/preferencias-relatorio";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { BK } from "@/apps/montagem/lib/format";
import { veDinheiro } from "@/apps/montagem/pages/fila-montagem/comum";
import { JanelaPref, passaFiltro, zoomTabela } from "@/apps/montagem/pages/preferencias-kit/moldura";
import { EditorResposta, RespostaView } from "@/apps/montagem/pages/preferencias-kit/resposta";
import { Area, Aviso, BarraMetal, Bt, Campo, Ic, Painel, Txt, usePk } from "@/apps/montagem/pages/preferencias-kit/visual";
import { Fragment, React, e, useEffect, useMemo, useState } from "@/shared/react";
// O painel de resumo carrega só quando alguém abre um resumo (04/12/2026).
var PainelResumo = React.lazy(function(){ return import("@/apps/montagem/pages/preferencias-kit/Resumo").then(function(m){ return {default:m.PainelResumo}; }); });

var digitos = function(t){ var d = String(t||"").replace(/\D/g, ""); return (d.length===12 || d.length===13) && d.slice(0, 2)==="55" ? d.slice(2) : d; };
var VERDE = "text-[#4ADE80]", VERMELHO = "text-[#F87171]", AMARELO = "text-[#FBBF24]";

// ---------- cadastro / edição da revendedora ----------
function JanelaRev(p){
  var ctx = usePk(), pk = ctx.pk, s = ctx.s, r = p.rev;
  var st = useState({nome:r ? r.nome : "", telefone:r ? r.telefone : "", email:r ? r.email : "", cidade:r ? r.regiao.cidade : "", estado:r ? r.regiao.estado : ""}), v = st[0];
  var et = useState(""), erro = et[0];
  var set = function(k){ return function(x){ var c = Object.assign({}, v); c[k] = x; st[1](c); }; };
  var salvar = function(){
    if(!v.nome.trim()){ et[1]("Informe o nome da revendedora."); return; }
    var dg = digitos(v.telefone);
    if(dg.length>=8){ var dup = s.pk.revendedoras.find(function(x){ return (!r || String(x.id)!==String(r.id)) && digitos(x.telefone)===dg; }); if(dup){ et[1]("Esse telefone já é de "+dup.nome+"."); return; } }
    if(r) pk("rev_edit", Object.assign({id:r.id}, v)); else pk("rev_add", v);
    p.fechar();
  };
  return e(JanelaPref,{t:r ? "Editar revendedora" : "Nova revendedora", fechar:p.fechar,
    colunas:[
      e(Painel,{key:"a", t:"Identificação", ic:"user-plus"}, e(Campo,{rot:"Nome"}, e(Txt,{v:v.nome, set:set("nome"), rot:"Nome"})), e(Campo,{rot:"Telefone"}, e(Txt,{v:v.telefone, set:set("telefone"), rot:"Telefone", tipo:"tel"})), e(Campo,{rot:"E-mail"}, e(Txt,{v:v.email, set:set("email"), rot:"E-mail", tipo:"email"}))),
      e(Painel,{key:"b", t:"Região", ic:"map-pin"}, e(Campo,{rot:"Cidade"}, e(Txt,{v:v.cidade, set:set("cidade"), rot:"Cidade"})), e(Campo,{rot:"Estado (UF)"}, e(Txt,{v:v.estado, set:set("estado"), rot:"Estado", max:2})))],
    rodape:[erro && e("p",{key:"e", className:"w-full text-center text-[10px] font-bold text-[#FCA5A5]"}, erro), e(Bt,{key:"s", tipo:"forte", ic:"floppy-disk", onClick:salvar}, "Salvar"), e(Bt,{key:"c", onClick:p.fechar}, "Cancelar")]});
}

// linha da ficha: nome da categoria | resposta | botão de editar
function LinhaResp(p){
  return e("div",{className:"grid grid-cols-[minmax(5rem,9rem)_1fr_auto] items-center gap-1 border-b border-white/[.18] px-1.5 py-0.5 last:border-b-0 max-md:grid-cols-[1fr_auto]"},
    e("span",{className:"min-w-0 text-center text-[10px] font-bold text-white"}, p.t),
    e("div",{className:"min-w-0 max-md:col-span-2 max-md:row-start-2"}, p.children),
    p.editar && e(Ic,{ic:"pencil-simple", titulo:"Editar a resposta de "+p.t, onClick:p.editar}));
}

// ---------- ficha de consulta ----------
function JanelaDetalhe(p){
  var ctx = usePk(), s = ctx.s, pk = ctx.pk, det = pkDetalhe(s, p.id);
  var sEdit = useState(null), editKey = sEdit[0];          // bloco em edição ({bloco, resposta})
  var sRev = useState(false), editRev = sRev[0];
  var sObs = useState(null), obs = sObs[0];                // texto das observações em edição
  var sConf = useState(""), conf = sConf[0];               // "limpar" | "excluir" (confirmação em dois cliques)
  if(!det) return null;
  var prefs = det.preferencias, rep = p.rep || "—";
  var local = [det.regiao.cidade, det.regiao.estado].filter(Boolean).join(" / ") || "—";
  var kit = det.situacao==="sem" ? "—" : ROTULO_SITUACAO[det.situacao];
  var colDados = e(Painel,{key:"d", t:"Dados", ic:"user"},
    e("div",{className:"flex flex-col border border-white/[.18]"},
      e(FPar,{rot:"Revendedora", val:det.nome}), e(FPar,{rot:"Código", val:String(det.id)}), e(FPar,{rot:"Representante", val:rep}), e(FPar,{rot:"Telefone", val:det.telefone || "—"}), e(FPar,{rot:"E-mail", val:det.email || "—"}), e(FPar,{rot:"Cidade / UF", val:local}),
      e(FPar,{rot:"Situação do kit", val:kit, cor:det.situacao==="montado" ? VERDE : det.situacao==="pendente" ? AMARELO : ""}),
      e(FPar,{rot:"Preferências", val:prefs.temPreferencias ? "Preencheu" : "Não preencheu", cor:prefs.temPreferencias ? VERDE : VERMELHO}),
      e(FPar,{rot:"Categorias respondidas", val:String(prefs.categoriasRespondidas)}),
      e(FPar,{rot:"Fonte", val:prefs.fonte ? ROTULO_FONTE[prefs.fonte] : "—"}),
      e(FPar,{rot:"Atualizado em", val:prefs.atualizadoEm ? formatarDataHora(prefs.atualizadoEm)+(prefs.atualizadoPor ? " por "+prefs.atualizadoPor : "") : "—"})),
    prefs.resumoGeral ? e(BarraMetal,{ouro:prefs.resumoGeral.ouro, prata:prefs.resumoGeral.prata}) : e("p",{className:"text-center text-[10px] text-white"}, "Sem proporção de ouro e prata."),
    e("div",{className:"flex flex-wrap items-center justify-center gap-1"}, e(Bt,{ic:"pencil-simple", onClick:function(){ sRev[1](true); }}, "Editar dados"),
      prefs.temPreferencias && (conf==="limpar" ? e(Bt,{tipo:"perigo", ic:"eraser", onClick:function(){ pk("prefs_limpar", {revendedoraId:det.id}); sConf[1](""); }}, "Confirmar limpeza") : e(Bt,{tipo:"perigo", ic:"eraser", onClick:function(){ sConf[1]("limpar"); }}, "Limpar preferências")),
      conf==="excluir" ? e(Bt,{tipo:"perigo", ic:"trash", onClick:function(){ pk("rev_del", {id:det.id}); p.fechar(); }}, "Confirmar exclusão") : e(Bt,{tipo:"perigo", ic:"trash", onClick:function(){ sConf[1]("excluir"); }}, "Excluir")),
    conf==="excluir" && e("p",{className:"text-center text-[10px] text-[#FCA5A5]"}, "Exclui também as preferências e os registros desta revendedora."),
    conf==="limpar" && e("p",{className:"text-center text-[10px] text-[#FCA5A5]"}, "Apaga todas as respostas desta revendedora."));
  var colResp = e(Painel,{key:"r", t:"Respostas por categoria", ic:"list-checks"},
    det.blocos.length===0 && e("p",{className:"text-center text-[10px] text-white"}, "Nenhum bloco ativo no formulário."),
    e("div",{className:"flex flex-col border border-white/[.18]"}, det.blocos.map(function(x){ var b = x.bloco;
      return e(LinhaResp,{key:b.key, t:x.numero+". "+b.title, editar:function(){ sEdit[1]({bloco:b, resposta:x.resposta}); }}, e(RespostaView,{exibir:x.exibir})); })),
    det.orfas.length>0 && e("p",{className:"text-center text-[10px] text-white"}, "Respostas guardadas de blocos que não existem mais: "+det.orfas.join(", ")+"."));
  var colObs = e(Painel,{key:"o", t:"Observações e montagens", ic:"note-pencil"},
    e("div",{className:"flex flex-col gap-1 border border-white/[.18] p-1.5"},
      e("div",{className:"flex items-center justify-center gap-1"}, e("span",{className:"text-[10px] font-bold text-white"}, "Observações"), obs==null && e(Ic,{ic:"pencil-simple", titulo:"Editar as observações", onClick:function(){ sObs[1](prefs.observacoes); }})),
      obs==null ? e("p",{className:"whitespace-pre-wrap text-center text-[10px] text-white"}, prefs.observacoes || "Sem observações.")
        : e("div",{className:"flex w-full flex-col gap-1"}, e(Area,{v:obs, rot:"Observações", rows:3, set:function(x){ sObs[1](x); }}), e("div",{className:"flex justify-center gap-1"}, e(Bt,{tipo:"forte", onClick:function(){ pk("obs_set", {revendedoraId:det.id, observacoes:obs, fonte:"manual"}); sObs[1](null); }}, "Salvar"), e(Bt,{onClick:function(){ sObs[1](null); }}, "Cancelar")))),
    e("div",{className:"flex flex-col border border-white/[.18]"}, e("span",{className:"border-b border-white/[.18] py-0.5 text-center text-[10px] font-bold text-white"}, "Montagens registradas"),
      det.registros.length===0 ? e("p",{className:"py-0.5 text-center text-[10px] text-white"}, "Nenhuma montagem registrada.")
        : det.registros.map(function(g){ return e(FPar,{key:g.id, rot:formatarDataHora(g.concluidoEm), val:(g.staffNome || "Montadora não informada")+(g.usouPreferencias ? " · com preferências" : "")}); })));
  return e(Fragment,null, e(JanelaPref,{t:det.nome, sub:"Preferências do kit", fechar:p.fechar, colunas:[colDados, colResp, colObs]}),
    editKey && e(EditorResposta,{key:editKey.bloco.key, bloco:editKey.bloco, resposta:editKey.resposta, rev:det, fechar:function(){ sEdit[1](null); }}),
    editRev && e(JanelaRev,{rev:det, fechar:function(){ sRev[1](false); }}));
}

// ---------- tabela de todas as revendedoras com kit ativo: uma linha cada (04/12/2026, Marcus) ----------
// Fixas à esquerda: Código, Revendedora, Representante. Depois, por grupo (barra azul no topo): Ciclo no app (Venda no app, Comissão, Acerto, Data do acerto), Preferências,
// uma barra por categoria do formulário (Anéis, Colares, Conjunto...) e Observações. As colunas de cada categoria saem das RESPOSTAS (pkExibirResposta): nada é resumido.
// Saíram de vez (pedido do Marcus): Atualizado, Cidade, Fonte, Situação do kit e os dados de cadastro. Metal aparece só como "50% / 50%" (o título da coluna diz Ouro / Prata); sem resposta = "—", nunca 50% / 50%.
// A barra de cada categoria é um botão: abre o resumo da categoria (Resumo.js). A ficha (JanelaDetalhe) continua no arquivo, sem porta de entrada na tela.
// LARGURAS: uma definição só. Cada coluna mede o maior texto com a letra real da tabela (canvas), e a mesma medida vale para o título, o corpo, a largura total e o deslocamento das colunas fixas.
var pesoRep = function(r){ return r==="Atendimento Sorelly" ? 1 : r==="Sem representante" ? 2 : 0; };

// nome em caixa alta vira "Bruna Maria da Maia Figuwski" (só na tela; o dado não muda). Ligações (da, de, do, das, dos, e) ficam em minúscula.
var LIGA = {da:1, de:1, do:1, das:1, dos:1, e:1};
function nomeNormal(n){ var s = String(n||""); if(s!==s.toUpperCase()) return s; return s.toLowerCase().split(/\s+/).map(function(w, i){ return i>0 && LIGA[w] ? w : w.charAt(0).toUpperCase()+w.slice(1); }).join(" "); }

var NADA = "—";
var pct1 = function(n){ return String(Math.round(n*10)/10).replace(".", ",")+"%"; };
var dataBR = function(d){ return d ? String(d).slice(8, 10)+"/"+String(d).slice(5, 7)+"/"+String(d).slice(0, 4) : NADA; };
var cod6 = function(c){ return String(c||"").replace(/\D/g, "").padStart(6, "0"); };
var METAL = "Ouro / Prata";

// células de UMA resposta de categoria: {título da coluna: texto} ou null (não respondeu). Vários valores ficam todos no texto, separados por vírgula.
function celulasBloco(b, r){
  var x = pkExibirResposta(b, r); if(x.vazio) return null;
  var c = {}, juntas = [];
  if(x.vende!==null) c["Vende"] = x.vende ? "Sim" : "Não vende";
  if(x.ouroPct!=null) c[METAL] = pct1(x.ouroPct)+" / "+pct1(100-x.ouroPct);
  x.linhas.forEach(function(l){
    var v = (l.valores||[]).join(", ");
    if(b.type==="filhos" || b.type==="letras"){ juntas.push(l.rotulo+": "+(l.metal || NADA)); return; }
    if(b.type==="vendmetal"){ c[l.rotulo] = l.vende===false ? "Não vende" : (l.metal || (l.vende ? "Vende" : NADA)); return; }
    c[l.rotulo] = v ? v+(l.metal ? " ("+l.metal+")" : "") : (l.metal || NADA);
  });
  if(juntas.length) c["Respostas"] = juntas.join(" · ");
  return c;
}

// Venda no app, Comissão e Acerto do ciclo: UMA leitura para todas (rota /preferencias-financeiro); só para quem vê dinheiro
function useFinanceiroApp(ativo){
  var st = useState({estado:"carregando", itens:{}}), r = st[0];
  useEffect(function(){
    if(!ativo || !apiAtiva()){ st[1]({estado:"sem", itens:{}}); return undefined; }
    var vivo = true;
    chamar("GET", "/preferencias-financeiro").then(function(j){ if(vivo) st[1]({estado:"ok", itens:j.itens || {}, falhas:j.falhas || 0}); }).catch(function(x){ if(vivo) st[1]({estado:/valores em dinheiro/.test(String(x && x.message)) ? "negado" : "erro", itens:{}}); });
    return function(){ vivo = false; };
  }, [ativo]);   // eslint-disable-line react-hooks/exhaustive-deps -- st é estado fixo
  return r;
}

// medida real do texto, em px, com a letra da tabela (10 px Inter; peso 400 no corpo e 600 no título)
var FONTE_TAB = "10px Inter, ui-sans-serif, system-ui, sans-serif", tela = null, pesoTela = 0;
function px(t, peso){
  if(typeof document==="undefined") return String(t).length*5.8;
  if(!tela) tela = document.createElement("canvas").getContext("2d");
  if(pesoTela!==peso){ tela.font = peso+" "+FONTE_TAB; pesoTela = peso; }
  return tela.measureText(String(t)).width;
}
var FOLGA_CEL = 18;    // 5 + 5 de respiro, 2 de borda e 6 de folga
var FOLGA_CAB = 34;    // o mesmo, mais a seta do filtro e a marca de ordem
var LARG_MAX = 620;    // px: acima disso a coluna não cresce mais (a tabela viraria uma tira sem fim); o texto inteiro abre ao clicar na célula
// célula de texto longo: uma linha só, na largura da coluna; clicar abre o texto INTEIRO em uma caixa (clicar de novo fecha)
function CelulaLonga(p){
  var so = useState(false), aberto = so[0];
  return e("span",{className:"relative flex cursor-pointer items-center gap-1", title:"Clique para ler o texto inteiro", onClick:function(ev){ ev.stopPropagation(); so[1](!aberto); }},
    e("span",{className:"block min-w-0 flex-1 overflow-hidden whitespace-nowrap"}, p.t), e("span",{"aria-hidden":true, className:"shrink-0"}, aberto ? "▴" : "▾"),
    aberto && e("span",{className:"absolute left-0 top-full z-50 block w-[40rem] max-w-[80vw] cursor-pointer whitespace-pre-wrap rounded border border-white bg-[#1F3358] p-1.5 text-left text-[11px] shadow-lg"}, p.t));   // padrao-ok: texto corrido longo lido à esquerda (resposta inteira da revendedora)
}

var AZ_BARRA = "#2D5190", AZ_ATIVA = "#3F72C0";   // barras de grupo em azul mais claro que a linha dos títulos (#1F3358); a categoria com o resumo aberto fica no azul da aba ativa
// colunas travadas com fundo OPACO (o azul das células é transparente: sem isto o texto que rola aparecia por baixo do Código, da Revendedora e da Representante)
var FIXAS_OPACAS = " [&_table_tbody_td[data-fixa]]:!bg-[#1C283F] [&_table_tbody_tr[data-carregando]_td]:!bg-[var(--bloco-titulo)]";

function AbaPkRevendedoras(p){
  var ctx = usePk(), s = ctx.s, f = p.f, podeVer = veDinheiro(s);
  var fin = useFinanceiroApp(podeVer), dinheiro = podeVer && fin.estado!=="negado";   // o servidor confere a conta: se ele negar os valores, o grupo de dinheiro não aparece
  var sfo = useState(0), fonteOk = sfo[0];   // a letra Inter terminou de carregar: mede as larguras de novo
  useEffect(function(){ var vivo = true; if(typeof document!=="undefined" && document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ if(vivo){ pesoTela = 0; sfo[1](1); } }); return function(){ vivo = false; }; }, []);   // eslint-disable-line react-hooks/exhaustive-deps -- sfo é estado fixo
  var sft = useState(null), filtradas = sft[0];   // linhas depois dos filtros das colunas (a tabela avisa): base dos resumos
  var base = useMemo(function(){
    var blocos = pkBlocos(s, {apenasAtivos:true}).filter(function(b){ return b.type!=="observacoes"; });
    var todas = pkLinhasSistema(s);
    var ordem = blocos.map(function(){ return []; });   // colunas de cada categoria, na ordem em que aparecem
    var linhas = todas.map(function(l){
      var r = l.rev, pr = r && r.preferencias, rs = (pr && pr.respostas) || {}, cel = {};
      blocos.forEach(function(b, i){
        var c = celulasBloco(b, rs[b.key]); if(!c) return;
        Object.keys(c).forEach(function(t){ if(ordem[i].indexOf(t)<0) ordem[i].push(t); cel["b"+i+"|"+t] = c[t]; });
      });
      return {l:l, cel:cel};
    });
    return {blocos:blocos, ordem:ordem, linhas:linhas};
  }, [s.pk]);   // eslint-disable-line react-hooks/exhaustive-deps -- as respostas só mudam com s.pk
  var dados = useMemo(function(){
    var lendo = fin.estado==="carregando";
    var rows = base.linhas.map(function(x){
      var l = x.l, r = l.rev, pr = r && r.preferencias, pre = l.preenchido, f6 = fin.itens[cod6(r ? (r.idExterno || r.id) : "")] || null;
      var val = function(k){ return f6 ? (f6[k]!=null ? f6[k] : NADA) : lendo ? "Lendo…" : NADA; };   // número = valor do app (0 é zero de verdade); texto = sem informação
      var row = {id:(r ? String(r.id) : "-")+"|"+l.nome, nome:nomeNormal(l.nome), rep:l.rep, cod:r ? String(r.idExterno || r.id) : NADA, preenchido:pre, rev:r, filtroLinha:l,
        vApp:val("v"), com:val("c"), ace:val("a"), dAce:f6 ? dataBR(f6.d) : NADA,
        sit:pre ? "Preencheu" : "Sem resposta", cat:pre ? String(l.categorias) : NADA, metal:(pre && l.ouro!=null) ? Math.round(l.ouro)+"% / "+Math.round(l.prata)+"%" : NADA,
        obs:pr && String(pr.observacoes||"").trim() ? String(pr.observacoes).replace(/\s+/g, " ").trim() : NADA};
      base.ordem.forEach(function(ts, i){ ts.forEach(function(t){ var v = x.cel["b"+i+"|"+t]; row["b"+i+"|"+t] = v==null ? NADA : v; }); });
      return row;
    });
    rows.sort(function(a1, b1){ return pesoRep(a1.rep)-pesoRep(b1.rep) || a1.rep.localeCompare(b1.rep, "pt-BR") || a1.nome.localeCompare(b1.nome, "pt-BR"); });
    return rows;
  }, [base, fin.itens, fin.estado]);
  var linhas = useMemo(function(){ return dados.filter(function(d){ return passaFiltro(d.filtroLinha, f); }); }, [dados, f]);
  var z = zoomTabela();
  var modelo = useMemo(function(){
    var rem = typeof document!=="undefined" ? (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) : 16;
    var moeda = function(v){ return typeof v==="number" ? BK(v) : v; };
    // maior texto da coluna, em px: mede os 12 textos mais compridos (medir os 78 mil textos da tabela travaria a tela)
    var maior = function(k, fmt){
      var top = [], visto = {};
      dados.forEach(function(d){ var v = d[k], t = typeof v==="number" ? (fmt ? String(fmt(v)) : String(v)) : String(v==null ? "" : v); if(visto[t]) return; visto[t] = 1;
        if(top.length<12){ top.push(t); top.sort(function(a1, b1){ return b1.length-a1.length; }); } else if(t.length>top[11].length){ top[11] = t; top.sort(function(a1, b1){ return b1.length-a1.length; }); } });
      return top.reduce(function(m, t){ return Math.max(m, px(t, 400)); }, 0);
    };
    var col = function(k, t, extra){
      var fmt = extra && extra.fmt, w = Math.ceil(Math.max(maior(k, fmt)+FOLGA_CEL, px(t, 600)+FOLGA_CAB)), c = Object.assign({k:k, t:t}, extra || {});
      if(w>LARG_MAX){ w = LARG_MAX; c.render = function(v){ return typeof v==="string" && px(v, 400)+FOLGA_CEL>LARG_MAX ? e(CelulaLonga,{t:v}) : v; }; }   // resposta longa: a coluna tem largura limitada e o texto inteiro abre ao clicar
      c.px = w; return c;
    };
    var cols = [col("cod", "Código"), col("nome", "Revendedora"), col("rep", "Representante")], grupos = [{t:"Revendedora", span:3, fixa:true}];
    var grupo = function(titulo, lista, chave){
      if(!lista.length) return;
      var soma = lista.reduce(function(t, c){ return t+c.px; }, 0), falta = Math.ceil(px(titulo, 600)+FOLGA_CEL+(chave ? 14 : 0))-soma;   // o título do grupo cabe inteiro: a última coluna cresce se faltar largura
      if(falta>0) lista[lista.length-1].px += falta;
      lista[0].sep = true; grupos.push({t:titulo, span:lista.length, sep:true, chave:chave || null}); lista.forEach(function(c){ cols.push(c); });
    };
    if(dinheiro) grupo("Ciclo no app da revendedora", [col("vApp", "Venda no app", {fmt:moeda}), col("com", "Comissão", {fmt:moeda}), col("ace", "Acerto", {fmt:moeda}), col("dAce", "Data do acerto")]);
    grupo("Preferências", [col("sit", "Preferências", {cor:function(l){ return l.preenchido ? VERDE : VERMELHO; }}), col("cat", "Categorias"), col("metal", METAL)]);
    base.blocos.forEach(function(b, i){
      var ts = base.ordem[i].slice().sort(function(a1, b1){ var pa = a1==="Vende" ? 0 : a1===METAL ? 1 : 2, pb = b1==="Vende" ? 0 : b1===METAL ? 1 : 2; return pa-pb; });
      grupo(b.numero+". "+b.title, ts.map(function(t){ var c = col("b"+i+"|"+t, t); c.tCel = b.title+" · "+t; return c; }), b.key);   // tCel: no cartão do celular o rótulo leva o nome da categoria
    });
    grupo("Observações", [col("obs", "Observações")]);
    // largura (rem, a unidade da peça) e deslocamento das 3 colunas fixas: o deslocamento é a SOMA das larguras efetivas das colunas à esquerda
    var r2 = function(n){ return (Math.round(n*1000)/1000)+"rem"; }, acum = 0;
    cols.forEach(function(c, i){ var wr = Math.ceil(c.px/rem*20)/20; c.w = r2(wr); if(i<3) c.fixa = i===0 ? true : r2(acum); acum += wr; delete c.px; });
    return {cols:cols, grupos:grupos, largura:r2(acum)};
  }, [dados, base, dinheiro, fonteOk]);   // eslint-disable-line react-hooks/exhaustive-deps -- fonteOk: mede de novo quando a letra carrega
  var barras = useMemo(function(){ return modelo.grupos.map(function(g){
    if(!g.chave) return {t:g.t, span:g.span, sep:g.sep, fixa:g.fixa, cor:AZ_BARRA};
    var on = p.resumo===g.chave;
    return {t:g.t, span:g.span, sep:g.sep, cor:on ? AZ_ATIVA : AZ_BARRA, ativo:on, dica:(on ? "Recolher" : "Abrir")+" o resumo de "+g.t.replace(/^\d+\.\s*/, ""), aoClicar:function(){ p.setResumo(on ? null : g.chave); }};
  }); }, [modelo, p.resumo]);   // eslint-disable-line react-hooks/exhaustive-deps -- p.setResumo é fixo
  var lote = [f.busca, f.rep, f.estado, f.situacao].join("|");   // filtro do topo mudou: a tabela volta ao primeiro lote e ao topo
  return e(Fragment,null,
    !(s.pk && s.pk.deApp) && e(Aviso,null, AVISO_CONFIANCA),
    e("div",{className:"relative flex min-h-0 flex-1 flex-col"},
      e("div",{ref:refAjuste(18, true, z), style:{"--lh":"22px", zoom:z}, className:CLS_FINA_ESPACO+TAB_PAL+FIXAS_OPACAS+" [&_tr]:!cursor-default [&_td]:!cursor-default"},
        e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, chave:"id", vazio:"Nenhuma revendedora encontrada.",
          limite:200, rolagemContinua:true, chaveLote:lote, preencher:true, cabFixo:"22px", onFiltradas:sft[1],
          cabAcima:[barras], larguraTabela:modelo.largura, alturaMax:"100vh", cols:modelo.cols, linhas:linhas})),
      p.resumo && e(React.Suspense,{fallback:null}, e(PainelResumo,{topo:Math.round(44*z)+1, s:s, linhas:filtradas || linhas, resumo:p.resumo, abrir:p.setResumo, dinheiro:dinheiro}))),
    e(Rodape,null));   // barra azul inferior sem texto, como nas Listagens
}

export { AbaPkRevendedoras, JanelaDetalhe };
