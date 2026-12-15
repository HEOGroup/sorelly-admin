export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Marketing › Mural de criativos, Mural de novidades e Notificações do app (03/12/2026): repassa ao backend do admin antigo, que é quem o app das revendedoras lê.
// Só os caminhos abaixo passam (nada mais do admin antigo fica aberto por aqui). Acesso: módulo "mk" (setor Marketing e Diretoria). Ponte em src/server/admin-antigo-api.js.
//   /api/app-marketing/marketing/groups...          Mural de criativos (grupos e imagens)
//   /api/app-marketing/admin/novidades...           Mural de novidades (e /:id/modal: modal na tela inicial do app, 14/12/2026)
//   /api/app-marketing/notificacoes/...             envios, agendamentos e público (revendedoras)
import { chamarAntigo } from "@/server/admin-antigo-api";
import { corpo, erro, json, rota } from "@/server/http";
import { podeModulo } from "@/server/permissoes";

const ID = "[A-Za-z0-9_-]{1,64}";
const PERMITIDOS = [
  new RegExp(`^marketing/groups(/${ID}(/images(/presign|/finalize|/${ID})?)?)?$`),
  new RegExp(`^admin/novidades(/${ID}(/cover/presign|/modal)?)?$`),
  new RegExp(`^notificacoes/(envios|agendamentos)(/${ID}(/cancelar|/reenviar)?)?$`),
  /^notificacoes\/[a-z-]{1,40}$/,   // público e listas auxiliares (ex.: revendedoras, destinos do app)
];

// mensagem do backend antigo em português para a tela
function mensagem(status, j) {
  const m = j && (j.error || j.message);
  if (status === 401 || status === 403) return "A conta técnica do admin antigo não tem acesso ao Marketing. Avise a Tecnologia.";
  if (status === 404) return m && m !== "Not Found" ? m : "Não encontrado no admin antigo.";
  if (status >= 500) return "O admin antigo não respondeu. Tente de novo em instantes.";
  return m || ("Erro " + status + " no admin antigo.");
}

const repassar = (metodo) => rota(async (req, { eu, params, url }) => {
  if (!podeModulo(eu, "mk")) return erro("Você não tem acesso ao Marketing.", 403);
  const caminho = (params.caminho || []).join("/");
  if (!PERMITIDOS.some((r) => r.test(caminho))) return erro("Caminho não permitido.", 404);
  const dados = metodo === "GET" || metodo === "DELETE" ? undefined : await corpo(req, 512 * 1024).catch(() => ({}));
  try {
    const r = await chamarAntigo(metodo, "/" + caminho, dados, url.search);
    if (r.status >= 200 && r.status < 300) return json(r.corpo ?? { ok: true }, 200);
    return erro(mensagem(r.status, r.corpo), r.status === 401 || r.status === 403 ? 502 : r.status >= 500 ? 502 : r.status);
  } catch (e) {
    if (e && e.statusCode) return erro(e.message, e.statusCode);
    throw e;
  }
});

export const GET = repassar("GET");
export const POST = repassar("POST");
export const PUT = repassar("PUT");
export const PATCH = repassar("PATCH");
export const DELETE = repassar("DELETE");
