// Peças comuns das rotas da API (substituem o Fastify do servidor antigo): resposta JSON, erro, login obrigatório e leitura do corpo.
import { SignJWT, jwtVerify } from "jose";
import { consulta } from "./db.js";
import { bloqueiaEscrita } from "./permissoes.js";
import { rotaPermitidaRep } from "./rep-filtro.js";
import { listaCodigos } from "./rep-codigos.js";

export const json = (corpo, status = 200) => Response.json(corpo, { status });
export const erro = (msg, status) => json({ erro: msg }, status);

function segredo() {
  if (!process.env.JWT_SECRET) throw Object.assign(new Error("Falta a variável JWT_SECRET (veja .env.exemplo)."), { statusCode: 503 });
  return new TextEncoder().encode(process.env.JWT_SECRET);
}

// 30 dias: a pessoa não digita a senha toda hora; conta bloqueada ou mudada pela Diretoria vale na hora (lido do banco a cada pedido)
export const assinar = (usuario) => new SignJWT(usuario).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("30d").sign(segredo());

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COLS_CONTA = "id, nome, email, status, perfil, setores, pessoa_id, login, abas, ocultar, grupo, cid, rep_cod, rep_extra";

// devolve o usuário do token ou null
export async function usuarioDe(req) {
  const h = req.headers.get("authorization") || "";
  const t = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!t) return null;
  // 17/11/2026 (Marcus: "toda hora sai"): só o TOKEN inválido ou vencido vira "não logado" (401). Erro passageiro do banco antes caía no catch e devolvia 401, e a tela apagava o login.
  let payload;
  try { ({ payload } = await jwtVerify(t, segredo(), { algorithms: ["HS256"] })); } catch (e) { if (e && e.statusCode === 503) throw e; return null; }
  {
    if (payload.conta) {
      // conta do sistema novo: vale o que está no banco agora (liberar, bloquear ou mudar setores tem efeito na hora)
      // guarda de 30 s por servidor (11/11/2026, custo da Vercel): antes lia o banco em TODA chamada. Bloquear ou mudar a conta vale em até 30 s.
      const cache = (globalThis.__sorellyContas = globalThis.__sorellyContas || new Map()), ck = String(payload.id), hit = cache.get(ck);
      let r;
      if (hit && Date.now() - hit.em < 30000) r = hit.r;
      // 30/11/2026: só as colunas usadas abaixo (o select * trazia a foto, ~110 KB) e id comparado como uuid (o id::text não usava a chave primária).
      // O texto do id::text é sempre o uuid em minúsculas com hífens: outro formato nunca casava antes e continua sem casar.
      else { r = UUID.test(ck) ? (await consulta(`select ${COLS_CONTA} from sorelly.conta where id = $1::uuid`, [ck])).rows[0] : undefined; if (cache.size > 500) cache.clear(); cache.set(ck, { r, em: Date.now() }); }
      if (!r || r.status !== "ativo") return null;
      return { id: r.id, nome: r.nome, email: r.email, perfil: r.perfil, setores: r.setores || [], pessoaId: r.pessoa_id, conta: true, login: r.login || "", abas: r.abas || null, ocultar: r.ocultar || null, grupo: r.grupo || null, cid: r.cid || null, repCod: r.rep_cod || "", repCods: listaCodigos(r.rep_cod, r.rep_extra) };
    }
    return { id: payload.id, nome: payload.nome, email: payload.email, perfil: payload.perfil, setores: payload.setores || [], pessoaId: payload.pessoaId ?? null };
  }
}

// Envolve uma rota: exige login (e, se pedido, ser da Diretoria), trata erros no mesmo formato do servidor antigo.
export function rota(fn, { diretoria = false, publica = false } = {}) {
  return async (req, ctx) => {
    try {
      let eu = null;
      if (!publica) {
        eu = await usuarioDe(req);
        if (!eu) return erro("Entre no sistema para continuar.", 401);
        if (diretoria && eu.perfil !== "ADMIN") return erro("Só a Diretoria pode fazer isso.", 403);
        // CONTA DE REPRESENTANTE (rep_cod): só as rotas de ROTAS_REP (estado filtrado e o próprio perfil); o resto do sistema é recusado (17/11/2026)
        if (eu.repCod && !rotaPermitidaRep(new URL(req.url).pathname)) return erro("Seu acesso não abre esta parte do sistema.", 403);
        if (req.method !== "GET" && bloqueiaEscrita(eu, new URL(req.url).pathname)) return erro("Seu acesso é só para visualizar.", 403);
      }
      const params = ctx && ctx.params ? await ctx.params : {};
      return await fn(req, { eu, params, url: new URL(req.url) });
    } catch (e) {
      if (e && e.statusCode === 503) return erro(e.message, 503);
      if (e && e.statusCode === 400) return erro(e.message, 400);
      console.error(e);
      return erro("Algo deu errado. Tente de novo.", 500);
    }
  };
}

export const invalido = (msg) => Object.assign(new Error("Dados inválidos: " + msg), { statusCode: 400 });

export async function corpo(req, limite = 1024 * 1024) {
  const tam = Number(req.headers.get("content-length") || 0);
  if (tam > limite) throw invalido("corpo grande demais");
  try { const b = await req.json(); if (b && typeof b === "object" && !Array.isArray(b)) return b; } catch (e) { /* cai no erro abaixo */ }
  throw invalido("corpo precisa ser um objeto JSON");
}

export const ehTexto = (v) => typeof v === "string";
export const ehInteiro = (v) => Number.isInteger(v);
