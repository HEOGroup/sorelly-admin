// TESTE DA CÂMERA DA BIPAGEM: modo leve do Android (16/12/2026, caso Edlaine: "meu bipe estava igual uma câmera lenta").
// Abre o leitor de verdade (mobile/leitor-camera.js) num Chromium, com uma câmera de mentira que mostra etiquetas Code 128, e confere:
// imagem pedida, um leitor de cada vez, cada etiqueta contada uma vez, falha de cada leitor, e que fora do Android nada muda.
// O leitor nativo é imitado (o Chromium do computador não tem): lê com o zxing e demora NATIVO ms. Não liga servidor e não toca no banco.
// Uso: node scripts/testar-camera-android.mjs   (saída 1 = alguma conferência falhou)
// Comparar com outra versão do leitor: ANTIGO=<arquivo leitor-camera.js> VELOCIDADE=1 LENTO=6 node scripts/testar-camera-android.mjs
import fs from "node:fs"; import path from "node:path"; import { chromium } from "@playwright/test";
const raiz = process.cwd(), SITE = "https://teste.invalid", nm = (p) => path.join(raiz, "node_modules", p);
let ok = 0, falhou = 0; const conf = (nome, cond, extra) => { if (cond) ok++; else { falhou++; console.log("FALHOU:", nome, extra === undefined ? "" : JSON.stringify(extra)); } };
const JS = { contentType: "text/javascript", headers: { "access-control-allow-origin": "*" } };
const REACT = "useState,useEffect,useRef,useMemo,useReducer,useContext,useCallback,createElement,Fragment,createContext,Component,lazy,Suspense,memo,forwardRef,useLayoutEffect,useId,useSyncExternalStore,startTransition,useTransition,useDeferredValue,Children,cloneElement,isValidElement,StrictMode";
const DOM = "createPortal,flushSync,createRoot,hydrateRoot";
const ponte = (g, n) => `const m = window.${g}; export default m; export const { ${n} } = m;`;
const TELA = `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}#app>div>div{position:relative;overflow:hidden}</style>
<script>window.process={env:{NODE_ENV:"production"}}</script><script src="/umd/react"></script><script src="/umd/react-dom"></script>
<script type="importmap">{"imports":{"@/":"/src/","react":"/ponte/React","react-dom":"/ponte/ReactDOM","react-dom/client":"/ponte/ReactDOM","zxing-wasm/reader":"/zx/es/reader/index.js","zxing-wasm/writer":"/zx/es/writer/index.js"}}</script><div id="app"></div>`;
const UA = { android: "Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36", iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1" };
const nav = await chromium.launch();

// opc = {ua, nativo:"ok"|"falha"|"cego"|"" (não tem), zxing:"ok"|"falha", demora, arquivo, lento}; cena = [[codigo ou "", duração em ms], ...]
async function rodar(opc, cena) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA[opc.ua], hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), pg = await ctx.newPage(), erros = [];
  pg.on("pageerror", (x) => erros.push(String(x)));
  await ctx.route("**/*", async (rt) => { const u = new URL(rt.request().url()), q = u.pathname;
    if (q.endsWith(".wasm")) return opc.zxing === "falha" && q.includes("reader") ? rt.abort() : rt.fulfill({ contentType: "application/wasm", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(nm("zxing-wasm/dist/" + (q.includes("writer") ? "writer/zxing_writer.wasm" : "reader/zxing_reader.wasm"))) });
    if (u.origin !== SITE) return rt.abort();
    if (q === "/") return rt.fulfill({ contentType: "text/html", body: TELA });
    if (q.startsWith("/umd/")) return rt.fulfill({ ...JS, body: fs.readFileSync(nm(q.slice(5) + "/umd/" + q.slice(5) + ".production.min.js"), "utf8") });
    if (q.startsWith("/ponte/")) return rt.fulfill({ ...JS, body: q.endsWith("DOM") ? ponte("ReactDOM", DOM) : ponte("React", REACT) });
    if (q.startsWith("/zx/")) return rt.fulfill({ ...JS, body: fs.readFileSync(nm("zxing-wasm/dist/" + q.slice(4)), "utf8") });
    if (q.startsWith("/src/")) {
      const b = path.join(raiz, q), f = [b, b + ".js", path.join(b, "index.js")].find((x) => fs.existsSync(x) && fs.statSync(x).isFile()); if (!f) return rt.fulfill({ status: 404 });
      let s = fs.readFileSync(opc.arquivo && q.endsWith("/leitor-camera") ? opc.arquivo : f, "utf8");
      if (q.endsWith("/leitor-camera")) s = s.replace('import.meta.url))', 'import.meta.url), {type:"module"})');   // no site o Next monta o Worker; aqui ele é entregue como módulo
      if (q.endsWith("leitor-zxing-worker.js")) s = s.replace('"zxing-wasm/reader"', '"/zx/es/reader/index.js"');
      return rt.fulfill({ ...JS, body: s }); }
    return rt.fulfill({ status: 404, contentType: "application/json", body: "{}" }); });
  await pg.goto(SITE + "/");
  if (opc.lento) { const c = await ctx.newCDPSession(pg); await c.send("Emulation.setCPUThrottlingRate", { rate: opc.lento }); }
  const r = await pg.evaluate(async ({ opc, cena }) => {
    const R = { pedidos: [], lidos: [], juntos: 0, nativo: 0, zxing: 0, areas: [], eventos: [] }; let emN = false, emZ = false;
    localStorage.setItem("sorelly_api_url", location.origin + "/api");
    const f0 = window.fetch; window.fetch = (u, o) => { if (String(u).includes("/bipagem")) { R.eventos.push(...JSON.parse(o.body).itens); return Promise.resolve(new Response("{}")); } return f0(u, o); };
    // etiquetas prontas antes de ligar a câmera
    const W = await import("zxing-wasm/writer"), img = {};
    for (const c of new Set(cena.map((x) => x[0]).filter(Boolean))) img[c] = await createImageBitmap((await W.writeBarcode(c, { format: "Code128", scale: 6, withQuietZones: true })).image);
    // câmera de mentira: entrega o tamanho pedido, com o celular em pé. A etiqueta ocupa `lado` da largura, como a câmera vê.
    let t0 = 0; const tela = document.createElement("canvas"), g = tela.getContext("2d");
    const agora = () => { let t = performance.now() - t0; for (const [c, d] of cena) { if (t < d) return c; t -= d; } return ""; };
    const desenhar = () => { g.fillStyle = "#8b8378"; g.fillRect(0, 0, tela.width, tela.height); const c = agora(); if (c) { const w = tela.width * (opc.lado || 0.5), h = w * 0.28; g.fillStyle = "#fff"; g.fillRect((tela.width - w) / 2 - 10, (tela.height - h) / 2 - 10, w + 20, h + 20); g.drawImage(img[c], (tela.width - w) / 2, (tela.height - h) / 2, w, h); } };
    Object.defineProperty(navigator, "mediaDevices", { value: { enumerateDevices: async () => [], getUserMedia: async (p) => { R.pedidos.push(p.video.width.ideal + "x" + p.video.height.ideal); tela.width = p.video.height.ideal; tela.height = p.video.width.ideal; t0 = performance.now() + 1e9; desenhar(); setInterval(desenhar, 33); return tela.captureStream(30); } } });
    const Z = opc.zxing === "falha" ? null : await import("zxing-wasm/reader");
    if (opc.nativo) window.BarcodeDetector = class { static async getSupportedFormats() { return ["code_128", "ean_13"]; } async detect(c) {
      R.nativo++; R.areas.push(c.width * c.height); if (emZ || emN) R.juntos++; emN = true;
      try { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height); await new Promise((s) => setTimeout(s, opc.demora || 60)); if (opc.nativo === "falha") throw new Error("serviço indisponível"); if (opc.nativo === "cego") return [];
        const b = Z ? (await Z.readBarcodes(d, { formats: ["Code128"], tryHarder: true, maxNumberOfSymbols: 1 }))[0] : agora() && { text: agora() }; return b ? [{ rawValue: b.text, format: "code_128" }] : []; } finally { emN = false; } } };
    else delete window.BarcodeDetector;
    const pm = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, t) { if (m.width > 8) { R.zxing++; if (emN) R.juntos++; emZ = true; if (!this.__o) { this.__o = 1; this.addEventListener("message", () => { emZ = false; }); } } return pm.call(this, m, t); };
    const { LeitorCamera } = await import("@/apps/montagem/mobile/leitor-camera"), raizR = ReactDOM.createRoot(document.getElementById("app"));
    raizR.render(React.createElement(LeitorCamera, { altura: 190, semBip: true, onde: "devolucao", intervalo: 600, ausencia: 2500, aoLer: (c) => R.lidos.push({ c, t: Math.round(performance.now() - t0) }) }));
    const espera = (ms) => new Promise((s) => setTimeout(s, ms)); for (let i = 0; i < 400 && !document.querySelector("video")?.videoWidth; i++) await espera(50);
    await espera(opc.aquecer || 1500); t0 = performance.now(); await espera(cena.reduce((a, x) => a + x[1], 0) + 300);
    raizR.unmount(); await espera(100); R.fechou = R.eventos.filter((x) => x.tipo === "fechou")[0] || null; return R;
  }, { opc, cena });
  await ctx.close(); r.erros = erros; return r;
}
const CENA = [["00032358", 1500], ["", 300], ["00033139", 1500], ["", 300], ["CL2542", 1500], ["", 2700], ["00032358", 1500]], ORDEM = "00032358,00033139,CL2542,00032358", cods = (r) => r.lidos.map((x) => x.c).join();

if (process.env.VELOCIDADE) {
  const cena = []; for (let i = 0; i < 12; i++) cena.push([String(32358 + i * 7).padStart(8, "0"), 2500], ["", 500]);
  for (const arquivo of [process.env.ANTIGO, ""]) {
    const r = await rodar({ ua: "android", nativo: "ok", demora: Number(process.env.NATIVO || 60), lento: Number(process.env.LENTO || 1), aquecer: 6000, arquivo }, cena), t = r.lidos.map((x) => x.t % 3000).sort((a, b) => a - b);
    console.log(arquivo ? "ANTES " : "DEPOIS", { pedido: r.pedidos[0], lidas: r.lidos.length + " de 12", medianaAteLer: t[t.length >> 1], piorAteLer: t[t.length - 1], imagens: r.fechou.quadros, msImagem: r.fechou.msQuadro, msNativo: r.fechou.msNativo, msCopia: r.fechou.msCopia, msZxing: r.fechou.msZxing, nativo: r.nativo, zxing: r.zxing });
  }
  await nav.close(); process.exit(0);
}
let r = await rodar({ ua: "android", nativo: "ok" }, CENA);
conf("Android pede 1920x1080 (era 2560x1440 até 17/12/2026)", r.pedidos.join() === "1920x1080", r.pedidos); conf("Android: cada etiqueta conta uma vez, na ordem", cods(r) === ORDEM, r.lidos);
conf("Android: nunca dois leitores juntos", r.juntos === 0, r.juntos); conf("Android: os dois leitores trabalham", r.nativo > 3 && r.zxing > 1, [r.nativo, r.zxing]);
conf("Android: o nativo recebe a faixa de 1080 inteira, sem reduzir (17/12/2026: menos pontos; o zoom 1,5x devolve o detalhe por listra)", Math.min(...r.areas) > 540000, Math.min(...r.areas)); conf("Android: a redução para em 90%", r.fechou?.escala >= 0.9, r.fechou?.escala);
conf("Android: medição diz modo leve e o tempo de cada leitor", r.fechou?.modo === "leve" && r.fechou.msNativo > 0 && r.fechou.msZxing > 0, r.fechou); conf("Android: sem erro na tela", !r.erros.length, r.erros);
r = await rodar({ ua: "android", nativo: "cego" }, CENA); conf("nativo não enxerga a etiqueta: o zxing lê todas", cods(r) === ORDEM && r.juntos === 0, r.lidos);
r = await rodar({ ua: "android", nativo: "falha" }, CENA); conf("nativo com defeito: segue só com o zxing", cods(r) === ORDEM && r.nativo <= 12, [r.nativo, r.lidos]);
r = await rodar({ ua: "android", nativo: "ok", zxing: "falha" }, CENA); conf("zxing não carrega: o nativo lê todas", cods(r) === ORDEM, r.lidos);
r = await rodar({ ua: "android", nativo: "" }, CENA); conf("Android sem leitor nativo: o zxing lê todas", cods(r) === ORDEM, r.lidos);
r = await rodar({ ua: "iphone", nativo: "" }, CENA); conf("iPhone pede 1920x1080 (sem 4K desde 17/12/2026)", r.pedidos.join() === "1920x1080", r.pedidos); conf("iPhone: cada etiqueta conta uma vez, na ordem", cods(r) === ORDEM, r.lidos); conf("iPhone: medição sem modo leve", r.fechou && !r.fechou.modo, r.fechou);
await nav.close();
console.log("\n" + ok + " ok · " + falhou + " com erro"); process.exit(falhou ? 1 : 0);
