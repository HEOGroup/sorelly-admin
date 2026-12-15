export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// COMPROVANTE DO ACERTO, GUARDADO NA HORA (15/12/2026, caso Thalita): o app da representante manda o arquivo assim que ela escolhe e recebe o link.
// O acerto e o rascunho levam só o link /api/arquivo/ar_... (o mesmo que a gravação do módulo pag já criava); nenhum pagamento muda aqui.
//   POST /api/representante/comprovante   {dados: "data:..."}                  -> {url}
//   POST /api/representante/comprovante   {key, parte (0..), total, pedaco}    -> {parcial:true} até o último pedaço; nele, {url}
// Repetir o mesmo envio é seguro: o id é o hash do conteúdo.
import { consulta } from "@/server/db";
import { corpo, erro, invalido, json, rota } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { chaveAnexoValida, garantirTabelaPartes, pedacoValido, urlAnexoValida } from "@/server/anexos";
import { ehLinkArquivo, extrairArquivos, gravarArquivos } from "@/server/arquivos-modulo";

const LIMITE = 5.8 * 1024 * 1024, MAX = 2;   // ~4 MB de arquivo, em até 2 pedaços

async function guardar(dados, eu) {
  if (!urlAnexoValida(dados)) throw invalido("o comprovante precisa ser foto ou PDF");
  if (dados.length > LIMITE) return erro("O comprovante passa de 4 MB. Envie um print.", 413);
  const achados = new Map(), url = extrairArquivos(dados, achados);
  await gravarArquivos(null, "pag", achados, String(eu.id));
  return json({ url: ehLinkArquivo(url) ? url : dados });   // arquivo minúsculo (menos de 4 KB) segue no próprio acerto, como na gravação do módulo
}

export const POST = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pag")) return erro("Você não tem acesso aos pagamentos.", 403);
  const b = await corpo(req, 4.4 * 1024 * 1024);
  if (b.pedaco === undefined) return guardar(b.dados, eu);
  if (!chaveAnexoValida(b.key) || !Number.isInteger(b.parte) || !Number.isInteger(b.total) || b.total < 2 || b.total > MAX || b.parte < 0 || b.parte >= b.total || !pedacoValido(b.pedaco)) throw invalido("pedaço do comprovante");
  const chave = eu.id + ":" + b.key;   // os pedaços de uma conta nunca se misturam com os de outra
  await garantirTabelaPartes();
  await consulta("insert into sorelly.anexo_parte (chave, parte, pedaco) values ($1, $2, $3) on conflict (chave, parte) do update set pedaco = excluded.pedaco", [chave, b.parte, b.pedaco]);
  const ps = (await consulta("select pedaco from sorelly.anexo_parte where chave = $1 order by parte", [chave])).rows;
  if (ps.length < b.total) return json({ parcial: true });
  const r = await guardar(ps.map((x) => x.pedaco).join(""), eu);
  await consulta("delete from sorelly.anexo_parte where chave = $1", [chave]);
  return r;
});
