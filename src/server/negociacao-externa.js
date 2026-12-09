// CONFERÊNCIA DE PAGAMENTOS DO FORNECEDOR (Marcus, 08/12/2026; piloto Pontual/Valdir): /n/<código>, com LOGIN do fornecedor.
// Mostra UMA negociação (data de pagamento de um fornecedor): fornecedor, período, vencimento, A pagar, Pago, Falta e os pagamentos (Data, Conta, Valor, Comprovante, Situação).
// O fornecedor CONFIRMA cada pagamento e, no botão "Divergências", marca Valor errado e/ou Conta errada (desmarcável). A resposta fica no módulo "pfx" e aparece
// no Admin (Conferência de pagamentos), ligada ao pagamento. NADA muda sozinho nos valores, nas contas, nas confirmações internas nem nas regras financeiras.
// Segurança: link por negociação (código aleatório de 32 letras, desativável) E login do fornecedor. A conta do fornecedor (pfx.us_<usuário>) guarda só o hash
// scrypt da senha e o fornecedor dela; a sessão é um cookie HttpOnly assinado com o hash (troca de senha derruba as sessões). A conta só abre negociação
// do PRÓPRIO fornecedor; não existe no login do Admin, então nenhuma rota interna aceita. Sem nome de revendedora; limite de tentativas e de envios por endereço.
// Atualizado: a página é montada a cada abertura. Confirmação guarda a impressão do pagamento (valor + comprovante): mudou depois = "Confirmar" de novo.
// As respostas ficam por negociação (chave), não por código: link novo não perde as anteriores.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { consulta } from "@/server/db";
import { gravarModulo } from "@/server/estado-modulo";
import { overlayDe, sobrepor } from "@/server/decisoes-3110";
import { arquivoDoPix } from "@/server/acerto-link";
import { brl, dbr } from "@/apps/montagem/domain/pf";
import { cicloDaChave, parcelasDaJanela, confDe, fpLinha, fxLiberado, linhasPixCiclo, respAtual, TIPOS_DIV } from "@/apps/montagem/domain/pf-negociacao";

const MOD = "pfx";
const CODIGO_OK = /^[A-Za-z0-9_-]{32}$/;
const CHAVE_OK = /^\d{1,6}\|\d{4}-\d{2}-\d{2}$/;
const USUARIO_OK = /^[a-z0-9._-]{3,40}$/;
const COOKIE = "fx_s", DIAS_SESSAO = 30;
// VALIDADE DO LINK (Marcus, 08/12/2026): 72 horas desde a geração, conferida no servidor em toda leitura (página, login, resposta e comprovante). Abrir não renova.
const VALIDADE_MS = 72 * 3600 * 1000, MSG_EXPIROU = "Link expirado. Solicite um novo acesso à Sorelly.";
const expiraDe = (lk) => lk.expira || new Date(Date.parse(lk.criado) + VALIDADE_MS).toISOString();   // link antigo, sem a data: conta 72 horas da criação
const vencido = (lk) => !(Date.parse(expiraDe(lk)) > Date.now());
export const podeFx = (eu) => !!eu && (eu.perfil === "ADMIN" || (Array.isArray(eu.setores) && eu.setores.includes("financeiro")));
const erro = (m) => Object.assign(new Error(m), { statusCode: 400 });

async function lerModulo(modulo) {
  const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = $1", [modulo]);
  return sobrepor(modulo, (r.rowCount && r.rows[0].conteudo) || {});   // 3110: decisões locais por cima (nada grava no banco)
}
// Pix do Direcionar unificados (dp_<id>.uni): a negociação mostra a soma numa linha só, igual ao Admin
async function pixUnificados() {
  const r = await consulta("select e.key, e.value->'uni' as uni from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'dp\\_%' and e.value ? 'uni'");
  const mapa = {}; r.rows.forEach((x) => { mapa[x.key] = x.uni; });
  const ov = overlayDe("pag"); Object.keys(ov).forEach((k) => { if (k.startsWith("dp_") && ov[k] && ov[k].uni) mapa[k] = ov[k].uni; });
  return Object.keys(mapa).map((k) => ({ id: k.slice(3), uni: mapa[k] }));
}
const linkDe = (fx, codigo) => (CODIGO_OK.test(String(codigo || "")) ? fx["lk_" + codigo] || null : null);
const fornDaChave = (chave) => String(chave || "").split("|")[0];

// ── conta e sessão do fornecedor ──
const hashSenha = (senha, sal) => scryptSync(String(senha), sal, 32).toString("hex");
// cria ou troca a senha (scripts/fx-conta.mjs; a senha chega por variável de ambiente, nunca no código nem no log)
export async function criarConta(usuario, senha, fornId, por) {
  usuario = String(usuario || "").toLowerCase();
  if (!USUARIO_OK.test(usuario) || String(senha || "").length < 8 || !/^\d{1,6}$/.test(String(fornId))) throw erro("Usuário, senha (8 letras ou mais) ou fornecedor inválido.");
  const sal = randomBytes(16).toString("hex");
  await gravarModulo(MOD, { ["us_" + usuario]: { fornId: String(fornId), sal, hash: hashSenha(senha, sal), criado: new Date().toISOString(), ativo: true } }, "chaves", "conta do fornecedor: " + (por || ""));
  return true;
}
const assinar = (conta, corpo) => createHmac("sha256", conta.hash).update(corpo).digest("base64url");
function lerCookie(cab) { const m = new RegExp("(?:^|;\\s*)" + COOKIE + "=([^;]+)").exec(String(cab || "")); return m ? m[1] : ""; }
// conta da sessão, só se for do fornecedor desta negociação
function contaDaSessao(fx, cab, chave) {
  const v = lerCookie(cab), i = v.lastIndexOf("."); if (i < 1) return null;
  let p; try { p = JSON.parse(Buffer.from(v.slice(0, i), "base64url").toString("utf8")); } catch { return null; }
  const conta = p && USUARIO_OK.test(String(p.u || "")) ? fx["us_" + p.u] : null;
  if (!conta || !conta.ativo || !(p.exp > Date.now()) || conta.fornId !== fornDaChave(chave)) return null;
  const a = Buffer.from(assinar(conta, v.slice(0, i))), b = Buffer.from(v.slice(i + 1));
  return a.length === b.length && timingSafeEqual(a, b) ? Object.assign({ usuario: p.u }, conta) : null;
}
export async function entrar(codigo, b, https) {
  const fx = await lerModulo(MOD), lk = linkDe(fx, codigo);
  if (!lk || lk.revogado) throw erro("Link não encontrado ou desativado.");
  if (vencido(lk)) throw erro(MSG_EXPIROU);
  const usuario = String((b && b.usuario) || "").trim().toLowerCase(), conta = USUARIO_OK.test(usuario) ? fx["us_" + usuario] : null;
  const ok = !!conta && conta.ativo && (() => { const a = Buffer.from(hashSenha((b && b.senha) || "", conta.sal), "hex"), h = Buffer.from(conta.hash, "hex"); return a.length === h.length && timingSafeEqual(a, h); })();
  if (!ok || conta.fornId !== fornDaChave(lk.chave)) throw erro("Usuário ou senha incorretos.");
  const corpo = Buffer.from(JSON.stringify({ u: usuario, exp: Date.now() + DIAS_SESSAO * 864e5 })).toString("base64url");
  return COOKIE + "=" + corpo + "." + assinar(conta, corpo) + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" + DIAS_SESSAO * 86400 + (https ? "; Secure" : "");
}

// a negociação do código, montada agora (null = código inexistente ou desativado); conta = sessão válida do fornecedor dela (ou null)
async function negociacao(codigo, cab) {
  const fx = await lerModulo(MOD), lk = linkDe(fx, codigo);
  if (!lk || lk.revogado) return null;
  if (vencido(lk)) return { lk, expirado: true };   // vencido: nada abre, nem com sessão aberta
  const conta = contaDaSessao(fx, cab, lk.chave);
  if (!conta) return { lk, conta: null };
  const pf = await lerModulo("pf"), ci = pf && pf.lancamentos ? cicloDaChave(pf, lk.chave) : null;
  if (!ci) return null;
  const resp = fx["rs_" + lk.chave] || null;
  const linhas = linhasPixCiclo(pf, ci.cd, await pixUnificados()).filter((x) => !(x.l && x.l.retirado)).map((x) => {
    const fp = fpLinha(x), r = respAtual(resp, x.id), ls = x.uniLancs || [x.l];
    return { id: x.id, data: x.l ? dbr(x.l.data) : "—", conta: (x.l && x.l.conta) || "—", valor: x.valor, comp: ls.find((l) => l && (l.arqKey || l.arqData)) || null, lancs: ls, fp, r, conf: confDe(r, fp), tipos: (r && r.tipos) || [] };
  });
  const info = [];
  if (ci.cd.mq > 0.005) info.push({ conta: "Desconto Maquininha Banho" + (ci.cd.mqRef ? " · " + ci.cd.mqRef : ""), valor: ci.cd.mq });
  (ci.cd.saldoVeio || []).forEach((x) => info.push({ conta: "Saldo transferido de " + dbr(x.chave.split("|")[1]).slice(0, 5), valor: x.valor }));
  return { lk, conta, ci, linhas, info, resp, pf };
}

// ── Admin (Conferência de pagamentos) ──
export async function listarFx() {
  const fx = await lerModulo(MOD), links = [], resp = {};
  Object.keys(fx).forEach((k) => { if (k.startsWith("lk_")) links.push(Object.assign({ codigo: k.slice(3) }, fx[k], { expira: expiraDe(fx[k]) })); else if (k.startsWith("rs_")) resp[k.slice(3)] = fx[k]; });   // contas (us_) nunca saem
  return { links, resp };
}
export async function criarLink(eu, chave) {
  chave = String(chave || "");
  if (!CHAVE_OK.test(chave)) throw erro("Negociação inválida.");
  const pf = await lerModulo("pf"), ci = cicloDaChave(pf, chave);
  if (!ci) throw erro("Negociação não encontrada.");
  if (!fxLiberado(ci.f)) throw erro("O link externo está liberado só para a Pontual (piloto).");
  const criado = new Date(), por = (eu && (eu.nome || eu.id)) || "", codigo = randomBytes(24).toString("base64url");
  const novo = { chave, forn: ci.f.nome, criado: criado.toISOString(), expira: new Date(criado.getTime() + VALIDADE_MS).toISOString(), por };
  // gerar um link novo invalida o anterior da mesma negociação (as respostas ficam: são da negociação, não do link)
  await gravarModulo(MOD, {}, "chaves", "link externo: " + por, (g, n) => {
    Object.keys(g).forEach((k) => { if (k.startsWith("lk_") && g[k] && g[k].chave === chave && !g[k].revogado) n[k] = Object.assign({}, g[k], { revogado: { em: novo.criado, por, motivo: "novo link" } }); });
    n["lk_" + codigo] = novo; return n;
  });
  return Object.assign({ codigo }, novo);
}
export async function revogarLink(eu, codigo) {
  if (!CODIGO_OK.test(String(codigo || ""))) throw erro("Link inválido.");
  const k = "lk_" + codigo, por = (eu && (eu.nome || eu.id)) || "";
  await gravarModulo(MOD, {}, "chaves", "link externo: " + por, (g, n) => { if (g[k] && !g[k].revogado) n[k] = Object.assign({}, g[k], { revogado: { em: new Date().toISOString(), por } }); return n; });
  return true;
}

// ── fornecedor (com login) ──
const G = globalThis;
export function limiteFx(chave, max = 60) {
  const mapa = (G.__sorellyFx = G.__sorellyFx || new Map()), agora = Date.now();
  const lista = (mapa.get(chave) || []).filter((t) => agora - t < 3600 * 1000);
  if (lista.length >= max) return false;
  lista.push(agora); mapa.set(chave, lista);
  if (mapa.size > 2000) mapa.clear();
  return true;
}
// acao "ok" = confirmar; acao "div" com tipos = marcações de divergência (lista inteira: [] desmarca tudo)
export async function responder(codigo, b, cab) {
  const n = await negociacao(codigo, cab);
  if (!n) throw erro("Link não encontrado ou desativado.");
  if (n.expirado) throw erro(MSG_EXPIROU);
  if (!n.conta) throw erro("Entre com o seu usuário e senha.");
  const x = n.linhas.find((y) => y.id === String((b && b.linha) || ""));
  if (!x) throw erro("Pagamento não encontrado nesta negociação.");
  const at = x.r || { conf: false, tipos: [] }, ts = new Date().toISOString();
  let novo;
  if (b && b.acao === "ok") { if (x.conf === "ok") return true; novo = Object.assign({}, at, { conf: true, fpConf: x.fp, ts, por: n.conta.usuario }); }
  else if (b && b.acao === "desfaz") { if (!at.conf) return true; novo = Object.assign({}, at, { conf: false, fpConf: "", ts, por: n.conta.usuario }); }   // clicar em Confirmado desconfirma (Marcus, 08/12/2026)
  else if (b && b.acao === "div" && Array.isArray(b.tipos)) novo = Object.assign({}, at, { tipos: Object.keys(TIPOS_DIV).filter((t) => b.tipos.includes(t)), ts, por: n.conta.usuario });
  else throw erro("Ação inválida.");
  delete novo.acao; delete novo.obs;
  const k = "rs_" + n.lk.chave;
  await gravarModulo(MOD, {}, "chaves", "fornecedor: " + n.conta.usuario, (g, nv) => {
    const atual = g[k] || {}, pags = Object.assign({}, atual.pags);
    pags[x.id] = (pags[x.id] || []).concat([novo]).slice(-20);   // histórico curto por pagamento: o último vale
    nv[k] = { chave: n.lk.chave, forn: n.ci.f.nome, pags };
    return nv;
  });
  return true;
}
export async function comprovanteFx(codigo, id, cab) {
  const n = await negociacao(codigo, cab); if (!n || n.expirado || !n.conta) return null;
  const l = n.linhas.reduce((a, x) => a || x.lancs.find((z) => z && String(z.id) === String(id)), null);
  return l ? arquivoDoPix(l) : null;
}

// ── HTML ──
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const CSS = `*{box-sizing:border-box}body{margin:0;background:#0f1729;color:#fff;font:11px/1.4 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;padding:14px}
.w{max-width:1280px;margin:auto}.g{display:grid;grid-template-columns:65fr 35fr;gap:10px;align-items:start}.g>div{min-width:0}.g .p table{min-width:0}@media(max-width:820px){.g{grid-template-columns:1fr}}
.mv{position:fixed;inset:0;z-index:9;background:rgba(5,10,20,.88);display:none;flex-direction:column}.mv.on{display:flex}.mv .bar{display:flex;justify-content:flex-end;gap:6px;padding:8px}.mv .bar .b{height:26px;font-size:12px}.mv .cx{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:0 8px 8px}.mv img{max-width:100%;max-height:100%;object-fit:contain}.mv iframe{width:100%;height:100%;border:0;background:#fff}.topo{display:flex;align-items:center;justify-content:center;gap:10px;margin:2px 0 12px}.topo img{height:26px}.topo b{font-size:13px}.x{overflow-x:auto}
table{border-collapse:collapse;width:100%;min-width:560px;table-layout:fixed;margin-bottom:10px}th{background:#1F3358;font-weight:700;height:24px;padding:0 6px;border:1px solid rgba(255,255,255,.35);text-align:center}
td{background:rgba(31,51,88,.38);height:26px;padding:2px 6px;border:1px solid rgba(255,255,255,.35);text-align:center;overflow-wrap:anywhere}tfoot td{background:#19263D;font-weight:700}
.v{color:#4ADE80}.r{color:#F87171}.am{color:#FACC15;font-weight:600}td.mk{background:rgba(250,204,21,.16);color:#FACC15;font-weight:600}
.b{display:inline-flex;align-items:center;justify-content:center;height:18px;padding:0 10px;margin:2px 3px;border-radius:4px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.1);color:#fff;font:600 10px Inter,Arial,sans-serif;cursor:pointer;text-decoration:none}
.b.ok{border-color:#4ADE80;color:#4ADE80}.b.az{background:#2563EB;border-color:#2563EB;color:#fff}.b.dv{border-color:#FACC15;color:#FACC15}.b.on{background:#FACC15;color:#0f1729;border-color:#FACC15}.c{text-align:center;margin:4px 0 8px}
.lg{max-width:300px;margin:12vh auto 0;text-align:center}.lg img{height:44px;margin-bottom:10px}.lg b{display:block;font-size:13px;margin-bottom:14px}.lg input{display:block;width:100%;height:28px;margin:0 0 8px;padding:0 8px;border-radius:4px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.1);color:#fff;font:12px Inter,Arial,sans-serif}
.lg .b{width:100%;height:28px;margin:4px 0 0;font-size:12px}.er{color:#F87171;min-height:16px;margin-top:8px}`;
const cabecalho = (titulo) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>${esc(titulo)}</title><style>${CSS}</style></head><body>`;
const API = "'/api/negociacao-externa/'+location.pathname.split('/')[2]";

export function paginaLogin() {
  return cabecalho("Conferência de pagamentos · Sorelly") + `<form class="lg" onsubmit="return en(event)"><img src="/logo-sorelly.png" alt="Sorelly"><b>Conferência de pagamentos</b>
<input id="u" autocomplete="username" placeholder="Usuário" autocapitalize="none" required><input id="s" type="password" autocomplete="current-password" placeholder="Senha" required>
<button class="b ok" type="submit">Entrar</button><div class="er" id="er"></div></form>
<script>function en(ev){ev.preventDefault();var er=document.getElementById('er');er.textContent='';fetch(${API},{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({acao:'entrar',usuario:document.getElementById('u').value,senha:document.getElementById('s').value})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.erro||'Não foi possível entrar.');location.reload()})}).catch(function(e){er.textContent=e.message});return false}</script></body></html>`;
}

function pagina(n, codigo) {
  const { ci, linhas, info } = n, falta = ci.falta;
  const marca = (x, t) => (x.tipos.includes(t) ? ` class="mk" title="${esc(TIPOS_DIV[t])}"` : "");
  const sit = (x) => {
    const tg = x.tipos.length ? `<div class="am">${x.tipos.map((t) => esc(TIPOS_DIV[t])).join(" · ")}</div>` : "";
    const conf = x.conf === "ok" ? `<button class="b az" data-l="${esc(x.id)}" title="Clique para desconfirmar" onclick="fx(this.dataset.l,'desfaz')">Confirmado</button>` : `<button class="b ok" data-l="${esc(x.id)}" onclick="fx(this.dataset.l,'ok')">Confirmar</button>`;
    const div = Object.keys(TIPOS_DIV).map((t) => `<button class="b dv${x.tipos.includes(t) ? " on" : ""}" data-l="${esc(x.id)}" data-t="${t}" onclick="mk(this)">${esc(TIPOS_DIV[t])}</button>`).join("");
    return `<div class="so">${conf}${tg}</div><div class="sd" style="display:none">${div}</div>`;
  };
  const comp = (x) => (x.comp ? `<button class="b" data-u="/n/${esc(codigo)}/c/${esc(x.comp.id)}" onclick="vc(this)">Comprovante</button>` : "—");   // abre na própria página (Marcus, 08/12/2026)
  const tiposDe = (x) => esc(JSON.stringify(x.tipos));
  const corpo = linhas.map((x) => `<tr data-l="${esc(x.id)}" data-tipos="${tiposDe(x)}"><td>${esc(x.data)}</td><td${marca(x, "conta")}>${esc(x.conta)}</td><td${marca(x, "valor") || ` class="${x.valor < 0 ? "r" : "v"}"`}>${esc(brl(x.valor))}</td><td>${comp(x)}</td><td>${sit(x)}</td></tr>`).join("") +
    info.map((x) => `<tr><td>—</td><td>${esc(x.conta)}</td><td class="v">${esc(brl(x.valor))}</td><td>—</td><td>—</td></tr>`).join("");
  const soma = linhas.reduce((t, x) => t + (Number(x.valor) || 0), 0) + info.reduce((t, x) => t + x.valor, 0), nConf = linhas.filter((x) => x.conf === "ok").length;
  const parc = parcelasDaJanela(n.pf, ci.cd.chave), totParc = parc.reduce((t, x) => t + (Number(x.valor) || 0), 0);
  const blocoParc = `<div class="x p"><table><colgroup><col style="width:40%"><col style="width:18%"><col style="width:20%"><col style="width:22%"></colgroup><thead><tr><th>Pedido</th><th>Parcela</th><th>Vencimento</th><th>Valor</th></tr></thead><tbody>${parc.map((x) => `<tr><td>${esc(x.ped)}</td><td>${esc(x.parc)}</td><td>${esc(dbr(x.venc))}</td><td>${esc(brl(x.valor))}</td></tr>`).join("") || "<tr><td colspan=\"4\">Nenhuma parcela.</td></tr>"}</tbody><tfoot><tr><td>Total</td><td>${parc.length} parcelas</td><td></td><td>${esc(brl(totParc))}</td></tr></tfoot></table></div>`;
  const COLS = `<colgroup><col style="width:13%"><col style="width:31%"><col style="width:16%"><col style="width:16%"><col style="width:24%"></colgroup>`;
  return cabecalho("Conferência de pagamentos · Sorelly") + `<div class="w"><div class="topo"><img src="/logo-sorelly.png" alt="Sorelly"><b>Conferência de pagamentos</b></div>
<div class="x"><table>${COLS}<thead><tr><th>Fornecedor</th><th>Período</th><th>A pagar</th><th>Pago</th><th>Falta pagar</th></tr></thead><tbody><tr><td>${esc(ci.f.nome)}</td><td>${esc(ci.periodo || "Mês")}</td><td>${esc(brl(ci.total))}</td><td class="v">${esc(brl(ci.pago))}</td><td class="${falta > 0.005 ? "r" : "v"}">${esc(brl(Math.abs(falta) < 0.005 ? 0 : Math.abs(falta)))}${falta < -0.005 ? " de crédito" : ""}</td></tr></tbody></table></div>
<div class="g"><div><div class="x"><table>${COLS}<thead><tr><th>Data</th><th>Conta</th><th>Valor</th><th>Comprovante</th><th>Situação</th></tr></thead><tbody>${corpo || '<tr><td colspan="5">Nenhum pagamento lançado.</td></tr>'}</tbody>
<tfoot><tr><td>Total</td><td>${linhas.length} pagamentos</td><td>${esc(brl(soma))}</td><td></td><td>${linhas.length ? nConf + " confirmados" : "—"}</td></tr></tfoot></table></div>
${linhas.length ? `<div class="c"><button class="b dv" id="bd" onclick="md()">Divergências</button></div>` : ""}</div>${blocoParc}</div></div>
<div class="mv" id="mv" onclick="if(event.target===this)fc()"><div class="bar"><a class="b" id="mb" download>Baixar</a><button class="b" onclick="fc()" aria-label="Fechar">✕</button></div><div class="cx" id="mc"></div></div>
<script>function fx(l,a,t){document.querySelectorAll('button').forEach(function(x){x.disabled=true});return fetch(${API},{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({linha:l,acao:a,tipos:t})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.erro||'Não foi possível salvar.');location.reload()})}).catch(function(e){alert(e.message);document.querySelectorAll('button').forEach(function(x){x.disabled=false})})}
function md(on){var a=on===undefined?location.hash!=='#div':on;location.hash=a?'div':'';document.querySelectorAll('.sd').forEach(function(x){x.style.display=a?'':'none'});document.querySelectorAll('.so').forEach(function(x){x.style.display=a?'none':''});document.getElementById('bd').textContent=a?'Concluir divergências':'Divergências'}
function mk(b){var tr=b.closest('tr'),t=JSON.parse(tr.dataset.tipos||'[]'),k=b.dataset.t;t=t.indexOf(k)>=0?t.filter(function(x){return x!==k}):t.concat([k]);fx(tr.dataset.l,'div',t)}
if(location.hash==='#div'&&document.getElementById('bd'))md(true)
var mu=null;function vc(b){var m=document.getElementById('mv'),c=document.getElementById('mc');c.textContent='Abrindo…';m.classList.add('on');fetch(b.dataset.u).then(function(r){if(!r.ok)throw new Error('Comprovante indisponível.');return r.blob()}).then(function(x){if(mu)URL.revokeObjectURL(mu);mu=URL.createObjectURL(x);var pdf=/pdf/.test(x.type),el=document.createElement(pdf?'iframe':'img');el.src=mu;el.alt='Comprovante';c.textContent='';c.appendChild(el);var a=document.getElementById('mb');a.href=mu;a.download='comprovante'+(pdf?'.pdf':/png/.test(x.type)?'.png':'.jpg')}).catch(function(e){c.textContent=e.message})}
function fc(){document.getElementById('mv').classList.remove('on');document.getElementById('mc').textContent=''}
document.addEventListener('keydown',function(e){if(e.key==='Escape')fc()})</script></body></html>`;
}
// HTML da página: null = link inexistente ou desativado; sem sessão = tela de login
export async function paginaFx(codigo, cab) {
  const n = await negociacao(codigo, cab);
  if (!n) return null;
  if (n.expirado) return { expirado: MSG_EXPIROU };
  return n.conta ? pagina(n, codigo) : paginaLogin();
}
