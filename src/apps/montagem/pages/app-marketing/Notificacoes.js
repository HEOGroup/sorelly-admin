// Sorelly Admin · montagem — pages/app-marketing/Notificacoes.js
// Marketing › Notificações do app (03/12/2026, pedido do Marketing pelo Leonardo): avisos que chegam no celular das revendedoras (push do app).
// Mesmo funcionamento do admin antigo (dados e envio lá, pela ponte /api/app-marketing): enviar agora ou agendar (uma vez ou repetindo), para todas ou para revendedoras escolhidas;
// histórico dos envios com a entrega, reenviar falhas, cancelar, e a lista de agendamentos (editar, cancelar, excluir).
import { BlocoPainel, PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
import { Janela } from "@/apps/montagem/components/padrao";
import { Botao, CampoSel, MenuMulti, Rotulo } from "@/apps/montagem/components/padrao-fin";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { api, Campo, campoParaIso, dataHora, Erro, isoParaCampo, rotuloRota, Texto, useRotasApp, Vazio } from "@/apps/montagem/pages/app-marketing/comum";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import { e, useEffect, useState } from "@/shared/react";

var ST_ENVIO = [["NA_FILA", "Na fila"], ["PROCESSANDO", "Processando"], ["CONCLUIDO", "Concluído"], ["CONCLUIDO_COM_FALHAS", "Concluído com falhas"], ["FALHO", "Falhou"], ["CANCELADO", "Cancelado"]];
var ST_AG = [["PENDENTE", "Pendente"], ["ATIVO", "Ativo"], ["CONCLUIDO", "Concluído"], ["CANCELADO", "Cancelado"], ["FALHO", "Falhou"]];
var FREQ = [["DIARIA", "Diária"], ["SEMANAL", "Semanal"], ["MENSAL", "Mensal"], ["SEMANAL_DIAS", "Em dias da semana"]];
var DIAS = [["0", "Domingo"], ["1", "Segunda"], ["2", "Terça"], ["3", "Quarta"], ["4", "Quinta"], ["5", "Sexta"], ["6", "Sábado"]];
var DIAS_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
var FIM_ENVIO = ["CONCLUIDO", "CONCLUIDO_COM_FALHAS", "FALHO", "CANCELADO"], FIM_AG = ["CONCLUIDO", "CANCELADO", "FALHO"];
var nome = function(lista, v){ var x = lista.filter(function(i){ return i[0]===v; })[0]; return x ? x[1] : (v || "—"); };
var SEL_AZUL = "h-7 cursor-pointer rounded-md border border-white/30 bg-white/20 px-1.5 text-center text-[13px] text-white outline-none [text-align-last:center] hover:bg-white/30 focus-visible:ring-2 focus-visible:ring-white";
var publico = function(d){ return !d || !d.length ? "Todas" : d.length===1 ? "1 revendedora" : d.length+" revendedoras"; };
var corSit = function(s){ return s==="CONCLUIDO" ? "text-success" : s==="FALHO" ? "text-destructive" : s==="CONCLUIDO_COM_FALHAS" ? "text-warning" : ""; };
var horaDe = function(iso){ var c = isoParaCampo(iso); return c ? c.slice(11, 16) : ""; };
function repeticao(a){
  var fim = !a.termino || a.termino.tipo==="INDEFINIDO" ? "sem término" : a.termino.tipo==="POR_OCORRENCIAS" ? "após "+a.termino.total+" envios" : "por "+a.termino.totalSemanas+(a.termino.totalSemanas===1 ? " semana" : " semanas");
  if(a.modo==="UNICO") return "Uma vez";
  if(a.frequencia==="SEMANAL_DIAS") return (a.diasSemana || []).map(function(d){ return DIAS_CURTO[d]; }).join(", ")+" às "+horaDe(a.primeiraOcorrencia)+" · "+fim;
  return nome(FREQ, a.frequencia)+" · "+fim;
}

// escolher revendedoras pelo nome, e-mail ou telefone (busca no app); a lista escolhida aparece embaixo, com o botão Tirar
function SeletorRevendedoras(p){
  var sb = useState(""), busca = sb[0], setBusca = sb[1], sr = useState(null), res = sr[0], setRes = sr[1];
  useEffect(function(){
    var b = busca.trim(); if(!b){ setRes(null); return undefined; }
    var t = setTimeout(function(){ setRes("buscando"); api("GET", "/notificacoes/revendedoras?pageSize=20&busca="+encodeURIComponent(b)).then(function(j){ setRes((j && j.items) || []); }, function(){ setRes([]); }); }, 300);
    return function(){ clearTimeout(t); };
  }, [busca, setRes]);
  var ids = p.valor.map(function(x){ return x.id; });
  var achadas = Array.isArray(res) ? res.filter(function(r){ return ids.indexOf(r.id) < 0; }) : [];
  return e("div",{className:"flex flex-col gap-1.5"},
    e(Campo,{t:"Buscar revendedora", id:"nt-busca", value:busca, ph:"Nome, e-mail ou telefone", onChange:setBusca}),
    res==="buscando" && e("p",{className:"text-center text-[13px] text-foreground"}, "Buscando..."),
    Array.isArray(res) && !achadas.length && e("p",{className:"text-center text-[13px] text-foreground"}, "Nenhuma revendedora encontrada."),
    achadas.length>0 && e("div",{className:"flex max-h-40 flex-col overflow-y-auto rounded-md border border-border"}, achadas.map(function(r){
      return e("button",{key:r.id, type:"button", onClick:function(){ p.onChange(p.valor.concat([{id:r.id, nome:r.nome, semAparelho:!r.temDispositivo}])); setBusca(""); },
        className:"border-b border-border px-2 py-1 text-center text-[13px] text-foreground hover:bg-white/10"}, r.nome+(r.email ? " · "+r.email : "")+(r.temDispositivo ? "" : " · sem o app no celular")); })),
    p.valor.length>0 && e("div",{className:"flex flex-col rounded-md border border-border"}, p.valor.map(function(r){
      return e("div",{key:r.id, className:"flex items-center justify-between gap-2 border-b border-border px-2 py-0.5 text-[13px] text-foreground"},
        e("span",null, r.nome+(r.semAparelho ? " (sem o app no celular)" : "")), e("button",{type:"button", onClick:function(){ p.onChange(p.valor.filter(function(x){ return x.id!==r.id; })); }, className:"h-6 rounded border border-border px-2 text-[11px] hover:bg-white/10"}, "Tirar")); })));
}

// formulário da notificação: nova (enviar agora ou agendar) ou edição de um agendamento (tipo e ação ficam como estão, igual ao admin antigo)
function JanelaNotificacao(p){
  var a = p.agendamento, rotas = useRotasApp();
  var acaoIni = a && a.acao ? a.acao : null;
  var sf = useState({titulo:a ? a.titulo : "", mensagem:a ? a.mensagem : "", acao:acaoIni ? acaoIni.tipo : "nenhuma", tela:acaoIni && acaoIni.tipo==="deep_link" ? acaoIni.valor : "", url:acaoIni && acaoIni.tipo==="url" ? acaoIni.valor : "",
    publico:a && a.destinatarios && a.destinatarios.length ? "lista" : "todas", lista:(a && a.destinatarios) || [], quando:a ? "agendar" : "agora",
    data:a ? isoParaCampo(a.primeiraOcorrencia) : "", modo:a ? a.modo : "UNICO", frequencia:(a && a.frequencia) || "", dias:((a && a.diasSemana) || []).map(String),
    termino:a && a.termino ? a.termino.tipo : "INDEFINIDO", total:a && a.termino && a.termino.total ? String(a.termino.total) : "1", semanas:a && a.termino && a.termino.totalSemanas ? String(a.termino.totalSemanas) : "4"}), f = sf[0];
  var se = useState(""), erro = se[0], setErro = se[1], so = useState(false), ocupado = so[0], setOcupado = so[1];
  var set = function(k, v){ sf[1](function(x){ var n = Object.assign({}, x); n[k] = v; return n; }); };
  var editar = !!a;
  var montar = function(){
    var t = f.titulo.trim(), m = f.mensagem.trim();
    if(!t) return "Informe o título."; if(!m) return "Informe a mensagem.";
    if(!editar && f.acao==="deep_link" && !f.tela) return "Escolha a tela do app.";
    if(!editar && f.acao==="url" && !/^https:\/\/\S+$/i.test(f.url.trim())) return "O link precisa começar com https://";
    if(f.publico==="lista" && !f.lista.length) return "Escolha pelo menos uma revendedora.";
    var corpo = {titulo:t, mensagem:m, acao:editar ? acaoIni : f.acao==="nenhuma" ? null : {tipo:f.acao, valor:f.acao==="url" ? f.url.trim() : f.tela},
      destinatarios:f.publico==="lista" ? f.lista.map(function(r){ return {id:r.id, nome:r.nome}; }) : null};
    if(f.quando==="agora") return corpo;
    var mesmaData = editar && f.data===isoParaCampo(a.primeiraOcorrencia);   // data não mexida na edição: vai a original (o backend só confere de novo quando ela muda)
    var iso = mesmaData ? a.primeiraOcorrencia : campoParaIso(f.data); if(!iso) return "Informe a data e a hora do envio.";
    var rec = f.modo==="RECORRENTE";
    if(rec && !f.frequencia) return "Escolha a frequência.";
    if(rec && f.frequencia==="SEMANAL_DIAS" && !f.dias.length) return "Escolha pelo menos um dia da semana.";
    if(!mesmaData && !(rec && f.frequencia==="SEMANAL_DIAS") && new Date(iso).getTime() <= Date.now()) return "A data e a hora precisam estar no futuro.";
    var tot = parseInt(f.total, 10), sem = parseInt(f.semanas, 10);
    if(rec && f.termino==="POR_OCORRENCIAS" && !(tot >= 1)) return "Informe quantos envios (1 ou mais).";
    if(rec && f.termino==="POR_SEMANAS" && !(sem >= 1)) return "Informe quantas semanas (1 ou mais).";
    return Object.assign(corpo, {modo:f.modo, primeiraOcorrencia:iso, frequencia:rec ? f.frequencia : null,
      diasSemana:rec && f.frequencia==="SEMANAL_DIAS" ? f.dias.map(Number).sort() : null,
      termino:!rec || f.termino==="INDEFINIDO" ? {tipo:"INDEFINIDO"} : f.termino==="POR_OCORRENCIAS" ? {tipo:"POR_OCORRENCIAS", total:tot} : {tipo:"POR_SEMANAS", totalSemanas:sem}});
  };
  var confirmar = async function(){
    var corpo = montar(); if(typeof corpo==="string"){ setErro(corpo); return; }
    setErro(""); setOcupado(true);
    try {
      if(!editar){
        var ids = corpo.destinatarios ? "?ids="+corpo.destinatarios.map(function(d){ return d.id; }).join(",") : "";
        var aud = await api("GET", "/notificacoes/audiencia"+ids).catch(function(){ return null; });
        if(!aud){ setErro("Não consegui calcular quantos celulares vão receber. Tente de novo em instantes."); setOcupado(false); return; }
        var quem = corpo.destinatarios ? corpo.destinatarios.length+(corpo.destinatarios.length===1 ? " revendedora" : " revendedoras") : "todas as revendedoras";
        var quando = f.quando==="agora" ? "AGORA (não dá para desfazer depois de enviada)" : "em "+dataHora(corpo.primeiraOcorrencia)+(corpo.modo==="RECORRENTE" ? " e depois "+repeticao(Object.assign({}, corpo, {termino:corpo.termino})).toLowerCase() : "");
        if(!window.confirm("Confirmar a notificação \""+corpo.titulo+"\"?\n\nPara: "+quem+" (cerca de "+aud.dispositivosEstimados+" celulares"+(aud.dispositivosEstimados===0 ? ": ninguém vai receber" : "")+")\nQuando: "+quando)){ setOcupado(false); return; }
      }
      if(editar) await api("PUT", "/notificacoes/agendamentos/"+a.id, corpo);
      else if(f.quando==="agora") await api("POST", "/notificacoes/envios", corpo);
      else await api("POST", "/notificacoes/agendamentos", corpo);
      p.aoSalvar(editar || f.quando==="agendar" ? "agendamentos" : "envios"); p.fechar();
    } catch(x){ setErro(x.message); setOcupado(false); }
  };
  var cancelar = function(){ if(!window.confirm(a.modo==="RECORRENTE" ? "Cancelar o agendamento? Nenhum envio futuro sai. Os já enviados continuam no histórico." : "Cancelar o agendamento? A notificação não será enviada.")) return;
    setOcupado(true); api("POST", "/notificacoes/agendamentos/"+a.id+"/cancelar", {}).then(function(){ p.aoSalvar("agendamentos"); p.fechar(); }, function(x){ setErro(x.message); setOcupado(false); }); };
  var conteudo = e("div",{key:"c", className:"flex flex-col gap-2"},
    e(Campo,{t:"Título", id:"nt-titulo", value:f.titulo, max:65, ph:"Ex.: Leilão começa hoje!", onChange:function(v){ set("titulo", v); }}),
    e(Texto,{t:"Mensagem", id:"nt-msg", value:f.mensagem, max:240, linhas:3, ph:"Ex.: Participe a partir das 19h.", onChange:function(v){ set("mensagem", v); }}),
    editar ? e("p",{className:"text-center text-[13px] text-foreground"}, "Ao tocar: "+(!acaoIni ? "abre o app" : acaoIni.tipo==="deep_link" ? "abre "+rotuloRota(rotas, acaoIni.valor) : "abre "+acaoIni.valor))
      : e(CampoSel,{t:"Ao tocar na notificação", id:"nt-acao", value:f.acao, opcoes:[["nenhuma", "Abrir o app"], ["deep_link", "Abrir uma tela do app"], ["url", "Abrir um link"]], onChange:function(v){ set("acao", v); }}),
    !editar && f.acao==="deep_link" && e(CampoSel,{t:"Tela do app", id:"nt-tela", value:f.tela, opcoes:[["", "Escolha a tela"]].concat(rotas.map(function(r){ return [r.valor, r.rotulo]; })), onChange:function(v){ set("tela", v); }}),
    !editar && f.acao==="url" && e(Campo,{t:"Link (com https://)", id:"nt-url", value:f.url, max:500, ph:"https://", onChange:function(v){ set("url", v); }}),
    e(CampoSel,{t:"Para quem", id:"nt-pub", value:f.publico, opcoes:[["todas", "Todas as revendedoras"], ["lista", "Revendedoras escolhidas"]], onChange:function(v){ set("publico", v); }}),
    f.publico==="lista" && e(SeletorRevendedoras,{valor:f.lista, onChange:function(v){ set("lista", v); }}));
  var rec = f.modo==="RECORRENTE";
  var quando = e("div",{key:"q", className:"flex flex-col gap-2"},
    !editar && e(CampoSel,{t:"Quando enviar", id:"nt-quando", value:f.quando, opcoes:[["agora", "Enviar agora"], ["agendar", "Agendar"]], onChange:function(v){ set("quando", v); }}),
    f.quando==="agendar" && e(Campo,{t:editar ? "Primeiro envio (horário de Brasília)" : "Data e hora (horário de Brasília)", id:"nt-data", tipo:"datetime-local", value:f.data, onChange:function(v){ set("data", v); }}),
    f.quando==="agendar" && !editar && e(CampoSel,{t:"Repetição", id:"nt-modo", value:f.modo, opcoes:[["UNICO", "Uma vez só"], ["RECORRENTE", "Repetir"]], onChange:function(v){ set("modo", v); }}),
    f.quando==="agendar" && rec && e(CampoSel,{t:"Frequência", id:"nt-freq", value:f.frequencia, opcoes:[["", "Escolha"]].concat(FREQ), onChange:function(v){ set("frequencia", v); }}),
    f.quando==="agendar" && rec && f.frequencia==="SEMANAL_DIAS" && e("div",null, e(Rotulo,{t:"Dias da semana", id:"nt-dias"}), e(MenuMulti,{t:"Dias da semana", opcoes:DIAS, valor:f.dias, onChange:function(v){ set("dias", v); }, plural:"dias", vazio:"Nenhum"})),
    f.quando==="agendar" && rec && e(CampoSel,{t:"Término", id:"nt-fim", value:f.termino, opcoes:[["INDEFINIDO", "Sem data para terminar"], ["POR_OCORRENCIAS", "Depois de um número de envios"], ["POR_SEMANAS", "Por um número de semanas"]], onChange:function(v){ set("termino", v); }}),
    f.quando==="agendar" && rec && f.termino==="POR_OCORRENCIAS" && e(Campo,{t:"Número de envios", id:"nt-tot", tipo:"number", min:1, value:f.total, onChange:function(v){ set("total", v); }}),
    f.quando==="agendar" && rec && f.termino==="POR_SEMANAS" && e(Campo,{t:"Número de semanas (a partir do primeiro envio)", id:"nt-sem", tipo:"number", min:1, value:f.semanas, onChange:function(v){ set("semanas", v); }}),
    editar && e("p",{className:"text-center text-[13px] text-foreground"}, repeticao(a)+" · já enviados: "+a.ocorrenciasRealizadas+". As mudanças valem para os próximos envios."));
  return e(Janela,{t:editar ? "Editar agendamento" : "Nova notificação", sub:editar ? nome(ST_AG, a.status) : "Chega no celular das revendedoras que têm o app", fechar:p.fechar, colunas:[conteudo, quando],
    rodape:[e(Erro,{key:"e"}, erro), editar && e(Botao,{key:"x", desabilitado:ocupado, onClick:cancelar}, "Cancelar agendamento"), e(Botao,{key:"f", desabilitado:ocupado, onClick:p.fechar}, "Fechar"),
      e(Botao,{key:"s", principal:true, desabilitado:ocupado, onClick:confirmar}, ocupado ? "Aguarde..." : editar ? "Salvar" : f.quando==="agora" ? "Enviar agora" : "Agendar")]});
}

// detalhe de um envio: entrega, motivos de falha, reenviar e cancelar
function JanelaEnvio(p){
  var sv = useState(p.envio), v = sv[0], setV = sv[1], se = useState(""), erro = se[0], setErro = se[1], so = useState(false), ocupado = so[0], setOcupado = so[1], rotas = useRotasApp();
  var atualizar = function(){ api("GET", "/notificacoes/envios/"+p.envio.id).then(setV, function(x){ setErro(x.message); }); };
  useEffect(atualizar, []);   // eslint-disable-line react-hooks/exhaustive-deps -- busca a entrega atualizada ao abrir; o botão Atualizar busca de novo
  var acao = function(caminho, metodo, msg, depois){ if(msg && !window.confirm(msg)) return; setErro(""); setOcupado(true);
    api(metodo, "/notificacoes/envios/"+v.id+caminho, metodo==="POST" ? {} : undefined).then(function(x){ setOcupado(false); p.aoMudar(); if(depois) depois(); else if(x && x.id) setV(x); }, function(x){ setErro(x.message); setOcupado(false); }); };
  var fim = FIM_ENVIO.indexOf(v.status) >= 0, ent = v.entrega;
  var info = e("div",{key:"i", className:"flex flex-col gap-1 text-center text-[13px] text-foreground"},
    e("p",{className:"font-semibold"}, v.titulo), e("p",{className:"whitespace-pre-line"}, v.mensagem),
    e("p",null, "Ao tocar: "+(!v.acao ? "abre o app" : v.acao.tipo==="deep_link" ? "abre "+rotuloRota(rotas, v.acao.valor) : "abre "+v.acao.valor)),
    e("p",null, "Para: "+(v.destinatarios && v.destinatarios.length ? v.destinatarios.map(function(d){ return d.nome; }).join(", ") : "todas as revendedoras")),
    e("p",null, (v.tipo==="AGENDADO" ? "Agendada" : "Enviada na hora")+" · "+dataHora(v.disparadoEm)+" · por "+((v.criadoPor && v.criadoPor.nome) || "—")),
    v.motivoFalha && e(Erro,null, v.motivoFalha));
  var linhas = [{id:"e", k:"Celulares que podiam receber", v:ent ? ent.elegiveis : "—"}, {id:"a", k:"Aceitos pelo serviço de envio", v:ent ? ent.aceitos : "—"}, {id:"c", k:"Entregues (confirmados)", v:ent ? ent.confirmados : "—"}, {id:"f", k:"Falhas", v:ent ? ent.falhas : "—"}]
    .concat((v.motivosFalha || []).map(function(m){ return {id:"m"+m.codigo, k:m.rotulo+(m.recuperavel ? " (reenviar pode resolver)" : " (reenviar não resolve)"), v:m.quantidade}; }));
  var entrega = e("div",{key:"t"}, e(TabelaPlanilha,{cols:[{k:"k", t:"Entrega", semFiltro:true}, {k:"v", t:"Quantidade", semFiltro:true}], linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true}));
  return e(Janela,{t:"Envio · "+nome(ST_ENVIO, v.status), fechar:p.fechar, colunas:[info, entrega],
    rodape:[e(Erro,{key:"e"}, erro),
      fim && e(Botao,{key:"x", desabilitado:ocupado, onClick:function(){ acao("", "DELETE", "Excluir este envio do histórico? As notificações já entregues não mudam.", p.fechar); }}, "Excluir do histórico"),
      !fim && !v.canceladoEm && e(Botao,{key:"c", desabilitado:ocupado, onClick:function(){ acao("/cancelar", "POST", "Interromper este envio? Quem já recebeu continua com a notificação."); }}, "Cancelar envio"),
      v.falhasRecuperaveis>0 && e(Botao,{key:"r", desabilitado:ocupado, onClick:function(){ acao("/reenviar", "POST", "Reenviar para os "+v.falhasRecuperaveis+" celulares com falha que podem receber?"); }}, "Reenviar falhas"),
      e(Botao,{key:"a", desabilitado:ocupado, onClick:atualizar}, "Atualizar"), e(Botao,{key:"f", principal:true, onClick:p.fechar}, "Fechar")]});
}

function AbaNotificacoesApp(){
  var sv = useState("envios"), visao = sv[0], setVisao = sv[1], sd = useState({envios:null, agendamentos:null}), dados = sd[0], setDados = sd[1];
  var sq = useState({envios:100, agendamentos:100}), qtd = sq[0], setQtd = sq[1], st = useState({}), total = st[0], setTotal = st[1];
  var se = useState(""), erro = se[0], setErro = se[1], sj = useState(null), jan = sj[0], setJan = sj[1];
  var carregar = function(qual, n){
    var q = qual || visao, tam = n || qtd[q];
    api("GET", "/notificacoes/"+q+"?page=1&pageSize="+Math.min(100, tam)).then(function(j){
      var itens = (j && j.items) || [];
      var extra = tam > 100 ? Promise.all(Array.from({length:Math.ceil(tam/100)-1}, function(_, i){ return api("GET", "/notificacoes/"+q+"?page="+(i+2)+"&pageSize=100").then(function(x){ return (x && x.items) || []; }); })) : Promise.resolve([]);
      return extra.then(function(mais){ var tudo = itens.concat.apply(itens, mais); setDados(function(d){ var o = Object.assign({}, d); o[q] = tudo; return o; }); setTotal(function(t){ var o = Object.assign({}, t); o[q] = j.total; return o; }); setErro(""); });
    }).catch(function(x){ setErro(x.message); });
  };
  useAoAbrirEVoltar(function(){ carregar(visao); }, [visao]);
  var lista = dados[visao];
  var colsEnvios = [{k:"titulo", t:"Título"}, {k:"mensagem", t:"Mensagem"}, {k:"quando", t:"Enviada em"}, {k:"origem", t:"Origem"}, {k:"publico", t:"Público"},
    {k:"situacao", t:"Situação", cor:function(l){ return corSit(l.item.status); }}, {k:"entregues", t:"Entregues"}];
  var colsAg = [{k:"titulo", t:"Título"}, {k:"mensagem", t:"Mensagem"}, {k:"proximo", t:"Próximo envio"}, {k:"repeticao", t:"Repetição"}, {k:"publico", t:"Público"}, {k:"enviados", t:"Enviados"},
    {k:"situacao", t:"Situação", cor:function(l){ return l.item.status==="ATIVO" ? "text-success" : l.item.status==="FALHO" ? "text-destructive" : ""; }}];
  var linhas = (lista || []).map(function(x){
    if(visao==="envios") return {id:x.id, titulo:x.titulo, mensagem:x.mensagem, quando:dataHora(x.disparadoEm), origem:x.tipo==="AGENDADO" ? "Agendada" : "Na hora", publico:publico(x.destinatarios),
      situacao:nome(ST_ENVIO, x.status), entregues:x.entrega ? x.entrega.confirmados+" de "+x.entrega.elegiveis : "—", item:x};
    return {id:x.id, titulo:x.titulo, mensagem:x.mensagem, proximo:x.proximaOcorrencia ? dataHora(x.proximaOcorrencia) : "—", repeticao:repeticao(x), publico:publico(x.destinatarios),
      enviados:x.termino && x.termino.tipo==="POR_OCORRENCIAS" ? x.ocorrenciasRealizadas+" de "+x.termino.total : String(x.ocorrenciasRealizadas), situacao:nome(ST_AG, x.status), item:x};
  });
  var clicar = function(l){
    if(visao==="envios") return setJan({tipo:"envio", item:l.item});
    if(FIM_AG.indexOf(l.item.status) < 0) return setJan({tipo:"editar", item:l.item});
    if(window.confirm("Agendamento "+nome(ST_AG, l.item.status).toLowerCase()+". Excluir da lista? As notificações já enviadas continuam no histórico."))
      api("DELETE", "/notificacoes/agendamentos/"+l.item.id).then(function(){ carregar("agendamentos"); }, function(x){ setErro(x.message); });
  };
  var aoSalvar = function(qual){ if(qual!==visao) setVisao(qual); else carregar(qual); };
  var tem = total[visao], mostrando = (lista || []).length;
  return e("div",{className:PADRAO_BLOCOS+" -mx-4 -mt-5 flex flex-col gap-2.5 md:-mx-5"},
    e(BlocoPainel,{titulo:"Notificações do app", compacto:true},
      e("div",{className:"flex flex-wrap items-center gap-x-3 gap-y-1 border-b-2 border-[var(--bloco-titulo)] bg-[var(--bloco-titulo)] px-2 py-1"},
        e("select",{value:visao, "aria-label":"Visão", onChange:function(ev){ setVisao(ev.target.value); }, className:SEL_AZUL+" w-48"},
          [["envios", "Histórico de envios"], ["agendamentos", "Agendamentos"]].map(function(x){ return e("option",{key:x[0], value:x[0], className:"bg-card"}, x[1]); })),
        tem!=null && e("span",{className:"text-[13px] font-semibold text-white"}, mostrando+" de "+tem),
        tem!=null && mostrando < tem && e(Botao,{onClick:function(){ var n = qtd[visao]+100; setQtd(Object.assign({}, qtd, (function(){ var o = {}; o[visao] = n; return o; })())); carregar(visao, n); }}, "Carregar mais 100"),
        e("span",{className:"flex-1"}), e(Botao,{principal:true, onClick:function(){ setJan({tipo:"nova"}); }}, "Nova notificação")),
      erro && e("div",{className:"p-2"}, e(Erro,null, erro)),
      lista===null && !erro ? e(Vazio,null, "Carregando...") :
        e(TabelaPlanilha,{key:visao, cols:visao==="envios" ? colsEnvios : colsAg, linhas:linhas, chave:"id", grade:true, semMao:true, semContagem:true, alturaMax:"calc(100vh - 9rem)", aoClicar:clicar,
          vazio:visao==="envios" ? "Nenhuma notificação enviada." : "Nenhum agendamento."})),
    jan && jan.tipo==="nova" && e(JanelaNotificacao,{fechar:function(){ setJan(null); }, aoSalvar:aoSalvar}),
    jan && jan.tipo==="editar" && e(JanelaNotificacao,{key:jan.item.id, agendamento:jan.item, fechar:function(){ setJan(null); }, aoSalvar:aoSalvar}),
    jan && jan.tipo==="envio" && e(JanelaEnvio,{key:jan.item.id, envio:jan.item, fechar:function(){ setJan(null); }, aoMudar:function(){ carregar("envios"); }}));
}

export { AbaNotificacoesApp };
