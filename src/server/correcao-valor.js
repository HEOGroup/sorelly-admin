// CORREÇÃO DE VALOR DO PAGAMENTO, lado do SERVIDOR (Marcus, 05/12/2026). Regras e contas em apps/montagem/domain/correcao-valor.js (a mesma peça da tela).
// Dois caminhos, os dois só aqui (nenhuma gravação comum de tela consegue mudar valor ou histórico: ver protegerCorrecoes em gravarModulo):
//   MANUAL  = só a conta do Marcus (pessoaId 16, conferido no servidor). Exige motivo. Registra "Corrigido por Marcus Hess".
//   AUTOMÁTICO = só a IA autorizada: precisa de CORRECAO_AUTOMATICA_IA=1 no servidor (ou da simulação da 3110). Lê a leitura JÁ GUARDADA do comprovante (nunca um valor mandado pela tela).
// Nenhum dos dois confirma pagamento, mexe em venda, comissão, crédito ou cobrança. Auditoria permanente: chave ac_<pid> no módulo pag (a mesma fonte; guarda original, lido, novo, quem, quando, motivo e a sequência toda).
import { consulta } from "@/server/db";
import { gravarModulo } from "@/server/estado-modulo";
import { ativo as simulacao, overlayDe } from "@/server/decisoes-3110";
import { leiturasGuardadas, todasLeituras } from "@/server/comprovante-leitura";
import { opcoesConferirDoServidor } from "@/server/beneficiarios-pix";
import { aplicarCorrecao, avaliarAuto, achaLinha, cent, ehMarcus, montarAuditoria, NOME_MARCUS, NOME_IA } from "@/apps/montagem/domain/correcao-valor";

const falha = (msg, statusCode) => Object.assign(new Error(msg), { statusCode });
export const autoLigada = () => String(process.env.CORRECAO_AUTOMATICA_IA || "").trim() === "1" || simulacao("pag");
const arqDe = (p) => { const u = p && p.comprovante && p.comprovante.url; return /^\/api\/arquivo\/ar_/.test(u || "") ? String(u).split("/").pop() : ""; };

// lf_ e dp_ de um pagamento pelo código (pid), olhando o banco E as decisões da 3110
async function localizar(pid) {
  const p = String(pid || ""); if (!/^[A-Za-z0-9_-]{4,40}$/.test(p)) throw falha("Código de pagamento inválido.", 400);
  const r = await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and ((e.key like 'lf\\_%' and e.value @> $1::jsonb) or (e.key like 'dp\\_%' and e.value->>'pid' = $2))", [JSON.stringify({ linhas: [{ pid: p }] }), p]);
  const itens = {}; r.rows.forEach((x) => { itens[x.key] = x.value; });
  const ov = overlayDe("pag"); Object.keys(ov).forEach((k) => { const v = ov[k]; if (k.startsWith("lf_") && v && (v.linhas || []).some((l) => l && String(l.pid) === p)) itens[k] = v; else if (k.startsWith("dp_") && v && String(v.pid) === p) itens[k] = v; else if (k in itens && !v) delete itens[k]; });
  const lfKey = Object.keys(itens).find((k) => k.startsWith("lf_") && itens[k]), dpKey = Object.keys(itens).find((k) => k.startsWith("dp_") && itens[k]);
  return { pid: p, lfKey, lf: lfKey ? itens[lfKey] : null, dpKey, dp: dpKey ? itens[dpKey] : null };
}
// quantas partes de lançamentos usam o mesmo comprovante (Pix agrupado, repetido ou de duas revendedoras)
async function usosDoArquivo(url) {
  if (!url) return 0;
  const nome = String(url).split("/").pop();
  const r = await consulta("select e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'lf\\_%' and e.value::text like $1", ["%" + nome + "%"]);
  const vistos = {}; r.rows.forEach((x) => { if (x.value && x.value.id) vistos[x.value.id] = x.value; });
  const ov = overlayDe("pag"); Object.keys(ov).forEach((k) => { if (k.startsWith("lf_") && ov[k] && ov[k].id) vistos[ov[k].id] = ov[k]; });
  let n = 0; Object.values(vistos).forEach((lf) => (lf.linhas || []).forEach((l) => (l.partes || []).forEach((p) => { if (p && p.comprovante && p.comprovante.url === url) n++; })));
  return n;
}
async function gravar(c, r, por) {
  const chegou = { [c.lfKey]: r.lf };
  if (c.dpKey && r.dp) chegou[c.dpKey] = r.dp;
  chegou["ac_" + c.pid] = r.aud;
  const saida = { correcaoServidor: true }, antes = achaLinha(c.lf, c.pid), histAntes = (c.lf.linhas[antes].corr && c.lf.linhas[antes].corr.hist.length) || 0;
  // alteração concorrente: se o pagamento mudou entre a leitura e a gravação (IA e financeiro ao mesmo tempo), nada é gravado
  const ajustar = (guardado, novo) => {
    const g = guardado[c.lfKey], l = g && g.linhas && g.linhas[achaLinha(g, c.pid)];
    if (!l || cent(l.valor) !== r.de || ((l.corr && l.corr.hist.length) || 0) !== histAntes) throw falha("O pagamento mudou enquanto a correção era feita. Atualize a tela e tente de novo.", 409);
    return novo;
  };
  return gravarModulo("pag", chegou, "chaves", por, ajustar, saida);
}

export async function corrigirManual(eu, b) {
  if (!ehMarcus(eu)) throw falha("Só a conta do Marcus Hess edita o valor de um pagamento.", 403);
  const motivo = String((b && b.motivo) || "").trim() || "Corrigido pelo Marcus";   // 08/12/2026 (Marcus): sem exigir motivo; o histórico (quem, quando, de, para) é automático
  const para = b && b.valorCent != null ? Math.round(Number(b.valorCent)) : Math.round(Number(String(b && b.valor).replace(/\./g, "").replace(",", ".")) * 100);
  if (!(para > 0)) throw falha("Valor inválido.", 400);
  const c = await localizar(b && b.pid); if (!c.lf) throw falha("Pagamento não encontrado.", 404);
  const ix = achaLinha(c.lf, c.pid), p0 = (c.lf.linhas[ix].partes || [])[0], arq = arqDe(p0);
  let lido = null; if (arq) { const L = await leiturasGuardadas([arq]); const x = L[arq] && L[arq].leitura; if (x && x.legivel && Number(x.valor) > 0) lido = cent(x.valor); }
  const r = aplicarCorrecao(c.lf, c.dp, { pid: c.pid, paraCent: para, origem: "manual", por: NOME_MARCUS, motivo, lidoCent: lido, comp: arq });
  if (!r.ok) throw falha(r.erro, 422);
  if (r.igual) return { ok: true, igual: true };
  await gravar(c, r, String(eu.id));
  return { ok: true, pid: c.pid, de: r.de, para: r.para, itens: Object.assign({ [c.lfKey]: r.lf }, c.dpKey && r.dp ? { [c.dpKey]: r.dp } : {}) };
}

// pids = lista; sem lista, varre os pagamentos pendentes de representantes com comprovante já lido
export async function corrigirAuto(eu, b) {
  if (!autoLigada()) throw falha("A correção automática pela IA está desligada neste servidor (precisa da autorização da direção).", 403);
  let pids = Array.isArray(b && b.pids) ? b.pids.map(String).slice(0, 40) : null;
  if (!pids) {
    const r = await consulta("select e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'lf\\_%' and e.value->>'conferido' is distinct from 'true'");
    const ov = overlayDe("pag"), mapa = {}; r.rows.forEach((x) => { if (x.value && x.value.id) mapa[x.value.id] = x.value; }); Object.keys(ov).forEach((k) => { if (k.startsWith("lf_") && ov[k] && ov[k].id) mapa[ov[k].id] = ov[k]; });
    pids = []; Object.values(mapa).forEach((lf) => { if (lf.conferido) return; (lf.linhas || []).forEach((l) => { if (l && l.pid && l.tipo === "pagamento" && !l.isento && (l.partes || []).length === 1 && l.partes[0].comprovante && !l.partes[0].ok) pids.push(String(l.pid)); }); });
    pids = pids.slice(0, 200);
  }
  const todas = await todasLeituras(), vistos = {};
  Object.keys(todas.leituras).forEach((a) => { const t = todas.leituras[a] && todas.leituras[a].leitura && todas.leituras[a].leitura.txid; if (t) { const k = String(t).replace(/\s/g, ""); (vistos[k] = vistos[k] || []).push(a); } });
  const feitas = [], puladas = [];
  const opc = await opcoesConferirDoServidor().catch(() => undefined);   // 20/12/2026: beneficiários Pix e destinos do cadastro (a mesma regra da tela e do robô); sem leitura do cadastro vale só o legado
  for (const pid of pids) {
    try {
      const c = await localizar(pid); if (!c.lf) { puladas.push({ pid, motivo: "Pagamento não encontrado." }); continue; }
      const ix = achaLinha(c.lf, pid), p0 = (c.lf.linhas[ix].partes || [])[0], arq = arqDe(p0), url = p0 && p0.comprovante && p0.comprovante.url;
      const L = arq ? todas.leituras[arq] : null;
      const av = avaliarAuto({ lf: c.lf, pid, dp: c.dp, leitura: L && L.leitura, arq, grupoQtd: await usosDoArquivo(url), vistos, opc });
      if (!av.ok) { puladas.push({ pid, motivo: av.motivo }); continue; }
      const r = aplicarCorrecao(c.lf, c.dp, { pid, paraCent: av.paraCent, origem: "ia", por: NOME_IA, motivo: "Valor do comprovante diferente do informado; só o valor divergia.", lidoCent: av.lidoCent, comp: arq });
      if (!r.ok) { puladas.push({ pid, motivo: r.erro }); continue; }
      if (r.igual) { puladas.push({ pid, motivo: "Valor já confere." }); continue; }
      await gravar(c, r, "ia:" + String(eu && eu.id || ""));
      feitas.push({ pid, revendedora: c.lf.nome, de: r.de, para: r.para, itens: Object.assign({ [c.lfKey]: r.lf }, c.dpKey && r.dp ? { [c.dpKey]: r.dp } : {}) });
    } catch (e) { puladas.push({ pid, motivo: (e && e.message) || "erro" }); }
  }
  return { ok: true, feitas, puladas };
}

// refaz a auditoria (ac_<pid>) a partir do histórico da própria linha; não muda valor nem histórico. Idempotente.
export async function refazerAuditoria(eu, b) {
  if (!ehMarcus(eu) && !autoLigada()) throw falha("Sem permissão.", 403);
  const pids = Array.isArray(b && b.pids) ? b.pids.map(String).slice(0, 100) : [], feitas = [];
  for (const pid of pids) {
    const c = await localizar(pid); if (!c.lf) continue;
    const aud = montarAuditoria(c.lf, c.dp, pid); if (!aud) continue;
    await gravarModulo("pag", { ["ac_" + pid]: aud }, "chaves", "auditoria:" + String(eu.id), undefined, { correcaoServidor: true }); feitas.push(pid);
  }
  return { ok: true, feitas };
}
