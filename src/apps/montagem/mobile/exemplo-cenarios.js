// CENÁRIOS DE HOMOLOGAÇÃO DA KARINE TESTE (Marcus, 30/11/2026). Só no modo exemplo (/inicio?exemplo=1). Tudo fictício e só em memória: nada é gravado.
// A: acerto completo · B: pagamento parcial · C: sem novo kit · D: com multas. O cenário escolhido fica no endereço (sobrevive a atualizar a página).
// Aqui ficam só DADOS (peças, créditos, trocas, brindes, pagamentos). Os totais NUNCA são digitados: saem do motor oficial (domain/acerto-derivado.js).
import { condicionaisBase, devolucaoBase } from "@/apps/montagem/mobile/exemplo-base";

var GARANTIAS = [{cod:"CL2616", valor:40, obs:"Garantia 1 · colar com defeito de fecho"}, {cod:"B3516", valor:60, obs:"Garantia 2 · brinco com pedra solta"}];   // R$ 100,00
// três trocas (peça quebrada → peça nova): + R$ 12,00, − R$ 22,00 e R$ 0,00 = − R$ 10,00 na venda
var TROCAS = [{tipo:"anterior", antigaCod:"B2443", antigaValor:88, novaCod:"CL2240", novaValor:100}, {tipo:"anterior", antigaCod:"CL2501", antigaValor:110, novaCod:"B4588", novaValor:88}, {tipo:"anterior", antigaCod:"B4531", antigaValor:68, novaCod:"B4724", novaValor:68}];
// brindes: Normal R$ 150,00 (48 + 58 + 44) e BB R$ 164,00 (68 + 48 + 48)
var BRINDES = [{cat:"normal", codigo:"P2066", valor:48}, {cat:"normal", codigo:"B3224", valor:58}, {cat:"normal", codigo:"A1924012", valor:44}, {cat:"bb", codigo:"BB1469", valor:68}, {cat:"bb", codigo:"BB1169", valor:48}, {cat:"bb", codigo:"BB1355", valor:48}];
var PROX = ["CL2088", "P1134", "B4260", "CK0212", "M0841", "I0716", "CL1822", "P1924"];
// CENÁRIO M · HOMOLOGAÇÃO COMPLETA (07/12/2026, Marcus): venda acima de R$ 5.000,00 (100 peças do próximo mês), remarcação + atraso, garantia confirmada, trocas, dívida anterior com
// 2 pagamentos próprios, brindes Normal e BB com AN e NO (o BB passa do crédito e usa o saldo Normal; o resto vira excedente), materiais, bolsinhas e pagamentos do acerto. Totais do motor.
var VENDIDAS_M = {};
["SP0474", "CK0335", "CK0345", "CK0414", "P1843", "CC0357", "M0795", "M0799", "CL1862", "CK0568", "B3887", "CK0490", "M0889", "M0892", "P1950", "A2159020", "B3772", "CL2571", "COL0021", "P1176"].forEach(function(c){ VENDIDAS_M["990001|"+c] = 1; });
["M0787", "M0689", "CL1988", "CC0404"].forEach(function(c){ VENDIDAS_M["990003|"+c] = 1; });
var BRINDES_M = [{cat:"normal", codigo:"P2066", valor:48, origem:"antiga"}, {cat:"normal", codigo:"B3224", valor:58, origem:"nova"}, {cat:"normal", codigo:"A1924012", valor:44, origem:"antiga"}, {cat:"normal", codigo:"CL0080", valor:68, origem:"nova"}, {cat:"normal", codigo:"P0740", valor:68, origem:"antiga"},
  {cat:"bb", codigo:"BB1469", valor:68, origem:"antiga"}, {cat:"bb", codigo:"BB1355", valor:48, origem:"nova"}, {cat:"bb", codigo:"BB1427", valor:78, origem:"antiga"}, {cat:"bb", codigo:"BB0706", valor:78, origem:"nova"}, {cat:"bb", codigo:"BB1349", valor:44, origem:"antiga"}];

// peças do próximo mês com código repetido (07/12/2026): cada unidade numa linha
var PROX_M = ["B2443", "CL1251L", "B2443", "B2443"].concat(PROX);
var CENARIOS = {
  A:{id:"A", nome:"A · Completo", vendas:[2100, 1940, 2230, 1850], multas:null, pendencia:0, pix:"c"},
  B:{id:"B", nome:"B · Parcial", vendas:[2100, 1940, 2230, 1850], multas:null, pendencia:50, pix:"b", negocia:true},
  C:{id:"C", nome:"C · Sem novo kit", vendas:[2100, 1940, 2230, 1850], multas:null, pendencia:600, pix:"b"},
  D:{id:"D", nome:"D · Com multas", vendas:[2100, 1940, 2230, 1850], multas:{cobraveis:2, isentas:1, atrasoDias:7}, pendencia:0, pix:"a"},
  E:{id:"E", nome:"E · Com dívida", vendas:[2100, 1940, 2230, 1850], multas:null, pendencia:0, pix:"c", dividaAnterior:150, pagList:true},
  F:{id:"F", nome:"F · Pagou a mais", vendas:[2100, 1940, 2230, 1850], multas:null, pendencia:0, pix:"c", extra:80},
  H:{id:"H", nome:"H · Sem penalidades (antecipado)", vendas:[2100, 1940, 2230, 1850], multas:{cobraveis:0, isentas:0, atrasoDias:0, antecipado:true}, pendencia:0, pix:"a"},   // 05/12/2026: cenários do pré-acerto simples (H a L)
  I:{id:"I", nome:"I · Dentro da carência (3 dias úteis)", vendas:[2100, 1940, 2230, 1850], multas:{cobraveis:0, isentas:0, atrasoDias:3}, pendencia:0, pix:"a"},
  J:{id:"J", nome:"J · Limite da carência (5 dias úteis)", vendas:[2100, 1940, 2230, 1850], multas:{cobraveis:0, isentas:0, atrasoDias:5}, pendencia:0, pix:"a"},
  K:{id:"K", nome:"K · 6 dias úteis (1 dia excedente)", vendas:[2100, 1940, 2230, 1850], multas:{cobraveis:0, isentas:0, atrasoDias:6}, pendencia:0, pix:"a"},
  L:{id:"L", nome:"L · Remarcação pedida pela revendedora", vendas:[2100, 1940, 2230, 1850], multas:{cobraveis:1, isentas:0, atrasoDias:0, antecipado:true}, pendencia:0, pix:"a"},
  G:{id:"G", nome:"G · Conferência limpa", vendas:[2100, 1940, 2230, 1850], multas:null, pendencia:0, pix:"c", limpa:true},   // 30/11/2026: acerto novo, condicionais marcadas e nenhuma peça bipada
  M:{id:"M", nome:"M · Homologação completa (venda acima de R$ 5.000)", vendas:[5400, 6100, 5900, 6300], multas:{cobraveis:1, isentas:0, atrasoDias:7}, pendencia:0, pix:"c", dividaAnterior:180, pagDivida:[120], brindes:BRINDES_M, vendidasExtra:VENDIDAS_M, garantiaConf:true, prox:PROX_M},   // 07/12/2026: penalidades ficam aguardando (confirmar em Editar); falta R$ 60,00 da dívida para pagar pelo Pix do bloco
  // 07/12/2026 (regressão do pré-acerto): revendedora sem histórico automático de multas (fora do atendimento interno ou leitura falhou). Antes caía no modelo antigo; agora é o simples.
  N:{id:"N", nome:"N · Sem histórico automático de multas", vendas:[2100, 1940, 2230, 1850], multas:{falhou:true, cobraveis:0, isentas:0, atrasoDias:0}, pendencia:0, pix:"a"}
};
// O cenário fica no ENDEREÇO (?exemplo=1&cen=B): atualizar a página mantém o cenário, sem gravar nada no navegador.
function cenarioAtual(){ try{ var m = String(window.location.search).match(/[?&]cen=([A-Z])/i), id = m ? m[1].toUpperCase() : "G"; return CENARIOS[id] ? id : "G"; }catch(x){ return "G"; } }   // 07/12/2026: aceita todas as letras (H a M)
// ETAPA do exemplo (30/11/2026, Marcus): ?etapa=resumo|msgresumo|proxkit|selecao|bipagem|contagem|assinatura|concluido e ?entrega=0 (sem entrega). Só no exemplo; nada é gravado.
var ETAPAS = [["", "Calculadora (início)"], ["resumo", "Resumo geral do acerto"], ["msgresumo", "Resumo para WhatsApp"], ["proxkit", "Próximo kit"], ["selecao", "Seleção das condicionais"], ["bipagem", "Bipagem da entrega"], ["contagem", "Contagem manual"], ["assinatura", "Assinatura da entrega"], ["concluido", "Atendimento concluído (com entrega)"], ["sementrega", "Atendimento concluído (sem entrega)"]];
function etapaAtual(){ try{ var m = String(window.location.search).match(/[?&]etapa=([a-z]+)/i); var v = m ? m[1].toLowerCase() : ""; return ETAPAS.some(function(x){ return x[0]===v; }) ? v : ""; }catch(x){ return ""; } }
function guardarEtapa(v){ if(typeof window==="undefined") return; try{ var u = new URL(window.location.href); if(v) u.searchParams.set("etapa", v); else u.searchParams.delete("etapa"); window.history.replaceState(null, "", u.pathname+u.search); }catch(x){} }
function guardarCenario(id){ if(typeof window==="undefined") return; window.__exemploCen = id; try{ var u = new URL(window.location.href); u.searchParams.set("cen", id); window.history.replaceState(null, "", u.pathname+u.search); }catch(x){} }
// o "cz" que a calculadora usa para preencher o acerto (mesma estrutura do cenário antigo, com v2:true)
function montarCz(id){
  var c = CENARIOS[id] || CENARIOS.A, conds = condicionaisBase(), dev = devolucaoBase(null, c.vendidasExtra);
  return {v2:true, id:c.id, nome:c.nome, vendas:c.vendas, multas:c.multas, pendencia:c.pendencia, pix:c.pix, negocia:!!c.negocia, semKit:c.id==="C", garantias:GARANTIAS, garantia:100, trocas:TROCAS, brindes:c.brindes||BRINDES, proxCodigos:c.prox||PROX,
    conds:conds.map(function(x){ return {n:x.numero, p:x.pecas}; }), devolucao:dev, vendidas:dev.resumo.vendidas, venda:dev.resumo.valorVendido, dividaAnterior:c.dividaAnterior||0, pagList:!!c.pagList, limpa:!!c.limpa, extra:c.extra||0, pendentePct:0,
    pagDivida:c.pagDivida||null, garantiaConf:!!c.garantiaConf, confirmaPen:!!c.confirmaPen};
}
export { CENARIOS, ETAPAS, cenarioAtual, etapaAtual, guardarCenario, guardarEtapa, montarCz };
