// Sorelly Admin · montagem e bipagem — pages/Painel.js  (Representantes & Kits → Listagens)
// Refeita em 16/11/2026 no padrão azul do Financeiro (Marcus: "a tela de listagens do dia no padrão azul, conforme as novas regras"): bloco com barra azul (BlocoPainel),
// menu de Dia com caixa de marcar (um dia, vários ou todos; abre em hoje), UMA tabela (components/fila-planilha.js) agrupada por listagem, filtro e ordem no cabeçalho das colunas.
// 01/12/2026 (Marcus: "a funcionária não alterna entre duas telas"): a tela CONDICIONAIS entrou aqui. Mesmos registros (s.kits, k.cond), mesmas ações do reducer (COND_CHK_PRE, COND_FALTA, COND_IMPRESSA, COND_ADD_NUM, LIBERAR_COND)
// e mesma permissão ("Condicionais" no RH → Acessos). O visual segue o Consolidado dos representantes: filtros no topo à esquerda (Dia, Buscar, Situação), tabela com rolagem interna e cabeçalho fixo, rodapé de totais.
// Kit que espera a conferência (status "precond") tem o botão Conferir e a ficha das condicionais; liberada hoje continua visível; "Mostrar também as liberadas antigas" está no menu do Dia. Aparecem sozinhas TODAS as listagens abertas com kit pendente (nem retirado nem acertado), de qualquer dia, em ordem cronológica; o menu do Dia só estreita.
import { BarraBipadora } from "@/apps/montagem/components/barra-bipadora";
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { DlgNovoKit, DlgRetirada } from "@/apps/montagem/components/dialogos";
import { BlocoErrosBipagem } from "@/apps/montagem/components/erros-bipagem";
import { CelaBotoes } from "@/apps/montagem/components/ficha-condicional";
import { FilaPlanilha, chaveGrupo } from "@/apps/montagem/components/fila-planilha";
import { MenuDias } from "@/apps/montagem/components/menu-dias";
import { MontarKit } from "@/apps/montagem/pages/fila-montagem/Montar";
import { Pagina } from "@/apps/montagem/components/padrao";
import { BarraTabela, BuscaMini, CLS_FINA_ESPACO, PAGINA_CHEIA } from "@/apps/montagem/components/planilha-cheia";
import { Aviso, Botao } from "@/apps/montagem/components/padrao-fin";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { SelConsolidado, TAB_PAL, celulaBarra } from "@/apps/montagem/components/visual-consolidado";
import { PageHead } from "@/apps/montagem/ui/page";
import { condLiberadaHoje, condResumoPre, condVisiveisPre, condEstado } from "@/apps/montagem/domain/condicionais";
import { naOperacao } from "@/apps/montagem/domain/listagem-regras";
import { abasVetadas, grupoDe, papelDe } from "@/apps/montagem/domain/equipe";
import { BK } from "@/apps/montagem/lib/format";
import { abasDoPapel } from "@/apps/montagem/navigation/perfis";
import { use } from "@/apps/montagem/state/context";
import { MONO } from "@/apps/montagem/ui/input";
import { e, useState } from "@/shared/react";

// botão do topo, do mesmo tamanho do menu suspenso do Consolidado (18 px, 10 px, peso regular)
var BTN_BARRA = "inline-flex h-[18px] items-center justify-center whitespace-nowrap rounded border border-white/25 bg-white/10 px-1.5 text-[10px] font-normal normal-case text-white hover:bg-white/20";
var semAcento = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
// Situação (filtro do topo): as faixas da conferência de condicionais e as etapas da montagem e da bipagem
var SITUACOES = [["", "Todas"], ["precond", "Esperando conferência"], ["falta", "Com falta"], ["conferida", "Conferidas"], ["libhoje", "Liberadas hoje"], ["montagem", "Em montagem"], ["bipagem", "Em bipagem"], ["prontos", "Prontos"]];
var DA_SITUACAO = {
  precond:function(k){ return k.status==="precond"; },
  falta:function(k){ return k.status==="precond" && condResumoPre(k).faltas>0; },
  conferida:function(k){ return k.status==="precond" && condResumoPre(k).ok; },
  libhoje:function(k){ return condLiberadaHoje(k); },
  montagem:function(k){ return ["semvalor", "pendente", "ajuste", "montando"].indexOf(k.status)>=0; },
  bipagem:function(k){ return ["montado", "bipando", "supervisao"].indexOf(k.status)>=0; },
  prontos:function(k){ return ["bipado", "retirado"].indexOf(k.status)>=0; }
};

// Revendedora que ainda não está no app: sem preferências para mostrar, mas a montagem pode começar (Marcus, 24/11/2026: clicar na revendedora sempre vai para a tela nova)
function MontarSemApp(p){
  var cx = use(), s = cx.state, k = (s.kits||[]).find(function(x){ return x.id===p.kitId; });
  var pode = k && (k.status==="pendente" || k.status==="ajuste") && (papelDe(s.usuario)==="montadora" || papelDe(s.usuario)==="supervisao");
  return e("div",{className:"flex flex-col gap-2.5"},
    e(PageHead,{t:"Montar kit", sub:k ? k.rev : ""}, e(Botao,{onClick:p.voltar}, "Voltar para as listagens")),
    e(Aviso,{tom:"amarelo"}, "Esta revendedora ainda não está no app, então não há preferências para mostrar."),
    pode && e("div",{className:"flex justify-center"}, e(Botao,{principal:true, onClick:function(){ cx.dispatch({type:"INICIAR_M", id:k.id, montId:s.usuario}); p.voltar(); }}, "Iniciar montagem")));
}

function AbaPainel(){
  var cx = use(), s = cx.state, d = cx.dispatch;
  // quem pode GRAVAR a conferência das condicionais: a mesma regra de antes (a aba "Condicionais" no RH → Acessos, e a exceção por pessoa)
  var abasPapel = abasDoPapel(grupoDe(s.usuario), s.acessos), pode = (!abasPapel || abasPapel.indexOf("condicionais")>=0) && abasVetadas(s.usuario).indexOf("condicionais")<0;
  var va = useState(false), verAntigas = va[0], setVerAntigas = va[1], fs0 = useState(""), fSit = fs0[0], setFSit = fs0[1], bs = useState(""), busca = bs[0], setBusca = bs[1];
  // kits da conferência: esperando (precond), liberados hoje e, se a funcionária marcar no menu do Dia, os liberados antes
  // 01/12/2026 (Marcus): aparecem AUTOMATICAMENTE todas as listagens abertas que ainda têm kit pendente (nem retirado nem acertado), de qualquer dia, em ordem cronológica. Sem filtro de representante.
  var pendente = function(k){ return k.status!=="retirado" && k.status!=="acertado"; };
  var visivel = function(k){ return pendente(k) || condLiberadaHoje(k) || (verAntigas && !!(k.cond && k.cond.liberadoEm)); };   // liberada hoje (e, se marcar no menu do Dia, as liberadas antes) continua à vista mesmo depois de andar na fila
  var lidsVis = {}; (s.kits||[]).forEach(function(k){ if(visivel(k)) lidsVis[k.lid] = 1; });
  var abertas = s.listagens.filter(function(l){ return !l.fechada && naOperacao(l) && lidsVis[l.id]; });   // 01/12/2026: listagem anterior a 01/12 fica só no histórico
  var diaDe = function(l){ return String(l.data||"sem-data").slice(0, 10); };
  var dias = []; abertas.forEach(function(l){ if(dias.indexOf(diaDe(l))<0) dias.push(diaDe(l)); }); dias.sort();
  var ds = useState(null), diaSel = ds[0], setDiaSel = ds[1], fs = useState({}), fechadas = fs[0], setFechadas = fs[1];
  var dg = useState({tipo:null, lid:null}), dlg = dg[0], setDlg = dg[1];
  var sm = useState(null), montar = sm[0];   // ficha das preferências aberta pela linha da listagem: {id da revendedora no app, id do kit}
  var abrir = function(t, lid){ setDlg({tipo:t, lid:lid}); }, fechar = function(){ setDlg({tipo:null, lid:null}); };
  var diasAtivos = (diaSel||[]).filter(function(x){ return dias.indexOf(x)>=0; }); if(!diasAtivos.length) diasAtivos = dias.slice();   // sem escolha no menu do Dia = todos os dias com kit pendente
  var doDia = abertas.filter(function(l){ return diasAtivos.indexOf(diaDe(l))>=0; }).sort(function(a, b2){ return chaveGrupo(a).localeCompare(chaveGrupo(b2)); });   // ordem cronológica: dia, horário, representante
  // o que entra em cada listagem: dia passado só mostra os kits da conferência; busca e situação valem para todas
  var filtroKit = function(k, l){
    if(busca.trim() && semAcento(k.rev).indexOf(semAcento(busca.trim()))<0) return false;
    return !fSit || !DA_SITUACAO[fSit] || DA_SITUACAO[fSit](k);
  };
  var conferir = s.kits.filter(function(k){ return k.status==="supervisao"; }).length;
  var abreTodas = function(v){ var o = {}; if(!v) doDia.forEach(function(l){ o[chaveGrupo(l)] = true; }); setFechadas(o); };   // v=true: abre todas; v=false: fecha todas
  var todasAbertas = doDia.every(function(l){ return !fechadas[chaveGrupo(l)]; });   // um botão só: abre tudo ou fecha tudo (Marcus, 25/11/2026)

  // FILA DE IMPRESSÃO (veio das Condicionais): condicional que a funcionária não achou e pediu à Deysiane
  var fila = [], abertasTodas = s.listagens.filter(function(l){ return !l.fechada && naOperacao(l); });
  s.kits.filter(function(k){ return k.status==="precond"; }).forEach(function(k){ condVisiveisPre(k).forEach(function(n){ if(condEstado(k, n).falta && abertasTodas.some(function(l){ return l.id===k.lid; })){
    var f = ((k.cond||{}).faltas||{})[n] || {}, l0 = abertasTodas.find(function(l){ return l.id===k.lid; }) || {}, min = f.em ? Math.max(0, Math.round((Date.now()-new Date(f.em).getTime())/60000)) : null;
    fila.push({id:k.id+"|"+n, k:k, n:n, rep:l0.rep || "", rev:k.rev, espera:min===null ? "—" : min<60 ? min+" min" : Math.floor(min/60)+" h"}); } }); });
  var colsFila = [
    {k:"n", t:"Condicional", cor:function(){ return MONO+" text-destructive"; }},
    {k:"rep", t:"Representante"}, {k:"rev", t:"Revendedora"}, {k:"espera", t:"Espera"},
    {k:"acao", t:"Impressão", render:function(v, l){ return pode ? e(CelaBotoes,{itens:[{t:"Impressa", onClick:function(){ d({type:"COND_IMPRESSA", id:l.k.id, num:l.n, por:s.usuario}); }}]}) : ""; }}];

  if(montar && montar.id==null) return e(Pagina,null, e(MontarSemApp,{kitId:montar.kit, voltar:function(){ sm[1](null); }}));
  if(montar) return e(Pagina,null, e(MontarKit,{key:montar.id, id:montar.id, kitId:montar.kit, voltar:function(){ sm[1](null); }}));
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case [&>section:first-child_h2]:!text-[16px] [&>section:first-child_h2]:!font-bold"},   // padrao-ok: título de 16 px, igual ao Consolidado (27/11/2026)
    e(BlocoErrosBipagem),
    papelDe(s.usuario)==="bipadora" && e(BarraBipadora),
    e("div",{className:"flex min-h-0 flex-1 flex-col [&_section]:!rounded-none [&_section]:!border [&_section]:!border-white/30 [&_section:not(:first-child)]:!border-t-0 [&_.rounded-lg]:!rounded-none"},
      e(BlocoPainel,{titulo:"Listagens", compacto:true},
        dias.length>0 && e(BarraTabela,null,
          celulaBarra("Dia", e(MenuDias,{dias:dias, sel:diasAtivos, onChange:setDiaSel, antigas:verAntigas, onAntigas:setVerAntigas})),
          celulaBarra("Buscar revendedora", e(BuscaMini,{valor:busca, aoMudar:setBusca, rotulo:"Buscar revendedora", ph:"Buscar revendedora", larg:"w-56"})),
          celulaBarra("Situação", e(SelConsolidado,{valor:fSit, aoMudar:setFSit, rotulo:"Situação", ops:SITUACOES})),
          celulaBarra("Listagens", e("button",{type:"button", className:BTN_BARRA, onClick:function(){ abreTodas(!todasAbertas); }}, todasAbertas ? "Fechar todas" : "Abrir todas"))),
        conferir>0 && e("p",{className:"border-b border-white/25 px-3 py-0.5 text-center text-[10px] font-normal text-warning"}, conferir+(conferir>1 ? " kits acima de " : " kit acima de ")+BK(s.cfg.limiteAtencao)+" esperando a conferência da Deysiane")),
      fila.length>0 && e(BlocoPainel,{titulo:"Aguardando impressão · "+fila.length, compacto:true},
        e("div",{className:CLS_FINA_ESPACO+TAB_PAL+" [&_.overflow-x-auto]:!max-h-[22vh]", style:{"--lh":"22px"}},
          e(TabelaPlanilha,{key:"fila-imp", fina:true, semCaixaAlta:true, cols:colsFila, linhas:fila, chave:"id", grade:true, semContagem:true, semLimpar:true, semMao:true, vazio:"Nenhum pedido de impressão."}))),
      e(BlocoPainel,{titulo:"Kits", compacto:true},
        e(FilaPlanilha,{listagens:doDia, fechadas:fechadas, setFechadas:setFechadas, abrir:abrir, pode:pode, filtroKit:filtroKit, abrirMontar:function(id, kit){ sm[1]({id:id, kit:kit}); }}))),
    e(DlgNovoKit,{lid: dlg.tipo==="kit" ? dlg.lid : null, fechar:fechar}),
    e(DlgRetirada,{lid: dlg.tipo==="ret" ? dlg.lid : null, fechar:fechar}));
}

export { AbaPainel };
