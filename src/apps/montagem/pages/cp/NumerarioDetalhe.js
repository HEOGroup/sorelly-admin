// Sorelly Admin · montagem — pages/cp/NumerarioDetalhe.js
// Linha aberta da tela Financeiro › Cadastro › Numerários (06/12/2026, Marcus: "não quero mais navegar entre Numerários, Vínculo dos destinos e Destinos para fazer a mesma administração").
// Reúne o que a tela Destinos fazia: quem usa o numerário, a situação de cada destino (ativo ou inativo), a troca de numerário, a referência da chave Pix e o fornecedor das Negociações.
// Grava pela operação oficial que já existia (destino_set do controle de pagamentos). Nenhum dado é copiado: tudo é lido de cp.destinos, das contas bancárias e de Chaves Pix.
// Direcionar e Produção continuam criando destino na hora (destino_add). Regra: docs/regras/NUMERARIOS-ADMIN-X-DEVMASTER.md e docs/regras/RETIRADA-TELA-DESTINOS.md.
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { CampoMini, CLS_FINA_ESPACO } from "@/apps/montagem/components/planilha-cheia";
import { nomeDe, podeConferirPag, podeFinanceiro } from "@/apps/montagem/domain/equipe";
import { chavesDoDestino } from "@/apps/montagem/lib/chave-do-destino";
import { opcoesNumerario } from "@/apps/montagem/lib/numerarios";
import { use } from "@/apps/montagem/state/context";
import { e } from "@/shared/react";

var avisoCls = function(l){ return /^(Ficha não encontrada|Sem chave Pix)/.test(l.chave) ? "text-warning" : ""; };
var TEXTO = "px-2 py-0.5 text-center text-[10px]";   // padrao-ok: letra de 10 px da tela fina (20/11/2026)

/** p.catalogo = linhas do catálogo da DevMaster (para a lista de escolha) · p.l = linha do numerário (com itens, tipos, naturezas e conferência) · p.pend = semNumerario(state), só para a linha das pendências · p.sintetica = true nessa linha */
function DetalheNumerario(p){
  var cx = use(), s = cx.state, cp = s.cp || {}, l = p.l, edita = podeConferirPag(s.usuario) || podeFinanceiro(s.usuario), por = nomeDe(s.usuario);
  var lista = (p.catalogo || []).filter(function(n){ return n.situacao==="Ativo"; }).map(function(n){ return {cod:n.cod, nome:n.nome}; });   // a lista vem do catálogo que a tela já leu (uma leitura só)
  var destDe = function(id){ return (cp.destinos || []).filter(function(d){ return d.id===id; })[0] || {}; };
  var grava = function(id, patch){ cx.dispatch({type:"CP", op:"destino_set", id:id, por:por, patch:patch}); };
  var troca = function(id, cod){ var n = lista.filter(function(x){ return x.cod===cod; })[0]; grava(id, {numerario:cod, numerarioNome:n ? n.nome : ""}); };
  var refDe = function(d){ return d.chaveRef ? ((cp.chaves || {})[d.chaveRef] ? "Ficha ligada" : "Ficha não encontrada") : (chavesDoDestino(s, d).length ? "Pelo nome" : "Sem chave Pix"); };
  var pend = p.pend || {pendentes:[], empresas:[], inativos:[]}, achaPend = function(id){ return pend.pendentes.filter(function(x){ return x.id===id; })[0] || {}; };

  var itens = p.sintetica
    ? pend.pendentes.map(function(x){ return {origem:"Destino", id:x.id, nome:x.nome, tipo:x.tipo, ativo:true}; }).concat(pend.empresas.map(function(x){ return {origem:"Empresa", id:x.id, nome:x.nome, tipo:"Empresa", ativo:true, emp:x}; }))
      .concat((pend.inativos || []).map(function(x){ return {origem:"Destino", id:x.id, nome:x.nome, tipo:x.tipo, ativo:false, inativo:true}; }))
    : (l.itens || []);
  var linhas = itens.map(function(it){
    var d = it.origem==="Destino" || it.origem==="Empresa" ? destDe(it.id) : null, pe = p.sintetica ? achaPend(it.id) : {};
    var conf = it.inativo ? "Inativo: fica aqui para poder reativar." : it.emp ? (it.emp.faltam.length ? "Contas sem numerário: "+it.emp.faltam.join(", ")+"." : "Toda conta que paga tem numerário.") : (pe.motivo || "");
    return {k:it.origem+it.id, it:it, origem:it.origem, nome:it.nome, tipo:it.tipo, retida:!!pe.retida, conf:conf,
      chave:d && !it.emp ? refDe(d) : "—", neg:d && d.fornId ? "Ligado" : "—", sit:d ? (d.ativo===false ? "Inativo" : "Ativo") : "Ativa", num:d ? (d.numerario || "") : "", numNome:d ? (d.numerarioNome || "") : ""};
  });
  var cols = [
    {k:"origem", t:"Origem"}, {k:"nome", t:"Nome"}, {k:"tipo", t:"Tipo"},
    {k:"chave", t:"Chave Pix", cor:avisoCls}, {k:"neg", t:"Fornecedor nas Negociações"},
    {k:"sit", t:"Situação", render:function(v, x){
      return edita && (x.origem==="Destino" || x.origem==="Empresa") ? e(CampoMini,{valor:v, aoMudar:function(sel){ grava(x.it.id, {ativo:sel==="Ativo"}); }, rotulo:"Situação de "+x.nome, ops:[["Ativo", "Ativo"], ["Inativo", "Inativo"]]}) : v; }},
    {k:"num", t:"Numerário", render:function(v, x){
      if(x.origem==="Empresa") return "Pela conta bancária ("+x.it.emp.nLigadas+" de "+x.it.emp.nContas+" contas)";
      if(x.origem!=="Destino") return l.cod+" · "+l.nome;
      if(!edita || x.retida) return x.numNome || (x.retida ? "Retida" : "Sem numerário");
      return e(CampoMini,{valor:v, aoMudar:function(sel){ troca(x.it.id, sel); }, rotulo:"Numerário de "+x.nome, ops:opcoesNumerario(lista, v ? {cod:v, nome:x.numNome} : null)}); }}];
  if(p.sintetica) cols = cols.concat([{k:"conf", t:"Conferência", cor:function(x){ return x.conf && x.origem==="Destino" && x.sit==="Ativo" ? "text-warning" : ""; }}]);
  var temConta = itens.some(function(it){ return it.origem==="Conta da empresa" || it.origem==="Conta pessoal"; });
  var texto = p.sintetica
    ? "Empresa não tem numerário próprio: o numerário é de cada conta bancária. Pessoa, fornecedor e prestador sem numerário se regularizam na coluna Numerário."
    : [l.tipos ? "Tipo de beneficiário: "+l.tipos : "", l.natPagar ? "Natureza de pagamento: "+l.natPagar : "", l.natReceber ? "Natureza de recebimento: "+l.natReceber : ""].filter(Boolean).join(" · ");
  return e("div",{className:"flex flex-col gap-0.5"},
    texto ? e("div",{className:TEXTO}, texto) : null,
    p.sintetica ? (p.avisos || []).map(function(a, i){ return e("div",{key:"av"+i, className:TEXTO+(i<(p.avisos.length-1) ? " text-warning" : "")}, a); }) : null,
    l.arrumar && !p.sintetica ? e("div",{className:TEXTO+" text-warning"}, l.arrumar) : null,
    linhas.length ? e("div",{className:CLS_FINA_ESPACO+" [&_tbody_td_select]:!h-[14px] [&_tbody_td_select]:!leading-[12px]"},   // padrao-ok: menu suspenso compacto, pedido do Marcus 26/11/2026
      e(TabelaPlanilha,{fina:true, cols:cols, linhas:linhas, chave:"k", grade:true, centro:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, semFiltro:true, limite:200, vazio:"Nenhum vínculo."}))
      : e("div",{className:TEXTO}, p.sintetica ? "Nenhum destino ativo sem numerário." : "Nenhum destino ou conta do Admin usa este numerário."),
    temConta ? e("div",{className:TEXTO}, "O numerário de cada conta bancária se edita em Financeiro › Contas bancárias (empresa) ou no Admin Familiar (conta pessoal).") : null);
}
export { DetalheNumerario };
