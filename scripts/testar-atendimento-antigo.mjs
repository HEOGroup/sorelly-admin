// Teste (14/12/2026): alteração em atendimento com mais de 2 dias precisa continuar depois de recarregar. Dados INVENTADOS, servidor de mentira (nada grava no banco).
// Uso: node scripts/testar-atendimento-antigo.mjs
import { createJiti } from "jiti";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(k){ return k === "sorelly_modulos" ? "int" : null; }, setItem(){}, removeItem(){} };
globalThis.window = { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
globalThis.document = { visibilityState:"visible", addEventListener(){}, removeEventListener(){}, getElementById(){ return null; } };

// servidor de mentira + React mínimo (só o que o sincronizador usa)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sync-int-"));
fs.writeFileSync(path.join(tmp, "api.js"), "export const apiAtiva = () => true; export const token = () => 'x'; export const chamar = (m, u, b) => globalThis.__servidor(m, u, b);\n");
fs.writeFileSync(path.join(tmp, "react.js"), "export const useEffect = (f, d) => globalThis.__r.useEffect(f, d); export const useRef = (v) => globalThis.__r.useRef(v);\n");
const jiti = createJiti(path.join(raiz, "x.js"), { moduleCache: false, fsCache: false, interopDefault: true,
  alias: { "@/apps/montagem/lib/api": path.join(tmp, "api.js"), "@/shared/react": path.join(tmp, "react.js"), "@": path.join(raiz, "src") } });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const patch = await jiti.import("@/apps/montagem/lib/estado-patch");

const banco = { versao: 1, conteudo: {} };
const copia = (v) => JSON.parse(JSON.stringify(v));
globalThis.__servidor = async (metodo, url, corpo) => {
  if (metodo === "GET") return { modulos: { int: url.endsWith("int." + banco.versao) ? { igual: true, versao: banco.versao } : { versao: banco.versao, conteudo: copia(banco.conteudo) } } };
  Object.entries(corpo.patches || {}).forEach(([k, op]) => { banco.conteudo[k] = copia(patch.aplicar(banco.conteudo[k], op)); });
  Object.entries(corpo.chaves || {}).forEach(([k, v]) => { banco.conteudo[k] = v; });
  return { versao: ++banco.versao };
};

// "uma tela aberta": carrega o sincronizador do zero (como recarregar a página)
async function abrir(internos) {
  const sm = await jiti.import("@/apps/montagem/lib/sync-modulos");
  const tela = { s: { logado: true, internos: copia(internos) } };
  const refs = [], efeitos = [];
  let i = 0, j = 0;
  globalThis.__r = {
    useRef: (v) => (refs[i] || (refs[i] = { current: v }), refs[i++]),
    useEffect: (f, d) => { const n = j++, a = efeitos[n], chave = JSON.stringify(d); if (a && a.chave === chave) return; if (a && a.fim) a.fim(); efeitos[n] = { chave, f, novo: true }; },
  };
  const desenhar = () => { i = 0; j = 0; sm.useSyncModulos(tela.s, d); efeitos.forEach((e) => { if (e.novo) { e.novo = false; e.fim = e.f(); } }); };
  const d = (acao) => { tela.s = reducer(tela.s, acao); queueMicrotask(desenhar); };
  tela.d = d;
  desenhar();
  return tela;
}
const esperar = () => new Promise((r) => setTimeout(r, 1400));

let falhas = 0;
const t = (nome, ok) => { if (!ok) falhas++; console.log((ok ? "  OK    " : "  FALHA ") + nome); };
const dia = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const at = (id, n, extra) => ({ id, nome: "Teste " + id, data: dia(n), status: "agendado", iniciadoPor: "Outra", rascunho: { pagamentos: [1] }, ...extra });
banco.conteudo = { i_A: at("A", 4) };

// 1. alterar um atendimento de 4 dias atrás e recarregar
let tela = await abrir([]);
await esperar();
tela.d({ type: "INT_ATUALIZAR", id: "A", patch: { iniciadoPor: "Eu", rascunho: { pagamentos: [1, 2] } } });
await esperar();
t("a alteração chegou ao servidor", banco.conteudo.i_A.iniciadoPor === "Eu" && banco.conteudo.i_A.rascunho.pagamentos.length === 2);
tela = await abrir([]);
await esperar();
t("continua depois de recarregar", tela.s.internos.find((x) => x.id === "A").rascunho.pagamentos.length === 2);

// 2. atendimento antigo que o servidor nunca teve neste módulo continua sem subir (regra dos 3 dias)
tela = await abrir([at("VELHO", 30)]);
await esperar();
t("atendimento antigo só deste aparelho não sobe", !banco.conteudo.i_VELHO);

// 3. cópia velha no navegador não passa por cima do servidor
tela = await abrir([at("A", 4, { iniciadoPor: "Velho", rascunho: { pagamentos: [] } })]);
await esperar();
t("cópia velha do aparelho não sobrescreve", banco.conteudo.i_A.iniciadoPor === "Eu" && banco.conteudo.i_A.rascunho.pagamentos.length === 2);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(falhas ? falhas + " falha(s)" : "Tudo certo.");
process.exit(falhas ? 1 : 0);
