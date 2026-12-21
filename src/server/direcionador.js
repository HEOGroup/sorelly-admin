// DIRECIONADOR (07/12/2026, Marcus, "Direcionar — correções operacionais urgentes"): UM funcionário por vez direciona cada acerto.
// A trava fica no SERVIDOR (sorelly.cache_servidor, chave "dir-trava:<acerto>"), nunca só na tela: todos os computadores leem a mesma.
//   pegar  = fica com o acerto se ele está livre, se já é seu ou se a trava venceu (sem renovar por TRAVA_MS);
//   soltar = libera (terminou, trocou de acerto, saiu da tela ou fechou a aba);
//   ler    = quem está com cada acerto agora (trava vencida não conta).
// A tela renova a cada 15 s. Navegador fechado ou conexão caída: a trava vence sozinha em 45 s. Gravar aqui não muda módulo nenhum (nenhuma tela baixa nada a mais).
// MODO SIMULAÇÃO (3110, SIMULACAO_ACERTOS=1): o banco não grava; a trava fica na memória do servidor (um processo só), com as mesmas regras.
import { consulta } from "./db.js";

export const TRAVA_MS = 45000;
const PREFIXO = "dir-trava:";
const SIMULA = () => String(process.env.SIMULACAO_ACERTOS || "").trim() === "1";
const MEM = () => (globalThis.__sorellyDirTrava = globalThis.__sorellyDirTrava || new Map());
const idOk = (id) => typeof id === "string" && /^[A-Za-z0-9_|:.-]{1,120}$/.test(id);
const dono = (eu) => ({ uid: String((eu && (eu.id || eu.login || eu.email)) || ""), por: String((eu && eu.nome) || "Funcionário") });

// PURA: a trava guardada ainda vale?
export const travaViva = (t, agora) => !!t && !!t.uid && Number(agora) - Number(t.em) < TRAVA_MS;

// {ok:true, por} = é sua agora · {ok:false, por, em} = outra pessoa está direcionando
// VÁRIAS INSTÂNCIAS (20/12/2026): a vez mora no banco e é decidida por UM comando (insert ... on conflict ... where), com o relógio do banco: duas instâncias do servidor
// nunca dão a vez a duas pessoas (scripts/testar-vez-acerto.mjs). `q` (opcional) = consulta de uma transação já aberta: o Editar acerto renova a vez DENTRO da gravação.
export async function pegarTrava(id, eu, agora = Date.now(), q = consulta) {
  if (!idOk(id)) throw Object.assign(new Error("Acerto inválido."), { statusCode: 400 });
  const d = dono(eu);
  if (!d.uid) throw Object.assign(new Error("Conta sem identificação."), { statusCode: 403 });
  if (SIMULA()) {
    const m = MEM(), t = m.get(id);
    if (travaViva(t, agora) && t.uid !== d.uid) return { ok: false, por: t.por, em: t.em };
    m.set(id, { uid: d.uid, por: d.por, em: agora });
    return { ok: true, por: d.por };
  }
  // uma consulta só (sem corrida entre dois computadores): grava se não existe, se é do mesmo dono ou se venceu
  const r = await q(`insert into sorelly.cache_servidor (chave, valor, em) values ($1, $2::jsonb, now())
    on conflict (chave) do update set valor = excluded.valor, em = now()
    where sorelly.cache_servidor.valor->>'uid' = $3 or sorelly.cache_servidor.em < now() - make_interval(secs => $4::double precision / 1000)
    returning chave`, [PREFIXO + id, JSON.stringify({ uid: d.uid, por: d.por }), d.uid, TRAVA_MS]);
  if (r.rowCount > 0) return { ok: true, por: d.por };
  const x = await q("select valor->>'por' por, (extract(epoch from em) * 1000)::bigint em from sorelly.cache_servidor where chave = $1", [PREFIXO + id]);
  const l = x.rows[0] || {};
  return { ok: false, por: l.por || "Outro funcionário", em: Number(l.em) || 0 };
}

// só o dono solta; soltar trava de outra pessoa não faz nada
export async function soltarTrava(id, eu) {
  if (!idOk(id)) return { ok: true };
  const d = dono(eu);
  if (SIMULA()) { const m = MEM(), t = m.get(id); if (t && t.uid === d.uid) m.delete(id); return { ok: true }; }
  await consulta("delete from sorelly.cache_servidor where chave = $1 and valor->>'uid' = $2", [PREFIXO + id, d.uid]);
  // limpeza barata: travas vencidas há mais de um dia
  await consulta("delete from sorelly.cache_servidor where left(chave, 10) = $1 and em < now() - interval '1 day'", [PREFIXO]).catch(() => {});
  return { ok: true };
}

// {id: {por, minha}} só das travas vivas
export async function lerTravas(ids, eu, agora = Date.now(), q = consulta) {
  const lista = [...new Set((Array.isArray(ids) ? ids : []).filter(idOk))].slice(0, 200), d = dono(eu), out = {};
  if (!lista.length) return out;
  if (SIMULA()) { const m = MEM(); lista.forEach((id) => { const t = m.get(id); if (travaViva(t, agora)) out[id] = { por: t.por, minha: t.uid === d.uid }; }); return out; }
  const r = await q(`select chave, valor->>'uid' uid, valor->>'por' por from sorelly.cache_servidor
    where chave = any($1::text[]) and em >= now() - make_interval(secs => $2::double precision / 1000)`, [lista.map((id) => PREFIXO + id), TRAVA_MS]);
  r.rows.forEach((l) => { out[l.chave.slice(PREFIXO.length)] = { por: l.por || "Outro funcionário", minha: l.uid === d.uid }; });
  return out;
}
