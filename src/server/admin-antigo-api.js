// Ponte com o BACKEND do admin antigo (api.sorellyjoias.com.br/admin) para o que o app das revendedoras lê de lá (03/12/2026, pedido do Marketing pelo Leonardo):
// Mural de criativos (grupos de imagens), Mural de novidades e Notificações (envio na hora e agendamentos).
// O backend antigo continua fazendo o trabalho pesado (fotos no S3/CDN, agendamento no EventBridge da AWS, envio pela fila do app). Este servidor só repassa os pedidos,
// entrando lá com uma CONTA TÉCNICA do admin antigo (setor marketing). A tela nunca vê essa conta: o navegador fala só com /api/app-marketing.
// Variáveis (só no servidor): ADMIN_ANTIGO_API_LOGIN (e-mail ou usuário da conta técnica), ADMIN_ANTIGO_API_SENHA,
// ADMIN_ANTIGO_API_URL (padrão https://api.sorellyjoias.com.br/admin) e ADMIN_ANTIGO_ORIGEM (padrão https://admin.sorellyjoias.com.br, o endereço que o backend antigo aceita).

const URL_PADRAO = "https://api.sorellyjoias.com.br/admin";
const ORIGEM_PADRAO = "https://admin.sorellyjoias.com.br";
const VALIDADE_SESSAO = 6 * 60 * 60 * 1000;   // entra de novo a cada 6 h (ou antes, se o backend recusar a sessão)

const base = () => String(process.env.ADMIN_ANTIGO_API_URL || URL_PADRAO).replace(/\/$/, "");
const origem = () => String(process.env.ADMIN_ANTIGO_ORIGEM || ORIGEM_PADRAO).replace(/\/$/, "");
const falha = (msg, status = 502) => Object.assign(new Error(msg), { statusCode: status });

export const ponteLigada = () => !!(process.env.ADMIN_ANTIGO_API_LOGIN && process.env.ADMIN_ANTIGO_API_SENHA);

// sessão guardada por servidor (cada instância da Vercel entra uma vez e reaproveita)
const guarda = () => (globalThis.__sorellyAdminAntigo = globalThis.__sorellyAdminAntigo || { cookie: "", em: 0, entrando: null });

function cookiesDe(res) {
  const lista = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""];
  return lista.map((c) => String(c).split(";")[0].trim()).filter((c) => c && c.includes("=") && !/=$/.test(c)).join("; ");
}

async function entrar() {
  const login = String(process.env.ADMIN_ANTIGO_API_LOGIN || "").trim(), senha = String(process.env.ADMIN_ANTIGO_API_SENHA || "");
  if (!login || !senha) throw falha("A ligação com o admin antigo ainda não foi configurada (falta a conta técnica no servidor). Avise a Tecnologia.", 503);
  const porEmail = login.includes("@");
  const res = await fetch(base() + (porEmail ? "/auth/sign-in/email" : "/auth/sign-in/username"), {
    method: "POST",
    headers: { "content-type": "application/json", origin: origem() },
    body: JSON.stringify(porEmail ? { email: login, password: senha } : { username: login, password: senha }),
    cache: "no-store",
  });
  const cookie = cookiesDe(res);
  if (!res.ok || !cookie) throw falha("O admin antigo recusou a conta técnica (" + res.status + "). Confira o login e a senha no servidor.", 502);
  const g = guarda();
  g.cookie = cookie; g.em = Date.now();
  return cookie;
}

async function sessao(nova) {
  const g = guarda();
  if (!nova && g.cookie && Date.now() - g.em < VALIDADE_SESSAO) return g.cookie;
  if (!g.entrando) g.entrando = entrar().finally(() => { g.entrando = null; });
  return g.entrando;
}

// Chama o backend antigo. Devolve { status, corpo } (corpo já em JSON, ou null quando vazio). Sessão recusada (401) = entra de novo e tenta uma vez.
export async function chamarAntigo(metodo, caminho, corpo, query = "") {
  const fazer = async (cookie) => fetch(base() + caminho + (query || ""), {
    method: metodo,
    headers: Object.assign({ cookie, origin: origem() }, corpo !== undefined ? { "content-type": "application/json" } : {}),
    body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    cache: "no-store",
  });
  let res = await fazer(await sessao(false));
  if (res.status === 401) res = await fazer(await sessao(true));
  const texto = await res.text();
  let j = null;
  try { j = texto ? JSON.parse(texto) : null; } catch (e) { j = { error: texto.slice(0, 300) }; }
  return { status: res.status, corpo: j };
}
