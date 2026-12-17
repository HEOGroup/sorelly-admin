// 17. Grava a referência das semelhantes (só totais por tipo) na linha 'motorref' do banco, para o servidor publicado. Rodar depois do passo 10, quando quiser atualizar.
// Uso: node --env-file-if-exists=.env.local scripts/simulador-kits/17-referencia-no-banco.cjs caminho/referencia.json
const fs = require("fs"), path = require("path"); const { jiti, RAIZ } = require("./lib.cjs");
(async () => {
  const arq = process.argv[2] || path.join(RAIZ, "dados", "motor-kits", "referencia.local.json"), ref = JSON.parse(fs.readFileSync(arq, "utf8"));
  if (!ref.habitual || !ref.habitual.V || !ref.ciclos) throw new Error("Referência sem o padrão habitual: rode o passo 10 antes.");
  if (/"(cli|nome|id)"/.test(JSON.stringify(ref))) throw new Error("A referência não pode ter nome nem código.");
  const { consulta } = jiti(path.join(RAIZ, "src/server/db.js"));
  const r = await consulta("insert into sorelly.estado_modulo (modulo, conteudo, versao, atualizado_por) values ('motorref', $1::jsonb, 1, 'motor-kits') on conflict (modulo) do update set conteudo = excluded.conteudo, versao = sorelly.estado_modulo.versao + 1, atualizado_por = excluded.atualizado_por, atualizado_em = now() returning versao", [JSON.stringify({ ref })]);
  console.log("motorref gravada, versão", r.rows[0].versao, "|", ref.ciclos, "ciclos,", ref.habitual.kits, "kits"); process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
