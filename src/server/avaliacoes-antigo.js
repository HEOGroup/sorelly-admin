// Avaliações AO VIVO do admin antigo (09/12/2026, Leonardo: "as avaliações do admin antigo funcionam, mas no admin novo fica tudo zerado").
// O app da revendedora grava as avaliações (representante e kit) no banco do admin antigo (public.avaliacao, avaliacao_pergunta, avaliacao_resposta).
// Aqui só LEMOS esse banco (transação só leitura, nada é copiado nem gravado) e devolvemos num formato compacto para a tela (lib/avaliacoes-servidor.js).
// Cache curto na memória do servidor (60 s): várias pessoas abrindo a tela não repetem a leitura das ~9 mil avaliações.
import pg from "pg";
import { podeModulo } from "./permissoes.js";

export const avAntigoLigado = () => { const u = String(process.env.ADMIN_ANTIGO_DATABASE_URL || "").trim(); return !!u && u !== String(process.env.DATABASE_URL || "").trim(); };
export const podeAvaliacoes = (eu) => podeModulo(eu, "av");

function pool() {
  if (!globalThis.__avAntigoPool) globalThis.__avAntigoPool = new pg.Pool({ connectionString: process.env.ADMIN_ANTIGO_DATABASE_URL.trim(), max: 2, ssl: { rejectUnauthorized: true } });
  return globalThis.__avAntigoPool;
}

const CATEGORIA = { REPRESENTANTE: "representante", KIT: "kit" };
const TIPO = { ESTRELA_5: "estrela5", NOTA_10: "nota10", MULTIPLA_ESCOLHA: "multipla", TEXTO_LIVRE: "texto" };

// Formato compacto (cerca de 1 MB para 9 mil avaliações):
//   perguntas: [{id, categoria, texto, tipo, opcoes, peso, ordem, ativo}]
//   reps: [nome] (índice usado nas linhas)
//   linhas: [id, revId, revNome, repIdx, kit, enviadaEm, [resposta na ordem de perguntas: número, texto ou null]]
// enviadaEm: o antigo guarda em UTC sem fuso; sai como "AAAA-MM-DDTHH:MM:SS" no horário de São Paulo.
async function lerDoAntigo() {
  const cli = await pool().connect();
  try {
    await cli.query("begin read only");
    const ps = (await cli.query(`select id, categoria::text as categoria, texto, tipo::text as tipo, opcoes, ordem, ativo from public.avaliacao_pergunta order by categoria, ordem, "createdAt"`)).rows;
    const avs = (await cli.query(`select id, "revendedoraUserId" as rid, "revendedoraNome" as rn, "representanteNome" as rp, "condicionalCodigo" as k,
        to_char("enviadaEm" at time zone 'UTC' at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') as e
      from public.avaliacao order by "enviadaEm"`)).rows;
    const rs = (await cli.query(`select "avaliacaoId" as a, "perguntaId" as p, "valorNumerico" as n, "valorTexto" as t from public.avaliacao_resposta`)).rows;
    await cli.query("commit");
    const perguntas = ps.map((p) => ({ id: p.id, categoria: CATEGORIA[p.categoria] || String(p.categoria || "").toLowerCase(), texto: p.texto || "", tipo: TIPO[p.tipo] || "texto",
      opcoes: Array.isArray(p.opcoes) ? p.opcoes.map(String) : [], peso: 1, ordem: Number(p.ordem) || 0, ativo: p.ativo !== false }));
    const idxP = {}; perguntas.forEach((p, i) => { idxP[p.id] = i; });
    const porAv = {};
    rs.forEach((r) => { const i = idxP[r.p]; if (i === undefined) return; const l = porAv[r.a] || (porAv[r.a] = new Array(perguntas.length).fill(null)); l[i] = r.n != null ? Number(r.n) : (r.t != null ? String(r.t) : null); });
    const reps = [], idxR = {};
    const linhas = avs.map((a) => {
      const rp = String(a.rp || "").trim(); let ri = idxR[rp]; if (ri === undefined) { ri = idxR[rp] = reps.length; reps.push(rp); }
      return [a.id, a.rid == null ? "" : String(a.rid), String(a.rn || "").trim(), ri, String(a.k || "").trim(), a.e, porAv[a.id] || []];
    });
    return { perguntas, reps, linhas };
  } catch (x) {
    try { await cli.query("rollback"); } catch (y) { /* conexão já caiu */ }
    throw x;
  } finally {
    cli.release();
  }
}

const VALE_MS = 60000, FORCAR_MIN_MS = 10000;
export async function estadoAvaliacoes({ atualizar = false } = {}) {
  if (!avAntigoLigado()) return { ligado: false };
  const c = globalThis.__avAntigoCache || (globalThis.__avAntigoCache = { em: 0, dados: null, lendo: null });
  const idade = Date.now() - c.em;
  if (c.dados && (idade < VALE_MS && !(atualizar && idade > FORCAR_MIN_MS))) return { ligado: true, lidoEm: new Date(c.em).toISOString(), ...c.dados };
  if (!c.lendo) c.lendo = lerDoAntigo().then((d) => { c.dados = d; c.em = Date.now(); return d; }).finally(() => { c.lendo = null; });
  const d = await c.lendo;
  return { ligado: true, lidoEm: new Date(c.em).toISOString(), ...d };
}
