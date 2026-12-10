// Sorelly Admin · montagem e bipagem — pages/Painel.js  (Representantes & Kits → Listagens)
// Refeita em 16/11/2026 no padrão azul do Financeiro (Marcus: "a tela de listagens do dia no padrão azul, conforme as novas regras"): bloco com barra azul (BlocoPainel),
// menu de Dia com caixa de marcar (um dia, vários ou todos; abre em hoje), UMA tabela (components/fila-planilha.js) agrupada por listagem, filtro e ordem no cabeçalho das colunas.
// 01/12/2026 (Marcus: "a funcionária não alterna entre duas telas"): a tela CONDICIONAIS entrou aqui. Mesmos registros (s.kits, k.cond), mesmas ações do reducer (COND_CHK_PRE, COND_FALTA, COND_IMPRESSA, COND_ADD_NUM, LIBERAR_COND)
// e mesma permissão ("Condicionais" no RH → Acessos). O visual segue o Consolidado dos representantes: filtros no topo à esquerda (Dia, Buscar, Situação), tabela com rolagem interna e cabeçalho fixo, rodapé de totais.
// 03/12/2026 (Marcus): tela no padrão do Consolidado: uma linha por revendedora; pendentes abertas, concluídas dos últimos 3 dias recolhidas (components/fila-planilha.js).
// Kit que espera a conferência (status "precond") tem o botão Conferir e a ficha das condicionais; liberada hoje continua visível; "Mostrar também as liberadas antigas" está no menu do Dia. Aparecem sozinhas TODAS as listagens abertas com kit pendente (nem retirado nem acertado), de qualquer dia, em ordem cronológica; o menu do Dia só estreita.
import { BarraBipadora } from "@/apps/montagem/components/barra-bipadora";
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { DlgNovoKit, DlgRetirada } from "@/apps/montagem/components/dialogos";
import { BlocoErrosBipagem } from "@/apps/montagem/components/erros-bipagem";
import { CelaBotoes } from "@/apps/montagem/components/ficha-condicional";
import { FilaPlanilha, chaveGrupo, listagemConcluida, nomeProprio } from "@/apps/montagem/components/fila-planilha";
import { MenuDias } from "@/apps/montagem/components/menu-dias";
import { Pagina } from "@/apps/montagem/components/padrao";
import { BarraTabela, BuscaMini, CLS_FINA_ESPACO, PAGINA_CHEIA } from "@/apps/montagem/components/planilha-cheia";
import { Aviso, Botao } from "@/apps/montagem/components/padrao-fin";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { SelConsolidado, TAB_PAL, celulaBarra } from "@/apps/montagem/components/visual-consolidado";
import { PageHead } from "@/apps/montagem/ui/page";
import { condLiberadaHoje, condResumoPre, condVisiveisPre, condEstado } from "@/apps/montagem/domain/condicionais";
import { isoDeData, naOperacao } from "@/apps/montagem/domain/listagem-regras";
import { abasVetadas, grupoDe, papelDe } from "@/apps/montagem/domain/equipe";
import { BK } from "@/apps/montagem/lib/format";
import { abasDoPapel } from "@/apps/montagem/navigation/perfis";
import { use } from "@/apps/montagem/state/context";
import { MONO } from "@/apps/montagem/ui/input";
import { e, useState, React } from "@/shared/react";
// A tela Montar kit carrega só quando alguém abre um kit (04/12/2026): a Listagens não leva o pacote dela junto.
var MontarKit = React.lazy(function(){ return import("@/apps/montagem/pages/fila-montagem/Montar").then(function(m){ return {default:m.MontarKit}; }); });
var MontarSemApp = React.lazy(function(){ return import("@/apps/montagem/pages/fila-montagem/Montar").then(function(m){ return {default:m.MontarSemApp}; }); });
var ESPERA_MONTAR = e("p",{className:"py-10 text-center text-[13px]"}, "Carregando…");

// botão do topo, do mesmo tamanho do menu suspenso do Consolidado (18 px, 10 px, peso regular)
var BTN_BARRA = "inline-flex h-[18px] items-center justify-center whitespace-nowrap rounded border border-white/25 bg-white/10 px-1.5 text-[10px] font-normal normal-case text-white hover:bg-white/20";
var semAcento = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
// Situação (filtro do topo): as faixas da conferência de condicionais e as etapas da montagem e da bipagem
// 09/12/2026 (Marcus: "situação ter ... e todas somente e começar em ... listagens pendentes e do dia"): duas opções; a tela abre em "Pendentes e do dia"
// = as listagens de HOJE + as de dias anteriores que ainda têm kit por fazer (nem pronto, nem retirado, nem emitido na DevMaster). Datas futuras: "Todas".
var SITUACOES = [["dia", "Pendentes e do dia"], ["", "Todas"]];
var KIT_RESOLVIDO = {bipado:1, retirado:1, acertado:1};
var kitPorFazer = function(k){ return !KIT_RESOLVIDO[k.status] && !k.emitidoDm; };

function AbaPainel(){
  var cx = use(), s = cx.state, d = cx.dispatch;
  // quem pode GRAVAR a conferência das condicionais: a mesma regra de antes (a aba "Condicionais" no RH → Acessos, e a exceção por pessoa)
  var abasPapel = abasDoPapel(grupoDe(s.usuario), s.acessos), pode = (!abasPapel || abasPapel.indexOf("condicionais")>=0) && abasVetadas(s.usuario).indexOf("condicionais")<0;
  var va = useState(false), verAntigas = va[0], setVerAntigas = va[1], fs0 = useState("dia"), fSit = fs0[0], setFSit = fs0[1], bs = useState(""), busca = bs[0], setBusca = bs[1];
  // kits da conferência: esperando (precond), liberados hoje e, se a funcionária marcar no menu do Dia, os liberados antes
  // 01/12/2026 (Marcus): aparecem AUTOMATICAMENTE todas as listagens abertas que ainda têm kit pendente (nem retirado nem acertado), de qualquer dia, em ordem cronológica. Sem filtro de representante.
  var pendente = function(k){ return k.status!=="retirado" && k.status!=="acertado"; };
  var visivel = function(k){ return pendente(k) || condLiberadaHoje(k) || (verAntigas && !!(k.cond && k.cond.liberadoEm)); };   // liberada hoje (e, se marcar no menu do Dia, as liberadas antes) continua à vista mesmo depois de andar na fila
  var lidsVis = {}; (s.kits||[]).forEach(function(k){ if(visivel(k)) lidsVis[k.lid] = 1; });
  // 03/12/2026 (Marcus): as listagens CONCLUÍDAS dos últimos 3 dias também aparecem, recolhidas (abrir é um clique); as pendentes continuam abertas
  var limiteRecente = (function(){ var d0 = new Date(); d0.setDate(d0.getDate()-3); return isoDeData(d0); })();
  s.listagens.forEach(function(l){ if(!l.fechada && naOperacao(l) && String(l.data||"").slice(0, 10)>=limiteRecente && listagemConcluida(s, l)) lidsVis[l.id] = 1; });
  var abertas = s.listagens.filter(function(l){ return !l.fechada && naOperacao(l) && lidsVis[l.id]; });   // 01/12/2026: listagem anterior a 01/12 fica só no histórico
  var diaDe = function(l){ return String(l.data||"sem-data").slice(0, 10); };
  var dias = []; abertas.forEach(function(l){ if(dias.indexOf(diaDe(l))<0) dias.push(diaDe(l)); }); dias.sort();
  var ds = useState(null), diaSel = ds[0], setDiaSel = ds[1], fs = useState({}), fechadas = fs[0], setFechadas = fs[1];
  var dg = useState({tipo:null, lid:null}), dlg = dg[0], setDlg = dg[1];
  var sm = useState(null), montar = sm[0];   // ficha das preferências aberta pela linha da listagem: {id da revendedora no app, id do kit}
  var abrir = function(t, lid){ setDlg({tipo:t, lid:lid}); }, fechar = function(){ setDlg({tipo:null, lid:null}); };
  var diasAtivos = (diaSel||[]).filter(function(x){ return dias.indexOf(x)>=0; }); if(!diasAtivos.length) diasAtivos = dias.slice();   // sem escolha no menu do Dia = todos os dias com kit pendente
  // 03/12/2026 (Marcus): filtro por representante ao lado do Dia (mesmo menu com caixas de marcar; sem escolha = todas)
  var reps = []; abertas.forEach(function(l){ var n = nomeProprio(l.rep); if(n && reps.indexOf(n)<0) reps.push(n); });   // nome como na tela ("JESSICA TOBIAS" da lista da DevMaster vira "Jessica Tobias"; sem repetir) reps.sort(function(a, b2){ return a.localeCompare(b2); });
  var rs = useState(null), repSel = rs[0], setRepSel = rs[1];
  var repsAtivas = (repSel||[]).filter(function(x){ return reps.indexOf(x)>=0; }); if(!repsAtivas.length) repsAtivas = reps.slice();
  var hoje = isoDeData(new Date());
  var pendenteOuHoje = function(l){ var d = diaDe(l); return d===hoje || (d<hoje && (s.kits||[]).some(function(k){ return k.lid===l.id && kitPorFazer(k); })); };
  var doDia = abertas.filter(function(l){ return diasAtivos.indexOf(diaDe(l))>=0 && repsAtivas.indexOf(nomeProprio(l.rep))>=0 && (fSit!=="dia" || pendenteOuHoje(l)); }).sort(function(a, b2){ return chaveGrupo(a).localeCompare(chaveGrupo(b2)); });   // ordem cronológica: dia, horário, representante
  // o que entra em cada listagem: dia passado só mostra os kits da conferência; busca e situação valem para todas
  var filtroKit = function(k, l){
    if(busca.trim() && semAcento(k.rev).indexOf(semAcento(busca.trim()))<0) return false;
    return fSit!=="dia" || diaDe(l)>=hoje || kitPorFazer(k);   // em "Pendentes e do dia", listagem de dia passado mostra só o kit que ainda falta
  };
  var conferir = s.kits.filter(function(k){ return k.status==="supervisao"; }).length;
  var abreTodas = function(v){ var o = {}; doDia.forEach(function(l){ o[chaveGrupo(l)] = !v; }); setFechadas(o); };   // v=true: abre todas; v=false: fecha todas (a escolha vale por cima da regra "concluída vem recolhida")
  var todasAbertas = doDia.every(function(l){ var o = fechadas[chaveGrupo(l)]; return o===undefined ? !listagemConcluida(s, l) : !o; });   // um botão só: abre tudo ou fecha tudo (Marcus, 25/11/2026)

  // 03/12/2026 (Marcus): o bloco "Aguardando impressão" saiu da aba; a impressão da condicional em Falta é pelo botão Imprimi da própria ficha

  if(montar && montar.id==null) return e(Pagina,null, e(React.Suspense,{fallback:ESPERA_MONTAR}, e(MontarSemApp,{kitId:montar.kit, voltar:function(){ sm[1](null); }})));
  if(montar && montar.cel) return e(Pagina,null,   // visão da montadora no celular (04/12/2026): moldura de 390 px, sem valores
    e("p",{className:"mb-1 text-center text-[11px] font-semibold text-white"}, "Visão da montadora no celular. Os botões Iniciar e Concluir funcionam de verdade."),
    e("div",{className:"mx-auto w-[390px] max-w-full overflow-hidden rounded-xl border-2 border-white/60 px-0 py-2"}, e(React.Suspense,{fallback:ESPERA_MONTAR}, e(MontarKit,{key:montar.id+"c", id:montar.id, kitId:montar.kit, celular:true, voltar:function(){ sm[1](null); }}))));
  if(montar) return e(Pagina,null, e(React.Suspense,{fallback:ESPERA_MONTAR}, e(MontarKit,{key:montar.id, id:montar.id, kitId:montar.kit, voltar:function(){ sm[1](null); }})));
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case [&>section:first-child_h2]:!text-[16px] [&>section:first-child_h2]:!font-bold"},   // padrao-ok: título de 16 px, igual ao Consolidado (27/11/2026)
    e(BlocoErrosBipagem),
    papelDe(s.usuario)==="bipadora" && e(BarraBipadora),
    e("div",{className:"flex min-h-0 flex-1 flex-col [&_section]:!rounded-none [&_section]:!border [&_section]:!border-white/30 [&_section:not(:first-child)]:!-mt-px [&_.rounded-lg]:!rounded-none"},
      e(BlocoPainel,{titulo:"Listagens", compacto:true},
        dias.length>0 && e(BarraTabela,null,
          celulaBarra("Dia", e(MenuDias,{dias:dias, sel:diasAtivos, onChange:setDiaSel, antigas:verAntigas, onAntigas:setVerAntigas})),
          celulaBarra("Representante", e(MenuDias,{id:"cd-rep", dias:reps, sel:repsAtivas, onChange:setRepSel, fmt:function(x){ return x; }, todosTxt:"Todas as representantes", unid:"representantes"})),
          celulaBarra("Buscar revendedora", e(BuscaMini,{valor:busca, aoMudar:setBusca, rotulo:"Buscar revendedora", ph:"Buscar revendedora", larg:"w-56"})),
          celulaBarra("Situação", e(SelConsolidado,{valor:fSit, aoMudar:setFSit, rotulo:"Situação", ops:SITUACOES}))),   // 03/12/2026 (Marcus): listagens sempre abertas; o botão Abrir/Fechar todas saiu
        conferir>0 && e("p",{className:"border-b border-white/25 px-3 py-0.5 text-center text-[10px] font-normal text-warning"}, conferir+(conferir>1 ? " kits acima de " : " kit acima de ")+BK(s.cfg.limiteAtencao)+" esperando a conferência da Deysiane")),
      e(BlocoPainel,{titulo:"Kits", compacto:true, semBarra:true},   // 03/12/2026 (Marcus): sem a barra "Kits", só "Listagens"
        e(FilaPlanilha,{listagens:doDia, fechadas:fechadas, setFechadas:setFechadas, abrir:abrir, pode:pode, filtroKit:filtroKit, abrirMontar:function(id, kit, cel){ sm[1]({id:id, kit:kit, cel:!!cel}); }}))),
    e(DlgNovoKit,{lid: dlg.tipo==="kit" ? dlg.lid : null, fechar:fechar}),
    e(DlgRetirada,{lid: dlg.tipo==="ret" ? dlg.lid : null, fechar:fechar}));
}

export { AbaPainel };
