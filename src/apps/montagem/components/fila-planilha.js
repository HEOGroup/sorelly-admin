// Sorelly Admin · montagem e bipagem — components/fila-planilha.js
// A FILA das Listagens no padrão do Financeiro (Marcus, 16/11/2026: "a tela de listagens do dia no padrão azul"): UMA tabela (TabelaPlanilha) com uma linha por kit,
// agrupada por listagem (representante, dia, horário), filtro e ordem no cabeçalho de cada coluna, texto de 13 px, sem chips, sem faixa de totais e sem barra de filtros.
// Faz tudo o que a fila antiga (components/fila.js, que continua no projeto só pelo ETAPA) fazia: valor clicável, Montar, Bipar, Ações (⋯) e os botões de cada listagem
// (Confirmar valores, Última hora, Retirada) na linha do grupo. Clicar numa revendedora abre a FICHA dela (janela com barra azul, como a do Contas a pagar e a das Condicionais):
// dados do kit, andamento, condicionais (pegou, conferiu, falta) e, para a supervisão, o valor do kit e o finalizar da bipagem.
// Sem as etiquetas Só Encomendas e Mesa maior (Marcus: "nada a ver"); a regra delas também foi desligada em config.js. A coluna Condicionais é só texto (quantas já foram pegas).
// Dinheiro (média, valor do kit, vendas) só aparece para a supervisão; montadora e bipadora nunca veem valores.
import { LinhaFinalizar } from "@/apps/montagem/components/condicionais";
import { ETAPA, tempoFim } from "@/apps/montagem/components/fila";
import { JanelaMontar } from "@/apps/montagem/components/janela-montar";
import { KitValor, eventosDoKit } from "@/apps/montagem/components/kit-valor";
import { BlocoPainel, PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
import { tituloAba } from "@/apps/montagem/components/menu-dias";
import { MenuAcoes } from "@/apps/montagem/components/menu-acoes";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { CLS_FINA_ESPACO } from "@/apps/montagem/components/planilha-cheia";
import { FichaCondicional, corSit } from "@/apps/montagem/components/ficha-condicional";
import { Rodape, TAB_PAL, refAjuste } from "@/apps/montagem/components/visual-consolidado";
import { condEstado, condLiberadaHoje, condNovas, condNums, condResumoPre } from "@/apps/montagem/domain/condicionais";
import { modalidadeDe } from "@/apps/montagem/domain/consignado";
import { nomeDe, papelDe } from "@/apps/montagem/domain/equipe";
import { ehEncomendas, filaMontagem, nomesEncomendas, semMontador, soEncomendas } from "@/apps/montagem/domain/regras";
import { pkResumoRevendedora, pkSituacao } from "@/apps/montagem/domain/preferencias-kit";
import { SEM_KIT, STATUS_LB, TIPO_KIT } from "@/apps/montagem/domain/status";
import { media3 } from "@/apps/montagem/domain/vendas";
import { BK, minutos } from "@/apps/montagem/lib/format";
import { prefDoApp, usePrefsApp } from "@/apps/montagem/lib/prefs-app";
import { tudoNoBanco } from "@/apps/montagem/lib/sync-modulos";
import { use } from "@/apps/montagem/state/context";
import { MONO } from "@/apps/montagem/ui/input";
import { Relogio, RelogioB } from "@/apps/montagem/ui/relogio";
import { e, useState } from "@/shared/react";

var parar = function(ev){ ev.stopPropagation(); };   // botão dentro da linha não abre a ficha
// cor SÓ do estado, na letra da coluna Situação (nada de selo colorido)
var COR_SIT = {bipado:"text-success", retirado:"text-success", supervisao:"text-white", semvalor:"text-white", ajuste:"text-destructive", montando:"text-primary", bipando:"text-primary"};
// botão pequeno de contorno branco, sem fundo cinza; o principal leva o azul do bloco (o mesmo da tela Condicionais)
var BTN = "inline-flex h-[18px] min-w-16 items-center justify-center gap-1 whitespace-nowrap rounded border px-2 text-[10px] font-semibold text-white hover:bg-white/10 disabled:opacity-40 ";   // botão de 18 px, padrão compacto de 25/11/2026
function Bt(p){
  return e("button",{type:"button", onClick:p.onClick, disabled:p.off, title:p.titulo, "aria-label":p.rotulo, className:(p.estreito ? BTN.replace("min-w-16", "w-[18px] min-w-0").replace("px-2.5", "px-0") : BTN)+(p.principal ? "border-white bg-[var(--bloco-titulo)] hover:brightness-125" : "border-white/60 bg-transparent")}, p.children);
}
var vazio = e("span",null,"—");
var POS_LISTA = 0;   // rolagem da tabela, guardada fora do componente: sobrevive a abrir e fechar a tela da montagem
// "15:00" vira 15h e "15:30" vira 15h30 (Marcus, 24/11/2026: horário nunca quebra)
function horaCurta(v){ var m = /^(\d{1,2}):(\d{2})$/.exec(String(v||"")); return m ? (+m[1])+"h"+(m[2]==="00" ? "" : m[2]) : String(v||"—"); }
// chave do grupo de uma listagem: dia | horário | representante | id (a tabela ordena os grupos pela chave, então saem em ordem de data e de horário)
function chaveGrupo(l){ return String(l.data||"sem-data").slice(0, 10)+"|"+String(minutos(l.horario)).padStart(4, "0")+"|"+l.rep+"|"+l.id; }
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
function etapasDoKit(k){
  var st = k.status, c = k.cond || {};
  var depois = function(lista){ return lista.indexOf(st)>=0; };
  return [
    {rot:"Solicitado na listagem", feito:true, quando:dataHora(k.criadoEm)},
    {rot:"Condicionais confirmadas", feito:!!c.liberadoEm || !depois(["semvalor", "precond"]), quando:dataHora(c.liberadoEm)},
    {rot:"Kit bipado para saída", feito:!!k.fimB || depois(["bipado", "retirado", "acertado"]), quando:dataHora(k.fimB)},
    {rot:"Representante retirou na empresa", feito:!!k.retEm || depois(["retirado", "acertado"]), quando:dataHora(k.retEm)},
    {rot:"Acerto feito pela representante", feito:!!k.acertadoEm || st==="acertado", quando:dataHora(k.acertadoEm)},
    {rot:"Kit devolvido à empresa", feito:!!k.devolvidoEm, quando:dataHora(k.devolvidoEm)},
    {rot:"Retorno bipado", feito:!!k.retornoBipadoEm, quando:dataHora(k.retornoBipadoEm)},
    {rot:"Faturado", feito:!!k.faturadoEm, quando:dataHora(k.faturadoEm)}];
}

// FICHA do kit (01/12/2026, Marcus): card no centro, no estilo da ficha do Consolidado. Topo: nome, kit, etapa atual e o botão da próxima ação (abre o fluxo que já existe).
// Esquerda: dados em tabelas (representante, atendimento, últimas vendas, média, venda do app). Direita: linha do tempo do kit. Abaixo: andamento, condicionais, finalizar bipagem (supervisão) e Ações.
function FichaKit(p){
  var s = p.s, d = p.d, k = p.k, l = p.l, sup = p.sup, lista = p.lista, papel = sup ? "sup" : p.euBip ? "b" : "m";
  var idx = lista.findIndex(function(x){ return x.k.id===k.id; }), ant = idx>0 ? lista[idx-1] : null, prox = idx>=0 && idx<lista.length-1 ? lista[idx+1] : null;
  var tipo = TIPO_KIT[k.tipoKit] || TIPO_KIT.acerto_kit, semKit = !!SEM_KIT[k.tipoKit], sit = k.pausadoEm ? "Pausado" : STATUS_LB[k.status];
  var et = p.etapa({k:k, l:l}), temAcao = !!et.fn;
  var rotAcao = k.status==="precond" ? "Conferir condicionais" : String(et.txt).replace(/\s*›$/, "");
  var dia = tituloAba(String(l.data||"sem-data").slice(0, 10));
  var nums = condNums(k), novas = condNovas(k), ev = eventosDoKit(s, k, sup);
  var linha = function(a, b, cor){ return e("div",{key:a, className:"flex items-center justify-between gap-3 border-b border-white/15 px-3 py-1 text-[10px]"}, e("span",{className:"font-normal opacity-80"}, a), e("span",{className:"font-semibold "+(cor || "")}, b)); };
  var titulo = function(t){ return e("p",{className:"px-3 pb-0.5 pt-2 text-[10px] font-semibold"}, t); };
  var daDev = !!(k.cond && k.cond.valorBuscaEm), vs = k.vendas || [];
  var ROT_V = daDev ? ["Venda mais recente", "Venda anterior", "Venda mais antiga"] : ["Mês atual (app)", "Mês anterior", "2 meses atrás"];
  var vApp = typeof k.vendeuMes==="number" && k.vendeuMes>0 ? k.vendeuMes : (!daDev && vs.length && vs[0]>0 ? vs[0] : null);
  var esquerda = [titulo("Dados da revendedora"),
    linha("Cadastro", k.codRev || "—"), linha("Representante", l.rep), linha("Listagem", dia+" · "+horaCurta(l.horario)+(l.viagem ? " · viagem para "+l.destino : "")), linha("Tipo", tipo[1]),
    linha("Atendimento agendado", k.horaAtend ? dia.replace(/ ·.*$/, "")+" · "+horaCurta(k.horaAtend) : "—"),
    linha("Montadora", k.montId ? nomeDe(k.montId) : "—"), linha("Bipadora", k.bipId ? nomeDe(k.bipId) : "—"),
    linha("Tempo de montagem", k.status==="montando" ? e(Relogio,{k:k, curto:true, className:"font-semibold text-primary"}) : (tempoFim(k.tempoM, k.fimM) || "—")),
    linha("Tempo de bipagem", k.status==="bipando" ? e(RelogioB,{desde:k.iniB, curto:true, className:"font-semibold text-primary"}) : (k.fimB ? tempoFim(k.fimB-k.iniB, k.fimB) : "—"))];
  if(sup && !semKit) esquerda = esquerda.concat([titulo("Últimas vendas"),
    vs.length ? vs.map(function(v, i){ return linha(ROT_V[i] || "Venda "+(i+1), BK(v)); }) : linha("Vendas", "Sem vendas"),
    linha("Média das vendas", vs.length ? BK(media3(vs)) : "Sem vendas"), linha("Venda do app · ciclo atual", vApp!==null ? BK(vApp) : "Sem venda no app"),
    linha("Valor do kit", e(KitValor,{k:k, ro:false, key:k.id+":"+k.valor+":"+k.status}))]);
  var direita = [titulo("Linha do tempo · "+tipo[1])].concat(etapasDoKit(k).map(function(x, i, todas){
    var ultimo = i===todas.length-1;
    return e("div",{key:x.rot, className:"relative flex items-center gap-3 px-3 py-1.5 text-[10px]"},
      !ultimo && e("span",{"aria-hidden":"true", className:"absolute left-[18px] top-[18px] h-full w-px bg-success/70"}),
      e("span",{"aria-hidden":"true", className:"relative z-[1] h-[7px] w-[7px] shrink-0 rounded-full border "+(x.feito ? "border-success bg-success" : "border-white/60 bg-transparent")}),
      e("span",{className:"flex-1 font-semibold"+(x.feito ? "" : " opacity-60")}, x.rot),
      e("span",{className:MONO+" "+(x.feito ? "" : "opacity-60")}, x.feito ? (x.quando || "Sem horário") : "Pendente"));
  }));
  var botaoAcao = temAcao ? e(Bt,{principal:true, titulo:"Abrir o fluxo deste kit", onClick:function(){ if(et.dentro){ var alvo = document.getElementById("fin-"+k.id); if(alvo) alvo.scrollIntoView({block:"center"}); return; } p.fechar(); et.fn(); }}, rotAcao+" ›")
    : e("span",{className:"text-[10px] font-semibold "+(et.cor || "")}, et.txt);
  var cel = function(rot, valor){ return e("div",{key:rot, className:"min-w-0 border-b border-r border-white/25 px-3 py-1 text-center"}, e("p",{className:"text-[10px] font-normal opacity-80"}, rot), e("div",{className:"flex items-center justify-center text-[10px] font-semibold"}, valor)); };
  var faixa = function(t){ return e("p",{className:"border-b border-t border-white/25 px-3 py-1 text-center text-[10px] font-semibold"}, t); };
  return e("div",{className:"fixed inset-0 z-[80] flex justify-center overflow-y-auto bg-black/70 p-3 md:p-6", onClick:function(ev0){ if(ev0.target===ev0.currentTarget) p.fechar(); }},
    e("div",{className:PADRAO_BLOCOS+" m-auto w-full max-w-4xl rounded-lg bg-[#14171c] text-[10px] [&>section]:!bg-[#14171c]"},
      e(BlocoPainel,{titulo:"Ficha da revendedora · "+k.rev, dir:e("span",{className:k.pausadoEm ? "text-white" : (COR_SIT[k.status] || "")}, sit)},
        e("div",{className:"grid grid-cols-2 md:grid-cols-4 [&>div:nth-child(4n)]:md:border-r-0"}, cel("Revendedora", k.rev), cel("Kit", tipo[1]), cel("Etapa atual", e("span",{className:k.pausadoEm ? "text-white" : (COR_SIT[k.status] || "")}, sit)), cel("Próxima ação", botaoAcao)),
        e("div",{className:"grid md:grid-cols-2"}, e("div",{className:"border-r border-white/25"}, esquerda), e("div",null, direita)),
        nums.length>0 && faixa("Condicionais"),
        nums.map(function(n){ var st = condEstado(k, n), feito = papel==="b" ? st.b : papel==="m" ? st.m : st.m && st.b;
          var marca = function(rot, pp, marcado){ return e("label",{className:"inline-flex cursor-pointer items-center gap-1.5"+(st.falta ? " opacity-60" : "")}, e("input",{type:"checkbox", checked:marcado, disabled:st.falta, onChange:function(){ d({type:"COND_CHK", id:k.id, num:n, papel:pp, v:!marcado, por:s.usuario}); }}), rot); };
          return e("div",{key:n, className:"flex min-h-[18px] flex-wrap items-center justify-center gap-x-5 gap-y-1 border-b border-border px-3 py-1 text-[10px]"},
            e("b",{className:MONO+" w-24 text-center"}, n),
            e("span",{className:"w-24 text-center font-semibold "+(st.falta ? "text-destructive" : st.imp ? "text-primary" : feito ? "text-success" : "text-white")}, st.falta ? "Falta" : st.imp ? "Impressa" : feito ? "Conferida" : "A conferir"),
            (papel==="m" || papel==="sup") && marca(papel==="sup" ? "Montadora pegou" : "Peguei", "m", st.m),
            (papel==="b" || papel==="sup") && marca(papel==="sup" ? "Bipadora conferiu" : "Conferi", "b", st.b),
            !st.falta && !st.imp && !feito && e(Bt,{onClick:function(){ d({type:"COND_FALTA", id:k.id, num:n, por:s.usuario}); }}, "Falta"),
            st.falta && sup && e(Bt,{onClick:function(){ d({type:"COND_IMPRESSA", id:k.id, num:n, por:s.usuario}); }}, "Imprimi")); }),
        novas.length>0 && e("p",{className:"border-b border-border px-3 py-1 text-center"}, novas.length>1 ? "Novas condicionais: " : "Nova condicional: ", e("b",{className:MONO+" font-semibold"}, novas.join("   "))),
        ev.length>0 && faixa("Andamento"),
        ev.map(function(x, i){ return e("div",{key:i, className:"grid grid-cols-[9rem_1fr] border-b border-border text-[10px]"}, e("div",{className:"border-r border-border px-3 py-1 font-semibold"}, x[0]), e("div",{className:"px-3 py-1"}, x[1])); }),
        sup && k.status==="bipando" && e("div",{id:"fin-"+k.id},
          faixa("Finalizar a bipagem"),
          e("div",{className:"overflow-x-auto border-b border-border px-3 py-2"}, e(LinhaFinalizar,{k:k, fechar:null}))),
        e("div",{className:"flex flex-wrap items-center justify-between gap-2 px-3 py-1.5"},
          e("div",{className:"flex items-center gap-2"}, e(Bt,{off:!ant, onClick:function(){ p.ir(ant.k.id); }}, "‹ Anterior"), e(Bt,{off:!prox, onClick:function(){ p.ir(prox.k.id); }}, "Próxima ›"),
            sup && e(MenuAcoes,{k:k, abrirRetirada:function(){ p.fechar(); p.abrirRet(); }, naLinha:function(){}})),
          e(Bt,{estreito:true, rotulo:"Fechar", titulo:"Fechar", onClick:p.fechar}, "✕")))));
}

function FilaPlanilha(p){
  var cx = use(), s = cx.state, d = cx.dispatch;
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
  var refLista = function(el){ refAjuste(17, true)(el); if(el && !el.__pos){ el.__pos = 1; setTimeout(function(){ var sc = el.querySelector(".overflow-x-auto"); if(sc && POS_LISTA) sc.scrollTop = POS_LISTA; }, 300); } };
  var sup = papelDe(s.usuario)==="supervisao", euBip = papelDe(s.usuario)==="bipadora" ? s.usuario : null;
  var euMont = papelDe(s.usuario)==="montadora", podeMontar = sup || euMont;
  var euBipando = euBip && s.kits.some(function(k){ return k.bipId===euBip && k.status==="bipando"; });

  // Montar e clicar na revendedora levam SEMPRE à tela nova (ficha das preferências com Iniciar montagem) (Marcus, 24/11/2026)
  var abrirKit = function(k){ if(k.status==="precond"){ setCondId(k.id); return; }   // kit esperando a conferência das condicionais: abre a ficha de conferir (ainda não monta)
    var rp = prefDoApp(k.rev); if(p.abrirMontar) p.abrirMontar(rp && rp.id!=null ? rp.id : null, k.id); else setFichaId(k.id); };   // sempre a tela nova (24/11/2026: o bloco antigo não existe mais); sem cadastro no app, a tela nova avisa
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
      var deOutra = st==="pendente" && !!k.designada && k.designada!==s.usuario && !sup;
      if(!podeMontar) return espera("Aguarda montar");
      if(proibido) return espera("Só o setor Encomendas monta", "text-destructive");
      if(deOutra) return espera("Pedido para "+nomeDe(k.designada));
      return acao("Montar kit ›", "Abrir a montagem deste kit", function(){ abrirKit(k); });
    }
    if(st==="montando") return (k.montId===s.usuario || sup) ? acao((k.pausadoEm ? "Retomar montagem ›" : "Continuar montagem ›"), "Abrir a montagem deste kit", function(){ abrirKit(k); }) : espera("Em montagem por "+(k.montId ? nomeDe(k.montId) : "—"), "text-primary");
    if(st==="montado") return euBip ? (euBipando ? espera("Termine o kit atual") : acao("Bipar kit ›", "Iniciar a bipagem deste kit", function(){ d({type:"INICIAR_B", id:k.id, bipId:euBip}); })) : espera("Aguarda bipar");
    if(st==="bipando") return (sup || k.bipId===euBip) ? acao("Finalizar bipagem ›", "Abrir a ficha e finalizar a bipagem", abrirFicha, "text-primary", true) : espera("Em bipagem", "text-primary");
    if(st==="bipado") return sup ? acao("Liberar kit ›", "Fazer a retirada: liberar o kit para a representante", function(){ p.abrir("ret", l.l.id); }, "text-success") : espera("Pronto para liberar", "text-success");
    if(st==="retirado") return espera("Liberado", "text-success");
    if(st==="semvalor") return sup ? acao("Definir valor ›", "Abrir a ficha e definir o valor do kit", abrirFicha, "text-destructive", true) : espera("Falta valor", "text-destructive");
    if(st==="supervisao") return sup ? acao("Conferir kit ›", "Abrir a ficha e conferir o kit", abrirFicha, "text-primary", true) : espera("Em conferência");
    if(st==="condicional") return espera("Na condicional");
    return {txt:"—"};
  };
  // coluna "Fazer" do layout anterior (botões pequenos); a ficha usa etapaDe para o botão do topo
  var celFazer = function(l){
    var k = l.k, st = k.status, grande = soEncomendas(k, s.cfg), proibido = euMont && grande && !ehEncomendas(s, s.usuario);
    var botao = function(txt, off, titulo, principal, fn){ return e("div",{onClick:parar}, e(Bt,{principal:principal, off:off, titulo:titulo, onClick:fn}, txt)); };
    var texto = function(t){ return e("span",{className:"whitespace-nowrap"}, t); };
    var abrirFicha = function(){ setFichaId(k.id); };
    if(st==="pendente" || st==="ajuste"){
      var deOutra = st==="pendente" && !!k.designada && k.designada!==s.usuario && !sup;
      return podeMontar ? botao("Montar", proibido || deOutra, proibido ? "Kit acima do limite: só o setor Encomendas monta ("+nomesEncomendas(s)+")" : deOutra ? "Pedido para "+nomeDe(k.designada) : "Abrir a ficha do kit e iniciar a montagem", true, function(){ abrirKit(k); }) : texto("Aguarda montar");
    }
    if(st==="montando") return (k.montId===s.usuario || sup) ? botao("Abrir", false, "Abrir a ficha deste kit", false, function(){ abrirKit(k); }) : texto("Em montagem");
    if(st==="montado") return euBip ? botao("Bipar", !!euBipando, euBipando ? "Finalize o kit atual antes de iniciar outro" : "Iniciar a bipagem deste kit", true, function(){ d({type:"INICIAR_B", id:k.id, bipId:euBip}); }) : texto("Aguarda bipar");
    if(st==="bipando") return (sup || k.bipId===euBip) ? botao("Finalizar", false, "Abrir a ficha e finalizar a bipagem", true, abrirFicha) : texto("Em bipagem");
    if(st==="bipado") return sup ? botao("Liberar", false, "Fazer a retirada: liberar o kit para a representante", true, function(){ p.abrir("ret", l.l.id); }) : texto("Pronto");
    if(st==="retirado") return texto("Liberado");
    if(st==="semvalor") return texto("Falta valor");
    if(st==="supervisao") return sup ? botao("Conferir", false, "Abrir a ficha e conferir o kit", true, abrirFicha) : texto("Em conferência");
    if(st==="precond" && p.pode) return botao("Conferir", false, condResumoPre(k).ok ? "Tudo conferido: abrir para liberar" : "Abrir a ficha e conferir as condicionais", condResumoPre(k).ok, function(){ setCondId(k.id); });
    if(st==="condicional" || st==="precond") return texto("Na condicional");
    return vazio;
  };

  // UMA linha por kit, agrupada por listagem
  var linhas = [], porGrupo = {};
  (p.listagens||[]).forEach(function(l){
    var ks = s.kits.filter(function(k){ return k.lid===l.id && (!p.filtroKit || p.filtroKit(k, l)); })
      .sort(function(a, b){
        if(a.prio!==b.prio) return a.prio ? -1 : 1;   // 1) prioritários primeiro; 2) mais adiantados em cima; 3) posição na fila; 4) ordem da listagem
        var ea = ETAPA[a.status]===undefined ? 6.4 : ETAPA[a.status], eb = ETAPA[b.status]===undefined ? 6.4 : ETAPA[b.status]; if(ea!==eb) return ea-eb;   // "Conferir condicional" (precond) também aparece, logo antes da fila (Marcus, 24/11/2026: listagem criada no app tem que aparecer inteira)
        var pa = fila.indexOf(a), pb = fila.indexOf(b); if(pa>=0 && pb>=0) return pa-pb;
        return a.ordem-b.ordem; });
    var g = chaveGrupo(l);
    porGrupo[g] = l;
    ks.forEach(function(k){
      var pos = fila.indexOf(k), tipo = TIPO_KIT[k.tipoKit] || TIPO_KIT.acerto_kit, semKit = !!SEM_KIT[k.tipoKit], ac = andamentoCond(k), rp = condResumoPre(k);
      var media = semKit ? "—" : k.tipoKit.indexOf("kit_novo")===0 ? "Nova" : k.tipoKit==="reposicao" ? "Reposição" : k.status==="semvalor" ? "—" : k.vendas.length ? BK(media3(k.vendas)) : "Sem vendas";
      var sit = k.pausadoEm ? "Pausado" : STATUS_LB[k.status];
      linhas.push({id:k.id, k:k, l:l, grupo:g,
        ordem:k.designada ? "Pedido" : pos>=0 ? (pos+1)+"º" : "—", hora:k.horaAtend || "—", nome:(k.prio ? "★ " : "")+k.rev, tipo:tipo[1], pref:textoPref(k)==="Sem preferências" ? "Não" : "Sim",
        media:media, valor:semKit ? "—" : k.status==="semvalor" ? "Sem valor" : (k.valor!=null ? BK(k.valor) : "—"),
        sit:sit, mont:k.montId ? nomeDe(k.montId) : "—", fazer:k.status==="pendente" || k.status==="ajuste" ? "Montar" : k.status==="montando" ? "Abrir" : k.status==="montado" ? "Bipar" : k.status==="bipado" ? "Liberar" : "—",
        tmont:k.status==="montando" ? (k.pausadoEm ? "pausado" : "montando") : (tempoFim(k.tempoM, k.fimM) || "—"),
        cond:k.status==="precond" ? (rp.faltas ? rp.sit : rp.nums.length ? rp.feitas+" de "+rp.nums.length : "—") : ac.total ? (ac.faltas ? ac.faltas+" falta" : ac.feitas+" de "+ac.total) : "—",
        condn:rp.nums.length ? rp.nums.join(" ") : "—",
        bip:k.bipId ? nomeDe(k.bipId) : "—", tbip:k.status==="bipando" ? "bipando" : (k.fimB ? tempoFim(k.fimB-k.iniB, k.fimB) : "—"),
        nova:condNovas(k).length ? condNovas(k).join(", ") : "—", acao:"", etapa:etapaDe({k:k, l:l}).txt});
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
    {k:"hora", t:"Horário", render:function(v){ return e("span",{className:MONO+" whitespace-nowrap"}, horaCurta(v)); }},
    {k:"nome", t:"Nome", render:function(v, l){ return celNome(l); }},
    {k:"tipo", t:"Tipo"},
    {k:"pref", t:"Pref.", cor:function(l){ return l.pref==="Sim" ? "text-success font-semibold" : "text-destructive font-semibold"; }}]
    .concat(sup ? [{k:"media", t:"Média"}, {k:"valor", t:"Valor do kit", render:function(v, l){ var k = l.k; return SEM_KIT[k.tipoKit] ? vazio : e("div",{onClick:parar}, e(KitValor,{k:k, ro:!sup, key:k.id+":"+k.valor+":"+k.status})); }}] : [])
    .concat([
    {k:"sit", t:"Situação", cor:function(l){ return (l.k.pausadoEm ? "text-white" : (COR_SIT[l.k.status] || ""))+" font-semibold"; }},
    {k:"fazer", t:"Fazer", render:function(v, l){ return celFazer(l); }},
    {k:"condn", t:"Condicionais", render:function(v, l){ var ns = condResumoPre(l.k).nums; if(!ns.length) return vazio;
      return e("span",{className:MONO+" cursor-pointer whitespace-nowrap tabular-nums", title:"Abrir a ficha das condicionais", onClick:function(ev){ parar(ev); setCondId(l.k.id); }}, ns.map(function(n, i){ var st = condEstado(l.k, n);
        return e("span",{key:n, className:"inline-block w-[3.3rem] text-center "+(st.p ? "text-success" : st.falta ? "text-destructive" : "")}, (st.p ? "✓ " : st.falta ? "! " : "")+n); })); }},
    {k:"cond", t:"Conferência", cor:function(l){ var k = l.k; if(k.status==="precond") return corSit(condResumoPre(k).sit); var ac = andamentoCond(k); return ac.faltas ? "text-destructive" : ac.total && ac.feitas===ac.total ? "text-success" : ""; }},
    {k:"mont", t:"Montadora", render:function(v, l){ return celMont(l.k); }},
    {k:"tmont", t:"Montagem", render:function(v, l){ var k = l.k; return k.status==="montando" ? (k.pausadoEm ? e("span",{className:"text-white"}, "pausado") : e(Relogio,{k:k, curto:true, className:"font-semibold text-primary"})) : e("span",{className:MONO}, v); }},
    {k:"bip", t:"Bipadora", render:function(v, l){ var k = l.k; return k.bipId ? e("span",{className:k.bipId===euBip ? "font-semibold text-primary" : ""}, nomeDe(k.bipId)) : vazio; }},
    {k:"tbip", t:"Bipagem", render:function(v, l){ var k = l.k; return k.status==="bipando" ? e(RelogioB,{desde:k.iniB, curto:true, className:"font-semibold text-primary"}) : e("span",{className:MONO}, v); }},
    {k:"nova", t:"Nova cond."},
    {k:"acao", t:"Ações", render:function(v, l){ return sup ? e("div",{className:"flex justify-center", onClick:parar}, e(MenuAcoes,{k:l.k, abrirRetirada:function(){ p.abrir("ret", l.l.id); }, naLinha:function(){ setFichaId(l.k.id); }})) : vazio; }}]);
  // coluna vazia em TODAS as linhas some (montadora, bipadora e nova condicional)
  var temMont = linhas.some(function(x){ return x.mont!=="—" || x.tmont!=="—"; }), temBip = linhas.some(function(x){ return x.bip!=="—" || x.tbip!=="—"; }), temNova = linhas.some(function(x){ return x.nova!=="—"; });
  cols = cols.filter(function(c){ return !(c.k==="nova" && !temNova) && !((c.k==="mont" || c.k==="tmont") && !temMont) && !((c.k==="bip" || c.k==="tbip") && !temBip); });

  // linha do grupo: representante, dia, horário e, para a supervisão, os botões da listagem (Confirmar valores, Última hora, Retirada)
  var linhaGrupo = function(g, ls){
    var l = porGrupo[g] || ls[0].l, todos = s.kits.filter(function(k){ return k.lid===l.id; });
    var prontos = todos.filter(function(k){ return k.status==="bipado"; }).length, semValor = todos.filter(function(k){ return k.status==="semvalor"; }).length;
    var txt = e("span",null, l.rep+" · "+tituloAba(String(l.data||"sem-data").slice(0, 10))+" · "+horaCurta(l.horario)+(l.viagem ? " · viagem para "+l.destino : "")+" · "+ls.length+(ls.length===1 ? " kit" : " kits"));
    var botoes = sup && semValor>0 ? e("div",{className:"flex items-center gap-1.5", onClick:parar}, e(Bt,{titulo:"Confirmar os valores sugeridos", onClick:function(){ d({type:"CONFIRMAR_SUGERIDOS", lid:l.id}); }}, "Confirmar valores")) : null;
    return {span:cols.length, rotulo:e("div",{className:"flex items-center justify-between gap-4"}, txt, botoes), resto:[]};
  };

  var aberta = fichaId && linhas.find(function(x){ return x.id===fichaId; });
  // ficha da conferência de condicionais: Anterior / Próxima andam só pelos kits que têm condicional a conferir (ou liberados hoje), como na antiga tela Condicionais
  var listaCond = linhas.filter(function(x){ return x.k.status==="precond" || condLiberadaHoje(x.k) || !!(x.k.cond && x.k.cond.liberadoEm); });
  var abertaCond = condId && linhas.find(function(x){ return x.id===condId; });
  return e("div",{className:"flex min-h-0 flex-1 flex-col"},
    janelaKit && e(JanelaMontar,{key:janelaKit, kitId:janelaKit, fechar:function(){ setJanelaKit(null); }}),
    aberta && e(FichaKit,{key:aberta.id, s:s, d:d, k:aberta.k, l:aberta.l, sup:sup, euBip:euBip, lista:linhas, abrirRet:function(){ p.abrir("ret", aberta.l.id); }, etapa:etapaDe, fechar:function(){ setFichaId(null); }, ir:setFichaId}),
    abertaCond && e(FichaCondicional,{key:"c"+abertaCond.id, k:abertaCond.k, l:abertaCond.l, lista:listaCond, d:d, kits:s.kits, usuario:s.usuario, pode:!!p.pode, fechar:function(){ setCondId(null); }, ir:setCondId}),
    e("div",{ref:refLista, onScrollCapture:function(ev){ if(ev.target && ev.target.classList && ev.target.classList.contains("overflow-x-auto")) POS_LISTA = ev.target.scrollTop; }, style:{"--lh":"22px"}, className:CLS_FINA_ESPACO+TAB_PAL+" [&_td[colspan]]:!bg-[var(--bloco-colunas)] [&_td[colspan]]:!text-white [&_tr]:!cursor-default [&_td]:!cursor-default"},
      e(TabelaPlanilha,{key:"fila", fina:true, semFiltro:true, cols:cols, linhas:linhas, chave:"id", grade:true, semContagem:true, semLimpar:true, semCaixaAlta:true, semMao:true,
        agrupar:"grupo", linhaGrupo:linhaGrupo, grupoEsquerda:true,
        grupoAberto:function(g){ return !p.fechadas[g]; }, aoGrupo:function(g){ var o = Object.assign({}, p.fechadas); o[g] = !p.fechadas[g]; p.setFechadas(o); },
        aoClicar:function(l){ setFichaId(l.k.id); },   // clicar na revendedora abre o card central (o botão da próxima ação está no topo dele)
        vazio:tudoNoBanco() ? "Nenhum kit nas listagens." : "Carregando listagens…"})),
    e(Rodape));   // 01/12/2026 (Marcus): barra azul inferior SEM texto, colada no fim da tela
}

export { FilaPlanilha, FichaKit, chaveGrupo };
