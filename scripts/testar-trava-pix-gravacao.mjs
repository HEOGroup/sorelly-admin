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
// 20/12/2026 (rodada DIRECIONAR, pedido P4): a trava devolvia só o pedido (dp_) à fila; a linha do lançamento (lf_) da MESMA gravação ficava com a conta recusada e a representante podia ver uma conta que o servidor recusou.
console.log("\n5. Conta recusada: a linha do lançamento volta junto com o pedido");
{ const GAR = "Safra Serenity Conta Garantida", parteSem = (v, comp) => ({ descricao: "", valor: v, comprovante: comp || null, ok: false });
  const parteCom = (v, d, conta, contaId, comp) => ({ descricao: (d === "d59" ? "CNPJ 59 · Serenity" : "CNPJ 34 · Sorelly Atacadista") + " · " + conta, valor: v, comprovante: comp || null, ok: false, destinoId: d, contaId, contaOrigem: "sc", pix: { chave: "chave-de-teste", banco: "Banco" } });
  const linha = (pid, v, partes, enviada) => ({ tipo: "pagamento", forma: "pix", pid, valor: v, isento: false, enviada: !!enviada, partes });
  const ped = (id, pid, v) => ({ id, origem: "rep", kitId: "K1", pid, status: "fila", forma: "pix", valor: v, divisoes: [], pagos: [] });
  const dirRep = (id, pid, v, d, conta) => Object.assign(ped(id, pid, v), { status: "direcionado", divisoes: [{ destinoId: d, conta, valor: v, via: "pix" }] });
  const comp = { nome: "c.jpg", url: "/api/arquivo/ar_c.jpg" };
  const ini = () => { const m = mods(); m.pag.dp_r1 = ped("r1", "p1", 300); m.pag.dp_r2 = ped("r2", "p2", 200); m.pag.lf_LFR_PK1 = { id: "LFR_PK1", origem: "rep", pedidoRep: "K1", finalizado: false, conferido: false, linhas: [linha("p1", 300, [parteSem(300, comp)]), linha("p2", 200, [parteSem(200)])] }; return m; };
  const lfCom = (b, trocas) => { const l = copia(b.mod.pag.lf_LFR_PK1); Object.keys(trocas).forEach((pid) => { const i = l.linhas.findIndex((q) => q.pid === pid); l.linhas[i] = Object.assign({}, l.linhas[i], { enviada: true, partes: [trocas[pid]] }); }); return l; };
  // a) pedido recusado: o pedido e a linha dele voltam; a tela recebe os dois de volta
  let b = banco(ini());
  let sd = await b.gravar({ dp_r1: dirRep("r1", "p1", 300, "d59", GAR), lf_LFR_PK1: lfCom(b, { p1: parteCom(300, "d59", GAR, "sf59g", comp) }) });
  let l1 = b.mod.pag.lf_LFR_PK1.linhas[0];
  t("conta recusada: o pedido volta à fila", b.mod.pag.dp_r1.status === "fila" && (b.mod.pag.dp_r1.divisoes || []).length === 0, b.mod.pag.dp_r1.status);
  t("conta recusada: a linha do lançamento não fica com a conta recusada", l1.enviada === false && l1.partes.length === 1 && l1.partes[0].descricao === "" && !l1.partes[0].destinoId && !l1.partes[0].pix, l1);
  t("conta recusada: o comprovante que já estava na linha continua", !!l1.partes[0].comprovante && l1.partes[0].comprovante.nome === "c.jpg", l1.partes[0].comprovante);
  t("conta recusada: a tela recebe de volta o pedido e o lançamento", !!(sd.devolver && sd.devolver.dp_r1 && sd.devolver.lf_LFR_PK1) && sd.devolver.lf_LFR_PK1.linhas[0].partes[0].descricao === "", Object.keys(sd.devolver || {}));
  // b) dois pedidos do mesmo acerto na mesma gravação: só a linha do recusado volta
  b = banco(ini());
  sd = await b.gravar({ dp_r1: dirRep("r1", "p1", 300, "d34", "Itaú Empresas 34"), dp_r2: dirRep("r2", "p2", 200, "d59", GAR), lf_LFR_PK1: lfCom(b, { p1: parteCom(300, "d34", "Itaú Empresas 34", "it34", comp), p2: parteCom(200, "d59", GAR, "sf59g") }) });
  let ls = b.mod.pag.lf_LFR_PK1.linhas;
  t("dois pedidos no mesmo acerto: o aceito fica direcionado e a linha dele continua com a conta", b.mod.pag.dp_r1.status === "direcionado" && ls[0].enviada === true && /Itaú Empresas 34/.test(ls[0].partes[0].descricao) && ls[0].partes[0].contaId === "it34", ls[0]);
  t("dois pedidos no mesmo acerto: só a linha do recusado volta", b.mod.pag.dp_r2.status === "fila" && ls[1].enviada === false && ls[1].partes[0].descricao === "", ls[1]);
  // c) controle: conta válida não mexe em nada
  b = banco(ini());
  sd = await b.gravar({ dp_r1: dirRep("r1", "p1", 300, "d34", "Itaú Empresas 34"), lf_LFR_PK1: lfCom(b, { p1: parteCom(300, "d34", "Itaú Empresas 34", "it34", comp) }) });
  t("conta válida: pedido direcionado e linha com a conta, nada devolvido", b.mod.pag.dp_r1.status === "direcionado" && b.mod.pag.lf_LFR_PK1.linhas[0].enviada === true && b.mod.pag.lf_LFR_PK1.linhas[0].partes[0].contaId === "it34" && !sd.devolver, [b.mod.pag.dp_r1.status, sd.devolver && Object.keys(sd.devolver)]);
  // d) a gravação recusada trouxe o lançamento sem mexer na conta da linha (outra mudança): a outra mudança segue
  b = banco(ini());
  sd = await b.gravar({ dp_r1: dirRep("r1", "p1", 300, "d59", GAR), lf_LFR_PK1: Object.assign(copia(b.mod.pag.lf_LFR_PK1), { obsTeste: "outra mudança" }) });
  t("lançamento que veio sem a conta recusada não é desfeito (a outra mudança da gravação segue)", b.mod.pag.dp_r1.status === "fila" && b.mod.pag.lf_LFR_PK1.obsTeste === "outra mudança" && !(sd.devolver && sd.devolver.lf_LFR_PK1), [b.mod.pag.lf_LFR_PK1.obsTeste, sd.devolver && Object.keys(sd.devolver)]);
  // e) só o pedido na gravação: o lançamento guardado não é tocado
  b = banco(ini()); const antesLf = JSON.stringify(b.mod.pag.lf_LFR_PK1);
  await b.gravar({ dp_r1: dirRep("r1", "p1", 300, "d59", GAR) });
  t("só o pedido na gravação: o lançamento guardado fica igual", b.mod.pag.dp_r1.status === "fila" && JSON.stringify(b.mod.pag.lf_LFR_PK1) === antesLf);
  // f) atendimento interno (sem pid): a linha é a posição guardada no pedido; a outra linha do mesmo lançamento não volta
  const iniInt = () => { const m = mods(); m.pag.dp_PII1 = { id: "PII1", origem: "interno", internoId: "I1", linhas: [0], partes: [{ forma: "pix", valor: 300 }], status: "fila", forma: "pix", valor: 300, divisoes: [], pagos: [] };
    m.pag.lf_LFI1 = { id: "LFI1", internoId: "I1", nome: "Cliente Interna", finalizado: false, conferido: false, linhas: [{ tipo: "pagamento", forma: "pix", valor: 300, isento: false, partes: [parteSem(300)] }, { tipo: "pagamento", forma: "dinheiro", valor: 50, isento: false, partes: [{ descricao: "Dinheiro", valor: 50, comprovante: null, ok: false }] }] }; return m; };
  b = banco(iniInt());
  { const l = copia(b.mod.pag.lf_LFI1); l.linhas[0] = Object.assign({}, l.linhas[0], { enviada: true, auto: "Direcionar · Teste", partes: [parteCom(300, "d59", GAR, "sf59g")] }); l.linhas[1] = Object.assign({}, l.linhas[1], { obsTeste: "mudou" });
    sd = await b.gravar({ dp_PII1: Object.assign(copia(b.mod.pag.dp_PII1), { status: "direcionado", divisoes: [{ destinoId: "d59", conta: GAR, valor: 300, via: "pix", parte: "pix#0" }] }), lf_LFI1: l }); }
  ls = b.mod.pag.lf_LFI1.linhas;
  t("atendimento interno: o pedido volta à fila e a linha dele volta sem a conta", b.mod.pag.dp_PII1.status === "fila" && !ls[0].enviada && ls[0].partes[0].descricao === "" && !ls[0].auto, ls[0]);
  t("atendimento interno: a outra linha do mesmo lançamento não é desfeita", ls[1].obsTeste === "mudou" && ls[1].partes[0].descricao === "Dinheiro", ls[1]);
  // g) pedido e lançamento novos na mesma gravação (nada guardado): a linha fica sem a conta e o comprovante continua
  b = banco(mods());
  sd = await b.gravar({ dp_r9: Object.assign(dirRep("r9", "p9", 300, "d59", GAR), { kitId: "K9" }), lf_LFR_PK9: { id: "LFR_PK9", origem: "rep", pedidoRep: "K9", linhas: [linha("p9", 300, [parteCom(300, "d59", GAR, "sf59g", comp)], true)] } });
  { const p9 = b.mod.pag.dp_r9, l9 = b.mod.pag.lf_LFR_PK9 && b.mod.pag.lf_LFR_PK9.linhas[0];
    t("pedido e lançamento novos: o pedido entra na fila e a linha entra sem a conta recusada, com o comprovante", !!p9 && p9.status === "fila" && !!l9 && l9.enviada === false && l9.partes.length === 1 && l9.partes[0].descricao === "" && !l9.partes[0].pix && !!l9.partes[0].comprovante, [p9 && p9.status, l9]); }
  // h) falha fechada (cadastro ilegível): a linha também volta
  b = banco(ini(), true);
  sd = await b.gravar({ dp_r1: dirRep("r1", "p1", 300, "d34", "Itaú Empresas 34"), lf_LFR_PK1: lfCom(b, { p1: parteCom(300, "d34", "Itaú Empresas 34", "it34", comp) }) });
  t("cadastro ilegível: o pedido volta à fila e a linha volta junto", b.mod.pag.dp_r1.status === "fila" && b.mod.pag.lf_LFR_PK1.linhas[0].enviada === false && b.mod.pag.lf_LFR_PK1.linhas[0].partes[0].descricao === "" && !!(sd.devolver && sd.devolver.lf_LFR_PK1), b.mod.pag.lf_LFR_PK1.linhas[0]);
  // i) parte já confirmada na linha guardada: volta exatamente ao guardado (a confirmação continua)
  { const m = ini(); m.pag.lf_LFR_PK1.linhas[0] = linha("p1", 300, [Object.assign(parteCom(300, "d34", "Itaú Empresas 34", "it34", comp), { ok: true, confPor: "Marcus", confEm: 1 })], true); m.pag.dp_r1 = dirRep("r1", "p1", 300, "d34", "Itaú Empresas 34"); b = banco(m);
    const guard = JSON.stringify(b.mod.pag.lf_LFR_PK1.linhas[0]);
    sd = await b.gravar({ dp_r1: dirRep("r1", "p1", 300, "d59", GAR), lf_LFR_PK1: lfCom(b, { p1: parteCom(300, "d59", GAR, "sf59g", comp) }) });
    t("troca para conta recusada em linha já confirmada: pedido e linha ficam como estavam guardados", b.mod.pag.dp_r1.status === "direcionado" && b.mod.pag.dp_r1.divisoes[0].conta === "Itaú Empresas 34" && JSON.stringify(b.mod.pag.lf_LFR_PK1.linhas[0]) === guard, [b.mod.pag.dp_r1.divisoes, b.mod.pag.lf_LFR_PK1.linhas[0]]); } }
console.log("\n" + ok + " certos, " + falhou + " falhas"); process.exit(falhou ? 1 : 0);
