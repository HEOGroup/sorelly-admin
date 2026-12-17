// Sorelly Admin · montagem — pages/SimulacaoKits.js
// SIMULAÇÃO INTELIGENTE DE KITS (15/12/2026, pedido do Marcus). Só consulta e só Diretoria: busca a revendedora, roda o motor no servidor (/api/motor-kits) e compara.
// Nenhuma conta aqui: todo número vem pronto do servidor (domain/motor-kits.js). Nada é gravado: não muda kit, montagem, estoque, tabela de peças nem DevMaster.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { Pagina } from "@/apps/montagem/components/padrao";
import { AvisoMini, BarraTabela, BuscaMini, CampoMini, CelulaBarra, CLS_FINA_ESPACO, PAGINA_CHEIA, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { DECISOES, SITUACOES } from "@/apps/montagem/domain/motor-kits";
import { chamar } from "@/apps/montagem/lib/api";
import { BKC } from "@/apps/montagem/lib/format";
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
  var linhas = r.rec.tipos.map(function(t){ return {id:t.id, nome:t.nome, atual:t.kitAtual, tab:t.tabela, hab:t.habitual, motor:t.motorAtual, robo:t.robo, dif:t.diferenca, dec:t.decisao, env:t.enviadas, ven:t.vendidas, dev:t.devolvidas, giro:t.giro, grupo:t.giroGrupo, sit:SITUACOES[t.situacao], metal:partes(t.metal), sub:t.id==="aneis" ? (r.tamanhos.length ? "Tamanhos "+r.tamanhos.join(", ") : "") : partes(t.sub), valor:t.valor, mot:t.motivo}; });
  var soma = function(l, k){ return l.reduce(function(s, x){ return s+(Number(x[k]) || 0); }, 0); };
  var cols = [{k:"nome", t:"Categoria"}, {k:"atual", t:"Kit atual"}, {k:"tab", t:"Peças por kit"}, {k:"hab", t:"Habitual do valor", fmt:function(v){ return v===null || v===undefined ? "" : Number(v).toLocaleString("pt-BR", {maximumFractionDigits:1}); }}, {k:"motor", t:"Motor atual"}, {k:"robo", t:"Recomendada"}, {k:"dif", t:"Diferença", fmt:sinal, cor:function(l){ return l.dif>0 ? "text-success" : l.dif<0 ? "text-destructive" : ""; }}, {k:"dec", t:"Decisão", fmt:function(v){ return DECISOES[v] || ""; }, cor:corDecisao}, {k:"giro", t:"Giro dela", fmt:pct}, {k:"grupo", t:"Giro das semelhantes", fmt:pct}, {k:"mot", t:"Motivo", render:longo},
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
var VISOES = [["tipos", "Categorias", tabelaTipos], ["cenarios", "Cenários", tabelaCenarios], ["valores", "Valores do kit", tabelaValores], ["historico", "Histórico", tabelaHistorico], ["trilha", "Conta da média e exclusões", tabelaTrilha]];

function AbaSimulacaoKits(){
  var sb = useState(""), busca = sb[0], setBusca = sb[1], sl = useState(null), achadas = sl[0], setAchadas = sl[1], sr = useState(null), rev = sr[0], setRev = sr[1];
  var sp = useState(INICIO), par = sp[0], setPar = sp[1], sd = useState(null), res = sd[0], setRes = sd[1], se = useState(""), aviso = se[0], setAviso = se[1], sv = useState("tipos"), visao = sv[0], setVisao = sv[1];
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
    chamar("GET", "/motor-kits?cod="+cod+"&cenario="+par.cenario+"&valor="+par.valor+"&ciclos="+(par.ciclos==="sem" ? 0 : par.ciclos)+"&suspender="+(par.ciclos==="sem" ? 0 : 1)+"&destino="+par.destino)
      .then(function(j){ if(vivo){ setRes(j); setAviso(""); } }, function(x){ if(vivo){ setRes(null); setAviso((x && x.message) || "O motor não respondeu."); } });
    return function(){ vivo = false; };
  }, [cod, par, setRes, setAviso]);
  var muda = function(k){ return function(v){ setPar(function(o){ var n = Object.assign({}, o); n[k] = v; return n; }); }; };
  var escolhe = function(l){ setRes(null); setPar(INICIO); setVisao("tipos"); setRev(l); setBusca(""); setAchadas(null); };
  var vis = VISOES.find(function(v){ return v[0]===visao; }), pronto = res && !achadas && res.revendedora.cod===cod;
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    e(BlocoPainel,{titulo:"Simulação inteligente de kits", compacto:true},
      e(BarraTabela,null,
        e(CelulaBarra,{rotulo:"Buscar revendedora"}, e(BuscaMini,{valor:busca, aoMudar:setBusca, adiar:350, rotulo:"Nome ou código da revendedora", ph:"Nome ou código"})),
        cod && e(CelulaBarra,{rotulo:"Cenário"}, e(CampoMini,{valor:par.cenario, aoMudar:muda("cenario"), rotulo:"Cenário", ops:[["conservador", "Conservador"], ["equilibrado", "Equilibrado"], ["agressivo", "Agressivo"]]})),
        cod && e(CelulaBarra,{rotulo:"Valor do kit"}, e(CampoMini,{valor:par.valor, aoMudar:muda("valor"), rotulo:"Valor do kit", ops:[["0", "Calculado"]].concat(VALORES.map(function(v){ return [String(v), BKC(v)]; }))})),
        cod && e(CelulaBarra,{rotulo:"Suspender categoria"}, e(CampoMini,{valor:par.ciclos, aoMudar:muda("ciclos"), rotulo:"Suspender categoria", ops:[["0", "Regra do cenário"], ["2", "2 acertos sem venda"], ["3", "3 acertos sem venda"], ["4", "4 acertos sem venda"], ["sem", "Não suspender"]]})),
        cod && par.ciclos!=="sem" && e(CelulaBarra,{rotulo:"Ao suspender"}, e(CampoMini,{valor:par.destino, aoMudar:muda("destino"), rotulo:"Ao suspender", ops:[["redistribuir", "Repartir entre as outras"], ["reduzir", "Diminuir o kit"]]})),
        cod && e(CelulaBarra,{rotulo:"Visão"}, e(CampoMini,{valor:visao, aoMudar:setVisao, rotulo:"Visão", ops:VISOES.map(function(v){ return [v[0], v[1]]; })})),
        aviso && e(CelulaBarra,{rotulo:"Situação"}, e(AvisoMini,{erro:aviso!=="Buscando" && aviso!=="Calculando"}, aviso))),
      achadas && e("div",{ref:refCheia(), className:CLS_FINA_ESPACO}, e(TabelaPlanilha,Object.assign({}, TAB, {key:"busca", chave:"cod", linhas:achadas, aoClicar:escolhe, alturaMax:"calc(100vh - 6.6rem)", vazio:aviso ? "" : "Nenhuma revendedora encontrada.", cols:[{k:"cod", t:"Código"}, {k:"nome", t:"Revendedora"}, {k:"representante", t:"Representante"}, {k:"ativa", t:"Kit aberto", fmt:function(v){ return v ? "Sim" : "Não"; }}]}))),
      pronto && e("div",{className:CLS_FINA_ESPACO+" gap-1"}, tabelaResumo(res), e("div",{key:visao}, vis[2](res)))));
}
export { AbaSimulacaoKits };
