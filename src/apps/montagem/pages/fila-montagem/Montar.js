// Sorelly Admin · montagem — pages/fila-montagem/Montar.js
// Área de montar da Fila de montagem (era /projetos/montagem/montar/:id no admin antigo, migrada em 18/11/2026).
// Mostra a revendedora e as preferências dela bloco a bloco (lidas AGORA do app), com OK por bloco e o modo compacto.
// "Iniciar montagem" marca o horário (fica neste navegador até concluir); abrir a tela não inicia nada. Depois de 2 minutos sem iniciar aparece um lembrete.
// "Concluir montagem" registra quem montou (equipe ativa), o valor do kit (só a supervisão vê e digita), início, término e se usou as preferências.
import { PAGINA_CHEIA } from "@/apps/montagem/components/planilha-cheia";
import { Janela } from "@/apps/montagem/components/padrao";
import { Aviso, Bloco, Botao, CampoSel, Rotulo, Segmentado, brl } from "@/apps/montagem/components/padrao-fin";
import { composicaoKit, ordemSeparacao, inicioDaOrdem, referenciaKitNovo, prefsPorTipo, tipoDeExibicao, tipoDoTitulo } from "@/apps/montagem/domain/composicao-kit";
import { modalidadeDe } from "@/apps/montagem/domain/consignado";
import { nomeDe, papelDe, podeMontarKit } from "@/apps/montagem/domain/equipe";
import { pkBlocos, pkExibirResposta } from "@/apps/montagem/domain/preferencias-kit";
import { pecasPara } from "@/apps/montagem/domain/regras";
import { STATUS_LB, TIPO_KIT } from "@/apps/montagem/domain/status";
import { calculoMediaKitComInformada, sugerido } from "@/apps/montagem/domain/vendas";
import { entradaMedia, useVendasMensais } from "@/apps/montagem/lib/vendas-mensais";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { confirmarNoBanco, recarregarModulos } from "@/apps/montagem/lib/sync-modulos";
import { kitsDela, ordemLivre, sugestaoDeValor } from "@/apps/montagem/domain/montagem-avulsa";
import { MOTOR_NA_MONTAGEM, marcarSugestao, sugestaoServe, tabelaDoMotor } from "@/apps/montagem/domain/sugestao-inteligente";
import { tetoComercial, valorColocado } from "@/apps/montagem/domain/teto-kit";
import { BT_LINHA } from "@/apps/montagem/mobile/estilo-montagem";   // performance-ok: arquivo só com textos de estilo, sem tela
import { pedeSoPrata } from "@/apps/montagem/domain/observacoes-kit";
import { use } from "@/apps/montagem/state/context";
import { PageHead } from "@/apps/montagem/ui/page";
import { Bolinha } from "@/apps/montagem/pages/preferencias-kit/visual";
import { CampoDin, CampoTexto } from "@/apps/montagem/pages/trafego/comum";
import { dataHoraBR, duracao, gravarInicio, horaSP, isoDeHora, lerInicio, relogio, useServidor, veDinheiro } from "@/apps/montagem/pages/fila-montagem/comum";
import { e, useEffect, useState, React } from "@/shared/react";

// ordem de separação do celular (03/12/2026): app de celular baixa só quando abre
var CampoDinheiro = React.lazy(function(){ return import("@/apps/montagem/mobile/campos").then(function(m){ return {default:m.CampoDinheiro}; }); });
var OrdemCelular = React.lazy(function(){ return import("@/apps/montagem/mobile/ordem-separacao").then(function(m){ return {default:m.OrdemSeparacao}; }); });

var VERDE ="#4ADE80", VERMELHO = "#F87171", BRANCO = "#FFFFFF";
var horaAgora = function(){ return horaSP(new Date().toISOString()); };

// rótulo à esquerda e valor à direita, numa linha baixa
function Linha(p){
  return e("div",{className:"flex items-center justify-between gap-3 border-b border-white/30 px-2 py-1 leading-tight "+(p.g ? "min-h-11 text-[16px]" : "min-h-7 text-[13px]")},   // padrao-ok: respostas da categoria em 16 px, pedido do Marcus de 24/11/2026 (a montadora lê de longe)
    e("span",{className:"font-semibold"}, p.r), e("span",{className:"text-right tabular-nums", style:p.cor ? {color:p.cor} : undefined}, p.children));
}

// VISUAL DE SISTEMA (Marcus aprovou a versão B em 24/11/2026, desenho em docs/ideias/montar-kit-visual-sistema.html): painéis claros e separados, cantos redondos, pouca linha, ouro só como destaque.
// Quatro painéis: Revendedora | Categorias (círculo de marcar + progresso) | Fotos (2 lado a lado, 3 = 2 em cima e 1 embaixo, borda do tamanho da foto) | Respostas dela (anéis em gráfico de barras).
var PN = "rounded-xl border border-[#e1e5ef] bg-[#f6f7fb] text-[#141b2e]", MUT = "text-[#5d6a85]", OURO = "#b8860b", VERDE2 = "#15803d", VERM2 = "#b91c1c", LINHA2 = "border-[#e1e5ef]";
var G16 = "text-[16px]";   // padrao-ok: nome, respostas e valores em 16 px, pedido do Marcus de 24/11/2026 (a montadora lê de longe)
var G15 = "text-[15px]";   // padrao-ok: nome da revendedora em 15 px, desenho aprovado pelo Marcus em 24/11/2026
var BTN = "flex h-8 w-full items-center justify-center rounded-lg border border-[#d3d9e6] bg-white text-[13px] font-semibold text-[#141b2e] hover:bg-[#eef1f8] disabled:opacity-40";
var BTNV = "flex h-8 w-full items-center justify-center rounded-lg border border-[#1d4ed8] bg-[#1d4ed8] text-[13px] font-semibold text-white hover:brightness-110";
var BTNP = "flex h-8 w-full items-center justify-center rounded-lg border border-[#e8b84b] bg-[#e8b84b] text-[13px] font-semibold text-[#111] hover:brightness-105 disabled:opacity-40";
var corMetal = function(t){ var q = String(t || ""); return /ouro/i.test(q) ? OURO : /prata/i.test(q) ? "#475569" : undefined; };
var pct1 = function(n){ return String(Math.round(Number(n) * 10) / 10).replace(".", ","); };

function Painel(p){
  return e("section",{className:"flex min-h-0 min-w-0 flex-col overflow-hidden "+PN+" "+(p.cls || "")},
    e("div",{className:"flex shrink-0 items-center justify-between gap-2 border-b "+LINHA2+" px-3.5 py-2.5 text-[13px] font-semibold"}, e("span",{className:"min-w-0"}, p.t), p.s && e("span",{className:"shrink-0 text-[11px] font-normal "+MUT}, p.s)),
    p.children);
}
function Corpo(p){ return e("div",{className:"flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-3.5 py-3 "+(p.cls || "")}, p.children); }
function Rot(p){ return e("div",{className:"mb-1 text-[11px] "+MUT}, p.children); }
function Def(p){ return e("div",{className:"flex items-baseline justify-between gap-3 text-[13px]"}, e("span",{className:"whitespace-nowrap "+MUT}, p.r), e("span",{className:"whitespace-nowrap text-right tabular-nums", style:p.cor ? {color:p.cor} : undefined}, p.children)); }
function BarraOuro(p){
  return e("div",null,
    e("div",{className:"flex h-2.5 overflow-hidden rounded-full bg-[#cfd6e4]"}, e("i",{className:"block h-full", style:{width:p.ouro+"%", background:"#e8b84b"}})),
    e("div",{className:"mt-1 flex justify-between text-[11px] "+MUT}, e("span",null, "Ouro "+pct1(p.ouro)+"%"), e("span",null, "Prata "+pct1(100-p.ouro)+"%")));
}

// tela estreita (celular): a montagem vira uma coluna só, com um bloco por tipo de peça
function useEstreito(){
  var st = useState(function(){ return typeof window!=="undefined" && !!window.matchMedia && window.matchMedia("(max-width: 767px)").matches; });
  useEffect(function(){ if(!window.matchMedia) return undefined; var mq = window.matchMedia("(max-width: 767px)"), f = function(){ st[1](mq.matches); }; f(); if(mq.addEventListener) mq.addEventListener("change", f); else mq.addListener(f); return function(){ if(mq.removeEventListener) mq.removeEventListener("change", f); else mq.removeListener(f); }; }, []);   // eslint-disable-line react-hooks/exhaustive-deps -- st é estado fixo
  return st[0];
}

// RECOMENDAÇÃO DE UM TIPO DE PEÇA (04/12/2026; conta em domain/composicao-kit.js, a mesma do teste scripts/testar-composicao-kit.mjs): quanto separar, o que ela vendeu e o porquê.
// O valor estimado só aparece para quem vê dinheiro (o servidor nem envia preço para a montadora). Conflito entre o app e o histórico fica em vermelho, nunca escondido.
var pecasTxt = function(n){ return n+(n===1 ? " peça" : " peças"); };
var frase = function(t){ var q = String(t || "").toLowerCase(); return q.charAt(0).toUpperCase()+q.slice(1); };
function RecomendaB(p){
  var t = p.t;
  return e("div",{className:"rounded-lg border "+LINHA2+" bg-white px-3 py-2.5"},
    e("div",{className:"flex items-baseline justify-between gap-3"}, e("span",{className:"text-[13px] font-semibold"}, "Sugestão"), e("b",{className:"text-[20px] tabular-nums", style:{color:OURO}}, pecasTxt(t.recomendado))),
    t.linhas.length>1 && e("div",{className:"mt-1 flex flex-col gap-0.5"}, t.linhas.map(function(l){ return e(Def,{key:l.nome, r:l.nome}, l.q+" (tabela "+l.tabela+")"); })),
    t.linhas.length===1 && t.ouro!==null && e("div",{className:"mt-1"}, e(Def,{r:"Ouro / Prata"}, t.ouro+" / "+t.prata)),
    e("div",{className:"mt-2 flex flex-col gap-0.5 border-t "+LINHA2+" pt-2"},
      e(Def,{r:"Tabela do kit"}, pecasTxt(t.tabela)),
      e(Def,{r:"Vendido nos acertos lidos"}, p.semVendas ? p.semVendas : pecasTxt(t.vendido)),
      e(Def,{r:"No último acerto"}, p.semVendas ? p.semVendas : pecasTxt(t.ultimo)),
      e(Def,{r:"Venda recente (app)"}, t.recente===null ? "sem leitura" : pecasTxt(t.recente)),
      p.dinheiro && t.estimado!==null && e(Def,{r:"Valor de referência (histórico)"}, brl(t.estimado))),
    t.itens.length>0 && e("div",{className:"mt-2 border-t "+LINHA2+" pt-2"}, e(Rot,null, "Mais vendidas"),
      t.itens.slice(0, 3).map(function(i, n){ return e("div",{key:n, className:"flex items-baseline justify-between gap-3 text-[11px]"}, e("span",{className:"min-w-0"}, frase(i.t)), e("span",{className:"shrink-0 tabular-nums"}, i.q)); })),
    e("div",{className:"mt-2 border-t "+LINHA2+" pt-2 text-[11px] leading-snug "+MUT}, t.justificativa.concat(t.fonteMetal ? ["Ouro e prata: "+t.fonteMetal+"."] : []).map(function(j, n){ return e("p",{key:n}, j); })),
    t.conflitos.length>0 && e("div",{className:"mt-2 rounded-md border border-[#fca5a5] bg-[#fef2f2] px-2 py-1.5 text-[11px] font-semibold leading-snug", style:{color:VERM2}}, t.conflitos.map(function(c, n){ return e("p",{key:n}, /^CONFLITO/.test(c) ? c : "Conflito: "+c); }),
      // quem vê dinheiro (supervisão e diretoria) pode SIMULAR o histórico no lugar da restrição; não grava nada e some ao sair da tela
      p.podeDecidir && (t.travaPref>0 || p.decidido) && e("button",{type:"button", onClick:p.aoDecidir, className:"mt-1 h-8 w-full rounded-lg border border-[#d3d9e6] bg-white text-[13px] font-semibold text-[#141b2e]"}, p.decidido ? "Voltar à restrição dela" : "Simular com o histórico (não grava)")));
}

// anéis: vendidos nos últimos 4 meses (DevMaster) em barras, do mais vendido para o menos; número dourado = tamanho que ela escolheu no app
function AneisB(p){
  var a = p.dados, pedidos = []; (p.pedidos || []).forEach(function(v){ var n = String(Number(v)); if(pedidos.indexOf(n)<0) pedidos.push(n); });
  var vend = a && a.tamanhos ? a.tamanhos.filter(function(t){ return t.tam!=="Sem tamanho"; }) : [], semT = a && a.tamanhos ? a.tamanhos.find(function(t){ return t.tam==="Sem tamanho"; }) : null;
  var soPediu = pedidos.filter(function(v){ return !vend.some(function(t){ return t.tam===v; }); }).sort(function(x, y){ return Number(x)-Number(y); }).map(function(v){ return {tam:v, qtd:0}; });
  var celulas = vend.concat(soPediu, semT ? [semT] : []), max = Math.max.apply(null, [1].concat(celulas.map(function(t){ return t.qtd; })));
  var resumo = !a ? "carregando…" : a.erro ? "não carregou agora" : a.semCadastro ? "sem cadastro na DevMaster" : a.total ? a.total+(a.total===1 ? " anel" : " anéis")+" em "+a.vendas+(a.vendas===1 ? " venda" : " vendas") : "nenhum anel vendido";
  return e("div",null, e(Rot,null, "Vendidos nos últimos 4 meses · "+resumo),
    e("div",{className:"flex flex-col gap-1.5"}, celulas.map(function(t){ var pedido = pedidos.indexOf(t.tam)>=0, nome = t.tam==="Sem tamanho";
      return e("div",{key:t.tam, className:"grid grid-cols-[4.25rem_minmax(0,1fr)_5.25rem] items-center gap-2"},
        e("b",{className:nome ? "text-[13px]" : G16+" tabular-nums", style:pedido ? {color:OURO} : undefined}, t.tam),
        e("div",{className:"h-2.5 overflow-hidden rounded-full bg-[#e1e5ef]"}, e("i",{className:"block h-full rounded-full", style:{width:(t.qtd/max*100)+"%", background:"#e8b84b"}})),
        e("span",{className:"text-right text-[11px] tabular-nums "+MUT}, t.qtd>0 ? t.qtd+(t.qtd===1 ? " vendido" : " vendidos") : "não vendeu")); })),
    pedidos.length>0 && e("div",{className:"mt-1.5 text-[11px] "+MUT}, "Número dourado = tamanho que ela escolheu no app."));
}

// respostas da categoria (formato do app, contas em domain/preferencias-kit.js)
function RespostaB(p){
  var b = p.b, x = pkExibirResposta(b, p.r), cs = [];
  if(x.vazio) return e("p",{className:"text-[13px] "+MUT}, "Sem resposta para esta categoria.");
  if(x.vende!==null) cs.push(e("div",{key:"v", className:"mb-3.5"}, e(Rot,null, "Disponibilidade"), e("div",{className:G16+" font-semibold", style:{color:x.vende ? VERDE2 : VERM2}}, x.vende ? "Vende" : "Não vende")));
  if(x.ouroPct!=null) cs.push(e("div",{key:"m", className:"mb-3.5"}, e(Rot,null, "Ouro e prata"), e(BarraOuro,{ouro:x.ouroPct})));
  if(p.ehAneis) cs.push(e("div",{key:"an", className:"mb-3.5"}, e(AneisB,{dados:p.aneis, pedidos:p.pedidos})));
  x.linhas.forEach(function(l, i){
    if(p.ehAneis && /tamanho/i.test(l.rotulo) && l.valores.length) return;
    if(l.valores.length){
      cs.push(e("div",{key:"l"+i, className:"mb-3.5"}, e(Rot,null, l.rotulo.split(" (selecione")[0]+" · "+l.valores.length+(l.valores.length===1 ? " escolhida" : " escolhidas")),
        e("div",{className:G16+" flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold"}, l.valores.map(function(v, j){ var hex = l.hex && l.hex[j]; return e("span",{key:j, className:"inline-flex items-center gap-1.5"}, hex && e(Bolinha,{cor:hex, s:12}), v); }))));
      return;
    }
    var val = l.vende!=null ? (l.vende ? (l.metal || "Vende") : "Não vende") : (l.metal || "");
    cs.push(e("div",{key:"l"+i, className:"flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b "+LINHA2+" py-1.5 last:border-b-0"}, e("b",{className:G16}, l.rotulo), e("span",{className:G16+" min-w-0 text-right font-semibold", style:{color:l.vende===false ? VERM2 : corMetal(l.metal)}}, val)));
  });
  if(b.type==="letras") cs.push(e("div",{key:"n", className:"mt-2 text-[11px] "+MUT}, "Letras escolhidas: "+x.linhas.length+" de "+(b.maxLetters || 26)));
  return e("div",null, cs);
}

// janela de concluir: quem montou, valor, horários e se usou as preferências; depois mostra o resumo do que foi registrado
function ConcluirMontagem(p){
  var dinheiro = p.dinheiro, ativos = (p.equipe || []).filter(function(x){ return x.active; });
  var sf = useState({quem:"", valor:null, ini:p.inicio ? horaSP(p.inicio) : horaAgora(), fim:horaAgora(), usou:p.temPrefs ? "sim" : "nao"}), f = sf[0];
  var set = function(k, v){ var o = Object.assign({}, f); o[k] = v; sf[1](o); };
  var se = useState(""), sv = useState(false), sr = useState(null), st = useState(Date.now()), resumo = sr[0];
  useEffect(function(){ if(!p.inicio || resumo) return undefined; var t = setInterval(function(){ st[1](Date.now()); }, 1000); return function(){ clearInterval(t); }; }, [p.inicio, resumo]);   // eslint-disable-line react-hooks/exhaustive-deps -- st é estado fixo
  var confirmar = function(){
    if(!f.quem){ se[1]("Selecione quem montou o kit."); return; }
    if(dinheiro && f.valor==null){ se[1]("Informe o valor do kit."); return; }
    var ini, fim;
    if(p.inicio){ ini = p.inicio; fim = new Date().toISOString(); }
    else {
      if(!f.ini || !f.fim){ se[1]("Informe o horário de início e término."); return; }
      ini = isoDeHora(f.ini); fim = isoDeHora(f.fim);
      if(fim < ini){ se[1]("O horário de término não pode ser antes do início."); return; }
    }
    sv[1](true); se[1]("");
    chamar("POST", "/montagem/registros", {resellerId:p.rev.id, resellerNome:p.rev.nome, staffNome:f.quem, iniciadoEm:ini, concluidoEm:fim, valorKit:dinheiro ? f.valor : 0, usouPreferencias:f.usou==="sim"})
      .then(function(r){ gravarInicio(p.rev.id, null); sr[1](r); if(p.kitId && p.dispatch) p.dispatch({type:"CONCLUIR_M", id:p.kitId}); })   // vindo da Listagens: conclui também o kit dela (a regra das condicionais continua valendo)
      .catch(function(x){ se[1](x.message || "Não foi possível registrar a montagem."); })
      .finally(function(){ sv[1](false); });
  };
  if(resumo) return e(Janela,{t:"Montagem registrada", sub:"Kit de "+p.rev.nome+" registrado nas Listagens.", fechar:p.concluido,
    colunas:[e(Bloco,{key:"r", t:"Resumo", cls:"col-span-full"},
      e(Linha,{r:"Montado por"}, resumo.staffNome),
      dinheiro && e(Linha,{r:"Valor do kit"}, brl(resumo.valorKit)),
      e(Linha,{r:"Duração"}, duracao(Date.parse(resumo.concluidoEm)-Date.parse(resumo.iniciadoEm))),
      e(Linha,{r:"Usou as preferências"}, resumo.usouPreferencias ? "Sim" : "Não"))],
    rodape:[e(Botao,{key:"v", principal:true, onClick:p.concluido}, "Voltar para a fila")]});
  return e(Janela,{t:"Concluir montagem", sub:"Kit de "+p.rev.nome+": quem montou, valor do kit, início e término.", fechar:p.fechar,
    colunas:[e("div",{key:"f", className:"col-span-full grid gap-2.5 sm:grid-cols-2"},
      e(CampoSel,{t:"Quem montou", id:"cmQuem", value:f.quem, onChange:function(v){ set("quem", v); }, opcoes:[["", ativos.length ? "Selecione a colaboradora" : "Nenhuma colaboradora ativa"]].concat(ativos.map(function(x){ return [x.name, x.name]; }))}),
      dinheiro ? e(CampoDin,{t:"Valor do kit", id:"cmValor", value:f.valor, onChange:function(v){ set("valor", v); }})
        : e("div",{className:"min-w-0"}, e(Rotulo,{t:"Valor do kit"}), e("p",{className:"flex h-8 items-center text-[13px]"}, "A supervisão informa depois.")),
      p.inicio
        ? e("div",{className:"col-span-full flex h-8 items-center justify-between rounded-md border border-border px-3 text-[13px]"}, e("span",null, "Início às "+horaSP(p.inicio)+", cronômetro em andamento"), e("b",{className:"tabular-nums", style:{color:VERDE}}, relogio(st[0]-Date.parse(p.inicio))))
        : e(CampoTexto,{t:"Início", id:"cmIni", tipo:"time", value:f.ini, onChange:function(v){ set("ini", v); }}),
      !p.inicio && e(CampoTexto,{t:"Término", id:"cmFim", tipo:"time", value:f.fim, onChange:function(v){ set("fim", v); }}),
      !p.inicio && e("p",{className:"col-span-full text-[13px]"}, "O cronômetro não foi iniciado: informe os horários de hoje."),
      e("div",{className:"col-span-full flex flex-wrap items-center justify-between gap-2"}, e("span",{className:"text-[13px] font-semibold"}, "Usou as preferências do app?"),
        e(Segmentado,{opcoes:[["sim","Sim"], ["nao","Não"]], atual:f.usou, onMudar:function(v){ set("usou", v); }})),
      !ativos.length && e("div",{className:"col-span-full"}, e(Aviso,null, "A equipe da montagem está vazia. A Diretoria cadastra em Produtividade da montagem, aba Equipe.")),
      se[0] && e("div",{className:"col-span-full"}, e(Aviso,{tom:"vermelho"}, se[0])))],
    rodape:[e(Botao,{key:"c", onClick:p.fechar}, "Cancelar"), e(Botao,{key:"o", principal:true, desabilitado:sv[0], onClick:confirmar}, sv[0] ? "Registrando…" : "Registrar montagem")]});
}

// VALOR VIGENTE (07/12/2026, Marcus: "o valor autorizado em Listagens é a fonte oficial da montagem"). A ordem de separação NÃO fica guardada: é recalculada a cada desenho da tela pelo valor do kit no estado.
// O que podia ficar velho era a cópia do kit nesta tela (o estado só é lido ao abrir o sistema e ao voltar para a aba). Por isso: ao abrir o kit a tela lê as Listagens de novo (recarregarModulos),
// e ao tocar em Iniciar confere o kit no servidor; valor diferente = entra o valor vigente (KIT_VALOR_SRV), a tela redesenha as faixas e a montadora toca em Iniciar de novo. O servidor repete a conferência na gravação (trava-montagem.js, regra 6).
function lerKitNoServidor(kitId){ return chamar("GET", "/estado?m=lst.0").then(function(r){ var ks = ((((r || {}).modulos || {}).lst || {}).conteudo || {}).kits; return Array.isArray(ks) ? ks.find(function(x){ return x.id===kitId; }) || null : null; }); }
function valorDiferente(local, srv){ return !!(local && srv && srv.valor>0 && Number(srv.valor)!==Number(local.valor)); }
function acaoValorSrv(k){ return {type:"KIT_VALOR_SRV", id:k.id, valor:k.valor, manual:k.manual, defPor:k.defPor, defEm:k.defEm, defAuto:k.defAuto}; }
var TXT_VALOR_MUDOU = "O valor deste kit mudou nas Listagens. As quantidades foram atualizadas. Confira e toque em Iniciar montagem de novo.";
// aviso para a montagem JÁ iniciada: o valor mudou depois do início (valorM = valor do início)
// aviso quando a observação (dela ou da representante) pede só prata e o kit não é 100% Prata. Só avisa: não muda a quantidade.
function avisoSoPrata(prata, obsDela, obsRep){ return !prata && (pedeSoPrata(obsDela) || pedeSoPrata(obsRep)) ? "A observação pede só prata, mas a sugestão tem ouro. Confira antes de separar." : ""; }
function avisoValorNovo(k){ return k && k.status==="montando" && k.valorM>0 && k.valor>0 && Number(k.valorM)!==Number(k.valor) ? "Valor do kit atualizado nas Listagens: de "+brl(k.valorM)+" para "+brl(k.valor)+". As faixas já são as do valor novo." : ""; }
function useListagensEmDia(kitId){ useEffect(function(){ if(kitId && apiAtiva()) recarregarModulos(["lst"]); }, [kitId]); }

// respostas dela no app, nos dois formatos que a ordem de separação usa (kit da listagem e montagem avulsa)
function linhasDePref(blocos, ans){
  var out = [];
  blocos.forEach(function(bl){ var r = pkExibirResposta(bl, ans[bl.key]); if(r.vazio) return; out.push({titulo:bl.title, vende:r.vende, ouroPct:r.ouroPct});
    r.linhas.forEach(function(l){ if(l.vende==null) return; var mt = String(l.metal || ""), ou = /ouro/i.test(mt), pr = /prata/i.test(mt); out.push({titulo:l.rotulo, vende:l.vende, ouroPct:l.vende && ou!==pr ? (ou ? 100 : 0) : null}); }); });
  return out;
}
function blocoDePref(bl, ans, aneis){
  var r = pkExibirResposta(bl, ans[bl.key]), ehA = /^an[eé]is$/i.test(String(bl.title || "").trim()), ped = [];
  if(ehA) r.linhas.forEach(function(l){ if(/tamanho/i.test(l.rotulo)) l.valores.forEach(function(v){ ped.push(v); }); });
  return {k:bl.key, titulo:bl.title, x:r, ehAneis:ehA, aneis:aneis, pedidos:ped};
}

// MONTAGEM LIVRE (10/12/2026, Marcus: "Montadora 2.0"): montagem avulsa de QUALQUER revendedora. Mesmo motor e mesmo desenho da ordem de separação, com quantidade livre.
// Não inicia, não reserva e não grava nada em kit, listagem, estoque, bipagem ou acerto. A montagem só passa a existir no primeiro toque (peça, valor ou conclusão).
function MontarAvulso(p){
  var cx = use(), s = cx.state, a = p.alvo, mv = (s.mav || {})["a_"+a.id] || null;
  var det = useServidor("/montagem/revendedoras/"+Number(a.cod)), d = det.dados;
  var compS = useServidor("/montagem/composicao?cod="+a.cod), cd = compS.dados;
  var med = useServidor("/media-kit?ciclos=1&cods="+a.cod+(a.repCod ? "&reps="+encodeURIComponent(a.repCod) : ""));
  var an = useServidor("/montagem/revendedoras/"+Number(a.cod)+"/aneis?nome="+encodeURIComponent(a.nome)).dados;
  var szm = useState(null), svm = useState(null), valorDigitado = svm[0], sco = useState(""), conf = sco[0];
  var ks = kitsDela(s, a, new Date(Date.now()-30*86400000).toISOString().slice(0, 10)), kitReg = ks.length ? ks[ks.length-1].k : null;
  var sug = sugestaoDeValor({kits:ks, m:med.dados ? entradaMedia(med.dados, a.cod) : med.erro ? null : undefined, ativa:a.ativa, cfg:s.cfg});
  var temValor = !!(mv && mv.valor>0), valor = temValor ? mv.valor : sug.valor, fonte = temValor ? mv.fonte : sug.fonte, origem = temValor ? mv.origem : sug.texto;
  // SUGESTÃO INTELIGENTE (15/12/2026, Marcus): o motor calcula as peças desta revendedora e entra no lugar da tabela fixa, para qualquer montadora. O valor em uso continua sendo o oficial; o valor do motor só aparece ao lado.
  // A sugestão usada fica guardada na montagem (mv.motor) no primeiro toque: reabrir mostra os mesmos números. Montagem começada ou concluída antes do motor (sem comMotor) continua com a tabela. Sem resposta em 20 s, com erro ou sem acerto lido: tabela "Peças por kit".
  var guardada = mv && mv.motor && mv.motor.teto>0 && Number(mv.motor.valor)===Number(valor) ? mv.motor : null, antiga = !!mv && !mv.comMotor, pede = MOTOR_NA_MONTAGEM && !guardada && !antiga && !(mv && mv.concluidaEm) && (valor>0 || sug.estado==="sem") && !!(med.dados || med.erro);   // espera a média: ela traz o valor recomendado e a faixa do limite
  var cam = pede ? "/montagem/sugestao-inteligente?cod="+a.cod+"&valor="+(valor || 0) : "", mot = useServidor(cam), sdm = useState(""), demorou = !!cam && sdm[0]===cam;
  useEffect(function(){ if(!cam) return undefined; var t = setTimeout(function(){ sdm[1](cam); }, 20000); return function(){ clearTimeout(t); }; }, [cam]);   // eslint-disable-line react-hooks/exhaustive-deps -- sdm é estado fixo
  var respondeu = !!(mot.dados && mot.dados.cod===a.cod && (!valor || Number(mot.dados.valor)===Number(valor))), motor = guardada || (pede && respondeu && sugestaoServe(mot.dados, valor) ? mot.dados : null), calculando = (pede && !respondeu && !mot.erro && !demorou) || (MOTOR_NA_MONTAGEM && !guardada && !antiga && !(mv && mv.concluidaEm) && !med.dados && !med.erro);
  if(motor && !(valor>0)){ valor = motor.valor; fonte = "robo"; origem = "Sem valor oficial: valor da sugestão inteligente"; }
  // MOTOR SEM RESPOSTA: valor e peças voltam juntos para as tabelas oficiais (valor pela média, "Peças por kit"), com o aviso na tela
  if(pede && !motor && !calculando && !temValor && sug.reserva){ valor = sug.reserva.valor; origem = sug.reserva.texto; }
  var prata = modalidadeDe(s, a.nome)==="prata";
  var pf = (d && d.preferencias) || {}, resumo = (pf.resumoGeral || [])[0], ans = pf.answers || {}, temPrefs = !!pf.temPreferencias;
  var blocos = pkBlocos(s, {apenasAtivos:true}).filter(function(b){ return b.type!=="observacoes"; });
  // LIMITE COMERCIAL (15/12/2026, direção): a montadora coloca quanto quiser; a tela avisa quando o valor em uso ou as peças colocadas passam do limite da faixa de venda. Só avisa, nunca trava.
  var teto = antiga ? 0 : motor ? motor.teto : MOTOR_NA_MONTAGEM && (med.dados || med.erro) ? tetoComercial(sug.media, s.cfg, kitReg && /^kit_novo/.test(String(kitReg.tipoKit || "")) ? kitReg.valor : 0).teto : 0, colocado = teto && motor ? valorColocado((mv && mv.itens) || {}, motor.tipos, teto) : null;
  var valorPecas = motor ? motor.valorPecas : teto ? Math.min(valor, teto) : valor, tabela = valor>0 ? pecasPara(valorPecas, s.cfg) : null;   // a tabela de reserva também para no limite
  var limite = teto ? {teto:teto, valor:valor>teto, pecas:colocado && colocado.passou ? colocado.valor : 0} : null;
  var base0 = tabela && !calculando ? ordemSeparacao({tabela:motor ? tabelaDoMotor(tabela, motor) : tabela, vendas:cd ? cd.vendas : null, prefs:temPrefs ? prefsPorTipo(linhasDePref(blocos, ans), resumo ? resumo.ouro : null) : null, modalidade:prata ? "prata" : "padrao", teto:valorPecas, precos:cd && !motor ? cd.precoLista : null, tamanhos:an && an.tamanhos ? an.tamanhos : null}) : null;   // o motor já fecha no valor do kit: sem segundo corte
  var ordem = ordemLivre(base0 && base0.ok ? base0 : null); if(motor && tabela) ordem = marcarSugestao(ordem, motor, tabela);
  var naOrdem = function(id){ return !!(id && ordem.tipos.some(function(t){ return t.id===id; })); };
  var prefsDe = function(id){ if(!temPrefs) return null; var bs = blocos.filter(function(bl){ return tipoDeExibicao(bl.title)===id && !pkExibirResposta(bl, ans[bl.key]).vazio; }); return bs.length ? bs.map(function(bl){ return blocoDePref(bl, ans, an); }) : null; };
  var soltos = temPrefs ? blocos.filter(function(bl){ return !naOrdem(tipoDeExibicao(bl.title)) && !pkExibirResposta(bl, ans[bl.key]).vazio; }) : [];
  var sup = papelDe(s.usuario)==="supervisao", deOutra = !!(mv && mv.montId!==s.usuario && !sup), concluida = !!(mv && mv.concluidaEm);
  var baseReg = {cod:a.cod, nome:a.nome, rep:a.rep, repCod:a.repCod, ativa:!!a.ativa, prata:prata, valor:valor || 0, origem:valor>0 ? origem : "", fonte:fonte || "", media:sug.media, comMotor:MOTOR_NA_MONTAGEM};
  var salvar = function(extra){ var dd = extra.dados || {}, junto = motor && !guardada && dd.valor===undefined ? {dados:Object.assign({motor:motor}, dd)} : null; cx.dispatch(Object.assign({type:"AVULSA_SALVAR", id:a.id, base:baseReg}, extra, junto)); };
  // concluir só diz "salva" depois que o servidor confirma a gravação
  var concluir = function(){
    var em = Date.now(); sco[1]("salvando"); salvar({dados:{concluidaEm:em}});
    confirmarNoBanco(["mav"], 8000, function(st){ var x = (st.mav || {})["a_"+a.id]; return !!x && x.concluidaEm===em; }).then(function(r){ sco[1](r.ok ? "ok" : "erro"); });
  };
  var media = sug.media!==null ? brl(sug.media) : mv && mv.media ? brl(mv.media) : sug.estado==="lendo" ? "" : "Sem histórico";
  var estado = conf==="salvando" ? "Salvando…" : conf==="erro" ? "Não deu para confirmar a gravação. Confira a internet." : concluida ? "Concluída em "+dataHoraBR(new Date(mv.concluidaEm).toISOString())+" · "+nomeDe(mv.montId) : deOutra ? "Montagem de "+nomeDe(mv.montId)+" · somente leitura" : "";   // montagem normal não precisa de recado: salva sozinha a cada toque
  var podeValor = !concluida && !deOutra && (temValor ? ["manual", "padrao", "robo"].indexOf(mv.fonte)>=0 : sug.manual);
  var campo = podeValor && e("div",{className:"relative z-10 mt-1.5 flex items-center gap-2"},
    e(CampoDinheiro,{value:valorDigitado, label:"Informar o valor do kit", placeholder:"Informar o valor do kit", className:"h-10 min-w-0 flex-1 rounded-lg border border-[#E8B84B] bg-[#FFFDF7] px-2.5 text-center text-[15px] tabular-nums text-[#111827] outline-none", onChange:function(v){ svm[1](v); }}),
    e("button",{type:"button", disabled:!(valorDigitado>0), onClick:function(){ salvar({dados:{valor:valorDigitado, fonte:"manual", origem:"Valor informado por "+nomeDe(s.usuario), valorPor:s.usuario, valorEm:Date.now()}}); svm[1](null); }, className:BT_LINHA}, "Usar"));
  var kitNovo = !!(kitReg && /^kit_novo/.test(String(kitReg.tipoKit || "")));
  return e(React.Suspense,{fallback:e("p",{className:"py-10 text-center text-[13px]"}, "Carregando…")}, e(OrdemCelular,{
    voltar:p.voltar, cheia:true, nome:a.nome, linha:[a.rep || "Sem representante", "código "+a.cod, prata ? "Kit 100% Prata" : ""].filter(Boolean).join(" · "),
    valorKit:valor>0 ? valor : null, lendoPreco:false, recarregar:compS.recarregar, fotoPeca:function(c){ return chamar("GET", "/montagem/foto?cod="+encodeURIComponent(c)).then(function(j){ return j && j.url ? j.url : null; }); },
    ordem:ordem, vendasEstado:cd ? "" : compS.erro ? "Sem leitura agora" : "Lendo…", resumo:[], avisos:[avisoSoPrata(prata, temPrefs ? pf.observations : "", kitReg && kitReg.obsMontagem), d && d.doCache ? "O app não respondeu agora: as preferências são a última cópia guardada." : ""].filter(Boolean),
    feitos:{}, exc:{}, prefsDe:prefsDe, outras:soltos.length ? soltos.map(function(bl){ return blocoDePref(bl, ans, an); }) : null,
    obs:temPrefs ? String(pf.observations || "").trim() : "", obsRep:String((kitReg && kitReg.obsMontagem) || "").trim(),
    referencia:kitNovo ? referenciaKitNovo(prata) : null, iniciado:true,
    solta:{qtd:(mv && mv.itens) || {}, travada:concluida || deOutra, concluida:concluida, estado:estado, campo:campo,
      // "recomendado" só quando o valor em uso é o do motor; se o registrado na listagem for outro, o rótulo é "Valor do kit". De onde veio o valor só aparece quando alguém digitou ou quando falta valor.
      rotuloValor:motor && Number(motor.valorRobo)===Number(valor) ? "Valor recomendado" : "Valor do kit", origem:!(valor>0) || fonte==="manual" ? origem : "", media:media, limite:limite, robo:calculando ? {lendo:true} : motor ? null : pede && !(mot.dados && mot.dados.desligado) ? {tabela:!(valor>0) ? "Sem valor e sem histórico para sugerir peças" : respondeu ? "Sem histórico de acertos: quantidades da tabela Peças por kit" : "Sugestão inteligente indisponível: quantidades da tabela Peças por kit", deNovo:respondeu ? null : function(){ sdm[1](""); mot.recarregar(); }} : null,
      somar:function(t, n){ var o = {}; o[t] = n; sco[1](""); salvar({soma:o}); }, concluir:concluir,
      ok:(mv && mv.ok) || {}, confirmar:function(t, v){ var o = {}; o[t] = v; sco[1](""); salvar({ok:o}); },
      reabrir:deOutra ? null : function(){ sco[1](""); salvar({dados:{concluidaEm:null}}); }, nova:mv ? p.nova : null}},
    szm[0] && e("div",{key:"zm", className:"fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-4", onClick:function(){ szm[1](null); }}, e("img",{src:szm[0], alt:"Foto ampliada", loading:"lazy", decoding:"async", style:{maxWidth:"92vw", maxHeight:"88vh", objectFit:"contain"}}))));
}

function MontarKit(p){
  var cx = use(), s = cx.state, estreitoJanela = useEstreito(), estreito = !!p.celular || estreitoJanela, dinheiro = !p.celular && veDinheiro(s);   // p.celular: supervisão vendo como a montadora (celular, sem valores)
  var det = useServidor("/montagem/revendedoras/"+p.id), equipe = useServidor("/montagem/equipe"), d = det.dados;
  // 02/12/2026: kit com código DevMaster usa a MESMA base e a MESMA conta da Ficha da revendedora e do valor automático (rota /api/media-kit, calculoMediaKit)
  var kitM = p.kitId ? (s.kits||[]).find(function(x){ return x.id===p.kitId; }) : null, lgM = kitM ? (s.listagens||[]).find(function(x){ return x.id===kitM.lid; }) : null;
  // RETOMAR (04/12/2026): o início fica neste navegador e também no kit (INICIAR_M grava iniM no servidor). Kit já em montagem aberto em outro aparelho continua de onde estava.
  // 07/12/2026: com kit da Listagens (p.kitId) o início vem SÓ do kit (montando + iniM). A cópia do aparelho (lerInicio) mostrava "em andamento" um kit devolvido ou recusado no início, e nada salvava.
  var si = useState(function(){ return lerInicio(p.id); }), inicioKit = kitM && kitM.status==="montando" && kitM.iniM ? new Date(kitM.iniM).toISOString() : null, inicio = p.consulta && p.consulta.texto ? null : p.kitId ? inicioKit : (si[0] || inicioKit);   // consulta (busca da montadora) nunca mostra montagem em andamento
  var sa = useState(Date.now()), sj = useState(false), so = useState(function(){ return (kitM && kitM.sep) || {}; }), feitos = so[0], sci = useState(null), conf = sci[0];
  useListagensEmDia(p.kitId);
  useEffect(function(){ if(!inicio || p.celular) return undefined; var t = setInterval(function(){ sa[1](Date.now()); }, 1000); return function(){ clearInterval(t); }; }, [inicio]);   // eslint-disable-line react-hooks/exhaustive-deps -- sa é estado fixo · performance-ok: cronômetro na tela, só redesenha; não busca dado nem grava
  // INICIAR CONFERE NO SERVIDOR (04/12/2026): abrir a tela não inicia nem reserva nada. Ao tocar em Iniciar, a tela lê o kit de novo no servidor (a cópia local pode ter até 20 s):
  // se outra pessoa já iniciou, não inicia e avisa; se a leitura falhar, não inicia e deixa tentar de novo. Kit que já é desta pessoa só retoma o cronômetro.
  var comeca = function(desde){ var iso = desde || new Date().toISOString(); gravarInicio(p.id, iso); si[1](iso); sci[1](null);
    if(p.kitId && !desde) cx.dispatch({type:"INICIAR_M", id:p.kitId, montId:s.usuario, confPend:inicioDaOrdem(ordem).confPend}); };   // vindo da Listagens: o kit mostra quem iniciou e o cronômetro (como na listagem antiga)
  var iniciar = function(){
    if(conf && conf.conferindo) return;
    if(!p.kitId || !apiAtiva()){ comeca(); return; }
    if((s.kits||[]).some(function(x){ return x.id!==p.kitId && x.montId===s.usuario && x.status==="montando" && !x.emitidoDm; })){ sci[1]({erro:"Conclua ou devolva o kit atual antes de iniciar outro."}); return; }   // 08/12/2026: kit emitido na DevMaster está feito e não prende a montadora (igual ao reducer e ao servidor)
    sci[1]({conferindo:true});
    chamar("GET", "/estado?m=lst.0").then(function(r){
      var ks = ((((r || {}).modulos || {}).lst || {}).conteudo || {}).kits, k = Array.isArray(ks) ? ks.find(function(x){ return x.id===p.kitId; }) : null;
      if(!k){ sci[1]({erro:"Este kit não está mais na listagem. Volte e abra de novo."}); return; }
      if(k.status==="montando" && k.montId===s.usuario){ comeca(new Date(k.iniM || Date.now()).toISOString()); return; }
      if(["pendente","ajuste"].indexOf(k.status)<0){ sci[1]({erro:k.status==="montando" ? "Este kit já foi iniciado por "+(k.montId ? nomeDe(k.montId) : "outra pessoa")+". Volte e abra o próximo." : "Este kit não está mais na fila (situação: "+(STATUS_LB[k.status] || k.status)+")."}); return; }
      if(valorDiferente(kitM, k)){ cx.dispatch(acaoValorSrv(k)); sci[1]({erro:TXT_VALOR_MUDOU}); return; }   // 07/12/2026: valor mudou nas Listagens depois que esta tela leu o kit
      comeca();
    }).catch(function(){ sci[1]({erro:"Não deu para conferir o kit no servidor. Toque em Iniciar montagem de novo."}); });
  };
  var marca = function(k){ var o = Object.assign({}, feitos); o[k] = !o[k]; so[1](o);
    if(p.kitId && kitM && kitM.status==="montando") cx.dispatch({type:"SEPARAR_M", id:p.kitId, sep:o}); };   // fica no kit: a montadora retoma de onde parou
  // 04/12/2026: celular = quantidade separada por categoria, dentro da faixa do motor. Grava a quantidade em kit.sep e a faixa em kit.fx (o reducer recusa quantidade fora da faixa).
  var separa = function(k, q, fx){ var o = Object.assign({}, feitos); if(q) o[k] = q; else delete o[k]; so[1](o); var f = {}; if(q) f[k] = fx;
    if(p.kitId && kitM && kitM.status==="montando") cx.dispatch({type:"SEPARAR_M", id:p.kitId, sep:o, fx:f}); };
  var ssel = useState(0), szm = useState(null);
  var sv = useState(null), vd = sv[0], nomeRev = d ? d.nome : "";
  var sdc = useState({}), decis = sdc[0];   // simulação de "usar o histórico" por tipo (só supervisão e diretoria; não grava)
  var vmM = useVendasMensais(lgM && lgM.rep, lgM && lgM.repCod, dinheiro && kitM ? kitM.codRev : null);
  // RECOMENDAÇÃO DE COMPOSIÇÃO (04/12/2026): peças vendidas por tipo nos últimos até 4 acertos (rota só leitura). O id do app é o código da revendedora na DevMaster.
  var codComp = String((kitM && kitM.codRev) || p.id || "").replace(/\D/g, ""), compS = useServidor(codComp ? "/montagem/composicao?cod="+codComp : "");
  var sa2 = useState(null), aneis = sa2[0];
  useEffect(function(){ if(!nomeRev) return undefined; var vivo = true; chamar("GET", "/montagem/revendedoras/"+p.id+"/aneis?nome="+encodeURIComponent(nomeRev)).then(function(j){ if(vivo) sa2[1](j || {erro:true}); }).catch(function(){ if(vivo) sa2[1]({erro:true}); }); return function(){ vivo = false; }; }, [nomeRev, p.id]);   // eslint-disable-line react-hooks/exhaustive-deps -- sa2 é estado fixo
  useEffect(function(){ if(!dinheiro || !nomeRev) return undefined; var vivo = true; chamar("GET", "/montagem/revendedoras/"+p.id+"/vendas?nome="+encodeURIComponent(nomeRev)).then(function(j){ if(vivo) sv[1](j || {}); }).catch(function(){ if(vivo) sv[1]({erro:true}); }); return function(){ vivo = false; }; }, [dinheiro, nomeRev, p.id]);   // eslint-disable-line react-hooks/exhaustive-deps -- sv é estado fixo

  if(det.erro && !d) return e("div",{className:"flex flex-col gap-2.5"}, e(PageHead,{t:"Montar kit"}, e(Botao,{onClick:p.voltar}, "Voltar para as listagens")), e(Aviso,{tom:"vermelho"}, "Não foi possível carregar a revendedora: "+det.erro));
  if(!d) return e("div",{className:"flex flex-col gap-2.5"}, e(PageHead,{t:"Montar kit", sub:"Lendo as preferências no app…"}, e(Botao,{onClick:p.voltar}, "Voltar para as listagens")));

  var pf = d.preferencias || {}, m = (pf.resumoGeral || [])[0], ans = pf.answers || {}, temPrefs = !!pf.temPreferencias;
  var regiao = [d.regiao && d.regiao.cidade, d.regiao && d.regiao.estado].filter(Boolean).join(" / ") || "Região não informada";
  var blocos = pkBlocos(s, {apenasAtivos:true}).filter(function(b){ return b.type!=="observacoes"; });
  var sit = !temPrefs ? ["Sem preferências", undefined] : d.jaMontado ? ["Já montado", VERDE] : ["Pendente de montagem", BRANCO];
  // valor do kit: o definido na listagem; sem ele, o sugerido pela tabela (média das últimas vendas). Só quem vê dinheiro.
  var kit = p.kitId ? (s.kits||[]).find(function(x){ return x.id===p.kitId; }) : null;
  var vs3 = vd && vd.v ? vd.v : [], vapp = vd && vd.vapp!=null ? vd.vapp : null;
  var baseMedia = vapp!==null && vapp>=500 ? [vapp].concat(vs3.slice(0, 2).map(function(x){ return x.v; })) : vs3.map(function(x){ return x.v; });   // regra do Top 100: venda do app de R$ 500 ou mais entra com as 2 últimas da DevMaster
  var mediaV = baseMedia.length ? Math.round(baseMedia.reduce(function(t, x){ return t+x; }, 0)/baseMedia.length*100)/100 : null, kitSug = mediaV!==null ? sugerido([mediaV], s.cfg) : null;
  var calcM = vmM.estado==="ok" ? calculoMediaKitComInformada(vmM.acertos, vmM.vendaApp, kitM ? kitM.vendaRep : null, s.cfg, vmM.info) : null;
  if(calcM){ mediaV = calcM.media!==null ? Math.round(calcM.media*100)/100 : null; kitSug = calcM.sugerido; }   // a regra da ficha vale sobre a do Top 100 quando o kit tem código
  var kitDef = !!(kit && kit.valor>0), valorKit = kitDef ? kit.valor : kitSug;
  var dBr = function(x){ var q = String(x||"").slice(0, 10).split("-"); return q.length===3 ? q[2]+"/"+q[1]+"/"+q[0] : ""; };
  var obs = String(pf.observations || "").replace(/\n\s*\n+/g, "\n").trim() || "Sem observações.";
  var iniciais = String(d.nome || "?").trim().split(/\s+/).filter(Boolean).slice(0, 2).map(function(w){ return w.charAt(0); }).join("").toUpperCase();
  var tem = temPrefs && blocos.length>0, sel = tem ? Math.min(ssel[0], blocos.length-1) : 0, b = tem ? blocos[sel] : null;
  var x = b ? pkExibirResposta(b, ans[b.key]) : null, imgs = x && !x.vazio ? x.imagens : [], okSel = !!(b && feitos[b.key]);
  var feitosN = blocos.filter(function(k){ return feitos[k.key]; }).length;
  var ehAneis = !!(b && /^an[eé]is$/i.test(String(b.title || "").trim())), pedidos = [];
  if(ehAneis && x) x.linhas.forEach(function(l){ if(/tamanho/i.test(l.rotulo)) l.valores.forEach(function(v){ pedidos.push(v); }); });
  var vai = function(i){ ssel[1](Math.max(0, Math.min(blocos.length-1, i))); };
  var nFotos = function(bl){ var r = pkExibirResposta(bl, ans[bl.key]); return r.vazio ? 0 : r.imagens.length; };
  var aviso = d.doCache ? "O app não respondeu agora: as preferências são a última cópia guardada." : d.configSync===false ? "A configuração do kit não respondeu: as respostas podem incluir blocos já removidos." : "";

  // RECOMENDAÇÃO DE COMPOSIÇÃO: a tabela "Peças por kit" do valor do kit, redistribuída pelo que ela vendeu e pelo que respondeu no app (domain/composicao-kit.js).
  // Quem não vê dinheiro usa só o valor JÁ definido na listagem (a quantidade de peças não mostra valor); sem valor definido, não há quantidade.
  var linhasPref = linhasDePref(blocos, ans);
  var valorBusca = p.consulta && p.consulta.valor>0 ? p.consulta.valor : null;   // 10/12/2026: valor que a busca da montadora já mostrou (mesma regra oficial)
  var valorTab = kitDef ? kit.valor : valorBusca || (dinheiro ? kitSug : null), tabelaKit = valorTab>0 ? pecasPara(valorTab, s.cfg) : null, cd = compS.dados;
  var prata = modalidadeDe(s, kit ? kit.rev : d.nome)==="prata";
  var comp = tabelaKit ? composicaoKit({tabela:tabelaKit, vendas:cd ? cd.vendas : null, recente:null, prefs:temPrefs ? prefsPorTipo(linhasPref, m ? m.ouro : null) : null, modalidade:prata ? "prata" : "padrao",
    valorKit:dinheiro ? valorKit : null, precos:dinheiro && cd ? cd.precos : null, semValores:!dinheiro, decisoes:dinheiro ? decis : null}) : null;
  if(comp && !comp.ok) comp = null;
  var compEstado = compS.erro && !cd ? "As vendas por tipo não carregaram agora: a quantidade é a da tabela." : !cd && codComp ? "Lendo as vendas por tipo de peça…" : "";
  var semVendasTxt = cd ? "" : compS.erro ? "sem leitura" : "lendo…";
  var tipoDe = function(bl){ var id = tipoDoTitulo(bl.title); return comp && id ? comp.tipos.find(function(t){ return t.id===id; }) || null : null; };
  var erroIni = conf && conf.erro ? e("p",{role:"alert", className:"text-[11px] font-semibold leading-snug", style:{color:VERM2}}, conf.erro) : null;
  var btIniciar = inicio ? e("div",{className:"flex h-8 w-full items-center justify-center rounded-lg border "+LINHA2+" bg-white text-[13px] font-semibold tabular-nums", style:{color:VERDE2}}, "Montando há "+relogio(sa[0]-Date.parse(inicio)))
    : e("button",{type:"button", onClick:iniciar, disabled:!!(conf && conf.conferindo), className:BTN}, conf && conf.conferindo ? "Conferindo o kit…" : "Iniciar montagem");
  var btConcluir = e("button",{type:"button", onClick:function(){ sj[1](true); }, className:BTNP}, "Concluir montagem");
  var janelas = [szm[0] && e("div",{key:"zm", className:"fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-4", onClick:function(){ szm[1](null); }}, e("img",{src:szm[0], alt:"Foto ampliada", loading:"lazy", decoding:"async", style:{maxWidth:"92vw", maxHeight:"88vh", objectFit:"contain"}})),
    sj[0] && e(ConcluirMontagem,{key:"cm", kitId:p.kitId, dispatch:cx.dispatch, rev:{id:d.id, nome:d.nome}, temPrefs:temPrefs, inicio:inicio, equipe:equipe.dados, dinheiro:dinheiro,
      fechar:function(){ sj[1](false); }, concluido:function(){ si[1](null); sj[1](false); p.voltar(true); }})];

  // CELULAR = ORDEM DE SEPARAÇÃO (03/12/2026, Marcus: "o sistema decide, a montadora executa"). Sem sugestão, sem conflito para decidir e sem quantidade editável:
  // a quantidade de cada tipo é a da tabela do valor APROVADO (ordemSeparacao, só regra vigente); o que ela vendeu e as preferências dela vão junto para escolher os modelos.
  // Marcar "Separei" e registrar falta de peça só com a montagem iniciada. Concluir só com tudo separado ou com a falta autorizada pela supervisão. Desenho em mobile/ordem-separacao.js.
  if(estreito){
    var ordem = tabelaKit ? ordemSeparacao({tabela:tabelaKit, vendas:cd ? cd.vendas : null, prefs:temPrefs ? prefsPorTipo(linhasPref, m ? m.ouro : null) : null, modalidade:prata ? "prata" : "padrao", teto:kitDef ? kit.valor : valorBusca, precos:cd ? cd.precoLista : null, tamanhos:aneis && aneis.tamanhos ? aneis.tamanhos : null}) : null;   // teto = valor aprovado na Listagens; preço de lista lido da DevMaster
    if(ordem && !ordem.ok) ordem = null;
    var naOrdem = function(id){ return !!(id && ordem && ordem.tipos.some(function(t){ return t.id===id; })); };
    var blocoPref = function(bl){ return blocoDePref(bl, ans, aneis); };
    var prefsDe = function(id){ if(!temPrefs) return null; var bs = blocos.filter(function(bl){ return tipoDeExibicao(bl.title)===id && !pkExibirResposta(bl, ans[bl.key]).vazio; }); return bs.length ? bs.map(blocoPref) : null; };
    var soltos = temPrefs ? blocos.filter(function(bl){ return !naOrdem(tipoDeExibicao(bl.title)) && !pkExibirResposta(bl, ans[bl.key]).vazio; }) : [];
    var montandoK = !!(kit && kit.status==="montando"), etapa = kit ? (kit.pausadoEm ? "Pausado" : STATUS_LB[kit.status] || "") : (inicio ? "Montando" : "Na fila"), tipoTxt = kit ? (TIPO_KIT[kit.tipoKit] || TIPO_KIT.acerto_kit)[1] : "";
    var resumoM = [];
    if(!temPrefs) resumoM.push(["Preferências no app", "não respondeu"]);
    var fotoPeca = function(cod){ return chamar("GET", "/montagem/foto?cod="+encodeURIComponent(cod)).then(function(j){ return j && j.url ? j.url : null; }); };
    var falta = function(id, n, q){ if(n>0){ var o2 = Object.assign({}, feitos); delete o2["t:"+id]; so[1](o2); } cx.dispatch({type:"EXCECAO_M", id:p.kitId, tipo:id, falta:n, qtd:q}); };
    // devolver para a fila (07/12/2026): a própria montadora (ou a supervisão) devolve o kit em montagem; o reducer guarda a tentativa e limpa o kit
    var devolverK = montandoK && (kit.montId===s.usuario || papelDe(s.usuario)==="supervisao") ? function(){ gravarInicio(p.id, null); si[1](null); so[1]({}); cx.dispatch({type:"DEVOLVER", id:p.kitId}); p.voltar(); } : null;
    // SOMENTE LEITURA (07/12/2026, Marcus): kit em montagem com OUTRA montadora, aberto em "Ver". Mostra tudo; nada grava (e o servidor recusa, trava-montagem regra 8).
    var leituraTxt = p.consulta && p.consulta.texto ? p.consulta.texto : p.somenteLeitura && kit && kit.status==="montando" && kit.montId!==s.usuario ? "Montagem de "+(kit.montId!=null ? nomeDe(kit.montId) : "outra montadora")+" · Somente leitura" : "";
    var nada = function(){};
    return e(React.Suspense,{fallback:e("p",{className:"py-10 text-center text-[13px]"}, "Carregando…")}, e(OrdemCelular,{leitura:leituraTxt,
      voltar:p.voltar, cheia:!!p.celular, nome:kit && kit.rev ? kit.rev : (p.consulta && p.consulta.nome) || d.nome, linha:[tipoTxt, prata ? "Kit 100% Prata" : "Kit padrão", etapa].filter(Boolean).join(" · "),
      valorKit:p.consulta ? valorTab : null, lendoPreco:!cd && !compS.erro && !!codComp, recarregar:compS.recarregar, abrirFoto:function(u){ szm[1](u); }, fotoPeca:fotoPeca,
      ordem:ordem, semOrdem:p.consulta && !valorTab ? p.consulta.semValor || "Sem valor válido para este kit." : kitDef ? "Não há linha na tabela de peças para o valor deste kit. Avise a supervisão." : "Este kit ainda não tem valor aprovado. A supervisão define o valor nas Listagens.",
      vendasEstado:cd ? "" : compS.erro ? "Sem leitura agora" : codComp ? "Lendo…" : "Sem código da revendedora", resumo:resumoM, avisos:[avisoSoPrata(prata, pf.observations, kit && kit.obsMontagem), aviso, avisoValorNovo(kit)].filter(Boolean),
      feitos:p.kitId && kit ? (kit.sep || {}) : feitos, exc:(kit && kit.exc) || {}, separa:leituraTxt ? nada : separa, podeFalta:!leituraTxt && !!p.kitId && montandoK, registrarFalta:leituraTxt ? nada : falta, devolver:leituraTxt ? null : devolverK,
      referencia:kit && /^kit_novo/.test(String(kit.tipoKit || "")) ? referenciaKitNovo(prata) : null,   // 07/12/2026 (direção): composição orientativa do kit novo
      prefsDe:prefsDe, outras:soltos.length ? soltos.map(blocoPref) : null, obs:String(pf.observations || "").trim() ? obs : "", obsRep:String((kit && kit.obsMontagem) || "").trim(),
      iniciado:!!inicio || !!leituraTxt, inicioMs:inicio ? Date.parse(inicio) : null, iniciar:function(){ if(leituraTxt) return; if(!p.kitId || inicioDaOrdem(ordem).pode) iniciar(); }, conferindo:!!(conf && conf.conferindo), erro:conf && conf.erro ? conf.erro : "",
      concluir:function(){ if(!leituraTxt) sj[1](true); }, livre:!p.kitId && !p.consulta}, janelas));
  }

  var painelRev = e(Painel,{t:"Revendedora", s:"Listagens"},
    e(Corpo,null,
      e("button",{type:"button", onClick:p.voltar, className:BTNV}, "‹ Voltar para as listagens"),
      e("div",{className:"flex items-center gap-3"},
        e("div",{className:"flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e8b84b] font-bold text-[#111] "+G15}, iniciais),
        e("div",{className:"min-w-0"}, e("div",{className:G15+" font-semibold leading-tight"}, kit && kit.rev ? kit.rev : d.nome), e("div",{className:"text-[13px] "+MUT}, regiao))),
      dinheiro && e("div",{className:"rounded-lg border "+LINHA2+" bg-white px-3.5 py-3"},
        e(Rot,null, kitDef ? "Valor do kit" : "Valor do kit sugerido"),
        e("div",{className:"text-[20px] font-bold tabular-nums", style:{color:valorKit>0 ? OURO : VERM2}}, valorKit>0 ? brl(valorKit) : (!vd ? "…" : "Não definido")),
        mediaV!==null && e("div",{className:"mt-0.5 text-[11px] tabular-nums "+MUT}, "Média das últimas vendas: "+brl(mediaV))),
      e("div",{className:"flex flex-col gap-1.5"},
        e(Def,{r:"Telefone"}, d.telefone || "Não informado"),
        e(Def,{r:"Salvas em"}, pf.atualizadoEm ? dataHoraBR(pf.atualizadoEm) : "Sem preferências"),
        e(Def,{r:"Categorias respondidas"}, String(pf.categoriasRespondidas || 0)),
        e(Def,{r:"Situação", cor:sit[1]===VERDE ? VERDE2 : undefined}, sit[0]),
        e(Def,{r:"Última montagem"}, d.ultimaMontagem ? dataHoraBR(d.ultimaMontagem) : "Nenhuma"),
        vd && vd.prev && e(Def,{r:"Acerto previsto"}, dBr(vd.prev)),
        dinheiro && vd && (vapp!==null || vd.appMes) && e(Def,{r:vapp===null ? "Venda no app (mês)" : "Venda no app"}, brl(vapp!==null ? vapp : vd.appMes.total))),
      m && e("div",null, e(Rot,null, "Ouro e prata"), e(BarraOuro,{ouro:m.ouro})),
      comp && e("div",{className:"flex flex-col gap-1.5 border-t "+LINHA2+" pt-2.5"},
        e(Def,{r:"Peças sugeridas (não conferido)"}, String(comp.total)),
        e(Def,{r:"Vendeu nos acertos lidos"}, !cd ? (compS.erro ? "sem leitura" : "…") : cd.vendas.total+" em "+cd.vendas.acertos.length+(cd.vendas.acertos.length===1 ? " acerto" : " acertos")),
        dinheiro && comp.estimado!==null && e(Def,{r:comp.saldo!==null ? "Valor de referência (histórico)" : "Valor de referência (parcial)"}, brl(comp.estimado)),
        dinheiro && comp.saldo!==null && e(Def,{r:"Diferença para o valor do kit", cor:comp.saldo<0 ? VERM2 : VERDE2}, brl(comp.saldo)),
        comp.conflitos>0 && e(Def,{r:"Conflitos app × histórico", cor:VERM2}, String(comp.conflitos))),
      e("div",{className:"mt-auto flex flex-col gap-2 pt-1"}, erroIni, btIniciar, btConcluir)));

  var painelCats = tem && e(Painel,{t:"Categorias", s:feitosN+" de "+blocos.length},
    e("div",{className:"shrink-0 px-3.5 pt-2.5"}, e("div",{className:"h-1.5 overflow-hidden rounded-full bg-[#e1e5ef]"}, e("i",{className:"block h-full rounded-full", style:{width:(feitosN/blocos.length*100)+"%", background:"#16a34a"}}))),
    e("div",{className:"flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1.5"}, blocos.map(function(bl, i){ var f2 = !!feitos[bl.key], n = nFotos(bl), atual = i===sel;
      return e("div",{key:bl.key, className:"relative flex min-h-8 shrink-0 items-center gap-2.5 rounded-lg px-2.5 "+(atual ? "bg-[#fff4d6]" : "hover:bg-white")},
        atual && e("span",{className:"absolute inset-y-2 left-0 w-[3px] rounded-full bg-[#e8b84b]"}),
        e("button",{type:"button", onClick:function(){ marca(bl.key); }, "aria-pressed":f2, title:f2 ? "Desmarcar este bloco" : "Marcar este bloco como montado", className:"flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] text-[11px] "+(f2 ? "border-[#16a34a] bg-[#16a34a] text-white" : "border-[#93a0ba]")}, f2 ? "✓" : ""),
        e("button",{type:"button", onClick:function(){ vai(i); }, className:"flex min-h-8 min-w-0 flex-1 items-center justify-between gap-2 text-left text-[13px]"}, e("span",{className:"min-w-0 "+(atual ? "font-semibold" : "")}, bl.title), e("span",{className:"shrink-0 text-[11px] "+MUT}, n ? n+(n===1 ? " foto" : " fotos") : ""))); })));

  var painelFotos = tem && e(Painel,{t:b.title, s:imgs.length ? imgs.length+(imgs.length===1 ? " foto" : " fotos") : "Sem fotos"},
    e("div",{className:"flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-3.5"},
      imgs.length
        ? e("div",{className:"grid w-full items-center justify-items-center gap-3", style:{gridTemplateColumns:"repeat("+Math.min(imgs.length, 2)+", minmax(0, 1fr))"}}, imgs.map(function(u, i){
            var altMax = "calc((100vh - 15rem) / "+(imgs.length>2 ? 2 : 1)+")", ultimaSozinha = imgs.length>2 && imgs.length%2===1 && i===imgs.length-1;
            return e("button",{key:i, type:"button", onClick:function(){ szm[1](u); }, title:"Abrir foto em tela cheia", "aria-label":"Abrir foto "+(i+1), className:"inline-flex max-w-full overflow-hidden rounded-[10px] border border-[#e1e5ef] bg-white "+(ultimaSozinha ? "col-span-2" : "")},
              e("img",{src:u, alt:"Foto "+(i+1)+" enviada pela revendedora", style:{display:"block", maxWidth:"100%", maxHeight:altMax, width:"auto", height:"auto"}})); }))
        : e("p",{className:"text-[13px] "+MUT}, "Nenhuma foto enviada para esta categoria.")),
    e("div",{className:"grid shrink-0 grid-cols-[1fr_2fr_1fr] gap-2 border-t "+LINHA2+" p-3"},
      e("button",{type:"button", onClick:function(){ vai(sel-1); }, disabled:sel===0, className:BTN}, "‹ Anterior"),
      e("button",{type:"button", onClick:function(){ marca(b.key); if(!okSel && sel<blocos.length-1) vai(sel+1); }, "aria-pressed":okSel, title:okSel ? "Desmarcar este bloco" : "Marcar como montado e ir para a próxima categoria", className:okSel ? "flex h-8 w-full items-center justify-center rounded-lg border border-[#16a34a] bg-[#16a34a] text-[13px] font-semibold text-white hover:brightness-105" : BTNP}, okSel ? "✓ Montado (desmarcar)" : "Marcar como montado"),
      e("button",{type:"button", onClick:function(){ vai(sel+1); }, disabled:sel===blocos.length-1, className:BTN}, "Próxima ›")));

  var temObs = !!String(pf.observations || "").trim();
  // meio: Categorias e Fotos em cima, lado a lado; as Observações (texto) embaixo, cobrindo a largura dos dois (Marcus, 24/11/2026)
  var temObs = !!String(pf.observations || "").trim();
  var colMeio = tem && e("div",{className:"grid min-h-0 min-w-0 gap-2 lg:[grid-template-columns:15rem_minmax(0,1fr)] lg:[grid-template-rows:minmax(0,1fr)_auto]"},
    painelCats, painelFotos,
    temObs && e(Painel,{t:"Observações", s:"da revendedora", cls:"lg:col-span-2 lg:max-h-44"}, e(Corpo,null, e("p",{className:"whitespace-pre-wrap text-[13px] leading-snug"}, obs))));

  var tSel = tem ? tipoDe(b) : null;
  var painelResp = tem && e(Painel,{t:"Respostas dela", s:b.title, cls:"lg:col-span-full xl:col-span-1"}, e(Corpo,null,
    tSel && e(RecomendaB,{t:tSel, dinheiro:dinheiro, semVendas:semVendasTxt}),
    !tSel && compEstado && tabelaKit && e("p",{className:"text-[11px] "+MUT}, compEstado),
    e(RespostaB,{b:b, r:ans[b.key], ehAneis:ehAneis, aneis:aneis, pedidos:pedidos})));

  return e("div",{className:PAGINA_CHEIA+" [&_*]:!normal-case flex flex-col bg-[#c99b2b] p-2 xl:h-[calc(100vh-3.4rem)]"},
    aviso && e("div",{className:"mb-2 shrink-0 rounded-lg bg-[#fff4d6] px-3 py-1.5 text-[13px] text-[#141b2e]"}, aviso),
    e("div",{className:"grid min-h-0 flex-1 gap-2 lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[18.5rem_minmax(0,1fr)_21.5rem]"},
      painelRev, colMeio, painelResp,
      !tem && e("p",{className:"col-span-full text-center text-[13px]"}, temPrefs ? "Nenhum bloco ativo no formulário do app." : "Esta revendedora ainda não salvou preferências de kit. Dá para montar e concluir mesmo assim.")),
    janelas);
}

// Revendedora que ainda não está no app: sem preferências para mostrar, mas a montagem pode começar (Marcus, 24/11/2026: clicar na revendedora sempre vai para a tela nova).
// Veio de pages/Painel.js em 04/12/2026, sem mudar nada, para a entrada das montadoras no celular (mobile/montagem-app.js) usar a mesma peça.
function MontarSemApp(p){
  var cx = use(), s = cx.state, k = (p.consulta && p.consulta.kit) || (s.kits||[]).find(function(x){ return x.id===p.kitId; }), scf = useState(null), cfS = scf[0];
  useListagensEmDia(p.kitId);
  var pode = k && (k.status==="pendente" || k.status==="ajuste") && podeMontarKit(s.usuario);   // MONTAGEM LIVRE (08/12/2026, direção: "qualquer funcionário autorizado no setor de montagem pode montar qualquer kit aberto")
  // 04/12/2026 (Marcus): sem preferências NÃO some a orientação. O resumo das vendas dela por tipo de peça (DevMaster) e a tabela do valor do kit continuam aqui; nada de preferência é inventado.
  var dinheiro = veDinheiro(s), cod = String((k && k.codRev) || "").replace(/\D/g, ""), cs = useServidor(cod ? "/montagem/composicao?cod="+cod : ""), cdx = cs.dados, an = useServidor(k && k.rev && cod ? "/montagem/revendedoras/"+cod+"/aneis?nome="+encodeURIComponent(k.rev) : "").dados;
  var tab = k && k.valor>0 ? pecasPara(k.valor, s.cfg) : null;
  var comp = tab ? composicaoKit({tabela:tab, vendas:cdx ? cdx.vendas : null, recente:null, prefs:null, modalidade:k && modalidadeDe(s, k.rev)==="prata" ? "prata" : "padrao", valorKit:dinheiro ? k.valor : null, precos:dinheiro && cdx ? cdx.precos : null, semValores:!dinheiro}) : null;
  if(comp && !comp.ok) comp = null;
  // CELULAR (03/12/2026): a mesma ordem de separação da tela com app, sem o bloco de preferências. Iniciar, marcar, registrar falta e concluir ficam no próprio kit da listagem.
  if(p.celular){
    var prataS = !!k && modalidadeDe(s, k.rev)==="prata", ordemS = tab ? ordemSeparacao({tabela:tab, vendas:cdx ? cdx.vendas : null, prefs:null, modalidade:prataS ? "prata" : "padrao", teto:k && k.valor>0 ? k.valor : null, precos:cdx ? cdx.precoLista : null, tamanhos:an && an.tamanhos ? an.tamanhos : null}) : null;
    if(ordemS && !ordemS.ok) ordemS = null;
    var soVer = (p.consulta && p.consulta.texto) || "";
    var supS = papelDe(s.usuario)==="supervisao", meuS = !soVer && !!k && k.status==="montando" && (k.montId===s.usuario || supS), feitosS = (k && k.sep) || {};
    // SOMENTE LEITURA (07/12/2026): kit em montagem com outra montadora, aberto em "Ver". Nada grava (o servidor também recusa).
    var leituraS = soVer ? soVer : p.somenteLeitura && !meuS && k && k.status==="montando" ? "Montagem de "+(k.montId!=null ? nomeDe(k.montId) : "outra montadora")+" · Somente leitura" : "";
    return e(React.Suspense,{fallback:e("p",{className:"py-10 text-center text-[13px]"}, "Carregando…")}, e(OrdemCelular,{leitura:leituraS,
      voltar:p.voltar, cheia:true, nome:k ? k.rev : "Kit", linha:[k ? (TIPO_KIT[k.tipoKit] || TIPO_KIT.acerto_kit)[1] : "", prataS ? "Kit 100% Prata" : "Kit padrão", k ? (k.pausadoEm ? "Pausado" : STATUS_LB[k.status] || "") : ""].filter(Boolean).join(" · "),
      valorKit:p.consulta && k && k.valor>0 ? k.valor : null, lendoPreco:!cdx && !cs.erro && !!cod, recarregar:cs.recarregar, fotoPeca:function(c){ return chamar("GET", "/montagem/foto?cod="+encodeURIComponent(c)).then(function(j){ return j && j.url ? j.url : null; }); }, ordem:ordemS, semOrdem:p.consulta && !(k && k.valor>0) ? p.consulta.semValor || "Sem valor válido para este kit." : k && k.valor>0 ? "Não há linha na tabela de peças para o valor deste kit. Avise a supervisão." : "Este kit ainda não tem valor aprovado. A supervisão define o valor nas Listagens.",
      vendasEstado:cdx ? "" : cs.erro ? "Sem leitura agora" : cod ? "Lendo…" : "Sem código da revendedora", resumo:[["Preferências no app", "sem cadastro"]], avisos:[avisoSoPrata(prataS, "", k && k.obsMontagem), avisoValorNovo(k)].filter(Boolean), obsRep:String((k && k.obsMontagem) || "").trim(),
      feitos:feitosS, exc:(k && k.exc) || {}, separa:function(ch, q, fx){ if(leituraS) return; var o2 = Object.assign({}, feitosS), f2 = {}; if(q){ o2[ch] = q; f2[ch] = fx; } else delete o2[ch]; cx.dispatch({type:"SEPARAR_M", id:k.id, sep:o2, fx:f2}); },
      podeFalta:meuS, registrarFalta:function(id, n, q){ cx.dispatch({type:"EXCECAO_M", id:k.id, tipo:id, falta:n, qtd:q}); }, devolver:meuS ? function(){ cx.dispatch({type:"DEVOLVER", id:k.id}); p.voltar(); } : null,
      iniciado:meuS || !!leituraS, inicioMs:meuS && k.iniM ? Number(k.iniM) : null, pausaMs:k && k.pausaMs || 0, pausadoEm:k && k.pausadoEm ? Number(k.pausadoEm) : null, conferindo:!!(cfS && cfS.conferindo),
      // 07/12/2026: antes de iniciar, confere o valor autorizado no servidor (a cópia desta tela pode estar atrasada). Valor diferente: entra o vigente e a montadora toca de novo.
      iniciar:function(){ if(leituraS) return; var iniS = inicioDaOrdem(ordemS); if(!(pode && iniS.pode) || (cfS && cfS.conferindo)) return;
        var pendS = iniS.confPend;   // 07/12/2026: regra única inicioDaOrdem (domain/composicao-kit.js); sem conferência de preço inicia igual e a pendência fica no kit
        if(!apiAtiva()){ cx.dispatch({type:"INICIAR_M", id:k.id, montId:s.usuario, confPend:pendS}); return; }
        scf[1]({conferindo:true});
        lerKitNoServidor(k.id).then(function(ks){
          if(!ks){ scf[1]({erro:"Este kit não está mais na listagem. Volte e abra de novo."}); return; }
          if(valorDiferente(k, ks)){ cx.dispatch(acaoValorSrv(ks)); scf[1]({erro:TXT_VALOR_MUDOU}); return; }
          scf[1](null); cx.dispatch({type:"INICIAR_M", id:k.id, montId:s.usuario, confPend:pendS});
        }).catch(function(){ scf[1]({erro:"Não deu para conferir o kit no servidor. Toque em Iniciar montagem de novo."}); }); },
      erro:cfS && cfS.erro ? cfS.erro : k && !pode && !meuS && !leituraS ?"Este kit não está liberado para você montar agora." : "",
      concluir:function(){ cx.dispatch({type:"CONCLUIR_M", id:k.id}); p.voltar(true); }}));
  }
  return e("div",{className:"flex flex-col gap-2.5"},
    e(PageHead,{t:"Montar kit", sub:k ? k.rev : ""}, e(Botao,{onClick:p.voltar}, "Voltar para as listagens")),
    e(Aviso,{tom:"amarelo"}, "Esta revendedora ainda não está no app, então não há preferências para mostrar."+(comp ? " A orientação abaixo vem só das vendas dela e da tabela do kit." : "")),
    comp && e(Painel,{t:"Sugestão por tipo de peça", s:pecasTxt(comp.total)},
      e("div",{className:"flex flex-col gap-1.5 px-3 py-3"},
        comp.tipos.map(function(t){ return e(Def,{key:t.id, r:t.nome}, pecasTxt(t.recomendado)+" · vendeu "+(cdx ? t.vendido : "…")+(t.ouro!==null && t.recomendado>0 ? " · "+t.ouro+" ouro, "+t.prata+" prata" : "")); }),
        e("p",{className:"mt-1 text-[11px] leading-snug "+MUT}, cdx ? "Vendas dos últimos acertos lidos na DevMaster." : cs.erro ? "As vendas não carregaram agora: a quantidade é a da tabela." : "Lendo as vendas…"),
        comp.limitacoes.map(function(l, i){ return e("p",{key:i, className:"text-[11px] leading-snug "+MUT}, l); }))),
    !comp && e(Aviso,{tom:"amarelo"}, k && !(k.valor>0) ? "O valor deste kit ainda não foi definido pela supervisão: sem quantidade sugerida por tipo." : "Sem leitura das vendas dela por enquanto."),
    pode && e("div",{className:"flex justify-center"}, e(Botao,{principal:true, onClick:function(){ cx.dispatch({type:"INICIAR_M", id:k.id, montId:s.usuario}); p.voltar(); }}, "Iniciar montagem")));
}

export { MontarKit, MontarSemApp, MontarAvulso };
