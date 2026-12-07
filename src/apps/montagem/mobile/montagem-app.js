// Sorelly Admin · montagem — mobile/montagem-app.js
// ENTRADA DAS MONTADORAS (04/12/2026, Marcus). UMA página só, nesta ordem: (1) cabeçalho preto com dourado (foto e nome da própria pessoa, marca Sorelly) com o PRÓXIMO KIT em destaque,
// (2) as listagens abertas logo abaixo, uma linha por revendedora (padrão da tela Acertos do Admin da representante: fundo creme, bordas douradas finas, fonte Inter do sistema), (3) acesso discreto às regras.
// Sem tela de menu antes das listagens. Quem já iniciou um kit vê "Continuar meu kit". Dinheiro nunca aparece aqui (valor do kit, vendas, comissão): a montadora não vê valor.
// ABRIR um kit não inicia nem reserva nada: o botão lê os dados antes (mostra "Carregando…" nele mesmo) e abre a tela Montar kit; "Iniciar montagem" é só lá. Ao voltar, a rolagem da página é restaurada.
// Usa a conta que entrou (ou o "Atuar como" da Diretoria), os mesmos kits e listagens (s.kits, s.listagens) e a regra de ordem de proximoPara (data, horário, prioridade, posição).
import { tituloAba } from "@/apps/montagem/components/menu-dias";
import { modalidadeDe } from "@/apps/montagem/domain/consignado";
import { nomeDe, papelDe } from "@/apps/montagem/domain/equipe";
import { filaDaMontadora, motivoSemValor, situacaoDm } from "@/apps/montagem/domain/kit-emitido";
import { hojeBrasil, naOperacao } from "@/apps/montagem/domain/listagem-regras";
import { motivoNaoMonta, podeAtencao, proximoPara, soEncomendas, soMelhores } from "@/apps/montagem/domain/regras";
import { SEM_KIT, STATUS_LB, TIPO_KIT } from "@/apps/montagem/domain/status";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import * as srv from "@/apps/montagem/lib/api";
import { fotoDoServidor, usePerfil } from "@/apps/montagem/lib/perfil";
import { preCarregar } from "@/apps/montagem/lib/pre-servidor";
import { BK } from "@/apps/montagem/lib/format";
import { useSituacaoDm } from "@/apps/montagem/lib/situacao-dm";
import { prefDoApp, usePrefsApp } from "@/apps/montagem/lib/prefs-app";
import { BT_LINHA, BT_LINHA_VAZIO, BT_PRINCIPAL, COR_SIT, ondasDoCabecalho } from "@/apps/montagem/mobile/estilo-montagem";
import { caminhoDaAba } from "@/apps/montagem/router/slugs";
import { use } from "@/apps/montagem/state/context";
import { e, useEffect, useRef, useState, React } from "@/shared/react";
import { useNavigate } from "react-router-dom";

var MontarKit = React.lazy(function(){ return import("@/apps/montagem/pages/fila-montagem/Montar").then(function(m){ return {default:m.MontarKit}; }); });
var MontarSemApp = React.lazy(function(){ return import("@/apps/montagem/pages/fila-montagem/Montar").then(function(m){ return {default:m.MontarSemApp}; }); });

// tamanhos (Marcus, 04/12/2026): nome da pessoa 22, revendedora do destaque 20, nomes da lista 16, horários e informações 15, secundárias 14, botão principal 17
var hora = function(ms){ return ms ? new Date(ms).toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"}) : ""; };
var ddmm = function(iso){ var t = String(iso || "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t.slice(8, 10)+"/"+t.slice(5, 7) : ""; };
var semana = function(iso){ var t = String(iso || "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? tituloAba(t).split(" · ")[1] || "" : ""; };
var retirada = function(l){ return l && l.horario ? l.horario+(l.horario2 ? " e "+l.horario2 : "") : ""; };
var minutosDe = function(h){ var m = /^(\d{1,2}):(\d{2})$/.exec(String(h || "")); return m ? Number(m[1])*60+Number(m[2]) : 99999; };
var FORA = {retirado:true, acertado:true, bipado:true};   // já passou da montagem: não entra na lista da montadora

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
  return foto ? e("span",{className:"block size-[5.25rem] shrink-0 rounded-full bg-cover bg-center ring-2 ring-[#E8B84B]/70", style:{backgroundImage:"url("+foto+")"}, role:"img", "aria-label":"Foto de "+p.nome})
    : e("span",{className:"grid size-[5.25rem] shrink-0 place-items-center rounded-full bg-[#E8B84B]/20 text-[36px] font-semibold text-amber-200 ring-2 ring-[#E8B84B]/70", "aria-hidden":true /* padrao-ok: inicial 36 px, Marcus 04/12/2026 */}, (String(p.nome || "?").trim().charAt(0) || "?").toUpperCase());
}

function InicioMontagem(){
  var cx = use(), s = cx.state, eu = s.usuario, navigate = useNavigate();
  var sup = papelDe(eu)==="supervisao", nomeCheio = String(nomeDe(eu) || "").trim();
  usePerfil();   // carrega as fotos da equipe: a foto mostrada é a da conta que entrou (ou da pessoa escolhida em "Atuar como"), nunca a de outra
  var foto = fotoDoServidor(eu);
  var prefsOk = usePrefsApp();
  var sm = useState(null), montar = sm[0], sab = useState(null), abrindo = sab[0], ser = useState(null), erro = ser[0], sf = useState({}), fechadas = sf[0], sr = useState(false), regras = sr[0];
  var vivo = useRef(true), rolagem = useRef(null);
  var sh = useState(hojeBrasil()), hoje = sh[0];   // vira o dia sozinho: a janela de 3 dias é refeita ao passar da meia-noite (sem buscar dado, só confere a data)
  useEffect(function(){ vivo.current = true; return function(){ vivo.current = false; }; }, []);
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
  var abrir = function(k, leitura){
    if(abrindo || !prefsOk) return;
    var rp = prefDoApp(k.rev);
    var el = elementoRolagem(), topo = el ? el.scrollTop : 0;
    if(!(rp && rp.id!=null)){ rolagem.current = topo; sm[1]({id:null, kit:k.id, leitura:!!leitura}); return; }   // sem cadastro no app: a tela só avisa, não há o que carregar
    sab[1](k.id); ser[1](null);
    preCarregar("/montagem/revendedoras/"+rp.id).then(function(){ if(!vivo.current) return; rolagem.current = topo; sab[1](null); sm[1]({id:rp.id, kit:k.id, leitura:!!leitura}); },
      function(x){ if(!vivo.current) return; sab[1](null); ser[1]({k:k, msg:(x && x.message) || "Não foi possível ler os dados do kit."}); });
  };
  var voltar = function(){ sm[1](null); };
  if(montar) return e(React.Suspense,{fallback:e("p",{className:"py-10 text-center text-[15px]"}, "Carregando…")},
    montar.id==null ? e(MontarSemApp,{kitId:montar.kit, voltar:voltar, celular:true, somenteLeitura:montar.leitura}) : e(MontarKit,{key:montar.id, id:montar.id, kitId:montar.kit, voltar:voltar, celular:true, somenteLeitura:montar.leitura}));   // somenteLeitura: kit em montagem com outra montadora (07/12/2026)   // celular:true = uma coluna e sem dinheiro, em qualquer largura de janela

  // FILA (07/12/2026, Marcus): Listagens abertas = SÓ hoje até hoje + 3 (data do Brasil); a exceção que mantinha à vista a listagem antiga inteira por causa de um kit
  // em montagem saiu. Kit emitido na DevMaster (marca gravada ou achado agora) está feito: sai da fila e não prende a montadora. Kit antigo de verdade em andamento
  // continua em "Meu kit em andamento" para a dona dele. O próximo kit também só sai da janela (filaDaMontadora em domain/kit-emitido.js).
  // 07/12/2026 (3ª decisão): só a FILA OPERACIONAL: tarefa real de montagem da listagem vigente de cada revendedora, de hoje em diante (filaDaMontadora, domain/kit-emitido.js).
  // Histórico, "aguardando condicionais" e listagem substituída ficam nas Listagens do Admin. Montagem antiga em andamento: fila.excecoes, seção à parte no fim.
  var fila = filaDaMontadora(s, hoje, emitidos.sit), kits = fila.kits, antigos = fila.excecoes;
  var lsts = fila.listagens
    .sort(function(a, b){ var x = String(a.data || "")+" "+String(minutosDe(a.horario)+100000), y = String(b.data || "")+" "+String(minutosDe(b.horario)+100000); return x<y ? -1 : x>y ? 1 : 0; });
  var lstDe = function(k){ return (s.listagens || []).find(function(l){ return l.id===k.lid; }) || null; };
  var meu = kits.concat(antigos).find(function(k){ return k.montId===eu && k.status==="montando"; }) || null;   // o meu kit antigo em andamento continua no topo
  var stDm = function(k){ return situacaoDm(k, emitidos.sit); };
  var passado = function(k){ var l = lstDe(k); return !!(l && /^\d{4}-\d{2}-\d{2}/.test(String(l.data || "")) && String(l.data).slice(0, 10) < hoje); };
  // em conferência: identificação ambígua na DevMaster, ou listagem passada sem a conferência da DevMaster. Não se monta (evita kit em dobro); a supervisão resolve nas Listagens.
  var conferir = function(k){ return k.status!=="montando" && (stDm(k)==="DIVERGENCIA" || (passado(k) && !stDm(k))); };
  var prox = meu ? null : proximoPara(eu, Object.assign({}, s, {kits:kits.filter(function(k){ return !conferir(k); })}));
  // kit que ESTA pessoa pode pegar agora (as mesmas regras do botão Montar das Listagens): na fila ou de volta para ajuste, não pedido para outra, dentro do limite dela
  var podePegar = function(k){
    if(SEM_KIT[k.tipoKit] || conferir(k)) return false;
    if(k.status==="ajuste") return true;   // MONTAGEM LIVRE (07/12/2026, Marcus: "libera pra qualquer uma montar qualquer coisa")
    if(k.status!=="pendente") return false;
    if(motivoNaoMonta(s, k, eu)) return false;
    if(!sup && !soEncomendas(k, s.cfg) && soMelhores(k.valor, s.cfg) && !podeAtencao(eu, s)) return false;
    return true;
  };
  var tipoTxt = function(k){ return (TIPO_KIT[k.tipoKit] || TIPO_KIT.acerto_kit)[1]; };
  var modalidade = function(k){ return [tipoTxt(k), modalidadeDe(s, k.rev)==="prata" ? "Kit 100% Prata" : "", k.prio ? "Prioritário" : ""].filter(Boolean).join(" · "); };
  // situação em texto (a cor só reforça): o que falta para liberar a montagem, ou em que ponto o kit está
  var situacao = function(k, cartaoTopo){
    if(k.status==="precond" || k.status==="condicional") return {t:"Aguardando condicionais", c:"espera"};
    if(conferir(k)) return {t:stDm(k)==="DIVERGENCIA" ? "Em conferência · supervisão" : "DevMaster não verificada", c:"espera"};
    if(k.status==="semvalor") return {t:motivoSemValor(k), c:"espera"};
    var temFalta = !!k.exc && Object.keys(k.exc).length>0;   // 07/12/2026: a falta é ocorrência que segue com o kit; ninguém espera autorização
    if(k.status==="montando" && temFalta) return {t:k.montId===eu ? (k.pausadoEm ? "Montagem pausada · com falta" : "Montando agora · com falta") : "Montando · "+(k.montId!=null ? nomeDe(k.montId)+" · " : "")+"com falta", c:k.montId===eu ? "ok" : "neutro"};
    if(temFalta && (k.status==="montado" || k.status==="supervisao" || k.status==="bipando")) return {t:"Separação concluída com falta", c:"neutro"};
    if(k.status==="montando") return k.montId===eu ? {t:k.pausadoEm ? "Montagem pausada" : "Montando agora", c:"ok"} : {t:"Montando"+(k.montId!=null ? " · "+nomeDe(k.montId) : ""), c:"neutro"};
    if(k.status==="ajuste") return {t:"Voltou para ajuste", c:"ok"};
    if(k.status==="pendente") return podePegar(k) ? {t:"Liberado para montar", c:"ok"} : {t:k.designada && k.designada!==eu ? "Pedido para "+nomeDe(k.designada) : soEncomendas(k, s.cfg) ? "Só o setor Encomendas monta" : "Para outra montadora", c:"neutro"};
    return {t:STATUS_LB[k.status] || "", c:"neutro"};
  };
  var rotBotao = function(k, txt){ return abrindo===k.id ? "Carregando…" : !prefsOk ? "Aguarde…" : txt; };
  var proxKit = prox && prox.kit ? prox.kit : null, destaque = meu || proxKit, lDest = destaque ? lstDe(destaque) : null;

  // ---------- 1. cabeçalho preto com dourado (mesma composição do Admin da representante) + próximo kit ----------
  var ondas = ondasDoCabecalho();   // as ondas douradas moram em mobile/estilo-montagem.js (a ordem de separação usa as mesmas)
  var quando = function(k, l){ return [l ? semana(l.data)+" "+ddmm(l.data) : "", k.horaAtend || ""].filter(Boolean).join(" · "); };
  var destaqueBloco = destaque ? e("section",{className:"relative mt-4 rounded-2xl bg-white/10 px-4 py-3.5 ring-1 ring-[#E8B84B]/40"},
      e("p",{className:"text-[15px] font-semibold text-amber-200"}, meu ? (meu.pausadoEm ? "Meu kit · pausado" : "Meu kit em andamento") : proxKit.status==="ajuste" ? "Voltou para ajuste" : prox.tipo==="pedido" ? "Pedido para você" : "Próximo kit"),
      e("p",{className:"mt-0.5 break-words text-[20px] font-semibold leading-snug text-white"}, destaque.rev),
      e("p",{className:"mt-1 text-[15px] leading-snug text-white/90"}, [modalidade(destaque), quando(destaque, lDest)].filter(Boolean).join(" · ")),
      e("p",{className:"text-[15px] font-semibold leading-snug text-amber-200"}, situacao(destaque, true).t),
      e("button",{type:"button", onClick:function(){ abrir(destaque); }, disabled:!!abrindo || !prefsOk, className:BT_PRINCIPAL+" mt-3"}, rotBotao(destaque, meu ? "Continuar meu kit" : "Montar kit")))
    : e("section",{className:"relative mt-4 rounded-2xl bg-white/10 px-4 py-3.5 ring-1 ring-white/20"},
      e("p",{className:"text-[17px] font-semibold text-white"}, "Nenhum kit na fila agora"),
      e("p",{className:"mt-0.5 text-[15px] leading-snug text-white/85"}, prox && prox.pulou ? "Há kit esperando, mas acima do seu limite: outra pessoa monta." : "Quando um kit entrar na fila, ele aparece aqui."));
  // Sair (conta da própria montadora) ou Encerrar "Atuar como" (Diretoria vendo a montadora: volta para a conta que entrou). Não depende de menu lateral.
  var contaReal = srv.apiAtiva() ? srv.pessoaDaConta() : "", atuando = !!contaReal && String(contaReal)!==String(eu);
  var sairOuVoltar = function(){ if(atuando){ cx.dispatch({type:"LOGIN", id:Number(contaReal), atuando:true}); navigate(caminhoDaAba("inicio")); } else if(srv.apiAtiva()) srv.sair(); else cx.dispatch({type:"SAIR"}); };
  var cabecalho = e("header",{className:"relative -mx-2.5 -mt-2 rounded-b-[28px] bg-[#0B0B0D] px-4 pb-4 pt-2.5"}, ondas,
    e("div",{className:"relative z-10 mb-2 flex justify-end"}, e("button",{type:"button", onClick:sairOuVoltar, className:"flex h-9 items-center rounded-lg bg-white/10 px-3 text-[14px] font-semibold text-white outline-none ring-1 ring-white/20"}, atuando ? "Encerrar “Atuar como”" : "Sair")),
    e("div",{className:"relative z-10 flex items-center justify-between gap-3"},
      e("div",{className:"flex min-w-0 items-center gap-3"}, e(Avatar,{foto:foto, nome:nomeCheio}),
        e("div",{className:"min-w-0"}, e("h1",{className:"break-words text-[22px] font-semibold leading-tight text-white" /* padrao-ok: nome 22 px, Marcus 04/12/2026 */}, nomeCheio || "Bem-vinda"),
          e("p",{className:"text-[15px] leading-snug text-amber-200"}, sup ? "Supervisão da montagem" : "Montadora"))),
      e("img",{src:"/logo-sorelly.png", alt:"Sorelly", draggable:false, loading:"lazy", decoding:"async", className:"h-16 w-auto shrink-0 select-none"})),
    e("div",{className:"relative z-10"}, destaqueBloco));

  // ---------- 2. listagens abertas, uma linha por revendedora ----------
  // LINHA COMPACTA (07/12/2026, Marcus: "o próprio botão indica o status"): nome da revendedora e, embaixo, o valor do kit; a situação está no BOTÃO.
  // Montar = liberado · Continuar = o meu · "Em montagem" + nome, dourado brilhando = outra montadora (toque abre em somente leitura).
  // Sem botão (falta valor, conferência da supervisão, pedido para outra): o motivo aparece no lugar do valor.
  var linha = function(k){
    var minha = k.status==="montando" && (k.montId===eu || sup), outra = k.status==="montando" && !minha, pode = podePegar(k), eDest = destaque && destaque.id===k.id;
    var acao = null;
    if(minha) acao = e("button",{type:"button", onClick:function(){ abrir(k); }, disabled:!!abrindo || !prefsOk, className:BT_MINI_VAZIO}, rotBotao(k, "Continuar"));
    else if(outra) acao = e("button",{type:"button", onClick:function(){ abrir(k, true); }, disabled:!!abrindo || !prefsOk, title:"Ver a montagem (somente leitura)",
        className:"flex min-h-10 max-w-[9.5rem] shrink-0 flex-col items-center justify-center rounded-lg bg-[#FBF1D4] px-2.5 py-0.5 text-center leading-tight text-[#5B4410] outline-none ring-2 ring-[#E8B84B] shadow-[0_0_10px_rgba(232,184,75,0.75)] disabled:opacity-50"},
      abrindo===k.id ? "Carregando…" : [e("span",{key:"a", className:"flex items-center gap-1 text-[13px] font-semibold"}, e("span",{"aria-hidden":true, className:"size-2 animate-pulse rounded-full bg-[#C9A13B]"}), "Em montagem"),
        e("span",{key:"b", className:"text-[13px] font-semibold"}, k.montId!=null ? nomeDe(k.montId) : "outra montadora")]);
    else if(pode) acao = e("button",{type:"button", onClick:function(){ abrir(k); }, disabled:!!abrindo || !prefsOk || !!meu, title:meu ? "Termine o kit atual antes de pegar outro" : "Abrir a montagem deste kit", className:BT_MINI}, rotBotao(k, k.status==="ajuste" ? "Ajustar" : "Montar"));
    var tipo = k.tipoKit && k.tipoKit!=="acerto_kit" ? tipoTxt(k) : "", sit = acao ? null : situacao(k);
    var baixo = sit ? e("span",{className:"font-semibold", style:{color:COR_SIT[sit.c]}}, sit.t) : e("span",{className:"font-semibold tabular-nums text-[#5B4410]"}, k.valor>0 ? BK(k.valor) : "");
    return e("li",{key:k.id, className:"flex items-center gap-2 border-t border-[#E4D3A3] px-2.5 py-1 first:border-t-0 "+(eDest ? "border-l-4 border-l-[#C9A13B] bg-[#FBF1D4]" : "bg-white")},
      k.horaAtend && e("span",{className:"w-[2.9rem] shrink-0 text-[14px] font-semibold tabular-nums text-[#5B4410]"}, k.horaAtend),
      e("div",{className:"min-w-0 flex-1"},
        e("p",{className:"break-words text-[15px] font-semibold leading-tight text-[#111827]"}, k.rev),
        e("p",{className:"text-[13px] leading-snug text-[#4B5563]"}, tipo ? tipo+" · " : "", baixo)),
      acao);
  };
  var grupos = lsts.map(function(l){
    var ks = kits.filter(function(k){ return k.lid===l.id && !SEM_KIT[k.tipoKit] && !FORA[k.status]; })
      .sort(function(a, b){ return minutosDe(a.horaAtend)-minutosDe(b.horaAtend) || (a.ordem || 0)-(b.ordem || 0); });
    if(!ks.length) return null;
    var fechada = fechadas[l.id]!==undefined ? !!fechadas[l.id] : String(l.data || "").slice(0, 10) > hoje;   // futuro começa recolhido: só desenha as linhas ao abrir
    var resumo = ks.length+(ks.length===1 ? " pendente" : " pendentes");
    return e("section",{key:l.id, className:"overflow-hidden rounded-xl bg-white ring-1 ring-[#DCC99A]"},
      e("button",{type:"button", "aria-expanded":!fechada, onClick:function(){ var o = Object.assign({}, fechadas); o[l.id] = !fechada; sf[1](o); }, className:"flex min-h-10 w-full items-center justify-between gap-2 bg-[#F0E7D0] px-2.5 py-1 text-left outline-none"},
        // 07/12/2026: cabeçalho em UMA linha (Marcus: "Thaina · 07/12 — 4 pendentes"); o horário da retirada fica à direita, sem a palavra (está no título)
        e("span",{className:"min-w-0 whitespace-nowrap text-[15px] font-semibold leading-snug text-[#5B4410]"}, (l.rep || "Sem representante")+(ddmm(l.data) ? " · "+ddmm(l.data) : ""), e("span",{className:"font-medium"}, " — "+resumo)),
        e("span",{className:"flex shrink-0 items-center gap-1.5 text-[14px] font-medium tabular-nums text-[#5B4410]", title:retirada(l) ? "Retirada às "+retirada(l) : ""}, retirada(l) || "", e("span",{"aria-hidden":true, className:"text-[14px]"}, fechada ? "▸" : "▾"))),
      !fechada && e("ul",{className:"flex flex-col"}, ks.map(linha)));
  }).filter(Boolean);

  var conta = function(st){ return kits.filter(function(k){ var l = lstDe(k); return l && !l.fechada && naOperacao(l) && st.indexOf(k.status)>=0; }).length; };
  var resumoSup = sup && e("p",{className:"px-1 text-[14px] leading-snug text-[#4B5563]"},
    "Na fila "+conta(["pendente", "ajuste"])+" · Montando "+conta(["montando"])+" · Para conferir "+conta(["supervisao"])+" · Aguardando condicionais "+conta(["precond", "condicional"])+" · Para bipar "+conta(["montado"])+" · ",
    e("button",{type:"button", onClick:function(){ navigate(caminhoDaAba("painel")); }, className:"font-semibold text-[#8A6A12] underline outline-none"}, "Abrir as Listagens completas"));

  return e("div",{"data-montagem-inicio":true, className:"-mb-2 -mt-2 flex min-h-[calc(100dvh-5rem)] flex-col gap-2.5 bg-[#FBF7EC] px-2.5 pb-8 pt-2 font-['Plus_Jakarta_Sans',Inter,sans-serif] [&_*]:!normal-case"},
    cabecalho,
    erro && e("section",{role:"alert", className:"rounded-xl bg-[#FEF2F2] px-3 py-2.5 ring-1 ring-[#FCA5A5]"},
      e("p",{className:"text-[16px] font-semibold text-[#B91C1C]"}, "Não abriu o kit de "+erro.k.rev),
      e("p",{className:"text-[14px] leading-snug text-[#4B5563]"}, erro.msg),
      e("button",{type:"button", onClick:function(){ abrir(erro.k); }, className:BT_LINHA_VAZIO+" mt-2 w-full"}, "Tentar novamente")),
    e("h2",{className:"px-1 pt-1 text-[17px] font-semibold text-[#5B4410]"}, "Listagens abertas"),
    resumoSup,
    grupos.length===0 ? e("p",{className:"px-1 text-[15px] text-[#4B5563]"}, "Nenhum kit para montar agora.")
      : e("div",{className:"flex flex-col gap-2"}, grupos),
    // montagem de listagem antiga ainda em andamento (não emitida na DevMaster): à parte, recolhida; nada some
    antigos.length>0 && e("section",{className:"overflow-hidden rounded-xl bg-white ring-1 ring-[#DCC99A]"},
      e("button",{type:"button", "aria-expanded":!!fechadas.__antigos, onClick:function(){ var o = Object.assign({}, fechadas); o.__antigos = !fechadas.__antigos; sf[1](o); }, className:"flex min-h-10 w-full items-center justify-between gap-2 bg-[#F0E7D0] px-2.5 py-1 text-left outline-none"},
        e("span",{className:"min-w-0 whitespace-nowrap text-[15px] font-semibold leading-snug text-[#5B4410]"}, "Montagens antigas em andamento", e("span",{className:"font-medium"}, " — "+antigos.length)),
        e("span",{"aria-hidden":true, className:"text-[14px] text-[#5B4410]"}, fechadas.__antigos ? "▾" : "▸")),
      fechadas.__antigos && e("ul",{className:"flex flex-col"}, antigos.map(linha))),
    // 3. regras, discretas, no fim da página
    e("div",{className:"px-1 pt-1"},
      e("button",{type:"button", "aria-expanded":regras, onClick:function(){ sr[1](!regras); }, className:"text-[14px] font-medium text-[#8A6A12] underline outline-none"}, regras ? "Esconder as regras" : "Regras da montagem"),
      regras && e("ul",{className:"mt-2 flex list-disc flex-col gap-1 pl-5 text-[14px] leading-snug text-[#374151]"},
        e("li",null, "A ordem dos kits é por data e horário do atendimento."),
        e("li",null, "Abrir um kit não inicia a montagem. Ela só começa em Iniciar montagem."),
        e("li",null, "Aqui aparecem só os kits para montar agora. O histórico das listagens fica com a supervisão."),
        e("li",null, "Um kit por vez: termine o atual antes de pegar outro."),
        e("li",null, "Valores de venda não aparecem para a montadora. O valor do kit aparece para separar a quantidade certa."))));
}

export { InicioMontagem };
