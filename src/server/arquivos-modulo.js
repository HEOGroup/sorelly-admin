// ARQUIVOS FORA DO JSON DOS MÓDULOS (30/11/2026, docs/PERFORMANCE.md).
// Comprovantes, assinaturas, PDFs e fotos ficavam como data URL (base64) DENTRO do módulo: o aci chegou a 21 MB e o pag a 13 MB, e cada leitura e
// gravação carregava tudo de novo. Agora, ao gravar os módulos de ARQUIVO_FORA, todo data URL de imagem/PDF maior que 4 KB vai para a tabela
// sorelly.anexo_modulo (a mesma do romaneio, lib/anexo.js) e o módulo guarda só o link /api/arquivo/ar_<hash>.<ext>.
//   - id = hash do conteúdo: o mesmo arquivo enviado de novo vira o mesmo link (não duplica).
//   - o link abre com o cookie de sessão (httpOnly, só para /api/arquivo), então <img src>, <a href> e window.open funcionam como antes.
//   - quem lê arquivo na tela usa src/apps/montagem/lib/arquivo.js, que aceita os dois formatos (dados antigos continuam em data URL até a migração).
import crypto from "node:crypto";
import { consulta } from "./db.js";
import { garantirTabelaAnexo } from "./anexos.js";

// 17/12/2026: lst entrou (assinaturas das entregas de renovação dentro de "kits", ~29 MB). rpo e rpf (uma linha por chave) extraem em estado-itens.js.
export const MODULOS_ARQUIVO_FORA = ["aci", "pag", "pf", "mel", "mod", "nav", "lst"];
const MINIMO = 4096;
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" };
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", pdf: "application/pdf" };
const DATA = /^data:(image\/(?:jpeg|png|webp|gif)|application\/pdf);base64,[A-Za-z0-9+/=]+$/;
const LINK = /^\/api\/arquivo\/(ar_[a-f0-9]{32})\.(jpg|png|webp|gif|pdf)$/;
export const COOKIE_SESSAO = "sorelly_sessao";

export const ehLinkArquivo = (u) => typeof u === "string" && LINK.test(u);
export const idDoLink = (u) => { const m = LINK.exec(String(u || "")); return m ? { id: m[1], ext: m[2], mime: MIME[m[2]] } : null; };

// troca os data URLs grandes por links; `achados` (Map id → {mime, url, tamanho}) recebe os arquivos novos.
// Devolve o MESMO objeto quando nada mudou (quem chama compara por identidade).
export function extrairArquivos(v, achados) {
  if (typeof v === "string") {
    if (v.length < MINIMO || !v.startsWith("data:") || !DATA.test(v)) return v;
    const mime = v.slice(5, v.indexOf(";")), id = "ar_" + crypto.createHash("sha256").update(v).digest("hex").slice(0, 32);
    if (!achados.has(id)) achados.set(id, { mime, url: v, tamanho: v.length });
    return "/api/arquivo/" + id + "." + EXT[mime];
  }
  if (Array.isArray(v)) { let mudou = false; const o = v.map((x) => { const y = extrairArquivos(x, achados); if (y !== x) mudou = true; return y; }); return mudou ? o : v; }
  if (v && typeof v === "object") { let mudou = false; const o = {}; Object.keys(v).forEach((k) => { const y = extrairArquivos(v[k], achados); if (y !== v[k]) mudou = true; o[k] = y; }); return mudou ? o : v; }
  return v;
}

// grava os arquivos achados (na mesma transação de quem chama, se `cliente` vier). Arquivo que já existe fica como está.
export async function gravarArquivos(cliente, modulo, achados, por) {
  if (!achados.size) return;
  await garantirTabelaAnexo();
  const q = cliente ? (t, p) => cliente.query(t, p) : consulta;
  for (const [id, a] of achados) {
    await q("insert into sorelly.anexo_modulo (id, modulo, nome, mime, url, tamanho, por) values ($1, $2, $3, $4, $5, $6, $7) on conflict (id) do nothing",
      [id, modulo, id + "." + EXT[a.mime], a.mime, a.url, a.tamanho, por || null]);
  }
}

// bytes de um arquivo guardado (data URL antigo OU link novo): {mime, bytes} ou null. Usado pelas páginas públicas (link do acerto).
export async function bytesDoArquivo(u) {
  const s = String(u || "");
  const m = /^data:([^;,]+);base64,(.*)$/.exec(s);
  if (m) return { mime: m[1], bytes: Buffer.from(m[2], "base64") };
  const l = idDoLink(s); if (!l) return null;
  const r = await consulta("select mime, url, modulo from sorelly.anexo_modulo where id = $1", [l.id]);
  const a = r.rows[0]; if (!a) return null;
  const d = /^data:([^;,]+);base64,(.*)$/.exec(a.url || ""); if (!d) return null;
  return { mime: a.mime || d[1], bytes: Buffer.from(d[2], "base64"), modulo: a.modulo };
}

// cookie de sessão só para abrir arquivos (o resto do sistema segue com o token no cabeçalho Authorization)
export function comCookieSessao(resposta, token, req) {
  if (!token || !resposta || !resposta.headers) return resposta;
  const seguro = String((req && req.url) || "").startsWith("https:") ? "; Secure" : "";
  resposta.headers.append("set-cookie", COOKIE_SESSAO + "=" + token + "; Path=/api/arquivo; HttpOnly; SameSite=Lax; Max-Age=2592000" + seguro);
  return resposta;
}
export function tokenDoCookie(req) {
  const c = req.headers.get("cookie") || "";
  const m = new RegExp("(?:^|;\\s*)" + COOKIE_SESSAO + "=([^;]+)").exec(c);
  return m ? decodeURIComponent(m[1]) : "";
}
