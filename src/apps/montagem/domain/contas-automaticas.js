// Sorelly Admin · montagem — domain/contas-automaticas.js
// CONTAS AUTOMÁTICAS 2.0 (direção, 07/12/2026). MOTOR ÚNICO do direcionamento do Pix da representante. Peça PURA: não lê banco, não lê relógio, nada grava.
// Regras oficiais: docs/regras/CONTAS-AUTOMATICAS-2.0.md. Quem executa é o SERVIDOR (src/server/robo-noturno.js: na hora do pedido e na rodada de minuto em minuto); a tela só configura e mostra.
// planoPixRep é a PORTA ÚNICA: com dp.ca2.ativa desligada vale o motor anterior (dpPlanoPixRep, v0.21.439); ligada, vale ca2Plano, e só no servidor (reserva de prestador é atômica lá).
// Ordem de precedência (determinística): 0 segurança e elegibilidade · 1 contingência de 10 minutos · 2 elegibilidade para automação imediata (faixa, ativação, horário, vigência)
// · 3 maquininha ou link do acerto · 4 configuração da representante na faixa do Pix · 5 destino alternativo previsto. Sem regra válida o pedido fica na fila do Direcionar.
// Direcionar NÃO é confirmar: o motor nunca confirma recebimento, nunca mexe em pedido direcionado ou pago e nunca altera venda, acerto ou comissão.
import { REGRAS_CNPJ, contasDoCnpj, equipamentosDoAcerto, cfgDaRep, destinoGetnet, dpPlanoPixRep, mesmaRep, partesPix } from "@/apps/montagem/domain/direcionamento-cnpj";
import { dpAutoCfg, duplicadosNaFila, destinoItauMarcoPJ, vivos, LIMITE_PIX_PEQUENO, PIX_PEQUENO_ATIVO } from "@/apps/montagem/domain/direcionar-pix";
import { contaDoDestino, fornDoDestino, ehPrestador, ehRepresentante, janelasDoForn, lancDaJanela, pagoJanela, pixVale } from "@/apps/montagem/domain/pf";
import { chaveValida, chavesDoDestino } from "@/apps/montagem/lib/chave-do-destino";
import { chaveAdminDaConta, contaDaCaixa } from "@/apps/montagem/domain/pix-regras";
import { feriadosDe } from "@/apps/montagem/domain/feriados";

var VERSAO_CA2 = "2.0.0";
var FAIXA_LIMITE = 1000;            // Pix até R$ 1.000,00, inclusive = faixa 1; acima = faixa 2. Cada Pix é avaliado sozinho (não soma os outros Pix do acerto)
var CONTINGENCIA_MIN = 10;          // minutos sem conta: o pedido recebe uma conta bancária da empresa, a qualquer hora
var CNPJS_EMPRESA = ["34", "46", "59", "67"];
var ENTRADA_TITULO = 5000;          // título só entra como NOVO destino (escolha do motor) com dívida acima deste valor (07/12/2026, direção: era R$ 10.000,00)
var MARGEM_TITULO = 1000;           // título com saldo disponível até este valor fica bloqueado; parcela calculada pelo motor preserva este valor (provisório, homologação)
var MAX_CONTAS_ACERTO = 2;          // contas distintas por acerto automático (provisório, homologação)
var ROTULO_ORIGEM = {manual:"Manual", fixa:"Automático — conta fixa", cnpj:"Automático — CNPJ", prestador:"Automático — prestador", equipamento:"Automático — maquininha/link", "10min":"Automático — 10 minutos"};

var r2 = function(n){ return Math.round(n*100)/100; };
var p2 = function(n){ return String(n).padStart(2, "0"); };
var brl = function(v){ return (v<0 ? "−" : "")+"R$ "+Math.abs(Number(v)).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); };
var nao = function(motivo, mais){ return Object.assign({ok:false, v:VERSAO_CA2, motivo:motivo || ""}, mais || {}); };

// ── CONFIGURAÇÃO (dp.ca2, módulo dpc). Sem configuração, tudo fica manual com a contingência de 10 minutos.
function ca2Cfg(dp){ var c = (dp && dp.ca2) || {}; return {ativa:c.ativa===true, vig:c.vig || {}, reps:c.reps || {}, titulosBloq:c.titulosBloq || {}}; }
var ca2Ativa = function(dp){ return ca2Cfg(dp).ativa; };
var faixaDoPix = function(valor){ return r2(Number(valor)||0)<=FAIXA_LIMITE ? "f1" : "f2"; };
var vigenciaAtiva = function(vig, agoraMs){ return !!vig && Number(vig.ini)>0 && Number(vig.fim)>Number(vig.ini) && agoraMs>=Number(vig.ini) && agoraMs<Number(vig.fim); };
// configuração da faixa de uma representante: {destino:{tipo, destinoId, conta, cnpj}, hora:"24h"|"horario", ativa}
function cfgFaixa(dp, rep, faixa){ var reps = ca2Cfg(dp).reps, k = Object.keys(reps).filter(function(q){ return mesmaRep(q, rep); })[0]; return (k && reps[k] && reps[k][faixa]) || null; }
// estado da faixa agora: "imediata" (automática já) | "manual" (Direcionar manual, com a contingência)
function estadoDaFaixa(dp, rep, faixa, agoraMs){ var fx = cfgFaixa(dp, rep, faixa); if(!fx || fx.ativa!==true || !fx.destino || !fx.destino.tipo) return "manual"; if(fx.hora==="horario" && !vigenciaAtiva(ca2Cfg(dp).vig, agoraMs)) return "manual"; return "imediata"; }

// ── HORÁRIOS (fuso America/Sao_Paulo, UTC−3 fixo desde 2019). O servidor compara em milissegundos; a tela só usa estas funções para preencher e mostrar.
var FUSO_MS = 3*3600000;
var msSP = function(a, m, d, h, mi){ return Date.UTC(a, m-1, d, h||0, mi||0)+FUSO_MS; };
var partesSP = function(ms){ var d = new Date(ms-FUSO_MS); return {a:d.getUTCFullYear(), m:d.getUTCMonth()+1, d:d.getUTCDate(), h:d.getUTCHours(), mi:d.getUTCMinutes(), sem:d.getUTCDay()}; };
var diaSP = function(ms){ var x = partesSP(ms); return x.a+"-"+p2(x.m)+"-"+p2(x.d); };
var campoSP = function(ms){ if(!ms) return ""; var x = partesSP(ms); return x.a+"-"+p2(x.m)+"-"+p2(x.d)+"T"+p2(x.h)+":"+p2(x.mi); };   // valor do campo datetime-local
var msDoCampo = function(txt){ var m = String(txt||"").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/); return m ? msSP(+m[1], +m[2], +m[3], +m[4], +m[5]) : 0; };
var quandoSP = function(ms){ if(!ms) return "—"; var x = partesSP(ms); return ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][x.sem]+" "+p2(x.d)+"/"+p2(x.m)+" "+p2(x.h)+":"+p2(x.mi); };
var maisDias = function(iso, n){ var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7)-1, +iso.slice(8, 10)+n)); return d.getUTCFullYear()+"-"+p2(d.getUTCMonth()+1)+"-"+p2(d.getUTCDate()); };
var semDe = function(iso){ return new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7)-1, +iso.slice(8, 10))).getUTCDay(); };
var msDoDia = function(iso, h){ return msSP(+iso.slice(0, 4), +iso.slice(5, 7), +iso.slice(8, 10), h, 0); };
function diaUtil(iso){ var s = semDe(iso); return s!==0 && s!==6 && !feriadosDe(+iso.slice(0, 4))[iso]; }
// ATALHOS do controle geral: só PREENCHEM início e término (18h e 8h são exemplo de expediente; a pessoa pode trocar antes de ativar). Devolve {ini, fim, nome} ou null.
function janelaAtalho(modo, agoraMs){
  var hoje = diaSP(agoraMs), x = partesSP(agoraMs);
  if(modo==="noturno"){ var d0 = x.h<8 ? maisDias(hoje, -1) : hoje; return {ini:msDoDia(d0, 18), fim:msDoDia(maisDias(d0, 1), 8)}; }
  if(modo==="fimsemana"){ var sx = hoje; for(var i=0; i<7 && semDe(sx)!==5; i++) sx = maisDias(sx, semDe(hoje)===6 || semDe(hoje)===0 || (semDe(hoje)===1 && x.h<8) ? -1 : 1); return {ini:msDoDia(sx, 18), fim:msDoDia(maisDias(sx, 3), 8)}; }
  if(modo==="feriado"){ var fs = Object.assign({}, feriadosDe(x.a), feriadosDe(x.a+1)), f = Object.keys(fs).sort().filter(function(k){ return k>=hoje; })[0]; if(!f) return null;
    var antes = maisDias(f, -1); while(!diaUtil(antes)) antes = maisDias(antes, -1);   // véspera útil
    var depois = maisDias(f, 1); while(!diaUtil(depois)) depois = maisDias(depois, 1);   // próximo dia útil (feriado na sexta: de quinta 18h a segunda 8h)
    return {ini:msDoDia(antes, 18), fim:msDoDia(depois, 8), nome:fs[f]}; }
  return null;
}

// ── CONTAS BANCÁRIAS DA EMPRESA. Fonte: Financeiro › Contas bancárias (último saldo INFORMADO). O saldo não é recalculado com Pix direcionado e ainda não confirmado, e o motor nunca altera saldo.
function temChaveEmpresa(s, nomeConta){
  var c = (((s.saldosContas || {}).contas) || []).filter(function(z){ return z.nome===nomeConta; })[0]; if(!c) return false;
  var k = contaDaCaixa(s.px, c.id), ch = (k && k.chave) || ((chaveAdminDaConta(c.nome) || {}).chave) || ""; return chaveValida(ch);
}
// contas elegíveis dos CNPJs pedidos, da de MENOR saldo para a de maior. Fora: CNPJ sem destino ativo, conta bloqueada, caixa, rotativa, garantida, sem saldo informado ou sem chave Pix válida.
// Empate de saldo: desempate técnico fixo (CNPJ e depois nome), só para a escolha ser sempre a mesma.
function contasEmpresa(s, cnpjs, hojeIso){
  var dests = (s.cp && s.cp.destinos) || [], out = [];
  (cnpjs || []).forEach(function(cn){ var rg = REGRAS_CNPJ[cn]; if(!rg || !rg.ativa) return;
    var d = dests.filter(function(z){ return z.ativo!==false && z.tipo==="CNPJ" && String(z.cnpjId)===String(cn); })[0]; if(!d) return;
    contasDoCnpj(s, cn, hojeIso).forEach(function(c){ if(c.saldo===null || c.lancado===false || /garantida/i.test(c.nome) || !temChaveEmpresa(s, c.nome)) return; out.push({cnpj:String(cn), destino:d, nome:c.nome, saldo:c.saldo}); }); });
  return out.sort(function(a, b){ return a.saldo-b.saldo || a.cnpj.localeCompare(b.cnpj) || a.nome.localeCompare(b.nome); });
}
var resumoContas = function(l){ return l.slice(0, 8).map(function(c){ return {cnpj:c.cnpj, nome:c.nome, saldo:c.saldo}; }); };

// ── PRESTADORES. Fonte: Negociações (módulo pf). TÍTULO = janela de pagamento do prestador (chave "<prestador>|<data de pagamento>"): valor, vencimento e pagamentos vêm de lá, sem cadastro paralelo.
// Dívida real restante = valor do título − pagamentos confirmados. Saldo disponível = dívida real − direcionamentos ainda não confirmados (reservas).
// Reserva = o Pix direcionado e ainda sem comprovante: (a) lançamento "aguardando comprovante" que o Direcionar cria em Negociações na hora de direcionar (ponte pix_dir, 17/11/2026)
// e (b) registro de reservas do servidor (s.ca2r, chave do módulo pag) enquanto o lançamento ainda não existe. A mesma reserva nunca conta duas vezes: a do registro só conta se não houver lançamento com a mesma origem.
function limiteJanela(hojeIso){
  var a = +hojeIso.slice(0, 4), m = +hojeIso.slice(5, 7), d = +hojeIso.slice(8, 10);
  if(d>=25){ var m2 = m===12 ? 1 : m+1, a2 = m===12 ? a+1 : a; return a2+"-"+p2(m2)+"-10"; }   // a partir do dia 25: até o dia 10 do mês seguinte, inclusive (vira o ano em dezembro)
  return a+"-"+p2(m)+"-"+p2(new Date(Date.UTC(a, m, 0)).getUTCDate());                          // do dia 1 ao 24: só vencidos e mês corrente
}
function titulosPrestadores(s, hojeIso){
  var pf = s.pf; if(!pf || !Array.isArray(pf.pedidos) || !Array.isArray(pf.lancamentos)) return [];
  var dests = ((s.cp && s.cp.destinos) || []).filter(function(d){ return d.ativo!==false && ((d.tipo==="PRESTADOR" && !d.prestFamId) || d.tipo==="FORNECEDOR"); });
  var bloq = ca2Cfg(s.dp).titulosBloq, led = s.ca2r || {}, lim = limiteJanela(hojeIso), out = [], porForn = {};
  // 07/12/2026 (direção: Point e Pontual): obrigação de FORNECEDOR de Negociações também é título, com o mesmo vínculo da ponte do Direcionar (fornDoDestino) e só se o cadastro aceita "Pix revendedora"
  dests.forEach(function(d){ var fo = d.tipo==="FORNECEDOR" ? fornDoDestino(pf, d.nome, d.fornId) : contaDoDestino(pf, d.nome, d.fornId);
    if(fo && (d.tipo==="FORNECEDOR" ? !ehPrestador(fo) && (fo.formas || []).indexOf("pix_revendedora")>=0 : ehPrestador(fo) && !ehRepresentante(fo))) (porForn[fo.id] = porForn[fo.id] || []).push(d); });
  Object.keys(porForn).forEach(function(fid){
    var ds = porForn[fid], d = ds[0], ambiguo = ds.length>1;   // dois destinos ativos para o mesmo prestador: vínculo não é confiável, o título fica fora
    var chaveOk = !ambiguo && chavesDoDestino(s, d).some(function(k){ return chaveValida(k.chave); });
    janelasDoForn(pf, Number(fid)).forEach(function(j){
      var lancs = lancDaJanela(pf, j.chave).filter(pixVale), rep = {};
      var pendPf = r2(lancs.reduce(function(t, l){ if(l.origemPix) rep[l.origemPix] = 1; return t+(l.aguardaComp && l.origemPix ? Number(l.valor)||0 : 0); }, 0));
      var pendLed = r2(Object.keys(led).reduce(function(t, id){ var e = led[id]; return t+(e && e.chave===j.chave && !rep[id] ? Number(e.valor)||0 : 0); }, 0));
      var divida = r2(j.total-(pagoJanela(pf, j.chave)-pendPf)), reservado = r2(pendPf+pendLed);
      out.push({chave:j.chave, fornId:Number(fid), destinoId:d.id, prestador:d.nome, fornecedor:d.tipo==="FORNECEDOR", venc:j.limite, valor:r2(j.total), divida:divida, reservado:reservado, disponivel:r2(divida-reservado),
        chaveOk:chaveOk, ambiguo:ambiguo, bloqueado:!!bloq[j.chave], naJanela:j.limite<=lim, vencido:j.limite<hojeIso});
    });
  });
  return out.sort(function(a, b){ return a.venc.localeCompare(b.venc) || a.prestador.localeCompare(b.prestador); });   // o pendente há mais tempo primeiro (vencidos de meses anteriores na frente)
}
// motivo de um título NÃO poder receber um novo direcionamento automático ("" = pode). disp = saldo disponível já contando o que este plano usou; novo = a representante ainda não usa este título.
function motivoTitulo(t, disp, novo){
  if(t.ambiguo) return "Prestador com mais de um destino ativo: vínculo com Negociações não é confiável";
  if(!t.chaveOk) return "Prestador sem chave Pix válida";
  if(t.bloqueado) return "Título bloqueado pelo Financeiro";
  if(!t.naJanela) return "Título fora da janela de vencimentos";
  if(!(t.divida>0.004)) return "Título sem dívida em aberto";
  if(disp<=MARGEM_TITULO+0.004) return "Saldo disponível até "+brl(MARGEM_TITULO)+": a liquidação final é manual";
  if(novo && t.divida<=ENTRADA_TITULO+0.004) return "Dívida até "+brl(ENTRADA_TITULO)+" não entra como novo destino";
  return "";
}
// 07/12/2026 (direção): o destino que uma funcionária ESCOLHE ou ATIVA numa faixa precisa ser elegível agora, pelas mesmas funções do motor ("" = pode). Não muda regra:
// conta só da empresa e elegível em contasEmpresa; prestador só com título que entraria como NOVO destino (motivoTitulo); fornecedor e conta pessoal não têm regra automática.
// faixa 1 (Pix até R$ 1.000,00, direção 07/12/2026): só conta bancária da empresa (automática, menor saldo do CNPJ ou conta específica)
function SO_EMPRESA_F1(dt){ return !!dt && (dt.tipo==="auto" || dt.tipo==="cnpj" || dt.tipo==="conta"); }
function ca2DestinoValido(s, dt, hojeIso, faixa){
  if(!dt || !dt.tipo) return "Escolha a conta";
  if(faixa==="f1" && !SO_EMPRESA_F1(dt)) return "Pix até "+brl(FAIXA_LIMITE)+" só vai para conta bancária da empresa";
  if(dt.tipo==="auto" || dt.tipo==="prestAuto") return "";
  if(dt.tipo==="cnpj") return CNPJS_EMPRESA.indexOf(String(dt.cnpj))<0 ? "CNPJ fora das contas automáticas" : contasEmpresa(s, [String(dt.cnpj)], hojeIso).length ? "" : "Sem conta elegível do CNPJ "+dt.cnpj;
  if(dt.tipo==="conta"){ var dc = ((s.cp && s.cp.destinos) || []).filter(function(x){ return x.id===dt.destinoId && x.ativo!==false; })[0];
    if(!dc || dc.tipo!=="CNPJ") return "Só conta bancária da empresa recebe direcionamento automático";
    var elg = contasEmpresa(s, [String(dc.cnpjId)], hojeIso); return (dt.conta ? elg.some(function(c){ return c.nome===dt.conta; }) : elg.length>0) ? "" : "Conta bloqueada, sem saldo informado ou sem chave Pix válida"; }
  if(dt.tipo==="prestador"){ var ts = titulosPrestadores(s, hojeIso);
    if(dt.titulo){ var tt = ts.filter(function(t){ return t.chave===dt.titulo && t.destinoId===dt.destinoId; })[0]; return !tt ? "Obrigação não encontrada em Negociações" : motivoTitulo(tt, tt.disponivel, false); }   // escolha EXPRESSA do Financeiro: basta saldo disponível acima da margem (a entrada acima de R$ 5.000,00 vale só quando o motor escolhe sozinho)
    return ts.some(function(t){ return t.destinoId===dt.destinoId && !motivoTitulo(t, t.disponivel, true); }) ? "" : "Prestador sem título elegível agora"; }
  return "Destino sem regra automática aprovada";
}
// escolha do título para UM Pix de valor v. cx = {titulos, pref:{destinoId, chave}, uso:{chave:valor já usado neste plano}, fixoId, podeDividir, itau}. Devolve [{t|itau, valor}] ou null.
// 1) inteiro num título do prestador preferencial (o pendente há mais tempo primeiro) · 2) dividido em DOIS Pix, preservando a margem no título · 3) e 4) o mesmo nos outros prestadores.
// O motor nunca liquida um título: o Pix inteiro só cabe se sobrar saldo (R$ 3.500,00 em R$ 4.000,00 cabe; R$ 4.000,00 em R$ 4.000,00 não cabe).
function escolherTitulo(cx, v){
  var disp = function(t){ return r2(t.disponivel-(cx.uso[t.chave]||0)); };
  var pode = function(t){ return !motivoTitulo(t, disp(t), !(cx.pref && cx.pref.chave===t.chave) && t.chave!==cx.fixoChave); };   // obrigação escolhida pelo Financeiro (fixoChave) não precisa da entrada de novo destino
  var cand = cx.titulos.filter(pode); if(!cand.length) return null;
  var prefId = cx.fixoId || (cx.pref && cx.pref.destinoId) || cand[0].destinoId;
  var grupos = [cand.filter(function(t){ return t.destinoId===prefId; }), cand.filter(function(t){ return t.destinoId!==prefId; })];
  if(cx.fixoChave) grupos = [cand.filter(function(t){ return t.chave===cx.fixoChave; })].concat(grupos.map(function(gp){ return gp.filter(function(t){ return t.chave!==cx.fixoChave; }); }));   // a obrigação escolhida primeiro; depois a regra de antes
  for(var g=0; g<grupos.length; g++){ var lista = grupos[g];
    var inteiro = lista.filter(function(t){ return v<disp(t)-0.004; })[0]; if(inteiro) return [{t:inteiro, valor:v}];
    if(!cx.podeDividir) continue;
    var t1 = lista.filter(function(t){ return v>disp(t)+0.004 && disp(t)-MARGEM_TITULO>=LIMITE_PIX_PEQUENO; })[0]; if(!t1) continue;
    var v1 = r2(disp(t1)-MARGEM_TITULO), resto = r2(v-v1);
    var t2 = resto>=LIMITE_PIX_PEQUENO ? cand.filter(function(t){ return t.chave!==t1.chave && resto<disp(t)-0.004; })[0] : null;
    if(t2) return [{t:t1, valor:v1}, {t:t2, valor:resto}];
    if(cx.itau) return [{t:t1, valor:v1}, {itau:cx.itau, valor:resto}];   // sobra de divisão normal sem outro prestador elegível: Itaú Marco PJ
  }
  return null;
}

// ── PLANO DO PEDIDO. Mesmo formato do motor anterior: {ok, divisoes, regra, texto, ...} ou {ok:false, motivo}. s.ca2r = registro de reservas; s.ca2p = preferência dinâmica de prestador por representante.
var filaDesdeDe = function(p){ return Math.max(Number(p.filaDesde)||0, Number(p.recebidoEm)||0, p.mudouTipo==="forma" ? Number(p.formaMudouEm)||0 : 0); };   // quando o pedido passou a esperar conta (não reinicia ao atualizar a tela)
var chaveConta = function(d){ return d.destinoId+"|"+(d.conta||""); };
function contasDoAcerto(s, p){   // contas já enviadas pelo automático no mesmo acerto
  var out = []; (((s.dp || {}).pix) || []).forEach(function(x){ if(x.id===p.id || !p.kitId || x.kitId!==p.kitId || x.origem!=="rep" || x.status!=="direcionado" || !x.autoDirecionamento) return;
    (x.divisoes||[]).forEach(function(d){ if((d.via||"pix")==="pix" && out.indexOf(chaveConta(d))<0) out.push(chaveConta(d)); }); });
  return out;
}
function ca2Plano(s, id, hojeIso, agoraMs){
  var dp = s.dp, p = dp ? (dp.pix||[]).filter(function(x){ return x.id===id; })[0] : null;
  // NÍVEL 0 · segurança e elegibilidade (nenhuma regra abaixo passa por cima)
  if(!p || p.origem!=="rep" || p.status!=="fila" || p.demo) return nao("");
  var partes = partesPix(p);
  if(!partes.length || !partes.every(function(z){ return (z.forma||"pix")==="pix"; })) return nao("");   // só Pix: cartão e link já emitidos seguem as outras regras
  if(!p.kitId) return nao("Pedido sem vínculo com o acerto");
  if(!partes.every(function(z){ return Number(z.valor)>0.004; }) || !(Number(p.valor)>0.004)) return nao("Pedido sem valor válido");
  if(vivos(p.recebimentos).length) return nao("Já tem pagamento recebido");
  if(p.comprovante && p.comprovante.nome) return nao("Pedido já tem comprovante: conferência humana");
  if(duplicadosNaFila(dp).some(function(x){ return x.id===id; })) return nao("Possível duplicado de pedido já direcionado");
  var c2 = ca2Cfg(dp), cfg = dpAutoCfg(dp), cr = cfgDaRep(dp, p.repOrigem), rep = p.repOrigem || "representante", dests = (s.cp && s.cp.destinos) || [];
  var doAcerto = contasDoAcerto(s, p), divs = [], reservas = [], textos = [], tipos = [], extra = {};
  var poe = function(z, i, d, conta, valor, tipo, n, janela){ var o = {destinoId:d.id, valor:r2(valor), regra:n, conta:conta || "", via:"pix", parte:(z.id || "pix#"+i)}; if(janela) o.janela = janela; divs.push(o); if(tipos.indexOf(tipo)<0) tipos.push(tipo); };
  var fecha = function(){
    var novas = doAcerto.slice(); divs.forEach(function(d){ if(novas.indexOf(chaveConta(d))<0) novas.push(chaveConta(d)); });
    if(novas.length>MAX_CONTAS_ACERTO) return nao("Limite de "+MAX_CONTAS_ACERTO+" contas distintas por acerto no automático: o Financeiro decide", {limiteContas:true});
    var tipo = tipos[0], conta = divs[0] ? divs[0].conta : "";
    reservas.forEach(function(r){ r.origem = id+"#"+r.n; });   // mesma identidade da ponte com Negociações (pedido#divisão): reexecutar nunca reserva de novo
    return Object.assign({ok:true, v:VERSAO_CA2, tipo:tipo, origemRegra:tipo, regra:"ca2-"+tipo, rotulo:ROTULO_ORIGEM[tipo], texto:textos.join(" · "), conta:conta, divisoes:divs, reservas:reservas}, extra);
  };
  var menor = function(lista, texto){ var c = lista[0]; extra.cnpj = c.cnpj; extra.saldo = c.saldo; extra.contasConsideradas = resumoContas(lista); return c; };

  // NÍVEL 1 · contingência permanente de 10 minutos: vale em qualquer horário e com a automação desligada; ignora maquininha, conta fixa e prestador
  var desde = filaDesdeDe(p);
  if(desde && agoraMs-desde>=CONTINGENCIA_MIN*60000){
    var todas = contasEmpresa(s, CNPJS_EMPRESA, hojeIso);
    if(doAcerto.length>=MAX_CONTAS_ACERTO) todas = todas.filter(function(c){ return doAcerto.indexOf(c.destino.id+"|"+c.nome)>=0; });   // acerto já com duas contas: fica numa delas, nunca abre a terceira
    if(!todas.length) return nao("Contingência de 10 minutos sem conta bancária elegível: falha operacional, o pedido segue na fila", {falha:true, contingencia:true});
    var cc = menor(todas);
    partes.forEach(function(z, i){ poe(z, i, cc.destino, cc.nome, z.valor, "10min", 13); });
    textos.push("Conta "+cc.nome+" selecionada por possuir o menor saldo informado ("+brl(cc.saldo)+") entre as contas elegíveis dos quatro CNPJs, após "+CONTINGENCIA_MIN+" minutos sem conta");
    extra.contingencia = true; extra.esperouMin = Math.floor((agoraMs-desde)/60000);
    return fecha();
  }
  // NÍVEL 2 · elegibilidade para automação imediata
  if(p.filaDesde) return nao("Reaberto pelo Financeiro: aguarda o atendimento ou a contingência de "+CONTINGENCIA_MIN+" minutos");
  if((p.divisoes||[]).length) return nao("Em atendimento no Direcionar");
  if(cr.extra.desligada===true) return nao("Automação desligada para "+rep+": manual, com a contingência de "+CONTINGENCIA_MIN+" minutos");
  var faixas = partes.map(function(z){ return faixaDoPix(z.valor); });
  for(var q=0; q<partes.length; q++){ var fq = cfgFaixa(dp, p.repOrigem, faixas[q]), nomeF = faixas[q]==="f1" ? "até "+brl(FAIXA_LIMITE) : "acima de "+brl(FAIXA_LIMITE);
    if(!fq || fq.ativa!==true || !fq.destino || !fq.destino.tipo) return nao("Faixa "+nomeF+" desativada para "+rep+": manual, com a contingência de "+CONTINGENCIA_MIN+" minutos");
    if(fq.hora==="horario" && !vigenciaAtiva(c2.vig, agoraMs)) return nao("Faixa "+nomeF+" de "+rep+" é por horário e a vigência não está ativa"); }
  // NÍVEL 3 · maquininha ou link do MESMO acerto: o CNPJ do equipamento vale antes da conta fixa da representante
  var eq = equipamentosDoAcerto(s, p);
  if(eq.erro) return nao(eq.erro);
  if(eq.getnet && cfg.getnetFixa===true){   // regra preservada: Pix complementar de acerto com cartão na Getnet da Sorelly
    var g = destinoGetnet(s); if(!g) return nao("Conta fixa da Getnet sem destino ativo no cadastro");
    partes.forEach(function(z, i){ poe(z, i, g.destino, g.conta, z.valor, "fixa", 11); }); textos.push("Conta fixa da Getnet: "+g.destino.nome+(g.conta ? " · "+g.conta : "")); return fecha(); }
  if(eq.getnet && !eq.cnpjs.length) return nao("Acerto com cartão na Getnet e conta fixa da Getnet desligada: direcionamento manual");
  if(eq.cnpjs.length){
    var cnpjEq = eq.cnpjs[0];
    if(eq.cnpjs.length>1){   // conflito: só há decisão para LINKS (vale o CNPJ do maior valor de link). Com maquininha no meio ou empate, não há precedência aprovada.
      var soma = {}, soLinks = !eq.temMaq && eq.links.length>0 && eq.cnpjs.every(function(c){ return eq.links.some(function(l){ return l.cnpj===c; }); });
      eq.links.forEach(function(l){ soma[l.cnpj] = r2((soma[l.cnpj]||0)+(Number(l.valor)||0)); });
      var ord = Object.keys(soma).sort(function(a, b){ return soma[b]-soma[a]; });
      if(!soLinks || ord.length<eq.cnpjs.length || !(soma[ord[0]]>soma[ord[1]]+0.004)) return nao("Maquininha e link de CNPJs diferentes ("+eq.cnpjs.join(" e ")+") sem informação para decidir: direcionamento manual", {conflito:true});
      cnpjEq = ord[0]; extra.conflitoResolvido = "maior valor de link"; }
    var doEq = contasEmpresa(s, [cnpjEq], hojeIso);
    if(!doEq.length) return nao("Sem conta elegível do CNPJ "+cnpjEq+" (saldo informado, chave Pix e destino ativo)");
    var ce = menor(doEq), deOnde = eq.origem==="maquininha" ? "Maquininha" : "Link";
    partes.forEach(function(z, i){ poe(z, i, ce.destino, ce.nome, z.valor, "equipamento", 13); });
    textos.push(deOnde+" do acerto no CNPJ "+cnpjEq+": conta "+ce.nome+" por possuir o menor saldo informado ("+brl(ce.saldo)+") entre as contas elegíveis desse CNPJ");
    return fecha();
  }
  // NÍVEL 4 · configuração da representante na faixa de CADA Pix (e NÍVEL 5 · destino alternativo previsto)
  var titulos = null, cx = null;
  for(var i2=0; i2<partes.length; i2++){
    var z = partes[i2], v = r2(Number(z.valor)), fx = cfgFaixa(dp, p.repOrigem, faixas[i2]), dt = fx.destino;
    if(faixas[i2]==="f1" && dt && dt.tipo && !SO_EMPRESA_F1(dt)) return nao("Pix até "+brl(FAIXA_LIMITE)+" de "+rep+" configurado para destino que não é conta da empresa: corrigir a configuração (direcionamento manual)");   // 07/12/2026: faixa 1 só conta bancária da empresa
    if(dt.tipo==="conta"){
      var dc = dests.filter(function(x){ return x.id===dt.destinoId && x.ativo!==false; })[0]; if(!dc) return nao("Conta fixa de "+rep+" inativa no cadastro");
      if(dc.tipo!=="CNPJ") return nao("Conta fixa de "+rep+" não é conta bancária da empresa: direcionamento manual");
      var cn = String(dc.cnpjId), elg = contasEmpresa(s, [cn], hojeIso), alvo = dt.conta ? elg.filter(function(c){ return c.nome===dt.conta; })[0] : elg[0];
      if(!alvo) return nao("Conta fixa de "+rep+" bloqueada, sem saldo informado ou sem chave Pix: direcionamento manual");
      poe(z, i2, dc, alvo.nome, v, "fixa", 11); textos.push("Conta fixa de "+rep+": "+alvo.nome); extra.cnpj = extra.cnpj || cn; if(extra.saldo===undefined) extra.saldo = alvo.saldo; continue; }
    if(dt.tipo==="cnpj" || dt.tipo==="auto"){
      var quais = dt.tipo==="cnpj" ? [String(dt.cnpj)] : CNPJS_EMPRESA, le = contasEmpresa(s, quais, hojeIso);
      if(!le.length) return nao(dt.tipo==="cnpj" ? "Sem conta elegível do CNPJ "+dt.cnpj : "Sem conta bancária elegível nos quatro CNPJs");
      var cm = menor(le); poe(z, i2, cm.destino, cm.nome, v, "cnpj", 13);
      textos.push("Conta "+cm.nome+" selecionada por possuir o menor saldo informado ("+brl(cm.saldo)+") entre as contas elegíveis "+(dt.tipo==="cnpj" ? "do CNPJ "+dt.cnpj : "dos quatro CNPJs")); continue; }
    if(dt.tipo==="prestador" || dt.tipo==="prestAuto"){
      if(!titulos){ titulos = titulosPrestadores(s, hojeIso); var kp = Object.keys(s.ca2p || {}).filter(function(k){ return mesmaRep(k, p.repOrigem); })[0];
        cx = {titulos:titulos, pref:kp ? s.ca2p[kp] : null, uso:{}, podeDividir:partes.length===1, itau:destinoItauMarcoPJ(s.cp)}; }
      cx.fixoId = dt.tipo==="prestador" ? dt.destinoId : ""; cx.fixoChave = dt.tipo==="prestador" ? dt.titulo || "" : "";
      if(PIX_PEQUENO_ATIVO && v<LIMITE_PIX_PEQUENO-0.004){   // DESLIGADA em 21/12/2026 (Lucas). Regra antiga: Pix abaixo de R$ 200,00 não vai para terceiro, vai para o Itaú Marco PJ
        if(!cx.itau) return nao("Itaú Marco PJ indisponível: Pix abaixo de "+brl(LIMITE_PIX_PEQUENO)+" não vai para prestador"); poe(z, i2, cx.itau, "", v, "fixa", 22); textos.push("Pix abaixo de "+brl(LIMITE_PIX_PEQUENO)+" não vai para prestador: "+cx.itau.nome); continue; }
      var esc = escolherTitulo(cx, v);
      if(!esc){   // nenhum prestador elegível e pedido ainda não dividido: conta de menor saldo entre os quatro CNPJs
        var lf = contasEmpresa(s, CNPJS_EMPRESA, hojeIso); if(!lf.length) return nao("Sem prestador elegível e sem conta bancária elegível");
        var cf = menor(lf); poe(z, i2, cf.destino, cf.nome, v, "cnpj", 13); textos.push("Sem prestador elegível: conta "+cf.nome+" por possuir o menor saldo informado ("+brl(cf.saldo)+") entre os quatro CNPJs"); continue; }
      esc.forEach(function(e){
        if(e.itau){ poe(z, i2, e.itau, "", e.valor, "prestador", 11); textos.push("Sobra de "+brl(e.valor)+" sem outro prestador elegível: "+e.itau.nome); return; }
        var dPrest = dests.filter(function(x){ return x.id===e.t.destinoId; })[0], antes = r2(e.t.disponivel-(cx.uso[e.t.chave]||0));
        reservas.push({n:divs.length, chave:e.t.chave, fornId:e.t.fornId, destinoId:e.t.destinoId, prestador:e.t.prestador, venc:e.t.venc, valor:r2(e.valor), dispAntes:antes, rep:rep});
        poe(z, i2, dPrest, "", e.valor, "prestador", 11, e.t.chave); cx.uso[e.t.chave] = r2((cx.uso[e.t.chave]||0)+e.valor);
        textos.push(e.t.prestador+": título de "+e.t.venc.slice(8, 10)+"/"+e.t.venc.slice(5, 7)+(e.t.vencido ? " (vencido)" : "")+", "+brl(e.valor)+" de "+brl(antes)+" disponíveis"); });
      continue; }
    return nao("Fornecedor não tem regra automática aprovada: direcionamento manual");   // categoria preservada no seletor, sem elegibilidade automática
  }
  return fecha();
}
// PORTA ÚNICA do Pix da representante. Motor 2.0 desligado = motor anterior. Ligado = só o servidor decide (s.ca2Servidor): a tela não direciona Pix sozinha, para existir uma única transição gravada.
function planoPixRep(s, id, hojeIso, agoraMs){
  if(!ca2Ativa(s.dp)) return dpPlanoPixRep(s, id, hojeIso, agoraMs);
  if(!s.ca2Servidor) return nao("Contas Automáticas 2.0: o servidor direciona");
  return ca2Plano(s, id, hojeIso, agoraMs);
}
// conferência ATÔMICA das reservas (o servidor chama dentro da transação, com o registro de reservas recém-lido): se o saldo disponível de algum título mudou desde o plano, o plano não vale mais
function reservasValem(s, reservas, hojeIso){
  if(!(reservas||[]).length) return true;
  var ts = titulosPrestadores(s, hojeIso), uso = {};
  return reservas.every(function(r){ var t = ts.filter(function(x){ return x.chave===r.chave; })[0]; if(!t) return false;
    var disp = r2(t.disponivel-(uso[r.chave]||0)); uso[r.chave] = r2((uso[r.chave]||0)+r.valor);
    return Math.abs(disp-r.dispAntes)<0.005 && disp>MARGEM_TITULO+0.004 && r.valor<disp-0.004; });
}

// ── RELATÓRIO. Base = as DIVISÕES dos pedidos de representante (entidade oficial do Direcionar). Pedido dividido conta pelas parcelas, nunca de novo pelo total.
var tipoDoPedido = function(p){ var a = p.autoDirecionamento; return !p.autoRegra && !a ? "manual" : a && a.tipo ? a.tipo : a && a.origem==="exclusivo" ? "fixa" : a && (a.origem==="link" || a.origem==="maquininha") ? "equipamento" : a && a.origem==="getnet" ? "fixa" : "cnpj"; };
// confirmação = a do Financeiro no lançamento do acerto (a mesma leitura do Direcionar): acerto conferido ou todas as partes do pagamento deste pedido com OK
function linhasDoPedido(s, p){ var l = ((s.lancFin)||[]).filter(function(z){ return z.origem==="rep" && String(z.pedidoRep||"")===String(p.kitId||""); })[0]; if(!l) return {lf:null, qs:[]};
  return {lf:l, qs:(l.linhas||[]).filter(function(q){ return q.tipo==="pagamento" && !q.isento && p.pid && q.pid===p.pid; })}; }
function ca2Relatorio(s, filtro){
  var f = filtro || {}, dests = (s.cp && s.cp.destinos) || [], agora = f.agora || 0, linhas = [];
  var pedidos = (((s.dp || {}).pix) || []).filter(function(p){ return p.origem==="rep" && !p.demo && p.status!=="cancelado" && (!f.de || diaSP(p.recebidoEm||0)>=f.de) && (!f.ate || diaSP(p.recebidoEm||0)<=f.ate); });
  var espera = [], atrasadas = 0, falhas = 0, correcoes = 0, nSolic = pedidos.length, nDir = 0;
  pedidos.forEach(function(p){
    var dirigido = p.status==="direcionado", desde = filaDesdeDe(p), aD = p.autoDirecionamento, min = !dirigido ? null : aD && aD.esperouMin!=null ? Number(aD.esperouMin)||0 : p.confirmadoEm && desde ? Math.max(0, (p.confirmadoEm-desde)/60000) : null;   // o motor grava quanto o pedido esperou; no manual vale a hora da confirmação
    if(min!==null) espera.push(min);
    if((min!==null && min>CONTINGENCIA_MIN) || (!dirigido && p.status==="fila" && desde && agora && agora-desde>CONTINGENCIA_MIN*60000)) atrasadas++;
    if(p.filaDesde || (p.historico||[]).some(function(h){ return /reabr|corrig/i.test((h && h.acao) || ""); })) correcoes++;
    if(p.ca2Falha) falhas++;
    if(!dirigido) return; nDir++;
    var lp = linhasDoPedido(s, p), okFin = !!(lp.lf && lp.lf.conferido) || (lp.qs.length>0 && lp.qs.every(function(q){ return (q.partes||[]).length>0 && q.partes.every(function(z){ return !!z.ok; }); })), temComp = !!(p.comprovante && p.comprovante.nome) || lp.qs.some(function(q){ return (q.partes||[]).some(function(z){ return !!z.comprovante; }); });
    var tipo = tipoDoPedido(p), recs = vivos(p.recebimentos), recebido = r2(recs.reduce(function(t, r){ return t+(Number(r.valor)||0); }, 0)), total = r2((p.divisoes||[]).reduce(function(t, d){ return t+(Number(d.valor)||0); }, 0));
    (p.divisoes||[]).forEach(function(d, n){ if((d.via||"pix")!=="pix") return; var dest = dests.filter(function(x){ return x.id===d.destinoId; })[0], valor = r2(Number(d.valor)||0);
      var conf = okFin ? valor : total>0 ? r2(Math.min(valor, recebido*valor/total)) : 0, cn = dest && dest.tipo==="CNPJ" ? String(dest.cnpjId) : "";
      linhas.push({id:p.id+"#"+n, ts:p.confirmadoEm||p.recebidoEm||0, dia:diaSP(p.confirmadoEm||p.recebidoEm||0), rep:String(p.repOrigem||"").replace(/^Representante\s+/i, ""), rev:p.revendedora||p.quem||"", acerto:p.kitId||"", valor:valor,
        destino:dest ? dest.nome : "—", conta:d.conta||"", cnpj:cn, banco:(d.conta||"").split(" ")[0] || "", prestador:dest && dest.tipo==="PRESTADOR" ? dest.nome : "", tipo:tipo, origem:ROTULO_ORIGEM[tipo],
        regra:(p.autoDirecionamento && p.autoDirecionamento.regra) || (tipo==="manual" ? "manual" : p.autoRegra || ""), motivo:(p.autoDirecionamento && p.autoDirecionamento.motivo) || p.autoRegra || (tipo==="manual" ? "Direcionado por "+(p.confirmadoPor||"Financeiro") : ""),
        estado:conf>=valor-0.009 ? "Confirmado" : temComp ? "Comprovante recebido" : "Aguardando pagamento", confirmado:conf, min:min}); });
  });
  var som = function(fn){ return r2(linhas.reduce(function(t, l){ return t+(fn(l) ? l.valor : 0); }, 0)); };
  var conf = r2(linhas.reduce(function(t, l){ return t+l.confirmado; }, 0)), total = som(function(){ return true; });
  return {linhas:linhas.sort(function(a, b){ return b.ts-a.ts; }),
    total:total, manual:som(function(l){ return l.tipo==="manual"; }), automatico:som(function(l){ return l.tipo!=="manual"; }), dezMin:som(function(l){ return l.tipo==="10min"; }), confirmado:conf, aguardando:r2(total-conf),
    solicitacoes:nSolic, direcionados:nDir, tempoMedio:espera.length ? Math.round(espera.reduce(function(t, x){ return t+x; }, 0)/espera.length*10)/10 : null, atrasadas:atrasadas, falhas:falhas, correcoes:correcoes};
}
// agrupa as linhas do relatório por um campo (dia, rep, cnpj, banco, conta, prestador, origem)
function ca2Agrupar(linhas, campo){
  var m = {}; (linhas||[]).forEach(function(l){ var k = String(l[campo] || "—"); var o = m[k] = m[k] || {grupo:k, qtd:0, valor:0, confirmado:0}; o.qtd++; o.valor = r2(o.valor+l.valor); o.confirmado = r2(o.confirmado+l.confirmado); });
  return Object.keys(m).map(function(k){ return Object.assign(m[k], {aguardando:r2(m[k].valor-m[k].confirmado)}); }).sort(function(a, b){ return campo==="dia" ? b.grupo.localeCompare(a.grupo) : b.valor-a.valor; });
}

export { VERSAO_CA2, FAIXA_LIMITE, CONTINGENCIA_MIN, CNPJS_EMPRESA, ENTRADA_TITULO, MARGEM_TITULO, MAX_CONTAS_ACERTO, ROTULO_ORIGEM, ca2Cfg, ca2Ativa, faixaDoPix, vigenciaAtiva, cfgFaixa, estadoDaFaixa,
  msSP, diaSP, campoSP, msDoCampo, quandoSP, janelaAtalho, contasEmpresa, limiteJanela, titulosPrestadores, motivoTitulo, ca2DestinoValido, escolherTitulo, filaDesdeDe, ca2Plano, planoPixRep, reservasValem, tipoDoPedido, ca2Relatorio, ca2Agrupar };
