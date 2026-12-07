// Sorelly Admin — lib/senha-inicial.js
// SENHA INICIAL SEGURA (07/12/2026, direção: "senha inicial individual e segura, sem senha compartilhada entre funcionárias").
// Antes: "sorelly" + 4 dígitos (só 9.000 combinações, o mesmo formato para todas). Agora: 10 caracteres sorteados pelo gerador seguro do navegador,
// sem letras e números que se confundem (0/O, 1/l/I), para a pessoa digitar sem erro. Usado em RH › Acessos (Contas e Pessoas).
var LETRAS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
function novaSenha(tam){
  var n = tam || 10, c = globalThis.crypto;
  if(!c || !c.getRandomValues) throw new Error("O navegador não tem gerador seguro de senha.");
  var lim = 256 - (256 % LETRAS.length), out = "";
  while(out.length < n){
    var b = c.getRandomValues(new Uint8Array(n * 2));
    for(var i = 0; i < b.length && out.length < n; i++) if(b[i] < lim) out += LETRAS[b[i] % LETRAS.length];   // descarta o resto para não favorecer letra nenhuma
  }
  return out;
}
export { novaSenha };
