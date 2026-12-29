// Teste da TRAVA DE SALDO DO PRESTADOR DA FAMÍLIA (29/12/2026). Cadastros, chaves e valores FICTÍCIOS. Sem banco: nada é lido nem gravado.
// Roda o reducer de verdade (tela) e a trava de verdade do servidor contra um módulo pag em memória.
// Uso: node scripts/testar-limite-prestador-familia.mjs
import path from "node:path";
import { createJiti } from "jiti";
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const raiz = process.cwd(), jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const P = await jiti.import("@/apps/montagem/domain/limite-prestador-familia");
const L = await jiti.import("@/apps/montagem/domain/limite-fornecedor").catch(() => null);   // a 3110 não tem esta peça: a tela dela chama a trava da família direto
const T = await jiti.import("@/server/trava-saldo-fornecedor");
const { chaveDaContaFamilia } = await jiti.import("@/apps/montagem/lib/conta-escolhida");
const { ffReduz } = await jiti.import("@/apps/montagem/domain/financeiro-familiar");
const { pagamentoPublico } = await jiti.import("@/apps/montagem/lib/pagamento-publico");
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("  FALHA " + n + (x !== undefined ? " -> " + JSON.stringify(x) : "")); } };
const copia = (v) => JSON.parse(JSON.stringify(v));
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), mes = hoje.slice(0, 7);
const prox = (() => { const [a, m] = mes.split("-").map(Number); return m === 12 ? (a + 1) + "-01" : a + "-" + String(m + 1).padStart(2, "0"); })();

const socio = { id: "D_S", nome: "Socio Teste", tipo: "FAMILIA", personaId: "s1", numerario: "PXM", numerarioNome: "Pix - Socio", ativo: true };
const cp = { destinos: [socio, { id: "D_P", nome: "Pintor Teste", tipo: "PRESTADOR", prestFamId: "p1", personaId: "s1", ativo: true }], chaves: {}, func: {} };
const prest = (id, nome, extra) => ({ id, nome, responsavelId: "s1", ativo: true, ...extra });
const conta = (id, prestadorId, nome, extra) => ({ id, prestadorId, personaId: "s1", nome, ativo: true, banco: "Itaú", chavePix: "11900000001", chavePixTipo: "TELEFONE", ...extra });
const ffBase = () => ({ personas: [{ id: "s1", nome: "Socio Teste" }], prest: [prest("p1", "Pintor Teste"), prest("p2", "Obra Teste")],
  contasBanc: [conta("c1", "p1", "Conta Pintor"), conta("c2", "p2", "Conta Terceiro", { titular: "Titular Terceiro", chavePix: "11900000002" }), { id: "c9", personaId: "s1", nome: "Banco do Socio", ativo: true, banco: "Nubank" }],
  dividas: [{ id: "d1", prestId: "p1", valor: 1000, data: mes + "-01", prazo: hoje }, { id: "d2", prestId: "p2", valor: 500, data: mes + "-01", prazo: hoje }], repasses: [], pix: [], pixUsados: {} });
const rep = (id, prestId, valor, extra) => ({ id, prestId, valor, data: hoje, origem: "Cliente " + id, divId: "", ...extra });
const dv = (valor, extra) => ({ destinoId: "D_S", conta: "Conta Pintor", valor, via: "pix", ...extra });
const ped = (id, status, divisoes, extra) => ({ id, status, divisoes, confirmadoEm: status === "direcionado" ? Date.now() : null, ...extra });
const pos = (ff, dp, id = "p1", o) => P.posicaoPrestFam(ff, dp || [], cp.destinos, id, o);
const trava = (ff, dp, novoPed, opc) => { const k = "dp_" + novoPed.id, antes = (dp || []).find((x) => x.id === novoPed.id), g = antes ? { [k]: antes } : {}, n = { [k]: copia(novoPed) }; const f = P.aplicarLimiteFamilia({ ff, cp, dp: dp || [] }, g, n, [k], opc || {}); return { f, ped: n[k] }; };

// 1) exemplo obrigatório: dívida 1.000; confirmado 300; em conferência 200; direcionado 150 → disponível 350
const ff1 = ffBase(); ff1.repasses.push(rep("r1", "p1", 300), rep("r2", "p1", 200, { origemDirecionar: "A#0" }));
const dp1 = [ped("A", "direcionado", [dv(200)]), ped("B", "agendamento", [dv(150)])];
t("1 disponível 350", pos(ff1, dp1).disponivel === 350, pos(ff1, dp1));
t("1 o Pix em conferência conta uma vez só (repasse, não reserva)", pos(ff1, dp1).reservado === 150, pos(ff1, dp1));
t("1 350 passa", trava(ff1, dp1, ped("N", "direcionado", [dv(350)])).f.length === 0);
const r1 = trava(ff1, dp1, ped("N", "direcionado", [dv(350.01)]));
t("1 350,01 recusa e o pedido volta para a fila", r1.f.length === 1 && r1.f[0].disponivel === 350 && r1.ped.status === "fila" && !r1.ped.divisoes.length, r1);
t("1 acima com autorização, direção: passa", trava(ff1, dp1, ped("N", "direcionado", [dv(400, { acimaDoSaldo: { por: "x", motivo: "teste" } })]), { direcao: true }).f.length === 0);
t("1 acima com autorização, outra conta: recusa", /direção/.test((trava(ff1, dp1, ped("N", "direcionado", [dv(400, { acimaDoSaldo: { por: "x" } })])).f[0] || {}).motivo || ""));
// 2) Pix parcial, quitação, repartido entre dois prestadores
t("2 parcial passa", trava(ff1, dp1, ped("N", "direcionado", [dv(100)])).f.length === 0);
const rep2 = trava(ff1, dp1, ped("N", "direcionado", [dv(350), dv(500, { conta: "Conta Terceiro" })])); t("2 repartido dentro dos dois limites passa", rep2.f.length === 0, rep2.f);
const rep3 = trava(ff1, dp1, ped("N", "direcionado", [dv(100), dv(500.01, { conta: "Conta Terceiro" })])); t("2 repartido com uma parte acima recusa o pedido e diz quem", rep3.f.length === 1 && rep3.f[0].nome === "Obra Teste" && rep3.ped.status === "fila", rep3.f);
t("2 duas partes do mesmo prestador somam", trava(ff1, dp1, ped("N", "direcionado", [dv(200), dv(200)])).f.length === 1);
t("2 destino próprio do prestador (prestFamId) usa o mesmo saldo", trava(ff1, dp1, ped("N", "direcionado", [{ destinoId: "D_P", valor: 350.01, via: "pix" }])).f.length === 1);
t("2 Pix para a conta do próprio sócio não é limitado", trava(ff1, dp1, ped("N", "direcionado", [dv(99999, { conta: "Banco do Socio" })])).f.length === 0);
t("2 link ou maquininha não conta", trava(ff1, dp1, ped("N", "direcionado", [dv(99999, { via: "link" })])).f.length === 0);
// 3) pagamento externo (repasse à mão com externo)
const ff3 = copia(ff1); ff3.repasses.push(rep("rx", "p1", 100, { externo: true }));
t("3 pagamento externo abate", pos(ff3, dp1).disponivel === 250, pos(ff3, dp1));
// 4) cancelamento e redirecionamento liberam
t("4 cancelar o agendado libera 150", pos(ff1, [dp1[0], { ...dp1[1], status: "cancelado" }]).disponivel === 500);
const red = trava(ff1, dp1, { ...dp1[1], divisoes: [dv(150, { conta: "Conta Terceiro" })] }); t("4 redirecionar para outro prestador passa e solta o primeiro", red.f.length === 0 && pos(ff1, [dp1[0], red.ped]).disponivel === 500, red.f);
t("4 editar o mesmo pedido para cima respeita o total (150 + 350 = 500)", trava(ff1, dp1, { ...dp1[1], divisoes: [dv(500)] }).f.length === 0 && trava(ff1, dp1, { ...dp1[1], divisoes: [dv(500.01)] }).f.length === 1);
t("4 reduzir nunca é barrado", trava(ff1, dp1, { ...dp1[1], divisoes: [dv(10)] }).f.length === 0);
// 5) Pix em conferência via conta do sócio (ff.pix + repasse) não conta duas vezes
const ff5 = ffBase(); ff5.pix.push({ id: "px1", personaId: "s1", origemDirecionar: "C#0", valor: 400 }); ff5.repasses.push(rep("r5", "p1", 400, { origemPixLancId: "px1" }));
t("5 repasse ligado pelo Pix da família conta uma vez", pos(ff5, [ped("C", "direcionado", [dv(400)])]).disponivel === 600, pos(ff5, [ped("C", "direcionado", [dv(400)])]));
t("5 Pix direcionado sem repasse ainda reserva", pos(ffBase(), [ped("C", "direcionado", [dv(400)])]).disponivel === 600);
t("5 lançado à mão cobre a mesma reserva (não soma duas)", (() => { const f = ffBase(); f.repasses.push(rep("m", "p1", 400)); return pos(f, [ped("C", "direcionado", [dv(400)])]).disponivel === 600; })());
t("5 repasse 'sem destino' não abate e a reserva continua", (() => { const f = ffBase(); f.repasses.push(rep("s", "p1", 400, { semDestino: true, origemDirecionar: "C#0" })); return pos(f, [ped("C", "direcionado", [dv(400)])]).disponivel === 600; })());
t("5 pagamento já recebido (parcial) continua reservado ao direcionar o resto do mesmo pedido", (() => {
  const f = ffBase(), p = ped("R", "fila", [], { recebimentos: [{ destinoId: "D_S", conta: "Conta Pintor", valor: 700, via: "pix", data: hoje }] });
  return pos(f, [p]).disponivel === 300 && trava(f, [p], { ...p, status: "direcionado", divisoes: [dv(300.01)] }).f.length === 1 && trava(f, [p], { ...p, status: "direcionado", divisoes: [dv(300)] }).f.length === 0; })());
// 6) saldo zero, crédito anterior, nova dívida
const ff6 = ffBase(); ff6.repasses.push(rep("q", "p1", 1231 + 1000, { divId: "d1" }));
t("6 quitado com excedente: disponível 0", pos(ff6).disponivel === 0 && pos(ff6).excesso === 1231, pos(ff6));
t("6 disponível zero barra R$ 0,01", trava(ff6, [], ped("N", "direcionado", [dv(0.01)])).f.length === 1);
ff6.dividas.push({ id: "d3", prestId: "p1", valor: 2000, data: hoje, prazo: hoje });
t("6 dívida nova: o crédito anterior abate (2.000 − 1.231 = 769)", pos(ff6).disponivel === 769, pos(ff6));
const ff6b = ffBase(); ff6b.repasses.push(rep("q", "p1", 1000, { divId: "d1" })); ff6b.dividas.push({ id: "d3", prestId: "p1", valor: 300, data: hoje, prazo: hoje });
t("6 excedente solto (sem dívida ligada) também zera o disponível", (() => { const f = ffBase(); f.repasses.push(rep("s", "p1", 2231)); return pos(f).disponivel === 0 && pos(f).excesso === 1231; })());
t("6 pago adiantado sem nenhuma dívida: disponível 0", (() => { const f = ffBase(); f.dividas = []; f.repasses.push(rep("s", "p1", 50)); return trava(f, [], ped("N", "direcionado", [dv(1)])).f.length === 1; })());
t("6 nova dívida após quitação libera só ela", pos(ff6b).disponivel === 300);
t("6 desconto combinado abate", (() => { const f = ffBase(); f.dividas.push({ id: "x", prestId: "p1", valor: -90.5, data: hoje, divId: "d1" }); return pos(f).disponivel === 909.5; })());
// 7) janeiro antecipado: entra só quando o próximo mês está liberado
const ff7 = ffBase(); ff7.dividas.push({ id: "j", prestId: "p1", valor: 700, data: hoje, prazo: prox + "-20" });
t("7 últimos 10 dias do mês: janeiro entra", pos(ff7, [], "p1", { hoje: mes + "-29" }).devido === 1700, pos(ff7, [], "p1", { hoje: mes + "-29" }));
t("7 antes disso: janeiro fica de fora", pos(ff7, [], "p1", { hoje: mes + "-05" }).devido === 1000);
// 8) conta de terceiro: o favorecido é o titular; o nome público segue o prestador
const ff8 = ffBase(), ch = chaveDaContaFamilia({ cp, ff: ff8 }, socio, { contaId: "c2", contaOrigem: "ff.cb" });
t("8 favorecido = titular da conta", ch.empresa === "Titular Terceiro" && ch.publico === "Obra Teste", ch);
const pub = pagamentoPublico({ cp, ff: ff8 }, { ...ch }, { destinoId: "D_S" });
t("8 a mensagem mostra o titular como beneficiário", pub && pub.beneficiario === "Titular Terceiro", pub);
t("8 o campo favorecido da conta não vira favorecido do banco", (() => { const f = ffBase(); f.contasBanc[0].favorecido = "Socio Teste"; const a = chaveDaContaFamilia({ cp, ff: f }, socio, { contaId: "c1", contaOrigem: "ff.cb" }); f.contasBanc[0].chavePix = ""; f.prest[0].chavePix = "11900000001"; const b = chaveDaContaFamilia({ cp, ff: f }, socio, { contaId: "c1", contaOrigem: "ff.cb" }); return a.empresa === "Pintor Teste" && b.empresa === "Pintor Teste"; })());
t("8 conta sem titular continua com o nome do prestador", chaveDaContaFamilia({ cp, ff: ff8 }, socio, { contaId: "c1", contaOrigem: "ff.cb" }).empresa === "Pintor Teste");
// 9) conta ou chave com problema: nem a autorização libera
const ruim = (muda, d, re) => { const f = ffBase(); muda(f); const r = trava(f, [], ped("N", "direcionado", [d || dv(10, { acimaDoSaldo: { por: "x" } })]), { direcao: true }); return r.f.length === 1 && re.test(r.f[0].motivo) && r.ped.status === "fila"; };
t("9 sem chave", ruim((f) => { f.contasBanc[0].chavePix = ""; }, null, /chave Pix/));
t("9 chave inválida", ruim((f) => { f.contasBanc[0].chavePix = "123"; }, null, /chave Pix/));
t("9 conta inativa", ruim((f) => { f.contasBanc[0].ativo = false; }, null, /inativa/));
t("9 prestador encerrado", ruim((f) => { f.prest[0].encerrado = true; }, null, /encerrado/));
t("9 duas contas com chaves diferentes e sem escolha: ambígua", ruim((f) => { f.contasBanc.push(conta("c3", "p1", "Outra Conta Pintor", { chavePix: "11900000009" })); }, { destinoId: "D_P", valor: 10, via: "pix" }, /mais de uma conta/));
const lf = (chave) => ({ lf_X: { id: "X", linhas: [{ partes: [{ destinoId: "D_S", descricao: "Socio Teste · Conta Pintor", pix: { chave } }] }] } });
const comLf = (chave) => { const n = { dp_N: ped("N", "direcionado", [dv(10)]), ...lf(chave) }; return { f: P.aplicarLimiteFamilia({ ff: ffBase(), cp, dp: [] }, {}, n, ["dp_N", "lf_X"], {}), n }; };
t("9 chave mudou durante o direcionamento: recusa", /mudou/.test((comLf("11911111111").f[0] || {}).motivo || ""), comLf("11911111111").f);
t("9 mesma chave: passa", comLf("(11) 90000-0001").f.length === 0, comLf("(11) 90000-0001").f);
t("9 pedido já direcionado antes não é barrado por conta ruim", (() => { const f = ffBase(); f.contasBanc[0].chavePix = ""; const p = ped("Z", "direcionado", [dv(10)]); return trava(f, [p], { ...p, obs: "x" }).f.length === 0; })());
// 10) tela: mesma conta e mensagem que oferece dividir
if (L) {
const msg = L.limiteAoDirecionar({ pf: { fornecedores: [], pedidos: [], lancamentos: [] }, cp, ff: ff1, dp: { pix: dp1 }, lancFin: [] }, ped("N", "direcionado", [dv(400)]));
t("10 aviso na tela com o limite e a saída", /Pintor Teste só pode receber R\$ 350,00 e este Pix manda R\$ 400,00.*outra conta/.test(msg), msg);
t("10 dentro do limite: sem aviso", L.limiteAoDirecionar({ pf: {}, cp, ff: ff1, dp: { pix: dp1 } }, ped("N", "direcionado", [dv(350)])) === "");
}
// 11) dois operadores disputando o mesmo saldo, na trava REAL do servidor (módulo pag em memória, gravações em fila como o "for update")
const rodar = async (comRepasseAntes) => {
  const ff = copia(ff1), store = {}; dp1.forEach((p) => { store["dp_" + p.id] = p; });
  let fila = Promise.resolve();
  const gravar = (p) => { const exec = fila.then(async () => {
    const mods = { pf: null, cp, sc: {}, lp: {}, ff };
    const c = { query: async (sql) => { await new Promise((res) => setTimeout(res, 3));
      if (/modulo = any/.test(sql)) return { rows: Object.keys(mods).filter((m) => mods[m]).map((m) => ({ modulo: m, conteudo: mods[m] })) };
      if (/jsonb_each/.test(sql)) return { rows: Object.keys(store).map((k) => ({ k, v: store[k] })) };
      return { rows: [] }; } };
    const k = "dp_" + p.id, novo = { [k]: copia(p) }, fora = await T.travarSaldoFornecedor(c, {}, novo, [k], {});
    store[k] = novo[k]; return { fora, ped: novo[k] }; }); fila = exec.catch(() => {}); return exec; };
  if (comRepasseAntes) { ff.repasses.push(rep("a", "p1", 250, { origemDirecionar: "N1#0" })); ff.repasses.push(rep("b", "p1", 250, { origemDirecionar: "N2#0" })); }   // a tela grava o financeiro familiar antes do pedido
  return Promise.all([gravar(ped("N1", "direcionado", [dv(250)])), gravar(ped("N2", "direcionado", [dv(250)]))]);
};
for (const antes of [false, true]) {
  const [a, b] = await rodar(antes), passou = [a, b].filter((x) => !x.fora.length).length;
  t("11 dois operadores" + (antes ? " (repasses gravados antes)" : "") + ": 250 + 250 de 350 → só um passa", antes ? passou <= 1 : passou === 1 && b.ped.status === "fila", [a.fora, b.fora]);
}
const falhaLeitura = async () => { const c = { query: async (sql) => { if (/modulo = any/.test(sql)) throw new Error("banco fora"); return { rows: [] }; } }; const novo = { dp_N: ped("N", "direcionado", [dv(10)]) }; const f = await T.travarSaldoFornecedor(c, {}, novo, ["dp_N"], {}); return f.length === 1 && novo.dp_N.status === "fila"; };
t("11 sem conseguir ler, não passa (falha fechada)", await falhaLeitura());

console.log("limite do prestador da família: " + ok + " ok · " + falha + " falhas");
process.exit(falha ? 1 : 0);
