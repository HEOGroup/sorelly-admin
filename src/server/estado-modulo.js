// Estado dos módulos (sorelly.estado_modulo): gravação SEGURA, registro de toda gravação e cópia diária (11/11/2026).
//
// Por quê: em 11/11/2026 sumiram os PIX de novembro do Financeiro familiar (ff.pix) e os materiais do Estoque de material (ce.materiais).
// A tela mandava a lista inteira e uma tela desatualizada gravava a cópia velha por cima. Agora:
//   1. gravarDiferenca: a tela manda só o que mudou ({patches}, ver lib/estado-patch.js) e o servidor aplica no que está guardado, dentro de uma
//      transação com o módulo travado (duas gravações juntas não se perdem).
//   2. gravarChaves: tela antiga (manda a chave inteira, {chaves}) junta SEM APAGAR itens que ela não traz. Vale até todas as telas serem atualizadas.
//   3. sorelly.estado_modulo_log: TODA gravação fica registrada (quem, quando, o que mudou), por 45 dias. Dá para refazer qualquer módulo.
//   4. sorelly.estado_modulo_copia: cópia de todos os módulos uma vez por dia (chamada pela rotina diária), por 30 dias.
import { consulta, pool } from "./db.js";
import { ativo as decisoesAtivo, overlayDe, registrar as registrarDecisao } from "./decisoes-3110.js";
import { aplicar, juntarSemApagar, seqNuncaVolta } from "../apps/montagem/lib/estado-patch.js";
import { protegerCorrecoes } from "@/apps/montagem/domain/correcao-valor";   // 05/12/2026: valor corrigido e histórico só mudam pela rota do servidor
import { MODULOS_ARQUIVO_FORA, extrairArquivos, gravarArquivos } from "./arquivos-modulo.js";

let pronta = null;
export function garantirTabelas() {
  if (!pronta) pronta = (async () => {
    await consulta(`CREATE TABLE IF NOT EXISTS sorelly.estado_modulo_log (
      id bigserial PRIMARY KEY,
      modulo text NOT NULL,
      versao integer,
      tipo text NOT NULL,
      dados jsonb NOT NULL,
      por text,
      em timestamptz NOT NULL DEFAULT now())`);
    await consulta("CREATE INDEX IF NOT EXISTS estado_modulo_log_modulo_em ON sorelly.estado_modulo_log (modulo, em)");
    await consulta(`CREATE TABLE IF NOT EXISTS sorelly.estado_modulo_copia (
      dia date NOT NULL,
      modulo text NOT NULL,
      versao integer,
      conteudo jsonb NOT NULL,
      PRIMARY KEY (dia, modulo))`);
  })().catch((e) => { pronta = null; throw e; });
  return pronta;
}

// junta o que chegou no conteúdo guardado, chave de 1º nível por chave
function juntar(conteudo, chegou, modo) {
  const novo = Object.assign({}, conteudo);
  Object.keys(chegou).forEach((k) => {
    const v = modo === "patch" ? aplicar(novo[k], chegou[k]) : juntarSemApagar(novo[k], chegou[k]);
    novo[k] = k === "seq" ? seqNuncaVolta(novo[k], v) : v;
  });
  return novo;
}

// mesmo conteúdo, qualquer ordem de campos (o jsonb do banco devolve os campos em outra ordem)
function canonico(v) {
  if (Array.isArray(v)) return v.map(canonico);
  if (v && typeof v === "object") { const o = {}; Object.keys(v).sort().forEach((k) => { if (v[k] !== undefined) o[k] = canonico(v[k]); }); return o; }
  return v;
}
const mesmoValor = (a, b) => JSON.stringify(canonico(a === undefined ? null : a)) === JSON.stringify(canonico(b === undefined ? null : b));

// ARQUIVO NÃO VAI PARA O HISTÓRICO (30/11/2026): comprovantes, assinaturas e PDFs em data URL fazem parte do módulo, mas no histórico só fica a marca.
// Antes cada gravação de um acerto repetia os PDFs no histórico: 11 GB por dia na tabela estado_modulo_log.
function semArquivos(v) {
  if (typeof v === "string") return v.length > 2048 && v.startsWith("data:") ? "[arquivo " + v.slice(5, Math.max(5, v.indexOf(";"))) + " · " + v.length + " caracteres]" : v;
  if (Array.isArray(v)) return v.map(semArquivos);
  if (v && typeof v === "object") { const o = {}; Object.keys(v).forEach((k) => { o[k] = semArquivos(v[k]); }); return o; }
  return v;
}

// grava dentro de uma transação, com a linha do módulo travada. modo = "patch" (tela nova) | "chaves" (tela antiga). Devolve a versão nova.
// DESEMPENHO (30/11/2026):
//   - lê e grava SÓ as chaves que chegaram (antes lia e regravava o módulo inteiro: o aci tem 21 MB). Com `ajustar` (travas de pr e ce) lê o módulo inteiro, porque a trava precisa dele.
//   - chave que chegou igual ao que está guardado não conta: nada mudou = nada gravado, versão igual e nenhuma linha no histórico.
//   - módulos de ARQUIVO_FORA (src/server/arquivos-modulo.js): data URL de imagem/PDF vira link /api/arquivo/... e o arquivo vai para anexo_modulo.
//     As chaves trocadas voltam em `saida.devolver` (a rota manda para a tela, que passa a usar o link).
// `antes` (05/12/2026, trava atômica dos acertos repetidos): função chamada DENTRO da transação, com a linha do módulo já travada, antes de ler e juntar.
//   Recebe a consulta da própria transação e pode tirar chaves de `chegou`. Duas gravações juntas passam uma de cada vez: a segunda só confere depois que a primeira gravou.
export async function gravarModulo(modulo, chegou, modo, por, ajustar, saida, antes) {
  await garantirTabelas();
  const c = await pool().connect();
  try {
    const versao = await gravarComCliente(c, modulo, chegou, modo, por, ajustar, saida, antes);
    // limpeza de vez em quando, por módulo (usa o índice (modulo, em); a limpeza da tabela inteira por data varria 36 GB)
    if (Math.random() < 0.005) consulta("delete from sorelly.estado_modulo_log where modulo = $1 and em < now() - interval '45 days'", [modulo]).catch(() => {});
    return versao;
  } finally {
    c.release();
  }
}
// a gravação em si, numa conexão já aberta (separada para o teste de concorrência: scripts/testar-trava-acertos-atomica.mjs entrega uma conexão simulada)
export async function gravarComCliente(c, modulo, chegou, modo, por, ajustar, saida, antes) {
  try {
    await c.query("begin");
    await c.query("insert into sorelly.estado_modulo (modulo, conteudo, versao, atualizado_por) values ($1, '{}'::jsonb, 0, $2) on conflict (modulo) do nothing", [modulo, por]);
    if (antes) {
      await c.query("select versao from sorelly.estado_modulo where modulo = $1 for update", [modulo]);   // trava a linha do módulo ANTES de conferir
      await antes((sql, params) => c.query(sql, params));
    }
    const chaves = Object.keys(chegou);
    const at = ajustar
      ? await c.query("select conteudo as parte, versao from sorelly.estado_modulo where modulo = $1 for update", [modulo])
      : await c.query("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($2::text[])) as parte, versao from sorelly.estado_modulo where modulo = $1 for update", [modulo, chaves]);
    const guardado = (at.rows[0] && at.rows[0].parte) || {};
    if (decisoesAtivo(modulo)) { const ov = overlayDe(modulo); Object.keys(ov).forEach((k) => { if (ajustar || chaves.includes(k)) guardado[k] = ov[k]; }); }   // 3110: a base é o que o Marcus já decidiu
    let novo = juntar(guardado, chegou, modo);
    if (modulo === "pag") { const n = protegerCorrecoes(guardado, novo, !!(saida && saida.correcaoServidor)); if (n) console.warn("[trava correção] gravação de " + por + " mexia em valor corrigido ou enviado em " + n + " item(ns); devolvido(s)"); }   // 05/12/2026: vale para tela, app da representante e qualquer chamada direta
    if (ajustar) novo = ajustar(guardado, novo);
    const achados = new Map();
    if (MODULOS_ARQUIVO_FORA.includes(modulo)) chaves.forEach((k) => {
      const antes = novo[k], depois = extrairArquivos(antes, achados);
      if (depois !== antes) { novo[k] = depois; if (saida) (saida.devolver = saida.devolver || {})[k] = depois; }
    });
    await gravarArquivos(c, modulo, achados, por);
    const mudou = {};
    Object.keys(novo).forEach((k) => { if (novo[k] !== undefined && (!(k in guardado) || !mesmoValor(guardado[k], novo[k]))) mudou[k] = novo[k]; });
    if (!Object.keys(mudou).length) { await c.query("commit"); return at.rows[0] ? at.rows[0].versao : 0; }
    if (decisoesAtivo(modulo)) registrarDecisao(modulo, mudou, guardado, por);   // 3110: guarda a decisão no registro local (o banco volta atrás)
    const r = await c.query("update sorelly.estado_modulo set conteudo = conteudo || $2::jsonb, versao = versao + 1, atualizado_por = $3, atualizado_em = now() where modulo = $1 returning versao", [modulo, JSON.stringify(mudou), por]);
    const versao = r.rows[0].versao;
    const registro = {}; Object.keys(mudou).forEach((k) => { registro[k] = semArquivos(k in chegou ? chegou[k] : mudou[k]); });
    await c.query("insert into sorelly.estado_modulo_log (modulo, versao, tipo, dados, por) values ($1, $2, $3, $4::jsonb, $5)", [modulo, versao, modo, JSON.stringify(registro), por]);
    await c.query("commit");
    return versao;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  }
}

// LEITURA POR DIFERENÇA (30/11/2026): a tela que já tem a versão `desde` recebe só as chaves que mudaram depois dela (antes recebia o módulo inteiro, até 21 MB).
// As chaves mudadas saem do histórico (estado_modulo_log). Se faltar alguma versão no histórico (robô que grava direto, limpeza, salto grande),
// devolve null e quem chamou manda o módulo inteiro, como antes. `versao` é a versão atual do módulo, lida antes.
export async function diferencaModulo(modulo, desde, versao) {
  if (!(desde > 0) || !(versao > desde) || versao - desde > 500) return null;
  const h = await consulta(
    `select count(distinct l.versao)::int as n, coalesce(array_agg(distinct k) filter (where k is not null), '{}') as chaves
       from sorelly.estado_modulo_log l
       left join lateral jsonb_object_keys(case when jsonb_typeof(l.dados) = 'object' then l.dados else '{}'::jsonb end) k on true
      where l.modulo = $1 and l.versao > $2 and l.versao <= $3`, [modulo, desde, versao]);
  const x = h.rows[0];
  if (!x || x.n !== versao - desde) return null;
  if (!x.chaves.length) return { versao, conteudo: {}, parcial: true };
  const r = await consulta("select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(conteudo) e where e.key = any($2::text[])) as parte from sorelly.estado_modulo where modulo = $1", [modulo, x.chaves]);
  if (!r.rows[0]) return null;
  // devolve a versão das chaves calculadas (não a do momento da leitura): se alguém gravou no meio, a próxima leitura traz o resto
  return { versao, conteudo: r.rows[0].parte || {}, parcial: true };
}

// cópia diária dos módulos (idempotente: uma por dia). Chamada pela rotina diária (automatico-dia.js).
// 30/11/2026: copia só o módulo que mudou desde a última cópia e nunca as cópias de segurança guardadas como módulo (*_bkp*, *_antes*): antes eram ~50 MB por dia, 30 dias.
export async function copiaDiaria(dia) {
  await garantirTabelas();
  const r = await consulta(
    `insert into sorelly.estado_modulo_copia (dia, modulo, versao, conteudo)
     select $1::date, m.modulo, m.versao, m.conteudo from sorelly.estado_modulo m
      where m.modulo not like '%\\_bkp%' and m.modulo not like '%\\_antes%'
        and m.versao is distinct from (select c.versao from sorelly.estado_modulo_copia c where c.modulo = m.modulo order by c.dia desc limit 1)
     on conflict do nothing`, [dia]);
  await consulta("delete from sorelly.estado_modulo_copia where dia < $1::date - 30", [dia]);
  return { modulos: r.rowCount ?? r.affectedRows ?? 0 };
}
