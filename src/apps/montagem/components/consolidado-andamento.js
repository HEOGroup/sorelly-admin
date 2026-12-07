// Sorelly Admin · montagem — components/consolidado-andamento.js
// Consolidado dos representantes › "Atendimentos em andamento" (Marcus, 05/12/2026): o que a representante já lançou e ainda não finalizou.
// Lê o rascunho que o admin das representantes grava a cada mudança (GET /api/representante/rascunho/andamento). São lançamentos PROVISÓRIOS:
// ficam num bloco à parte e não entram nos totais, nas comissões nem nos recebimentos do Consolidado.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { CLS_FINA_ESPACO } from "@/apps/montagem/components/planilha-cheia";
import { FORMA_LABEL } from "@/apps/montagem/domain/consignado";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { BKC } from "@/apps/montagem/lib/format";
import { nomePropio } from "@/apps/montagem/lib/nome-conta";
import { useAoAbrirEVoltar } from "@/apps/montagem/lib/aba-visivel";
import { e, useState } from "@/shared/react";

var ETAPA = {pedidodata:"Data do pedido", preacerto:"Pré-acerto", calcacerto:"Calculadora do acerto", assinaracerto:"Assinatura do acerto", entregakit:"Entrega do kit", confkit:"Conferência do kit", confdev:"Conferência da devolução", assinarrepos:"Assinatura da reposição", reposicao:"Reposição", rev:"Ficha da revendedora"};
var nn = function(t){ return String(t||"").replace(/^Representante\s+/i, "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); };
var dh = function(ts){ if(!ts) return "—"; var d = new Date(ts), p = function(n){ return String(n).padStart(2, "0"); }; return p(d.getDate())+"/"+p(d.getMonth()+1)+" "+p(d.getHours())+":"+p(d.getMinutes()); };
var dinheiro = function(v){ return v>0.004 ? BKC(v) : "—"; };
var qtd = function(v){ return v>0 ? String(v) : "—"; };

// props: rep (nome da representante filtrada no Consolidado, ou "" para todas), finalizados (ids dos kits que já têm acerto registrado: não aparecem aqui)
function BlocoEmAndamento(p){
  var st = useState(null), itens = st[0], setItens = st[1];
  var sa = useState(false), aberto = sa[0], setAberto = sa[1];
  // busca ao abrir a tela e ao voltar para a aba (sem relógio no navegador)
  useAoAbrirEVoltar(function(){ if(!apiAtiva()) return;
    chamar("GET", "/representante/rascunho/andamento").then(function(r){ setItens((r && r.itens) || []); }).catch(function(){ setItens(function(a){ return a || []; }); }); }, []);
  var fin = p.finalizados || {}, alvo = nn(p.rep), p2 = function(n){ return String(n).padStart(2, "0"); }, dia = function(ts){ var d = new Date(ts); return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate()); };
  var jaFechou = function(x){ if(fin[String(x.kitId)]) return true; var u = fin["rev:"+String(x.rev||"").trim().toLowerCase()]; return !!u && !!x.inicio && u>=dia(x.inicio); };   // acerto da mesma revendedora registrado no dia do rascunho ou depois: o atendimento já terminou
  var linhas = (itens || []).filter(function(x){ return !jaFechou(x) && (!alvo || nn(x.por)===alvo || nn(x.rep)===alvo); }).map(function(x){ var pg = x.pagamentos || [];
    return {id:x.rep+"|"+x.kitId, rep:nomePropio(x.por || x.rep), rev:x.rev || "—", etapa:ETAPA[x.tela] || "Em atendimento", inicio:dh(x.inicio), em:dh(x.em), venda:x.venda, garantia:x.garantia, pecas:x.pecasLidas, trocas:x.trocas, brindes:x.brindes, brindesValor:x.brindesValor, prox:x.proximoMes,
      pagTxt:pg.length ? pg.map(function(q){ return (FORMA_LABEL[q.forma] || q.forma || "Pagamento")+" "+BKC(q.valor||0)+(q.comp ? " (comprovante)" : ""); }).join(" + ") : "—", pagTot:pg.reduce(function(t, q){ return t+(Number(q.valor)||0); }, 0)}; });
  if(!linhas.length) return null;
  return e(BlocoPainel,{titulo:"Atendimentos em andamento · "+linhas.length+" · não finalizados", compacto:true, aoTitulo:function(){ setAberto(!aberto); }, fechado:!aberto},
    aberto && e("div",{className:CLS_FINA_ESPACO, style:{"--lh":"22px"}}, e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true, vazio:"Nenhum atendimento em andamento.", linhas:linhas, cols:[
      {k:"rep", t:"Representante"}, {k:"rev", t:"Revendedora"}, {k:"etapa", t:"Etapa atual"}, {k:"inicio", t:"Início"}, {k:"em", t:"Última alteração"},
      {k:"venda", t:"Venda lançada", render:dinheiro}, {k:"garantia", t:"Crédito de garantia", render:dinheiro}, {k:"pecas", t:"Peças bipadas", render:qtd}, {k:"trocas", t:"Trocas", render:qtd},
      {k:"brindes", t:"Brindes", render:qtd}, {k:"brindesValor", t:"Valor dos brindes", render:dinheiro}, {k:"prox", t:"Peças do próximo mês", render:qtd},
      {k:"pagTxt", t:"Pagamentos lançados (provisórios)"}, {k:"pagTot", t:"Total lançado", render:dinheiro}]})));
}
export { BlocoEmAndamento };
