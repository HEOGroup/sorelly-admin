// TESTE: anexar comprovante no app da representante (15/12/2026, caso Thalita: escolhia o arquivo e nada era anexado).
// 1) rota POST /api/representante/comprovante com um banco de mentira; 2) lib/anexar-comprovante.js num Chromium de verdade, com a rede simulada (lenta, caindo, voltando);
// 3) a tela de verdade (acerto de exemplo): anexa, redesenha com a galeria aberta, arquivo ruim e "Tentar de novo".
// Não liga servidor e não toca no banco. Uso: node scripts/testar-anexo-comprovante-rep.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import fs from "node:fs"; import path from "node:path"; import { chromium, webkit } from "@playwright/test";
const raiz = process.cwd(), SITE = "https://teste.invalid", FOTO_TELA = process.env.FOTO_TELA || "";
let ok = 0, falhou = 0; const conf = (nome, cond, extra) => { if (cond) ok++; else { falhou++; console.log("FALHOU:", nome, extra === undefined ? "" : JSON.stringify(extra)); } };

// ---------- 1) rota ----------
process.env.JWT_SECRET = "segredo-so-do-teste";
const REP = "00000000-0000-4000-8000-000000000001", OUTRA = "00000000-0000-4000-8000-000000000002", partes = new Map(), arquivos = new Map();
globalThis.__sorellyPool = { query: async (t, p) => {
  if (/from sorelly\.conta/.test(t)) return { rows: [{ id: p[0], nome: "Teste", status: "ativo", perfil: "", setores: [], rep_cod: p[0] === REP ? "AA" : "BB" }] };
  if (/insert into sorelly\.anexo_parte/.test(t)) { partes.set(p[0] + "|" + p[1], p[2]); return { rows: [] }; }
  if (/select pedaco/.test(t)) return { rows: [...partes].filter(([k]) => k.startsWith(p[0] + "|")).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => ({ pedaco: v })) };
  if (/delete from sorelly\.anexo_parte/.test(t)) { [...partes.keys()].filter((k) => k.startsWith(p[0] + "|")).forEach((k) => partes.delete(k)); return { rows: [] }; }
  if (/insert into sorelly\.anexo_modulo/.test(t)) { if (!arquivos.has(p[0])) arquivos.set(p[0], { modulo: p[1], url: p[4] }); return { rows: [] }; }
  if (/create table if not exists/.test(t)) return { rows: [] };
  throw new Error("consulta inesperada: " + t);
} };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { POST } = await jiti.import(path.join(raiz, "app/api/representante/comprovante/route.js")), { assinar } = await jiti.import("@/server/http");
const tk = { [REP]: await assinar({ id: REP, conta: true }), [OUTRA]: await assinar({ id: OUTRA, conta: true }) };
const manda = async (quem, b) => { const r = await POST(new Request(SITE + "/api/representante/comprovante", { method: "POST", headers: { "content-type": "application/json", ...(quem ? { authorization: "Bearer " + tk[quem] } : {}) }, body: JSON.stringify(b) })); return { st: r.status, j: await r.json() }; };
const LINK = /^\/api\/arquivo\/ar_[a-f0-9]{32}\.(jpg|pdf)$/, jpg = "data:image/jpeg;base64," + "A".repeat(9000), pdfG = "data:application/pdf;base64," + "QUJD".repeat(900000);
let r = await manda(REP, { dados: jpg }); const l1 = r.j.url;
conf("foto vira link", r.st === 200 && LINK.test(l1), r); conf("guardada no módulo pag", [...arquivos.values()][0]?.modulo === "pag");
r = await manda(REP, { dados: jpg }); conf("reenviar a mesma foto não duplica", r.j.url === l1 && arquivos.size === 1);
conf("sem login é recusado", (await manda("", { dados: jpg })).st === 401);
conf("arquivo que não é foto nem PDF é recusado", (await manda(REP, { dados: "data:text/html;base64," + "A".repeat(9000) })).st === 400);
conf("corpo sem arquivo é recusado", (await manda(REP, {})).st === 400);
conf("acima de 4 MB é recusado", (await manda(REP, { dados: "data:application/pdf;base64," + "A".repeat(6200000) })).st >= 400);
const meio = 3 * 1024 * 1024, ped = (n) => ({ key: "an_teste123", parte: n, total: 2, pedaco: pdfG.slice(n * meio, (n + 1) * meio) });
r = await manda(REP, ped(0)); conf("primeiro pedaço fica esperando", r.j.parcial === true);
r = await manda(OUTRA, ped(1)); conf("pedaço de outra conta não completa o arquivo", r.j.parcial === true);
r = await manda(REP, ped(0)); r = await manda(REP, ped(1)); conf("PDF grande em pedaços (um repetido) vira link", r.st === 200 && LINK.test(r.j.url), r.st);
conf("PDF guardado inteiro", [...arquivos.values()].some((a) => a.url === pdfG)); conf("pedaços apagados no fim", ![...partes.keys()].some((k) => k.startsWith(REP)));

// ---------- navegador: os arquivos do projeto são entregues direto, sem servidor ----------
const umd = (n) => fs.readFileSync(path.join(raiz, "node_modules", n), "utf8"), PONTE = (g) => `const m = window.${g}; export default m; export const { ${g === "React" ? "useState,useEffect,useRef,useMemo,useReducer,useContext,useCallback,createElement,Fragment,createContext,Component,lazy,Suspense,memo,forwardRef,useLayoutEffect,useId,useSyncExternalStore,startTransition,useTransition,useDeferredValue" : "createPortal,flushSync,createRoot,hydrateRoot"} } = m;`;
// a tela do exemplo não envia nada; aqui ela envia para a rede simulada, como na conta real. ANTIGO=<pasta> testa outra versão da tela
const fonte = (q, f) => { const a = process.env.ANTIGO && path.join(process.env.ANTIGO, path.basename(q) + ".js"), s = fs.readFileSync(a && fs.existsSync(a) ? a : f, "utf8"); return q.endsWith("/mobile/representante") ? s.replace("{local:EXEMPLO}", "{local:false}") : s; };
const JS = { contentType: "text/javascript", headers: { "access-control-allow-origin": "*" } };
const MOTOR = process.env.MOTOR === "webkit" ? webkit : chromium, nav = await MOTOR.launch();   // MOTOR=webkit = o motor do Safari do iPhone (npx playwright install webkit)
const TELA = `<!doctype html><meta name="viewport" content="width=device-width"><script>window.process={env:{NODE_ENV:"production"}}</script><script src="/umd/react"></script><script src="/umd/react-dom"></script>
<script type="importmap">{"imports":{"@/":"/src/","react":"/ponte/React","react-dom":"/ponte/ReactDOM","react-dom/client":"/ponte/ReactDOM","react-router-dom":"/ponte/rotas","zxing-wasm/reader":"/ponte/zx"}}</script><div id="app"></div>`;
async function pagina(api) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", timezoneId: "America/Sao_Paulo", hasTouch: true }), pg = await ctx.newPage(), env = { pedidos: [], api, erros: [] };
  pg.on("pageerror", (x) => env.erros.push(String(x)));
  await ctx.route("**/*", async (rt) => { const u = new URL(rt.request().url()), q = u.pathname;
    if (u.origin !== SITE) return rt.abort();
    if (q === "/") return rt.fulfill({ contentType: "text/html", body: TELA });
    if (q.startsWith("/umd/")) return rt.fulfill({ ...JS, body: umd(q.slice(5) + "/umd/" + q.slice(5) + ".production.min.js") });
    if (q === "/ponte/rotas") return rt.fulfill({ ...JS, body: ["useNavigate", "useLocation", "useParams", "useSearchParams", "Link", "NavLink", "Navigate", "Outlet", "Routes", "Route", "BrowserRouter"].map((n) => `export const ${n} = () => null;`).join("") });
    if (q === "/ponte/zx") return rt.fulfill({ ...JS, body: "export const readBarcodes = null;" });
    if (q.startsWith("/ponte/")) return rt.fulfill({ ...JS, body: PONTE(q.slice(7)) });
    if (q.startsWith("/src/")) { const b = path.join(raiz, q), f = [b, b + ".js", path.join(b, "index.js")].find((x) => fs.existsSync(x) && fs.statSync(x).isFile()); return f ? rt.fulfill({ ...JS, body: fonte(q, f) }) : rt.fulfill({ status: 404 }); }
    if (q === "/api/representante/comprovante") { const b = rt.request().postDataJSON(); env.pedidos.push(b); return env.api(rt, b, env.pedidos.length); }
    if (q.startsWith("/api/arquivo/")) return rt.fulfill({ contentType: "image/png", body: process.env.FOTO_COMP ? fs.readFileSync(process.env.FOTO_COMP) : PNG });
    return rt.fulfill({ status: 404, contentType: "application/json", body: "{}" }); });
  await pg.goto(SITE + "/"); return { pg, env, fim: () => ctx.close() };
}
let seq = 0;   // cada arquivo recebe um link diferente
const devolve = (rt, b, st = 200) => rt.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(st !== 200 ? { erro: "x" } : b.pedaco && b.parte + 1 < b.total ? { parcial: true } : { url: "/api/arquivo/ar_" + String(++seq).padStart(32, "0") + ".jpg" }) });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

// ---------- 2) leitura e envio ----------
{
  const { pg, env, fim } = await pagina((rt, b) => devolve(rt, b));
  await pg.evaluate(async (site) => { localStorage.setItem("sorelly_api_url", site + "/api"); window.L = await import("@/apps/montagem/lib/anexar-comprovante");
    window.foto = (tipo, w = 1600, h = 1200, transp) => new Promise((res) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); if (!transp) { x.fillStyle = "#2050a0"; x.fillRect(0, 0, w, h); } c.toBlob(res, tipo); });
    window.pdf = (n) => { const b = new Uint8Array(n).fill(65); b.set(new TextEncoder().encode("%PDF-1.7\n")); return b; };
    window.ler = (f) => L.lerComprovante(f).then((a) => ({ tipo: a.tipo, ini: a.dados.slice(0, 28), n: a.dados.length, nome: a.nome }), (x) => ({ erro: x.message })); }, SITE);
  const em = (fn) => pg.evaluate(fn);
  let a = await em(async () => ler(new File([await foto("image/png")], "IMG_1.png", { type: "image/png" }))); conf("print PNG vira JPEG pequeno", a.ini?.startsWith("data:image/jpeg;base64,") && a.n < 280000, a);
  a = await em(async () => ler(new File([await foto("image/jpeg")], "foto", { type: "" }))); conf("foto sem tipo informado funciona", a.tipo === "image/jpeg", a);
  a = await em(async () => ler(new File([await foto("image/jpeg")], "x.pdf", { type: "application/octet-stream" }))); conf("tipo errado informado pelo celular não atrapalha", a.tipo === "image/jpeg", a);
  a = await em(async () => { const f = await L.lerComprovante(new File([await foto("image/png", 50, 50, true)], "t.png", { type: "image/png" })), i = new Image(); i.src = f.dados; await i.decode(); const c = document.createElement("canvas"); c.width = c.height = 50; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return [...x.getImageData(25, 25, 1, 1).data]; }); conf("print transparente sai com fundo branco", a[0] > 250 && a[1] > 250, a);
  a = await em(() => ler(new File([pdf(900000)], "banco.pdf", { type: "" }))); conf("PDF de 900 KB, antes recusado, é aceito", a.tipo === "application/pdf" && a.ini.startsWith("data:application/pdf;base64,"), a);
  a = await em(() => ler(new File([pdf(4.5 * 1024 * 1024)], "g.pdf", { type: "application/pdf" }))); conf("PDF acima de 4 MB explica o que fazer", /print/.test(a.erro || ""), a);
  a = await em(() => ler(new File(["ola"], "a.txt", { type: "text/plain" }))); conf("arquivo que não é comprovante explica", /não é foto nem PDF/.test(a.erro || ""), a);
  a = await em(() => ler(new File([new Uint8Array([255, 216, 255, 1, 2, 3])], "ruim.jpg", { type: "image/jpeg" }))); conf("foto estragada explica", /print/.test(a.erro || ""), a);
  a = await em(async () => { const b = await (await foto("image/jpeg")).arrayBuffer(); let n = 0; const f = new File([b], "nuvem.jpg", { type: "image/jpeg" }); f.arrayBuffer = () => (++n < 3 ? Promise.reject(new Error("iCloud")) : Promise.resolve(b)); return { ...(await ler(f)), vezes: n }; }); conf("arquivo da nuvem que falha duas vezes abre na terceira", a.tipo === "image/jpeg" && a.vezes === 3, a);
  a = await em(() => { const f = new File(["x"], "n.jpg"); f.arrayBuffer = () => Promise.reject(new Error("x")); return ler(f); }); conf("arquivo da nuvem que nunca abre explica", /iCloud/.test(a.erro || ""), a);

  const prep = (fn) => pg.evaluate(fn); env.pedidos.length = 0;
  a = await prep(async () => { const o = await L.prepararComprovantes([new File([await foto("image/jpeg")], "1.jpg"), new File(["ola"], "2.txt"), new File([pdf(50000)], "3.pdf")]); return { p: o.prontos.map((x) => x.nome + x.dados.slice(0, 13)), e: o.erros.map((x) => x.nome) }; });
  conf("arquivo ruim não trava os outros, e a ordem fica", a.p.join() === "1.jpg/api/arquivo/,3.pdf/api/arquivo/" && a.e.join() === "2.txt", a);
  env.pedidos.length = 0; env.api = (rt, b, n) => (n === 1 ? rt.abort() : devolve(rt, b));
  a = await prep(async () => (await L.prepararComprovantes([new File([await foto("image/jpeg")], "1.jpg")])).prontos[0].dados); conf("internet piscou: envia de novo sozinho", a.startsWith("/api/arquivo/") && env.pedidos.length === 2, env.pedidos.length);
  env.api = (rt) => rt.abort();
  a = await prep(async () => (await L.prepararComprovantes([new File([await foto("image/jpeg")], "1.jpg")])).prontos[0]?.dados.slice(0, 15)); conf("sem internet, a foto segue junto do acerto", a === "data:image/jpeg", a);
  a = await prep(async () => { const o = await L.prepararComprovantes([new File([pdf(900000)], "g.pdf")]); return { p: o.prontos.length, m: o.erros[0]?.msg, arq: !!o.erros[0]?.arq }; }); conf("sem internet, PDF grande avisa e guarda o arquivo para tentar de novo", a.p === 0 && /Tentar de novo/.test(a.m || "") && a.arq, a);
  env.pedidos.length = 0; env.api = (rt, b, n) => (n === 2 ? devolve(rt, b, 500) : devolve(rt, b));
  a = await prep(async () => (await L.prepararComprovantes([new File([pdf(3500000)], "g.pdf")])).prontos[0]?.dados); conf("PDF de 3,5 MB vai em pedaços, com nova tentativa e a mesma chave", (a || "").startsWith("/api/arquivo/") && new Set(env.pedidos.map((x) => x.key)).size === 1 && env.pedidos.length === 4, env.pedidos.length);
  env.pedidos.length = 0;
  a = await prep(async () => (await L.prepararComprovantes([new File([await foto("image/jpeg")], "1.jpg")], { local: true })).prontos[0].dados.slice(0, 15)); conf("no exemplo nada vai ao servidor", a === "data:image/jpeg" && env.pedidos.length === 0);
  await fim();
}

// ---------- 3) tela de verdade (acerto de exemplo) ----------
{
  const { pg, env, fim } = await pagina((rt, b) => devolve(rt, b));
  await pg.evaluate(async () => {
    const [{ ExemploRep }, { Ctx }, { reducer }, { novo }] = await Promise.all([import("@/apps/montagem/mobile/exemplo-representante"), import("@/apps/montagem/state/context"), import("@/apps/montagem/state/reducer"), import("@/apps/montagem/state/store")]);
    function Raiz() { const r = React.useReducer(reducer, null, () => novo()); window.redesenha = () => r[1]({ type: "NADA_TESTE" }); return React.createElement(Ctx.Provider, { value: { state: r[0], dispatch: r[1] } }, React.createElement(ExemploRep)); }
    ReactDOM.createRoot(document.getElementById("app")).render(React.createElement(Raiz)); });
  await pg.waitForTimeout(2500);
  await pg.evaluate((site) => localStorage.setItem("sorelly_api_url", site + "/api"), SITE);
  pg.on("dialog", (x) => { env.avisos = (env.avisos || []).concat(x.message()); x.accept(); });
  const txt = () => pg.evaluate(() => document.body.innerText), espera = (t, ms = 8000) => pg.waitForFunction((x) => document.body.innerText.includes(x), t, { timeout: ms }).then(() => true, () => false);
  const linha = () => pg.getByRole("button", { name: "Detalhes do pagamento" }).filter({ hasText: "R$ 50,00" }).first(), abre = async () => { if ((await linha().getAttribute("aria-expanded")) !== "true") await linha().click(); }, fecha = () => pg.getByText("Resumo dos pagamentos").first().dispatchEvent("pointerdown");
  const escolhe = async (alvo) => { const [fc] = await Promise.all([pg.waitForEvent("filechooser"), alvo.click()]); return fc; }, arq = (name, mimeType, buffer) => ({ name, mimeType, buffer });
  const pdfDe = (n) => Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(n, 65)]), anexar = () => pg.getByText("Anexar comprovante", { exact: true }).first();
  await pg.selectOption('select[aria-label="Cenário do exemplo"]', { index: 1 }); await pg.waitForTimeout(1500);
  await pg.getByText("Vendas e pagamentos", { exact: true }).first().click(); await espera("Resumo dos pagamentos");
  const lanca = async () => { await pg.getByRole("button", { name: /Lançar pagamento/ }).first().click(); await pg.getByRole("button", { name: "Forma de pagamento" }).first().click(); await pg.getByRole("button", { name: "Pix", exact: true }).first().click(); };
  await lanca(); await pg.getByLabel("Valor do pagamento").fill("5000"); await pg.getByRole("button", { name: "Lançar pagamento", exact: true }).last().click();
  conf("o pagamento Pix entra esperando a conta", await espera("Aguardar conta")); await abre(); conf("sem comprovante, o botão de anexar aparece", await espera("Anexar comprovante"));
  // o caso dela: o cartão sai da tela enquanto a galeria está aberta
  let fc = await escolhe(anexar()); await fecha(); await pg.waitForTimeout(300); conf("o cartão fechou com a galeria aberta", (await linha().getAttribute("aria-expanded")) === "false");
  await fc.setFiles(arq("IMG_0100.png", "image/png", PNG)); await pg.waitForTimeout(1500); await abre();
  conf("O ARQUIVO ESCOLHIDO NÃO SE PERDE quando o cartão é redesenhado", await espera("✓ Comprovante anexado", 2000));
  conf("foi ao servidor uma vez", env.pedidos.length === 1, env.pedidos.length);
  if (process.env.CSS_TELA) await pg.addStyleTag({ content: fs.readFileSync(process.env.CSS_TELA, "utf8") });   // só para a foto
  if (FOTO_TELA) await pg.screenshot({ path: FOTO_TELA });
  // 16/12/2026 (Leonardo): miniatura, Ver e Trocar, antes e depois da conta, até o Financeiro confirmar
  const subst = () => pg.getByRole("button", { name: "Trocar o comprovante do pagamento" }), mini = (n) => pg.getByRole("button", { name: "Abrir o comprovante " + n, exact: true }), visor = pg.locator("[data-visor]"), carregou = (n) => mini(n).locator("img").evaluate(async (i) => { const t0 = performance.now(); while (!i.naturalWidth && performance.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 20)); return i.naturalWidth > 0; }, null, { timeout: 5000 }).catch(() => false);   // a foto vem da rede: espera até 5 s
  conf("a miniatura aparece logo depois de escolher", await carregou("IMG_0100.png"));
  await mini("IMG_0100.png").click(); conf("tocar na miniatura abre o comprovante grande", await visor.locator("img").evaluate((i) => i.decode().then(() => i.naturalWidth > 0 && i.getBoundingClientRect().right <= innerWidth)).catch(() => false)); if (FOTO_TELA) await pg.waitForTimeout(400);
  if (FOTO_TELA) await pg.screenshot({ path: FOTO_TELA.replace(".png", "-visor.png") });
  await visor.getByRole("button", { name: "Fechar" }).click(); await pg.waitForTimeout(200); conf("fechou o comprovante e o cartão continua aberto", (await visor.count()) === 0 && (await linha().getAttribute("aria-expanded")) === "true");
  fc = await escolhe(subst()); await fc.setFiles(arq("novo.png", "image/png", PNG)); conf("Trocar põe o arquivo novo", await espera("✓ Comprovante anexado: novo.png"));
  fc = await escolhe(subst()); await fc.setFiles(arq("nota.txt", "text/plain", Buffer.from("ola"))); conf("arquivo errado explica e mantém o comprovante que já estava", (await espera("não é foto nem PDF")) && (await txt()).includes("novo.png"));
  await pg.getByRole("button", { name: "Remover", exact: true }).click(); await espera("Anexar comprovante");
  // PDF grande com a internet fora, e o toque em "Tentar de novo" depois que ela volta
  env.pedidos.length = 0; env.api = (rt) => rt.abort(); fc = await escolhe(anexar()); await fc.setFiles(arq("banco.pdf", "application/pdf", pdfDe(900000)));
  conf("mostra que está enviando", await espera("Enviando o comprovante", 3000)); conf("mostra o motivo da falha", await espera("O arquivo não chegou ao sistema", 15000)); conf("tentou 3 vezes", env.pedidos.length === 3, env.pedidos.length);
  if (FOTO_TELA) await pg.screenshot({ path: FOTO_TELA.replace(".png", "-erro.png") });
  await fecha(); conf("com o cartão fechado, a linha avisa", await espera("Não anexou", 2000)); await abre();
  env.api = (rt, b) => devolve(rt, b); await pg.getByRole("button", { name: "Tentar de novo" }).click(); conf("Tentar de novo anexa sem escolher o arquivo outra vez", await espera("✓ Comprovante anexado"));
  conf("o aviso de falha some", !(await txt()).includes("Tentar de novo"));
  fc = await escolhe(pg.getByRole("button", { name: "Anexar mais comprovantes do pagamento" })); await fc.setFiles([arq("2.png", "image/png", PNG), arq("3.png", "image/png", PNG)]); conf("anexar mais aceita vários de uma vez", await espera("3 comprovantes"), (await txt()).match(/✓.*/g));
  if (FOTO_TELA) await pg.screenshot({ path: FOTO_TELA.replace(".png", "-varios.png") });
  fc = await escolhe(pg.getByRole("button", { name: "Trocar o comprovante 2", exact: true })); await fc.setFiles(arq("dois.png", "image/png", PNG)); conf("o comprovante a mais também troca", (await espera("Comprovante 2: dois.png")) && (await txt()).includes("3 comprovantes"), (await txt()).match(/✓.*/g));
  // a conta chega sozinha no exemplo: até o Financeiro confirmar, Ver e Trocar continuam
  conf("a conta chegou", await espera("SAFRA", 15000)); await abre(); await pg.waitForTimeout(300);
  if (FOTO_TELA) await pg.screenshot({ path: FOTO_TELA.replace(".png", "-conta.png") });
  conf("depois da conta: Ver e Trocar continuam", (await subst().count()) === 1 && (await pg.getByRole("button", { name: "Ver", exact: true }).count()) >= 1, await pg.evaluate(() => [...document.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") || b.innerText).filter((x) => /ver|trocar|comprov/i.test(x))));
  if (await subst().count()) { fc = await escolhe(subst()); await fc.setFiles(arq("certo.png", "image/png", PNG)); conf("depois da conta: Trocar põe o arquivo certo", (await mini("certo.png").waitFor({ timeout: 8000 }).then(() => true, () => false)) && (await carregou("certo.png"))); conf("e a conta continua a mesma", (await txt()).includes("SAFRA")); }
  // formulário de novo pagamento: fechado durante o envio, o arquivo não aparece no próximo
  await fecha(); await lanca(); let solta = null; const chegou = async () => { for (let i = 0; i < 80 && !solta; i++) await pg.waitForTimeout(100); const f = solta; solta = null; return f; }; env.api = (rt, b) => new Promise((res) => { solta = () => res(devolve(rt, b)); });
  fc = await escolhe(pg.getByRole("button", { name: /Anexar os comprovantes \(fotos/ })); await fc.setFiles(arq("outra.png", "image/png", PNG)); await espera("Enviando o comprovante");
  await pg.getByLabel("Valor do pagamento").fill("3000"); conf("não deixa lançar com o arquivo ainda subindo", await pg.getByRole("button", { name: "Lançar pagamento", exact: true }).last().isDisabled());
  (await chegou())(); conf("formulário novo mostra o arquivo anexado", await espera("📎 outra.png")); conf("formulário novo mostra a miniatura", (await mini("outra.png").count()) === 1); conf("o valor digitado durante o envio fica", /30/.test(await pg.getByLabel("Valor do pagamento").inputValue()));
  fc = await escolhe(pg.getByRole("button", { name: /Anexar os comprovantes \(fotos/ })); await fc.setFiles(arq("tarde.png", "image/png", PNG)); const tarde = await chegou();
  await linha().click(); await pg.waitForTimeout(300); tarde(); await pg.waitForTimeout(600); await fecha(); await lanca().catch(() => {}); conf("arquivo de um formulário já fechado não entra no pagamento seguinte", !(await txt()).includes("tarde.png"));
  if (FOTO_TELA) { await pg.screenshot({ path: FOTO_TELA.replace(".png", "-novo.png") }); fs.writeFileSync(FOTO_TELA + ".txt", await txt() + "\n" + await pg.evaluate(() => [...document.querySelectorAll("button,select")].map((b) => b.tagName + (b.getAttribute("aria-label") || "") + "~" + b.innerText.slice(0, 50)).join("\n"))); }
  conf("nenhum erro de tela", env.erros.length === 0, env.erros.slice(0, 3));
  await fim();
}
await nav.close();
console.log(falhou ? `${falhou} falha(s), ${ok} certas` : `OK: ${ok} conferências`); process.exit(falhou ? 1 : 0);
