// Sorelly Admin · montagem — domain/rep-rotulo-conta.js
// DESCRIÇÃO DA CONTA NA PARTE DO PAGAMENTO (20/12/2026). Ao direcionar, a descrição nasce de "nome do destino · nome da conta".
// Quando o destino e a conta têm o mesmo nome, o texto saía repetido ("Conta · Conta"). Esta é a função única que monta a descrição:
// igual ao texto de sempre, só sem repetir o nome quando os dois são iguais (sem olhar maiúscula, acento e espaço a mais)
// ou quando o destino já termina com o nome da conta. Peça pura (sem import): serve ao reducer, ao domínio e ao servidor.
// 20/12/2026: FUNÇÃO ÚNICA DO PROJETO. rotuloDestinoConta (domain/direcionar-pix.js) é esta mesma função com o nome antigo; partesDasDivisoes (domain/pagamento-rep.js) também usa esta.
var SEP = " · ";
export function semAcento(x){ return String(x==null ? "" : x).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }
export function mesmoNome(a, b){ var x = semAcento(a); return !!x && x===semAcento(b); }
// destino = nome do destino (cadastro) | conta = nome da conta escolhida na divisão. Sem conta: só o destino (como sempre foi).
export function descricaoDaConta(destino, conta){
  var a = String(destino==null ? "" : destino), b = String(conta==null ? "" : conta);
  if(!b.trim()) return a.trim();
  if(!a.trim()) return b.trim();   // sem nome de destino: só a conta (igual a rotuloDestinoConta de domain/direcionar-pix.js)
  a = a.trim(); b = b.trim();
  if(mesmoNome(a, b)) return a;
  var ult = semAcento(a).split(SEP).pop();   // 20/12/2026: comparação no texto já normalizado (espaço, tabulação e acento), igual à regra que o Direcionar usava (rotuloDestinoConta)
  if(ult===semAcento(b)) return a;   // "Destino · Conta" + conta "Conta": não repete
  return a+SEP+b;
}
// várias divisões juntas numa parte só ("A + B")
export function descricaoDasDivisoes(divisoes, nomeDestino){
  return (divisoes || []).map(function(d){ return descricaoDaConta(nomeDestino ? nomeDestino(d.destinoId) : "", d.conta); }).join(" + ");
}
// texto já gravado (partes antigas): tira o trecho repetido em seguida. Não muda o que não repete. Para tela, relatório e proposta de correção.
export function descricaoSemRepeticao(desc){
  return String(desc==null ? "" : desc).split(" + ").map(function(parte){
    var out = []; parte.split(SEP).forEach(function(seg){ if(!out.length || !mesmoNome(out[out.length-1], seg)) out.push(seg); });
    return out.join(SEP); }).join(" + ");
}
export function descricaoRepetida(desc){ var d = String(desc==null ? "" : desc); return descricaoSemRepeticao(d)!==d; }
