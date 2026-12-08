// Sorelly Admin — mobile/leitor-zxing-worker.js
// 08/12/2026 (Leonardo, representantes: "o meu bipe está super lento hoje"). O zxing-cpp lia cada quadro da câmera NA MESMA LINHA DA TELA:
// enquanto procurava o código (60 ms por quadro no iPhone, mais em Android simples), a lista e os botões travavam. Agora a leitura roda aqui, num Web Worker (fora da tela).
// Quem usa: mobile/leitor-camera.js (trabalhadorZx). Recebe {id, data, width, height, opc} (pixels RGBA da faixa da câmera) e devolve {id, cod, fmt, ms} ou {id, erro}.
// A imagem não sai do aparelho; o .wasm baixa uma vez do jsdelivr, igual à leitura na tela.
import { readBarcodes } from "zxing-wasm/reader";

self.onmessage = async function(ev){
  var d = ev.data || {}, t0 = performance.now();
  try {
    var r = await readBarcodes({data:d.data, width:d.width, height:d.height}, d.opc || {});
    var b = r && r[0];
    self.postMessage({id:d.id, cod:b ? String(b.text || "") : "", fmt:b ? String(b.format || "") : "", ms:Math.round(performance.now() - t0)});
  } catch(x){
    self.postMessage({id:d.id, erro:String((x && x.message) || x).slice(0, 120)});
  }
};
