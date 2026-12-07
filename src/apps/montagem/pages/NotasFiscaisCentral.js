"use client";
// Faturamento e Estoque › Notas fiscais (05/12/2026, Marcus): controle documental das operações. Duas visões (Por operação | Por documento) sobre os MESMOS documentos e filtros.
// Fonte: DevMaster, só leitura (dmabl = documento, dmabm = itens, dmzzz = filiais/CNPJs) por /api/vendas-faturamento (src/server/vendas-faturamento.js). Cada CNPJ do grupo é uma FILIAL; o documento é identificado por filial + série + número.
// Resumo no topo (3 tabelas) segue os filtros; o detalhe de uma operação mostra TODOS os documentos dela, mesmo de outro mês ou empresa (os que estão fora do filtro vêm marcados e não entram nos totais).
import { useNavigate } from "react-router-dom";
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { COMPACTA } from "@/apps/montagem/pages/pf/Lancamentos"; // performance-ok: constante de tela vizinha do mesmo setor
import { Pagina } from "@/apps/montagem/components/padrao";
import { inteiro } from "@/apps/montagem/components/padrao-fin";
import { AvisoMini, BarraTabela, BuscaMini, CampoMini, CelulaBarra, PAGINA_CHEIA, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { BKC } from "@/apps/montagem/lib/format";
import { caminhoDaAba } from "@/apps/montagem/router/slugs";
import { e, useEffect, useMemo, useState } from "@/shared/react";
import { DetalheOperacao, ehNF, rotDoc } from "@/apps/montagem/pages/DetalheOperacao"; // performance-ok: detalhe da operação do mesmo setor
import { CLS_QUADRO, CLS_TABELA, MEMORIA, guardarLista, listaEmCache, MESES, MES_ATUAL, NADA, bloco, cabecalhoCheio, dia, fonteDados, norm, qtd, rodapeCols, semServidor, soma, tabelaQuadro, useDetalheCheio } from "@/apps/montagem/pages/CondicionaisEstoque"; // performance-ok: peças da lista do mesmo setor; extrair é refatoração fora desta entrega

var TR = "—";
var valTr = function(v){ return v ? BKC(v) : TR; };
var numTr = function(v){ return v ? inteiro(v) : TR; };
var SIT_DOC = [["", "Todas"], ["S", "Autorizada"], ["C", "Cancelada"], ["P", "Pendente"], ["D", "Uso denegado"], ["ORC", "Registrado (ORC)"]];
var VINCULOS = [["", "Todos"], ["Identificado", "Identificado"], ["Não identificado", "Não identificado"], ["Ambíguo", "Ambíguo"]];
var TIPOS = [["", "Todos"], ["Nota fiscal", "NF"], ["ORC", "ORC"]];
var MODOS = [["operacao", "Por operação"], ["documento", "Por documento"]];
var corVinculo = function(l){ return l.vinculo==="Identificado" ? "" : "text-warning font-semibold"; };
var corSit = function(l){ var s = l.situacao || ""; return /cancelad|denegad|não autorizada/i.test(s) ? "text-destructive font-semibold" : /conting/i.test(s) ? "text-warning font-semibold" : ""; };
var casaSit = function(d, f){ return !f || (f==="P" ? (d.situacaoCod==="N" || d.situacaoCod==="O") : d.situacaoCod===f); };

// ── RESUMO (3 tabelas, 40/30/30), sobre os documentos filtrados ──
// Compacto (05/12/2026): linha de dados 19 px, cabeçalho 23, barra de título 25, total 20, fonte 11 px; linha interna de 1 px e divisão principal branca de 3,5 px; sobra do bloco = linhas vazias, nunca célula esticada.
var CLS_TOPO = "flex w-full flex-col gap-0 [&_table]:!border-collapse [&_td]:!border [&_th]:!border [&_td]:!border-white/30 [&_th]:!border-white/30 [&_tbody_td]:!h-[19px] [&_tfoot_td]:!h-[20px] [&_thead_th]:!h-[22px] [&_thead_th_button]:!h-[21px] [&_thead_th_div]:!h-[21px] [&_td]:!py-0 [&_th]:!py-0 [&_td]:!px-1 [&_th]:!px-1 [&_tbody_td]:!text-[11px] [&_tfoot_td]:!text-[11px] [&_thead_th]:!text-[11px] [&_td]:!leading-none [&_th]:!leading-none [&_td]:!whitespace-nowrap [&_th]:!whitespace-nowrap";   
var blocoFino = function(t, filho){ return e(BlocoPainel,{titulo:t, compacto:true, cls:COMPACTA+" !rounded-none !border-0 [&>div:first-child]:!py-0 [&>div:first-child]:!min-h-[25px] [&>div:first-child>h2]:!py-0"}, filho); };
function Resumo(p){
  var docs = p.docs, fils = p.filiais || [];
  var ok = docs.filter(function(d){ return ehNF(d) && d.situacaoCod==="S"; }), can = docs.filter(function(d){ return ehNF(d) && d.situacaoCod==="C"; }), pen = docs.filter(function(d){ return ehNF(d) && (d.situacaoCod==="N" || d.situacaoCod==="O"); }), den = docs.filter(function(d){ return ehNF(d) && d.situacaoCod==="D"; }), orc = docs.filter(function(d){ return !ehNF(d); });
  var nomes = fils.map(function(f){ return f.nome; });
  var empresas = fils.map(function(f){ var l = ok.filter(function(d){ return d.empresa===f.nome; }); return {id:"e"+f.filial, empresa:f.nome, qtd:l.length, valor:soma(l, "valor")}; });
  var outras = ok.filter(function(d){ return nomes.indexOf(d.empresa)<0; });
  if(outras.length) empresas.push({id:"eo", empresa:"Outras", qtd:outras.length, valor:soma(outras, "valor")});
  var tipos = [{id:"a", tipo:"NF autorizadas", qtd:ok.length, valor:soma(ok, "valor")}, {id:"c", tipo:"NF canceladas", qtd:can.length, valor:soma(can, "valor")}, {id:"p", tipo:"NF pendentes", qtd:pen.length, valor:soma(pen, "valor")}];
  if(den.length) tipos.push({id:"d", tipo:"NF com uso denegado", qtd:den.length, valor:soma(den, "valor")});
  tipos.push({id:"o", tipo:"ORC (não fiscal)", qtd:orc.length, valor:soma(orc, "valor")});
  var vin = ["Identificado", "Não identificado", "Ambíguo"].map(function(k, i){ var l = docs.filter(function(d){ return d.vinculo===k; }), nf = l.filter(function(d){ return ehNF(d) && d.situacaoCod==="S"; }), oc = l.filter(function(d){ return !ehNF(d); });   // NF e ORC nunca se somam: a NF e o ORC espelho da mesma venda contariam o valor duas vezes
    return {id:"v"+i, situacao:k==="Identificado" ? "Vinculados" : k==="Não identificado" ? "Sem vínculo" : "Ambíguo", qNF:nf.length, qORC:oc.length, vNF:soma(nf, "valor"), vORC:soma(oc, "valor")}; });
  var NLr = Math.max(5, empresas.length, tipos.length, vin.length);
  var c1 = [{k:"empresa", t:"Empresa"}, {k:"qtd", t:"Qtd. NF autorizadas", fmt:inteiro}, {k:"valor", t:"Valor NF", fmt:BKC}];
  var c2 = [{k:"tipo", t:"Tipo / Situação"}, {k:"qtd", t:"Quantidade", fmt:inteiro}, {k:"valor", t:"Valor", fmt:BKC}];
  var c3 = [{k:"situacao", t:"Situação"}, {k:"qNF", t:"NF", fmt:inteiro}, {k:"qORC", t:"ORC", fmt:inteiro}, {k:"vNF", t:"Valor NF", fmt:BKC}, {k:"vORC", t:"Valor ORC", fmt:BKC}];
  var MEIO = "flex min-w-0 flex-col [&>section]:flex-1", SEP = " border-r-[3.5px] border-white";
  var r1 = function(){ return ["Total", inteiro(ok.length), BKC(soma(ok, "valor"))]; };
  var r2 = function(){ return ["Documentos", inteiro(docs.length), ""]; };   // NF e ORC não se somam em valor
  var r3 = function(){ return ["Total", inteiro(ok.length), inteiro(orc.length), BKC(soma(ok, "valor")), BKC(soma(orc, "valor"))]; };   // sem coluna que some NF e ORC
  return e("div",{className:CLS_TOPO},
    e("div",{className:"grid grid-cols-1 items-stretch gap-0 border-y-[3.5px] border-white lg:grid-cols-[40fr_30fr_30fr]"},
      e("div",{className:MEIO+SEP}, blocoFino("Faturamento por empresa", tabelaQuadro(c1, empresas, r1, "", NLr))),
      e("div",{className:MEIO+SEP}, blocoFino("Documentos", tabelaQuadro(c2, tipos, r2, "", NLr))),
      e("div",{className:MEIO+" min-w-0 overflow-x-auto"}, blocoFino("Vínculos documentais", tabelaQuadro(c3, vin, r3, "", NLr)))));
}

// ── TELA ──
var COLS_OP = [{k:"emissao", t:"Emissão", fmt:dia}, {k:"venda", t:"Venda", fmt:function(v){ return v || "Sem venda"; }}, {k:"cliente", t:"Código"}, {k:"nome", t:"Cliente"}, {k:"nEmpresas", t:"Empresas", fmt:numTr}, {k:"nNF", t:"NF", fmt:numTr}, {k:"nORC", t:"ORC", fmt:numTr},
  {k:"vNF", t:"Valor NF", fmt:valTr}, {k:"vORC", t:"Valor ORC", fmt:valTr}, {k:"situacao", t:"Situação", cor:corSit}, {k:"vinculo", t:"Vínculo", cor:corVinculo}];
var COLS_DOC = [{k:"documento", t:"Documento", fmt:function(v, l){ return rotDoc(l); }}, {k:"tipo", t:"Tipo", fmt:function(v){ return v==="ORC" ? "ORC" : "NF"; }}, {k:"emissao", t:"Emissão", fmt:dia}, {k:"empresa", t:"Empresa"}, {k:"venda", t:"Venda", fmt:function(v){ return v || "Sem venda"; }}, {k:"nome", t:"Cliente"},
  {k:"pecas", t:"Peças", fmt:inteiro}, {k:"valor", t:"Valor", fmt:BKC}, {k:"situacao", t:"Situação", cor:corSit}, {k:"vinculo", t:"Vínculo", cor:corVinculo}];

// uma linha por operação (venda identificada) ou por documento sem venda: junta os documentos, as situações e os valores de NF e ORC (separados)
function agruparOps(docs, vendas){
  var m = {}, lista = [];
  docs.forEach(function(d){
    var o = m[d.operacao];
    if(!o){ var v = d.venda ? vendas[d.venda] : null; o = m[d.operacao] = {id:d.operacao, venda:d.vinculo==="Identificado" ? d.venda : "", cliente:v ? v.cliente : d.cliente, nome:(v && v.revendedora) || d.nome, emissao:"", docs:[], vinculo:d.vinculo, sits:[], emps:[], nNF:0, nORC:0, vNF:0, vORC:0}; lista.push(o); }
    o.docs.push(d); if(d.emissao>o.emissao) o.emissao = d.emissao;
    if(o.sits.indexOf(d.situacao)<0) o.sits.push(d.situacao);
    if(ehNF(d) && d.empresa && o.emps.indexOf(d.empresa)<0) o.emps.push(d.empresa);
    if(!ehNF(d)){ o.nORC++; o.vORC += d.valor; } else if(d.situacaoCod==="S"){ o.nNF++; o.vNF += d.valor; }
  });
  lista.forEach(function(o){ o.nEmpresas = o.emps.length; o.situacao = o.sits.join(" · "); o.vNF = Math.round(o.vNF*100)/100; o.vORC = Math.round(o.vORC*100)/100; });
  lista.sort(function(a, b){ return b.emissao.localeCompare(a.emissao) || String(b.venda).localeCompare(String(a.venda)); });
  return lista;
}

function AbaNotasCentral(){
  var cheio = useDetalheCheio("notas"), sd = cheio.sd, M = cheio.memoria, ir = useNavigate();   // sd: operação aberta em tela cheia (vem do histórico: Voltar fecha); M: filtros guardados ao chegar por Voltar ou por Vendas
  var sm = useState(sd && sd.mes ? sd.mes : M.mes || MES_ATUAL), mes = sm[0], setMes = sm[1];
  var sdd = useState(function(){ return listaEmCache("notas|"+mes); }), dados = sdd[0], setDados = sdd[1], se = useState(""), erro = se[0], setErro = se[1];   // lista já lida (menos de 3 min) volta da memória: ir a Vendas e voltar não busca de novo
  var sb = useState(M.busca || ""), busca = sb[0], setBusca = sb[1], stp = useState(M.tipo || ""), tipo = stp[0], setTipo = stp[1], sc = useState(M.cnpj || ""), cnpj = sc[0], setCnpj = sc[1], ssi = useState(M.sit || ""), sit = ssi[0], setSit = ssi[1], sv = useState(M.vinc || ""), vinc = sv[0], setVinc = sv[1], smo = useState(M.modo || "operacao"), modo = smo[0], setModo = smo[1];
  useEffect(function(){ MEMORIA.notas = Object.assign({}, MEMORIA.notas, {mes:mes, busca:busca, tipo:tipo, cnpj:cnpj, sit:sit, vinc:vinc, modo:modo}); }, [mes, busca, tipo, cnpj, sit, vinc, modo]);
  var guardar = useMemo(function(){ return function(k){ return function(v){ var o = {}; o[k] = v; MEMORIA.notas = Object.assign({}, MEMORIA.notas, o); }; }; }, []);   // ordem e filtros de coluna de cada visão (operação e documento) ficam guardados
  var gOrdemOp = useMemo(function(){ return guardar("ordemOp"); }, [guardar]), gFiltrosOp = useMemo(function(){ return guardar("filtrosOp"); }, [guardar]), gOrdemDoc = useMemo(function(){ return guardar("ordemDoc"); }, [guardar]), gFiltrosDoc = useMemo(function(){ return guardar("filtrosDoc"); }, [guardar]);
  useAoAbrirEVoltar(function(){ if(!apiAtiva()) return; var c = listaEmCache("notas|"+mes); if(c){ setDados(c); setErro(""); return; } setDados(null); chamar("GET", "/vendas-faturamento?v=notas&mes="+mes).then(function(r){ setDados(guardarLista("notas|"+mes, r)); setErro(""); }).catch(function(x){ setErro(x.message); }); }, [mes], 120000);
  var todas = dados ? dados.itens : NADA, vendas = dados ? dados.vendas : NADA, filiais = dados ? dados.filiais : NADA;
  var docsF = useMemo(function(){
    var q = norm(busca).trim();
    return todas.filter(function(d){
      if(tipo && d.tipo!==tipo) return false;
      if(cnpj && (cnpj==="orc" ? d.tipo!=="ORC" : d.cnpj!==cnpj)) return false;
      if(!casaSit(d, sit)) return false;
      if(vinc && d.vinculo!==vinc) return false;
      if(!q) return true;
      var v = d.venda ? vendas[d.venda] : null;
      return norm(d.documento+" "+d.numero+" "+d.venda+" "+d.cliente+" "+d.nome+" "+d.chave+" "+(v ? v.revendedora+" "+(v.conds || []).join(" ") : "")).indexOf(q)>=0;
    });
  }, [todas, vendas, busca, tipo, cnpj, sit, vinc]);
  var ids = useMemo(function(){ var o = {}; docsF.forEach(function(d){ o[d.id] = true; }); return o; }, [docsF]);
  var ops = useMemo(function(){ return agruparOps(docsF, vendas); }, [docsF, vendas]);
  var opAberta = useMemo(function(){ if(!sd || !dados) return null; var ds = todas.filter(function(d){ return d.operacao===sd.op; }); return ds.length ? agruparOps(ds, vendas)[0] : null; }, [sd, dados, todas, vendas]);   // a operação aberta vem de TODOS os documentos do mês, mesmo os que o filtro esconde
  var rodOp = useMemo(function(){ return function(ls){ return rodapeCols(COLS_OP, "total · "+inteiro(ls.length)+(ls.length===1 ? " operação" : " operações"), {nNF:inteiro(soma(ls, "nNF")), nORC:inteiro(soma(ls, "nORC")), vNF:BKC(soma(ls, "vNF")), vORC:BKC(soma(ls, "vORC")), nEmpresas:inteiro(soma(ls.map(function(l){ return {n:l.docs ? l.docs.length : 0}; }), "n"))+" docs"}); }; }, []);
  var rodDoc = useMemo(function(){ return function(ls){ var nf = ls.filter(ehNF), orc = ls.filter(function(x){ return !ehNF(x); }); return rodapeCols(COLS_DOC, "total · "+inteiro(ls.length)+(ls.length===1 ? " documento" : " documentos"), {tipo:nf.length && orc.length ? "NF "+inteiro(nf.length)+" · ORC "+inteiro(orc.length) : "", pecas:inteiro(soma(ls, "pecas")), valor:nf.length && orc.length ? "NF "+BKC(soma(nf, "valor"))+" · ORC "+BKC(soma(orc, "valor")) : BKC(soma(ls, "valor"))}); }; }, []);
  var abrir = cheio.abrir;
  var abrirOp = useMemo(function(){ return function(l){ abrir({op:l.id, doc:"", mes:mes}); }; }, [abrir, mes]);
  var abrirDoc = useMemo(function(){ return function(l){ abrir({op:l.operacao, doc:l.id, mes:mes}); }; }, [abrir, mes]);
  var cnpjs = filiais.map(function(f){ return [f.cnpj, f.nome+" · "+f.cnpjFmt]; }).concat([["orc", "Sem CNPJ (ORC)"]]);
  if(!apiAtiva()) return semServidor("Notas fiscais");
  var tituloAberto = !sd ? "" : opAberta ? (opAberta.venda ? "Documentos da operação — "+opAberta.venda : "Documento sem venda identificada — "+rotDoc(opAberta.docs[0])) : "Documentos da operação — "+String(sd.op).replace(/^op/, "");
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    sd ? cabecalhoCheio(tituloAberto, cheio.fechar) : null,
    sd ? (opAberta ? e(DetalheOperacao,{key:opAberta.id, modo:"notas", venda:opAberta.venda, doc0:opAberta.docs[0], vd:opAberta.venda ? vendas[opAberta.venda] || null : null, docIdInicial:sd.doc || "", irOutra:opAberta.venda ? {texto:"Abrir em Vendas", fn:function(){ var vd = vendas[opAberta.venda]; ir(caminhoDaAba("vendcentral"), {state:{sd:{tela:"vendas", id:"dm"+opAberta.venda, mes:String(vd && vd.emissao || "").slice(0, 7) || mes || "2026"}}}); }} : null}) : e("div",{className:CLS_QUADRO+" p-2"}, erro ? e(AvisoMini,{erro:true}, erro) : e(AvisoMini,null, dados ? "Operação não encontrada neste mês." : "Lendo a operação…"))) : null,
    e(BlocoPainel,{titulo:"Notas fiscais", compacto:true, cls:sd ? "!hidden" : ""},
      dados ? e(Resumo,{docs:docsF, filiais:filiais}) : null,
      e(BarraTabela,null,
        e(CelulaBarra,{rotulo:"Buscar"}, e(BuscaMini,{valor:busca, aoMudar:setBusca, adiar:300, ph:"Documento, venda, cliente, condicional, chave...", rotulo:"Buscar nos documentos"})),
        e(CelulaBarra,{rotulo:"Mês de emissão"}, e(CampoMini,{valor:mes, aoMudar:setMes, rotulo:"Mês", ops:MESES})),
        e(CelulaBarra,{rotulo:"Empresa / CNPJ"}, e(CampoMini,{valor:cnpj, aoMudar:setCnpj, rotulo:"Empresa", ops:[["", "Todas"]].concat(cnpjs)})),
        e(CelulaBarra,{rotulo:"Tipo"}, e(CampoMini,{valor:tipo, aoMudar:setTipo, rotulo:"Tipo de documento", ops:TIPOS})),
        e(CelulaBarra,{rotulo:"Situação"}, e(CampoMini,{valor:sit, aoMudar:setSit, rotulo:"Situação do documento", ops:SIT_DOC})),
        e(CelulaBarra,{rotulo:"Vínculo"}, e(CampoMini,{valor:vinc, aoMudar:setVinc, rotulo:"Situação do vínculo", ops:VINCULOS})),
        e(CelulaBarra,{rotulo:"Visualização"}, e(CampoMini,{valor:modo, aoMudar:setModo, rotulo:"Visualização", ops:MODOS})),
        e(CelulaBarra,{rotulo:"Dados"}, erro ? e(AvisoMini,{erro:true}, erro) : e(AvisoMini,null, dados ? fonteDados(dados) : "Lendo os documentos…"))),
      dados && dados.avisos && dados.avisos.length ? e(AvisoMini,{erro:true}, dados.avisos.join(" · ")) : null,
      e("div",{ref:refCheia(), className:CLS_TABELA},
        modo==="operacao"
          ? e(TabelaPlanilha,{key:"op", fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, tracoVazio:TR, cols:COLS_OP, linhas:ops, chave:"id", aoClicar:abrirOp, ordemInicial:M.ordemOp, filtroInicial:M.filtrosOp, aoMudarOrdem:gOrdemOp, aoMudarFiltros:gFiltrosOp, alturaMax:"calc(100vh - 20rem)", limite:500, totalRodape:rodOp, vazio:dados ? "Nenhuma operação neste filtro." : "Lendo os documentos…"})
          : e(TabelaPlanilha,{key:"doc", fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, tracoVazio:TR, cols:COLS_DOC, linhas:docsF, chave:"id", aoClicar:abrirDoc, ordemInicial:M.ordemDoc, filtroInicial:M.filtrosDoc, aoMudarOrdem:gOrdemDoc, aoMudarFiltros:gFiltrosDoc, alturaMax:"calc(100vh - 20rem)", limite:500, totalRodape:rodDoc, vazio:dados ? "Nenhum documento neste filtro." : "Lendo os documentos…"}))));
}

export { AbaNotasCentral };
