// Sorelly Admin · montagem e bipagem — components/fila-planilha.js
// A FILA das Listagens no padrão do Financeiro (Marcus, 16/11/2026: "a tela de listagens do dia no padrão azul"): UMA tabela (TabelaPlanilha) com uma linha por kit,
// agrupada por listagem (representante, dia, horário), filtro e ordem no cabeçalho de cada coluna, texto de 13 px, sem chips, sem faixa de totais e sem barra de filtros.
// Faz tudo o que a fila antiga (components/fila.js, que continua no projeto só pelo ETAPA) fazia: valor clicável, Montar, Bipar, Ações (⋯) e os botões de cada listagem
// (Confirmar valores, Última hora, Retirada) na linha do grupo. Clicar numa revendedora abre a FICHA dela (janela com barra azul, como a do Contas a pagar e a das Condicionais):
// dados do kit, andamento, condicionais (pegou, conferiu, falta) e, para a supervisão, o valor do kit e o finalizar da bipagem.
// Sem as etiquetas Só Encomendas e Mesa maior (Marcus: "nada a ver"); a regra delas também foi desligada em config.js. A coluna Condicionais é só texto (quantas já foram pegas).
// 03/12/2026 (Marcus: "reorganize a tela de Listagens utilizando exatamente o padrão visual do Consolidado dos Representantes"): UMA linha por revendedora, colunas na ordem
// Horário do atendimento · Revendedora · Tipo · Valor do kit · Situação · Fazer · Condicionais · Conferência · Montadora · Montagem · Bipadora; o horário é o do AGENDAMENTO do atendimento (k.horaAtend),
// nunca o da retirada da representante; atendimentos ordenados por esse horário. Cabeçalho azul da listagem com ▾/▸ (recolher e abrir): listagem pendente (inclusive atrasada) abre sozinha, concluída vem recolhida.
// Dinheiro (média, valor do kit, vendas) só aparece para a supervisão; montadora e bipadora nunca veem valores.
import { LinhaFinalizar } from "@/apps/montagem/components/condicionais";
import { ETAPA, tempoFim } from "@/apps/montagem/components/fila";
import { JanelaMontar } from "@/apps/montagem/components/janela-montar";
import { KitValor, eventosDoKit } from "@/apps/montagem/components/kit-valor";
import { tituloAba } from "@/apps/montagem/components/menu-dias";
import { MenuAcoes } from "@/apps/montagem/components/menu-acoes";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { CLS_FINA_ESPACO } from "@/apps/montagem/components/planilha-cheia";
import { FichaCondicional, PainelCondicionais, corSit, tipoCond } from "@/apps/montagem/components/ficha-condicional";
import { useVendasMensais } from "@/apps/montagem/lib/vendas-mensais";
import { FBloco, FPar, FichaJanela, F_CEL, F_LIN, Rodape, TAB_PAL, refAjuste } from "@/apps/montagem/components/visual-consolidado";
import { condEstado, condLiberadaHoje, condNovas, condNums, condResumoPre } from "@/apps/montagem/domain/condicionais";
import { modalidadeDe } from "@/apps/montagem/domain/consignado";
import { nomeDe, papelDe, podeMontarKit } from "@/apps/montagem/domain/equipe";
import { GRUPOS_MONTAGEM, contarMontagem, etapaMontagem, fluxoDoKit } from "@/apps/montagem/domain/kit-emitido";
import { useSituacaoDm } from "@/apps/montagem/lib/situacao-dm";
import { ehEncomendas, filaMontagem, nomesEncomendas, semMontador, soEncomendas } from "@/apps/montagem/domain/regras";
import { pkResumoRevendedora, pkSituacao } from "@/apps/montagem/domain/preferencias-kit";
import { SEM_KIT, STATUS_LB, TIPO_KIT } from "@/apps/montagem/domain/status";
import { calculoMediaKitComInformada, elegibilidadeKit, media3 } from "@/apps/montagem/domain/vendas";
import { BK, minutos } from "@/apps/montagem/lib/format";
import { prefDoApp, usePrefsApp } from "@/apps/montagem/lib/prefs-app";
import { tudoNoBanco } from "@/apps/montagem/lib/sync-modulos";
import { use } from "@/apps/montagem/state/context";
import { MONO } from "@/apps/montagem/ui/input";
import { Relogio, RelogioB } from "@/apps/montagem/ui/relogio";
import { e, useEffect, useRef, useState } from "@/shared/react";
import { preCarregar } from "@/apps/montagem/lib/pre-servidor";

var parar = function(ev){ ev.stopPropagation(); };   // botão dentro da linha não abre a ficha
// cor SÓ do estado, na letra da coluna Situação (nada de selo colorido)
var COR_SIT = {bipado:"text-success", retirado:"text-success", supervisao:"text-white", semvalor:"text-white", ajuste:"text-destructive", montando:"text-primary", bipando:"text-primary"};
// botão pequeno de contorno branco, sem fundo cinza; o principal leva o azul do bloco (o mesmo da tela Condicionais)
var BTN = "inline-flex h-[18px] min-w-16 items-center justify-center gap-1 whitespace-nowrap rounded border px-2 text-[10px] font-semibold text-white hover:bg-white/10 disabled:opacity-40 ";   // botão de 18 px, padrão compacto de 25/11/2026
function Bt(p){
  // carregando (03/12/2026): botão desabilitado com indicador de progresso enquanto a tela seguinte lê os dados (sem tela intermediária)
  if(p.carregando) return e("button",{type:"button", disabled:true, "aria-busy":"true", title:"Carregando os dados do kit", className:BTN+"border-white/60 bg-transparent"}, e("span",{"aria-hidden":"true", className:"inline-block size-2.5 animate-spin rounded-full border border-white/40 border-t-white"}), "Carregando...");
  return e("button",{type:"button", onClick:p.onClick, disabled:p.off, title:p.titulo, "aria-label":p.rotulo, className:(p.estreito ? BTN.replace("min-w-16", "w-[18px] min-w-0").replace("px-2.5", "px-0") : p.mini ? BTN.replace("min-w-16", "min-w-12").replace("px-2", "px-1.5") : BTN)+(p.principal ? "border-white bg-[var(--bloco-titulo)] hover:brightness-125" : "border-white/60 bg-transparent")}, p.children);
}
var vazio = e("span",null,"—");
var POS_LISTA = 0;   // rolagem da tabela, guardada fora do componente: sobrevive a abrir e fechar a tela da montagem
// "15:00" vira 15h e "15:30" vira 15h30 (Marcus, 24/11/2026: horário nunca quebra)
function horaCurta(v){ var m = /^(\d{1,2}):(\d{2})$/.exec(String(v||"")); return m ? (+m[1])+"h"+(m[2]==="00" ? "" : m[2]) : String(v||"—"); }
// chave do grupo de uma listagem: dia | horário | representante | id (a tabela ordena os grupos pela chave, então saem em ordem de data e de horário)
// 03/12/2026 (Marcus): horário do atendimento sempre :00 ou :30 (19:43 vira 19:30; 19:50 vira 20:00), para todas as representantes
function meiaHora(v){ var m = /^(\d{1,2}):(\d{2})$/.exec(String(v||"")); if(!m) return v || "—"; var t = Math.round((+m[1]*60 + +m[2])/30)*30; t = t % 1440; return String(Math.floor(t/60)).padStart(2, "0")+":"+(t%60===0 ? "00" : "30"); }
function chaveGrupo(l){ return String(l.data||"sem-data").slice(0, 10)+"|"+String(minutos(l.horario)).padStart(4, "0")+"|"+l.rep+"|"+l.id; }
// listagem CONCLUÍDA (03/12/2026): tem kit e todos já saíram (retirado ou acertado); vem recolhida
function listagemConcluida(s, l){ var ks = s.kits.filter(function(k){ return k.lid===l.id; }); return ks.length>0 && ks.every(function(k){ return k.status==="retirado" || k.status==="acertado"; }); }
// horário individual do atendimento ("HH:MM") em minutos; sem horário cadastrado = vai para o fim
function minAtend(k){ return /^\d{1,2}:\d{2}$/.test(String(k.horaAtend||"")) ? minutos(k.horaAtend) : 99999; }
// nome guardado TODO EM MAIÚSCULA ("JESSICA TOBIAS") aparece como nome próprio ("Jessica Tobias"); só na tela, o dado não muda
function nomeProprio(n){ n = String(n||""); return n && n===n.toUpperCase() && n!==n.toLowerCase() ? n.toLowerCase().replace(/(^|\s)(\S)/g, function(m, a, b){ return a+b.toUpperCase(); }).replace(/\s(De|Da|Do|Das|Dos|E)(?=\s)/g, function(m){ return m.toLowerCase(); }) : n; }
// quantas condicionais já foram pegas (montadora) ou conferidas (bipadora): da bipagem em diante vale a conferência, antes vale o pegar
function andamentoCond(k){
  var nums = condNums(k), fase = ["bipando","bipado","retirado"].indexOf(k.status)>=0 ? "b" : "m";
  var feitas = nums.filter(function(n){ var st = condEstado(k, n); return fase==="b" ? st.b : st.m; }).length, faltas = nums.filter(function(n){ return condEstado(k, n).falta; }).length;
  return {total:nums.length, feitas:feitas, faltas:faltas, fase:fase};
}

// data e hora curtas ("22/10 · 08:42") de um carimbo (número ou texto ISO); "HH:MM" já vem pronto; vazio = ""
function dataHora(v){
  if(v===null || v===undefined || v==="" || v===false) return "";
  if(typeof v==="string" && /^\d{1,2}:\d{2}$/.test(v)) return v;
  var t = typeof v==="number" ? v : Date.parse(v); if(!isFinite(t)) return "";
  var d0 = new Date(t), z = function(n){ return String(n).padStart(2, "0"); };
  return z(d0.getDate())+"/"+z(d0.getMonth()+1)+" · "+z(d0.getHours())+":"+z(d0.getMinutes());
}
// LINHA DO TEMPO do kit (01/12/2026, Marcus): uma etapa por linha, na ordem do processo. {rot, feito, quando}. Etapa feita sem horário gravado = "Sem horário"; etapa que ainda não veio = "Pendente".
// Só existem no kit: criação, liberação das condicionais, fim da bipagem, retirada e acerto. Devolução, bipagem do retorno e faturamento não são gravadas no kit: ficam "Pendente" até existir o registro.
// 07/12/2026 (direção, DOIS FLUXOS): o resultado é "Condicionais separadas" (kit novo, kit + acerto) ou "Reposição pronta" (reposição); não existe "kit pronto".
var fimDoKit = function(k){ return fluxoDoKit(k).fim; };
function etapasDoKit(k){
  var st = k.status, c = k.cond || {};
  var depois = function(lista){ return lista.indexOf(st)>=0; };
  return [
    // 03/12/2026 (Marcus): duas partes na linha do tempo, sem misturar: preparação do novo kit (g) e ciclo de acerto e retorno do kit anterior. Pendente nunca aparece como concluído (feito vem do status real ou do registro).
    {g:"Preparação do novo kit", rot:"Listagem", feito:true, quando:dataHora(k.criadoEm)},
    {g:"Preparação do novo kit", rot:"Condicionais", feito:!!c.liberadoEm || !depois(["semvalor", "precond"]), quando:dataHora(c.liberadoEm), por:c.liberadoPor ? nomeDe(c.liberadoPor) : ""},
    {g:"Preparação do novo kit", rot:"Montagem", feito:!!k.fimM || depois(["supervisao", "montado", "bipando", "bipado", "retirado", "acertado"]), quando:dataHora(k.fimM), por:k.montId ? nomeDe(k.montId) : ""},
    {g:"Preparação do novo kit", rot:"Bipagem", feito:!!k.fimB || depois(["bipado", "retirado", "acertado"]), quando:dataHora(k.fimB), por:k.bipId ? nomeDe(k.bipId) : ""},
    {g:"Preparação do novo kit", rot:fimDoKit(k), fim:true, feito:depois(["bipado", "retirado", "acertado"]), quando:dataHora(k.fimB)},
    {g:"Preparação do novo kit", rot:"Retirada", feito:!!k.retEm || depois(["retirado", "acertado"]), quando:dataHora(k.retEm)},
    {g:"Acerto e retorno", rot:"Acerto feito pela representante", feito:!!k.acertadoEm || st==="acertado", quando:dataHora(k.acertadoEm)},
    {g:"Acerto e retorno", rot:"Kit devolvido à empresa", feito:!!k.devolvidoEm, quando:dataHora(k.devolvidoEm)},
    {g:"Acerto e retorno", rot:"Retorno bipado", feito:!!k.retornoBipadoEm, quando:dataHora(k.retornoBipadoEm)},
    {g:"Acerto e retorno", rot:"Faturado", feito:!!k.faturadoEm, quando:dataHora(k.faturadoEm)}];
}

// FICHA do kit (01/12/2026, Marcus): card no centro, no estilo da ficha do Consolidado. Topo: nome, kit, etapa atual e o botão da próxima ação (abre o fluxo que já existe).
// Esquerda: dados em tabelas (representante, atendimento, últimas vendas, média, venda do app). Direita: linha do tempo do kit. Abaixo: andamento, condicionais, finalizar bipagem (supervisão) e Ações.
// A venda informada pela representante NÃO se lança aqui: o lançamento e a edição são no Admin da Representante (mobile/listagens-rep.js); esta ficha só exibe (03/12/2026, Marcus).
// 03/12/2026: kit em montagem com falta de peça registrada pela montadora e ainda sem autorização da supervisão (ordem de separação, EXCECAO_M)
// 07/12/2026: falta de peça é ocorrência que acompanha o kit (não trava nem espera autorização). O texto da situação mostra a falta enquanto o kit está entre a montagem e a bipagem.
var FALTA_LB = {montando:"Montando · com falta", supervisao:"Para conferir · com falta", montado:"Separação concluída com falta", bipando:"Bipando · com falta"};
var faltaPeca = function(k){ return !!FALTA_LB[k.status] && !!k.exc && Object.keys(k.exc).length>0; };
function FichaKit(p){
  var s = p.s, d = p.d, k = p.k, l = p.l, sup = p.sup, lista = p.lista;
  var idx = lista.findIndex(function(x){ return x.k.id===k.id; }), ant = idx>0 ? lista[idx-1] : null, prox = idx>=0 && idx<lista.length-1 ? lista[idx+1] : null;
  var tipo = TIPO_KIT[k.tipoKit] || TIPO_KIT.acerto_kit, semKit = !!SEM_KIT[k.tipoKit], sit = faltaPeca(k) ? FALTA_LB[k.status] : k.pausadoEm ? "Pausado" : STATUS_LB[k.status];
  var corSitK = k.pausadoEm ? "text-white" : (COR_SIT[k.status] || "");
  var et = p.etapa({k:k, l:l}), precond = k.status==="precond";
  var dia = tituloAba(String(l.data||"sem-data").slice(0, 10));
  var nums = condNums(k), novas = condNovas(k);   // 03/12/2026: o bloco Andamento (eventosDoKit) saiu da ficha, com a linha de valor automático duplicada; os registros continuam guardados
  // 03/12/2026 (Marcus: "puxar realmente do app da revendedora"): listagem sem repCod (ex.: Nagela) não pedia a venda do app. O código sai do nome da representante (Agendamento), só quando UMA representante ativa bate; nunca se chuta.
  var codRepVenda = l.repCod || (function(){ var sem = function(t){ return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); }, n = sem(l.rep);
    var reps = ((s.agend && s.agend.config && s.agend.config.representantes) || []).filter(function(r){ return r && r.codigo && r.ativo!==false; });
    var ach = reps.filter(function(r){ return [r.nome].concat(r.apelidos || []).some(function(x){ return sem(x)===n; }); });
    return n && ach.length===1 ? String(ach[0].codigo) : ""; })();
  var vm = useVendasMensais(l.rep, codRepVenda, k.codRev);   // últimos acertos (com data) e venda do app: fonte oficial do admin das representantes (só leitura)
  var calc = vm.estado==="ok" ? calculoMediaKitComInformada(vm.acertos, vm.vendaApp, k.vendaRep, s.cfg, vm.info) : null;   // regra definitiva de 02/12/2026: média por ACERTOS, nunca por mês; a mesma conta do valor automático do kit
  var par = function(rot, val, cor){ return e(FPar,{key:rot, rot:rot, val:val, cor:cor}); };
  var irCond = function(){ var alvo = document.getElementById("cond-"+k.id); if(alvo) alvo.scrollIntoView({block:"center"}); };
  // PRÓXIMA AÇÃO (Marcus, 02/12/2026): a 1ª etapa depois da solicitação é Condicionais confirmadas; só depois vem a montagem. Continuar montagem só abre a tela de preferências do MESMO kit (nada é marcado como montado pela navegação).
  var acao = null;
  if(precond) acao = p.pode ? {txt:"Confirmar condicionais", fn:irCond, dentro:true} : {txt:"Aguarda confirmação das condicionais", cor:"text-warning"};
  else if((k.status==="pendente" || k.status==="ajuste" || k.status==="montando") && !(sup || podeMontarKit(s.usuario))) acao = {txt:"Ok", fn:function(){}, ok:true};   // 03/12/2026 (Marcus): concluídas as condicionais, quem não monta só dá Ok; a montagem fica para quem tem acesso de montar
  else if(k.status==="pendente" || k.status==="ajuste" || k.status==="montando") acao = (et.fn && (k.status!=="montando" || k.montId===s.usuario || sup)) ? {txt:"Montar kit", fn:et.fn, montar:true} : {txt:et.txt, cor:et.cor};
  else acao = et.fn ? {txt:String(et.txt).replace(/\s*›$/, ""), fn:et.fn, dentro:et.dentro} : {txt:et.txt, cor:et.cor};
  var acionar = function(){ if(acao.montar){ acao.fn(); return; }   /* montar: fica nesta ficha até os dados chegarem; a tela só troca quando prontos */  if(acao.dentro){ if(precond) irCond(); else { var alvo = document.getElementById("fin-"+k.id); if(alvo) alvo.scrollIntoView({block:"center"}); } return; } p.fechar(); acao.fn(); };
  var carregandoAcao = !!acao.montar && p.abrindo===k.id, rotuloAcao = acao.ok ? acao.txt : acao.txt+" ›";
  var botaoAcao = acao.fn ? e(Bt,{principal:true, titulo:"Abrir o fluxo deste kit", carregando:carregandoAcao, onClick:acionar}, rotuloAcao)
    : e("span",{className:"font-semibold "+(acao.cor || "")}, acao.txt);
  // FICHA COMPACTA (03/12/2026, Marcus): cabeçalho (revendedora, cadastro, representante, tipo, listagem, horário), faixa das 6 etapas com a atual em destaque, e embaixo dois blocos alinhados
  // (Vendas e valor do kit | Condicionais + Próxima ação). Dados, linha do tempo e andamento ficam no "Histórico" do rodapé. Mesmas cores azuis da ficha original.
  var CAB = "bg-[var(--bloco-titulo)] ";
  // SÓ QUATRO BLOCOS (Marcus, 03/12/2026): Dados | Condicionais, e Vendas | Linha do tempo. Sem bloco Etapas e sem bloco Montagem e bipagem (montadora e bipadora vão na linha do tempo).
  // DADOS EMPILHADOS (Marcus, 03/12/2026): campo à esquerda, informação à direita, uma linha embaixo da outra; ao lado, as 6 etapas em sequência
  var dadosTopo = e(FBloco,{t:"REVENDEDORA", cresce:true}, par("Revendedora", k.rev), par("Código Sistema", k.codRev || "—"), par("Representante", l.rep), par("Tipo", tipo[1]),
    par("Listagem", dia+" · retirada "+horaCurta(l.horario)+(l.viagem ? " · viagem para "+l.destino : "")));
  // ESQUERDA: dados, histórico de vendas e cálculo do kit
  // BLOCO VENDAS E VALOR DO KIT (03/12/2026, Marcus): uma linha por registro em 3 colunas fixas (Descrição · Valor · Situação): os últimos acertos (até 4, os mais recentes), a venda do app (na média ou fora, e por quê),
  // a média calculada e o valor do kit (esses dois em destaque). A conta é a mesma de antes (calculoMediaKit); só mudou como aparece.
  var ORD = ["1ª", "2ª", "3ª", "4ª"];   // 1ª = a mais recente
  var dBr = function(iso){ return String(iso).slice(8, 10)+"/"+String(iso).slice(5, 7)+"/"+String(iso).slice(0, 4); };
  var minApp = s.cfg.minVendaApp || 500;
  var GV = "grid grid-cols-[minmax(0,1.1fr)_minmax(0,.8fr)_minmax(0,1.3fr)] items-stretch border-b border-white/[.18] text-center text-[11px] min-h-5 ";
  var linhaV = function(chave, rot, val, st, cor, forte){ return e("div",{key:chave, className:GV+(forte ? "bg-[#1f3358]/70 font-semibold" : "bg-[#172643]")},
    e("div",{className:F_CEL+" border-r border-white/[.18]"}, rot), e("div",{className:F_CEL+" border-r border-white/[.18] "+(cor || "")}, val), e("div",{className:F_CEL+" !whitespace-normal "+(cor || "")}, st || "—")); };
  var vendasBloco = sup && !semKit && e(FBloco,{t:"VENDAS E KIT", cresce:true},
    vm.estado==="carregando" && e("div",{className:F_LIN}, "Carregando vendas…"),
    calc && calc.novo && e("div",{className:F_LIN}, "Nenhum acerto: kit novo"),
    calc && calc.histIncompleto && e("div",{className:F_LIN+" text-warning"}, "Histórico incompleto: a base ainda não cobre 12 meses"),
    e("div",{className:GV+CAB}, e("div",{className:F_CEL+" font-semibold"}, "Vendas"), e("div",{className:F_CEL+" font-semibold"}, "Valor"), e("div",{className:F_CEL+" font-semibold"}, "Data")),
    // 4ª, 3ª, 2ª e 1ª (da mais antiga para a mais recente; sem a palavra "acerto"), depois Aplicativo, Representante, Venda considerada, Média e Valor do kit
    calc && calc.acertos.slice(0, 4).map(function(x, i){ return [ORD[i], x, i]; }).reverse().map(function(r){ var x = r[1]; return linhaV("a"+r[2], r[0], BK(x.v), dBr(x.d), x.usado ? "" : "text-white/60"); }),
    // APP x INFORMADA (03/12/2026): vale só a MAIOR do mesmo ciclo, nunca a soma; a escolhida (Venda considerada) é a que entra na média. calc.considerada traz os dois valores e quem venceu.
    // Só exibe: a venda informada é lançada e editada no Admin da Representante (Listagens › dia › revendedora). Aqui aparecem os dois valores e a considerada (a maior, sem somar).
    calc && linhaV("app", "Aplicativo", calc.considerada.app>0 ? BK(calc.considerada.app) : "—", calc.considerada.app>0 && calc.considerada.app<minApp ? "Não considerada" : "—", calc.considerada.origem==="informada" ? "text-white/60" : ""),
    calc && linhaV("manual", "Representante", calc.considerada.informada>0 ? BK(calc.considerada.informada) : "—", calc.considerada.informada>0 ? (dataHora(k.vendaRep.em) || "—")+(k.vendaRep.por ? " · "+nomeDe(k.vendaRep.por) : "") : "—", calc.considerada.origem==="app" ? "text-white/60" : ""),
    calc && linhaV("consid", "Venda considerada", calc.considerada.valor>=minApp ? BK(calc.considerada.valor) : "—", "—", "", true),
    calc && linhaV("media", "Média", calc.media!==null ? BK(calc.media) : "—", "—", calc.media===null ? "text-warning" : "", true),
    // 07/12/2026 (diretoria): a mesma renovação preliminar da ficha da revendedora (elegibilidadeKit: venda considerada OU média no mínimo); a definitiva sai do acerto
    calc && (function(el){ return linhaV("renov", "Renovação", el.estado==="novo" ? "Kit novo" : el.pode ? "Pode renovar" : "Não renova", el.estado==="novo" ? "Sem acertos" : el.porVenda ? "Pela venda atual" : el.porMedia ? "Pela média" : "Abaixo de "+BK(el.minimo), el.pode ? "text-success" : "text-destructive", true); })(elegibilidadeKit(calc, s.cfg)),
    vm.estado==="sem-dados" && e("div",{className:F_LIN+" text-warning"}, "Acertos indisponíveis: sem informação."),
    vm.estado==="sem-dados" && (k.vendas || []).length>0 && linhaV("vk", "Últimas vendas do kit", (k.vendas || []).map(function(v){ return BK(v); }).join(" · "), "Do cadastro do kit"),
    linhaV("valor", "Valor do kit", e(KitValor,{k:k, ro:false, sugestao:calc && calc.sugerido>0 ? calc.sugerido : null, key:k.id+":"+k.valor+":"+k.status}), "—", "text-warning", true));   // um valor só: o definido; sem definição, o da tabela de kit pela média dos acertos (nada é gravado sozinho)
  var esquerda = vendasBloco ? e("div",{className:"flex min-w-0 flex-col"}, vendasBloco) : null;
  // CENTRO: condicionais (conferir e confirmar aqui mesmo) e a próxima ação
  var confirmadaPor = k.cond && k.cond.liberadoEm ? "✓ Confirmado por "+(k.cond.liberadoPor ? nomeDe(k.cond.liberadoPor) : "—")+" em "+(dataHora(k.cond.liberadoEm) || "Sem horário") : null;   // responsável e data/hora reais da confirmação (cond.liberadoPor / liberadoEm)
  // CONDICIONAIS depois da conferência (03/12/2026, Marcus): cada condicional é UMA linha em colunas fixas (Número · Situação · Montadora pegou · Bipadora conferiu · Ação), separada da seguinte;
  // Falta ganha "Reabrir" (tira a marca e volta para A conferir; pedido da Marjory). Mesmas ações COND_CHK, COND_FALTA e COND_IMPRESSA de antes.
  // 03/12/2026 (Marcus: "Confirmadas por Marcus mas as condicionais continuam A conferir"): depois de confirmar, a situação vem do MESMO registro salvo na conferência (chkP, faltas, impressas),
  // e os controles de conferência (caixas da montadora/bipadora, Falta) saem desta etapa. Só a supervisão trata uma Falta (Imprimi, Reabrir).
  // 03/12/2026 (Marcus): 3 colunas iguais (Número | Tipo | Situação) em toda a largura; a coluna Ação só existe quando a supervisão precisa tratar uma Falta. Dados em fonte normal.
  var temAcao = sup && nums.some(function(n){ return condEstado(k, n).falta; });
  var GC = (temAcao ? "grid grid-cols-4" : "grid grid-cols-3")+" items-stretch border-b border-white/30 text-center text-[11px] min-h-7 ";
  var celC = function(cls, filho){ return e("div",{className:F_CEL+" "+cls}, filho); };
  var BD = "border-r border-white/[.18] ", BDU = temAcao ? BD : "";   // BDU: a última coluna não leva borda direita quando não há Ação
  var conferirPosterior = !precond && nums.length>0 && e(FBloco,{t:"CONDICIONAIS", semBorda:true},
    e("div",{className:GC+CAB+"font-semibold border-white/[.18]"}, celC(BD, "Número"), celC(BD, "Tipo"), celC(BDU, "Situação"), temAcao && celC("", "Ação")),
    // 03/12/2026 (Marcus): as linhas dividem toda a altura do bloco até o rodapé (altura mínima legível; rolagem interna quando são muitas)
    e("div",{className:"flex min-h-0 flex-1 flex-col overflow-y-auto"}, nums.map(function(n){ var st = condEstado(k, n), feito = st.p || (st.m && st.b);
    return e("div",{key:n, className:GC+"flex-1 shrink-0 bg-[#172643]"},
      celC(BD+MONO, n),
      celC(BD, tipoCond(k, n)),
      celC(BDU+(st.falta ? "text-destructive" : st.imp ? "text-primary" : feito ? "text-success" : "text-white"), st.falta ? "Falta" : st.imp ? "Impressa" : feito ? "Conferida" : "A conferir"),
      temAcao && celC("gap-1", st.falta ? [
        !st.imp && e(Bt,{key:"i", onClick:function(){ d({type:"COND_IMPRESSA", id:k.id, num:n, por:s.usuario}); }}, "Imprimi"),
        e(Bt,{key:"r", titulo:"Tirar a marca de Falta e voltar para A conferir", onClick:function(){ d({type:"COND_FALTA_DESFAZ", id:k.id, num:n}); }}, "Reabrir")] : "—")); })),
    novas.length>0 && e("div",{className:F_LIN}, novas.length>1 ? "Novas condicionais: " : "Nova condicional: ", e("b",{className:MONO+" font-semibold"}, novas.join("   "))));
  var centro = e("div",{className:"flex min-w-0 flex-col border-l border-white/[.38]"},
    e("div",{id:"cond-"+k.id, className:"flex flex-1 flex-col"}, precond ? e(PainelCondicionais,{k:k, d:d, pode:!!p.pode, usuario:s.usuario, kits:s.kits}) : (conferirPosterior || e(PainelCondicionais,{k:k, d:d, pode:false, usuario:s.usuario, kits:s.kits}))),
    // LINHA ÚNICA depois de confirmar (03/12/2026, Marcus): metade esquerda = quem confirmou e quando; metade direita = botão Montagem › (só com permissão; sem ela fica sem ação de montagem)
    !precond && confirmadaPor && conferirPosterior && e("div",{className:"mt-auto grid min-h-8 grid-cols-2 items-stretch border-t border-white/[.18] bg-[#172643] text-center text-[11px]"},
      e("div",{className:F_CEL+" border-r border-white/[.18] text-success"}, confirmadaPor),
      // a célula INTEIRA é o botão (fundo azul, sem margem interna, 100% da largura e da altura da metade)
      acao.fn ? e("button",{type:"button", onClick:acionar, disabled:carregandoAcao, "aria-busy":carregandoAcao ? "true" : undefined, title:"Abrir o fluxo deste kit", className:"flex h-full min-h-8 w-full items-center justify-center gap-1.5 border-0 bg-[#e8b84b] px-0 text-[11px] font-semibold text-[#111] shadow-[0_0_10px_rgba(232,184,75,.45)] transition hover:brightness-110 hover:shadow-[0_0_18px_rgba(232,184,75,.85)] disabled:cursor-wait disabled:opacity-80"},   /* dourado de Preferências do Kit (BTNP: #e8b84b, texto #111, brilho ao passar o mouse) */
        carregandoAcao ? [e("span",{key:"s", "aria-hidden":"true", className:"inline-block size-2.5 animate-spin rounded-full border border-white/40 border-t-white"}), "Carregando..."] : rotuloAcao)
      : e("div",{className:F_CEL}, acao.txt!=="—" ? botaoAcao : null)),
    !precond && !(confirmadaPor && conferirPosterior) && acao.txt!=="—" && e("div",{className:F_LIN+" mt-auto min-h-8 justify-end gap-2 border-b-0 border-t border-white/[.18] bg-[#172643] py-1"}, botaoAcao));   // 03/12/2026: o botão fica no pé do bloco (sem faixa vazia no meio) e some quando não há ação ("—")   // 03/12/2026: sem bloco "Próxima ação"; o botão (Continuar montagem etc.) fica no pé do bloco de condicionais
  // DIREITA: linha do tempo (feito = verde, pendente = cinza, linha vertical ligando os pontos)
  // 03/12/2026 (Marcus: "mais compacto"): a linha do tempo se divide em dois blocos curtos, sempre visíveis: Preparação do novo kit (direita) e Acerto e retorno (esquerda, embaixo de Montagem e bipagem)
  // 03/12/2026 (Marcus): só o título; as 6 etapas dividem a altura do bloco (flex-1), sem área vazia embaixo; "Sem horário" fica apagado (não é conclusão destacada)
  // 03/12/2026 (Marcus: "faça uma tabela: etapa, status e data e horário juntos"): tabela de 3 colunas (Etapa · Status · Data e horário), mesmo desenho do bloco Vendas
  var GT = "grid grid-cols-[minmax(0,1.2fr)_minmax(0,.8fr)_minmax(0,1.3fr)] items-stretch border-b border-white/[.18] text-center text-[11px] min-h-5 ";
  var linhaTempo = function(g, titulo){ return e(FBloco,{t:titulo, cresce:true},
    e("div",{key:"cab", className:GT+CAB}, e("div",{className:F_CEL+" font-semibold"}, "Etapa"), e("div",{className:F_CEL+" font-semibold"}, "Status"), e("div",{className:F_CEL+" font-semibold"}, "Data e horário")),
    etapasDoKit(k).filter(function(x){ return x.g===g; }).map(function(x){
      return e("div",{key:x.rot, className:GT+"flex-1 bg-[#172643]"},
        e("div",{className:F_CEL+" border-r border-white/[.18]"}, x.rot+(x.feito && x.por && x.rot!=="Condicionais" ? " · "+x.por : "")),   // Condicionais: só o nome (quem e quando já estão no bloco de cima)
        e("div",{className:F_CEL+" border-r border-white/[.18] "+(x.feito ? "text-success" : "text-white/60")}, x.feito ? "Feito" : "Pendente"),
        e("div",{className:F_CEL+" "+MONO+" "+(x.feito && x.quando && x.rot!=="Condicionais" ? "text-success" : "text-white/60")}, x.feito && x.rot!=="Condicionais" ? (x.quando || "—") : "—")); })); };
  var finalizar = sup && k.status==="bipando" && e("div",{id:"fin-"+k.id}, e(FBloco,{t:"Finalizar a bipagem"}, e("div",{className:"overflow-x-auto bg-[#172643] px-3 py-2"}, e(LinhaFinalizar,{k:k, fechar:null}))));
  // 2ª FAIXA: Vendas e valor do kit | Linha do tempo do kit (a única, sempre visível; sem botão Histórico nem menu no cabeçalho). Os registros de acerto e retorno continuam guardados em etapasDoKit.
  var faixa2 = e("div",{className:"grid "+(esquerda ? "md:grid-cols-2" : "")}, esquerda, e("div",{className:"flex min-w-0 flex-col"+(esquerda ? " border-l border-white/[.38]" : "")}, linhaTempo("Preparação do novo kit", "LINHA DO TEMPO")));
  return e(FichaJanela,{t:"Ficha da revendedora · "+k.rev, dir:e("span",{className:corSitK}, sit), fechar:p.fechar, largo:true, semTitulo:true, ant:ant ? function(){ p.ir(ant.k.id); } : null, prox:prox ? function(){ p.ir(prox.k.id); } : null,
    colunas:e("div",{className:"flex flex-col"}, e("div",{className:"grid md:grid-cols-2"}, e("div",{className:"flex min-w-0 flex-col"}, dadosTopo), centro), finalizar || null, faixa2)});
}

function FilaPlanilha(p){
  var cx = use(), s = cx.state, d = cx.dispatch;
  // 07/12/2026: a MESMA situação oficial da DevMaster da tela da montadora (lib/situacao-dm.js); a supervisão vê Montagem, Responsável e DevMaster separados
  var dmSit = useSituacaoDm(false), etapaM = function(k){ return etapaMontagem(k, dmSit.sit, dmSit.fora); };
  usePrefsApp();   // 19/11/2026 (Marcus): a revendedora de cada kit já vem ligada às preferências dela (lidas do app, pelo nome); refaz a tabela quando a leitura chega
  // preferências da revendedora do kit: "Sem preferências", ou Pendente / Já montado com o resumo de ouro e prata
  var textoPref = function(k){
    var r = prefDoApp(k.rev); if(!r || !r.preferencias) return "Sem preferências";
    var sit = pkSituacao(s, r); if(sit==="sem") return "Sem preferências";
    var rg = pkResumoRevendedora(s, r).resumoGeral;
    return (sit==="montado" ? "Já montado" : "Pendente")+(rg ? " · Ouro "+Math.round(rg.ouro)+"% · Prata "+Math.round(rg.prata)+"%" : "");
  };
  var jm = useState(null), janelaKit = jm[0], setJanelaKit = jm[1];   // kit aberto na janela de montagem (botão Montar)
  var fc = useState(null), fichaId = fc[0], setFichaId = fc[1];   // kit aberto na ficha (clique na revendedora)
  var cd = useState(null), condId = cd[0], setCondId = cd[1];   // kit aberto na ficha da conferência de condicionais (01/12/2026: a tela Condicionais virou parte desta)
  var fila = filaMontagem(s);
  // POSIÇÃO DA LISTA (01/12/2026, Marcus): ao voltar da montagem ou das condicionais, a rolagem da tabela volta onde estava (a tela da montagem troca a página inteira)
  var refLista = function(el){ refAjuste(17, true, 0.85)(el); if(el){ var med = function(){ var th = el.querySelector("tbody tr th:first-child"); if(th) el.style.setProperty("--col1", (th.getBoundingClientRect().width/0.85)+"px"); }; med(); setTimeout(med, 150); if(!el.__med){ window.addEventListener("resize", function(){ if(el.__med) el.__med(); }); } el.__med = med; }   /* a célula do nome da representante tem a largura da coluna Horário: a borda direita cai na divisão das células de baixo */  if(el && !el.__pos){ el.__pos = 1; setTimeout(function(){ var sc = el.querySelector(".overflow-x-auto"); if(sc && POS_LISTA) sc.scrollTop = POS_LISTA; }, 300); } };
  var sup = papelDe(s.usuario)==="supervisao", euBip = papelDe(s.usuario)==="bipadora" ? s.usuario : null;
  var euMont = podeMontarKit(s.usuario), podeMontar = sup || euMont;   // MONTAGEM LIVRE (08/12/2026, direção: "qualquer funcionário autorizado no setor de montagem pode montar qualquer kit aberto")
  var euBipando = euBip && s.kits.some(function(k){ return k.bipId===euBip && k.status==="bipando"; });

  // Montar e clicar na revendedora levam SEMPRE à tela nova (ficha das preferências com Iniciar montagem) (Marcus, 24/11/2026)
  // SEM TELA INTERMEDIÁRIA (03/12/2026, Marcus): o botão fica em "Carregando..." na tela atual, lê os dados do kit (mesma rota da tela nova, reaproveitada) e só então troca de tela;
  // erro ou demora (15 s) = continua na tela, reabilita o botão e mostra aviso com "Tentar novamente". Clique duplo é ignorado enquanto carrega.
  var sab = useState(null), abrindo = sab[0], ser = useState(null), erroAbrir = ser[0], vivoRef = useRef(true);
  useEffect(function(){ vivoRef.current = true; return function(){ vivoRef.current = false; }; }, []);
  var abrirKit = function(k, cel){ if(k.status==="precond"){ setCondId(k.id); return; }   // kit esperando a conferência das condicionais: abre a ficha de conferir (ainda não monta)
    if(abrindo) return;
    var rp = prefDoApp(k.rev); if(!p.abrirMontar){ setFichaId(k.id); return; }
    if(!(rp && rp.id!=null)){ p.abrirMontar(null, k.id); return; }   // sem cadastro no app: a tela nova só avisa, não há o que carregar
    sab[1](k.id); ser[1](null);
    preCarregar("/montagem/revendedoras/"+rp.id).then(function(){ if(!vivoRef.current) return; sab[1](null); p.abrirMontar(rp.id, k.id, !!cel); },
      function(x){ if(!vivoRef.current) return; sab[1](null); ser[1]({k:k, msg:(x && x.message) || "Não foi possível ler os dados do kit."}); }); };   // sempre a tela nova (24/11/2026: o bloco antigo não existe mais); sem cadastro no app, a tela nova avisa
  // Montar direto na linha: abre a janela do kit (preferências, condicionais e iniciar). Texto vermelho = kit sem montador informado.
  // Quem montou: só o nome (Marcus, 24/11/2026). O botão fica na coluna "Fazer", logo depois da Situação.
  // PASSO A PASSO (Marcus, 24/11/2026: "status, um botão Montar que vai para a outra tela; depois de montado fica Bipar; depois Liberar para a representante"):
  // pendente → Montar (abre a ficha) · montando → Abrir · montado → Bipar (bipadora) · bipado → Liberar (retirada da representante, supervisão)
  // 01/12/2026 (Marcus): a ETAPA É A AÇÃO. Texto com "›" = clicável (abre o que falta fazer); texto colorido sem "›" = depende de outro perfil.
  var etapaDe = function(l){
    var k = l.k, st = k.status, grande = soEncomendas(k, s.cfg), proibido = euMont && grande && !ehEncomendas(s, s.usuario);
    var acao = function(txt, titulo, fn, cor, dentro){ return {txt:txt, titulo:titulo, fn:fn, cor:cor || "text-primary", dentro:!!dentro}; };
    var espera = function(t, cor){ return {txt:t, cor:cor || "text-warning"}; };
    var abrirFicha = function(){ setFichaId(k.id); };
    if(st==="precond") return p.pode ? acao("Pegar condicionais ›", "Abrir as condicionais deste kit: Achei e Falta", function(){ setCondId(k.id); }, condResumoPre(k).ok ? "text-success" : "text-primary") : espera("Aguarda condicionais");
    if(st==="pendente" || st==="ajuste"){
      var deOutra = false;   // MONTAGEM LIVRE (07/12/2026, Marcus: "libera pra qualquer uma montar qualquer coisa")
      if(!podeMontar) return espera("Aguarda montar");
      if(proibido) return espera("Só o setor Encomendas monta", "text-destructive");
      if(deOutra) return espera("Pedido para "+nomeDe(k.designada));
      return acao("Montar kit ›", "Abrir a montagem deste kit", function(){ abrirKit(k); });
    }
    if(st==="montando") return (k.montId===s.usuario || sup) ? acao((k.pausadoEm ? "Retomar montagem ›" : "Continuar montagem ›"), "Abrir a montagem deste kit", function(){ abrirKit(k); }) : espera("Em montagem por "+(k.montId ? nomeDe(k.montId) : "—"), "text-primary");
    if(st==="montado") return euBip ? (euBipando ? espera("Termine o kit atual") : acao("Bipar kit ›", "Iniciar a bipagem deste kit", function(){ d({type:"INICIAR_B", id:k.id, bipId:euBip}); })) : espera("Aguarda bipar");
    if(st==="bipando") return (sup || k.bipId===euBip) ? acao("Finalizar bipagem ›", "Abrir a ficha e finalizar a bipagem", abrirFicha, "text-primary", true) : espera("Em bipagem", "text-primary");
    if(st==="bipado") return sup ? acao("Liberar kit ›", "Fazer a retirada: liberar o kit para a representante", function(){ p.abrir("ret", l.l.id); }, "text-success") : espera(fimDoKit(k), "text-success");
    if(st==="retirado") return espera("Liberado", "text-success");
    if(st==="semvalor") return sup ? acao("Definir valor ›", "Abrir a ficha e definir o valor do kit", abrirFicha, "text-destructive", true) : espera("Falta valor", "text-destructive");
    if(st==="supervisao") return sup ? acao("Conferir kit ›", "Abrir a ficha e conferir o kit", abrirFicha, "text-primary", true) : espera("Em conferência");
    if(st==="condicional") return espera("Na condicional");
    return {txt:"—"};
  };
  // coluna "Fazer" do layout anterior (botões pequenos); a ficha usa etapaDe para o botão do topo
  var celFazer = function(l){
    var k = l.k, st = k.status, grande = soEncomendas(k, s.cfg), proibido = euMont && grande && !ehEncomendas(s, s.usuario);
    var botao = function(txt, off, titulo, principal, fn, abre){ return e("div",{className:"flex items-center justify-center", onClick:parar}, e(Bt,{mini:true, principal:principal, off:off, titulo:titulo, onClick:fn, carregando:!!abre && abrindo===k.id}, txt)); };   // 02/12/2026: botão mais estreito e no meio da linha
    var texto = function(t){ return e("span",{className:"whitespace-nowrap"}, t); };
    var abrirFicha = function(){ setFichaId(k.id); };
    // 04/12/2026 (Marcus): só a supervisão e a diretoria; abre o mesmo kit com a tela de celular da montadora (sem valores), para conferir o que ela vê
    var verMont = function(){ return sup && p.abrirMontar ? e("div",{className:"mt-0.5 flex items-center justify-center", onClick:parar}, e(Bt,{mini:true, titulo:"Ver este kit como a montadora vê no celular", onClick:function(){ abrirKit(k, true); }}, "Ver como montadora")) : null; };
    if(st==="pendente" || st==="ajuste"){
      var deOutra = false;   // MONTAGEM LIVRE (07/12/2026, Marcus: "libera pra qualquer uma montar qualquer coisa")
      return podeMontar ? e("div",null, botao("Montar", proibido || deOutra, proibido ? "Kit acima do limite: só o setor Encomendas monta ("+nomesEncomendas(s)+")" : deOutra ? "Pedido para "+nomeDe(k.designada) : "Abrir a ficha do kit e iniciar a montagem", true, function(){ abrirKit(k); }, true), verMont()) : texto("Aguarda montar");
    }
    if(st==="montando") return (k.montId===s.usuario || sup) ? e("div",null, botao("Abrir", false, "Abrir a ficha deste kit", false, function(){ abrirKit(k); }, true), verMont()) : texto("Em montagem");
    if(st==="montado") return euBip ? botao("Bipar", !!euBipando, euBipando ? "Finalize o kit atual antes de iniciar outro" : "Iniciar a bipagem deste kit", true, function(){ d({type:"INICIAR_B", id:k.id, bipId:euBip}); }) : texto("Aguarda bipar");
    if(st==="bipando") return (sup || k.bipId===euBip) ? botao("Finalizar", false, "Abrir a ficha e finalizar a bipagem", true, abrirFicha) : texto("Em bipagem");
    if(st==="bipado") return sup ? botao("Liberar", false, "Fazer a retirada: liberar o kit para a representante", true, function(){ p.abrir("ret", l.l.id); }) : texto(fimDoKit(k));
    if(st==="retirado") return texto("Liberado");
    if(st==="semvalor") return texto("Falta valor");
    if(st==="supervisao") return sup ? botao("Conferir", false, "Abrir a ficha e conferir o kit", true, abrirFicha) : texto("Em conferência");
    if(st==="precond" && p.pode) return botao("Conferir", false, condResumoPre(k).ok ? "Tudo conferido: abrir para liberar" : "Abrir a ficha e conferir as condicionais", condResumoPre(k).ok, function(){ setCondId(k.id); });
    if(st==="condicional" || st==="precond") return texto("Na condicional");
    return vazio;
  };

  // COLUNAS DE ETAPA (03/12/2026): etapa feita = Feito; a etapa da vez (pela situação do kit) leva o botão de antes (celFazer); as outras = Pendente. Condicional em Falta aparece só como "Pendente".
  var etapaFeita = function(k, rot){ var x = etapasDoKit(k).filter(function(y){ return y.rot===rot; })[0]; return !!(x && x.feito); };
  var ETAPA_DA_VEZ = {semvalor:"Condicionais", precond:"Condicionais", pendente:"Montagem", ajuste:"Montagem", montando:"Montagem", supervisao:"Montagem", montado:"Bipagem", bipando:"Bipagem", bipado:"Retirada"};
  var celEtapa = function(l, rot){
    var k = l.k, et = etapasDoKit(k).filter(function(y){ return y.rot===rot; })[0] || {};
    if(et.feito) return rot==="Montagem" ? e("span",{className:"font-semibold text-success", title:"Peças separadas"+(et.quando ? " em "+et.quando : "")+(et.por ? " por "+et.por : "")}, "Separado")   // 07/12/2026: separado ≠ emitido na DevMaster (coluna DevMaster)
      : e("span",{className:"font-semibold text-success", title:et.quando ? "Feito em "+et.quando : "Feito"}, "Feito");
    // 09/12/2026 (Marcus: "tem a condicional e está pendente"): condicional nova emitida na DevMaster = kit feito (regra de 07/12); a Montagem não fica "Pendente"
    if(rot==="Montagem" && etapaM(k).sit==="FEITO") return e("span",{className:"font-semibold text-success", title:"Condicional nova emitida na DevMaster"}, "Feito");
    if(rot==="Montagem" && ETAPA_DA_VEZ[k.status]===rot){
      var pend = k.status==="montando" ? e("span",{className:"whitespace-nowrap font-semibold text-primary"}, "Montando"+(k.montId!=null ? " · "+nomeDe(k.montId) : "")+(k.confPend ? " · conferência de preço pendente" : "")) : e("span",{className:"font-semibold text-white"}, "Pendente");   // confPend (07/12/2026): iniciou sem a conferência de preço da DevMaster
      // 04/12/2026 (Marcus): supervisão e diretoria veem ao lado o atalho "Ver como montadora" (abre o kit na tela de celular, sem valores)
      if(!(sup && p.abrirMontar && (k.status==="pendente" || k.status==="ajuste" || k.status==="montando"))) return pend;
      return e("div",{className:"flex items-center justify-center gap-1", onClick:parar}, pend, e(Bt,{mini:true, titulo:"Ver este kit como a montadora vê no celular", onClick:function(){ abrirKit(k, true); }, carregando:abrindo===k.id}, "Ver como montadora"));
    }   // 03/12/2026 (Marcus): na lista a Montagem não tem botão, só "Pendente" em branco forte; o botão Montagem › fica na ficha
    if(ETAPA_DA_VEZ[k.status]===rot && !(k.status==="precond" && condResumoPre(k).faltas)) return celFazer(l);
    return e("span",{className:"text-white/60"}, "Pendente");
  };
  // UMA linha por kit, agrupada por listagem
  var linhas = [], porGrupo = {};
  (p.listagens||[]).forEach(function(l){
    var ks = s.kits.filter(function(k){ return k.lid===l.id && (!p.filtroKit || p.filtroKit(k, l)); })
      .sort(function(a, b){
        var ha = minAtend(a), hb = minAtend(b); if(ha!==hb) return ha-hb;   // 03/12/2026: primeiro o horário individual do atendimento (agendamento)
        if(a.prio!==b.prio) return a.prio ? -1 : 1;   // 1) prioritários primeiro; 2) mais adiantados em cima; 3) posição na fila; 4) ordem da listagem
        var ea = ETAPA[a.status]===undefined ? 6.4 : ETAPA[a.status], eb = ETAPA[b.status]===undefined ? 6.4 : ETAPA[b.status]; if(ea!==eb) return ea-eb;   // "Conferir condicional" (precond) também aparece, logo antes da fila (Marcus, 24/11/2026: listagem criada no app tem que aparecer inteira)
        var pa = fila.indexOf(a), pb = fila.indexOf(b); if(pa>=0 && pb>=0) return pa-pb;
        return a.ordem-b.ordem; });
    var g = chaveGrupo(l);
    porGrupo[g] = l;
    ks.forEach(function(k){
      var pos = fila.indexOf(k), tipo = TIPO_KIT[k.tipoKit] || TIPO_KIT.acerto_kit, semKit = !!SEM_KIT[k.tipoKit], ac = andamentoCond(k), rp = condResumoPre(k);
      var media = semKit ? "—" : k.tipoKit.indexOf("kit_novo")===0 ? "Nova" : k.tipoKit==="reposicao" ? "Reposição" : k.status==="semvalor" ? "—" : k.vendas.length ? BK(media3(k.vendas)) : "Sem vendas";
      // 03/12/2026 (Marcus): sem bloco "Aguardando impressão" na aba; condicional em Falta aparece só como "Pendente" na coluna Situação
      var sit = faltaPeca(k) ? FALTA_LB[k.status] : k.pausadoEm ? "Pausado" : (k.status==="precond" && rp.faltas) ? "Pendente" : STATUS_LB[k.status];
      linhas.push({id:k.id, k:k, l:l, grupo:g,
        ordem:k.designada ? "Pedido" : pos>=0 ? (pos+1)+"º" : "—", hora:meiaHora(k.horaAtend), nome:(k.prio ? "★ " : "")+k.rev, tipo:tipo[1], pref:textoPref(k)==="Sem preferências" ? "Não" : "Sim",
        media:media, valor:semKit ? "—" : k.status==="semvalor" ? "Sem valor" : (k.valor!=null ? BK(k.valor) : "—"),
        sit:sit, mont:k.montId ? nomeDe(k.montId) : "—", fazer:k.status==="pendente" || k.status==="ajuste" ? "Montar" : k.status==="montando" ? "Abrir" : k.status==="montado" ? "Bipar" : k.status==="bipado" ? "Liberar" : "—",
        tmont:k.status==="montando" ? (k.pausadoEm ? "pausado" : "montando") : (tempoFim(k.tempoM, k.fimM) || "—"),
        cond:k.status==="precond" ? (rp.faltas ? rp.sit : rp.nums.length ? rp.feitas+" de "+rp.nums.length : "—") : ac.total ? (ac.faltas ? ac.faltas+" falta" : ac.feitas+" de "+ac.total) : "—",
        condn:rp.nums.length ? rp.nums.join(" ") : "—",
        bip:k.bipId ? nomeDe(k.bipId) : "—", tbip:k.status==="bipando" ? "bipando" : (k.fimB ? tempoFim(k.fimB-k.iniB, k.fimB) : "—"),
        nova:condNovas(k).length ? condNovas(k).join(", ") : "—", acao:"", dm:semKit ? "—" : etapaM(k).dm || "—", etapa:etapaDe({k:k, l:l}).txt,
        eL:"Feito", eC:etapaFeita(k, "Condicionais") ? "Feito" : "Pendente", eM:etapaFeita(k, "Montagem") ? "Feito" : "Pendente", eB:etapaFeita(k, "Bipagem") ? "Feito" : "Pendente", eP:etapaFeita(k, fimDoKit(k)) ? "Feito" : "Pendente", eR:etapaFeita(k, "Retirada") ? "Feito" : "Pendente"});
    });
  });

  var celNome = function(l){
    var k = l.k;
    var tag = function(txt, titulo, cor){ return e("span",{className:"ml-1.5 "+cor, title:titulo}, txt); };   // 01/12/2026: estado só pela cor do texto, sem retângulo (padrão do Consolidado)
    return e("span",{title:k.rev+(k.atrasado ? " · pedido fora do prazo" : "")+(k.autorizadoPor ? " · autorizado por "+nomeDe(k.autorizadoPor) : "")},
      k.prio && e("span",{title:"Prioritário"}, "★ "), k.rev,
      k.atrasado && tag("Atrasado", "Pedido fora do prazo", "text-destructive"),
      modalidadeDe(s, k.rev)==="prata" && tag("Prata", "Kit 100% Prata", "text-primary"));
  };
  // 01/12/2026 (Marcus): voltou o layout das colunas de ANTES da redução a 4 colunas (só a apresentação; dados, filtros, permissões e funções ficam). O Marcus revisa as colunas depois.
  var celMont = function(k){
    if(semMontador(k)) return e("span",{className:"font-semibold text-destructive", title:"Este kit não tem montador informado. A bipagem e a comissão da bipadora só valem com montador."}, "Sem montador");
    return k.montId ? nomeDe(k.montId) : vazio;
  };
  var cols = [
    // 03/12/2026 (Marcus): uma linha só por revendedora; horário e nome voltam a ser colunas (o bloco de duas linhas de 02/12 saiu)
    {k:"hora", t:"Horário", render:function(v){ return e("span",{className:MONO+" whitespace-nowrap", title:"Horário que a representante cadastrou na agenda para esta revendedora"}, v); }},   // 02/12/2026: o horário exato do cadastro (k.horaAtend, HH:MM), sem estimativa; sem cadastro = —
    {k:"nome", t:"Revendedora", titulo:true, render:function(v, l){ return celNome(l); }},
    {k:"tipo", t:"Tipo"},
    {k:"pref", t:"Pref.", cor:function(l){ return l.pref==="Sim" ? "text-success font-semibold" : "text-destructive font-semibold"; }}]
    .concat(sup ? [{k:"media", t:"Média"}, {k:"valor", t:"Valor do kit", render:function(v, l){ var k = l.k; return SEM_KIT[k.tipoKit] ? vazio : e("div",{onClick:parar}, e(KitValor,{k:k, ro:!sup, key:k.id+":"+k.valor+":"+k.status})); }}] : [])
    .concat([
    // 03/12/2026 (Marcus: "uma coluna para cada situação, igual da linha do tempo"): no lugar de Situação, Fazer, Condicionais e Conferência entram as etapas da linha do tempo, uma coluna cada.
    // Etapa feita = "Feito" (verde); a etapa da vez mostra o botão de antes (Conferir, Montar, Abrir, Bipar, Liberar); as demais = "Pendente".
    {k:"eC", t:"Condicionais", render:function(v, l){ return celEtapa(l, "Condicionais"); }},
    {k:"eM", t:"Montagem", render:function(v, l){ return celEtapa(l, "Montagem"); }},
    // 07/12/2026 (Marcus): DevMaster = a emissão da condicional nova (kit feito), separada da montagem e da bipagem. Feito · cond. N / Conferir / Não emitido / Não verificado
    {k:"dm", t:"DevMaster", cor:function(l){ return /^Feito/.test(l.dm) ? "text-success font-semibold" : l.dm==="Conferir" ? "text-warning font-semibold" : l.dm==="Não verificado" ? "text-white/60" : ""; }},
    {k:"eB", t:"Bipagem", render:function(v, l){ return celEtapa(l, "Bipagem"); }},   // 03/12/2026 (Marcus): bipagem pronta = coluna com o tom um pouco diferente; coluna Kit na prateleira saiu
    {k:"eR", t:"Retirada", render:function(v, l){ return celEtapa(l, "Retirada"); }},
    {k:"mont", t:"Responsável", render:function(v, l){ return celMont(l.k); }},
    {k:"tmont", t:"Tempo", render:function(v, l){ var k = l.k; return k.status==="montando" ? (k.pausadoEm ? e("span",{className:"text-white"}, "pausado") : e(Relogio,{k:k, curto:true, className:"font-semibold text-primary"})) : e("span",{className:MONO}, v); }},
    {k:"bip", t:"Bipadora", render:function(v, l){ var k = l.k; return k.bipId ? e("span",{className:k.bipId===euBip ? "font-semibold text-primary" : ""}, nomeDe(k.bipId)) : vazio; }},
    {k:"tbip", t:"Bipagem", render:function(v, l){ var k = l.k; return k.status==="bipando" ? e(RelogioB,{desde:k.iniB, curto:true, className:"font-semibold text-primary"}) : e("span",{className:MONO}, v); }},
    {k:"nova", t:"Nova cond."},
    {k:"acao", t:"Ações", render:function(v, l){ return sup ? e("div",{className:"flex justify-center", onClick:parar}, e(MenuAcoes,{k:l.k, abrirRetirada:function(){ p.abrir("ret", l.l.id); }, naLinha:function(){ setFichaId(l.k.id); }})) : vazio; }}]);
  // coluna vazia em TODAS as linhas some (montadora, bipadora e nova condicional)
  var temMont = linhas.some(function(x){ return x.mont!=="—" || x.tmont!=="—"; }), temBip = linhas.some(function(x){ return x.bip!=="—" || x.tbip!=="—"; });
  // 02/12/2026 (Marcus): saem da TABELA Pref., Média, Bipagem e Ações (só visual: os dados e as funções continuam no card, em linhas.pref/media e no menu ⋯ do card)
  cols = cols.filter(function(c){ return ["pref", "media", "tbip", "acao", "nova"].indexOf(c.k)<0; });
  cols = cols.filter(function(c){ return !((c.k==="mont" || c.k==="tmont") && !temMont) && !((c.k==="bip" || c.k==="tbip") && !temBip); });

  // aberto ou recolhido: o que a pessoa escolheu (p.fechadas[g] = true recolhe, false abre); sem escolha, listagem concluída vem recolhida e as pendentes (inclusive atrasadas) abertas
  // 03/12/2026 (Marcus): todas as listagens SEMPRE abertas, sem seta para recolher
  var abertaGrupo = function(){ return true; };
  // linha do grupo: representante, dia, horário e, para a supervisão, os botões da listagem (Confirmar valores, Última hora, Retirada)
  var linhaGrupo = function(g, ls){
    var l = porGrupo[g] || ls[0].l, todos = s.kits.filter(function(k){ return k.lid===l.id; });
    var prontos = todos.filter(function(k){ return k.status==="bipado"; }).length, semValor = todos.filter(function(k){ return k.status==="semvalor"; }).length;
    var FONTE_GRUPO = "14px";   // padrao-ok: título da listagem maior e em negrito (era 12 px; antes 10 px), pedido do Marcus em 03/12/2026
    // 03/12/2026 (Marcus): título da listagem em blocos de uma linha só, do tamanho uniforme, como a barra de filtros do topo: Representante / Data / Horário / Kits
    var iso = String(l.data||"").slice(0, 10), dataBr = iso.length===10 ? iso.slice(8, 10)+"/"+iso.slice(5, 7)+"/"+iso.slice(0, 4) : "Sem data";
    // 03/12/2026 (Marcus): título da listagem em blocos de uma linha só, do tamanho uniforme, só no canto esquerdo: Representante / Data / Horário / Kits
    var blocosTxt = [nomeProprio(l.rep), dataBr, horaCurta(l.horario), ls.length+(ls.length===1 ? " kit" : " kits")];
    if(l.viagem) blocosTxt.push("Viagem para "+l.destino);
    var blocoCls = "flex min-w-0 items-center justify-center whitespace-nowrap border-r border-white/25 px-2 last:border-r-0";
    var txt = blocosTxt.map(function(x, i){ return e("div",{key:i, className:blocoCls}, e("span",{style:{fontSize:FONTE_GRUPO, fontWeight:700}}, x)); });
    var cont = contarMontagem(ls.map(function(x){ return x.k; }).filter(function(k){ return !SEM_KIT[k.tipoKit]; }), dmSit.sit, dmSit.fora);
    var contTxt = GRUPOS_MONTAGEM.map(function(g){ return g[1]+" "+cont[g[0]]; }).join(" | ");   // 07/12/2026 (Marcus): Pendentes | Montando | Separados | Feitos | Conferir
    var botoes = sup && semValor>0 ? e("div",{className:"flex items-center gap-1.5", onClick:parar}, e(Bt,{titulo:"Confirmar os valores sugeridos", onClick:function(){ d({type:"CONFIRMAR_SUGERIDOS", lid:l.id}); }}, "Confirmar valores")) : null;
    return {span:cols.length, rotulo:e("div",{className:"flex min-h-7 items-stretch justify-between gap-4"}, e("div",{className:"grid items-stretch border-r border-white/25", style:{gridTemplateColumns:"var(--col1, 11rem) 6.5rem 4.5rem 4.5rem"+(l.viagem ? " 12rem" : "")}}, txt), e("div",{className:"flex items-center gap-2 px-2"}, e("span",{className:"whitespace-nowrap text-[13px] font-semibold", title:"Kits desta listagem: montagem e DevMaster"}, contTxt), botoes)), resto:[]};   // blocos só no canto esquerdo, larguras fixas (iguais em todas as listagens)
  };

  // 03/12/2026 (Marcus): na virada de um dia para o outro, uma linha "Listagens do dia" com o resumo: listagens, atendimentos (kits) e representantes daquele dia
  var diaDoGrupo = function(g){ return String(g).slice(0, 10); };
  var secaoDia = function(g, vis, i){
    var dia = diaDoGrupo(g); if(i>0 && diaDoGrupo(vis[i-1].grupo)===dia) return null;
    var ds = vis.filter(function(x){ return diaDoGrupo(x.grupo)===dia; }), gs = {}, rs = {};
    ds.forEach(function(x){ gs[x.grupo] = 1; rs[nomeProprio(x.l && x.l.rep)] = 1; });
    var nl = Object.keys(gs).length, nr = Object.keys(rs).length;
    return e("div",{className:"flex min-h-8 items-center justify-center"}, e("span",{style:{fontSize:FONTE_DIA, fontWeight:900}}, "Listagens do dia · "+tituloAba(dia)+" · "+nl+(nl===1 ? " listagem" : " listagens")+" · "+ds.length+(ds.length===1 ? " atendimento" : " atendimentos")+" · "+nr+(nr===1 ? " representante" : " representantes")));
  };
  var FONTE_DIA = "16px";   // padrao-ok: linha de resumo do dia bem visível (roxa, 16 px, letra grossa), pedido do Marcus em 03/12/2026
  // células com 8 px de cada lado; a linha do grupo (cabeçalho azul da listagem) leva o azul do bloco, como o título do Consolidado
  var AJUSTE = " [&_tbody_tr_td]:!px-2 [&_thead_tr_th]:!px-2 [&_tbody_tr_td[colspan]]:!bg-[var(--bloco-titulo)] [&_tbody_tr_td[colspan]]:!p-0 [&_tbody_tr.bipada-ok_td]:!bg-emerald-500/25 [&_tbody_tr:nth-child(n)_td[data-secao][colspan]]:!bg-[#5B3A9E] [&_tbody_tr:nth-child(n)_td[data-secao][colspan]]:!border-0 [&_tbody_tr:nth-child(n):has(+tr>td[data-secao])_td[data-espaco][colspan]]:!border-b-0 [&_tbody_tr:nth-child(n):has(>td[data-secao])+tr_td[data-espaco][colspan]]:!border-t-0 [&_tbody_tr:nth-child(n)_td[data-secao][colspan]_span]:!font-black [&_tbody_tr_td[colspan]_span]:!font-bold [&_tbody_tr>:first-child:not([data-espaco])]:!border-l-[0.92px] [&_tbody_tr>:first-child:not([data-espaco])]:!border-l-white [&_tbody_tr>:last-child:not([data-espaco])]:!border-r-[0.92px] [&_tbody_tr>:last-child:not([data-espaco])]:!border-r-white [&_tbody_tr:last-child>td]:!border-b-[0.92px] [&_tbody_tr:last-child>td]:!border-b-white [&_tbody_tr:first-child>td]:!border-t-[0.92px] [&_tbody_tr:first-child>td]:!border-t-white [&_table_tbody_tr:not(.snap-start)]:![scroll-snap-align:none] [&_table_tbody_tr:first-child:nth-child(n)]:![scroll-snap-align:start] [&_tbody_tr:has(+tr>td[data-espaco])>td]:!border-b-[0.92px] [&_tbody_tr:has(+tr>td[data-espaco])>td]:!border-b-white [&_tbody_tr.snap-start]:[scroll-snap-stop:always] [&_tbody_tr:has(>td[data-espaco])]:!h-2 [&_.overflow-x-auto]:snap-y [&_.overflow-x-auto]:snap-mandatory [&_tbody_tr:nth-child(n)_td[data-espaco][colspan]]:!h-2 [&_tbody_tr:nth-child(n)_td[data-espaco][colspan]]:!border-x-0 [&_tbody_tr:nth-child(n)_td[data-espaco][colspan]]:!border-y-[0.92px] [&_tbody_tr:nth-child(n)_td[data-espaco][colspan]]:!border-y-white [&_tbody_tr:nth-child(n)_td[data-espaco][colspan]]:!bg-[#0b1530] [&_tbody_tr:nth-child(n)_td[data-espaco][colspan]]:!p-0";   // 03/12/2026: bloco fechado por linhas brancas finas dos lados e embaixo   // 03/12/2026 (Marcus): título da listagem 20% maior (10 → 12 px); entre uma listagem e outra há um espacinho com linha branca fina no fim de uma e no início da outra (faixa dentro do título, em linhaGrupo)
  var aberta = fichaId && linhas.find(function(x){ return x.id===fichaId; });
  // ficha da conferência de condicionais: Anterior / Próxima andam só pelos kits que têm condicional a conferir (ou liberados hoje), como na antiga tela Condicionais
  var listaCond = linhas.filter(function(x){ return x.k.status==="precond" || condLiberadaHoje(x.k) || !!(x.k.cond && x.k.cond.liberadoEm); });
  var abertaCond = condId && linhas.find(function(x){ return x.id===condId; });
  return e("div",{className:"flex min-h-0 flex-1 flex-col"},
    janelaKit && e(JanelaMontar,{key:janelaKit, kitId:janelaKit, fechar:function(){ setJanelaKit(null); }}),
    aberta && e(FichaKit,{key:aberta.id, s:s, d:d, k:aberta.k, l:aberta.l, sup:sup, euBip:euBip, abrindo:abrindo, lista:linhas, abrirRet:function(){ p.abrir("ret", aberta.l.id); }, etapa:etapaDe, pode:!!p.pode, fechar:function(){ setFichaId(null); }, ir:setFichaId}),
    erroAbrir && e("div",{role:"alert", className:"fixed bottom-6 left-1/2 z-[95] flex -translate-x-1/2 items-center gap-3 rounded border border-white/60 bg-[#2D5190] px-3 py-2 text-[13px] text-white shadow-lg"},
      e("span",null, "Não foi possível abrir a montagem de "+nomeProprio(erroAbrir.k.rev)+": "+erroAbrir.msg),
      e(Bt,{principal:true, onClick:function(){ var kk = erroAbrir.k; ser[1](null); abrirKit(kk); }}, "Tentar novamente"),
      e(Bt,{onClick:function(){ ser[1](null); }}, "Fechar")),
    abertaCond && e(FichaCondicional,{key:"c"+abertaCond.id, k:abertaCond.k, l:abertaCond.l, lista:listaCond, d:d, kits:s.kits, usuario:s.usuario, pode:!!p.pode, fechar:function(){ setCondId(null); }, ir:setCondId}),
    e("div",{ref:refLista, onScrollCapture:function(ev){ if(ev.target && ev.target.classList && ev.target.classList.contains("overflow-x-auto")) POS_LISTA = ev.target.scrollTop; }, style:{"--lh":"22px", zoom:0.85}, className:CLS_FINA_ESPACO+TAB_PAL+AJUSTE+" [&_td[colspan]]:!text-white [&_tr]:!cursor-default [&_td]:!cursor-default"},
      e(TabelaPlanilha,{key:"fila", fina:true, semFiltro:true, cols:cols, linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true, semCaixaAlta:true, semMao:true,
        agrupar:"grupo", linhaCls:function(l){ return etapaFeita(l.k, "Bipagem") ? "bipada-ok" : ""; }, linhaGrupo:linhaGrupo, secaoGrupo:secaoDia, grupoEsquerda:true, cabPorGrupo:true, espacoGrupo:"h-2",
        grupoAberto:abertaGrupo, aoGrupo:function(){},
        aoClicar:function(l){ setFichaId(l.k.id); },   // clicar na revendedora abre o card central (o botão da próxima ação está no topo dele)
        vazio:tudoNoBanco() ? "Nenhum kit nas listagens." : "Carregando listagens…"})),
    e(Rodape));   // 01/12/2026 (Marcus): barra azul inferior SEM texto, colada no fim da tela
}

export { FilaPlanilha, FichaKit, chaveGrupo, listagemConcluida, nomeProprio };
