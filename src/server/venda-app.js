// Venda do app da revendedora (só leitura). Saiu de app/api/representante/revendedoras/route.js em 02/12/2026, sem mudar o corpo,
// para que a Ficha da revendedora, o valor automático do kit (rota /api/media-kit) e o admin das representantes leiam a MESMA venda do app.
import { ler as lerApp } from "./representantes-app.js";   // GET no backend do app, com as autoridades do sistema (antivírus do Windows)

// VENDA DO APP DA REVENDEDORA, DO MÊS, EM TEMPO REAL (26/11/2026, Marcus: "o admin da representante precisa ler o app da revendedora para que venha sempre o valor exato que ela vendeu no mês").
// Fonte: ranking do mês do próprio app (GET /admin/resellers/ranking?period=month), que traz TODAS as revendedoras de uma vez (3.197 em cerca de 2 s). Ele não depende do interruptor
// "App da representante" (a rota /representantes/home-snapshots devolve 503 quando esse interruptor está desligado). Guardado 60 segundos, igual para todas as representantes. id do app = código da revendedora.
// Só leitura. Falhou, a lista segue sem a venda do app.
// 01/12/2026: virou RESERVA. Vale primeiro a venda do ciclo (vendasDoCiclo, abaixo); no dia 1 o mês zera e o cartão mostrava R$ 0,00 para quase todas.
export async function vendasDoApp() {
  const g = (globalThis.__sorellyVendaMes = globalThis.__sorellyVendaMes || { em: 0, p: null });
  if (g.p && Date.now() - g.em < 60000) return g.p;
  const p = (async () => {
    const mapa = new Map();
    for (let off = 0; off < 10000; off += 500) {
      const r = await lerApp("/admin/resellers/ranking?period=month&limit=500&offset=" + off);
      const d = (r && r.data) || [];
      d.forEach((x) => mapa.set(String(x.id).padStart(6, "0"), { venda: Number(x.total_vendido) || 0, pecas: Number(x.total_itens_vendidos) || 0, em: x.ultimo_pedido || null }));
      if (d.length < 500) break;
    }
    return mapa;
  })();
  g.p = p; g.em = Date.now();
  p.catch(() => { if (g.p === p) g.p = null; });
  return p;
}

// VENDA DO CICLO (01/12/2026): o mês do calendário zera no dia 1, mas a revendedora continua no mesmo kit. No dia 01/12 só 141 revendedoras tinham venda em dezembro,
// e 2.026 tinham venda no ciclo. O que vira o acerto é o "vendido" da tela inicial do app dela (venda desde o último acerto): /representantes/home-snapshots, por código
// da representante. Desde 26/11/2026 o app libera essa leitura para a chave do admin mesmo com o interruptor "App da representante" desligado. Guardado 60 segundos por código.
// Só leitura. Falhou, fica a venda do mês (vendasDoApp).
export async function vendasDoCiclo(codRep) {
  const g = (globalThis.__sorellyVendaCiclo = globalThis.__sorellyVendaCiclo || {});
  const c = g[codRep];
  if (c && Date.now() - c.em < 60000) return c.p;
  const p = (async () => {
    const mapa = new Map();
    for (let pg = 1; pg <= 20; pg++) {
      const r = await lerApp("/representantes/home-snapshots?representativeCod=" + encodeURIComponent(codRep) + "&incluirInativas=true&pageSize=200&page=" + pg);
      const d = (r && r.data) || [];
      // acerto = data do acerto que a revendedora e a representante veem no app (DevMaster ou pedido de nova data aprovado), em dia civil de São Paulo (01/12/2026)
      d.forEach((x) => mapa.set(String(x.userId).padStart(6, "0"), { venda: Number(x.totalSales) || 0, pecas: Number(x.piecesSold) || 0, em: x.lastSaleAt || x.updatedAt || null,
        acerto: x.settlementDate ? new Date(x.settlementDate).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) : null }));
      if (d.length < 200) break;
    }
    return mapa;
  })();
  g[codRep] = { em: Date.now(), p };
  p.catch(() => { if (g[codRep] && g[codRep].p === p) delete g[codRep]; });
  return p;
}

// Venda do app de várias revendedoras, juntada como no admin das representantes: a do mês (reserva) e, por cima, a do ciclo de cada código de representante dado.
// Devolve Map cod6 -> {venda, pecas, em, acerto} ou null quando as duas leituras falham.
export async function vendaAppMapa(codigosRep) {
  const [apps, ciclos] = await Promise.all([vendasDoApp().then((m) => [m], () => [null]), Promise.all((codigosRep || []).map((c) => vendasDoCiclo(c).catch(() => null)))]);
  return apps.some(Boolean) || ciclos.some(Boolean) ? new Map(apps.concat(ciclos).flatMap((m) => (m ? [...m.entries()] : []))) : null;
}
