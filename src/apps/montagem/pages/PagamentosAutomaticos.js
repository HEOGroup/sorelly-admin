// Sorelly Admin · montagem — pages/PagamentosAutomaticos.js
// Financeiro › Pagamentos › Regras automáticas (antes Pagamentos Automáticos; Marcus, 05/12/2026): tudo o que o sistema decide sozinho no pagamento das representantes, num lugar só.
// CONTAS AUTOMÁTICAS 2.0 (direção, 07/12/2026). Esta tela só CONFIGURA e MOSTRA; quem decide e grava é o servidor (domain/contas-automaticas.js + src/server/robo-noturno.js). Regras: docs/regras/CONTAS-AUTOMATICAS-2.0.md.
// Configuração: 1) barra do controle geral (motor 2.0 e vigência do "Por horário") + UMA linha por representante com seis controles (Conta, Horário e Ativação em cada faixa do Pix)
// · 2) títulos de prestadores (saldo disponível e bloqueio do automático) · 3) regras gerais, só para leitura, com o status real. Relatório: indicadores, agrupamento e histórico (botão no canto esquerdo do título).
// Tudo é gravado em dp.ca2 (módulo dpc): ca2_ativa, ca2_faixa, ca2_vig e ca2_titulo. Nenhum relógio do navegador decide nada: o servidor compara a vigência em milissegundos (fuso de São Paulo).
// A tabela das representantes é a de useContasRep (DirecionarPix.js). Esta tela NÃO cria destino nem numerário e NÃO tem tabela de contas bancárias (a fonte é Financeiro › Contas bancárias).
// Cores = as de Vendas (ordem do Marcus, 06/12/2026): esta tela não troca nenhuma cor do tema. Autorizar o destino não é confirmar o recebimento.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { Pagina } from "@/apps/montagem/components/padrao";
import { AvisoMini, BarraTabela, CelulaBarra, CLS_FINA_ESPACO, PAGINA_CHEIA } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { SeletorConta } from "@/apps/montagem/components/seletor-conta";
import { LIMITE_ISENCAO_AUTO, LIMITE_PIX_PEQUENO, PIX_PEQUENO_ATIVO, dpAutoCfg } from "@/apps/montagem/domain/direcionar-pix";
import { CNPJS_EMPRESA, CONTINGENCIA_MIN, ENTRADA_TITULO, FAIXA_LIMITE, MARGEM_TITULO, MAX_CONTAS_ACERTO, ca2Agrupar, ca2Cfg, ca2Relatorio, campoSP, cfgFaixa, contasEmpresa, diaSP, estadoDaFaixa, janelaAtalho, motivoTitulo, msDoCampo, quandoSP, vigenciaAtiva } from "@/apps/montagem/domain/contas-automaticas";
import { useContasRep } from "@/apps/montagem/pages/DirecionarPix"; // performance-ok: mesma leitura das contas das representantes do Direcionar; mesmo setor
import { nomeDe, podeConferirPag, podeFinanceiro } from "@/apps/montagem/domain/equipe";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { BKC } from "@/apps/montagem/lib/format";
import { use } from "@/apps/montagem/state/context";
import { e, useEffect, useState } from "@/shared/react";

// controles de 18 px, letra de 10 px, sem pílula (a linha da tabela tem 26 px: sobra 4 px em cima e embaixo, o controle nunca encosta na divisória)
var NA_CELULA = " [&_td]:!whitespace-nowrap [&_th]:!whitespace-nowrap [&_td_button]:!rounded-[2px] [&_tbody_td_select]:!h-[15px] [&_tbody_td_select]:!min-h-[15px] [&_tbody_td_select]:!leading-[13px] [&_tbody_td_select]:!text-[11px] [&_tbody_td]:!text-[11px] [&_tbody_td_select]:!text-[var(--cor)] [&_tbody_td_button]:!h-[15px] [&_tbody_td_button]:!min-h-[15px] [&_tbody_td_button]:!text-[11px] [&_tbody_td_button_span]:!text-[11px]";   // padrao-ok: controle dentro da linha de 18 px, sem encostar na divisória (06/12/2026)
var VERDE = {color:"var(--positivo)"}, VERM = {color:"var(--negativo)"}, AMB = {color:"#f5c14b"};
var estado = function(txt, st){ return e("span",{style:st, className:"whitespace-nowrap text-[10px] font-semibold"}, txt); };   // padrao-ok: letra de 10 px da tela fina (20/11/2026)
var dh = function(ts){ if(!ts) return "—"; var d = new Date(ts), p = function(n){ return String(n).padStart(2, "0"); }; return p(d.getDate())+"/"+p(d.getMonth()+1)+" "+p(d.getHours())+":"+p(d.getMinutes()); };
var dmy = function(iso){ return iso ? iso.slice(8, 10)+"/"+iso.slice(5, 7)+"/"+iso.slice(0, 4) : "—"; };
var reais = function(v){ return v==null ? "—" : e("span",{className:"tabular-nums", style:v<0 ? VERM : undefined}, v<0 ? "−"+BKC(-v) : BKC(v)); };
// select azul-claro, compacto, seta à direita, menu aberto claro (sem preto). O mesmo componente em toda a tela (direção, 07/12/2026).
var SETA = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='8' height='5'><path d='M0 0h8L4 5z' fill='%230b1f3a'/></svg>\")";   // padrao-ok: seta do select azul-claro (07/12/2026)
var AZUL = {backgroundColor:"#7da0cc", color:"#0b1f3a", borderColor:"#5585c0"};
// 07/12/2026 (refinamento): na tabela, a Conta é o destaque (azul mais escuro, letra branca suave); Horário e Estado ficam discretos; Ativação vira chave liga/desliga.
var SETA_CLARA = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='6' height='4'><path d='M0 0h6L3 4z' fill='%23dbe4f0'/></svg>\")";   // padrao-ok: seta clara dos seletores escuros (07/12/2026)
var ESCURO = {fontWeight:500, backgroundImage:SETA_CLARA, backgroundSize:"6px 4px", backgroundPosition:"right 3px center"};
var HORA = Object.assign({backgroundColor:"#34465f", color:"#e3eaf4", borderColor:"#465a76"}, ESCURO);   // padrao-ok: horário azul-acinzentado, menos destaque que a Conta (07/12/2026)
var LIGADO = Object.assign({backgroundColor:"#1f4d3a", color:"#d9f5e6", borderColor:"#2f6b51"}, ESCURO);   // padrao-ok: estado ligado discreto (07/12/2026)
var DESLIGADO = Object.assign({backgroundColor:"#333d50", color:"#d5dbe5", borderColor:"#4a5670"}, ESCURO);   // padrao-ok: estado desligado discreto (07/12/2026)
var OPCAO = {backgroundColor:"#13233d", color:"#e8eef7"};   // padrao-ok: menu aberto azul-marinho, texto claro (07/12/2026)   // padrao-ok: select azul pedido pela direção (07/12/2026: 20% mais escuro, letra azul-marinho)
var ALT = "15px";   // padrao-ok: controle compacto da tela (direção, 07/12/2026: 15% menor que os 18 px)
function SelAzul(p){
  return e("select",{value:p.valor, "aria-label":p.rotulo, title:p.dica || p.rotulo, onChange:function(ev){ p.aoMudar(ev.target.value); }, className:"w-full min-w-0 rounded-[2px] border text-center text-[10px] font-semibold outline-none",
    style:Object.assign({height:ALT, lineHeight:"13px", padding:"0 14px 0 4px", textAlignLast:"center", appearance:"none", WebkitAppearance:"none", backgroundImage:SETA, backgroundRepeat:"no-repeat", backgroundPosition:"right 4px center", backgroundSize:"8px 5px"}, AZUL, p.estilo || {}, {"--cor":(p.estilo || AZUL).color})},
    p.ops.map(function(o){ return e("option",{key:o[0], value:o[0], style:OPCAO}, o[1]); }));
}
function BotaoAzul(p){ return e("button",{type:"button", onClick:p.aoClicar, disabled:p.parado, title:p.dica || p.txt, style:Object.assign({height:ALT}, AZUL), className:"whitespace-nowrap rounded-[2px] border px-2 text-[10px] font-semibold leading-none disabled:opacity-50"}, p.txt); }   // padrao-ok: botão de 18 px da tela fina, mesma cor do select (07/12/2026)
// chave liga/desliga da Ativação: verde discreto = ativa, cinza-azulado = desativada; a situação aparece no título (dica)
function Chave(p){ var on = !!p.on, muda = function(){ if(!p.parado) p.aoMudar(!on); };
  return e("span",{role:"switch", "aria-checked":on, "aria-label":p.rotulo, "aria-disabled":p.parado || undefined, tabIndex:p.parado ? -1 : 0, title:p.rotulo+": "+(on ? "ativada" : "desativada"), onClick:muda, onKeyDown:function(ev){ if(ev.key===" " || ev.key==="Enter"){ ev.preventDefault(); muda(); } },
    className:"relative inline-block shrink-0 rounded-full border outline-none transition-colors focus-visible:ring-1 focus-visible:ring-white/70 "+(p.parado ? "cursor-default" : "cursor-pointer"),
    style:{width:22, height:12, backgroundColor:on ? "#2f7d57" : "#46536a", borderColor:on ? "#3f9a6b" : "#5a6882"}},   // padrao-ok: chave pequena da Ativação (07/12/2026)
    e("span",{"aria-hidden":true, className:"absolute top-1/2 -translate-y-1/2 rounded-full transition-all", style:{width:8, height:8, left:on ? 11 : 1, backgroundColor:on ? "#eafff3" : "#c9d2df"}})); }
var CAMPO_DATA = {height:ALT, padding:"0 3px", colorScheme:"light"};
var MODOS = [["noturno", "Noturno"], ["fimsemana", "Final de semana"], ["feriado", "Feriado"], ["personalizado", "Personalizado"], ["desativar", "Desativar"]];
var GRUPOS = [["dia", "Dia"], ["rep", "Representante"], ["cnpj", "CNPJ"], ["banco", "Banco"], ["conta", "Conta bancária"], ["prestador", "Prestador"], ["origem", "Tipo de direcionamento"]];

function AbaPagamentosAutomaticos(){
  var cx = use(), s = cx.state, d = cx.dispatch, dp = s.dp || {pix:[]}, cp = s.cp || {destinos:[]};
  var edita = podeConferirPag(s.usuario) || podeFinanceiro(s.usuario), por = nomeDe(s.usuario), cfg = dpAutoCfg(dp), ca2 = ca2Cfg(dp), agora = Date.now();
  var tc = useContasRep();
  var sv = useState("config"), visao = sv[0], setVisao = sv[1];
  var sr = useState(null), rasc = sr[0], setRasc = sr[1];   // rascunho da vigência {modo, ini, fim}: só vale depois de "Salvar vigência"
  var sf = useState({de:"", ate:"", grupo:"dia"}), fil = sf[0], setFil = sf[1];
  var se = useState({carregando:false, dados:null, erro:""}), srv = se[0], setSrv = se[1];   // o que o servidor informa: títulos de prestador, reservas e última rodada
  var ss = useState({carregando:false, dados:null, erro:""}), sim = ss[0], setSim = ss[1];   // simulação da fila (o servidor calcula e NÃO grava)
  var sg = useState(false), regrasAbertas = sg[0], setRegrasAbertas = sg[1];   // Regras gerais: fechado ao abrir a tela (não fica salvo)
  var sa = useState(""), aviso = sa[0], setAviso = sa[1], stk = useState(0), setTick = stk[1];
  // a tela se atualiza a cada 30 s só para MOSTRAR o estado da vigência; quem liga e desliga a automação é o servidor
  useEffect(function(){ var id = setInterval(function(){ setTick(function(n){ return n+1; }); }, 30000); return function(){ clearInterval(id); }; }, []);   // eslint-disable-line react-hooks/exhaustive-deps -- setTick é estável · performance-ok: só redesenha a tela a cada 30 s, sem chamada ao servidor
  var carregar = function(){ if(!apiAtiva()) return; setSrv(function(o){ return Object.assign({}, o, {carregando:true}); });
    chamar("GET", "/automatico/direcionar?ca2=estado").then(function(j){ setSrv({carregando:false, dados:j, erro:""}); }).catch(function(x){ setSrv({carregando:false, dados:null, erro:(x && x.message) || "Erro ao consultar"}); }); };
  useEffect(function(){ carregar(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps -- consulta uma vez ao abrir
  var simular = function(){ if(!apiAtiva()) return; setSim({carregando:true, dados:null, erro:""});
    chamar("GET", "/automatico/direcionar?ca2=simular").then(function(j){ setSim({carregando:false, dados:j, erro:""}); }).catch(function(x){ setSim({carregando:false, dados:null, erro:(x && x.message) || "Erro ao simular"}); }); };

  var tabela = function(opc, cls){ return e("div",{className:CLS_FINA_ESPACO+NA_CELULA+(cls || "")}, e(TabelaPlanilha,Object.assign({fina:true, grade:true, centro:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true}, opc))); };
  var NOVA = "mx-auto w-full [&_button]:!pl-1 [&_button]:!pr-4 [&_button]:!gap-0 [&_button]:!h-[15px] [&_button]:!min-h-[15px] [&_button]:!py-0 [&_button]:!text-[11px] [&_button]:!font-medium [&_button]:!leading-[13px] [&_button]:!rounded-[3px] [&_button>span[aria-hidden]]:!right-1 [&_button>span[aria-hidden]]:!text-[9px] [&_button_*]:!opacity-100 ";   // padrao-ok: Conta dentro da linha fina (07/12/2026)
  var NOVA_SIM = NOVA+"[&_button]:!bg-[#203F68] [&_button]:!border-[#16304f] [&_button]:!text-white [&_button_*]:!text-white";   // padrao-ok: Conta configurada = azul escuro #203F68 (direção, 07/12/2026)
  var NOVA_ALERTA = NOVA+"[&_button]:!bg-[#7a2430] [&_button]:!border-[#f87171] [&_button]:!text-white [&_button_*]:!text-white";   // padrao-ok: configuração fora da regra, para corrigir (07/12/2026)
  var NOVA_NAO = NOVA+"[&_button]:!bg-[#5279A8] [&_button]:!border-[#3f6491] [&_button]:!text-white [&_button_*]:!text-white";   // padrao-ok: Conta não configurada = azul médio (07/12/2026)

  // ── 1. CONFIGURAÇÃO POR REPRESENTANTE: duas faixas do Pix, três controles em cada uma. Cada controle grava sozinho (ca2_faixa) e não mexe nos outros.
  var repK = function(nome){ return Object.keys(ca2.reps).filter(function(q){ return tc.mesmaRep(q, nome); })[0] || nome; };
  // texto da Conta = para onde o Pix vai hoje (só apresentação: quem decide é o motor no servidor). Automática mostra a conta de menor saldo de agora e o prestador do primeiro título elegível.
  var contasHoje = contasEmpresa(s, CNPJS_EMPRESA, diaSP(agora)), nomeDest = function(id){ var z = (cp.destinos || []).filter(function(x){ return x.id===id; })[0]; return z ? String(z.nome || "") : ""; };
  // Automática: a mesma escolha do motor (contasEmpresa dos quatro CNPJs, menor saldo primeiro), só leitura: não direciona nem reserva
  var autoTxt = "Automática — "+(contasHoje[0] ? contasHoje[0].nome : "sem conta elegível");
  // obrigações de Negociações (prestador e fornecedor) que o Financeiro pode escolher agora: a função oficial motivoTitulo com novo=false (chave Pix, bloqueio, janela, dívida e saldo disponível acima de R$ 1.000).
  // A entrada acima de R$ 5.000 (novo=true) vale só quando o motor escolhe sozinho (titEleg). A lista vem do servidor (Negociações, pagos e reservas). 07/12/2026, direção.
  var titSrv = (srv.dados && srv.dados.titulos) || [], semBloq = function(t){ return Object.assign({}, t, {bloqueado:!!ca2.titulosBloq[t.chave]}); };
  var titulosOk = titSrv.filter(function(t){ var t2 = semBloq(t); return !motivoTitulo(t2, t2.disponivel, false); }), titEleg = titSrv.filter(function(t){ var t2 = semBloq(t); return !motivoTitulo(t2, t2.disponivel, true); })[0];
  var ddmm = function(iso){ return iso ? iso.slice(8, 10)+"/"+iso.slice(5, 7) : ""; };
  var contaTxt = function(fx){ var t = fx && fx.destino; if(!t || !t.tipo) return "Não configurada";
    if(t.tipo==="auto") return autoTxt;   // continua automática: o nome é só a conta que o motor indicaria agora
    if(t.tipo==="cnpj") return "CNPJ "+t.cnpj+": menor saldo";
    if(t.tipo==="prestAuto") return titEleg ? "Prestador: "+titEleg.prestador : srv.dados ? "Prestador: sem título elegível" : "Prestador: seleção automática";
    if(t.tipo==="conta" && t.familia) return nomeDest(t.destinoId) ? "Família: "+nomeDest(t.destinoId) : "Destino inativo";
    if(t.tipo==="conta") return t.conta ? "Empresa: "+t.conta : tc.nomeDeConta(t.destinoId, "") || "Destino inativo";
    if(t.tipo==="prestador" && t.titulo){ var tt = titSrv.filter(function(z){ return z.chave===t.titulo; })[0]; return (tt ? tt.prestador : nomeDest(t.destinoId) || "Obrigação")+" · "+(tt ? ddmm(tt.venc) : ddmm(String(t.titulo).split("|")[1] || "")); }   // obrigação escolhida
    var nd = nomeDest(t.destinoId); if(!nd) return "Destino inativo";
    return (t.tipo==="prestador" ? "Prestador: " : "Fornecedor: ")+nd; };
  var linhasRep = tc.linhas.filter(function(l){ return String(tc.chave(l.r)).trim().toLowerCase()!=="sorelly"; }).map(function(l){   // a Sorelly aparece uma vez só, no topo
    var nome = tc.chave(l.r), m = tc.meioDoRep(nome), x = tc.extraDe(l.r), f1 = cfgFaixa(dp, nome, "f1") || {}, f2 = cfgFaixa(dp, nome, "f2") || {};
    var cnpjM = m && m.cnpjId ? ((String(m.cnpjId).match(/(34|46|59|67)/) || [])[1] || String(m.cnpjId)) : "";
    var agoraTxt = function(f){ return estadoDaFaixa(dp, nome, f, agora)==="imediata" ? "automático agora" : "manual agora"; };
    return {id:l.rep, r:l.r, rep:l.rep, nome:nome, origemTxt:!m ? "Sem equipamento" : m.tipo==="LINK" ? "Link" : "Maquininha", cnpjTxt:cnpjM || "—", f1:f1, f2:f2,
      c1:contaTxt(f1), h1:f1.hora==="horario" ? "Por horário" : "24 horas", a1:f1.ativa===true ? "Ativada" : "Desativada", c2:contaTxt(f2), h2:f2.hora==="horario" ? "Por horário" : "24 horas", a2:f2.ativa===true ? "Ativada" : "Desativada",
      desligadaRep:x.desligada===true, dica:"Até "+BKC(FAIXA_LIMITE)+": "+agoraTxt("f1")+" · acima: "+agoraTxt("f2")};
  });
  var linhas = linhasRep;   // coluna Estado removida (direção, 07/12/2026): valem as duas ativações; quem ficou com a automação desligada no controle antigo aparece marcada no nome, para religar à mão (nada é religado sozinho)   // 07/12/2026: a linha Sorelly/Getnet saiu só da tela; a regra da conta fixa da Getnet continua igual no motor (estado em Regras gerais)
  // árvore do seletor de Conta: Empresa (seleção automática, menor saldo por CNPJ, conta específica), Prestadores (seleção automática, específico) e Fornecedores (o cadastro continua; o automático não escolhe fornecedor)
  var grupoDe = function(rx){ return (tc.nosFixa || []).filter(function(g){ return rx.test(g.nome || ""); })[0] || {itens:[]}; };
  var folha = function(nome, ca2d){ return {nome:nome, id:"", conta:"", ca2:ca2d}; };
  var reais2 = function(v){ return v<0 ? "−"+BKC(-v) : BKC(v); }, corV = function(v){ return v>0 ? "var(--positivo)" : v<0 ? "var(--negativo)" : null; };
  // Obrigações: cada título de Negociações é uma opção (vencidos e mais antigos primeiro, ordem do motor). Escolher grava o vínculo com o título (destino.titulo = chave da obrigação).
  var nosObrig = titulosOk.map(function(t){ return {nome:t.prestador+" "+t.venc, id:t.destinoId, conta:"", cols:[t.prestador, ddmm(t.venc), reais2(t.divida), reais2(t.disponivel)], w:[38, 18, 22, 22], heads:["Prestador", "Vencimento", "Dívida real", "Disponível"], cores:[null, t.vencido ? "var(--negativo)" : null, null, corV(t.disponivel)], ca2:{tipo:"prestador", destinoId:t.destinoId, titulo:t.chave}}; });
  var nosEmpresa = grupoDe(/^Empresa/).itens.filter(function(cn){ return /^CNPJ/i.test(cn.nome || ""); }).map(function(cn){   // só as contas que o motor aceitaria agora (contasEmpresa: ativa, saldo informado, chave Pix válida, sem caixa, rotativo ou garantida)
      var idD = cn.id || ((cn.itens || [])[0] || {}).id, dd = (cp.destinos || []).filter(function(z){ return z.id===idD; })[0], num = dd ? String(dd.cnpjId || "") : "";
      var elgN = dd ? contasEmpresa(s, [String(dd.cnpjId)], diaSP(agora)).map(function(c){ return c.nome; }) : [];
      var contas = (cn.itens || [cn]).filter(function(c){ return !/garantida|rotativ/i.test(c.conta || c.nome || "") && elgN.indexOf(c.conta || "")>=0; }).map(function(c){ return Object.assign({}, c, {ca2:{tipo:"conta", destinoId:c.id, conta:c.conta || ""}}); });
      var menor = CNPJS_EMPRESA.indexOf(num)>=0 ? [{nome:"Menor saldo do CNPJ "+num, id:"", conta:"", cols:["Menor saldo do CNPJ "+num, "automático"], w:[62, 38], heads:["Conta", "Saldo"], ca2:{tipo:"cnpj", cnpj:num}}] : [];
      return {nome:cn.nome, itens:menor.concat(contas)}; }).filter(function(g){ return g.itens.length; });
  // Pix até R$ 1.000,00: só contas da empresa, os CNPJs direto no primeiro nível. Acima: Empresa e, se houver, Obrigações. Sem a opção Automática geral (direção, 07/12/2026); o menor saldo de cada CNPJ continua.
  var nosF1 = nosEmpresa;
  var nosF2 = [{nome:"Empresa", itens:nosEmpresa}].concat(nosObrig.length ? [{nome:"Obrigações", qtd:nosObrig.length, larMin:420, itens:nosObrig}] : []).filter(function(g){ return !g.itens || g.itens.length; });
  // configuração gravada antes da regra nova e que hoje não vale (faixa 1 fora da empresa, fornecedor, conta pessoal): fica marcada para corrigir; nada é trocado sozinho
  // 07/12/2026: Automática geral e seleção automática de prestador saíram do menu: quem já tinha continua funcionando no motor, mas fica marcado para escolher; obrigação escolhida que deixou de valer (paga, até R$ 1.000 disponível) também
  var incompat = function(f, fx){ var t = fx && fx.destino; return !!(t && t.tipo) && ((f==="f1" && ["auto", "cnpj", "conta"].indexOf(t.tipo)<0) || t.tipo==="auto" || t.tipo==="prestAuto" || t.tipo==="fornecedor" || (t.tipo==="conta" && t.familia) || (t.tipo==="prestador" && !!srv.dados && !titulosOk.some(function(z){ return t.titulo ? z.chave===t.titulo : z.destinoId===t.destinoId; }))); };
  var grava = function(l, f, patch){ setAviso(""); d({type:"DP", op:"ca2_faixa", rep:repK(l.nome), faixa:f, patch:patch, por:por}); };
  var nomeFaixa = function(f){ return f==="f1" ? "até "+BKC(FAIXA_LIMITE) : "acima de "+BKC(FAIXA_LIMITE); };
  var celConta = function(l, f){ var txt = l[f==="f1" ? "c1" : "c2"]; if(l.sorelly) return "—"; if(!edita) return e("span",{className:"whitespace-nowrap"}, txt);
    var ruim = incompat(f, l[f]);
    return e("div",{className:ruim ? NOVA_ALERTA : txt==="Não configurada" ? NOVA_NAO : NOVA_SIM, title:ruim ? "Configuração fora da regra atual: escolha outra conta" : undefined}, e(SeletorConta,{nos:f==="f1" ? nosF1 : nosF2, texto:ruim ? "Corrigir: "+txt : txt, rotulo:"Conta do Pix "+nomeFaixa(f)+" de "+l.rep, titulo:"Conta", centro:true, fino:true, igual:true, larMax:300, compacto:true, semQuebra:true, vazio:false, onEscolher:function(idd, cta, no){ if(no && no.ca2) grava(l, f, {destino:no.ca2}); }})); };
  var celHora = function(l, f){ var fx = l[f] || {}, v = fx.hora==="horario" ? "horario" : "24h"; if(l.sorelly) return "—"; if(!edita) return l[f==="f1" ? "h1" : "h2"];
    return e("div",{className:"flex justify-center"}, e(SelAzul,{valor:v, estilo:HORA, rotulo:"Horário do Pix "+nomeFaixa(f)+" de "+l.rep, ops:[["24h", "24 horas"], ["horario", "Por horário"]], aoMudar:function(v2){ grava(l, f, {hora:v2}); }})); };
  var celAtiva = function(l, f){ var fx = l[f] || {}, on = fx.ativa===true; if(l.sorelly) return "—";
    return e("div",{className:"flex items-center justify-center"}, e(Chave,{on:on, parado:!edita, rotulo:"Ativação do Pix "+nomeFaixa(f)+" de "+l.rep, aoMudar:function(liga2){
      if(liga2 && !(fx.destino && fx.destino.tipo)){ setAviso("Escolha a conta de "+l.rep+" ("+nomeFaixa(f)+") antes de ativar"); return; } grava(l, f, {ativa:liga2}); }})); };
  var trio = function(f, n){ return [
    {k:"c"+n, t:"Conta", w:"20.5%", sep:true, render:function(v, l){ return celConta(l, f); }},
    {k:"h"+n, t:"Horário", w:"8%", render:function(v, l){ return celHora(l, f); }},
    {k:"a"+n, t:"Ativação", w:"4%", render:function(v, l){ return celAtiva(l, f); }}]; };
  var cols = [
    {k:"rep", t:"Representante", fixa:true, w:"19%", render:function(v, l){ if(!l.desligadaRep) return v;
      return e("span",{className:"whitespace-nowrap"}, v+" · ", edita ? e("button",{type:"button", title:"A automação desta representante foi desligada no controle antigo. Clique para religar.", onClick:function(){ d({type:"DP", op:"rep_auto", rep:tc.chaveDe(l.r), ligada:true, por:por}); }, style:VERM, className:"underline"}, "desligada, religar") : estado("desligada", VERM)); }},
    {k:"origemTxt", t:"Origem", w:"10%"},
    {k:"cnpjTxt", t:"CNPJ", w:"6%"}].concat(trio("f1", 1), trio("f2", 2));
  // Representante, Origem, CNPJ e Estado ocupam os dois níveis do cabeçalho (rowspan, cabAlto): sem barra vazia em cima e sem linha cruzando o título (07/12/2026)
  var cabAcima = [[{t:"Pix até "+BKC(FAIXA_LIMITE), span:3, sep:true}, {t:"Pix acima de "+BKC(FAIXA_LIMITE), span:3, sep:true}]], cabAlto = ["rep", "origemTxt", "cnpjTxt"];

  // ── CONTROLE GERAL: motor 2.0 (liga e desliga, reversível) e vigência do "Por horário". O atalho só PREENCHE início e término; vale depois de salvar. O servidor é quem avalia.
  var vig = ca2.vig || {}, emVigor = vigenciaAtiva(vig, agora), agendada = Number(vig.ini)>agora && Number(vig.fim)>Number(vig.ini);
  var campos = rasc || {modo:vig.modo || "desativar", ini:campoSP(Number(vig.ini) || 0), fim:campoSP(Number(vig.fim) || 0)};
  var escolheModo = function(v){ setAviso("");
    if(v==="desativar"){ setRasc(null); if(vig.modo || vig.ini) d({type:"DP", op:"ca2_vig", modo:"desativar", por:por}); return; }
    if(v==="personalizado"){ setRasc({modo:v, ini:campoSP(Number(vig.ini)>agora ? Number(vig.ini) : agora), fim:campoSP(Number(vig.fim)>agora ? Number(vig.fim) : agora+12*3600000)}); return; }
    var j = janelaAtalho(v, agora); if(!j){ setAviso("Nenhum feriado encontrado no calendário"); return; } setRasc({modo:v, ini:campoSP(j.ini), fim:campoSP(j.fim), nome:j.nome || ""}); };
  var salvaVig = function(){ var a = msDoCampo(campos.ini), b = msDoCampo(campos.fim);
    if(!a || !b){ setAviso("Informe o início e o término"); return; } if(b<=a){ setAviso("O término vem depois do início"); return; } if(b<=agora){ setAviso("O término já passou"); return; }
    d({type:"DP", op:"ca2_vig", modo:campos.modo==="desativar" ? "personalizado" : campos.modo, ini:a, fim:b, por:por}); setRasc(null); setAviso(""); };
  var campoData = function(chave, rotulo){ return e("input",{type:"datetime-local", value:campos[chave], disabled:!edita, "aria-label":rotulo, title:rotulo+" (horário de Brasília)", onChange:function(ev){ var v = ev.target.value; setRasc(Object.assign({}, campos, {modo:campos.modo==="desativar" ? "personalizado" : campos.modo}, chave==="ini" ? {ini:v} : {fim:v})); }, style:Object.assign({}, CAMPO_DATA, AZUL), className:"w-[132px] rounded-[2px] border text-center text-[10px] font-semibold outline-none"}); };   // padrao-ok: campo de data da barra fina (07/12/2026)
  var estadoGeral = !ca2.ativa ? "Motor 2.0 desligado: vale o motor atual" : emVigor ? "Automático por horário em vigor" : agendada ? "Agendado" : "Manual (24 horas e 10 minutos seguem valendo)";
  var transicao = emVigor ? "Volta ao manual: "+quandoSP(Number(vig.fim)) : agendada ? "Começa: "+quandoSP(Number(vig.ini))+" · termina: "+quandoSP(Number(vig.fim)) : "—";
  var barra = e(BarraTabela,null,
    e(CelulaBarra,{rotulo:"Motor 2.0"}, e("div",{className:"w-[92px]"}, edita ? e(SelAzul,{valor:ca2.ativa ? "1" : "0", rotulo:"Motor das Contas Automáticas 2.0", dica:"Ligado: o servidor direciona pelas regras 2.0. Desligado: vale o motor atual.", ops:[["1", "Ligado"], ["0", "Desligado"]], aoMudar:function(v){ d({type:"DP", op:"ca2_ativa", valor:v==="1", por:por}); }}) : estado(ca2.ativa ? "Ligado" : "Desligado", ca2.ativa ? VERDE : VERM))),
    e(CelulaBarra,{rotulo:"Por horário"}, e("div",{className:"w-[118px]"}, edita ? e(SelAzul,{valor:campos.modo, rotulo:"Atalho da vigência", ops:MODOS, aoMudar:escolheModo}) : e(AvisoMini,null, (MODOS.filter(function(z){ return z[0]===campos.modo; })[0] || MODOS[4])[1]))),
    e(CelulaBarra,{rotulo:"Início"}, campoData("ini", "Início da vigência")),
    e(CelulaBarra,{rotulo:"Término"}, campoData("fim", "Término da vigência")),
    rasc && edita ? e(CelulaBarra,{rotulo:"Vigência"}, e("div",{className:"flex gap-1 px-1"}, e(BotaoAzul,{txt:"Salvar vigência", aoClicar:salvaVig}), e(BotaoAzul,{txt:"Descartar", aoClicar:function(){ setRasc(null); setAviso(""); }}))) : null,
    e(CelulaBarra,{rotulo:"Estado atual"}, e(AvisoMini,null, estadoGeral)),
    e(CelulaBarra,{rotulo:"Próxima mudança"}, e(AvisoMini,null, transicao)),
    e(CelulaBarra,{rotulo:"Fila"}, e("div",{className:"px-1"}, e(BotaoAzul,{txt:sim.carregando ? "Simulando" : "Simular fila", parado:sim.carregando, dica:"Mostra o que o motor 2.0 faria com a fila agora. Nada é gravado.", aoClicar:simular}))),
    aviso ? e(CelulaBarra,{rotulo:"Aviso"}, e(AvisoMini,{erro:true}, aviso)) : null);

  // ── SIMULAÇÃO DA FILA (o servidor calcula com a configuração desta tela e não grava nada)
  var simD = sim.dados, simLinhas = !simD ? [] : (simD.itensLista || []).map(function(i){ return {id:"d"+i.id, rep:String(i.rep || "").replace(/^Representante\s+/i, ""), rev:i.rev || "", valor:i.valor, res:"Direcionaria", conta:i.conta || "—", motivo:i.motivo || i.regra || ""}; })
    .concat((simD.filaLista || []).map(function(i){ return {id:"f"+i.id, rep:String(i.rep || "").replace(/^Representante\s+/i, ""), rev:i.rev || "", valor:i.valor, res:"Fica na fila", conta:"—", motivo:i.motivo || ""}; }));
  var colsSim = [{k:"rep", t:"Representante"}, {k:"rev", t:"Revendedora"}, {k:"valor", t:"Valor", render:reais}, {k:"res", t:"Resultado", render:function(v){ return estado(v, v==="Direcionaria" ? VERDE : AMB); }}, {k:"conta", t:"Conta"}, {k:"motivo", t:"Motivo"}];
  var simTitulo = "Simulação da fila"+(simD ? " · "+(simD.rodou ? (simD.direcionados || 0)+" direcionaria, "+(simD.naFila || 0)+" fica na fila" : simD.motivo || "nada a simular") : "");

  // ── 2. TÍTULOS DE PRESTADORES (fonte: Negociações). O saldo disponível já desconta o que foi direcionado e ainda não tem comprovante. O Financeiro pode tirar um título do automático.
  var titulos = ((srv.dados && srv.dados.titulos) || []).map(function(t){ var t2 = Object.assign({}, t, {bloqueado:!!ca2.titulosBloq[t.chave]}), mot = motivoTitulo(t2, t2.disponivel, true);
    return Object.assign(t2, {id:t.chave, vencTxt:dmy(t.venc)+(t.vencido ? " · vencido" : ""), sit:mot || "Elegível", pode:!mot}); });
  var colsTit = [
    {k:"prestador", t:"Prestador"}, {k:"vencTxt", t:"Vencimento"}, {k:"valor", t:"Valor do título", render:reais}, {k:"divida", t:"Dívida real", render:reais}, {k:"reservado", t:"Direcionado sem comprovante", render:reais}, {k:"disponivel", t:"Saldo disponível", render:reais},
    {k:"sit", t:"Situação no automático", render:function(v, l){ return estado(v, l.pode ? VERDE : AMB); }},
    {k:"bloqueado", t:"Automático", render:function(v, l){ return !edita ? estado(v ? "Bloqueado" : "Liberado", v ? VERM : VERDE) : e("div",{className:"flex justify-center px-1"}, e(SelAzul,{valor:v ? "1" : "0", rotulo:"Automático no título de "+l.prestador+" de "+l.vencTxt, ops:[["0", "Liberado"], ["1", "Bloqueado"]], aoMudar:function(v2){ d({type:"DP", op:"ca2_titulo", tituloId:l.chave, bloqueado:v2==="1", por:por}); }})); }}];
  var nReservas = srv.dados ? Object.keys(srv.dados.reservas || {}).length : 0;

  // ── 3. REGRAS GERAIS: só leitura. O status diz o que o sistema faz HOJE: regra do motor 2.0 só vale com o motor ligado; regra do motor atual deixa de valer quando o 2.0 liga.
  var st2 = ca2.ativa ? "Ativa" : "Pronta, com o motor 2.0 desligado", stV1 = function(on){ return ca2.ativa ? "Substituída pelo motor 2.0" : on ? "Ativa" : "Desativada"; };
  var regras = [
    {regra:"Contingência de "+CONTINGENCIA_MIN+" minutos", quando:"Pedido de Pix sem conta há "+CONTINGENCIA_MIN+" minutos, a qualquer hora, mesmo com a automação desativada", faz:"Conta de menor saldo informado entre as contas elegíveis dos CNPJs 34, 46, 59 e 67; nunca prestador nem Itaú Marco PJ", st:st2},
    {regra:"Maquininha ou link antes da conta", quando:"Acerto com maquininha ou link de um CNPJ e Pix complementar", faz:"O Pix vai para a conta de menor saldo do CNPJ do equipamento; maquininha e link de CNPJs diferentes ficam com o Financeiro", st:st2},
    {regra:"Faixas do Pix", quando:"Cada Pix é avaliado sozinho: até "+BKC(FAIXA_LIMITE)+" (inclusive) ou acima", faz:"Vale a Conta, o Horário e a Ativação da faixa na linha da representante", st:st2},
    {regra:"Horário", quando:"Faixa em 24 horas ou Por horário", faz:"24 horas vale sempre; Por horário só vale dentro da vigência do controle geral, avaliada no servidor", st:st2},
    {regra:"Sem limite de valor", quando:"Qualquer valor de Pix", faz:"O motor 2.0 não tem valor máximo para direcionar", st:st2},
    {regra:"Saldo das contas", quando:"Escolha por menor saldo", faz:"Usa só o último saldo informado em Contas bancárias; não desconta Pix pendente e nunca altera saldo", st:st2},
    {regra:"Títulos de prestadores", quando:"Conta da faixa em prestador", faz:"Vencidos primeiro; do dia 1 ao 24, vencidos e mês corrente; do dia 25 em diante, também até o dia 10 do mês seguinte; título novo só com dívida acima de "+BKC(ENTRADA_TITULO), st:st2},
    {regra:"Reserva do título", quando:"Pix direcionado a prestador sem comprovante", faz:"O valor fica reservado na hora; o automático nunca quita o título e para quando o saldo disponível chega a "+BKC(MARGEM_TITULO), st:st2},
    {regra:"Divisão do Pix", quando:"Pix maior que o saldo disponível do título", faz:"No máximo dois Pix por solicitação e "+MAX_CONTAS_ACERTO+" contas por acerto; a sobra vai para outro título ou para o Itaú Marco PJ", st:st2},
    {regra:"Fornecedor na conta da faixa", quando:"Faixa configurada com fornecedor", faz:"O automático não escolhe fornecedor: o pedido fica com o Financeiro", st:st2},
    {regra:"Comprovante", quando:"Comprovante anexado pela representante", faz:"A leitura automática ajuda a conferir; só uma pessoa confirma o pagamento", st:"Ativa"},
    {regra:"Pix pequeno com terceiros", quando:"Pix abaixo de "+BKC(LIMITE_PIX_PEQUENO)+" que iria para prestador", faz:"Vai para o Itaú Marco PJ", st:PIX_PEQUENO_ATIVO ? "Ativa" : "Desligada"},
    {regra:"Pedido repetido", quando:"Pedido que passa do total a pagar do acerto", faz:"Não entra de novo na fila", st:"Ativa"},
    {regra:"Pix para Rotativo", quando:"Conta do tipo Rotativo", faz:"Nunca recebe Pix pelo direcionamento automático", st:"Ativa"},
    {regra:"Pix para Garantida", quando:"Conta do tipo Garantida", faz:"Nunca recebe Pix pelo direcionamento automático", st:"Ativa"},
    {regra:"Atendimento interno (Getnet)", quando:"Getnet da Sorelly é da Pontual (CNPJ 46)", faz:"Sem conta fixa da Getnet, o Financeiro escolhe no Direcionar", st:"Ativa"},
    {regra:"Conta fixa da Getnet", quando:"Pix complementar de acerto com cartão na Getnet da Sorelly", faz:"Vai para a conta fixa da linha Sorelly", st:cfg.getnetFixa ? "Ativa" : "Desativada"},
    {regra:"Isenção de diferença pequena", quando:"Diferença de brinde ou resto de até "+BKC(LIMITE_ISENCAO_AUTO), faz:"Isenta sozinho e registra o motivo", st:"Ativa"},
    {regra:"Maquininha única", quando:"Cartão de representante com uma maquininha ativa, CNPJ válido e destino ativo", faz:"Direciona sozinho para o CNPJ da maquininha", st:cfg.maqUnica ? "Ativa" : "Desativada"},
    {regra:"Motor atual: direcionamento no servidor", quando:"Pedido de conta feito no admin das representantes", faz:"Aplica as regras do motor atual na hora do pedido", st:stV1(cfg.servidor)},
    {regra:"Motor atual: Pix associado à maquininha ou link", quando:"Acerto com Pix na fila e maquininha ou link de um único CNPJ", faz:"Conta do mesmo CNPJ com o saldo mais negativo", st:stV1(cfg.linkCnpj)},
    {regra:"Motor atual: Pix exclusivo", quando:"Acerto só com Pix, de representante com conta fixa", faz:"Vai para a conta fixa escolhida", st:stV1(cfg.pixExclusivo)}];
  var corSt = function(v){ return v==="Ativa" ? VERDE : v==="Desativada" ? VERM : /^Pronta/.test(v) ? AMB : undefined; };
  var colsRegras = [{k:"regra", t:"Regra"}, {k:"quando", t:"Quando vale"}, {k:"faz", t:"Comportamento"}, {k:"st", t:"Status", render:function(v){ return estado(v, corSt(v)); }}];

  // ── RELATÓRIO: base = as divisões dos pedidos de representante (pedido dividido conta pelas parcelas, nunca de novo pelo total)
  var rel = visao==="relatorio" ? ca2Relatorio(s, {agora:agora, de:fil.de, ate:fil.ate}) : null;
  var relatorio = function(){
    var conta = function(fn){ return rel.linhas.filter(fn).length; }, n = function(v){ return v==null ? "—" : String(v); };
    var ind = [
      {id:"t", ind:"Total direcionado", valor:rel.total, qtd:n(rel.linhas.length)+" Pix"}, {id:"m", ind:"Direcionado manualmente", valor:rel.manual, qtd:n(conta(function(l){ return l.tipo==="manual"; }))+" Pix"},
      {id:"a", ind:"Direcionado automaticamente", valor:rel.automatico, qtd:n(conta(function(l){ return l.tipo!=="manual"; }))+" Pix"}, {id:"d", ind:"Automático por "+CONTINGENCIA_MIN+" minutos", valor:rel.dezMin, qtd:n(conta(function(l){ return l.tipo==="10min"; }))+" Pix"},
      {id:"c", ind:"Pagamento confirmado", valor:rel.confirmado, qtd:"—"}, {id:"g", ind:"Aguardando confirmação", valor:rel.aguardando, qtd:"—"},
      {id:"s", ind:"Solicitações recebidas", valor:null, qtd:n(rel.solicitacoes)}, {id:"r", ind:"Solicitações direcionadas", valor:null, qtd:n(rel.direcionados)},
      {id:"e", ind:"Tempo médio de atendimento", valor:null, qtd:rel.tempoMedio==null ? "—" : String(rel.tempoMedio).replace(".", ",")+" min"}, {id:"x", ind:"Fora do prazo de "+CONTINGENCIA_MIN+" minutos", valor:null, qtd:n(rel.atrasadas)},
      {id:"f", ind:"Falhas da contingência", valor:null, qtd:n(rel.falhas)}, {id:"k", ind:"Correções e reaberturas", valor:null, qtd:n(rel.correcoes)}];
    var grupos = ca2Agrupar(rel.linhas, fil.grupo).map(function(g, i){ return Object.assign({id:"g"+i}, g, {grupo:fil.grupo==="dia" ? dmy(g.grupo) : fil.grupo==="cnpj" && g.grupo!=="—" ? "CNPJ "+g.grupo : g.grupo}); });
    var hist = rel.linhas.map(function(l){ return Object.assign({}, l, {quando:dh(l.ts), espera:l.min==null ? "—" : String(Math.round(l.min))+" min", acertoTxt:l.acerto || "—"}); });
    var data = function(chave, rotulo){ return e("input",{type:"date", value:fil[chave], "aria-label":rotulo, title:rotulo, onChange:function(ev){ var v = ev.target.value; setFil(function(o){ var x = Object.assign({}, o); x[chave] = v; return x; }); }, style:Object.assign({}, CAMPO_DATA, AZUL), className:"w-[104px] rounded-[2px] border text-center text-[10px] font-semibold outline-none"}); };   // padrao-ok: campo de data da barra fina (07/12/2026)
    var barraRel = e(BarraTabela,null,
      e(CelulaBarra,{rotulo:"De"}, data("de", "Pedidos recebidos a partir de")), e(CelulaBarra,{rotulo:"Até"}, data("ate", "Pedidos recebidos até")),
      e(CelulaBarra,{rotulo:"Agrupar por"}, e("div",{className:"w-[150px]"}, e(SelAzul,{valor:fil.grupo, rotulo:"Agrupar o relatório por", ops:GRUPOS, aoMudar:function(v){ setFil(function(o){ return Object.assign({}, o, {grupo:v}); }); }}))));
    return [
      e(BlocoPainel,{key:"rel-ind", titulo:"Relatório das contas automáticas", compacto:true, acao:trocaVisao}, barraRel,
        tabela({cols:[{k:"ind", t:"Indicador"}, {k:"valor", t:"Valor", render:reais}, {k:"qtd", t:"Quantidade"}], linhas:ind, chave:"id", limite:50, vazio:"Sem dados."})),
      e(BlocoPainel,{key:"rel-grp", titulo:"Por "+(GRUPOS.filter(function(z){ return z[0]===fil.grupo; })[0] || GRUPOS[0])[1].toLowerCase(), compacto:true},
        tabela({cols:[{k:"grupo", t:(GRUPOS.filter(function(z){ return z[0]===fil.grupo; })[0] || GRUPOS[0])[1]}, {k:"qtd", t:"Pix"}, {k:"valor", t:"Direcionado", render:reais}, {k:"confirmado", t:"Confirmado", render:reais}, {k:"aguardando", t:"Aguardando", render:reais}], linhas:grupos, chave:"id", limite:200, vazio:"Nenhum Pix direcionado no período."})),
      e(BlocoPainel,{key:"rel-hist", titulo:"Histórico", compacto:true},
        tabela({cols:[{k:"quando", t:"Direcionado em"}, {k:"rep", t:"Representante"}, {k:"rev", t:"Revendedora"}, {k:"acertoTxt", t:"Acerto"}, {k:"valor", t:"Valor", render:reais}, {k:"destino", t:"Destino"}, {k:"conta", t:"Conta", render:function(v){ return v || "—"; }},
          {k:"origem", t:"Origem"}, {k:"motivo", t:"Motivo", render:function(v){ return e("span",{title:v || ""}, v || "—"); }}, {k:"estado", t:"Estado", render:function(v){ return estado(v, v==="Confirmado" ? VERDE : AMB); }}, {k:"espera", t:"Espera"}], linhas:hist, chave:"id", limite:300, vazio:"Nenhum Pix direcionado no período."}))];
  };
  var trocaVisao = e(BotaoAzul,{txt:visao==="config" ? "Relatório" : "Configuração", dica:visao==="config" ? "Abrir o relatório" : "Voltar à configuração", aoClicar:function(){ setVisao(visao==="config" ? "relatorio" : "config"); }});
  var tituloTit = "Títulos de prestadores"+(srv.carregando ? " · consultando" : srv.erro ? " · "+srv.erro : srv.dados ? " · "+nReservas+(nReservas===1 ? " reserva sem comprovante" : " reservas sem comprovante") : "");
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case !gap-0 [&>section+section]:!border-t-[4px] [&>section+section]:!border-t-white"},
    visao==="relatorio" ? relatorio() : [
      e(BlocoPainel,{key:"pa-cfg", titulo:"Regras automáticas", compacto:true, acao:trocaVisao}, barra, tabela({cols:cols, linhas:linhas, chave:"id", limite:300, cabAcima:cabAcima, cabAlto:cabAlto, larguraTabela:"100%", vazio:"Nenhuma representante."}, " [--lh:22px] [&_thead_th]:!h-[18px] [&_thead_th[data-barra]]:!h-[21px] [&_thead_th[data-barra]]:!text-[12px] [&_thead_th[data-barra]]:!font-semibold [&_thead_th[data-barra]]:!text-white")),   // padrao-ok: linha de 20 px (+25%), títulos das faixas 12 px (direção, 07/12/2026)
      sim.dados || sim.erro ? e(BlocoPainel,{key:"pa-sim", titulo:sim.erro ? "Simulação da fila · "+sim.erro : simTitulo, compacto:true, acao:e(BotaoAzul,{txt:"Fechar", aoClicar:function(){ setSim({carregando:false, dados:null, erro:""}); }})}, tabela({cols:colsSim, linhas:simLinhas, chave:"id", limite:200, vazio:"Nenhum pedido de representante na fila."})) : null,
      e(BlocoPainel,{key:"pa-regras", titulo:"Regras gerais", compacto:true, fechado:!regrasAbertas, dir:e(BotaoAzul,{txt:regrasAbertas ? "Recolher" : "Expandir", aoClicar:function(){ setRegrasAbertas(!regrasAbertas); }})}, tabela({cols:colsRegras, linhas:regras, chave:"regra", limite:100, vazio:"Nenhuma regra."}))]);
}
export { AbaPagamentosAutomaticos };
