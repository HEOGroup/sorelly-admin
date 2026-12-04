// Sorelly Admin · montagem — pages/PreferenciasKit.js
// Representantes & Kits → Preferências: uma tela só, com duas abas (Listagem, com os resumos dentro dela, e Configurações [Formulário do app e Importar]). Os corpos ficam em pages/preferencias-kit/.
// Lógica e estado (s.pk, ação PK) em domain/preferencias-kit.js.
// Listagem e Relatórios leem TODAS as revendedoras direto do app (GET /api/preferencias-app, só leitura; src/server/preferencias-app.js). Os dados ficam só em memória:
// não vão para o navegador salvo nem para o servidor de módulos. Formulário e Importar continuam no estado local (s.pk).
// 03/12/2026 (Marcus: "padronização definitiva"): as três abas usam a mesma moldura (pages/preferencias-kit/moldura.js), no desenho do Consolidado e das Listagens:
// linha 1 = título e ações, linha 2 = abas, linha 3 = filtros (Listagem e Relatórios) ou seção e ações (Configurações). O endereço antigo preferencias-do-kit abre direto em Configurações.
import { AbaPkFormulario } from "@/apps/montagem/pages/preferencias-kit/Formulario";
import { AbaPkImportar } from "@/apps/montagem/pages/preferencias-kit/Importar";
import { AbaPkRevendedoras } from "@/apps/montagem/pages/preferencias-kit/Revendedoras";
import { AbasPref, BTN_TOPO, F0, FiltrosPref, MolduraPref, SegMini } from "@/apps/montagem/pages/preferencias-kit/moldura";
import { celulaBarra } from "@/apps/montagem/components/visual-consolidado";
import { pkRegioes } from "@/apps/montagem/domain/preferencias-kit";
import { pkLinhasSistema, pkPorRepresentante } from "@/apps/montagem/domain/preferencias-relatorio";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { abaVisivel, aoVoltarParaAba } from "@/apps/montagem/lib/aba-visivel";
import { Ctx, use } from "@/apps/montagem/state/context";
import { e, useEffect, useMemo, useState } from "@/shared/react";

var ABAS = [["rev", "Listagem"], ["cfg", "Configurações"]];   // 04/12/2026: a aba Relatórios saiu; os resumos abrem dentro da Listagem (Resumo.js)
var SECOES = [["form", "Formulário do app"], ["importar", "Importar"]];


// lê do servidor; enquanto o servidor lê o app em segundo plano, pergunta de novo (30/11/2026: espera crescente 3, 6, 12, 24, 48, 60 s, no máximo 8 vezes e só com a aba à vista).
// 18/11/2026: enquanto a lista de kit ativo da DevMaster ainda carrega no servidor (até 2 minutos num servidor novo), pergunta de novo a cada 15 s (até 12 vezes).
// Voltou para a aba com o servidor ainda trabalhando: recomeça a esperar.
function useDadosApp(){
  var sd = useState(null), sx = useState(""), sn = useState(0);
  useEffect(function(){
    if(!apiAtiva()) return undefined;
    var vivo = true, tempo = null, voltas = 0, esperas = 0, trabalhando = false;
    var carrega = function(forcar){ if(tempo){ clearTimeout(tempo); tempo = null; } chamar("GET", "/preferencias-app"+(forcar ? "?atualizar=1" : "")).then(function(j){ if(!vivo) return; sd[1](j); sx[1]("");
      trabalhando = !!((j.status && j.status.rodando) || j.devmasterCarregando);
      if(!abaVisivel()) return;
      if(j.status && j.status.rodando){ if(esperas<8) tempo = setTimeout(function(){ carrega(false); }, Math.min(3000*Math.pow(2, esperas++), 60000)); }
      else if(j.devmasterCarregando && voltas++<12) tempo = setTimeout(function(){ carrega(false); }, 15000); }).catch(function(x){ if(vivo) sx[1](x.message || "Não foi possível ler o app."); }); };
    carrega(sn[0]>0);
    var desligar = aoVoltarParaAba(function(){ if(trabalhando){ esperas = 0; voltas = 0; carrega(false); } });
    return function(){ vivo = false; if(tempo) clearTimeout(tempo); desligar(); };
  }, [sn[0]]);   // eslint-disable-line react-hooks/exhaustive-deps -- sd/sx/sn são estados fixos
  return {dados:sd[0], erro:sx[0], atualizar:function(){ sn[1](sn[0]+1); }};
}

function PreferenciasTela(p){
  var st = useState(p.config ? "cfg" : "rev"), aba = st[0], c = use(), d = c.dispatch, s = c.state;
  var sf = useState(F0), f = sf[0];                       // filtros de Listagem e Relatórios (os mesmos nas duas abas)
  var sc = useState("form"), secao = sc[0];               // dentro de Configurações: Formulário do app ou Importar
  var sr = useState(p.resumo ? "geral" : null), resumo = sr[0];   // resumo aberto na Listagem: null, "geral" ou a chave da categoria
  var app = useDadosApp(), dados = app.dados, rodando = !!(dados && dados.status && dados.status.rodando);
  var sApp = useMemo(function(){
    if(!dados || !dados.revendedoras || !dados.revendedoras.length) return null;
    // registros = última montagem de cada revendedora (Fila de montagem e Listagens, 18/11/2026), para o "Já montado"
    var pk = Object.assign({}, s.pk, {deApp:true, registros:dados.registros || (s.pk && s.pk.registros) || [], revendedoras:dados.revendedoras.map(function(r){ return Object.assign({telefone:"", email:"", criadoEm:""}, r, r.preferencias ? {preferencias:Object.assign({versaoConfig:s.pk.config.versao}, r.preferencias)} : {}); })});
    return Object.assign({}, s, {pk:pk, kits:[], revInternas:[]});   // sem as listagens de demonstração: só as do app
  }, [dados, s]);
  // hora da base, discreta, ao lado do Atualizar: "Base de hoje, 08:12" ou "Base de 02/12, 17:40" (horário de São Paulo)
  var st0 = (dados && dados.status) || {}, falhou = st0.erro || "";
  var baseTxt = (function(){ if(!st0.concluidaEm) return ""; var d = new Date(st0.concluidaEm-3*3600*1000).toISOString(); return (st0.baseDeHoje ? "Base de hoje, " : "Base de "+d.slice(8, 10)+"/"+d.slice(5, 7)+", ")+d.slice(11, 16)+(falhou ? " (a última leitura falhou)" : ""); })();
  var verNoApp = function(){ window.__revTelaIni = "preferencias"; d({type:"ABA", aba:"apps"}); };   // abre o app da revendedora (dentro da tela Apps) já na tela de preferências
  // 18/11/2026: com servidor ligado, Listagem e Relatórios só mostram o que veio do app. Antes, enquanto carregava, apareciam os dados guardados neste navegador
  // (as revendedoras do atendimento interno, todas "Não preencheu") e o aviso de preferências aleatórias, que só vale no modo sem servidor.
  var semApp = function(){ return e("p",{className:"border-b border-white/25 px-3 py-3 text-center text-[11px] text-white"}, app.erro ? "Não foi possível ler as preferências no app: "+app.erro : !dados ? "Lendo as preferências das revendedoras no app…" : "Nenhuma revendedora lida do app ainda. Use Atualizar do app."); };
  var doApp = function(corpo){ return sApp ? e(Ctx.Provider,{value:{state:sApp, dispatch:d}}, corpo) : apiAtiva() ? semApp() : corpo; };
  var base = sApp || s;
  var reg = useMemo(function(){ return pkRegioes(base); }, [base]);
  var reps = useMemo(function(){ return aba==="rev" ? pkPorRepresentante(pkLinhasSistema(base)).map(function(g){ return g.rep; }) : null; }, [base, aba]);
  var antes = celulaBarra("Seção", e(SegMini,{ops:SECOES, valor:secao, aoMudar:sc[1]}));
  var abasEl = e(AbasPref,{abas:ABAS, aba:aba, onMudar:st[1]});   // as abas ficam no lado direito da barra de filtros (03/12/2026)
  var corpo = aba==="rev" ? doApp(e(AbaPkRevendedoras,{f:f, resumo:resumo, setResumo:sr[1]}))
    : secao==="importar" ? e(AbaPkImportar,{antes:antes, depois:abasEl}) : e(AbaPkFormulario,{antes:antes, depois:abasEl});
  var acoes = e("span",{className:"flex items-center gap-1"},   // 04/12/2026 (Marcus): a linha "Origem: app da revendedora… atualizado em…" saiu da tela
    apiAtiva() && e("span",{className:"hidden whitespace-nowrap text-[10px] font-normal text-white md:inline", title:falhou ? "A última leitura falhou. Vale a base anterior: "+falhou : "Hora da última leitura completa do app"}, rodando ? "Atualizando…" : baseTxt),
    apiAtiva() && e("button",{type:"button", disabled:rodando, onClick:app.atualizar, title:"Ler de novo as preferências no app agora", className:BTN_TOPO+" disabled:opacity-50"}, "Atualizar"),
    e("button",{type:"button", onClick:verNoApp, className:BTN_TOPO}, "Ver no app da revendedora"));
  return e(MolduraPref,{acoes:acoes, info:apiAtiva() ? (rodando ? "Atualizando…" : baseTxt) : "",   // no celular a hora da base vai na faixa de baixo do título (não cabe ao lado dos botões)
    filtros:aba==="cfg" ? null : e(FiltrosPref,{f:f, setF:sf[1], reg:reg, reps:reps, abasEl:abasEl, resumo:resumo, setResumo:sApp || !apiAtiva() ? sr[1] : null})}, corpo);
}
function AbaPreferenciasKit(){ return e(PreferenciasTela,{config:true}); }   // Configuração de Preferências (rota preferencias-do-kit): abre em Configurações
function AbaPreferenciasRev(){ return e(PreferenciasTela,{config:false}); }   // Preferências (rota preferencias-das-revendedoras): abre na Listagem
export { AbaPreferenciasKit, AbaPreferenciasRev };
