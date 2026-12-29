// Sorelly Admin · montagem — components/dp-realizado-isentar.js
// Direcionar › pedido aberto: "Pagamento já realizado" e "Isentar" (Marcus, 05/12/2026, P0). Usa o motor que já existe (dpReduz: realizado, isentar, isenta_desfaz, estorna_recebimento);
// aqui só ficam os campos. Valor devido, recebido, isentado e saldo aparecem separados; isenção nunca é dinheiro recebido.
import { CAMPO } from "@/apps/montagem/components/padrao-fin";
import { lerComp } from "@/apps/montagem/components/pagamento-conta";
import { CampoDinheiro } from "@/apps/montagem/mobile/campos";   // performance-ok: DirecionarPix.js já importa o mesmo CampoDinheiro (nenhum peso novo)
import { saldoPedido, vivos } from "@/apps/montagem/domain/direcionar-pix";
import { BKC } from "@/apps/montagem/lib/format";
import { abrirComprovantes } from "@/apps/montagem/components/visor-comprovante";
import { e, useState } from "@/shared/react";

var BTN = "h-6 w-full whitespace-nowrap rounded-md border border-border bg-card px-3 text-[13px] leading-none hover:bg-white/10";
var BTN_OK = "h-6 w-full whitespace-nowrap rounded-md border px-3 text-[13px] leading-none ";
var BTN_MINI = "h-[18px] whitespace-nowrap rounded-md border border-border bg-card px-2 text-[11px] leading-none hover:bg-white/10";
var CP = CAMPO+" w-full text-center";
var MOTIVOS = ["Diferença de brinde", "Valor residual", "Acordo com a revendedora", "Erro de cálculo", "Outro"];
var VIAS = [["pix", "Pix"], ["maquininha", "Cartão"], ["link", "Link"]];
var hojeIso = function(){ var n = new Date(); return n.getFullYear()+"-"+String(n.getMonth()+1).padStart(2, "0")+"-"+String(n.getDate()).padStart(2, "0"); };
var dm = function(iso){ var q = String(iso||"").split("-"); return q.length===3 ? q[2]+"/"+q[1] : "—"; };

// props: sel (pedido na fila), edita, por, d (dispatch), partes [{n, forma, valor, brinde}], opcoesDest [[id, texto]], contasDoDestino(id) -> [nomes], rotuloConta(destinoId, conta) -> texto
function RealizadoIsentar(p){
  var sel = p.sel, sd = saldoPedido(sel), rec = vivos(sel.recebimentos), isn = vivos(sel.isencoes), tem = rec.length>0 || isn.length>0;
  var irm = (p.irmaos||[]).filter(function(z){ return z.status==="fila"; }), totSaldo = Math.round((sd.saldo+irm.reduce(function(t, z){ return t+saldoPedido(z).saldo; }, 0))*100)/100;   // outros pedidos do mesmo acerto na fila: um Pix só paga todos
  var sm = useState(""), modo = sm[0], setModo = sm[1];
  var sv = useState(null), valor = sv[0], setValor = sv[1];
  var sdt = useState(hojeIso()), data = sdt[0], setData = sdt[1];
  var sdv = useState("pix"), via = sdv[0], setVia = sdv[1];
  var sdst = useState(""), dest = sdst[0], setDest = sdst[1];
  var sct = useState(""), conta = sct[0], setConta = sct[1];
  var scm = useState(null), comp = scm[0], setComp = scm[1];
  var snp = useState(0), nParte = snp[0], setNParte = snp[1];
  var smt = useState(MOTIVOS[0]), motivo = smt[0], setMotivo = smt[1];
  var sdet = useState(""), detalhe = sdet[0], setDetalhe = sdet[1];
  var abre = function(m){ setModo(modo===m ? "" : m); setValor(m==="pago" ? totSaldo : null); setData(hojeIso()); setVia("pix"); setDest(""); setConta(""); setComp(null); setMotivo(MOTIVOS[0]); setDetalhe("");
    var q = (p.partes||[]).filter(function(z){ return z.forma!=="desconto"; })[0]; setNParte(q ? q.n : 0); };
  var contas = dest ? (p.contasDoDestino(dest)||[]) : [];
  var fecha = function(){ setModo(""); };
  var linha = function(rot, val, cor){ return e("div",{key:rot, className:"flex items-center justify-between gap-2 text-[13px]"}, e("span",null, rot), e("span",{className:"font-semibold tabular-nums", style:cor ? {color:cor} : undefined}, val)); };
  var abertas = (p.partes||[]).filter(function(z){ return z.forma!=="desconto"; });
  var parteSel = abertas.filter(function(z){ return z.n===nParte; })[0] || abertas[0];
  var rotParte = function(z){ return (z.brinde ? "Diferença do brinde" : z.forma==="maquininha" ? "Cartão" : z.forma==="link" ? "Link" : "Pix")+" "+BKC(z.valor); };
  var pagoOk = valor>0 && !!data && !!dest && valor<=totSaldo+0.009;
  var motivoTxt = motivo==="Outro" ? String(detalhe).trim() : motivo+(String(detalhe).trim() ? ": "+String(detalhe).trim() : "");
  var isenOk = valor>0 && !!parteSel && valor<=parteSel.valor+0.009 && valor<=sd.saldo+0.009 && motivoTxt.length>=3;
  var faltaPago = [!(valor>0) ? "o valor recebido" : "", !data ? "a data do pagamento" : "", !dest ? "a conta que recebeu" : "", valor>totSaldo+0.009 ? "um valor até "+BKC(totSaldo) : ""].filter(Boolean);   // 05/12/2026 (Kethlin): botão desligado e mudo parecia "não atualizou"; agora ele diz o que falta
  var sav = useState(false), tentou = sav[0], setTentou = sav[1];
  var registrar = function(){ if(!pagoOk){ setTentou(true); return; } p.d({type:"DP", op:"realizado", id:sel.id, ids:irm.length ? [sel.id].concat(irm.map(function(z){ return z.id; })) : undefined, valor:valor, data:data, destinoId:dest, conta:conta, via:via, comprovante:comp ? {nome:comp.nome, url:comp.url} : null, por:p.por}); fecha(); };
  var isentar = function(){ if(!isenOk) return; p.d({type:"DP", op:"isentar", id:sel.id, n:parteSel.n, valor:valor, motivo:motivoTxt, por:p.por}); fecha(); };
  return e("div",{className:"flex w-full flex-col gap-1"},
    tem ? e("div",{className:"flex w-full flex-col gap-0.5 border-b border-border pb-1"}, linha("Devido", BKC(sd.devido)), linha("Recebido", BKC(sd.recebido), "var(--positivo)"), linha("Isentado", BKC(sd.isentado)), linha("Saldo", BKC(sd.saldo), sd.saldo>0.009 ? "#f5c14b" : "var(--positivo)")) : null,
    rec.map(function(z){ return e("div",{key:z.id, className:"flex flex-wrap items-center justify-between gap-1 text-[13px]"},
      e("span",null, "Recebido "+BKC(z.valor)+" · "+dm(z.data)+" · "+p.rotuloConta(z.destinoId, z.conta)),
      z.comprovante && (z.comprovante.url || z.comprovante.key) ? e("button",{type:"button", className:"underline", onClick:function(ev){ ev.stopPropagation(); abrirComprovantes({estado:"ver", arqs:[z.comprovante]}); }}, "Ver comprovante") : z.comprovante ? e("span",null, "Comprovante indisponível") : null,
      p.edita ? e("button",{type:"button", className:BTN_MINI, title:"Estorna este recebimento: o valor volta ao saldo e o histórico fica guardado", onClick:function(){ p.d({type:"DP", op:"estorna_recebimento", id:sel.id, rid:z.id, motivo:"Estornado no Direcionar", por:p.por}); }}, "Estornar") : null); }),
    isn.map(function(z){ return e("div",{key:z.id, className:"flex flex-wrap items-center justify-between gap-1 text-[13px]"},
      e("span",null, "Isento "+BKC(z.valor)+" · "+z.motivo+" · "+z.por),
      p.edita ? e("button",{type:"button", className:BTN_MINI, title:"Desfaz a isenção: o valor volta a ser cobrado e o histórico fica guardado", onClick:function(){ p.d({type:"DP", op:"isenta_desfaz", id:sel.id, iid:z.id, por:p.por}); }}, "Desfazer isenção") : null); }),
    p.edita && tem && sd.saldo<=0.009 ? e("button",{type:"button", className:BTN_OK+"border-primary bg-primary/20 text-primary hover:bg-primary/30", onClick:function(){ p.d({type:"DP", op:"concluir_saldo", id:sel.id, por:p.por}); }}, "Concluir: saldo zero") : null,
    p.edita ? e("button",{type:"button", className:BTN, title:"A revendedora já pagou: registra o valor, a data, a conta que recebeu e o comprovante", onClick:function(){ abre("pago"); }}, modo==="pago" ? "Fechar" : "Pagamento já realizado") : null,
    p.edita && modo==="pago" ? e("div",{className:"flex w-full flex-col gap-1"},
      e(CampoDinheiro,{value:valor, label:"Valor recebido", className:CP+" tabular-nums", onChange:function(v){ setValor(v); }}),
      e("input",{type:"date", value:data, max:hojeIso(), "aria-label":"Data do pagamento", className:CP, onChange:function(ev){ setData(ev.target.value); }}),
      e("select",{value:via, "aria-label":"Forma do pagamento", className:CP, onChange:function(ev){ setVia(ev.target.value); }}, VIAS.map(function(v){ return e("option",{key:v[0], value:v[0]}, v[1]); })),
      e("select",{value:dest, "aria-label":"Conta que recebeu", className:CP, onChange:function(ev){ setDest(ev.target.value); setConta(""); }}, e("option",{value:""}, "Conta que recebeu"), (p.opcoesDest||[]).filter(function(o){ return o[0]; }).map(function(o){ return e("option",{key:o[0], value:o[0]}, o[1]); })),
      contas.length ? e("select",{value:conta, "aria-label":"Conta bancária", className:CP, onChange:function(ev){ setConta(ev.target.value); }}, e("option",{value:""}, "Conta bancária"), contas.map(function(n){ return e("option",{key:n, value:n}, n); })) : null,
      e("label",{className:CP+" flex cursor-pointer items-center justify-center"}, comp ? "✓ "+comp.nome : "Anexar comprovante", e("input",{type:"file", accept:"image/*,application/pdf", className:"sr-only", "aria-label":"Anexar comprovante", onChange:function(ev){ lerComp(ev.target.files[0], setComp); ev.target.value = ""; }})),
      e("button",{type:"button", onClick:registrar, className:BTN_OK+(pagoOk ? "border-primary bg-primary/20 text-primary hover:bg-primary/30" : "border-border bg-card text-foreground opacity-60")}, "Registrar recebimento"),
      !pagoOk && tentou ? e("span",{className:"text-center text-[13px] font-semibold", style:{color:"var(--negativo)"}}, "Falta escolher: "+faltaPago.join(", ")+". Nada foi registrado.") : null,
      irm.length ? e("span",{className:"text-center text-[13px]"}, "Um pagamento só: divide com "+(irm.length>1 ? irm.length+" pedidos" : "1 pedido")+" do mesmo acerto (total "+BKC(totSaldo)+")") : null,
      valor>totSaldo+0.009 ? e("span",{className:"text-center text-[13px] font-semibold", style:{color:"var(--negativo)"}}, "O valor passa do saldo ("+BKC(totSaldo)+")") : null) : null,
    p.edita && abertas.length ? e("button",{type:"button", className:BTN, title:"Isenta todo o valor ou só uma parte, com motivo. Isenção não é dinheiro recebido", onClick:function(){ abre("isenta"); }}, modo==="isenta" ? "Fechar" : "Isentar") : null,
    p.edita && modo==="isenta" ? e("div",{className:"flex w-full flex-col gap-1"},
      abertas.length>1 ? e("select",{value:parteSel ? parteSel.n : 0, "aria-label":"Pagamento a isentar", className:CP, onChange:function(ev){ setNParte(parseInt(ev.target.value, 10)); }}, abertas.map(function(z){ return e("option",{key:z.n, value:z.n}, rotParte(z)); })) : e("span",{className:"text-center text-[13px]"}, parteSel ? rotParte(parteSel) : ""),
      e(CampoDinheiro,{value:valor, label:"Valor a isentar", className:CP+" tabular-nums", onChange:function(v){ setValor(v); }}),
      e("select",{value:motivo, "aria-label":"Motivo da isenção", className:CP, onChange:function(ev){ setMotivo(ev.target.value); }}, MOTIVOS.map(function(m){ return e("option",{key:m, value:m}, m); })),
      e("input",{type:"text", value:detalhe, placeholder:motivo==="Outro" ? "Escreva o motivo" : "Detalhe (opcional)", "aria-label":"Detalhe do motivo", className:CP, onChange:function(ev){ setDetalhe(ev.target.value); }}),
      e("button",{type:"button", disabled:!isenOk, onClick:isentar, className:BTN_OK+(isenOk ? "border-primary bg-primary/20 text-primary hover:bg-primary/30" : "border-border bg-card text-foreground opacity-60")}, valor>0 ? "Isentar "+BKC(valor) : "Isentar"),
      valor>0 && parteSel && valor>parteSel.valor+0.009 ? e("span",{className:"text-center text-[13px] font-semibold", style:{color:"var(--negativo)"}}, "Passa do valor do pagamento ("+BKC(parteSel.valor)+")") : null) : null);
}
export { RealizadoIsentar };
