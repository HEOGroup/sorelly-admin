// Sorelly Admin · montagem — lib/busca-precos.js
// "Verificar tabela de preços" (07/12/2026, Nickolas): o pedido do estoque guarda aqui, só na memória, o nome do item;
// a Tabela de preços (pages/compras/TabelaPrecos.js) lê uma vez ao abrir e filtra a coluna Produto. Fica em lib/ para uma tela não importar a outra.
var PENDENTE = null;
function abrirPrecoCom(nome){ PENDENTE = String(nome || ""); }
function pegarBuscaPreco(){ var b = PENDENTE; PENDENTE = null; return b; }
export { abrirPrecoCom, pegarBuscaPreco };
