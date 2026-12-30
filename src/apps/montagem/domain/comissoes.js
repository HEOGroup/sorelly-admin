// Sorelly Admin — domain/comissoes.js
// Comissão das representantes sobre os atendimentos do Consolidado, datas de pagamento (grupos A e B), combustível e inadimplência.
// Funções puras: recebem o estado (ou a config `s.comis`) e devolvem números. Nenhum valor fixo dentro de tela: tudo vem do Configurador de comissões.
//
// Fluxo fechado com o Marcus:
//  · O que a representante preenche no app aparece sozinho no Consolidado (controle do que entrou). Fica pendente até trazer na empresa e o agendamento dar o OK.
//  · Depois do OK do agendamento, o financeiro (Comissões) dá um check em cada valor — com o nome de quem confirmou, e a conta onde o dinheiro entrou.
//  · A comissão é % de cada representante sobre o valor RECEBIDO; o que está em aberto (inadimplência) fica retido. Promissória não assinada bloqueia (dá para desligar).
//  · Cada data de pagamento (grupo A: 1/11/21, grupo B: 6/16/26) paga o que foi confirmado até o corte (padrão: 13h do dia anterior). Confirmado depois entra na data seguinte.
//  · Pix que a revendedora mandou direto para a representante ("Pix representante"): o financeiro diz de qual representante é e já conta como comissão paga a ela.
//  · A pagar = confirmado + combustível (km × gasolina do dia ÷ km por litro) + ajuste − pago direto.
//  · Kit novo (R$ 20, R$ 35 com expositor — provisório) só com o termo assinado; reposição tem comissão fixa da própria entrega.
import { nomeDe } from "@/apps/montagem/domain/equipe";
import { REPS_AVAL } from "@/apps/montagem/domain/representantes";
import { multaPendenteVale } from "@/apps/montagem/domain/consignado";

var r2 = function(n){ return Math.round((n||0)*100)/100; };
var pad = function(n){ return String(n).padStart(2,"0"); };
var isoData = function(a, m, dia){ return a+"-"+pad(m+1)+"-"+pad(dia); };

var COMIS0 = {pctPadrao:8, reps:[], ciclos:{A:[1,11,21], B:[6,16,26]}, corteHora:13, corteDias:1,
  nf:{ativo:false, entrega:25, pctKitNovo:2, pctAcerto1:6, revs:[]},   // TESTE do novo fluxo (26/10/2026, Curitiba, 60 dias): Representante Kit Novo entrega (R$ 25 + gasolina) e leva 2% do 1º acerto; a Rep. Acerto leva 6% no 1º acerto e 8% depois. Só vale para as revendedoras marcadas em nf.revs.
  kitNovo:20, kitNovoExpo:35, reposicao:15, exigirProm:true, termos:{}, kmPorLitro:11, combSemEnvio:200, fixoV:2, gasolinaPR:null, gasolina:{}, fech:{}, kmDia:{}};

// MAIS DE UM CADASTRO = UMA PESSOA (24/11/2026, Marcus: tudo da Thalita em BI, CU e CV é da mesma pessoa; o mesmo para a Anne em E2, EE e EX).
// Os cadastros que o Agendamento marcou com o mesmo GRUPO viram uma representante só em Comissões: o nome que vale é o do primeiro cadastro do grupo na configuração (Thalita Torazzi, Anne Asley).
function mapaUnico(s){
  var reps = (s && s.agend && s.agend.config && s.agend.config.representantes) || [], porNome = {}, principal = {};
  reps.forEach(function(r){ if(!r || !r.nome || !r.grupo) return; if(!principal[r.grupo]) principal[r.grupo] = r.nome; porNome[r.nome] = principal[r.grupo]; (r.apelidos || []).forEach(function(a){ if(a) porNome[a] = principal[r.grupo]; }); });
  return porNome;
}
function unico(c, nome){ return (c && c._unico && nome && c._unico[nome]) || nome; }
function comisEfetiva(s){
  var c = Object.assign({}, COMIS0, s.comis || {});
  c._unico = mapaUnico(s);
  c.ciclos = Object.assign({}, COMIS0.ciclos, c.ciclos || {});
  if(!c.v2){ c.corteHora = 13; c.kmPorLitro = 11; }   // regra de 06/10/2026: km até 13h e 11 km por litro (vale até alguém salvar a configuração)
  c.nf = Object.assign({}, COMIS0.nf, c.nf || {}); c.nf.revs = c.nf.revs || [];
  c._nfPrim = nfPrimeiros(c, s);   // id do 1º acerto de cada revendedora do novo fluxo
  c.termos = c.termos || {}; c.fech = c.fech || {}; c.gasolina = c.gasolina || {}; c.kmDia = c.kmDia || {}; c.reps = c.reps || [];
  return c;
}
function ehInterno(r){ return r.origem==="interno"; }
// Novo fluxo (teste): a revendedora está marcada? Devolve {rev, repKitNovo} ou null. Só vale com a chave "ativo" ligada.
var nmNf = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); };
function nfDe(c, rev){ if(!c.nf || !c.nf.ativo) return null; var n = nmNf(rev); return (c.nf.revs||[]).filter(function(x){ return nmNf(x.rev)===n; })[0] || null; }
// o 1º acerto de cada revendedora marcada (o mais antigo): {idDoAcerto: entrada}. Os 2% e 6% valem só nele; do 2º em diante a Rep. Acerto leva a % normal.
function nfPrimeiros(c, s){
  var m = {}; if(!c.nf || !c.nf.ativo || !(c.nf.revs||[]).length) return m;
  var vistos = {}; (s.acertosConsignado||[]).filter(function(r){ return r.tipo==="acerto" && !ehInterno(r) && nfDe(c, r.rev); })
    .sort(function(a, b){ return (a.data||"")<(b.data||"") ? -1 : (a.data||"")>(b.data||"") ? 1 : String(a.id)<String(b.id) ? -1 : 1; })
    .forEach(function(r){ var k = nmNf(r.rev); if(!vistos[k]){ vistos[k] = 1; m[r.id] = nfDe(c, r.rev); } });
  return m;
}
function tsDe(r){ var t = new Date((r.data||"")+"T"+(r.hora||"00:00")+":00").getTime(); return isNaN(t) ? 0 : t; }
function tsIso(x){ var t = x ? new Date(x).getTime() : 0; return isNaN(t) ? 0 : t; }

// Status do atendimento (coluna Status do Consolidado e das Comissões)
var STATUS_KIT = {kit_novo:"Kit novo", kit_novo_exp:"Kit novo + expositor", acerto_kit:"Acerto + kit", acerto_kit_exp:"Acerto + kit + expositor",
  saiu:"Acerto + saiu", condicional:"Acerto + condicional", reposicao:"Reposição"};
function statusDe(r){
  if(r.tipo==="kit_novo_entrega") return STATUS_KIT[r.tipoKit==="kit_novo_exp" ? "kit_novo_exp" : "kit_novo"];
  if(r.tipo==="reposicao" || r.tipo==="reposicao_especial") return STATUS_KIT.reposicao;
  if(r.tipo==="acerto" && r.semNovoKit && !r.entregaKit && !r.kitNovoOk) return "Acerto sem novo kit";   // 07/12/2026: a montagem e o agendamento veem que o kit montado não foi entregue
  return STATUS_KIT[r.tipoKit] || STATUS_KIT.acerto_kit;
}
var STATUS_LISTA = ["Kit novo","Kit novo + expositor","Acerto + kit","Acerto sem novo kit","Acerto + saiu","Reposição"];

// Todas as representantes conhecidas: as da configuração + as que já aparecem em listagens e atendimentos (com % padrão e grupo A até alguém editar)
function repsEfetivas(s){
  var c = comisEfetiva(s), nomes = [];
  var add = function(n){ if(n && n!=="Atendimento interno" && nomes.indexOf(n)<0) nomes.push(n); };
  REPS_AVAL.forEach(add);                                              // as representantes que temos até agora
  c.reps.forEach(function(x){ add(unico(c, x.nome)); });
  (s.listagens||[]).forEach(function(l){ add(unico(c, l.rep)); });
  (s.acertosConsignado||[]).forEach(function(r){ if(!ehInterno(r)) add(unico(c, r.rep)); });
  return nomes.sort().map(function(n){ var x = c.reps.find(function(y){ return y.nome===n; });
    return {nome:n, pct:x && x.pct!=null ? x.pct : c.pctPadrao, grupo:x && x.grupo ? x.grupo : "A", salva:!!x}; });
}
// 07/12/2026 (auditoria): o nome igual vale primeiro; depois a mesma grafia sem maiúscula e sem acento ("VANESSA" = "Vanessa"). Nunca só o primeiro nome.
function pctDaRep(c, nome){ var reps = c.reps||[], x = reps.find(function(y){ return y.nome===nome; }) || reps.find(function(y){ return nmNf(y.nome)===nmNf(nome) && nmNf(nome)!==""; }); return x && x.pct!=null ? x.pct : c.pctPadrao; }
// % da representante para gravar no acerto ao finalizar (cadastros do mesmo grupo = uma pessoa). Mudança futura no Configurador não mexe no acerto que já tem o %.
// Identificação oficial: o CÓDIGO da representante no Agendamento (config.representantes[].codigo, ex.: "88", "EE") dá o nome cadastrado; sem código, vale o nome.
function nomeRepDoCodigo(s, cod){ var reps = (s && s.agend && s.agend.config && s.agend.config.representantes) || [], k = String(cod||"").trim().toUpperCase();
  var x = k ? reps.find(function(r){ return r && String(r.codigo||"").trim().toUpperCase()===k; }) : null; return x ? x.nome : null; }
function pctRepNoAcerto(s, rep, cod){ var c = comisEfetiva(s); return pctDaRep(c, unico(c, nomeRepDoCodigo(s, cod) || rep)); }
// % que vale para um acerto: o gravado nele; acerto antigo sem o campo usa o Configurador de hoje (a auditoria de 07/12/2026 não preencheu os antigos).
function pctDoAcerto(c, r){ return r && typeof r.comissaoRepPct==="number" ? r.comissaoRepPct : pctDaRep(c, unico(c, r && r.rep)); }
function grupoDaRep(c, nome){ var x = (c.reps||[]).find(function(y){ return y.nome===nome; }); return x && x.grupo ? x.grupo : "A"; }

// ── Datas de pagamento ──
function diasNoMes(a, m){ return new Date(a, m+1, 0).getDate(); }
function datasDoGrupo(c, grupo, ts, antes, depois){
  var base = new Date(ts), out = [];
  for(var k=-antes; k<=depois; k++){ var dm = new Date(base.getFullYear(), base.getMonth()+k, 1);
    (c.ciclos[grupo]||[]).forEach(function(dia){ out.push(isoData(dm.getFullYear(), dm.getMonth(), Math.min(dia, diasNoMes(dm.getFullYear(), dm.getMonth())))); }); }
  return out.sort();
}
// as datas de pagamento de um grupo num mês ("2026-10")
function datasDoMes(c, grupo, mes){
  var p = mes.split("-"), a = +p[0], m = +p[1]-1;
  return (c.ciclos[grupo]||[]).map(function(dia){ return isoData(a, m, Math.min(dia, diasNoMes(a, m))); }).sort();
}
// Momento do corte de uma data de pagamento (padrão: 12h do dia anterior)
function corteDe(c, iso){ var p = iso.split("-"); return new Date(+p[0], +p[1]-1, +p[2]-(c.corteDias||0), c.corteHora||0, 0, 0).getTime(); }
// Primeira data do grupo cujo corte ainda não tinha passado quando a comissão foi confirmada
function remessaDe(c, grupo, ts){ return datasDoGrupo(c, grupo, ts, 1, 2).find(function(d){ return corteDe(c, d) >= ts; }); }
// Remessa pela DATA do atendimento: o pagamento é a primeira data do grupo depois do atendimento (ex.: atendimentos de 21/09 a 30/09 → pagamento 01/10)
function remessaPorData(c, grupo, iso){ var ts = new Date(iso+"T12:00:00").getTime(); return datasDoGrupo(c, grupo, ts, 1, 2).find(function(d){ return d>iso; }); }
// Janela de atendimentos de uma data de pagamento: da data de pagamento anterior até o dia antes desta
function janelaDe(c, grupo, data){
  var ts = new Date(data+"T12:00:00").getTime(), l = datasDoGrupo(c, grupo, ts, 1, 1), i = l.indexOf(data);
  var ant = i>0 ? l[i-1] : data, p = data.split("-"), fim = new Date(+p[0], +p[1]-1, +p[2]-1);
  return {ini:ant, fim:isoData(fim.getFullYear(), fim.getMonth(), fim.getDate())};
}
// Taxa de deslocamento: faz parte do que a revendedora paga. Só conta como paga se o acerto foi quitado; senão fica registrada como não recebida (métrica das representantes)
function taxaDe(r){
  var t = r2(r.taxaDeslocamento||0); if(!(t>0) || ehInterno(r) || r.tipo!=="acerto") return {taxa:0, paga:true, aberta:0};
  var falta = faltaDe(r); return {taxa:t, paga:falta<0.01, aberta:r2(Math.min(t, falta))};
}
// Relatório de taxas por representante (quantas teve, quantas a revendedora não pagou): quem "não cobra direito" aparece com percentual alto
function relatorioTaxas(s, filtro){
  var por = {}, um = mapaUnico(s);
  (s.acertosConsignado||[]).filter(function(r){ return r.tipo==="acerto" && !ehInterno(r) && (!filtro || filtro(r)); }).forEach(function(r){
    var x = taxaDe(r); if(!(x.taxa>0)) return;
    var nm = um[r.rep] || r.rep;
    var o = por[nm] = por[nm] || {rep:nm, n:0, pagas:0, naoPagas:0, valor:0, aberto:0, lista:[]};
    o.n++; o.valor = r2(o.valor+x.taxa); if(x.paga) o.pagas++; else { o.naoPagas++; o.aberto = r2(o.aberto+x.aberta); }
    o.lista.push({r:r, taxa:x.taxa, paga:x.paga, aberta:x.aberta}); });
  return Object.keys(por).map(function(k){ var o = por[k]; o.pct = o.n>0 ? Math.round(o.naoPagas/o.n*100) : 0; return o; }).sort(function(a,b){ return b.pct-a.pct || b.aberto-a.aberto; });
}
function proximasDatas(c, grupo, agora, n){
  return datasDoGrupo(c, grupo, agora, 0, 2).filter(function(d){ return new Date(d+"T23:59:59").getTime() >= agora; }).slice(0,n);
}

// ── Atendimento: pago, em aberto e comissão linha a linha ──
// Valor recebido de verdade: o financeiro pode corrigir o valor de uma linha (divergência) e "Acerto com loja" não é pagamento (fica em aberto → Inadimplência)
function valorLinha(r, i){
  var f = r.fin && r.fin[i], p = (r.pagamentos||[])[i] || {};
  if(f && f.valorReal!=null) return f.valorReal;
  var din = r.recebimento && r.recebimento.din;   // a funcionária contou o dinheiro na empresa: se for diferente do lançado, vale o contado (a diferença vira inadimplência)
  if(p.forma==="dinheiro" && din && din.contado!=null){ var primeiro = (r.pagamentos||[]).findIndex(function(x){ return x.forma==="dinheiro"; }); return i===primeiro ? din.contado : 0; }
  return p.valor||0; }
function ehLoja(r, p){ return !ehInterno(r) && p.forma==="acerto_loja"; }
// abatidoDivida: parte do que foi pago neste acerto que quitou dívida de acertos anteriores da mesma revendedora (o pagamento quita primeiro a dívida mais antiga)
// DECISÕES DA DIRETORIA DE 05/12/2026:
// creditoUsadoDe: crédito de pagamento a mais (de acerto anterior) usado neste acerto. Já é dinheiro dela: conta como pago aqui, mas não é pagamento novo (não está em r.pagamentos).
// isencaoBrindeDe: diferença de brinde isentada (até R$ 10,00, pelo Financeiro). Vira brinde concedido: não é pagamento, venda nem recebimento, e não pode gerar dívida. Nunca passa da diferença do acerto.
function creditoUsadoDe(r){ var c = r && r.creditoPagamento; return c && c.usado>0 ? r2(c.usado) : 0; }
function isencaoBrindeDe(r){ var i = r && r.isencaoBrinde; return i && i.valor>0 && !i.cancelada ? r2(Math.min(i.valor, r.excedenteBrinde||0)) : 0; }
// Brinde do acerto para o Consolidado e para a auditoria: direito pela tabela, isenção (separada) e direito efetivo = direito + isenção. Diferença a pagar = diferença do acerto − isenção.
function brindeConcedidoDe(r){
  var m = (r && r.memoria) || {}, dirN = m.brindeNormal!=null ? m.brindeNormal : (r.brindeNormal||0), dirB = m.brindeSelect!=null ? m.brindeSelect : (r.brindeSelect||0), direito = r2(dirN+dirB);
  var usado = r2((r.brindesLancados||[]).reduce(function(t, b){ return t+(Number(b.valor)||0); }, 0)), ise = r2(isencaoBrindeDe(r)+brindeAParteDe(r).isento+isencaoBrindeAutoDe(r));   // 30/12/2026: + diferença até R$ 10,00 isenta automática · 07/12/2026: a isenção dada no Direcionar (linha do brinde do atendimento interno) também é brinde concedido
  return {direito:direito, utilizado:usado, isencao:ise, direitoEfetivo:r2(direito+ise), diferenca:r2(r.excedenteBrinde||0), diferencaAPagar:r2(Math.max(0, (r.excedenteBrinde||0)-ise))};
}
function pagoBruto(r){ return Math.max(0, r2((r.pagamentos||[]).reduce(function(t,p,i){ return ehLoja(r, p) ? t : t+valorLinha(r, i); }, 0) - (r.abatidoDivida||0) + creditoUsadoDe(r))); }
// DIFERENÇA DO BRINDE RESOLVIDA À PARTE (direção, 07/12/2026, auditoria financeira). No atendimento interno a diferença do brinde não entra nos pagamentos do acerto: vira uma linha própria
// do lançamento do Financeiro (tipo "brinde"), paga ou isenta no Direcionar. O registro só guardava os pagamentos do acerto, então a diferença já paga ficava como "falta" e era cobrada de novo
// como dívida anterior (36 acertos, R$ 2.877,06). Agora o registro guarda r.brindeAParte = {pago, isento}, gravado SÓ pelo servidor a partir do lançamento (src/server/brinde-a-parte.js; a tela nunca escreve esse campo):
// pago conta como pago, isento sai do devido (isenção vira brinde concedido, decisão de 05/12/2026). Teto duplo: nunca passa da diferença do brinde do acerto nem do que ainda falta,
// então não cria crédito, pagamento a mais, venda nem comissão. Isenção que já está no registro (isencaoBrinde) não é contada de novo. Sem o campo (representante, acerto antigo) a conta é a de sempre.
var SEM_BRINDE_A_PARTE = {pago:0, isento:0};
function brindeAParteDe(r){
  var b = r && r.brindeAParte; if(!b || !(r.excedenteBrinde>0)) return SEM_BRINDE_A_PARTE;
  var teto = Math.min(r2((r.excedenteBrinde||0)-isencaoBrindeDe(r)), r2(devidoBruto(r)-pagoBruto(r))); if(!(teto>0.004)) return SEM_BRINDE_A_PARTE;
  var isento = r2(Math.min(Math.max(0, (Number(b.isento)||0)-isencaoBrindeDe(r)), teto)), pago = r2(Math.min(Math.max(0, Number(b.pago)||0), r2(teto-isento)));
  return {pago:pago, isento:isento};
}
function pagoDe(r){ return r2(pagoBruto(r) + brindeAParteDe(r).pago); }
// 28/11/2026 (Marcus): TUDO que foi cobrado no acerto e não foi pago é dívida: joias, taxa, multas, brinde a mais, tags e materiais (apoio, uso geral, maleta, expositor).
// As cobranças à parte (tags + materiais) ficam em r.cobrancasAParte, gravadas pela conta única. Acerto antigo não tem esse campo e fica como sempre foi: registro finalizado não é recalculado.
function devidoBase(r){ return r2((r.valorDevido!=null ? r.valorDevido : r.valorAcerto||0) + (r.excedenteBrinde||0) - isencaoBrindeDe(r) + (r.multas||0) + (r.contaUnica ? (r.cobrancasAParte||0) : 0)); }   // multas: regras de 27/10/2026 (10% do valor pendente), somam no que ela deve
// CORREÇÃO DE VALOR ACEITA PELA DIREÇÃO, SEM COBRANÇA (28/12/2026, caso Angela Armstrong, ok do Leonardo): o Financeiro baixou o valor de um pagamento para o do comprovante
// (corr do lançamento, domain/correcao-valor.js) e o motivo diz que a direção aceitou (ou tolerância, ou "sem nova cobrança"). Essa diferença NÃO é dívida: sai do devido.
// Antes ela virava "dívida anterior" de R$ 166,60 e travava o kit novo no admin das representantes, e a Inadimplência trocava de valor sem parar (com e sem a correção aplicada).
// Teto: nunca passa do que ainda falta (devido − pago), então não cria crédito, pagamento a mais, venda nem comissão. Sem corr no pagamento (valor gravado original), a conta é a de sempre.
var MOTIVO_SEM_COBRANCA = /dire[çc][ãa]o|toler[âa]ncia|sem (nova )?cobran[çc]a/i;
function reducaoAceitaDe(r){ return r2((r.pagamentos||[]).reduce(function(t, p){ var c = p && p.corr, h = c && c.hist && c.hist[c.hist.length-1];
  if(!c || !(Number(c.orig)>Number(c.atual)) || !h || !MOTIVO_SEM_COBRANCA.test(String(h.motivo||""))) return t; return t+(Number(c.orig)-Number(c.atual))/100; }, 0)); }
function isencaoCorrecaoDe(r){ var b = r ? reducaoAceitaDe(r) : 0; if(!(b>0.004)) return 0; return r2(Math.min(b, Math.max(0, r2(devidoBase(r)-pagoBruto(r))))); }
function devidoBruto(r){ return r2(devidoBase(r) - isencaoCorrecaoDe(r)); }
// DIFERENÇA DE BRINDE ATÉ R$ 10,00 NÃO É DÍVIDA (30/12/2026, caso Fabiana Vaz, ok do Leonardo). Regra da direção: diferença de brinde até R$ 10,00 é isenta (05/12 e 07/12/2026).
// A isenção automática só era gravada no pedido do Direcionar quando ele chegava; diferença incluída no pedido depois, que nunca entrou no pedido ou de pedido anterior a 07/12
// ficava como "falta" e voltava como "Dívida anterior de R$ 4,00" no acerto seguinte. Agora a parte da diferença (até R$ 10,00) que ninguém pagou nem isentou sai do devido aqui,
// para todas as telas (calculadora, Inadimplência, app das representantes). Teto: nunca passa do que ainda falta, então não cria crédito, pagamento a mais, venda nem comissão;
// se ela pagar a diferença depois, a isenção diminui sozinha. Diferença acima de R$ 10,00 continua cobrada inteira.
var LIMITE_BRINDE_AUTO = 10;
function isencaoBrindeAutoDe(r){
  var dif = r2((r && r.excedenteBrinde)||0); if(!(dif>0.004) || dif>LIMITE_BRINDE_AUTO+0.004) return 0;
  var b = brindeAParteDe(r), resto = r2(dif - isencaoBrindeDe(r) - b.isento - b.pago); if(!(resto>0.004)) return 0;
  return r2(Math.min(resto, Math.max(0, r2(devidoBruto(r) - b.isento - pagoDe(r)))));
}
function devidoDe(r){ return r2(devidoBruto(r) - brindeAParteDe(r).isento - isencaoBrindeAutoDe(r)); }
// Prazo de 15 dias para quitar o pendente (regras de 27/10/2026): dias desde o acerto, dias de atraso e % de multa de atraso (1% ao dia, teto 10%). Acerto de regras antigas: null.
function prazoPendente(r, hoje){
  var N = r.regrasNovas; if(!N || !r.data) return null;
  var dias = Math.max(0, Math.floor((new Date((hoje||new Date().toISOString().slice(0,10))+"T12:00:00") - new Date(r.data+"T12:00:00"))/86400000));
  var atraso = Math.max(0, dias-(N.prazoQuitarDias||30));
  // 11/12/2026: acerto feito a partir do fim da multa sobre o pendente não tem multa de atraso na quitação (o prazo continua contando para as etapas)
  return {dias:dias, prazo:N.prazoQuitarDias||30, atraso:atraso, pct:multaPendenteVale(r.data) ? Math.min(N.atrasoQuitacaoTetoPct||10, atraso*(N.atrasoQuitacaoPctDia||1)) : 0};
}
function faltaDe(r){ return Math.max(0, r2(devidoDe(r) - pagoDe(r))); }
// Dívidas abertas de acertos anteriores da mesma revendedora, da mais antiga para a mais nova: [{id, falta}]
// Dívida lançada à mão (30/11/2026): fica no próprio acerto (dividaManual, id "ID#manual") e nunca soma com a dívida registrada do mesmo acerto.
function faltaManual(r){ var m = r.dividaManual; return m && m.valor>0 ? Math.max(0, r2(m.valor - (m.pago||0))) : 0; }
function dividasAnteriores(lista, rev, exceto){
  var out = [];
  (lista||[]).forEach(function(r){ if(r.tipo!=="acerto" || r.rev!==rev || r.id===exceto) return;
    if(faltaDe(r)>0.009) out.push({id:r.id, falta:faltaDe(r), data:r.data||""});
    if(faltaManual(r)>0.009) out.push({id:r.id+"#manual", falta:faltaManual(r), data:r.data||"", manual:true}); });
  return out.sort(function(a,b){ return a.data<b.data ? -1 : a.data>b.data ? 1 : 0; });
}
function totalDividaAnterior(lista, rev, exceto){ return r2(dividasAnteriores(lista, rev, exceto).reduce(function(t,x){ return t+x.falta; }, 0)); }

function analisar(c, r){
  var nfp = c._nfPrim && c._nfPrim[r.id];   // 1º acerto do novo fluxo: a Rep. Acerto leva só a parte dela (6%); a Rep. Kit Novo leva 2% num item à parte
  var rec = r.recebimento || {}, pct = ehInterno(r) ? 0 : (nfp ? c.nf.pctAcerto1 : pctDoAcerto(c, r))/100, ehAcerto = r.tipo==="acerto";
  var semCond = !!rec.semCond, promPrec = ehAcerto && !!c.exigirProm && !semCond && r.tipoKit!=="saiu", prom = rec.prom || {};
  var promOk = !promPrec || !!prom.ok, conferido = !!rec.ok;
  var restante = r.valorAcerto||0, linhas = [];
  // DÍVIDA ANTERIOR (07/12/2026, auditoria B): a parte do pagamento que quitou dívida de acerto antigo (abatidoDivida) vira comissão SÓ no acerto antigo
  // (linha extra criada por aplicarAbatimento). Aqui ela sai da base: com destino informado (p.divida) vale o destino; sem destino, quita primeiro, como abaterDividas.
  var divResta = r2(r.abatidoDivida||0), divExpl = (r.pagamentos||[]).some(function(p){ return p.divida!=null; });
  (r.pagamentos||[]).forEach(function(p, idx){
    var fin = r.fin && r.fin[idx] ? r.fin[idx] : null, loja = ehLoja(r, p), vl = valorLinha(r, idx);
    var paraDivida = loja || p.solicitacao || divResta<=0 ? 0 : r2(Math.min(divResta, vl, divExpl ? Math.max(0, Number(p.divida)||0) : vl)); divResta = r2(divResta - paraDivida);
    var base = loja ? 0 : Math.max(0, Math.min(r2(vl - paraDivida), restante)); restante = r2(restante - base);
    var libera = null;
    if(fin && conferido && promOk) libera = Math.max(tsIso(fin.ts), tsIso(rec.em), promPrec ? tsIso(prom.em) : 0, p.ts||0);
    linhas.push({idx:idx, p:p, valor:vl, valorOrig:p.valor||0, loja:loja, div:(r.divs && r.divs[idx]) || null, base:base, comissao:r2(base*pct), extra:!!p.extra, fin:fin, conta:(fin && fin.conta) || p.descricao || "", libera:libera, paraDivida:paraDivida});
  });
  // CRÉDITO DE PAGAMENTO A MAIS (07/12/2026, auditoria C): o crédito usado já é dinheiro confirmado de acerto antigo (lá ele ficou FORA da base, acima do valor do acerto).
  // Aqui ele vale como pagamento deste acerto: entra na base uma vez só (o uso fica gravado em creditoPagamento.itens e validarUsoCredito impede usar o mesmo saldo duas vezes).
  var cred = creditoUsadoDe(r);
  if(cred>0 && ehAcerto){ var baseC = Math.max(0, Math.min(cred, restante)); restante = r2(restante - baseC);
    var finC = {conta:"Crédito de pagamento a mais", ts:rec.em || null, auto:true};
    linhas.push({idx:"cred", p:{forma:"credito_acerto", valor:cred}, valor:cred, valorOrig:cred, loja:false, div:null, base:baseC, comissao:r2(baseC*pct), extra:false, fin:finC, conta:finC.conta,
      libera:conferido && promOk ? Math.max(tsIso(rec.em), promPrec ? tsIso(prom.em) : 0) : null, credito:true}); }
  var total = r2((r.valorAcerto||0)*pct);
  var liberada = r2(linhas.filter(function(l){ return l.libera!=null; }).reduce(function(t,l){ return t+l.comissao; }, 0));
  return {pct:pct*100, total:total, liberada:liberada, retida:r2(total-liberada), linhas:linhas, conferido:conferido, promPrec:promPrec, promOk:promOk,
    pago:pagoDe(r), falta:faltaDe(r), finPend:linhas.filter(function(l){ return !l.fin; }).length};
}

// REGISTRO SEM VENDA VINCULADA (06/12/2026 · Pagamentos 2.0, lacuna L7). A comissão é sobre venda: registro sem venda ligada a ele não gera comissão.
//   "apagado"   = registro apagado (_apagado);
//   "cancelado" = acerto cancelado ou reaberto: a venda passa a ser do acerto refeito, e contar os dois dobraria a comissão;
//   "sem_venda" = acerto vivo sem venda nenhuma (sem venda bruta e sem valor de acerto).
// Devolve "" quando o registro tem venda: a conta dele não muda. Kit novo e reposição têm comissão fixa da entrega (não é venda): só saem apagados ou cancelados.
// Acerto sem kit NÃO sai da comissão: existem acertos reais de representante com venda e sem kitId (conferido no banco em 06/12/2026).
// Esses aparecem em registrosSemVenda como "sem_kit", com ignorado:false, só para a tela poder pedir a conferência do vínculo.
function semVendaVinculada(r){
  if(!r || r._apagado) return "apagado";
  if(r.cancelado) return "cancelado";
  if(r.tipo==="acerto" && !(Number(r.vendaBruta)>0) && !(Number(r.valorAcerto)>0)) return "sem_venda";
  return "";
}
// Lista à parte, para a tela mostrar: [{r, id, tipo, rev, rep, data, motivo, ignorado}]. Função pura; nenhuma tela usa ainda. Acerto de demonstração não entra em "sem_kit".
function registrosSemVenda(s){
  var out = [];
  ((s && s.acertosConsignado) || []).forEach(function(r){ if(!r || ehInterno(r)) return;
    var m = semVendaVinculada(r), semKit = !m && r.tipo==="acerto" && !r.kitId && !r.demo;
    if(m || semKit) out.push({r:r, id:r.id, tipo:r.tipo, rev:r.rev||"", rep:r.rep||"", data:r.data||"", motivo:m || "sem_kit", ignorado:!!m}); });
  return out;
}

// ── Itens de comissão: cada valor que a representante tem a receber (linha de pagamento, kit novo ou reposição) ──
// Confirmado = financeiro deu o check (e o agendamento já tinha conferido). Pendente = ainda falta alguma etapa.
function itensComissao(c, s, agora){
  var itens = [];
  var poe = function(it){
    it.confirmado = it.libera!=null;
    it.pagoDireto = !!it.pixRep && !!it.fin;                              // Pix representante: o Pix foi direto para ela = PAGAMENTO feito (só depende do OK do financeiro)
    it.rep = unico(c, it.rep); it.repAcerto = unico(c, it.repAcerto);   // BI, CU e CV (e E2, EE e EX) são a mesma pessoa
    it.dest = it.rep;                                                    // quem recebe: no Pix representante é a escolhida pelo financeiro
    if(it.dest){ var g = grupoDaRep(c, it.dest); it.grupo = g; it.dataRem = remessaPorData(c, g, it.data); }   // cada atendimento cai no pagamento cuja janela o contém
    itens.push(it); };
  (s.acertosConsignado||[]).filter(function(r){ return !ehInterno(r); }).forEach(function(r){
    var semV = semVendaVinculada(r); if(semV==="apagado" || semV==="cancelado") return;   // 06/12/2026: registro apagado ou acerto reaberto não gera comissão nem pagamento (lista à parte: registrosSemVenda)
    var rec = r.recebimento || {}, conferido = !!rec.ok, st = statusDe(r);
    if(r.tipo==="acerto"){
      var a = analisar(c, r);
      if(semV==="sem_venda") a.linhas.forEach(function(l){ l.base = 0; l.comissao = 0; });   // acerto sem venda: comissão zero; o pagamento continua na lista (Pix direto para a representante segue contando como pago)
      a.linhas.forEach(function(l){ if(!(l.base>0 || l.valor>0)) return;
        var pixRep = l.p.forma==="pix_representante", nfp = c._nfPrim && c._nfPrim[r.id];
        if(nfp && !pixRep && l.base>0) poe({id:r.id+"#"+l.idx+"n", chave:l.idx, tipo:"pag", r:r, rev:r.rev, data:r.data, ts:tsDe(r), status:"1º acerto · Rep. Kit Novo", forma:l.p.forma, conta:l.conta, valorPago:0, valorOrig:l.valorOrig, loja:l.loja, div:l.div,
          comissao:r2(l.base*c.nf.pctKitNovo/100), fin:l.fin, conferido:conferido, promOk:a.promOk, motivo:!conferido ? "Aguardando o agendamento conferir" : !a.promOk ? "Promissória não assinada" : "", libera:l.libera, pixRep:false, rep:nfp.repKitNovo, repAcerto:r.rep, extra:l.extra, nfKitNovo:true});
        // PIX REPRESENTANTE (decisão do Marcus de 10/11/2026, aplicada em 23/11/2026): o acerto paga comissão como qualquer acerto, para quem FEZ o acerto;
        // o Pix que foi direto para a representante é só um pagamento já feito a ela (abate do que a empresa deve). Por isso a linha vira DOIS itens:
        // a comissão (item normal, de quem fez o acerto) e o pagamento direto (pixRep, sem comissão, de quem recebeu o Pix).
        if(pixRep){
          poe({id:r.id+"#"+l.idx, chave:l.idx, tipo:"pag", r:r, rev:r.rev, data:r.data, ts:tsDe(r), status:st, forma:l.p.forma, conta:"Pix representante", valorPago:l.valor, valorOrig:l.valorOrig, loja:false, div:l.div, comissao:l.comissao,
            fin:l.fin ? Object.assign({conta:"Pix para "+(l.fin.rep || "a representante")}, l.fin) : null, conferido:conferido, promOk:a.promOk,
            motivo:!l.fin ? "Aguardando o OK do Pix representante" : !conferido ? "Aguardando o agendamento conferir" : !a.promOk ? "Promissória não assinada" : "",
            libera:l.libera, pixRep:false, pixLinha:true, rep:r.rep, repAcerto:r.rep, extra:l.extra});
          poe({id:r.id+"#"+l.idx+"x", chave:l.idx, tipo:"pag", r:r, rev:r.rev, data:r.data, ts:tsDe(r), status:st, forma:l.p.forma, conta:l.conta, valorPago:l.valor, valorOrig:l.valorOrig, loja:false, div:l.div, comissao:0,
            fin:l.fin, conferido:conferido, promOk:a.promOk, motivo:"", libera:l.libera, pixRep:true, rep:(l.fin && l.fin.rep) || null, repAcerto:r.rep, extra:l.extra});
          return; }
        poe({id:r.id+"#"+l.idx, chave:l.idx, tipo:"pag", r:r, rev:r.rev, data:r.data, ts:tsDe(r), status:st, forma:l.p.forma, conta:l.conta, valorPago:l.valor, valorOrig:l.valorOrig, loja:l.loja, div:l.div, comissao:l.comissao,
          fin:l.fin, conferido:conferido, promOk:a.promOk, motivo:!conferido ? "Aguardando o agendamento conferir" : !a.promOk ? "Promissória não assinada" : "",
          libera:l.libera, pixRep:pixRep, rep:pixRep ? (l.fin && l.fin.rep) || null : r.rep, repAcerto:r.rep, extra:l.extra}); });
    }
    // Acerto + kit (renovação) paga SÓ a comissão do acerto (Marcus, 02/11/2026): o R$ 20 / R$ 35 é do kit NOVO (entrega). Exceção: revendedora do teste do novo fluxo (nf).
    if(r.tipo==="kit_novo_entrega" || r.tipo==="acerto" && r.kitNovoOk && nfDe(c, r.rev) || r.tipo==="reposicao" || r.tipo==="reposicao_especial"){
      var fin = r.fin && r.fin.k ? r.fin.k : null, repos = r.tipo.indexOf("reposicao")===0, expo = r.tipoKit==="kit_novo_exp" || (r.expositoresMarcados||[]).length>0;
      var nfk = !repos ? nfDe(c, r.rev) : null;
      var valor = repos ? (r.tipo==="reposicao_especial" ? (r.comissao||0) : c.reposicao!=null ? c.reposicao : (r.comissao||0)) : nfk ? (r.desistencia ? 0 : c.nf.entrega) : (expo ? c.kitNovoExpo : c.kitNovo);   // reposição entregue: R$ 15 (Configurador), com a condicional assinada
      var man = c.termos[r.id] || (r.manual && r.manual.termo && r.manual.termo.ok ? {por:r.manual.termo.porId, ts:r.manual.termo.em} : null), termo = repos ? true : !!(r.assinatura || man), condOk = repos ? true : !!(rec.prom && rec.prom.ok);   // kit novo só é pago com a condicional assinada; a reposição já vem com a condicional assinada no app (05/11/2026)
      var semFotoExpo = r.tipo==="kit_novo_entrega" && r.tipoKit==="kit_novo_exp" && r.expositorFoto===false;   // kit novo + expositor sem a foto do expositor montado (registro antigo, sem o campo, não entra aqui)
      var libera = fin && conferido && termo && condOk && !semFotoExpo ? Math.max(tsIso(fin.ts), tsIso(rec.em)) : null;
      if(valor>0) poe({id:r.id+"#k", chave:"k", tipo:repos ? "repos" : "kitnovo", r:r, rev:r.rev, data:r.data, ts:tsDe(r), status:r.tipo==="acerto" ? (expo ? "Kit novo + expositor" : "Kit novo") : st, forma:"", conta:fin ? fin.conta : "",
        valorPago:0, comissao:r2(valor), fin:fin, conferido:conferido, motivo:!conferido ? "Aguardando o agendamento conferir" : !termo ? "Termo do kit novo não assinado" : !condOk ? "Condicional não assinada" : semFotoExpo ? "Falta a foto do expositor montado" : "", libera:libera, rep:nfk ? nfk.repKitNovo : r.rep, repAcerto:r.rep, nfKitNovo:!!nfk, extra:false, termoAuto:!!r.assinatura, termoManual:man || null, termoOk:termo});
    }
  });
  return itens;
}

// Fechamento de uma representante numa data de pagamento
function chaveFech(data, rep){ return data+"|"+rep; }
function resumoSituacao(c, itens, rep, data, agora){
  var meus = itens.filter(function(i){ return i.dest===rep && i.dataRem===data; });
  var soma = function(l){ return r2(l.reduce(function(t,i){ return t+i.comissao; }, 0)); };
  var normais = meus.filter(function(i){ return !i.pixRep; });                        // o Pix representante não é comissão pendente nem a pagar: é só pagamento
  var confirmado = soma(normais.filter(function(i){ return i.confirmado; })), pendente = soma(normais.filter(function(i){ return !i.confirmado; })),
      direto = r2(meus.filter(function(i){ return i.pagoDireto; }).reduce(function(t,i){ return t+i.valorPago; }, 0));
  var fech = c.fech[chaveFech(data, rep)] || {}, preco = (c.gasolinaPR && c.gasolinaPR.valor>0) ? c.gasolinaPR.valor : (c.gasolina[data] || 0);   // preço médio da ANP (um valor só, atualizado por quem paga)
  var porKm = c.kmPorLitro>0 ? preco/c.kmPorLitro : 0, ajuste = 0, corte = corteDe(c, data), aposCorte = agora>=corte;
  // combustível: SÓ a representante informa o km, até o corte. Duas formas, à escolha dela: "total" (um número no final) ou "dias" (km início/fim de cada dia do período).
  // Sem km no prazo, paga só o valor fixo (Configurador).
  var jan = janelaDe(c, grupoDaRep(c, rep), data), kmDias = 0, ultTs = 0, diasKm = [];
  for(var dt = new Date(jan.ini+"T12:00:00"); isoDataD(dt) <= jan.fim; dt.setDate(dt.getDate()+1)){ var dia = isoDataD(dt), k = c.kmDia[chaveKmDia(rep, dia)];
    if(k && k.ini!=null && k.fim!=null && k.fim>=k.ini){ kmDias += k.fim-k.ini; ultTs = Math.max(ultTs, tsIso(k.tsFim)); diasKm.push(dia); } }
  kmDias = r2(kmDias);
  var kmModo = "total";   // o km é só o TOTAL DO PERÍODO (decisão do Marcus); o dia a dia (c.kmDia) não é mais usado
  var kmUso = kmModo==="dias" ? kmDias : (fech.km||0);
  var kmOk = kmUso>0 && (kmModo==="dias" ? ultTs<=corte : (fech.kmPor!=="rep" || tsIso(fech.kmTs)<=corte)), combFixo = false;   // o valor fixo de R$ 200 saiu (Marcus, 02/11/2026)
  // Combustível só para quem teve acerto no período. Km enviado FORA do prazo de uma data é pago na data SEGUINTE (junto com o km dela).
  var grp = grupoDaRep(c, rep), lista = datasDoGrupo(c, grp, new Date(data+"T12:00:00").getTime(), 1, 2), ix = lista.indexOf(data);
  var antData = ix>0 ? lista[ix-1] : null, proxData = ix>=0 && ix<lista.length-1 ? lista[ix+1] : null, temAcerto = meus.length>0, kmAtras = 0;
  var fAnt = antData ? (c.fech[chaveFech(antData, rep)] || {}) : {};
  if(antData && fAnt.km>0 && fAnt.kmPor==="rep" && tsIso(fAnt.kmTs)>corteDe(c, antData) && tsIso(fAnt.kmTs)<=corte && itens.some(function(i){ return i.dest===rep && i.dataRem===antData; })) kmAtras = fAnt.km;
  var kmTarde = kmUso>0 && !kmOk && temAcerto && kmModo!=="dias";
  var comb = r2(((kmOk && temAcerto ? kmUso : 0) + kmAtras)*porKm);
  var aPagar = r2(confirmado + comb);
  var manuais = r2((fech.pagamentos||[]).reduce(function(t,p){ return t+(p.valor||0); }, 0)), pagos = r2(manuais + direto);   // Pix representante já conta como pago
  var falta = r2(aPagar - pagos);
  return {itens:meus, comissaoTotal:r2(confirmado+pendente), litros:c.kmPorLitro>0 ? r2(kmUso/c.kmPorLitro) : 0, confirmado:confirmado, datasAt:meus.map(function(i){ return i.data; }).filter(function(x,k,a){ return x && a.indexOf(x)===k; }).sort(), pendente:pendente, direto:direto, comb:comb, ajuste:ajuste, aPagar:aPagar, pagos:pagos, falta:falta, km:kmUso, kmTotal:fech.km||0, kmDias:kmDias, kmModo:kmModo, diasKm:diasKm, kmTs:fech.kmTs||null, kmPor:fech.kmPor||null, kmOk:kmOk, combFixo:combFixo, kmTarde:kmTarde, kmAtras:kmAtras, antData:antData, proxCorte:proxData ? corteDe(c, proxData) : null, preco:preco, porKm:porKm,
    corte:corte, aposCorte:agora>=corte, paga:(aPagar>0.009 || pagos>0.009) && falta<=0.009, lista:fech.pagamentos||[], diretos:meus.filter(function(i){ return i.pagoDireto; })};
}

// Quilometragem de um dia da representante: km do carro no início e no fim do dia, km rodados e km por atendimento
function isoDataD(d){ return isoData(d.getFullYear(), d.getMonth(), d.getDate()); }
function chaveKmDia(rep, dia){ return rep+"|"+dia; }
function resumoKmDia(c, s, rep, dia){
  var k = c.kmDia[chaveKmDia(rep, dia)] || {}, ini = k.ini, fim = k.fim;
  var rodados = ini!=null && fim!=null && fim>=ini ? r2(fim-ini) : null;
  var n = (s.acertosConsignado||[]).filter(function(r){ return r.origem!=="interno" && unico(c, r.rep)===rep && r.data===dia; }).length;
  return {dia:dia, ini:ini, fim:fim, tsIni:k.tsIni||null, tsFim:k.tsFim||null, rodados:rodados, atend:n, porAtend:rodados!=null && n>0 ? r2(rodados/n) : null};
}

// Quem fez: o estado guarda o id da pessoa logada; textos antigos (nome) passam como estão
function quemNome(v){ return typeof v==="number" ? nomeDe(v) : (v || "—"); }
function dataHora(x){ var t = typeof x==="number" ? x : tsIso(x); return t ? new Date(t).toLocaleString("pt-BR",{day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit"}) : "—"; }
function fmtDataBR(iso){ return iso ? iso.split("-").reverse().join("/") : ""; }

export { unico, nfDe, nfPrimeiros, taxaDe, relatorioTaxas, remessaPorData, janelaDe, valorLinha, ehLoja, chaveKmDia, resumoKmDia, quemNome, dataHora, fmtDataBR, COMIS0, STATUS_LISTA, statusDe, comisEfetiva, repsEfetivas, pctDaRep, pctRepNoAcerto, pctDoAcerto, nomeRepDoCodigo, grupoDaRep, corteDe, remessaDe, datasDoGrupo, datasDoMes, proximasDatas,
  pagoDe, devidoDe, faltaDe, creditoUsadoDe, isencaoBrindeDe, isencaoBrindeAutoDe, isencaoCorrecaoDe, brindeAParteDe, brindeConcedidoDe, prazoPendente, dividasAnteriores, totalDividaAnterior, analisar, itensComissao, semVendaVinculada, registrosSemVenda, chaveFech, resumoSituacao, ehInterno, tsDe, r2 };
