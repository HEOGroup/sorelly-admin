// Sorelly Admin · montagem — components/ficha-cadastro.js
// FICHA DA CENTRAL DE CADASTROS (15/12/2026, Marcus): janela centralizada com duas abas, Cadastro e Histórico (17/12/2026), aberta pela listagem de Pessoas e empresas (pages/CadastroPessoas.js).
// Só mostra. A única gravação é a chave Pix, na linha da conta, pela operação que o cadastro dono do dado já tem (func_set, chave_set, prest_set, cb_set, forn_set).
// Medidas e cores do "Resumo de pagamentos" (pages/pf/Lancamentos.js): letra 10 px, linha 18 px, cabeçalho #1f3358, fundo #0f1729, linha ao passar #1e2d4c.
import { createPortal } from "react-dom";
import { PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { formatarDoc } from "@/apps/montagem/domain/cadastro-central";
import { UM, abertos, contatosDaFicha, historicoDaFicha, negociacoesDaFicha } from "@/apps/montagem/domain/cadastro-ficha";
import { colaboradoresRh } from "@/apps/montagem/domain/rh";
import { chaveValida } from "@/apps/montagem/lib/chave-do-destino";
import { e, useEffect, useMemo, useRef, useState } from "@/shared/react";

var OPS_TIPO = [["CPF", "CPF"], ["CNPJ", "CNPJ"], ["TELEFONE", "Telefone"], ["EMAIL", "E-mail"], ["ALEATORIA", "Aleatória"]];
export var BOTAO_MINI = "h-[18px] cursor-pointer whitespace-nowrap rounded border border-white/25 bg-white/10 px-2 text-[10px] font-semibold leading-none text-white hover:bg-white/20 disabled:cursor-default disabled:opacity-40";
var CAMPO = "h-[18px] w-full min-w-0 rounded border border-white/40 bg-[#1e2d4c] px-1 text-[10px] text-white outline-none focus-visible:ring-2 focus-visible:ring-primary";
// tabela da janela: texto à esquerda (pedido da missão de 15/12/2026), quebra em vez de cortar, linhas brancas finas
var CLS_TAB = "[&_table]:!bg-transparent [&_.overflow-x-auto]:!cursor-default [&_.overflow-x-auto]:!rounded-none [&_.overflow-x-auto]:!border-x-0 [&_thead_th]:!h-[18px] [&_thead_th]:!bg-[var(--bloco-colunas)] [&_thead_th>div]:!h-[18px] [&_thead_th>div]:!justify-start [&_thead_th>div]:!px-[6px] [&_thead_th>div]:!text-[10px] [&_tbody_td]:!h-[20px] [&_tbody_td]:!whitespace-normal [&_tbody_td]:![overflow-wrap:anywhere] [&_tbody_td]:!px-[6px] [&_tbody_td]:!py-[3px] [&_tbody_td]:!text-left [&_tbody_td]:!text-[10px] [&_tbody_td]:!leading-[1.3] [&_tbody_tr:hover]:!bg-[#1e2d4c] [&_td]:![border-color:var(--border)] [&_th]:![border-color:var(--border)]";
var APAGADA = /^(Inativ|Encerrad|Fora das|Quitado)/;
var fraco = function(l){ return /pendente|Conferir/i.test(l.situacao || "") ? "text-warning" : ""; };
var linhaFraca = function(l){ return APAGADA.test(l.situacao || "") ? "[&>td]:!text-white/60" : ""; };
var brl = function(v){ return "R$ "+Number(v || 0).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); };
var dia = function(t){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(t || "")); return m ? m[3]+"/"+m[2]+"/"+m[1] : t || "—"; };
var quando = function(t){ var d = new Date(typeof t==="number" || /^\d+$/.test(String(t)) ? Number(t) : t); return isNaN(d) ? String(t) : d.toLocaleString("pt-BR", {day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit"}); };

/** Janela centralizada: fundo escuro, título fixo, X no canto, Esc fecha. Quem chama decide em `fechar` se há algo digitado e não salvo. A lista de trás não é desmontada. */
export function JanelaCentral(p){
  var ref = useRef(null), fechar = useRef(null); fechar.current = p.fechar;
  useEffect(function(){
    var antes = document.activeElement, caixa = ref.current; if(caixa && !caixa.contains(antes)) caixa.focus({preventScroll:true});
    var tecla = function(ev){
      if(ev.key==="Escape"){ ev.preventDefault(); ev.stopPropagation(); fechar.current(); return; }
      if(ev.key!=="Tab" || !caixa) return;   // o Tab não sai da janela
      var l = [].slice.call(caixa.querySelectorAll("button, input, select")).filter(function(x){ return !x.disabled && x.offsetParent; }); if(!l.length) return;
      var a = document.activeElement; if(ev.shiftKey && (a===l[0] || a===caixa)){ ev.preventDefault(); l[l.length-1].focus(); } else if(!ev.shiftKey && a===l[l.length-1]){ ev.preventDefault(); l[0].focus(); }
    };
    document.addEventListener("keydown", tecla, true);
    return function(){ document.removeEventListener("keydown", tecla, true); if(antes && antes.focus && document.contains(antes)) antes.focus({preventScroll:true}); };
  }, []);
  return createPortal(e("div",{className:PADRAO_BLOCOS+" fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-2", onMouseDown:function(ev){ if(ev.target===ev.currentTarget) fechar.current(); }},
    e("div",{ref:ref, tabIndex:-1, role:"dialog", "aria-modal":"true", "aria-label":p.rotulo, style:{width:"min(100%, "+(p.larg || 1120)+"px)", height:p.alt || undefined, maxHeight:"88vh"}, className:"flex min-h-0 flex-col overflow-hidden rounded-lg border-2 border-[var(--bloco-titulo)] bg-[#0f1729] text-white shadow-xl outline-none"},
      e("div",{className:"flex shrink-0 items-center gap-3 bg-[var(--bloco-titulo)] px-3 py-1.5"},
        e("div",{className:"min-w-0 flex-1"}, e("h2",{className:"text-[13px] font-bold leading-tight"}, p.titulo), p.sub ? e("div",{className:"pt-0.5 text-[10px] font-medium leading-tight text-white/80"}, p.sub) : null),
        e("button",{type:"button", "aria-label":"Fechar", title:"Fechar", onClick:function(){ fechar.current(); }, className:"grid size-6 shrink-0 cursor-pointer place-items-center rounded border border-white/40 bg-white/10 hover:bg-white/20"},
          e("svg",{viewBox:"0 0 24 24", width:12, height:12, fill:"none", stroke:"currentColor", strokeWidth:2.5, strokeLinecap:"round", "aria-hidden":"true"}, e("path",{d:"M6 6l12 12M18 6L6 18"})))),
      p.children)), document.body);
}

function Secao(p){
  var st = useState(!p.fechada), on = st[0];
  return e("section",{className:"flex flex-col"},
    e("div",{className:"flex min-h-[22px] flex-wrap items-center gap-2 bg-[#1F3358] px-2"},
      p.recolhe ? e("button",{type:"button", "aria-expanded":on, onClick:function(){ st[1](!on); }, className:"flex h-[22px] flex-1 cursor-pointer items-center gap-1.5 text-[11px] font-bold"}, e("span",{"aria-hidden":true, className:"w-2"}, on ? "▾" : "▸"), p.titulo)
        : e("h3",{className:"flex-1 text-[11px] font-bold"}, p.titulo), p.dir || null),
    on ? p.children : null);
}
function Tabela(p){
  return e("div",{className:CLS_TAB+(p.cls ? " "+p.cls : "")},
    e(TabelaPlanilha,{cols:p.cols, linhas:p.linhas, chave:"id", linhaCls:p.linhaCls || linhaFraca, vazio:p.vazio, fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, semFiltro:true}));
}
function Campos(p){   // rótulo e valor em duas colunas
  return e("dl",{className:"grid grid-cols-1 border-l border-t border-border md:grid-cols-2"}, p.itens.filter(Boolean).map(function(x){
    return e("div",{key:x[0], className:"flex min-h-[22px] items-stretch border-b border-r border-border text-[10px] leading-[1.3]"},
      e("dt",{className:"flex w-32 shrink-0 items-center bg-[#1a2540] px-2 font-medium text-white/80"}, x[0]), e("dd",{className:"flex min-w-0 flex-1 items-center px-2 py-[3px] font-medium [overflow-wrap:anywhere]"}, x[1] || "—")); }));
}

function AbaDados(p){
  var f = p.l.f, c = p.contatos;
  return e("div",{className:"flex flex-col gap-2 p-2"},
    e(Campos,{itens:[["Nome completo", f.nomeCompleto], ["CPF/CNPJ", f.docs.length ? f.docs.map(formatarDoc).join(" · ") : f.docRestrito ? "Restrito à diretoria" : "Não informado"], ["Outros nomes", f.outrosNomes.join(" · ")], ["Pessoa", f.tipo==="PF" ? "Física" : f.tipo==="PJ" ? "Jurídica" : "Não informado"],
      ["Categoria principal", p.rotulo(f.categorias[0])], ["Outras categorias", f.categorias.slice(1).map(p.rotulo).join(" · ")], ["Situação", p.l.situacao], ["Numerário", p.l.txNumerario],
      c.telefone ? ["Telefone", c.telefone] : null, c.email ? ["E-mail", c.email] : null, c.obs ? ["Observação", c.obs] : null]}),
    p.l.pendencias.length ? e(Secao,{titulo:"Pendências"}, e(Tabela,{cols:[{k:"texto", t:"Pendência", w:"60%", cor:function(){ return "text-warning"; }}, {k:"ev", t:"Onde", w:"40%"}], linhas:p.l.pendencias.map(function(x, i){ return {id:i, texto:x.texto, ev:x.evidencia || "—"}; })})) : null);
}

var REGRA = {fixa:"Fixa até segunda ordem", pedido:"Até o final de cada pedido", periodo:"Muda a cada período de pagamento"};
function AbaContas(p){
  var f = p.l.f, ed = p.ed, sc = useState(""), copiada = sc[0];
  var linhas = p.l.contas.map(function(c){ return Object.assign({}, c, {numerario:c.numerarios.join(" · ") || "—", contexto:c.contextos.join(" · ") || "—"}); });
  if(f.novaChave && !f.chaves.length) linhas.push({id:"nova", banco:"Não informado", titular:f.nomeCompleto, tipoConta:"—", conta:"Nova chave", tipo:"—", chave:"", numerario:"—", contexto:abertos(p.l.vinculos).map(function(v){ return v.contexto.replace(/ \(.*$/, ""); }).filter(function(x, i, l){ return l.indexOf(x)===i; }).join(" · ") || "—", situacao:f.situacao==="Inativo" ? "Sem chave" : "Chave pendente", editar:f.novaChave});
  var copiar = function(l){ try{ navigator.clipboard.writeText(l.chave).then(function(){ sc[1](l.id); setTimeout(function(){ sc[1](""); }, 1600); }, function(){}); }catch(x){} };
  var editando = function(l){ return !!ed.v && ed.v.id===l.id; }, pode = !!ed.v && !!chaveValida(ed.v.valor), muda = function(x){ ed.set(Object.assign({}, ed.v, x)); };
  var emEd = ed.v && linhas.filter(editando)[0];
  var comecar = function(l){ p.limpar(); ed.set({id:l.id, tipo:l.k && OPS_TIPO.some(function(o){ return o[0]===l.k.tipo; }) ? l.k.tipo : "CPF", valor:""}); };
  var doisNiveis = function(a, b){ return e("span",null, a, b ? e("span",{className:"block text-white/80"}, b) : null); };
  var acoes = function(v, l){
    if(editando(l)) return e("span",{className:"flex flex-wrap gap-1"}, e("button",{type:"button", className:BOTAO_MINI, disabled:!pode, onClick:function(){ p.salvar(l); }}, "Salvar"), e("button",{type:"button", className:BOTAO_MINI, onClick:function(){ ed.set(null); }}, "Desistir"));
    return e("span",{className:"flex flex-wrap gap-1"}, l.chave ? e("button",{type:"button", className:BOTAO_MINI, title:"Copiar a chave de "+l.banco, onClick:function(){ copiar(l); }}, copiada===l.id ? "Copiada" : "Copiar") : null,
      p.podeEditar && l.editar ? e("button",{type:"button", className:BOTAO_MINI, disabled:!!ed.v, title:(l.chave ? "Trocar a chave: " : "Cadastrar a chave: ")+l.banco+" · "+l.conta, onClick:function(){ comecar(l); }}, l.chave ? "Trocar" : "Cadastrar") : null);
  };
  var cols = [
    {k:"banco", t:"Banco", w:"10%"}, {k:"titular", t:"Titular", w:"15%", render:function(v, l){ return doisNiveis(v, l.terceiro ? "Recebe por "+f.nome : ""); }},
    {k:"conta", t:"Conta", w:"15%", render:function(v, l){ return doisNiveis(v, l.tipoConta!=="—" ? l.tipoConta : ""); }},
    {k:"tipo", t:"Tipo de chave", w:"9%", render:function(v, l){ return editando(l) ? e("select",{value:ed.v.tipo, "aria-label":"Tipo de chave", className:CAMPO, onChange:function(ev){ muda({tipo:ev.target.value}); }}, OPS_TIPO.map(function(o){ return e("option",{key:o[0], value:o[0], className:"bg-card"}, o[1]); })) : v; }},
    {k:"chave", t:"Chave Pix", w:"18%", render:function(v, l){ return editando(l) ? e("input",{type:"text", autoFocus:true, autoComplete:"off", value:ed.v.valor, placeholder:"Digite a chave nova", "aria-label":"Chave Pix nova", className:CAMPO, onChange:function(ev){ muda({valor:ev.target.value}); }, onKeyDown:function(ev){ if(ev.key==="Enter" && pode) p.salvar(l); }}) : v ? e("span",{title:REGRA[l.regra] || undefined}, v) : "—"; }},
    {k:"numerario", t:"Numerário", w:"8%"}, {k:"contexto", t:"Contexto", w:"9%"}, {k:"situacao", t:"Situação", w:"7%", cor:fraco}, {k:"acao", t:"Ação", w:"9%", render:acoes}];
  return e("div",{className:"flex flex-col gap-2 p-2"},
    emEd ? e("p",{role:"status", className:"text-[11px] font-semibold text-warning"}, (emEd.chave ? "Trocando a chave " : "Cadastrando a chave ")+[emEd.banco, emEd.chave ? emEd.tipo : "", emEd.conta!=="Não informada" && emEd.id!=="nova" ? emEd.conta : "", emEd.titular!=="Não informado" ? "titular "+emEd.titular : ""].filter(function(x){ return x && x!=="Não informado"; }).join(" · ")+". Grava em "+(emEd.editar.onde || "cadastro de origem")+".")
      : p.msg ? e("p",{role:"status", className:"text-[11px] font-semibold"}, p.msg) : null,
    e(Tabela,{cls:"[&_table]:!min-w-[820px]", vazio:"Nenhuma conta ou chave cadastrada.", cols:cols, linhas:linhas, linhaCls:function(l){ return editando(l) ? "[&>td]:!bg-[#26385c]" : linhaFraca(l); }}),
    p.l.numerarios.length ? e(Secao,{titulo:"Numerários"}, e(Tabela,{cols:[{k:"cod", t:"Código", w:"12%"}, {k:"nome", t:"Descrição", w:"34%"}, {k:"contexto", t:"Contexto", w:"18%"}, {k:"onde", t:"Ligado a", w:"26%"}, {k:"situacao", t:"Situação", w:"10%"}], linhas:p.l.numerarios.map(function(n, i){ return {id:i, cod:n.cod, nome:n.nome || "—", contexto:n.contexto, onde:n.onde, situacao:n.ativo ? "Ativo" : "Inativo"}; })})) : null);
}

function AbaVinculos(p){
  return e("div",{className:"p-2"}, e(Tabela,{vazio:"Nenhum vínculo.", cols:[{k:"tipo", t:"Categoria", w:"24%"}, {k:"setor", t:"Setor ou serviço", w:"34%"}, {k:"contexto", t:"Responsável", w:"22%"}, {k:"situacao", t:"Situação", w:"20%", cor:fraco}],
    linhas:p.l.vinculos.map(function(v, i){ return {id:i, tipo:v.tipo, setor:(v.setor || "—")+(v.detalhe ? " · "+v.detalhe : ""), contexto:v.contexto, situacao:v.definitivo ? "Inativo · encerrado em definitivo" : v.situacao}; })}));
}

var POR_VEZ = 12;
function BlocoNegociacao(p){
  var g = p.g, st = useState(false), tudo = st[0], fam = g.modulo==="Financeiro familiar", ls = tudo ? g.linhas : g.linhas.slice(0, POR_VEZ);
  var cols = [{k:"ref", t:g.rotRef, w:"26%"}, {k:"data", t:"Data", w:"12%"}, {k:"descricao", t:"Descrição", w:fam ? "22%" : "30%"}, {k:"valor", t:"Valor", w:"13%"}].concat(fam ? [{k:"falta", t:"Falta pagar", w:"12%"}] : [], [{k:"situacao", t:"Situação", w:fam ? "15%" : "19%"}]);
  var num = "[&_tbody_td:nth-child(4)]:!text-right [&_thead_th:nth-child(4)>div]:!justify-end"+(fam ? " [&_tbody_td:nth-child(5)]:!text-right [&_thead_th:nth-child(5)>div]:!justify-end" : "");
  var resumo = [g.situacao, p.ve ? g.rotSaldo+": "+brl(g.saldo) : "", p.ve && g.sobra>0.005 ? "Pago a mais: "+brl(g.sobra) : ""].filter(Boolean).join(" · ");
  return e(Secao,{titulo:g.contexto+" · "+(g.servico || g.nome), dir:e("span",{className:"flex items-center gap-2 text-[10px]"}, e("span",null, resumo), p.ve ? e("button",{type:"button", className:BOTAO_MINI, onClick:function(){ p.irPara(g.aba); }}, "Abrir "+g.modulo) : null)},
    !p.ve ? e("p",{className:"px-2 py-1 text-[10px]"}, "Sem acesso a "+g.modulo+".") : e("div",null,
      e(Tabela,{cls:num, cols:cols, vazio:"Nenhum lançamento.", linhas:ls.map(function(x){ return {id:x.id, ref:x.ref, data:dia(x.data), descricao:x.descricao && x.descricao!==x.ref ? x.descricao : "—", valor:brl(x.valor), falta:brl(x.falta), situacao:x.situacao}; })}),
      g.linhas.length>POR_VEZ ? e("button",{type:"button", className:BOTAO_MINI+" mt-1", onClick:function(){ st[1](!tudo); }}, tudo ? "Mostrar só os últimos "+POR_VEZ : "Mostrar todos os "+g.linhas.length) : null));
}
function AbaNegociacoes(p){
  return e("div",{className:"flex flex-col gap-3 p-2"}, p.grupos.length ? p.grupos.map(function(g){ return e(BlocoNegociacao,{key:g.id, g:g, ve:p.ve(g.aba), irPara:p.irPara}); }) : e("p",{className:"py-2 text-[11px]"}, "Nenhuma negociação ligada a este cadastro."));
}

var GRUPO_PEND = {dados:"Dado ausente", conta:"Conta sem chave", chave:"Chave sem conta", vinculo:"Vínculo incompleto", duplicidade:"Possível duplicidade", divergencia:"Divergência entre fontes"};
function AbaHistorico(p){
  var h = p.h, qt = function(t, l){ return t+" ("+l.length+")"; };
  return e("div",{className:"flex flex-col gap-2 p-2"},
    e(Secao,{titulo:qt("Alterações registradas", h.alteracoes), recolhe:true}, e(Tabela,{vazio:"Nenhuma alteração registrada nos cadastros de origem.", cols:[{k:"em", t:"Quando", w:"18%"}, {k:"texto", t:"O que mudou", w:"34%"}, {k:"onde", t:"Cadastro", w:"28%"}, {k:"por", t:"Quem", w:"20%"}], linhas:h.alteracoes.map(function(x, i){ return {id:i, em:quando(x.em), texto:x.texto, onde:x.onde, por:x.por}; })})),
    e(Secao,{titulo:qt("Origem dos dados", h.origens), recolhe:true}, e(Tabela,{cols:[{k:"modulo", t:"Módulo", w:"18%"}, {k:"registro", t:"Registro", w:"17%"}, {k:"nome", t:"Nome na origem", w:"20%"}, {k:"codigo", t:"Código", w:"17%"}, {k:"como", t:"Como foi ligado", w:"28%"}], linhas:h.origens})),
    e(Secao,{titulo:qt("Vínculos na origem", h.vinculos), recolhe:true, fechada:true}, e(Tabela,{vazio:"Nenhum vínculo.", cols:[{k:"categoria", t:"Categoria", w:"17%"}, {k:"vinculo", t:"Vínculo", w:"25%"}, {k:"contexto", t:"Responsável", w:"13%"}, {k:"modulo", t:"Módulo", w:"18%"}, {k:"codigo", t:"Código", w:"15%"}, {k:"situacao", t:"Situação", w:"12%"}], linhas:h.vinculos})),
    h.repetidos.length ? e(Secao,{titulo:qt("Registros repetidos preservados", h.repetidos), recolhe:true, fechada:true}, e(Tabela,{cols:[{k:"nome", t:"Registro", w:"28%"}, {k:"tipo", t:"Tipo", w:"22%"}, {k:"vale", t:"Vale o registro", w:"28%"}, {k:"situacao", t:"Situação", w:"22%"}], linhas:h.repetidos})) : null,
    e(Secao,{titulo:qt("Apontamentos do sistema", h.pendencias), recolhe:true, fechada:true}, e(Tabela,{vazio:"Nenhum apontamento.", cols:[{k:"g", t:"Tipo", w:"22%"}, {k:"texto", t:"Apontamento", w:"40%"}, {k:"ev", t:"Evidência", w:"38%"}], linhas:h.pendencias.map(function(x, i){ return {id:i, g:GRUPO_PEND[x.grupo] || x.grupo, texto:x.texto, ev:x.evidencia || "—"}; })})));
}

var ABAS = [["cadastro", "Cadastro"], ["historico", "Histórico"]];   // Cadastro = dados, contas e vínculos · Histórico = negociações, alterações e origem
/** p.l = ficha projetada (domain/cadastro-ficha.js) · p.ix = índice do estado · p.aoSalvar(alvo, tipo, chave) grava · p.veAba(aba) = a conta abre aquela tela */
export function FichaCadastro(p){
  var l = p.l, f = l.f, sa = useState("cadastro"), aba = sa[0], se = useState(null), ed = se[0], sq = useState(null), sair = sq[0], sm = useState(""), msg = sm[0];
  var sujo = !!ed && !!ed.valor.trim(), tenta = function(fn){ if(sujo) sq[1](function(){ return fn; }); else { se[1](null); fn(); } };
  var grupos = useMemo(function(){ return negociacoesDaFicha(f, p.ix); }, [f, p.ix]), hist = useMemo(function(){ return historicoDaFicha(f, p.ix); }, [f, p.ix]);
  var contatos = useMemo(function(){ return contatosDaFicha(f, p.ix, p.verDoc ? colaboradoresRh(p.ix.s) : []); }, [f, p.ix, p.verDoc]);
  var salvar = function(x){ if(!ed || !chaveValida(ed.valor)) return; p.aoSalvar(x.editar, ed.tipo, ed.valor.trim()); se[1](null); sq[1](null); sm[1]("Chave gravada em "+(x.editar.onde || "cadastro de origem")+"."); };
  var doc = f.docs.length ? formatarDoc(f.docs[0]) : "";
  return e(JanelaCentral,{rotulo:"Cadastro de "+f.nomeCompleto, titulo:f.nomeCompleto, alt:"min(88vh, 640px)", fechar:function(){ tenta(p.fechar); },
    sub:e("span",null, [UM[f.categorias[0]] || p.rotulo(f.categorias[0]), doc, l.situacao].filter(Boolean).join(" · "), l.pendencias.length ? e("span",{className:"font-semibold text-warning"}, " · "+l.pendencias.length+(l.pendencias.length===1 ? " pendência" : " pendências")) : null)},
    e("div",{role:"tablist", "aria-label":"Partes do cadastro", className:"flex shrink-0 flex-wrap gap-1 border-b border-border bg-[#1F3358] px-2 py-1"}, ABAS.map(function(a){ var on = a[0]===aba;
      return e("button",{key:a[0], type:"button", role:"tab", "aria-selected":on, onClick:function(){ if(!on) tenta(function(){ sm[1](""); sa[1](a[0]); }); }, className:"h-[22px] cursor-pointer rounded border px-3 text-[11px] font-semibold leading-none "+(on ? "border-white/60 bg-white/30" : "border-white/25 bg-white/10 hover:bg-white/20")}, a[1]); })),
    sair ? e("div",{role:"alert", className:"flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-[#26385c] px-3 py-1 text-[11px] font-semibold"}, e("span",{className:"text-warning"}, "A chave digitada não foi salva."),
      e("button",{type:"button", className:BOTAO_MINI, onClick:function(){ sq[1](null); }}, "Continuar editando"), e("button",{type:"button", className:BOTAO_MINI, onClick:function(){ var fn = sair; sq[1](null); se[1](null); fn(); }}, "Descartar")) : null,
    e("div",{key:aba, role:"tabpanel", className:"min-h-0 flex-1 overflow-auto"},
      aba==="cadastro" ? e("div",null, e(AbaDados,{l:l, contatos:contatos, rotulo:p.rotulo}),
          e(Secao,{titulo:"Contas e Pix"}, e(AbaContas,{l:l, ed:{v:ed, set:se[1]}, salvar:salvar, podeEditar:p.podeEditar, msg:msg, limpar:function(){ sm[1](""); }})),
          e(Secao,{titulo:"Vínculos"}, e(AbaVinculos,{l:l})))
        : e("div",null, e(Secao,{titulo:"Negociações"}, e(AbaNegociacoes,{grupos:grupos, ve:p.veAba, irPara:p.irPara})), e(AbaHistorico,{h:hist}))));
}
