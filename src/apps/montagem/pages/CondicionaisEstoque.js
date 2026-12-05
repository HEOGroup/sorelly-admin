// Sorelly Admin · montagem — pages/CondicionaisEstoque.js
// Setor "Condicionais e estoque" (04/12/2026, Marcus): controle geral das condicionais abertas (atendimento interno e representantes) e o estoque
// de todos os almoxarifados, lidos da BASE PRÓPRIA (sincronizada com a DevMaster a cada 2 minutos em horário comercial; servidor: src/server/condicionais-estoque.js).
// Nenhuma chamada à DevMaster nas telas: consulta e cobrança param de depender da velocidade dela.
//   Condicionais: lista de todas as abertas; clicar na linha abre as peças da condicional.
//   Estoque: um produto por linha, uma coluna por almoxarifado, e o que está fora em condicional (interno e representantes).
// Padrão visual: receita da seção 7 de docs/design/PADRAO-VISUAL.md (Pagina cheia, BlocoPainel compacto, barra em tabela, TabelaPlanilha fina).
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { Pagina } from "@/apps/montagem/components/padrao";
import { inteiro } from "@/apps/montagem/components/padrao-fin";
import { AvisoMini, BarraTabela, BuscaMini, CampoMini, CelulaBarra, CLS_FINA_ESPACO, PAGINA_CHEIA, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { BKC } from "@/apps/montagem/lib/format";
import { e, useEffect, useMemo, useState } from "@/shared/react";

var norm = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
var dia = function(s){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s||""); return m ? m[3]+"/"+m[2]+"/"+m[1] : ""; };
var quando = function(iso){ if(!iso) return "ainda não sincronizado"; var d = new Date(iso); return "atualizado "+d.toLocaleDateString("pt-BR", {day:"2-digit", month:"2-digit"})+" às "+d.toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"}); };
var isoDe = function(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0"); };
var hojeIso = function(){ return isoDe(new Date()); };
var maisDias = function(n){ var d = new Date(); d.setDate(d.getDate()+n); return isoDe(d); };
var fone = function(v){ var d = String(v||"").replace(/\D/g, ""); if(d.length>11 && d.slice(0, 2)==="55") d = d.slice(2); return d.length===11 ? "("+d.slice(0, 2)+") "+d.slice(2, 7)+"-"+d.slice(7) : d.length===10 ? "("+d.slice(0, 2)+") "+d.slice(2, 6)+"-"+d.slice(6) : String(v||""); };
var soma = function(l, k){ return l.reduce(function(t, x){ return t+(x[k]||0); }, 0); };
var qtd = function(v){ return (Math.round((v||0)*100)/100).toLocaleString("pt-BR"); };
var vermelhoSeNeg = function(k){ return function(l){ return l[k]<0 ? "text-destructive" : ""; }; };
var unicos = function(l, k){ var o = []; l.forEach(function(x){ if(x[k] && o.indexOf(x[k])<0) o.push(x[k]); }); return o.sort(function(a, b){ return a.localeCompare(b, "pt-BR"); }); };
var CLS_TABELA = CLS_FINA_ESPACO;
var NADA = [];   // lista vazia fixa (uma nova a cada desenho refaria os useMemo)
// linha de total do rodapé: UMA célula por coluna (o totalRodape da TabelaPlanilha não junta colunas); primeira = texto, as somadas = valor, o resto vazio
var rodapeCols = function(cols, rotulo, somas){ return cols.map(function(c, i){ return i===0 ? rotulo : somas[c.k]!==undefined ? somas[c.k] : ""; }); };
var semServidor = function(titulo){ return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"}, e(BlocoPainel,{titulo:titulo, compacto:true}, e(BarraTabela,null, e(CelulaBarra,{rotulo:"Aviso"}, e(AvisoMini,{erro:true}, "Esta tela lê o servidor. Entre no sistema com o servidor ligado."))))); };

// ── CONDICIONAIS ──
var COLS_COND = [{k:"id", t:"Condicional"}, {k:"emissao", t:"Emissão", fmt:dia}, {k:"previsao", t:"Previsão de devolução", fmt:function(v){ return v ? dia(v) : "Sem previsão"; },
    cor:function(l){ return !l.previsao ? "" : l.previsao<hojeIso() ? "text-destructive font-semibold" : l.previsao<=maisDias(7) ? "text-warning font-semibold" : ""; }},
  {k:"cliente", t:"Código"}, {k:"nome", t:"Revendedora"}, {k:"situacao", t:"Cadastro"}, {k:"cidade", t:"Cidade"}, {k:"celular", t:"Celular", fmt:fone},
  {k:"origem", t:"Origem"}, {k:"tipo", t:"Tipo"}, {k:"vendedor", t:"Vendedor"}, {k:"representante", t:"Representante da revendedora"},
  {k:"pecas", t:"Peças", fmt:inteiro}, {k:"valor", t:"Valor", fmt:BKC}, {k:"saldo", t:"Saldo", fmt:BKC}, {k:"obs", t:"Observação"}];
var COLS_PECAS = [{k:"codigo", t:"Código"}, {k:"barras", t:"Código de barras"}, {k:"descricao", t:"Peça"}, {k:"grupo", t:"Grupo"}, {k:"qtd", t:"Quantidade", fmt:qtd},
  {k:"valor", t:"Valor unitário", fmt:BKC}, {k:"total", t:"Total", fmt:BKC}, {k:"voltou", t:"Voltou", fmt:qtd}, {k:"vendido", t:"Vendido", fmt:qtd}];
var DEVOL = [["", "Todas"], ["vencida", "Vencidas"], ["7", "Vencem em até 7 dias"], ["30", "Vencem em até 30 dias"], ["sem", "Sem previsão"]];

function PecasDaCondicional(p){
  var st = useState(null), dados = st[0], setDados = st[1];
  useEffect(function(){
    var vivo = true;
    chamar("GET", "/condicionais-estoque?v=pecas&cond="+encodeURIComponent(p.cond)).then(function(r){ if(vivo) setDados(r); }).catch(function(x){ if(vivo) setDados({erro:x.message}); });
    return function(){ vivo = false; };
  }, [p.cond, setDados]);
  var rodape = useMemo(function(){ return function(ls){ return rodapeCols(COLS_PECAS, "total · "+inteiro(ls.length)+(ls.length===1 ? " linha" : " linhas"), {qtd:qtd(soma(ls, "qtd")), total:BKC(soma(ls, "total")), voltou:qtd(soma(ls, "voltou")), vendido:qtd(soma(ls, "vendido"))}); }; }, []);
  if(!dados) return e(AvisoMini,null, "Lendo as peças…");
  if(dados.erro) return e(AvisoMini,{erro:true}, dados.erro);
  return e("div",{className:CLS_TABELA}, e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, compacta:true, cols:COLS_PECAS, linhas:dados.itens, chave:"id", totalRodape:rodape, vazio:"Nenhuma peça nesta condicional."}));
}

function AbaCondicionaisCentral(){
  var sd = useState(null), dados = sd[0], setDados = sd[1];
  var se = useState(""), erro = se[0], setErro = se[1];
  var sb = useState(""), busca = sb[0], setBusca = sb[1];
  var so = useState(""), origem = so[0], setOrigem = so[1];
  var stp = useState(""), tipo = stp[0], setTipo = stp[1];
  var sv = useState(""), devol = sv[0], setDevol = sv[1];
  useAoAbrirEVoltar(function(){ if(!apiAtiva()) return; chamar("GET", "/condicionais-estoque?v=condicionais").then(function(r){ setDados(r); setErro(""); }).catch(function(x){ setErro(x.message); }); }, [], 60000);
  var todas = dados ? dados.itens : NADA;
  var origens = useMemo(function(){ return unicos(todas, "origem"); }, [todas]);
  var tipos = useMemo(function(){ return unicos(todas, "tipo"); }, [todas]);
  var linhas = useMemo(function(){
    var q = norm(busca).trim(), h = hojeIso(), d7 = maisDias(7), d30 = maisDias(30);
    return todas.filter(function(l){
      if(origem && l.origem!==origem) return false;
      if(tipo && l.tipo!==tipo) return false;
      if(devol==="sem" && l.previsao) return false;
      if(devol==="vencida" && !(l.previsao && l.previsao<h)) return false;
      if(devol==="7" && !(l.previsao && l.previsao>=h && l.previsao<=d7)) return false;
      if(devol==="30" && !(l.previsao && l.previsao>=h && l.previsao<=d30)) return false;
      return !q || norm(l.id+" "+l.cliente+" "+l.nome+" "+l.vendedor+" "+l.representante+" "+l.cidade+" "+l.celular).indexOf(q)>=0;
    });
  }, [todas, busca, origem, tipo, devol]);
  var rodape = useMemo(function(){ return function(ls){ return rodapeCols(COLS_COND, "total · "+inteiro(ls.length)+(ls.length===1 ? " condicional" : " condicionais"), {nome:inteiro(unicos(ls, "cliente").length)+" revendedoras", pecas:inteiro(soma(ls, "pecas")), valor:BKC(soma(ls, "valor")), saldo:BKC(soma(ls, "saldo"))}); }; }, []);
  var detalhe = useMemo(function(){ return function(l){ return e(PecasDaCondicional,{cond:l.id}); }; }, []);
  if(!apiAtiva()) return semServidor("Condicionais abertas");
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    e(BlocoPainel,{titulo:"Condicionais abertas", compacto:true},
      e(BarraTabela,null,
        e(CelulaBarra,{rotulo:"Buscar"}, e(BuscaMini,{valor:busca, aoMudar:setBusca, adiar:300, ph:"Revendedora, código, condicional...", rotulo:"Buscar nas condicionais"})),
        e(CelulaBarra,{rotulo:"Origem"}, e(CampoMini,{valor:origem, aoMudar:setOrigem, rotulo:"Origem", ops:[["", "Todas"]].concat(origens.map(function(o){ return [o, o]; }))})),
        e(CelulaBarra,{rotulo:"Tipo"}, e(CampoMini,{valor:tipo, aoMudar:setTipo, rotulo:"Tipo", ops:[["", "Todos"]].concat(tipos.map(function(o){ return [o, o]; }))})),
        e(CelulaBarra,{rotulo:"Devolução"}, e(CampoMini,{valor:devol, aoMudar:setDevol, rotulo:"Devolução", ops:DEVOL})),
        e(CelulaBarra,{rotulo:"Cópia da DevMaster"}, erro ? e(AvisoMini,{erro:true}, erro) : e(AvisoMini,null, dados ? quando(dados.em) : "Lendo…"))),
      e("div",{ref:refCheia(), className:CLS_TABELA},
        e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, detUnico:true, cols:COLS_COND, linhas:linhas, chave:"id", detalhe:detalhe,
          alturaMax:"calc(100vh - 6.6rem)", limite:500, totalRodape:rodape, vazio:dados ? "Nenhuma condicional neste filtro." : "Lendo as condicionais…"}))));
}

// ── ESTOQUE ──
var MOSTRAR = [["", "Todos os produtos"], ["estoque", "Com estoque"], ["negativo", "Estoque negativo"], ["condicional", "Em condicional"], ["semestoque", "Em condicional sem estoque"]];
var SPED = "99";   // almoxarifado Sped: coluna própria, fora do "total em estoque" até o Marcus confirmar se soma (04/12/2026: ele disse que não é só fiscal)
// O que está em condicional JÁ SAIU do estoque da empresa (Marcus, 04/12/2026: "o que tá com a revendedora tá no estoque dela; quando ela devolve, devolve as peças").
// Por isso "Total geral" = total em estoque + em condicional (interno e representantes).

function AbaEstoqueCentral(){
  var sd = useState(null), dados = sd[0], setDados = sd[1];
  var se = useState(""), erro = se[0], setErro = se[1];
  var sb = useState(""), busca = sb[0], setBusca = sb[1];
  var sg = useState(""), grupo = sg[0], setGrupo = sg[1];
  var sm = useState("estoque"), mostrar = sm[0], setMostrar = sm[1];
  useAoAbrirEVoltar(function(){ if(!apiAtiva()) return; chamar("GET", "/condicionais-estoque?v=estoque").then(function(r){ setDados(r); setErro(""); }).catch(function(x){ setErro(x.message); }); }, [], 60000);
  var almox = dados ? dados.almox : NADA;
  // linha compacta do servidor → objeto da tabela: [código, descrição, grupo, preço, custo, referência, saldos..., interno, representantes]
  var todas = useMemo(function(){
    if(!dados) return [];
    var na = dados.almox.length;
    return dados.linhas.map(function(r){
      var o = {id:r[0], descricao:r[1], grupo:r[2], preco:r[3], custo:r[4], ref:r[5], interno:r[6+na], rep:r[7+na], estoque:0};
      dados.almox.forEach(function(a, i){ o["a"+a.cod] = r[6+i]; if(a.cod!==SPED) o.estoque += r[6+i]; });
      o.cond = o.interno+o.rep; o.geral = o.estoque+o.cond; o.vEstoque = o.estoque*o.preco; o.cEstoque = o.estoque*o.custo; o.vCond = o.cond*o.preco; o.vGeral = o.geral*o.preco; o.cGeral = o.geral*o.custo;
      return o;
    });
  }, [dados]);
  var grupos = useMemo(function(){ return unicos(todas, "grupo"); }, [todas]);
  var cols = useMemo(function(){
    return [{k:"id", t:"Código"}, {k:"descricao", t:"Produto"}, {k:"grupo", t:"Grupo"}, {k:"ref", t:"Referência do fornecedor"}, {k:"preco", t:"Preço", fmt:BKC}, {k:"custo", t:"Custo", fmt:BKC}]
      .concat(almox.map(function(a){ return {k:"a"+a.cod, t:a.nome, fmt:qtd, cor:vermelhoSeNeg("a"+a.cod)}; }),
        [{k:"estoque", t:"Total em estoque (sem Sped)", fmt:qtd, cor:vermelhoSeNeg("estoque")}, {k:"interno", t:"Em condicional (interno)", fmt:qtd}, {k:"rep", t:"Em condicional (representantes)", fmt:qtd},
          {k:"geral", t:"Total geral (estoque + condicional)", fmt:qtd, cor:vermelhoSeNeg("geral")},
          {k:"vEstoque", t:"Estoque a preço de venda", fmt:BKC}, {k:"cEstoque", t:"Estoque a custo", fmt:BKC}, {k:"vCond", t:"Condicional a preço de venda", fmt:BKC},
          {k:"vGeral", t:"Total geral a preço de venda", fmt:BKC}, {k:"cGeral", t:"Total geral a custo", fmt:BKC}]);
  }, [almox]);
  var linhas = useMemo(function(){
    var q = norm(busca).trim();
    return todas.filter(function(l){
      if(grupo && l.grupo!==grupo) return false;
      if(mostrar==="estoque" && !(l.estoque>0)) return false;
      if(mostrar==="negativo" && !almox.some(function(a){ return l["a"+a.cod]<0; })) return false;
      if(mostrar==="condicional" && !(l.cond>0)) return false;
      if(mostrar==="semestoque" && !(l.cond>0 && l.estoque<=0)) return false;
      return !q || norm(l.id+" "+l.descricao+" "+l.ref).indexOf(q)>=0;
    });
  }, [todas, busca, grupo, mostrar, almox]);
  var rodape = useMemo(function(){ return function(ls){
    var somas = {estoque:qtd(soma(ls, "estoque")), interno:qtd(soma(ls, "interno")), rep:qtd(soma(ls, "rep")), vEstoque:BKC(soma(ls, "vEstoque")), cEstoque:BKC(soma(ls, "cEstoque")), vCond:BKC(soma(ls, "vCond")), geral:qtd(soma(ls, "geral")), vGeral:BKC(soma(ls, "vGeral")), cGeral:BKC(soma(ls, "cGeral"))};
    almox.forEach(function(a){ somas["a"+a.cod] = qtd(soma(ls, "a"+a.cod)); });
    return rodapeCols(cols, "total · "+inteiro(ls.length)+(ls.length===1 ? " produto" : " produtos"), somas); }; }, [almox, cols]);
  if(!apiAtiva()) return semServidor("Estoque da DevMaster");
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    e(BlocoPainel,{titulo:"Estoque da DevMaster", compacto:true},
      e(BarraTabela,null,
        e(CelulaBarra,{rotulo:"Buscar"}, e(BuscaMini,{valor:busca, aoMudar:setBusca, adiar:300, ph:"Código, produto, referência...", rotulo:"Buscar no estoque"})),
        e(CelulaBarra,{rotulo:"Grupo"}, e(CampoMini,{valor:grupo, aoMudar:setGrupo, rotulo:"Grupo", ops:[["", "Todos"]].concat(grupos.map(function(o){ return [o, o]; }))})),
        e(CelulaBarra,{rotulo:"Mostrar"}, e(CampoMini,{valor:mostrar, aoMudar:setMostrar, rotulo:"Mostrar", ops:MOSTRAR})),
        e(CelulaBarra,{rotulo:"Cópia da DevMaster"}, erro ? e(AvisoMini,{erro:true}, erro) : e(AvisoMini,null, dados ? quando(dados.em) : "Lendo…"))),
      e("div",{ref:refCheia(), className:CLS_TABELA},
        e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, cols:cols, linhas:linhas, chave:"id",
          alturaMax:"calc(100vh - 6.6rem)", limite:500, totalRodape:rodape, vazio:dados ? "Nenhum produto neste filtro." : "Lendo o estoque…"}))));
}

export { AbaCondicionaisCentral, AbaEstoqueCentral };
