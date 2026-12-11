// Sorelly Admin · montagem — lib/func-do-colab.js
// FICHA DE CHAVE DO FUNCIONÁRIO PELO ID DO RH (11/12/2026, rodada 1 dos cadastros). Peça PURA, sem imports.
// A chave Pix do funcionário mora em cp.func[nomeCompleto] (Financeiro › Bancos › Chaves Pix). A entrada é achada pelo NOME: se o nome muda, a chave "some" e nasce outra ficha.
// Agora a entrada pode levar `colabId` (o id da pessoa no RH: rh.colab, rh.fichas, rh.novos). Quem tem o id acha a ficha por ele; o nome fica só como reserva.
// A entrada NÃO muda de lugar (a chave do mapa continua sendo o nome de quando foi criada): nenhuma das 70 fichas antigas é migrada; o id entra só nas confirmadas e em toda gravação nova que o trouxer.

var norm = function(t){ return String(t==null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };

/**
 * Entrada de cp.func da pessoa. Devolve {nome (a chave do mapa), ficha} ou null.
 * colabId = id do RH; nomeAtual = nome de hoje (reserva para ficha ainda sem id). Ficha que já tem OUTRO id nunca é devolvida pelo nome (homônimos).
 */
function fichaFunc(cp, colabId, nomeAtual){
  var func = (cp && cp.func) || {}, ks = Object.keys(func);
  if(colabId){ var k = ks.filter(function(n){ return func[n] && func[n].colabId===colabId; })[0]; if(k) return {nome:k, ficha:func[k]}; }
  var livre = function(n){ return func[n] && (!func[n].colabId || !colabId || func[n].colabId===colabId); };
  if(nomeAtual){
    if(livre(nomeAtual)) return {nome:nomeAtual, ficha:func[nomeAtual]};
    var nn = norm(nomeAtual), k2 = ks.filter(function(n){ return norm(n)===nn && livre(n); })[0];
    if(k2) return {nome:k2, ficha:func[k2]};
  }
  return null;
}

/** nome da entrada onde uma gravação com este id deve cair: a que já tem o id; senão o nome informado (ficha nova ou ficha antiga de mesmo nome ainda sem id) */
function entradaParaGravar(cp, colabId, nome){
  var f = colabId ? fichaFunc(cp, colabId, nome) : null;
  return f ? f.nome : String(nome || "").trim();
}

export { fichaFunc, entradaParaGravar };
