// LINK EXTERNO DA NEGOCIAÇÃO (Marcus, 08/12/2026; piloto Pontual/Valdir). Página PÚBLICA, sem login: /n/<código>.
// Mostra UMA negociação (data de pagamento de um fornecedor): fornecedor, período, A pagar, Pago, Falta e os pagamentos (Data, Conta, Valor, Comprovante, Situação).
// O fornecedor confirma o recebimento ou informa divergência (com observação) em cada pagamento. A resposta fica no módulo "pfx" e aparece no Admin
// (Conferência de pagamentos), ligada ao pagamento. NADA muda sozinho nos valores, nas confirmações internas nem nas regras financeiras.
// Segurança: código aleatório de 32 letras (crypto), um por negociação, desativável (o código desativado não abre mais); a página só lê a negociação do código
// (o comprovante só abre se o Pix for dela); não mostra nome de revendedora nem nada de outros fornecedores. Limite de envios por endereço.
// Atualizado: a página é montada na hora, a cada abertura, com os Pix de agora. A resposta guarda a impressão do pagamento (valor + comprovante):
// mudou depois da confirmação = "confirme de novo". As respostas ficam por negociação (chave), não por código: link novo não perde as anteriores.
import { randomBytes } from "node:crypto";
import { consulta } from "@/server/db";
import { gravarModulo } from "@/server/estado-modulo";
import { overlayDe, sobrepor } from "@/server/decisoes-3110";
import { arquivoDoPix } from "@/server/acerto-link";
import { brl, dbr } from "@/apps/montagem/domain/pf";
import { cicloDaChave, fpLinha, fxLiberado, linhasPixCiclo, respAtual, sitExterna, SIT_EXTERNA } from "@/apps/montagem/domain/pf-negociacao";

const MOD = "pfx";
const CODIGO_OK = /^[A-Za-z0-9_-]{32}$/;
const CHAVE_OK = /^\d{1,6}\|\d{4}-\d{2}-\d{2}$/;
export const podeFx = (eu) => !!eu && (eu.perfil === "ADMIN" || (Array.isArray(eu.setores) && eu.setores.includes("financeiro")));
const erro = (m, s) => Object.assign(new Error(m), { statusCode: s || 400 });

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
const ativoDaChave = (fx, chave) => { const k = Object.keys(fx).find((x) => x.startsWith("lk_") && fx[x] && fx[x].chave === chave && !fx[x].revogado); return k ? Object.assign({ codigo: k.slice(3) }, fx[k]) : null; };

// a negociação do código, montada agora (null = código inexistente ou desativado)
async function negociacao(codigo) {
  const fx = await lerModulo(MOD), lk = linkDe(fx, codigo);
  if (!lk || lk.revogado) return null;
  const pf = await lerModulo("pf"), ci = pf && pf.lancamentos ? cicloDaChave(pf, lk.chave) : null;
  if (!ci) return null;
  const resp = fx["rs_" + lk.chave] || null;
  const linhas = linhasPixCiclo(pf, ci.cd, await pixUnificados()).filter((x) => !(x.l && x.l.retirado)).map((x) => {
    const fp = fpLinha(x), r = respAtual(resp, x.id), ls = x.uniLancs || [x.l];
    return { id: x.id, data: x.l ? dbr(x.l.data) : "—", conta: (x.l && x.l.conta) || "—", valor: x.valor, comp: ls.find((l) => l && (l.arqKey || l.arqData)) || null, lancs: ls, fp, r, sit: sitExterna(r, fp) };
  });
  const info = [];
  if (ci.cd.mq > 0.005) info.push({ conta: "Desconto Maquininha Banho" + (ci.cd.mqRef ? " · " + ci.cd.mqRef : ""), valor: ci.cd.mq });
  (ci.cd.saldoVeio || []).forEach((x) => info.push({ conta: "Saldo transferido de " + dbr(x.chave.split("|")[1]).slice(0, 5), valor: x.valor }));
  return { lk, ci, linhas, info, resp };
}

// ── Admin (Conferência de pagamentos) ──
export async function listarFx() {
  const fx = await lerModulo(MOD), links = [], resp = {};
  Object.keys(fx).forEach((k) => { if (k.startsWith("lk_")) links.push(Object.assign({ codigo: k.slice(3) }, fx[k])); else if (k.startsWith("rs_")) resp[k.slice(3)] = fx[k]; });
  return { links, resp };
}
export async function criarLink(eu, chave) {
  chave = String(chave || "");
  if (!CHAVE_OK.test(chave)) throw erro("Negociação inválida.");
  const pf = await lerModulo("pf"), ci = cicloDaChave(pf, chave);
  if (!ci) throw erro("Negociação não encontrada.");
  if (!fxLiberado(ci.f)) throw erro("O link externo está liberado só para a Pontual (piloto).");
  const fx = await lerModulo(MOD), ja = ativoDaChave(fx, chave);
  if (ja) return ja;
  const codigo = randomBytes(24).toString("base64url"), novo = { chave, forn: ci.f.nome, criado: new Date().toISOString(), por: (eu && (eu.nome || eu.id)) || "" };
  await gravarModulo(MOD, { ["lk_" + codigo]: novo }, "chaves", "link externo: " + novo.por);
  return Object.assign({ codigo }, novo);
}
export async function revogarLink(eu, codigo) {
  if (!CODIGO_OK.test(String(codigo || ""))) throw erro("Link inválido.");
  const k = "lk_" + codigo, por = (eu && (eu.nome || eu.id)) || "";
  await gravarModulo(MOD, {}, "chaves", "link externo: " + por, (g, n) => { if (g[k] && !g[k].revogado) n[k] = Object.assign({}, g[k], { revogado: { em: new Date().toISOString(), por } }); return n; });
  return true;
}

// ── fornecedor (página pública) ──
const G = globalThis;
export function limiteFx(chave, max = 40) {
  const mapa = (G.__sorellyFx = G.__sorellyFx || new Map()), agora = Date.now();
  const lista = (mapa.get(chave) || []).filter((t) => agora - t < 3600 * 1000);
  if (lista.length >= max) return false;
  lista.push(agora); mapa.set(chave, lista);
  if (mapa.size > 2000) mapa.clear();
  return true;
}
export async function responder(codigo, b) {
  const n = await negociacao(codigo);
  if (!n) throw erro("Link não encontrado ou desativado.");
  const x = n.linhas.find((y) => y.id === String((b && b.linha) || ""));
  if (!x) throw erro("Pagamento não encontrado nesta negociação.");
  const acao = b && b.acao === "ok" ? "ok" : b && b.acao === "div" ? "div" : "";
  if (!acao) throw erro("Escolha confirmar ou informar divergência.");
  const obs = String((b && b.obs) || "").replace(/\s+/g, " ").trim().slice(0, 500);
  if (acao === "div" && obs.length < 3) throw erro("Escreva o que está diferente.");
  if (acao === "ok" && x.sit === "ok") return true;   // já confirmado com o mesmo valor e comprovante: nada a gravar
  const k = "rs_" + n.lk.chave, item = { acao, obs, ts: new Date().toISOString(), fp: x.fp, valor: x.valor };
  await gravarModulo(MOD, {}, "chaves", "fornecedor: " + n.ci.f.nome, (g, novo) => {
    const at = g[k] || {}, lin = Object.assign({}, at.pags);
    lin[x.id] = (lin[x.id] || []).concat([item]).slice(-20);   // histórico curto por pagamento: a última vale
    novo[k] = { chave: n.lk.chave, forn: n.ci.f.nome, pags: lin };
    return novo;
  });
  return true;
}
export async function comprovanteFx(codigo, id) {
  const n = await negociacao(codigo); if (!n) return null;
  const l = n.linhas.reduce((a, x) => a || x.lancs.find((z) => z && String(z.id) === String(id)), null);
  return l ? arquivoDoPix(l) : null;
}

// ── HTML ──
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const COR_SIT = { ok: "#4ADE80", div: "#FACC15", alterado: "#FACC15", aguardando: "#FFFFFF" };
const CSS = `*{box-sizing:border-box}body{margin:0;background:#0f1729;color:#fff;font:11px/1.4 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;padding:14px}
.w{max-width:980px;margin:auto}.t{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;font-size:13px;font-weight:700;margin:4px 0 10px;text-align:center}
.t small{font-size:11px;font-weight:400}.m{font-size:11px;color:#FACC15;font-weight:600}.x{overflow-x:auto}
table{border-collapse:collapse;width:100%;margin-bottom:12px}th{background:#1F3358;font-weight:700;height:24px;padding:0 6px;border:1px solid rgba(255,255,255,.35);white-space:nowrap}
td{background:rgba(31,51,88,.38);height:24px;padding:2px 6px;border:1px solid rgba(255,255,255,.35);text-align:center;white-space:nowrap}tfoot td{background:#19263D;font-weight:700}
.v{color:#4ADE80}.r{color:#F87171}.b{display:inline-flex;align-items:center;height:18px;padding:0 7px;margin:1px 2px;border-radius:4px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.1);color:#fff;font:600 10px Inter,Arial,sans-serif;cursor:pointer;text-decoration:none}
.b.ok{border-color:#4ADE80;color:#4ADE80}.b.dv{border-color:#FACC15;color:#FACC15}.s{font-weight:600}
textarea{width:100%;min-height:54px;background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:4px;font:11px Inter,Arial,sans-serif;padding:5px}
.rod{text-align:center;font-size:10px;margin-top:6px}`;
const JS = `function fx(l,a,o){var b=document.querySelectorAll('button');b.forEach(function(x){x.disabled=true});fetch('/api/negociacao-externa/'+location.pathname.split('/')[2],{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({linha:l,acao:a,obs:o||''})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.erro||j.message||'Não foi possível enviar.');location.reload()})}).catch(function(e){alert(e.message);b.forEach(function(x){x.disabled=false})})}
function dv(l){var t=document.getElementById('d'+l);if(t){t.style.display=t.style.display==='none'?'':'none';var a=t.querySelector('textarea');if(a)a.focus()}}
function ev(l){var t=document.getElementById('d'+l),a=t&&t.querySelector('textarea');fx(l,'div',a?a.value:'')}`;

function pagina(n, codigo) {
  const { ci, linhas, info } = n, falta = ci.falta;
  const sitCel = (x) => {
    const id = esc(x.id), cor = COR_SIT[x.sit], obs = x.r && x.r.acao === "div" && x.sit === "div" ? " · " + esc(x.r.obs) : "";
    const quando = x.r && x.sit !== "alterado" ? " " + dbr(String(x.r.ts).slice(0, 10)).slice(0, 5) : "";
    const btOk = x.sit === "ok" ? "" : `<button class="b ok" data-l="${id}" onclick="fx(this.dataset.l,'ok')">Confirmar recebimento</button>`;
    return `<span class="s" style="color:${cor}">${esc(SIT_EXTERNA[x.sit])}${quando}${obs}</span> ${btOk}<button class="b dv" data-l="${id}" onclick="dv(this.dataset.l)">Informar divergência</button>`;
  };
  const comp = (x) => (x.comp ? `<a class="b" href="/n/${esc(codigo)}/c/${esc(x.comp.id)}" target="_blank" rel="noopener noreferrer">Comprovante</a>` : "—");
  const corpo = linhas.map((x) => `<tr><td>${esc(x.data)}</td><td>${esc(x.conta)}</td><td class="${x.valor < 0 ? "r" : "v"}">${esc(brl(x.valor))}</td><td>${comp(x)}</td><td>${sitCel(x)}</td></tr>` +
    `<tr id="d${esc(x.id)}" style="display:none"><td colspan="5"><textarea maxlength="500" placeholder="Escreva o que está diferente neste pagamento. A mensagem vai para o Financeiro da Sorelly."></textarea><button class="b dv" data-l="${esc(x.id)}" onclick="ev(this.dataset.l)">Enviar ao Financeiro</button><button class="b" data-l="${esc(x.id)}" onclick="dv(this.dataset.l)">Cancelar</button></td></tr>`).join("") +
    info.map((x) => `<tr><td>—</td><td>${esc(x.conta)}</td><td class="v">${esc(brl(x.valor))}</td><td>—</td><td>—</td></tr>`).join("");
  const soma = linhas.reduce((t, x) => t + (Number(x.valor) || 0), 0) + info.reduce((t, x) => t + x.valor, 0);
  const pend = linhas.filter((x) => x.sit !== "ok").length;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>${esc(ci.f.nome)} · Grupo Sorelly</title><style>${CSS}</style></head><body><div class="w">
<div class="t">Grupo Sorelly · ${esc(ci.f.nome)} <small>${ci.periodo ? "Período " + esc(ci.periodo) + " · " : ""}Vencimento ${esc(dbr(ci.cd.limite))}</small></div>
<div class="x"><table><thead><tr><th>Fornecedor</th><th>Período</th><th>A pagar</th><th>Pago</th><th>Falta pagar</th></tr></thead><tbody><tr><td>${esc(ci.f.nome)}</td><td>${esc(ci.periodo || "Mês")} · ${esc(dbr(ci.cd.limite))}</td><td>${esc(brl(ci.total))}</td><td class="v">${esc(brl(ci.pago))}</td><td class="${falta > 0.005 ? "r" : "v"}">${esc(brl(Math.abs(falta) < 0.005 ? 0 : Math.abs(falta)))}${falta < -0.005 ? " de crédito" : ""}</td></tr></tbody></table></div>
<div class="x"><table><thead><tr><th>Data</th><th>Conta</th><th>Valor</th><th>Comprovante</th><th>Situação</th></tr></thead><tbody>${corpo || '<tr><td colspan="5">Nenhum pagamento lançado.</td></tr>'}</tbody>
<tfoot><tr><td>Total</td><td>${linhas.length} pagamentos</td><td>${esc(brl(soma))}</td><td></td><td>${!linhas.length ? "—" : pend ? pend + " aguardando confirmação" : "Todos confirmados"}</td></tr></tfoot></table></div>
<div class="rod">Página atualizada em ${esc(new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }))}. Novos pagamentos aparecem aqui sozinhos.</div>
</div><script>${JS}</script></body></html>`;
}
export async function paginaFx(codigo) {
  const n = await negociacao(codigo);
  return n ? pagina(n, codigo) : null;
}
