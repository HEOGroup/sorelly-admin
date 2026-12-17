// Sorelly Admin · montagem — domain/teto-kit.js
// LIMITE COMERCIAL DO KIT (15/12/2026, direção). O teto de cada revendedora é o valor da linha dela na tabela oficial "Valor do kit pela venda" (Configurador, cfg.tabelaKit), pela média oficial de vendas.
// Hoje: venda de R$ 4.000,00 até menos de R$ 5.000,00 = R$ 17.000,00 · de R$ 5.000,00 até R$ 10.000,00 = R$ 20.000,00 · ACIMA de R$ 10.000,00 = R$ 25.000,00, teto absoluto de qualquer kit.
// Teto é o máximo permitido, nunca o valor a mandar: quem recomenda o valor continua sendo recomendarValor (domain/motor-kits.js).
import { tabelaAtual } from "@/apps/montagem/domain/config";

var TETO_ABSOLUTO = 25000, VENDA_DO_TETO_ABSOLUTO = 10000;   // regra da direção de 15/12/2026: a tabela oficial para em R$ 20.000,00
// media = média de vendas (domain/media-ciclos.js) · null = sem histórico: vale a regra oficial de entrada (R$ 6.000,00, cfg.kitSemVendas), ou o valor que o setor Kit novo definiu (entrada). Nunca vira R$ 25.000,00
// → {teto, media, de, ate}: de/ate = faixa de venda da linha (ate null = sem fim)
function tetoComercial(media, cfg, entrada){
  if(media===null || media===undefined || !isFinite(Number(media))) return {teto:Math.min(TETO_ABSOLUTO, Math.max((cfg && cfg.kitSemVendas) || 6000, Number(entrada) || 0)), media:null, de:null, ate:null};
  var m = Number(media); if(m>VENDA_DO_TETO_ABSOLUTO) return {teto:TETO_ABSOLUTO, media:m, de:VENDA_DO_TETO_ABSOLUTO, ate:null};
  var l = tabelaAtual(cfg).slice().sort(function(a, b){ return a.min-b.min; }), i = 0; l.forEach(function(x, n){ if(m>=x.min) i = n; });
  return {teto:Math.min(TETO_ABSOLUTO, l[i].kit), media:m, de:l[i].min, ate:l[i+1] ? l[i+1].min : VENDA_DO_TETO_ABSOLUTO};
}
// valor estimado das peças colocadas. tipos = [{id, peso}] (peso = preço médio da categoria dividido pelo teto) → {valor, passou}; sem peso = null. Folga de R$ 1,00 só para o arredondamento do peso
function valorColocado(itens, tipos, teto){
  if(!tipos || !tipos.some(function(t){ return t.peso>0; })) return null;
  var v = Math.round(tipos.reduce(function(s, t){ return s+(Number((itens || {})[t.id]) || 0)*(t.peso || 0); }, 0)*teto*100)/100;
  return {valor:v, passou:v>teto+1};
}

export { TETO_ABSOLUTO, VENDA_DO_TETO_ABSOLUTO, tetoComercial, valorColocado };
