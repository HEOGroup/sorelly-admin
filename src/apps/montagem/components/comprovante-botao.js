// BOTÃO DE COMPROVANTE (29/12/2026, comprovante é da transação): a mesma cara em toda tela. O que mostrar vem de domain/comprovantes-pagamento.
//   Ver · Ver (2) · Anexar (só quando não existe e a tela permite) · Revisar (não dá para saber qual é) · Indisponível (só sobrou o nome) · Carregando.
// Uso: comprovanteBotao(comprovantesDe(s, tipo, registro), {cls, valor, anexar:function(file){}, pode:true, carregando:false, vazio:"—"})
import { e } from "@/shared/react";
import { BKC } from "@/apps/montagem/lib/format";
import { abrirComprovantes } from "@/apps/montagem/components/visor-comprovante";
import { estadoModulo } from "@/apps/montagem/lib/sync-modulos";

var LINK = "inline-flex items-center gap-1 whitespace-nowrap underline decoration-dotted underline-offset-2 hover:decoration-solid";
var para = function(ev){ ev.preventDefault(); ev.stopPropagation(); };

// enquanto o módulo dos pagamentos não chegou, não se diz "Anexar" (o arquivo pode existir)
export var procurandoComprovante = function(){ return !estadoModulo("pag").pronto && !estadoModulo("pag").falhou; };

export function comprovanteBotao(res, o){
  o = o || {};
  var cls = o.cls || LINK, valor = o.valor!=null ? " de "+BKC(o.valor) : "";
  var abrir = function(ev){ para(ev); abrirComprovantes(res); };
  var anexar = function(rot){ return e("label",{className:o.clsAnexar || cls+" cursor-pointer", title:"Anexar foto ou PDF", onClick:function(ev){ ev.stopPropagation(); }}, rot,
    e("input",{type:"file", accept:"image/*,application/pdf", "aria-label":"Anexar comprovante"+valor, className:"hidden", onChange:function(ev){ var f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if(f) o.anexar(f); }})); };
  var pode = !!o.anexar && o.pode!==false;
  if(res.estado==="ver"){
    var n = res.arqs.length, rt = res.rateio;
    return e("button",{type:"button", className:cls, "data-comp":"ver", "aria-label":"Abrir o comprovante"+valor, title:rt ? "Pix de "+BKC(rt.original)+"; "+BKC(rt.aplicado)+" aqui" : n>1 ? n+" comprovantes deste pagamento" : "Abrir o comprovante", onClick:abrir}, n>1 ? "Ver ("+n+")" : (o.rotVer || "Ver"));
  }
  if(res.estado==="revisar") return e("button",{type:"button", className:cls+" !text-[#FACC15]", "data-comp":"revisar", title:res.motivo==="retirado" ? "O arquivo foi retirado ou trocado no acerto" : "Não dá para saber qual arquivo é deste pagamento", onClick:abrir}, "Revisar");
  if(o.carregando || procurandoComprovante()) return e("span",{"data-comp":"carregando"}, "Carregando");
  if(res.estado==="indisponivel") return e("span",{"data-comp":"indisponivel", className:"inline-flex items-center justify-center gap-1 whitespace-nowrap"},
    e("span",{title:"Só ficou o nome do arquivo"+(res.nome ? ": "+res.nome : "")}, "Indisponível"), pode ? anexar("Anexar") : null);
  return pode ? anexar("Anexar") : e("span",{"data-comp":"sem"}, o.vazio!=null ? o.vazio : "—");
}

// telas que já mostram os arquivos da própria parte: aqui só o que está em OUTRO lugar do mesmo pagamento (Família, Negociações, Pix pago antes, link)
export function comprovanteDeFora(res, parte, o){
  var meus = {}; [parte && parte.comprovante].concat((parte && parte.extras) || []).forEach(function(c){ if(c){ meus[c.url || c.key || c.anexoKey || ""] = 1; } });
  var fora = res.arqs.filter(function(a){ return !meus[a.url || a.key]; });
  if(!fora.length) return null;
  return comprovanteBotao({estado:"ver", arqs:fora, rateio:res.rateio, revisar:[]}, Object.assign({rotVer:"Ver comprovante"}, o || {}));
}
