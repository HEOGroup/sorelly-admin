// Sorelly Admin · montagem — components/consolidado-fluxo.js
// FLUXO DE RESPONSABILIDADES NA FICHA DO ACERTO (22/12/2026, Marcus). Só desenha: as regras moram em domain/fluxo-acerto.js e o servidor as repete (src/server/trava-fluxo.js).
//   BlocoControle     uma linha por etapa (situação, responsável, data, ação), quem age agora e as pendências
//   JanelaTransferir  passa a etapa para outra pessoa, com motivo
//   JanelaSaida       fechar a ficha com a etapa aberta: continuar, pausar ou transferir (Próximo mês pede justificativa)
//   JanelaConsulta    modo consulta de quem ainda não iniciou: sem valores e sem lista de peças
//   BlocoHistorico    quem fez o quê
//   LancamentoProx    condicional nova do Próximo mês: consultar, comparar, confirmar, preparar
//   BlocoComissao     leitura do motor oficial de Comissões, só para quem pode ver
import { BlocoPainel, PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
import { Bloco, Botao, CAMPO, GradeFicha, GradeRodape, LINHA, MSG, ParCad, ParFin } from "@/apps/montagem/components/ficha-base";
import { analisar, fmtDataBR, itensComissao, resumoSituacao } from "@/apps/montagem/domain/comissoes";
import { ACOES, MOTIVOS_PAUSA, MOTIVOS_PROX, NOMES, PARADA_MIN, SETOR, donoDaEtapa, duracaoTxt, podeAssumir, situacaoPosse } from "@/apps/montagem/domain/fluxo-acerto";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { estadoModulo } from "@/apps/montagem/lib/sync-modulos";
import { BKC as BK } from "@/apps/montagem/lib/format";
import { nomePropio } from "@/apps/montagem/lib/nome-conta";
import { e, useEffect, useState } from "@/shared/react";

var hmd = function(ts){ return new Date(ts).toLocaleDateString("pt-BR",{day:"2-digit", month:"2-digit"}); };
var hm = function(ts){ return new Date(ts).toLocaleTimeString("pt-BR",{hour:"2-digit", minute:"2-digit"}); };
var soDia = function(t){ return /^\d{4}-\d{2}-\d{2}$/.test(String(t||"")); };
var quando = function(ts){ return !ts ? "—" : soDia(ts) ? String(ts).slice(8,10)+"/"+String(ts).slice(5,7) : hmd(ts)+" "+hm(ts); };
var nome = function(t){ return nomePropio(t||""); };
// "Maria Vitoria Krefta da Silva" (nome inteiro da DevMaster) vira "Maria Vitoria", como a equipe é chamada; o nome inteiro fica na dica
export function doisNomes(t){ var n = String(t||"").trim().split(/\s+/); return n.length<3 ? n.join(" ") : n.slice(0, /^(de|da|do|das|dos)$/i.test(n[1]) ? 3 : 2).join(" "); }
var pessoa = function(t){ var n = nome(t), c = doisNomes(n); return c===n ? n : e("span",{title:n}, c); };
var cent = function(c){ return c==null ? "—" : BK(c/100); };
var COR = {feito:"text-success", andamento:"text-sky-200", pausada:"text-warning", pendente:"", espera:"text-[#AAB6C7]", na:"text-[#AAB6C7]", divergente:"text-destructive"};
var COLS_CT = "minmax(min-content,20fr) minmax(min-content,25fr) minmax(min-content,18fr) minmax(min-content,20fr) minmax(min-content,17fr)";
export var btC = function(rot, o){ return e("div",{className:"flex w-full items-center justify-center"}, e("button",{type:"button", onClick:o.onClick, disabled:o.desab, title:o.dica || rot, "aria-label":rot, className:"inline-flex h-5 items-center justify-center whitespace-nowrap rounded-[3px] border px-1.5 text-[10px] font-medium leading-none "+(o.princ ? "border-[#C9A13B]/70 bg-[#C9A13B]/[.08] text-[#F0DFB7] hover:bg-[#C9A13B]/20" : "border-white/[.38] bg-transparent text-white/85 hover:bg-white/10")+(o.desab ? " opacity-50" : "")}, rot)); };

// texto curto da situação de cada etapa
function situacao(x, ck){
  var t = x.est;
  if(t==="na") return x.k==="fin" ? "Sem pagamento" : x.k==="fat" ? "Sem venda" : x.k==="pecas" ? "Não exigida" : "Não se aplica";
  if(t==="andamento") return x.k==="pecas" ? (ck ? ck.total.conferido+"/"+ck.total.esperado : "Em andamento") : x.k==="fin" ? "Parcial" : "Em andamento";
  if(t==="pausada") return "Pausada";
  if(t==="divergente") return x.k==="bip" ? "Desfeito" : x.k==="pecas" ? "Conferir de novo" : "Divergente";
  if(t==="feito") return {receb:"Recebido", conf:"Conferido", bip:x.origem==="automatica" ? "Retorno concluído" : "Bipado", pecas:"Conferidas", prox:"Condicional correta", fat:"Faturado", fin:"Conciliado"}[x.k] || "Feito";
  return t==="espera" ? "Aguardando" : {receb:"Não registrado", prox:"Sem condicional", fin:"A conciliar", pecas:ck ? ck.total.conferido+"/"+ck.total.esperado : "Não iniciada", fat:"Não faturado"}[x.k] || "Não iniciada";
}

// p = {f, rec, ck, usuario, sup, pode:{conf, bip, fat}, acao(k, a), terminar(k), transferir(k), pausar(k), faturar, irProx, confDesfaz, msg}
// desfazer: só quem concluiu ou a supervisão (a mesma regra da trava do servidor). Registro antigo sem autor continua com o setor
var podeDesfazer = function(p, autor){ return !!p.sup || autor==null || String(autor)===String(p.usuario); };
// a ação que cabe agora em cada etapa (a mesma regra na tabela e na barra de baixo). bt(texto, opções) desenha o botão
function acaoDaEtapa(p, x, bt, agora){
  var rec = p.rec;
  var k = x.k;
  if(k==="receb") return x.est==="pendente" && p.pode.conf ? bt("Registrar", {onClick:function(){ p.acao("receb", "recebeu"); }, dica:"Registrar que o kit chegou na empresa"}) : "—";
  if(k==="conf" || k==="bip"){
    var d = donoDaEtapa(rec, k), sit = situacaoPosse(d, p.usuario, agora), pode = p.pode[k], semP = k==="conf" ? "Só o agendamento e a supervisão conferem" : "Só quem bipa o retorno registra a bipagem";
    if(x.est==="feito") return k==="bip" && x.origem==="automatica" ? "DevMaster" : x.origem==="automatica" || !podeDesfazer(p, k==="conf" ? rec.por : rec.bip && rec.bip.porId) ? "—" : bt("Desfazer", {desab:!pode, dica:pode ? "Desfazer "+NOMES[k].toLowerCase() : semP, onClick:function(){ p.terminar(k); }});
    if(!d) return bt("Iniciar", {princ:true, desab:!pode || (k==="bip" && x.est==="espera"), dica:!pode ? semP : k==="bip" && x.est==="espera" ? "Termine a conferência antes" : "Iniciar "+NOMES[k].toLowerCase(), onClick:function(){ p.acao(k, "iniciou"); }});
    if(sit==="minha") return bt("Concluir", {princ:true, desab:k==="bip" && !!p.bipTrava, dica:k==="bip" && p.bipTrava ? p.bipTrava : "Concluir "+NOMES[k].toLowerCase(), onClick:function(){ p.terminar(k); }});
    if(pode && podeAssumir(d, p.usuario, agora, p.sup)) return bt(String(d.porId)===String(p.usuario) ? "Retomar" : "Assumir", {princ:sit!=="ocupada", onClick:function(){ p.acao(k, "assumiu"); }, dica:sit==="parada" ? "Sem registro há mais de "+PARADA_MIN+" minutos" : ""});
    return "—"; }
  if(k==="prox") return (x.est==="pendente" || x.est==="divergente") ? bt("Vincular", {princ:true, onClick:p.irProx}) : "—";
  if(k==="fat"){
    if(rec.fat) return !podeDesfazer(p, rec.fat.porId) ? "—" : bt("Desfazer", {desab:!p.pode.fat, onClick:p.faturar});
    if(x.est==="feito") return x.nota ? "DevMaster" : "—";
    return x.est==="na" ? "—" : bt("Registrar", {desab:!p.pode.fat, onClick:p.faturar, dica:p.pode.fat ? "Registrar o faturamento à mão. A DevMaster registra sozinha quando a venda é faturada." : "Só o financeiro e a supervisão registram o faturamento"}); }
  return "—";
}
export function BlocoControle(p){
  var f = p.f, agora = Date.now(), linhas = [];
  var acao = function(x){ return acaoDaEtapa(p, x, btC, agora); };
  f.etapas.forEach(function(x){ if(x.k==="acerto") return;
    var dura = x.ini && x.fim && !soDia(x.fim) && x.ini!==x.fim ? duracaoTxt(x.ini, x.fim) : "", dica = [x.nota, dura && "Duração: "+dura, SETOR[x.k]].filter(Boolean).join(" · ");
    linhas.push([e("span",{className:"font-medium", title:SETOR[x.k]}, x.t), e("span",{className:COR[x.est]||"", title:dica}, situacao(x, p.ck)), x.quem ? pessoa(x.quem) : x.est==="feito" && x.origem==="automatica" ? "DevMaster" : "—", x.fim ? quando(x.fim) : x.ini ? quando(x.ini) : "—", acao(x)]); });
  return e(Bloco,{t:"Controle do atendimento"}, e(GradeFicha,{cols:COLS_CT, junto:true, quebra:true, cab:["Etapa", "Situação", "Responsável", "Data/hora", "Ação"], linhas:linhas}));
}
// BARRA DE AÇÃO (23/12/2026): sempre à vista no pé da ficha. À esquerda, de quem é a vez e há quanto tempo; no meio, o que falta; à direita, um botão principal (a próxima ação) e, para quem está executando, Pausar e Transferir.
var NOME_BT = {Iniciar:{conf:"Iniciar conferência", bip:"Iniciar bipagem"}, Concluir:{conf:"Concluir conferência", bip:"Concluir bipagem"}, Retomar:{conf:"Retomar conferência", bip:"Retomar bipagem"}, Assumir:{conf:"Assumir conferência", bip:"Assumir bipagem"}, Registrar:{receb:"Registrar chegada", fat:"Registrar faturamento"}, Vincular:{prox:"Vincular condicional"}};
var btBarra = function(t, o){ return e("button",{type:"button", onClick:o.onClick, disabled:o.desab, title:o.dica || t, "data-acao":o.princ ? "principal" : "outra", className:"inline-flex !h-6 items-center justify-center whitespace-nowrap rounded border px-3 text-[11px] font-medium "+(o.princ ? "border-[#E8B84B] bg-[#E8B84B] !text-[#172643] hover:bg-[#F0C865]" : "border-white/40 bg-white/10 text-white hover:bg-white/20")+(o.desab ? " cursor-not-allowed opacity-50" : "")}, t); };
// gravação que o servidor ainda não confirmou depois de falhar: quem está na ficha precisa saber (23/12/2026)
function useNaoSalvo(){
  var st = useState(false), ruim = st[0], poe = st[1];
  useEffect(function(){ var vivo = true, t = null, olha = function(){ if(!vivo) return; var m = estadoModulo("rpf"); poe(!!(m.tentativas || m.erroEnvio)); t = setTimeout(olha, 1500); }; olha(); return function(){ vivo = false; clearTimeout(t); }; }, []);
  return ruim;
}
export function BarraAcao(p){
  var naoSalvo = useNaoSalvo();
  var f = p.f, rec = p.rec, agora = Date.now(), ag = f.agora, et = ag && f.etapas.filter(function(x){ return x.k===ag.k; })[0];
  var dono = ag && (ag.k==="conf" || ag.k==="bip") ? donoDaEtapa(rec, ag.k) : null, sit = dono ? situacaoPosse(dono, p.usuario, agora) : "", minha = sit==="minha", outras = f.pend.filter(function(q){ return !ag || q.k!==ag.k; });
  var vez = !ag ? "Tudo concluído" : dono ? NOMES[ag.k]+" "+(sit==="pausada" ? "pausada"+(dono.pausa && dono.pausa.motivo ? " · "+dono.pausa.motivo : "")+" · estava com "+nome(dono.por) : "com "+(minha ? "você" : nome(dono.por)))+" · há "+duracaoTxt(sit==="pausada" ? dono.pausa.ts : dono.desde, agora) : ag.setor+" · "+ag.t+(f.paradoDesde ? " · parado há "+duracaoTxt(f.paradoDesde, agora) : "");
  // a frase da própria etapa só entra quando diz mais do que "Falta ..." (ex.: Faturado na DevMaster com conferência de peças pendente.)
  if(ag) outras = f.pend.filter(function(q){ return q.k===ag.k && !/^(Falta |Próximo mês: )/.test(q.txt); }).concat(outras);
  var txtFalta = outras.map(function(q){ return q.txt; }).join(" · ");
  var bt = et ? acaoDaEtapa(p, et, function(t, o){ return o.desab ? null : btBarra((NOME_BT[t] || {})[et.k] || t, Object.assign({}, o, {princ:t!=="Desfazer"})); }, agora) : null;
  if(ag && ag.k==="pecas" && p.pecas && p.pecas.pode) bt = rec.pecasFim ? btBarra("Reabrir peças", {princ:true, onClick:p.pecas.reabrir}) : p.pecas.pronto ? btBarra("Finalizar peças", {princ:true, onClick:p.pecas.fim}) : btBarra("Conferir peças", {princ:true, dica:"Abre a primeira aba com peça sem conferência", onClick:p.pecas.ir});
  return e("div",{role:"region", "aria-label":"Próxima ação", className:"flex min-h-[38px] items-center gap-3 border-t border-white/[.38] bg-[#1F3358] px-3"},
    e("span",{className:"flex shrink-0 items-center gap-2 whitespace-nowrap text-left"}, e("span",{className:"text-white/85"}, ag ? "Agora" : "Situação"), e("b",{className:"font-semibold "+(!ag ? "text-success" : sit==="pausada" ? "text-warning" : "text-white")}, vez)),
    naoSalvo && e("b",{role:"alert", className:"shrink-0 whitespace-nowrap font-semibold text-destructive"}, "Ainda não salvo. Tentando de novo."),
    e("span",{title:p.msg || txtFalta, className:"min-w-0 flex-1 text-left leading-tight text-warning"}, p.msg || (outras.length ? (function(){ var curto = outras.filter(function(q){ return /^(Falta |Próximo mês: espera)/.test(q.txt); }).map(function(q){ return NOMES[q.k]; }).filter(function(x, i, a){ return x && a.indexOf(x)===i; }), longo = outras.filter(function(q){ return !/^(Falta |Próximo mês: espera)/.test(q.txt); }).map(function(q){ return q.txt.replace(/\.$/, ""); });
      return longo.slice(0, 2).concat(curto.length ? ["Depois: "+curto.join(", ")] : []).join(" · "); })() : "")),
    e("span",{className:"flex shrink-0 items-center gap-2"},
      minha && btBarra("Pausar", {onClick:function(){ p.pausar(ag.k); }}), dono && (minha || p.sup) && btBarra("Transferir", {onClick:function(){ p.transferir(ag.k); }}), bt && bt!=="—" && typeof bt!=="string" ? bt : null));
}

// ---------- JANELAS ----------
export function JanelaFluxo(p){
  return e("div",{className:"fixed inset-0 z-[60] grid place-items-center bg-[#0b1530]/85 p-2"},
    e("div",{role:"dialog", "aria-modal":"true", "aria-label":p.t, style:{"--bloco-titulo":"#2D5190"}, className:"max-h-[96vh] w-full overflow-y-auto [&_*]:!normal-case text-[11px] text-[#E5EAF1] "+(p.larga==="tela" ? "max-w-[97vw] " : p.larga==="total" ? "max-w-[1180px] " : p.larga ? "max-w-2xl " : "max-w-md ")+PADRAO_BLOCOS},
      e(BlocoPainel,{titulo:p.t, dir:p.fechar && e("button",{type:"button", onClick:p.fechar, "aria-label":"Fechar", title:"Fechar", className:"grid size-6 place-items-center rounded hover:bg-white/20"}, "×")},
        e("div",{className:"border-x border-b border-white/[.38] bg-[#172643] text-[11px]"}, p.children))));
}
export var Sel = function(p){ return e("select",{value:p.valor, "aria-label":p.rotulo, onChange:function(ev){ p.aoMudar(ev.target.value); }, className:CAMPO+" cursor-pointer [color-scheme:dark]"}, p.ops.map(function(o){ return e("option",{key:o[0], value:o[0], className:"bg-[#1f3358]"}, o[1]); })); };
export var LinhaCampo = function(t, ctl){ return e("div",{key:t, className:"grid grid-cols-[40%_60%] items-center border-b border-white/[.18] bg-[#172643]"}, e("span",{className:"px-2 py-1 text-left text-[#B9C6D6]"}, t), e("div",{className:"px-2 py-1"}, ctl)); };
export var Pe = function(){ return e.apply(null, ["div", {className:"flex flex-wrap justify-center gap-2 px-2 py-2"}].concat([].slice.call(arguments))); };

export function JanelaTransferir(p){   // p = {k, dono, pessoas:[{id,nome}], fechar, confirmar(paraId, para, motivo)}
  var ps = useState(""), para = ps[0], setPara = ps[1], ms = useState(""), mot = ms[0], setMot = ms[1], alvo = p.pessoas.filter(function(x){ return String(x.id)===para; })[0];
  return e(JanelaFluxo,{t:"Transferir "+NOMES[p.k].toLowerCase(), fechar:p.fechar},
    e(ParCad,{t:"Está com", v:nome((p.dono||{}).por) || "—"}),
    LinhaCampo("Passar para", e(Sel,{rotulo:"Passar para", valor:para, aoMudar:setPara, ops:[["", "Escolha a pessoa"]].concat(p.pessoas.filter(function(x){ return !p.dono || String(x.id)!==String(p.dono.porId); }).map(function(x){ return [String(x.id), nome(x.nome)]; }))})),
    LinhaCampo("Motivo", e(Sel,{rotulo:"Motivo", valor:mot, aoMudar:setMot, ops:[["", "Escolha o motivo"]].concat(MOTIVOS_PAUSA.map(function(m){ return [m, m]; }))})),
    Pe(e(Botao,{onClick:p.fechar}, "Cancelar"), e(Botao,{principal:true, desabilitado:!alvo || !mot, onClick:function(){ p.confirmar(alvo.id, alvo.nome, mot); }}, "Transferir")));
}
// p = {k, prox:bool, falta:[txt], fechar (continua), pausar(motivo), transferir, justificar(motivo, obs)}
export function JanelaSaida(p){
  var ms = useState(p.prox ? "" : MOTIVOS_PAUSA[2]), mot = ms[0], setMot = ms[1], os = useState(""), obs = os[0], setObs = os[1];
  return e(JanelaFluxo,{t:NOMES[p.k]+" não foi concluída", fechar:p.fechar},
    p.falta.map(function(t, i){ return e("div",{key:i, className:MSG+" font-semibold text-warning"}, t); }),
    LinhaCampo(p.prox ? "Por que sair agora" : "Motivo da pausa", e(Sel,{rotulo:"Motivo", valor:mot, aoMudar:setMot, ops:[["", "Escolha o motivo"]].concat((p.prox ? MOTIVOS_PROX : MOTIVOS_PAUSA).map(function(m){ return [m, m]; }))})),
    p.prox && LinhaCampo("Observação", e("input",{value:obs, maxLength:120, "aria-label":"Observação", onChange:function(ev){ setObs(ev.target.value); }, className:CAMPO})),
    Pe(e(Botao,{principal:true, onClick:p.fechar}, "Continuar"), e(Botao,{onClick:p.transferir}, "Transferir"),
      e(Botao,{desabilitado:!mot, onClick:function(){ if(p.prox) p.justificar(mot, obs.trim()); else p.pausar(mot); }}, "Pausar e sair")));
}
// MODO CONSULTA (22/12/2026): quem vai executar e ainda não iniciou vê só isto. Sem valores e sem lista de peças.
export function JanelaConsulta(p){   // p = {l, f, fechar, iniciar, podeIniciar, rotuloIniciar}
  var r = p.l.r;
  return e(JanelaFluxo,{t:"Consulta do atendimento", fechar:p.fechar, larga:true},
    e(ParCad,{t:"Revendedora", v:nome(r.rev)}), e(ParCad,{t:"Representante", v:nome(r.rep)||"—"}), e(ParCad,{t:"Data", v:fmtDataBR(r.data)+(r.hora ? " "+r.hora : "")}), e(ParCad,{t:"Atendimento", v:p.l.status}),
    e(GradeFicha,{cols:"repeat(4,minmax(min-content,1fr))", cab:["Etapa", "Situação", "Responsável", "Data/hora"], linhas:p.f.etapas.filter(function(x){ return x.k!=="fin" && x.k!=="com"; }).map(function(x){ return [x.t, e("span",{className:COR[x.est]||"", title:x.nota}, situacao(x, null)), x.quem ? pessoa(x.quem) : "—", x.fim ? quando(x.fim) : x.ini ? quando(x.ini) : "—"]; })}),
    (p.f.info||[]).filter(function(t){ return /sem início registrado/.test(t); }).map(function(t){ return e("div",{key:t, className:MSG+" text-warning"}, t); }),
    p.f.pend.map(function(q){ return e("div",{key:q.k, className:MSG+" text-warning"}, q.txt); }),
    Pe(e(Botao,{onClick:p.fechar}, "Fechar"), p.podeIniciar && e(Botao,{principal:true, onClick:p.iniciar}, p.rotuloIniciar || "Iniciar conferência")));
}

// ---------- HISTÓRICO ----------
// Eventos gravados + o que veio de antes do histórico (as datas que a etapa já tinha). Conferências de peça seguidas da mesma pessoa viram uma linha só.
export function linhasHistorico(f, rec){
  var h = (rec.hist||[]).slice(), tem = {}, o = [];
  h.forEach(function(x){ if(x.a==="concluiu" || x.a==="recebeu" || x.a==="vinculou") tem[x.k] = 1; });
  f.etapas.forEach(function(x){ if(x.est==="feito" && !tem[x.k] && x.fim && x.k!=="acerto") o.push({ts:x.fim, k:x.k, a:"concluiu", por:x.quem || (x.origem==="automatica" ? "DevMaster" : ""), auto:x.origem==="automatica" && ["bip","prox","fat"].indexOf(x.k)>=0, motivo:x.nota}); });
  h.forEach(function(x){ var u = o[o.length-1]; if((x.a==="conferiu" || x.a==="desmarcou") && u && u.a===x.a && u.porId===x.porId && u.k===x.k){ u.n = (u.n||1)+1; u.ts = x.ts; } else o.push(Object.assign({}, x)); });
  return o.sort(function(a, b){ return new Date(b.ts).getTime()-new Date(a.ts).getTime(); });
}
export function BlocoHistorico(p){
  var l = linhasHistorico(p.f, p.rec);
  return e(Bloco,{t:"Histórico", cresce:p.cresce}, l.length===0 ? e("div",{className:MSG}, "Nada registrado ainda.") : e("div",{className:"max-h-[9rem] overflow-y-auto [scrollbar-width:none]"},
    e(GradeFicha,{cols:"minmax(min-content,22fr) minmax(min-content,22fr) minmax(min-content,34fr) minmax(min-content,22fr)", junto:true, quebra:true, cab:["Data/hora", "Etapa", "Registro", "Quem"], linhas:l.map(function(x){
      return [quando(x.ts), NOMES[x.k] || x.k, e("span",{title:x.motivo || ""}, x.auto ? (/sem início registrado/.test(x.motivo||"") ? "Retorno sem início no Admin" : "Reconhecido na DevMaster") : (ACOES[x.a] || x.a)+(x.n>1 ? " "+x.n+" peças" : x.a==="conferiu" || x.a==="desmarcou" ? " "+(String(x.cod||"").split("|")[1]||"") : x.a==="vinculou" && x.cod ? " "+x.cod : "")+(x.a==="transferiu" ? " para "+nome(x.para) : x.a==="assumiu" && x.de ? " de "+nome(x.de) : "")), x.por ? pessoa(x.por) : "—"]; })})));
}

// ---------- PRÓXIMO MÊS: CONSULTAR, COMPARAR, CONFIRMAR, PREPARAR ----------
var SIT_P = {igual:["Igual", "text-success"], valor:["Valor diferente", "text-destructive"], falta:["Falta na condicional", "text-destructive"], mais:["A mais na condicional", "text-destructive"], "sem-valor":["Valor não registrado", "text-warning"]};
// p = {r, rec, conc, esperado:[{codigo, valor(centavos)}]|null, codCliente, usuario, pode, receber(patch), preparar(prep), recarregar, aoSalvar}
export function LancamentoProx(p){
  var ns = useState(""), num = ns[0], setNum = ns[1], rs = useState(null), res = rs[0], setRes = rs[1], cs = useState(false), copiou = cs[0], setCopiou = cs[1];
  var r = p.r, rec = p.rec, cp = (p.conc && p.conc.prox) || null, vinc = rec.condNova && rec.condNova.numero ? rec.condNova : null, auto = !vinc && cp && cp.estado==="localizada";
  var consulta = function(){
    if(res && res.carregando) return;
    if(!apiAtiva()) return setRes({erro:"Sem conexão com a DevMaster. O que já foi feito continua salvo."});
    setRes({carregando:true});
    chamar("POST", "/consolidado/cond-nova", {id:r.id, numero:num || ""}).then(function(x){ setRes(x || {erro:"A DevMaster não respondeu."}); }, function(){ setRes({erro:"A DevMaster não respondeu. Tente de novo; nada foi perdido."}); }); };
  var confirma = function(){ p.receber({condNova:{numero:res.numero, por:p.usuario, em:new Date().toISOString(), conferida:{pecas:res.pecas, valor:(res.valor||0)/100}}, proxPend:null}); setRes(null); setNum(""); if(p.recarregar) setTimeout(p.recarregar, 1500); if(p.aoSalvar) p.aoSalvar(); };
  var esp = p.esperado || (r.pecasProxCodigos||[]).map(function(c){ return {codigo:c, valor:null}; }), tot = esp.every(function(x){ return x.valor!=null; }) ? esp.reduce(function(t, x){ return t+x.valor; }, 0) : null;
  var prep = rec.proxPrep || null, texto = ["Condicional do próximo mês", "Revendedora: "+(p.codCliente ? p.codCliente+" · " : "")+nome(r.rev), "Acerto de "+fmtDataBR(r.data)].concat(esp.map(function(x){ return x.codigo+" · 1 · "+cent(x.valor); }), ["Total: "+esp.length+(esp.length===1 ? " peça" : " peças")+" · "+cent(tot)]).join("\n");
  var copia = function(){ try { navigator.clipboard.writeText(texto).then(function(){ setCopiou(true); }, function(){ setCopiou(false); }); } catch(_e){ setCopiou(false); } };
  var semCond = !vinc && !auto && (!cp || ["pendente","sem-retorno","aguardando","divergente"].indexOf(cp.estado)>=0);
  var comp = res && res.comparacao && res.comparacao.length ? res.comparacao : null, totDm = comp ? comp.reduce(function(t, x){ return t+(x.dm||0); }, 0) : 0, COLS = "minmax(min-content,28fr) minmax(min-content,22fr) minmax(min-content,22fr) minmax(min-content,28fr)";
  return e("div",null,
    e("div",{className:"flex min-h-6 items-center justify-center border-y border-white/[.18] bg-[#25437A] text-[11px] font-medium"}, "Condicional nova"),
    vinc ? e("div",{className:"flex items-center justify-center gap-2 bg-[#172643] "+LINHA}, e("b",{className:"tabular-nums text-success"}, "✓ "+vinc.numero), vinc.conferida && e("span",null, vinc.conferida.pecas+(vinc.conferida.pecas===1 ? " peça" : " peças")+" · "+BK(vinc.conferida.valor)), p.pode && e(Botao,{onClick:function(){ p.receber({condNova:null}); }}, "Desfazer"))
      : auto ? e("div",{className:"flex items-center justify-center gap-2 bg-[#172643] "+LINHA}, e("b",{className:"tabular-nums text-success"}, "✓ "+cp.numero), e("span",null, "Localizada na DevMaster · "+cp.pecas+(cp.pecas===1 ? " peça" : " peças")+" · "+cent(cp.valor||0))) : null,
    !vinc && !auto && cp && cp.motivos && cp.motivos.length>0 && !comp && e("div",{className:MSG+" font-semibold "+(["divergente","duplicidade","distribuida","incerta"].indexOf(cp.estado)>=0 ? "text-destructive" : "text-warning")}, cp.motivos.join(" ")),
    !vinc && !auto && p.pode && e("div",{className:"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 bg-[#172643] px-2 py-0.5 "+LINHA},
      e("input",{value:num, inputMode:"numeric", placeholder:"Número da condicional nova", "aria-label":"Número da condicional nova", className:CAMPO, onChange:function(ev){ setNum(ev.target.value.replace(/[^0-9]/g,"")); setRes(null); }, onKeyDown:function(ev){ if(ev.key==="Enter") consulta(); }}),
      e(Botao,{principal:!(res && res.ok), desabilitado:!!(res && res.carregando), onClick:consulta}, res && res.carregando ? "Consultando" : num ? "Consultar" : "Procurar")),
    !vinc && !auto && !p.pode && e("div",{className:MSG}, "Aguardando quem faz a bipagem do retorno"),
    res && res.erro && e("div",{className:MSG+" font-semibold text-warning"}, res.erro),
    comp && e("div",null,
      e(ParFin,{t:"Condicional "+res.numero+(res.data ? " de "+fmtDataBR(res.data) : ""), v:res.titular ? "Mesma revendedora" : "Outra revendedora", cor:res.titular ? "text-success" : "text-destructive"}),
      e("div",{className:"max-h-[14rem] overflow-y-auto [scrollbar-width:none]"}, e(GradeFicha,{cols:COLS, cab:["Código", "Lançado", "DevMaster", "Situação"], linhas:comp.map(function(x){ var st = SIT_P[x.sit] || ["—", ""]; return [e("b",{className:"tabular-nums"}, x.codigo), cent(x.lancado), cent(x.dm), e("span",{className:st[1]}, st[0])]; })})),
      e(GradeRodape,{cols:COLS, cels:["Total", cent(tot), cent(totDm), e("span",{className:tot!=null && tot===totDm ? "text-success" : "text-destructive"}, tot==null ? "Sem valor lançado" : tot===totDm ? "Igual" : "Diferença "+cent(Math.abs(tot-totDm)))]})),
    res && !res.carregando && !res.erro && (res.ok ? e("div",{className:"flex items-center justify-center gap-2 bg-[#172643] py-1"}, e(Botao,{principal:true, onClick:confirma}, "Confirmar e salvar"), e(Botao,{onClick:function(){ setRes(null); }}, "Cancelar"))
      : e("div",{className:MSG+" font-semibold text-destructive"}, res.motivo || "A condicional não bate com as peças do próximo mês.")),
    semCond && p.pode && p.preparar && (prep ? e("div",{className:"flex flex-wrap items-center justify-center gap-2 bg-[#1F3358] py-0.5 "+LINHA}, e("span",{title:"Esta preparação não movimenta estoque e não gera condicional na DevMaster"}, "Preparada por "+nome(prep.por)+" em "+quando(prep.ts)+" · ainda não gerada"), e(Botao,{onClick:copia}, copiou ? "Copiado" : "Copiar"))
      : e("div",{className:"flex items-center justify-center bg-[#172643] py-0.5 "+LINHA}, e(Botao,{onClick:function(){ p.preparar({itens:esp, total:tot, codCliente:p.codCliente || ""}); }}, "Preparar lançamento"))),
    rec.proxPend && !vinc && !auto && e("div",{className:MSG+" text-warning", title:rec.proxPend.obs || ""}, "Pendência justificada por "+nome(rec.proxPend.por)+": "+rec.proxPend.motivo));
}
// Lançar condicional pela visão Próximo mês (sem abrir a ficha inteira): escolhe o acerto e usa o mesmo painel
export function JanelaLancamento(p){   // p = {lista:[{id, rot}], id, aoEscolher, fechar, painel}
  return e(JanelaFluxo,{t:"Lançar condicional do próximo mês", fechar:p.fechar, larga:true},
    LinhaCampo("Acerto", e(Sel,{rotulo:"Acerto", valor:p.id || "", aoMudar:p.aoEscolher, ops:[["", "Escolha o acerto"]].concat(p.lista.map(function(x){ return [x.id, x.rot]; }))})), p.painel);
}

// ---------- COMISSÃO (só leitura do motor oficial, domain/comissoes.js) ----------
export function comissaoDoAcerto(c, s, r, agora){
  if(!r || r.tipo!=="acerto") return null;
  var a = analisar(c, r), itens = itensComissao(c, Object.assign({}, s, {acertosConsignado:[r]}), agora).filter(function(i){ return !i.pixRep; }), it0 = itens.filter(function(i){ return i.dest; })[0] || null, todos = it0 ? itensComissao(c, s, agora) : [];
  var rs = it0 ? resumoSituacao(c, todos, it0.dest, it0.dataRem, agora) : null, mot = [];
  if(!a.conferido) mot.push("Falta a conferência do Agendamento"); if(a.promPrec && !a.promOk) mot.push("Promissória não assinada"); if(a.finPend) mot.push(a.finPend===1 ? "1 pagamento sem conciliação" : a.finPend+" pagamentos sem conciliação");
  if(a.falta>0.009) mot.push("Falta receber "+BK(a.falta));
  return {pct:a.pct, base:Math.round(a.linhas.reduce(function(t, l){ return t+l.base; }, 0)*100)/100, valorAcerto:r.valorAcerto||0, total:a.total, liberada:a.liberada, retida:a.retida, motivos:a.retida>0.009 ? mot : [], dest:it0 ? it0.dest : "", remessa:it0 ? it0.dataRem : "", paga:!!(rs && rs.paga && a.liberada>0.009)};
}
export function BlocoComissao(p){
  var x = p.x; if(!x) return null;
  return e(Bloco,{t:"Comissão da representante"},
    e(ParFin,{t:"Comissão prevista · "+String(x.pct).replace(".", ",")+"%", v:BK(x.total), title:"Base: valor do acerto "+BK(x.valorAcerto)}), e(ParFin,{t:"Base já recebida", v:BK(x.base)}),
    e(ParFin,{t:"Liberada", v:BK(x.liberada), cor:x.liberada>0.009 ? "text-success" : ""}), e(ParFin,{t:"Retida", v:BK(x.retida), cor:x.retida>0.009 ? "text-destructive" : "", title:x.motivos.join(" · ")}),
    x.motivos.length>0 && e("div",{className:MSG}, x.motivos.join(" · ")),
    e(ParFin,{t:"Remessa", v:x.remessa ? fmtDataBR(x.remessa)+(x.paga ? " · paga" : " · a pagar") : "—", cor:x.paga ? "text-success" : ""}));
}
