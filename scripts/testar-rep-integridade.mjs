// TESTE: integridade entre pedido, lançamento e comprovante (20/12/2026, rodada do Direcionar). Peças puras e a trava do arquivo que não existe. Dados fictícios; não toca banco.
//   E. descrição da conta sem repetir ("Conta · Conta")      domain/rep-rotulo-conta.js
//   B. pedido direcionado sem lançamento (detector)            domain/rep-integridade.js › pedidosSemLancamento
//   D. mesmo arquivo ou mesma transação em pagamentos diferentes  repeticoesDeComprovante, valorComprovadoCent, ondeJaEsta
//   F. pedido na fila com o lançamento resolvido; dois pedidos para a mesma linha  incoerenciasPedidoLancamento (+ reprodução no reducer, informativa)
//   A. anexo preso na origem (detector e regra pura)           domain/anexo-rep-lancamento.js
//   C. confirmar exige o arquivo de verdade                    server/trava-confirmar-anexo.js
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-rep-integridade.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const R = await jiti.import("@/apps/montagem/domain/rep-rotulo-conta");
const I = await jiti.import("@/apps/montagem/domain/rep-integridade");
const An = await jiti.import("@/apps/montagem/domain/anexo-rep-lancamento");
const T = await jiti.import("@/server/trava-confirmar-anexo");
let ok = 0, falhou = 0; const conf = (nome, cond, extra) => { if (cond) ok++; else { falhou++; console.log("FALHOU:", nome, extra === undefined ? "" : JSON.stringify(extra).slice(0, 600)); } };
const copia = (o) => JSON.parse(JSON.stringify(o));
const link = (c) => "/api/arquivo/ar_" + c.repeat(32) + ".jpg", arq = (c) => "ar_" + c.repeat(32) + ".jpg", id = (c) => "ar_" + c.repeat(32);
const A = { nome: "a.jpg", url: link("a") }, B = { nome: "b.jpg", url: link("b") };

// ---------- E. DESCRIÇÃO DA CONTA ----------
conf("E: destino e conta iguais não repetem", R.descricaoDaConta("Conta Um", "Conta Um") === "Conta Um");
conf("E: igual sem olhar maiúscula, acento e espaço", R.descricaoDaConta("Itaú  Teste PJ", "itau teste pj") === "Itaú  Teste PJ".trim());
conf("E: destino e conta diferentes ficam como sempre", R.descricaoDaConta("Sorelly", "Sicredi 34") === "Sorelly · Sicredi 34");
conf("E: sem conta fica só o destino", R.descricaoDaConta("Sorelly", "") === "Sorelly" && R.descricaoDaConta("Sorelly", null) === "Sorelly");
conf("E: destino que já termina com a conta não repete", R.descricaoDaConta("Sorelly · Sicredi 34", "Sicredi 34") === "Sorelly · Sicredi 34");
conf("E: várias divisões", R.descricaoDasDivisoes([{ destinoId: "a", conta: "Conta Um" }, { destinoId: "b", conta: "Sicredi 34" }], (x) => ({ a: "Conta Um", b: "Sorelly" }[x])) === "Conta Um + Sorelly · Sicredi 34");
conf("E: texto antigo gravado: tira só a repetição", R.descricaoSemRepeticao("Conta Um · Conta Um") === "Conta Um" && R.descricaoSemRepeticao("Conta Um · conta um + Sorelly · Sicredi 34") === "Conta Um + Sorelly · Sicredi 34" && R.descricaoSemRepeticao("Sorelly · Sicredi 34") === "Sorelly · Sicredi 34");
conf("E: sabe dizer se o texto repete", R.descricaoRepetida("Conta Um · Conta Um") && !R.descricaoRepetida("Sorelly · Sicredi 34") && !R.descricaoRepetida(""));
conf("E: valor diferente só no nome parecido não junta", R.descricaoDaConta("Conta Um", "Conta Um PJ") === "Conta Um · Conta Um PJ");

// ---------- B. PEDIDO SEM LANÇAMENTO ----------
const dp = (pid, x) => Object.assign({ id: "r" + pid, pid, origem: "rep", kitId: "K1", forma: "pix", valor: 100, status: "direcionado", divisoes: [{ destinoId: "a", valor: 100, conta: "Conta Um" }], recebidoEm: 5 }, x);
const lin = (pid, partes, x) => Object.assign({ tipo: "pagamento", forma: "pix", pid, valor: partes.reduce((n, q) => n + q.valor, 0), partes }, x);
const pt = (x) => Object.assign({ descricao: "", valor: 100, ok: false, comprovante: null }, x);
const acerto = { id: "A1", tipo: "acerto", kitId: "K1", pagamentos: [{ pid: "p1", forma: "pix", valor: 100, data: "2026-12-15", anexo: { nome: "a.jpg", dados: A.url } }] };
let pag = { dp_rp1: dp("p1") };
let b = I.pedidosSemLancamento(pag, { K1: acerto }, () => "Conta Um");
conf("B: pedido direcionado sem lançamento aparece", b.length === 1 && b[0].caso === "sem-lancamento" && b[0].pid === "p1" && b[0].valorCent === 10000, b);
conf("B: a proposta traz a linha pronta, com o comprovante do acerto e a conta sem repetir", b[0].linha && b[0].linha.pid === "p1" && b[0].linha.partes[0].comprovante.url === A.url && b[0].linha.partes[0].descricao === "Conta Um" && b[0].linha.partes[0].ok === false, b[0]);
conf("B: a ação fala em criar o lançamento e carimbar o número", /Criar o lançamento/.test(b[0].acao) && /carimbar o número/.test(b[0].acao), b[0].acao);
conf("B: o detector não muda o que leu", JSON.stringify(pag) === JSON.stringify({ dp_rp1: dp("p1") }));
pag = { dp_rp1: dp("p1"), lf_LFR_PK1: { id: "LFR_PK1", origem: "rep", linhas: [lin("p2", [pt()])] } };
b = I.pedidosSemLancamento(pag, { K1: acerto });
conf("B: lançamento existe e a linha do pedido não: caso sem-linha", b.length === 1 && b[0].caso === "sem-linha" && /Criar a linha/.test(b[0].acao), b);
pag.lf_LFR_PK1.linhas.push(lin("p1", [pt()]));
conf("B: com a linha, não aparece", I.pedidosSemLancamento(pag, { K1: acerto }).length === 0);
pag = { dp_rp1: dp("p1", { status: "cancelado" }), dp_rp3: dp("p3", { juntadoA: "rp1" }), dp_PIx: { id: "PIx", origem: "interno", internoId: "x", status: "fila" } };
conf("B: cancelado, juntado e pedido do atendimento interno ficam de fora", I.pedidosSemLancamento(pag, {}).length === 0);
b = I.pedidosSemLancamento({ dp_rp1: dp("p1") }, {});
conf("B: sem acerto gravado, a decisão fica com o Financeiro (sem linha proposta)", b.length === 1 && b[0].linha === null && b[0].origem === null && /Financeiro decide/.test(b[0].acao), b);
b = I.pedidosSemLancamento({ dp_rp1: dp("p1"), lf_LFR_PK1: { id: "LFR_PK1", origem: "rep", linhas: [], edAcerto: { retirados: { p1: { ts: 1 } } } } }, { K1: acerto });
conf("B: pagamento retirado pela edição da direção: não propõe recriar a linha", b.length === 1 && b[0].retirado === true && b[0].linha === null, b);

// ---------- D. MESMO ARQUIVO OU MESMA TRANSAÇÃO ----------
const lf = (n, linhas) => ({ id: "L" + n, origem: "rep", numeroAcerto: n, linhas });
pag = { lf_LFR_PK1: lf(1, [lin("p1", [pt({ valor: 60, comprovante: A })]), lin("p2", [pt({ valor: 40, comprovante: A })])]) };
let d = I.repeticoesDeComprovante(pag, { [arq("a")]: { valor: 100 } });
conf("D: mesmo arquivo em dois pagamentos do mesmo acerto, soma dentro do valor lido = rateio", d.length === 1 && d[0].situacao === "rateio" && d[0].mesmoAcerto && d[0].somaCent === 10000 && d[0].valorLidoCent === 10000, d);
d = I.repeticoesDeComprovante(pag, { [arq("a")]: { valor: 60 } });
conf("D: soma maior que o valor lido = excede", d.length === 1 && d[0].situacao === "excede", d);
d = I.repeticoesDeComprovante(pag, {});
conf("D: sem leitura não acusa nem libera: sem-leitura", d.length === 1 && d[0].situacao === "sem-leitura", d);
pag = { lf_LFR_PK1: lf(1, [lin("p1", [pt({ comprovante: A })])]), lf_LFR_PK2: lf(2, [lin("p7", [pt({ comprovante: A })])]) };
d = I.repeticoesDeComprovante(pag, { [arq("a")]: { valor: 100 } });
conf("D: mesmo arquivo em acertos diferentes = outro-acerto", d.length === 1 && d[0].situacao === "outro-acerto" && !d[0].mesmoAcerto, d);
pag = { lf_LFR_PK1: lf(1, [lin("p1", [pt({ comprovante: A })])]), lf_LFR_PK2: lf(2, [lin("p7", [pt({ comprovante: B })])]) };
d = I.repeticoesDeComprovante(pag, { [arq("a")]: { valor: 100, txid: "E123 4567 890" }, [arq("b")]: { valor: 100, txid: "e1234567890" } });
conf("D: arquivos diferentes da MESMA transação casam pelo identificador lido", d.length === 1 && d[0].tipo === "transacao" && d[0].arquivos.length === 2 && d[0].situacao === "outro-acerto", d);
conf("D: identificador curto demais não vale como transação", I.chaveTransacao({ txid: "123" }) === "" && I.chaveTransacao({ txid: " e12 345678 " }) === "E12345678");
pag = { lf_LFR_PK1: lf(1, [lin("p1", [pt({ comprovante: A }), pt({ valor: 50, comprovante: A })])]) };
conf("D: duas partes do MESMO pagamento com o mesmo arquivo não são repetição", I.repeticoesDeComprovante(pag, {}).length === 0);
pag = { lf_LFR_PK1: lf(1, [lin("p1", [pt({ comprovante: Object.assign({ sha256: "h1" }, A) })])]), lf_LFR_PK2: lf(2, [lin("p7", [pt({ comprovante: Object.assign({ sha256: "h1" }, B) })])]) };
d = I.repeticoesDeComprovante(pag, {});
conf("D: campo opcional sha256 (bytes originais) casa o mesmo arquivo recomprimido", d.length === 1 && d[0].tipo === "sha", d);
conf("D: a mesma transação nunca soma duas vezes", I.valorComprovadoCent([A, B, A], { [arq("a")]: { valor: 100, txid: "E1234567890" }, [arq("b")]: { valor: 100, txid: "E1234567890" } }) === 10000);
conf("D: transações diferentes somam; arquivo sem leitura não prova valor", I.valorComprovadoCent([A, B, { nome: "c.jpg", url: link("c") }], { [arq("a")]: { valor: 100, txid: "E1234567890" }, [arq("b")]: { valor: 50, txid: "E0000000001" } }) === 15000);
pag = { lf_LFR_PK1: lf(1, [lin("p1", [pt()]), lin("p2", [pt({ comprovante: A, ok: true })])]), lf_LFR_PK2: lf(2, [lin("p7", [pt({ comprovante: A })])]) };
d = I.ondeJaEsta(pag, { lf: "lf_LFR_PK1", pid: "p1" }, A);
conf("D: sinal no envio: diz onde o arquivo já está, e se é o mesmo acerto", d.length === 2 && d.some((x) => x.mesmoAcerto && x.pid === "p2" && x.ok) && d.some((x) => !x.mesmoAcerto && x.pid === "p7"), d);
conf("D: o próprio pagamento não conta; arquivo novo não sinaliza", I.ondeJaEsta(pag, { lf: "lf_LFR_PK1", pid: "p2" }, A).length === 1 && I.ondeJaEsta(pag, { lf: "lf_LFR_PK1", pid: "p1" }, B).length === 0);

// ---------- F. ESTADOS INCOERENTES ----------
// F1 (atendimento interno): pedido na fila cobrindo as linhas 1 e 2; a linha 1 ganhou conta pela edição do acerto, a 2 (brinde) ainda não
const lfInt = { id: "LFX1", internoId: "X1", numeroAcerto: 11, linhas: [
  { tipo: "pagamento", forma: "dinheiro", valor: 30, partes: [{ ok: true, valor: 30, descricao: "DINHEIRO" }] },
  { tipo: "pagamento", forma: "pix", valor: 200, partes: [{ ok: true, valor: 200, descricao: "Conta Um", comprovante: A }] },
  { tipo: "brinde", forma: "", valor: 8, partes: [{ ok: false, valor: 8, descricao: "", comprovante: null }] }] };
pag = { lf_LFX1: copia(lfInt), dp_PIX1: { id: "PIX1", origem: "interno", internoId: "X1", status: "fila", linhas: [1, 2], valor: 208, numeroAcerto: 11 } };
let f = I.incoerenciasPedidoLancamento(pag);
conf("F: pedido na fila com linha já resolvida no lançamento aparece, marcado como parcial", f.length === 1 && f[0].tipo === "fila-resolvida" && f[0].parcial === true && f[0].linhas.join() === "1", f);
pag.lf_LFX1.linhas[2].partes[0] = { ok: true, valor: 8, descricao: "Conta Um" };
f = I.incoerenciasPedidoLancamento(pag);
conf("F: todas as linhas resolvidas: proposta de tirar o pedido da fila", f.length === 1 && f[0].parcial === false && /tirar o pedido da fila/.test(f[0].acao), f);
pag.dp_PIX1.status = "direcionado";
conf("F: pedido direcionado com o lançamento resolvido é coerente", I.incoerenciasPedidoLancamento(pag).length === 0);
// F2: dois pedidos ativos para a mesma linha do brinde
pag = { lf_LFX1: copia(lfInt), dp_PIX1: { id: "PIX1", origem: "interno", internoId: "X1", status: "direcionado", linhas: [1] }, "dp_PIX1~2": { id: "PIX1~2", origem: "interno", internoId: "X1", status: "direcionado", linhas: [2], valor: 8 }, dp_PBX1: { id: "PBX1", origem: "interno", internoId: "X1", status: "fila", linhas: [2], valor: 8 } };
f = I.incoerenciasPedidoLancamento(pag).filter((x) => x.tipo === "linha-repetida");
conf("F: dois pedidos ativos para a mesma linha aparecem uma vez, com os dois pedidos", f.length === 1 && f[0].pedidos.length === 2 && f[0].linhas[0] === 2 && f[0].valorCent === 800, f);
pag.dp_PBX1.status = "cancelado";
conf("F: com um deles cancelado, some", I.incoerenciasPedidoLancamento(pag).filter((x) => x.tipo === "linha-repetida").length === 0);
// F2 no fluxo de verdade (reducer, área de outro agente): INFORMATIVO, não reprova este teste. Pedido do brinde já direcionado + FIN_FILA = segundo pedido para a mesma linha.
try {
  const mod = await jiti.import("@/apps/montagem/state/reducer"), reducer = mod.reducer || mod.default;
  const s0 = { dp: { pix: [{ id: "PIX1", origem: "interno", internoId: "X1", status: "direcionado", linhas: [1], partes: [{ forma: "pix", valor: 200 }], valor: 200, divisoes: [{ destinoId: "a", valor: 200 }] },
    { id: "PIX1~2", origem: "interno", internoId: "X1", status: "direcionado", linhas: [2], partes: [{ forma: "pix", valor: 8, brinde: true }], valor: 8, divisoes: [{ destinoId: "a", valor: 8 }] }], regras: [] },
    lancFin: [copia(lfInt)], internos: [], cp: { destinos: [] }, acertosConsignado: [] };
  s0.lancFin[0].linhas[1].partes[0].ok = false;
  const s1 = reducer(s0, { type: "FIN_FILA", internoId: "X1" });
  const pg2 = {}; (s1.dp.pix || []).forEach((x) => { pg2["dp_" + x.id] = x; }); pg2.lf_LFX1 = s1.lancFin[0];
  const rep2 = I.incoerenciasPedidoLancamento(pg2).filter((x) => x.tipo === "linha-repetida");
  console.log("INFORMATIVO F (reducer FIN_FILA, área de outro agente): pedido do brinde já direcionado + FIN_FILA " + (rep2.length ? "CRIA um segundo pedido para a mesma linha (" + rep2[0].pedidos.join(" e ") + "). Defeito reproduzido; correção pedida ao coordenador." : "não cria segundo pedido (corrigido)."));
} catch (e) { console.log("INFORMATIVO F: o reducer não carregou neste teste (" + String((e && e.message) || e).slice(0, 120) + ")"); }
// P7 (detector): pedido cancelado por pagamento excluído cujo código voltou ao lançamento
pag = { lf_LFR_PK1: lf(1, [lin("p1", [pt()])]), dp_rp1: dp("p1", { status: "cancelado", canceladoPor: "Automático · pagamento excluído", divisoes: [] }) };
f = I.incoerenciasPedidoLancamento(pag);
conf("P7 (detector): pedido cancelado por pagamento excluído com a linha de volta aparece", f.length === 1 && f[0].tipo === "cancelado-com-linha" && f[0].pedido === "dp_rp1", f);
pag.dp_rp1.canceladoPor = "Lucas"; pag.dp_rp1.motivoCancelamento = "Pedido repetido";
conf("P7 (detector): cancelado pelo Financeiro não aparece", I.incoerenciasPedidoLancamento(pag).length === 0);

// ---------- A. ANEXO PRESO NA ORIGEM (peça pura) ----------
const lfA = { id: "LFR_PK1", origem: "rep", linhas: [lin("p1", [pt({ descricao: "Conta Um" })]), lin("p2", [pt({ comprovante: B })])] };
const pgs = [{ pid: "p1", forma: "pix", valor: 100, anexo: { nome: "a.jpg", dados: A.url } }, { pid: "p2", forma: "pix", valor: 100, anexo: { nome: "b.jpg", dados: B.url } }];
let pr = An.anexosPresosNaOrigem(lfA, pgs, { de: "acerto", dps: { p1: dp("p1"), p2: dp("p2") } });
conf("A: o detector acha só o pagamento em que o arquivo ficou na origem", pr.levar.length === 1 && pr.levar[0].pid === "p1" && pr.levar[0].tipo === "tardio", pr);
const antes = JSON.stringify(lfA), x = An.levarAnexosAoLancamento(lfA, pgs, { de: "acerto", dps: { p1: dp("p1"), p2: dp("p2") }, ts: 9, por: "Teste" });
conf("A: a regra pura devolve cópia; o que entrou não muda", JSON.stringify(lfA) === antes && x.lf.linhas[0].partes[0].comprovante.url === A.url && x.lf.linhas[1] === lfA.linhas[1], x.feitos);
conf("A: a origem é o acerto gravado; sem ele, o rascunho; acerto cancelado não vale", An.pagamentosDaOrigem({ pagamentos: pgs }, { acertoForm: { pagamentos: [] } }).de === "acerto" && An.pagamentosDaOrigem(null, { acertoForm: { pagamentos: pgs } }).de === "rascunho" && An.pagamentosDaOrigem({ cancelado: { em: 1 }, pagamentos: pgs }, null).lista.length === 0);
conf("A: anexo do setor de links (sem arquivo) não vira comprovante", An.comprovanteDoAnexo({ nome: "x.pdf", link: "L1" }) === null && An.comprovanteDoAnexo({ nome: "a.jpg", dados: A.url }).url === A.url);

// ---------- C. CONFIRMAR EXIGE O ARQUIVO DE VERDADE ----------
const lfC = (partes, x) => ({ lf_L1: Object.assign({ id: "L1", conferido: false, linhas: [Object.assign({ tipo: "pagamento", forma: "pix", valor: 100, pid: "p1", partes }, x)] }) });
const sqlCom = (ids, quebra) => { const feitas = []; const sql = async (t, p) => { feitas.push(String(t)); if (/select id from sorelly\.anexo_modulo/.test(t)) { if (quebra) throw new Error("tabela fora"); return { rows: ids.filter((i) => p[0].includes(i)).map((i) => ({ id: i })) }; } return { rows: [] }; }; sql.feitas = feitas; return sql; };
const avisoDoNode = console.warn; console.warn = () => {};
let g = lfC([pt({ comprovante: A })]), n = lfC([pt({ comprovante: A, ok: true, confPor: "Fin", confEm: "x", confTs: 5, confOrigem: "tela" })]);
conf("C: lista só a confirmação nova com arquivo conferível", T.confirmacoesAConferir(g, n).length === 1 && T.confirmacoesAConferir(g, n)[0].ids[0] === id("a"));
let m = await T.travarConfirmacaoAnexoInexistente(sqlCom([]), g, n, ["lf_L1"]), q = n.lf_L1.linhas[0].partes[0];
conf("C: arquivo que não existe: a confirmação volta ao que estava, sem os carimbos", m.length === 1 && q.ok === false && !("confPor" in q) && !("confTs" in q) && q.comprovante.url === A.url, q);
n = lfC([pt({ comprovante: A, ok: true, confPor: "Fin" })]); m = await T.travarConfirmacaoAnexoInexistente(sqlCom([id("a")]), g, n, ["lf_L1"]);
conf("C: arquivo existe: confirma", m.length === 0 && n.lf_L1.linhas[0].partes[0].ok === true);
n = lfC([pt({ comprovante: A, extras: [B], ok: true })]); m = await T.travarConfirmacaoAnexoInexistente(sqlCom([id("b")]), g, n, ["lf_L1"]);
conf("C: um dos arquivos existe (comprovante a mais): confirma", m.length === 0 && n.lf_L1.linhas[0].partes[0].ok === true);
g = lfC([pt({ comprovante: null })], { forma: "dinheiro" }); n = lfC([pt({ comprovante: null, ok: true })], { forma: "dinheiro" });
let s = sqlCom([]); m = await T.travarConfirmacaoAnexoInexistente(s, g, n, ["lf_L1"]);
conf("C: dinheiro não exige arquivo (nem consulta o banco)", m.length === 0 && n.lf_L1.linhas[0].partes[0].ok === true && s.feitas.length === 0);
g = lfC([pt({ comprovante: A })]); n = lfC([pt({ comprovante: A, ok: true, conc: { id: "e1" } })]); m = await T.travarConfirmacaoAnexoInexistente(sqlCom([]), g, n, ["lf_L1"]);
conf("C: parte conciliada pelo extrato não é barrada", m.length === 0 && n.lf_L1.linhas[0].partes[0].ok === true);
g = lfC([pt({ comprovante: A, ok: true })]); n = lfC([pt({ comprovante: A, ok: true })]); m = await T.travarConfirmacaoAnexoInexistente(sqlCom([]), g, n, ["lf_L1"]);
conf("C: o que já estava confirmado não é desfeito", m.length === 0 && n.lf_L1.linhas[0].partes[0].ok === true);
g = lfC([pt({ comprovante: null })]); n = lfC([pt({ comprovante: { nome: "n.jpg", url: "data:image/jpeg;base64,AAAA" }, ok: true })]); s = sqlCom([]); m = await T.travarConfirmacaoAnexoInexistente(s, g, n, ["lf_L1"]);
conf("C: arquivo embutido (gravado nesta mesma gravação) não é barrado", m.length === 0 && n.lf_L1.linhas[0].partes[0].ok === true && s.feitas.length === 0);
g = lfC([pt({ comprovante: A })]); n = lfC([pt({ comprovante: A, ok: true })]); m = await T.travarConfirmacaoAnexoInexistente(sqlCom([], true), g, n, ["lf_L1"]);
conf("C: falha na consulta não recusa nem desfaz a confirmação", m.length === 0 && n.lf_L1.linhas[0].partes[0].ok === true);
g = lfC([pt({ comprovante: A }), pt({ valor: 50, comprovante: B })]); n = lfC([pt({ comprovante: A, ok: true }), pt({ valor: 50, comprovante: B, ok: true })]); n.lf_L1.conferido = true; n.lf_L1.conferidoPor = "Fin";
m = await T.travarConfirmacaoAnexoInexistente(sqlCom([id("b")]), g, n, ["lf_L1"]);
conf("C: só a parte sem arquivo volta; a outra confirma; o lançamento não fica conferido", m.length === 1 && m[0].parte === 0 && n.lf_L1.linhas[0].partes[0].ok === false && n.lf_L1.linhas[0].partes[1].ok === true && n.lf_L1.conferido === false && !("conferidoPor" in n.lf_L1), n.lf_L1);
g = { lf_L1: { id: "L1", linhas: [] } }; n = lfC([pt({ comprovante: A, ok: true })]); m = await T.travarConfirmacaoAnexoInexistente(sqlCom([]), g, n, ["lf_L1"]);
conf("C: linha nova (não existia guardada) fica como chegou", m.length === 0);
console.warn = avisoDoNode;

console.log(falhou ? "INTEGRIDADE REP: " + ok + " certas, " + falhou + " FALHARAM" : "INTEGRIDADE REP OK: " + ok + " conferências certas, 0 falharam");
process.exit(falhou ? 1 : 0);
