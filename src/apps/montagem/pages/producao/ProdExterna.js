// Sorelly Admin · montagem — pages/producao/ProdExterna.js
// Produção › PRODUÇÃO EXTERNA (Dávila, Leci, Didi): só o CONTROLE DAS PEÇAS — Estoque com ela e Movimentações lado a lado (o botão "+ Estoque enviado" lança o que a Sorelly mandou).
// Marcus, 22/11/2026: "Dinheiro de novembro, Peças de novembro e Com ela agora ficam em Pagamento por produção; aqui fica o estoque e as movimentações"; os Pagamentos por quinta-feira também saíram daqui (moram em Pagamento por produção).
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { listaExternas, pessoaDaProducao, situacaoCasa } from "@/apps/montagem/domain/producao";
import { AbaProdPecasCasa } from "@/apps/montagem/pages/producao/ProdPecasCasa";
import { Aviso, CAMPO_FAIXA, FaixaAzul, MIUDA, Raiz, emCasca, usePr } from "@/apps/montagem/pages/producao/visualProd";
import { e, useState } from "@/shared/react";

function AbaProdExterna(props){
  var x = usePr(), sP = useState("Davila Aline");
  if(!x.admin && !x.leitura) return e(Raiz,null, e(BlocoPainel,{titulo:"Produção externa", compacto:true}, e(Aviso,null, "Somente a diretoria acessa.")));
  // Amanda Gonçalves = Amanda de Miranda; Amanda de Oliveira é OUTRA pessoa (Marcus, 02/12/2026): o seletor mostra um nome por pessoa; o estoque de cada nome de origem continua separado, sem mexer no histórico.
  var origens = listaExternas(x.pr), pessoas = origens.map(pessoaDaProducao).filter(function(v, i, a){ return a.indexOf(v)===i; }), func = pessoas.indexOf(props && props.pessoaFixa!==undefined ? props.pessoaFixa : sP[0])>=0 ? (props && props.pessoaFixa!==undefined ? props.pessoaFixa : sP[0]) : pessoas[0];   // pessoaFixa: a barra de filtros da tela Estoque manda a pessoa (02/12/2026)
    // Dávila, Leci, Didi: cada uma com o seu estoque e as suas peças
  var nomes = origens.filter(function(o){ return pessoaDaProducao(o)===func; }), comEstoque = nomes.filter(function(o){ return situacaoCasa(x.pr, o).linhas.length>0; }); if(!comEstoque.length) comEstoque = nomes.slice(0, 1);
  return emCasca(props && props.semRaiz, MIUDA,
    e(BlocoPainel,{titulo:"Estoque em posse das produtoras", dir:func, compacto:true}, props && props.pessoaFixa!==undefined ? null : e(FaixaAzul,null,
      e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Pessoa", e("select",{value:func, "aria-label":"Pessoa", onChange:function(ev){ sP[1](ev.target.value); }, className:CAMPO_FAIXA+" w-48 cursor-pointer"}, pessoas.map(function(n){ return e("option",{key:n, value:n}, n); }))))),
    comEstoque.map(function(o){ return e(AbaProdPecasCasa,{key:"k"+o, func:o, semRaiz:true}); }));
}
export { AbaProdExterna };
