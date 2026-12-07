// Sorelly Admin · montagem — domain/validade-conta.js
// VALIDADE DA CONTA TEMPORÁRIA (direção, 07/12/2026). Uma só lógica, usada pelo motor do Direcionar (domain/direcionar-pix.js, que também roda no servidor/robô),
// pela tela Direcionar e por Regras automáticas. Função pura, sem import de tela: testa com datas sintéticas (scripts/testar-validade-conta.mjs).
// Guardado em dp.contasRepExtra[rep]: duracao ("dia8" | "util8" | "fixo"), ateTs (instante do fim, ms) e ate (AAAA-MM-DD, só para exibição e para o formato antigo).
//  · duracao "fixo"  → nunca vence por tempo (é a duração da ESCOLHA; não é o item "Conta fixa" do seletor de contas).
//  · ateTs           → vence quando agora >= ateTs.
//  · só ate (antigo) → vence quando ate < hoje (Brasília). Datas antigas NÃO viram Fixo e continuam valendo como antes.
// Fuso America/Sao_Paulo (sem horário de verão desde 2019: UTC-3). Dia útil = segunda a sexta sem feriado (domain/feriados.js: nacionais, Paraná e Curitiba; o calendário é o da empresa, sem ponto facultativo).
import { feriadosDe } from "@/apps/montagem/domain/feriados";

var TZ = "America/Sao_Paulo", HORA = 8, OFFSET_H = 3;
var DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
var DURACOES = [["dia8", "Próximo dia · 8h"], ["util8", "Próximo dia útil · 8h"], ["fixo", "Fixo"]];

// partes da data e hora em Brasília: {iso:"AAAA-MM-DD", h, min}
function brasilia(ms){
  var p = {}; new Intl.DateTimeFormat("en-CA", {timeZone:TZ, year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23"}).formatToParts(new Date(ms)).forEach(function(x){ p[x.type] = x.value; });
  return {iso:p.year+"-"+p.month+"-"+p.day, h:Number(p.hour), min:Number(p.minute)};
}
var soma = function(iso, n){ var d = new Date(iso+"T12:00:00Z"); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0, 10); };
var diaSemana = function(iso){ return new Date(iso+"T12:00:00Z").getUTCDay(); };
function ehDiaUtil(iso){ var w = diaSemana(iso); return w!==0 && w!==6 && !feriadosDe(iso.slice(0, 4))[iso]; }
function proximoDiaUtil(iso){ var d = soma(iso, 1), guarda = 0; while(!ehDiaUtil(d) && guarda++<30) d = soma(d, 1); return d; }
var instante = function(iso){ var q = iso.split("-").map(Number); return Date.UTC(q[0], q[1]-1, q[2], HORA+OFFSET_H, 0, 0); };

// fim da validade para a escolha feita em `ms`: {ate:"AAAA-MM-DD", ateTs} ou {ate:"", ateTs:0} no Fixo. Sempre o dia SEGUINTE ao da escolha (antes ou depois das 8h).
function calcularValidade(duracao, ms){
  if(duracao==="fixo") return {duracao:"fixo", ate:"", ateTs:0};
  var hoje = brasilia(ms).iso, alvo = duracao==="util8" ? proximoDiaUtil(hoje) : soma(hoje, 1);
  return {duracao:duracao, ate:alvo, ateTs:instante(alvo)};
}
// a conta temporária (extra = dp.contasRepExtra[rep]) já venceu?
function contaTempVenceu(extra, ms){
  var x = extra || {}, agora = ms==null ? Date.now() : ms;
  if(x.duracao==="fixo") return false;
  if(x.ateTs>0) return agora>=x.ateTs;
  return !!x.ate && x.ate<brasilia(agora).iso;
}
// texto do vencimento: "quarta-feira, 09/12, 8h"
function rotuloVence(extra){
  var x = extra || {}; if(x.duracao==="fixo") return "Fixo";
  var iso = x.ate; if(!iso) return "";
  return x.ateTs>0 ? DIAS[diaSemana(iso)]+", "+iso.slice(8, 10)+"/"+iso.slice(5, 7)+", "+HORA+"h" : iso.slice(8, 10)+"/"+iso.slice(5, 7)+"/"+iso.slice(0, 4);
}
// qual item do menu está marcado (formato antigo sem duracao = nenhum, para não reinterpretar a data)
var duracaoDe = function(extra){ var x = extra || {}; return x.duracao || ""; };

// Texto curto da validade para a célula: "Amanhã · 8h", "Segunda · 8h", "Hoje · 8h", "Fixo"; data antiga (sem hora): "Até 06/12"
function rotuloCurto(extra, ms){
  var x = extra || {}; if(x.duracao==="fixo") return "Fixo"; if(!x.ate) return "";
  if(!(x.ateTs>0)) return "Até "+x.ate.slice(8, 10)+"/"+x.ate.slice(5, 7);
  var hoje = brasilia(ms==null ? Date.now() : ms).iso, nome = x.ate===hoje ? "Hoje" : x.ate===soma(hoje, 1) ? "Amanhã" : DIAS[diaSemana(x.ate)].split("-")[0];
  return nome.charAt(0).toUpperCase()+nome.slice(1)+" · "+HORA+"h";
}
// CONTA EFETIVA da representante (motor e telas usam esta função): temp = extra.temp {destinoId, conta, duracao, ate, ateTs}.
//  · conta temporária válida → vale ela ("temporaria");
//  · formato antigo (data/duração no próprio registro da conta marcada) vencido → {id:"", vencida:true} (cai na maquininha/link, como sempre foi);
//  · senão → a conta fixa (contasRep[rep], derivada da maquininha/link ou manual).
function resolverContaRep(idFixa, extra, ms){
  var x = extra || {}, t = x.temp;
  if(t && t.destinoId && !contaTempVenceu(t, ms)) return {id:t.destinoId, conta:t.conta || "", origem:"temporaria", vencida:false};
  if((x.ate || x.duracao) && contaTempVenceu(x, ms)) return {id:"", conta:"", origem:"", vencida:true};
  return {id:idFixa || "", conta:x.conta || "", origem:idFixa ? "fixa" : "", vencida:false};
}
export { rotuloCurto, resolverContaRep, DURACOES, brasilia, ehDiaUtil, proximoDiaUtil, calcularValidade, contaTempVenceu, rotuloVence, duracaoDe };
