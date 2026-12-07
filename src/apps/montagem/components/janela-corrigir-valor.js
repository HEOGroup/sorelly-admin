// Sorelly Admin · montagem — components/janela-corrigir-valor.js
// JANELA "Editar pagamento" (Marcus, 05/12/2026): SÓ a conta do Marcus Hess (a tela esconde o item e o servidor recusa as outras contas).
// Mostra o comprovante, o valor informado, o valor lido pela IA, o valor atual e todo o histórico; grava pela rota do servidor (POST /api/pagamentos/corrigir-valor), atualizando o pagamento que já existe.
import { createPortal } from "react-dom";
import { chamar } from "@/apps/montagem/lib/api";
import { dataHora, fmtCent, fmtDif, resumoCorr } from "@/apps/montagem/domain/correcao-valor";
import { e, useState } from "@/shared/react";

var AZ = "var(--bloco-titulo)", FUNDO = "#1b3463";
var CAMPO = "w-full rounded border border-white/30 bg-[var(--bloco-titulo)] px-1.5 text-center text-[11px] text-white outline-none placeholder:text-white/70 focus-visible:ring-1 focus-visible:ring-white [color-scheme:dark]";   // padrao-ok: janela compacta de 11 px
var BTN = "rounded border border-white/40 bg-[var(--bloco-titulo)] px-3 text-center text-[11px] font-semibold text-white hover:brightness-125 disabled:opacity-60";   // padrao-ok: botão de 11 px
var BTN_AZ = "rounded border border-white/60 bg-[#3f6bb8] px-3 text-center text-[11px] font-semibold text-white hover:brightness-125 disabled:opacity-60";   // padrao-ok: botão principal de 11 px
var ALTO = {height:"22px", lineHeight:"20px"};   // padrao-ok: 22 px
var Lr = function(rot, val, cor){ return e("div",{key:rot, className:"flex justify-between gap-3 border-b border-white/15 py-0.5 text-[11px]"}, e("span",null, rot), e("b",{className:"text-right "+(cor || "")}, val || "—")); };   // padrao-ok: linha de 11 px

// p = {y (item dp), lf (lançamento), pid, nomeRev, informadoPor, valorAtual (reais), leituraCent (valor lido pela IA, centavos ou null), onVer, fechar, aplicar(itens)}
function JanelaCorrigirValor(p){
  var corr = p.pid && p.lf && (p.lf.linhas||[]).filter(function(l){ return l && String(l.pid)===String(p.pid); }).map(function(l){ return l.corr; })[0], rs = resumoCorr(corr, p.informadoPor);
  var atualC = Math.round((Number(p.valorAtual)||0)*100), origC = rs ? rs.orig : atualC;
  var s1 = useState(""), valor = s1[0], setValor = s1[1], s2 = useState(""), motivo = s2[0], setMotivo = s2[1], s3 = useState(""), msg = s3[0], setMsg = s3[1], s4 = useState(false), salvando = s4[0], setSalvando = s4[1];
  var num = parseFloat(String(valor).replace(/\./g, "").replace(",", "."));
  var valido = num>0 && Math.round(num*100)!==atualC && motivo.trim().length>=3;
  var salvar = function(){
    setSalvando(true); setMsg("");
    chamar("POST", "/pagamentos/corrigir-valor", {modo:"manual", pid:p.pid, valor:num, motivo:motivo.trim()}).then(function(r){ if(r && r.itens) p.aplicar(r.itens); p.fechar(); },
      function(err){ setMsg((err && err.message) || "Não consegui salvar."); setSalvando(false); });
  };
  var hist = rs ? rs.hist.slice().reverse() : [];
  return createPortal(e("div",{role:"dialog", "aria-modal":"true", "aria-label":p.pid ? "Editar pagamento" : "Detalhes do pagamento", onMouseDown:function(ev){ if(ev.target===ev.currentTarget && !salvando) p.fechar(); }, className:"fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"},
    e("div",{className:"w-full max-w-[30rem] rounded-md border-2 border-white/40 pb-1.5 text-white", style:{background:FUNDO}},
      e("div",{className:"relative flex items-center justify-center rounded-t-md px-2 py-1", style:{background:AZ}}, e("b",{className:"text-[11px]"}, (p.pid ? "Editar pagamento · " : "Pagamento · ")+(p.nomeRev || (p.lf && p.lf.nome) || "")), e("button",{type:"button", "aria-label":"Fechar", disabled:salvando, onClick:p.fechar, className:"absolute right-1 rounded px-1 text-[11px] font-semibold underline hover:bg-white/20"}, "Fechar")),   // padrao-ok: título de 11 px
      p.pid ? e("div",{className:"mx-2 mt-1"},
        Lr("Valor informado pela representante", fmtCent(origC)),
        Lr("Valor identificado pela IA", p.leituraCent!=null ? fmtCent(p.leituraCent) : "Sem leitura"),
        Lr("Valor atualmente registrado", fmtCent(atualC), rs ? "text-[#F87171]" : ""),
        Lr("Informado por", p.informadoPor || "—"),
        e("div",{className:"mt-1 flex justify-center"}, p.onVer ? e("button",{type:"button", onClick:p.onVer, className:BTN, style:ALTO}, "Ver comprovante") : null)) : null,
      hist.length ? e("div",{className:"mx-2 mt-1 max-h-32 overflow-y-auto rounded border border-white/30"}, e("div",{className:"bg-[var(--bloco-titulo)] px-2 text-center text-[11px] font-semibold"}, "Histórico de alterações"),   // padrao-ok: 11 px
        hist.map(function(h, i){ return e("div",{key:i, className:"border-t border-white/15 px-2 py-0.5 text-center text-[11px] leading-tight"}, dataHora(h.ts)+" · "+(h.origem==="ia" ? "Corrigido pela IA" : "Corrigido por "+h.por)+" · "+fmtCent(h.de)+" → "+fmtCent(h.para)+" ("+fmtDif(h.para-h.de)+")"+(h.motivo && h.origem!=="ia" ? " · "+h.motivo : "")); })) : null,
      p.pid ? e("div",{className:"mx-2 mt-1 grid grid-cols-2 gap-1.5"},
        e("label",{className:"flex flex-col items-center gap-0.5 text-[11px] font-semibold"}, "Novo valor (R$)", e("input",{type:"text", inputMode:"decimal", value:valor, placeholder:"0,00", "aria-label":"Novo valor", onChange:function(ev){ setValor(ev.target.value); }, className:CAMPO, style:ALTO})),
        e("label",{className:"flex flex-col items-center gap-0.5 text-[11px] font-semibold"}, "Motivo da correção", e("input",{type:"text", value:motivo, maxLength:300, "aria-label":"Motivo da correção", onChange:function(ev){ setMotivo(ev.target.value); }, className:CAMPO, style:ALTO}))) : null,
      msg ? e("p",{role:"alert", className:"mx-2 mt-1 text-center text-[11px] text-[#F87171]"}, msg) : null,
      e("div",{className:"mx-2 mt-1.5 flex justify-center gap-2"}, e("button",{type:"button", disabled:salvando, onClick:p.fechar, className:BTN, style:ALTO}, p.pid ? "Cancelar" : "Fechar"), p.pid ? e("button",{type:"button", disabled:!valido || salvando, onClick:salvar, className:BTN_AZ, style:ALTO}, salvando ? "Salvando" : "Salvar") : null))), document.body);
}

export { JanelaCorrigirValor };
