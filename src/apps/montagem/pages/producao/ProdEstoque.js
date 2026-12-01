// Sorelly Admin · montagem — pages/producao/ProdEstoque.js
// Produção › ESTOQUE (01/12/2026, Marcus: "reduzir as seis telas para três: Produção, Estoque, Fechamento"). Junta, sem tirar nenhuma função:
//   (1) Estoque geral = "Estoque · todos" com valor de custo e de venda (era um bloco da tela Produção; só Diretoria, por causa do custo);
//   (2) Estoque em posse das produtoras = estoque e movimentações de cada pessoa, com "+ Estoque enviado" (era Produção externa);
//   (3) Envio e devolução = notas NS e ND, com o histórico das notas e o botão Copiar nota (era Envio e devolução).
// Permissão por BLOCO (não por tela): Diretoria vê tudo; RH e quem consulta (producao_ver, producao_externa) vê (2) e (3) só para ler; quem tem producao_envio (Rayssa, Graziella, Sandra...) vê só (3), como antes.
// BARRA DE FILTROS ÚNICA (02/12/2026, Marcus: "manter somente a barra de filtros superior, eliminando filtros repetidos"): Pessoa, Mês e Movimentação ficam no topo e valem para todos os blocos; os blocos não têm mais filtro próprio.
// Pessoa vale para o estoque geral, o estoque em posse e as notas; Mês e Movimentação valem para as notas (o estoque é o de agora). A Amanda aparece com um nome só.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { listaExternas, nomeMes, pessoaDaProducao } from "@/apps/montagem/domain/producao";
import { AbaProdExterna } from "@/apps/montagem/pages/producao/ProdExterna"; // performance-ok: o Estoque e o Fechamento juntam telas antigas do mesmo setor (01/12/2026); as rotas antigas deixaram de existir, então não há pacote repetido
import { ProdModelos } from "@/apps/montagem/pages/producao/ProdModelos"; // performance-ok: o Estoque e o Fechamento juntam telas antigas do mesmo setor (01/12/2026); as rotas antigas deixaram de existir, então não há pacote repetido
import { AbaProdNotas } from "@/apps/montagem/pages/producao/ProdNotas"; // performance-ok: o Estoque e o Fechamento juntam telas antigas do mesmo setor (01/12/2026); as rotas antigas deixaram de existir, então não há pacote repetido
import { Aviso, FaixaAzul, MIUDA, MenuFaixa, Raiz, usePr } from "@/apps/montagem/pages/producao/visualProd";
import { e, useState } from "@/shared/react";

var cap = function(t){ return t ? t.charAt(0).toUpperCase()+t.slice(1) : t; };

function AbaProdEstoque(){
  var x = usePr(), sP = useState("todas"), sM = useState("todos"), sT = useState("todos");
  if(!x.admin && !x.leitura && !x.envia) return e(Raiz,null, e(BlocoPainel,{titulo:"Estoque", compacto:true}, e(Aviso,null, "Somente a diretoria e quem tem a autorização de estoque ou de envio e devolução acessam.")));
  var veEstoque = x.admin || x.leitura;   // quem só envia (envia) vê apenas o bloco Envio e devolução
  var origens = listaExternas(x.pr), notas = x.pr.notas || [];
  var pessoas = origens.map(pessoaDaProducao).concat(notas.map(function(n){ return pessoaDaProducao(n.func); })).filter(function(v, i, a){ return v && a.indexOf(v)===i; }).sort();
  var meses = notas.map(function(n){ return String(n.dia).slice(0, 7); }).filter(function(v, i, a){ return v && a.indexOf(v)===i; }).sort().reverse();
  var fP = pessoas.indexOf(sP[0])>=0 ? sP[0] : "todas", fM = meses.indexOf(sM[0])>=0 ? sM[0] : "todos", fT = sT[0];
  // o estoque é por nome de origem (a Amanda tem mais de um): usa o primeiro nome de origem da pessoa escolhida; "" = todos
  var origemDe = fP==="todas" ? "" : (origens.filter(function(o){ return pessoaDaProducao(o)===fP; })[0] || fP);
  var barra = e(BlocoPainel,{key:"barra", titulo:"Estoque", dir:fP==="todas" ? "Todas as pessoas" : fP, compacto:true},
    e(FaixaAzul,null,
      e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Pessoa", e(MenuFaixa,{aria:"Pessoa", valor:fP, larg:"w-52", grupos:[{t:"", itens:[["todas", "Todas as pessoas"]].concat(pessoas.map(function(n){ return [n, n]; }))}], onChange:function(v){ sP[1](v); }})),
      e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Mês das notas", e(MenuFaixa,{aria:"Mês das notas", valor:fM, larg:"w-44", grupos:[{t:"", itens:[["todos", "Todos os meses"]].concat(meses.map(function(m){ return [m, cap(nomeMes(Number(m.slice(0, 4)), Number(m.slice(5, 7))))]; }))}], onChange:function(v){ sM[1](v); }})),
      e("label",{className:"flex items-center gap-2 text-[13px] font-semibold text-white"}, "Movimentação", e(MenuFaixa,{aria:"Tipo de movimentação", valor:fT, larg:"w-44", grupos:[{t:"", itens:[["todos", "Saída e devolução"], ["Saída", "Saída"], ["Devolução", "Devolução"]]}], onChange:function(v){ sT[1](v); }}))));
  return e(Raiz,{cls:MIUDA},
    barra,
    x.admin && e(ProdModelos,{key:"geral", parte:"estoque", pessoaFixa:origemDe}),
    veEstoque && e(AbaProdExterna,{key:"posse", semRaiz:true, pessoaFixa:fP==="todas" ? "" : fP}),
    e(AbaProdNotas,{key:"notas", semRaiz:true, filtros:{mes:fM, pessoa:fP, tipo:fT}}));
}
export { AbaProdEstoque };
