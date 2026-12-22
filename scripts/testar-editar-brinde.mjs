// EDITAR A DIFERENÇA DO BRINDE NO EDITAR ACERTO (Lucas, 22/12/2026, acerto 1312): entrou como Pix de R$ 12,00 e o comprovante é débito de R$ 34,00 na maquininha do fornecedor.
// Passa pela ROTA real (login, vez, gravarModulo com todas as travas, Negociações e maquininha), com banco de mentira em memória. Nomes, chaves e números são FICTÍCIOS.
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-editar-brinde.mjs
import { criarBanco, instalarPool } from "./lib/banco-mentira-edicao.mjs";
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; globalThis.window = { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
process.env.JWT_SECRET = "segredo-so-de-teste-" + "x".repeat(24);
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("FALHOU: " + n + (x !== undefined ? " -> " + JSON.stringify(x).slice(0, 600) : "")); } };
const avisoOriginal = console.warn; console.warn = () => {};
const copia = (v) => JSON.parse(JSON.stringify(v));
const P = await import("@/apps/montagem/domain/pf");
const E = await import("@/apps/montagem/domain/edicao-acerto");
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), mes = hoje.slice(0, 7);
const arq = (n) => ({ nome: n + ".jpg", url: "/api/arquivo/ar_" + n.padEnd(32, "0") + ".jpg" });
const I = "I900", LF = "lf_LF" + I, DP = "dp_PI" + I;
const lfBase = () => ({ id: "LF" + I, internoId: I, nome: "Revendedora Fictícia", etapaComprovantes: true, finalizado: true, conferido: false, linhas: [
  { tipo: "pagamento", forma: "credito", valor: 1282.4, isento: false, parcelas: 6, enviada: true, auto: "Maquininha única: já pago", partes: [{ descricao: "CRÉDITO - GETNET - P", valor: 1282.4, ok: false, comprovante: arq("a") }] },
  { tipo: "brinde", forma: "", valor: 12, isento: false, enviada: true, manual: true, auto: "Direcionar · Direção", partes: [{ descricao: "Fornecedor Fictício", valor: 12, ok: false, destinoId: "dForn", pix: { chave: "00000000000", em: 1 }, comprovante: arq("b") }] }] });
const dpBase = () => ({ id: "PI" + I, origem: "interno", internoId: I, quem: "Revendedora Fictícia", atendente: "Atendente", vendas: 2104, aPagar: 1274.4, pagos: [{ forma: "credito", valor: 1282.4, linha: 0, pagId: "LF" + I + "#0" }], valor: 12, forma: "pix", linhas: [1],
  partes: [{ forma: "pix", valor: 12, brinde: true }], status: "direcionado", divisoes: [{ via: "pix", casa: "", conta: "", parte: "pix#0", regra: 0, valor: 12, destinoId: "dForn" }] });
const pfBase = () => Object.assign(P.pfVazio(), { mqFornId: 3, fornecedores: [{ id: 3, nome: "Fornecedor Fictício", tipo: "fornecedor", cat: "Banho", ciclo: { cortes: [31], prazoDias: 0, periodicidade: "venc" }, formas: ["pix_revendedora"] }],
  pedidos: [{ id: 7, fornId: 3, total: 3000, comNF: 0, semNF: 3000, data: hoje, parcelas: [{ forma: "pix_revendedora", venc: hoje, valor: 3000, conta: "—", status: "Pendente" }] }],
  lancamentos: [{ id: 50, fornId: 3, mes, limite: hoje, chave: "3|" + hoje, data: hoje, revendedora: "Revendedora Fictícia", valor: 12, conta: "—", conferido: false, origemPix: "PI" + I + "#0", lf: { internoId: I, li: 1, k: 0 }, arqData: "/api/arquivo/x.jpg" }],
  mqPassadas: [{ id: 60, data: hoje, rev: "Revendedora Fictícia", valor: 1282.4, band: "MASTERCARD", parc: "6x", maq: "Getnet", origemPix: "LF:LF" + I + "#0", lf: { internoId: I, li: 0, k: 0 } }], mqFech: { [mes]: { bruto: 1282.4 } } });
const modulos = (x) => Object.assign({ sc: { saldosContas: { blocos: [], contas: [] } }, px: { px: { contas: [] } }, ff: { personas: [], contasBanc: [], prest: [] }, pr: {}, rh: {}, aci: {},
  cp: { destinos: [{ id: "dForn", nome: "Fornecedor Fictício", tipo: "FORNECEDOR", ativo: true, chave: "00000000000", chaveTipo: "telefone", banco: "Banco Um" }], chaves: {} }, pf: pfBase(), pag: { [LF]: lfBase(), [DP]: dpBase() } }, x || {});
const ID = "00000000-0000-4000-8000-000000000003", conta = { id: ID, nome: "Diretor Fictício", email: "c@teste.invalid", status: "ativo", perfil: "ADMIN", setores: [], pessoa_id: 28, login: "c", abas: null, ocultar: null, grupo: null, cid: null, rep_cod: null };
let db; const novo = (x) => { db = instalarPool(criarBanco(modulos(x))); db.contas[ID] = copia(conta); if (globalThis.__sorellyContas) globalThis.__sorellyContas.clear(); };
novo();
const { assinar } = await import("@/server/http"), rota = await import("../app/api/pagamentos/editar-acerto/route.js"), { gravarModulo } = await import("@/server/estado-modulo");
const token = await assinar({ id: ID, conta: true });
const editar = async (linhas) => { const r = await rota.POST(new Request("http://teste.invalid/api/pagamentos/editar-acerto", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token }, body: JSON.stringify({ lfId: "LF" + I, vez: "I" + I, linhas }) }), {}); return { st: r.status, j: await r.json() }; };
const mant = (i) => ({ manter: true, de: [{ i, j: 0 }] });
const GETNET = { id: "dForn", cta: "Maquininha · Getnet", rot: "Getnet · Fornecedor" }, PIX = { id: "dForn", cta: "", rot: "Fornecedor Fictício" };
const br = (cent, x) => Object.assign({ de: [{ i: 1, j: 0 }], forma: "debito", parcelas: 1, valorCent: cent, data: hoje, conta: GETNET }, x || {});
const lf = () => db.mod.pag[LF], dp = () => db.mod.pag[DP], pf = () => db.mod.pf, passada = () => pf().mqPassadas.filter((p) => p.origemPix === "PI" + I + "#0"), lanc = () => pf().lancamentos.filter((l) => l.origemPix === "PI" + I + "#0");

// ---------- 1. o caso real: Pix de R$ 12,00 vira débito de R$ 34,00 na Getnet ----------
const linha0 = JSON.stringify(lf().linhas[0]);
let r = await editar([mant(0), br(3400)]);
t("a rota aceita e grava", r.st === 200 && r.j.ok === true && !r.j.igual, r);
let q = lf().linhas[1];
t("linha do brinde: débito de R$ 34,00, conta da Getnet, data e o mesmo comprovante", q.tipo === "brinde" && q.forma === "debito" && q.valor === 34 && q.partes.length === 1 && q.partes[0].valor === 34 && /Getnet/.test(q.partes[0].descricao) && q.partes[0].dataPagamento === hoje && q.partes[0].comprovante.nome === "b.jpg", q);
t("nada foi confirmado", q.partes[0].ok === false && !lf().conferido && dp().status === "direcionado");
t("a instrução do Pix antigo saiu da parte", !q.partes[0].pix, q.partes[0]);
t("o outro pagamento ficou idêntico", JSON.stringify(lf().linhas[0]) === linha0);
t("histórico da correção: de R$ 12,00 para R$ 34,00, com quem fez", q.corr && q.corr.orig === 1200 && q.corr.atual === 3400 && q.corr.hist[0].por === "Lucas" && lf().edAcerto.hist[0].antes.some((z) => z.tipo === "brinde" && z.valor === 12), q.corr);
t("pedido do Direcionar: cartão de R$ 34,00, ainda marcado como brinde e na mesma posição", dp().valor === 34 && dp().forma === "maquininha" && dp().partes.length === 1 && dp().partes[0].brinde === true && dp().partes[0].valor === 34 && dp().divisoes.length === 1 && dp().divisoes[0].via === "maquininha" && dp().divisoes[0].parte === "maquininha#0" && dp().divisoes[0].valor === 34, dp());
t("Negociações: o Pix de R$ 12,00 fica retirado, com histórico, nunca apagado", lanc().length === 1 && lanc()[0].retirado === true && lanc()[0].valor === 12 && lanc()[0].hist.length > 0, lanc());
t("Maquininha: uma passada de débito de R$ 34,00", passada().length === 1 && passada()[0].valor === 34 && passada()[0].parc === "DÉBITO" && passada()[0].maq === "Getnet" && passada()[0].data === hoje && passada()[0].lf.li === 1, passada());
t("bruto do mês acompanha a passada nova", Math.abs(pf().mqFech[mes].bruto - 1316.4) < 0.005, pf().mqFech);
t("a passada do outro cartão não mudou", pf().mqPassadas.filter((p) => p.id === 60)[0].valor === 1282.4);

// ---------- 2. tela antiga e reenvio do atendimento não desfazem ----------
const velho = { [LF]: lfBase(), [DP]: dpBase() }; await gravarModulo("pag", velho, "chaves", ID);
t("tela aberta antes não devolve os R$ 12,00", lf().linhas[1].valor === 34 && lf().linhas[1].forma === "debito" && dp().valor === 34 && dp().divisoes[0].via === "maquininha", dp());
const reab = copia(dp()); reab.status = "fila"; await gravarModulo("pag", { [DP]: reab }, "chaves", ID); t("tela que já viu a edição pode reabrir o pedido", dp().status === "fila" && dp().valor === 34, dp()); reab.status = "direcionado"; await gravarModulo("pag", { [DP]: reab }, "chaves", ID);
const semBr = lfBase(); semBr.linhas = [semBr.linhas[0]]; await gravarModulo("pag", { [LF]: semBr }, "chaves", ID);
t("gravação sem a linha do brinde não some com ela", lf().linhas.length === 2 && lf().linhas[1].valor === 34, lf().linhas);
const nova = copia(lf()); nova.linhas[1].partes[0].ok = true; await gravarModulo("pag", { [LF]: nova }, "chaves", ID);
t("tela que já viu a edição segue livre (confirmar funciona)", lf().linhas[1].partes[0].ok === true);
r = await editar([mant(0), br(5000)]); t("confirmada: não se edita", r.st === 422 && lf().linhas[1].valor === 34, r);

// ---------- 3. repetir, corrigir de novo e voltar ----------
novo(); await editar([mant(0), br(3400)]); r = await editar([mant(0), br(3400)]);
t("o mesmo pedido de novo não lança em dobro", r.st === 200 && r.j.repetida === true && passada().length === 1 && lanc().length === 1, r);
r = await editar([mant(0), br(4000, { conta: null })]);
t("mudar só o valor: a MESMA passada passa a R$ 40,00", r.st === 200 && passada().length === 1 && passada()[0].valor === 40 && Math.abs(pf().mqFech[mes].bruto - 1322.4) < 0.005 && /Getnet/.test(lf().linhas[1].partes[0].descricao), { p: passada(), b: pf().mqFech, r });
r = await editar([mant(0), br(1200, { forma: "pix", conta: PIX })]);
t("voltar para Pix: a passada sai e o mesmo abatimento volta", r.st === 200 && passada().length === 0 && lanc().length === 1 && !lanc()[0].retirado && lanc()[0].valor === 12 && Math.abs(pf().mqFech[mes].bruto - 1282.4) < 0.005, { p: passada(), l: lanc(), b: pf().mqFech });

// passadas antigas com o MESMO número: só a do brinde muda ou sai
novo(); await editar([mant(0), br(3400)]); db.mod.pf.mqPassadas.unshift({ id: passada()[0].id, data: hoje, rev: "Outra Revendedora", valor: 99, band: "VISA", parc: "1x", maq: "Getnet", origemPix: "OUTRA#0" });
const outra = () => pf().mqPassadas.filter((p) => p.origemPix === "OUTRA#0"); await editar([mant(0), br(4000, { conta: null })]);
t("número repetido: muda só a passada do brinde", passada()[0].valor === 40 && outra()[0].valor === 99, pf().mqPassadas);
await editar([mant(0), br(1200, { forma: "pix", conta: PIX })]); t("número repetido: sai só a passada do brinde", passada().length === 0 && outra().length === 1, pf().mqPassadas);

// ---------- 4. o que não pode ----------
novo(); const antes = JSON.stringify(db.mod);
const nega = async (nome, linhas, txt) => { r = await editar(linhas); t(nome, r.st === 422 && txt.test(r.j.erro || "") && JSON.stringify(db.mod) === antes, r); };
await nega("juntar com outro pagamento", [Object.assign(br(129440), { de: [{ i: 0, j: 0 }, { i: 1, j: 0 }] })], /não se junta/);
await nega("dinheiro", [mant(0), br(3400, { forma: "dinheiro", conta: null })], /dinheiro/);
await nega("trocar de Pix para cartão sem escolher a conta", [mant(0), br(3400, { conta: null })], /Escolha a conta/);
await nega("valor zero", [mant(0), br(0)], /Valor inválido/);
r = await editar([mant(0)]); t("tela antiga que não manda a linha do brinde: a linha fica como está", r.st === 200 && JSON.stringify(db.mod) === antes, r);
const fila = dpBase(); fila.status = "fila"; novo({ pag: { [LF]: lfBase(), [DP]: fila } }); r = await editar([mant(0), br(3400)]); t("ainda na fila: escolhe a conta no Direcionar", r.st === 422 && /Direcionar/.test(r.j.erro || ""), r);
t("isenta, em desconto ou dividida em duas contas não se edita", !E.brindeEditavel({ linhas: [{ tipo: "brinde", isento: true, partes: [{ descricao: "x" }] }] }, 0, 0) && !E.brindeEditavel({ linhas: [{ tipo: "brinde", partes: [{ descricao: "x" }, { descricao: "y" }] }] }, 0, 0) && !E.brindeEditavel({ linhas: [{ tipo: "brinde", partes: [{ descricao: "" }] }] }, 0, 0));

// ---------- 5. junto com outra mudança no acerto ----------
novo(); r = await editar([{ de: [], forma: "credito", parcelas: 3, valorCent: 100000, data: hoje, conta: GETNET }, br(3400)]);   // o cartão antigo sai e entra outro: a linha do brinde muda de posição
const iB = lf().linhas.findIndex((z) => z.tipo === "brinde");
t("a linha do brinde mudou de posição e o pedido dela acompanha", r.st === 200 && lf().linhas[iB].valor === 34 && dp().linhas[0] === iB && dp().valor === 34, { l: lf().linhas.map((z) => [z.tipo, z.valor]), d: dp(), r });
t("a passada do brinde aponta para a posição nova", passada().length === 1 && passada()[0].lf.li === iB && passada()[0].parc === "DÉBITO", { p: passada(), iB });

console.warn = avisoOriginal; console.log("editar a diferença do brinde: " + ok + " OK, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
