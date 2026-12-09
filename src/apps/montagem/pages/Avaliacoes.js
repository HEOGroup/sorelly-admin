// Sorelly Admin · montagem — pages/Avaliacoes.js
// Avaliações: UMA tela com abas (Visão geral, Representantes pelas revendedoras e pelo sistema, Kits, Montagem, Funcionários, Configurador).
// Corpos em pages/avaliacoes/. Regras e contas em domain/avaliacoes.js (estado s.av, ações AV).
// 12/11/2026 (Marcus): tela no padrão. Abas da peça AbasTela, sem blocos de números no topo, tudo em tabela com filtro no cabeçalho das colunas (pages/avaliacoes/Tabelas.js e KitsMontadoras.js).
import { Pagina } from "@/apps/montagem/components/padrao";
import { AbasTela } from "@/apps/montagem/components/padrao-fin";
import { AbaAvConfig } from "@/apps/montagem/pages/avaliacoes/Configurador";
import { AbaAvKitsMontadora } from "@/apps/montagem/pages/avaliacoes/KitsMontadoras";
import { AbaAvFuncTabelas, AbaAvMontagemTabelas, AbaAvRepsRevTabela, AbaAvRepsSisTabela, AbaAvVisaoTabelas } from "@/apps/montagem/pages/avaliacoes/Tabelas";
import { useAvAoVivo } from "@/apps/montagem/lib/avaliacoes-servidor";
import { PageHead } from "@/apps/montagem/ui/page";
import { e, useState } from "@/shared/react";

var ABAS = [["geral","Visão geral"], ["revs","Representantes (pelas revendedoras)"], ["sis","Representantes (pelo sistema)"], ["kits","Kits"], ["mont","Montagem"], ["func","Funcionários"], ["cfg","Configurador"]];

// 09/12/2026 (Leonardo): com servidor, perguntas e avaliações das revendedoras vêm do admin antigo (só leitura). Faixa curta com a hora da leitura e o botão de ler de novo.
var horaSP = function(iso){ try { return new Date(iso).toLocaleTimeString("pt-BR", {timeZone:"America/Sao_Paulo", hour:"2-digit", minute:"2-digit"}); } catch(x){ return ""; } };
function FaixaAntigo(p){
  var v = p.v; if(!v.aoVivo && !v.erro && v.pronto) return null;
  var txt = v.erro ? "Não foi possível ler as avaliações do admin antigo: "+v.erro
    : !v.pronto ? "Lendo as avaliações do admin antigo…"
    : "Perguntas e avaliações das revendedoras: lidas do admin antigo"+(v.lidoEm ? " às "+horaSP(v.lidoEm) : "")+" (só leitura; mudanças, por lá).";
  return e("div",{role:v.erro ? "alert" : "status", className:"flex flex-wrap items-center justify-center gap-2 rounded-xl px-3 py-1.5 text-center text-[11px] ring-1 "+(v.erro ? "bg-[#EF4444]/15 text-[#FCA5A5] ring-[#EF4444]/50" : "bg-white/5 text-white/80 ring-white/10")},
    e("span",null, txt),
    v.pronto && e("button",{type:"button", disabled:v.lendo, onClick:function(){ v.atualizar(); }, className:"h-6 rounded-lg bg-white/10 px-2.5 text-[11px] font-bold hover:bg-white/20 disabled:opacity-50"}, v.lendo ? "Lendo…" : "Ler de novo"));
}

function AbaAvaliacoes(){
  var st = useState("geral"), aba = st[0], vivo = useAvAoVivo();
  var corpo = aba==="geral" ? e(AbaAvVisaoTabelas,{ir:st[1]})
    : aba==="revs" ? e(AbaAvRepsRevTabela,null)
    : aba==="sis" ? e(AbaAvRepsSisTabela,null)
    : aba==="kits" ? e(AbaAvKitsMontadora,null)
    : aba==="mont" ? e(AbaAvMontagemTabelas,null)
    : aba==="func" ? e(AbaAvFuncTabelas,null)
    : e(AbaAvConfig,null);
  return e(Pagina,null,
    e(PageHead,{t:"Avaliações", sub:"Avaliação das representantes, dos kits, da montagem e dos funcionários."}),
    e(FaixaAntigo,{v:vivo}),
    e(AbasTela,{abas:ABAS, atual:aba, onMudar:st[1]}),
    e("div",{key:aba, className:"flex flex-col gap-2.5"}, corpo));
}

export { AbaAvaliacoes };
