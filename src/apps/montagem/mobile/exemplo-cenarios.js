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
  G:{id:"G", nome:"G · Conferência limpa", vendas:[2100, 1940, 2230, 1850], multas:null, pendencia:0, pix:"c", limpa:true}   // 30/11/2026: acerto novo, condicionais marcadas e nenhuma peça bipada
};
// O cenário fica no ENDEREÇO (?exemplo=1&cen=B): atualizar a página mantém o cenário, sem gravar nada no navegador.
function cenarioAtual(){ try{ var m = String(window.location.search).match(/[?&]cen=([A-G])/i); return m ? m[1].toUpperCase() : "G"; }catch(x){ return "G"; } }
// ETAPA do exemplo (30/11/2026, Marcus): ?etapa=resumo|msgcliente|msgempresa|proxkit|selecao|bipagem|contagem|assinatura|concluido e ?entrega=0 (sem entrega). Só no exemplo; nada é gravado.
var ETAPAS = [["", "Calculadora (início)"], ["resumo", "Resumo geral do acerto"], ["msgcliente", "Mensagem para cliente"], ["msgempresa", "Mensagem para empresa"], ["proxkit", "Próximo kit"], ["selecao", "Seleção das condicionais"], ["bipagem", "Bipagem da entrega"], ["contagem", "Contagem manual"], ["assinatura", "Assinatura da entrega"], ["concluido", "Atendimento concluído (com entrega)"], ["sementrega", "Atendimento concluído (sem entrega)"]];
function etapaAtual(){ try{ var m = String(window.location.search).match(/[?&]etapa=([a-z]+)/i); var v = m ? m[1].toLowerCase() : ""; return ETAPAS.some(function(x){ return x[0]===v; }) ? v : ""; }catch(x){ return ""; } }
function guardarEtapa(v){ if(typeof window==="undefined") return; try{ var u = new URL(window.location.href); if(v) u.searchParams.set("etapa", v); else u.searchParams.delete("etapa"); window.history.replaceState(null, "", u.pathname+u.search); }catch(x){} }
function guardarCenario(id){ if(typeof window==="undefined") return; window.__exemploCen = id; try{ var u = new URL(window.location.href); u.searchParams.set("cen", id); window.history.replaceState(null, "", u.pathname+u.search); }catch(x){} }
// o "cz" que a calculadora usa para preencher o acerto (mesma estrutura do cenário antigo, com v2:true)
function montarCz(id){
  var c = CENARIOS[id] || CENARIOS.A, conds = condicionaisBase(), dev = devolucaoBase();
  return {v2:true, id:c.id, nome:c.nome, vendas:c.vendas, multas:c.multas, pendencia:c.pendencia, pix:c.pix, negocia:!!c.negocia, semKit:c.id==="C", garantias:GARANTIAS, garantia:100, trocas:TROCAS, brindes:BRINDES, proxCodigos:PROX,
    conds:conds.map(function(x){ return {n:x.numero, p:x.pecas}; }), devolucao:dev, vendidas:dev.resumo.vendidas, venda:dev.resumo.valorVendido, dividaAnterior:c.dividaAnterior||0, pagList:!!c.pagList, limpa:!!c.limpa, extra:c.extra||0, pendentePct:0};
}
export { CENARIOS, ETAPAS, cenarioAtual, etapaAtual, guardarCenario, guardarEtapa, montarCz };
