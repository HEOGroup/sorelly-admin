// Sorelly Admin — mobile/leitor-camera.js
// Leitor de código de barras pela câmera do celular (Marcus, 24/11/2026: "precisa ter a câmera para bipar; se não bipar, digita o código").
// É a ÚNICA tecnologia de leitura do admin das representantes: peças que voltaram, brindes, peças do próximo mês e conferência do novo kit usam este arquivo.
// Como lê: leitor nativo do navegador (BarcodeDetector, Chrome/Android) e, onde ele não existe (Safari do iPhone), o zxing-wasm (zxing-cpp compilado; o .wasm baixa uma vez do jsdelivr).
// O número lido é o código de barras da etiqueta (campo aaa_codbarras da DevMaster, ex.: 00032358); quem recebe (aoLer) acha a peça por ele.
//
// 28/11/2026 (Marcus: "a leitura continua muito difícil no iPhone; identificar o gargalo técnico"). O gargalo NÃO era o intervalo entre leituras:
//   1) PIXELS POR LISTRA. A etiqueta é pequena. Com imagem de 1440 px de largura, a listra só fica legível a menos de 15 cm, mais perto do que a lente principal dos iPhones novos consegue focar.
//      Agora pede a maior imagem que o aparelho entrega (até 3840x2160) e confere o que veio de verdade (getSettings). Se vier imagem pequena, compensa com o zoom DA CÂMERA (pixels reais), nunca com corte digital.
//   2) ÁREA LIDA. O leitor processava a imagem INTEIRA (3,7 milhões de pontos), mas a tela só mostra uma faixa. Agora lê só a faixa que aparece, na resolução original: menos trabalho por quadro, mais quadros por segundo.
//   3) QUADROS. Um quadro novo só chega a cada 33 ms; esperar 8 ms relia o mesmo quadro. Agora cada quadro novo é lido uma vez (requestVideoFrameCallback) e nunca há duas leituras ao mesmo tempo.
//   4) LENTE. No iPhone com mais de uma câmera traseira, escolhe a câmera dupla grande-angular (o próprio aparelho troca para a lente que foca de perto). Nunca fica na ultra-angular nem na teleobjetiva.
//   5) LUZ. A lanterna não liga mais sozinha (o reflexo no metal e na etiqueta brilhante apaga as listras). O botão continua e a escolha vale enquanto o admin está aberto.
//
// 08/12/2026 (Leonardo: "o bipe está super lento"; medição de 03 a 08/12 em lib/metricas-bip.js). Dois gargalos:
//   6) ANDROID. O leitor nativo levava de 300 a 770 ms por quadro (1 a 3 leituras por segundo) mesmo com a imagem reduzida, e a próxima leitura esperava por ele.
//      Agora o Android usa os DOIS motores ao mesmo tempo: o zxing-cpp lê todo quadro e o nativo lê quando está livre, numa imagem de até 1 milhão de pontos e sem girar
//      (o zxing já tenta a etiqueta em pé). O que ler primeiro vale; o portão abaixo impede contar a mesma etiqueta duas vezes.
//   7) IPHONE. O zxing-cpp rodava na linha da tela e travava a lista enquanto procurava o código. Agora roda num Web Worker (mobile/leitor-zxing-worker.js).
//      Sem Worker no aparelho, ou se ele falhar, volta a ler na tela como antes.
//
// 16/12/2026 (Leonardo, caso Edlaine: "meu bipe estava igual uma câmera lenta"; medição de 09 a 16/12): mesmo com os dois motores, o Android levava 733 ms por imagem, contra 83 ms no iPhone.
//   8) MODO LEVE, SÓ NO ANDROID. A câmera abria em 4K, mas os leitores só usavam a imagem reduzida (~1.300 a 1.380 px de largura): o celular carregava o 4K à toa. Agora pede 2560x1440 (1.440 px de largura, celular em pé),
//      com os tetos abaixo, para o código nunca chegar aos leitores com menos detalhe do que chegava. Os dois motores continuam, mas um de CADA VEZ: o nativo fica com 2/3 do tempo (faz 8 de cada 10 leituras) e o zxing com 1/3.
//      Depois de uma leitura aceita, descansa enquanto nada seria aceito mesmo (p.intervalo). iPhone e computador: nada muda.
//
// 17/12/2026 (Leonardo, representantes: "o celular esquenta na hora do acerto"; "não precisa de 4K, tem que ser o suficiente para bipar"). Medição de 7 dias: iPhone com a câmera em 4K
//   lendo ~12 vezes por segundo; em sessões de mais de 10 min, 55% precisaram reduzir a imagem (aparelho quente).
//   9) SEM 4K NO IPHONE E NO COMPUTADOR. Agora pede 1920x1080. O leitor só usa a faixa central; com imagem de 1.080 px o zoom da câmera vai sozinho a 2x (regra de 28/11 abaixo),
//      e a faixa chega com o mesmo detalhe por listra que o 4K em 1x dava, mas com 1/4 dos pontos para a câmera gerar, copiar e ler. A representante ainda troca o zoom no botão.
//  10) ANDROID TAMBÉM EM 1080 (17/12/2026, Leonardo: "abaixa do Android para 1080p"). Era 2560x1440. Com imagem de 1.080 px o modo leve abre o zoom em 1,5x (regra abaixo):
//      a etiqueta chega com mais detalhe por listra que o 1.440 em 1x e a câmera gera quase metade dos pontos. Os dois motores e os tetos do modo leve não mudam.
// Nada é presumido: o que o aparelho aplicou de verdade aparece no diagnóstico (segure o dedo 1 segundo sobre a imagem da câmera).
// Segurança do uso: a imagem NÃO sai do aparelho e nada é gravado; só o número lido sobe. A câmera e o som desligam ao sair da tela.
import { e, useEffect, useRef, useState } from "@/shared/react";
import { enviarBip, marcarBip } from "@/apps/montagem/lib/metricas-bip";   // 03/12/2026: medição da bipagem (tempo por peça, tentativas, aparelho), antes de pensar em SDK pago

var ALTURA_CAMERA = 190;   // px no celular (28/11/2026, Marcus: era 144)
var FORMATOS = ["code_128", "code_39", "code_93", "ean_13", "ean_8", "upc_a", "upc_e", "itf", "codabar"];
var FORMATOS_ZX = ["Code128", "Code39", "Code93", "Codabar", "ITF", "EAN13", "EAN8", "UPCA", "UPCE"];
var OPC_ZX = {formats:FORMATOS_ZX, tryHarder:true, tryRotate:true, tryDownscale:false, tryInvert:false, maxNumberOfSymbols:1};   // sem inverter e sem reduzir: etiqueta é preta no branco e pequena; cada opção a menos é tempo a menos por quadro
var ENTRE_LEITURAS = 800;   // ms: o mesmo número na mira não conta de novo antes disso (a peça só conta outra vez se sair da mira e voltar). 28/11/2026: era 1000; duas peças de código igual trocadas depressa na mira não contavam a segunda
// PORTÃO DA LEITURA (07/12/2026, Marcus: "uma leitura registra UMA unidade"). Toda leitura da câmera passa aqui ANTES de chegar à tela; a função é síncrona, então duas chamadas juntas nunca passam as duas.
// (1) A mesma etiqueta que continua na mira não conta de novo, nem depois de 3 s: precisa sumir da mira por `ausencia` ms (nova apresentação física). (2) Depois de uma leitura aceita, nada é aceito por `intervalo` ms.
// g = {cod, aceito, visto} guardado por tela (PORTOES[onde]), para valer também se a câmera for fechada e aberta de novo. Teste: scripts/testar-bipagem-unica.mjs.
var PORTOES = {};
function portaoDe(onde){ var k = onde || "_"; return PORTOES[k] || (PORTOES[k] = {cod:"", aceito:-1e15, visto:-1e15}); }
// 14/12/2026 (Leonardo, representantes: "às vezes bipa 2x a mesma peça"): o portão lembra TODAS as etiquetas aceitas que ainda estão na mira (g.vistos), não só a última.
// Antes, com duas peças na imagem (A, depois B), a A voltava a contar assim que a B era lida. Cada etiqueta só conta de novo depois de sumir da mira por `ausencia` ms.
function portaoLeitura(g, cod, agora, opc){
  var intervalo = (opc && opc.intervalo) || 0, ausencia = (opc && opc.ausencia) || ENTRE_LEITURAS, vs = g.vistos || (g.vistos = {});
  if(g.cod && !(g.cod in vs)) vs[g.cod] = g.visto;   // portão criado antes desta versão
  var visto = vs[cod];
  if(visto!==undefined && agora-visto < ausencia){ vs[cod] = agora; g.visto = agora; return false; }   // a mesma etiqueta continua na mira
  if(agora-g.aceito < intervalo){ if(visto!==undefined) vs[cod] = agora; return false; }   // dentro do intervalo depois da última leitura aceita
  Object.keys(vs).forEach(function(k){ if(agora-vs[k] >= ausencia) delete vs[k]; });   // etiquetas que já saíram da mira
  vs[cod] = agora; g.cod = cod; g.aceito = agora; g.visto = agora; return true;
}
var MAX_PONTOS = 2600000;    // teto de pontos lidos por quadro, para não sobrecarregar o celular
var MAX_PONTOS_NATIVO = 1000000;   // leitor nativo do Android: o tempo dele quase não cai com menos pontos, e com 1 milhão ele já lia (a redução automática deixava todos em 0,85 milhão)
var PEDIDO = {width:{ideal:1920}, height:{ideal:1080}, frameRate:{ideal:30}};   // 17/12/2026: era 3840x2160 (4K esquentava o celular no acerto); ver itens 9 e 10 no topo
// Modo leve (Android). Teto e redução mínima do zxing: 1.100.000 x 0,9 x 0,9 = 891 mil pontos, o mesmo que ele lia antes (2.460.000 x 0,6 x 0,6 = 886 mil).
var PEDIDO_LEVE = {width:{ideal:1920}, height:{ideal:1080}, frameRate:{ideal:30}}, MAX_PONTOS_LEVE = 1100000, ESCALA_MIN = 0.6, ESCALA_MIN_LEVE = 0.9;
function modoLeve(){ return typeof navigator !== "undefined" && /android/i.test(navigator.userAgent || ""); }
function pedido(){ return modoLeve() ? PEDIDO_LEVE : PEDIDO; }
// De quem é a vez no modo leve: o zxing entra quando gastou menos da metade do tempo do nativo. Motor rápido lê mais vezes; motor lento não segura o outro.
function vezDoZxing(temNativo, temZxing, msNativo, msZxing){ return temZxing && (!temNativo || msZxing * 2 < msNativo); }

// ── ZXING FORA DA TELA ── Um Worker só para o admin inteiro, criado na primeira câmera aberta e reaproveitado nas outras telas (o .wasm carrega uma vez).
var ZW = null, SEM_WORKER = false;
function trabalhadorZx(){
  if(ZW) return ZW;
  var w = new Worker(new URL("./leitor-zxing-worker.js", import.meta.url)), fila = {}, n = 0;
  var quebrar = function(msg){
    var f = fila; fila = {}; ZW = null; SEM_WORKER = true;
    try { w.terminate(); } catch(x){}
    Object.keys(f).forEach(function(id){ f[id].rej(Object.assign(new Error(msg), {morto:true})); });
  };
  w.onmessage = function(ev){ var d = ev.data || {}, f = fila[d.id]; if(!f) return; delete fila[d.id]; if(d.erro) f.rej(new Error(d.erro)); else f.res(d); };
  w.onerror = function(ev){ quebrar("worker: " + ((ev && ev.message) || "erro")); };
  ZW = {quebrar:quebrar, ler:function(img, opc){
    return new Promise(function(res, rej){ var id = ++n; fila[id] = {res:res, rej:rej}; w.postMessage({id:id, data:img.data, width:img.width, height:img.height, opc:opc}, [img.data.buffer]); });
  }};
  return ZW;
}
function comPrazo(pr, ms){ return Promise.race([pr, new Promise(function(_, rej){ setTimeout(function(){ rej(Object.assign(new Error("sem resposta"), {morto:true})); }, ms); })]); }
// Motor zxing: {nome, worker, ler(ImageData) -> {cod, fmt}}. Primeiro no Worker; sem ele, na tela.
function zxNaTela(){
  return import("zxing-wasm/reader").then(function(zx){
    return zx.readBarcodes(new ImageData(8, 8), {formats:["Code128"]}).then(function(){
      return {nome:"zxing-cpp (wasm)", worker:false, ler:function(img){ return zx.readBarcodes(img, OPC_ZX).then(function(r){ var b = r && r[0]; return {cod:b ? String(b.text || "") : "", fmt:b ? String(b.format || "") : ""}; }); }};
    });
  });
}
function zxNoWorker(){
  if(SEM_WORKER || typeof Worker === "undefined") return Promise.reject(new Error("sem worker"));
  var zw; try { zw = trabalhadorZx(); } catch(x){ SEM_WORKER = true; return Promise.reject(x); }
  return comPrazo(zw.ler(new ImageData(8, 8), {formats:["Code128"]}), 20000).then(function(){
    return {nome:"zxing (worker)", worker:true, ler:function(img){ return zw.ler(img, OPC_ZX); }};
  });
}
function carregarZx(){ return zxNoWorker().catch(function(){ SEM_WORKER = true; if(ZW) ZW.quebrar("sem resposta"); return zxNaTela(); }); }

// Escolhas do aparelho (lente, zoom, luz): ficam só na memória, enquanto o admin está aberto. Nada é gravado no navegador nem no banco: são do aparelho, não do atendimento.
var PREF = {};
function lerPref(k, pad){ return k in PREF ? PREF[k] : pad; }
function gravarPref(k, v){ PREF[k] = String(v); }

// ── SOM ── O celular só toca depois de um toque na tela. O contexto de som é criado e destravado no PRIMEIRO toque em qualquer tela do admin (login, menu), não só na tela da câmera.
var AUDIO = null, DESTRAVADO = false;
function audio(){
  try {
    var AC = window.AudioContext || window.webkitAudioContext; if(!AC) return null;
    if(!AUDIO || AUDIO.state === "closed"){ AUDIO = new AC(); DESTRAVADO = false; }   // 14/12/2026: o iPhone pode fechar o contexto de vez (ligação, outro app com som); sem isso o bip ficava mudo até recarregar
    if(AUDIO.state !== "running"){ var r = AUDIO.resume(); if(r && r.catch) r.catch(function(){}); }   // "suspended" ou "interrupted" (iPhone, depois de sair do Safari)
    return AUDIO;
  } catch(x){ return null; }
}
if(typeof document !== "undefined") document.addEventListener("visibilitychange", function(){ if(!document.hidden && AUDIO) audio(); });   // ao voltar para o admin, religa o som antes do próximo bip
function destravar(){
  var a = audio(); if(!a || DESTRAVADO) return;
  try { var s = a.createBufferSource(); s.buffer = a.createBuffer(1, 1, 22050); s.connect(a.destination); s.start(0); DESTRAVADO = true; } catch(x){}
}
if(typeof window !== "undefined") ["pointerdown", "touchend", "keydown"].forEach(function(ev){ window.addEventListener(ev, destravar, {capture:true, passive:true}); });
// No iPhone o som do site fica mudo com a chave de silêncio. Enquanto a câmera está aberta o bip toca mesmo assim; ao sair volta ao normal.
function sessaoSom(on){ try { if(navigator.audioSession) navigator.audioSession.type = on ? "playback" : "auto"; } catch(x){} }
// 14/12/2026 (representantes sem som): com o som "dormindo", o bip era agendado antes de o contexto acordar e se perdia. Agora espera acordar (até 1,5 s; depois disso o bip chegaria atrasado e confundiria).
function tom(freq, ini, dur, vol){
  try {
    var a = audio(); if(!a) return;
    if(a.state !== "running"){
      var t0 = Date.now(), r = a.resume();
      if(r && r.then) r.then(function(){ if(Date.now() - t0 < 1500 && a.state === "running") tocar(a, freq, ini, dur, vol); }, function(){});
      return;
    }
    tocar(a, freq, ini, dur, vol);
  } catch(x){}
}
function tocar(a, freq, ini, dur, vol){
  try {
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + ini;
    o.type = "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.setValueAtTime(vol, t + dur - 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.01);
  } catch(x){}
}
function vibrar(v){ try { if(navigator.vibrate) navigator.vibrate(v); } catch(x){} }
// 28/11/2026 (Marcus): bip curto e fino, de leitor comercial. Sucesso = 1 bip de 70 ms em 2.350 Hz. Erro = 2 bips de 50 ms, mais baixos. Quem chama é a tela, só quando a peça foi (ou não foi) registrada.
// 14/12/2026: volume subiu (0,3 → 0,5 e 0,28 → 0,45); em loja com barulho o bip não era ouvido.
function bipeOk(){ vibrar(40); tom(2350, 0, 0.07, 0.5); }
function bipeErro(){ vibrar([35, 45, 35]); tom(1250, 0, 0.05, 0.45); tom(1250, 0.11, 0.05, 0.45); }
// Vale número de barras com 7 a 13 dígitos (a DevMaster guarda 8) ou código de peça (CL2542, BB0531). Leitura torta (ex.: 6 dígitos) é descartada.
// 02/12/2026: também 2B0010 (começa com número) e CL2723J (termina com letra), sempre com pelo menos uma letra.
function valido(c){ return /^\d{7,13}$/.test(c) || /^(?=.*[A-Z])[A-Z0-9]{1,4}\d{3,6}[A-Z]?$/.test(c); }

// ── LENTE ── O nome da câmera vem do aparelho (inglês ou português). Sem nome reconhecido, fica a câmera que o aparelho escolheu.
function tipoLente(l){
  l = String(l || "").toLowerCase();
  if(/tripl/.test(l)) return "tripla";
  if(/tele/.test(l)) return "tele";
  if(/(dual|dupl).*(wide|grande|ampla)|(wide|grande|ampla).*(dual|dupl)/.test(l)) return "duplaGA";
  if(/ultra|0[.,]5/.test(l)) return "ultra";
  if(/dual|dupl/.test(l)) return "dupla";
  return "normal";
}
function melhorLente(devs, atual){
  var tras = devs.filter(function(d){ return d.kind === "videoinput" && d.label && /back|rear|tras|environment/i.test(d.label); });
  if(tras.length < 2) return null;
  var por = function(t){ return tras.filter(function(d){ return tipoLente(d.label) === t; })[0] || null; };
  if(/camera\d* \d+/i.test(atual)){   // Android ("camera2 0, facing back"): a de número 0 é a principal
    var c0 = tras.filter(function(d){ return /camera\d* 0\b/i.test(d.label); })[0];
    return c0 && c0.label !== atual ? c0 : null;
  }
  var alvo = por("duplaGA") || por("tripla");
  if(alvo) return alvo.label === atual ? null : alvo;
  var ta = tipoLente(atual);
  return ta === "ultra" || ta === "tele" ? (por("normal") || por("dupla")) : null;
}
function pedir(extra){ return navigator.mediaDevices.getUserMedia({video:Object.assign({}, pedido(), extra), audio:false}); }
function fechar(st){ try { if(st) st.getTracks().forEach(function(t){ t.stop(); }); } catch(x){} }
// Abre a câmera traseira. A lente escolhida fica lembrada enquanto o admin está aberto ("padrao" = a do aparelho serve), para não abrir a câmera duas vezes a cada tela.
async function abrirCamera(){
  var salvo = lerPref("sorelly_cam_lente", ""), st = null;
  if(salvo && salvo !== "padrao"){ try { st = await pedir({deviceId:{exact:salvo}}); } catch(x){ st = null; salvo = ""; gravarPref("sorelly_cam_lente", ""); } }
  if(!st) st = await pedir({facingMode:{ideal:"environment"}});
  if(salvo) return st;
  var alvo = null;
  try { alvo = melhorLente(await navigator.mediaDevices.enumerateDevices(), (st.getVideoTracks()[0] || {}).label || ""); } catch(x){ alvo = null; }
  if(!alvo){ gravarPref("sorelly_cam_lente", "padrao"); return st; }
  fechar(st);   // o iPhone só deixa uma câmera aberta por vez
  var st2 = null;
  try {
    st2 = await pedir({deviceId:{exact:alvo.deviceId}});
    var t2 = st2.getVideoTracks()[0], c2 = t2.getCapabilities ? t2.getCapabilities() : {}, tp = tipoLente(alvo.label);
    if((tp === "duplaGA" || tp === "tripla") && !c2.zoom){ fechar(st2); st2 = null; }   // sem controle de zoom não dá para garantir que a câmera conjunta abre na lente principal
  } catch(x){ fechar(st2); st2 = null; }
  if(st2){ gravarPref("sorelly_cam_lente", alvo.deviceId); return st2; }
  gravarPref("sorelly_cam_lente", "padrao");
  return pedir({facingMode:{ideal:"environment"}});
}

function LeitorCamera(p){
  var ref = useRef(null), st = useState({est:"abrindo", msg:"", flash:0, luz:false, zoom:0}), estado = st[0], setEstado = st[1];
  var tn = useState(false), tentou = tn[0], setTentou = tn[1], tt = useState(0), tentativa = tt[0], setTentativa = tt[1], lz = useState(false), luzOn = lz[0], setLuzOn = lz[1], fotoRef = useRef(null), fs = useState(""), fotoMsg = fs[0], setFotoMsg = fs[1];
  var ctl = useRef({}), dgS = useState(""), diag = dgS[0], setDiag = dgS[1], verDiag = useRef(false), toque = useRef(null);
  var lerRef = useRef(p.aoLer); lerRef.current = p.aoLer;
  useEffect(function(){
    var vivo = true, stream = null, timer = null, quadro = 0, v = null, dg = {n:0, ms:0, msN:0, bruto:"", motor:"", t:0, n0:0, fixo:"", area:""};
    var med = {t0:Date.now(), pronto:0, tUlt:0, nUlt:0, soma:0, somaUlt:0, escMin:1, fechou:false, nN:0, msN:0, copia:0, nZ:0, msZ:0}, onde = p.onde || "", leve = modoLeve();   // medição (lib/metricas-bip.js)
    function parar(){
      if(med.pronto && !med.fechou){ med.fechou = true; marcarBip({tipo:"fechou", onde:onde, ms:Date.now()-med.pronto, quadros:dg.n, msQuadro:Math.round(med.soma/Math.max(1, dg.n)), escala:med.escMin, motor:dg.motor, modo:leve ? "leve" : undefined, msNativo:med.nN ? Math.round(med.msN/med.nN) : undefined, msCopia:med.nZ ? Math.round(med.copia/med.nZ) : undefined, msZxing:med.nZ ? Math.round(med.msZ/med.nZ) : undefined}); enviarBip("fechou"); }
      vivo = false; if(timer) clearTimeout(timer);
      try { if(v && quadro && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(quadro); } catch(x){}
      fechar(stream); try { if(v) v.srcObject = null; } catch(x){}
      document.removeEventListener("visibilitychange", aoVoltar); sessaoSom(false); ctl.current = {};
    }
    // Ao voltar para o Safari o iPhone pode ter encerrado a câmera: abre de novo sozinha.
    function aoVoltar(){
      if(document.hidden || !vivo) return;
      var t = stream && stream.getVideoTracks()[0];
      if(stream && (!t || t.readyState === "ended")){ setTentativa(function(n){ return n + 1; }); return; }
      try { if(v && v.paused) v.play(); } catch(x){}
    }
    document.addEventListener("visibilitychange", aoVoltar); sessaoSom(true); audio();
    (async function(){
      if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ setEstado({est:"erro", msg:"Este aparelho ou navegador não abre a câmera aqui. Digite o código da peça."}); return; }
      try { stream = await abrirCamera(); }
      catch(x){ marcarBip({tipo:"erro", onde:onde, erro:String((x && x.name) || x).slice(0, 60)}); setEstado({est:"erro", msg: x && x.name==="NotAllowedError" ? "A câmera está bloqueada. Permita o uso da câmera nas configurações do celular, ou digite o código." : "Não consegui abrir a câmera. Digite o código da peça."}); return; }
      if(!vivo){ parar(); return; }
      v = ref.current; if(!v){ parar(); return; }
      // ── Ajustes da câmera: só o que o aparelho diz que aceita (getCapabilities); depois confere o que ficou (getSettings) ──
      var tr = stream.getVideoTracks()[0], cap = {}, ajuste = {}, tp = tipoLente(tr.label), z = 1;
      try { cap = tr.getCapabilities ? (tr.getCapabilities() || {}) : {}; } catch(x){ cap = {}; }
      var cfgDe = function(){ try { return tr.getSettings ? (tr.getSettings() || {}) : {}; } catch(x){ return {}; } }, cfg0 = cfgDe();
      var aplicar = async function(c){   // os ajustes vão sempre juntos: mudar a luz não pode desfazer o zoom
        Object.assign(ajuste, c);
        try { await tr.applyConstraints({advanced:[Object.assign({}, ajuste)]}); } catch(x){ try { await tr.applyConstraints({advanced:[c]}); } catch(y){} }
        var s2 = cfgDe();
        if(c.zoom && s2.zoom && Math.abs(s2.zoom - c.zoom) > 0.05){ try { await tr.applyConstraints({zoom:{ideal:c.zoom}}); } catch(x){} s2 = cfgDe(); }
        if(cfg0.width && s2.width && s2.width < cfg0.width){ try { await tr.applyConstraints(Object.assign({}, pedido(), {advanced:[Object.assign({}, ajuste)]})); } catch(x){} }   // o ajuste não pode derrubar a resolução
      };
      if(cap.focusMode && cap.focusMode.indexOf("continuous") >= 0) await aplicar({focusMode:"continuous"});   // foco contínuo, onde o aparelho deixa escolher (no iPhone ele já é contínuo)
      // Câmera conjunta do iPhone: se o zoom mínimo for 1, o 1 é a ultra-angular e a lente principal é o 2.
      var fator = (tp === "duplaGA" || tp === "tripla") && cap.zoom && cap.zoom.min >= 1 ? 2 : 1;
      var passos = cap.zoom ? [1, 1.5, 2].filter(function(o){ return o * fator <= cap.zoom.max + 0.01; }) : [];
      if(cap.zoom){
        // Enquadramento natural (1x) quando a imagem é grande. Imagem pequena: zoom da câmera até dar pixels suficientes por listra. A representante pode trocar no botão; a escolha vale enquanto o admin está aberto.
        var lado = Math.min(cfg0.width || 0, cfg0.height || 0), zs = parseFloat(lerPref("sorelly_cam_zoom", ""));
        z = passos.indexOf(zs) >= 0 ? zs : leve ? (!lado || lado >= 1300 ? 1 : 1.5) : (!lado || lado >= 1800 ? 1 : lado >= 1300 ? 1.5 : 2);   // modo leve: 1.440 já é o detalhe que os leitores usam, então o enquadramento continua em 1x
        while(z > 1 && passos.indexOf(z) < 0) z -= 0.5;
        await aplicar({zoom:Math.max(cap.zoom.min, z * fator)});
      }
      var lanterna = !!cap.torch, luz = lanterna && lerPref("sorelly_cam_luz", "0") === "1";
      if(luz) await aplicar({torch:true});
      if(!vivo){ parar(); return; }
      ctl.current = {
        zoom: async function(){ z = passos[(passos.indexOf(z) + 1) % passos.length] || 1; gravarPref("sorelly_cam_zoom", z); await aplicar({zoom:Math.max(cap.zoom.min, z * fator)}); fixar(); if(vivo) setEstado(function(x){ return Object.assign({}, x, {zoom:z}); }); },
        luz: async function(on){ gravarPref("sorelly_cam_luz", on ? "1" : "0"); await aplicar({torch:on}); fixar(); }
      };
      v.srcObject = stream; v.setAttribute("playsinline", "true"); v.muted = true;
      try { await v.play(); } catch(x){}
      var cv = document.createElement("canvas"), cx = cv.getContext("2d", {willReadFrequently:true}), cvN = document.createElement("canvas"), cxN = cvN.getContext("2d", {willReadFrequently:true});
      var volta = 0, escala = 1, lento = 0, det = null, zxm = null, ocupadoN = false, prev = {zxing:"", nativo:""}, voltaZ = 0, falhasN = 0, descanso = 0, vez = {n:0, z:0};   // vez = tempo gasto por motor no modo leve
      var nomeMotor = function(){ dg.motor = [zxm && zxm.nome, det && "nativo"].filter(Boolean).join(" + "); if(fixar) fixar(); };
      try {
        if(window.BarcodeDetector){
          var sup = window.BarcodeDetector.getSupportedFormats ? await window.BarcodeDetector.getSupportedFormats() : FORMATOS;
          det = new window.BarcodeDetector({formats: FORMATOS.filter(function(f){ return sup.indexOf(f) >= 0; })});
        }
      } catch(x){ det = null; }
      // zxing-cpp em todo aparelho. No Android o nativo já lê enquanto o zxing carrega; no iPhone (sem nativo) espera o zxing, como antes.
      var prontoZx = carregarZx().then(function(m){ if(vivo){ zxm = m; vez = {n:0, z:0}; nomeMotor(); } return m; });
      if(det) prontoZx.catch(function(){});
      else { try { await prontoZx; } catch(x){ fechar(stream); stream = null; setEstado({est:"erro", msg:"O leitor não carregou (" + String((x && x.message) || x).slice(0, 80) + "). Use Ler por foto ou digite o código."}); return; } }
      if(!vivo){ parar(); return; }
      nomeMotor();
      // Diagnóstico: o que o aparelho entregou de verdade. Aparece ao segurar o dedo 1 segundo na imagem.
      var fixar = function(){
        var s2 = cfgDe();
        dg.fixo = dg.motor + " · " + (tr.label || "câmera sem nome") + " (" + tp + ")\n"
          + "imagem " + (s2.width || v.videoWidth) + "x" + (s2.height || v.videoHeight) + (s2.frameRate ? " a " + Math.round(s2.frameRate) + " qps" : "")
          + " · zoom " + (cap.zoom ? (s2.zoom != null ? s2.zoom : "?") + " (aceita " + cap.zoom.min + " a " + cap.zoom.max + ")" : "sem controle")
          + " · foco " + (s2.focusMode || "automático do aparelho") + (cap.focusDistance ? " (mín. " + cap.focusDistance.min + " m)" : "")
          + " · luz " + (lanterna ? (s2.torch ? "ligada" : "desligada") : "o aparelho não deixa o site ligar");
      };
      fixar();
      // Cada quadro novo: copia só a FAIXA QUE APARECE na tela, nos pixels originais da câmera, e lê uma vez.
      // A cada 3 quadros o zxing lê a mesma faixa na metade do tamanho: é barato e resolve o código que ficou grande ou sem foco por estar perto demais.
      var faixa = function(){
        var vw = v.videoWidth, vh = v.videoHeight; if(!vw || !vh) return null;
        var cw = v.clientWidth || vw, ch = v.clientHeight || vh, esc = Math.max(cw / vw, ch / vh), w = Math.min(vw, Math.round(cw / esc)), h = Math.min(vh, Math.round(ch / esc));
        return {x:Math.round((vw - w) / 2), y:Math.round((vh - h) / 2), w:w, h:h};
      };
      var imagemZx = function(fx){
        var k = Math.min(1, Math.sqrt((leve ? MAX_PONTOS_LEVE : MAX_PONTOS) / (fx.w * fx.h))) * escala * ((leve ? voltaZ : volta) % 3 === 0 ? 0.5 : 1), lw = Math.max(8, Math.round(fx.w * k)), lh = Math.max(8, Math.round(fx.h * k));
        if(cv.width !== lw) cv.width = lw; if(cv.height !== lh) cv.height = lh;
        cx.drawImage(v, fx.x, fx.y, fx.w, fx.h, 0, 0, lw, lh);
        dg.area = lw + "x" + lh;
        return cx.getImageData(0, 0, lw, lh);
      };
      // Tempo por quadro do motor principal (o zxing; só o nativo enquanto o zxing carrega; no modo leve, o motor da vez). ajusta = pode reduzir a imagem do zxing.
      var medir = function(ms, agora, ajusta){
        dg.n++; if(ajusta || !zxm) dg.ms = ms; med.soma += ms; if(escala < med.escMin) med.escMin = escala;
        if(ajusta){   // aparelho lento: diminui um pouco a imagem lida, até 60% (no modo leve, até 90%: a imagem já vem menor da câmera)
          if(ms > 160) lento++; else if(lento) lento--;
          if(lento > 8 && escala > (leve ? ESCALA_MIN_LEVE : ESCALA_MIN)){ escala = Math.round((escala - 0.1) * 10) / 10; lento = 0; }
        }
        if(agora - dg.t > 1000){
          var lps = Math.round((dg.n - dg.n0) * 1000 / (agora - dg.t)); dg.t = agora; dg.n0 = dg.n;
          if(verDiag.current) setDiag(dg.fixo + "\nárea lida " + dg.area + (escala < 1 ? " (" + Math.round(escala * 100) + "%)" : "") + (zxm ? " · zxing " + dg.ms + " ms" : "") + (det ? " · nativo " + dg.msN + " ms" : "") + " · " + lps + " leituras/s · " + (dg.bruto ? "último " + dg.bruto : "nada lido ainda"));
        }
      };
      // Resultado de qualquer motor. Code 128 e EAN têm dígito de controle: uma leitura basta. Formato sem controle (ITF, Code 39, Codabar) só vale se o mesmo motor ler igual em 2 quadros seguidos.
      var tratar = function(bruto, fmt, motor, agora){
        var cod = String(bruto || "").trim().toUpperCase().replace(/\s+/g, "");
        if(!cod){ prev[motor] = ""; return; }
        dg.bruto = cod + " (" + fmt + ", " + motor + ")";
        if(!valido(cod)) return;
        var fraco = /itf|39|codabar/i.test(fmt), firme = !fraco || prev[motor] === cod; prev[motor] = cod;
        if(!firme || !vivo) return;
        if(portaoLeitura(portaoDe(onde), cod, agora, {intervalo:p.intervalo, ausencia:p.ausencia})){
          if(!p.semBip) bipeOk();
          setEstado(function(x){ return Object.assign({}, x, {flash:agora}); });
          setTimeout(function(){ if(vivo) setEstado(function(x){ return Object.assign({}, x, {flash:0}); }); }, 600);
          var qM = dg.n - med.nUlt;   // medição: tempo desde a leitura anterior (ou desde a câmera pronta) e quadros tentados até ler esta peça
          marcarBip({tipo:"leitura", onde:onde, origem:"camera", ms:agora - med.tUlt, quadros:qM, msQuadro:Math.round((med.soma - med.somaUlt)/Math.max(1, qM)), fmt:fmt, escala:escala, motor:motor, modo:leve ? "leve" : undefined});
          med.tUlt = agora; med.nUlt = dg.n; med.somaUlt = med.soma;
          if(leve) descanso = agora + Math.max(0, (p.intervalo || 0) - 100);
          lerRef.current(cod);
        }   // recusada pelo portão: não conta, não toca e não pisca
      };
      // Leitor nativo. No Android (modo leve) é chamado na vez dele e o próximo quadro espera o resultado; fora do Android roda junto com o zxing, sem a tela esperar por ele.
      var lerNativo = function(fx){
        ocupadoN = true;
        var k = Math.min(1, Math.sqrt(MAX_PONTOS_NATIVO / (fx.w * fx.h))), lw = Math.max(8, Math.round(fx.w * k)), lh = Math.max(8, Math.round(fx.h * k)), t0 = performance.now();
        if(cvN.width !== lw) cvN.width = lw; if(cvN.height !== lh) cvN.height = lh;
        cxN.drawImage(v, fx.x, fx.y, fx.w, fx.h, 0, 0, lw, lh);
        if(leve) dg.area = lw + "x" + lh;
        return (leve ? comPrazo(det.detect(cvN), 8000) : det.detect(cvN)).then(function(r){
          var ms = Math.round(performance.now() - t0), agora = Date.now(), b = r && r[0]; ocupadoN = false; if(!vivo) return;
          falhasN = 0; med.nN++; med.msN += ms; vez.n += ms;
          dg.msN = ms; if(leve || !zxm) medir(ms, agora, false);
          tratar(b ? String(b.rawValue || "") : "", b ? String(b.format || "") : "", "nativo", agora);
        }, function(){
          ocupadoN = false; vez.n += Math.max(50, performance.now() - t0);
          if(leve && ++falhasN >= 3 && zxm && vivo){ det = null; nomeMotor(); }   // o leitor nativo do aparelho parou: segue só com o zxing
        }).catch(function(){});
      };
      // Uma leitura do zxing, nos dois modos.
      var lerZx = async function(zm, fx){
        voltaZ++;
        var t0 = performance.now(), r = null, copia = 0;
        try { var img = imagemZx(fx); copia = performance.now() - t0; r = await (zm.worker ? comPrazo(zm.ler(img), 8000) : zm.ler(img)); }
        finally { vez.z += Math.max(1, performance.now() - t0); }   // conta também quando falha, para o zxing não tomar a vez do nativo
        if(!vivo) return;
        var agora = Date.now(), ms = Math.round(performance.now() - t0); med.nZ++; med.msZ += ms; med.copia += copia;   // copia = tirar a imagem do vídeo, antes de ler
        medir(ms, agora, true);
        tratar(r.cod, r.fmt, "zxing", agora);
      };
      // O Worker parou de responder: volta a ler o zxing na tela, sem fechar a câmera.
      var zxNaTelaDeNovo = function(){ zxm = null; nomeMotor(); zxNaTela().then(function(m){ if(vivo){ zxm = m; vez = {n:0, z:0}; nomeMotor(); } }).catch(function(){}); };
      if(!vivo){ parar(); return; }
      setLuzOn(luz); setEstado({est:"lendo", msg:"", flash:0, luz:lanterna, zoom:passos.length > 1 ? z : 0});
      med.pronto = med.tUlt = Date.now(); var cfgM = cfgDe();
      marcarBip({tipo:"abriu", onde:onde, ms:med.pronto-med.t0, motor:dg.motor, imagem:(cfgM.width || v.videoWidth)+"x"+(cfgM.height || v.videoHeight), qps:cfgM.frameRate ? Math.round(cfgM.frameRate) : null, lente:tp, nomeLente:String(tr.label||"").slice(0, 60), zoom:cfgM.zoom != null ? cfgM.zoom : null});
      var agendar = function(){
        if(!vivo) return;
        var falta = descanso - Date.now(); descanso = 0;
        if(falta > 0){ timer = setTimeout(passo, falta); return; }
        if(v.requestVideoFrameCallback && !document.hidden) quadro = v.requestVideoFrameCallback(passo);   // chama só quando existe quadro NOVO
        else timer = setTimeout(passo, document.hidden ? 400 : 40);
      };
      var passo = async function(){
        quadro = 0; if(!vivo) return;
        if(!document.hidden && v.readyState >= 2){
          var fx = faixa();
          if(fx){
            volta++;
            var zm = zxm, vezZ = !leve || vezDoZxing(!!det, !!zm, vez.n, vez.z);
            if(det && !ocupadoN && !(leve && vezZ)){ try { var lendoN = lerNativo(fx); if(leve) await lendoN; } catch(x){ ocupadoN = false; } }
            if(zm && vezZ){
              try { await lerZx(zm, fx); if(!vivo) return; }
              catch(x){
                if(x && x.morto && zm === zxm && vivo){ if(zm.worker && ZW) ZW.quebrar("sem resposta"); zxNaTelaDeNovo(); }
              }
            }
          }
        }
        agendar();
      };
      agendar();
    })();
    return parar;
  }, [tentativa]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Ler por foto: abre a câmera do próprio celular (foco automático e foto inteira, bem mais nítida que o vídeo) e lê o código da foto.
  async function lerFoto(ev){
    var f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if(!f) return;
    setFotoMsg("Lendo a foto...");
    try {
      var bm = await createImageBitmap(f), k = Math.min(1, 2600 / Math.max(bm.width, bm.height)), c = document.createElement("canvas");
      c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
      var cx = c.getContext("2d", {willReadFrequently:true}); cx.drawImage(bm, 0, 0, c.width, c.height);
      var zx = await import("zxing-wasm/reader");
      var r = await zx.readBarcodes(cx.getImageData(0, 0, c.width, c.height), Object.assign({}, OPC_ZX, {tryDownscale:true, tryInvert:true}));
      var cod = r && r[0] ? String(r[0].text || "").trim().toUpperCase().replace(/\s+/g, "") : "";
      if(cod){ marcarBip({tipo:"leitura", onde:p.onde||"", origem:"foto"}); if(!p.semBip) bipeOk(); setFotoMsg("Li " + cod); lerRef.current(cod); setTimeout(function(){ setFotoMsg(""); }, 2500); }
      else { marcarBip({tipo:"foto_sem_codigo", onde:p.onde||""}); setFotoMsg("Não achei código nessa foto."); }
    } catch(x){ marcarBip({tipo:"foto_sem_codigo", onde:p.onde||""}); setFotoMsg("Não consegui ler a foto. Digite o código."); }
  }
  var alternarLuz = function(){ if(!ctl.current.luz) return; var novo = !luzOn; setLuzOn(novo); ctl.current.luz(novo); };
  var soltar = function(){ if(toque.current){ clearTimeout(toque.current); toque.current = null; } };
  var segurar = function(ev){ if(ev.target && ev.target.closest && ev.target.closest("button")) return; soltar(); toque.current = setTimeout(function(){ verDiag.current = !verDiag.current; setDiag(verDiag.current ? "Lendo o aparelho..." : ""); }, 1000); };
  useEffect(function(){ return soltar; }, []);
  // Com aoDesligar (telas de bipagem): câmera bloqueada ou indisponível recolhe a área sozinha e a bipagem manual segue liberada.
  useEffect(function(){ if(estado.est==="erro" && p.aoDesligar) p.aoDesligar(); }, [estado.est]);   // eslint-disable-line react-hooks/exhaustive-deps
  if(estado.est==="erro" && p.aoDesligar) return null;
  var BOLA = "absolute grid h-6 min-w-6 place-items-center rounded-full bg-black/60 px-1 text-[13px] leading-none ";
  return e("div",{className:"flex shrink-0 flex-col"},
    estado.est==="erro"
      ? e("div",{className:"flex flex-col gap-1"}, e("button",{type:"button", onClick:function(){ setTentou(true); setEstado({est:"abrindo", msg:"", flash:0, luz:false, zoom:0}); setTentativa(tentativa+1); }, className:"flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#C9A13B] text-[13px] font-semibold text-white"}, "Ativar câmera"), tentou && estado.msg && e("p",{className:"px-1 text-[11px] text-[#8A6A12]"}, estado.msg))
      : e("div",{className:"relative w-full select-none overflow-hidden bg-[#222]", style:{height:(p.altura ? p.altura+"px" : "clamp(80px, 12vh, 100px)"), WebkitTouchCallout:"none"}, onPointerDown:segurar, onPointerUp:soltar, onPointerLeave:soltar, onPointerCancel:soltar, onContextMenu:function(ev){ ev.preventDefault(); }},
          e("video",{ref:ref, playsInline:true, muted:true, className:"absolute inset-0 size-full object-cover"}),
          e("div",{className:"pointer-events-none absolute inset-x-0 top-1/2 h-px "+(estado.flash ? "bg-[#22C55E]" : "bg-[#C9A13B]")}),
          (p.aoFechar || p.aoDesligar) && e("button",{type:"button", onClick:p.aoFechar || p.aoDesligar, "aria-label":"Fechar câmera", className:BOLA+"right-1 top-1 txt-branco"}, "×"),
          estado.luz && e("button",{type:"button", onClick:alternarLuz, "aria-label":"Lanterna", "aria-pressed":luzOn, className:BOLA+"bottom-1 left-1 "+(luzOn ? "text-[#E8C766]" : "txt-branco")}, "☀"),
          estado.zoom>0 && e("button",{type:"button", onClick:function(){ if(ctl.current.zoom) ctl.current.zoom(); }, "aria-label":"Zoom da câmera", className:BOLA+"bottom-1 txt-branco "+(estado.luz ? "left-8" : "left-1")}, String(estado.zoom).replace(".", ",")+"x"),
          e("button",{type:"button", onClick:function(){ if(fotoRef.current) fotoRef.current.click(); }, className:"absolute bottom-1 right-1 h-6 rounded-full bg-black/60 px-2 text-[11px] txt-branco"}, "Ler por foto"),
          fotoMsg && e("p",{className:"pointer-events-none absolute inset-x-16 bottom-1 rounded bg-black/70 px-2 text-center text-[11px] font-semibold txt-branco"}, fotoMsg),
          diag && e("p",{className:"pointer-events-none absolute inset-x-1 top-1 whitespace-pre-line rounded bg-black/75 px-2 py-1 text-left text-[11px] leading-tight txt-branco"}, diag)),
    e("input",{ref:fotoRef, type:"file", accept:"image/*", capture:"environment", className:"hidden", onChange:lerFoto}));
}

export { LeitorCamera, ALTURA_CAMERA, bipeOk, bipeErro, portaoLeitura, portaoDe, vezDoZxing };
