// Sorelly Admin · montagem — mobile/montagem-app.js
// ENTRADA DAS MONTADORAS (04/12/2026, Marcus). UMA página só, nesta ordem: (1) cabeçalho preto com dourado (foto e nome da própria pessoa, marca Sorelly) com o PRÓXIMO KIT em destaque,
// (2) as listagens abertas logo abaixo, uma linha por revendedora (padrão da tela Acertos do Admin da representante: fundo creme, bordas douradas finas, fonte Inter do sistema), (3) acesso discreto às regras.
// Sem tela de menu antes das listagens. Quem já iniciou um kit vê "Continuar meu kit". Dinheiro nunca aparece aqui (valor do kit, vendas, comissão): a montadora não vê valor.
// ABRIR um kit não inicia nem reserva nada: o botão lê os dados antes (mostra "Carregando…" nele mesmo) e abre a tela Montar kit; "Iniciar montagem" é só lá. Ao voltar, a rolagem da página é restaurada.
// Usa a conta que entrou (ou o "Atuar como" da Diretoria), os mesmos kits e listagens (s.kits, s.listagens) e a regra de ordem de proximoPara (data, horário, prioridade, posição).
import { tituloAba } from "@/apps/montagem/components/menu-dias";
import { modalidadeDe } from "@/apps/montagem/domain/consignado";
import { nomeDe, papelDe } from "@/apps/montagem/domain/equipe";
import { filaDaMontadora, fluxoDoKit, motivoSemValor, situacaoDm } from "@/apps/montagem/domain/kit-emitido";
import { hojeBrasil, naOperacao } from "@/apps/montagem/domain/listagem-regras";
import { motivoNaoMonta, podeAtencao, soEncomendas, soMelhores } from "@/apps/montagem/domain/regras";   // 08/12/2026: sem "próximo kit" (proximoPara saiu desta tela)
import { SEM_KIT, STATUS_LB, TIPO_KIT, rotuloCiclo } from "@/apps/montagem/domain/status";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import * as srv from "@/apps/montagem/lib/api";
import { fotoDoServidor, usePerfil } from "@/apps/montagem/lib/perfil";
import { preCarregar } from "@/apps/montagem/lib/pre-servidor";
import { BK } from "@/apps/montagem/lib/format";
import { condResumoPre } from "@/apps/montagem/domain/condicionais";
import { BuscaMontadora, MinhasMontagens } from "@/apps/montagem/mobile/busca-montadora";
import { LISTAGENS_ATIVAS, novoIdAvulsa } from "@/apps/montagem/domain/montagem-avulsa";
import { useSituacaoDm } from "@/apps/montagem/lib/situacao-dm";
import { prefDoApp, usePrefsApp } from "@/apps/montagem/lib/prefs-app";
import { BT_LINHA, BT_LINHA_VAZIO, BT_PRINCIPAL, COR_SIT, ondasDoCabecalho } from "@/apps/montagem/mobile/estilo-montagem";
import { caminhoDaAba } from "@/apps/montagem/router/slugs";
import { use } from "@/apps/montagem/state/context";
import { e, useEffect, useRef, useState, React } from "@/shared/react";
import { useNavigate } from "react-router-dom";

var MontarKit = React.lazy(function(){ return import("@/apps/montagem/pages/fila-montagem/Montar").then(function(m){ return {default:m.MontarKit}; }); });
var MontarSemApp = React.lazy(function(){ return import("@/apps/montagem/pages/fila-montagem/Montar").then(function(m){ return {default:m.MontarSemApp}; }); });
var MontarAvulso = React.lazy(function(){ return import("@/apps/montagem/pages/fila-montagem/Montar").then(function(m){ return {default:m.MontarAvulso}; }); });

// tamanhos (Marcus, 04/12/2026): nome da pessoa 22, revendedora do destaque 20, nomes da lista 16, horários e informações 15, secundárias 14, botão principal 17
var hora = function(ms){ return ms ? new Date(ms).toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"}) : ""; };
var ddmm = function(iso){ var t = String(iso || "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t.slice(8, 10)+"/"+t.slice(5, 7) : ""; };
var semana = function(iso){ var t = String(iso || "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? tituloAba(t).split(" · ")[1] || "" : ""; };
var retirada = function(l){ return l && l.horario ? l.horario+(l.horario2 ? " e "+l.horario2 : "") : ""; };
var minutosDe = function(h){ var m = /^(\d{1,2}):(\d{2})$/.exec(String(h || "")); return m ? Number(m[1])*60+Number(m[2]) : 99999; };

// KIT EMITIDO NA DEVMASTER = KIT FEITO (07/12/2026): a situação oficial vem de lib/situacao-dm.js, a MESMA leitura das Listagens do Admin.
// botão pequeno da linha (07/12/2026, Marcus: "botões menores", referência Acertos do admin das representantes)
var BT_MINI = "flex h-8 min-w-[4.5rem] shrink-0 items-center justify-center rounded-lg bg-[#C9A13B] px-2.5 text-[14px] font-semibold text-[#111] outline-none disabled:opacity-50";
var BT_MINI_VAZIO = "flex h-8 min-w-[4.5rem] shrink-0 items-center justify-center rounded-lg bg-white px-2.5 text-[14px] font-semibold text-[#5B4410] ring-1 ring-[#BFA064] outline-none disabled:opacity-50";

// KIT EMITIDO NA DEVMASTER = KIT FEITO (07/12/2026): a situação oficial vem de lib/situacao-dm.js, a MESMA leitura das Listagens do Admin.
// botão pequeno da linha (07/12/2026, Marcus: "botões menores", referência Acertos do admin das representantes)
var BT_MINI = "flex h-8 min-w-[4.5rem] shrink-0 items-center justify-center rounded-lg bg-[#C9A13B] px-2.5 text-[14px] font-semibold text-[#111] outline-none disabled:opacity-50";
var BT_MINI_VAZIO = "flex h-8 min-w-[4.5rem] shrink-0 items-center justify-center rounded-lg bg-white px-2.5 text-[14px] font-semibold text-[#5B4410] ring-1 ring-[#BFA064] outline-none disabled:opacity-50";

// elemento que rola de verdade (o Admin pode rolar a janela ou um painel interno): a rolagem é guardada ao abrir um kit e devolvida ao voltar
function elementoRolagem(){
  var el = document.querySelector("[data-montagem-inicio]");
  while(el && el.parentElement){ el = el.parentElement; var o = getComputedStyle(el).overflowY; if((o==="auto" || o==="scroll") && el.scrollHeight>el.clientHeight) return el; }
  return document.scrollingElement || document.documentElement;
}

function Avatar(p){
  var foto = p.foto;
  // 08/12/2026 (direção): cabeçalho compacto, foto de 56 px (antes 84 px)
  return foto ? e("span",{className:"block size-14 shrink-0 rounded-full bg-cover bg-center ring-2 ring-[#E8B84B]/70", style:{backgroundImage:"url("+foto+")"}, role:"img", "aria-label":"Foto de "+p.nome})
    : e("span",{className:"grid size-14 shrink-0 place-items-center rounded-full bg-[#E8B84B]/20 text-[20px] font-semibold text-amber-200 ring-2 ring-[#E8B84B]/70", "aria-hidden":true /* padrao-ok: inicial 20 px, Marcus 04/12/2026 */}, (String(p.nome || "?").trim().charAt(0) || "?").toUpperCase());
}

function InicioMontagem(){
  var cx = use(), s = cx.state, eu = s.usuario, navigate = useNavigate();
  var sup = papelDe(eu)==="supervisao", nomeCheio = String(nomeDe(eu) || "").trim();
  usePerfil();   // carrega as fotos da equipe: a foto mostrada é a da conta que entrou (ou da pessoa escolhida em "Atuar como"), nunca a de outra
  var foto = fotoDoServidor(eu);
  var prefsOk = usePrefsApp();
  var sm = useState(null), montar = sm[0], sab = useState(null), abrindo = sab[0], ser = useState(null), erro = ser[0], sf = useState({}), fechadas = sf[0], sr = useState(false), regras = sr[0], sfi = useState("faltam"), filtro = sfi[0];
  var vivo = useRef(true), rolagem = useRef(null);
  var sq = useState(""), termo = sq[0];   // busca geral (10/12/2026): com texto, os resultados entram no lugar das listagens; limpar volta ao que estava
  var sh = useState(hojeBrasil()), hoje = sh[0];   // vira o dia sozinho: a janela de 3 dias é refeita ao passar da meia-noite (sem buscar dado, só confere a data)
  useEffect(function(){ vivo.current = true; return function(){ vivo.current = false; }; }, []);
  // 08/12/2026 (Marcus): topo colorido FIXO no alto da tela (rolando a janela ou o painel); um espaço da mesma altura segura as listagens embaixo dele
  var sat = useState(0), altTopo = sat[0], roTopo = useRef(null);
  var refTopo = useRef(function(el){
    if(roTopo.current){ roTopo.current.disconnect(); roTopo.current = null; }
    if(el && typeof ResizeObserver!=="undefined"){ var ro = new ResizeObserver(function(){ sat[1](Math.round(el.getBoundingClientRect().height)); }); ro.observe(el); roTopo.current = ro; }
  }).current;
  useAoAbrirEVoltar(function(){ sh[1](hojeBrasil()); });   // a data é conferida ao abrir e ao voltar para a aba (celular que fica aberto de um dia para o outro)
  var emitidos = useSituacaoDm(!!montar);   // ao abrir, ao voltar de um kit e ao voltar para a aba (no máximo 1 vez a cada 30 s)
  // volta do kit: devolve a rolagem de antes (o kit só abre e fecha; nada foi iniciado)
  useEffect(function(){
    if(montar || rolagem.current===null) return;
    var alvo = rolagem.current; rolagem.current = null;
    var id = requestAnimationFrame(function(){ var el = elementoRolagem(); if(el) el.scrollTop = alvo; });
    return function(){ cancelAnimationFrame(id); };
  }, [montar]);

  // ABRIR o kit: lê os dados da revendedora ANTES de trocar de tela (a tela Montar kit reaproveita a mesma resposta). Não inicia nem reserva: isso é só no botão "Iniciar montagem" de lá.
  var abrir = function(k, leitura, consulta){
    if(abrindo || !prefsOk) return;
    var rp = prefDoApp(k.rev);
    var el = elementoRolagem(), topo = el ? el.scrollTop : 0;
    if(!(rp && rp.id!=null)){ rolagem.current = topo; sm[1]({id:null, kit:k.id, leitura:!!leitura, consulta:consulta}); return; }   // sem cadastro no app: a tela só avisa, não há o que carregar
    sab[1](k.id); ser[1](null);
    preCarregar("/montagem/revendedoras/"+rp.id).then(function(){ if(!vivo.current) return; rolagem.current = topo; sab[1](null); sm[1]({id:rp.id, kit:k.id, leitura:!!leitura, consulta:consulta}); },
      function(x){ if(!vivo.current) return; sab[1](null); ser[1]({k:k, c:consulta, msg:(x && x.message) || "Não foi possível ler os dados do kit."}); });
  };
  var voltar = function(){ sm[1](null); };
  // MONTAGEM LIVRE (10/12/2026): abrir a montagem avulsa não cria nada; a rolagem volta ao mesmo lugar
  var abrirAvulsa = function(alvo){ var el = elementoRolagem(); rolagem.current = el ? el.scrollTop : 0; sm[1]({avulsa:alvo}); window.scrollTo(0, 0); if(el) el.scrollTop = 0; };
  if(montar && montar.avulsa) return e(React.Suspense,{fallback:e("p",{className:"py-10 text-center text-[15px]"}, "Carregando…")},
    e(MontarAvulso,{key:montar.avulsa.id, alvo:montar.avulsa, voltar:voltar, nova:function(){ abrirAvulsa(Object.assign({}, montar.avulsa, {id:novoIdAvulsa()})); }}));
  if(montar) return e(React.Suspense,{fallback:e("p",{className:"py-10 text-center text-[15px]"}, "Carregando…")},
    montar.id==null ? e(MontarSemApp,{kitId:montar.kit, voltar:voltar, celular:true, somenteLeitura:montar.leitura, consulta:montar.consulta}) : e(MontarKit,{key:montar.id, id:montar.id, kitId:montar.kit, voltar:voltar, celular:true, somenteLeitura:montar.leitura, consulta:montar.consulta}));   // somenteLeitura: kit em montagem com outra montadora (07/12/2026)   // celular:true = uma coluna e sem dinheiro, em qualquer largura de janela

  // FILA (07/12/2026, Marcus): Listagens abertas = SÓ hoje até hoje + 3 (data do Brasil); a exceção que mantinha à vista a listagem antiga inteira por causa de um kit
  // em montagem saiu. Kit emitido na DevMaster (marca gravada ou achado agora) está feito: sai da fila e não prende a montadora. Kit antigo de verdade em andamento
  // continua em "Meu kit em andamento" para a dona dele. O próximo kit também só sai da janela (filaDaMontadora em domain/kit-emitido.js).
  // 07/12/2026 (3ª decisão): só a FILA OPERACIONAL: tarefa real de montagem da listagem vigente de cada revendedora, de hoje em diante (filaDaMontadora, domain/kit-emitido.js).
  // Histórico, "aguardando condicionais" e listagem substituída ficam nas Listagens do Admin. Montagem antiga em andamento: fila.excecoes, seção à parte no fim.
  // DOIS FLUXOS (07/12/2026, direção): a lista mostra TODAS as revendedoras das listagens (fila.acompanhar), inclusive aguardando Condicionais, na bipagem e concluídas;
  // Montar e o próximo kit continuam só com a tarefa real (fila.kits). Etapa, responsável e horário vêm de fluxoDoKit (domain/kit-emitido.js), pelos status que já existem.
  var fila = filaDaMontadora(s, hoje, emitidos.sit), kits = fila.kits, antigos = fila.excecoes, todos = fila.acompanhar.kits;
  var fluxo = function(k){ return fluxoDoKit(k, emitidos.sit); };
  var lsts = fila.acompanhar.listagens
    .sort(function(a, b){ var x = String(a.data || "")+" "+String(minutosDe(a.horario)+100000), y = String(b.data || "")+" "+String(minutosDe(b.horario)+100000); return x<y ? -1 : x>y ? 1 : 0; });
  var lstDe = function(k){ return (s.listagens || []).find(function(l){ return l.id===k.lid; }) || null; };
  var meu = kits.concat(antigos).find(function(k){ return k.montId===eu && k.status==="montando"; }) || null;   // o meu kit antigo em andamento continua no topo
  var stDm = function(k){ return situacaoDm(k, emitidos.sit); };
  var passado = function(k){ var l = lstDe(k); return !!(l && /^\d{4}-\d{2}-\d{2}/.test(String(l.data || "")) && String(l.data).slice(0, 10) < hoje); };
  // em conferência: identificação ambígua na DevMaster, ou listagem passada sem a conferência da DevMaster. Não se monta (evita kit em dobro); a supervisão resolve nas Listagens.
  var conferir = function(k){ return k.status!=="montando" && (stDm(k)==="DIVERGENCIA" || (passado(k) && !stDm(k))); };
  // kit que ESTA pessoa pode pegar agora (as mesmas regras do botão Montar das Listagens): na fila ou de volta para ajuste, não pedido para outra, dentro do limite dela
  var podePegar = function(k){
    if(SEM_KIT[k.tipoKit] || conferir(k)) return false;
    if(k.status==="ajuste") return true;   // MONTAGEM LIVRE (07/12/2026, Marcus: "libera pra qualquer uma montar qualquer coisa")
    if(k.status!=="pendente") return false;
    if(motivoNaoMonta(s, k, eu)) return false;
    if(!sup && !soEncomendas(k, s.cfg) && soMelhores(k.valor, s.cfg) && !podeAtencao(eu, s)) return false;
    return true;
  };
  // 07/12/2026 (Marcus): tipo com o nome da operação, em negrito, e a cor SÓ no tipo: Kit novo verde, Kit + acerto azul, Só condicional vermelho, Reposição neutra
  var TIPO_LINHA = {kit_novo:["Kit novo", "text-[#15803D]"], kit_novo_exp:["Kit novo + expositor", "text-[#15803D]"], acerto_kit:["Kit + acerto", "text-[#1D4ED8]"], acerto_kit_exp:["Kit + acerto + expositor", "text-[#1D4ED8]"],
    condicional:["Só condicional", "text-[#B91C1C]"], saiu:["Saída da revendedora", "text-[#B91C1C]"], reposicao:["Reposição", "text-[#111827]"]};
  var tipoDe = function(k){ return TIPO_LINHA[k.tipoKit] || [(TIPO_KIT[k.tipoKit] || TIPO_KIT.acerto_kit)[1], "text-[#111827]"]; };
  var tipoTxt = function(k){ return tipoDe(k)[0]; };
  var modalidade = function(k){ return [tipoTxt(k), modalidadeDe(s, k.rev)==="prata" ? "Kit 100% Prata" : "", k.prio ? "Prioritário" : ""].filter(Boolean).join(" · "); };
  // situação em texto (a cor só reforça): o que falta para liberar a montagem, ou em que ponto o kit está
  var situacao = function(k, cartaoTopo){
    // 07/12/2026 (direção): textos da etapa atual + responsável; o horário real vem dos registros que já existem (iniM, fimM, iniB, fimB)
    var fl = fluxo(k), quem = function(id){ return id!=null ? nomeDe(id) : ""; };
    if(fl.semMontagem) return {t:"Sem montagem · "+(k.tipoKit==="saiu" ? "saída da revendedora" : "só condicional"), c:"neutro"};
    if(fl.concluido) return {t:fl.fim+(k.bipId!=null ? " · "+quem(k.bipId) : "")+(k.fimB ? " · "+hora(k.fimB) : ""), c:"ok"};
    if(fl.emitidoDm && k.status!=="montando") return {t:"Emitida na DevMaster · não montar aqui", c:"neutro"};   // emissão ≠ separação física; bloqueio contra kit em dobro
    if(k.status==="precond" || k.status==="condicional") return {t:fl.condicionais, c:"espera"};
    if(k.status==="supervisao") return {t:"Montagem concluída · aguardando conferência"+(k.montId!=null ? " · "+quem(k.montId) : "")+(k.fimM ? " · "+hora(k.fimM) : ""), c:"neutro"};
    if(k.status==="montado") return {t:"Montagem concluída · aguardando bipagem"+(k.montId!=null ? " · "+quem(k.montId) : "")+(k.fimM ? " · "+hora(k.fimM) : ""), c:"neutro"};
    if(k.status==="bipando") return {t:"Bipando"+(k.bipId!=null ? " · "+quem(k.bipId) : "")+(k.iniB ? " · desde "+hora(k.iniB) : ""), c:"neutro"};
    if(conferir(k)) return {t:stDm(k)==="DIVERGENCIA" ? "Aguardando conferência · supervisão" : "Aguardando conferência · DevMaster não verificada", c:"espera"};
    if(k.status==="semvalor") return {t:motivoSemValor(k), c:"espera"};
    var temFalta = !!k.exc && Object.keys(k.exc).length>0;   // a falta é ocorrência que segue com o kit; ninguém espera autorização
    if(k.status==="montando") return {t:(k.montId===eu ? (k.pausadoEm ? "Montagem pausada · você" : "Montando · você") : "Montando · "+(k.montId!=null ? quem(k.montId) : "outra montadora"))+(k.iniM ? " · desde "+hora(k.iniM) : "")+(temFalta ? " · com falta" : ""), c:k.montId===eu ? "ok" : "neutro"};
    if(k.status==="ajuste") return {t:"Voltou para ajuste"+(k.montId!=null ? " · "+quem(k.montId) : ""), c:"ok"};
    if(k.status==="pendente") return podePegar(k) ? {t:"Aguardando montagem", c:"ok"} : {t:k.designada && k.designada!==eu ? "Aguardando montagem · pedido para "+quem(k.designada) : soEncomendas(k, s.cfg) ? "Aguardando montagem · só o setor Encomendas" : "Aguardando montagem · outra montadora", c:"neutro"};
    return {t:STATUS_LB[k.status] || "", c:"neutro"};
  };
  var rotBotao = function(k, txt){ return abrindo===k.id ? "Carregando…" : !prefsOk ? "Aguarde…" : txt; };
  // ---------- 1. cabeçalho preto com dourado, COMPACTO (08/12/2026, direção: "a funcionária escolhe o kit na Listagem") ----------
  // Sem cartão "Próximo kit", sem kit sugerido, sem botão "Montar kit" e sem mensagens de espera: só foto, nome, função, logo e Sair / Encerrar "Atuar como".
  // O kit da própria pessoa em andamento continua na Listagem, no indicador Montagem (toque continua).
  var ondas = ondasDoCabecalho();   // as ondas douradas moram em mobile/estilo-montagem.js (a ordem de separação usa as mesmas)
  // Sair (conta da própria montadora) ou Encerrar "Atuar como" (Diretoria vendo a montadora: volta para a conta que entrou). Não depende de menu lateral.
  var contaReal = srv.apiAtiva() ? srv.pessoaDaConta() : "", atuando = !!contaReal && String(contaReal)!==String(eu);
  var sairOuVoltar = function(){ if(atuando){ cx.dispatch({type:"LOGIN", id:Number(contaReal), atuando:true}); navigate(caminhoDaAba("inicio")); } else if(srv.apiAtiva()) srv.sair(); else cx.dispatch({type:"SAIR"}); };
  // 08/12/2026 (2ª correção): cartão preto com dourado COMPLETO (ondas, cantos arredondados, logo legível), sem sangrar no topo; compacto: ~ 112 px.
  // 08/12/2026 (3ª correção, Marcus com print): cabeçalho + bloco "Listagens abertas" numa estrutura SÓ, fixa no topo durante a rolagem.
  // Parte preta: "Sair" centralizado no topo (também encerra o "Atuar como"), logo no canto direito, foto + nome + função à esquerda.
  // Parte branca: o mesmo bloco do filtro (textos, abas e medidas internas iguais), colado embaixo, com uma borda e um arredondamento só.
  // 08/12/2026 (4ª correção, Marcus): o topo INTEIRO preto e dourado, de borda a borda (sem margem bege), com o bloco das listagens nas mesmas cores; sem a legenda.
  // 08/12/2026 (5ª correção, Marcus): topo colado no alto (sem espaço acima) e FIXO na rolagem para cima e para baixo; sem o ícone de filtro.
  var cabecalho = e("div",{ref:refTopo, className:"fixed inset-x-0 top-0 z-30 mx-auto w-full max-w-[430px]"},
    e("div",{className:"relative overflow-hidden rounded-b-2xl bg-[#0B0B0D] shadow-md ring-1 ring-[#E8B84B]/40"}, ondas,
      e("header",{className:"relative px-3.5 pb-2 pt-1.5"},
        e("div",{className:"relative z-10 grid grid-cols-[1fr_auto_1fr] items-start gap-2"},
          e("span",{"aria-hidden":true}),
          e("button",{type:"button", onClick:sairOuVoltar, title:atuando ? "Encerrar “Atuar como”" : undefined, className:"flex h-8 items-center whitespace-nowrap rounded-lg bg-white/10 px-4 text-[13px] font-semibold text-white outline-none ring-1 ring-white/20"}, "Sair"),
          e("span",{"aria-hidden":true})),
        // 08/12/2026 (Marcus): só o nome, maior (sem a função); logo maior, embaixo, alinhada com o nome
        e("div",{className:"relative z-10 mt-1 flex items-center gap-3"},
          e(Avatar,{foto:foto, nome:nomeCheio}),
          e("h1",{className:"min-w-0 flex-1 break-words text-[22px] font-semibold leading-tight text-white" /* padrao-ok: nome 22 px, Marcus 08/12/2026 */}, nomeCheio || "Bem-vinda"),
          e("img",{src:"/logo-sorelly.png", alt:"Sorelly", draggable:false, loading:"lazy", decoding:"async", className:"h-14 w-auto shrink-0 select-none"}))),
      // título e filtro (layout aprovado de 08/12/2026): Faltam montar (padrão) | Todos só muda o que aparece; não muda etapa, responsável, data, kit nem permissão.
      e("section",{"aria-label":LISTAGENS_ATIVAS ? "Listagens abertas" : "Montar kit", className:"relative z-10 flex flex-col gap-1.5 border-t border-[#E8B84B]/40 px-3.5 pb-3 pt-2"},
        e("h2",{className:"whitespace-nowrap text-[17px] font-semibold leading-tight text-white"}, LISTAGENS_ATIVAS ? "Listagens abertas" : "Montar kit"),
        LISTAGENS_ATIVAS && e("div",{role:"group","aria-label":"Mostrar", className:"grid grid-cols-2 gap-0.5 rounded-lg bg-white/10 p-0.5 ring-1 ring-[#E8B84B]/30"},
          [["faltam", "Faltam montar"], ["todos", "Todos"]].map(function(o){
            var on = filtro===o[0];
            return e("button",{key:o[0], type:"button", "aria-pressed":on, onClick:function(){ sfi[1](o[0]); }, className:"h-9 whitespace-nowrap rounded-md px-2 text-[13px] outline-none transition-colors "+(on ? "bg-[#E8B84B] font-semibold text-[#0B0B0D] shadow-sm" : "font-medium text-white")}, o[1]);
          })),
        // busca geral de revendedoras (10/12/2026): é a função principal da tela
        e("input",{type:"search", value:termo, onChange:function(ev){ sq[1](ev.target.value); }, placeholder:"🔍 Buscar revendedora pelo nome ou código", "aria-label":"Buscar revendedora pelo nome ou código", autoComplete:"off", className:"h-9 w-full rounded-lg border border-[#E8B84B] bg-[#FFFDF7] px-2.5 text-[13px] text-[#111827] outline-none placeholder:text-[#6B5A2E]"}))));

  // ---------- 2. listagens abertas, uma linha por revendedora ----------
  // LINHA COMPACTA (07/12/2026, Marcus: "o próprio botão indica o status"): nome da revendedora e, embaixo, o valor do kit; a situação está no BOTÃO.
  // Montar = liberado · Continuar = o meu · "Em montagem" + nome, dourado brilhando = outra montadora (toque abre em somente leitura).
  // Sem botão (falta valor, conferência da supervisão, pedido para outra): o motivo aparece no lugar do valor.
  // COLUNA DA DIREITA (07/12/2026, Marcus: "altere a tela real da montadora"): um botão retangular de largura fixa, uma palavra, SEMPRE com ação.
  // Montar/Ajustar = abre a separação (mesma trava de concorrência) · Continuar = o meu · Montando = de outra pessoa, abre em leitura (a tela diz de quem é)
  // Condicionais, Bipagem, Bipando, Conferir, Sem montagem, Bipado = toque mostra a situação completa embaixo do nome; supervisão e bipadora vão às Listagens.
  // (07/12/2026, substituído em 08/12/2026 pelas QUATRO ETAPAS abaixo: não existem mais Conferir, Bipado, Montando, Aguardando nem texto da DevMaster na linha.)
  // QUATRO ETAPAS (08/12/2026, direção da Sorelly, 2ª rodada): UM indicador por linha = a etapa verdadeira, com a cor dela. Nada de "Montar" ao lado, "Conferir" ou DevMaster.
  //   Condicional vai sair (vermelho) = semvalor, precond, condicional e o kit novo agendado que ainda não entrou na listagem. É da funcionária das Condicionais:
  //     o indicador NÃO abre a montagem; a liberação é o status "pendente" que as Condicionais gravam (cond.liberadoEm/liberadoPor).
  //   Montagem (amarelo) = pendente e ajuste (liberados), montando, supervisao. O próprio indicador abre a montagem quando a pessoa pode: podePegar (montagem livre,
  //     um kit por pessoa, pedido para outra, limite, conferência interna da DevMaster) ou o kit dela em andamento; de outra pessoa abre só em leitura.
  //   Bipagem (azul) = montado, bipando, OU a condicional NOVA já emitida na DevMaster (situacaoDm FEITO: a emissão traz as peças montadas). EMISSÃO NÃO É BIPAGEM.
  //     Kit "montando" no Admin continua Montagem mesmo emitido: a responsável segue dona até concluir (nada sobrepõe).
  //   Pronto (verde) = bipagem concluída registrada: bipado, retirado, acertado. Na DevMaster o campo da bipagem (afi_xvendedorbipagem) estava VAZIO em 500 de 500
  //     condicionais desde 01/11/2026: por isso a DevMaster ainda não prova o Pronto. DIVERGÊNCIA na DevMaster não avança nada (fica a etapa do Admin).
  // CORES DOS BOTÕES (08/12/2026, Marcus "padronizar botões e situações"): Condicional vermelho · Montar azul · Bipar laranja · Bipado verde
  var ETAPA_LINHA = {cond:["Condicional", "bg-[#FEE2E2] text-[#B91C1C] ring-[#FECACA]"], mont:["Montar", "bg-[#DBEAFE] text-[#1D4ED8] ring-[#BFDBFE]"],
    bip:["Bipar", "bg-[#FFEDD5] text-[#C2410C] ring-[#FED7AA]"], pronto:["Bipado", "bg-[#DCFCE7] text-[#15803D] ring-[#BBF7D0]"]};
  var BIPAGEM_FEITA = {bipado:1, retirado:1, acertado:1}, ANTES_DA_BIPAGEM = {semvalor:1, precond:1, condicional:1, pendente:1, ajuste:1, supervisao:1};
  var etapaLinha = function(k){
    if(k.virtualKn) return "cond";
    if(BIPAGEM_FEITA[k.status]) return "pronto";
    if(k.status==="montado" || k.status==="bipando") return "bip";
    if(k.status==="montando") return "mont";
    if(ANTES_DA_BIPAGEM[k.status] && stDm(k)==="FEITO") return "bip";
    if(k.status==="pendente" || k.status==="ajuste" || k.status==="supervisao") return "mont";
    return "cond";
  };
  // FALTAM MONTAR (padrão; 08/12/2026, 2ª correção da direção) = SÓ Condicional e Montagem (inclusive a montagem já iniciada) de kit físico que existe na listagem.
  // Fora: Bipagem, Pronto e só condicional/saída (sem kit a preparar). Kit novo agendado entra (09/12/2026). Kit que passa para Bipagem sai sozinho (a etapa é recalculada).
  // Aparecer aqui NÃO libera a montagem: "Condicional vai sair" continua sem ação. TODOS = a listagem inteira. O filtro só muda o que se vê.
  // 09/12/2026 (Marcus: "nenhum kit pode desaparecer por estar classificado como novo"): kit novo agendado (virtualKn, ainda sem kit nas Listagens) TAMBÉM falta montar; só leitura, nunca vira tarefa nem exige condicional.
  var faltaMontar = function(k){ var et = etapaLinha(k); return !SEM_KIT[k.tipoKit] && (et==="cond" || et==="mont"); };
  // indicador compacto (08/12/2026): fundo claro da cor da etapa, borda discreta, letra menor
  // 08/12/2026: TODOS os botões com a mesma medida (largura, altura, borda, arredondamento), nas duas abas; duas linhas = letra compacta
  var BT_ETAPA = "flex h-7 w-[5.75rem] shrink-0 flex-col items-center justify-center whitespace-nowrap rounded-md px-1 text-center font-medium outline-none ring-1 disabled:opacity-50 ";
  var KIT_NOVO_LINHA = {kit_novo:1, kit_novo_exp:1};
  var primeiroNome = function(id){ var n = id!=null ? String(nomeDe(id) || "") : ""; return n && n!=="—" ? n.trim().split(/\s+/)[0] : ""; };
  // texto do botão: [1ª linha, 2ª linha] e se pulsa. Só lê o estado oficial do kit (status, cond, montId, bipId); não cria regra de liberação.
  var textoBotao = function(k, et){
    if(et==="cond"){
      if(KIT_NOVO_LINHA[k.tipoKit]) return {l:["Montar"], cor:"mont"};   // kit novo não tem condicional: mostra a próxima etapa (o toque segue a regra oficial)
      var rp = k.status==="precond" && k.cond ? condResumoPre(k) : null;   // OK = condicionais conferidas, esperando as Condicionais liberarem (LIBERAR_COND)
      return rp && rp.ok && !rp.faltas ? {l:["Condicional OK", "Vai sair"]} : {l:["Aguardando", "Condicional"]};
    }
    if(et==="mont") return k.status==="montando" ? {l:primeiroNome(k.montId) ? [primeiroNome(k.montId), "Montando"] : ["Montando"], pulsa:true} : {l:["Montar"]};
    if(et==="bip") return k.status==="bipando" ? {l:primeiroNome(k.bipId) ? [primeiroNome(k.bipId), "Bipando"] : ["Bipando"], pulsa:true} : {l:["Bipar"]};
    return {l:["Bipado"]};
  };
  var linha = function(k){
    var et = etapaLinha(k), bipa = sup || papelDe(eu)==="bipadora", emitido = stDm(k)==="FEITO";
    var listagens = function(){ navigate(caminhoDaAba("painel")); };
    var toque = null, desl = !!abrindo || !prefsOk, dica;
    if(et==="mont"){
      if(k.status==="montando" && !emitido && (k.montId===eu || sup)) toque = function(){ abrir(k); };
      else if(k.status==="montando"){ toque = function(){ abrir(k, true); }; dica = "Montagem de "+(k.montId!=null ? nomeDe(k.montId) : "outra pessoa")+" · ver em leitura"; }
      else if(podePegar(k)){ toque = function(){ abrir(k); }; if(meu){ desl = true; dica = "Termine o kit atual antes de pegar outro"; } }
      else if(k.status==="supervisao" && sup) toque = listagens;
    } else if(et==="bip" && bipa) toque = listagens;
    // 08/12/2026 (Marcus): na etapa Montagem o indicador diz "Montar"; com alguém montando, "Montando" pulsando
    // 08/12/2026 (Marcus): Aguardando/Condicional OK (vermelho) · Montar/nome+Montando (azul, pulsa) · Bipar/nome+Bipando (laranja, pulsa) · Bipado (verde)
    var tb = textoBotao(k, et), duas = tb.l.length>1;
    var cls = BT_ETAPA+(duas ? "text-[11px] leading-[1.15] " : "text-[12px] ")+ETAPA_LINHA[tb.cor || et][1]+(tb.pulsa ? " animate-pulse" : "");
    var rot = tb.l.map(function(t, i){ return e("span",{key:i, className:"block"}, t); });
    var acao = toque ? e("button",{type:"button", onClick:toque, disabled:desl, title:dica, className:cls}, abrindo===k.id ? "Carregando…" : rot)
      : e("span",{className:cls}, rot);
    var td = tipoDe(k), semValor = !!SEM_KIT[k.tipoKit];   // só condicional e saída NÃO têm valor de kit: só o tipo
    return e("li",{key:k.id, className:"flex min-h-[3.25rem] items-center gap-2 bg-white px-2.5 py-1.5"},   // 08/12/2026: altura uniforme; separador fino vem do divide-y da lista
      k.horaAtend && e("span",{className:"w-[2.9rem] shrink-0 text-[14px] font-normal tabular-nums text-[#5B4410]"}, k.horaAtend),
      e("div",{className:"min-w-0 flex-1"},
        e("p",{className:"break-words text-[15px] font-normal leading-tight text-[#111827]"}, k.rev),
        e("p",{className:"text-[13px] font-normal tabular-nums leading-snug text-[#111827]"}, e("span",{className:td[1]}, td[0]), semValor ? null : " · ", semValor ? null : e("span",{className:k.valor>0 ? "whitespace-nowrap" : "break-words"}, k.valor>0 ? BK(k.valor) : (rotuloCiclo(k) || motivoSemValor(k))))),   // 08/12/2026: nunca "Valor pendente"; mostra o motivo real (domain/kit-emitido.js)
      acao);
  };
  var grupos = lsts.map(function(l){
    var ks = todos.filter(function(k){ return k.lid===l.id && (filtro==="todos" || faltaMontar(k)); })
      .sort(function(a, b){ return minutosDe(a.horaAtend)-minutosDe(b.horaAtend) || (a.ordem || 0)-(b.ordem || 0); });
    // 08/12/2026 (Marcus: "os dois precisam ser exatamente as mesmas listagens, mesmas ordens"): a listagem aparece nos DOIS filtros; em Faltam montar, a que já está toda montada fica com "0 kits" e sem linhas
    if(!todos.some(function(k){ return k.lid===l.id; })) return null;
    var fechada = fechadas[l.id]!==undefined ? !!fechadas[l.id] : String(l.data || "").slice(0, 10) > hoje;   // futuro começa recolhido: só desenha as linhas ao abrir
    var resumo = ks.length+(ks.length===1 ? " kit" : " kits");   // 08/12/2026: kits VISÍVEIS no filtro ativo (não muda total salvo)
    return e("section",{key:l.id, className:"overflow-hidden rounded-xl bg-white ring-1 ring-[#DCC99A]"},
      e("button",{type:"button", "aria-expanded":!fechada, onClick:function(){ var o = Object.assign({}, fechadas); o[l.id] = !fechada; sf[1](o); }, className:"flex min-h-9 w-full items-center justify-between gap-2 bg-[#F0E7D0] px-2.5 py-1 text-left outline-none"},
        // 07/12/2026: cabeçalho em UMA linha (Marcus: "Thaina · 07/12 — 4 pendentes"); o horário da retirada fica à direita, sem a palavra (está no título)
        // 08/12/2026 (layout aprovado): representante · data à esquerda; quantidade de kits visíveis, horário e seta à direita, numa linha só
        e("span",{className:"min-w-0 break-words text-[15px] font-semibold leading-snug text-[#5B4410]"}, (l.rep || "Sem representante")+(ddmm(l.data) ? " · "+ddmm(l.data) : "")),
        e("span",{className:"flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] font-medium tabular-nums text-[#5B4410]", title:retirada(l) ? "Retirada às "+retirada(l) : ""},
          e("span",{className:"font-normal"}, resumo), retirada(l) ? e("span",{"aria-hidden":true}, "·") : null, retirada(l) || "", e("span",{"aria-hidden":true, className:"w-3 text-center text-[13px]"}, fechada ? "▸" : "▾"))),
      !fechada && ks.length>0 && e("ul",{className:"flex flex-col divide-y divide-[#EFE5CC]"}, ks.map(linha)));
  }).filter(Boolean);

  var desdeBusca = new Date(Date.parse(hoje+"T12:00:00Z")-30*86400000).toISOString().slice(0, 10);
  var conta = function(et){ return todos.filter(function(k){ var l = lstDe(k); return l && !l.fechada && naOperacao(l) && etapaLinha(k)===et; }).length; };   // 08/12/2026: as mesmas quatro etapas da linha
  var resumoSup = sup && e("p",{className:"px-1 text-[14px] leading-snug text-[#4B5563]"},
    "Condicional "+conta("cond")+" · Montagem "+conta("mont")+" · Bipagem "+conta("bip")+" · Pronto "+conta("pronto")+" · ",
    e("button",{type:"button", onClick:function(){ navigate(caminhoDaAba("painel")); }, className:"font-semibold text-[#8A6A12] underline outline-none"}, "Abrir as Listagens completas"));

  return e("div",{"data-montagem-inicio":true, className:"-mb-2 -mt-2 flex min-h-[calc(100dvh-5rem)] shrink-0 flex-col gap-2.5 bg-[#FBF7EC] px-2.5 pb-8 pt-2 font-['Plus_Jakarta_Sans',Inter,sans-serif] [&_*]:!normal-case"},
    cabecalho,
    e("div",{"aria-hidden":true, className:"-mt-2 shrink-0", style:{height:altTopo || 200}}),
    erro && e("section",{role:"alert", className:"rounded-xl bg-[#FEF2F2] px-3 py-2.5 ring-1 ring-[#FCA5A5]"},
      e("p",{className:"text-[16px] font-semibold text-[#B91C1C]"}, "Não abriu o kit de "+erro.k.rev),
      e("p",{className:"text-[14px] leading-snug text-[#4B5563]"}, erro.msg),
      e("button",{type:"button", onClick:function(){ abrir(erro.k, false, erro.c); }, className:BT_LINHA_VAZIO+" mt-2 w-full"}, "Tentar novamente")),
    termo.trim() ? e(BuscaMontadora,{termo:termo, s:s, desde:desdeBusca, abrir:abrirAvulsa}) : LISTAGENS_ATIVAS ? resumoSup : e(MinhasMontagens,{s:s, abrir:abrirAvulsa}),
    // kit de listagem que esta pessoa já tinha começado: continua à mão (nada fica preso)
    !LISTAGENS_ATIVAS && !termo.trim() && meu && e("section",{className:"overflow-hidden rounded-xl bg-white ring-1 ring-[#DCC99A]"},
      e("h2",{className:"bg-[#F0E7D0] px-2.5 py-1 text-[15px] font-semibold leading-snug text-[#5B4410]"}, "Kit da listagem em andamento"),
      e("ul",{className:"flex flex-col divide-y divide-[#EFE5CC]"}, linha(meu))),
    termo.trim() || !LISTAGENS_ATIVAS ? null : grupos.length===0 ? e("p",{className:"px-1 text-[15px] text-[#4B5563]"}, filtro==="faltam" ? "Nenhum kit falta montar agora." : "Nenhum kit nas listagens abertas.")
      : e("div",{className:"flex flex-col gap-2"}, grupos),
    // montagem de listagem antiga ainda em andamento (não emitida na DevMaster): à parte, recolhida; nada some
    LISTAGENS_ATIVAS && !termo.trim() && antigos.length>0 && e("section",{className:"overflow-hidden rounded-xl bg-white ring-1 ring-[#DCC99A]"},
      e("button",{type:"button", "aria-expanded":!!fechadas.__antigos, onClick:function(){ var o = Object.assign({}, fechadas); o.__antigos = !fechadas.__antigos; sf[1](o); }, className:"flex min-h-10 w-full items-center justify-between gap-2 bg-[#F0E7D0] px-2.5 py-1 text-left outline-none"},
        e("span",{className:"min-w-0 whitespace-nowrap text-[15px] font-semibold leading-snug text-[#5B4410]"}, "Montagens antigas em andamento", e("span",{className:"font-medium"}, " — "+antigos.length)),
        e("span",{"aria-hidden":true, className:"text-[14px] text-[#5B4410]"}, fechadas.__antigos ? "▾" : "▸")),
      fechadas.__antigos && e("ul",{className:"flex flex-col divide-y divide-[#EFE5CC]"}, antigos.map(linha))),
    // 3. regras, discretas, no fim da página
    e("div",{className:"px-1 pt-1"},
      e("button",{type:"button", "aria-expanded":regras, onClick:function(){ sr[1](!regras); }, className:"text-[14px] font-medium text-[#8A6A12] underline outline-none"}, regras ? "Esconder as regras" : "Regras da montagem"),
      regras && !LISTAGENS_ATIVAS && e("ul",{className:"mt-2 flex list-disc flex-col gap-1 pl-5 text-[14px] leading-snug text-[#374151]"},
        e("li",null, "Busque qualquer revendedora e monte o kit dela."),
        e("li",null, "As quantidades são sugestão. Pode colocar mais."),
        e("li",null, "A montagem salva a cada toque."),
        e("li",null, "Não muda estoque, bipagem, venda nem acerto.")),
      regras && LISTAGENS_ATIVAS && e("ul",{className:"mt-2 flex list-disc flex-col gap-1 pl-5 text-[14px] leading-snug text-[#374151]"},
        e("li",null, "Os kits aparecem por data e horário do atendimento. Não há ordem obrigatória."),
        e("li",null, "Abrir um kit não inicia a montagem. Ela só começa em Iniciar montagem."),
        e("li",null, "Etapas: Condicional, Montagem, Bipagem e Pronto."),
        e("li",null, "Escolha o kit na listagem. Só se monta depois da liberação das Condicionais."),
        e("li",null, "Um kit por vez: termine o atual antes de pegar outro."),
        e("li",null, "Valores de venda não aparecem para a montadora. O valor do kit aparece para separar a quantidade certa."))));
}

export { InicioMontagem };
