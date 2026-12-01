// Sorelly Admin · montagem — pages/producao/ProdEstoque.js
// Produção › ESTOQUE (01/12/2026, Marcus: "reduzir as seis telas para três: Produção, Estoque, Fechamento"). Junta, sem tirar nenhuma função:
//   (1) Estoque geral = "Estoque · todos" com valor de custo e de venda (era um bloco da tela Produção; só Diretoria, por causa do custo);
//   (2) Estoque em posse das produtoras = estoque e movimentações de cada pessoa, com "+ Estoque enviado" (era Produção externa);
//   (3) Envio e devolução = notas NS e ND, com o histórico das notas e o botão Copiar nota (era Envio e devolução).
// Permissão por BLOCO (não por tela): Diretoria vê tudo; RH e quem consulta (producao_ver, producao_externa) vê (2) e (3) só para ler; quem tem producao_envio (Rayssa, Graziella, Sandra...) vê só (3), como antes.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { AbaProdExterna } from "@/apps/montagem/pages/producao/ProdExterna"; // performance-ok: o Estoque e o Fechamento juntam telas antigas do mesmo setor (01/12/2026); as rotas antigas deixaram de existir, então não há pacote repetido
import { ProdModelos } from "@/apps/montagem/pages/producao/ProdModelos"; // performance-ok: o Estoque e o Fechamento juntam telas antigas do mesmo setor (01/12/2026); as rotas antigas deixaram de existir, então não há pacote repetido
import { AbaProdNotas } from "@/apps/montagem/pages/producao/ProdNotas"; // performance-ok: o Estoque e o Fechamento juntam telas antigas do mesmo setor (01/12/2026); as rotas antigas deixaram de existir, então não há pacote repetido
import { Aviso, MIUDA, Raiz, usePr } from "@/apps/montagem/pages/producao/visualProd";
import { e } from "@/shared/react";

function AbaProdEstoque(){
  var x = usePr();
  if(!x.admin && !x.leitura && !x.envia) return e(Raiz,null, e(BlocoPainel,{titulo:"Estoque", compacto:true}, e(Aviso,null, "Somente a diretoria e quem tem a autorização de estoque ou de envio e devolução acessam.")));
  var veEstoque = x.admin || x.leitura;   // quem só envia (envia) vê apenas o bloco Envio e devolução
  return e(Raiz,{cls:MIUDA},
    x.admin && e(ProdModelos,{key:"geral", parte:"estoque"}),
    veEstoque && e(AbaProdExterna,{key:"posse", semRaiz:true}),
    e(AbaProdNotas,{key:"notas", semRaiz:true}));
}
export { AbaProdEstoque };
