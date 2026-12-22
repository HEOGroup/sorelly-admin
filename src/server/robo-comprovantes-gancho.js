// GANCHO DA LEITURA IMEDIATA (Marcus, 20/12/2026): quando um comprovante é anexado ou substituído em um lançamento do módulo pag, a leitura começa na hora, em segundo plano.
// Só dispara se a gravação trouxe um arquivo que o lançamento guardado ainda não tinha. Nunca atrasa nem derruba a gravação. A leitura em si (e o custo) fica em robo-comprovantes.js (lerNovos).
const ARQ = /\/api\/arquivo\/(ar_[A-Za-z0-9_-]+(?:\.[A-Za-z0-9]+)?)/;
// 22/12/2026 (Lucas, acerto 1294): pagamento dividido também lê os outros comprovantes (extras): sem o valor deles não dá para saber de qual Pix é cada arquivo
const arqsDe = (lf) => { const out = new Set(); ((lf && lf.linhas) || []).forEach((l) => { const ps = (l && l.partes) || []; ps.forEach((p) => [p && p.comprovante].concat(ps.length > 1 ? (p && p.extras) || [] : []).forEach((c) => { const u = c && (c.url || c.key); const m = u && ARQ.exec(String(u)); if (m) out.add(m[1]); })); }); return out; };
/** arquivos que aparecem nos lançamentos que mudaram e não estavam no lançamento guardado */
export function arqsNovosDe(guardado, mudou) {
  const novos = new Set();
  Object.keys(mudou || {}).forEach((k) => { if (!/^lf_/.test(k)) return; const antes = arqsDe(guardado && guardado[k]); arqsDe(mudou[k]).forEach((a) => { if (!antes.has(a)) novos.add(a); }); });
  return [...novos];
}
// waitUntil da Vercel sem pacote: o contexto da requisição fica neste símbolo; fora da Vercel (3110, scripts) a leitura segue sem ele
const espera = (p) => { try { const c = globalThis[Symbol.for("@vercel/request-context")]; const f = c && c.get && c.get() && c.get().waitUntil; if (f) f(p); } catch (e) { /* sem contexto */ } };
export async function agendarLeituraImediata(arquivos, por) {
  if (!arquivos || !arquivos.length) return;
  if (String(process.env.SIMULACAO_ACERTOS || "").trim() === "1") return;   // 3110: nada de custo nem gravação
  let m; try { m = await import("./robo-comprovantes.js"); await m.enfileirar(arquivos); } catch (e) { console.warn("[leitura imediata] fila: " + ((e && e.message) || e)); return; }   // entra na fila ANTES de ler: se a leitura falhar, o agendador de 15 minutos retoma
  espera(m.lerNovos({ arquivos, por: "Leitura imediata (" + String(por || "").slice(0, 40) + ")" }).catch((e) => { console.warn("[leitura imediata] " + ((e && e.message) || e)); }));
}
