// Sorelly Admin · montagem — mobile/agenda-ficha-rep.js
// FICHA DA REVENDEDORA no admin das representantes (07/12/2026, diretoria: "integração da ficha, agendamento e listagem"). Duas peças, encaixadas na ficha sem mudar o resto:
//   - HistoricoFicha: bloco antes do endereço residencial com os últimos acertos, a média e a venda atual do app.
//   - AgendaFicha: abre na própria ficha (Agendar atendimento ou Mudar data), sem trocar de tela.
// NADA É CALCULADO DE NOVO: o histórico vem de useVendasMensais (a mesma base da Listagem), a conta é calculoMediaKitComInformada e a renovação é elegibilidadeKit
// (domain/vendas.js). Venda informada, observações, horário e listagem gravam no KIT, nos mesmos campos que a Listagem lê e edita (vendaRep, obsMontagem, horaAtend, lid):
// o que muda na ficha aparece na Listagem e o contrário, sem preencher duas vezes. Adicionar, nova montagem e somente acerto usam ADD_KIT, CRIAR_LISTAGEM (NovaListagemRep),
// ENVIAR_LISTAGEM e o pedido de mudança de data (PedidoDataRep) de sempre.
import { calculoMediaKitComInformada, elegibilidadeKit } from "@/apps/montagem/domain/vendas";
import { tituloDoDia } from "@/apps/montagem/domain/listagem-regras";
import { capacidadeListagem, kitsNaListagem } from "@/apps/montagem/domain/regras";
import { NOME_TIPO } from "@/apps/montagem/domain/listagem-inclusao";
import { SEM_KIT } from "@/apps/montagem/domain/status";
import { useVendasMensais } from "@/apps/montagem/lib/vendas-mensais";
import { BK, isoDia } from "@/apps/montagem/lib/format";
import { NovaListagemRep } from "@/apps/montagem/mobile/nova-listagem-rep";
import { PedidoDataRep } from "@/apps/montagem/mobile/pedido-data-rep";
import { casoExemploDaUrl, historicoExemplo, listagensElegiveis } from "@/apps/montagem/mobile/agenda-ficha-dados";
import { CampoDinheiro } from "@/apps/montagem/mobile/campos";
import { MONO } from "@/apps/montagem/ui/input";
import { e, useEffect, useState } from "@/shared/react";

var CARD = "rounded-2xl border border-[#E9DDBB] bg-white";
var CAMPO = "h-8 w-full rounded-lg bg-[#F4F5F7] px-2 text-[13px] font-semibold text-[#111827] outline-none ring-1 ring-black/10";
var ROTULO = "flex min-w-0 flex-col gap-1 text-[11px] font-bold text-[#957321]";
var BT_BRANCO = "flex h-8 w-full items-center justify-center rounded-lg bg-white text-[13px] font-bold text-[#111827] ring-1 ring-[#BFA064] disabled:opacity-40";
var TIPOS = [["acerto_kit", "Acerto + kit"], ["reposicao", "Reposição"], ["kit_novo", "Kit novo"]];
var DESTINOS = [["existente", "Adicionar à listagem existente"], ["nova", "Iniciar nova montagem"], ["acerto", "Somente acerto"]];

function reais(v){ return typeof v==="number" && v>0 ? BK(v) : "Sem venda"; }
function dataCurta(iso){ var p = String(iso || "").slice(0, 10).split("-"); return p.length===3 ? p[2]+"/"+p[1]+"/"+p[0] : "—"; }
// Linha e cabeçalho = os mesmos do bloco "Vendas e pagamentos" da calculadora (referência visual de 07/12/2026): rótulo à esquerda, valor à direita, 32 px, borda dourada fina.
// p.forte = linha de resultado (rótulo e valor em negrito, fundo bege claro).
function Linha(p){ return e("div",{className:"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-[#C9A13B]/40 px-2.5 first:border-t-0 "+(p.forte ? "bg-[#FBF5E3] font-semibold" : "")},
  e("span",{className:"flex min-h-8 items-center text-[13px] text-[#111827]"}, p.r), e("span",{className:(p.texto ? "" : MONO)+" flex min-h-8 items-center justify-end whitespace-nowrap text-right text-[13px] "+(p.forte ? "font-semibold " : "font-normal ")+(p.cor || "text-[#111827]")}, p.v)); }
function Cabecalho(p){ return e("div",{className:"grid grid-cols-[minmax(0,1fr)_auto] gap-2 bg-[#F3EAD3] px-2.5 text-[11px] font-semibold text-[#8A6A12]"},
  e("span",{className:"flex min-h-7 items-center"}, p.a), e("span",{className:"flex min-h-7 items-center justify-end"}, p.b)); }
var TABELA = "flex flex-col overflow-hidden rounded-lg border border-[#C9A13B]/60 bg-white text-[#111827]";

// A base do cálculo: a mesma da Listagem (rota da média do kit). Na aba de exemplo, sem servidor, vêm os 3 casos aprovados (?hist=1, 2 ou 3).
function useBaseFicha(p){
  var vm = useVendasMensais(p.rep, p.codRep, p.exemplo ? null : p.rev && p.rev.cod);
  if(p.exemplo) return historicoExemplo(casoExemploDaUrl());
  if(vm.estado!=="ok" && p.rev && p.rev.vendaApp>0 && vm.estado!=="carregando") return {estado:vm.estado, acertos:null, vendaApp:p.rev.vendaApp, info:null};
  return vm;
}
function calcDe(base, informada, cfg){ return base && base.estado==="ok" ? calculoMediaKitComInformada(base.acertos, base.vendaApp, informada, cfg, base.info) : null; }

// HISTÓRICO DE VENDAS (07/12/2026, 4ª rodada): uma tabela só, com os mesmos números da Listagem: ciclos anteriores, venda atual do app, venda atual informada, média e kit liberado.
// A informada vem do kit (vendaRep, o campo que o agendamento e a Listagem gravam): o OK de um lado muda este bloco na hora. Entre app e informada, a maior fica em destaque e a menor
// fica apagada (nunca somadas; a conta segue usando a maior). Kit liberado = valor do motor comercial (elegibilidadeKit); sem dados não mostra "não pode renovar". p: {s, rep, codRep, rev, exemplo, kit}
var APAGADO = "text-[#9A8B63]";
function HistoricoFicha(p){
  var base = useBaseFicha(p), calc = calcDe(base, p.kit ? p.kit.vendaRep : null, p.s.cfg), el = elegibilidadeKit(calc, p.s.cfg);
  var ORD = ["1ª", "2ª", "3ª", "4ª"];
  var vApp = calc ? calc.considerada.app : base.vendaApp, vInf = calc ? calc.considerada.informada : null;
  var a = typeof vApp==="number" && vApp>0 ? vApp : 0, i = typeof vInf==="number" && vInf>0 ? vInf : 0;
  var corApp = a<i ? APAGADO : "", corInf = i<a ? APAGADO : "";
  var naoRenova = el.estado==="nao", kitV = el.valorKit>0 ? el.valorKit : null;
  var aoVA = p.aoVendaApp;
  useEffect(function(){ if(aoVA && base.estado!=="carregando") aoVA(a); }, [a, base.estado]);   // o cabeçalho da ficha (Venda APP) mostra a mesma venda do app deste bloco
  return e("div",{className:CARD+" overflow-hidden"},
    e("div",{className:"bg-[#F0E7D0] px-2.5 py-1"}, e("span",{className:"text-[13px] font-semibold text-[#5B4410]"}, "Histórico de vendas")),
    base.estado==="carregando" && e("p",{className:"px-3 py-1.5 text-[13px] text-[#374151]"}, "Carregando vendas"),
    base.estado!=="carregando" && !calc && e("p",{className:"px-3 py-1.5 text-[13px] text-[#B45309]"}, "Acertos indisponíveis: sem informação."),
    e("div",{className:"border-t border-[#C9A13B]/40"},
      calc && calc.novo && e(Linha,{r:"Ciclos anteriores", v:"Nenhum acerto", texto:true}),
      calc && calc.acertos.slice(0, 4).map(function(x, n){ return [ORD[n], x]; }).reverse().map(function(r){
        return e(Linha,{key:r[0], r:"Ciclo "+r[0]+" · "+dataCurta(r[1].d), v:BK(r[1].v), cor:r[1].usado ? "" : APAGADO}); }),
      e(Linha,{r:"Venda atual app", v:a ? BK(a) : "Sem venda", cor:corApp}),
      e(Linha,{r:"Venda atual informada", v:i ? BK(i) : "—", cor:corInf}),
      calc && e(Linha,{r:"Média de vendas", v:calc.media!==null ? BK(calc.media) : "—"}),
      calc && e(Linha,{r:"Kit liberado", v:naoRenova ? BK(0) : kitV ? BK(kitV) : "—", cor:naoRenova ? "text-[#B91C1C]" : kitV ? "text-[#15803D]" : "", forte:true}),
      naoRenova && e("div",{className:"border-t border-[#C9A13B]/40 px-2.5 py-1 text-right text-[13px] font-semibold text-[#B91C1C]"}, "Não pode renovar o kit.")));
}

// AGENDAMENTO NA FICHA. p: {s, d, l (representante), rev, exemplo, codRep, ag ({k, l} do kit já agendado ou null), ouro, fechar}
function AgendaFicha(p){
  var s = p.s, d = p.d, rev = p.rev, rep = p.l.rep, ag = p.ag, k = ag ? ag.k : null, lAg = ag ? ag.l : null, enviada = !!(lAg && lAg.enviadaEm);
  var viKit = k && k.vendaRep && k.vendaRep.valor>0 ? k.vendaRep.valor : null;
  var fs = useState({data:lAg ? lAg.data : "", hora:(k && k.horaAtend) || "", vi:viKit, viOk:viKit, obs:(k && k.obsMontagem) || "", destino:"existente", tipo:"acerto_kit"}), f = fs[0];
  var set = function(c, v){ fs[1](function(o){ var n = Object.assign({}, o); n[c] = v; return n; }); };
  var pdS = useState(false), pedirData = pdS[0], setPedirData = pdS[1];
  var pnS = useState(null), pend = pnS[0], setPend = pnS[1];   // listagem que a NovaListagemRep acabou de criar: assim que aparecer, a revendedora entra nela
  var okS = useState(""), feito = okS[0], setFeito = okS[1];
  var base = useBaseFicha(p);
  // campo de dinheiro (CampoDinheiro): número ou null. vi = o que está no campo; viOk = o que o botão OK confirmou (é o que entra na conta). Igual ao gravado = usa o registro do kit (com a data de quando foi informada); campo limpo + OK = sem venda informada
  var num = function(v){ return typeof v==="number" && v>0 ? Math.round(v*100)/100 : null; };
  var viNum = num(f.vi), viOkNum = num(f.viOk);
  var informada = !viOkNum ? null : viOkNum===viKit && k ? k.vendaRep : {valor:viOkNum, em:new Date().toISOString()};
  var confirmarVi = function(){ set("viOk", viNum); setFeito(""); if(k && viNum!==viKit && (viNum || viKit)) d({type:"KIT_VENDA_INFORMADA", id:k.id, valor:viNum, por:rep}); };   // OK: grava no kit (o mesmo campo da Listagem) e recalcula
  var calc = calcDe(base, informada, s.cfg), el = elegibilidadeKit(calc, s.cfg), appV = calc ? calc.considerada.app : base.vendaApp;
  var tipo = f.destino==="acerto" ? "saiu" : f.tipo;
  var hojeI = isoDia(new Date());
  var elegiveis = !k ? listagensElegiveis(s, rep, rev.rev, tipo).filter(function(x){ return !f.data || x.data===f.data; }) : [];
  var incluir = function(lid){ d({type:"ADD_KIT", lid:lid, rev:rev.rev, bairro:rev.bairro || "", vendas:tipo==="reposicao" ? [] : (rev.vendas || []), prio:false, atrasado:false, tipoKit:tipo, conds:[], fone:rev.fone, cod:rev.cod, hora:f.hora || null, obs:f.obs.trim(), vendaInformada:viNum || undefined, porApp:true, porRep:true, porRepNome:rep}); setFeito(lid); };
  // a listagem nova (ou a do somente acerto) aparece no estado: a revendedora entra nela sozinha, uma vez só
  useEffect(function(){ if(!pend) return; var x = (s.listagens || []).find(function(y){ return y.rep===rep && !y.fechada && y.data===pend; }); if(x){ setPend(null); incluir(x.id); } }, [pend, (s.listagens || []).length]);   // eslint-disable-line react-hooks/exhaustive-deps
  var somenteAcerto = function(){ var x = (s.listagens || []).find(function(y){ return y.rep===rep && !y.fechada && y.data===f.data; });
    if(x){ incluir(x.id); return; }
    d({type:"CRIAR_LISTAGEM", rep:rep, destino:"Curitiba", viagem:false, horario:f.hora || "10:00", data:f.data, porRep:true, semKit:true}); setPend(f.data); };
  var salvarDados = function(){ if(!k) return;
    set("viOk", viNum); if(viNum!==viKit && (viNum || viKit)) d({type:"KIT_VENDA_INFORMADA", id:k.id, valor:viNum, por:rep});
    if(!enviada && f.obs.trim()!==(k.obsMontagem || "")) d({type:"KIT_OBS", id:k.id, lid:k.lid, obs:f.obs.trim()});
    setFeito("dados"); };
  var renov = !calc ? ["Sem informação de vendas", "text-[#B45309]"] : el.estado==="novo" ? ["Kit novo (sem acertos)", "text-[#15803D]"] : el.pode ? ["Pode renovar", "text-[#15803D]"] : ["Não renova pela regra comercial", "text-[#B91C1C]"];
  var lAdd = feito && feito!=="dados" ? (s.listagens || []).find(function(x){ return x.id===feito; }) : null;
  return e("div",{className:CARD+" flex flex-col gap-2 p-2.5 shadow-sm"},
    e("div",{className:"flex items-center justify-between gap-2"}, e("b",{className:"text-[13px] text-[#5B4410]"}, k ? "Atendimento agendado" : "Agendar atendimento"),
      e("button",{type:"button", onClick:p.fechar, className:"h-8 px-2 text-[13px] font-bold text-[#957321]"}, "Fechar")),
    k ? e("div",{className:"rounded-xl bg-[#FBF5E3] px-3 py-1.5 text-[13px] text-[#111827]"}, e("b",null, tituloDoDia(lAg.data)), (k.horaAtend ? " · "+k.horaAtend : "")+" · "+(NOME_TIPO[k.tipoKit] || "Acerto + kit")+(SEM_KIT[k.tipoKit] ? "" : " · retirada "+lAg.horario+(enviada ? " · enviada para a montagem" : "")))
      : e("div",{className:"grid grid-cols-2 gap-2"},
        e("label",{className:ROTULO}, "Data", e("input",{type:"date", value:f.data, min:hojeI, onChange:function(ev){ set("data", ev.target.value); setFeito(""); }, className:CAMPO})),
        e("label",{className:ROTULO}, "Horário", e("input",{type:"time", value:f.hora, onChange:function(ev){ set("hora", ev.target.value); }, className:CAMPO}))),
    // UMA TABELA SÓ (07/12/2026, 3ª rodada): a venda informada é digitada na própria linha (campo de dinheiro padrão: os centavos sobem) e o OK confirma.
    // A venda considerada é sempre a maior entre a do app e a informada (calculoMediaKitComInformada): a representante não escolhe a fonte.
    e("div",{className:TABELA},
      e(Cabecalho,{a:"Descrição", b:"Valor"}),
      e(Linha,{r:"Média de vendas", v:calc && calc.media!==null ? BK(calc.media) : "—"}),
      e(Linha,{r:"Venda do app", v:reais(appV)}),
      e(Linha,{r:"Venda informada", texto:true, v:e("span",{className:"flex items-center gap-1 py-0.5"},
        e(CampoDinheiro,{value:f.vi, label:"Venda informada pela revendedora", onChange:function(v){ set("vi", v); setFeito(""); }, className:MONO+" h-8 w-[7.5rem] rounded-md bg-white px-2 text-right text-[13px] font-semibold text-[#111827] outline-none ring-1 ring-[#C9A13B]/60 focus:ring-2 focus:ring-[#C9A13B]"}),
        e("button",{type:"button", disabled:viNum===viOkNum, onClick:confirmarVi, "aria-label":"Confirmar a venda informada", className:"h-8 rounded-md bg-[#C9A13B] px-2.5 text-[11px] font-bold text-[#101010] disabled:opacity-40"}, "OK"))}),
      e(Linha,{r:"Venda considerada", v:calc && calc.considerada.valor>0 ? BK(calc.considerada.valor) : "—"}),
      e(Linha,{r:"Renovação", v:renov[0], cor:renov[1], texto:true}),
      e(Linha,{r:"Valor do próximo kit", v:el.valorKit>0 ? BK(el.valorKit) : "Sem kit", cor:el.valorKit>0 ? "text-[#8A6A12]" : "text-[#B91C1C]", forte:true})),
    e("label",{className:ROTULO}, "Observações", e("textarea",{value:f.obs, maxLength:400, rows:2, disabled:enviada, onChange:function(ev){ set("obs", ev.target.value); setFeito(""); }, placeholder:"Ex.: priorizar anéis, evitar peças grandes", className:"min-h-[4.5rem] w-full resize-y rounded-lg bg-white px-2.5 py-1.5 text-[13px] font-normal text-[#111827] outline-none ring-1 ring-[#C9A13B]/60 focus:ring-2 focus:ring-[#C9A13B] disabled:bg-[#F4F5F7]"})),
    // JÁ AGENDADA: grava nos mesmos campos da Listagem, envia para a montagem e pede a mudança de data (com o motivo) aqui mesmo
    k && e("div",{className:"grid grid-cols-2 gap-2"},
      e("button",{type:"button", onClick:salvarDados, className:"h-8 rounded-lg text-[13px] font-bold "+p.ouro}, feito==="dados" ? "Salvo" : "Salvar"),
      e("button",{type:"button", onClick:function(){ setPedirData(!pedirData); }, className:BT_BRANCO}, "Mudar data")),
    k && !enviada && !SEM_KIT[k.tipoKit] && e("button",{type:"button", onClick:function(){ d({type:"ENVIAR_LISTAGEM", lid:lAg.id, por:rep}); }, className:BT_BRANCO}, "Enviar listagem para montagem"),
    k && pedirData && e(PedidoDataRep,{s:s, d:d, l:p.l, rev:rev, onVoltar:function(){ setPedirData(false); }}),
    // AINDA SEM AGENDAMENTO: o que fazer com o atendimento
    !k && e("div",{className:"grid grid-cols-2 gap-2"},
      e("label",{className:ROTULO}, "Montagem", e("select",{value:f.destino, onChange:function(ev){ set("destino", ev.target.value); setFeito(""); }, className:CAMPO}, DESTINOS.map(function(o){ return e("option",{key:o[0], value:o[0]}, o[1]); }))),
      f.destino!=="acerto" ? e("label",{className:ROTULO}, "Tipo", e("select",{value:f.tipo, onChange:function(ev){ set("tipo", ev.target.value); }, className:CAMPO}, TIPOS.map(function(o){ return e("option",{key:o[0], value:o[0]}, o[1]); })))
        : e("div",{className:ROTULO}, "Tipo", e("span",{className:"flex h-8 items-center text-[13px] text-[#111827]"}, "Acerto + retirada"))),
    !k && f.destino==="existente" && (elegiveis.length===0
      ? e("p",{className:"rounded-xl bg-[#F3EAD3] px-3 py-1.5 text-[13px] text-[#5B4410]"}, f.data ? "Nenhuma listagem sua aceita esta revendedora neste dia." : "Nenhuma listagem sua aceita esta revendedora.")
      : e("div",{className:"overflow-hidden rounded-xl border border-[#E9DDBB]"}, elegiveis.map(function(x){
          return e("div",{key:x.id, className:"flex min-h-8 items-center justify-between gap-2 border-t border-[#F3E8C8] px-3 py-1 first:border-t-0"},
            e("span",{className:"min-w-0 flex-1 text-[13px] text-[#111827]"}, tituloDoDia(x.data)+" · retirada "+x.horario+" · "+kitsNaListagem(s, x.id)+"/"+(x.viagem ? "∞" : capacidadeListagem(x))),
            e("button",{type:"button", onClick:function(){ incluir(x.id); }, className:"h-8 shrink-0 rounded-lg px-3 text-[13px] font-bold "+p.ouro}, "Adicionar")); }))),
    !k && f.destino==="nova" && (f.data
      ? e(NovaListagemRep,{key:"nf"+f.data, s:s, d:d, rep:rep, data:f.data, ouro:p.ouro, aoCriar:function(){ setPend(f.data); }})
      : e("p",{className:"rounded-xl bg-[#F3EAD3] px-3 py-1.5 text-[13px] text-[#5B4410]"}, "Escolha a data da nova montagem.")),
    !k && f.destino==="acerto" && e("button",{type:"button", disabled:!f.data || !!pend, onClick:somenteAcerto, className:"h-8 rounded-lg text-[13px] font-bold disabled:opacity-40 "+p.ouro}, f.data ? "Agendar somente acerto" : "Escolha a data"),
    lAdd && e("p",{className:"rounded-xl bg-[#ECFDF3] px-3 py-1.5 text-[13px] font-semibold text-[#15803D]"}, "Agendada em "+tituloDoDia(lAdd.data)+". A Listagem já mostra os mesmos dados."));
}

export { HistoricoFicha, AgendaFicha };
