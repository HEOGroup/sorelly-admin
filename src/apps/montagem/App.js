// Sorelly Admin · montagem e bipagem — App.js (casca)
//
// Mesma casca do HTML original (menu por setores, cabeçalho, apps do topo).
// A única diferença: a tela ativa deixou de ser escolhida por um mapa
// `aba -> componente` aqui dentro e passou a vir da rota — o conteúdo entra
// pelo <Outlet/>, e cada página é um chunk carregado sob demanda.
import { precisaUnirItau } from "@/apps/montagem/domain/itau-unico";
import { isoDia } from "@/apps/montagem/lib/format";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { rotAlertas } from "@/apps/montagem/domain/rotina";
import * as srv from "@/apps/montagem/lib/api";
import { aoVoltarParaAba } from "@/apps/montagem/lib/aba-visivel";
import { definirSetoresInicio, registrarVisita } from "@/apps/montagem/lib/inicio-setores";
import { setoresLigados, urlAdminAntigo } from "@/apps/montagem/lib/fase";
import { definirFeriadosAgenda } from "@/apps/montagem/domain/revendedoras-internas";
import { semDoServidor, soBanco, tudoNoBanco, useSyncModulos, registrarAcao, haPendencias, quandoCarregar } from "@/apps/montagem/lib/sync-modulos";
import { ligarPonteViva } from "@/apps/montagem/lib/estado-comprimido";
import { enviarAcaoInd, indAoVivo } from "@/apps/montagem/lib/indicacoes-servidor";
import { useCondicionaisKits } from "@/apps/montagem/lib/condicionais-kits";
import { pendenciasDoAcerto } from "@/apps/montagem/domain/inadimplencia";
import { sincContasRep } from "@/apps/montagem/domain/pagamento-rep";
import { textoDoEstado } from "@/apps/montagem/lib/estado-comprimido";
import { useContasDm } from "@/apps/montagem/lib/contas-dm";
import { definirPfMes } from "@/apps/montagem/domain/pf-mes";
import { TelaEntrar } from "@/apps/montagem/components/tela-entrar";
import { ZoomTela } from "@/apps/montagem/components/zoom-tela";
import { chaveMes, precisaVirar } from "@/apps/montagem/domain/agendamento";
import { p45Alertas } from "@/apps/montagem/domain/plano45-60";
import { ACESSO_FF } from "@/apps/montagem/domain/financeiro-familiar";
import { ACESSO_COBRANCA_BASE } from "@/apps/montagem/domain/cobranca-func";
import { e, useEffect, useState, useReducer } from "@/shared/react";
import React from "react";
// Ícones Phosphor (pacote npm, mesma versão 2.1.1 que vinha do CDN): só este app usa, por isso o import fica aqui
// e o app de kits novos (que desenha SVG inline) não baixa as fontes. Servidos pelo próprio sistema, sem depender do jsDelivr.
// 30/11/2026: só os ícones usados (scripts/gerar-icones.mjs, ~44 KB); antes os pesos duotone e fill inteiros (468 KB de CSS em toda tela)
import "@/apps/montagem/styles/icones-phosphor.css";
import "@/apps/montagem/styles/montagem.css";
import { abaDoCaminho, caminhoDaAba, setorDaAba } from "@/apps/montagem/router/slugs";
import { useRotaAba } from "@/router/use-rota-aba";
import { Aviso } from "@/apps/montagem/components/aviso";
import { AvisoGravacao } from "@/apps/montagem/components/aviso-gravacao";   // o que não foi gravado fica na tela (23/12/2026)
import { definirAutorizacoes, temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { nr1Alertas, PESSOAS_CLIMA, PESSOAS_DENUNCIAS } from "@/apps/montagem/domain/nr1";
import { PESSOAS_ATIVIDADES_FIN } from "@/apps/montagem/domain/atividades-fin";
import { BarraCascata } from "@/apps/montagem/components/barra-cascata";
import { MenuSetor } from "@/apps/montagem/components/barra-menu";
import { BotaoCoroinha } from "@/apps/montagem/components/coroinha/botao";
import { registrarNavegacao } from "@/apps/montagem/components/coroinha/navegar";
import { setPlano } from "@/apps/montagem/lib/estilo-plano";
import { BuscaTela } from "@/apps/montagem/components/busca-tela";
import { iniciarAtalhos } from "@/apps/montagem/lib/atalhos-tela";
import { AvisoAlertas } from "@/apps/montagem/components/aviso-alertas";
// Produção automática da Diretoria (30/11/2026): sob demanda e só para a Diretoria. Antes vinha na casca de todo mundo, com a tela de Produção inteira (tabela, compras, pf).
var AutoProducao = React.lazy(function(){ return import("@/apps/montagem/pages/producao/ProdPagamentos").then(function(m){ return {default:m.AutoProducao}; }); });
import { NovaVendaAlerta } from "@/apps/montagem/components/nova-venda";
import { AvisoMelhorias } from "@/apps/montagem/components/aviso-melhorias";
import { BotaoNotificacoes } from "@/apps/montagem/components/botao-notificacoes";
import { ContaMenu } from "@/apps/montagem/components/seletor-acesso";
import { atuandoNaUrl, usaCelular, useTelaEstreita } from "@/apps/montagem/lib/atuando";
import { IrPara } from "@/apps/montagem/components/ir-para";
import { TelaLogin } from "@/apps/montagem/components/tela-login";
import { ABAS, COR_ABA, GRUPOS_MENU } from "@/apps/montagem/navigation/abas";
import { MARCAS, MarcaTela, marcaDe } from "@/apps/montagem/navigation/marcas";
import { LogoChat } from "@/apps/montagem/components/chat/chat-ui";
import { abasDoPapel, comAbasProducao, PAPEL_LB } from "@/apps/montagem/navigation/perfis";
import { APPS_TOPO, SETORES, SETORES_BAIXO, ondeEsta, primeiraTelaDoSetor } from "@/apps/montagem/navigation/setores";
import { DIRETORIA, abasVetadas, telasDaPessoa, BIPA_RETORNO_PADRAO, definirBlocos, definirContaEquipe, grupoDe, nomeDe, papelDe, pessoaConhecida, podeGerirAgend } from "@/apps/montagem/domain/equipe";
import { definirCidConta } from "@/apps/montagem/domain/chat-contatos";
var TELAS_CONDEST = ["condcentral", "estqcentral"];   // Condicionais e Estoque: abertas a todas as contas de funcionário (Marcus, 04/12/2026: "todos os setores")
// Vendas e Notas fiscais (proposta de 06/12/2026, aguardando o Marcus): dado comercial e fiscal, NÃO abre para todo funcionário. Abre: Diretoria, grupo Financeiro e quem a Diretoria liberar em RH › Acessos (aba ou setor inteiro). O servidor confere a mesma regra (permissoes.js, podeFaturamento).
var ABAS_FATURAMENTO = ["vendcentral", "nfcentral"], PAPEIS_FATURAMENTO = ["supervisao", "familia", "financeiro"];
import { quemBipa } from "@/apps/montagem/domain/retornos";
import { CHAVE, inicial, paraSalvar } from "@/apps/montagem/state/store";
import { Ctx } from "@/apps/montagem/state/context";
import { reducer } from "@/apps/montagem/state/reducer";
import { Icon } from "@/apps/montagem/ui/icon";
import { BadgeNaoLidas, ChatGlobal, ChatMini, useEu } from "@/apps/montagem/components/chat/chat-app";
import { ehDirecao } from "@/apps/montagem/domain/chat-contatos";
import { api, efem, definirHorariosRh } from "@/apps/montagem/domain/chat-store";
import { experienciaAlertas, horariosDoRh } from "@/apps/montagem/domain/rh";
import { contato } from "@/apps/montagem/domain/chat-contatos";
import * as sons from "@/apps/montagem/lib/sons";

// cor de cada botão da barra de cima (mais cores em degradê para achar rápido); sem cor aqui, vale a cor do setor
var ACESSO_COB = ACESSO_COBRANCA_BASE.concat([32]);   // sócios + Amanda de Miranda (id 32): quem opera a cobrança de funcionárias
var COR_AREA = {};   // Financeiro usa uma cor só (a do setor); cores diferentes ficam só para estado (pago, atrasado...)
// Grupos do menu lateral (28/10/2026, pedido do Marcus): Geral (Início/SorellyChat/Dashboard/Apps/Diretoria) → Setores (o resto). "setor" é o padrão de quem não tem grupo.
var GRUPOS_SIDEBAR = [["geral","Geral"], ["setor","Setores"]];
// agrupa os botões da barra do topo (áreas com "grupo"): o nome do grupo fica em cima dos botões; sem grupo, lista simples
// menu em cascata montado das áreas do setor: área com uma tela só vira botão direto; área com grupos abre grupo → tela; as demais abrem a lista de telas
function menuAuto(st){
  var nm = function(t){ return String(t||"").replace(/\n/g, " "); };
  var tela = function(t){ return t.breve ? {nome:nm(t.nome), breve:true} : {nome:nm(t.nome), aba:t.aba}; };
  return st.areas.map(function(ar){
    var nome = nm(ar.nome);
    if(ar.telas.length===1) return Object.assign(tela(ar.telas[0]), {nome:nome});
    if(ar.grupos && ar.grupos.length>1) return {nome:nome, itens:ar.grupos.map(function(g){ return g.telas.length===1 ? tela(g.telas[0]) : {nome:nm(g.titulo), itens:g.telas.map(tela)}; })};
    return {nome:nome, itens:ar.telas.map(tela)};
  });
}
function botoesAgrupados(areas, fazer, cor){
  if(!areas.some(function(a){ return a.grupo; })) return areas.map(fazer);
  var ordem = [], mapa = {};
  areas.forEach(function(ar, i){ var g = ar.grupo || "Outros"; if(!mapa[g]){ mapa[g] = []; ordem.push(g); } mapa[g].push(fazer(ar, i)); });
  return ordem.map(function(g){ return e("div",{key:g, className:"flex flex-col gap-0.5"},
    e("span",{className:"px-1 text-[10px] font-bold uppercase leading-none tracking-[.14em]", style:{color:cor+"cc"}}, g),
    e("div",{className:"flex flex-wrap items-center gap-1"}, mapa[g])); });
}
function AvisoOutraJanela(p){
  if(!p.on) return null;
  return e("div",{role:"alert", className:"fixed bottom-14 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-lg border border-red-500/60 bg-black/90 px-3 py-2 text-[13px] text-white"},
    e("span",null,"Outra janela do sistema está aberta neste navegador e grava por cima dos seus dados. Feche as outras janelas."),
    e("button",{onClick:p.fechar, className:"h-8 shrink-0 rounded-lg bg-primary px-3 text-[13px] font-semibold text-primary-foreground hover:opacity-90"},"Entendi"));
}

// SEM CONEXÃO COM O BANCO (25/11/2026, Nickolas: "sempre banco de dados, nunca no navegador"): nada é guardado no navegador, então sem conexão a tela fica BLOQUEADA
// (para ninguém lançar algo que se perderia). Some sozinha quando a conexão volta; "Tentar de novo" pergunta ao servidor na hora.
function BloqueioSemConexao(){
  var st = useState(false), sem = st[0];
  useEffect(function(){ var f = function(ev){ st[1](!ev.detail); }; window.addEventListener("sorelly-conexao", f); return function(){ window.removeEventListener("sorelly-conexao", f); }; }, []);
  if(!sem) return null;
  var tentar = function(){ fetch("/api/saude", {cache:"no-store"}).then(function(r){ if(r.ok) st[1](false); }, function(){}); };
  return e("div",{role:"alertdialog", "aria-label":"Sem conexão com o banco de dados", className:"fixed inset-0 z-[2147482000] grid place-items-center bg-black/80 p-4"},
    e("div",{className:"flex max-w-md flex-col items-center gap-3 rounded-lg border-2 border-red-500/70 bg-card p-4 text-center text-[13px] text-white"},
      e("b",null,"Sem conexão com o banco de dados"),
      e("span",null,"Nada fica guardado neste computador. Para não perder o que for feito, o sistema fica parado até a conexão voltar."),
      e("button",{onClick:tentar, className:"h-8 rounded-lg bg-primary px-3 text-[13px] font-semibold text-primary-foreground hover:opacity-90"},"Tentar de novo")));
}

function AvisoSemEspaco(p){
  if(!p.on) return null;
  var temCopia = false; try{ temCopia = !!localStorage.getItem("sorelly_copia_antes_servidor"); }catch(x){}
  return e("div",{role:"alert", className:"fixed bottom-3 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-lg border border-red-500/60 bg-black/90 px-3 py-2 text-[13px] text-white"},
    e("span",null,"Sem espaço para salvar neste navegador. O que for feito agora pode se perder ao recarregar."),
    temCopia && e("button",{onClick:p.liberar, className:"h-8 shrink-0 rounded-lg bg-primary px-3 text-[13px] font-semibold text-primary-foreground hover:opacity-90"},"Apagar cópia antiga"));
}

// CASCA DA CONTA DE REPRESENTANTE no iPhone (Marcus, 24/11/2026): o app ocupa a tela toda (viewport-fit=cover, só enquanto esta tela existe), a faixa do relógio/notch fica PRETA
// (mesma cor do cabeçalho) e a faixa de baixo, onde fica a linha do iPhone, fica do cinza do app (as bordas também). Em aparelho sem notch as duas faixas têm altura zero.
function CascaRepresentante(){
  useEffect(function(){ var m = document.querySelector("meta[name=viewport]"), antes = m ? m.getAttribute("content") : null;
    if(m) m.setAttribute("content", String(antes||"width=device-width, initial-scale=1").replace(/,?s*viewport-fit=[a-z]+/, "")+", viewport-fit=cover");
    return function(){ if(m && antes!=null) m.setAttribute("content", antes); }; }, []);
  return e("div",{className:"fixed inset-0 flex flex-col", style:{height:"100dvh", overscrollBehavior:"none", touchAction:"manipulation", background:"#F2F3F5"}},   // fundo único cinza do app: sem faixa preta lateral abaixo dos cantos arredondados do cabeçalho (Marcus, 24/11/2026)
    e("style",null,"html,body{overscroll-behavior:none;overflow:hidden;height:100%;position:fixed;width:100%;background:#F2F3F5}"),
    e("div",{"aria-hidden":true, style:{flex:"none", height:"env(safe-area-inset-top, 0px)", background:"#0B0B0D"}}),
    e("main",{className:"mx-auto flex min-h-0 w-full max-w-[430px] flex-1 flex-col"}, e(Outlet)),   // Sair da conta e Trocar foto ficam no menu do nome, no Início do app
    e("div",{"aria-hidden":true, style:{flex:"none", height:"env(safe-area-inset-bottom, 0px)", background:"#F2F3F5"}}));
}

// CASCA DA MONTADORA (04/12/2026, Marcus: "o admin da montadora deve funcionar como o admin da representante"): quem monta kit (conta real ou "Atuar como" da Diretoria) nasce direto no celular,
// em qualquer largura de janela: sem menu lateral, sem busca, sem setores e sem abas do Admin. No computador a coluna fica centralizada com a largura do celular. A página é sempre a entrada das montadoras.
var InicioMontagemCasca = React.lazy(function(){ return import("@/apps/montagem/mobile/montagem-app").then(function(m){ return {default:m.InicioMontagem}; }); });
function CascaMontadora(){
  useEffect(function(){ var m = document.querySelector("meta[name=viewport]"), antes = m ? m.getAttribute("content") : null;
    if(m) m.setAttribute("content", String(antes||"width=device-width, initial-scale=1").replace(/,?s*viewport-fit=[a-z]+/, "")+", viewport-fit=cover");
    return function(){ if(m && antes!=null) m.setAttribute("content", antes); }; }, []);
  return e("div",{className:"fixed inset-0 flex flex-col", style:{height:"100dvh", overscrollBehavior:"none", touchAction:"manipulation", background:"#FBF7EC"}},
    // 04/12/2026: a página não rola mais (só a coluna da montadora): sem "puxar" o topo e sem faixa vazia acima do cabeçalho. overscroll-behavior-y:contain trava o rebote da coluna (iOS 16+; em iOS mais antigo o rebote pode ficar, é limite do navegador).
    e("style",null,"html,body{overscroll-behavior:none;overflow:hidden;height:100%;width:100%;position:fixed;inset:0;background:#0B0B0D;margin:0}"),
    e("div",{"aria-hidden":true, style:{flex:"none", height:"env(safe-area-inset-top, 0px)", background:"#0B0B0D"}}),
    e("main",{style:{overscrollBehaviorY:"contain", WebkitOverflowScrolling:"touch"}, className:"mx-auto flex min-h-0 w-full max-w-[430px] flex-1 flex-col overflow-y-auto overflow-x-hidden bg-[#FBF7EC] px-0 py-2 text-[#111827]"},   // largura total, sem margem lateral: os cartões trazem o próprio espaço de 10 px
      e(React.Suspense,{fallback:e("p",{className:"py-10 text-center text-[15px]"}, "Carregando…"), key:"mont"}, e(InicioMontagemCasca))));
}

function App(){
  // a conta que entrou pode trazer o grupo de acesso, o nome e o contato do chat (funcionário fora da lista de 43 nomes)
  if(srv.apiAtiva() && srv.pessoaDaConta()){ definirContaEquipe(Number(srv.pessoaDaConta()), srv.grupoDaConta(), srv.nomeDaConta()); definirCidConta(Number(srv.pessoaDaConta()), srv.cidDaConta()); }
  var r = useReducer(reducer, null, inicial), s = r[0], dBase = r[1];
  var estreito = useTelaEstreita();
  // Indicações ao vivo (19/11/2026): com servidor e login, as ações {type:"IND"} vão para o servidor (app + banco) e voltam com o estado novo; o resto segue no reducer.
  // 25/11/2026: a junção de 22/11 tirou este desvio e "Já entrei em contato" (e agendar/retirar/cancelar) só mudava a tela, sem gravar. Não tirar.
  var d = React.useMemo(function(){ return function(a){ if(a && a.type==="IND" && indAoVivo()) return enviarAcaoInd(a, dBase); registrarAcao(a); return dBase(a); }; }, [dBase]);   // registrarAcao (23/12/2026): a trilha das gravações diz qual ação levou ao envio
  // valor do contexto com memo (30/11/2026): só muda quando o estado muda. Antes era um objeto novo a cada render da casca (abrir menu, arrastar a borda...) e as ~200 telas que usam use() redesenhavam junto.
  var ctxValor = React.useMemo(function(){ return {state:s, dispatch:d}; }, [s, d]);
  if(typeof window!=="undefined") window.__sorellyAtuando = String(s.usuario);   // abas abertas e favoritas são de quem está usando (ou de quem o Marcus está "atuando como")
  var navigate = useNavigate();
  var euChat = useEu(srv.apiAtiva() && srv.pessoaDaConta() ? Number(srv.pessoaDaConta()) : s.usuario);   // com servidor, o chat é sempre da conta que entrou
  // Servidor ligado (lib/api.js): sem login pede e-mail e senha; com login restaura quem é (pessoaId) e guarda no sistema. O token vencido ou a saída voltam para a entrada.
  var sn = useState(0), recarregar = function(){ sn[1](function(x){ return x+1; }); };
  useEffect(function(){ window.addEventListener("sorelly-saiu", recarregar); return function(){ window.removeEventListener("sorelly-saiu", recarregar); }; }, []);
  useEffect(function(){ if(!srv.apiAtiva() || !srv.token()) return; srv.chamar("GET", "/auth/eu").then(function(j){ if(j.usuario){ var antesC = srv.contaTexto(); srv.guardaPerfil(j.usuario.perfil, j.usuario.pessoaId, {repCod:j.usuario.repCod, abas:j.usuario.abas, ocultar:j.usuario.ocultar, grupo:j.usuario.grupo || srv.grupoPorSetores(j.usuario.setores), cid:j.usuario.cid, nome:j.usuario.nome}); if(antesC!==srv.contaTexto()) recarregar(); } if(j.usuario && j.usuario.pessoaId!=null){ var comoMont = atuandoNaUrl(j.usuario.pessoaId), alvo = comoMont!=null ? comoMont : j.usuario.pessoaId; if(alvo!==s.usuario) d({type:"LOGIN", id:alvo, manterAba:true, atuando:comoMont!=null}); } }).catch(function(){}); }, [sn[0]]);   // ?atuando=ID (Marcus vendo uma montadora) sobrevive a atualizar a página (04/12/2026)
  // Rotina do dia vinda do servidor: combinados e checks de hoje, ao abrir e ao voltar para a aba (30/11/2026: sem relógio, docs/PERFORMANCE.md)
  useEffect(function(){ if(!srv.apiAtiva() || !srv.token()) return; var t = function(){ var n = new Date(), p = function(x){ return String(x).padStart(2, "0"); }, dia = n.getFullYear()+"-"+p(n.getMonth()+1)+"-"+p(n.getDate());
      Promise.all([srv.chamar("GET", "/rotina/itens"), srv.chamar("GET", "/rotina/registros?data="+dia)]).then(function(r){ d({type:"ROT", op:"sync", itens:r[0].itens, dia:dia, reg:r[1].reg}); }).catch(function(){}); }; t(); return aoVoltarParaAba(t, 60000); }, [sn[0], s.usuario]);
  definirPfMes(s.pfmes && s.pfmes.dados);   // resumo do mês dos fornecedores vindo do servidor
  useContasDm(s.logado, d);   // contas a pagar e pagas direto da DevMaster (Financeiro)
  useCondicionaisKits(s, d);   // condicionais abertas da DevMaster entram nos kits ainda não montados (16/11/2026)
  useSyncModulos(s, d);   // módulos que ficam no servidor: sincroniza sempre que há servidor e login (o servidor manda)
  // 30/11/2026: a cópia diária do navegador para o banco (fase 1 de "tudo no banco", 17/11/2026) saiu: agora nada de dado fica só no navegador.
  // Inadimplência ligada ao acerto (11/11/2026): acerto real com valor pendente vira dívida sozinho, e o pendente do acerto atualiza a dívida
  // LOOP DA INADIMPLÊNCIA (28/12/2026): o pendente era calculado às vezes com o valor gravado do pagamento e às vezes com o valor corrigido do lançamento (sincContasRep),
  // e 7 dívidas trocavam de valor sem parar (mais de 1.000 notas cada). Agora a conta usa sempre os acertos com as correções do lançamento, e só depois que os lançamentos chegaram.
  useEffect(function(){ if(!s.logado || !s.inad || !s.inad.doServidor || !(s.lancFin||[]).length) return; var pIn = pendenciasDoAcerto(s.inad, sincContasRep(s).acertosConsignado); if(pIn.criar.length || pIn.atualizar.length) d({type:"INAD", op:"do_acerto", criar:pIn.criar, atualizar:pIn.atualizar}); }, [s.logado, s.inad, s.acertosConsignado, s.lancFin]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ sons.iniciar(); iniciarAtalhos(); }, []);   // sons, arrastar para o lado e Ctrl+F valem em todas as telas
  // pagamentos do atendimento interno para conferir viram um cartão no grupo "Atendimento Interno"; confirmar lá confirma aqui (e vice-versa)
  useEffect(function(){ (s.lancFin||[]).forEach(function(lf){ api.syncPayment(lf); }); }, [s.lancFin]);
  // virada do mês do Agendamento: fecha o mês que passou com o que valia no último dia e abre o novo (confere ao abrir e a cada 10 minutos)
  // Rotina do dia: a cada minuto confere se algum item seu passou do horário sem o check e avisa (um alerta por item por dia)
  useEffect(function(){ var t = function(){ if(!s.logado || !s.rot) return; var n = new Date(), p = function(x){ return String(x).padStart(2, "0"); };
      rotAlertas(s.rot, s.usuario, n.getFullYear()+"-"+p(n.getMonth()+1)+"-"+p(n.getDate()), p(n.getHours())+":"+p(n.getMinutes())).forEach(function(al){ d(Object.assign({type:"ALERTA_ADD"}, al)); }); }; t(); var iv = setInterval(t, 60000); return function(){ clearInterval(iv); }; }, [s.rot, s.usuario, s.logado]);
  useEffect(function(){ if(s.logado && precisaUnirItau(s)) d({type:"ITAU_UNIR"}); }, [s.logado, s.saldosContas]);   // Itaú: só existe uma conta (Marcus, 04/11/2026)
  useEffect(function(){ var t = function(){ if(s.logado && s.agend && precisaVirar(s.agend, chaveMes(new Date()))) d({type:"AG", op:"virar", por:"Automático"}); }; t(); var iv = setInterval(t, 600000); return function(){ clearInterval(iv); }; }, [s.agend, s.logado]);
  // atualização automática do dia (09/11/2026): às 10h o servidor lê a DevMaster (revendedoras e faturamento do relatório de notas fiscais). O agendador da Vercel faz isso sozinho; aqui é a reserva: quem abrir o sistema depois das 10h dispara (o servidor só grava o que ainda falta)
  useEffect(function(){ if(s.logado && srv.apiAtiva() && new Date().getHours()>=10) srv.chamar("POST", "/automatico/dia").catch(function(){}); }, [s.logado]);   // uma vez ao abrir (30/11/2026: sem relógio; o agendador da Vercel é quem roda)
  // Plano 45/60: aprovada sem contato em 24 h e nova data sem venda lançada (um alerta por tipo por dia)
  // avaliação de experiência (03/11/2026): no dia da 1ª e da 2ª avaliação sai um alerta para quem o Tecnologia → Avisos marcar (padrão Maria, Marcus, Nickolas, Lucas); a chave não repete
  useEffect(function(){ var t = function(){ if(!s.logado || !s.rh) return; experienciaAlertas(s).forEach(function(al){ d(Object.assign({type:"ALERTA_ADD"}, al)); }); }; t(); var iv = setInterval(t, 600000); return function(){ clearInterval(iv); }; }, [s.rh, s.logado]);
  // Canal de denúncias (18/11/2026): só quem pode ler pergunta ao servidor quais denúncias ainda não foram tratadas e recebe o alerta (sem o conteúdo da denúncia).
  // 30/11/2026: ao abrir e ao voltar para a aba (antes, de 2 em 2 minutos)
  useEffect(function(){
    if(!s.logado || !srv.apiAtiva() || PESSOAS_DENUNCIAS.indexOf(Number(srv.pessoaDaConta()))<0) return;
    var t = function(){ srv.chamar("GET", "/denuncias?novas=1").then(function(j){ (j.ids||[]).forEach(function(id){ d({type:"ALERTA_ADD", tipo:"denuncia_nova", chave:"den:"+id, titulo:"Nova denúncia no Canal de ética", texto:"Chegou uma denúncia. Abra o Canal de denúncias, em Recursos Humanos.", aba:"denuncias", critico:true, para:[Number(srv.pessoaDaConta())]}); }); }).catch(function(){}); };
    t(); return aoVoltarParaAba(t, 120000);
  }, [s.logado]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Prazos da NR-1 (19/11/2026): Marcus e Maria recebem o alerta quando uma ação vence em até 3 dias ou está atrasada; confere a cada 10 minutos
  useEffect(function(){ if(!s.logado || !s.rh || PESSOAS_CLIMA.indexOf(Number(srv.pessoaDaConta()))<0) return; var t = function(){ nr1Alertas(s).forEach(function(al){ d(Object.assign({type:"ALERTA_ADD"}, al)); }); }; t(); var iv = setInterval(t, 600000); return function(){ clearInterval(iv); }; }, [s.rh, s.logado]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ var t = function(){ if(!s.logado || !s.p45) return; p45Alertas(s).forEach(function(al){ d(Object.assign({type:"ALERTA_ADD"}, al)); }); }; t(); var iv = setInterval(t, 600000); return function(){ clearInterval(iv); }; }, [s.p45, s.logado]);
  useEffect(function(){ return quandoCarregar("pag", function(){ d({type:"FIN_REP_SYNC"}); }); }, [s.acertosConsignado]);   // pagamentos dos acertos das representantes → grupo Financeiro Representantes. 22/12/2026: só depois de os lançamentos (pag) chegarem; antes, acerto que chegava primeiro ganhava uma cópia sem confirmação
  useEffect(function(){ api.avisoAgenda(isoDia(new Date()), s.internos||[]); }, [s.internos]);   // aviso diário do grupo Agendamento (atendimentos do dia e cancelamentos)
  var loc = useLocation();
  // 02/11/2026 (Marcus): toda aba nova abre já no COMEÇO dela, logo abaixo da barra do topo (a barra é fixa), em vez de herdar a rolagem da aba anterior.
  useEffect(function(){ try{ window.scrollTo(0, 0); }catch(x){} }, [loc.pathname]);
  var naURL = abaDoCaminho(loc.pathname), abaURL = naURL.aba, breveURL = naURL.breve;
  var mn = useState(false), menu = mn[0], setMenu = mn[1];
  // botão flutuante do SorellyChat: desligado por padrão; só aparece depois que o Marcus liga no botão do topo (lembra a escolha)
  var cbs = useState(function(){ try{ return localStorage.getItem("sorelly_chat_botao")==="1"; }catch(x){ return false; } }), chatBotao = cbs[0], setChatBotao = cbs[1];
  var alternaChatBotao = function(){ var v = !chatBotao; setChatBotao(v); try{ localStorage.setItem("sorelly_chat_botao", v ? "1" : "0"); }catch(x){} };
  // menu lateral recolhido (quem passa o dia numa tela só ganha espaço); lembra a escolha neste navegador
  var rcs = useState(function(){ try{ return localStorage.getItem("sorelly_menu_recolhido")==="1"; }catch(x){ return false; } }), recolhido = rcs[0], setRecolhido = rcs[1];
  // largura do menu lateral: arrastar a borda direita aumenta ou diminui; lembra a escolha neste navegador
  var mws = useState(function(){ try{ var n = Number(localStorage.getItem("sorelly_menu_largura")); return n>=200 && n<=480 ? n : 232; }catch(x){ return 232; } }), menuW = mws[0], setMenuW = mws[1];
  var arr = useState(false), arrastando = arr[0], setArrastando = arr[1];
  var arrastarMenu = function(ev){
    ev.preventDefault(); setArrastando(true);
    var ultimo = menuW;
    var mover = function(m){ ultimo = Math.max(200, Math.min(480, m.clientX)); setMenuW(ultimo); };
    var soltar = function(){ window.removeEventListener("mousemove", mover); window.removeEventListener("mouseup", soltar); setArrastando(false); try{ localStorage.setItem("sorelly_menu_largura", String(ultimo)); }catch(x){} };
    window.addEventListener("mousemove", mover); window.addEventListener("mouseup", soltar);
  };
  var alternarMenu = function(v){ setRecolhido(v); if(v) setColArea(null); try{ localStorage.setItem("sorelly_menu_recolhido", v ? "1" : "0"); }catch(x){} };
  // grupos do menu lateral (Geral/Setores/Sistema, 28/10/2026): fecha/abre cada um, lembra a escolha; sem chave = aberto
  try{ localStorage.removeItem("sorelly_grupos_menu"); }catch(x){}   // o menu abre sempre inteiro: apaga a escolha antiga de grupos fechados
  var so = useState(function(){ var o = ondeEsta(abaURL); return o ? o.setor.id : "kits"; }), setorAb = so[0], setSetorAb = so[1];
  // barra lateral (Marcus, 20/11/2026): GERAL começa FECHADO para os setores aparecerem melhor; GERAL e SETORES abrem e fecham clicando no título; a escolha fica neste navegador
  var sgf = useState(function(){ try{ var v = JSON.parse(localStorage.getItem("sorelly_menu_grupos") || "null"); return v && typeof v==="object" ? v : {geral:true}; }catch(x){ return {geral:true}; } }), gruposFechados = sgf[0];
  var alternaGrupo = function(id){ var o = Object.assign({}, gruposFechados); o[id] = !o[id]; sgf[1](o); try{ localStorage.setItem("sorelly_menu_grupos", JSON.stringify(o)); }catch(x){} };
  var ca = useState(null), colArea = ca[0], setColArea = ca[1];
  // barra do topo aberta 100% (todas as telas do setor à vista) ou recolhida (listas suspensas); lembra a escolha neste navegador
  var ba = useState(function(){ try{ return localStorage.getItem("sorelly_barra_aberta")!=="0"; }catch(x){ return true; } }), barraAberta = ba[0], setBarraAberta = ba[1];
  var alternarBarra = function(v){ setBarraAberta(v); setAreaTopo(null); try{ localStorage.setItem("sorelly_barra_aberta", v ? "1" : "0"); }catch(x){} };
  var at = useState(null), areaTopo = at[0], setAreaTopo = at[1];   // lista de telas aberta na barra do topo ({i, x, y})
  var gg = useState(0), grupoAb = gg[0], setGrupoAb = gg[1];   // grupo aberto dentro da coluna (um de cada vez)   // {setor, i}: área com a coluna lateral aberta
  // Salvar no navegador. Se o espaço acabar (limite de ~10 MB), AVISA na tela em vez de falhar calado (01/11/2026: acerto sumia ao recarregar)
  var sp = useState(false), semEspaco = sp[0], setSemEspaco = sp[1];
  // "só no banco" (25/11/2026 só o Nickolas; 30/11/2026 todas as contas logadas): não grava nada no navegador; apaga a cópia antiga quando o banco confirmou tudo.
  // A conferência completa (tudoNoBanco) é cara: roda só enquanto existe cópia antiga, no máximo a cada 5 s. Sem cópia, não custa nada.
  var copiaRef = React.useRef(null); if(copiaRef.current===null){ try{ copiaRef.current = !!localStorage.getItem(CHAVE); }catch(x){ copiaRef.current = false; } }
  var conferidoEm = React.useRef(0);
  var salvarSoBanco = function(){ if(!copiaRef.current || Date.now()-conferidoEm.current < 5000) return; conferidoEm.current = Date.now(); if(tudoNoBanco()){ try{ localStorage.removeItem(CHAVE); }catch(x){} copiaRef.current = false; } };
  var salvar = function(){ try{ localStorage.setItem(CHAVE, textoDoEstado(semDoServidor(paraSalvar(Object.assign({}, s, {aviso:null}))))); setSemEspaco(false); }catch(x){ setSemEspaco(true); } };
  var liberarEspaco = function(){ try{ localStorage.removeItem("sorelly_copia_antes_servidor"); localStorage.removeItem("sorelly_copia_antes_servidor_em"); }catch(x){} salvar(); };
  // grava 0,4 s depois da última mudança (comprimir um estado grande leva uns décimos de segundo) e na hora em que a aba é escondida ou fechada
  var salvarRef = React.useRef(null); salvarRef.current = soBanco() ? salvarSoBanco : salvar;   // conta só no banco: nunca grava no navegador
  // conta "só no banco": fechar a aba com algo ainda não enviado ao banco pede para esperar; o Kits novos lê e grava no estado aberto (ponte viva)
  var estadoRef = React.useRef(s); estadoRef.current = s;
  useEffect(function(){ if(!soBanco()) return undefined;
    ligarPonteViva({ler:function(){ return estadoRef.current; }, gravar:function(o){ d({type:"SYNC_MODULO", chave:"nav", conteudo:o}); }});
    var sair = function(ev){ if(!haPendencias()) return undefined; ev.preventDefault(); ev.returnValue = "Ainda salvando no banco. Espere alguns segundos."; return ev.returnValue; };   // conferência barata (sem comparar conteúdo)
    window.addEventListener("beforeunload", sair);
    return function(){ ligarPonteViva(null); window.removeEventListener("beforeunload", sair); }; }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ var t = setTimeout(function(){ salvarRef.current(); }, 400); return function(){ clearTimeout(t); }; }, [s]);
  useEffect(function(){ var f = function(){ salvarRef.current(); }, g = function(){ if(document.hidden) f(); };
    window.addEventListener("pagehide", f); document.addEventListener("visibilitychange", g); return function(){ window.removeEventListener("pagehide", f); document.removeEventListener("visibilitychange", g); }; }, []);
  // Duas janelas do sistema no mesmo navegador dividem o MESMO armazenamento e uma grava por cima da outra (acerto sumia). O evento "storage" só chega aqui quando OUTRA janela grava: avisa.
  var ow = useState(false), outraJanela = ow[0], setOutraJanela = ow[1];
  // Aparece no máximo uma vez a cada 10 minutos e some sozinho em 8 segundos (só para não incomodar).
  useEffect(function(){ var ultimo = 0, tm = null;
    var ouve = function(ev){ if(ev.key!==CHAVE || Date.now()-ultimo<600000) return; ultimo = Date.now(); setOutraJanela(true); clearTimeout(tm); tm = setTimeout(function(){ setOutraJanela(false); }, 8000); };
    window.addEventListener("storage", ouve); return function(){ window.removeEventListener("storage", ouve); clearTimeout(tm); }; }, []);
  useEffect(function(){ document.documentElement.classList.add("app-montagem");
    return function(){ document.documentElement.classList.remove("app-montagem"); }; }, []);
  definirFeriadosAgenda(s.rh && s.rh.config && s.rh.config.feriados);   // feriados do RH fecham a agenda do atendimento interno (Deysiane, 01/11/2026)
  definirAutorizacoes(s.autoriz);   // quem pode fazer cada ação (RH → Acessos e autorizações)
  definirBlocos(s.acessosBlocos);   // partes de cada tela que o RH liberou por grupo
  // horário de trabalho do SorellyChat = entrada e escala do cadastro do RH. Quem não tem o RH (a maioria) usa a cópia guardada no servidor, que a Diretoria envia sozinha ao abrir o sistema.
  var horRh = horariosDoRh(s), horSrv = (s.chathor || {}).lista;
  definirHorariosRh(horRh && horRh.length ? horRh : (horSrv || horRh));
  useEffect(function(){ if(srv.apiAtiva() && srv.ehAdmin() && horRh && horRh.length && JSON.stringify(horRh)!==JSON.stringify(horSrv)) d({type:"SYNC_MODULO", chave:"chathor", conteudo:{lista:horRh}}); }, [horRh]);
  var papel = grupoDe(s.usuario), permitidas = comAbasProducao(abasDoPapel(papel, s.acessos));   // 01/12/2026: telas antigas da Produção abrem as três novas (Estoque e Fechamento)
  // exceção por pessoa dentro do acesso total (11/11/2026): telas que a pessoa não abre, mesmo vendo todo o resto (domain/equipe.js, ABAS_VETADAS)
  var vetA = abasVetadas(s.usuario); if(vetA.length) permitidas = (permitidas || ABAS.map(function(a){ return a[0]; })).filter(function(a){ return vetA.indexOf(a)<0; });
  // quem bipa os retornos (Configurador geral) também abre o Consolidado, mesmo sendo de outro setor (o Controle de kits foi retirado em 23/11/2026)
  if(permitidas && quemBipa(s, BIPA_RETORNO_PADRAO()).indexOf(s.usuario)>=0) permitidas = permitidas.concat(["consrep"].filter(function(t){ return permitidas.indexOf(t)<0; }));
  // quem tem a autorização "Ver o Financeiro da família" também abre as telas da Família (12/11/2026, Bruna e Nayale): a lista do grupo Financeiro não traz essas telas e o ajuste do RH fica só no navegador de quem mexeu
  if(permitidas && temAutorizacao("financeiro_familia", s.usuario)) permitidas = permitidas.concat(ABAS.map(function(a){ return a[0]; }).filter(function(t){ return t.indexOf("ff")===0 && permitidas.indexOf(t)<0; }));
  if(permitidas && permitidas.indexOf("whats")<0) permitidas = permitidas.concat(["whats"]);
  if(permitidas && permitidas.indexOf("inicio")<0) permitidas = permitidas.concat(["inicio"]);   // a página inicial é de todo mundo
  if(permitidas && permitidas.indexOf("melhorias")<0) permitidas = permitidas.concat(["melhorias"]);
  if(permitidas && permitidas.indexOf("regrasguias")<0) permitidas = permitidas.concat(["regrasguias"]);
  if(permitidas && permitidas.indexOf("consrep")<0) permitidas = permitidas.concat(["consrep"]);   // Consolidado dos representantes: de todo funcionário (Marcus, 30/11/2026); os totais seguem só para quem tem "valores"
  if(permitidas) permitidas = permitidas.concat(TELAS_CONDEST.filter(function(t){ return permitidas.indexOf(t)<0; }));   // setor Condicionais e estoque: de todos os setores (Marcus, 04/12/2026)
  if(permitidas && permitidas.indexOf("segdocs")<0) permitidas = permitidas.concat(["segdocs"]);   // PGR e PCMSO: de todo colaborador, cada um vê só o do próprio CNPJ (17/11/2026)   // Regras (guias em PDF): de todo mundo (Marcus, 05/11/2026)
  if(permitidas && permitidas.indexOf("informativos")<0) permitidas = permitidas.concat(["informativos"]);   // Folders e informativos (Representantes) também são de todo mundo (Marcus, 04/11/2026)   // Folders (Cadastro de revendedoras) são de todo mundo (Marcus, 04/11/2026): PDFs e mensagens para qualquer pessoa mandar à candidata
  if(permitidas && permitidas.indexOf("aulas")<0) permitidas = permitidas.concat(["aulas"]);   // as aulas do setor são de todo mundo (cada um vê só as do seu setor)   // pedir melhorias é de todo mundo (28/10/2026)
  // Rotina do dia saiu do menu (28/10/2026): não entra mais sozinha na lista de todo mundo.
  // A página Apps e os apps de celular simulados (ícones do topo) são SÓ do Marcus (27/10/2026): os demais nunca os veem, nem a Diretoria que não seja ele. Sem servidor, tudo como era.
  var soMarcus = !srv.apiAtiva() || srv.pessoaDaConta()==="16" || srv.pessoaDaConta()==="44";   // 44 = Leonardo: 100% igual ao Marcus (29/10/2026)
  var veApps = soMarcus || ["17","28","29","44"].indexOf(srv.pessoaDaConta())>=0;   // Apps e "atuar como": Marcus, Nickolas, Lucas e Leonardo (27/10/2026; Leonardo em 29/10/2026)
  if(!veApps) permitidas = (permitidas || ABAS.map(function(a){ return a[0]; })).filter(function(k){ return ["apps","celfunc","celrep","celrev"].indexOf(k)<0 || (k==="celrep" && !!srv.repCodDaConta()); });   // conta de REPRESENTANTE (rep_cod) abre o App da representante (a calculadora): 17/11/2026   // 29/10/2026 (Marcus): Apps só da Diretoria; o app da revendedora também ficava de fora da lista
  else if(permitidas && permitidas.indexOf("apps")<0) permitidas = permitidas.concat(["apps"]);
  // Canal de denúncias (17/11/2026): só Marcus e Maria (RH) abrem; para as demais pessoas a tela some, mesmo para quem vê tudo (o servidor também recusa)
  if(srv.apiAtiva() && PESSOAS_DENUNCIAS.indexOf(Number(srv.pessoaDaConta()))<0) permitidas = (permitidas || ABAS.map(function(a){ return a[0]; })).filter(function(k){ return k!=="denuncias"; });
  if(srv.apiAtiva() && PESSOAS_CLIMA.indexOf(Number(srv.pessoaDaConta()))<0) permitidas = (permitidas || ABAS.map(function(a){ return a[0]; })).filter(function(k){ return k!=="clima"; });   // Pesquisa de clima (18/11/2026): só Marcus e Maria (RH)
  if(srv.apiAtiva() && PESSOAS_ATIVIDADES_FIN.indexOf(Number(srv.pessoaDaConta()))<0) permitidas = (permitidas || ABAS.map(function(a){ return a[0]; })).filter(function(k){ return k!=="finativ"; });   // Financeiro › Atividades (18/11/2026): só o Marcus
  if(srv.apiAtiva() && ["16","44"].indexOf(srv.pessoaDaConta())<0) permitidas = (permitidas || ABAS.map(function(a){ return a[0]; })).filter(function(k){ return k.indexOf("marcus")!==0; });   // setor Marcus (23/11/2026): o endereço digitado também fecha; só o Marcus (16) e o Leonardo (44) abrem
  if(papel==="basico") permitidas = (permitidas || []).filter(function(k){ return ["apps","celfunc","celrep","celrev"].indexOf(k)<0; });   // Acesso básico: nunca os apps (Marcus, 29/10/2026)
  // Menu por pessoa (Diretoria define em RH → Acessos e autorizações → Contas): telas liberadas (abas) e setores escondidos (ocultar). Início e Chat sempre ficam. Vale para o menu e os cartões do Início.
  // conta ligada a alguém que NÃO está na lista de pessoas do sistema: só o básico (a lista antiga dava acesso total por engano)
  if(srv.apiAtiva() && !srv.ehAdmin() && !pessoaConhecida(s.usuario)) permitidas = ["inicio","whats","melhorias","aulas","regrasguias","segdocs"];
  var abasConta = srv.apiAtiva() && !soMarcus ? srv.abasDaConta() : null, ocultosConta = srv.apiAtiva() && !soMarcus ? srv.ocultosDaConta() : null;
  // "set_cadastro" libera todas as telas do setor Cadastro; "pfneg" libera só aquela tela
  var abasDoSetor = function(id){ var st = SETORES.find(function(x){ return x.id===id; }); if(!st) return []; if(st.direto) return [st.direto.aba]; var r = [];
    (st.areas||[]).forEach(function(ar){ (ar.telas||[]).forEach(function(tl){ if(tl.aba) r.push(tl.aba); }); (ar.grupos||[]).forEach(function(g){ (g.telas||[]).forEach(function(tl){ if(tl.aba) r.push(tl.aba); }); }); }); return r; };
  if(abasConta) abasConta = comAbasProducao([].concat.apply([], abasConta.map(function(k){ return k.indexOf("set_")===0 ? abasDoSetor(k.slice(4)) : [k]; })));   // 01/12/2026: telas antigas da Produção na conta abrem Estoque e Fechamento
  if(abasConta && permitidas) permitidas = permitidas.filter(function(k){ return srv.repCodDaConta() ? k==="inicio" : abasConta.indexOf(k)>=0 || ["inicio","whats","melhorias","aulas","regrasguias","segdocs","consrep"].concat(TELAS_CONDEST, PAPEIS_FATURAMENTO.indexOf(papel)>=0 ? ABAS_FATURAMENTO : []).indexOf(k)>=0; });   // 04/12/2026 (Marcus): o Consolidado dos representantes é de todo funcionário e a lista de telas da conta não o corta mais (as meninas do Agendamento ficavam sem a aba); conta de representante: só Início e as telas dela (sem Chat, Chamados, Aulas e Regras gerais)
  if(papel==="basico" && abasConta && permitidas) permitidas = permitidas.concat(abasConta.filter(function(k){ return permitidas.indexOf(k)<0 && ["apps","celfunc","celrep","celrev"].indexOf(k)<0; }));   // Acesso básico + telas que a Diretoria liberou na conta (ex.: Encomendas para Elen, Agatha e Eduarda; 29/10/2026)
  if(permitidas) permitidas = permitidas.concat(telasDaPessoa(s.usuario).filter(function(k){ return permitidas.indexOf(k)<0; }));   // telas da pessoa (Diego: Tráfego pago), valem mesmo sem a lista de telas na conta; desde 07/12/2026 valem em qualquer grupo (Mariana, Agendamento: Listagens)
  if(permitidas && !soMarcus && PAPEIS_FATURAMENTO.indexOf(papel)<0) permitidas = permitidas.filter(function(k){ return ABAS_FATURAMENTO.indexOf(k)<0 || (!!abasConta && abasConta.indexOf(k)>=0); });   // Vendas e Notas fiscais: só quem tem a aba na conta (06/12/2026)
  // Acesso total SEM o RH (Marcus, 24/11/2026): Priscila (37) e Amanda de Miranda (32) não abrem nenhuma tela do setor RH (nem digitando o endereço)
  if(srv.apiAtiva() && [37, 32, 63].indexOf(Number(srv.pessoaDaConta()))>=0){ var abasRh = abasDoSetor("rh"); permitidas = (permitidas || ABAS.map(function(a){ return a[0]; })).filter(function(k){ return abasRh.indexOf(k)<0; }); }
  var abas = ABAS.filter(function(a){ return a[0]==="entradasetor" || !permitidas || permitidas.indexOf(a[0])>=0; });   // a entrada do setor (22/11/2026) é de todos; a lista de telas dentro dela já vem filtrada pelo acesso
  var aba = abaURL==="breve" && !permitidas ? "breve" : abas.some(function(a){return a[0]===abaURL;}) ? abaURL : abas[0][0];
  var entradaId = aba==="entradasetor" ? new URLSearchParams(loc.search).get("setor") : null;   // entrada do setor (22/11/2026): qual setor mostrar
  useRotaAba({aba:aba, abaURL:abaURL, breve:breveURL, estado:s, dispatch:d, caminhoDaAba:caminhoDaAba});
  useEffect(function(){ if(aba!=="melhorias") window.__ultimaTela = loc.pathname; }, [aba, loc.pathname]);   // guarda a última tela aberta: a solicitação de melhoria já vem com ela preenchida
  var titulo = aba==="breve" ? (breveURL||s.breveNome||"Em breve") : ABAS.find(function(a){return a[0]===aba;})[1];
  var onde = ondeEsta(aba);
  var entradaTitulo = aba==="entradasetor" && entradaId ? SETORES.find(function(x){ return x.id===entradaId; }) : null;   // entrada do setor: o título segue o setor aberto (?setor=), 30/11/2026
  var donoTitulo = aba==="breve" ? null : entradaTitulo || setorDaAba(aba), setorTitulo = donoTitulo ? donoTitulo.nome.replace(/\n/g, " ") : "Sorelly Admin";
  useEffect(function(){ document.title = titulo+" · "+setorTitulo; }, [titulo, setorTitulo]);   // título da aba do navegador: Tela · Setor (pedido do Marcus, 28/10/2026)
  // telas que este perfil pode abrir (as "em breve" só a supervisão vê)
  var visao = "admin";   // 23/11/2026 (Marcus): a visão separada "Marcus" acabou; ele é um setor comum do menu (id "marcus").   // três modos: Admin (a Sorelly), Marcus (sistema particular, só ele) e Pontual (admin da empresa de banho do Valdir, 06/11/2026: logo e menu próprios, nada da Sorelly)
  var gerAg = podeGerirAgend(s.usuario, s.agend);
  var pode = function(t){ if(t.aba && t.aba.indexOf("marcus")===0 && s.usuario!==16 && s.usuario!==44) return false;   /* setor Marcus: só o Marcus (16) e o Leonardo (44) */ if(t.aba==="comisbip" && !temAutorizacao("comissao_bipagem", s.usuario)) return false; if((t.aba==="agabertura" || t.aba==="agconfig") && !gerAg) return false; if(t.aba && ["cfvisao","cfdevendo","cfquitados","cfrelatorio","cffunc","cfconfig"].indexOf(t.aba)>=0 && ACESSO_COB.indexOf(s.usuario)<0) return false; if((t.aba==="ctafam" || t.aba==="ctafamp") && !temAutorizacao("financeiro_familia", s.usuario)) return false; if(t.aba && t.aba.indexOf("ff")===0 && ["ffhome","ffcontas","ffpagas","ffcasas","ffpix","ffgrupo","ffprest","ffprolab","ffrelatorio","fffaturas","ffhist","ffconfig"].indexOf(t.aba)>=0 && !temAutorizacao("financeiro_familia", s.usuario)) return false;   // Financeiro Familiar: só os sócios if(visao==="admin" && t.breve && !t.enviar) return false; if(visao==="sistema" && t.breve) return false;
    return t.breve ? !permitidas : (!permitidas || permitidas.indexOf(t.aba)>=0); };
  var setoresV = SETORES.filter(function(st){ return !ocultosConta || ocultosConta.indexOf(st.id)<0 || st.id==="inicio"; }).map(function(st){ if(st.direto) return pode(st.direto) ? st : null;
    var ars = st.areas.map(function(ar){ var ts = ar.telas.filter(pode); if(!ts.length) return null;
      var gs = ar.grupos ? ar.grupos.map(function(g){ return {titulo:g.titulo, telas:g.telas.filter(pode)}; }).filter(function(g){ return g.telas.length; }) : null;
      return Object.assign({}, ar, {telas:ts, grupos:gs}); }).filter(Boolean);
    return ars.length ? Object.assign({}, st, {areas:ars}) : null; }).filter(Boolean).filter(function(st){ return visao==="pontual" ? st.id==="pontual" : st.id!=="pontual"; }).filter(function(st){ var lig = setoresLigados(); return !lig || visao==="pontual" || st.id==="marcus" || lig.indexOf(st.id)>=0; });   // fase de subida: só os setores ligados
  definirSetoresInicio(setoresV.filter(function(st){ return st.id!=="inicio"; }));   // a página inicial mostra os mesmos setores do menu lateral
  var setoresNomes = setoresV.map(function(st){ return String(st.nome||"").replace(/\n/g, " "); });   // Coroinha (01/12/2026): os setores que a pessoa vê
  useEffect(function(){ if(s.logado) registrarVisita(s.usuario, aba); }, [aba]);   // telas visitadas recentemente (página inicial)
  var abrirTela = function(t){ navigate(t.breve ? caminhoDaAba("breve", t.nome) : caminhoDaAba(t.aba)); setMenu(false); };
  // menu em cascata (Financeiro): Contas a pagar leva junto o modo escolhido (Sorelly, Família ou Sorelly + Família)
  var abrirMenu = function(n){ if(n.modo){ try{ sessionStorage.setItem("cta_sel", n.modo); }catch(x){} window.dispatchEvent(new CustomEvent("cta-modo", {detail:n.modo})); } abrirTela({aba:n.aba, nome:n.nome, breve:n.breve}); };
  var podeMenu = function(n){ return n.perm ? String(n.perm).split(",").some(function(k){ return temAutorizacao(k, s.usuario); }) : pode({aba:n.aba, nome:n.nome, breve:n.breve}); };
  var ativoMenu = function(n){ if(n.breve) return aba==="breve" && s.breveNome===n.nome; if(n.tambem && n.tambem.indexOf(aba)>=0) return true; if(n.aba!==aba && !(n.aba && caminhoDaAba(n.aba)===window.location.pathname)) return false; if(!n.modo) return true; var m = "sorelly"; try{ m = sessionStorage.getItem("cta_modo_atual") || "sorelly"; }catch(x){} return m===n.modo; };
  var ativaTela = function(t){ return t.breve ? (aba==="breve" && s.breveNome===t.nome) : t.aba===aba; };
  var tileSetor = function(st, on){ if(st.id==="whats") return e("span",{className:"grid size-5 shrink-0 place-items-center rounded-md", style:{background:"#24180a", boxShadow:on ? "0 0 0 1.5px #E8B84B" : "inset 0 0 0 1px #E8B84B88"}}, e(LogoChat,{s:14}));
    return e("span",{className:"grid size-5 shrink-0 place-items-center rounded-md", style: on ? {background:st.cor, color:"#fff", boxShadow:"0 2px 8px "+st.cor+"55"} : {background:st.cor+"33", color:st.cor, boxShadow:"inset 0 0 0 1px "+st.cor+"55"}},
    e(Icon,{n:st.ic, s:12, peso: on ? "fill" : "duotone"})); };
  // abre a primeira tela de verdade do setor (as "em breve" ficam por último); as outras telas ficam na barra do topo
  var primeiraTela = primeiraTelaDoSetor;   // a primeira do menu do setor (Direcionar no Financeiro)
  // Entrada do setor (22/11/2026, Marcus): clicar no setor abre uma tela só com os nomes das telas; setor com uma tela só abre a tela direto
  var folhasDoMenu = function(nos){ var r = []; (nos||[]).forEach(function(n){ if(n.itens) r = r.concat(folhasDoMenu(n.itens)); else if(podeMenu(n)) r.push(n); }); return r; };
  var gruposDaEntrada = function(st){ var nos = st.menu || menuAuto(st), soltos = [], gs = [];
    nos.forEach(function(n){ if(n.itens){ var f = folhasDoMenu(n.itens); if(f.length) gs.push({titulo:n.nome, itens:f}); } else if(podeMenu(n)) soltos.push(n); });
    return (soltos.length ? [{titulo:null, itens:soltos}] : []).concat(gs); };
  var linhaSetor = function(st){ var ativo = st.direto ? ativaTela(st.direto) : (st.areas.some(function(ar){ return ar.telas.some(ativaTela); }) || entradaId===st.id);
    return e("button",{key:st.id, onClick:function(){ var t = st.direto || primeiraTela(st); setSetorAb(st.id); setAreaTopo(null);
        if(!st.direto && gruposDaEntrada(st).reduce(function(n, g){ return n+g.itens.length; }, 0)>1){ navigate(caminhoDaAba("entradasetor")+"?setor="+encodeURIComponent(st.id)); setMenu(false); return; }
        if(t) abrirTela(t); },
      className:"flex min-h-[26px] w-full items-center gap-2 rounded-md px-1.5 py-0 text-left text-[13px] leading-tight "+(soBreve(st) ? "opacity-50 grayscale " : "")+(ativo ? "bg-sidebar-accent font-medium" : "text-foreground/85 hover:bg-white/5")},   // padrao-ok: linha de 26 px na barra lateral, mais compacta, a pedido do Marcus (20/11/2026)
      tileSetor(st, ativo), e("span",{className:"min-w-0 flex-1 whitespace-pre-line"}, st.nome)); };
  var APPS_SETOR = {};   // apps de celular que ficam dentro de cada setor
  var soBreve = function(st){ var ts = st.direto ? [st.direto] : [].concat.apply([], st.areas.map(function(ar){ return ar.telas; })); return ts.length>0 && ts.every(function(t){ return t.breve; }); };
  // setor da tela aberta (para a barra do topo)
  // setor com uma tela só (Dashboard, Link de pagamento...) também tem menu e entra na faixa de telas abertas (Marcus, 26/10/2026)
  var comoSetor = function(st){ return st.direto ? Object.assign({}, st, {menu:[{nome:st.direto.nome, aba:st.direto.aba, breve:st.direto.breve}], areas:[{nome:st.nome, telas:[st.direto]}]}) : st; };
  // Coroinha "mostrar onde clicar" (09/12/2026): as telas que esta pessoa pode abrir (mesmo filtro do menu) e como abrir cada uma. A lista só é montada quando o Coroinha pede.
  registrarNavegacao({abrir:function(x){ setSetorAb(x.setorId); abrirMenu(x.no); },
    telas:function(){ var out = [];
      setoresV.forEach(function(st0){ var st = comoSetor(st0), nomeSt = String(st.nome || "").replace(/\n/g, " ");
        var anda = function(nos, trilha){ (nos || []).forEach(function(n){ if(n.itens) anda(n.itens, trilha.concat([n.nome])); else if(!n.breve && podeMenu(n)) out.push({caminho:trilha.concat([n.nome]).join(" › "), no:n, setorId:st.id}); }); };
        anda(st.menu || menuAuto(st), [nomeSt]); });
      return out; }});
  var setorAtual = (function(){ var ach = []; setoresV.map(comoSetor).forEach(function(st){ var f = null; st.areas.forEach(function(ar){ ar.telas.forEach(function(t){ if(!f && ativaTela(t)) f = {st:st, ar:ar}; }); }); if(f) ach.push(f); });
    return ach.find(function(x){ return x.st.id===setorAb; }) || ach[0] || null; })();
  // entrada do setor: a barra de cima mostra o setor (menu sem tela ativa) e o título é o nome do setor
  var entradaSt = entradaId ? setoresV.find(function(x){ return x.id===entradaId && !x.direto; }) : null;
  if(entradaSt){ setorAtual = {st:comoSetor(entradaSt), ar:{nome:entradaSt.nome}}; titulo = entradaSt.nome.replace(/\n/g," "); }
  // tela que não está em nenhum setor (ex.: Configurador, Painel dos acertos): entra na faixa de telas abertas como "Sistema"
  if(!setorAtual && aba && aba!=="breve" && (visao==="pontual")===/^pont/.test(aba)) setorAtual = {st:{id:"sistema", nome:"Sistema", ic:"grid4", cor:"#D9A63A", menu:[{nome:titulo, aba:aba}], areas:[]}, ar:{nome:"Sistema"}};
  setPlano(!!(setorAtual && setorAtual.st.id==="financeiro"));   // visual plano nas peças compartilhadas (lib/estilo-plano.js)
  var navPerg = !!(setorAtual && setorAtual.st.menu);
  // caminho no topo = o caminho REAL do menu (ex.: Financeiro / Contas / Fornecedores / Cadastro), não a organização antiga das áreas
  if(navPerg){ var achaTrilha = function(nos, pre){ for(var q = 0; q<nos.length; q++){ var no = nos[q]; if(no.itens){ var r = achaTrilha(no.itens, pre.concat([no.nome])); if(r) return r; } else if(ativoMenu(no)) return pre.concat([no.nome]); } return null; };
    var trilhaMenu = achaTrilha(setorAtual.st.menu, []); if(trilhaMenu){ onde = {setor:setorAtual.st, area:{nome:trilhaMenu.slice(0, -1).join(" / ") || setorAtual.st.nome}}; titulo = trilhaMenu[trilhaMenu.length-1]; } }   // setor com menu em texto (Financeiro): MenuSetor = menu + abas abertas + busca (components/barra-menu.js)
  var colSt = colArea && setoresV.find(function(x){return x.id===colArea.setor;}), colAr = colSt && colSt.areas[colArea.i];
  // largura da coluna pelo maior texto (tela, sistema ou título), entre 13 e 22 rem
  var colW = colAr ? 216 : 0;   // coluna estreita: os nomes longos quebram em duas linhas (ex.: "Faturamento & / contas a pagar")
  var toggleTema = function(){ document.documentElement.classList.toggle("dark"); };
  var navItem = function(key, lb, ic, on, onClick){ var cor = COR_ABA[key] || "#D9A63A";
    return e("button",{key:key, onClick:onClick,
    className:"flex h-9 w-full items-center gap-2.5 rounded-lg px-1.5 text-left text-sm "+(on?"bg-sidebar-accent font-medium text-sidebar-accent-foreground":"text-foreground/85 hover:bg-white/5 hover:text-foreground")},
    e("span",{className:"grid size-6 shrink-0 place-items-center rounded-lg", style: on ? {background:cor, color:"#fff", boxShadow:"0 2px 8px "+cor+"55"} : {background:cor+"33", color:cor, boxShadow:"inset 0 0 0 1px "+cor+"55"}},
      e(Icon,{n:ic, s:15, peso: on ? "fill" : "duotone"})), e("span",{className:"min-w-0 truncate whitespace-nowrap"}, lb)); };
  // App das funcionárias no celular: só o telefone, sem menu lateral nem cabeçalho (como o app de verdade). A diretoria tem um botão pequeno para voltar ao admin.
  if(srv.apiAtiva() && !srv.token()) return e(TelaEntrar,{onEntrou:function(u){ d({type:"LOGIN", id:u.pessoaId}); var pp = papelDe(u.pessoaId); if(pp==="montadora" || pp==="bipadora") navigate(caminhoDaAba("whats"), {replace:true}); recarregar(); }});   // montadora e bipadora começam no chat
  if(s.logado && aba==="celfunc") return e(Ctx.Provider,{value:ctxValor},
    e("div",{className:"min-h-screen bg-background"},
      !permitidas && e("button",{onClick:function(){ navigate(caminhoDaAba("visaogeral")); }, className:"fixed left-3 top-3 z-50 rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-semibold hover:bg-white/20"},"← Voltar ao admin"),
      e("main",{className:"flex flex-col gap-5 p-4 pt-12 md:p-6 md:pt-12"}, e(Outlet))),
    e(Aviso), e(AvisoGravacao), e(BloqueioSemConexao), e(AvisoSemEspaco,{on:semEspaco, liberar:liberarEspaco}), e(AvisoOutraJanela,{on:outraJanela, fechar:function(){ setOutraJanela(false); }}));
  // CONTA DE REPRESENTANTE (23/11/2026, Marcus: "100% a visão do app somente"): sem menu e sem as barras do Admin; só o app dela na tela inteira e o Sair.
  if(srv.repCodDaConta()) return e(Ctx.Provider,{value:ctxValor},
    // TRAVADO COMO APP (Marcus, 23/11/2026: "não pode quebrar para cima e para baixo"): a página não rola nem balança; só o miolo do app rola, o topo fica preso e o "Sair da conta" fica embaixo.
    e(CascaRepresentante),
    e(Aviso), e(AvisoGravacao));
  // MONTADORA (conta real ou "Atuar como" da Diretoria): só o celular, sem a estrutura do Admin (04/12/2026)
  if(s.logado && usaCelular(s.usuario, estreito)) return e(Ctx.Provider,{value:ctxValor}, e(CascaMontadora), e(Aviso,{semSucesso:true}));
  // sem entrar, só a tela de usuário e senha (a senha é ignorada no protótipo)
  // (a tela de usuário e senha saiu a pedido do Marcus, 16/10/2026: o sistema já abre aberto; a troca de pessoa é no seletor de acesso do topo)
  return e(Ctx.Provider,{value:ctxValor},
    e("aside",{className:"fixed inset-y-0 left-0 z-40 flex-col sombra-lado bg-sidebar "+(menu?"flex":recolhido?"hidden":"hidden md:flex"), style:{width:menuW}},
      // logo da Sorelly (símbolo + nome, sem o "joias"), grande e centralizada no canto de cima à esquerda
      e("div",{className:"relative flex h-16 items-center justify-center sombra-baixo px-4"},
        visao==="pontual" ? e("img",{src:"/pontual-logo.svg", alt:"Pontual", draggable:false, className:"h-12 w-auto max-w-full select-none"}) : e("img",{src:("/"||"/")+"logo-sorelly.png", alt:"Sorelly", draggable:false, className:"h-12 w-auto select-none"}),   // no modo Pontual o logo da Pontual ocupa o lugar do da Sorelly
        e("button",{title:"Recolher o menu", "aria-label":"Recolher o menu", onClick:function(){ alternarMenu(true); setMenu(false); }, className:"absolute right-2 top-2 hidden size-8 place-items-center rounded-md hover:bg-white/10 md:grid"}, e(Icon,{n:"fechar", s:15}))),
      // 16/11/2026 (Marcus): a busca saiu da barra de cima e fica aqui, logo abaixo do logo da Sorelly
      // 16/11/2026 (Marcus: "compacte"): busca, conta, Sair e situação num bloco só, em 2 linhas de 32 px (Sair e situação viraram só ícone)
      e("div",{className:"flex flex-col gap-1.5 border-b border-sidebar-border px-2 py-2"},
        e(IrPara,{larga:true, navigate:navigate, abrir:abrirMenu, pode:visao==="pontual" ? function(n){ return /^pont/.test(n.aba || "") && podeMenu(n); } : podeMenu}),   // no modo Pontual a busca só acha telas da Pontual
        e("div",{className:"flex items-center gap-1.5"}, e(ContaMenu,{esq:true, compacto:true, zoom:e(ZoomTela), onTema:toggleTema}))),   // sem o botão de situação (Disponível) para ninguém: online já é disponível (Marcus, 21/11/2026)
      // 13/11/2026 (Marcus): o seletor Admin / Marcus / Pontual saiu do alto do menu. O Pontual foi tirado e o Marcus virou um setor logo abaixo de Diretoria.
      // 13/11/2026 (Marcus): o nome com o nível de acesso, o Sair e a situação (Disponível) saíram da barra de cima e ficam num bloquinho aqui, entre a logo e o GERAL
      e("nav",{className:"flex min-h-0 flex-1 flex-col gap-0 overflow-y-auto px-2 pb-2 pt-1.5"},
        GRUPOS_SIDEBAR.map(function(g){ var lst = setoresV.filter(function(st){ return (st.grupo||"setor")===g[0]; }); if(!lst.length) return null;
          lst = lst.filter(function(st){ return !soBreve(st); }).concat(lst.filter(soBreve));
          // título do grupo vira botão de abrir e fechar (Marcus, 20/11/2026; antes, 02/11/2026, era só um rótulo). Fechado mostra só a tela aberta, se ela for do grupo.
          var fechado = !!gruposFechados[g[0]], visiveis = fechado ? lst.filter(function(st){ return st.direto ? ativaTela(st.direto) : st.areas.some(function(ar){ return ar.telas.some(ativaTela); }); }) : lst;
          return e("div",{key:g[0], className:"flex flex-col gap-px"},
            e("button",{type:"button", onClick:function(){ alternaGrupo(g[0]); }, "aria-expanded":!fechado, title:fechado ? "Abrir "+g[1] : "Fechar "+g[1],
              className:"mt-1 flex h-[22px] w-full items-center justify-between rounded-md bg-white/5 px-2 text-[11px] font-bold uppercase tracking-wider text-foreground hover:bg-white/10 first:mt-0"},   // padrao-ok: título de grupo de 22 px na barra lateral (20/11/2026)
              e("span",null, g[1]+(fechado ? " · "+lst.length : "")), e(Icon,{n:fechado ? "chevron" : "chevrondown", s:11})),
            visiveis.map(linhaSetor),
            ); }),
        !permitidas && visao!=="pontual" && e("div",{className:"my-2 border-t border-sidebar-border"}),
        !permitidas && visao!=="pontual" && SETORES_BAIXO.filter(function(st){ var lig = setoresLigados(); return pode(st.direto) && (!lig || lig.indexOf(st.id)>=0); }).map(linhaSetor),
        visao!=="pontual" && urlAdminAntigo() && papel!=="basico" && (!srv.apiAtiva() || srv.ehAdmin()) && e("a",{href:urlAdminAntigo(), target:"_blank", rel:"noreferrer", className:"mt-2 flex h-9 items-center gap-2 rounded-lg bg-white/10 px-3 text-sm font-semibold hover:bg-white/15"}, "↗ Admin antigo"),
        e("p",{className:(permitidas ? "mt-auto " : "mt-2 ")+"px-2.5 text-xs text-muted-foreground"},"Acesso de "+String(nomeDe(s.usuario)||"").trim().split(/ +/).slice(0, 2).join(" ")+(papel==="representante" ? "" : " · "+PAPEL_LB[papel])))),
    menu && e("div",{className:"fixed inset-0 z-30 bg-black/60 md:hidden", onClick:function(){setMenu(false);}}),
    !recolhido && e("div",{onMouseDown:arrastarMenu, title:"Arraste para aumentar ou diminuir o menu", "aria-label":"Mudar a largura do menu",
      className:"group fixed inset-y-0 z-50 hidden w-2 cursor-col-resize md:block", style:{left:menuW-4}},
      e("div",{className:"mx-auto h-full w-0.5 transition-colors "+(arrastando ? "bg-primary" : "group-hover:bg-primary/70")})),
    e("div",{className:(arrastando ? "" : "transition-[margin] duration-200 ")+(recolhido ? "md:ml-0" : "md:ml-[var(--mw)]"), style:{"--mw":menuW+"px"}},
      // 16/11/2026 (Marcus): setor com menu (as 2 linhas: telas abertas + menu) NÃO tem mais a linha de cima (Voltar, nome do setor, busca). No computador, com o menu lateral aberto, ela some; só sobra o botão do menu no celular ou com o menu recolhido.
      // 17/12/2026 (Leonardo, celular esquentando): o desfoque de fundo das barras fixas só no computador (md:). No celular ele refazia o desfoque a cada rolagem; lá a barra fica com fundo cheio.
      e("header",{className:"sticky top-0 z-30 flex h-9 items-center gap-2 bg-background px-3 md:bg-background/80 md:backdrop-blur md:px-4"+(navPerg && !recolhido ? " md:hidden" : "")},
        e("button",{className:"grid size-7 place-items-center rounded-lg hover:bg-muted/50 "+(recolhido ? "" : "md:hidden"), "aria-label":"Menu", title:recolhido ? "Abrir o menu" : "Menu", onClick:function(){ if(recolhido) alternarMenu(false); else setMenu(!menu); }}, e(Icon,{n:"menu"})),
        !navPerg && window.history.state && window.history.state.idx>0 && e("button",{type:"button", title:"Voltar para a tela anterior", "aria-label":"Voltar para a tela anterior", onClick:function(){ navigate(-1); }, className:"flex h-7 shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 text-[11px] font-bold hover:bg-white/20"}, e(Icon,{n:"chevron", s:12, className:"rotate-180"}), "Voltar"),
        setorAtual && !navPerg ? e("div",{className:"min-w-0 flex-1"}, e(BarraCascata,{menu:setorAtual.st.menu || menuAuto(setorAtual.st), cor:setorAtual.st.cor, pode:podeMenu, ativo:ativoMenu, abrir:abrirMenu})) : e("span",{className:"flex min-w-0 flex-1 items-center gap-2.5 text-sm whitespace-nowrap"},
          // ao lado do ícone fica o NOME DO SETOR (ex.: "Financeiro"), sempre o mesmo não importa a tela aberta; a tela atual aparece como aba, não aqui (Marcus, 26/10/2026)
          e("span",{className:"truncate"}, navPerg ? "" : titulo)),
        e("span",{className:"hidden whitespace-nowrap text-sm text-muted-foreground "+(colAr ? "min-[2200px]:inline" : "min-[1800px]:inline")}, new Date().toLocaleDateString("pt-BR",{weekday:"long", day:"numeric", month:"long"})),
        !navPerg && e(BotaoCoroinha,{contexto:{setor:setorAtual ? setorAtual.st.nome.replace("\n"," ") : "", tela:titulo || "", setores:setoresNomes}, nome:nomeDe(s.usuario)}),   // Coroinha (01/12/2026): tela sem faixa de abas = no canto direito da barra de cima
        // 13/11/2026 (Marcus): os botões "App representante" e "App das funcionárias" saíram da barra de cima, para todo mundo (a tela Apps continua só para quem já a via no menu)

        // 16/11/2026 (Marcus): a busca e o cronômetro do Progresso foram para o menu lateral, abaixo do logo
        // 13/11/2026 (Marcus): saíram da barra de cima o botão do SorellyChat e o sino de avisos (limpar o topo)
        ),
      navPerg && e(MenuSetor,{topo:recolhido ? "top-9" : "top-9 md:top-0", menu:setorAtual.st.menu, semAbas:false, visao:visao, setor:setorAtual.st.nome.replace("\n"," "), cor:setorAtual.st.cor, pode:podeMenu, ativo:ativoMenu, abrir:abrirMenu,
        nome:nomeDe(s.usuario), ajuda:{setores:setoresNomes}}),   // Coroinha (01/12/2026): nome da pessoa e setores que ela vê
      setorAtual && !navPerg && (APPS_SETOR[setorAtual.st.id]||[]).length>0 && e("div",{className:"z-20 flex gap-x-3 gap-y-1.5 sombra-baixo bg-background px-3 md:bg-background/95 md:backdrop-blur md:px-5 "+"sticky top-9 items-center py-1.5"},
        false && botoesAgrupados(setorAtual.st.areas, function(ar, i){ var ativa = ar===setorAtual.ar || ar.nome===setorAtual.ar.nome, unica = ar.telas.length===1 ? ar.telas[0] : null, cc = ar.cor || COR_AREA[ar.nome] || setorAtual.st.cor;
          return e("button",{key:i, onClick:function(ev){ if(unica){ abrirTela(unica); setAreaTopo(null); return; } var r = ev.currentTarget.getBoundingClientRect(); setAreaTopo(areaTopo && areaTopo.i===i ? null : {i:i, x:r.left, y:r.bottom+4}); },
            style:{background:"linear-gradient(135deg,"+cc+(ativa ? "66" : "33")+","+cc+(ativa ? "26" : "0d")+")", boxShadow:"inset 0 0 0 1px "+cc+(ativa ? "bb" : "55")},
            className:(ar.grupo ? "flex h-9 shrink-0 items-center justify-center gap-1 whitespace-pre-line rounded-md px-2.5 text-center text-[11.5px] leading-[1.15] " : "flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 text-[13.5px] ")+"leading-tight transition hover:brightness-125 "+(ativa ? "font-bold text-white" : "text-foreground/90")},
            ar.grupo ? ar.nome : ar.nome.replace(/\n/g," "), !unica && e(Icon,{n:"chevrondown", s:11, className:"opacity-60"})); }, setorAtual.st.cor),
        (APPS_SETOR[setorAtual.st.id]||[]).map(function(k){ var ap = APPS_TOPO.find(function(x){ return x[0]===k; }); if(!ap) return null;
          return e("button",{key:k, onClick:function(){ navigate(caminhoDaAba(k)); }, title:ap[1], className:"flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11.5px] font-bold", style:{background:ap[3]+"26", color:ap[3], boxShadow:"inset 0 0 0 1px "+ap[3]+"55"}}, e(Icon,{n:ap[2], s:12, peso:"fill"}), ap[1]); }),
        null),   // o total de revendedoras fica só na Visão geral e na Base de revendedoras (Cadastro); saiu da barra de cima a pedido do Marcus (19/10/2026)
      setorAtual && areaTopo && (function(){ var ar = setorAtual.st.areas[areaTopo.i]; if(!ar) return null;
        var itens = ar.grupos && ar.grupos.length>1 ? [].concat.apply([], ar.grupos.map(function(g){ return [{titulo:g.titulo}].concat(g.telas.map(function(t){ return {t:t}; })); })) : ar.telas.map(function(t){ return {t:t}; });
        return e("div",{className:"fixed inset-0 z-40", onClick:function(){ setAreaTopo(null); }},
          e("div",{className:"absolute max-h-[70vh] w-80 overflow-y-auto rounded-2xl border bg-card p-2 shadow-2xl", style:{left:Math.min(areaTopo.x, window.innerWidth-340), top:areaTopo.y, borderColor:setorAtual.st.cor+"66", boxShadow:"0 18px 40px -12px rgba(0,0,0,.6), 0 0 0 1px "+setorAtual.st.cor+"22"}, onClick:function(ev){ ev.stopPropagation(); }},
            e("p",{className:"mb-1 flex items-center gap-2 border-b border-border px-2.5 pb-2 pt-1 text-[11px] font-extrabold uppercase tracking-[.14em]", style:{color:setorAtual.st.cor}}, e("span",{className:"size-2 rounded-full", style:{background:setorAtual.st.cor}}), ar.nome.replace(/\n/g," ")),
            itens.map(function(x, k){ if(x.titulo) return e("p",{key:"g"+k, className:"px-2.5 pb-0.5 pt-2 text-[10.5px] font-bold uppercase tracking-wider", style:{color:setorAtual.st.cor}}, x.titulo.replace(/\n/g," "));
              var t = x.t, on = ativaTela(t);
              return e("button",{key:t.nome+k, onClick:function(){ abrirTela(t); setAreaTopo(null); }, className:"flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 py-1 text-left text-[13px] leading-tight "+(t.breve ? "opacity-55 " : "")+(on ? "bg-primary/15 font-semibold text-primary" : "hover:bg-white/5")},
                t.ic ? e("span",{className:"grid size-6 shrink-0 place-items-center rounded-md", style:{background:t.icCor+"26", color:t.icCor, boxShadow:"inset 0 0 0 1px "+t.icCor+"55"}}, e(Icon,{n:t.ic, s:13, peso:"fill"})) : e(MarcaTela,{t:t}), e("span",{className:"min-w-0 flex-1"}, t.nome.replace(/\n/g," "))); }))); })(),
      e("main",{className:"flex flex-col gap-5 p-4 md:p-6"}, e(Outlet,{context: aba==="entradasetor" ? {entrada: entradaSt ? {nome:entradaSt.nome.replace(/\n/g," "), cor:entradaSt.cor, grupos:gruposDaEntrada(entradaSt), abrir:abrirMenu} : null} : aba==="linkconf" ? {abasPermitidas:abas.map(function(a){ return a[0]; })} : undefined}))),   // linkconf (19/12/2026): a Conferência de links precisa saber se a pessoa abre o Financeiro
    e(Aviso), e(AvisoGravacao), e(BloqueioSemConexao), e(AvisoSemEspaco,{on:semEspaco, liberar:liberarEspaco}), e(AvisoOutraJanela,{on:outraJanela, fechar:function(){ setOutraJanela(false); }}), e(BuscaTela),
    visao!=="pontual" && chatBotao && aba!=="whats" && aba!=="apps" && e(ChatMini,{eu:euChat, direcao:ehDirecao(s.usuario), abrirCompleto:function(){ navigate(caminhoDaAba("whats")); setColArea(null); }}),
    visao!=="pontual" && e(ChatGlobal,{eu:euChat, abrir:function(){ if(aba!=="whats") efem({mini:true}); }}),
    // o aviso "pagamento para conferir" (components/aviso-pagamentos.js) está desligado a pedido do Marcus (14/10/2026); religar quando o assunto voltar
    visao!=="pontual" && e(AvisoMelhorias,{abrirMelhorias:function(){ navigate(caminhoDaAba("melhorias")); setColArea(null); }}),   // resposta nova nas Melhorias (02/11/2026)
    visao!=="pontual" && e(NovaVendaAlerta,{abrir:function(){ navigate(caminhoDaAba("direcionar")); setColArea(null); }}),
    DIRETORIA.some(function(x){ return x.id===s.usuario; }) && e(React.Suspense,{fallback:null}, e(AutoProducao,null)), visao!=="pontual" && e(AvisoAlertas,{abrirAtendimento:function(id){ d({type:"INT_SEL", id:id}); navigate(caminhoDaAba("intcalc")); setColArea(null); }, abrirTela:function(aba){ navigate(caminhoDaAba(aba)); setColArea(null); }}));
}

export default App;
