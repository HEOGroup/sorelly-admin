// Sorelly Admin · montagem — pages/link-pagamento/SolicitacoesAcertos.js
// Link de pagamento › Solicitações de acertos (07/12/2026, Marcus): os links que o Financeiro pede pelo Direcionar (Financeiro › Pagamentos › Direcionar).
// 19/12/2026 (Nickolas): virou "Links de acerto": entram também os pedidos do Atendimento Sorelly (paraAtendimento). Coluna Origem = Atendimento ou Representante.
// Cada pedido já traz acerto, pagamento, revendedora, representante, valor, parcelas e conta: a Ana não digita nada de novo.
// É o MESMO pedido das Solicitações (lp.solicitacoes, origemAcerto): gerar o link e registrar o pagamento seguem o procedimento de sempre (sol_mover).
// O estado do link volta sozinho para a linha do pagamento no Direcionar. A conta (CNPJ) é só para uso interno; nunca vai para a revendedora.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { Pagina } from "@/apps/montagem/components/padrao";
import { CLS_FINA_ESPACO, PAGINA_CHEIA, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { nomeDe } from "@/apps/montagem/domain/equipe";
import { ROTULO_STATUS, formatarReais, meioDe, nomeMeio, origemDoLink, tipoDoLink } from "@/apps/montagem/domain/link-pagamento";
import { caminhoDaAba } from "@/apps/montagem/router/slugs";
import { use } from "@/apps/montagem/state/context";
import { e, useMemo } from "@/shared/react";
import { useNavigate } from "react-router-dom";

var BT = "h-[18px] rounded border border-white/40 bg-white/10 px-1.5 text-[10px] leading-none text-white hover:bg-white/25";
var COR = {solicitado:"#f5c14b", gerado:"#60A5FA", pago:"#4ADE80", comprovante:"#4ADE80"};
var hora = function(iso){ var m = String(iso||"").match(/^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})/); return m ? m[2]+"/"+m[1]+" "+m[3]+":"+m[4] : ""; };

function AbaLpSolicitacoesAcertos(){
  var cx = use(), s = cx.state, d = cx.dispatch, por = nomeDe(s.usuario), navigate = useNavigate();
  var sols = (s.lp && s.lp.solicitacoes) || [];
  var linhas = useMemo(function(){ return sols.filter(function(x){ return tipoDoLink(x)==="acerto"; }).map(function(x){
    return {id:x.id, ts:x.criadoEm || "", horario:hora(x.criadoEm), origem:origemDoLink(x), rep:x.representante || "Sorelly", rev:x.revendedora, valor:x.valor, parcelas:(x.parcelas||1)+"x",
      conta:x.contaInterna || (x.meioId && meioDe({lp:s.lp}, x.meioId) ? nomeMeio(meioDe({lp:s.lp}, x.meioId)) : "") || "A definir", status:ROTULO_STATUS[x.status] || x.status, st:x.status, acao:""}; })
    .sort(function(a, b){ return String(b.ts).localeCompare(String(a.ts)); }); }, [sols, s.lp]);
  var acao = function(v, l){
    if(l.st==="solicitado") return e("button",{type:"button", className:BT, title:"Marca o link como gerado (mesmo passo do quadro de Solicitações)", onClick:function(){ d({type:"LP", op:"sol_mover", id:l.id, para:"gerado", por:por}); }}, "Link gerado");
    if(l.st==="gerado") return e("button",{type:"button", className:BT, title:"Abre as Solicitações para registrar o pagamento com o comprovante", onClick:function(){ navigate(caminhoDaAba("linkpag")); }}, "Registrar pagamento");
    return "—"; };
  var cols = [{k:"horario", t:"Horário"}, {k:"origem", t:"Origem"}, {k:"rep", t:"Representante"}, {k:"rev", t:"Revendedora"}, {k:"valor", t:"Valor", fmt:formatarReais}, {k:"parcelas", t:"Parcelas"}, {k:"conta", t:"Conta"},
    {k:"status", t:"Status", render:function(v, l){ return e("span",{style:{color:COR[l.st] || "#FFFFFF"}}, v); }}, {k:"acao", t:"Ação", render:acao}];
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    e(BlocoPainel,{titulo:"Links de acerto", compacto:true},
      e("div",{ref:refCheia(), className:CLS_FINA_ESPACO},
        e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, cols:cols, linhas:linhas, chave:"id",
          vazio:"Nenhum link de acerto."}))));
}

export { AbaLpSolicitacoesAcertos };
