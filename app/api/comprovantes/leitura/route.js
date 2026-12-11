export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Leitura de comprovantes por IA (05/12/2026). Só Financeiro e Diretoria. A IA só lê e recomenda: nada aqui confirma pagamento, troca conta ou valor.
//   GET  /api/comprovantes/leitura?arquivos=ar_x.jpg,ar_y.pdf   devolve o que já foi lido (cache), sem custo; diz se a IA está ligada
//   GET  /api/comprovantes/leitura?lote=1                       plano do lote (quantos faltam, estimativa de uso); NÃO chama a IA
//   POST /api/comprovantes/leitura  {lote:true, limite, confirmo:true}   lê os próximos do lote (só com a IA ligada)
//   POST /api/comprovantes/leitura  {arquivo, confirmo:true}    lê UM comprovante com a IA e guarda; só com COMPROVANTES_IA=1 no servidor
import { erro, json, rota, corpo } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { iaLigada, leiturasGuardadas, lerComprovante, lerLote, planejarLote, exportarLote, exportarLista, todasLeituras, VERSAO_LEITURA } from "@/server/comprovante-leitura";

export const GET = rota(async (req, { url, eu }) => {
  if (!podeModulo(eu, "pf")) return erro("Só o Financeiro e a Diretoria veem a leitura de comprovantes.", 403);
  if (url.searchParams.get("todas") === "1") return json({ iaLigada: iaLigada(), versao: VERSAO_LEITURA, ...(await todasLeituras()) });   // só o que já foi lido; sem custo
  if (url.searchParams.get("exportarLista") === "1") return json(await exportarLista("C:/Sorelly/lote-comprovantes/" + (url.searchParams.get("pasta") === "auditoria" ? "auditoria" : "pontual"), String(url.searchParams.get("arquivos") || "").split(",").map((x) => x.trim()).filter(Boolean)));   // só grava arquivos locais; não chama a IA (08/12/2026)
  if (url.searchParams.get("exportar") === "1") return json(await exportarLote("C:/Sorelly/lote-comprovantes"));   // só grava arquivos locais; não chama a IA
  if (url.searchParams.get("lote") === "1") { const p = await planejarLote(); delete p.arquivos; return json(p); }
  const lista = String(url.searchParams.get("arquivos") || "").split(",").map((x) => x.trim()).filter(Boolean);
  return json({ iaLigada: iaLigada(), versao: VERSAO_LEITURA, leituras: await leiturasGuardadas(lista) });
});

export const POST = rota(async (req, { eu }) => {
  if (!podeModulo(eu, "pf")) return erro("Só o Financeiro e a Diretoria podem pedir a leitura.", 403);
  const b = await corpo(req);
  if (b && b.lote === true) return json(await lerLote({ limite: b.limite, confirmo: b.confirmo === true, por: eu && (eu.nome || eu.id) }));
  return json(await lerComprovante(String((b && b.arquivo) || ""), { confirmo: b && b.confirmo === true, por: eu && (eu.nome || eu.id) }));
});
