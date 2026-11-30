// Sorelly Admin · montagem — mobile/cartao-pix-conta.js
// App da representante: quando o financeiro responde a conta de um Pix, o cartão mostra a chave Pix (banco, empresa, CNPJ e a chave) para ela passar à revendedora, com dois botões: copiar a mensagem pronta e copiar só a chave (Marcus, 04/11/2026).
import { contaPadrao, mensagemPixPadrao } from "@/apps/montagem/lib/mensagem-pix";
import { dadosDaConta } from "@/apps/montagem/lib/chave-da-parte";
import { use } from "@/apps/montagem/state/context";
import { chamar } from "@/apps/montagem/lib/api";
import { e, useEffect, useState } from "@/shared/react";

function BR(n){ return "R$ "+Number(n||0).toLocaleString("pt-BR",{minimumFractionDigits:2, maximumFractionDigits:2}); }
var ROT_TIPO = {CNPJ:"CNPJ", CPF:"CPF", EMAIL:"E-mail", TELEFONE:"Telefone", ALEATORIA:"Aleatória"};
var BTN = "h-8 flex-1 rounded-lg text-[13px] ring-1 ring-[#C9A13B]/60";

function BotaoCopiar(p){
  var st = useState(0), ok = st[0];   // 0 normal, 1 copiou, 2 o aparelho não deixou
  var fim = function(v){ st[1](v); setTimeout(function(){ st[1](0); }, 1800); };
  var copiar = function(){
    var txt = p.texto;
    var antigo = function(){ var ta = document.createElement("textarea"), certo = false; ta.value = txt; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.focus(); ta.select(); try { certo = document.execCommand("copy"); } catch(x){} document.body.removeChild(ta); fim(certo ? 1 : 2); };
    try { navigator.clipboard.writeText(txt).then(function(){ fim(1); }, antigo); } catch(x){ antigo(); }
  };
  return e("button",{type:"button", onClick:copiar, className:BTN, style:{background:"#F6EFDF", color:"#7A5D12"}}, ok===1 ? "Copiado ✓" : ok===2 ? "Não copiou" : p.rot);
}

// 26/11/2026 (Marcus): conta da empresa OU destino do Direcionar (prestador, sócio, fornecedor, representante): a leitura é a mesma do Atendimento interno (lib/chave-da-parte.js).
var AVISO_SEM_NUM = "Numerário não ligado a esta conta. Avise o financeiro antes de pagar.";

// CONTA DE REPRESENTANTE (30/11/2026, P0): o navegador dela NÃO recebe os cadastros do Financeiro (cp, px, saldosContas), então a chave nunca resolvia aqui.
// Com p.servidor, a chave vem da rota /api/representante/pix-conta (mesma leitura do Financeiro, só do pagamento dela e só depois do Direcionar). Sem conta alternativa nem chave de reserva: se não achar, avisa.
function useContaDoServidor(p){
  var st = useState({est:"carregando", conta:null, msg:""}), s = st[0], setS = st[1], tt = useState(0), tent = tt[0], setTent = tt[1];
  useEffect(function(){
    if(!p.servidor) return undefined;
    var vivo = true; setS({est:"carregando", conta:null, msg:""});
    chamar("GET", "/representante/pix-conta?kit="+encodeURIComponent(p.kitId)+"&pid="+encodeURIComponent(p.pid)).then(function(r){
      if(!vivo) return;
      var c = (r.contas||[]).find(function(x){ return x.rotulo===p.rotulo; });
      setS(r.aguardando || !c ? {est:"aguardando", conta:null, msg:""} : {est:"ok", conta:c, msg:""});
    }).catch(function(x){ if(vivo) setS({est:"erro", conta:null, msg:(x && x.message) || "Sem conexão com o servidor."}); });
    return function(){ vivo = false; };
  }, [p.servidor, p.kitId, p.pid, p.rotulo, tent]);
  return {s:s, tentar:function(){ setTent(tent+1); }};
}

function CartaoPixConta(p){
  var cx = use(), srv = useContaDoServidor(p), d = p.servidor ? null : dadosDaConta(cx.state, p.rotulo);
  if(p.servidor){
    var sv = srv.s;
    if(sv.est==="carregando" || sv.est==="aguardando") return e("div",{className:"mt-1 flex flex-col gap-1 text-[13px]"}, e("span",null, "Buscando a chave Pix da conta "+p.rotulo+"..."), p.lado && e("div",{className:"flex"}, p.lado));
    if(sv.est==="erro") return e("div",{className:"mt-1 flex flex-col gap-1 text-[13px]"}, e("span",{role:"alert"}, "Não consegui buscar a chave Pix agora. "+sv.msg), e("div",{className:"flex gap-1.5"}, e("button",{type:"button", onClick:srv.tentar, className:BTN, style:{background:"#F6EFDF", color:"#7A5D12"}}, "Tentar de novo"), p.lado));
    var c = sv.conta;
    if(c.naoAchou) return e("div",{className:"mt-1 flex flex-col gap-1 text-[13px]"}, e("span",null, "Conta: "+p.rotulo+". O Financeiro direcionou esta conta, mas ela não foi achada no cadastro. Avise o financeiro."), p.lado && e("div",{className:"flex"}, p.lado));
    if(c.semChave) return e("div",{className:"mt-1 flex flex-col gap-1 text-[13px]"}, e("span",null, "Conta: "+p.rotulo+". A chave Pix desta conta ainda não está cadastrada no Financeiro. Avise o financeiro."), p.lado && e("div",{className:"flex"}, p.lado));
    d = {chave:c.chave, tipo:c.tipo, empresa:c.empresa, numerario:c.numerario, banco:c.banco};
  }
  if(!d || d.semChave) return e("div",{className:"mt-1 flex flex-col gap-1 text-[13px]"}, e("span",null, "Conta: "+p.rotulo+". A chave Pix desta conta ainda não está cadastrada no Financeiro. Avise o financeiro."), p.lado && e("div",{className:"flex"}, p.lado));
  var msg = {conta:p.rotulo, numerario:d.numerario || "", valor:p.valor, favorecido:d.empresa, tipo:d.tipo, chave:d.chave};   // mesma mensagem padrão do Financeiro (lib/mensagem-pix.js)
  var pc = String(p.rotulo||"").split(" - "), contaCurta = contaPadrao(p.rotulo) || p.rotulo;
  var BD = "border-b border-[#C9A13B]/30", celula = function(r, v, extra){ return e("div",{className:"flex min-w-0 flex-col justify-center px-2 py-1 "+(extra||"")}, e("span",{className:"text-[11px] text-[#8A6A12]"}, r), e("span",{className:"min-w-0 break-words text-[13px]"}, v)); };
  return e("div",{className:"box-border flex w-full min-w-0 flex-col bg-white text-[13px] text-[#111827]"},
    e("div",{className:"grid grid-cols-2 "+BD}, celula("Conta", contaCurta, "border-r border-[#C9A13B]/30"), celula("Valor", p.valor>0 ? BR(p.valor) : "—")),
    e("div",{className:"grid grid-cols-2 "+BD}, celula("Banco", d.banco || "—", "border-r border-[#C9A13B]/30"), celula("Tipo de chave", ROT_TIPO[d.tipo] || "Pix")),
    e("div",{className:"grid grid-cols-1 "+BD}, celula("Beneficiário", msg.favorecido || "—")),
    e("div",{className:"flex min-h-8 items-center justify-between gap-2 px-2 py-1 "+BD}, e("span",{className:"min-w-0"}, e("span",{className:"block text-[11px] text-[#8A6A12]"}, "Chave Pix"), e("span",{className:"block break-all text-[13px]"}, d.chave))),
    !msg.numerario && e("span",{className:"px-2 py-1 text-[13px]"}, AVISO_SEM_NUM),
    e("div",{className:"box-border flex w-full min-w-0 items-stretch gap-1.5 p-1.5"},
      e(BotaoCopiar,{texto:mensagemPixPadrao(msg), rot:"Copiar Pix"}),
      p.lado));
}
export { CartaoPixConta };
