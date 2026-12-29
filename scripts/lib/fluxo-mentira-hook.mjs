// Só para scripts/testar-fluxo-acerto.mjs: troca a DevMaster e o login por versões de mentira em memória. Nada de rede, nada de .env. FLUXO_DM_REAL=1 (só na bancada de tela, scripts/lib/bancada-tela.mjs) mantém a leitura real da DevMaster (GET).
const DM = `
const fora = () => { if (globalThis.__dmFora) throw Object.assign(new Error("DevMaster fora do ar (teste)"), { statusCode: 502 }); };
const casa = (l, f) => Object.entries(f || {}).every(([c, r]) => { const v = l[c]; if (r === null || typeof r !== "object") return String(v == null ? "" : v) === String(r); return (r.in === undefined || r.in.map(String).includes(String(v == null ? "" : v))) && (r.gte === undefined || String(v || "") >= String(r.gte)); });
export async function todasAsPaginas(t, b) { globalThis.__dmLeituras = (globalThis.__dmLeituras || 0) + 1; await new Promise((ok) => setTimeout(ok, globalThis.__dmAtraso || 0)); fora(); return ((globalThis.__dm || {})[t] || []).filter((l) => casa(l, (b || {}).filtro)).map((l) => ({ ...l })); }
export async function consultarTabela(t, b) { const i = await todasAsPaginas(t, b); return { codigo: t, registros: i.length, itens: i }; }
export const liberadoNoToken = () => []; export const fotoDoProduto = async () => null; export const revendedorasComKitAtivo = async () => ({});
`;
const HTTP = `
export const json = (corpo, status = 200) => Response.json(corpo, { status });
export const erro = (msg, status) => json({ erro: msg }, status);
export const usuarioDe = async (req) => (globalThis.__contas || {})[req.headers.get("x-teste-conta")] || null;
export const rota = (fn, o = {}) => async (req, ctx) => { try { const eu = await usuarioDe(req); if (!o.publica && !eu) return erro("Entre no sistema para continuar.", 401); return await fn(req, { eu, params: (ctx && ctx.params) || {}, url: new URL(req.url) }); } catch (e) { if (e && e.statusCode) return erro(e.message, e.statusCode); if (globalThis.__verErro) console.error(e); return erro("Algo deu errado. Tente de novo. " + (e && e.message), 500); } };
export const invalido = (msg) => Object.assign(new Error("Dados inválidos: " + msg), { statusCode: 400 });
export const corpo = async (req) => req.json();
export const ehTexto = (v) => typeof v === "string"; export const ehInteiro = (v) => Number.isInteger(v); export const assinar = async () => "";
`;
export async function load(url, ctx, prox) {
  if (process.env.FLUXO_DM_REAL !== "1" && /\/src\/server\/devmaster2\.js/.test(url)) return { format: "module", source: DM, shortCircuit: true };
  if (/\/src\/server\/http\.js/.test(url)) return { format: "module", source: HTTP, shortCircuit: true };
  return prox(url, ctx);
}
