// Sorelly Admin · montagem — domain/permissao-confirmar.js
// QUEM CONFIRMA PAGAMENTO (Marcus, 29/12/2026): a confirmação deixa de ser só do Marcus. Uma lista só, usada pela tela (botão Confirmar) e pelo servidor (src/server/trava-confirmar-equipe.js).
// Podem confirmar: (1) a lista individual abaixo, pelo id oficial da pessoa (domain/equipe.js, nunca pelo nome); (2) toda conta com o SETOR Financeiro. Representante nunca.
// Quem não é o Marcus só confirma o acerto que ASSUMIU (a vez do Direcionador). O servidor guarda quem confirmou, a data e a hora; a tela não decide isso.
// O que continua SÓ do Marcus (domain/correcao-valor.js › ehMarcus): reabrir a Conferência, excluir pagamento, isentar, corrigir valor, mover etapa à mão, trocar comprovante e alterar pagamento já conciliado.
// A conta do Agendamento (id 24) NÃO está na lista: não é a mesma pessoa do Financeiro (id 29) e não tem o setor Financeiro. Conta de representante (repCod) nunca confirma.
export var CONFIRMADORES = [16, 17, 28, 27, 36, 29, 30].map(function(id){ return {id:id}; });   // ids oficiais (domain/equipe.js): direção e equipe do Financeiro

var daLista = function(eu){ var id = eu && eu.pessoaId; if(id===null || id===undefined || id==="" || !isFinite(Number(id))) return false; id = Number(id); return CONFIRMADORES.some(function(x){ return x.id===id; }); };
var doSetor = function(eu){ return !!eu && Array.isArray(eu.setores) && eu.setores.indexOf("financeiro")>=0; };
export var podeConfirmarPagamento = function(eu){ return !!eu && !eu.repCod && (daLista(eu) || doSetor(eu)); };
