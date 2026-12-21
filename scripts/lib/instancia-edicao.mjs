// UMA INSTÂNCIA DO SERVIDOR em processo separado (memória própria), para os testes de "duas instâncias" (scripts/testar-vez-acerto.mjs).
// Modo "real": o banco de mentira fica no processo pai e chega por mensagem (scripts/lib/banco-mentira-edicao.mjs). Modo "simulacao": SIMULACAO_ACERTOS=1, a vez fica na memória deste processo.
// Só dado fictício. Nunca abre conexão com banco de verdade e nunca lê .env.
import { instalarPoolPorIpc } from "./banco-mentira-edicao.mjs";
const modo = process.argv[2] || "real";
if (modo === "simulacao") process.env.SIMULACAO_ACERTOS = "1"; else instalarPoolPorIpc();
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.window = { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
const D = await import("@/server/direcionador");
const E = await import("@/server/edicao-acerto");
const aviso = console.warn; console.warn = () => {};   // os avisos do servidor não interessam aqui; o resultado volta por mensagem
process.on("message", async (m) => {
  if (!m || m.t !== "cmd") return;
  try {
    let r;
    if (m.acao === "pegar") r = await D.pegarTrava(m.id, m.eu);
    else if (m.acao === "soltar") r = await D.soltarTrava(m.id, m.eu);
    else if (m.acao === "ler") r = await D.lerTravas(m.ids, m.eu);
    else if (m.acao === "editar") r = await E.editarAcerto(m.eu, m.b);
    else throw new Error("ação desconhecida: " + m.acao);
    process.send({ t: "cmd-r", n: m.n, r });
  } catch (e) { process.send({ t: "cmd-r", n: m.n, erro: { msg: String((e && e.message) || e), status: (e && e.statusCode) || 500 } }); }
});
process.on("disconnect", () => { console.warn = aviso; process.exit(0); });
process.send({ t: "pronto" });
