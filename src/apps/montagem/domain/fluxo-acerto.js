// Sorelly Admin · montagem — domain/fluxo-acerto.js
// FLUXO DO ACERTO DA REPRESENTANTE (22/12/2026, Marcus: "etapas independentes e integradas"). Funções PURAS (sem rede, sem React, sem Date.now): a tela, o reducer e o servidor usam as MESMAS regras.
//
//   1 Acerto (representante) → 2 Recebimento (kit chegou) → 3 Conferência (agendamento) → 4 Bipagem do retorno ─┐
//                                                                 em paralelo com a 4: 5 Peças · 6 Próximo mês ─┴→ 7 Faturamento → 9 Comissão
//                                                                 8 Conciliação financeira corre à parte (não espera a bipagem)
//
// ONDE FICA GRAVADO (ax_<id>.recebimento, sem mexer no que já existia: inicioTs, ok, fimTs, bipIni, bip, retDm, fat, condNova):
//   posse  = {conf|bip: {porId, por, desde, ult, pausa:{ts, motivo}|null}}  quem está com a etapa AGORA
//   hist   = [{id, ts, k, a, porId, por, de, para, motivo, cod}]            só cresce; é também a trava contra gravação com cópia velha (o servidor recusa quem não conhece o último evento)
//   receb  = {ts, porId, por, auto}                                         kit chegou na empresa
//   checks = {"<aba>|<CÓDIGO>|<n>": {porId, por, ts}}                       conferência manual de UMA unidade (código repetido = n 1, 2, 3...)
//   pecasFim = {ts, porId, por}                                             conferência das peças terminada
//   proxPend = {ts, porId, por, motivo, obs}                                saiu da ficha com o Próximo mês pendente, com justificativa (NÃO é conclusão)
//   fatDm  = {origem, venda, data, doc, valor, por}                         carimbo da sincronização
import { COBERTURA_DESDE, etapaOperacional } from "./conciliacao-retornos.js";

export var PARADA_MIN = 30;                 // minutos sem nenhum registro de quem está com a etapa: outra funcionária pode assumir (queda de conexão, abandono, troca de turno)
export var PECAS_DESDE = "2026-12-23";      // a conferência das peças só vira PENDÊNCIA para acerto desta data em diante (antes não existia registro por peça)
// quem transfere, assume e corrige a etapa de outra pessoa (tela e servidor usam a mesma lista): Deysiane, sócios, direção da família, Priscila e Leonardo
export var SUPERVISAO_FLUXO = [11, 16, 17, 28, 29, 30, 31, 37, 38, 44];
export function supervisionaFluxo(id){ return SUPERVISAO_FLUXO.indexOf(Number(id))>=0; }
export var NOMES = {acerto:"Acerto", receb:"Recebimento", conf:"Conferência", bip:"Bipagem", pecas:"Peças", prox:"Próximo mês", fat:"Faturamento", fin:"Conciliação", com:"Comissão"};
export var SETOR = {acerto:"Representante", receb:"Agendamento", conf:"Agendamento", bip:"Retornos", pecas:"Retornos", prox:"Retornos", fat:"Faturamento", fin:"Financeiro", com:"Financeiro"};
export var ACOES = {recebeu:"Recebeu o kit", iniciou:"Iniciou", pausou:"Pausou", retomou:"Retomou", assumiu:"Assumiu", transferiu:"Transferiu", concluiu:"Concluiu", desfez:"Desfez", conferiu:"Conferiu", desmarcou:"Desmarcou", justificou:"Justificou", vinculou:"Vinculou", preparou:"Preparou lançamento"};
export var MOTIVOS_PAUSA = ["Troca de turno", "Falta informação", "Outra prioridade", "Fim do expediente"];
export var MOTIVOS_PROX = ["Condicional ainda não gerada", "DevMaster com erro", "Peça não localizada", "Valor diferente", "Aguardando a direção"];

function ms(t){ if(t==null || t==="") return 0; var n = typeof t==="number" ? t : new Date(t).getTime(); return isNaN(n) ? 0 : n; }
function igual(a, b){ return a!=null && b!=null && String(a)===String(b); }
export function temFin(fin){ return !!(fin && (typeof fin!=="object" || Object.keys(fin).some(function(k){ return !!fin[k]; }))); }

// ---------- 1) QUEM ESTÁ COM A ETAPA ----------
export function donoDaEtapa(rec, k){
  rec = rec || {}; var p = rec.posse && rec.posse[k];
  if(k==="conf"){ if(!rec.inicioTs || rec.ok) return null; return p || {porId:rec.por, por:rec.quem || "", desde:rec.inicioTs, ult:rec.inicioTs, pausa:null}; }
  if(k==="bip"){ if(!rec.bipIni || rec.bip) return null; return p || {porId:rec.bipIni.porId, por:rec.bipIni.por || "", desde:rec.bipIni.ts, ult:rec.bipIni.ts, pausa:null}; }
  return null;
}
// livre (ninguém) | minha | pausada | parada (sem registro há PARADA_MIN) | ocupada
export function situacaoPosse(dono, eu, agora){
  if(!dono) return "livre";
  if(dono.pausa) return "pausada";
  if(igual(dono.porId, eu)) return "minha";
  return ms(agora)-ms(dono.ult || dono.desde) >= PARADA_MIN*60000 ? "parada" : "ocupada";
}
export function podeAssumir(dono, eu, agora, sup){ var s = situacaoPosse(dono, eu, agora); return s==="pausada" || s==="parada" || (!!sup && s==="ocupada"); }
// estou EXECUTANDO esta etapa agora? (libera detalhes e controles)
export function executando(rec, k, eu){ var d = donoDaEtapa(rec, k); return !!d && !d.pausa && igual(d.porId, eu); }

// ---------- 2) AÇÕES (devolvem {rec} novo ou {erro}) ----------
var SEQ = 0;
export function evento(rec, ev){ var l = (rec.hist || []); SEQ = (SEQ+1)%1000; return l.concat([Object.assign({id:"H"+ms(ev.ts)+"_"+(ev.porId==null ? "x" : ev.porId)+"_"+l.length+"_"+SEQ}, ev)]); }
export function comEvento(rec, ev){ return Object.assign({}, rec, {hist:evento(rec, ev)}); }
function poePosse(rec, k, d){ var o = Object.assign({}, rec.posse || {}); if(d) o[k] = d; else delete o[k]; return Object.assign({}, rec, {posse:o}); }
// x = {k, a, porId, por, ts (ISO), sup, paraId, para, motivo}
export function acaoEtapa(rec, x){
  rec = rec || {}; var k = x.k, d = donoDaEtapa(rec, k), sit = situacaoPosse(d, x.porId, x.ts), ev = {ts:x.ts, k:k, a:x.a, porId:x.porId, por:x.por}, novo;
  if(x.a==="recebeu"){ if(rec.receb || rec.inicioTs || rec.ok) return {erro:"O recebimento deste kit já está registrado"}; return {rec:comEvento(Object.assign({}, rec, {receb:{ts:x.ts, porId:x.porId, por:x.por}}), Object.assign(ev, {k:"receb"}))}; }
  if(x.a==="iniciou"){
    if(d) return {erro:sit==="minha" ? "Você já está com esta etapa" : (d.por || "Outra pessoa")+" já está com esta etapa"};
    if(k==="conf"){ if(rec.ok) return {erro:"A conferência já terminou"}; novo = Object.assign({}, rec, {inicioTs:x.ts, por:x.porId, quem:x.por}); if(!rec.receb) novo.receb = {ts:x.ts, porId:x.porId, por:x.por, auto:true}; }
    else if(k==="bip"){ if(rec.bip) return {erro:"O retorno já foi bipado"}; if(!rec.ok && !(rec.regHist && rec.regHist.conferencia)) return {erro:"Termine a conferência antes de bipar o retorno"}; novo = Object.assign({}, rec, {bipIni:{por:x.por, porId:x.porId, ts:ms(x.ts)}}); }
    else return {erro:"Etapa sem início"};
    return {rec:comEvento(poePosse(novo, k, {porId:x.porId, por:x.por, desde:x.ts, ult:x.ts, pausa:null}), ev)};
  }
  if(!d) return {erro:"Esta etapa não está em andamento"};
  if(x.a==="pausou"){
    if(sit!=="minha" && !x.sup) return {erro:"Só quem está com a etapa pode pausar"};
    if(d.pausa) return {erro:"A etapa já está pausada"};
    return {rec:comEvento(poePosse(rec, k, Object.assign({}, d, {ult:x.ts, pausa:{ts:x.ts, motivo:x.motivo || ""}})), Object.assign(ev, {motivo:x.motivo || ""}))};
  }
  if(x.a==="assumiu" || x.a==="retomou"){
    if(sit==="minha") return {erro:"Você já está com esta etapa"};
    if(!podeAssumir(d, x.porId, x.ts, x.sup)) return {erro:(d.por || "Outra pessoa")+" está com esta etapa. Peça para transferir"};
    var mesma = igual(d.porId, x.porId);
    return {rec:comEvento(poePosse(rec, k, {porId:x.porId, por:x.por, desde:mesma ? d.desde : x.ts, ult:x.ts, pausa:null}), Object.assign(ev, {a:mesma ? "retomou" : "assumiu", de:mesma ? undefined : d.por, deId:mesma ? undefined : d.porId, motivo:mesma ? "" : sit==="pausada" ? "Etapa pausada" : sit==="parada" ? "Sem registro há mais de "+PARADA_MIN+" min" : "Supervisão"}))};
  }
  if(x.a==="transferiu"){
    if(!igual(d.porId, x.porId) && !x.sup) return {erro:"Só quem está com a etapa ou a supervisão transfere"};
    if(x.paraId==null || !x.para) return {erro:"Escolha para quem transferir"};
    if(igual(x.paraId, d.porId)) return {erro:"A etapa já está com "+x.para};
    return {rec:comEvento(poePosse(rec, k, {porId:x.paraId, por:x.para, desde:x.ts, ult:x.ts, pausa:null}), Object.assign(ev, {de:d.por, deId:d.porId, para:x.para, paraId:x.paraId, motivo:x.motivo || ""}))};
  }
  return {erro:"Ação desconhecida"};
}
// qualquer registro feito por quem está com a etapa renova o "último registro" (é o que diz se a etapa ficou parada)
export function tocar(rec, porId, ts){ var r = rec; ["conf", "bip"].forEach(function(k){ var d = donoDaEtapa(r, k); if(d && !d.pausa && igual(d.porId, porId)) r = poePosse(r, k, Object.assign({}, d, {ult:ts})); }); return r; }
export function encerrarPosse(rec, k){ return rec.posse && rec.posse[k] ? poePosse(rec, k, null) : rec; }

// ---------- 3) TRAVA DO SERVIDOR (e do teste) ----------
// antes = recebimento que está guardado; novo = o que a tela mandou; eu = {porId, sup, admin, pode:{conf,bip,fat}|null, nome}. Devolve {ok, motivo} e, quando ok, rec com o que nunca pode sumir.
// 23/12/2026: o servidor também confere o papel de quem registra, quem desfaz, o horário (relógio do servidor) e recusa carimbo da DevMaster vindo da tela.
var FOLGA_MS = 2*60000, SO_SERVIDOR = ["retDm", "encDm", "regHist", "fatDm"], NOME_ET = {conf:"a conferência", bip:"a bipagem", pecas:"a conferência das peças", prox:"o Próximo mês", fat:"o faturamento"};
export function validarGravacao(antes, novo, eu, agora){
  antes = antes || {}; novo = novo || {};
  var hA = antes.hist || [], hN = novo.hist || [], idsN = {}, idsA = {}; hN.forEach(function(h){ idsN[h.id] = 1; }); hA.forEach(function(h){ idsA[h.id] = 1; });
  if(hA.some(function(h){ return !idsN[h.id]; })) return {ok:false, velha:true, motivo:"Este acerto mudou em outro computador"+(hA.length ? " ("+(hA[hA.length-1].por || "sistema")+", "+(ACOES[hA[hA.length-1].a] || "registro").toLowerCase()+")" : "")+". A ficha foi atualizada: confira e faça de novo."};
  var novos = hN.filter(function(h){ return !idsA[h.id]; });
  if(!eu.admin && novos.some(function(h){ return !igual(h.porId, eu.porId); })) return {ok:false, motivo:"O registro precisa ser da pessoa que entrou no sistema."};
  var erro = "", chefia = !!(eu.sup || eu.admin), txt = function(v){ return JSON.stringify(v===undefined ? null : v); }, tem = function(k, a){ return novos.some(function(h){ return h.k===k && h.a===a; }); };
  // papel: cada etapa só aceita registro de quem é do setor dela (ou da supervisão)
  if(eu.pode && !chefia) novos.forEach(function(h){ var p = {receb:"conf", conf:"conf", bip:"bip", pecas:"bip", prox:"bip", fat:"fat"}[h.k]; if(!erro && p && !eu.pode[p]) erro = "Seu acesso não registra "+(NOME_ET[h.k] || "esta etapa")+"."; });
  // desfazer: só quem concluiu ou a supervisão, e sempre com registro
  [["conf", antes.ok, novo.ok, antes.por], ["bip", antes.bip, novo.bip, antes.bip && antes.bip.porId], ["pecas", antes.pecasFim, novo.pecasFim, antes.pecasFim && antes.pecasFim.porId], ["fat", antes.fat, novo.fat, antes.fat && antes.fat.porId]].forEach(function(x){
    if(erro || !x[1] || x[2]) return;
    if(!tem(x[0], "desfez")) erro = "Desfazer "+NOME_ET[x[0]]+" precisa de registro. Atualize a tela.";
    else if(!chefia && x[3]!=null && !igual(x[3], eu.porId)) erro = "Só quem concluiu "+NOME_ET[x[0]]+" ou a supervisão desfaz."; });
  if(!erro && antes.ok && !novo.ok && eu.finConciliado) erro = "Já tem conciliação do financeiro: não dá para desfazer a conferência.";
  // trocar o autor ou a data de algo já concluído, ou concluir sem registro
  [["conf", "por", antes.ok && novo.ok ? [antes.por, antes.fimTs] : 0, antes.ok && novo.ok ? [novo.por, novo.fimTs] : 0], ["bip", "", antes.bip && novo.bip ? antes.bip : 0, antes.bip && novo.bip ? novo.bip : 0], ["fat", "", antes.fat && novo.fat ? antes.fat : 0, antes.fat && novo.fat ? novo.fat : 0], ["pecas", "", antes.pecasFim && novo.pecasFim ? antes.pecasFim : 0, antes.pecasFim && novo.pecasFim ? novo.pecasFim : 0]].forEach(function(x){ if(!erro && x[2] && txt(x[2])!==txt(x[3])) erro = "O registro de quem concluiu "+NOME_ET[x[0]]+" não pode ser trocado."; });
  if(!erro && novo.fat && !antes.fat && !tem("fat", "concluiu")) erro = "O faturamento chegou sem o registro de quem fez. Atualize a tela.";
  if(!erro && novo.pecasFim && !antes.pecasFim && !tem("pecas", "concluiu")) erro = "O fim da conferência das peças chegou sem registro. Atualize a tela.";
  // número da condicional nova: muda só com registro; depois da bipagem concluída, só a supervisão tira
  var cnA = String((antes.condNova && antes.condNova.numero) || ""), cnN = String((novo.condNova && novo.condNova.numero) || "");
  if(!erro && cnA!==cnN){ if(!tem("prox", cnN ? "vinculou" : "desfez")) erro = "O número da condicional mudou sem registro. Atualize a tela."; else if(cnA && !cnN && antes.bip && novo.bip && !chefia) erro = "A bipagem já foi concluída com esta condicional. Só a supervisão desfaz o vínculo."; }
  // peças: com a conferência terminada, marca nenhuma muda; marca nova é sempre de quem entrou
  if(!erro && antes.pecasFim && novo.pecasFim && txt(antes.checks || {})!==txt(novo.checks || {})) erro = "A conferência das peças já terminou. Desfaça antes de mudar.";
  if(!erro && !eu.admin) Object.keys(novo.checks || {}).forEach(function(c){ var a0 = (antes.checks || {})[c], n0 = novo.checks[c]; if(!erro && txt(a0)!==txt(n0) && (a0 || !igual(n0 && n0.porId, eu.porId))) erro = "A marca da peça precisa ser de quem conferiu."; });
  if(erro) return {ok:false, motivo:erro};
  ["conf", "bip"].forEach(function(k){
    if(erro) return;
    var dA = donoDaEtapa(antes, k), fimA = k==="conf" ? !!antes.ok : !!antes.bip, fimN = k==="conf" ? !!novo.ok : !!novo.bip, concl = fimN && !fimA;
    var nomeE = k==="conf" ? "a conferência" : "a bipagem", evs = novos.filter(function(h){ return h.k===k; });
    // reaplica os eventos novos, um a um, sobre o que está guardado: quem não podia assumir, transferir ou iniciar é recusado aqui, mesmo chamando a API direto
    var at = antes; evs.forEach(function(h){ if(erro || ["iniciou","pausou","assumiu","retomou","transferiu"].indexOf(h.a)<0) return;
      var x = acaoEtapa(at, {k:k, a:h.a, porId:h.porId, por:h.por, ts:ms(h.ts)>ms(agora) ? agora : h.ts, sup:eu.sup || eu.admin, paraId:h.paraId, para:h.para, motivo:h.motivo});
      if(x.erro) erro = x.erro; else at = x.rec; });
    if(erro) return;
    var dono = donoDaEtapa(at, k), dN = donoDaEtapa(novo, k);
    if(concl){
      if(!dono) erro = "Inicie "+nomeE+" antes de concluir.";
      else if(dono.pausa) erro = "A etapa está pausada. Retome antes de concluir.";
      else { var fim = evs.filter(function(h){ return h.a==="concluiu"; })[0]; if(!fim) erro = "A conclusão chegou sem o registro de quem concluiu. Atualize a tela."; else if(!igual(fim.porId, dono.porId)) erro = (dono.por || "Outra pessoa")+" está com "+nomeE+". Assuma a etapa antes de concluir."; else if(!igual(k==="conf" ? novo.por : novo.bip.porId, fim.porId)) erro = "Quem concluiu não é quem está no registro."; }
    } else if(!fimN && !(fimA && evs.some(function(h){ return h.a==="desfez"; })) && String((dono || {}).porId)!==String((dN || {}).porId) && !(fimA && !dN) && !(!dN && evs.some(function(h){ return h.a==="desfez"; }))) erro = dA ? (dA.por || "Outra pessoa")+" está com "+nomeE+". A troca precisa ser feita pelo botão Transferir ou Assumir." : "O início d"+nomeE+" chegou sem registro. Atualize a tela.";
  });
  if(erro) return {ok:false, motivo:erro};
  var dC = donoDaEtapa(antes, "conf");
  if(dC && !dC.pausa && !igual(dC.porId, eu.porId) && !(eu.sup || eu.admin) && !novos.length && (txt(antes.condAss)!==txt(novo.condAss) || txt(antes.condNums)!==txt(novo.condNums))) return {ok:false, motivo:(dC.por || "Outra pessoa")+" está conferindo este acerto."};
  // checagem de peça: cada marca nova precisa ser de quem está com a bipagem (ou a supervisão)
  var cA = antes.checks || {}, cN = novo.checks || {}, mudou = Object.keys(cN).some(function(c){ return !cA[c]; }) || Object.keys(cA).some(function(c){ return !cN[c]; });
  if(mudou && !(eu.sup || eu.admin)){ var dB = donoDaEtapa(antes, "bip") || donoDaEtapa(novo, "bip"); if(dB && !igual(dB.porId, eu.porId)) return {ok:false, motivo:(dB.por || "Outra pessoa")+" está conferindo as peças."}; }
  // o que a sincronização e o servidor gravam nunca some por uma gravação da tela
  // e a tela nunca cria nem altera esses carimbos: vale sempre o que está guardado
  var rec = novo, muda = function(c, v){ if(rec===novo) rec = Object.assign({}, novo); if(v===undefined) delete rec[c]; else rec[c] = v; };
  SO_SERVIDOR.forEach(function(c){ if(txt(antes[c])!==txt(novo[c])) muda(c, antes[c]); });
  // relógio do computador errado: o "último registro" e os eventos novos ficam com a hora do servidor (senão a etapa parece parada, ou nunca para)
  var torto = function(t){ return Math.abs(ms(t)-ms(agora))>FOLGA_MS; };
  ["conf", "bip"].forEach(function(k){ var pA = (antes.posse || {})[k], pN = (rec.posse || {})[k]; if(pN && (!pA || pA.ult!==pN.ult) && torto(pN.ult)){ var ps = Object.assign({}, rec.posse); ps[k] = Object.assign({}, pN, {ult:agora}); muda("posse", ps); } });
  if(novos.some(function(h){ return torto(h.ts) || (eu.admin && !igual(h.porId, eu.porId)); })) muda("hist", (rec.hist || []).map(function(h){ if(idsA[h.id]) return h; var o = h; if(torto(h.ts)) o = Object.assign({}, o, {ts:agora, tsTela:h.ts}); if(eu.admin && !igual(h.porId, eu.porId)) o = Object.assign({}, o, {via:eu.nome || String(eu.porId)}); return o; }));   // "Atuar como" da direção: fica escrito quem registrou de verdade
  return {ok:true, rec:rec, concluiuConf:!!novo.ok && !antes.ok, concluiuBip:!!novo.bip && !antes.bip, concluiuPecas:!!novo.pecasFim && !antes.pecasFim};
}

// ---------- 4) CHECKLIST DAS PEÇAS ----------
// Estados de cada unidade: "aguardando" | "manual" | "devmaster" | "divergente" | "nao-localizada"
export var EST_PECA = {aguardando:"Aguardando", manual:"Conferida", devmaster:"Confirmada na DevMaster", divergente:"Divergente", "nao-localizada":"Não localizada"};
var TES_BRINDE = {S009:1, S503:1};
var KC = function(c){ return String(c||"").trim().toUpperCase(); };
export function chaveCheck(aba, codigo, n){ return aba+"|"+KC(codigo)+"|"+n; }
// p = {r, rec, vendidas, retornadas (saídas de domain/pecas-vendidas.js), brindes:[{codigo,valor,origem,cat}], prox:[{codigo, valor}], ev, conc}
// ev = {venda:{situacao, itens:[{codigo,qtd,tes}]}|null, ret:[{codigo,qtd}]} lidos da DevMaster (rota /consolidado/evidencias) ou null
// Cada unidade da DevMaster só confirma UMA unidade do acerto (pool): a mesma peça física nunca conta duas vezes. Próximo mês é parte das retornadas e tem conta própria, fora do total.
export function checklistPecas(p){
  var r = p.r || {}, rec = p.rec || {}, checks = rec.checks || {}, velho = Object.assign({}, rec.pecasOk || {}), ev = p.ev || null, temVenda = !!(ev && ev.venda && ev.venda.situacao!=="C"), temRet = !!(ev && ev.ret && ev.ret.length);
  var pv = {}, pb = {}, pr = {}, soma = function(m, c, q){ c = KC(c); m[c] = (m[c]||0)+(Number(q)||0); };
  if(temVenda) (ev.venda.itens||[]).forEach(function(i){ soma(TES_BRINDE[i.tes] ? pb : pv, i.codigo, i.qtd); });
  if(temRet) ev.ret.forEach(function(i){ soma(pr, i.codigo, i.qtd); });
  // sem a venda ainda (o faturamento vem depois): com o retorno COMPROVADO, o que saiu e não voltou é prova de peça vendida. Assim quem bipa termina a parte dela sem esperar o faturamento.
  var naoVoltou = !temVenda && temRet && !!(ev.cond && ev.cond.length) && !!(p.conc && p.conc.ret && p.conc.ret.estado==="comprovado");
  if(naoVoltou){ ev.cond.forEach(function(i){ soma(pv, i.codigo, i.qtd); }); Object.keys(pr).forEach(function(c){ if(pv[c]!=null) pv[c] = Math.max(0, pv[c]-pr[c]); }); }
  var provaV = temVenda || naoVoltou;
  var tira = function(m, c){ c = KC(c); if(m[c]>=1){ m[c] -= 1; return true; } return false; };
  var cont = {}, unidade = function(aba, i, provas, semProva){
    var kc = aba+"|"+KC(i.codigo), n = cont[kc] = (cont[kc]||0)+1, ch = chaveCheck(aba, i.codigo, n), man = checks[ch] || null;
    if(!man && (aba==="brindes" || aba==="prox") && velho[i.codigo]){ man = {por:"", antigo:true}; velho[i.codigo] = false; }   // marca antiga valia para o código inteiro: conta UMA unidade
    var dm = provas.some(function(m){ return tira(m, i.codigo); });
    return Object.assign({}, i, {ch:ch, n:n, est:dm ? "devmaster" : man ? "manual" : semProva, man:man, dm:dm}); };
  var abre = function(linhas){ var o = []; (linhas||[]).forEach(function(l){ for(var q=0;q<(l.qtd||1);q++) o.push({codigo:l.codigo, valor:l.valor, desc:l.desc}); }); return o; };
  var V = p.vendidas || {}, R = p.retornadas || {}, abas = {};
  var fecha = function(k, itens, o){ var c = {aguardando:0, manual:0, devmaster:0, divergente:0, "nao-localizada":0}; itens.forEach(function(i){ c[i.est]++; });
    var esp = o && o.esperado!=null ? o.esperado : itens.length, ok = o && o.conferido!=null ? o.conferido : c.manual+c.devmaster, ruim = c.divergente+c["nao-localizada"];
    abas[k] = Object.assign({k:k, itens:itens, esperado:esp, conferido:ok, cont:c, falta:Math.max(0, esp-ok), ruim:ruim, est:esp===0 ? "na" : ok>=esp ? "ok" : ruim ? "divergente" : "aguardando", valor:Math.round(itens.reduce(function(t, i){ return t+(Number(i.valor)||0); }, 0)*100)/100}, o && o.extra); };
  // brindes primeiro nos itens de TES de brinde; depois as vendidas; o que sobrar de venda ainda pode provar um brinde
  var br = (p.brindes||[]).map(function(b){ return unidade("brindes", {codigo:b.codigo, valor:b.valor, cat:b.cat, origem:b.origem}, [pb], "aguardando"); });
  // 23/12/2026 (medido em acertos reais): o brinde do kit antigo é bipado junto com as peças que voltaram. É UMA peça física: sai da lista de retornadas (ou, se não estiver lá, da de vendidas) e conta só em Brindes.
  var listaV = V.estado==="ok" ? abre((V.linhas||[]).concat(V.materiaisLinhas||[])) : null, listaR = R.estado==="ok" ? abre(R.linhas) : null;
  var tiraDe = function(l, c){ if(!l) return false; for(var q=0;q<l.length;q++) if(KC(l[q].codigo)===KC(c)){ l.splice(q, 1); return true; } return false; };
  br.forEach(function(b){ if(b.origem==="antiga" || (b.origem!=="nova" && b.est==="devmaster")) tiraDe(listaR, b.codigo) || tiraDe(listaV, b.codigo); });
  var vend = listaV ? listaV.map(function(i){ return unidade("vendidas", i, [pv], provaV ? "nao-localizada" : "aguardando"); }) : null;
  br = br.map(function(b){ if(b.est!=="aguardando") return b; return temVenda && tira(pv, b.codigo) ? Object.assign({}, b, {est:"devmaster", dm:true}) : temVenda && b.origem!=="nova" ? Object.assign({}, b, {est:"nao-localizada"}) : b; });
  var ret = listaR ? listaR.map(function(i){ return unidade("retornadas", i, [pr], temRet ? "nao-localizada" : "aguardando"); }) : null;
  // onde a DevMaster registra a peça que não bateu: diz à funcionária o que corrigir
  var ondeEsta = function(l, provas){ (l||[]).forEach(function(i){ if(i.est==="nao-localizada") provas.some(function(x){ if(tira(x[0], i.codigo)){ i.nota = x[1]; return true; } return false; }); }); };
  ondeEsta(vend, [[pr, "A DevMaster registra que esta peça voltou"], [pb, "A DevMaster registra esta peça como brinde"]]); if(temVenda) ondeEsta(ret, [[pv, "A DevMaster registra esta peça como vendida"], [pb, "A DevMaster registra esta peça como brinde"]]); ondeEsta(br, [[pr, "A DevMaster registra que este brinde voltou"]]);
  if(vend) fecha("vendidas", vend);
  else { var n0 = Number(V.pecas!=null ? V.pecas : r.pecasVendidas)||0, qv = Object.keys(pv).reduce(function(t, c){ return t+Math.max(0, pv[c]); }, 0); fecha("vendidas", [], {esperado:n0, conferido:provaV ? Math.min(n0, qv) : 0, extra:{semLista:true}}); }
  if(ret) fecha("retornadas", ret);
  else { var n1 = Number(r.pecasADevolver)||0, qr = Object.keys(pr).reduce(function(t, c){ return t+Math.max(0, pr[c]); }, 0); fecha("retornadas", [], {esperado:n1, conferido:Math.min(n1, qr), extra:{semLista:true}}); }
  fecha("trocas", ((r.trocas)||[]).map(function(t){ return unidade("trocas", {codigo:t.antigaCod || t.novaCod, valor:t.antigaValor, nova:t.novaCod, novaValor:t.novaValor, tipo:t.tipo}, [], "aguardando"); }));
  fecha("brindes", br);
  var cx = (p.conc && p.conc.prox) || null, certa = !!cx && cx.estado==="localizada", faltaP = {}, d0 = cx && cx.candidatas && cx.candidatas[0]; (d0 && d0.faltam || []).forEach(function(c){ soma(faltaP, c, 1); });
  fecha("prox", (p.prox||[]).map(function(x){ var u = unidade("prox", x, [], "aguardando"); if(certa) return Object.assign(u, {est:"devmaster", dm:true}); if(tira(faltaP, x.codigo)) return Object.assign(u, {est:"divergente"}); return u; }));
  // garantia = só o valor do crédito (a lista de peças não tem fonte): informa, não vira peça a conferir
  abas.garantias = {k:"garantias", itens:[], esperado:0, conferido:0, cont:{}, falta:0, ruim:0, est:(r.garantia||0)>0 ? "valor" : "na", valor:r.garantia||0};
  var tot = ["vendidas","retornadas","trocas","brindes"].reduce(function(o, k){ var a = abas[k]; o.esperado += a.esperado; o.conferido += a.conferido; o.ruim += a.ruim; return o; }, {esperado:0, conferido:0, ruim:0});
  tot.falta = Math.max(0, tot.esperado-tot.conferido); tot.devmaster = ["vendidas","retornadas","trocas","brindes"].reduce(function(t, k){ return t+(abas[k].semLista ? abas[k].conferido : abas[k].cont.devmaster); }, 0); tot.manual = tot.conferido-tot.devmaster;
  return {abas:abas, total:tot, temVenda:temVenda, temRet:temRet, naoVoltou:naoVoltou, semDm:!ev};
}
// Terminar a conferência das peças: nada aguardando; peça que não apareceu precisa de uma diferença registrada (recebimento.dif)
export function podeFecharPecas(ck, rec){
  if(!ck) return {ok:false, motivo:"As peças ainda não carregaram"};
  if(rec && rec.pecasFim) return {ok:false, motivo:"A conferência das peças já terminou", feito:true};
  var t = ck.total, agu = t.esperado-t.conferido-t.ruim, difs = ((rec && rec.dif)||[]).length;
  if(agu>0) return {ok:false, motivo:agu===1 ? "Falta conferir 1 peça" : "Falta conferir "+agu+" peças"};
  if(t.ruim>difs) return {ok:false, motivo:(t.ruim===1 ? "1 peça não foi localizada" : t.ruim+" peças não foram localizadas")+". Registre em Diferenças"};
  return {ok:true, motivo:""};
}

// ---------- 5) FLUXO (o que a ficha e a tabela mostram) ----------
// est: "feito" | "andamento" | "pausada" | "pendente" (já pode ser feita) | "espera" (depende de outra) | "na" (não se aplica) | "divergente"
// com = {estado, txt} já calculado pela tela (motor oficial de Comissões), só para quem pode ver
export function fluxoDoAcerto(r, conc, opc){
  opc = opc || {}; var rec = (r && r.recebimento) || {}, op = etapaOperacional(r, conc), hist = rec.hist || [], fat = conc && conc.fat, e = [], dA = r.data ? r.data+"T"+(String(r.hora||"12:00").slice(0,5))+":00" : null;
  var ult = function(k, a){ var l = hist.filter(function(h){ return h.k===k && h.a===a; }); return l[l.length-1] || null; };
  var poe = function(k, o){ e.push(Object.assign({k:k, t:NOMES[k], setor:SETOR[k], est:"pendente", quem:"", ini:null, fim:null, origem:"", nota:""}, o)); };
  poe("acerto", {est:"feito", quem:r.rep||"", ini:dA, fim:dA, origem:"manual"});
  var fimConf = rec.ok ? (rec.fimTs || rec.em) : null, rc = rec.receb || (rec.inicioTs ? {ts:rec.inicioTs, por:rec.quem, auto:true} : null), temRet = op.retorno.feito;
  poe("receb", rc ? {est:"feito", quem:rc.por||"", fim:rc.ts, ini:rc.ts, origem:rc.auto ? "automatica" : "manual", nota:rc.auto ? "Registrado ao iniciar a conferência" : ""} : op.conferido ? {est:"feito", fim:fimConf, origem:"automatica"} : temRet ? {est:"feito", origem:"automatica", fim:op.retorno.data || null, nota:"O kit voltou: retorno registrado na DevMaster"} : {est:"pendente"});
  var dc = donoDaEtapa(rec, "conf");
  poe("conf", op.conferido ? {est:"feito", quem:rec.quem||"", ini:rec.inicioTs||null, fim:fimConf, origem:rec.ok ? "manual" : "automatica", nota:rec.ok ? "" : "Regularização histórica"} : dc ? {est:dc.pausa ? "pausada" : "andamento", quem:dc.por||"", ini:rec.inicioTs, ult:dc.ult} : {est:"pendente"});
  var db = donoDaEtapa(rec, "bip"), iniB = ult("bip", "iniciou");
  poe("bip", rec.bip ? {est:"feito", quem:rec.bip.por||"", ini:iniB ? iniB.ts : null, fim:rec.bip.ts, origem:"manual"} : temRet ? {est:"feito", quem:op.retorno.por||"", fim:op.retorno.data||null, origem:"automatica", nota:db || iniB ? "Retorno comprovado na DevMaster" : "Retorno realizado na DevMaster sem início registrado no Admin."} : db ? {est:db.pausa ? "pausada" : "andamento", quem:db.por||"", ini:db.desde, ult:db.ult} : {est:op.conferido ? "pendente" : "espera", nota:op.conferido ? "" : "Espera a conferência"});
  if(rec.retDm && conc && conc.ret && (conc.ret.estado==="nao" || conc.ret.estado==="parcial") && !rec.bip) Object.assign(e[e.length-1], {est:"divergente", nota:"O retorno reconhecido foi desfeito na DevMaster"});
  var recente = String(r.data||"")>=PECAS_DESDE, checou = Object.keys(rec.checks||{}).length>0 || Object.keys(rec.pecasOk||{}).some(function(c){ return rec.pecasOk[c]; });
  // estorno (23/12/2026): as peças foram fechadas com prova da DevMaster e o retorno foi desfeito lá depois. A conferência antiga fica registrada, mas a etapa volta a ficar aberta. DevMaster fora do ar não muda nada.
  var pecasEst = rec.pecasFim && rec.pecasFim.resumo && Number(rec.pecasFim.resumo.devmaster)>0 && !rec.bip && conc && conc.ret && conc.ret.estado==="nao";
  poe("pecas", pecasEst ? {est:"divergente", quem:rec.pecasFim.por||"", fim:rec.pecasFim.ts, origem:"manual", nota:"O retorno foi desfeito na DevMaster depois da conferência das peças. Confira de novo."} : rec.pecasFim ? {est:"feito", quem:rec.pecasFim.por||"", fim:rec.pecasFim.ts, origem:"manual"} : checou ? {est:"andamento", quem:db ? db.por : ""} : {est:recente ? (op.conferido || temRet ? "pendente" : "espera") : "na", nota:recente ? "" : "Sem registro por peça nesta data"});
  var pm = op.proxMes;
  poe("prox", !pm.aplica ? {est:"na"} : pm.ok ? {est:"feito", fim:(rec.condNova && rec.condNova.em) || (conc && conc.prox && conc.prox.data) || null, origem:rec.condNova && rec.condNova.numero ? "manual" : "automatica", quem:"", nota:pm.numero ? "Condicional "+pm.numero : "Anterior à conciliação"} : {est:["divergente","duplicidade","distribuida","incerta"].indexOf(pm.estado)>=0 ? "divergente" : temRet ? "pendente" : "espera", nota:rec.proxPend ? "Justificado: "+rec.proxPend.motivo : temRet ? "Falta a condicional nova" : "Espera o retorno"});
  var semVenda = !(Number(r.pecasVendidas)>0) && !(Number(r.vendaBruta)>0) && !(fat && fat.estado==="faturado");
  poe("fat", op.faturado ? {est:"feito", quem:(rec.fat && rec.fat.por) || (rec.fatDm && rec.fatDm.por) || (fat && fat.por) || "", fim:(rec.fat && rec.fat.ts) || (fat && fat.data) || (rec.fatDm && rec.fatDm.data) || null, origem:rec.fat ? "manual" : "automatica", nota:fat && fat.venda ? "Venda "+fat.venda+(fat.doc ? " · "+fat.doc : "") : ""} : semVenda ? {est:"na", nota:"Sem peça vendida"} : fat && (fat.estado==="estornado" || fat.estado==="varias" || fat.estado==="divergente" || fat.estado==="cancelado") ? {est:"divergente", nota:(fat.motivos||[]).join(" ")} : {est:temRet ? "pendente" : "espera", nota:fat && fat.estado==="aberto" ? "Venda "+fat.venda+" aberta na DevMaster" : temRet ? "" : "Espera o retorno"});
  poe("fin", temFin(r.fin) ? (function(){ var l = Object.keys(r.fin).map(function(k){ return r.fin[k]; }).filter(Boolean), n = (r.pagamentos||[]).length, f = l[l.length-1] || {}; return l.length>=n ? {est:"feito", quem:f.por||f.quem||"", fim:f.ts||null, origem:f.auto ? "automatica" : "manual"} : {est:"andamento", nota:l.length+" de "+n+" pagamentos"}; })() : (r.pagamentos||[]).length ? {est:"pendente"} : {est:"na", nota:"Sem pagamento"});
  if(opc.com) poe("com", opc.com);
  // ---- pendências e quem age agora
  var de = function(k){ return e.filter(function(x){ return x.k===k; })[0]; }, aberta = function(x){ return x && ["feito","na"].indexOf(x.est)<0; }, pend = [];
  var fimDoAcerto = !!rec.encDm;
  if(!fimDoAcerto){
    if(aberta(de("conf"))) pend.push({k:"conf", txt:op.faturado ? "Faturado na DevMaster com conferência pendente." : "Falta a conferência do Agendamento."});
    if(aberta(de("bip"))) pend.push({k:"bip", txt:de("bip").est==="divergente" ? de("bip").nota : "Falta a bipagem do retorno."});
    if(aberta(de("pecas")) && recente) pend.push({k:"pecas", txt:de("pecas").est==="divergente" ? de("pecas").nota : op.faturado ? "Faturado na DevMaster com conferência de peças pendente." : "Falta a conferência das peças."});
    if(aberta(de("prox"))) pend.push({k:"prox", txt:"Próximo mês: "+(de("prox").est==="divergente" ? "condicional divergente." : temRet ? "falta a condicional nova." : "espera o retorno.")});
    if(aberta(de("fat"))) pend.push({k:"fat", txt:de("fat").nota && de("fat").est!=="espera" ? de("fat").nota : "Falta o faturamento."});
  }
  var info = []; if(de("bip").nota) info.push(de("bip").nota); if(fat && fat.avisos) fat.avisos.forEach(function(a){ info.push(a); });
  if(temFin(r.fin) && !op.faturado && fat && ["nao","aberto","cancelado"].indexOf(fat.estado)>=0 && !semVenda) info.push("Pagamento conciliado, mas a venda não está faturada na DevMaster.");
  var ordem = ["conf","bip","prox","pecas","fat"], prox = ordem.map(de).filter(function(x){ return aberta(x) && x.est!=="espera" && pend.some(function(p){ return p.k===x.k; }); })[0] || null;
  var ts = []; e.forEach(function(x){ if(x.fim) ts.push(ms(x.fim)); if(x.ini) ts.push(ms(x.ini)); if(x.ult) ts.push(ms(x.ult)); }); hist.forEach(function(h){ ts.push(ms(h.ts)); });
  return {etapas:e, op:op, pend:pend, info:info, agora:prox, paradoDesde:prox && ts.length ? new Date(Math.max.apply(null, ts)).toISOString() : null, semVenda:semVenda};
}
// texto da coluna "Etapa atual": o próximo passo; "mais" = pendências além dele (só o número; a lista fica na dica)
export function etapaDaTabela(f){
  var t = f.op.etapa, mais = f.pend.filter(function(p){ return !f.agora || p.k!==f.agora.k; });
  if(t==="Faturado" && f.pend.length){ var p0 = f.agora || {k:f.pend[0].k}; t = "Faturado, falta "+(p0.k==="conf" ? "conferência" : p0.k==="prox" ? "condicional nova" : p0.k==="pecas" ? "conferir peças" : p0.k==="bip" ? "bipagem" : "etapa"); }
  else mais = mais.filter(function(p){ return f.etapas.some(function(x){ return x.k===p.k && x.est!=="espera" && x.est!=="pendente"; }); });
  return {txt:t, mais:mais.map(function(p){ return p.txt; })};
}
export function duracaoTxt(ini, fim){ var m = Math.max(0, Math.round((ms(fim)-ms(ini))/60000)); return !ini || !fim ? "" : m>=1440 ? Math.floor(m/1440)+"d "+Math.floor(m%1440/60)+"h" : m>=60 ? Math.floor(m/60)+"h"+String(m%60).padStart(2,"0") : m+" min"; }
export { COBERTURA_DESDE };
