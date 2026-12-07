// Mede quantas vezes a ficha da revendedora (conta de representante) chama a DevMaster ao abrir a MESMA ficha várias vezes (07/12/2026, cache de vendas).
// Faz os mesmos passos de /api/representante/media-kit: carteira pela lista base, últimos acertos (banco), venda do app e janela do histórico.
// Só leitura: nada grava (não dispara a carga das vendas). Não imprime endereço, chave nem código de revendedora.
// Rodar na raiz do projeto com node_modules e .env.local: node scripts/medir-consultas-ficha.mjs [vezes]
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
try { process.loadEnvFile(path.join(raiz, ".env.local")); } catch { console.log("Sem .env.local: o teste precisa do banco."); process.exit(1); }
const hostDe = (u) => { try { return new URL(u).host; } catch { return ""; } };
const DM = new Set([hostDe(process.env.DEVMASTER_API_URL || ""), hostDe(process.env.DEVMASTER_API_URL_V2 || "")].filter(Boolean));
const APP = hostDe(process.env.MOBILE_API_URL || "");
const conta = { devmaster: 0, app: 0, outro: 0 };
const fetch0 = globalThis.fetch;
globalThis.fetch = (u, o) => { const h = hostDe(typeof u === "string" ? u : u && u.url); if (DM.has(h)) conta.devmaster++; else if (h && h === APP) conta.app++; else conta.outro++; return fetch0(u, o); };

const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": raiz + "/src" }, interopDefault: true });
const { listaRevendedorasBase } = await jiti.import("@/server/revendedoras");
const { ultimasVendasDeClientes, historicoMedia } = await jiti.import("@/server/vendas-brinde");
const { vendaAppMapa } = await jiti.import("@/server/venda-app");
const cod6 = (c) => String(c).padStart(6, "0");

const vezes = Math.max(2, Number(process.argv[2]) || 5);
let alvo = null, primeira = null, ok = 0, bad = 0;
const t = (n, c, x) => { if (c) { ok++; console.log("  OK   " + n); } else { bad++; console.log("  FALHA " + n + (x !== undefined ? " -> " + JSON.stringify(x) : "")); } };
console.log("Abrindo a mesma ficha " + vezes + " vezes (mesmo caminho da rota da representante):");
for (let i = 1; i <= vezes; i++) {
  const antes = { ...conta }, t0 = Date.now();
  const base = await listaRevendedorasBase();
  if (!alvo) {
    alvo = (base.itens || []).find((x) => (x.conds || []).some((c) => c.vd && c.d));
    if (!alvo) { console.log("Nenhuma revendedora com condicional aberta na lista base."); process.exit(1); }
  }
  const vd = alvo.conds.find((c) => c.vd && c.d).vd, cod = String(alvo.cod).replace(/\D/g, "");
  const dela = (base.itens || []).some((x) => cod6(String(x.cod).replace(/\D/g, "")) === cod6(cod) && (x.conds || []).some((c) => c.vd === vd && c.d));
  const [u, app, hist] = await Promise.all([ultimasVendasDeClientes([cod, cod6(cod)], 4), vendaAppMapa([vd]).catch(() => null), historicoMedia()]);
  const l = (u[cod6(cod)] && u[cod6(cod)].length ? u[cod6(cod)] : u[cod]) || [];
  const resumo = JSON.stringify(l.map((x) => [x.d, x.v]));
  if (!primeira) primeira = resumo;
  const dm = conta.devmaster - antes.devmaster, ap = conta.app - antes.app;
  console.log("  " + i + "ª abertura: DevMaster " + dm + " · app " + ap + " · " + (Date.now() - t0) + " ms · carteira " + (dela ? "ok" : "não") + " · acertos " + l.length + (hist && hist.desde ? " · histórico desde " + hist.desde : ""));
  if (i === 1) t("1ª abertura: nenhuma chamada à DevMaster (carteira e vendas vêm do banco)", dm === 0, dm);
  else t(i + "ª abertura: nenhuma chamada à DevMaster e no máximo 0 ao app (guardado 60 s)", dm === 0 && ap === 0, { dm, ap });
  t(i + "ª abertura: mesmo histórico da 1ª", resumo === primeira);
}
console.log("\nTotal: DevMaster " + conta.devmaster + " · app " + conta.app + " · " + ok + " OK, " + bad + " falha(s)");
process.exit(bad ? 1 : 0);
