// Sorelly Admin · kits novos Curitiba — domain/indicadores.js
// UMA FONTE só para os números do topo de Kits novos (30/11/2026, pedido do Marcus: "74 entregues no mês contra 214 entregues em novembro").
// Antes: "Entregues no mês" contava pelo mês do CADASTRO (74) e o resumo do ano pela data da ENTREGA (214); "Por etapa" não tinha a linha Cadastrada
// (182 atrasados antes da entrega contra 152 nas etapas). Agora cada indicador tem uma definição escrita aqui e todo bloco usa estas funções.
// Funções puras (sem tela, sem relógio escondido): quem chama passa "hoje" (AAAA-MM-DD) e o cfg.
import { aberto, atrasado, condicionalAtrasada, entregou, seguro } from "@/apps/kits-novos/domain/etapas";

var DIA = 86400000;
var tsDe = function(iso){ return iso ? new Date(String(iso).slice(0, 10)+"T12:00:00Z").getTime() : null; };
var diasEntre = function(a, b){ return (a && b) ? Math.round((tsDe(b)-tsDe(a))/DIA) : null; };
var noMes = function(iso, ym){ return !!iso && String(iso).slice(0, 7)===ym; };
var mediana = function(v){ if(!v.length) return null; var o = v.slice().sort(function(a, b){ return a-b; }); return o[Math.floor((o.length-1)/2)]; };

// Dia para o qual o kit foi pedido = "Retirada na empresa" (campo retirada, texto da Michele: "26/11 AS 09:00", "26/11/2026"). O ano vem do ano da solicitação (ou do cadastro).
// Sem dia legível (vazio, "em contato", "verificar"...) devolve "": o kit aparece na linha "Sem dia de retirada", nunca é chutado.
function diaDaRetirada(c){
  var m = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(String(c && c.retirada || "")); if(!m) return "";
  var ano = m[3] ? (m[3].length===2 ? "20"+m[3] : m[3]) : String(c.sol || c.cad || "").slice(0, 4); if(!/^\d{4}$/.test(ano)) return "";
  var mm = +m[2], dd = +m[1]; if(mm<1 || mm>12 || dd<1 || dd>31) return "";
  return ano+"-"+String(mm).padStart(2, "0")+"-"+String(dd).padStart(2, "0");
}
var solicitado = function(c){ return !!c.sol && c.st!=="cadastrada" && c.st!=="liberado" && c.st!=="cancelado"; };

// ── A · Indicadores do mês (ym = "AAAA-MM") ────────────────────────────────────────────────────────────────────────────
// Cada item devolve {n, ids}: ids abre os kits ao clicar.
function indicadoresDoMes(ds, ym, cfg){
  var ids = function(l){ return l.map(function(c){ return String(c.id); }); };
  var item = function(l){ return {n:l.length, ids:ids(l)}; };
  var cadastros = ds.filter(function(c){ return noMes(c.cad, ym); });
  var liberados = ds.filter(function(c){ return noMes(c.lib, ym); });
  var solicitados = ds.filter(function(c){ return noMes(c.sol, ym); });
  var entregues = ds.filter(function(c){ return entregou(c) && noMes(c.ret, ym); });                // pela DATA DA ENTREGA
  var cancelados = ds.filter(function(c){ return c.st==="cancelado" && noMes(c.ret || c.cad, ym); });   // no cancelamento o sistema grava a data em ret
  var andamento = ds.filter(function(c){ return aberto(c) && c.st!=="entregue"; });                      // antes da entrega, hoje (não depende do mês)
  var coorte = cadastros.filter(entregou);                                                              // dos cadastrados no mês, quantos já receberam o kit
  var tempos = [], fora = 0;
  entregues.forEach(function(c){ var t = diasEntre(c.cad, c.ret); if(t===null || t<0){ fora++; return; } tempos.push(t); });
  var dentro = tempos.filter(function(t){ return t<=cfg.metaDias; }).length;
  return {
    cadastros:item(cadastros), liberados:item(liberados), solicitados:item(solicitados), entregues:item(entregues), cancelados:item(cancelados), andamento:item(andamento),
    conversao:{pct:cadastros.length ? coorte.length/cadastros.length*100 : null, n:coorte.length, de:cadastros.length, ids:ids(coorte)},
    meta:{pct:tempos.length ? dentro/tempos.length*100 : null, dentro:dentro, de:tempos.length, semData:fora, dias:cfg.metaDias},
    mediana:{dias:mediana(tempos), de:tempos.length}
  };
}

// ── C · Controle operacional: UMA linha por etapa, e a soma fecha com o total em aberto ───────────────────────────────────
var RESP = {cadastrada:"Cadastro", liberado:"Michele (solicitar)", solicitado:"Montagem (bipar)", bipado:"Representante (entregar)", entregue:"Agendamento (condicional)"};
var NOME = {cadastrada:"Cadastrada", liberado:"Liberado", solicitado:"Solicitado", bipado:"Bipado", entregue:"Entregue · falta a condicional"};
function controleOperacional(ds, cfg){
  var linhas = ["cadastrada", "liberado", "solicitado", "bipado"].map(function(k){
    var l = ds.filter(function(c){ return c.st===k && aberto(c) && !seguro(c); }), at = l.filter(function(c){ return atrasado(c, cfg); });
    var maior = 0; at.forEach(function(c){ var d = diasEntre(c[{cadastrada:"cad", liberado:"lib", solicitado:"sol", bipado:"bip", entregue:"ret"}[k]] || c.cad, new Date().toISOString().slice(0, 10)); if(d>maior) maior = d; });
    return {k:k, nome:NOME[k], resp:RESP[k], n:l.length, at:at.length, ids:l.map(function(c){ return String(c.id); }), idsAt:at.map(function(c){ return String(c.id); }), prazo:cfg.prazos[k] || 0, maisAntigo:maior};
  });
  var parados = ds.filter(seguro);   // Aguardando peça: parado de propósito, fora das etapas e fora dos atrasados
  var total = linhas.reduce(function(t, l){ return {n:t.n+l.n, at:t.at+l.at}; }, {n:parados.length, at:0});
  // Kit já entregue (falta só a condicional voltar) fica FORA do total em aberto e dos atrasados: acompanhamento à parte (01/12/2026)
  var cond = ds.filter(function(c){ return c.st==="entregue"; }), condAt = cond.filter(function(c){ return condicionalAtrasada(c, cfg); }), idsDe = function(l){ return l.map(function(c){ return String(c.id); }); };
  return {condicional:{n:cond.length, at:condAt.length, ids:idsDe(cond), idsAt:idsDe(condAt)}, linhas:linhas, parados:{n:parados.length, ids:parados.map(function(c){ return String(c.id); })}, total:total};
}

// ── B · Programação diária por dia de RETIRADA (o dia para o qual o kit foi pedido) ───────────────────────────────────────
// registrados = quantos pedidos foram REGISTRADOS naquele dia (data da solicitação, campo sol): é outra data, mostrada à parte.
function programacaoDiaria(ds, de, ate, hoje){
  var dias = {}, semDia = [], reg = {};
  var linha = function(d){ return dias[d] || (dias[d] = {dia:d, pedidos:[], prep:[], bipados:[], entregues:[], pendentes:[], atrasados:[], registrados:[]}); };
  ds.forEach(function(c){
    if(!solicitado(c) && !entregou(c)) return;
    if(c.sol && c.sol>=de && c.sol<=ate) linha(c.sol).registrados.push(String(c.id));
    var d = diaDaRetirada(c);
    if(!d){ if(aberto(c) && c.st!=="entregue" && solicitado(c)) semDia.push(String(c.id)); return; }
    if(d<de || d>ate) return;
    var l = linha(d), id = String(c.id);
    l.pedidos.push(id);
    if(entregou(c) || c.st==="entregue") l.entregues.push(id);
    else { l.pendentes.push(id); if(c.st==="bipado") l.bipados.push(id); else l.prep.push(id); if(d<hoje) l.atrasados.push(id); }
  });
  var out = Object.keys(dias).sort().map(function(d){ return dias[d]; });
  return {linhas:out, semDia:semDia, totalPedidos:out.reduce(function(t, l){ return t+l.pedidos.length; }, 0)};
}

// ── D · Desempenho por representante (kits que passaram por ela; só quem tem kit direcionado) ─────────────────────────────
function desempenhoPorRep(ds, cfg){
  var por = {};
  ds.forEach(function(c){
    var recs = (c.recs || []).map(function(r){ return r.rep; });
    var nomes = {}; if(c.rep) nomes[c.rep] = 1; recs.forEach(function(r){ if(r) nomes[r] = 1; });
    Object.keys(nomes).forEach(function(rep){
      if(/^Sorelly/.test(rep)) return;
      var p = por[rep] || (por[rep] = {rep:rep, dir:[], aguardando:[], agendados:[], entregues:[], recusados:[], atrasados:[], tempos:[]}), id = String(c.id), minha = c.rep===rep;
      var recusou = recs.indexOf(rep)>=0;
      if(recusou) p.recusados.push(id);
      if(!minha) { p.dir.push(id); return; }
      p.dir.push(id);
      if(entregou(c)){ p.entregues.push(id); var t = diasEntre(c.sol, c.ret); if(t!==null && t>=0) p.tempos.push(t); }
      else if(c.st!=="cancelado"){
        if(c.agDia || (c.app && c.app.tipo==="agendado")) p.agendados.push(id); else p.aguardando.push(id);
        if(atrasado(c, cfg)) p.atrasados.push(id);
      }
    });
  });
  return Object.keys(por).map(function(k){ var p = por[k];
    p.conv = p.dir.length ? p.entregues.length/p.dir.length*100 : null;
    p.tempo = p.tempos.length>=3 ? mediana(p.tempos) : null;   // menos de 3 entregas: dado insuficiente
    return p; }).sort(function(a, b){ return b.dir.length-a.dir.length; });
}

// ── Histórico mensal: mês a mês pela data do cadastro (entradas) e pela data da entrega (entregues) ───────────────────────
function historicoAno(ds, ano){
  var ent = [], saiu = [], canc = [], i; for(i = 0; i<12; i++){ ent.push(0); saiu.push(0); canc.push(0); }
  ds.forEach(function(c){
    if(c.cad && c.cad.slice(0, 4)===ano) ent[+c.cad.split("-")[1]-1]++;
    if(entregou(c) && c.ret && c.ret.slice(0, 4)===ano) saiu[+c.ret.split("-")[1]-1]++;
    if(c.st==="cancelado" && (c.ret || c.cad || "").slice(0, 4)===ano) canc[+(c.ret || c.cad).split("-")[1]-1]++;
  });
  return {ent:ent, saiu:saiu, canc:canc};
}

export { diaDaRetirada, indicadoresDoMes, controleOperacional, programacaoDiaria, desempenhoPorRep, historicoAno, diasEntre, mediana };
