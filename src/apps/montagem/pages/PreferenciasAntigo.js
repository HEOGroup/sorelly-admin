// Sorelly Admin · montagem — pages/PreferenciasAntigo.js
// Representantes & Kits → Preferências antigo (01/12/2026, Marcus: "puxa esse montagem dos kit pra uma tela do Representante & kits · Preferências Antigo coloca nome").
// É a Fila de montagem do admin antigo (/projetos/montagem): TODAS as revendedoras do app com o resumo das preferências e se o kit já foi montado
// depois da última atualização delas. Clicar na revendedora abre a área de montar que já existia (pages/fila-montagem/Montar.js: blocos, Iniciar, Concluir).
// Servidor: GET /api/montagem/fila (src/server/montagem-kit.js, migrado do antigo em 18/11/2026). Acesso igual ao antigo: setor Montagem e Diretoria.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { Pagina } from "@/apps/montagem/components/padrao";
import { BarraTabela, BuscaMini, CampoMini, CelulaBarra, CLS_FINA_ESPACO, PAGINA_CHEIA, refCheia } from "@/apps/montagem/components/planilha-cheia";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { dataBR, dataHoraBR, diaSP, SemServidor, useServidor } from "@/apps/montagem/pages/fila-montagem/comum";
import { apiAtiva } from "@/apps/montagem/lib/api";
import { e, React, useMemo, useState } from "@/shared/react";

// a área de montar só é baixada quando a pessoa clica numa revendedora (docs/PERFORMANCE.md, P4)
var MontarKit = React.lazy(function(){ return import("@/apps/montagem/pages/fila-montagem/Montar").then(function(m){ return {default:m.MontarKit}; }); });

var semAcento = function(t){ return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
var VISOES = [["todas", "Todas"], ["montar", "A montar"], ["montado", "Já montado"], ["sem", "Sem preferências"]];
var COLS = [
  {k:"nome", t:"Revendedora"},
  {k:"cidade", t:"Cidade"},
  {k:"prefs", t:"Preferências", cor:function(l){ return l.temPreferencias ? "" : "text-[#F87171]"; }},
  {k:"categorias", t:"Categorias respondidas"},
  {k:"metal", t:"Ouro e prata"},
  {k:"atualizadas", t:"Atualizadas em"},
  {k:"ultima", t:"Última montagem"},
  {k:"situacao", t:"Situação", cor:function(l){ return l.jaMontado ? "text-[#4ADE80]" : l.temPreferencias ? "text-[#FBBF24]" : ""; }}];

function AbaPreferenciasAntigo(){
  var fila = useServidor(apiAtiva() ? "/montagem/fila" : ""), d = fila.dados;
  var sb = useState(""), busca = sb[0], setBusca = sb[1];
  var sv = useState("todas"), visao = sv[0], setVisao = sv[1];
  var sm = useState(null), montar = sm[0], setMontar = sm[1];   // id da revendedora aberta na área de montar
  var linhas = useMemo(function(){
    var q = semAcento(busca).trim();
    return ((d && d.revendedoras) || []).filter(function(r){
      if(visao==="montar" && (r.jaMontado || !r.temPreferencias)) return false;
      if(visao==="montado" && !r.jaMontado) return false;
      if(visao==="sem" && r.temPreferencias) return false;
      return !q || semAcento(r.nome).indexOf(q)>=0 || semAcento(r.cidade).indexOf(q)>=0;
    }).map(function(r){
      return {id:r.id, nome:r.nome, temPreferencias:r.temPreferencias, jaMontado:r.jaMontado,
        cidade:[r.cidade, r.estado].filter(Boolean).join(" · ") || "—",
        prefs:r.temPreferencias ? "Respondidas" : "Sem resposta",
        categorias:r.temPreferencias ? r.categorias : "—",
        metal:r.ouro==null ? "—" : "Ouro "+Math.round(r.ouro)+"% · Prata "+Math.round(r.prata)+"%",
        atualizadas:r.atualizadoEm ? dataBR(diaSP(r.atualizadoEm)) : "—",
        ultima:r.ultimaMontagem ? dataHoraBR(r.ultimaMontagem) : "—",
        situacao:r.jaMontado ? "Já montado" : r.temPreferencias ? "A montar" : "Sem preferências"};
    });
  }, [d, busca, visao]);

  if(!apiAtiva()) return e(Pagina,null, e(SemServidor));
  if(montar!=null) return e(Pagina,null, e(React.Suspense,{fallback:null}, e(MontarKit,{key:montar, id:montar, voltar:function(){ setMontar(null); fila.recarregar(); }})));
  var titulo = "Preferências antigo" + (d && d.lendoApp ? " · lendo o app" : "");
  return e(Pagina,{className:PAGINA_CHEIA+" [&_*]:!normal-case"},
    e(BlocoPainel,{titulo:titulo, compacto:true},
      e(BarraTabela,null,
        e(CelulaBarra,{rotulo:"Buscar"}, e(BuscaMini,{valor:busca, aoMudar:setBusca, rotulo:"Buscar revendedora ou cidade"})),
        e(CelulaBarra,{rotulo:"Visão"}, e(CampoMini,{valor:visao, aoMudar:setVisao, rotulo:"Visão", ops:VISOES}))),
      e("div",{ref:refCheia(), className:CLS_FINA_ESPACO},
        e(TabelaPlanilha,{fina:true, grade:true, semCaixaAlta:true, semContagem:true, semLimpar:true, semMao:true,
          cols:COLS, linhas:linhas, chave:"id", alturaMax:"calc(100vh - 6.6rem)", limite:6000,
          aoClicar:function(l){ setMontar(l.id); },
          vazio:fila.erro ? fila.erro : fila.carregando || !d ? "Carregando as revendedoras do app." : "Nenhuma revendedora."}))));
}

export { AbaPreferenciasAntigo };
