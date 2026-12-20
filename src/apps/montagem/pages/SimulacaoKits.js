// Sorelly Admin · montagem — pages/SimulacaoKits.js
// SIMULAÇÃO INTELIGENTE DE KITS (15/12/2026, pedido do Marcus). Só consulta e só Diretoria: busca a revendedora, roda o motor no servidor (/api/motor-kits) e compara.
// Nenhuma conta aqui: todo número vem pronto do servidor (domain/motor-kits.js). Nada é gravado: não muda kit, montagem, estoque, tabela de peças nem DevMaster.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { Pagina } from "@/apps/montagem/components/padrao";
import { AvisoMini, BarraTabela, BuscaMini, CampoMini, CelulaBarra, CLS_FINA_ESPACO, PAGINA_CHEIA, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { PainelListagens } from "@/apps/montagem/components/listagens-kits";
import { nomeProprio } from "@/apps/montagem/components/fila-planilha";
import { JanelaCentral, BOTAO_MINI } from "@/apps/montagem/components/ficha-cadastro";
import { documentoDeFichas, modeloDaFicha } from "@/apps/montagem/domain/ficha-kit";
import { DECISOES, SITUACOES } from "@/apps/montagem/domain/motor-kits";
import { apiBase, chamar, token } from "@/apps/montagem/lib/api";
import { BKC } from "@/apps/montagem/lib/format";
import { useRef } from "react";
import { useNavigate } from "react-router-dom";
import { e, useEffect, useState } from "@/shared/react";

var TAB = {fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true};
var pct = function(n){ return n===null || n===undefined ? "" : Number(n).toLocaleString("pt-BR", {minimumFractionDigits:1, maximumFractionDigits:1})+"%"; };
var dataBr = function(d){ return d ? String(d).slice(0, 10).split("-").reverse().join("/") : ""; };
var sinal = function(n){ return n>0 ? "+"+n : String(n); };
var reais = function(n){ return n===null || n===undefined ? "" : BKC(n); };
var partes = function(l, nomes){ return l ? l.map(function(x){ return x.q+" "+(nomes && nomes[x.nome] || x.nome); }).join(" + ") : ""; };
var COR = {aumentar:"text-success", reduzir:"text-destructive", suspender:"text-destructive", retestar:"text-warning", dados:"text-warning"};
var corDecisao = function(l){ return COR[l.dec] || ""; };
var longo = function(v){ return e("span",{className:"block min-w-[30rem] whitespace-normal py-0.5 leading-tight"}, v); };
var curto = function(v){ return e("span",{className:"block min-w-[16rem] whitespace-normal py-0.5 leading-tight"}, v); };
var VALORES = []; for(var v0=5000; v0<=25000; v0+=500) VALORES.push(v0);   // R$ 25.000,00 = teto absoluto (domain/teto-kit.js)
var INICIO = {cenario:"equilibrado", valor:"0", ciclos:"0", destino:"redistribuir"};

function tabelaResumo(r){
  var c = r.rec;
  return e(TabelaPlanilha,Object.assign({}, TAB, {semFiltro:true, chave:"id", linhas:[{id:1, nome:r.revendedora.nome, rep:r.revendedora.representante, atual:r.atual ? r.atual.valor : null, oficial:r.motorAtual.valor, rec:c.orcamento, pecas:c.total, saldo:c.sobra, teto:c.limite.teto, media:r.oficial.media, prev:c.venda ? c.venda.valor : null,
    tend:c.tendencia.nome+(c.tendencia.pct===null ? "" : " ("+pct(c.tendencia.pct)+")"), conf:c.confianca.nome, acertos:c.ciclos, mot:c.valorMotivo}],
    cols:[{k:"nome", t:"Revendedora"}, {k:"rep", t:"Representante"}, {k:"atual", t:"Kit atual", fmt:reais}, {k:"oficial", t:"Motor atual", fmt:reais}, {k:"rec", t:"Recomendado", fmt:reais}, {k:"pecas", t:"Valor das peças", fmt:reais}, {k:"saldo", t:"Saldo sem uso", fmt:reais}, {k:"teto", t:"Limite da faixa", fmt:reais}, {k:"mot", t:"Motivo do valor", render:curto}, {k:"media", t:"Média considerada", fmt:reais}, {k:"prev", t:"Venda prevista", fmt:reais}, {k:"tend", t:"Tendência"}, {k:"conf", t:"Confiança"}, {k:"acertos", t:"Acertos usados"}]}));
}
function tabelaTipos(r){
  var linhas = r.rec.tipos.map(function(t){ return {id:t.id, nome:t.nome, atual:t.kitAtual, tab:t.tabela, hab:t.habitual, motor:t.motorAtual, robo:t.robo, dif:t.diferenca, dec:t.decisao, classe:t.classe ? t.classe.charAt(0).toUpperCase()+t.classe.slice(1) : "", frase:t.frase, env:t.enviadas, ven:t.vendidas, dev:t.devolvidas, giro:t.giro, grupo:t.giroGrupo, sit:SITUACOES[t.situacao], metal:partes(t.metal), sub:t.id==="aneis" ? (r.tamanhos.length ? "Tamanhos "+r.tamanhos.join(", ") : "") : partes(t.sub), valor:t.valor, mot:t.motivo}; });
  var soma = function(l, k){ return l.reduce(function(s, x){ return s+(Number(x[k]) || 0); }, 0); };
  var cols = [{k:"nome", t:"Categoria"}, {k:"atual", t:"Kit atual"}, {k:"tab", t:"Peças por kit"}, {k:"hab", t:"Habitual do valor", fmt:function(v){ return v===null || v===undefined ? "" : Number(v).toLocaleString("pt-BR", {maximumFractionDigits:1}); }}, {k:"motor", t:"Motor atual"}, {k:"robo", t:"Recomendada"}, {k:"dif", t:"Diferença", fmt:sinal, cor:function(l){ return l.dif>0 ? "text-success" : l.dif<0 ? "text-destructive" : ""; }}, {k:"dec", t:"Decisão", fmt:function(v){ return DECISOES[v] || ""; }, cor:corDecisao}, {k:"classe", t:"Classe", cor:function(l){ return l.classe==="Muito" ? "text-success" : l.classe==="Pouco" ? "text-destructive" : ""; }}, {k:"frase", t:"Resumo", render:curto}, {k:"giro", t:"Giro dela", fmt:pct}, {k:"grupo", t:"Giro das semelhantes", fmt:pct}, {k:"mot", t:"Motivo", render:longo},
    {k:"sit", t:"Situação"}, {k:"env", t:"Enviadas"}, {k:"ven", t:"Vendidas"}, {k:"dev", t:"Devolvidas"}, {k:"valor", t:"Valor", fmt:reais}, {k:"metal", t:"Ouro e prata"}, {k:"sub", t:"Divisão"}];
  return e(TabelaPlanilha,Object.assign({}, TAB, {cols:cols, linhas:linhas, chave:"id", alturaMax:"calc(100vh - 16rem)", totalRodape:function(l){ return cols.map(function(c){ return c.k==="nome" ? "Total" : c.k==="dif" ? sinal(soma(l, "dif")) : ["atual", "tab", "motor", "robo", "env", "ven", "dev"].indexOf(c.k)>=0 ? soma(l, c.k) : c.k==="valor" ? BKC(soma(l, "valor")) : ""; }); }, vazio:"Nenhuma categoria."}));
}
function tabelaCenarios(r){
  var linhas = [];
  if(r.atual) linhas.push({id:"atual", nome:r.atual.aberto===false ? "Último kit" : "Kit atual", valor:r.atual.valor, pecas:r.atual.pecas, total:r.atual.valor, susp:null, obs:r.atual.origem});
  linhas.push({id:"motor", nome:"Motor atual", valor:r.motorAtual.valor, pecas:r.motorAtual.pecas, total:r.motorAtual.total, susp:null, obs:"Média oficial e tabela Peças por kit"});
  r.cenarios.forEach(function(c){ linhas.push({id:c.id, nome:c.nome, valor:c.valor, pecas:c.pecas, total:c.total, susp:c.suspensos, obs:c.id===r.rec.cenario ? "Na tela" : ""}); });
  return e(TabelaPlanilha,Object.assign({}, TAB, {chave:"id", linhas:linhas, cols:[{k:"nome", t:"Cenário"}, {k:"valor", t:"Valor do kit", fmt:reais}, {k:"pecas", t:"Peças"}, {k:"total", t:"Valor comercial das peças", fmt:reais}, {k:"susp", t:"Categorias suspensas"}, {k:"obs", t:"Origem"}]}));
}
function tabelaValores(r){
  return e(TabelaPlanilha,Object.assign({}, TAB, {chave:"id", linhas:(r.rec.opcoes || []).map(function(o){ return {id:o.valor, valor:o.valor, venda:o.venda, giro:o.giro, pede:o.pede, sit:o.venda>=o.pede ? "Atinge" : "Não atinge"}; }), vazio:"Sem acerto lido.",
    cols:[{k:"valor", t:"Valor do kit", fmt:reais}, {k:"venda", t:"Venda estimada", fmt:reais}, {k:"giro", t:"Giro estimado", fmt:pct}, {k:"pede", t:"Venda que a tabela pede", fmt:reais}, {k:"sit", t:"Situação", cor:function(l){ return l.sit==="Atinge" ? "text-success" : "text-destructive"; }}]}));
}
function tabelaHistorico(r){
  return e(TabelaPlanilha,Object.assign({}, TAB, {chave:"id", linhas:r.historico.map(function(h, i){ return Object.assign({id:i, media:h.naMedia ? "Sim" : "Não"}, h, {fech:h.fech}); }), vazio:"Nenhum acerto lido.",
    cols:[{k:"fech", t:"Acerto", fmt:dataBr, data:true}, {k:"dias", t:"Dias com as peças"}, {k:"kit", t:"Valor do kit", fmt:reais}, {k:"pecas", t:"Peças enviadas"}, {k:"vendidas", t:"Peças vendidas"}, {k:"venda", t:"Venda", fmt:reais}, {k:"giro", t:"Giro", fmt:pct}, {k:"media", t:"Entra na média"}, {k:"conds", t:"Condicionais"}]}));
}
function tabelaTrilha(r){
  return e(TabelaPlanilha,Object.assign({}, TAB, {chave:"n", linhas:r.trilha.map(function(x, i){ return {n:i, id:x.id, motivo:x.motivo}; }), vazio:"Nenhuma exclusão nem correção.", alturaMax:"calc(100vh - 16rem)", cols:[{k:"id", t:"Origem"}, {k:"motivo", t:"Motivo"}]}));
}
var VISOES = [["tipos", "Detalhe técnico", tabelaTipos], ["cenarios", "Cenários", tabelaCenarios], ["valores", "Valores do kit", tabelaValores], ["historico", "Histórico", tabelaHistorico], ["trilha", "Conta da média e exclusões", tabelaTrilha]];

// ---------- TELA PRINCIPAL (19/12/2026, Marcus): listagem, identificação e uma tabela só; o resto fica nas opções avançadas ----------
var CLASSES = {pouco:"Pouco", normal:"Normal", muito:"Muito"};
var corClasse = function(l){ return l.classe==="Muito" ? "text-success" : l.classe==="Pouco" ? "text-destructive" : l.classe==="Restrição" || l.classe==="Suspensa" ? "text-warning" : ""; };
var destaque = function(v){ return e("span",{className:"text-[13px] font-bold text-primary"}, v); };
var hora = function(h){ var m = /^(\d{1,2}):(\d{2})/.exec(String(h || "")); return m ? Number(m[1])+"h"+(m[2]==="00" ? "" : m[2]) : ""; };
var quando = function(l){ return l ? String(l.data).slice(8, 10)+"/"+String(l.data).slice(5, 7)+(l.horario ? " · "+hora(l.horario) : "") : ""; };
var rotuloLista = function(l){ return nomeProprio(l.rep)+" · "+quando(l)+" · "+l.n+(l.n===1 ? " revendedora" : " revendedoras")+(l.destino && l.destino!=="Curitiba" ? " · "+l.destino : ""); };
var mesAno = function(d){ return String(d).slice(5, 7)+"/"+String(d).slice(0, 4); };

function linhasPrincipais(r){
  // regras de 20/12/2026: brincos e BB numa linha, colar com mínimo, choker e bracelete separados (r.envio vem do servidor)
  var porId = {}; r.rec.tipos.forEach(function(t){ porId[t.id] = t; });
  return (r.envio || []).map(function(l, i){
    var t = l.id ? porId[l.id] : null, env = l.env || 0, ven = l.ven || 0, cl = !t ? "" : t.situacao==="restricao" ? "Restrição" : t.decisao==="suspender" ? "Suspensa" : (CLASSES[t.classe] || "");
    return {id:l.id || ("x"+i), nome:l.nome, vend:env ? ven+" de "+env : "—", env:env, ven:ven, giro:env ? pct(100*ven/env) : "—", classe:cl, enviar:l.mandar};
  });
}
function tabelaPrincipal(r){
  var linhas = linhasPrincipais(r), soma = function(k){ return linhas.reduce(function(s, x){ return s+(Number(x[k]) || 0); }, 0); };
  var cols = [{k:"nome", t:"Categoria"}, {k:"vend", t:"Vendeu / enviado"}, {k:"giro", t:"Giro"}, {k:"classe", t:"Classificação", cor:corClasse}, {k:"enviar", t:"Enviar", render:destaque}];
  return e(TabelaPlanilha,Object.assign({}, TAB, {cols:cols, linhas:linhas, chave:"id", semFiltro:true, alturaMax:"calc(100vh - 16rem)", vazio:"Nenhuma categoria.",
    totalRodape:function(){ return ["Total", soma("ven")+" de "+soma("env"), soma("env") ? pct(100*soma("ven")/soma("env")) : "—", "", soma("enviar")]; }}));
}
function tabelaIdentificacao(r, lista){
  var c = r.rec, h = r.historico || [], datas = h.map(function(x){ return x.fech; }).filter(Boolean).sort();
  return e(TabelaPlanilha,Object.assign({}, TAB, {semFiltro:true, chave:"id", linhas:[{id:1, nome:r.revendedora.nome, rep:nomeProprio((lista && lista.rep) || r.revendedora.representante), valor:c.orcamento, pecas:c.pecas, hist:h.length ? h.length+(h.length===1 ? " acerto" : " acertos")+" · "+mesAno(datas[0])+" a "+mesAno(datas[datas.length-1]) : "Sem acertos"}],
    cols:[{k:"nome", t:"Revendedora"}, {k:"rep", t:"Representante"}, {k:"valor", t:"Valor do kit", fmt:reais}, {k:"pecas", t:"Total de peças"}, {k:"hist", t:"Histórico lido"}]}));
}
var VISOES2 = [["principal", "Principal"], ["tipos", "Detalhe técnico"], ["cenarios", "Cenários"], ["valores", "Valores do kit"], ["historico", "Histórico"], ["trilha", "Conta da média e exclusões"]];

// ---------- GERAR PDF ----------
function pedido(rev, par, valorDe){
  var v = Number(par.valor) > 0 ? Number(par.valor) : valorDe(rev);
  return "/motor-kits?cod="+rev.cod+"&cenario="+par.cenario+"&valor="+(v || 0)+"&ciclos="+(par.ciclos==="sem" ? 0 : par.ciclos)+"&suspender="+(par.ciclos==="sem" ? 0 : 1)+"&destino="+par.destino+(rev.lista ? "&listagem=1" : "");
}
function JanelaPdf(p){
  var s1 = useState(p.lista ? "lista" : "uma"), escopo = s1[0], setEscopo = s1[1], s2 = useState("P"), formato = s2[0], setFormato = s2[1];
  var s3 = useState("config"), fase = s3[0], setFase = s3[1], s4 = useState(null), prog = s4[0], setProg = s4[1], s5 = useState({html:"", falhas:[], feitos:0, total:0}), sai = s5[0], setSai = s5[1], s6 = useState(""), msg = s6[0], setMsg = s6[1];
  var memo = useRef({}), ref = useRef(null);
  var alvo = function(){ return escopo==="lista" ? p.lista.revendedoras.map(function(r){ return Object.assign({lista:true}, r); }) : [Object.assign({lista:!!p.rev.lista}, p.rev)]; };
  var monta = function(itens, formatoDoc){
    var ok = [], falhas = [];
    itens.forEach(function(r){ var m = memo.current[r.cod]; if(m && m.modelo) ok.push(m.modelo); else falhas.push({nome:r.nome || r.cod, cod:r.cod, erro:(m && m.erro) || "não gerada"}); });
    return {html:documentoDeFichas(ok, {formato:formatoDoc, titulo:"Fichas de montagem"+(p.lista && escopo==="lista" ? " · "+nomeProprio(p.lista.listagem.rep)+" · "+quando(p.lista.listagem) : ""), falhas:falhas}), falhas:falhas, feitos:ok.length, total:itens.length};
  };
  var gerar = async function(soFalhas){
    var itens = alvo(), l = p.lista && escopo==="lista" ? p.lista.listagem : null; setFase("gerando"); setMsg("");
    if(!soFalhas) memo.current = {};
    var pend = itens.filter(function(r){ return !(memo.current[r.cod] && memo.current[r.cod].modelo); });
    for(var i = 0; i<pend.length; i++){
      var r = pend[i]; setProg({n:i+1, total:pend.length, nome:r.nome || r.cod});
      try {
        var sim = await chamar("GET", pedido(r, p.par, function(x){ return x.valor; }));
        memo.current[r.cod] = {modelo:modeloDaFicha(sim, {rep:nomeProprio(l ? l.rep : sim.revendedora.representante), atendimentos:l ? l.n+(l.n===1 ? " atendimento" : " atendimentos") : "", quando:l ? quando(l) : "", listagem:!!r.lista})};
      } catch(x){ memo.current[r.cod] = {erro:(x && x.message) || "O motor não respondeu."}; }
    }
    setSai(monta(itens, formato)); setProg(null); setFase("pronto");
  };
  var refaz = function(f){ setFormato(f); if(fase==="pronto") setSai(monta(alvo(), f)); };
  var baixar = async function(){
    setMsg("Gerando o PDF...");
    try {
      var r = await fetch(apiBase()+"/motor-kits/pdf", {method:"POST", headers:{"content-type":"application/json", authorization:"Bearer "+token()}, body:JSON.stringify({html:sai.html, formato:formato})});
      if(!r.ok){ var j = await r.json().catch(function(){ return {}; }); throw new Error(j.erro || "Erro "+r.status); }
      var b = await r.blob(), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "fichas-montagem"+(sai.falhas.length ? "-INCOMPLETO" : "")+".pdf"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000); setMsg("PDF baixado.");
    } catch(x){ setMsg((x && x.message) || "Não consegui gerar o PDF."); }
  };
  var imprimir = function(){ var w = ref.current && ref.current.contentWindow; if(w){ w.focus(); w.print(); } };
  var rot = function(t, c){ return e("div",{className:"flex flex-col gap-0.5"}, e("span",{className:"text-[10px] font-semibold"}, t), c); };
  return e(JanelaCentral,{rotulo:"Gerar PDF das fichas", titulo:"Gerar PDF das fichas", sub:p.lista && escopo==="lista" ? rotuloLista(p.lista.listagem) : p.rev ? p.rev.nome : "", larg:fase==="pronto" ? 1000 : 520, alt:fase==="pronto" ? "min(92vh, 860px)" : undefined, fechar:p.fechar},
    e("div",{className:"flex min-h-0 flex-1 flex-col gap-2 p-3"},
      fase==="config" && e("div",{className:"flex flex-wrap items-end gap-3"},
        rot("Escopo", e(CampoMini,{valor:escopo, aoMudar:setEscopo, rotulo:"Escopo", ops:[].concat(p.lista ? [["lista", "Listagem completa ("+p.lista.revendedoras.length+")"]] : [], p.rev ? [["uma", "Revendedora em consulta"]] : [])})),
        rot("Formato", e(CampoMini,{valor:formato, aoMudar:setFormato, rotulo:"Formato", ops:[["P", "A4 em pé (1 ficha por página)"], ["L", "A4 paisagem (2 fichas por página)"]]})),
        e("button",{type:"button", onClick:function(){ gerar(false); }, className:BOTAO_MINI+" !h-[24px] !border-primary !bg-primary !text-primary-foreground"}, "Gerar")),
      fase==="gerando" && prog && e("div",{role:"status", className:"flex flex-col gap-1 text-[11px]"}, e("div",{className:"font-bold"}, "Gerando "+prog.n+" de "+prog.total), e("div",null, prog.nome), e("div",{className:"h-2 w-full overflow-hidden rounded bg-white/15"}, e("div",{className:"h-full bg-primary", style:{width:Math.round(100*prog.n/prog.total)+"%"}}))),
      fase==="pronto" && e("div",{className:"flex flex-wrap items-center gap-2"},
        e("span",{className:"text-[11px] font-bold "+(sai.falhas.length ? "text-warning" : "text-success")}, sai.falhas.length ? "INCOMPLETO: "+sai.feitos+" de "+sai.total+" fichas" : sai.feitos+(sai.feitos===1 ? " ficha pronta" : " fichas prontas")),
        e(CampoMini,{valor:formato, aoMudar:refaz, rotulo:"Formato", ops:[["P", "A4 em pé"], ["L", "A4 paisagem"]]}),
        e("button",{type:"button", onClick:baixar, className:BOTAO_MINI+" !h-[24px] !border-primary !bg-primary !text-primary-foreground"}, "Baixar PDF"),
        e("button",{type:"button", onClick:imprimir, className:BOTAO_MINI+" !h-[24px]"}, "Imprimir"),
        sai.falhas.length>0 && e("button",{type:"button", onClick:function(){ gerar(true); }, className:BOTAO_MINI+" !h-[24px]"}, "Tentar de novo as que falharam"),
        e("button",{type:"button", onClick:function(){ setFase("config"); setSai({html:"", falhas:[], feitos:0, total:0}); }, className:BOTAO_MINI+" !h-[24px]"}, "Voltar"),
        msg && e("span",{role:"status", className:"text-[10px] font-semibold"}, msg)),
      fase==="pronto" && sai.falhas.length>0 && e("div",{role:"alert", className:"text-[10px] font-semibold text-warning"}, "Sem ficha: "+sai.falhas.map(function(x){ return x.nome+" ("+x.erro+")"; }).join("; ")),
      fase==="pronto" && e("iframe",{ref:ref, title:"Prévia das fichas", srcDoc:sai.html, sandbox:"allow-scripts allow-same-origin allow-modals", className:"min-h-0 w-full flex-1 rounded border border-white/25 bg-white"})));
}

function AbaSimulacaoKits(){
  var navegar = useNavigate();
  var sb = useState(""), busca = sb[0], setBusca = sb[1], sl = useState(null), achadas = sl[0], setAchadas = sl[1], sr = useState(null), rev = sr[0], setRev = sr[1];
  var sp = useState(INICIO), par = sp[0], setPar = sp[1], sd = useState(null), res = sd[0], setRes = sd[1], se = useState(""), aviso = se[0], setAviso = se[1], sv = useState("principal"), visao = sv[0], setVisao = sv[1];
  var s4 = useState(false), avancado = s4[0], setAvancado = s4[1], s5 = useState(false), pdf = s5[0], setPdf = s5[1];
  var termo = busca.trim(), cod = rev ? rev.cod : "";
  useEffect(function(){
    if(termo.length<3){ setAchadas(null); return undefined; }
    var vivo = true; setAviso("Buscando");
    chamar("GET", "/montagem/busca?q="+encodeURIComponent(termo)).then(function(j){ if(vivo){ setAchadas((j && j.itens) || []); setAviso(""); } }, function(x){ if(vivo){ setAchadas([]); setAviso((x && x.message) || "A busca não respondeu."); } });
    return function(){ vivo = false; };
  }, [termo, setAchadas, setAviso]);
  useEffect(function(){
    if(!cod) return undefined;
    var vivo = true; setAviso("Calculando");
    chamar("GET", pedido(rev, par, function(x){ return x.valor; }))
      .then(function(j){ if(vivo){ setRes(j); setAviso(""); } }, function(x){ if(vivo){ setRes(null); setAviso((x && x.message) || "O motor não respondeu."); } });
    return function(){ vivo = false; };
  }, [cod, par, rev, setRes, setAviso]);
  var muda = function(k){ return function(v){ setPar(function(o){ var n = Object.assign({}, o); n[k] = v; return n; }); }; };
  var escolhe = function(l){ setRes(null); setPar(INICIO); setVisao("principal"); setRev(l); setBusca(""); setAchadas(null); };
  var vis = VISOES.find(function(v){ return v[0]===visao; }), pronto = res && !achadas && res.revendedora.cod===cod;
  var barra = [
    e(CelulaBarra,{key:"b", rotulo:"Buscar revendedora"}, e(BuscaMini,{valor:busca, aoMudar:setBusca, adiar:350, rotulo:"Nome ou código da revendedora", ph:"Nome ou código"})),
    e(CelulaBarra,{key:"nova", rotulo:"Listagem nova"}, e("button",{type:"button", onClick:function(){ navegar("/representantes-kits/listagens"); }, className:BOTAO_MINI}, "Nova listagem")),
    rev && e(CelulaBarra,{key:"v", rotulo:"Voltar"}, e("button",{type:"button", onClick:function(){ setRev(null); setRes(null); }, className:BOTAO_MINI}, "Ver as listagens")),
    aviso && e(CelulaBarra,{key:"s", rotulo:"Situação"}, e(AvisoMini,{erro:["Buscando", "Calculando"].indexOf(aviso)<0}, aviso)),
    rev && e("div",{key:"pdf", className:"ml-auto flex items-center border-l border-white/25 px-2"}, e("button",{type:"button", disabled:!pronto, onClick:function(){ setPdf(true); }, className:BOTAO_MINI+" [&&]:!h-[22px] [&&]:!px-4 [&&]:!text-[11px] [&&]:!font-bold [&&]:!border-primary [&&]:!bg-primary [&&]:!text-primary-foreground"}, "Gerar PDF"))
  ];
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    e(BlocoPainel,{titulo:"Simulação inteligente de kits", compacto:true},
      e(BarraTabela,null, barra),
      rev && e(BarraTabela,null,
        e("div",{className:"flex items-center px-1.5 py-0.5"}, e("button",{type:"button", "aria-expanded":avancado, onClick:function(){ setAvancado(!avancado); }, className:BOTAO_MINI}, (avancado ? "▾" : "▸")+" Opções avançadas")),
        avancado && e(CelulaBarra,{rotulo:"Cenário"}, e(CampoMini,{valor:par.cenario, aoMudar:muda("cenario"), rotulo:"Cenário", ops:[["conservador", "Conservador"], ["equilibrado", "Equilibrado"], ["agressivo", "Agressivo"]]})),
        avancado && e(CelulaBarra,{rotulo:"Valor do kit"}, e(CampoMini,{valor:par.valor, aoMudar:muda("valor"), rotulo:"Valor do kit", ops:[["0", "Calculado"]].concat(VALORES.map(function(v){ return [String(v), BKC(v)]; }))})),
        avancado && e(CelulaBarra,{rotulo:"Suspender categoria"}, e(CampoMini,{valor:par.ciclos, aoMudar:muda("ciclos"), rotulo:"Suspender categoria", ops:[["0", "Regra do cenário"], ["2", "2 acertos sem venda"], ["3", "3 acertos sem venda"], ["4", "4 acertos sem venda"], ["sem", "Não suspender"]]})),
        avancado && par.ciclos!=="sem" && e(CelulaBarra,{rotulo:"Ao suspender"}, e(CampoMini,{valor:par.destino, aoMudar:muda("destino"), rotulo:"Ao suspender", ops:[["redistribuir", "Repartir entre as outras"], ["reduzir", "Diminuir o kit"]]})),
        avancado && cod && e(CelulaBarra,{rotulo:"Visão"}, e(CampoMini,{valor:visao, aoMudar:setVisao, rotulo:"Visão", ops:VISOES2}))),
      achadas && e("div",{ref:refCheia(), className:CLS_FINA_ESPACO}, e(TabelaPlanilha,Object.assign({}, TAB, {key:"busca", chave:"cod", linhas:achadas, aoClicar:escolhe, alturaMax:"calc(100vh - 6.6rem)", vazio:aviso ? "" : "Nenhuma revendedora encontrada.", cols:[{k:"cod", t:"Código"}, {k:"nome", t:"Revendedora"}, {k:"representante", t:"Representante"}, {k:"ativa", t:"Kit aberto", fmt:function(v){ return v ? "Sim" : "Não"; }}]}))),
      e("div",{className:(achadas || rev) ? "hidden" : ""}, e(PainelListagens,null)),   // fica montado (escondido) para não perder seleção e valores ao consultar uma revendedora
      pronto && e("div",{className:CLS_FINA_ESPACO+" gap-1"}, tabelaIdentificacao(res, null), visao==="principal" ? e("div",{key:"p"}, tabelaPrincipal(res)) : e("div",{key:visao}, tabelaResumo(res), vis[2](res)))),
    pdf && e(JanelaPdf,{lista:null, rev:pronto ? rev : null, par:par, fechar:function(){ setPdf(false); }}));
}
export { AbaSimulacaoKits };
