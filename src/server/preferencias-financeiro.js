// Preferências › Listagem: Venda App, Comissão e Acerto de cada revendedora (só leitura, 04/12/2026, Marcus).
// Fonte única: o "snapshot da home" do app da revendedora (GET /representantes/home-snapshots, o mesmo cartão que ela e a representante veem), lido UMA vez por representante
// (200 revendedoras por página), nunca uma chamada por revendedora. Campos do snapshot (docs/app-sorelly/API-LEITURA.md):
//   totalSales = vendido no ciclo · commissionAmount = comissão da REVENDEDORA no ciclo · settlementValue = valor do acerto do ciclo · settlementDate = data do acerto.
// Nada é calculado aqui: cada valor é o do app. Revendedora que o app não devolveu fica FORA do mapa (a tela mostra "—"); valor zero do app vem como 0 (a tela mostra R$ 0,00).
// Guardado 5 minutos na memória do servidor. Falha de uma representante não derruba as outras: conta em `falhas`.
import { ler } from "./representantes-app.js";

const G = globalThis;
const VALE = 5 * 60 * 1000;
const num = (v) => { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const dia = (d) => (d ? new Date(d).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) : null);

async function emLotes(lista, n, fn) {
  const saida = new Array(lista.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length) { const k = i++; saida[k] = await fn(lista[k]); } }));
  return saida;
}

async function lerRepresentante(cod) {
  const itens = {};
  for (let pg = 1; pg <= 20; pg++) {
    const r = await ler("/representantes/home-snapshots?representativeCod=" + encodeURIComponent(cod) + "&incluirInativas=true&pageSize=200&page=" + pg);
    const d = (r && r.data) || [];
    d.forEach((x) => { itens[String(x.userId).padStart(6, "0")] = { v: num(x.totalSales), c: num(x.commissionAmount), a: num(x.settlementValue), d: dia(x.settlementDate) }; });
    if (d.length < 200) break;
  }
  return itens;
}

// {em, lidas, falhas, itens:{cod6:{v, c, a, d}}}
export async function financeiroPreferencias() {
  const g = (G.__sorellyPrefFin = G.__sorellyPrefFin || {});
  if (g.p && Date.now() - g.em < VALE) return g.p;
  const p = (async () => {
    const cad = await ler("/admin/representantes");
    const reps = (Array.isArray(cad && cad.data) ? cad.data : []).map((r) => String(r.cod)).filter(Boolean);
    let falhas = 0;
    const partes = await emLotes(reps, 5, async (cod) => { try { return await lerRepresentante(cod); } catch { falhas++; return null; } });
    const itens = Object.assign({}, ...partes.filter(Boolean));
    return { em: Date.now(), lidas: reps.length - falhas, falhas, itens };
  })();
  g.p = p; g.em = Date.now();
  p.catch(() => { if (g.p === p) g.p = null; });
  return p;
}
