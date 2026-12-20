// Sorelly Admin · montagem — domain/permissao-editar-acerto.js
// PERMISSÃO DO "EDITAR ACERTO" (Marcus, 19/12/2026). Uma lista só, usada pela tela (botão) e pelo servidor (rota editar-acerto).
// Vale SÓ para o Editar acerto. Não concede nenhuma outra ação exclusiva do Marcus (mover etapa à mão, reabrir conferência, corrigir valor, trocar comprovante etc.):
// essas continuam em ehMarcus (domain/correcao-valor.js).
// Identificação: pelo id oficial da pessoa no sistema (pessoaId = o mesmo id de domain/equipe.js). Nunca por nome, apelido ou parte do nome.
// Conferido na equipe oficial em 19/12/2026, sem homônimos entre os sete: Ana Maria (id 24, Agendamento) NÃO é Anamaria (id 29); só existe uma Bruna (36, Financeiro).
export var EDITORES_DE_ACERTO = [
  {id:16, nome:"Marcus Hess"},
  {id:17, nome:"Nickolas"},
  {id:28, nome:"Lucas"},
  {id:27, nome:"Nayale"},
  {id:29, nome:"Anamaria"},
  {id:36, nome:"Bruna (Financeiro)"},
  {id:30, nome:"Ana Beatriz"}];

var achar = function(eu){ if(!eu || eu.repCod) return null; var id = eu.pessoaId; if(id===null || id===undefined || id==="" || !isFinite(Number(id))) return null; id = Number(id);
  return EDITORES_DE_ACERTO.filter(function(x){ return x.id===id; })[0] || null; };

export var podeEditarAcerto = function(eu){ return !!achar(eu); };
// nome que vai para o histórico das alterações (quem editou)
export var nomeDoEditor = function(eu){ var x = achar(eu); return x ? x.nome : ""; };
