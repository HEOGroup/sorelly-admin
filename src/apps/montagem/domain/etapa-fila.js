// Sorelly Admin · montagem — domain/etapa-fila.js
// ETAPA DO PEDIDO QUE AINDA ESTÁ "fila" NO BANCO (Marcus, 19/12/2026, acerto 001143 Giovanna). Peça pura (sem tela e sem banco); a tela (pages/DirecionarPix.js, etapaAuto) e os testes usam a mesma regra.
// A etapa nunca é gravada: é derivada das linhas do lançamento (lf). Três regras:
//  1) pedido do atendimento interno NÃO tem pid: as linhas dele são as posições gravadas no pedido (x.linhas), parte a parte (partes[n] ↔ linhas[n]);
//  2) a parte do brinde que a isenção automática (até R$ 10,00) vai isentar não pede conta nem comprovante (previa = pedido com a isenção aplicada, dpPreviaAuto);
//  3) comprovante válido e vinculado leva o pagamento para Conferência mesmo sem conta (o Financeiro escolhe a conta lá). O comprovante sozinho NUNCA confirma.
// Retorno: 3 = tudo confirmado; 2 = todo pagamento pendente tem comprovante; 0 = ainda não (continua na fila).

// comprovante "válido": tem arquivo ou nome, não é {nome:""} (removido) e não é o arquivo marcado como incorreto
export function compValido(c, nomeIncorreto){
  if(!c || typeof c!=="object") return false;
  var nome = String(c.nome||"").trim(), arq = String(c.url||c.key||c.anexoKey||"").trim();
  if(!nome && !arq) return false;
  return !(nomeIncorreto && nome && nome===nomeIncorreto); }

// linhas do lançamento que são pagamento deste pedido (sem linha isenta e sem a parte que a isenção automática vai isentar)
export function linhasDoPedidoFila(x, l, previa){
  if(!x || !l || !Array.isArray(l.linhas)) return [];
  if(x.pid) return l.linhas.filter(function(q){ return q.tipo==="pagamento" && !q.isento && q.pid===x.pid; });
  if(!x.internoId || !Array.isArray(x.linhas)) return [];
  var pts = (previa && previa.partes) || [];
  return x.linhas.map(function(i, n){ var q = l.linhas[i], pt = pts[n];
    return q && (q.tipo==="pagamento" || q.tipo==="brinde") && !q.isento && !(pt && pt.forma==="desconto") && (q.partes||[]).length>0 ? q : null; }).filter(Boolean); }

export function etapaPedidoFila(x, l, previa){
  var qs = linhasDoPedidoFila(x, l, previa), inc = x && x.comprovanteIncorreto ? x.comprovanteIncorreto.nome : "";
  var todas = function(fn){ return qs.length>0 && qs.every(function(q){ return (q.partes||[]).length>0 && q.partes.every(fn); }); };
  if((l && l.conferido) || todas(function(p){ return !!p.ok; })) return 3;
  if(todas(function(p){ return !!p.ok || compValido(p.comprovante, inc); })) return 2;
  return 0; }
