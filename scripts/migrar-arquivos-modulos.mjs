// MIGRAÇÃO: tira os arquivos (data URL) de dentro dos módulos que já estão no banco (30/11/2026, docs/PERFORMANCE.md).
// Desde 30/11/2026 o servidor faz isso sozinho em toda gravação nova (src/server/arquivos-modulo.js). Este script faz o mesmo com o que já estava gravado
// (aci ~21 MB, pag ~13 MB, pf, mel, mod, nav): o arquivo vai para sorelly.anexo_modulo e o módulo fica com o link /api/arquivo/ar_<hash>.<ext>.
//
// Uso:
//   npm run migrar-arquivos              → SÓ MOSTRA o que faria (nada é gravado)
//   npm run migrar-arquivos -- --gravar  → grava (um módulo por vez, numa transação com o módulo travado; a tela recebe as chaves trocadas pela leitura por diferença)
// Antes de gravar em produção: o deploy com src/server/arquivos-modulo.js e src/apps/montagem/lib/arquivo.js já precisa estar no ar (as telas novas leem os dois formatos).
// 17/12/2026 (celular quente): entrou lst (assinaturas das entregas de renovação) e os módulos por item rpo e rpf (sorelly.estado_item, uma linha por chave:
// cada item trocado ganha seq nova, e a leitura incremental leva o link às telas). O item só é trocado se ainda está igual ao que foi lido (gravação no meio = fica para a próxima rodada).
//   --backup=<arquivo.json>  → guarda antes os valores antigos de tudo que vai mudar (exigido com --gravar)
//   --so=rpo,rpf,lst         → só esses módulos
import fs from "node:fs";
import pg from "pg";
import { MODULOS_ARQUIVO_FORA, extrairArquivos } from "../src/server/arquivos-modulo.js";

const GRAVAR = process.argv.includes("--gravar");
const arg = (n) => { const a = process.argv.find((x) => x.startsWith("--" + n + "=")); return a ? a.slice(n.length + 3) : ""; };
const BACKUP = arg("backup"), SO = arg("so") ? arg("so").split(",") : null;
const ITENS = ["rpo", "rpf"];
if (GRAVAR && !BACKUP) { console.error("Com --gravar, informe --backup=<arquivo.json> (valores antigos)."); process.exit(1); }
const backup = { em: new Date().toISOString(), modulos: {}, itens: {} };
const salvarBackup = () => { if (BACKUP) fs.writeFileSync(BACKUP, JSON.stringify(backup)); };
if (!process.env.DATABASE_URL) { console.error("Falta DATABASE_URL (.env)."); process.exit(1); }
const cli = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: true } });
const mb = (n) => (n / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" };

await cli.connect();
let totalAntes = 0, totalDepois = 0, totalArquivos = 0;
try {
  for (const modulo of MODULOS_ARQUIVO_FORA) {
    if (SO && !SO.includes(modulo)) continue;
    await cli.query("begin");
    const r = await cli.query("select conteudo, versao from sorelly.estado_modulo where modulo = $1 for update", [modulo]);
    if (!r.rowCount) { await cli.query("rollback"); continue; }
    const conteudo = r.rows[0].conteudo || {}, achados = new Map(), trocadas = {};
    Object.keys(conteudo).forEach((k) => { const v = extrairArquivos(conteudo[k], achados); if (v !== conteudo[k]) trocadas[k] = v; });
    const antes = JSON.stringify(conteudo).length, depois = JSON.stringify(Object.assign({}, conteudo, trocadas)).length;
    totalAntes += antes; totalDepois += depois; totalArquivos += achados.size;
    console.log(`${modulo.padEnd(4)} ${String(achados.size).padStart(4)} arquivo(s) em ${String(Object.keys(trocadas).length).padStart(4)} chave(s): ${mb(antes)} → ${mb(depois)}`);
    if (!GRAVAR || !Object.keys(trocadas).length) { await cli.query("rollback"); continue; }
    backup.modulos[modulo] = {}; Object.keys(trocadas).forEach((k) => { backup.modulos[modulo][k] = conteudo[k]; }); salvarBackup();
    for (const [id, a] of achados) {
      await cli.query("insert into sorelly.anexo_modulo (id, modulo, nome, mime, url, tamanho, por) values ($1, $2, $3, $4, $5, $6, 'migracao-arquivos') on conflict (id) do nothing",
        [id, modulo, id + "." + EXT[a.mime], a.mime, a.url, a.tamanho]);
    }
    const u = await cli.query("update sorelly.estado_modulo set conteudo = conteudo || $2::jsonb, versao = versao + 1, atualizado_por = 'migracao-arquivos', atualizado_em = now() where modulo = $1 returning versao", [modulo, JSON.stringify(trocadas)]);
    const marca = {}; Object.keys(trocadas).forEach((k) => { marca[k] = "[arquivos movidos para anexo_modulo]"; });
    await cli.query("insert into sorelly.estado_modulo_log (modulo, versao, tipo, dados, por) values ($1, $2, 'arquivos', $3::jsonb, 'migracao-arquivos')", [modulo, u.rows[0].versao, JSON.stringify(marca)]);
    await cli.query("commit");
  }
  // módulos por item (rpo, rpf): um item por vez, cada um na sua transação com a trava do módulo (a mesma de estado-itens.js emTransacao)
  for (const modulo of ITENS) {
    if (SO && !SO.includes(modulo)) continue;
    const r = await cli.query("select chave, valor from sorelly.estado_item where modulo = $1 and valor::text like '%;base64,%'", [modulo]);
    let antesM = 0, depoisM = 0, arqM = 0, trocM = 0, pulou = 0;
    if (GRAVAR) backup.itens[modulo] = {};
    for (const l of r.rows) {
      const achados = new Map(), novo = extrairArquivos(l.valor, achados);
      if (novo === l.valor) continue;
      const a1 = JSON.stringify(l.valor).length, d1 = JSON.stringify(novo).length;
      antesM += a1; depoisM += d1; arqM += achados.size; trocM++;
      if (!GRAVAR) continue;
      backup.itens[modulo][l.chave] = l.valor;
      await cli.query("begin");
      await cli.query("select pg_advisory_xact_lock(hashtext($1))", ["estado_item:" + modulo]);
      for (const [id, a] of achados) {
        await cli.query("insert into sorelly.anexo_modulo (id, modulo, nome, mime, url, tamanho, por) values ($1, $2, $3, $4, $5, $6, 'migracao-arquivos') on conflict (id) do nothing",
          [id, modulo, id + "." + EXT[a.mime], a.mime, a.url, a.tamanho]);
      }
      const u = await cli.query(`update sorelly.estado_item set valor = $3::jsonb, seq = nextval('sorelly.estado_item_seq'), atualizado_por = 'migracao-arquivos', atualizado_em = now()
        where modulo = $1 and chave = $2 and valor = $4::jsonb`, [modulo, l.chave, JSON.stringify(novo), JSON.stringify(l.valor)]);
      if (u.rowCount === 1) await cli.query("commit"); else { await cli.query("rollback"); pulou++; delete backup.itens[modulo][l.chave]; }
      if (trocM % 100 === 0) salvarBackup();
    }
    salvarBackup();
    totalAntes += antesM; totalDepois += depoisM; totalArquivos += arqM;
    console.log(`${modulo.padEnd(4)} ${String(arqM).padStart(4)} arquivo(s) em ${String(trocM).padStart(4)} item(ns): ${mb(antesM)} → ${mb(depoisM)}${pulou ? ` (${pulou} mudaram no meio: rode de novo)` : ""}`);
  }
  console.log(`\nTotal: ${totalArquivos} arquivo(s); módulos ${mb(totalAntes)} → ${mb(totalDepois)}. ${GRAVAR ? "GRAVADO." : "Nada gravado (simulação). Para gravar: npm run migrar-arquivos -- --gravar"}`);
} catch (e) {
  await cli.query("rollback").catch(() => {});
  console.error("Erro:", e.message); process.exitCode = 1;
} finally {
  await cli.end();
}
