// Sorelly Admin · montagem — pages/preferencias-kit/Importar.js
// Configurações › Importar: cola tabela ou JSON, mostra a prévia do plano (criar, atualizar, erro por linha) e só então grava.
// 03/12/2026 (Marcus: "padronização definitiva"): só a apresentação mudou (barra de ações em forma de tabela, blocos azuis e tabelas finas). Formatos, validação, prévia, erros, confirmação e gravação são os mesmos.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { BarraTabela } from "@/apps/montagem/components/planilha-cheia";
import { SelConsolidado, celulaBarra } from "@/apps/montagem/components/visual-consolidado";
import { formatarDataHora, pkModeloTabela, pkPlanejarImportacao } from "@/apps/montagem/domain/preferencias-kit";
import { TabFina, ladoDireito, refRolagem } from "@/apps/montagem/pages/preferencias-kit/moldura";
import { Area, Bt, Selo, Vazio, usePk } from "@/apps/montagem/pages/preferencias-kit/visual";
import { e, useMemo, useState } from "@/shared/react";

var MAX_LINHAS = 50;
var ACAO = {criar:["Criar", "#4ADE80", "plus-circle"], atualizar:["Atualizar", "#60A5FA", "arrows-clockwise"], erro:["Erro", "#F87171", "warning-circle"]};

function AbaPkImportar(p){
  var ctx = usePk(), s = ctx.s, pk = ctx.pk;
  var st = useState({texto:"", modo:"mesclar", copiado:false, tudo:false}), v = st[0];
  var set = function(k, x){ var c = Object.assign({}, v); c[k] = x; st[1](c); };
  var plano = useMemo(function(){ return pkPlanejarImportacao(s, v.texto, {modo:v.modo}); }, [s.pk, v.texto, v.modo]);
  var validas = plano.resumo.criar+plano.resumo.atualizar;
  var temTexto = v.texto.trim().length>0;
  var copiar = function(){
    var t = pkModeloTabela(s);
    var ok = function(){ var c = Object.assign({}, v); c.copiado = true; st[1](c); setTimeout(function(){ st[1](function(a){ return Object.assign({}, a, {copiado:false}); }); }, 2200); };
    try { navigator.clipboard.writeText(t).then(ok, function(){ set("texto", t); }); } catch(x){ set("texto", t); }
  };
  var importar = function(){ pk("importar", {texto:v.texto, modo:v.modo}); st[1]({texto:"", modo:v.modo, copiado:false, tudo:false}); };
  var imps = (s.pk.importacoes||[]).slice().reverse();
  var linhas = v.tudo ? plano.linhas : plano.linhas.slice(0, MAX_LINHAS);
  var peq = "!h-[16px]";
  return e("div",{className:"flex min-h-0 flex-1 flex-col"},
    e(BarraTabela,null, p.antes,
      celulaBarra("Respostas já existentes", e(SelConsolidado,{valor:v.modo, aoMudar:function(x){ set("modo", x); }, rotulo:"Respostas já existentes", ops:[["mesclar", "Mesclar: mantém o que já respondeu e acrescenta o novo"], ["substituir", "Substituir: troca todas as respostas pelas da importação"]]})),
      celulaBarra("Resumo da importação", e("span",{className:"whitespace-nowrap text-[10px] font-normal text-white"}, "A criar "+plano.resumo.criar+" · A atualizar "+plano.resumo.atualizar+" · Com erro "+plano.resumo.erros)),
      celulaBarra("Ações", e("div",{className:"flex items-center gap-1"},
        e(Bt,{ic:v.copiado ? "check" : "copy", className:peq, onClick:copiar, titulo:"Copia as colunas conforme os blocos atuais do formulário"}, v.copiado ? "Modelo copiado" : "Modelo da tabela"),
        temTexto && e(Bt,{ic:"x-circle", className:peq, onClick:function(){ set("texto", ""); }}, "Limpar"),
        e(Bt,{tipo:"forte", ic:"upload-simple", className:peq, disabled:validas===0, onClick:importar}, validas ? "Importar "+validas+(validas===1 ? " linha" : " linhas") : "Importar"))),
      ladoDireito(p.depois)),
    e("div",{ref:refRolagem, className:"flex min-h-0 flex-1 flex-col overflow-y-auto"},
      e(BlocoPainel,{titulo:"Dados para importar", compacto:true}, e("div",{className:"p-1.5"},
        e(Area,{v:v.texto, rot:"Tabela ou JSON", ph:"Cole aqui a tabela (com cabeçalho na primeira linha) ou o JSON.", rows:8, className:"font-mono text-[11px]!", set:function(x){ set("texto", x); }}))),
      e(BlocoPainel,{titulo:"Prévia da importação", compacto:true},
        !temTexto && e(Vazio,{ic:"file-arrow-up"}, "Cole os dados para ver a prévia."),
        plano.avisosGlobais.map(function(a, i){ return e("p",{key:i, className:"border-b border-white/25 px-3 py-0.5 text-center text-[10px] text-[#FDE68A]"}, a); }),
        plano.linhas.length>0 && e(TabFina,{key:"previa", chave:"indice", cols:[{k:"indice", t:"Linha"}, {k:"nome", t:"Nome"}, {k:"acaoTxt", t:"Ação", render:function(_, l){ var a = ACAO[l.acao]; return e(Selo,{cor:a[1], ic:a[2]}, a[0]); }}, {k:"notasTxt", t:"Observações"}],
          linhas:linhas.map(function(l){ var notas = l.erros.concat(l.avisos); return Object.assign({}, l, {nome:l.nome || "—", acaoTxt:ACAO[l.acao][0], notasTxt:notas.length ? notas.join(" ") : "—"}); })}),
        plano.linhas.length>MAX_LINHAS && e("div",{className:"flex justify-center border-t border-white/25 py-0.5"}, e(Bt,{className:peq, onClick:function(){ set("tudo", !v.tudo); }}, v.tudo ? "Ver menos" : "Ver todas ("+plano.linhas.length+")"))),
      e(BlocoPainel,{titulo:"Histórico das importações", compacto:true},
        imps.length===0 ? e(Vazio,{ic:"clock-counter-clockwise"}, "Nenhuma importação realizada.")
          : e(TabFina,{key:"hist", chave:"id", cols:[{k:"quando", t:"Data"}, {k:"por", t:"Por"}, {k:"linhas", t:"Linhas"}, {k:"criadas", t:"Novas"}, {k:"atualizadas", t:"Atualizadas"}, {k:"erros", t:"Erros"}],
            linhas:imps.map(function(i){ return Object.assign({}, i, {quando:formatarDataHora(i.em)}); })}))));
}

export { AbaPkImportar };
