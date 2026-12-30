// Sorelly Admin · montagem — lib/sync-modulos.js
// Mantém os módulos escolhidos iguais no servidor (tabela estado_modulo): a cada 20 s busca o que mudou e, 1 s depois de mexer, envia só as chaves que mudaram.
// Só funciona com servidor ligado e pessoa logada (lib/api.js). Módulo ainda vazio no servidor: o que está no navegador de quem abrir primeiro sobe como ponto de partida.
// Quais módulos: variável VITE_MODULOS_SERVIDOR (ex.: "rh,cf") ou, para testar, localStorage "sorelly_modulos". Por padrão todos (cada pessoa só recebe os que o servidor libera para o setor dela).
import { apiAtiva, chamar, token, repCodDaConta } from "@/apps/montagem/lib/api";
import { inadFatia } from "@/apps/montagem/domain/inadimplencia";
import { manterAnexoNaoEnviado } from "@/apps/montagem/domain/anexo-nao-enviado";
import { useEffect, useRef } from "@/shared/react";
import { diff as diffGeral, aplicar as aplicarGeral, numerosLivres } from "@/apps/montagem/lib/estado-patch";
import { LISTAS, CITADAS, listaProtegida, diffLista, aplicarLista, novoUid, trocaNoOp, juntaMapa } from "@/apps/montagem/lib/lista-segura";
import { abaVisivel, aoVoltarParaAba } from "@/apps/montagem/lib/aba-visivel";

// todos os módulos que têm estado próprio; o servidor devolve 403 para os que a pessoa não pode abrir (ignorado em silêncio)
var PADRAO = ["nav", "rh", "eq", "cf", "ff", "ce", "pf", "cp", "px", "lp", "agend", "av", "cl", "ind", "pk", "pr", "ex", "er", "cpc", "mk", "tp", "fc", "gr", "revdia", "fatdia", "fd", "inicio", "chathor", "ri", "pfmes", "sc", "mel", "kn", "rhsol", "lst", "es", "pag", "int", "aci", "rpo", "rpf", "fx", "inad", "mod", "rc", "jp", "mr", "sg", "cpe", "dpc", "comis", "mav"];   // mav = montagens avulsas da montadora (10/12/2026)   // comis = comissões das representantes (23/11/2026): percentuais, datas, gasolina, km e os pagamentos lançados pelo Financeiro; antes ficava só no navegador de quem lançou   // cpe = Contas a pagar (baixas, CNPJ trocado, marca Empresa/Família, contas à mão) e dpc = configuração do Direcionar (contas fixas das representantes, regras, valor fora do normal): passaram a ficar no servidor em 18/11/2026; antes cada pessoa só via o que ela mesma lançava   // jp = Pagamento em joias (17/11/2026)   // es = Estoque Sorelly (Financeiro; 09/11/2026: passou a ficar no servidor, antes só no navegador)  // fx = Fiscal (notas de entrada, saídas, contas por CNPJ): passou a ficar no servidor em 09/11/2026   // cpe = Contas a pagar (baixas, CNPJ trocado, marca Empresa/Família, contas à mão) e dpc = configuração do Direcionar (contas fixas das representantes, regras, valor fora do normal): passaram a ficar no servidor em 18/11/2026; antes cada pessoa só via o que ela mesma lançava   // jp = Pagamento em joias (17/11/2026)   // es = Estoque Sorelly (Financeiro; 09/11/2026: passou a ficar no servidor, antes só no navegador)  // fx = Fiscal (notas de entrada, saídas, contas por CNPJ): passou a ficar no servidor em 09/11/2026
// módulos que não têm objeto próprio no estado: a fatia é montada com chaves de primeiro nível (ri = revendedoras do atendimento interno, s.revInternas)
var ESPELHO = {lst:["listagens", "kits"], ri:["revInternas", "comissaoFunc"], sc:["saldosContas"], rc:["prataRev"], fd:["faturamentoDiario", "contasPagasDiario", "fatHoje", "fechaMes", "metaMensal", "contasPagar", "contasPagarEm", "metaPct", "contasPrevDia", "restanteDia", "carregarDia", "carregarInicio"]};   // contasPrevDia = total de contas do mês como estava em cada dia (Marcus, 23/11/2026). fd = faturamento e contas pagas por dia (lançados pela equipe do Financeiro; corte do admin antigo, 29/10/2026)
// pag = pedidos de conta (09/11/2026, Marcus: "não é só o Lucas, é todo o Financeiro"): uma chave por pedido, assim duas pessoas mexendo ao mesmo tempo não apagam uma a outra.
// lf_<id> = lançamento do Controle de pagamentos (s.lancFin: atendimento interno, representante, cobrança); dp_<id> = pedido da fila do Direcionar (s.dp.pix). Pedidos de teste (demo) nunca sobem.
// Pedido apagado vai como null (empurrar), e quem recebe null tira o pedido (reducer SYNC_MODULO "pag").
function fatiaPag(s){ var o = {}; (s.lancFin||[]).forEach(function(x){ if(x && x.id && !x.demo) o["lf_"+x.id] = x; }); ((s.dp && s.dp.pix)||[]).forEach(function(x){ if(x && x.id && !x.demo && (x.internoId || x.pid)) o["dp_"+x.id] = x; }); ((s.dp && s.dp.kits)||[]).forEach(function(x){ if(x && x.id && x.internoId) o["kp_"+x.id] = x; }); return o; }   // pedido de verdade tem internoId (atendimento interno) ou pid (pagamento da representante); os de teste não têm
// int = atendimentos do Atendimento interno (10/11/2026, Marcus: "a menina está atendendo e no meu não aparece"): uma chave por atendimento (i_<id>), só dos últimos 3 dias e sem os de demonstração.
// Quem tira o atendimento da lista (INT_REMOVER) apaga para todos; atendimento que só ficou velho demais NÃO é apagado do servidor (confere pelo id em s.internos).
// aci = registros de acerto do atendimento interno (10/11/2026, Marcus: "porque não gerou o consolidado também?"): o Consolidado Sorelly lê internos (int), pagamentos (pag) e o registro do acerto (vendas, comissão, brinde, peças, assinatura). Uma chave por acerto (a_<id>), só os reais de 09/11 em diante.
// cpe: o histórico não tinha id em cada linha; aqui cada linha ganha um id fixo (pela hora, ação e conta) para o servidor gravar linha por linha e duas pessoas não se apagarem
var idHist = function(x){ return "h"+(x.ts||0)+"-"+String(x.acao||"").length+"-"+String(x.chave||"").slice(-12); };
function fatiaCpe(s){ if(!s.cpe) return undefined; var h = s.cpe.hist; if(!Array.isArray(h) || h.every(function(x){ return x && x.id; })) return s.cpe; return Object.assign({}, s.cpe, {hist:h.map(function(x){ return x && !x.id ? Object.assign({id:idHist(x)}, x) : x; })}); }
// dpc: só a CONFIGURAÇÃO do Direcionar (a fila de pedidos segue no módulo pag)
var CHAVES_DPC = ["contasRep", "contasRepExtra", "regras", "limiteAlto", "limite3000", "maqV", "auto", "autoHist", "ca2"];   // ca2 = Contas Automáticas 2.0 (07/12/2026)
function fatiaDpc(s){ if(!s.dp) return undefined; var o = {}; CHAVES_DPC.forEach(function(k){ if(s.dp[k]!==undefined) o[k] = s.dp[k]; }); return o; }
// 25/11/2026 (Nickolas, "Sem espaço para salvar neste navegador"): sobem TODOS os acertos de verdade (antes só os do atendimento interno de 09/11 em diante).
// Os antigos e os de representante estavam só nos navegadores; agora ficam no banco, juntos no Consolidado. Demonstração nunca sobe.
// 02/12/2026 (Leonardo): o acerto que veio do APP da representante (origem "app", montado de s.rpf) já mora no banco (módulo rpf) e NÃO sobe de novo no aci.
// Ele trazia as fotos e assinaturas (~20 MB): o envio do aci passou do limite (413) desde 01/12 11h17 e os acertos do atendimento interno pararam de chegar ao banco.
function fatiaAci(s){ var o = {}; (s.acertosConsignado||[]).forEach(function(x){ if(x && x.id && !x.demo && x.origem!=="app") o["a_"+x.id] = x; }); return o; }
// 14/12/2026 (Marcus, Ana Claudia: "alteração em atendimento antigo não grava"): o corte dos 3 dias vale só para COMEÇAR a subir um atendimento. O que o servidor JÁ TEM neste módulo
// (conhecidas = SNAPS.int) continua sincronizado em qualquer data. Antes a mudança ia só para o módulo nav, e na abertura seguinte a cópia velha do int voltava por cima e desfazia tudo.
function fatiaInt(s){ var o = {}, corte = new Date(Date.now()-2*86400000).toISOString().slice(0, 10), conhecidas = (SNAPS && SNAPS.int) || {}; (s.internos||[]).forEach(function(x){ if(x && x.id && !x.demo && !x.demoHoje && ((x.data && x.data>=corte) || conhecidas["i_"+x.id]!==undefined)) o["i_"+x.id] = x; }); return o; }
// fc = Fotos de catálogo (10/11/2026, 17 mil códigos): uma chave por código (c_<código>) e m = histórico/categorias/semeado. Assim duas pessoas marcando códigos diferentes não se apagam, e cada clique envia só o código mexido.
// A lista de 17 mil é montada uma vez por versão do s.fc (cache pela identidade do objeto), senão cada tecla digitada em qualquer tela refaria tudo.
var CACHE_FC = new WeakMap(), SIG_FC = new WeakMap(), N_FC = 0;
function fatiaFc(s){
  if(!s.fc) return {}; var c = CACHE_FC.get(s.fc); if(c) return c;
  var o = {m:{historico:s.fc.historico||[], categorias:s.fc.categorias||[], semeado:!!s.fc.semeado}}; (s.fc.codigos||[]).forEach(function(x){ if(x && x.cod) o["c_"+x.cod] = x; });
  CACHE_FC.set(s.fc, o); return o;
}
// inad = setor de Inadimplência (11/11/2026, cerca de 3 mil registros): d_ dívida, p_ pagamento, n_ Serasa, k_ kit em atraso, m = configuração. A fatia vem pronta (com cache) de domain/inadimplencia.js.
var SIG_IN = new WeakMap(), N_IN = 0;
function sigInad(s){ if(!s.inad) return ""; var i = SIG_IN.get(s.inad); if(i===undefined){ i = ++N_IN; SIG_IN.set(s.inad, i); } return "inad#"+i; }
function sigFc(s){ if(!s.fc) return ""; var i = SIG_FC.get(s.fc); if(i===undefined){ i = ++N_FC; SIG_FC.set(s.fc, i); } return "fc#"+i; }
// MÓDULO "nav" (25/11/2026, Nickolas: "sempre banco de dados, nunca no navegador"): TUDO o que ainda não tinha módulo e ficava só no navegador
// (atendimentos antigos, perfis, alertas, regras do consignado, formas de pagamento, autorizações, rotina, folders, cfg...). Uma chave do banco por chave do estado.
// Ficam de fora: o que já tem módulo próprio, o estado da TELA (aba aberta, usuário...) e o que é do aparelho/da pessoa (FORA_DO_NAV, vai para as preferências na fase 4).
var TELA = ["aba", "celular", "telaCel", "abertas", "kitAberto", "filtroReg", "aviso", "intAbas", "intSel", "visao", "logado", "usuario"];
var FORA_DO_NAV = ["dp", "visaoMenu", "bipadora", "filaNivel", "filaSimulada", "breveNome", "confBip", "errosBipagem"];   // dp: a fila vai por "pag" e a configuração por "dpc"
var OUTRAS = null, NAV_KEYS = [];
function chavesDeOutros(){ if(!OUTRAS){ OUTRAS = {}; PADRAO.forEach(function(c){ if(c==="nav") return; (ESPELHO[c] || [c]).forEach(function(k){ OUTRAS[k] = 1; }); }); ["lancFin", "acertosConsignado", "internosSrv"].forEach(function(k){ OUTRAS[k] = 1; }); } return OUTRAS; }
function fatiaNav(s){ var o = {}, fora = chavesDeOutros(); Object.keys(s || {}).forEach(function(k){ var v = s[k]; if(fora[k] || TELA.indexOf(k)>=0 || FORA_DO_NAV.indexOf(k)>=0 || v===undefined || typeof v==="function") return; o[k] = v; }); NAV_KEYS = Object.keys(o); return o; }
// primeira leitura do "nav" neste navegador: o que o banco tem vale, MAS item de lista (com id) que só existe aqui é mantido e sobe (nada criado aqui depois da cópia de segurança se perde)
function juntaPrimeira(srv, local){
  if(!Array.isArray(srv) || !Array.isArray(local) || !local.some(function(x){ return x && x.id!==undefined; })) return srv;
  var ids = {}; srv.forEach(function(x){ if(x && x.id!==undefined) ids[String(x.id)] = 1; });
  var so = local.filter(function(x){ return x && x.id!==undefined && !ids[String(x.id)]; });
  return so.length ? srv.concat(so) : srv;
}
var fatia = function(s, c){ if(c==="nav") return fatiaNav(s); if(c==="cpe") return fatiaCpe(s); if(c==="dpc") return fatiaDpc(s); if(c==="fc") return fatiaFc(s); if(c==="inad") return inadFatia(s.inad); if(c==="aci") return fatiaAci(s); if(c==="int") return fatiaInt(s); if(c==="pag") return fatiaPag(s); if(!ESPELHO[c]) return s[c]; var o = {}; ESPELHO[c].forEach(function(k){ if(s[k]!==undefined) o[k] = s[k]; }); return o; };
function modulosLigados(){
  var t = ""; try { t = localStorage.getItem("sorelly_modulos") || ""; } catch(x){}
  if(!t) t = String((process.env.NEXT_PUBLIC_MODULOS_SERVIDOR) || "");
  var l = t.split(",").map(function(x){ return x.trim(); }).filter(Boolean);
  // Indicações ao vivo (19/11/2026): com servidor e login, s.ind vem de /api/indicacoes/estado (app + banco, lib/indicacoes-servidor.js); a cópia de 17/11 no módulo "ind" não sincroniza mais
  return (l.length ? l : PADRAO).filter(function(c){ return c!=="ind"; });
}
// O SERVIDOR SEMPRE MANDA (Leonardo, 06/11/2026): todo perfil, inclusive a Diretoria, sincroniza assim que entra.
// Acabou a escolha "Este navegador manda / Do servidor" da Diretoria, que pausava tudo até alguém escolher (e escondia os registros do app da representante).
// A marca antiga dessa escolha sai do navegador ao carregar.
try { localStorage.removeItem("sorelly_sync_modo"); } catch(x){}
// GRAVAÇÃO POR DIFERENÇA (11/11/2026, lib/estado-patch.js): a tela manda só o que mudou e o servidor aplica no que está guardado.
// Fica de fora quem já grava um registro por chave (fc, inad, pag, int, aci) e os módulos por item do app (rpo, rpf): esses seguem mandando as chaves.
// LISTAS FINANCEIRAS (23/12/2026, lib/lista-segura.js): pagamentos, pedidos, maquininha e Família vão item a item, com a impressão do que esta tela leu. As outras chaves seguem como eram.
var UIDS = {};   // {módulo.chave: {número: código}}: item criado aqui e ainda não visto na resposta do servidor; o reenvio usa o mesmo código e não repete o lançamento
function memoDe(c, k){ var n = c+"."+k; return UIDS[n] || (UIDS[n] = {}); }
function diff(base, atual, c, k){ return c && listaProtegida(c, k) ? diffLista(base, atual, memoDe(c, k)) : diffGeral(base, atual); }
function aplicar(valor, op, c, k){ return c && listaProtegida(c, k) && op && op.$a ? aplicarLista(valor, op).lista : aplicarGeral(valor, op); }
// NÚMERO TROCADO (23/12/2026): duas telas criaram um pedido (ou fornecedor) com o mesmo número e o desta tela recebeu outro. O que ela ainda não mandou e aponta para ele passa a apontar para o número novo.
function mapaDaLeitura(c, conteudo, snaps, local){ var mapa = {}; (CITADAS[c] || []).forEach(function(k){ if(!Array.isArray(conteudo[k]) || snaps[k]===undefined || json(local[k])===snaps[k]) return;
  try { var op = trocaNoOp(k, diff(JSON.parse(snaps[k]), JSON.parse(json(local[k])), c, k), mapa), mp = op ? aplicarLista(conteudo[k], op).mapa : {}; if(Object.keys(mp).length) mapa[k] = mp; } catch(x){} }); return mapa; }
function trocaPendentes(c, snaps, local, mapa, pular, novas){ if(!Object.keys(mapa).length) return; Object.keys(local).forEach(function(k){ if(k in pular || snaps[k]===undefined) return; var lj = json(local[k]); if(lj===undefined || lj===snaps[k]) return;
  try { var b = JSON.parse(snaps[k]), op = diff(b, JSON.parse(lj), c, k), op2 = trocaNoOp(k, op, mapa); if(op && json(op)!==json(op2)) novas[k] = aplicar(b, op2, c, k); } catch(x){} }); }
// O QUE NÃO FOI GRAVADO fica na tela até a pessoa fechar (components/aviso-gravacao.js). O aviso comum some em 3 segundos.
var RECUSAS = [], OUVE_GRAV = [], NOME_LISTA = {lancamentos:"Pagamento", pagamentos:"Pagamento", pedidos:"Pedido", mqPassadas:"Cartão", mqBaixas:"Baixa da maquininha", fornecedores:"Fornecedor", pix:"Pix da família", repasses:"Repasse", dividas:"Dívida"};
var NOME_CAMPO = {valor:"valor", total:"total", data:"data", conta:"conta", revendedora:"revendedora", rev:"revendedora", numero:"número", nome:"nome", conferido:"conferência", obs:"observação", parcelas:"parcelas", cnpj:"CNPJ", nfNum:"nota", band:"bandeira", parc:"parcela", maq:"maquininha", arqNome:"comprovante", retirado:"retirada", alocs:"pedido do pagamento", divId:"dívida", descricao:"descrição"};
function avisaGravacao(){ OUVE_GRAV.slice().forEach(function(f){ try { f(); } catch(x){} }); }
function ouvirGravacao(f){ OUVE_GRAV.push(f); return function(){ OUVE_GRAV = OUVE_GRAV.filter(function(x){ return x!==f; }); }; }
function textoDaRecusa(k, op, id, motivo){
  var a = (op && op.$a) || {}, i = (a.u || []).findIndex(function(x){ return x && x.id===id; }), x = i>=0 ? a.u[i] : null, g = x && a.s && a.s.b[i], quem = x ? (x.revendedora || x.rev || x.nome || x.numero || x.titulo || x.descricao || "") : "", v = x ? (x.valor!==undefined ? x.valor : x.total) : undefined;
  var brl = function(n){ return Number(n).toLocaleString("pt-BR", {style:"currency", currency:"BRL"}); }, dt = function(d){ return /^\d{4}-\d\d-\d\d$/.test(d) ? d.split("-").reverse().join("/") : String(d); };
  var campos = g && g.c ? Object.keys(g.c).filter(function(f){ return NOME_CAMPO[f]; }).map(function(f){ var z = x[f]; return NOME_CAMPO[f]+(f==="valor" || f==="total" ? " "+brl(z) : f==="conferido" || f==="retirado" ? (z ? " feita" : " desfeita") : typeof z==="string" && z ? " "+dt(z) : ""); }) : [];
  return {titulo:[NOME_LISTA[k] || k, quem, v!==undefined ? brl(v) : "", x && x.data ? dt(x.data) : ""].filter(Boolean).join(" · "), fez:x ? (campos.length ? "Você mudou: "+campos.join(", ") : g && !g.c ? "Você criou" : "Você alterou") : "Você excluiu"+(id!=null ? " (número "+id+")" : ""), motivo:motivo}; }
function guardaRecusas(c, patches, r){
  var l = (r.recusas || []).map(function(x){ return textoDaRecusa(x.lista, patches[x.lista], x.id, x.motivo); });
  if(r.recusada && !l.length) l = [{titulo:c==="ff" ? "Financeiro da família" : "Negociações", fez:"Sua última alteração", motivo:"a página estava desatualizada"}];
  var novas = l.filter(function(x){ return !RECUSAS.some(function(y){ return y.titulo===x.titulo && y.fez===x.fez; }); });   // a mesma recusa vista na leitura e na resposta aparece uma vez
  if(novas.length){ RECUSAS = RECUSAS.concat(novas.map(function(x){ return Object.assign({em:Date.now()}, x); })).slice(-20); avisaGravacao(); } return l.length; }
// A LEITURA CHEGOU ANTES DO ENVIO (23/12/2026): outra pessoa mudou o mesmo item e a edição daqui não entra. Antes ela sumia da tela sem aviso. O que está em voo fica de fora: quem responde por ele é o servidor.
function recusasDaJuncao(c, k, op, rel, emVoo, lj){
  var l = rel.recusados.filter(function(x){ return !x.auto; }), as = ACOES[c] || []; if(!l.length || (as.length && as.every(function(x){ return x.indexOf("automático")===0; }))) return;
  var presas = null; if(emVoo!==undefined && lj!==undefined){ var o = null; try { o = diffLista(JSON.parse(emVoo), JSON.parse(lj), memoDe(c, k)); } catch(x){} var a = (o && o.$a) || {}, meus = (a.u || []).map(function(x){ return x.id; }).concat(a.r || []); presas = l.filter(function(x){ return meus.indexOf(x.id)<0; }); l = l.filter(function(x){ return meus.indexOf(x.id)>=0; }); }
  var pt = {}, para = function(z){ return {recusas:z.map(function(x){ return {lista:k, id:x.id, motivo:x.motivo}; })}; }; pt[k] = op; if(l.length) guardaRecusas(c, pt, para(l));
  return presas && presas.length ? {patches:pt, r:para(presas)} : null; }   // presas = do que está em voo: aparecem se o envio não chegar ao servidor
// a pessoa lançou algo nesta tela há menos de 1 minuto: ao receber o que os outros lançaram, a tela refaz a conta das parcelas (domain/pf.js, recalcularPf). Só olha ação da pessoa: a conta automática não se repete sozinha
function fezAgora(c, m){ return c==="pf" && (dePessoa(c) || Date.now()-(m.fezEm || 0)<60000); }
function dePessoa(c){ return (ACOES[c] || []).some(function(x){ return x.indexOf("automático")!==0; }); }
// {recusas:[{titulo, fez, motivo, em}], falhas:[{modulo, msg, perm}]}
function situacaoGravacao(){ var mods = (VIVO && VIVO.mods) || {}; return {recusas:RECUSAS, falhas:Object.keys(LISTAS).filter(function(c){ var m = mods[c]; return m && m.erroEnvio && (m.erroEnvio.perm || (m.tentativas || 0)>=2); }).map(function(c){ return {modulo:c, msg:mods[c].erroEnvio.msg, perm:mods[c].erroEnvio.perm}; })}; }
function fecharRecusas(){ RECUSAS = []; avisaGravacao(); }
function tentarDeNovo(){ if(!VIVO) return; if(VIVO.reenviar) VIVO.reenviar(); Object.keys(LISTAS).forEach(function(c){ var m = VIVO.mods[c]; if(m && m.erroEnvio && m.erroEnvio.perm && VIVO.empurrar) VIVO.empurrar(c); }); }
// o item já veio do servidor com o código dele: o número volta a valer sozinho
function esqueceUids(c, k, lista){ if(!listaProtegida(c, k) || !Array.isArray(lista)) return; var m = memoDe(c, k), tem = {}; lista.forEach(function(x){ if(x && x.uid) tem[x.uid] = 1; }); Object.keys(m).forEach(function(id){ if(tem[m[id]]) delete m[id]; }); }
// TRILHA (23/12/2026): o que a pessoa fez antes do envio. Vai junto da gravação e o servidor guarda (só o nome da ação, sem nome nem valor)
var ACOES = {}, FEITAS = [], ABA = "";
// retorno da maquininha salvo pela pessoa e ainda não enviado: o servidor precisa saber se o bruto foi digitado ou se é a soma
var FECH = {};
function fechDoEnvio(s){ var r = {}, pf = (s && s.pf) || {}; Object.keys(FECH).forEach(function(m){ var f = pf.mqFech && pf.mqFech[m]; if(!f || f.bruto==null) return; var soma = (pf.mqPassadas || []).reduce(function(t, x){ return t+(x && String(x.data || "").slice(0, 7)===m ? Number(x.valor) || 0 : 0); }, 0); r[m] = Math.abs(f.bruto-soma)>=0.005 ? "mao" : "soma"; }); return r; }
function registrarAcao(a){ if(!a || !a.type) return; if(a.type==="PF" && a.op==="mq_fech_set" && a.mes) FECH[a.mes] = (FECH[a.mes] || 0)+1; FEITAS.push({c:a.type==="SYNC_MODULO" ? a.chave : "", nome:a.type==="SYNC_MODULO" ? "automático: "+a.chave+" atualizado" : a.type+(a.op ? " "+a.op : "")}); if(FEITAS.length>12) FEITAS.shift(); }
// só entra na trilha a ação que mudou o módulo de verdade (chamada a cada desenho da casca)
function anotarAcoes(s, antes){ if(antes) Object.keys(LISTAS).forEach(function(c){ if(s[c]===antes[c]) return; var l = ACOES[c] = ACOES[c] || []; FEITAS.forEach(function(f){ if(f.c!==c && l[l.length-1]!==f.nome) l.push(f.nome); }); if(l.length>6) l.splice(0, l.length-6); }); FEITAS = []; }
function metaDoEnvio(c, versao){ if(!ABA) ABA = novoUid().slice(0, 8); var l = (ACOES[c] || []).slice(), pessoa = l.filter(function(x){ return x.indexOf("automático")!==0; }); return {v:1, base:versao, aba:ABA, envio:ABA+"-"+Date.now().toString(36), pagina:typeof location!=="undefined" ? location.pathname : "", acoes:pessoa.length ? pessoa : l}; }
var POR_CHAVE = ["fc", "inad", "pag", "int", "aci", "rpo", "rpf"];
var ehPorDiferenca = function(c){ return POR_CHAVE.indexOf(c)<0; };
// mudança desta tela em cima do que veio do servidor. Cartão novo da Maquininha Banho com número que outra tela já usou ganha número livre (23/12/2026)
// 0.21.687: com a impressão dos itens (lib/lista-segura.js) quem escolhe o número livre é a própria junção; sem ela vale numerosLivres
var reaplicar = function(k, v, op, c){ return aplicar(v, k==="mqPassadas" && !(op && op.$a && op.$a.s) ? numerosLivres(v, op) : op, c, k); };
var json =function(v){ try { return JSON.stringify(v===undefined ? null : v); } catch(x){ return ""; } };

// O QUE JÁ ESTÁ NO SERVIDOR NÃO É GUARDADO NO NAVEGADOR (Marcus, 02/11/2026): o sistema salva para todo mundo no servidor. O navegador guardava o estado inteiro (4 MB) e acabava o espaço ("Sem espaço para salvar neste navegador").
// Um módulo só sai do navegador depois que o servidor confirmou que tem uma versão dele (versao>0); módulo sem acesso, vazio ou ainda sem carga inicial continua guardado aqui. A lista dura enquanto a mesma pessoa está logada.
// o app de Kits novos (kits-novos/lib/bridge-montagem.js e entrada-cadastro.js) lê estes módulos direto do estado no navegador: continuam guardados aqui (kn, agend, cl e ri)
var FICAM_NO_NAVEGADOR = ["kn", "agend", "cl", "ri"];
var CHAVE_NO_SERVIDOR = "sorelly_modulos_no_servidor", noServidor = {};
var chaveSessao = function(){ return String(token() || "").slice(-16); };
// CONTA DO LOGIN (20/12/2026, outra conta na mesma aba): o número da conta que vem escrito no meio do token (o navegador consegue ler; não é segredo e não serve de permissão: quem manda é o servidor).
// Serve só para saber se a CONTA mudou. Login novo da mesma conta (ela saiu e entrou de novo) tem token diferente e a mesma conta.
var contaDoToken = function(){ try { var p = String(token() || "").split(".")[1]; if(!p) return ""; var o = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/"))); return o && o.id!=null ? String(o.id) : ""; } catch(x){ return ""; } };
function recarregarPagina(){ try { if(typeof window!=="undefined" && window.location && typeof window.location.reload==="function"){ window.location.reload(); return true; } } catch(x){} return false; }
function lembraModulo(c){ if(noServidor[c]) return; noServidor[c] = 1; try { localStorage.setItem(CHAVE_NO_SERVIDOR, chaveSessao()+"|"+Object.keys(noServidor).join(",")); } catch(x){} }
function esqueceModulos(){ noServidor = {}; try { localStorage.removeItem(CHAVE_NO_SERVIDOR); } catch(x){} }
// chaves do estado que o servidor já guarda (módulos confirmados, com o espelho de ri, sc e fd)
function chavesNoServidor(){
  if(!apiAtiva() || !token()) return [];
  var lista = Object.assign({}, noServidor);
  try { var p = (localStorage.getItem(CHAVE_NO_SERVIDOR) || "").split("|"); if(p[0]===chaveSessao() && p[1]) p[1].split(",").forEach(function(k){ lista[k] = 1; }); } catch(x){}
  var out = []; Object.keys(lista).forEach(function(c){ if(FICAM_NO_NAVEGADOR.indexOf(c)>=0) return; if(c==="nav"){ NAV_KEYS.forEach(function(k){ out.push(k); }); return; } (ESPELHO[c] || [c]).forEach(function(k){ out.push(k); }); }); return out;
}
// NAVEGADOR LEVE (25/11/2026, Nickolas): pagamentos (s.lancFin) e acertos (s.acertosConsignado) têm as FOTOS dos comprovantes e as ASSINATURAS e enchiam o navegador (~6 MB).
// Cada item que o banco já confirmou (igual ao que está lá, SNAPS = a última versão vista/enviada de cada chave) NÃO é mais guardado no navegador: ao abrir, vem do banco.
// Só fica guardado o que ainda não chegou ao banco (lançado sem internet, ou mudado e ainda não enviado). Assim nada se perde e o espaço não acaba.
var SNAPS = {};
// SÓ NO BANCO (25/11/2026, Nickolas, só a conta dele; 30/11/2026, Leonardo: TODAS as contas logadas): o estado NÃO é guardado no navegador.
// Ao abrir, tudo vem do banco. A cópia antiga é apagada só quando o banco confirmou tudo (tudoNoBanco). Fechar a aba com algo ainda não enviado mostra o aviso do navegador.
// Sem servidor (modo de demonstração, sem login) continua como sempre: estado no navegador.
function soBanco(){ return apiAtiva() && !!token(); }
// havia cópia do estado neste navegador ao abrir? (sem cópia, o estado começa do padrão do código e NADA dele pode subir como item "só daqui")
var TEM_COPIA = (function(){ try { return !!localStorage.getItem("sorelly_montagem_v9"); } catch(x){ return false; } })();
var VIVO = null;   // o hook de sincronização aberto (mods + estado atual)
// o banco (jsonb) devolve os campos em outra ordem: igual = mesmo conteúdo, qualquer ordem dos campos
function canonico(v){ if(Array.isArray(v)) return v.map(canonico); if(v && typeof v==="object"){ var o = {}; Object.keys(v).sort().forEach(function(k){ o[k] = canonico(v[k]); }); return o; } return v; }
function mesmaOrdemLivre(a, b){ if(a===undefined || b===undefined) return false; try { return JSON.stringify(canonico(JSON.parse(a)))===JSON.stringify(canonico(JSON.parse(b))); } catch(x){ return false; } }
// true = todos os módulos leram o banco e nada da tela ficou sem enviar; window.__sorellyPendentes lista o que falta (para conferir)
function tudoNoBanco(){
  var r = VIVO, falta = []; if(!r || !r.s) return false;
  modulosLigados().forEach(function(c){ var m = r.mods[c]; if(!m){ falta.push(c+":sem leitura"); return; } if(m.semAcesso) return; if(!m.pronto || m.enviando || m.bloqueado){ falta.push(c+":"+(m.pronto ? "enviando" : "lendo")); return; }
    var at = fatia(r.s, c) || {}; Object.keys(at).forEach(function(k){ var j = json(at[k]); if(j!==m.snaps[k] && !mesmaOrdemLivre(j, m.snaps[k])) falta.push(c+"."+k); }); });
  try { window.__sorellyPendentes = falta; } catch(x){}
  return !falta.length;
}
// CONFIRMAÇÃO DO SERVIDOR (30/11/2026, Marcus: "não informar acerto finalizado antes da confirmação da gravação"): espera o servidor ter o que a tela tem, só nos módulos pedidos.
// vistoNoEstado(estado) = a ação já entrou no estado (o React atualiza depois do toque); sem isso a conferência rodaria antes e daria "ok" falso. Devolve {ok, falta, motivo}.
// Sem servidor (exemplo, sem login ou conta sem módulos): {ok:true, local:true}. Nunca grava nada por conta própria além do envio normal da sincronização.
function confirmarNoBanco(mods, ms, vistoNoEstado){
  if(!apiAtiva() || !token()) return Promise.resolve({ok:true, local:true});
  return new Promise(function(resolve){
    var t0 = Date.now(), n = 0, achou = !vistoNoEstado;
    var tick = function(){
      var r = VIVO, agora = Date.now()-t0;
      if(r && r.s && !achou){ try { achou = !!vistoNoEstado(r.s); } catch(x){ achou = false; } }
      if(!achou){ if(agora>4000){ resolve({ok:false, motivo:"nao-gravou", falta:[]}); return; } setTimeout(tick, 150); return; }
      var falta = [];
      mods.forEach(function(c){ var m = r.mods[c]; if(!m || m.semAcesso) return; if(!m.pronto || m.bloqueado){ falta.push(c+":"+(m.pronto ? "bloqueado" : "lendo")); return; } if(m.enviando){ falta.push(c+":enviando"); return; }
        var at = fatia(r.s, c) || {}; Object.keys(at).forEach(function(k){ var j = json(at[k]); if(j!==m.snaps[k] && !mesmaOrdemLivre(j, m.snaps[k])) falta.push(c+"."+k); }); });
      if(!falta.length){ resolve({ok:true, falta:[]}); return; }
      if(agora>ms){ resolve({ok:false, motivo:"sem-confirmacao", falta:falta}); return; }
      if(r.empurrar && n++%3===0) mods.forEach(function(c){ r.empurrar(c); });   // não espera o 1 s do envio normal
      setTimeout(tick, 400);
    };
    tick();
  });
}
// o estado do servidor ainda tem pendência nestes módulos? (consulta rápida, sem enviar nada): usada pelo aviso do Resumo
function pendentesNoBanco(mods){
  if(!apiAtiva() || !token()) return [];
  var r = VIVO, falta = []; if(!r || !r.s) return ["sem-sincronizacao"];
  mods.forEach(function(c){ var m = r.mods[c]; if(!m || m.semAcesso) return; if(!m.pronto || m.enviando || m.bloqueado){ falta.push(c); return; } var at = fatia(r.s, c) || {}; Object.keys(at).forEach(function(k){ var j = json(at[k]); if(j!==m.snaps[k] && !mesmaOrdemLivre(j, m.snaps[k])) falta.push(c+"."+k); }); });
  return falta;
}
var LEVES = [["pag", "lancFin", "lf_"], ["aci", "acertosConsignado", "a_"]];
function soNaoConfirmados(st, snaps){
  var o = st;
  LEVES.forEach(function(x){ var sn = snaps[x[0]], lista = st[x[1]]; if(!sn || !Array.isArray(lista)) return;
    var fica = lista.filter(function(it){ return !(it && it.id && sn[x[2]+it.id]!==undefined && sn[x[2]+it.id]===json(it)); });
    if(fica.length!==lista.length){ if(o===st) o = Object.assign({}, st); o[x[1]] = fica; } });
  return o;
}
function semDoServidor(st){ if(!st) return st; var ks = chavesNoServidor(), o = st; if(ks.length){ o = Object.assign({}, st); ks.forEach(function(k){ delete o[k]; }); } return soNaoConfirmados(o, SNAPS); }
// todas as chaves que podem faltar no estado salvo (a tela completa com o padrão ao abrir)
var CHAVES_SINCRONIZADAS = (function(){ var o = []; PADRAO.forEach(function(c){ (ESPELHO[c] || [c]).forEach(function(k){ o.push(k); }); }); return o; })();

// Versão nova no ar: o aviso "Nova atualização" saiu daqui (30/11/2026). Toda resposta da API traz a versão (cabeçalho x-sorelly-versao) e lib/api.js confere: sem consulta a cada 30 s.

// ASSINATURA POR IDENTIDADE (30/11/2026, docs/PERFORMANCE.md). Antes, a CADA render da casca, a tela fazia JSON.stringify de todos os módulos
// (aci 21 MB, pag 13 MB...) só para saber se algo tinha mudado: era isso que travava a digitação. O reducer devolve objeto NOVO em tudo que muda (imutável),
// então basta comparar a identidade das chaves de origem de cada módulo: microssegundos. A comparação pelo conteúdo continua dentro de empurrar(), só no módulo que mudou.
var IDS = new WeakMap(), N_ID = 0;
function marcaDe(v){ if(v===null || (typeof v!=="object" && typeof v!=="function")){ var t = String(v); return typeof v+":"+(t.length>4096 ? t.length+":"+t.slice(0, 256)+t.slice(-256) : t); } var i = IDS.get(v); if(i===undefined){ i = ++N_ID; IDS.set(v, i); } return "#"+i; }
function fontesDe(c, s){
  if(c==="nav"){ var fora = chavesDeOutros(); return Object.keys(s || {}).filter(function(k){ return !fora[k] && TELA.indexOf(k)<0 && FORA_DO_NAV.indexOf(k)<0; }); }
  if(c==="aci") return ["acertosConsignado"];
  if(c==="int") return ["internos"];
  if(c==="pag") return ["lancFin", "dp"];
  if(c==="dpc") return ["dp"];
  return ESPELHO[c] || [c];
}
function assinaturaDe(s, c){ return fontesDe(c, s).map(function(k){ return k+"="+marcaDe(s[k]); }).join("|"); }

// FORA_DO_NAV (menu da visão, telas simuladas de bipagem) não vai para o banco nem para o navegador: começa do padrão a cada abertura,
// como na conta "só no banco" desde 25/11/2026 (trava "nunca no navegador", scripts/padrao-regras.mjs). Os erros de bipagem do app vêm do banco (rpo, domain/app-rep.js).
// algo ainda não chegou ao banco? (barato: não compara conteúdo). Usado no aviso ao fechar a aba.
function haPendencias(){
  var r = VIVO; if(!r) return false;
  if(r.sujos && Object.keys(r.sujos).length) return true;
  return Object.keys(r.mods).some(function(c){ var m = r.mods[c]; return m && (m.enviando || m.deNovo || m.tentativas); });   // 20/12/2026: envio que falhou e ainda vai ser repetido também é pendência
}
// ANTES DE ATUALIZAR A VERSÃO (08/12/2026, Thalita: tocou em "Nova atualização" no meio do acerto, com sinal fraco, e o kit criado no celular nunca tinha chegado ao servidor; recarregou e sumiu).
// Lê de novo os módulos que ainda não leram o banco (sem leitura nada sobe), envia o que está pendente e espera o servidor confirmar os módulos do app da representante.
// Devolve {ok, falta}. ok=false = ainda há dado só neste aparelho: quem chama pergunta antes de recarregar. Usada pelo aviso "Nova atualização" (lib/aviso-versao.js).
function antesDeAtualizar(ms){
  if(!apiAtiva() || !token() || !VIVO) return Promise.resolve({ok:true, falta:[]});
  var r = VIVO, liga = modulosLigados();
  var semLeitura = liga.filter(function(c){ var m = r.mods[c]; return m && !m.pronto && !m.semAcesso && !m.lendo; });
  if(semLeitura.length && r.puxar) r.puxar(semLeitura);
  if(r.empurrar){ Object.keys(r.sujos || {}).forEach(function(c){ r.empurrar(c); }); }
  var leves = ["rpo", "rpf"].filter(function(c){ return liga.indexOf(c)>=0; });
  return confirmarNoBanco(leves, ms || 8000).then(function(res){
    var falta = (res.falta || []).slice(); if(haPendencias()) falta.push("enviando");
    return {ok:!!res.ok && !haPendencias(), falta:falta}; });
}
if(typeof window!=="undefined") window.__sorellyAntesDeAtualizar = antesDeAtualizar;
// Estado da leitura de um módulo (01/12/2026, Direcionar): "carregando" até o servidor responder; "falhou" se a leitura deu erro; sem servidor ou sem acesso conta como pronto.
function estadoModulo(c){
  if(!apiAtiva() || !token()) return {pronto:true, falhou:false};
  var m = VIVO && VIVO.mods ? VIVO.mods[c] : null; if(!m) return {pronto:false, falhou:false};
  // 20/12/2026: lidoOk = hora da última leitura que o servidor respondeu (a "última atualização" verdadeira, não o relógio da tela); pendente = há mudança desta tela que o servidor ainda não confirmou;
  // tentativas e erroEnvio = envio que falhou e está sendo repetido (ou foi recusado de vez: erroEnvio.perm)
  return {pronto:!!m.pronto || !!m.semAcesso, falhou:!!m.falhou && !m.pronto, em:m.em || null, lidoOk:m.lidoOk || null, pendente:!!(m.enviando || m.deNovo || m.tentativas || (VIVO.sujos && VIVO.sujos[c])), tentativas:m.tentativas || 0, erroEnvio:m.erroEnvio || null};   // em = hora da última gravação no servidor (07/12/2026)
}
var PESADOS = ["rpf", "rpo", "lst"];   // módulos grandes lidos num lote à parte na primeira leitura (puxarAoAbrir, 10/12/2026)
var OUVINTES = [];   // telas que querem saber quando um módulo termina de carregar (sem relógio: só quando o servidor responde)
function ouvirModulos(fn){ OUVINTES.push(fn); return function(){ OUVINTES = OUVINTES.filter(function(x){ return x!==fn; }); }; }
function avisaOuvintes(){ OUVINTES.slice().forEach(function(f){ try { f(); } catch(x){} }); }
// ESPERAR UM MÓDULO (22/12/2026, Lucas: links já confirmados voltavam para Conferência no Direcionar). Roda fn na hora se o módulo já carregou; senão, uma vez só, quando a primeira leitura dele terminar.
// Módulo que esta conta não lê (sem acesso ou desligado), sem servidor ou sem login: roda na hora, como sempre foi. Devolve a função que cancela a espera. Não faz leitura nem usa relógio.
function quandoCarregar(c, fn){
  var ja = function(){ return modulosLigados().indexOf(c)<0 || estadoModulo(c).pronto; };
  if(ja()){ fn(); return undefined; }
  var parar = ouvirModulos(function(){ if(!ja()) return; parar(); fn(); });
  return parar;
}
// 20/12/2026: pedir pag aqui também liga o canal de tempo real por 6 s (o Direcionar chama a cada 2 s). Leitura de pag que acabou de sair (por outra tela ou pelo canal) não se repete:
// a chamada recebe o resultado dela. "Tentar novamente" (módulo que ainda não carregou) sempre lê.
function recarregarModulos(cs){ if(!VIVO || !VIVO.puxar) return; cs.forEach(function(c){ if(VIVO.mods[c]) VIVO.mods[c].falhou = false; }); if(cs.indexOf("pag")>=0) interessePag(); return VIVO.puxar(cs, {fresco:true}); }
// VIGIA DOS PAGAMENTOS (08/12/2026, Leonardo: "tá demorando pra ir do admin da representante pro nosso"): o pedido chega ao servidor em segundos, mas a tela só lia ao abrir ou ao voltar para a aba.
// Exceção aprovada à regra "sem relógio" (docs/PERFORMANCE.md), SÓ para o módulo pag: com a aba visível, quem confere pagamentos (alerta Nova venda) ou está no Direcionar pergunta a cada 10 s.
// Sem mudança o servidor responde só a versão ({igual:true}, uma consulta pequena); com mudança, só as chaves que mudaram. Um relógio só, mesmo com várias telas pedindo.
// 19/12/2026 (Marcus: fila lenta, representantes esperando): quem espera conta (Atendimento interno) pede o vigia de 2 s; os demais ficam em 10 s. Um relógio só, no menor tempo pedido.
// Leitura feita há menos de 70% do tempo (por outra tela) não se repete; módulo sem resposta há 30 s não bloqueia.
// CANAL DO PAGAMENTO EM TEMPO REAL (20/12/2026, Marcus: pedido da representante e conta do Financeiro têm de aparecer sem atualizar a tela, a maioria em até 1 s).
// Medido antes (scripts/medir-sincronizacao-pix.mjs): a espera vinha do relógio fixo de 2 s (até 2 s parado por sentido), do envio 0,3 s depois do toque, da leitura de pag presa
// atrás do lote de todos os módulos ao voltar para a aba, e de envio que falhava e não era repetido. Agora há UM relógio só para o módulo pag, com ritmo que se ajusta:
//   - quem pede: vigiarPagamentos (tela que espera conta) e qualquer recarregarModulos(["pag"]) (o Direcionar chama a cada 2 s; cada chamada vale como interesse por 6 s);
//   - ritmo: 1 s com a aba visível; 0,5 s nos 5 s depois de uma mudança enviada ou recebida (sequência rápida; curto de propósito, para não dobrar as requisições); parado com a aba escondida; volta na hora ao voltar para a aba, ao foco e quando a internet volta;
//   - uma leitura em voo por vez; pedido que chega no meio vira uma nova leitura ao terminar; a pergunta é só a versão (resposta mínima sem mudança);
//   - falha: espera que dobra a cada erro (até 15 s), com variação aleatória; leitura pendurada é cortada (8 s, depois 25 s, depois 60 s).
// Continua sendo a exceção aprovada à regra "sem relógio" (docs/PERFORMANCE.md), só para o módulo pag.
var RITMO = {ativo:1000, quente:500, quenteMs:5000, interesseMs:6000, limites:[8000, 25000, 60000], esperaMax:15000, reenvioMax:6};
var CANAL = {t:null, em:0, pedidos:[], interesseAte:0, quenteAte:0, falhas:0, esperarAte:0, servidorAte:0};   // servidorAte: espera que o SERVIDOR pediu (Retry-After); voltar para a aba não a encurta
var SEQ = 0, EPOCA = 0;   // SEQ: ordem dos pedidos e das notícias de versão; EPOCA: muda quando troca o login (resposta de outro login é descartada)
function variar(ms){ return Math.round(ms*(0.75+Math.random()*0.5)); }
function esperaDaFalha(n, baseMs){ return variar(Math.min(RITMO.esperaMax, (baseMs || 1000)*Math.pow(2, Math.max(0, n-1)))); }
// tempo entre duas leituras de pag agora (0 = ninguém pediu)
function periodoPag(){
  var agora = Date.now(), pedidos = CANAL.pedidos.slice(); if(CANAL.interesseAte>agora) pedidos.push(RITMO.ativo);
  if(!pedidos.length) return 0;
  var p = Math.min.apply(null, pedidos); if(p<=2000) p = RITMO.ativo;   // quem pedia 2 s (tela esperando conta) recebe o ritmo de tempo real; quem pede 10 s (alerta Nova venda) continua em 10 s
  return CANAL.quenteAte>agora ? Math.min(p, RITMO.quente) : p;
}
function esquentarPag(){ CANAL.quenteAte = Date.now()+RITMO.quenteMs; if(CANAL.t) agendarPag(null, true); }
function lendoAgora(m){ return !!(m && m.lendo && Date.now()-m.lendo < (m.limiteLendo || 30000)); }
function pararPag(){ if(CANAL.t){ clearTimeout(CANAL.t); CANAL.t = null; } }
// marca a próxima leitura; `ja` = recalcula mesmo com uma marcada (ritmo mudou, aba voltou)
function agendarPag(esperaMs, ja){
  if(CANAL.t && !ja) return;
  pararPag();
  var per = periodoPag(); if(!per || !abaVisivel() || !apiAtiva() || !token()) return;
  var agora = Date.now(), m = VIVO && VIVO.mods ? VIVO.mods.pag : null;
  var quando = esperaMs!=null ? agora+esperaMs : Math.max(agora, ((m && m.lidoEm) || 0)+per);
  if(CANAL.esperarAte>quando) quando = CANAL.esperarAte;
  CANAL.em = quando;
  CANAL.t = setTimeout(function(){ CANAL.t = null; tickPag(); }, Math.max(0, quando-agora));   // performance-ok: exceção aprovada (Leonardo 08/12/2026, Marcus 19 e 20/12/2026): só o módulo pag, só com interesse de uma tela e a aba visível, uma leitura por vez, resposta mínima sem mudança
}
function tickPag(){
  var per = periodoPag(); if(!per || !abaVisivel() || !apiAtiva() || !token() || !VIVO || !VIVO.puxar) return;
  var m = VIVO.mods.pag;
  if(m && m.semAcesso) return;
  if(!m || !m.pronto){ agendarPag(per); return; }   // a primeira leitura é a da abertura
  if(lendoAgora(m)){ agendarPag(Math.max(250, m.lendo+(m.limiteLendo || 30000)-Date.now())); return; }   // leitura em voo: quem marca a próxima é o fim dela; aqui fica só a rede de segurança para leitura que nunca responde
  if(Date.now()-(m.lidoEm || 0) < per*0.7){ agendarPag(); return; }   // acabou de ler (outra tela pediu)
  VIVO.puxar(["pag"], {canal:true});
}
// fim de uma leitura de pag (certa ou não): marca a próxima
function fimLeituraPag(ok, erro){
  if(ok){ CANAL.falhas = 0; CANAL.esperarAte = 0; }
  else { CANAL.falhas++; var esp = esperaDaFalha(CANAL.falhas, periodoPag() || RITMO.ativo); if(erro && erro.esperar){ var pedida = Math.min(60000, erro.esperar*1000); esp = Math.max(esp, pedida); CANAL.servidorAte = Date.now()+pedida; } CANAL.esperarAte = Date.now()+esp; }
  agendarPag(null, true);
}
// a aba voltou, a janela ganhou foco ou a internet voltou: lê na hora e tenta de novo o que não foi enviado
function retomarPag(){
  CANAL.falhas = 0; CANAL.esperarAte = CANAL.servidorAte>Date.now() ? CANAL.servidorAte : 0;
  if(!VIVO) return;
  if(VIVO.reenviar) VIVO.reenviar();
  if(periodoPag()) agendarPag(0, true);
}
function interessePag(){ CANAL.interesseAte = Date.now()+RITMO.interesseMs; agendarPag(); }
function vigiarPagamentos(ms){
  var p = Math.max(1000, Number(ms) || 10000); CANAL.pedidos.push(p); agendarPag(null, true);
  return function(){ var i = CANAL.pedidos.indexOf(p); if(i>=0) CANAL.pedidos.splice(i, 1); if(!periodoPag()) pararPag(); };
}
// s = estado; d = dispatch (a ação SYNC_MODULO troca as chaves vindas do servidor)
function useSyncModulos(s, d){
  var tk = token();   // muda no login e na saída
  useEffect(function(){ if(!apiAtiva() || !tk) esqueceModulos(); }, [tk]);
  var modo = apiAtiva() && tk ? "servidor" : null;   // com servidor e login, sincroniza sempre
  var ativo = !!modo && s.logado!==false;
  var ref = useRef({mods:{}, s:s});   // por módulo: {versao, snaps:{chave: json}, pronto}
  if(ref.current.s!==s){ anotarAcoes(s, ref.current.s); } ref.current.s = s; VIVO = ref.current;
  // TROCA DE LOGIN NA MESMA ABA (20/12/2026): sair e entrar com outra conta não recarrega a página. O que a sincronização sabia (versões, o que o banco confirmou, leitura em voo, envio pendente)
  // era da conta anterior: tudo é esquecido, a resposta que ainda estava voltando é descartada (EPOCA) e a conta nova lê do zero. Os pagamentos que ficaram na memória da tela e que o servidor
  // não entrega à conta nova saem da tela na primeira leitura (herdado) e nunca são enviados com o login dela.
  var ks = apiAtiva() ? chaveSessao() : "";
  if(ref.current.sessao!==undefined && ref.current.sessao!==ks){
    EPOCA++;
    Object.keys(ref.current.mods).forEach(function(c){ var m0 = ref.current.mods[c]; if(m0.tReenvio) clearTimeout(m0.tReenvio); delete SNAPS[c]; });
    ref.current.mods = {}; ref.current.marcas = {}; ref.current.sujos = {};
    if(ks && ref.current.sessaoAnt && ref.current.sessaoAnt!==ks) ref.current.herdado = {pag:1};
    pararPag(); CANAL.falhas = 0; CANAL.esperarAte = 0; CANAL.servidorAte = 0; CANAL.quenteAte = 0; CANAL.interesseAte = 0;
  }
  ref.current.sessao = ks; if(ks) ref.current.sessaoAnt = ks;
  // OUTRA CONTA NA MESMA ABA (20/12/2026): a limpeza acima cuida dos pagamentos; os OUTROS módulos da conta anterior continuavam na memória da tela até a leitura trocar (e módulo sem acesso nunca trocava).
  // Mínimo seguro: quando a conta muda (não o login da mesma conta), a página é recarregada e a memória começa do zero, em todos os módulos. Até recarregar, nada é enviado.
  // Vale para o login feito nesta aba e para o login trocado em outra aba do mesmo navegador (evento "storage"). A mesma conta que sai e entra de novo não recarrega: o que ela não enviou continua.
  var ct = ks ? contaDoToken() : "";
  if(ct && ref.current.contaAnt && ref.current.contaAnt!==ct) ref.current.outraConta = true;
  if(ct) ref.current.contaAnt = ct;
  useEffect(function(){ if(ref.current.outraConta){ ref.current.outraConta = false; if(recarregarPagina()) ref.current.recarregando = true; } }, [ct]);
  useEffect(function(){
    var f = function(ev){ if(ev && ev.key && ev.key!=="sorelly_token") return; var c2 = apiAtiva() ? contaDoToken() : "";
      if(!c2 || !ref.current.contaAnt || c2===ref.current.contaAnt || ref.current.recarregando) return;
      ref.current.contaAnt = c2; EPOCA++; if(recarregarPagina()) ref.current.recarregando = true; };
    window.addEventListener("storage", f); return function(){ window.removeEventListener("storage", f); }; }, []);
  var lista = modulosLigados();
  var mod = function(c){ if(!ref.current.mods[c]){ ref.current.mods[c] = {versao:0, snaps:{}, pronto:false}; SNAPS[c] = ref.current.mods[c].snaps; } return ref.current.mods[c]; };   // SNAPS: o que o banco confirmou (navegador leve)
  // trata a resposta de UM módulo (vinda da leitura em lote)
  // L = a leitura que trouxe a resposta (ordem do pedido e login de quem pediu)
  var receber = function(chave, r, L){
    var m = mod(chave); if(r.em) m.em = r.em;
    // RESPOSTA ANTIGA NÃO COBRE VERSÃO NOVA (20/12/2026). m.topo = a maior versão que esta tela sabe que existe no servidor (veio de uma leitura ou da resposta de um envio).
    // Resposta com versão menor, de leitura pedida ANTES de a tela saber da versão nova = resposta atrasada: não entra e a tela lê de novo. Antes ela entrava (módulo lido por diferença)
    // e a tela voltava ao valor antigo até a leitura seguinte. Leitura pedida DEPOIS e ainda assim com versão menor = o servidor está mesmo atrás (simulação da 3110, que não grava; banco restaurado):
    // vale o servidor e a tela volta a acompanhar. Antes, na 3110, depois do primeiro envio a tela baixava o módulo inteiro a cada leitura e ignorava tudo até recarregar a página.
    var porItem = chave==="rpo" || chave==="rpf", regresso = false;
    if(!porItem && typeof r.versao==="number"){
      if(r.versao < (m.topo || 0)){
        if(L && L.seq < (m.topoSeq || 0)){ m.lerDeNovo = true; return; }
        regresso = true; m.topo = r.versao; m.topoSeq = ++SEQ;
      } else if(r.versao > (m.topo || 0)){ m.topo = r.versao; m.topoSeq = ++SEQ; }
    }
    if(r.igual){ m.pronto = true; return; }   // nada novo no servidor
    var trouxe = false, conflito = false;
    // r.parcial = módulo por item (rpo/rpf): veio só o que mudou, inclusive gravação atrasada com versão menor; sempre processa (compara pelo conteúdo)
    if(r.versao>m.versao || !m.pronto || r.parcial || regresso){
      var novas = {}, local = fatia(ref.current.s, chave) || {}, porDif = ehPorDiferenca(chave), mapaR = LISTAS[chave] && m.pronto ? mapaDaLeitura(chave, r.conteudo||{}, m.snaps, local) : {};
      Object.keys(r.conteudo||{}).forEach(function(k){
        var v = r.conteudo[k], j = json(v), base = m.snaps[k], lj = json(local[k]);
        // CHAVE EM ENVIO (20/12/2026): esta tela está enviando esta chave agora e a leitura trouxe outro valor (outra pessoa gravou a mesma chave, ou a leitura saiu antes da gravação).
        // Não entra agora: antes, o valor lido trocava o da tela e, ao terminar o envio, a tela mandava o valor LIDO por cima do que ela mesma tinha acabado de gravar. Ao terminar o envio a tela lê de novo e fica com o que o servidor decidiu.
        // Só nos módulos gravados por chave inteira (pag, int, aci...); os gravados por diferença já reaplicam a mudança local logo abaixo.
        if(!porDif && m.emVoo && m.emVoo[k]!==undefined && j!==m.emVoo[k] && !mesmaOrdemLivre(j, m.emVoo[k])){ (m.adiadas = m.adiadas || {})[k] = 1; return; }
        m.snaps[k] = j;
        if(chave==="nav" && !m.pronto && TEM_COPIA) v = juntaPrimeira(v, local[k]);   // módulo nav: na 1ª leitura, item que só existe aqui fica e sobe
        if(lj===j || (lj!==undefined && lj.length===j.length && mesmaOrdemLivre(lj, j))){ if(lj!==undefined && lj!==j) m.snaps[k] = lj; return; }   // mesmo conteúdo, outra ordem dos campos: nada muda
        // MUDANÇA AINDA NÃO ENVIADA (11/11/2026): a tela mexeu nesta chave e ainda não mandou. Antes o que vinha do servidor trocava tudo e o lançamento sumia.
        // Agora a mudança local é reaplicada em cima do que veio (a diferença entre a base e o que a tela tem) e segue para o servidor no próximo envio.
        if(porDif && m.pronto && base!==undefined && lj!==base){
          var doBanco = v; try { var opL = trocaNoOp(k, diff(JSON.parse(base), JSON.parse(lj), chave, k), mapaR);
            if(listaProtegida(chave, k) && opL && opL.$a && opL.$a.s){ var apL = aplicarLista(v, opL); v = apL.lista; var preso = recusasDaJuncao(chave, k, opL, apL.rel, m.emVoo ? m.emVoo[k] : undefined, lj); if(preso) (m.presas = m.presas || []).push(preso); } else v = reaplicar(k, v, opL, chave); } catch(x){}
          esqueceUids(chave, k, doBanco); if(json(v)===lj) return;
        }
        // MUDANÇA DESTA TELA AINDA NÃO ENVIADA × MUDANÇA DE OUTRA PESSOA NO MESMO PAGAMENTO (20/12/2026). A tela mexeu nesta chave (clique que ainda vai sair, ou envio que falhou e será repetido)
        // e o servidor já tem outro valor. Vale o servidor: a tela nunca grava um pagamento inteiro por cima do que outra pessoa acabou de mudar. Antes a alteração da pessoa sumia em silêncio;
        // agora ela é avisada, mas só quando o que ela fez NÃO está no que veio (se a diferença dela já está no valor do servidor, era o próprio envio dela voltando: não há aviso).
        // COMPROVANTE DA REPRESENTANTE AINDA NÃO ENVIADO (20/12/2026, causa do "anexo preso na origem"): na conta dela, o arquivo que ela anexou e que ainda não saiu do aparelho é reaplicado
        // em cima do que veio (domain/anexo-nao-enviado.js): conta, valor, divisão e confirmação ficam os do servidor; o arquivo dela fica na tela e segue no próximo envio (a chave continua
        // diferente da cópia confirmada). Antes o arquivo saía da tela e nunca chegava ao Financeiro. Vale também para a chave que o servidor ainda não tinha confirmado (base indefinida).
        // Se o anexo não pode entrar (pagamento já confirmado, arquivo já trocado no servidor) ou ela mudou mais alguma coisa, o aviso continua.
        if(chave==="pag" && m.pronto && lj!==undefined && lj!==base && m.aguarda!==ref.current.s){
          var jaEsta = false, soAnexo = false;
          if(base!==undefined){ try { var dLocal = diff(JSON.parse(base), JSON.parse(lj)); jaEsta = !dLocal || json(aplicar(JSON.parse(j), dLocal))===j; } catch(x){} }
          if(!jaEsta && repCodDaConta()){
            try { var ra = manterAnexoNaoEnviado(k, base!==undefined ? JSON.parse(base) : null, local[k], v, {dpDe:function(pid){ var kd = "dp_r"+pid; return (r.conteudo && r.conteudo[kd]!==undefined) ? r.conteudo[kd] : local[kd]; }});
              if(ra){ v = ra.valor; soAnexo = ra.soAnexo && !ra.faltou; } } catch(x){}
          }
          if(base!==undefined && !jaEsta && !soAnexo) conflito = true;
        }
        novas[k] = v;
      });
      // troca de login na mesma aba: pagamento que ficou na memória da tela e que o servidor não entregou a esta conta sai da tela (e não é enviado: sem cópia confirmada, sairia como pedido novo)
      if(chave==="pag" && ref.current.herdado && ref.current.herdado.pag && !r.parcial){ delete ref.current.herdado.pag; Object.keys(local).forEach(function(k){ if(!(k in (r.conteudo || {}))) novas[k] = null; }); }
      if(Object.keys(mapaR).length){ trocaPendentes(chave, m.snaps, local, mapaR, r.conteudo||{}, novas); }
      if(Object.keys(novas).length){ d({type:"SYNC_MODULO", chave:chave, conteudo:novas, juntou:m.pronto && fezAgora(chave, m), trocados:Object.keys(mapaR).length ? mapaR : undefined, visto:LISTAS[chave] ? local : undefined}); m.aguarda = ref.current.s; trouxe = true; if(chave==="pag" && m.pronto) esquentarPag(); }
      else if(!m.pronto && (chave==="rpo" || chave==="rpf") && !ref.current.s[chave==="rpo" ? "_rpoPronto" : "_rpfPronto"]){ d({type:"SYNC_MODULO", chave:chave, conteudo:{}}); m.aguarda = ref.current.s; trouxe = true; }   // 10/12/2026: app da representante sem nenhum item no servidor também fica "pronto" (senão o que ela faz nunca vira chave do app)
      m.versao = r.versao; if(r.versao>0) m.bloqueado = false;
      if(conflito) d({type:"AVISO", txt:"Este pagamento mudou no servidor antes de a sua alteração ser enviada. Confira o pagamento e, se precisar, refaça a alteração.", tom:"alerta"});
    }
    m.pronto = true; if(m.versao>0 && !m.semAcesso) lembraModulo(chave);
    // se trouxe dados novos, o envio fica para depois que a tela atualizar (senão o valor antigo do navegador voltaria por cima); servidor vazio: sobe o que está aqui
    if(!trouxe) empurrar(chave);
  };
  // LEITURA EM LOTE (11/11/2026): uma chamada para todos os módulos (antes, uma por módulo: ~40 chamadas a cada 20 s por aba aberta, cobradas pela Vercel)
  // opc (20/12/2026): {fresco:true} = chamada periódica de uma tela (leitura de pag que acabou de sair vale para ela); {canal:true} = o relógio do pagamento; {forcar:true} = tem de ler depois do que já está em voo
  var puxar = function(chaves, opc){
    opc = opc || {};
    if(!apiAtiva() || !token()) return Promise.resolve(false);   // sem login não há o que ler (tela que ficou aberta depois de a sessão cair não fica perguntando)
    // 19/12/2026: "lendo" guarda a hora em que a leitura começou; uma leitura sem resposta há 30 s deixa de bloquear a próxima (antes a fila parava até recarregar a página)
    // 20/12/2026: UMA leitura em voo por módulo. Pedido que chega no meio não se perde mais: vira uma nova leitura assim que a atual termina (antes era descartado, e a mudança de outra pessoa só chegava no relógio seguinte).
    var agora = Date.now(), emVooP = [], emEspera = false, perPag = periodoPag() || RITMO.ativo;
    var pedir = chaves.filter(function(c){ var m = mod(c); if(m.semAcesso) return false;
      if(lendoAgora(m)){
        if(opc.forcar && m.leitura) emVooP.push(m.leitura.p.then(function(){ return puxar([c], {forcar:true}); }));
        else { if(!opc.fresco && !opc.canal) m.lerDeNovo = true; if(m.leitura) emVooP.push(m.leitura.p); }
        return false; }
      if(opc.fresco && m.pronto && CANAL.esperarAte>agora){ emEspera = true; return false; }   // leitura falhou há pouco (ou o servidor pediu para esperar): a repetição segue a espera que dobra, não cada chamada da tela; vale também para os saldos que o Direcionar lê junto
      if(opc.fresco && c==="pag" && m.pronto){
        if(agora-(m.lidoEm || 0) < perPag*0.7) return false; }   // acabou de ler
      return true; });
    if(!pedir.length){
      if(emVooP.length) return Promise.all(emVooP).then(function(l){ return l.every(function(x){ return x!==false; }); });
      return Promise.resolve(emEspera ? false : chaves.some(function(c){ var m = mod(c); return !m.semAcesso && m.ultOk; }) ? true : undefined); }
    // leitura pequena (só pag e saldos, já carregados, só a diferença) tem corte por tempo: 8 s; se cortar, a seguinte espera 25 s e depois 60 s (rede lenta não fica cortando para sempre). As outras não têm corte, como antes.
    var leve = pedir.every(function(c){ var m = mod(c); return (c==="pag" || c==="sc") && m.pronto && m.versao>0; });
    var cortes = Math.max.apply(null, pedir.map(function(c){ return mod(c).cortes || 0; })), limite = leve ? RITMO.limites[Math.min(cortes, RITMO.limites.length-1)] : 0;
    var L = {seq:++SEQ, epoca:EPOCA, p:null}, temPag = pedir.indexOf("pag")>=0;
    pedir.forEach(function(c){ var m = mod(c); m.lendo = agora; m.lidoEm = agora; m.leitura = L; m.limiteLendo = (limite || 29000)+1000; });
    // 17/12/2026 (celular quente no Direcionar): as telas que ouvem (ouvirModulos) só são avisadas quando algo mudou (carregou, falhou, versão nova). Antes, toda leitura sem novidade redesenhava a tela.
    var sig = function(){ return pedir.map(function(c){ var m = mod(c); return c+(m.pronto ? 1 : 0)+(m.falhou ? 1 : 0)+(m.semAcesso ? 1 : 0)+":"+m.versao+":"+(m.em || ""); }).join("|"); }, antes = sig();
    var avisa = function(){ if(sig()!==antes) avisaOuvintes(); };
    var solta = function(){ pedir.forEach(function(c){ var m = mod(c); if(m.leitura===L){ m.lendo = false; m.leitura = null; } }); };
    var depois = function(ok, erro){
      var de = pedir.filter(function(c){ var m = mod(c); if(m.lerDeNovo && !lendoAgora(m)){ m.lerDeNovo = false; return true; } return false; });
      if(temPag) fimLeituraPag(ok, erro);
      if(ok && de.length) puxar(de);   // houve pedido (ou resposta atrasada) durante esta leitura: lê de novo já
    };
    var q = pedir.map(function(c){ var m = mod(c); return c+"."+(m.pronto && m.versao>0 ? m.versao : 0); }).join(",");
    L.p = chamar("GET", "/estado?m="+q, undefined, {limiteMs:limite}).then(function(r){
      if(L.epoca!==EPOCA) return false;   // o login trocou enquanto a resposta voltava: ela é de outra conta e não entra
      (r.semAcesso||[]).forEach(function(c){ mod(c).semAcesso = true;
        if(c==="pag" && ref.current.herdado && ref.current.herdado.pag){ delete ref.current.herdado.pag; var sobra = {}; Object.keys(fatia(ref.current.s, "pag") || {}).forEach(function(k){ sobra[k] = null; }); if(Object.keys(sobra).length) d({type:"SYNC_MODULO", chave:"pag", conteudo:sobra}); } });   // conta nova sem acesso aos pagamentos: os da conta anterior saem da tela
      solta();
      pedir.forEach(function(c){ var m = mod(c); m.falhou = false; m.cortes = 0; m.ultOk = true; m.lidoOk = Date.now(); var x = (r.modulos||{})[c]; if(x) receber(c, x, L); });
      avisa(); depois(true); return true;
    }).catch(function(x){
      if(L.epoca!==EPOCA) return false;
      solta();
      pedir.forEach(function(c){ var m = mod(c); m.ultOk = false; if(x && x.tempo) m.cortes = (m.cortes || 0)+1; if(!m.pronto) m.falhou = true; });
      avisa(); depois(false, x); return false; });   // true/false: a leitura deu certo (o Direcionar mostra a hora da última)   // 01/12/2026: a tela do Direcionar mostra "Tentar novamente" quando a leitura falha
    return L.p;
  };
  ref.current.puxar = puxar;
  // PRIMEIRA LEITURA EM DOIS LOTES (10/12/2026, Leonardo: "Solicitações de link fica em Nenhuma solicitação e depois de um tempo carrega"): o lote único levava ~15 s porque
  // trazia junto os módulos do app da representante e as listagens (rpf ~85 MB, rpo ~21 MB, lst ~20 MB, de ~147 MB no total). Agora esses três vêm em pedidos à parte, ao mesmo tempo,
  // e as outras telas não esperam por eles. Depois da primeira leitura volta a ser um lote só (só o que mudou desde a versão).
  var puxarAoAbrir = function(cs){
    var pesado = function(c){ var m = mod(c); return PESADOS.indexOf(c)>=0 && !m.pronto; };
    // 20/12/2026: depois de carregados, pagamentos e saldos (pag, sc) vão num pedido à parte. No lote de todos os módulos (ao voltar para a aba) a leitura de pag ficava presa até o lote inteiro responder
    // e o relógio do Direcionar não lia nada nesse tempo. Na primeira leitura continuam no lote (pag é aplicado depois do cadastro, como sempre foi).
    var rapido = function(c){ return (c==="pag" || c==="sc") && mod(c).pronto; };
    var resto = cs.filter(function(c){ return !pesado(c) && !rapido(c); }), pes = cs.filter(pesado), rap = cs.filter(rapido);
    return Promise.all([resto.length ? puxar(resto) : null, rap.length ? puxar(rap) : null].concat(pes.map(function(c){ return puxar([c]); })));   // um pedido para cada pesado: juntos levavam ~24 s; separados, ~6 s (rpo, lst) e ~11 s (rpf)
  };
  var empurrar = function(chave){
    var m = ref.current.mods[chave]; if(!m || !m.pronto || m.bloqueado || m.semAcesso || ref.current.recarregando) return Promise.resolve();   // recarregando: a conta mudou e a página vai recarregar; o que está na memória era da conta anterior
    if(m.aguarda){ if(m.aguarda===ref.current.s) return Promise.resolve(); m.aguarda = null; }   // o que veio do servidor ainda não entrou na tela: espera (senão o valor antigo voltaria)
    if(m.enviando){ m.deNovo = true; return Promise.resolve(); }   // um envio por vez por módulo
    if(chave==="fc" && m.ultFc===ref.current.s.fc) return Promise.resolve();   // nada mudou no s.fc desde a última conferência (evita refazer 17 mil comparações)
    if(chave==="inad" && m.ultInad===ref.current.s.inad) return Promise.resolve();   // nada mudou no s.inad desde a última conferência
    var fcAgora = ref.current.s.fc, inAgora = ref.current.s.inad, porDif = ehPorDiferenca(chave);
    var atual = fatia(ref.current.s, chave) || {}, mudou = {}, patches = {}, n = 0;
    Object.keys(atual).forEach(function(k){
      var j = json(atual[k]); if(j===m.snaps[k]) return;
      if(m.snaps[k]!==undefined && j.length===m.snaps[k].length && mesmaOrdemLivre(j, m.snaps[k])){ m.snaps[k] = j; return; }   // só a ordem dos campos mudou (o banco reordena): nada a gravar (Lucas, 26/11/2026)
      mudou[k] = atual[k]; n++;
      if(porDif){ var op = null; try { op = m.snaps[k]===undefined ? {$set:JSON.parse(j)} : diff(JSON.parse(m.snaps[k]), JSON.parse(j), chave, k); } catch(x){ op = {$set:atual[k]}; } if(op) patches[k] = op; }
    });
    if(chave==="fc") Object.keys(m.snaps).forEach(function(k){ if(k.indexOf("c_")===0 && !(k in atual) && m.snaps[k]!=="null"){ mudou[k] = null; n++; } });   // código excluído aqui: apaga para todos
    if(chave==="pag") Object.keys(m.snaps).forEach(function(k){ if(!(k in atual) && m.snaps[k]!=="null"){ mudou[k] = null; n++; } });
    if(chave==="int"){ var idsI = {}; (ref.current.s.internos||[]).forEach(function(x){ idsI[x.id] = 1; }); Object.keys(m.snaps).forEach(function(k){ if(!(k in atual) && m.snaps[k]!=="null" && !idsI[k.slice(2)]){ mudou[k] = null; n++; } }); }   // pedido apagado aqui: apaga para todos
    if(porDif && n && !Object.keys(patches).length){ Object.keys(mudou).forEach(function(k){ m.snaps[k] = json(mudou[k]); }); n = 0; }   // só mudou a ordem de uma lista: nada a gravar
    if(!n){ if(chave==="fc") m.ultFc = fcAgora; if(chave==="inad") m.ultInad = inAgora;
      if(m.tentativas || m.erroEnvio){ m.tentativas = 0; m.erroEnvio = null; m.naoEnviadas = null; if(m.tReenvio){ clearTimeout(m.tReenvio); m.tReenvio = null; } }   // nada a enviar: o envio que tinha falhado já está no servidor (a leitura trouxe) ou a pessoa desfez
      return Promise.resolve(); }
    m.enviando = true;
    // 20/12/2026: emVoo = o que está sendo enviado agora, chave por chave (a leitura que chega no meio não troca estas chaves; ver receber)
    var emVoo = {}, baseEnvio = {}; Object.keys(mudou).forEach(function(k){ emVoo[k] = json(mudou[k]); baseEnvio[k] = m.snaps[k]; }); m.emVoo = emVoo;
    if(chave==="pag"){ m.enviouEm = Date.now(); esquentarPag(); }
    if(LISTAS[chave] && dePessoa(chave)) m.fezEm = Date.now();
    var fechAntes = chave==="pf" ? Object.assign({}, FECH) : {}, nAcoes = (ACOES[chave] || []).length, vAntes = m.versao, outraPessoaGravou = false, falha = null, ep = EPOCA;
    // envio de pagamento que não responde é cortado (30 s; 2 min quando leva arquivo grande) e entra na repetição abaixo. Antes ficava pendurado e nenhum outro pagamento saía deste aparelho até recarregar a página.
    var pesoPag = 0; if(chave==="pag") Object.keys(emVoo).forEach(function(k){ pesoPag += emVoo[k].length; });
    return chamar("PUT", "/estado/"+chave, porDif ? (LISTAS[chave] ? {patches:patches, meta:Object.assign(metaDoEnvio(chave, vAntes), chave==="pf" ? {fech:fechDoEnvio(ref.current.s)} : null)} : {patches:patches}) : {chaves:mudou}, chave==="pag" ? {limiteMs:pesoPag>200000 ? 120000 : 30000} : undefined).then(function(r){
      if(ep!==EPOCA) return;   // o login trocou: a resposta é da conta anterior
      var snapAntes = {}; Object.keys(r.devolver || {}).forEach(function(k){ snapAntes[k] = m.snaps[k]; });
      // LISTAS FINANCEIRAS (23/12/2026): se uma leitura trouxe o lançamento de outra pessoa DURANTE o envio, a cópia confirmada é a dela mais o que foi enviado. Antes voltava a ser só a cópia enviada:
      // o lançamento da outra pessoa parecia criado aqui e um excluído por ela podia voltar.
      Object.keys(mudou).forEach(function(k){ var lida = m.snaps[k]; if(LISTAS[chave] && lida!==undefined && baseEnvio[k]!==undefined && lida!==baseEnvio[k]){ try { m.snaps[k] = json(aplicar(JSON.parse(lida), patches[k], chave, k)); return; } catch(x){} } m.snaps[k] = emVoo[k]; });
      if(LISTAS[chave]) ACOES[chave] = (ACOES[chave] || []).slice(nAcoes); Object.keys(fechAntes).forEach(function(x){ if(FECH[x]===fechAntes[x]) delete FECH[x]; });
      // conta de representante (rpo/rpf): o servidor devolve o que recusou ou carimbou; a tela fica igual ao que vale lá (23/11/2026)
      // 30/11/2026: nos outros módulos o servidor devolve as chaves em que trocou arquivo (data URL) por link /api/arquivo/... (src/server/arquivos-modulo.js).
      // Só entra na tela a chave que a pessoa não mexeu desde o envio; a que mudou no meio fica com o que a pessoa fez e segue no próximo envio (o servidor troca o arquivo de novo, mesmo link).
      if(r.devolver && Object.keys(r.devolver).length){
        // 17/12/2026: o PUT da equipe em rpo/rpf também devolve (foto virou link). Só a conta da representante (resposta com "aceitas") aplica sem conferir.
        var porItemRep = (chave==="rpo" || chave==="rpf") && r.aceitas!==undefined, agora2 = porItemRep ? null : (fatia(ref.current.s, chave) || {}), aplica = {}, mapaS = r.renumerados || {}, cit = CITADAS[chave] || [];
        // 20/12/2026: o que o servidor devolveu (recusa de uma trava, arquivo que virou link, regra aplicada na chegada) entra na tela se a pessoa não mexeu na chave desde o envio.
        // A conferência é pelo CONTEÚDO (igual ao que foi enviado, ou ao que o banco já tinha confirmado). Antes era pela identidade do objeto: toda ação do Direcionar recria os pedidos na memória,
        // então a recusa não entrava, a tela reenviava o valor recusado e o aviso se repetia a cada envio.
        cit.filter(function(k){ return k in r.devolver; }).concat(Object.keys(r.devolver).filter(function(k){ return cit.indexOf(k)<0; })).forEach(function(k){ m.snaps[k] = json(r.devolver[k]); var jA = porItemRep ? "" : json(agora2[k]);
          // lista financeira em que a pessoa mexeu DURANTE o envio (23/12/2026): o que ela fez no meio é reaplicado sobre o que o servidor devolveu
          if(LISTAS[chave] && jA!==undefined && emVoo[k]!==undefined && jA!==emVoo[k]){ try { var op2 = trocaNoOp(k, diff(JSON.parse(emVoo[k]), JSON.parse(jA), chave, k), mapaS), v2;
              if(listaProtegida(chave, k) && op2 && op2.$a){ var ap = aplicarLista(r.devolver[k], op2); v2 = ap.lista; recusasDaJuncao(chave, k, op2, ap.rel); if(cit.indexOf(k)>=0 && Object.keys(ap.mapa).length){ var mk = {}; mk[k] = ap.mapa; mapaS = juntaMapa(mapaS, mk); } } else v2 = reaplicar(k, r.devolver[k], op2, chave);
              esqueceUids(chave, k, r.devolver[k]); aplica[k] = v2; return; } catch(x){} }
          esqueceUids(chave, k, r.devolver[k]);
          if(porItemRep || agora2[k]===atual[k] || jA===emVoo[k] || (snapAntes[k]!==undefined && jA===snapAntes[k])) aplica[k] = r.devolver[k];
          // 22/12/2026 (acerto 1260): a pessoa mexeu na lista no meio do envio: fica o que ela fez, mas o item que outra pessoa já tinha retirado sai (senão ele iria de novo, como se fosse novo)
          else { var rt = r.retirados && r.retirados[k]; if(rt && rt.length && Array.isArray(agora2[k])) aplica[k] = agora2[k].filter(function(x){ return !x || rt.indexOf(x.id)<0; }); } });
        if(LISTAS[chave] && Object.keys(mapaS).length){ trocaPendentes(chave, m.snaps, agora2, mapaS, r.devolver, aplica); }
        if(Object.keys(aplica).length){ d({type:"SYNC_MODULO", chave:chave, conteudo:aplica, devolvido:true, juntou:fezAgora(chave, m), trocados:LISTAS[chave] && Object.keys(mapaS).length ? mapaS : undefined, visto:LISTAS[chave] ? agora2 : undefined}); m.aguarda = ref.current.s; }   // devolvido (22/12/2026): resposta do servidor a um envio DESTA tela; em pag, o pedido recusado desfaz o que ele tinha criado em Negociações e na Família
      }
      var fixo = LISTAS[chave] ? guardaRecusas(chave, patches, r) : 0, avs = (r.avisos || []).filter(function(x){ return !(fixo && /NÃO fo(i|ram) gravada/.test(x)); });   // o que não gravou fica no painel fixo, com o que a pessoa digitou
      if(avs.length) d({type:"AVISO", txt:avs.join(" "), tom:"alerta"});
      // Só avança a versão se ninguém mais gravou no meio (versao+1) ou se nada mudou no servidor (mesma versão).
      // Se outra pessoa gravou no meio, lê na hora só o que mudou desde a versão que a tela tinha (30/11/2026: sem consulta a cada 20 s, é assim que o trabalho dos outros chega).
      // Módulos por item do app (rpo/rpf) seguem a regra deles: a versão é o seq da tabela estado_item.
      // 20/12/2026: a conta parte da versão que a tela tem AGORA (uma leitura pode ter avançado durante o envio) e a versão nunca anda para trás; a versão que o envio revelou fica em m.topo (ver receber).
      // 29/12/2026 (Direcionar: confirmação feita por outra sessão só aparecia depois de recarregar a página). No ambiente de simulação o servidor desfaz a gravação e devolve "versão + 1":
      // essa versão NÃO existe no banco. A tela a guardava; se a próxima gravação de verdade (outra pessoa, robô) recebesse esse mesmo número, a pergunta "tenho a versão N" voltava "igual"
      // e a mudança nunca chegava. Agora a resposta simulada (r.simulado) nunca vira versão da tela: o módulo é lido de novo, inteiro, como já acontecia na leitura seguinte.
      var porItemMod = chave==="rpo" || chave==="rpf", vBase = Math.max(vAntes, m.versao), simulado = !porItemMod && !!r.simulado;
      if(!porItemMod && !simulado && typeof r.versao==="number" && r.versao > (m.topo || 0)){ m.topo = r.versao; m.topoSeq = ++SEQ; }
      if(porItemMod) m.versao = r.versao;
      else if(simulado){ m.versao = 0; m.topo = 0; outraPessoaGravou = true; }
      else if(r.semGravar){ if(r.versao>vBase) outraPessoaGravou = true; }   // 23/12/2026: este envio não gravou nada; versão maior é gravação de OUTRA pessoa. Antes a tela avançava a versão e nunca lia essa gravação
      else if(r.versao===vBase+1 || r.versao<=vBase){ if(r.versao>m.versao) m.versao = r.versao; }
      else if(r.versao>vBase) outraPessoaGravou = true;
      if(chave==="fc") m.ultFc = fcAgora; if(chave==="inad") m.ultInad = inAgora;
    }).catch(function(x){ if(ep!==EPOCA) return; if(/carga inicial/.test((x && x.message) || "")) m.bloqueado = true; else falha = x || {}; })   // módulo ainda sem carga inicial: só a Diretoria sobe; para de tentar até chegar dados do servidor
      .then(function(){
        if(ep!==EPOCA) return;
        var adiadas = m.adiadas; m.enviando = false; m.emVoo = null; m.adiadas = null;
        // ENVIO QUE FALHOU É REPETIDO (20/12/2026). Antes a falha era engolida: a mudança ficava só neste aparelho até a pessoa mexer em outra coisa (pedido da representante com sinal fraco não chegava ao Financeiro).
        // Erro passageiro (sem conexão, corte por tempo, 5xx, 409, 429): repete com espera que dobra (1 s, 2 s, 4 s... até 15 s, com variação) e na hora quando a internet ou a aba voltam.
        // Recusa definitiva (400, 403, 404, 413): não repete sozinho; o erro fica em estadoModulo(c).erroEnvio.
        if(falha){
          var st = Number(falha.status) || 0, perm = st>=400 && st<500 && [401, 408, 409, 425, 429].indexOf(st)<0;
          m.erroEnvio = {em:Date.now(), status:st, msg:String(falha.message || ""), perm:perm};
          m.naoEnviadas = Object.assign(m.naoEnviadas || {}, emVoo);
          if(perm){ m.tentativas = 0; if(m.tReenvio){ clearTimeout(m.tReenvio); m.tReenvio = null; } } else { m.tentativas = (m.tentativas || 0)+1; agendarReenvio(chave, falha); }
        } else { m.tentativas = 0; m.erroEnvio = null; m.naoEnviadas = null; if(m.tReenvio){ clearTimeout(m.tReenvio); m.tReenvio = null; } }
        // o envio não chegou e, no meio, a leitura já trocou o valor pelo de outra pessoa: sem isto a edição sumia calada (não há mais nada a reenviar)
        if(m.presas){ if(falha) m.presas.forEach(function(x){ guardaRecusas(chave, x.patches, x.r); }); m.presas = null; }
        if(LISTAS[chave]) avisaGravacao();
        if(adiadas && m.versao>vAntes) m.versao = vAntes;   // uma leitura no meio do envio deixou de fora as chaves em envio: relê desde a versão de antes para não perder a mudança da outra pessoa
        if(m.deNovo){ m.deNovo = false; if(!falha || m.erroEnvio.perm) empurrar(chave); }
        if(outraPessoaGravou || adiadas) puxar([chave], {forcar:true});
      });
  };
  ref.current.empurrar = empurrar;   // confirmarNoBanco empurra sem esperar o 1 s
  // repetição de um envio que falhou: LÊ antes de repetir. Se o envio anterior chegou ao servidor e só a resposta se perdeu, a leitura traz a gravação, a tela fica igual ao banco e nada é enviado de novo
  // (repetição sem duplicar, também nos módulos gravados por diferença). Depois de 6 tentativas seguidas espera um sinal: internet de volta, aba de volta ou nova mudança na tela.
  var agendarReenvio = function(chave, falha){
    var m = mod(chave); if(m.tReenvio){ clearTimeout(m.tReenvio); m.tReenvio = null; }
    if(m.tentativas > RITMO.reenvioMax) return;
    var esp = esperaDaFalha(m.tentativas, 1000); if(falha && falha.esperar) esp = Math.max(esp, Math.min(60000, falha.esperar*1000));
    m.tReenvio = setTimeout(function(){ m.tReenvio = null; reenviarUm(chave); }, esp);
  };
  var reenviarUm = function(chave){
    var m = ref.current.mods[chave], ep = EPOCA; if(!m || !m.tentativas || m.enviando) return;
    puxar([chave], {forcar:true}).then(function(ok){
      var m2 = ref.current.mods[chave]; if(ep!==EPOCA || !m2 || !m2.tentativas) return;
      if(ok===false){ m2.tentativas++; agendarReenvio(chave); return; }   // nem a leitura passou: segue esperando
      if(ref.current.empurrar) ref.current.empurrar(chave); });
  };
  ref.current.reenviar = function(){ Object.keys(ref.current.mods).forEach(function(c){ var m = ref.current.mods[c]; if(!m || !m.tentativas) return; m.tentativas = 1; if(m.tReenvio){ clearTimeout(m.tReenvio); m.tReenvio = null; } reenviarUm(c); }); };
  // ATUALIZAÇÃO SEM RELÓGIO (30/11/2026, Leonardo; docs/PERFORMANCE.md): lê ao abrir e quando a pessoa volta para a aba (no máximo 1 vez a cada 30 s).
  // Recarregar a página traz tudo. Antes: todos os módulos a cada 20 s e int/pag a cada 5 s em cada aba aberta (cerca de 37 chamadas por minuto por aba).
  useEffect(function(){
    if(!ativo) return undefined;
    puxarAoAbrir(lista);
    return aoVoltarParaAba(function(){ puxarAoAbrir(lista); }, 30000);
  }, [ativo, lista.join(",")]);
  // REDE DE SEGURANÇA: ao esconder a aba (no máximo 1 vez a cada 5 min) e ao fechar a página, confere TODOS os módulos pelo conteúdo,
  // para nada ficar sem enviar caso alguma tela tenha mudado o estado sem trocar o objeto.
  useEffect(function(){
    if(!ativo) return undefined;
    var ult = 0, todos = function(){ var e2 = ref.current.empurrar; if(e2) modulosLigados().forEach(e2); };
    var esconde = function(){ if(abaVisivel() || Date.now()-ult < 300000) return; ult = Date.now(); todos(); };
    document.addEventListener("visibilitychange", esconde); window.addEventListener("pagehide", todos);
    return function(){ document.removeEventListener("visibilitychange", esconde); window.removeEventListener("pagehide", todos); };
  }, [ativo]);
  // envia 1 s depois da última mudança, só os módulos que mudaram (assinatura por identidade, acima)
  var marcas = ref.current.marcas || (ref.current.marcas = {}), sujos = ref.current.sujos || (ref.current.sujos = {}), algum = false;
  if(ativo) lista.forEach(function(c){ var a = c==="fc" ? sigFc(s) : c==="inad" ? sigInad(s) : assinaturaDe(s, c); if(marcas[c]!==a){ marcas[c] = a; sujos[c] = 1; algum = true; } });
  var gatilho = useRef(0); if(algum) gatilho.current++;
  useEffect(function(){
    if(!ativo) return undefined;
    // 19/12/2026: pagamento (pag) sobe 0,3 s depois da última mudança (pedido da representante e conta enviada pelo Financeiro); os demais módulos seguem em 1 s
    // 20/12/2026 (envio prioritário): a PRIMEIRA mudança de pag depois de 1 s sem envio (um toque: pedir conta, direcionar, anexar, confirmar) sai em 0,03 s, e só o módulo pag.
    // Mudanças em sequência (digitação) continuam juntas em 0,3 s, e sempre um envio por vez. Os outros módulos seguem em 1 s.
    var mp = ref.current.mods.pag, pagSujo = !!ref.current.sujos.pag, ja = pagSujo && !!mp && !mp.enviando && Date.now()-(mp.enviouEm || 0) > 1000;
    var soltar = function(){ var l = Object.keys(ref.current.sujos); ref.current.sujos = {}; l.forEach(empurrar); }, t2 = null;
    var t = setTimeout(function(){
      if(!ja){ soltar(); return; }
      delete ref.current.sujos.pag; empurrar("pag");
      if(Object.keys(ref.current.sujos).length) t2 = setTimeout(soltar, 970);
    }, ja ? 30 : pagSujo ? 300 : 1000);
    return function(){ clearTimeout(t); if(t2) clearTimeout(t2); };
  }, [ativo, gatilho.current]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 20/12/2026: a aba voltou, a janela ganhou foco ou a internet voltou = o pagamento é lido na hora e o envio que tinha falhado é repetido (sem esperar o relógio e sem recarregar a página).
  // Aba escondida = o relógio do pagamento para.
  useEffect(function(){
    if(!ativo) return undefined;
    var volta = function(){ if(abaVisivel()) retomarPag(); else pararPag(); }, sinal = function(){ if(abaVisivel()) retomarPag(); };
    document.addEventListener("visibilitychange", volta); window.addEventListener("focus", sinal); window.addEventListener("online", sinal); window.addEventListener("pageshow", sinal);
    return function(){ document.removeEventListener("visibilitychange", volta); window.removeEventListener("focus", sinal); window.removeEventListener("online", sinal); window.removeEventListener("pageshow", sinal); pararPag(); };
  }, [ativo]);
  return modo;
}
export { registrarAcao, ouvirGravacao, situacaoGravacao, fecharRecusas, tentarDeNovo, estadoModulo, ouvirModulos, quandoCarregar, recarregarModulos, vigiarPagamentos, semDoServidor, CHAVES_SINCRONIZADAS, useSyncModulos, modulosLigados, fatia as fatiaDoModulo, CHAVES_DPC, soNaoConfirmados, FORA_DO_NAV, TELA as TELA_DO_ESTADO, soBanco, tudoNoBanco, confirmarNoBanco, pendentesNoBanco, haPendencias };
