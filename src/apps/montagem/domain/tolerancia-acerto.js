// Sorelly Admin · montagem — domain/tolerancia-acerto.js
// TOLERÂNCIA DE FECHAMENTO DO ACERTO (Marcus, 05/12/2026): até 31/12/2026 o acerto fecha com diferença de até R$ 10,00, para mais ou para menos.
// A diferença é do ACERTO COMPLETO (devido total menos tudo que foi pago), nunca por pagamento. Ela NÃO é a mesma regra da correção de valor pela IA (domain/correcao-valor.js: R$ 100,00 e 10%).
// Nada é gravado: devido, pago e diferença continuam nos números de sempre; vendas, comissão e vencimento não mudam; não nasce dívida, crédito nem cobrança por causa dela.
// Vale só para acertos com data dentro da vigência; acerto anterior (ou já encerrado na DevMaster) segue como sempre foi. Em 2027 as pequenas diferenças são tratadas à parte.
import { devidoDe, pagoDe } from "@/apps/montagem/domain/comissoes";

export var TOLERANCIA_ACERTO = {limiteCent:1000, inicio:"2026-12-01", fim:"2026-12-31", regra:"Tolerância de fechamento de até R$ 10,00 no acerto completo (Marcus, 05/12/2026), vale até 31/12/2026"};
var cent = function(n){ return Math.round((Number(n)||0)*100); };
// o que NUNCA entra na tolerância: pagamento sem confirmação de que ocorreu, conta errada, comprovante suspeito ou repetido
var MARCAS_BLOQUEIO = ["contaDivergente", "duplicado", "suspeito", "naoRealizado", "rejeitado", "estornado", "pendente"];

// r = acerto gravado (acertosConsignado). Devolve {aplica, dif (centavos, + pago a mais, - pago a menos), devido, pago, motivo, regra}
export function toleranciaDe(r, opc){
  var lim = (opc && opc.limiteCent) || TOLERANCIA_ACERTO.limiteCent, ini = (opc && opc.inicio) || TOLERANCIA_ACERTO.inicio, fim = (opc && opc.fim) || TOLERANCIA_ACERTO.fim;
  var devido = r ? devidoDe(r) : 0, pago = r ? pagoDe(r) : 0, dif = cent(pago)-cent(devido), nao = function(m){ return {aplica:false, dif:dif, devido:devido, pago:pago, motivo:m, regra:TOLERANCIA_ACERTO.regra}; };
  if(!r || r.tipo!=="acerto" || r.demo) return nao("não é acerto");
  if(!r.data || r.data<ini || r.data>fim) return nao("fora da vigência");
  if(r.recebimento && r.recebimento.encDm) return nao("já encerrado na DevMaster");
  if(!(r.pagamentos||[]).length) return nao("sem pagamento");
  if(dif===0) return nao("sem diferença");
  if(Math.abs(dif)>lim) return nao("diferença acima do limite");
  if((r.pagamentos||[]).some(function(p){ return p && MARCAS_BLOQUEIO.some(function(m){ return p[m]; }); })) return nao("pagamento em revisão");
  return {aplica:true, dif:dif, devido:devido, pago:pago, motivo:dif>0 ? "pago a mais dentro da tolerância" : "pago a menos dentro da tolerância", regra:TOLERANCIA_ACERTO.regra};
}
// falta de dinheiro do acerto, já com a tolerância (usada para não criar dívida e para o saldo do Consolidado). Sem tolerância = a conta de sempre.
export function faltaOperacional(r, opc){
  var t = toleranciaDe(r, opc); if(t.aplica) return 0;
  return Math.max(0, Math.round((t.devido-t.pago)*100)/100);
}
export var fmtDifTol = function(dif){ return (dif<0 ? "- " : "+ ")+"R$ "+(Math.abs(dif)/100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
