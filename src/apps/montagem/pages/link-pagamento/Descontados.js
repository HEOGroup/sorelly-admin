// Sorelly Admin · montagem — pages/link-pagamento/Descontados.js
// Tela Descontados no acerto (Hellen, 03/11/2026): os links pagos que já abateram um acerto, para conferir como na planilha dela.
// REFEITA em 16/11/2026 (Marcus: "arruma as outras telas conforme as nossas regras"): bloco azul como o Contas a pagar e planilha com filtro em cada coluna (TabelaPlanilha); nenhuma coluna saiu.
// 19/11/2026 (Hellen: "como eu incluo os links que foram descontados no acerto"): botão "Incluir link" lança à mão um link pago como descontado (escolhe o link, a data do acerto e, se quiser, o valor usado);
// 23/12/2026: o valor usado voltou à janela (opcional). O que sobra do link vira crédito para o próximo acerto da revendedora.
// a linha lançada à mão abre de novo ao clicar, para corrigir ou tirar.
// Também 19/11/2026 (Marcus: "precisa ter a tela com tudo que é confirmado para descontar"): a tela tem duas visões, A descontar (links pagos e confirmados que ainda não abateram acerto, os mesmos que entram sozinhos
// no Atendimento interno e no app da representante) e Descontados. Clicar numa linha de "A descontar" abre o Incluir link já com o link escolhido.
import { BTN_GRUPO, BlocoPainel, GrupoBtn } from "@/apps/montagem/components/bloco-painel";
import { Segmentado } from "@/apps/montagem/components/padrao-fin";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { foiPago, formatarReais, hojeSP, meioDe, nomeMeio, somaDias } from "@/apps/montagem/domain/link-pagamento";
import { Bt, Editor } from "@/apps/montagem/pages/compras/visualCompras";
import { copiar, useLp } from "@/apps/montagem/pages/link-pagamento/visual";
import { e, useMemo, useState } from "@/shared/react";

var dia = function(v){ return v ? String(v).slice(0, 10).split("-").reverse().join("/") : "—"; };   // as colunas de data guardam AAAA-MM-DD (ordenam certo) e mostram DD/MM/AAAA

var sem = function(t){ return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };   // busca sem acento nem maiúscula

// 02/12/2026 (Helen, pelo Leonardo): a janela não pede mais busca, data nem valor. Mostra o nome da revendedora com botão Copiar (para colar na DevMaster) e pede o número da condicional.
// O link entra com o valor inteiro; a data registrada é a do lançamento no sistema (a Helen não sabe o dia do acerto).
var condOk = function(v){ return /^\d{1,10}$/.test(String(v || "").trim()) ? "" : "Informe o número da condicional (só números)."; };
// 23/12/2026 (Leonardo; caso Estefani, rep. Francieli: "as clientes pagam valor a mais no link; sobra um crédito para descontar no mês seguinte, não devolvemos dinheiro no acerto"):
// campo opcional "Valor usado no acerto". Vazio = o link inteiro, como antes. Menor que o link = a sobra fica como crédito da revendedora e aparece no próximo acerto do admin das representantes
// (botão "Usar crédito", /api/representante/links). A coluna Sobrou mostra quanto ficou.
var CAMPO_VALOR = {k:"valor", rot:"Valor usado no acerto (vazio = link inteiro)", tipo:"dinheiro"};
var valorOk = function(v, x){ var n = Number(v.valor) || 0; return x && n>(Number(x.valor) || 0)+0.004 ? "O valor usado não pode passar do valor do link ("+formatarReais(Number(x.valor) || 0)+")." : ""; };
// cheio = valor do link (ao corrigir uma linha já lançada, vazio volta ao link inteiro; sem isso o domínio manteria o valor anterior)
var dadosDescontar = function(id, v, cheio){ var n = Math.round((Number(v.valor) || 0)*100)/100; if(!(n>0) && cheio>0) n = cheio; return Object.assign({id:id, condicional:String(v.cond || "").trim()}, n>0 ? {valor:n} : {}); };
// Nome da revendedora com botão Copiar
function NomeCopiar(p){
  var cs = useState(false), copiado = cs[0];
  var copiarNome = function(){ if(copiar(p.nome)){ cs[1](true); setTimeout(function(){ cs[1](false); }, 1500); } };
  return e("div",{className:"flex flex-col items-center gap-1.5 text-center"},
    e("span",{className:"text-[11px] font-bold text-white/75"}, "Revendedora"),
    e("b",{className:"select-all break-words text-[13px]"}, p.nome),
    e(Bt,{ic:copiado ? "check" : "copy", onClick:copiarNome}, copiado ? "Copiado" : "Copiar nome"));
}
// Resumo do link (coluna da esquerda): nome para copiar, valor, parcelas e pagamento
function ResumoLink(p){
  var x = p.x;
  return e("div",{className:"flex flex-col gap-2"}, e(NomeCopiar,{nome:x.revendedora}),
    e("span",{className:"text-center text-[13px]"}, "Link de "+formatarReais(Number(x.valor) || 0)+" · "+(x.parcelas || 1)+"x · pago em "+dia(x.pagoEm)));
}
// Janela "Incluir link": clicando numa linha de "A descontar", o link já vem escolhido; pelo botão "Incluir link", escolhe o link pela busca.
function JanelaIncluir(p){
  var L = p.L, lp = L.lp;
  var pagos = useMemo(function(){
    return lp.solicitacoes.filter(function(x){ return foiPago(x) && !x.acertoId && !x.descontado; }).sort(function(a, b){ return String(b.pagoEm || "") < String(a.pagoEm || "") ? -1 : 1; });
  }, [lp.solicitacoes]);   // eslint-disable-line react-hooks/exhaustive-deps
  var pre = p.solId ? pagos.find(function(x){ return x.id===p.solId; }) : null;
  var opcoes = function(v){
    var b = sem(v.busca), r = pagos.filter(function(x){ return !b || sem(x.revendedora).indexOf(b)>=0; }).slice(0, 80);
    return r.map(function(x){ return [x.id, x.revendedora+" · "+formatarReais(Number(x.valor) || 0)+" · "+(x.parcelas || 1)+"x · pago em "+dia(x.pagoEm)]; });
  };
  var salvar = function(v){ return L.exec("sol_descontar", dadosDescontar(pre ? pre.id : v.sol, v)); };
  if(pre) return e(Editor,{t:"Incluir link descontado no acerto", sub:"Copie o nome para a DevMaster e informe o número da condicional.", nc:1, tDados:"Link", dados:e(ResumoLink,{x:pre}), titulos:["Acerto"], fechar:p.fechar, salvarRot:"Incluir", icSalvar:"check",
    ini:{cond:"", valor:0}, campos:[{k:"cond", rot:"Número da condicional", ph:"Ex.: 098514", obrig:true}, CAMPO_VALOR], valida:function(v){ return condOk(v.cond) || valorOk(v, pre); }, onSalvar:salvar});
  return e(Editor,{t:"Incluir link descontado no acerto", sub:"Escolha o link pago e informe o número da condicional.", nc:1, titulos:["Link"], fechar:p.fechar, salvarRot:"Incluir", icSalvar:"check",
    ini:{busca:"", sol:"", cond:"", valor:0},
    campos:[{k:"busca", rot:"Buscar revendedora", ph:"Nome da revendedora"}, {k:"sol", rot:"Link pago", tipo:"select", ops:opcoes, vazio:"Escolha o link", obrig:true}, {k:"cond", rot:"Número da condicional", ph:"Ex.: 098514", obrig:true}, CAMPO_VALOR],
    lateral:function(v){ var x = pagos.find(function(y){ return y.id===v.sol; }); return x ? e(NomeCopiar,{nome:x.revendedora}) : null; },
    valida:function(v){ return condOk(v.cond) || valorOk(v, pagos.find(function(y){ return y.id===v.sol; })); }, onSalvar:salvar});
}
// Janela de uma linha lançada à mão: corrigir o número da condicional, ou tirar dos descontados.
function JanelaLancada(p){
  var L = p.L, x = p.x;
  return e(Editor,{t:"Link lançado à mão · "+x.revendedora, sub:"Corrija o número da condicional, o valor usado no acerto ou tire dos descontados.", nc:1, tDados:"Link", dados:e(ResumoLink,{x:x}), titulos:["Acerto"], fechar:p.fechar, salvarRot:"Salvar",
    ini:{cond:x.condicional || "", valor:Number(x.usadoValor) || 0}, campos:[{k:"cond", rot:"Número da condicional", ph:"Ex.: 098514", obrig:true}, CAMPO_VALOR], valida:function(v){ return condOk(v.cond) || valorOk(v, x); },
    onSalvar:function(v){ return L.exec("sol_descontar", dadosDescontar(x.id, v, Number(x.valor) || 0)); },
    onExcluir:function(){ return L.exec("sol_descontar_desfazer", {id:x.id}); }});
}

function AbaLpDescontados(){
  var L = useLp(), s = L.s, lp = L.lp;
  var md = useState(null), modal = md[0], vs = useState("pend"), vista = vs[0];
  // A descontar: pago e confirmado, ainda sem acerto (mesma regra de linksParaAcerto: pago nos últimos 60 dias; não conta o que veio da planilha antiga). "Entra no acerto" = pago antes de hoje; pago hoje só conta no próximo acerto.
  var pend = useMemo(function(){
    var hoje = hojeSP(), lim = somaDias(hoje, -60), d0 = function(v){ return String(v || "").slice(0, 10); };
    return lp.solicitacoes.filter(function(x){ return foiPago(x) && !x.acertoId && !x.descontado && !x.importado && d0(x.pagoEm)>=lim; }).sort(function(a, b){ return String(b.pagoEm || "") < String(a.pagoEm || "") ? -1 : 1; }).map(function(x){
      var entra = !!x.paraAtendimento || (d0(x.pagoEm)<hoje && d0(x.geradoEm)<hoje);
      return {id:x.id, pagoEm:d0(x.pagoEm), revendedora:x.revendedora, representante:x.representante || "Sem representante", link:nomeMeio(meioDe(s, x.meioId)), valor:Number(x.valor) || 0, parcelas:(x.parcelas || 1)+"x",
        acerto:d0(x.dataAcerto), autorizacao:x.autorizacao || "—", sit:entra ? "Entra no acerto" : "Pago hoje: só no próximo acerto"}; });
  }, [lp.solicitacoes]);   // eslint-disable-line react-hooks/exhaustive-deps
  var linhas = useMemo(function(){
    // Marcus, 16/11/2026: mostra também os links da planilha antiga que já abateram acerto (x.descontado, com a data do acerto), além dos descontados pelo Atendimento interno (x.acertoId).
    var dia0 = function(x){ return String(x.usadoEm || x.dataAcerto || "").slice(0, 10); };
    return lp.solicitacoes.filter(function(x){ return x.acertoId || x.descontado; }).sort(function(a, b){ return dia0(b) < dia0(a) ? -1 : dia0(b) > dia0(a) ? 1 : 0; }).map(function(x){
      return {id:x.id, usado:dia0(x), origem:x.acertoId==="manual" ? "Lançado à mão" : x.acertoId ? "Atendimento interno" : "Planilha antiga", autorizacao:x.autorizacao || "—", vendaComLink:Number(x.vendaComLink) || 0, revendedora:x.revendedora, representante:x.representante || "Sem representante", link:nomeMeio(meioDe(s, x.meioId)), valor:Number(x.valor) || 0,
        parcelas:(x.parcelas || 1)+"x", pagoEm:String(x.pagoEm || "").slice(0, 10), sobrou:Number(x.excedente) || 0, acerto:String(x.dataAcerto || "").slice(0, 10), condicional:x.condicional || "—"}; });
  }, [lp.solicitacoes]);   // eslint-disable-line react-hooks/exhaustive-deps
  var din = function(v){ return formatarReais(v || 0); };
  var cols = [{k:"usado", t:"Descontado em", data:true, fmt:dia, render:dia}, {k:"origem", t:"Origem"}, {k:"revendedora", t:"Revendedora"}, {k:"condicional", t:"Condicional"}, {k:"representante", t:"Representante"}, {k:"link", t:"Link"},
    {k:"valor", t:"Valor do link", fmt:din, render:function(v){ return e("b",{className:"tabular-nums"}, din(v)); }}, {k:"parcelas", t:"Parcelas"},
    {k:"pagoEm", t:"Pago em", fmt:dia, render:dia}, {k:"sobrou", t:"Sobrou", fmt:din, render:function(v){ return v>0 ? e("b",{className:"tabular-nums text-[#FBBF24]"}, din(v)) : din(v); }}, {k:"acerto", t:"Data do acerto", fmt:dia, render:dia}, {k:"autorizacao", t:"Autorização"}, {k:"vendaComLink", t:"Venda com link", fmt:din, render:din}];
  var colsPend = [{k:"pagoEm", t:"Pago em", data:true, fmt:dia, render:dia}, {k:"revendedora", t:"Revendedora"}, {k:"representante", t:"Representante"}, {k:"link", t:"Link"},
    {k:"valor", t:"Valor do link", fmt:din, render:function(v){ return e("b",{className:"tabular-nums"}, din(v)); }}, {k:"parcelas", t:"Parcelas"}, {k:"acerto", t:"Data do acerto", fmt:dia, render:dia}, {k:"autorizacao", t:"Autorização"},
    {k:"sit", t:"Situação", render:function(v){ return v==="Entra no acerto" ? e("b",{className:"text-success"}, v) : e("b",{className:"text-[#FBBF24]"}, v); }}];
  var abrir = function(l){ if(l.origem!=="Lançado à mão") return; var x = lp.solicitacoes.find(function(y){ return y.id===l.id; }); if(x) md[1]({x:x}); };
  var pe = vista==="pend";
  return e(BlocoPainel,{titulo:pe ? "Links confirmados para descontar" : "Links descontados no acerto", compacto:true, alta:true, dir:(pe ? pend : linhas).length.toLocaleString("pt-BR"),
    acao:e("div",{className:"flex items-center gap-2"}, e(Segmentado,{opcoes:[["pend", "A descontar"], ["feitos", "Descontados"]], atual:vista, onMudar:vs[1]}),
      e(GrupoBtn,null, e("button",{type:"button", className:BTN_GRUPO, onClick:function(){ md[1]({novo:true}); }}, "Incluir link")))},
    pe ? (pend.length ? e(TabelaPlanilha,{cols:colsPend, linhas:pend, chave:"id", centro:true, grade:true, semLimpar:true, semContagem:true, limite:50, paginas:true, aoClicar:function(l){ md[1]({novo:true, solId:l.id}); }})
      : e("p",{className:"py-6 text-center text-[13px]"}, "Nenhum link confirmado esperando desconto."))
    : (linhas.length ? e(TabelaPlanilha,{cols:cols, linhas:linhas, chave:"id", centro:true, grade:true, semLimpar:true, semContagem:true, limite:50, paginas:true, aoClicar:abrir})
      : e("p",{className:"py-6 text-center text-[13px]"}, "Nenhum link foi descontado em acerto ainda.")),
    modal && modal.novo && e(JanelaIncluir,{key:modal.solId || "novo", L:L, solId:modal.solId, fechar:function(){ md[1](null); }}),
    modal && modal.x && e(JanelaLancada,{key:modal.x.id, L:L, x:modal.x, fechar:function(){ md[1](null); }}));
}
export { AbaLpDescontados };
