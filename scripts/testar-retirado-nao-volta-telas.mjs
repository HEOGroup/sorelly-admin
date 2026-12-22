// Negociações (pf) · RETIRADO NÃO VOLTA, com duas telas de verdade (22/12/2026, Lucas, acerto 1260). Dados INVENTADOS, sem banco real.
// Usa o cliente (lib/sync-modulos.js + reducer) e a rota /api/estado de verdade, com rede e relógio virtuais (scripts/lib/arnes-sync-pix.mjs).
//   node scripts/testar-retirado-nao-volta-telas.mjs
import { banco, semear, semearCadastro, semearModulo, criarConta, abrirAparelho, avancar, agora, servidor } from "./lib/arnes-sync-pix.mjs";
semear(7); let ok = 0, falha = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  ok    " + n); } else { falha++; console.log("  FALHA " + n + (x === undefined ? "" : "  → " + JSON.stringify(x))); } };
semearCadastro();
const lan = (id, forn, valor, origem) => ({ id, fornId: forn, valor, origemPix: origem, conferido: false, retirado: false, data: "2026-12-22", mes: "2026-12", limite: "2026-12-21", chave: forn + "|2026-12-21", conta: "—", revendedora: "Cliente " + id, arqNome: "", arqData: "", arqTipo: "" });
semearModulo("pf", { fornecedores: [{ id: 41, nome: "Fornecedor Um", ativo: true }, { id: 44, nome: "Fornecedor Dois", ativo: true }], pedidos: [], mqPassadas: [], lancamentos: [lan(9001, 41, 100, "aa#0"), lan(9002, 44, 169.52, "bb#0"), lan(9003, 41, 55.48, "bb#1")] }, 1);
const conta2 = await criarConta({ setores: ["financeiro"], nome: "Financeiro Dois" });
const abrir = (nome, login) => abrirAparelho({ nome, login, modulos: ["cp", "sc", "px", "pf", "pag"] });
const noBanco = () => banco.modulos.pf.conteudo.lancamentos, ids = (l) => l.filter((x) => x.id >= 9000).map((x) => x.id).join();
const lanTela = (T) => T.s.pf.lancamentos;
const muda = (T, fn) => T.d({ type: "SYNC_MODULO", chave: "pf", conteudo: { lancamentos: fn(JSON.parse(JSON.stringify(lanTela(T)))) } });   // a tela passa a ter esta lista (o que o reducer faria)
{
  t("os três lançamentos estão no banco", ids(noBanco()) === "9001,9002,9003", ids(noBanco()));
  const B = await abrir("tela B", conta2); await avancar(4000); t("a tela B viu os três", ids(lanTela(B)) === "9001,9002,9003", ids(lanTela(B)));
  // a direção retira 9002 e 9003 direto no banco (como a correção das 08:50); a tela B ainda não sabe
  const m = banco.modulos.pf; m.conteudo.lancamentos = m.conteudo.lancamentos.filter((x) => x.id !== 9002 && x.id !== 9003); m.versao++;
  const de = agora();
  muda(B, (l) => l.map((x) => x.id >= 9002 ? Object.assign(x, { arqData: "/api/arquivo/ar_x.jpg" }) : x));
  // no meio do envio a pessoa ainda confere o 9001
  for (let i = 0; i < 400 && !B.amb.pedidos.some((p) => p.t0 >= de && p.metodo === "PUT"); i++) await avancar(25);
  t("o envio da tela B saiu", B.amb.pedidos.some((p) => p.t0 >= de && p.metodo === "PUT")); muda(B, (l) => l.map((x) => x.id === 9001 ? Object.assign(x, { conferido: true }) : x));
  await avancar(15000);
  t("banco: os retirados não voltaram", ids(noBanco()) === "9001", ids(noBanco())); t("tela B: os retirados saíram", ids(lanTela(B)) === "9001", ids(lanTela(B)));
  t("banco: a conferência feita no meio do envio entrou", (noBanco().find((x) => x.id === 9001) || {}).conferido === true);
  const n = B.amb.pedidos.length; await avancar(30000); t("a tela B não fica reenviando", B.amb.pedidos.slice(n).filter((p) => p.metodo === "PUT").length === 0);
  B.fechar(); servidor.interceptar = null; await avancar(50);
}
console.log(`retirado não volta (telas): ${ok} ok, ${falha} falha(s)`); process.exit(falha ? 1 : 0);
