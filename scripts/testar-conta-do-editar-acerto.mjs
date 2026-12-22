// CONTA ESCOLHIDA NO EDITAR ACERTO (Lucas, 22/12/2026, acerto 1309): a conta trocada na edição tem de chegar à representante com a chave certa.
// Defeito: a tela mandava o nome organizado ("Itaú • Empresa") e o servidor gravava esse nome, sem identidade e sem chave. O admin das representantes mostrava "ela não foi achada no cadastro".
// Passa pela ROTA de verdade (app/api/pagamentos/editar-acerto e trocar-conta) com banco de mentira e lê o que ficou gravado com a MESMA função da representante (server/rep-pix-conta.js). Dados fictícios.
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-conta-do-editar-acerto.mjs
import { criarBanco, instalarPool } from "./lib/banco-mentira-edicao.mjs";
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; globalThis.window = { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
process.env.JWT_SECRET = "segredo-so-de-teste-" + "x".repeat(24);
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("FALHOU: " + n + (x !== undefined ? " -> " + JSON.stringify(x).slice(0, 500) : "")); } };
const aviso = console.warn; console.warn = () => {};
const P = await import("@/apps/montagem/domain/pf");
const { contaDoCadastro } = await import("@/apps/montagem/lib/chave-da-parte");
const { rotuloPixPadrao } = await import("@/apps/montagem/domain/elegibilidade-pix");
const { trocarContaParte } = await import("@/apps/montagem/domain/edicao-acerto");
const { contasPixDaLinha, estadoDosModulos } = await import("@/server/rep-pix-conta");
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const CH = (i) => "9b9b9b9b-1111-4222-8333-abcdefabcd" + String(10 + i);
const so = (v) => String(v || "").replace(/[^0-9a-z]/gi, "").toLowerCase();
const comp = { nome: "comp.jpg", url: "/api/arquivo/ar_" + "c".padEnd(32, "0") + ".jpg" };
const lf = (k, conta, x) => ({ id: "LFR_P" + k, origem: "rep", pedidoRep: k, linhas: [{ tipo: "pagamento", forma: "pix", valor: 41, isento: false, parcelas: 1, data: hoje, enviada: true, pid: "P" + k, partes: [Object.assign({ descricao: conta, valor: 41, comprovante: comp, ok: false }, x || {})] }] });
const dp = (k) => ({ id: "rP" + k, origem: "rep", kitId: k, pid: "P" + k, status: "direcionado", forma: "pix", valor: 41, revendedora: "Revendedora Fictícia", divisoes: [{ destinoId: "d34", conta: "Itaú Empresa", valor: 41, via: "pix" }] });
const VELHA = { destinoId: "d34", contaId: "b34", contaOrigem: "sc", pix: { chave: CH(0), tipo: "Aleatória", em: 1 } };
const modulos = {
  sc: { saldosContas: { blocos: [{ id: "34" }, { id: "ITM" }], contas: [
    { id: "b34", nome: "Itaú Empresa", tipo: "PJ", bloco: "34", numerario: "PI3" }, { id: "bitx", nome: "Itaú Titular PJ", tipo: "PJ", bloco: "ITM", numerario: "SPS" }] } },
  px: { px: { contas: ["b34", "bitx"].map((id, i) => ({ id: "PIX " + id, caixaId: id, chave: CH(i), ativa: true })) } },
  cp: { destinos: [{ id: "d34", nome: "CNPJ 34 · Empresa Fictícia", tipo: "CNPJ", ativo: true, cnpjId: "34" }, { id: "dItx", nome: "Itaú Titular PJ", tipo: "CNPJ", ativo: true, cnpjId: "ITM" },
    { id: "dSoc", nome: "Fulano", tipo: "FAMILIA", ativo: true, personaId: "ps1" }], chaves: {} },
  ff: { personas: [{ id: "ps1", nome: "Fulano" }], prest: [], contasBanc: [{ id: "cb1", personaId: "ps1", nome: "Conta Fulano - Itaú", banco: "Itaú", tipo: "PF", numerario: "PI3", chavePix: CH(3), ativo: true }, { id: "cb2", personaId: "ps1", nome: "Conta Fulano - Caixa", banco: "Caixa", tipo: "PF", numerario: "PI3", chavePix: CH(4), ativo: true }] },
  pr: {}, rh: {}, pf: P.pfVazio(), numerarios_dm: { linhas: ["PI3", "SPS"].map((c) => ({ cod: c, pdv: "Sim", situacao: "Ativo" })) },
  pag: { lf_LFR_PK1: lf("K1", "CNPJ 34 · Empresa Fictícia · Itaú Empresa", VELHA), dp_rPK1: dp("K1"), lf_LFR_PK2: lf("K2", "CNPJ 34 · Empresa Fictícia · Itaú Empresa", VELHA), dp_rPK2: dp("K2"), lf_LFR_PK3: lf("K3", "CNPJ 34 · Empresa Fictícia · Itaú Empresa", VELHA), dp_rPK3: dp("K3") },
};
const db = instalarPool(criarBanco(modulos));
db.contas["u-dono"] = { id: "u-dono", nome: "Dono Fictício", perfil: "ADMIN", setores: [], pessoa_id: 16, status: "ativo" };
const estado = () => ({ saldosContas: db.mod.sc.saldosContas, px: db.mod.px.px, cp: db.mod.cp, ff: db.mod.ff, pf: db.mod.pf, pr: {}, rh: {} });
const nomeTela = (id, cta) => rotuloPixPadrao(estado(), db.mod.cp.destinos.find((d) => d.id === id), cta);
const repVe = (k, j) => contasPixDaLinha(db.mod.pag["lf_LFR_P" + k].linhas[j || 0], estadoDosModulos(db.mod)).contas[0];
const { editarAcerto } = await import("@/server/edicao-acerto");
const DONO = { id: "u-dono", nome: "Dono Fictício", perfil: "ADMIN", setores: [], pessoaId: 16 };
const editar = (k, linhas) => editarAcerto(DONO, { lfId: "LFR_P" + k, vez: "AUTO_LFR_P" + k, linhas }).then((j) => ({ ok: true, j }), (e) => ({ ok: false, erro: e.message }));
const linha = (conta, x) => Object.assign({ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent: 4100, data: "", conta }, x || {});

// 1. conta da empresa (o caso da Sharon)
const tela = nomeTela("dItx", "Itaú Titular PJ"); t("a tela usa mesmo o nome organizado (com •)", / • /.test(tela), tela);
let r = await editar("K1", [linha({ id: "dItx", cta: "Itaú Titular PJ", rot: tela })]);
let p = db.mod.pag.lf_LFR_PK1.linhas[0].partes[0], v = repVe("K1");
t("empresa: a edição entra", r.ok, r);
t("empresa: grava o texto do cadastro, nunca o nome da tela", p.descricao === "Itaú Titular PJ", p.descricao);
t("empresa: grava a identidade e a chave da conta nova", p.destinoId === "dItx" && p.contaId === "bitx" && p.contaOrigem === "sc" && p.pix && so(p.pix.chave) === so(CH(1)), p);
t("empresa: a representante vê a chave da conta nova", v && !v.naoAchou && !v.semChave && so(v.chaveBruta || v.chave) === so(CH(1)), v);
t("empresa: histórico com o texto do cadastro; valor, comprovante e confirmação não mudam", p.contaHist.length === 1 && p.contaHist[0].para === "Itaú Titular PJ" && p.valor === 41 && p.comprovante.url === comp.url && !p.ok, p.contaHist);
const dv = db.mod.pag.dp_rPK1.divisoes[0]; t("empresa: a divisão do pedido leva a identidade", dv.destinoId === "dItx" && dv.contaId === "bitx" && dv.conta === "Itaú Titular PJ", dv);

// 2. conta da família: duas contas do mesmo sócio, cada uma com a sua chave
r = await editar("K2", [linha({ id: "dSoc", cta: "Conta Fulano - Caixa", rot: nomeTela("dSoc", "Conta Fulano - Caixa") || "Fulano • Caixa" })]); v = repVe("K2");
t("família: a representante vê a chave da conta escolhida (nunca a da outra conta do sócio)", r.ok && v && so(v.chaveBruta || v.chave) === so(CH(4)), { r, v });

// 3. pagamento novo na edição
r = await editar("K3", [{ manter: true, de: [{ i: 0, j: 0 }] }, linha({ id: "dItx", cta: "Itaú Titular PJ", rot: tela }, { de: [], valorCent: 1000 })]);
const novas = db.mod.pag.lf_LFR_PK3.linhas.flatMap((q) => q.partes), nova = novas.find((q) => q.descricao === "Itaú Titular PJ");
t("pagamento novo: nasce com o texto do cadastro e a chave", r.ok && novas.length === 2 && nova && nova.contaId === "bitx" && nova.pix && so(nova.pix.chave) === so(CH(1)), { r, novas });
t("pagamento mantido: fica como estava", novas[0].contaId === "b34" && so(novas[0].pix.chave) === so(CH(0)) && !novas[0].contaHist, novas[0]);

// 4. trocar a conta (Conferência): a mesma regra
const c = { id: "dItx", cta: "Itaú Titular PJ", ...contaDoCadastro(estado(), { id: "dItx", cta: "Itaú Titular PJ" }, "pix") };
const tr = trocarContaParte(lf("K9", "Outra conta", VELHA), dp("K9"), { pid: "PK9", j: 0 }, c, { por: "x", ts: 5000 }), pt = tr.lf.linhas[0].partes[0];
t("trocar conta: identidade e chave da conta nova", tr.ok && pt.contaId === "bitx" && so(pt.pix.chave) === so(CH(1)) && pt.pix.em > pt.contaHist[0].ts && tr.dp.divisoes[0].contaId === "bitx", pt);

// 4b. trocar a conta de um acerto que JÁ passou pelo Editar acerto: a troca oficial fica gravada; a gravação comum continua sem desfazer a edição
const { trocarContaPagamento } = await import("@/server/edicao-acerto"), { gravarModulo } = await import("@/server/estado-modulo");
const antesTroca = JSON.parse(JSON.stringify(db.mod.pag.lf_LFR_PK1));
await trocarContaPagamento(DONO, { lfId: "LFR_PK1", pid: "PK1", j: 0, destinoId: "d34", conta: "Itaú Empresa" });
p = db.mod.pag.lf_LFR_PK1.linhas[0].partes[0]; v = repVe("K1");
t("trocar conta depois do Editar acerto: fica gravada e a representante vê a chave nova", p.contaId === "b34" && p.contaHist.length === 2 && so(v.chaveBruta || v.chave) === so(CH(0)) && db.mod.pag.dp_rPK1.divisoes[0].contaId === "b34", p);
t("trocar conta: valor, comprovante e confirmação não mudam", p.valor === 41 && p.comprovante.url === comp.url && !p.ok, p);
await gravarModulo("pag", { lf_LFR_PK1: antesTroca }, "chaves", "tela antiga");
t("tela com a cópia de antes não desfaz a troca", db.mod.pag.lf_LFR_PK1.linhas[0].partes[0].contaId === "b34", db.mod.pag.lf_LFR_PK1.linhas[0].partes[0]);

// 5. link e maquininha: só o texto, nunca chave; destino fora do cadastro: não inventa
const lk = contaDoCadastro(estado(), { id: "d34", cta: "Maquininha · Um", rot: "Máquina da representante" }, "credito");
t("maquininha: texto como veio e sem chave", lk.rot === "Máquina da representante" && lk.guarda === null, lk);
const { maquinaDaPontual } = await import("@/apps/montagem/lib/nome-conta"), { contaOficial } = await import("@/apps/montagem/domain/conta-oficial");
t("Getnet da Pontual: o servidor grava a máquina, nunca o Pix da Pontual", contaDoCadastro(estado(), { id: "d34", cta: "Maquininha · Getnet", rot: "Sorelly · Pontual" }, "debito").rot === "Getnet · Pontual");
t("o mesmo no link", contaDoCadastro(estado(), { id: "d34", cta: "Link · Getnet", rot: "Sorelly · Pontual" }, "link").rot === "Getnet · Pontual");
t("o texto gravado é reconhecido como maquininha", contaOficial("Getnet · Pontual", "debito").tipo === "maquininha");
t("máquina que não é da Pontual não muda de nome", maquinaDaPontual("Maquininha · Safra · Ana") === "" && maquinaDaPontual("Maquininha · Sicredi 59 · Vera") === "" && maquinaDaPontual("Bradesco Cielo 59") === "" && maquinaDaPontual("") === "");
t("destino fora do cadastro: nada é inventado", contaDoCadastro(estado(), { id: "nao-existe", cta: "x", rot: "x" }, "pix") === null);

console.warn = aviso; console.log("conta do Editar acerto: " + ok + " OK, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
