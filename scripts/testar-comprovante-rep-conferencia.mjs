// COMPROVANTE DA REPRESENTANTE LEVA O PAGAMENTO PARA CONFERÊNCIA (Marcus, 07/12/2026).
// Pega pedidos REAIS já direcionados e sem comprovante e manda, pela MESMA função da tela da representante (gravarPagRep), o mesmo pedido com um comprovante.
// SEM EFEITO: SIMULACAO_ACERTOS=1 (gravação no banco termina em ROLLBACK) e o registro de decisões vai para um arquivo TEMPORÁRIO (não toca o da 3110). Não imprime chave nem CPF.
// Uso: node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/testar-comprovante-rep-conferencia.mjs
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
process.env.SIMULACAO_ACERTOS = "1";
const ARQ = path.join(os.tmpdir(), "teste-comp-rep-" + process.pid + ".json"); process.env.DECISOES_3110_ARQUIVO = ARQ;
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
import { createJiti } from "jiti";
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { consulta, pool } = await jiti.import("@/server/db");
const { gravarPagRep, kitsDaRep } = await jiti.import("@/server/rep-pag");
const { lerPrefixos } = await jiti.import("@/server/estado-itens");
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else falha++; console.log((c ? "  OK    " : "  FALHA ") + n + (x && !c ? " -> " + x : "")); };
const pag = (await consulta("select conteudo from sorelly.estado_modulo where modulo = 'pag'")).rows[0].conteudo;
const reps = ((await consulta("select conteudo->'config'->'representantes' as r from sorelly.estado_modulo where modulo = 'agend'")).rows[0] || {}).r || [];
const rpo = await lerPrefixos("rpo", ["k_", "kx_", "l_", "lx_"]);
const semComp = (d) => !(d.comprovante && d.comprovante.nome);
// Não há hoje pedido direcionado esperando comprovante. O ensaio parte de pedidos reais direcionados (conta definida, ainda sem OK) e, SÓ no arquivo temporário,
// tira o comprovante deles; o caso 2 ainda divide o pagamento em duas contas. É o estado "direcionado, esperando a representante".
const base = Object.keys(pag).filter((k) => k.startsWith("dp_r") && pag[k] && pag[k].origem === "rep" && pag[k].status === "direcionado" && pag[k].kitId && pag["lf_LFR_P" + pag[k].kitId])
  .map((k) => ({ k, d: pag[k], lf: pag["lf_LFR_P" + pag[k].kitId] })).filter((c) => (c.lf.linhas || []).some((l) => l.pid === c.d.pid && (l.partes || []).length === 1 && !l.partes[0].ok && l.partes[0].descricao));
const semArq = (c, dividir) => { const d = Object.assign({}, c.d); delete d.comprovante; delete d.comprovanteEm; return { k: c.k, d, lf: Object.assign({}, c.lf, { linhas: c.lf.linhas.map((l) => { if (l.pid !== c.d.pid) return l; const q = Object.assign({}, l.partes[0], { comprovante: null }); return Object.assign({}, l, { partes: dividir ? [Object.assign({}, q, { valor: Math.round(l.valor * 50) / 100 }), Object.assign({}, q, { valor: Math.round((l.valor - Math.round(l.valor * 50) / 100) * 100) / 100 })] : [q] }); }) }) }; };
const casos = base.slice(0, 2).map((c, i) => semArq(c, i === 1));
console.log("Pedidos reais direcionados sem comprovante: " + casos.length + " (" + casos.filter((c) => (c.lf.linhas.find((l) => l.pid === c.d.pid).partes || []).length > 1).length + " dividido(s) em mais de uma conta)");
if (!casos.length) { console.log("Nenhum caso real para o ensaio: parei."); process.exit(2); }
const dono = async (kit) => { for (const r of reps) { if (!r || !r.codigo) continue; const ks = await kitsDaRep([String(r.codigo)], rpo); if (ks[kit]) return r; } return null; };
let feitos = 0;
for (const c of casos.slice(0, 4)) {
  const r = await dono(c.d.kitId); if (!r) continue;
  fs.writeFileSync(ARQ, JSON.stringify({ versao: 0, overlay: { pag: { [c.k]: c.d, ["lf_LFR_P" + c.d.kitId]: c.lf } }, registro: [] }));   // estado de partida, só no arquivo temporário
  const comp = { nome: "ensaio-comprovante.png", url: "data:image/png;base64,AAAA" }, linhaAntes = c.lf.linhas.find((l) => l.pid === c.d.pid);
  const chaves = { [c.k]: Object.assign({}, c.d, { comprovante: comp }), ["lf_LFR_P" + c.d.kitId]: Object.assign({}, c.lf, { linhas: c.lf.linhas.map((l) => (l.pid === c.d.pid ? Object.assign({}, l, { partes: [{ descricao: "", valor: l.valor, comprovante: comp, ok: false }] }) : l)) }) };
  const t0 = Date.now(), res = await gravarPagRep(chaves, { repCod: String(r.codigo), repCods: [String(r.codigo)], nome: r.nome }, {});
  const ov = (() => { try { return JSON.parse(fs.readFileSync(ARQ, "utf8")).overlay.pag || {}; } catch { return {}; } })();
  const dN = ov[c.k] || res.devolver[c.k] || {}, lN = ov["lf_LFR_P" + c.d.kitId] || res.devolver["lf_LFR_P" + c.d.kitId] || {}, linN = (lN.linhas || []).find((l) => l.pid === c.d.pid) || {};
  const n = (linhaAntes.partes || []).length; feitos++;
  console.log("\nCaso " + feitos + ": pedido direcionado de R$ " + c.d.valor + " em " + n + " conta(s)");
  t("o pedido recebeu o comprovante e a hora de entrada em Conferência", !!(dN.comprovante && dN.comprovante.nome) && Number(dN.comprovanteEm) >= t0);
  t("continua direcionado, com a mesma conta, o mesmo valor e o mesmo número do acerto", dN.status === "direcionado" && JSON.stringify(dN.divisoes) === JSON.stringify(c.d.divisoes) && dN.valor === c.d.valor && (!c.d.numeroAcerto || dN.numeroAcerto === c.d.numeroAcerto), JSON.stringify({st:dN.status, div:JSON.stringify(dN.divisoes)===JSON.stringify(c.d.divisoes), v:[dN.valor,c.d.valor], n:[dN.numeroAcerto,c.d.numeroAcerto]}));
  t("todas as " + n + " parte(s) DESTE pagamento têm o comprovante; nenhuma foi confirmada", (linN.partes || []).length === n && linN.partes.every((p) => p.comprovante && p.comprovante.nome && !p.ok));
  t("as partes mantêm conta e valor", (linN.partes || []).every((p, i) => p.descricao === linhaAntes.partes[i].descricao && p.valor === linhaAntes.partes[i].valor));
  t("as outras linhas do acerto não mudaram", (lN.linhas || []).filter((l) => l.pid !== c.d.pid).every((l) => JSON.stringify(l) === JSON.stringify(c.lf.linhas.find((q) => q.pid === l.pid))));
}
try { fs.unlinkSync(ARQ); } catch { /* não existe */ }
const ainda = (await consulta("select (select count(*) from jsonb_each(conteudo) e where e.value->'comprovante'->>'nome' = 'ensaio-comprovante.png') n from sorelly.estado_modulo where modulo = 'pag'")).rows[0].n;
t("nada ficou no banco", Number(ainda) === 0);
console.log("\n" + ok + " ok, " + falha + " falha(s)"); await pool().end(); process.exit(falha ? 1 : 0);
