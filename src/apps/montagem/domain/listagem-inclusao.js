// Sorelly Admin · montagem — domain/listagem-inclusao.js
// UMA validação só para pôr uma revendedora na listagem (Marcus, 03/12/2026: "unificar").
// Antes eram três portas com regras diferentes: Listagens > dia > Adicionar, Revendedora > Agendar e Kits novos > Incluir.
// Agora as três chamam validarInclusao (pelo reducer: ADD_KIT e NOVA_INCLUIR). Regras (docs/negocio/FLUXO-LISTAGEM-A-RETIRADA.md, seção E):
//  · listagem aberta e com vaga (15 no dia; viagem sem limite);
//  · representante não inclui depois do prazo (2 dias úteis antes, até 07:30; só a Deysiane libera). Vale para acerto e reposição
//    (kit novo agendado pela representante ficou sem prazo em 03/12/2026, pedido do Leonardo);
//    só retirar a condicional (condicional e saída) não tem prazo;
//  · a revendedora entra em UMA listagem por dia;
//  · reposição: no máximo repPorSemana por semana (Encomendas e reposições › Regras, padrão 10).
// Sem React e sem navegador. Não importar este arquivo de regras.js nem de listagem-regras.js (evita ciclo).
import { capacidadeListagem, kitsNaListagem, listagemCheia } from "@/apps/montagem/domain/regras";
import { kitDaRevNoDia, passouPrazo, prazoDaListagem, tituloDoDia } from "@/apps/montagem/domain/listagem-regras";
import { inicioSemana } from "@/apps/montagem/domain/app-rep";
import { SEM_KIT } from "@/apps/montagem/domain/status";

// Tipos de atendimento de uma revendedora da carteira (o kit novo entra pela lista de revendedoras novas direcionadas)
var TIPOS_CARTEIRA = ["acerto_kit", "saiu", "reposicao", "condicional"];
var NOME_TIPO = {acerto_kit:"Acerto + kit", saiu:"Acerto + retirada (saída)", reposicao:"Reposição", condicional:"Condicional", kit_novo:"Kit novo", kit_novo_exp:"Kit novo + expositor"};

function limiteReposSemana(s){ return ((((s.er || {}).config || {}).reposicao || {}).repPorSemana) || 10; }
// reposições da representante na semana (segunda a domingo) da data
function reposicoesNaSemana(s, rep, iso){
  var sem = inicioSemana(iso);
  return s.kits.filter(function(k){
    if(k.tipoKit!=="reposicao") return false;
    var lk = s.listagens.find(function(x){ return x.id===k.lid; });
    return !!lk && lk.rep===rep && inicioSemana(lk.data || iso)===sem;
  }).length;
}

// o: {rev, tipoKit, porRep (representante no app), semAgendamento, agora, ignorarKitId}
// devolve o texto do aviso, ou "" quando pode incluir
function validarInclusao(s, l, o){
  o = o || {};
  var agora = o.agora || Date.now(), tipo = o.tipoKit || "acerto_kit";
  if(!l || l.fechada) return "Essa listagem está fechada.";
  // 04/12/2026 (Dayanne: "não me deixa iniciar o acerto"): a representante tem UMA listagem por dia, então "escolha outra listagem" não servia para ela. O aviso dela diz o que fazer; a regra dos 15 não mudou.
  if(listagemCheia(s, l.id)) return o.porRep
    ? "Sua listagem de "+String(tituloDoDia(l.data)||"").replace(/^./, function(c){ return c.toLowerCase(); })+" ("+l.horario+") já tem "+kitsNaListagem(s, l.id)+"/"+capacidadeListagem(l)+" revendedoras, o limite. Para incluir "+(o.rev || "esta revendedora")+", tire da listagem quem não será atendida nesse dia ou agende para outro dia."
    : "Listagem de "+l.horario+" já está com "+kitsNaListagem(s, l.id)+"/"+capacidadeListagem(l)+" revendedoras: escolha outra listagem";
  // 03/12/2026 (Leonardo: "retira isso de prazo encerrado"): kit novo agendado pela representante não tem prazo (o kit entra marcado como atrasado)
  if(o.porRep && !SEM_KIT[tipo] && tipo.indexOf("kit_novo")!==0 && !o.semAgendamento && passouPrazo(l, agora, s.cfg)) return "Prazo encerrado para "+tituloDoDia(l.data)+" ("+prazoDaListagem(l, s.cfg).texto+"). Só a Deysiane libera.";
  var ja = o.rev ? kitDaRevNoDia(s, o.rev, l.data, o.ignorarKitId || null) : null;
  if(ja && (o.porRep || ja.lid===l.id)) return o.rev+" já está em uma listagem de "+tituloDoDia(l.data)+". Cada revendedora entra em uma listagem por dia.";
  if(o.porRep && tipo==="reposicao"){
    var lim = limiteReposSemana(s);
    if(reposicoesNaSemana(s, l.rep, l.data) >= lim) return "Limite de reposições da semana ("+lim+"). Escolha outra semana.";
  }
  return "";
}

export { TIPOS_CARTEIRA, NOME_TIPO, limiteReposSemana, reposicoesNaSemana, validarInclusao };
