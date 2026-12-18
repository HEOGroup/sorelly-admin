// Rodada 9 (18/12/2026): a trava do Pix pelo CAMINHO REAL de gravação (gravarComCliente), com banco de mentira em memória. Nada de banco real, rede ou .env.
// Uso: node scripts/testar-trava-pix-gravacao.mjs
import { createJiti } from "jiti"; import path from "node:path"; import { fileURLToPath } from "node:url";
delete process.env.SIMULACAO_ACERTOS;
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), jiti = createJiti(import.meta.url, { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { gravarComCliente } = await jiti.import("@/server/estado-modulo");
const E = await jiti.import("@/apps/montagem/domain/elegibilidade-pix");
const { dadosDaConta } = await jiti.import("@/apps/montagem/lib/chave-da-parte");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
let ok = 0, falhou = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  ok      " + n); } else { falhou++; console.log("  FALHOU  " + n + (x !== undefined ? " -> " + JSON.stringify(x) : "")); } };
const copia = (v) => JSON.parse(JSON.stringify(v)); const calado = async (fn) => { const w = console.warn; console.warn = () => {}; try { return await fn(); } finally { console.warn = w; } };
const CH = (i) => "9b9b9b9b-1111-4222-8333-abcdefabcd" + String(10 + i);
const mods = () => ({
  sc: { saldosContas: { blocos: [{ id: "34" }, { id: "59" }], contas: [
    { id: "it34", nome: "Itaú Empresas 34", tipo: "PJ", bloco: "34", numerario: "PI3" }, { id: "cx34", nome: "Caixa Econômica 34", tipo: "PJ", bloco: "34", numerario: "PCX" },
    { id: "sf59", nome: "Safra Serenity", tipo: "PJ", bloco: "59", numerario: "SPS" }, { id: "sf59g", nome: "Safra Serenity Conta Garantida", tipo: "PJ", bloco: "59", numerario: "SPS" },
    { id: "semch", nome: "Stone 59", tipo: "PJ", bloco: "59", numerario: "PSM" }] } },
  px: { px: { contas: ["it34", "cx34", "sf59", "sf59g"].map((id, i) => ({ id: "PIX " + id, caixaId: id, chave: CH(i), ativa: true })) } },
  cp: { destinos: [{ id: "d34", nome: "CNPJ 34 · Sorelly Atacadista", tipo: "CNPJ", ativo: true, cnpjId: "34" }, { id: "d59", nome: "CNPJ 59 · Serenity", tipo: "CNPJ", ativo: true, cnpjId: "59" }], chaves: {} },
  ff: { personas: [], contasBanc: [], prest: [] }, pr: {},
  numerarios_dm: { linhas: ["PI3", "SPS", "PSM"].map((c) => ({ cod: c, pdv: "Sim", situacao: "Ativo" })).concat([{ cod: "PCX", pdv: "Não", situacao: "Ativo" }]) },
  pag: { dp_hist: { id: "hist", status: "direcionado", forma: "pix", valor: 500, divisoes: [{ destinoId: "d34", conta: "Caixa Econômica 34", valor: 500, via: "pix" }] },
         dp_fila: { id: "fila", status: "fila", forma: "pix", valor: 800, divisoes: [] }, dp_saldo: { id: "saldo", status: "fila", forma: "pix", valor: 300, divisoes: [] } },
});
function banco(ini, falhaEm) {
  const b = { mod: copia(ini), versao: {} }; Object.keys(b.mod).forEach((m) => { b.versao[m] = 1; });
  b.cliente = () => { let antes = null; return { async query(sql, p) {
    const q = String(sql).replace(/\s+/g, " ").trim().toLowerCase();
    if (q === "begin") { antes = copia({ mod: b.mod, versao: b.versao }); return { rows: [] }; }
    if (q === "commit") { antes = null; return { rows: [] }; }
    if (q === "rollback") { if (antes) { b.mod = antes.mod; b.versao = antes.versao; } return { rows: [] }; }
    if (q.startsWith("savepoint") || q.startsWith("release savepoint") || q.startsWith("rollback to savepoint")) return { rows: [] };
    if (q.startsWith("insert into sorelly.estado_modulo (")) { if (!(p[0] in b.mod)) { b.mod[p[0]] = {}; b.versao[p[0]] = 0; } return { rows: [] }; }
    if (q.includes("select modulo, conteudo from sorelly.estado_modulo where modulo = any")) { if (falhaEm) throw new Error("banco caiu (simulado)"); return { rows: p[0].filter((m) => m in b.mod).map((m) => ({ modulo: m, conteudo: copia(b.mod[m]) })) }; }
    if (q.startsWith("select (select coalesce(jsonb_object_agg")) { const parte = {}; p[1].forEach((k) => { if (k in b.mod[p[0]]) parte[k] = copia(b.mod[p[0]][k]); }); return { rows: [{ parte, versao: b.versao[p[0]] }] }; }
    if (q.includes("where m.modulo = 'pag' and e.key = any")) return { rows: [] };
    if (q.includes("from sorelly.estado_item where modulo = 'rpf'")) return { rows: [] };
    if (q.startsWith("update sorelly.estado_modulo set conteudo")) { Object.assign(b.mod[p[0]], JSON.parse(p[1])); b.versao[p[0]]++; return { rows: [{ versao: b.versao[p[0]] }] }; }
    if (q.startsWith("insert into sorelly.estado_modulo_log")) return { rows: [] };
    throw new Error("consulta não prevista no teste: " + q.slice(0, 90));
  } }; };
  b.gravar = (chegou, saida) => calado(async () => { const s2 = saida || {}; s2.numeros = async (itens) => { const o = {}; itens.forEach((x, i) => { o[x.chave] = 100 + i; }); return o; }; await gravarComCliente(b.cliente(), "pag", copia(chegou), "chaves", "teste", undefined, s2); return s2; });
  return b;
}
const dirige = (id, conta, extra) => Object.assign({ id, status: "direcionado", forma: "pix", valor: 800, divisoes: [Object.assign({ destinoId: conta.d || "d34", conta: conta.nome, valor: 800, via: "pix" }, conta.x || {})] }, extra || {});

console.log("1. Gravação real: conta válida e contas barradas");
{ const b = banco(mods());
  let sd = await b.gravar({ dp_fila: dirige("fila", { nome: "Itaú Empresas 34" }) });
  t("conta válida (Itaú 34, PI3, chave e PDV) é aceita", b.mod.pag.dp_fila.status === "direcionado" && !sd.devolver, b.mod.pag.dp_fila.status);
  sd = await b.gravar({ dp_saldo: dirige("saldo", { nome: "Safra Serenity Conta Garantida", d: "d59" }, { valor: 300 }) });
  t("Conta Garantida é recusada e o pedido volta à fila", b.mod.pag.dp_saldo.status === "fila" && (b.mod.pag.dp_saldo.divisoes || []).length === 0 && sd.devolver && sd.devolver.dp_saldo, b.mod.pag.dp_saldo);
  sd = await b.gravar({ dp_saldo: dirige("saldo", { nome: "Stone 59", d: "d59" }, { valor: 300 }) });
  t("conta sem chave Pix ligada é recusada", b.mod.pag.dp_saldo.status === "fila", b.mod.pag.dp_saldo.status);
  sd = await b.gravar({ dp_saldo: dirige("saldo", { nome: "Caixa Econômica 34" }, { valor: 300 }) });
  t("numerário invisível no PDV é recusado", b.mod.pag.dp_saldo.status === "fila", b.mod.pag.dp_saldo.status);
  sd = await b.gravar({ dp_saldo: dirige("saldo", { nome: "Safra Serenity", d: "d59" }, { valor: 300, divisoes: [{ destinoId: "d59", conta: "Safra Serenity", valor: 150, via: "pix" }, { destinoId: "d34", conta: "Caixa Econômica 34", valor: 150, via: "pix" }] }) });
  t("uma divisão ruim no meio de duas barra o pedido inteiro", b.mod.pag.dp_saldo.status === "fila"); }
console.log("\n2. Histórico legítimo e formas que não são Pix");
{ const b = banco(mods());
  await b.gravar({ dp_hist: Object.assign(copia(b.mod.pag.dp_hist), { obs: "ajuste de texto" }) });
  t("pedido já direcionado em conta hoje indisponível continua gravando (histórico)", b.mod.pag.dp_hist.obs === "ajuste de texto" && b.mod.pag.dp_hist.status === "direcionado");
  await b.gravar({ dp_saldo: dirige("saldo", { nome: "Caixa Econômica 34" }, { valor: 300, fechadoPorSaldo: true, recebimentos: [{ id: "rc1", valor: 300, data: "2026-12-01", destinoId: "d34", conta: "Caixa Econômica 34", via: "pix" }] }) });
  t("pagamento já realizado (fechado pelo saldo) na conta antiga é aceito", b.mod.pag.dp_saldo.status === "direcionado");
  await b.gravar({ dp_fila: dirige("fila", { nome: "Link · Safra 34", x: { via: "link" } }) });
  t("link não passa pela regra do Pix", b.mod.pag.dp_fila.status === "direcionado"); }
console.log("\n3. Falha na validação: a trava fecha (nada de Pix novo sem conferir)");
{ const b = banco(mods(), true);
  const sd = await b.gravar({ dp_fila: dirige("fila", { nome: "Itaú Empresas 34" }), dp_hist: Object.assign(copia(mods().pag.dp_hist), { obs: "x" }) });
  t("cadastro ilegível: o Pix novo volta à fila, mesmo em conta boa", b.mod.pag.dp_fila.status === "fila" && sd.devolver && sd.devolver.dp_fila, b.mod.pag.dp_fila);
  t("o resto da gravação segue (histórico sem Pix novo)", b.mod.pag.dp_hist.obs === "x");
  const b2 = banco(Object.assign(mods(), { sc: undefined }));
  delete b2.mod.sc; await b2.gravar({ dp_fila: dirige("fila", { nome: "Itaú Empresas 34" }) });
  t("sem o cadastro de contas no banco: também falha fechada", b2.mod.pag.dp_fila.status === "fila"); }
console.log("\n4. Reducer (tela): confirmação e troca de conta");
{ const s0 = Object.assign(mods(), { usuario: "Marcus" }); const st0 = { usuario: "Marcus", cp: s0.cp, saldosContas: s0.sc.saldosContas, px: s0.px.px, ff: s0.ff, pr: s0.pr, dp: { pix: [{ id: "p1", status: "fila", valor: 800, forma: "pix", origem: "rep", quem: "R", revendedora: "V", recebidoEm: 1, divisoes: [], pagos: [] }], regras: [], contasRep: {}, contasRepExtra: {} } };
  E.definirNumerariosPix(E.mapaNumerarios(s0.numerarios_dm));
  const go = (st, conta, d) => { let r = reducer(st, { type: "DP", op: "divisao", id: "p1", divisoes: [{ destinoId: d || "d34", valor: 800, via: "pix", conta }] }); return reducer(r, { type: "DP", op: "confirma", id: "p1", por: "Marcus" }); };
  t("tela confirma conta válida", go(st0, "Itaú Empresas 34").dp.pix[0].status === "direcionado");
  t("tela recusa Garantida", go(st0, "Safra Serenity Conta Garantida", "d59").dp.pix[0].status === "fila");
  t("tela recusa numerário invisível", go(st0, "Caixa Econômica 34").dp.pix[0].status === "fila");
  const full = Object.assign({}, s0, { saldosContas: s0.sc.saldosContas, px: s0.px.px });
  const a = dadosDaConta(full, "CNPJ 34 · Itaú Empresas 34", { destinoId: "d34", contaId: "it34", contaOrigem: "sc" }), b2 = dadosDaConta(full, "CNPJ 59 · Safra Serenity", { destinoId: "d59", contaId: "sf59", contaOrigem: "sc" });
  t("trocar a conta troca chave e banco da mensagem", a && b2 && a.chave === CH(0) && b2.chave === CH(2) && a.chave !== b2.chave && a.banco !== b2.banco, [a && a.banco, b2 && b2.banco]); }
console.log("\n" + ok + " certos, " + falhou + " falhas"); process.exit(falhou ? 1 : 0);
