// Sorelly Admin · kits novos Curitiba — components/kpis.js
// TOPO DE KITS NOVOS (30/11/2026, pedido do Marcus): operação atual primeiro (A indicadores do mês, C controle por etapa, B programação por dia, D desempenho por representante)
// e o histórico mensal e anual num bloco recolhido. Todo número vem de domain/indicadores.js (uma definição por indicador). Clicar numa quantidade abre os kits na planilha.
// Continua sendo BlocoResumo (bloco com lista escrita, exceção aprovada em 02/11/2026): nada de faixa de números.
import { BlocoResumo } from "@/apps/montagem/components/bloco-resumo";
import { controleOperacional, desempenhoPorRep, historicoAno, indicadoresDoMes, programacaoDiaria } from "@/apps/kits-novos/domain/indicadores";
import { hojeISO } from "@/apps/kits-novos/lib/datas";
import { N1 } from "@/apps/kits-novos/lib/format";
import { use } from "@/apps/kits-novos/state/context";
import { e } from "@/shared/react";

// Número clicável: abre os kits dele na planilha (filtro ids; os outros filtros saem para o número bater com o que foi clicado).
var LIMPA = {busca:"", st:"", reg:"", rep:"", cid:"", mes:"", ent:"", so:"", ano:""};
function Num(p){
  var d = use().dispatch, n = p.ids ? p.ids.length : 0;
  if(!n) return e("span",{className:"tabular-nums"}, String(p.n===undefined ? 0 : p.n));
  return e("button",{type:"button", title:"Abrir os "+n+" kits na planilha", className:"font-semibold tabular-nums underline decoration-white/40 underline-offset-2", style:p.cor ? {color:p.cor} : undefined,
    onClick:function(){ d({type:"FILTRO", f:Object.assign({}, LIMPA, {ids:p.ids, idsRot:p.rot || ""})}); d({type:"MODO", modo:"planilha"}); setTimeout(function(){ var el = document.getElementById("kn-lista"); if(el && el.scrollIntoView) el.scrollIntoView({block:"start"}); }, 60); }}, String(n));
}
var diaDoMes = function(iso){ var p = String(iso).split("-"); return p[2]+"/"+p[1]; };
var RUIM = "#F87171", OK = "#4ADE80";

// A · INDICADORES DO MÊS. Definições (iguais em todo o sistema): Cadastros = data do cadastro no mês · Liberados/Solicitados = data da etapa no mês · Entregues = data da ENTREGA no mês (kit que saiu de vez, devolvido, também conta)
// · Cancelados = data do cancelamento no mês · Em andamento = kits antes da entrega hoje · Conversão = cadastros do mês que já receberam o kit ÷ cadastros do mês
// · Meta = entregas do mês com cadastro até a entrega dentro da meta ÷ entregas do mês · Mediana = dias do cadastro à entrega nas entregas do mês.
function KPIsDetalhe(){
  var s = use().state, ym = hojeISO().slice(0, 7), r = indicadoresDoMes(s.dados, ym, s.cfg), rot = function(t){ return t+" · "+ym.split("-").reverse().join("/"); };
  var pc = function(v){ return v===null ? "—" : N1(v)+"%"; };
  return e(BlocoResumo,{t:"Indicadores do mês · "+ym.split("-").reverse().join("/"), azul:true, compacto:true, cab:["Indicador", "Quantidade", "Base"], linhas:[
    {r:"Cadastros recebidos", v:e(Num,{ids:r.cadastros.ids, n:r.cadastros.n, rot:rot("Cadastros")}), p:"data do cadastro"},
    {r:"Kits liberados", v:e(Num,{ids:r.liberados.ids, n:r.liberados.n, rot:rot("Liberados")}), p:"data da liberação"},
    {r:"Kits solicitados", v:e(Num,{ids:r.solicitados.ids, n:r.solicitados.n, rot:rot("Solicitados")}), p:"data da solicitação"},
    {r:"Kits entregues", v:e(Num,{ids:r.entregues.ids, n:r.entregues.n, cor:OK, rot:rot("Entregues")}), p:"data da entrega"},
    {r:"Kits cancelados", v:e(Num,{ids:r.cancelados.ids, n:r.cancelados.n, rot:rot("Cancelados")}), p:"data do cancelamento"},
    {r:"Kits em andamento", v:e(Num,{ids:r.andamento.ids, n:r.andamento.n, rot:"Em andamento"}), p:"antes da entrega, hoje", total:true},
    {r:"Taxa de conversão", v:pc(r.conversao.pct), p:r.conversao.n+" de "+r.conversao.de+" cadastros"},
    {r:"Entregas em "+s.cfg.metaDias+" dias", v:pc(r.meta.pct), p:r.meta.dentro+" de "+r.meta.de+(r.meta.semData ? " ("+r.meta.semData+" sem data válida)" : ""), cor:r.meta.pct===null ? undefined : r.meta.pct>=70 ? "ok" : "ruim"},
    {r:"Mediana do cadastro à entrega", v:r.mediana.dias===null ? "—" : r.mediana.dias+(r.mediana.dias===1 ? " dia" : " dias"), p:"em "+r.mediana.de+(r.mediana.de===1 ? " entrega" : " entregas")}]});
}

// TOPO (30/11/2026, pedido do Marcus): três tabelas compactas lado a lado, mesma altura: Resumo do mês · Por etapa (com atrasados) · Programação diária (só dias com kits pedidos, dados reais).
// Conversão, meta e mediana continuam calculadas (KPIsDetalhe, Desempenho e ResumoAno ficam exportados, fora do topo).
function KPIs(){
  var s = use().state, ym = hojeISO().slice(0, 7), r = indicadoresDoMes(s.dados, ym, s.cfg), rot = function(t){ return t+" · "+ym.split("-").reverse().join("/"); };
  var n = function(x, t, cor){ return e(Num,{ids:x.ids, n:x.n, cor:cor, rot:rot(t)}); };
  return e(BlocoResumo,{t:"Resumo do mês · "+ym.split("-").reverse().join("/"), azul:true, minLinhas:7, compacto:true, grade:"grid-cols-[1.6fr_1fr]", negrito:[1], cab:["Indicador", "Kits"], linhas:[
    {c:["Cadastros", n(r.cadastros, "Cadastros")]}, {c:["Liberados", n(r.liberados, "Liberados")]}, {c:["Solicitados", n(r.solicitados, "Solicitados")]}, {c:["Entregues", n(r.entregues, "Entregues", OK)]}, {c:["Cancelados", n(r.cancelados, "Cancelados")]}]});
}

// C · CONTROLE OPERACIONAL: uma linha por etapa; a soma das linhas (mais Aguardando peça) é o Total em aberto e os atrasados somam igual.
function PorEtapa(){
  var s = use().state, c = controleOperacional(s.dados, s.cfg);
  var linhas = c.linhas.map(function(l){ return {c:[l.nome, e(Num,{ids:l.ids, n:l.n, rot:l.nome}), e(Num,{ids:l.idsAt, n:l.at, cor:RUIM, rot:l.nome+" atrasados"})]}; });
  linhas.push({c:["Aguardando peça", e(Num,{ids:c.parados.ids, n:c.parados.n, rot:"Aguardando peça"}), "—"]});
  linhas.push({c:["Total em aberto", String(c.total.n), e("span",{style:{color:c.total.at ? RUIM : undefined}}, String(c.total.at))], total:true});
  linhas.push({c:["Entregue · só a condicional", e(Num,{ids:c.condicional.ids, n:c.condicional.n, rot:"Entregues com condicional pendente"}), e(Num,{ids:c.condicional.idsAt, n:c.condicional.at, cor:RUIM, rot:"Condicional atrasada"})]});
  return e(BlocoResumo,{t:"Kits por etapa", azul:true, minLinhas:7, compacto:true, grade:"grid-cols-[1.6fr_.8fr_.9fr]", negrito:[1], cab:["Etapa", "Kits", "Atrasados"], linhas:linhas});
}

// B · PROGRAMAÇÃO POR DIA. Dia = "Retirada na empresa" (o dia para o qual o kit foi pedido); "Registrados" = pedidos lançados naquele dia (data da solicitação).
// Atrasado = ainda não entregue e o dia já passou. Kit sem dia legível na retirada aparece na linha "Sem dia de retirada" (não é chutado).
function somaDias(iso, n){ var t = new Date(iso+"T12:00:00Z"); t.setUTCDate(t.getUTCDate()+n); return t.toISOString().slice(0, 10); }
function faixa(per, hoje, cd, ca){
  var y = +hoje.slice(0, 4), m = +hoje.slice(5, 7), fim = function(yy, mm){ return new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10); }, pad = function(n){ return String(n).padStart(2, "0"); };
  if(per==="semana"){ var dw = new Date(hoje+"T12:00:00Z").getUTCDay(), seg = somaDias(hoje, dw===0 ? -6 : 1-dw); return [seg, somaDias(seg, 6)]; }
  if(per==="proximos") return [hoje, somaDias(hoje, 14)];
  if(per==="mes") return [y+"-"+pad(m)+"-01", fim(y, m)];
  if(per==="anterior"){ var yy = m===1 ? y-1 : y, mm = m===1 ? 12 : m-1; return [yy+"-"+pad(mm)+"-01", fim(yy, mm)]; }
  if(per==="custom") return [cd || hoje, ca || cd || hoje];
  return [somaDias(hoje, -3), somaDias(hoje, 7)];
}
function Programacao(){
  var s = use().state, hoje = hojeISO(), f = faixa("recente", hoje), prog = programacaoDiaria(s.dados, f[0], f[1], hoje);
  // só os dias que têm kits pedidos (nenhuma data inventada); kit sem dia legível fica numa linha à parte
  var linhas = prog.linhas.filter(function(l){ return l.pedidos.length; }).map(function(l){ return {c:[diaDoMes(l.dia)+(l.dia===hoje ? " (hoje)" : ""), e(Num,{ids:l.pedidos, n:l.pedidos.length, rot:"Pedidos para "+diaDoMes(l.dia)})]}; });
  if(prog.semDia.length) linhas.push({c:["Sem dia de retirada", e(Num,{ids:prog.semDia, n:prog.semDia.length, rot:"Sem dia de retirada"})], total:true});
  if(!linhas.length) linhas.push({c:["Nenhum kit pedido", "—"]});
  return e(BlocoResumo,{t:"Programação diária · "+diaDoMes(f[0])+" a "+diaDoMes(f[1]), azul:true, minLinhas:7, compacto:true, grade:"grid-cols-[1.6fr_1fr]", negrito:[1], cab:["Dia da retirada", "Kits solicitados"], linhas:linhas});
}

// D · DESEMPENHO POR REPRESENTANTE: só kits direcionados (a Sorelly fica de fora). Tempo = mediana de dias da solicitação à entrega, só com 3 ou mais entregas.
function Desempenho(){
  var s = use().state, ps = desempenhoPorRep(s.dados, s.cfg), pc = function(v){ return v===null ? "—" : N1(v)+"%"; };
  var linhas = ps.map(function(p){ var r = p.rep;
    return {c:[r, e(Num,{ids:p.dir, n:p.dir.length, rot:r+" · direcionados"}), e(Num,{ids:p.aguardando, n:p.aguardando.length, rot:r+" · aguardando contato"}), e(Num,{ids:p.agendados, n:p.agendados.length, rot:r+" · agendados"}), e(Num,{ids:p.entregues, n:p.entregues.length, cor:OK, rot:r+" · entregues"}), e(Num,{ids:p.recusados, n:p.recusados.length, rot:r+" · recusados"}), e(Num,{ids:p.atrasados, n:p.atrasados.length, cor:RUIM, rot:r+" · atrasados"}), pc(p.conv), p.tempo===null ? "dados insuficientes" : p.tempo+" dias"]}; });
  return e(BlocoResumo,{t:"Desempenho por representante", azul:true, compacto:true, grade:"grid-cols-[1.4fr_repeat(6,.8fr)_.8fr_1.2fr]", negrito:[1], alturaMax:260, cab:["Representante", "Direcionados", "Aguardando contato", "Agendados", "Entregues", "Recusados", "Atrasados", "Conversão", "Tempo de atendimento"], linhas:linhas});
}

// E · HISTÓRICO MENSAL E ANUAL (secundário, recolhido): mês a mês, entradas pela data do cadastro e entregas pela data da entrega.
var MES_LONGO = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
function ResumoAno(p){
  var s = use().state, ano = String(p.ano), hoje = new Date(), ate = String(hoje.getFullYear())===ano ? hoje.getMonth() : 11, h = historicoAno(s.dados, ano), i;
  var te = 0, ts = 0, tc = 0, linhas = [], dia = function(m){ return m<=ate ? [MES_LONGO[m], String(h.ent[m]), String(h.saiu[m])] : [MES_LONGO[m], "—", "—"]; };
  for(i = 0; i<=ate; i++){ te += h.ent[i]; ts += h.saiu[i]; tc += h.canc[i]; }
  for(i = 0; i<6; i++) linhas.push({r:MES_LONGO[i], c:dia(i).concat(dia(i+6))});
  linhas.push({r:"Total", c:["Total de "+ano, String(te), String(ts), "Cancelados no ano", String(tc), "—"], total:true});
  return e(BlocoResumo,{t:"Histórico de "+ano, azul:true, compacto:true, grade:"grid-cols-[1.5fr_1fr_1fr_1.5fr_1fr_1fr]", negrito:[1, 4], cab:["Mês", "Entradas", "Entregues", "Mês", "Entradas", "Entregues"], linhas:linhas});
}
function TopoOperacional(){
  return e("div",{className:"grid grid-cols-1 items-stretch gap-0 md:grid-cols-3 [&>section]:h-full"}, e(KPIs), e(PorEtapa), e(Programacao));
}

export { KPIs, KPIsDetalhe, PorEtapa, ResumoAno, Programacao, Desempenho, TopoOperacional };
