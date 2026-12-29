// ARNÊS DE SINCRONIZAÇÃO DO PIX (20/12/2026). Usado por scripts/medir-sincronizacao-pix.mjs e scripts/testar-sync-tempo-real*.mjs.
// Roda, no MESMO processo e sem servidor ligado:
//   - o cliente de verdade: lib/sync-modulos.js + lib/api.js + state/reducer.js (uma cópia por "aparelho", cada um com o seu login, a sua aba e a sua rede);
//   - o servidor de verdade: app/api/estado/route.js (GET) e app/api/estado/[modulo]/route.js (PUT), com todas as travas da gravação;
//   - um banco de mentira em memória (nada toca no banco real) e uma rede de mentira com atraso, perda e resposta pendurada.
// O relógio é VIRTUAL e único para todos os aparelhos e para o servidor (Date.now, setTimeout e setInterval são trocados): os tempos medidos não dependem da máquina e são repetíveis.
// O que é modelo e não medida: o atraso da rede, o custo de cada consulta ao banco e o custo fixo da função. Estão em PERFIS e CUSTO, e todo relatório os imprime.
// Dados INVENTADOS. BASE=<pasta> troca sync-modulos.js, api.js e as duas rotas pelas cópias dessa pasta (para medir e testar a versão anterior).
import { AsyncLocalStorage } from "node:async_hooks";
import { createJiti } from "jiti";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const raiz = process.cwd();
const BASE = process.env.BASE ? path.resolve(process.env.BASE) : "";
export const MODO = BASE ? "base" : "atual";
delete process.env.DATABASE_URL; delete process.env.SIMULACAO_ACERTOS; delete process.env.COMPROVANTES_IA;   // nunca abre conexão, nunca simula por arquivo, nunca chama leitura paga
process.env.JWT_SECRET = "segredo-so-do-arnes";
const SITE = "https://arnes.invalid";

// ---------- relógio virtual ----------
const als = new AsyncLocalStorage(); let noServidor = null;
const DataReal = Date, imediatoReal = setImmediate;
const rel = { agora: 1800000000000, fila: [], n: 0, ocupado: 0, erros: [] };
class DataVirtual extends DataReal { constructor(...a) { if (a.length) super(...a); else super(rel.agora); } static now() { return rel.agora; } }
globalThis.Date = DataVirtual;
globalThis.setTimeout = (fn, ms, ...a) => { const id = ++rel.n; rel.fila.push({ id, t: rel.agora + Math.max(0, Number(ms) || 0), fn: () => fn(...a), ctx: als.getStore(), srv: !!(noServidor && noServidor.getStore()), origem: process.env.VER_LACO ? String(new Error().stack).split("\n").slice(2, 6).join(" | ") : "" }); return id; };
globalThis.clearTimeout = (id) => { const i = rel.fila.findIndex((x) => x.id === id); if (i >= 0) rel.fila.splice(i, 1); };
globalThis.setInterval = (fn, ms, ...a) => { const id = ++rel.n, ctx = als.getStore(), p = Math.max(1, Number(ms) || 0); const arma = () => rel.fila.push({ id, t: rel.agora + p, fn: () => { arma(); fn(...a); }, ctx }); arma(); return id; };
globalThis.clearInterval = globalThis.clearTimeout;
export const agora = () => rel.agora;
export const dormir = (ms) => new Promise((r) => globalThis.setTimeout(r, ms));
// rel.ocupado = rotas do servidor em andamento que NÃO estão paradas no relógio do arnês (custo de consulta, fila da trava de linha). O relógio só anda com rel.ocupado em 0:
// assim o trabalho de verdade do servidor (assinatura do login, leitura do corpo) termina antes de o tempo andar. Consultas em paralelo da mesma rota contam uma vez só.
noServidor = new AsyncLocalStorage();
async function esperaVirtual(f) { const rq = noServidor.getStore(); if (!rq) return f(); if (rq.esp++ === 0) rel.ocupado--; try { return await f(); } finally { if (--rq.esp === 0) rel.ocupado++; } }
const pausaReal = () => new Promise((r) => (globalThis.__arnesPausa || imediatoReal)(r));   // __arnesPausa: banco de verdade (scripts/lib/banco-postgres.mjs) responde em milissegundos reais
// 28/12/2026: desiste por TEMPO real (15 s), não só por voltas. No GitHub as 20.000 voltas acabam em ~0,16 s, e a rota que carrega a leitura de comprovantes leva quase isso: o CI acusava "servidor preso" sem travamento.
async function assentar() { let n = 0; const ini = DataReal.now(); do { await pausaReal(); await pausaReal(); if (++n > 20000 && DataReal.now() - ini > 15000) throw new Error("SERVIDOR PRESO: uma rota do servidor não terminou (espera que não depende do relógio do arnês). Em andamento: " + JSON.stringify(rel.emCurso)); } while (rel.ocupado > 0); }
// anda o relógio até `cond()` valer ou até passar `maxMs`; devolve se valeu
export async function ate(cond, maxMs) {
  const fim = rel.agora + maxMs; let parado = 0, antes = rel.agora;
  for (;;) {
    await assentar();
    if (cond && cond()) return true;
    rel.fila.sort((a, b) => a.t - b.t || a.id - b.id);
    const p = rel.fila[0];
    if (!p || p.t > fim) { rel.agora = Math.max(rel.agora, fim); await assentar(); return !!(cond && cond()); }
    rel.fila.shift(); rel.agora = Math.max(rel.agora, p.t);
    // laço sem o relógio andar = defeito (relógio que se remarca em 0 ms): o arnês para e mostra quem foi
    if (rel.agora === antes) { if (++parado > 5000) throw new Error("LAÇO: 5.000 relógios seguidos sem o tempo andar. Último: " + String(p.fn).slice(0, 80) + " · aparelho " + ((p.ctx && p.ctx.nome) || "servidor") + " · " + (p.origem || "")); } else { parado = 0; antes = rel.agora; }
    if (p.ctx && p.ctx.fechado && !p.srv) continue;   // aparelho fechado pelo teste: os relógios dele morrem (o que o servidor já estava fazendo por ele termina)
    try { if (p.ctx) als.run(p.ctx, p.fn); else p.fn(); } catch (e) { rel.erros.push(e); }
  }
}
export const avancar = (ms) => ate(null, ms);
export const errosDoRelogio = () => rel.erros;

// ---------- sorteio repetível ----------
export function sorteio(semente) { let a = semente >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let dado = sorteio(20261220);
export const semear = (n) => { dado = sorteio(n); };
Math.random = () => dado();   // a variação aleatória da espera (cliente) também fica repetível
const entre = (a, b) => a + (b - a) * dado();

// ---------- modelo (ESTIMADO, não medido): rede por aparelho e custo do servidor ----------
export const PERFIS = {
  escritorio: { ida: [20, 45], volta: [20, 45] },          // computador do Financeiro, rede fixa ou wifi
  celular: { ida: [45, 110], volta: [45, 110] },           // aparelho da representante, 4G bom
  celularRuim: { ida: [300, 900], volta: [300, 900] },     // 4G fraco (rede degradada)
};
export const CUSTO = { funcao: 15, consulta: 12 };         // ms: entrada da função e cada consulta ao banco

// ---------- banco de mentira ----------
const copia = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
export const banco = { modulos: {}, log: [], itens: { rpo: {}, rpf: {} }, contas: {}, travas: {}, desconhecidas: new Set(), eventos: [], consultas: 0 };
const mod = (m) => banco.modulos[m];
const so = (o, ks) => { const r = {}; (ks || []).forEach((k) => { if (o && k in o) r[k] = copia(o[k]); }); return r; };
export function semearModulo(m, conteudo, versao) { banco.modulos[m] = { conteudo: copia(conteudo), versao: versao || 1, em: new DataReal(rel.agora).toISOString() }; }
async function custoConsulta() { banco.consultas++; await esperaVirtual(() => dormir(CUSTO.consulta)); }
async function travar(m, dono) {
  for (;;) { const t = banco.travas[m]; if (!t || t.dono === dono) { banco.travas[m] = t || { dono, fila: [] }; return; }
    await esperaVirtual(() => new Promise((r) => t.fila.push(r))); }
}
function soltar(dono) { Object.keys(banco.travas).forEach((m) => { const t = banco.travas[m]; if (t.dono === dono) { delete banco.travas[m]; t.fila.forEach((r) => r()); } }); }
function consultaDe(dono) {
  return async (t, p) => {
    const s = String(typeof t === "string" ? t : t.text).replace(/\s+/g, " ").trim(); p = p || [];
    const literal = (s.match(/modulo = '(\w+)'/) || [])[1];
    if (/^(begin|start transaction)/i.test(s)) { if (dono) dono.tx = { mudou: [] }; return { rows: [] }; }
    if (/^(commit|end)\b/i.test(s)) { await custoConsulta(); if (dono) { (dono.tx ? dono.tx.mudou : []).forEach((e) => banco.eventos.push({ ...e, t: rel.agora })); dono.tx = null; soltar(dono); } return { rows: [] }; }
    if (/^rollback/i.test(s)) { if (dono) { (dono.tx ? dono.tx.desfazer || [] : []).forEach((f) => f()); dono.tx = null; soltar(dono); } return { rows: [] }; }
    if (/^create (table|index|sequence)/i.test(s) || /^delete from sorelly\.estado_modulo_log/i.test(s) || /pg_advisory/.test(s)) return { rows: [] };
    await custoConsulta();
    if (/from sorelly\.conta\b/.test(s)) { const c = banco.contas[p[0]]; return { rows: c ? [copia(c)] : [] }; }
    if (/rascunho_rep/.test(s)) return { rows: [{ x: 1 }] };
    if (/estado_item/.test(s)) {
      const tabela = banco.itens[p[0]] || banco.itens[literal] || {};
      if (/select chave, valor/i.test(s) && /split_part/.test(s)) return { rows: Object.entries(tabela).filter(([c]) => (p[1] || []).includes(c.split("_")[0] + "_")).map(([chave, valor]) => ({ chave, valor: copia(valor) })) };
      if (/select chave, valor/i.test(s) && /chave = any/.test(s)) return { rows: Object.entries(tabela).filter(([c]) => (p[1] || []).includes(c)).map(([chave, valor]) => ({ chave, valor: copia(valor) })) };
      if (/max\(seq\)/.test(s)) return { rows: [{ v: 0 }] };
      return { rows: [] };
    }
    if (/^insert into sorelly\.estado_modulo_log/i.test(s)) { const l = { modulo: p[0], versao: p[1], dados: JSON.parse(p[3]) }; banco.log.push(l); if (dono && dono.tx) (dono.tx.desfazer = dono.tx.desfazer || []).push(() => { const i = banco.log.indexOf(l); if (i >= 0) banco.log.splice(i, 1); }); return { rows: [] }; }
    if (/^select 1 from sorelly\.estado_modulo_log/i.test(s)) return { rows: [] };   // recusa repetida no mesmo minuto
    if (/jsonb_exists\(dados, 'excluidos'\)/.test(s)) return { rows: banco.log.filter((l) => l.modulo === p[0] && l.dados && l.dados.excluidos).map((l) => ({ x: copia(l.dados.excluidos) })) };   // 23/12/2026: códigos já excluídos (src/server/listas-seguras.js)
    if (/from sorelly\.estado_modulo_log/.test(s)) { const ls = banco.log.filter((l) => l.modulo === p[0] && l.versao > p[1] && l.versao <= p[2]), ks = new Set(); ls.forEach((l) => Object.keys(l.dados || {}).forEach((k) => ks.add(k))); return { rows: [{ n: new Set(ls.map((l) => l.versao)).size, chaves: [...ks] }] }; }
    if (/^insert into sorelly\.estado_modulo \(/i.test(s)) { if (!mod(p[0])) banco.modulos[p[0]] = { conteudo: {}, versao: 0, em: null }; return { rows: [] }; }
    if (/^update sorelly\.estado_modulo set conteudo/i.test(s)) {
      const m = mod(p[0]), antes = { conteudo: m.conteudo, versao: m.versao, em: m.em }, mudou = JSON.parse(p[1]);
      m.conteudo = Object.assign({}, m.conteudo, mudou); m.versao++; m.em = new DataReal(rel.agora).toISOString();
      if (dono && dono.tx) { dono.tx.mudou.push({ tipo: "commit", modulo: p[0], versao: m.versao, chaves: Object.keys(mudou), por: p[2] }); (dono.tx.desfazer = dono.tx.desfazer || []).push(() => { Object.assign(m, antes); }); }
      else banco.eventos.push({ tipo: "commit", modulo: p[0], versao: m.versao, chaves: Object.keys(mudou), por: p[2], t: rel.agora });
      return { rows: [{ versao: m.versao }] };
    }
    if (/sorelly\.estado_modulo/.test(s)) {
      const qual = literal || (typeof p[0] === "string" ? p[0] : "");
      if (/for update/i.test(s) && dono) await travar(qual, dono);
      if (/jsonb_agg\(e\.key\)/.test(s) && / as tem /.test(s)) return { rows: [{ tem: Object.keys((mod(qual) && mod(qual).conteudo) || {}).filter((k) => (p[0] || []).includes(k)) }] };   // atendimentos já gravados (pedido do atendimento interno)
      if (/select modulo, versao, atualizado_em/.test(s)) return { rows: p[0].filter(mod).map((m) => ({ modulo: m, versao: mod(m).versao, atualizado_em: mod(m).em })) };
      if (/select modulo, conteudo/.test(s)) return { rows: p[0].filter(mod).map((m) => ({ modulo: m, conteudo: copia(mod(m).conteudo), versao: mod(m).versao })) };
      if (/->'representantes'/.test(s)) return { rows: [{ reps: (mod("agend") && mod("agend").conteudo.config && mod("agend").conteudo.config.representantes) || [] }] };
      if (/conteudo->'meios'/.test(s)) return { rows: [{}] };
      const pag = mod("pag") ? mod("pag").conteudo : {};
      if (/e\.value->>'origem' = 'rep'/.test(s)) { const c = {}; Object.entries(pag).forEach(([k, v]) => { if (v && typeof v === "object" && v.origem === "rep" && (p[0].includes(k) || (k.startsWith("dp_") && p[1].includes(String(v.kitId))))) c[k] = copia(v); }); return { rows: [{ conteudo: c, versao: mod("pag") ? mod("pag").versao : 0 }] }; }
      if (/left\(e\.key, 3\) = 'dp_'/.test(s)) { const c = {}; Object.entries(pag).forEach(([k, v]) => { if (k.startsWith("dp_") && v && typeof v === "object" && p[0].includes(String(v.kitId))) c[k] = copia(v); }); return { rows: [{ c }] }; }
      if (/select e\.key, e\.value from/.test(s) && /->>'internoId' = any/.test(s)) return { rows: Object.entries(pag).filter(([k, v]) => k.startsWith("dp_") && v && typeof v === "object" && ((p[0] || []).includes(String(v.kitId)) || (p[1] || []).includes(String(v.internoId)))).map(([key, value]) => ({ key, value: copia(value) })) };
      if (/select e\.key, e\.value from/.test(s) && /e\.key = any\(\$1/.test(s)) return { rows: (p[0] || []).filter((k) => pag[k] !== undefined).map((key) => ({ key, value: copia(pag[key]) })) };
      if (/select e\.key as k, e\.value as v/.test(s)) return { rows: Object.entries(pag).filter(([k]) => /^(dp|lf)_/.test(k)).map(([k, v]) => ({ k, v: copia(v) })) };
      if (/select e\.key( as chave)? from/.test(s)) { const como = / as chave /.test(s) ? "chave" : "key"; return { rows: (p[0] || []).filter((k) => pag[k] !== undefined && pag[k] !== null && !(como === "chave" && (pag[k]._apagado || pag[k].cancelado === true))).map((k) => ({ [como]: k })) }; }
      if (/e\.key = any\(\$1/.test(s)) return { rows: [{ conteudo: so(pag, p[0]), versao: mod("pag") ? mod("pag").versao : 0 }] };
      if (/e\.key = any\(\$2/.test(s)) return { rows: mod(p[0]) ? [{ parte: so(mod(p[0]).conteudo, p[1]), versao: mod(p[0]).versao }] : [] };
      if (/select conteudo as parte, versao/.test(s)) return { rows: mod(qual) ? [{ parte: copia(mod(qual).conteudo), versao: mod(qual).versao }] : [] };
      if (/select conteudo, versao, atualizado_em/.test(s)) return { rows: mod(qual) ? [{ conteudo: copia(mod(qual).conteudo), versao: mod(qual).versao, atualizado_em: mod(qual).em }] : [] };
      if (/^select conteudo from/i.test(s)) return { rows: mod(qual) ? [{ conteudo: copia(mod(qual).conteudo) }] : [] };
      if (/^select versao from/i.test(s)) return { rows: mod(qual) ? [{ versao: mod(qual).versao }] : [] };
      if (/^select 1 from/i.test(s)) return { rows: mod(qual) ? [{ x: 1 }] : [], rowCount: mod(qual) ? 1 : 0 };
    }
    banco.desconhecidas.add(s.slice(0, 160));
    return { rows: [], rowCount: 0 };
  };
}
globalThis.__sorellyPool = { query: consultaDe(null), connect: async () => { const dono = {}; return { query: consultaDe(dono), release() { soltar(dono); } }; }, on() {}, end() {} };

// ---------- ambiente de cada aparelho (login, aba, janela) ----------
function novoAmbiente(nome) {
  const guarda = {}, ouvD = {}, ouvW = {};
  const ouvir = (o) => ({ addEventListener(t, f) { (o[t] = o[t] || []).push(f); }, removeEventListener(t, f) { o[t] = (o[t] || []).filter((x) => x !== f); }, dispatchEvent(ev) { (o[ev.type] || []).slice().forEach((f) => f(ev)); return true; } });
  const localStorage = { getItem: (k) => (k in guarda ? guarda[k] : null), setItem: (k, v) => { guarda[k] = String(v); }, removeItem: (k) => { delete guarda[k]; } };
  const amb = { nome, guarda, localStorage, sessionStorage: {}, react: { refs: [], efeitos: [], i: 0, j: 0 }, rede: null, pedidos: [],
    document: Object.assign({ visibilityState: "visible", activeElement: null, getElementById: () => null, querySelector: () => null, hasFocus: () => true }, ouvir(ouvD)),
    window: Object.assign({ location: { search: "", href: SITE + "/" } }, ouvir(ouvW)) };
  amb.window.localStorage = localStorage;
  return amb;
}
const ambPadrao = novoAmbiente("servidor");
const amb = () => als.getStore() || ambPadrao;
const espelho = (qual) => new Proxy({}, {
  get: (_, k) => { const o = amb()[qual], v = o[k]; return typeof v === "function" ? v.bind(o) : v; },
  set: (_, k, v) => { amb()[qual][k] = v; return true; },
  has: (_, k) => k in amb()[qual], ownKeys: () => Reflect.ownKeys(amb()[qual]), getOwnPropertyDescriptor: (_, k) => ({ value: amb()[qual][k], enumerable: true, configurable: true, writable: true }),
});
globalThis.localStorage = espelho("localStorage"); globalThis.sessionStorage = espelho("sessionStorage"); globalThis.document = espelho("document"); globalThis.window = espelho("window");
globalThis.__r = { useRef: (v) => { const r = amb().react; return r.refs[r.i] || (r.refs[r.i] = { current: v }), r.refs[r.i++]; },
  useEffect: (f, d) => { const r = amb().react, n = r.j++, a = r.efeitos[n], chave = d === undefined ? null : JSON.stringify(d); if (a && chave !== null && a.chave === chave) return; r.efeitos[n] = { chave, f, novo: true, fim: null, velho: a && a.fim }; } };

// ---------- servidor de verdade (rotas) ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "arnes-sync-"));
fs.writeFileSync(path.join(tmp, "react.js"), "export const useEffect = (f, d) => globalThis.__r.useEffect(f, d); export const useRef = (v) => globalThis.__r.useRef(v);\n");
process.on("exit", () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* pasta temporária */ } });
const avisoDoNode = console.warn, erroDoNode = console.error;
export const avisosDoServidor = [];
console.warn = (...a) => { avisosDoServidor.push(a.join(" ")); if (process.env.VER) avisoDoNode(...a); };
console.error = (...a) => { avisosDoServidor.push("ERRO " + a.map((x) => (x && x.stack) || x).join(" ")); if (process.env.VER) erroDoNode(...a); };
const jitiFixo = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const arquivoBase = (rel2, padrao) => (BASE && fs.existsSync(path.join(BASE, rel2)) ? path.join(BASE, rel2) : padrao);
// O servidor é sempre o da pasta (a única diferença desta rodada nas rotas é um cabeçalho de cache). BASE_ROTAS=<pasta> troca as rotas pelas cópias de <pasta>/api-estado
// (cliente novo × servidor antigo). BASE sozinho = cliente antigo × servidor da pasta.
const BASE_ROTAS = process.env.BASE_ROTAS ? path.resolve(process.env.BASE_ROTAS) : "";
const rotaBase = (rel2, padrao) => (BASE_ROTAS && fs.existsSync(path.join(BASE_ROTAS, rel2)) ? path.join(BASE_ROTAS, rel2) : padrao);
export const ROTAS = BASE_ROTAS ? "anteriores" : "da pasta";
const rotaLote = await jitiFixo.import(rotaBase("api-estado/route.js", path.join(raiz, "app/api/estado/route.js")));
const rotaModulo = await jitiFixo.import(rotaBase("api-estado/modulo-route.js", path.join(raiz, "app/api/estado/[modulo]/route.js")));
const { assinar } = await jitiFixo.import("@/server/http");
const { reducer } = await jitiFixo.import("@/apps/montagem/state/reducer");
const { MARCUS_PESSOA_ID } = await jitiFixo.import("@/apps/montagem/domain/correcao-valor");
const { estadoPagRep } = await jitiFixo.import("@/apps/montagem/domain/pagamento-rep");
const { anexosParaReenviar } = await jitiFixo.import("@/apps/montagem/domain/anexo-nao-enviado");
export { reducer, estadoPagRep };
// O reducer é um só para todos os aparelhos e pergunta à sincronização se as Contas já carregaram (domain/direcionar-modulos.js). Aqui cada aparelho tem a sua cópia da sincronização:
// a pergunta vai para a cópia do aparelho que está agindo (gancho de teste que o próprio arquivo oferece).
try { const dm = await jitiFixo.import("@/apps/montagem/domain/direcionar-modulos"); if (dm.trocarLeitorDeModulos) dm.trocarLeitorDeModulos((c) => { const a = als.getStore(); return !a || !a.tela || a.tela.sm.estadoModulo(c).pronto ? "ok" : "carregando"; }); } catch (e) { /* versão sem essa trava */ }
export const PESSOA_DIRECAO = MARCUS_PESSOA_ID;

export const servidor = { pedidos: [], interceptar: null, saidas: [] };
async function atender(req) {
  const u = new URL(req.url), cabec = { "content-type": "application/json", ...(req.token ? { authorization: "Bearer " + req.token } : {}), ...(req.build ? { "x-sorelly-build": req.build } : {}) };
  const pedido = new Request(u, { method: req.metodo, headers: cabec, body: req.corpo });
  let resp;
  if (u.pathname === "/api/estado" && req.metodo === "GET") resp = await rotaLote.GET(pedido, {});
  else if (u.pathname.startsWith("/api/estado/")) resp = await rotaModulo[req.metodo](pedido, { params: { modulo: u.pathname.slice(12) } });
  else if (u.pathname === "/api/auth/eu") resp = Response.json(req.amb.sessaoInvalida ? { erro: "Entre no sistema para continuar." } : { usuario: {} }, { status: req.amb.sessaoInvalida ? 401 : 200 });
  else resp = Response.json({ erro: "rota fora do arnês" }, { status: 404 });
  return { status: resp.status, texto: await resp.text(), cabecalhos: resp.headers };
}

// ---------- rede de mentira ----------
// amb.rede = {perfil, regra(pedido) → null | {erro:"rede"} | {perdeResposta:true} | {pendura:true} | {status, esperar} | {atrasoIda, atrasoVolta}}
let nPedido = 0;
globalThis.fetch = (url, opc) => {
  if (!String(url).startsWith(SITE + "/")) { servidor.saidas.push(String(url).slice(0, 120)); return Promise.reject(new TypeError("fetch failed: o arnês não sai para a internet")); }   // chamada do servidor para fora (DevMaster, leitor pago...): nunca sai daqui
  if (amb().fechado) return new Promise(() => {});
  const a = amb(), o = opc || {}, sinal = o.signal, perfil = (a.rede && a.rede.perfil) || PERFIS.escritorio;
  const reg = { n: ++nPedido, cliente: a.nome, amb: a, metodo: o.method || "GET", url: String(url), caminho: String(url).replace(SITE + "/api", ""), token: String((o.headers && o.headers.authorization) || "").replace(/^Bearer /, ""), build: o.headers && o.headers["x-sorelly-build"],
    corpo: o.body, sobe: (o.body ? o.body.length : 0) + String(url).length + 400, desce: 0, t0: rel.agora, tServidor: null, tServidorFim: null, tFim: null, status: 0, falha: "" };
  a.pedidos.push(reg); servidor.pedidos.push(reg);
  const regra = (a.rede && a.rede.regra && a.rede.regra(reg)) || (servidor.interceptar && servidor.interceptar(reg)) || {};
  const corre = (async () => {
    await dormir(entre(perfil.ida[0], perfil.ida[1]) + (regra.atrasoIda || 0));
    if (regra.erro === "rede") { reg.falha = "rede"; reg.tFim = rel.agora; throw new TypeError("fetch failed"); }
    if (regra.pendura === "antes") { reg.falha = "pendurada"; await new Promise(() => {}); }
    let r;
    if (regra.resposta) r = { status: 200, texto: JSON.stringify(typeof regra.resposta === "function" ? regra.resposta(reg) : regra.resposta), cabecalhos: new Headers() };   // resposta montada pelo teste, sem passar pelo servidor (ex.: ambiente de simulação que diz "gravado" sem gravar)
    else if (regra.status) r = { status: regra.status, texto: JSON.stringify({ erro: "Erro simulado " + regra.status }), cabecalhos: new Headers(regra.esperar ? { "retry-after": String(regra.esperar) } : {}) };
    else { reg.tServidor = rel.agora; await dormir(CUSTO.funcao); rel.ocupado++; (rel.emCurso = rel.emCurso || {})[reg.n] = reg.cliente + " " + reg.metodo + " " + reg.caminho.slice(0, 80); try { r = await noServidor.run({ esp: 0 }, () => atender(reg)); } finally { rel.ocupado--; delete rel.emCurso[reg.n]; } reg.tServidorFim = rel.agora; }
    if (regra.pendura) { reg.falha = "pendurada"; await new Promise(() => {}); }
    await dormir(entre(perfil.volta[0], perfil.volta[1]) + (regra.atrasoVolta || 0));
    if (regra.perdeResposta) { reg.falha = "resposta perdida"; reg.tFim = rel.agora; throw new TypeError("fetch failed"); }
    reg.versaoResp = (() => { try { const j = JSON.parse(r.texto); return j.versao != null ? j.versao : j.modulos && j.modulos.pag ? j.modulos.pag.versao : null; } catch (e) { return null; } })(); reg.status = r.status; reg.desce = r.texto.length + 300; reg.tFim = rel.agora; reg.resposta = r.texto.length < 4000 ? r.texto : "";
    return { ok: r.status >= 200 && r.status < 300, status: r.status, headers: { get: (k) => r.cabecalhos.get(k) }, json: async () => JSON.parse(r.texto), text: async () => r.texto };
  })();
  if (!sinal) return corre;
  corre.catch(() => {});
  return Promise.race([corre, new Promise((_, rej) => { const corta = () => { if (!reg.tFim) { reg.falha = reg.falha || "cortada"; reg.tFim = rel.agora; } rej(Object.assign(new Error("aborted"), { name: "AbortError" })); }; if (sinal.aborted) corta(); else sinal.addEventListener("abort", corta); })]);
};

// ---------- aparelho ----------
const ARQ_SYNC = arquivoBase("lib/sync-modulos.js", path.join(raiz, "src/apps/montagem/lib/sync-modulos.js")), ARQ_API = arquivoBase("lib/api.js", path.join(raiz, "src/apps/montagem/lib/api.js"));
let nConta = 0;
// conta = {perfil, setores, pessoaId, repCod}; devolve o token do login
export async function criarConta(conta) {
  const id = "00000000-0000-4000-8000-" + String(++nConta).padStart(12, "0");
  banco.contas[id] = { id, nome: conta.nome || "Conta " + nConta, email: "conta" + nConta + "@arnes.invalid", status: "ativo", perfil: conta.perfil || "", setores: conta.setores || [], pessoa_id: conta.pessoaId == null ? 900 + nConta : conta.pessoaId, login: "", abas: null, ocultar: null, grupo: null, cid: null, rep_cod: conta.repCod || "", rep_extra: "" };
  return { id, token: await assinar({ id, conta: true }), repCod: conta.repCod || "" };
}
// outro login da MESMA conta (ela saiu e entrou de novo): token diferente, mesma conta
let nOutroToken = 0;
export async function outroToken(login) { return Object.assign({}, login, { token: await assinar({ id: login.id, conta: true, v: ++nOutroToken }) }); }
export async function abrirAparelho({ nome, login, modulos, estado, perfilRede }) {
  const a = novoAmbiente(nome); a.rede = { perfil: perfilRede || PERFIS.escritorio, regra: null };
  a.guarda.sorelly_api_url = SITE + "/api"; a.guarda.sorelly_modulos = (modulos || ["pag"]).join(",");
  const entra = (lg) => { a.guarda.sorelly_token = lg.token; a.guarda.sorelly_conta = JSON.stringify({ perfil: "", pessoa: "", repCod: lg.repCod || "" }); };
  const sai = () => { delete a.guarda.sorelly_token; delete a.guarda.sorelly_conta; };
  if (login) entra(login);
  const jiti = createJiti(path.join(raiz, "x.js"), { moduleCache: false, interopDefault: true, alias: { "@/apps/montagem/lib/sync-modulos": ARQ_SYNC, "@/apps/montagem/lib/api": ARQ_API, "@/shared/react": path.join(tmp, "react.js"), "@": path.join(raiz, "src") } });
  const sm = await als.run(a, () => jiti.import("@/apps/montagem/lib/sync-modulos"));
  const tela = { nome, amb: a, sm, s: Object.assign({ logado: true, lancFin: [], dp: { pix: [], kits: [] } }, copia(estado || {})), desenhos: 0, aoDesenhar: [], avisos: [] };
  const desenhar = () => { const r = a.react; r.i = 0; r.j = 0; sm.useSyncModulos(tela.s, d); r.efeitos.forEach((e) => { if (e.novo) { e.novo = false; if (e.velho) { try { e.velho(); } catch (x) { rel.erros.push(x); } } e.fim = e.f() || null; } }); tela.desenhos++; if (tela.tDes === rel.agora) { if (++tela.nDes > 3000) { tela.nDes = 0; throw new Error("LAÇO DE TELA: 3.000 desenhos de " + nome + " sem o tempo andar. Últimas ações: " + JSON.stringify(tela.ultimas).slice(0, 600)); } } else { tela.tDes = rel.agora; tela.nDes = 0; }
    tela.aoDesenhar.slice().forEach((f) => f()); };
  let marcado = false;
  const d = (acao) => { if (acao && acao.type === "AVISO") { tela.avisos.push({ t: rel.agora, txt: acao.txt }); return; }
    (tela.ultimas = (tela.ultimas || []).slice(-5)).push(acao && acao.type === "SYNC_MODULO" ? { type: acao.type, modulo: acao.modulo || acao.m, ks: Object.keys(acao.dados || acao.patch || {}).slice(0, 6) } : { type: acao && acao.type, op: acao && acao.op });
    const antes = tela.s; tela.s = acao && acao.type === "__MUDAR" ? acao.fn(tela.s) : reducer(tela.s, acao);
    if (tela.s !== antes && tela.s && tela.s.aviso && tela.s.aviso !== antes.aviso) tela.avisos.push({ t: rel.agora, txt: tela.s.aviso.txt || String(tela.s.aviso) });
    if (!marcado) { marcado = true; Promise.resolve().then(() => { marcado = false; desenhar(); }); } };
  const dentro = (fn) => als.run(a, fn); a.tela = tela;
  Object.assign(tela, {
    d: (acao) => dentro(() => d(acao)),
    mudar: (fn) => dentro(() => d({ type: "__MUDAR", fn })),
    dentro,
    desenhar: () => dentro(desenhar),
    esconder: () => dentro(() => { a.document.visibilityState = "hidden"; a.document.dispatchEvent({ type: "visibilitychange" }); }),
    mostrar: () => dentro(() => { a.document.visibilityState = "visible"; a.document.dispatchEvent({ type: "visibilitychange" }); a.window.dispatchEvent({ type: "focus" }); }),
    sinal: (tipo) => dentro(() => a.window.dispatchEvent({ type: tipo })),
    fechar: () => { a.fechado = true; },
    trocarLogin: (lg) => dentro(() => { if (lg) entra(lg); else sai(); desenhar(); }),
    // as telas de verdade pedem a leitura assim (pages/DirecionarPix.js, mobile/representante.js, pages/AtendimentoInternoCalculadora.js); o que muda entre "base" e "atual" está só em representante.js
    telaDirecionar: () => dentro(() => { let n = 0; const ler = () => { if (a.document.visibilityState === "hidden") return; n++; sm.recarregarModulos(n % 5 === 1 && (modulos || []).includes("sc") ? ["pag", "sc"] : ["pag"]); };
      const volta = () => { if (a.document.visibilityState !== "hidden") ler(); }; ler(); const t = setInterval(ler, 2000); a.document.addEventListener("visibilitychange", volta);
      return () => dentro(() => { clearInterval(t); a.document.removeEventListener("visibilitychange", volta); }); }),
    telaRepEsperaConta: () => dentro(() => { if (MODO === "atual") { const f = sm.vigiarPagamentos(1000); return () => dentro(f); }
      const ler = () => { if (a.document.visibilityState === "visible") sm.recarregarModulos(["pag"]); }; const t = setInterval(ler, 2000); a.document.addEventListener("visibilitychange", ler);
      return () => dentro(() => { clearInterval(t); a.document.removeEventListener("visibilitychange", ler); }); }),
    // emula os dois efeitos de mobile/representante.js na tela do acerto: "base" = relógio de 2 s só enquanto um pagamento espera a conta; "atual" = canal de 1 s enquanto espera a conta ou a confirmação
    telaRepAcerto: (kitId) => { tela.pids = tela.pids || []; let parar = null, ligado = false;
      const quer = () => { const es = tela.pids.map((pid) => estadoPagRep(tela.s.lancFin, kitId(pid), pid)); const conta = es.some((x) => !x || x.aguardando), conf = es.some((x) => !!x && !x.aguardando && !x.pago); return MODO === "atual" ? conta || conf : conta; };
      const liga = () => { if (MODO === "atual") { const f = sm.vigiarPagamentos(1000); return f; }
        const ler = () => { if (a.document.visibilityState === "visible") sm.recarregarModulos(["pag"]); }; const t = setInterval(ler, 2000); a.document.addEventListener("visibilitychange", ler);
        return () => { clearInterval(t); a.document.removeEventListener("visibilitychange", ler); }; };
      const efeito = () => { const q = quer(); if (q === ligado) return; ligado = q; if (parar) { parar(); parar = null; } if (q) parar = liga(); };
      tela.aoDesenhar.push(efeito); dentro(efeito);
      return () => dentro(() => { tela.aoDesenhar = tela.aoDesenhar.filter((x) => x !== efeito); if (parar) parar(); }); },
    telaAtendimentoEspera: () => dentro(() => { const f = sm.vigiarPagamentos(2000); return () => dentro(f); }),
    // emula o efeito de mobile/representante.js que reenvia, quando acontece, o comprovante que está no formulário do acerto e não está no lançamento (domain/anexo-nao-enviado.js, a mesma função que a tela usa).
    // REENVIO=antigo = a tela de antes: só reenviava no Finalizar e só com a conta recebida (aqui: não reenvia sozinha). form() = pagamentos do formulário [{pid, valor, anexo:{nome, dados}}]
    telaRepReenvio: (kitId, form) => { const feitos = {}; tela.reenvios = tela.reenvios || [];
      const efeito = () => { if (process.env.REENVIO === "antigo") return; anexosParaReenviar(form(), (p) => estadoPagRep(tela.s.lancFin, kitId, p.pid), feitos, kitId, { lf: (tela.s.lancFin || []).find((x) => x && x.id === "LFR_P" + kitId), dpDe: (pid) => ((tela.s.dp && tela.s.dp.pix) || []).find((x) => x.pid === pid) }).forEach((x) => { feitos[x.pid] = x.marca; tela.reenvios.push({ t: rel.agora, pid: x.pid }); d({ type: "REP_PAG", op: "comprovante", kitId, pid: x.pid, anexo: x.anexo }); }); };
      tela.aoDesenhar.push(efeito); dentro(efeito);
      return () => { tela.aoDesenhar = tela.aoDesenhar.filter((x) => x !== efeito); }; },
    pag: (k) => { const o = sm.fatiaDoModulo(tela.s, "pag") || {}; return k ? o[k] : o; },
    estado: (c) => dentro(() => sm.estadoModulo(c)),
  });
  dentro(desenhar);
  return tela;
}

// ---------- medidas ----------
export function resumo(ms) {
  const v = ms.filter((x) => x != null).sort((a, b) => a - b), q = (p) => (v.length ? v[Math.min(v.length - 1, Math.ceil(p * v.length) - 1)] : null);
  return { n: v.length, ate1s: v.length ? Math.round((1000 * v.filter((x) => x <= 1000).length) / v.length) / 10 : 0, p50: q(0.5), p95: q(0.95), pior: v.length ? v[v.length - 1] : null };
}
export const commits = (modulo, desde) => banco.eventos.filter((e) => e.tipo === "commit" && e.modulo === modulo && e.t >= (desde || 0));
// requisições por minuto e KB por aparelho num trecho do relógio
export function trafego(tela, de, ateT) {
  const ps = tela.amb.pedidos.filter((p) => p.t0 >= de && p.t0 < ateT), min = (ateT - de) / 60000 || 1;
  return { pedidos: ps.length, porMinuto: Math.round((ps.length / min) * 10) / 10, kb: Math.round(((ps.reduce((t, p) => t + p.sobe + p.desce, 0)) / 1024) * 10) / 10, kbPorMinuto: Math.round(((ps.reduce((t, p) => t + p.sobe + p.desce, 0)) / 1024 / min) * 10) / 10,
    leituras: ps.filter((p) => p.metodo === "GET").length, envios: ps.filter((p) => p.metodo === "PUT").length, falhas: ps.filter((p) => p.falha || p.status >= 400).length };
}

// ---------- cadastro fictício (contas, destino, representante) ----------
export const FIX = { rep: "Rep Teste", repCod: "AA", destino: "d34", conta: "Banco Teste 34" };
export function semearCadastro() {
  semearModulo("pag", {}, 1);
  semearModulo("agend", { config: { representantes: [{ codigo: FIX.repCod, nome: FIX.rep }, { codigo: "BB", nome: "Rep Outra" }] } }, 1);
  semearModulo("nac", { _max: 10 }, 1);
  semearModulo("pf", {}, 1);
  semearModulo("cp", { chaves: {}, func: {}, destinos: [{ id: "d34", nome: "CNPJ 34 · Empresa Teste", tipo: "CNPJ", ativo: true, cnpjId: "34" }] }, 1);
  semearModulo("sc", { saldosContas: { contas: [{ id: "it34", nome: "Banco Teste 34", tipo: "PJ", bloco: "34", numerario: "PT3" }] } }, 1);
  semearModulo("px", { contas: [{ id: "PIX it34", caixaId: "it34", chave: "9b9b9b9b-1111-4222-8333-abcdefabcd10", ativa: true }] }, 1);
  semearModulo("numerarios_dm", { linhas: [{ cod: "PT3", pdv: "Sim", situacao: "Ativo" }] }, 1);
}
export const kitDaRep = (kitId, repCod, rev) => { banco.itens.rpo["k_" + kitId] = { repCod: repCod || FIX.repCod, rev: rev || "Revendedora " + kitId }; };
// as quatro ações do fluxo, do jeito que as telas despacham
export const acoes = {
  pedir: (R, kitId, pid, valor) => R.d({ type: "REP_PAG", op: "pedir", kitId, rev: "Revendedora " + kitId, rep: FIX.rep, pid, forma: "pix", valor, parcelas: 1, ctx: { aPagar: valor } }),
  direcionar: (F, pid, valor, por) => { F.d({ type: "DP", op: "divisao", id: "r" + pid, divisoes: [{ destinoId: FIX.destino, valor, conta: FIX.conta, via: "pix" }] }); F.d({ type: "DP", op: "confirma", id: "r" + pid, por: por || "Financeiro" }); },
  comprovante: (R, kitId, pid, n) => R.d({ type: "REP_PAG", op: "comprovante", kitId, pid, anexo: { nome: "comp-" + (n || pid) + ".jpg", dados: "https://teste.invalid/comp-" + (n || pid) + ".jpg" } }),
  confirmar: (D, kitId, por) => { const lf = (D.s.lancFin || []).find((x) => x.id === "LFR_P" + kitId); if (!lf) return false; D.d({ type: "FIN_LINHA", id: lf.id, i: 0, patch: { partes: lf.linhas[0].partes.map((q) => Object.assign({}, q, { ok: true })) }, por: por || "Direção" }); return true; },
};
// o que cada tela mostra
export const ve = {
  pedidoNaFila: (T, pid) => !!T.pag("dp_r" + pid),
  direcionado: (T, pid) => { const p = T.pag("dp_r" + pid); return !!p && p.status === "direcionado"; },
  contaNaRep: (R, kitId, pid) => { const e = estadoPagRep(R.s.lancFin, kitId, pid); return !!e && !e.aguardando; },
  comprovante: (T, kitId) => { const lf = T.pag("lf_LFR_P" + kitId), q = lf && lf.linhas && lf.linhas[0] && (lf.linhas[0].partes || [])[0]; return !!(q && q.comprovante); },
  pagoNaRep: (R, kitId, pid) => { const e = estadoPagRep(R.s.lancFin, kitId, pid); return !!e && e.pago; },
  confirmado: (T, kitId) => { const lf = T.pag("lf_LFR_P" + kitId), q = lf && lf.linhas && lf.linhas[0] && (lf.linhas[0].partes || [])[0]; return !!(q && q.ok); },
};
