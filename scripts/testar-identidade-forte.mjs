// TESTE: os identificadores fortes da origem (arquivo e E2E do Pix; autorização e NSU do cartão) chegam aos motores e o pagamento manual é reutilizado
// só com identidade comprovada (29/12/2026, rodada 2). Dados FICTÍCIOS; só os motores (domain/pf.js, pix-identidade.js, passada-identidade.js). Nada toca banco nem rede.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-identidade-forte.mjs
import path from "node:path";
import { createJiti } from "jiti";
let ok = 0, falha = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  ok    "+n); } else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+JSON.stringify(x).slice(0, 500) : "")); } };
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { pfReduz, pfVazio } = await jiti.import("@/apps/montagem/domain/pf");
const { excecoesPix, provaDaOrigem, provaDaParte } = await jiti.import("@/apps/montagem/domain/pix-identidade");
const { fortesDe } = await jiti.import("@/apps/montagem/domain/passada-identidade");
const copia = (v) => JSON.parse(JSON.stringify(v));
const F1 = 901, F2 = 902, FMQ = 903, J = "2026-12-31";
const E_A = "E00000001202612141428AAAAAAAAAAA", E_B = "E00000002202612211308BBBBBBBBBBB";
const ARQ_A = "/api/arquivo/ar_aaaa1111bbbb2222.jpg", ARQ_B = "/api/arquivo/ar_cccc3333dddd4444.jpg";
function mundo(lancs){
  const pf = copia(pfVazio());
  pf.fornecedores = [[F1, "Fornecedor Pix Teste"], [F2, "Fornecedor Beta Teste"], [FMQ, "Fornecedor Maquininha Teste"]].map(([id, nome]) => ({ id, nome, cat: "Banho", tipo: "fornecedor", ciclo: { cortes: [31], prazoDias: 0, periodicidade: "mensal" }, formas: ["pix_revendedora"] }));
  pf.pedidos = [F1, F2, FMQ].map((id, i) => ({ id: 1+i, fornId: id, numero: "T"+id, data: "2026-12-01", nfTipo: "sem", comNF: 0, semNF: 50000, total: 50000, cnpj: "Sem NF", nfNum: "", parcelas: [{ venc: J, valor: 50000, forma: "pix_revendedora", conta: "—", status: "Pendente" }] }));
  pf.lancamentos = (lancs || []).map((l, i) => Object.assign({ id: 100+i, chave: l.fornId+"|"+J, mes: "2026-12", limite: J, conta: "Conta Teste", arqNome: "", arqTipo: "", arqData: "", arqKey: "", chavePix: "", conferido: false, conferidoEm: "" }, l));
  pf.mqFornId = FMQ; pf.mqPassadas = pf.mqPassadas || [];
  pf.seq = Object.assign({}, pf.seq, { L: 500, P: 50 });
  return pf;
}
const manual = (o) => Object.assign({ fornId: F1, data: "2026-12-14", revendedora: "Fulana Exemplo da Silva", valor: 2972.2, conferido: true, conferidoEm: "2026-12-14", arqKey: "an_manualteste0001", arqNome: "foto.jpeg", hist: [{ em: "2026-12-14", por: "Financeiro", antes: "Conferido" }] }, o);
const item = (o) => Object.assign({ origemPix: "rped1#0", fornId: F1, chave: "", valor: 2972.2, data: "2026-12-30", revendedora: "Fulana Exemplo da Silva", conta: "Conta Teste", por: "Financeiro" }, o);
const roda = (pf, itens, mq, extra) => { const r = pfReduz({ pf }, Object.assign({ op: "pix_dir", itens: itens || [], mq: mq || [] }, extra || {})); return { pf: (r.patch && r.patch.pf) || pf, mudou: !!(r.patch && r.patch.pf), msg: r.msg }; };
const vivos = (pf, f) => pf.lancamentos.filter((l) => !l.retirado && (f == null || l.fornId === f));
const soma = (pf, f) => Math.round(vivos(pf, f).reduce((s, l) => s + l.valor*100, 0))/100;
// origem: acerto fictício com a parte, o arquivo e a leitura conferida
const LF = (partes, o) => [Object.assign({ id: "LFR_PKIT1", nome: "Fulana Exemplo da Silva", linhas: [{ pid: "pid1", forma: "pix", valor: partes.reduce((s, p) => s + p.valor, 0), partes }] }, o)];
const parte = (v, o) => Object.assign({ valor: v, descricao: "Conta Teste", ok: true, comprovante: { nome: "c.jpg", url: ARQ_A }, confLeitura: { em: "2026-12-14", arq: "ar_aaaa1111bbbb2222.jpg", txid: E_A, valor: v } }, o);
const lf1 = { repId: "LFR_PKIT1", pid: "pid1" };

console.log("0) a prova sai da origem só quando o comprovante é do valor do item");
{ const p = provaDaOrigem(LF([parte(2972.2)]), lf1, { origemPix: "rped1#0", valor: 2972.2 }, 1).pix;
  t("parte com leitura do mesmo valor: arquivo e E2E seguem", p.e2e === E_A && p.arquivos[0] === ARQ_A, p);
  t("leitura de outro valor (um Pix que cobre mais de um pagamento): nada segue", !provaDaOrigem(LF([parte(2972.2, { confLeitura: { arq: "ar_aaaa1111bbbb2222.jpg", txid: E_A, valor: 5000 } })]), lf1, { origemPix: "rped1#0", valor: 2972.2 }, 1).pix.e2e);
  t("comprovante de lote: nada segue", !provaDaParte(parte(2972.2, { comprovanteLote: true }), 2972.2).pix.arquivos);
  t("comprovante sem leitura: nada segue", !provaDaParte(parte(2972.2, { confLeitura: null }), 2972.2).pix.arquivos);
  const pl = provaDaParte(parte(2972.2, { confLeitura: null }), 2972.2, { "ar_aaaa1111bbbb2222.jpg": { leitura: { txid: E_A, valor: 2972.2 } } }).pix;
  t("a leitura passada na ação também serve", pl.e2e === E_A, pl);
  t("sem parte ou sem vínculo: objeto vazio, nunca erro", JSON.stringify(provaDaOrigem(null, null, { valor: 1 }, 0)) === '{"pix":{},"mq":{}}');
  const m = provaDaParte({ valor: 90, aut: "123456", nsu: "000777" }, 90).mq; t("autorização e NSU da parte seguem para a passada", m.aut === "123456" && m.nsu === "000777", m); }

console.log("a) regressão (espelho dos dois acertos reais): Pix manual já lançado + confirmação no Direcionar com o mesmo E2E");
{ const base = mundo([manual({ e2e: E_A }), manual({ valor: 2470.8, data: "2026-12-21", revendedora: "Beltrana Exemplo Souza", arqKey: "an_manualteste0002", e2e: E_B })]);
  const antes = soma(base, F1), pr = provaDaOrigem(LF([parte(2972.2)]), lf1, { origemPix: "rped1#0", valor: 2972.2 }, 1).pix;
  const r = roda(base, [item(pr), item({ origemPix: "rped2#0", valor: 2470.8, revendedora: "Beltrana Exemplo Souza", e2e: E_B })]);
  t("continuam dois lançamentos (um por pagamento)", vivos(r.pf, F1).length === 2, vivos(r.pf, F1).length);
  t("a soma não dobra (R$ 5.443,00)", soma(r.pf, F1) === antes && antes === 5443, [antes, soma(r.pf, F1)]);
  t("as duas origens ficaram nos lançamentos manuais, pelo E2E", r.pf.lancamentos[0].origemPix === "rped1#0" && r.pf.lancamentos[1].origemPix === "rped2#0" && r.pf.lancamentos.every((l) => l.vinculoPix && l.vinculoPix.por === "e2e"), r.pf.lancamentos.map((l) => l.origemPix));
  t("conferência e anexo do manual preservados; nenhuma exceção", r.pf.lancamentos.every((l) => l.conferido && /^an_/.test(l.arqKey)) && excecoesPix(r.pf).length === 0);
  console.log("h) reenvio da mesma confirmação");
  const r2 = roda(r.pf, [item(pr), item({ origemPix: "rped2#0", valor: 2470.8, revendedora: "Beltrana Exemplo Souza", e2e: E_B })]);
  t("nada novo", !r2.mudou && vivos(r2.pf, F1).length === 2 && soma(r2.pf, F1) === 5443);
  console.log("e) edição posterior do valor do lançamento ligado");
  const ed = copia(r.pf); ed.lancamentos[0].valor = 2900; const r3 = roda(ed, [item(pr)]);
  t("a confirmação reenviada não cria outro nem desfaz a edição", vivos(r3.pf, F1).length === 2 && r3.pf.lancamentos[0].valor === 2900, vivos(r3.pf, F1).map((l) => l.valor));
  console.log("f) estorno / desfazer (pix_dir_desfaz)");
  const d = pfReduz({ pf: r.pf }, { op: "pix_dir_desfaz", id: "rped1", por: "Financeiro" }), pd = d.patch.pf, lm = pd.lancamentos.find((l) => l.id === 100);
  t("o lançamento manual não é apagado (fica retirado, com conferência, anexo e histórico)", !!lm && lm.retirado === true && lm.conferido === true && lm.arqKey === "an_manualteste0001" && lm.hist.length >= 3, lm);
  t("o saldo volta: só o outro pagamento abate", soma(pd, F1) === 2470.8, soma(pd, F1));
  const rc = roda(pd, [item(pr)]);
  t("confirmar de novo devolve o MESMO lançamento (nunca em dobro)", vivos(rc.pf, F1).length === 2 && soma(rc.pf, F1) === 5443 && rc.pf.lancamentos.length === 2, [vivos(rc.pf, F1).length, soma(rc.pf, F1)]);
  console.log("g) exclusão do manual depois do vínculo");
  const ex = copia(r.pf); ex.lancamentos = ex.lancamentos.filter((l) => l.id !== 100); const rg = roda(ex, [item(pr)]);
  t("o Pix confirmado volta a abater uma vez só", vivos(rg.pf, F1).filter((l) => l.origemPix === "rped1#0").length === 1 && soma(rg.pf, F1) === 5443, [vivos(rg.pf, F1).length, soma(rg.pf, F1)]);
  console.log("i) dois operadores confirmam ao mesmo tempo sobre a mesma base");
  const o1 = roda(copia(base), [item(pr)]).pf, o2 = roda(copia(base), [item(Object.assign({}, pr, { por: "Outro Operador" }))]).pf, porId = {};
  o1.lancamentos.concat(o2.lancamentos).forEach((l) => { porId[l.id] = l; }); const junto = Object.assign({}, o2, { lancamentos: Object.keys(porId).map((k) => porId[k]) });
  t("juntando as duas cópias: sem segunda baixa", vivos(junto, F1).length === 2 && soma(junto, F1) === 5443, [vivos(junto, F1).length, soma(junto, F1)]);
  t("e a confirmação aplicada de novo sobre a junção não muda nada", !roda(junto, [item(pr)]).mudou); }

console.log("b) o mesmo caso SEM identificador: exceção, zero lançamento novo, nunca vínculo por valor, nome ou data");
{ const base = mundo([manual({})]), r = roda(base, [item({})]);
  t("um lançamento só; soma igual", vivos(r.pf, F1).length === 1 && soma(r.pf, F1) === 2972.2, vivos(r.pf, F1).length);
  t("o manual NÃO foi ligado (sem origem, sem vínculo)", !r.pf.lancamentos[0].origemPix && !r.pf.lancamentos[0].vinculoPix, r.pf.lancamentos[0]);
  t("virou exceção visível", excecoesPix(r.pf).length === 1 && excecoesPix(r.pf)[0].motivo === "mesmo-valor-manual", excecoesPix(r.pf));
  const so = roda(mundo([manual({ data: "2026-12-30" })]), [item({ e2e: E_A })]);
  t("identificador só de um lado (manual sem E2E): não liga, exceção", !so.pf.lancamentos[0].origemPix && vivos(so.pf, F1).length === 1 && excecoesPix(so.pf).length === 1, so.pf.lancamentos[0]); }

console.log("c) pagamento repartido: o filho não é cobrado como total nem ligado ao pai errado");
{ const pr = { arquivos: [ARQ_A], e2e: E_A };
  const r = roda(mundo([manual({ valor: 1000, e2e: E_A })]), [item(Object.assign({ origemPix: "rped3#0", valor: 600 }, pr)), item(Object.assign({ origemPix: "rped3#1", valor: 400, fornId: F2 }, pr))]);
  t("manual do total + duas divisões do mesmo Pix: nada criado, manual não ligado, duas exceções", r.pf.lancamentos.length === 1 && !r.pf.lancamentos[0].origemPix && soma(r.pf) === 1000 && excecoesPix(r.pf).length === 2, [r.pf.lancamentos.length, excecoesPix(r.pf).map((x) => x.motivo)]);
  const s = roda(mundo([]), [item(Object.assign({ origemPix: "rped3#0", valor: 600 }, pr))]), l0 = s.pf.lancamentos[0]; l0.arqData = ARQ_A; l0.e2e = E_A;   // a primeira divisão recebeu o comprovante
  const s2 = roda(s.pf, [item(Object.assign({ origemPix: "rped3#1", valor: 400, fornId: F2 }, pr))]);
  t("sem manual: cada divisão vira o SEU lançamento (o mesmo comprovante não segura a irmã)", vivos(s2.pf, F1).length === 1 && vivos(s2.pf, F2).length === 1 && soma(s2.pf) === 1000 && excecoesPix(s2.pf).length === 0, [vivos(s2.pf).map((l) => l.valor), excecoesPix(s2.pf)]);
  const s3 = roda(s.pf, [item(Object.assign({ origemPix: "rped3#1", valor: 600 }, pr))]);
  t("duas divisões iguais do mesmo pedido para o mesmo cadastro: duas (são partes, não repetição)", vivos(s3.pf, F1).length === 2 && soma(s3.pf, F1) === 1200, vivos(s3.pf, F1).map((l) => l.valor));
  const partes = LF([parte(600, { confLeitura: { arq: "ar_aaaa1111bbbb2222.jpg", txid: E_A, valor: 600 } }), parte(400, { comprovante: { nome: "d.jpg", url: ARQ_B }, confLeitura: { arq: "ar_cccc3333dddd4444.jpg", txid: E_B, valor: 400 } })]);
  t("duas partes, dois comprovantes: cada divisão leva a prova da SUA parte", provaDaOrigem(partes, lf1, { origemPix: "rped3#0", valor: 600 }, 2).pix.e2e === E_A && provaDaOrigem(partes, lf1, { origemPix: "rped3#1", valor: 400 }, 2).pix.e2e === E_B);
  t("uma parte de R$ 1.000,00 repartida em duas divisões: o comprovante do total não prova a divisão", !provaDaOrigem(LF([parte(1000)]), lf1, { origemPix: "rped3#0", valor: 600 }, 2).pix.e2e); }

console.log("d) dois pagamentos iguais legítimos (mesmo valor, nome e dia; E2E diferentes)");
{ const r = roda(mundo([]), [item({ origemPix: "rped4#0", e2e: E_A, data: "2026-12-14" }), item({ origemPix: "rped5#0", e2e: E_B, data: "2026-12-14" })]);
  t("dois lançamentos", vivos(r.pf, F1).length === 2 && soma(r.pf, F1) === 5944.4, vivos(r.pf, F1).length);
  const m = roda(mundo([manual({ e2e: E_A })]), [item({ origemPix: "rped5#0", e2e: E_B, data: "2026-12-14" })]);
  t("manual com E2E diferente do confirmado: são dois Pix, entra o segundo e o manual fica intacto", vivos(m.pf, F1).length === 2 && !m.pf.lancamentos[0].origemPix && excecoesPix(m.pf).length === 0, [vivos(m.pf, F1).length, excecoesPix(m.pf)]); }

console.log("j) duas vendas de cartão legítimas: mesmo valor, mesmo dia, autorizações diferentes");
{ const mq = (o) => Object.assign({ origemPix: "rped6#0", rev: "Fulana Exemplo", valor: 150, data: "2026-12-14", via: "cartao", conta: "Getnet · Loja Teste" }, o);
  const r = roda(mundo([]), [], [mq({ aut: "111111" }), mq({ origemPix: "rped7#0", aut: "222222" })]);
  t("duas passadas, nenhuma descartada", r.pf.mqPassadas.length === 2 && r.pf.mqPassadas.reduce((s, p) => s + p.valor, 0) === 300, r.pf.mqPassadas);
  t("a autorização da origem virou identidade da passada (adquirente + data + código)", fortesDe(r.pf.mqPassadas[0]).indexOf("aut:getnet:2026-12-14:111111") >= 0, fortesDe(r.pf.mqPassadas[0]));
  const r2 = roda(r.pf, [], [mq({ origemPix: "rped8#0", aut: "111111" })]);
  t("a MESMA autorização por outra origem não entra de novo", r2.pf.mqPassadas.length === 2, r2.pf.mqPassadas.length);
  const r3 = roda(r.pf, [], [mq({ origemPix: "rped9#0" })]);
  t("sem autorização, mesmo valor e mesmo dia: entra (valor igual nunca descarta venda)", r3.pf.mqPassadas.length === 3, r3.pf.mqPassadas.length); }

console.log("k) Pix do fornecedor x maquininha / link do mesmo nome: um não vira o outro");
{ const r = roda(mundo([]), [item({ origemPix: "rped10#0", valor: 500, conta: "Loja Acessórios Teste · Pix" })], [{ origemPix: "rped10#1", rev: "Fulana Exemplo", valor: 300, data: "2026-12-14", via: "link", conta: "Getnet · Loja Acessórios Teste" }]);
  t("o Pix virou lançamento do fornecedor do Pix e não virou passada", vivos(r.pf, F1).length === 1 && vivos(r.pf, F1)[0].valor === 500 && vivos(r.pf, FMQ).length === 0, vivos(r.pf).map((l) => [l.fornId, l.valor]));
  t("o link virou UMA passada da maquininha (R$ 300,00) e não virou lançamento de Pix", r.pf.mqPassadas.length === 1 && r.pf.mqPassadas[0].valor === 300 && /^Link de pagamento/.test(r.pf.mqPassadas[0].maq) && vivos(r.pf).length === 1, r.pf.mqPassadas);
  const o = roda(mundo([]), [], [{ origemPix: "rped11#0", rev: "Fulana Exemplo", valor: 300, data: "2026-12-14", via: "cartao", conta: "Stone · Outra Empresa Teste" }]);
  t("cartão de outra empresa não vira passada desta maquininha", o.pf.mqPassadas.length === 0, o.pf.mqPassadas); }

console.log("\n"+ok+" ok, "+falha+" falha(s)");
process.exit(falha ? 1 : 0);
