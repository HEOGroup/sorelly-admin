// Linhas pequenas que o servidor guarda para ele mesmo (sorelly.cache_servidor: chave -> valor jsonb + hora em). 30/11/2026, desempenho.
// Serve para: hora e resumo da última rodada de cada agendador (app da representante, Kommo, DevMaster, fotos), a vez da ponte das indicações
// e a cópia da lista de revendedoras. Gravar aqui NÃO muda a versão de módulo nenhum: as telas não baixam nada de novo por causa disso.
import { consulta } from "./db.js";

// A tabela já existe no banco. Banco novo: banco/migracoes/2026-11-30-performance.sql (o create que rodava a cada gravação saiu do código, regra P8 de docs/PERFORMANCE.md).
// Sem a tabela, quem chama recebe o erro e segue sem o cache (cada um trata).

// {valor, em, idade (ms)} ou null
export async function lerCache(chave) {
  const r = await consulta("select valor, em, extract(epoch from now() - em) * 1000 as idade from sorelly.cache_servidor where chave = $1", [chave]);
  const l = r.rows[0];
  return l ? { valor: l.valor, em: l.em, idade: Number(l.idade) } : null;
}

// troca o valor inteiro
export async function gravarCache(chave, valor) {
  await consulta("insert into sorelly.cache_servidor (chave, valor, em) values ($1, $2::jsonb, now()) on conflict (chave) do update set valor = excluded.valor, em = now()", [chave, JSON.stringify(valor === undefined ? null : valor)]);
}

// junta os campos no valor guardado (chave de 1º nível por chave)
export async function juntarCache(chave, campos) {
  await consulta(`insert into sorelly.cache_servidor (chave, valor, em) values ($1, $2::jsonb, now())
    on conflict (chave) do update set valor = case when jsonb_typeof(sorelly.cache_servidor.valor) = 'object' then sorelly.cache_servidor.valor else '{}'::jsonb end || excluded.valor, em = now()`,
  [chave, JSON.stringify(campos || {})]);
}

// "É a minha vez?" entre todos os servidores (Vercel abre vários): true para UM só a cada intervaloMs. A hora fica marcada na mesma consulta (sem corrida).
export async function pegarVez(chave, intervaloMs) {
  const r = await consulta(`insert into sorelly.cache_servidor (chave, valor, em) values ($1, '{}'::jsonb, now())
    on conflict (chave) do update set em = now() where sorelly.cache_servidor.em < now() - make_interval(secs => $2::double precision / 1000)
    returning chave`, [chave, intervaloMs]);
  return r.rowCount > 0;
}

// mesmo conteúdo em qualquer ordem de campos (o jsonb do banco devolve os campos em outra ordem): decide se vale gravar
function canonico(v) {
  if (Array.isArray(v)) return v.map(canonico);
  if (v && typeof v === "object") { const o = {}; Object.keys(v).sort().forEach((k) => { if (v[k] !== undefined) o[k] = canonico(v[k]); }); return o; }
  return v;
}
export const mesmoValor = (a, b) => JSON.stringify(canonico(a === undefined ? null : a)) === JSON.stringify(canonico(b === undefined ? null : b));
