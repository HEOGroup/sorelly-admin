// Sorelly Admin · montagem — domain/kit-emitido.js
// KIT EMITIDO NA DEVMASTER = KIT FEITO (07/12/2026, regra da direção, Marcus).
// Existe uma condicional NOVA na DevMaster, no código da revendedora do kit (afi_cliente = kit.codRev; nunca o nome), com mercadoria acima de R$ 5.000,00,
// emitida dentro do ciclo da listagem: o kit está feito, mesmo que ninguém tenha iniciado, contado ou concluído nada no Admin.
// "Nova" = não é uma das condicionais que a revendedora está devolvendo (kit.cond.nums), não é reposição (afi_xreposicao S) e foi emitida
// no máximo JANELA_EMISSAO_DIAS antes da data da listagem (a condicional que volta foi emitida cerca de 30 dias antes).
// Funções PURAS: só leem, não gravam e não chamam nada. O servidor (src/server/kits-emitidos.js) lê a DevMaster e grava a marca `emitidoDm` no kit.
import { maisDias, naJanelaMontadora, naOperacao } from "./listagem-regras";

export var VALOR_MINIMO_EMISSAO = 5000;   // "valor superior a R$ 5.000": R$ 5.000,00 exatos não contam
export var JANELA_EMISSAO_DIAS = 10;
export var DIAS_PARA_TRAS = 30;           // listagens antigas ainda abertas que o servidor confere
export var STATUS_A_FAZER = ["semvalor", "precond", "condicional", "pendente", "montando", "ajuste"];

var dia = function(x){ return String(x || "").slice(0, 10); };
var s = function(v){ return String(v == null ? "" : v).trim(); };

// condicional nova da revendedora para o kit desta listagem, ou null. conds = linhas da dmafi (afi_codigo, afi_cliente, afi_status, afi_data, afi_valormerc, afi_qtditens, afi_xreposicao)
export function condicionalNova(kit, dataListagem, conds){
  var cod = s(kit && kit.codRev), d = dia(dataListagem);
  if(!cod || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  var voltam = {}; ((kit.cond && kit.cond.nums) || []).forEach(function(n){ voltam[s(n)] = true; });
  var desde = maisDias(d, -JANELA_EMISSAO_DIAS);
  var cand = (conds || []).filter(function(c){
    return s(c.afi_cliente)===cod && !voltam[s(c.afi_codigo)] && (s(c.afi_status)==="A" || s(c.afi_status)==="F")
      && Number(c.afi_valormerc) > VALOR_MINIMO_EMISSAO && s(c.afi_xreposicao)!=="S" && dia(c.afi_data) >= desde;
  }).sort(function(a, b){ return s(b.afi_data).localeCompare(s(a.afi_data)); });
  if(!cand.length) return null;
  var c = cand[0];
  return {numero:s(c.afi_codigo), emissao:dia(c.afi_data), valor:Number(c.afi_valormerc) || 0, pecas:Number(c.afi_qtditens) || 0};
}

// kits que o servidor confere: listagem aberta, de DIAS_PARA_TRAS atrás até hoje + 3, kit ainda a fazer, com código da revendedora e ainda sem a marca
export function kitsParaConferir(conteudo, hoje){
  var ls = {}, ini = maisDias(hoje, -DIAS_PARA_TRAS), fim = maisDias(hoje, 3);
  ((conteudo && conteudo.listagens) || []).forEach(function(l){ var d = dia(l && l.data); if(l && !l.fechada && d >= ini && d <= fim) ls[l.id] = d; });
  return ((conteudo && conteudo.kits) || []).filter(function(k){
    return k && ls[k.lid] && STATUS_A_FAZER.indexOf(k.status) >= 0 && s(k.codRev) && !k.emitidoDm;
  }).map(function(k){ return {kit:k, data:ls[k.lid]}; });
}

// {kitId: condicional} para os kits conferidos. Correspondência INEQUÍVOCA: a mesma condicional servindo a dois kits (revendedora em duas listagens abertas)
// não marca nenhum dos dois; os ids vão para `ambiguos` (lista opcional) para a supervisão resolver.
export function acharEmitidos(lista, conds, ambiguos){
  var porNumero = {}, achados = {};
  (lista || []).forEach(function(x){ var c = condicionalNova(x.kit, x.data, conds); if(c) (porNumero[c.numero] = porNumero[c.numero] || []).push({id:x.kit.id, c:c}); });
  Object.keys(porNumero).forEach(function(n){
    var v = porNumero[n];
    if(v.length===1) achados[v[0].id] = v[0].c;
    else if(ambiguos) v.forEach(function(x){ ambiguos.push({kitId:x.id, numero:n}); });
  });
  return achados;
}

// grava a marca nos kits achados (cópia nova; status, quantidades e histórico do kit não mudam). Kit já marcado não muda: nada duplica.
export function marcarEmitidos(kits, achados, agora){
  var n = 0;
  var novos = (kits || []).map(function(k){
    var c = k && achados[k.id];
    if(!c || k.emitidoDm || STATUS_A_FAZER.indexOf(k.status) < 0) return k;
    n++;
    return Object.assign({}, k, {emitidoDm:Object.assign({}, c, {conferidoEm:agora})});
  });
  return {kits:novos, marcados:n};
}

// feito na DevMaster: marca gravada no kit, ou achado agora pelo servidor (mapa da última conferência)
export function kitFeito(k, mapa){ return !!(k && (k.emitidoDm || (mapa && mapa[k.id]))); }

// FILA DA TELA DA MONTADORA (07/12/2026): Listagens abertas = SÓ hoje até hoje + 3 (data do Brasil), sem exceção para listagem antiga.
// Kit feito na DevMaster sai da fila e não prende a montadora. Kit antigo realmente em andamento continua só em "Meu kit em andamento" (quem tem é a dona).
export function filaDaMontadora(s0, hoje, mapa){
  var listagens = (s0.listagens || []).filter(function(l){ return !l.fechada && naOperacao(l) && naJanelaMontadora(l, hoje); });
  var naJanela = {}; listagens.forEach(function(l){ naJanela[l.id] = true; });
  var kits = (s0.kits || []).filter(function(k){ return !kitFeito(k, mapa); });
  return {listagens:listagens, kits:kits, naJanela:naJanela};
}
