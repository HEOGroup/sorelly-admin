// Sorelly Admin · montagem — lib/arquivo.js
// Arquivo guardado num módulo (comprovante, assinatura, PDF, foto), 30/11/2026. Antes ia dentro do JSON como data URL ("data:image/jpeg;base64,...").
// Agora, ao gravar os módulos aci, pag, pf, mel, mod e nav, o servidor tira do JSON todo data URL acima de 4 KB (tabela sorelly.anexo_modulo)
// e deixa no lugar um link da mesma origem: "/api/arquivo/ar_<32 hex>.<ext>". A rota devolve o arquivo com o login do cookie,
// então <img src>, <a href>, <iframe src> e window.open(link) funcionam direto. Dado antigo segue em data URL até a migração: quem LÊ aceita os dois.
// Quem cria arquivo novo continua gerando data URL (o servidor troca pelo link ao gravar).
//   ehLinkArquivo(u)      → true se u é o link "/api/arquivo/ar_..."
//   ehArquivo(u)          → true se u é data URL ou link
//   mimeDoArquivo(u)      → "image/jpeg", "application/pdf"... (do cabeçalho do data URL ou da extensão do link); "" se não souber
//   ehImagemArquivo(u) / ehPdfArquivo(u)
//   bytesDoArquivo(u)     → Promise de Uint8Array (data URL: decodifica; link: baixa)
//   dataUrlDoArquivo(u)   → Promise de data URL (data URL: o próprio; link: baixa e converte). Só para quem precisa mesmo do data URL (canvas, PDF, docx, reduzir foto)
// Sem import de propósito: domain/ usa este arquivo e também roda em scripts Node.

var RE_LINK = /^\/api\/arquivo\/ar_[a-f0-9]{32}\.(jpg|png|webp|gif|pdf)$/;
var MIME_EXT = {jpg:"image/jpeg", png:"image/png", webp:"image/webp", gif:"image/gif", pdf:"application/pdf"};

function ehLinkArquivo(u){ return typeof u==="string" && RE_LINK.test(u); }
function ehDataUrl(u){ return typeof u==="string" && u.indexOf("data:")===0; }
function ehArquivo(u){ return ehDataUrl(u) || ehLinkArquivo(u); }
function mimeDoArquivo(u){
  if(ehLinkArquivo(u)) return MIME_EXT[RE_LINK.exec(u)[1]];
  var m = ehDataUrl(u) ? /^data:([^;,]*)/.exec(u) : null;
  return m ? m[1].toLowerCase() : "";
}
function ehImagemArquivo(u){ return /^image\//.test(mimeDoArquivo(u)); }
function ehPdfArquivo(u){ return mimeDoArquivo(u)==="application/pdf"; }

// data URL → bytes (base64 ou texto escapado); joga erro se não for data URL válido
function bytesDeDataUrl(u){
  var i = u.indexOf(","); if(i<0) throw new Error("Arquivo inválido.");
  var cab = u.slice(0, i), corpo = u.slice(i+1), b, out, k;
  if(/;base64$/i.test(cab)){ b = atob(corpo); out = new Uint8Array(b.length); for(k = 0; k<b.length; k++) out[k] = b.charCodeAt(k); return out; }
  return new TextEncoder().encode(decodeURIComponent(corpo));
}
function baixar(u){
  return fetch(u, {credentials:"same-origin"}).then(function(r){ if(!r.ok) throw new Error("Não consegui baixar o arquivo ("+r.status+")."); return r; });
}

function bytesDoArquivo(u){
  if(typeof u!=="string" || !u) return Promise.reject(new Error("Sem arquivo."));
  if(ehDataUrl(u)) return new Promise(function(res){ res(bytesDeDataUrl(u)); });
  return baixar(u).then(function(r){ return r.arrayBuffer(); }).then(function(b){ return new Uint8Array(b); });
}

function dataUrlDoArquivo(u){
  if(typeof u!=="string" || !u) return Promise.reject(new Error("Sem arquivo."));
  if(ehDataUrl(u)) return Promise.resolve(u);
  return baixar(u).then(function(r){ return r.blob(); }).then(function(blob){
    var tipo = mimeDoArquivo(u);
    if(tipo && blob.type!==tipo) blob = blob.slice(0, blob.size, tipo);   // o data URL leva o tipo certo mesmo se o servidor mandar outro
    return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(String(r.result)); }; r.onerror = function(){ rej(new Error("Não consegui ler o arquivo.")); }; r.readAsDataURL(blob); });   // performance-ok: só para canvas, PDF e docx na hora; nunca volta para o estado
  });
}

export { ehLinkArquivo, ehArquivo, mimeDoArquivo, ehImagemArquivo, ehPdfArquivo, bytesDoArquivo, dataUrlDoArquivo };
