// TESTE: ANEXO QUE FICOU NA ORIGEM chega ao lançamento (20/12/2026, rodada do Direcionar, defeito A), pagamento excluído (P5), o mesmo código de pagamento que volta (P7)
// e o aviso de arquivo repetido (defeito D). Roda a gravação de verdade (src/server/rep-pag.js + estado-modulo.js) num banco de mentira, em memória. Dados fictícios.
// Não toca em banco real. Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-anexo-tardio-rep.mjs   (saída 1 = alguma conferência falhou)
// BASE=<pasta de outra cópia do projeto> roda as mesmas conferências contra o servidor daquela cópia (evidência do "antes").
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.env.BASE || process.cwd(), guard = {}, copia = (o) => JSON.parse(JSON.stringify(o));
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
delete process.env.DATABASE_URL; delete process.env.SIMULACAO_ACERTOS;   // garantia: este teste nunca abre conexão
let ok = 0, falhou = 0; const conf = (nome, cond, extra) => { if (cond) ok++; else { falhou++; console.log("FALHOU:", nome, extra === undefined ? "" : JSON.stringify(extra).slice(0, 600)); } };
const M = {}, V = { pag: 1 }, RPO = { k_K1: { repCod: "AA" }, k_K2: { repCod: "BB" }, k_K3: { repCod: "AA" } };
let RPF = [];   // acertos gravados (origem)
const so = (o, ks) => { const r = {}; ks.forEach((k) => { if (o && k in o) r[k] = copia(o[k]); }); return r; };
const query = async (t, p) => {
  const s = String(typeof t === "string" ? t : t.text).trim(), mod = (s.match(/modulo = '(\w+)'/) || [])[1] || (p && p[0]);
  if (/estado_item/.test(s)) {
    if (/valor->>'kitId' = any/.test(s)) return { rows: RPF.filter((a) => p[0].includes(a.kitId) && !a.cancelado && !a._apagado).map((valor) => ({ valor: copia(valor) })) };
    if (/valor->>'kitId' = \$1/.test(s)) return { rows: RPF.filter((a) => a.kitId === p[0] && !a.cancelado && !a._apagado).map((valor) => ({ valor: copia(valor) })) };
    return { rows: /select chave, valor/i.test(s) && mod === "rpo" ? Object.entries(RPO).map(([chave, valor]) => ({ chave, valor })) : [] };
  }
  if (/rascunho_rep/.test(s)) return { rows: [{ x: 1 }] };
  if (/->'representantes'/.test(s)) return { rows: [{ reps: [{ codigo: "AA", nome: "Teste Um" }] }] };
  if (/^update sorelly\.estado_modulo set conteudo/i.test(s)) { M[p[0]] = Object.assign({}, M[p[0]], JSON.parse(p[1])); V[p[0]] = (V[p[0]] || 0) + 1; return { rows: [{ versao: V[p[0]] }] }; }
  if (/like any/.test(s)) { const achados = {}; Object.entries(M.pag).forEach(([k, v]) => { if (k.startsWith("lf_") && v && p[0].some((x) => JSON.stringify(v).includes(x.replace(/%/g, "")))) achados[k] = copia(v); }); return { rows: [{ achados }] }; }
  if (/left\(e\.key, 3\) = 'dp_'/.test(s)) { const c = {}; Object.entries(M.pag).forEach(([k, v]) => { if (k.startsWith("dp_") && v && p[0].includes(v.kitId)) c[k] = copia(v); }); return { rows: [{ c }] }; }
  if (/e\.key = any\(\$1/.test(s)) return { rows: [{ conteudo: so(M.pag, p[0]), versao: V.pag }] };
  if (/e\.key = any\(\$2/.test(s)) return { rows: [{ parte: so(M[p[0]], p[1]), versao: V[p[0]] || 0 }] };
  if (/^select conteudo from sorelly\.estado_modulo/i.test(s)) return { rows: M[mod] ? [{ conteudo: copia(M[mod]) }] : [] };
  return { rows: [] };
};
globalThis.__sorellyPool = { query, connect: async () => ({ query, release() {} }) };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const srv = await jiti.import("@/server/rep-pag"), gravarPagRep = srv.gravarPagRep;
const levar = srv.levarAnexosDaOrigem || (async () => ({ versao: 0, chaves: {}, feitos: [], pulados: [] }));   // cópia antiga: a função não existe
const avisoDoNode = console.warn; console.warn = (...a) => { if (process.env.VER) avisoDoNode(...a); };

const link = (c) => "/api/arquivo/ar_" + c.repeat(32) + ".jpg", A = { nome: "a.jpg", url: link("a") }, B = { nome: "b.jpg", url: link("b") };
const anexo = (c) => ({ nome: c.nome, tipo: "image/jpeg", dados: c.url, tamanho: 1 });
const eu = { repCod: "AA", nome: "Teste Um" }, LF = "lf_LFR_PK1", DP = "dp_rp1";
const parte = (x) => Object.assign({ descricao: "PIX - CONTA 34", valor: 100, ok: false, comprovante: null }, x);
const linha = (pid, partes, x) => Object.assign({ tipo: "pagamento", forma: "pix", pid, valor: partes.reduce((n, q) => n + q.valor, 0), partes }, x);
const pedido = (pid, x) => Object.assign({ id: "r" + pid, pid, origem: "rep", kitId: "K1", forma: "pix", valor: 100, status: "direcionado", numeroAcerto: 7, comprovante: null, divisoes: [{ destinoId: "x", valor: 100, conta: "CONTA 34" }] }, x);
const monta = (linhas, dps, acertos) => { M.nac = { _max: 9, K1: { n: 7 }, K3: { n: 9 } }; V.pag = 1;
  M.pag = { [LF]: { id: "LFR_PK1", origem: "rep", pedidoRep: "K1", nome: "Cliente", numeroAcerto: 7, finalizado: true, conferido: false, linhas } }; (dps || []).forEach((d) => { M.pag["dp_" + d.id] = d; });
  RPF = acertos === undefined ? [{ id: "A1", tipo: "acerto", kitId: "K1", rev: "Cliente", pagamentos: [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }] }] : acertos; };
const telaDela = () => copia(M.pag[LF]);   // o que a tela dela tem: o lançamento como está no servidor (sem o comprovante que se perdeu no caminho)
const partes = (i) => M.pag[LF].linhas[i || 0].partes;
const u = (q) => (q && q.comprovante && q.comprovante.url) || "", nomeArq = (d) => (d && d.comprovante && d.comprovante.nome) || "";

// ---------- A. ANEXO TARDIO ----------
// 1. o pedido nasceu, o Financeiro definiu a conta, o comprovante entrou depois no acerto e a cópia para o lançamento se perdeu
monta([linha("p1", [parte()])], [pedido("p1")]);
let r = await gravarPagRep({ [LF]: telaDela() }, eu), q = partes()[0];
conf("anexo tardio: o arquivo do acerto gravado chega à parte", !!q.comprovante && u(q) === A.url, q);
conf("conta, valor e conferência não mudam", q.descricao === "PIX - CONTA 34" && q.valor === 100 && q.ok === false && M.pag[LF].conferido === false, q);
conf("o pedido ganha o nome do arquivo e a hora de entrada na Conferência", !!M.pag[DP].comprovante && nomeArq(M.pag[DP]) === "a.jpg" && M.pag[DP].comprovanteEm > 0, M.pag[DP]);
conf("o pedido segue direcionado, com a mesma conta e o mesmo valor (sem nova cobrança)", M.pag[DP].status === "direcionado" && M.pag[DP].valor === 100 && M.pag[DP].divisoes.length === 1 && M.pag[DP].divisoes[0].conta === "CONTA 34");
conf("nenhum pedido novo nasce", Object.keys(M.pag).filter((k) => k.startsWith("dp_")).length === 1 && M.pag[LF].linhas.length === 1);
conf("fica o registro de onde o arquivo veio", !!q.compOrigem && q.compOrigem.de === "acerto", q);
conf("a tela dela recebe a linha com o comprovante", !!r.devolver[LF] && !!r.devolver[LF].linhas[0].partes[0].comprovante, r.devolver);
const vAntes = V.pag; await gravarPagRep({ [LF]: telaDela() }, eu);
conf("repetir o envio não grava de novo o que já chegou", u(partes()[0]) === A.url && !partes()[0].compTrocas, { v: V.pag, vAntes });

// 2. pagamento dividido pelo Financeiro em duas contas, uma já confirmada
monta([linha("p1", [parte({ valor: 60 }), parte({ valor: 40, ok: true, confPor: "Fin" })])], [pedido("p1")]);
await gravarPagRep({ [LF]: telaDela() }, eu);
conf("parte sem arquivo recebe; parte confirmada não muda", partes()[0].comprovante && u(partes()[0]) === A.url && partes()[1].comprovante === null && partes()[1].ok === true, partes());

// 3. pedido cancelado não é reativado nem recebe arquivo
monta([linha("p1", [parte()])], [pedido("p1", { status: "cancelado", canceladoPor: "Financeiro", divisoes: [] })]);
await levar(["K1"], { cod: "AA", nome: "Teste Um" });
conf("pedido cancelado continua cancelado e sem arquivo", M.pag[DP].status === "cancelado" && !M.pag[DP].comprovante && partes()[0].comprovante === null, M.pag[DP]);

// 4. arquivo marcado como incorreto pelo Financeiro não volta
monta([linha("p1", [parte()])], [pedido("p1", { comprovanteIncorreto: { nome: "a.jpg" } })]);
await levar(["K1"], { cod: "AA", nome: "Teste Um" });
conf("arquivo marcado como incorreto não volta", partes()[0].comprovante === null && !M.pag[DP].comprovante);

// 5. arquivo que já foi trocado por outro neste pagamento não volta
monta([linha("p1", [parte({ comprovante: B, compTrocas: [{ de: A, para: B, ts: 1, por: "Teste" }] })])], [pedido("p1", { comprovante: { nome: "b.jpg" } })]);
await levar(["K1"], { cod: "AA", nome: "Teste Um" });
conf("arquivo antigo, já trocado, não volta por cima do novo", u(partes()[0]) === B.url && (partes()[0].compTrocas || []).length === 1);

// 6. TROCA que não chegou: o lançamento ficou com o arquivo B e o acerto gravado tem o A (que nunca esteve no lançamento)
monta([linha("p1", [parte({ comprovante: B, iaAviso: { em: 1, por: "robô", texto: "valor não confere", arq: "ar_" + "b".repeat(32) + ".jpg" }, iaConta: { em: 1, por: "robô", n: "x", arq: "ar_" + "b".repeat(32) + ".jpg" } }), parte({ valor: 50, comprovante: B })])], [pedido("p1", { comprovante: { nome: "b.jpg" }, comprovanteEm: 111 })]);
await levar(["K1"], { cod: "AA", nome: "Teste Um" }); q = partes()[0];
conf("troca a partir do acerto gravado: as partes do pagamento passam a ter o arquivo do acerto", partes().every((x) => u(x) === A.url), partes());
conf("o histórico da troca fica na parte", q.compTrocas && q.compTrocas.length === 1 && q.compTrocas[0].de.url === B.url && q.compTrocas[0].para.url === A.url, q);
conf("a leitura do arquivo antigo sai SÓ da parte que tinha leitura e fica guardada", !q.iaAviso && !q.iaConta && q.leituraVelha && q.leituraVelha.length === 1 && !!q.leituraVelha[0].campos.iaAviso && !partes()[1].leituraVelha, partes());
conf("conta e valor ficam na troca", q.descricao === "PIX - CONTA 34" && q.valor === 100 && q.ok === false);
conf("o pedido mostra o nome do novo; situação e hora de entrada ficam", nomeArq(M.pag[DP]) === "a.jpg" && M.pag[DP].status === "direcionado" && M.pag[DP].comprovanteEm === 111, M.pag[DP]);

// 7. troca não passa por cima de pagamento confirmado, de comprovante tratado pela direção nem de recebimento baixado
monta([linha("p1", [parte({ comprovante: B, ok: true })])], [pedido("p1", { comprovante: { nome: "b.jpg" } })]); await levar(["K1"], { cod: "AA", nome: "Teste Um" });
conf("pagamento confirmado não troca", u(partes()[0]) === B.url && partes()[0].ok === true);
monta([linha("p1", [parte({ comprovante: B, compHist: [{ ts: 1, acao: "substituido" }] })])], [pedido("p1", { comprovante: { nome: "b.jpg" } })]); await levar(["K1"], { cod: "AA", nome: "Teste Um" });
conf("comprovante tratado pela direção não troca", u(partes()[0]) === B.url);
monta([linha("p1", [parte({ comprovante: B })])], [pedido("p1", { comprovante: { nome: "b.jpg" }, recebimentos: [{ id: "r1", valor: 50 }] })]); await levar(["K1"], { cod: "AA", nome: "Teste Um" });
conf("com recebimento já baixado não troca", u(partes()[0]) === B.url);

monta([linha("p1", [parte({ compHist: [{ ts: 1, acao: "removido", de: B, para: null }] })])], [pedido("p1")]); await levar(["K1"], { cod: "AA", nome: "Teste Um" });
conf("parte sem arquivo porque a direção retirou: o anexo da origem não entra sozinho", partes()[0].comprovante === null && partes()[0].compHist.length === 1);

// 8. RASCUNHO (acerto ainda não gravado): completa a parte sem arquivo, mas nunca troca arquivo
monta([linha("p1", [parte()])], [pedido("p1")], []);
let x = await levar(["K1"], { cod: "AA", nome: "Teste Um" }, { rascunho: { K1: { acertoForm: { pagamentos: [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }] } } } });
conf("rascunho: o anexo tardio chega à parte", !!partes()[0].comprovante && u(partes()[0]) === A.url && (partes()[0].compOrigem || {}).de === "rascunho", { p: partes(), x });
monta([linha("p1", [parte({ comprovante: B })])], [pedido("p1", { comprovante: { nome: "b.jpg" } })], []);
await levar(["K1"], { cod: "AA", nome: "Teste Um" }, { rascunho: { K1: { acertoForm: { pagamentos: [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }] } } } });
conf("rascunho nunca troca o arquivo que o lançamento já tem", u(partes()[0]) === B.url && !partes()[0].compTrocas);
monta([linha("p1", [parte()])], [pedido("p1")], []);
await gravarPagRep({ [LF]: telaDela() }, eu);
conf("sem acerto gravado, o envio dela não lê o rascunho (arquivo que ela acabou de tirar não volta)", partes()[0].comprovante === null);

// 9. Pix ainda na fila: o arquivo chega e o pedido segue a regra do Pix já pago (Conferência, sem instrução de Pix)
monta([linha("p1", [parte({ descricao: "" })])], [pedido("p1", { status: "fila", divisoes: [] })]);
await levar(["K1"], { cod: "AA", nome: "Teste Um" });
conf("Pix na fila com o arquivo: vai para a Conferência sem direcionamento", M.pag[DP].status === "direcionado" && M.pag[DP].semDirecionamento === true && M.pag[DP].divisoes.length === 0 && u(partes()[0]) === A.url, M.pag[DP]);

// 10. o que não entra: anexo do setor de links (sem arquivo), kit com dois acertos valendo, linha de outro código
monta([linha("p1", [parte()])], [pedido("p1")], [{ id: "A1", tipo: "acerto", kitId: "K1", pagamentos: [{ pid: "p1", forma: "link", valor: 100, anexo: { nome: "x.pdf", link: "L1" } }] }]);
await levar(["K1"], { cod: "AA", nome: "Teste Um" }); conf("anexo do setor de links (sem arquivo) não entra", partes()[0].comprovante === null);
monta([linha("p1", [parte()])], [pedido("p1")], [{ id: "A1", tipo: "acerto", kitId: "K1", pagamentos: [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }] }, { id: "A2", tipo: "acerto", kitId: "K1", pagamentos: [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(B) }] }]);
await levar(["K1"], { cod: "AA", nome: "Teste Um" }); conf("kit com dois acertos valendo: nada entra", partes()[0].comprovante === null);
monta([linha("p9", [parte()])], [pedido("p9")]);
await levar(["K1"], { cod: "AA", nome: "Teste Um" }); conf("o arquivo só vai para o pagamento do MESMO código", partes()[0].comprovante === null);
monta([linha("p1", [parte()])], [pedido("p1")], [{ id: "A1", tipo: "acerto", kitId: "K1", cancelado: { em: 1 }, pagamentos: [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }] }]);
await levar(["K1"], { cod: "AA", nome: "Teste Um" }); conf("acerto cancelado (reaberto) não é origem", partes()[0].comprovante === null);

// ---------- P5. PAGAMENTO EXCLUÍDO NUNCA APAGA O PEDIDO ----------
const semP1 = () => { const v = telaDela(); v.linhas = v.linhas.filter((l) => l.pid !== "p1"); return v; };
monta([linha("p1", [parte({ descricao: "" })]), linha("p2", [parte({ descricao: "" })])], [pedido("p1", { status: "fila", divisoes: [], comprovante: { nome: "a.jpg" } }), pedido("p2", { status: "fila", divisoes: [] })], []);
await gravarPagRep({ [LF]: semP1() }, eu);
conf("P5: pedido com comprovante e sem linha continua ativo e fica marcado", M.pag[DP].status === "fila" && !!M.pag[DP].pagamentoExcluido && M.pag[DP].pagamentoExcluido.ts > 0 && /Teste/.test(M.pag[DP].pagamentoExcluido.por), M.pag[DP]);
conf("P5: com histórico", (M.pag[DP].historico || []).some((h) => h.acao === "pagamento excluído do acerto"), M.pag[DP].historico);
await gravarPagRep({ [LF]: telaDela() }, eu);
conf("P5: a marca entra uma vez só", (M.pag[DP].historico || []).filter((h) => h.acao === "pagamento excluído do acerto").length === 1);
conf("P5: o outro pagamento do acerto não muda", M.pag.dp_rp2.status === "fila" && !M.pag.dp_rp2.pagamentoExcluido && M.pag[LF].linhas.some((l) => l.pid === "p2"));
// a tela nova manda o pedido junto (cancelado na tela): antes a chave enviada ficava fora da conferência e o pedido seguia ativo sem linha
monta([linha("p1", [parte({ descricao: "" })]), linha("p2", [parte({ descricao: "" })])], [pedido("p1", { status: "fila", divisoes: [] }), pedido("p2", { status: "fila", divisoes: [] })], []);
r = await gravarPagRep({ [LF]: semP1(), [DP]: Object.assign(copia(M.pag[DP]), { status: "cancelado", canceladoPor: "Automático · pagamento excluído" }) }, eu);
conf("P5: sem comprovante, o pedido enviado junto fica cancelado com histórico (não some nem volta à fila)", !!M.pag[DP] && M.pag[DP].status === "cancelado" && (M.pag[DP].historico || []).some((h) => h.acao === "cancelou") && /exclu/.test(M.pag[DP].motivoCancelamento || ""), M.pag[DP]);

// pedido novo que chega sozinho (o lançamento com a linha vem no envio seguinte) não é cancelado
{ const guardaPag = copia(M.pag), guardaV = V.pag;
  monta([linha("p2", [parte({ descricao: "" })])], [pedido("p2", { status: "fila", divisoes: [] })], []);
  await gravarPagRep({ [DP]: pedido("p1", { status: "fila", divisoes: [] }) }, eu);
  conf("P5: pedido novo enviado sem o lançamento não é cancelado", !M.pag[DP] || M.pag[DP].status !== "cancelado", M.pag[DP]);
  Object.keys(M.pag).forEach((k) => delete M.pag[k]); Object.assign(M.pag, guardaPag); V.pag = guardaV; }

// ---------- P7. O MESMO CÓDIGO DE PAGAMENTO VOLTA ----------
const comP1 = () => { const v = telaDela(); v.linhas = v.linhas.concat([{ tipo: "pagamento", forma: "pix", pid: "p1", valor: 100, partes: [{ descricao: "", valor: 100, comprovante: null, ok: false }] }]); return v; };
r = await gravarPagRep({ [LF]: comP1() }, eu);
conf("P7: o pedido cancelado por pagamento excluído é reaberto quando o mesmo código volta", M.pag[DP].status === "fila" && !M.pag[DP].canceladoEm && !M.pag[DP].motivoCancelamento, M.pag[DP]);
conf("P7: é o mesmo pedido, com histórico (cancelou e reabriu)", Object.keys(M.pag).filter((k) => k.startsWith("dp_") && M.pag[k] && M.pag[k].pid === "p1").length === 1 && (M.pag[DP].historico || []).some((h) => h.acao === "cancelou") && (M.pag[DP].historico || []).some((h) => h.acao === "reabriu"), M.pag[DP].historico);
conf("P7: a linha está no lançamento uma vez só", M.pag[LF].linhas.filter((l) => l.pid === "p1").length === 1);
monta([linha("p2", [parte({ descricao: "" })])], [pedido("p1", { status: "cancelado", canceladoPor: "Lucas", motivoCancelamento: "Pedido repetido", divisoes: [] }), pedido("p2", { status: "fila", divisoes: [] })], []);
await gravarPagRep({ [LF]: comP1() }, eu);
conf("P7: pedido cancelado pelo Financeiro continua cancelado", M.pag[DP].status === "cancelado" && M.pag[DP].canceladoPor === "Lucas");
monta([linha("p1", [parte({ descricao: "" })]), linha("p2", [parte({ descricao: "" })])], [pedido("p1", { status: "cancelado", canceladoPor: "Automático · pagamento excluído", divisoes: [] }), pedido("p2", { status: "fila", divisoes: [] })], []);
const soP2 = telaDela(); soP2.linhas = soP2.linhas.filter((l) => l.pid === "p2"); await gravarPagRep({ [LF]: soP2 }, eu);
conf("P7: sem o pagamento na tela dela, nada reabre", M.pag[DP].status === "cancelado");

// ---------- D. MESMO ARQUIVO EM OUTRO PAGAMENTO: avisa, não bloqueia ----------
const outroLf = { id: "LFR_PK3", origem: "rep", pedidoRep: "K3", nome: "Outra", numeroAcerto: 9, finalizado: true, linhas: [linha("p7", [parte({ comprovante: A })])] };
monta([linha("p1", [parte({ descricao: "" })])], [pedido("p1", { status: "fila", divisoes: [] })], []); M.pag.lf_LFR_PK3 = outroLf;
let v1 = telaDela(); v1.linhas[0].partes[0].comprovante = A; r = await gravarPagRep({ [LF]: v1 }, eu);
conf("D: arquivo que já está em outro acerto entra (não bloqueia)", !!partes()[0].comprovante && u(partes()[0]) === A.url, partes());
conf("D: e ela é avisada", r.avisos.some((t) => /outro acerto/.test(t)), r.avisos);
r = await gravarPagRep({ [LF]: telaDela() }, eu); conf("D: o aviso não se repete no envio seguinte (o arquivo não é novo)", !r.avisos.some((t) => /outro acerto/.test(t)), r.avisos);
monta([linha("p1", [parte({ descricao: "", comprovante: A })]), linha("p2", [parte({ descricao: "", valor: 30 })])], [pedido("p1", { status: "fila", divisoes: [] }), pedido("p2", { status: "fila", divisoes: [], valor: 30 })], []);
v1 = telaDela(); v1.linhas[1].partes[0].comprovante = A; r = await gravarPagRep({ [LF]: v1 }, eu);
conf("D: mesmo arquivo em dois pagamentos do MESMO acerto entra (rateio é legítimo)", M.pag[LF].linhas.every((l) => l.partes[0].comprovante && u(l.partes[0]) === A.url), M.pag[LF].linhas);
conf("D: com o aviso do mesmo acerto", r.avisos.some((t) => /dois pagamentos deste acerto/.test(t)) && !r.avisos.some((t) => /outro acerto/.test(t)), r.avisos);
monta([linha("p1", [parte({ descricao: "" })])], [pedido("p1", { status: "fila", divisoes: [] })], []);
v1 = telaDela(); v1.linhas[0].partes[0].comprovante = B; r = await gravarPagRep({ [LF]: v1 }, eu);
conf("D: arquivo que não repete não gera aviso", !r.avisos.length && u(partes()[0]) === B.url, r.avisos);

// ---------- A. O ACERTO GRAVADO LEVA O ANEXO (src/server/rep-gravar.js) ----------
// a representante finaliza o acerto com o comprovante; o lançamento do Financeiro está sem o arquivo (a cópia se perdeu). Gravar o acerto leva o arquivo.
monta([linha("p1", [parte()])], [pedido("p1")]);
try {
  const { gravarItensRep } = await jiti.import("@/server/rep-gravar");
  const rg = await gravarItensRep("rpf", { a_A1: { id: "A1", tipo: "acerto", kitId: "K1", rev: "Cliente", data: "2026-12-20", pagamentos: [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }] } }, eu);
  conf("acerto gravado: o registro é aceito", (rg.aceitas || []).includes("a_A1"), rg);
  conf("acerto gravado: o comprovante do acerto chega à parte do lançamento", u(partes()[0]) === A.url && nomeArq(M.pag[DP]) === "a.jpg" && M.pag[DP].status === "direcionado", partes());
  monta([linha("p1", [parte()])], [pedido("p1")]); M.pag[LF].pedidoRep = "K2"; M.pag[LF].id = "LFR_PK2"; M.pag.lf_LFR_PK2 = M.pag[LF]; delete M.pag[LF];
  RPF = [{ id: "A9", tipo: "acerto", kitId: "K2", rev: "Outra", pagamentos: [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }] }];
  const rg2 = await gravarItensRep("rpf", { a_A9: { id: "A9", tipo: "acerto", kitId: "K2", rev: "Outra", data: "2026-12-20", pagamentos: [{ pid: "p1", forma: "pix", valor: 100, anexo: anexo(A) }] } }, eu);
  conf("acerto gravado: kit de outra representante não é tocado", (rg2.aceitas || []).includes("a_A9") && M.pag.lf_LFR_PK2.linhas[0].partes[0].comprovante === null, M.pag.lf_LFR_PK2);
} catch (e) { conf("acerto gravado: a gravação roda no banco de mentira", false, String((e && e.stack) || e).slice(0, 500)); }

console.warn = avisoDoNode;
console.log(falhou ? "ANEXO TARDIO: " + ok + " certas, " + falhou + " FALHARAM" : "ANEXO TARDIO OK: " + ok + " conferências certas, 0 falharam");
process.exit(falhou ? 1 : 0);
