// MIGRAÇÃO: tira os arquivos (data URL) de dentro dos módulos que já estão no banco (30/11/2026, docs/PERFORMANCE.md).
// Desde 30/11/2026 o servidor faz isso sozinho em toda gravação nova (src/server/arquivos-modulo.js). Este script faz o mesmo com o que já estava gravado
// (aci ~21 MB, pag ~13 MB, pf, mel, mod, nav): o arquivo vai para sorelly.anexo_modulo e o módulo fica com o link /api/arquivo/ar_<hash>.<ext>.
//
// Uso:
//   npm run migrar-arquivos              → SÓ MOSTRA o que faria (nada é gravado)
//   npm run migrar-arquivos -- --gravar  → grava (um módulo por vez, numa transação com o módulo travado; a tela recebe as chaves trocadas pela leitura por diferença)
// Antes de gravar em produção: o deploy com src/server/arquivos-modulo.js e src/apps/montagem/lib/arquivo.js já precisa estar no ar (as telas novas leem os dois formatos).
import pg from "pg";
import { MODULOS_ARQUIVO_FORA, extrairArquivos } from "../src/server/arquivos-modulo.js";

const GRAVAR = process.argv.includes("--gravar");
if (!process.env.DATABASE_URL) { console.error("Falta DATABASE_URL (.env)."); process.exit(1); }
const cli = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: true } });
const mb = (n) => (n / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" };

await cli.connect();
let totalAntes = 0, totalDepois = 0, totalArquivos = 0;
try {
  for (const modulo of MODULOS_ARQUIVO_FORA) {
    await cli.query("begin");
    const r = await cli.query("select conteudo, versao from sorelly.estado_modulo where modulo = $1 for update", [modulo]);
    if (!r.rowCount) { await cli.query("rollback"); continue; }
    const conteudo = r.rows[0].conteudo || {}, achados = new Map(), trocadas = {};
    Object.keys(conteudo).forEach((k) => { const v = extrairArquivos(conteudo[k], achados); if (v !== conteudo[k]) trocadas[k] = v; });
    const antes = JSON.stringify(conteudo).length, depois = JSON.stringify(Object.assign({}, conteudo, trocadas)).length;
    totalAntes += antes; totalDepois += depois; totalArquivos += achados.size;
    console.log(`${modulo.padEnd(4)} ${String(achados.size).padStart(4)} arquivo(s) em ${String(Object.keys(trocadas).length).padStart(4)} chave(s): ${mb(antes)} → ${mb(depois)}`);
    if (!GRAVAR || !Object.keys(trocadas).length) { await cli.query("rollback"); continue; }
    for (const [id, a] of achados) {
      await cli.query("insert into sorelly.anexo_modulo (id, modulo, nome, mime, url, tamanho, por) values ($1, $2, $3, $4, $5, $6, 'migracao-arquivos') on conflict (id) do nothing",
        [id, modulo, id + "." + EXT[a.mime], a.mime, a.url, a.tamanho]);
    }
    const u = await cli.query("update sorelly.estado_modulo set conteudo = conteudo || $2::jsonb, versao = versao + 1, atualizado_por = 'migracao-arquivos', atualizado_em = now() where modulo = $1 returning versao", [modulo, JSON.stringify(trocadas)]);
    const marca = {}; Object.keys(trocadas).forEach((k) => { marca[k] = "[arquivos movidos para anexo_modulo]"; });
    await cli.query("insert into sorelly.estado_modulo_log (modulo, versao, tipo, dados, por) values ($1, $2, 'arquivos', $3::jsonb, 'migracao-arquivos')", [modulo, u.rows[0].versao, JSON.stringify(marca)]);
    await cli.query("commit");
  }
  console.log(`\nTotal: ${totalArquivos} arquivo(s); módulos ${mb(totalAntes)} → ${mb(totalDepois)}. ${GRAVAR ? "GRAVADO." : "Nada gravado (simulação). Para gravar: npm run migrar-arquivos -- --gravar"}`);
} catch (e) {
  await cli.query("rollback").catch(() => {});
  console.error("Erro:", e.message); process.exitCode = 1;
} finally {
  await cli.end();
}
