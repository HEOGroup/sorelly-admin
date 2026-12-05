// Sorelly Admin · montagem — lib/metricas-bip.js
// MEDIÇÃO DA BIPAGEM (03/12/2026, Leonardo: "7 de 11 disseram que está lenta. Antes de contratar SDK, preciso medir: tempo até ler cada peça, quantas tentativas,
// quantas vezes terminou digitado, modelo do aparelho").
// O leitor (mobile/leitor-camera.js) e as telas que aceitam código digitado chamam marcarBip; os eventos ficam SÓ NA MEMÓRIA e sobem em lote
// para /api/representante/bipagem: a cada 40 eventos, quando a câmera fecha e quando a aba fica escondida (sem relógio e sem localStorage, docs/PERFORMANCE.md).
// Nada da imagem sai do aparelho: só tempos, contagens, o tipo de código lido e os dados do aparelho.
// Eventos: abriu (câmera pronta: ms para abrir, motor, resolução, lente) · leitura (origem camera | foto | digitado; ms desde a leitura anterior, quadros tentados, ms por quadro)
//          · fechou (tempo de câmera ligada, quadros, ms médio por quadro, menor escala usada = aparelho sofrendo).
import { apiAtiva, apiBase, token } from "@/apps/montagem/lib/api";

var LOTE = [], CTX = {}, APARELHO = null, SESSAO = "", LIGADO = false;
var MAX_LOTE = 40;

function sessao(){ if(!SESSAO) SESSAO = Date.now().toString(36)+Math.random().toString(36).slice(2, 7); return SESSAO; }
// dados do aparelho, uma vez: Android informa o modelo (userAgentData); o iPhone não informa, então vão tela, versão e lente para deduzir a família
function aparelho(){
  if(APARELHO) return APARELHO;
  var n = typeof navigator!=="undefined" ? navigator : {}, sc = typeof screen!=="undefined" ? screen : {};
  APARELHO = {ua:String(n.userAgent||"").slice(0, 300), plataforma:(n.userAgentData && n.userAgentData.platform) || n.platform || "", nucleos:n.hardwareConcurrency || null, memoriaGB:n.deviceMemory || null,
    tela:(sc.width||0)+"x"+(sc.height||0), dpr:typeof window!=="undefined" ? window.devicePixelRatio || 1 : 1, modelo:""};
  try { if(n.userAgentData && n.userAgentData.getHighEntropyValues) n.userAgentData.getHighEntropyValues(["model", "platformVersion"]).then(function(v){ APARELHO.modelo = v.model || ""; APARELHO.versao = v.platformVersion || ""; }, function(){}); } catch(x){}
  return APARELHO;
}
function ligar(){
  if(LIGADO || typeof document==="undefined") return; LIGADO = true;
  document.addEventListener("visibilitychange", function(){ if(document.hidden) enviarBip("aba"); });
  window.addEventListener("pagehide", function(){ enviarBip("saiu"); });
}

// tela que está bipando (kit e revendedora do acerto aberto): a tela da representante chama quando abre um atendimento
function contextoBip(c){ CTX = Object.assign({}, c||{}); }
// ev = {tipo, onde, origem, ms, quadros, msQuadro, fmt, ...}; onde = devolucao | brindes | proximo | entrega
function marcarBip(ev){
  if(!apiAtiva()) return; ligar(); aparelho();
  LOTE.push(Object.assign({em:Date.now(), kitId:CTX.kitId||"", rev:CTX.rev||""}, ev));
  if(LOTE.length>=MAX_LOTE) enviarBip("lote");
}
// atalho para o código digitado (ou tocado na lista) numa tela de bipagem
function marcarDigitado(onde, origem){ marcarBip({tipo:"leitura", onde:onde, origem:origem || "digitado"}); }
function enviarBip(motivo){
  if(!LOTE.length || !apiAtiva()) return;
  var itens = LOTE.splice(0, LOTE.length);
  try {
    var h = {"content-type":"application/json"}; if(token()) h.authorization = "Bearer "+token();
    fetch(apiBase()+"/representante/bipagem", {method:"POST", headers:h, keepalive:true, body:JSON.stringify({sessao:sessao(), motivo:motivo||"", aparelho:aparelho(), itens:itens})}).catch(function(){});
  } catch(x){}
}

export { contextoBip, marcarBip, marcarDigitado, enviarBip };
