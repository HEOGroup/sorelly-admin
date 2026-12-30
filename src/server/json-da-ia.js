// JSON DA RESPOSTA DA IA (29/12/2026). A leitura do comprovante pede "só um JSON". Às vezes a resposta vem com texto em volta, com quebra de linha dentro de um valor
// (código da transação impresso em duas linhas) ou com vírgula sobrando. Antes, qualquer desvio virava "A IA respondeu fora do formato" e o arquivo esgotava as tentativas.
// Aqui a resposta só vale quando tem UM objeto (ou o mesmo objeto repetido). Dois objetos diferentes continuam fora do formato: não dá para saber qual é a leitura.
// Peça pura: sem banco, sem rede. Nada é deduzido nem completado; só a forma do texto é tolerada.

// objetos de primeiro nível do texto ({ ... } com as chaves casadas, respeitando o que está entre aspas)
function objetosDoTexto(t){
  var out = [], i = 0, n = t.length;
  while(i<n){
    var a = t.indexOf("{", i); if(a<0) break;
    var prof = 0, str = false, esc = false, fim = -1;
    for(var j = a; j<n; j++){
      var c = t[j];
      if(str){ if(esc) esc = false; else if(c==="\\") esc = true; else if(c==='"') str = false; continue; }
      if(c==='"') str = true; else if(c==="{") prof++; else if(c==="}"){ prof--; if(prof===0){ fim = j; break; } }
    }
    if(fim<0){ i = a+1; continue; }   // chave que não fecha (texto solto): tenta a próxima
    out.push(t.slice(a, fim+1)); i = fim+1;
  }
  return out;
}
// quebra de linha, tabulação ou outro caractere de controle DENTRO de um valor entre aspas: vira a forma escrita do JSON (o valor lido continua o mesmo)
function semControleNasAspas(s){
  var o = "", str = false, esc = false;
  for(var i = 0; i<s.length; i++){
    var c = s[i];
    if(str){
      if(esc){ esc = false; o += c; continue; }
      if(c==="\\"){ esc = true; o += c; continue; }
      if(c==='"'){ str = false; o += c; continue; }
      if(c<" "){ o += c==="\n" ? "\\n" : c==="\t" ? "\\t" : c==="\r" ? "" : " "; continue; }
      o += c; continue;
    }
    if(c==='"') str = true;
    o += c;
  }
  return o;
}
// vírgula sobrando antes de fechar objeto ou lista, só FORA das aspas
function semVirgulaSobrando(s){
  var o = "", str = false, esc = false;
  for(var i = 0; i<s.length; i++){
    var c = s[i];
    if(str){ if(esc) esc = false; else if(c==="\\") esc = true; else if(c==='"') str = false; o += c; continue; }
    if(c==='"'){ str = true; o += c; continue; }
    if(c===","){ var k = i+1; while(k<s.length && /\s/.test(s[k])) k++; if(s[k]==="}" || s[k]==="]") continue; }
    o += c;
  }
  return o;
}
function ler(s){
  var tent = [s, semControleNasAspas(s)]; tent.push(semVirgulaSobrando(tent[1]));
  for(var i = 0; i<tent.length; i++){ try { var v = JSON.parse(tent[i]); if(v && typeof v==="object" && !Array.isArray(v)) return v; return null; } catch (e) { /* tenta a próxima forma */ } }
  return null;
}
/** Devolve {obj, motivo, objetos}: obj = o único objeto da resposta, ou null com o motivo ("sem objeto", "json inválido", "mais de um objeto"). */
export function objetoDaResposta(texto){
  var t = String(texto == null ? "" : texto), partes = objetosDoTexto(t);
  if(!partes.length) return {obj:null, motivo:"sem objeto", objetos:0};
  var lidos = partes.map(ler).filter(Boolean);
  if(!lidos.length) return {obj:null, motivo:"json inválido", objetos:partes.length};
  var iguais = lidos.every(function(v){ return JSON.stringify(v)===JSON.stringify(lidos[0]); });
  if(!iguais) return {obj:null, motivo:"mais de um objeto", objetos:partes.length};
  return {obj:lidos[0], motivo:"", objetos:partes.length};
}
/** Descrição curta da FORMA da resposta que não serviu (sem o conteúdo do comprovante): vai junto do erro, para o próximo caso não precisar ser reproduzido. */
export function formaDaResposta(texto, parada, r){
  var t = String(texto == null ? "" : texto);
  return "parada=" + (parada || "?") + "; tamanho=" + t.length + "; objetos=" + ((r && r.objetos) || 0) + "; motivo=" + ((r && r.motivo) || "?") + "; cerca=" + (/```/.test(t) ? "sim" : "não");
}
