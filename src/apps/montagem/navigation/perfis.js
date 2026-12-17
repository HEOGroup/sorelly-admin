// Sorelly Admin · montagem e bipagem — navigation/perfis.js
// Quais telas cada GRUPO de acesso abre. O padrão fica aqui; o RH ajusta em RH → Acessos por setor (state.acessos vale sobre o padrão).
// supervisao = só os sócios (Marcus, Anamaria, Lucas): acesso total, fixo. Quem está em cada grupo: grupoDe() em domain/equipe.js.
import { ABAS } from "@/apps/montagem/navigation/abas";

var TODAS = ABAS.map(function(a){ return a[0]; });
// Telas dos Configuradores: Direção e família abrem tudo menos estas
var CONFIGURADORES = ["config","comconfig","knconfigurador","configrep","rhconfig"];
var ABAS_PERFIL = {supervisao:null, bipadora:["meudesemp","painel","condicionais","consolidado","intrevs","intlist","intbipenv","intcalc","intcons","consrep","celfunc"],   // listagens (representantes e internas), calculadora, condicionais, consolidados; Equipe e Registros só Deysiane e Diretoria.
  montadora:["painel","celfunc","producao","prefkit","prefantigo","consrep"],   // Montagem de kits e Encomendas (27/10/2026): listagens sem valor, app, produção e preferências; sem dinheiro, Equipe e comissões
  kitnovo:["kitnovo","knpendencias","knconsolidado","knregras","knrepresentantes","knentregues","knconfigurador","aprovacaocad","desempenhocad","indicacoes","indresgates","indretiradas","indrevs","indhistorico","msgcad","repcad","consrep"], listagens:["painel","kitnovo","condicionais","celfunc","consrep"],
  agendamento:["agpainel","agrevs","agreps","agabertura","agconfig","agatividades","agpedidosapp","aganalises","aghistorico","consrep","inadimp","dinheiro","intrevs","intlist","intcalc","intcons","expositores","compras","cesol"], financeiro:["finpessoas","finbancos","fincontas","finformas","finnumerarios","findestinos","findm","ffgrupo","resultado","previsaocaixa","revreceber","previsaofat","intcons","cfvisao","cfdevendo","cfquitados","cfrelatorio","cffunc","cfconfig","fiscal","limitefat","cnpjs","direcionar","dirregras","pagauto","ctapagar","ctalista","pagaspordia","chavespixbanco","emprestimos","chavespix","adquirentes","comlink","compras","cequadro","ceplanilha","cevisao","ceestoque","gfpainel","gfcompras","gfestoque","gfkits","gfvendas","cemov","cesol","cecad","cecfg","cadpecas","cpsol","cpctrl","cppecas","cpfp","cpfe","cpouro","cpbanho","cplotes","cpcalc","cpforn","cpdev","cpcfg","estoquesorelly","linkrel","cfregras","pfresumo","pflanc","pfneg","pfmaq","pfforn","pfcadastro","pfprest","dinheiro","comisstodos","agbonus","agmetas","comdatas","comisbip","comismont","comisint","comcad","cominad","consrep","comissoes","inadimp","caixa"],
  familia:TODAS.filter(function(k){ return CONFIGURADORES.indexOf(k)<0 && k.indexOf("marcus")!==0 && k.indexOf("pont")!==0; }),   // "pont" = Pontual (empresa do Valdir): só a supervisão abre
  supervisora:TODAS.filter(function(k){ return k!=="simkits" && k.indexOf("marcus")!==0 && k.indexOf("pont")!==0; }),                       // Deysiane: como era (tudo)
  cadastropecas:["consrep","cpcompras","cadpecas","cpsol","cpctrl","cppecas","cpfp","cpfe","cpouro","cpbanho","cplotes","cpcalc","cpforn","cpdev","cpcfg"],          // Rayssa e Graziella
  linkcadastro:["consrep","linkpag","linkacertos","linkrel","linkcomp","linkdesc","linkhist","linkanal","linktaxas","linkmeios","linkreps","comlink","compras","cequadro","ceplanilha","cevisao","ceestoque","gfpainel","gfcompras","gfestoque","gfkits","gfvendas","cemov","cesol","cecad","cecfg","revendedoras","revbase","aprovacaocad","desempenhocad","indicacoes"],   // Hellen (28/10/2026): Link de pagamento, Compras e estoque e Cadastro de revendedoras; sem Kit novo
  inadimplencia:["consrep","inadimp","comprasrep","cfvisao","cfdevendo","cfquitados","cfrelatorio","cffunc","cfregras","cfconfig","inaddiv","inadcob","inadpag","inadser","inadkit","inadrel","inadreg"],          // Amanda de Miranda
  representante:[],   // 23/11/2026 (Marcus): a representante vê SÓ o app (o Início dela); Financeiro e Listagens do Admin saíram, ele libera depois
  encomendas:["encomendas","encsep","encida","enctop50","encranking","encpremio","enccrono","encrep","expositores","encregras"],   // Encomendas e reposições (05/11/2026): as três meninas do setor (Agatha, Elen e Eduarda Gabriela) estavam em Acesso básico e não abriam as telas do setor
  garantia:["garantia","garantiacred"],   // Garantia (03/11/2026): as meninas do setor lançam os créditos de garantia que sobem para o acerto no app da representante
  estoque:["ceestoque","gfestoque"],   // Estoque de materiais: só as duas telas de Estoque (Geovana, 18/11/2026)
  basico:[]};   // acesso básico: só Início, Rotina e Chat (o App acrescenta)
var PAPEL_LB = {supervisao:"Acesso total", familia:"Direção (sem Configuradores)", supervisora:"Supervisão da montagem", agendamento:"Agendamento",
  financeiro:"Financeiro", inadimplencia:"Inadimplência", bipadora:"Atendimento e bipagem", montadora:"Montagem de kits", listagens:"Listagens e condicionais", kitnovo:"Kit novo", cadastropecas:"Cadastro de peças", linkcadastro:"Link, compras e cadastro", estoque:"Estoque de materiais",
  representante:"Representantes", garantia:"Garantia", encomendas:"Encomendas e reposições", basico:"Acesso básico"};
// cor e ícone de cada grupo (tela de Acessos e seletor do topo)
var VISUAL = {supervisao:["#D9A63A","coroa"], familia:["#A855F7","equipe"], supervisora:["#22C55E","caixa"], agendamento:["#3B82F6","calendario"],
  financeiro:["#14B8A6","banco"], inadimplencia:["#EF4444","alert"], bipadora:["#0EA5E9","bipagem"], montadora:["#F59E0B","montadora"],
  listagens:["#D97706","lista"], kitnovo:["#EC4899","kitnovo"], cadastropecas:["#3B82F6","cubos"], linkcadastro:["#14B8A6","banco"], representante:["#8B5CF6","representante"], garantia:["#A855F7","escudo"], encomendas:["#14B8A6","caminhao"], estoque:["#3B82F6","cubos"], basico:["#64748B","user"]};
// grupos que o RH pode editar, na ordem da tela
var GRUPOS_EDITAVEIS = ["familia","supervisora","agendamento","financeiro","inadimplencia","bipadora","montadora","listagens","kitnovo","cadastropecas","linkcadastro","representante","garantia","encomendas","estoque"];

// 01/12/2026 (Marcus): a Produção passou de seis telas para três. Quem já tinha uma tela antiga na lista (grupo marcado pelo RH ou aba da conta) abre a tela que a recebeu: nada de acesso se perde.
var ABAS_PRODUCAO_ANTIGAS = {findestinos:"finnumerarios", dirregras:"pagauto", prodcasa:"prodestoque", prodnotas:"prodestoque", prodpag:"prodestoque", prodpagproducao:"prodfechamento"};
function comAbasProducao(lista){
  if(!Array.isArray(lista)) return lista;
  var r = lista.slice(); lista.forEach(function(k){ var n = ABAS_PRODUCAO_ANTIGAS[k]; if(n && r.indexOf(n)<0) r.push(n); });
  return r;
}

/** Telas liberadas para o grupo: o que o RH marcou, ou o padrão. null = tudo. */
function abasDoPapel(papel, acessos){
  var m = acessos && acessos[papel];
  return papel!=="supervisao" && m ? m : ABAS_PERFIL[papel];
}

export { ABAS_PERFIL, PAPEL_LB, VISUAL, GRUPOS_EDITAVEIS, abasDoPapel, comAbasProducao };
