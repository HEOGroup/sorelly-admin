// Sorelly Admin · montagem — lib/anexar-comprovante.js
// ANEXAR COMPROVANTE NO CELULAR SEM FALHA MUDA (15/12/2026, Leonardo; caso Thalita, acerto da Julia: escolhia o arquivo e nada era anexado).
// O que travava no app da representante:
//   1. o campo de arquivo ficava dentro do cartão da chave Pix, que é redesenhado quando a chave chega: com a galeria aberta, a escolha se perdia sem aviso;
//   2. PDF acima de 400 KB era recusado, e foto ou PDF sem o tipo informado pelo celular caía na regra errada;
//   3. uma leitura que falhava (arquivo ainda no iCloud ou no Drive) não era repetida.
// Agora o arquivo é escolhido fora da tela (o redesenho não atinge), o tipo vem do conteúdo, a leitura e o envio são repetidos e o servidor guarda o arquivo na hora
// (POST /api/representante/comprovante) e devolve o link: o acerto e o rascunho levam só o link.
//   escolherArquivos(fim)              → abre a galeria/arquivos; fim(lista de File) só quando a pessoa escolhe
//   lerComprovante(arq)                → Promise de {nome, tipo, dados, tamanho} (foto reduzida; PDF como está); erro com motivo em português
//   guardarComprovante(anexo, opc)     → Promise do anexo com `dados` = link do servidor
//   prepararComprovantes(arqs, opc)    → Promise de {prontos:[anexo], erros:[{nome, msg, arq}]}; um arquivo com problema não trava os outros
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";

var ACEITA = "image/*,application/pdf,.pdf,.jpg,.jpeg,.png,.heic,.webp";
var MAX_PDF = 4 * 1024 * 1024;        // o servidor devolve o arquivo numa resposta só (limite de 4,5 MB por resposta)
var PEDACO = 3 * 1024 * 1024;         // caracteres por envio
var CABE_NO_ACERTO = 560000;          // ~400 KB: sem conseguir guardar agora, segue junto do acerto, como sempre foi
var LADO = 900;
var espera = function(ms){ return new Promise(function(res){ setTimeout(res, ms); }); };
var falha = function(t){ var x = new Error(t); x.final = true; return x; };   // final = repetir não resolve

function comPrazo(promessa, ms, texto){
  return new Promise(function(res, rej){ var t = setTimeout(function(){ rej(new Error(texto)); }, ms); promessa.then(function(v){ clearTimeout(t); res(v); }, function(x){ clearTimeout(t); rej(x); }); });
}
// tenta de novo depois de cada espera; erro final para na hora
function repetir(fn, esperas){
  return fn().catch(function(x){ if((x && x.final) || !esperas.length) throw x; return espera(esperas[0]).then(function(){ return repetir(fn, esperas.slice(1)); }); });
}

var campo = null;   // um campo só, preso ao body: nenhum redesenho da tela o remove com a galeria aberta
function escolherArquivos(fim){
  if(campo && campo.parentNode) campo.parentNode.removeChild(campo);
  var c = document.createElement("input"); campo = c;
  c.type = "file"; c.multiple = true; c.accept = ACEITA; c.tabIndex = -1; c.setAttribute("aria-hidden", "true"); c.setAttribute("data-campo-comprovante", "1");
  c.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
  c.addEventListener("change", function(){ var l = Array.prototype.slice.call(c.files || []); if(l.length) fim(l); });
  document.body.appendChild(c); c.click();
}

function lerBytes(arq){
  if(arq.arrayBuffer) return arq.arrayBuffer().then(function(b){ return new Uint8Array(b); });
  return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(new Uint8Array(r.result)); }; r.onerror = function(){ rej(r.error || new Error("leitura")); }; r.readAsArrayBuffer(arq); });
}
// tipo pelo conteúdo; o nome e o tipo informados pelo celular só desempatam
function tipoReal(b, arq){
  var txt = function(i, n){ return String.fromCharCode.apply(null, Array.prototype.slice.call(b, i, i+n)); };
  if(txt(0, 1024).indexOf("%PDF-")>=0) return "application/pdf";
  if(b[0]===0xFF && b[1]===0xD8) return "image/jpeg";
  if(b[0]===0x89 && txt(1, 3)==="PNG") return "image/png";
  if(txt(0, 4)==="RIFF" && txt(8, 4)==="WEBP") return "image/webp";
  if(txt(0, 4)==="GIF8") return "image/gif";
  if(txt(4, 4)==="ftyp" && /^(hei|hev|mif|msf)/.test(txt(8, 4))) return "image/heic";
  if(/^image\//.test(arq.type || "")) return arq.type;
  return "";
}
function abrirFoto(blob){
  var pelaImagem = new Promise(function(res, rej){
    var img = new Image(), url = URL.createObjectURL(blob), solta = function(){ URL.revokeObjectURL(url); };
    img.onload = function(){ res({el:img, w:img.naturalWidth || img.width, h:img.naturalHeight || img.height, solta:solta}); };
    img.onerror = function(){ solta(); rej(new Error("imagem")); };
    img.src = url;
  });
  return pelaImagem.catch(function(x){ if(typeof createImageBitmap!=="function") throw x; return createImageBitmap(blob).then(function(m){ return {el:m, w:m.width, h:m.height, solta:function(){ if(m.close) m.close(); }}; }); });
}
function reduzir(f){
  try {
    if(!f.w || !f.h) throw new Error("imagem vazia");
    var k = Math.min(1, LADO/Math.max(f.w, f.h)), c = document.createElement("canvas"), cx;
    c.width = Math.max(1, Math.round(f.w*k)); c.height = Math.max(1, Math.round(f.h*k)); cx = c.getContext("2d");
    cx.fillStyle = "#FFFFFF"; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(f.el, 0, 0, c.width, c.height);   // fundo branco: print com transparência saía preto
    var u = c.toDataURL("image/jpeg", 0.6);   // performance-ok: só para ENVIAR; o servidor guarda e devolve o link
    if(u.indexOf("data:image/jpeg;base64,")!==0 || u.length<200) throw new Error("o celular não gerou a imagem");
    return u;
  } finally { f.solta(); }
}
function base64(blob){
  return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(String(r.result)); }; r.onerror = function(){ rej(r.error || new Error("leitura")); }; r.readAsDataURL(blob); });   // performance-ok: só para ENVIAR o PDF; o servidor guarda e devolve o link
}

function lerComprovante(arq){
  var nome = arq.name || "comprovante";
  return repetir(function(){ return comPrazo(lerBytes(arq), 30000, "leitura").then(function(b){ if(!b.length) throw new Error("vazio"); return b; }); }, [600, 1800])
    .catch(function(){ throw falha("O celular não conseguiu abrir o arquivo. Se ele está no iCloud ou no Google Drive, baixe no celular e tente de novo."); })
    .then(function(b){
      var tipo = tipoReal(b, arq);
      if(tipo==="application/pdf"){
        if(b.length>MAX_PDF) throw falha("O PDF passa de 4 MB. Tire um print do comprovante e anexe o print.");
        return base64(new Blob([b], {type:"application/pdf"})).then(function(u){ return {nome:nome, tipo:tipo, dados:u, tamanho:b.length}; });
      }
      if(!tipo) throw falha("Este arquivo não é foto nem PDF. Anexe uma foto, um print ou o PDF do comprovante.");
      return repetir(function(){ return comPrazo(abrirFoto(new Blob([b], {type:tipo})), 20000, "imagem").then(reduzir); }, [500])
        .then(function(u){ return {nome:nome, tipo:"image/jpeg", dados:u, tamanho:u.length}; }, function(){ throw falha("O celular não conseguiu abrir esta foto. Tire um print do comprovante e anexe o print."); });
    });
}

function enviar(a, key){
  var u = a.dados, total = Math.ceil(u.length/PEDACO), rota = "/representante/comprovante";
  if(total<=1) return chamar("POST", rota, {dados:u});
  var p = Promise.resolve();
  for(var i = 0; i<total; i++){ (function(n){ p = p.then(function(){ return chamar("POST", rota, {key:key, parte:n, total:total, pedaco:u.slice(n*PEDACO, (n+1)*PEDACO)}); }); })(i); }
  return p;
}
// opc.local = exemplo (nada vai ao servidor)
function guardarComprovante(a, opc){
  if((opc && opc.local) || !apiAtiva()) return Promise.resolve(a);
  var cabe = a.dados.length<=CABE_NO_ACERTO, key = "an_"+Math.random().toString(36).slice(2, 12).padEnd(6, "0")+Date.now().toString(36).slice(-6);   // a mesma chave nas novas tentativas: os pedaços se completam
  return repetir(function(){ return comPrazo(enviar(a, key), cabe ? 15000 : 90000, "demorou").then(function(r){ if(!r || !r.url) throw new Error("sem link"); return Object.assign({}, a, {dados:r.url}); }); }, cabe ? [1500] : [1500, 4000])
    .catch(function(){ if(cabe) return a; throw falha("O arquivo não chegou ao sistema. Confira a internet e toque em Tentar de novo."); });
}

function prepararComprovantes(arqs, opc){
  var out = {prontos:[], erros:[]}, p = Promise.resolve();
  Array.prototype.slice.call(arqs || []).forEach(function(arq){
    p = p.then(function(){ return lerComprovante(arq); }).then(function(a){ return guardarComprovante(a, opc); })
      .then(function(a){ out.prontos.push(a); }, function(x){ out.erros.push({nome:arq.name || "arquivo", msg:(x && x.final && x.message) || "Não consegui usar este arquivo. Tente de novo.", arq:arq}); });
  });
  return p.then(function(){ return out; });
}

export { escolherArquivos, lerComprovante, guardarComprovante, prepararComprovantes };
