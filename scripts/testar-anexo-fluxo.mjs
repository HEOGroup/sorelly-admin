// TESTE (29/12/2026): fluxo do comprovante da representante até o Direcionar (domain/anexo-rep-lancamento.js).
// Envio original, reenvio, edição interna, pagamento dividido, mudança de conta, referência incompleta, documento que só está em Negociações,
// documento antigo, arquivo recuperado, proteção contra sobrescrita e reprocessamento sem duplicidade.
// Dados INVENTADOS. Não abre banco nem servidor.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-anexo-fluxo.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { levarAnexosAoLancamento, comArquivo, comprovanteParaPedido, marcarPedidosComArquivo, pagamentosDeNegociacoes, partesSemConta } = await jiti.import("@/apps/montagem/domain/anexo-rep-lancamento");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  ok    " + nome); } else { falha++; console.log("  FALHA " + nome + (extra === undefined ? "" : "  → " + JSON.stringify(extra))); } };
const copia = (v) => JSON.parse(JSON.stringify(v));
const arq = (n) => ({ nome: n + ".jpg", url: "/api/arquivo/ar_" + n + ".jpg" });
const anexo = (n) => ({ nome: n + ".jpg", tipo: "image/jpeg", dados: "/api/arquivo/ar_" + n + ".jpg" });
const parte = (o) => Object.assign({ descricao: "", valor: 100, comprovante: null, ok: false }, o);
const linha = (pid, partes, o) => Object.assign({ tipo: "pagamento", forma: "pix", valor: 100, isento: false, pid, parcelas: 1, partes }, o);
const lf = (linhas) => ({ id: "LFR_PK1", origem: "rep", pedidoRep: "K1", nome: "Cliente Ficticia", por: "Rep Teste", finalizado: true, linhas });
const dp = (pid, o) => Object.assign({ id: "r" + pid, pid, origem: "rep", kitId: "K1", forma: "pix", valor: 100, status: "fila" }, o);
const leva = (l, pags, dps, de) => levarAnexosAoLancamento(l, pags, { de: de || "acerto", dps: dps || {}, ts: 1, por: "Rep Teste" });

console.log("1. envio original: o arquivo da origem chega à parte e o pedido deixa de esperar");
{
  const l0 = lf([linha("p1", [parte()])]), x = leva(l0, [{ pid: "p1", anexo: anexo("a1") }], { p1: dp("p1") });
  const q = x.lf.linhas[0].partes[0];
  t("a parte recebe o arquivo, sem confirmar", q.comprovante.url === "/api/arquivo/ar_a1.jpg" && q.ok === false && q.valor === 100, q);
  t("o pedido Pix sai da fila com o nome do arquivo", x.dps.p1.status === "direcionado" && x.dps.p1.comprovante.nome === "a1.jpg" && x.dps.p1.comprovanteEm === 1, x.dps.p1);
  t("a entrada não muda", l0.linhas[0].partes[0].comprovante === null);
}
console.log("2. reenvio: o mesmo arquivo não muda nada; o arquivo novo do acerto gravado troca e guarda o histórico");
{
  const l0 = lf([linha("p1", [parte({ comprovante: arq("a1") })])]), d = { p1: dp("p1", { status: "direcionado", comprovante: { nome: "a1.jpg" } }) };
  t("mesmo arquivo: nada muda", leva(l0, [{ pid: "p1", anexo: anexo("a1") }], d).lf === l0);
  const x = leva(l0, [{ pid: "p1", anexo: anexo("a2") }], d), q = x.lf.linhas[0].partes[0];
  t("arquivo novo entra e o antigo fica no histórico", x.feitos.length === 1 && x.feitos[0].tipo === "troca" && q.comprovante.nome === "a2.jpg" && (q.compTrocas || []).length === 1, x.feitos.concat(x.pulados));
  t("o pedido acompanha o nome novo", x.dps.p1 && x.dps.p1.comprovante.nome === "a2.jpg" && x.dps.p1.status === "direcionado", x.dps);
  t("o arquivo antigo não volta depois", leva(x.lf, [{ pid: "p1", anexo: anexo("a1") }], Object.assign({}, d, x.dps)).lf === x.lf);
  t("o rascunho nunca troca arquivo", leva(l0, [{ pid: "p1", anexo: anexo("a2") }], d, "rascunho").lf === l0);
}
console.log("3. edição interna: a linha perdeu o arquivo e a origem devolve; arquivo trocado de propósito não volta");
{
  const editada = lf([linha("p1", [parte({ descricao: "Conta B", valor: 100 })], { edPag: { ts: 5, por: "Financeiro Teste" } })]);
  const x = leva(editada, [{ pid: "p1", anexo: anexo("a1") }], { p1: dp("p1", { status: "direcionado" }) }), q = x.lf.linhas[0].partes[0];
  t("o arquivo volta para a parte", q.comprovante && q.comprovante.nome === "a1.jpg" && q.compOrigem.de === "acerto", q);
  t("conta, valor e edição da direção ficam", q.descricao === "Conta B" && q.valor === 100 && x.lf.linhas[0].edPag.ts === 5);
  const tratada = lf([linha("p1", [parte({ compHist: [{ de: arq("a1"), para: null, ts: 3 }] })])]);
  t("comprovante tratado pela direção não volta", leva(tratada, [{ pid: "p1", anexo: anexo("a1") }], { p1: dp("p1", { status: "direcionado" }) }).lf === tratada);
}
console.log("4. pagamento dividido e mudança de conta");
{
  const l0 = lf([linha("p1", [parte({ valor: 60, descricao: "Conta A", ok: true, comprovante: arq("a1") }), parte({ valor: 40, descricao: "Conta B" })])]);
  const x = leva(l0, [{ pid: "p1", anexo: anexo("a1") }], { p1: dp("p1", { status: "direcionado", comprovante: { nome: "a1.jpg" } }) });
  t("o arquivo já está no pagamento: a parte sem arquivo não é mexida de novo", x.lf === l0);
  const l1 = lf([linha("p1", [parte({ valor: 60, descricao: "Conta A", ok: true }), parte({ valor: 40, descricao: "Conta B" })])]);
  const y = leva(l1, [{ pid: "p1", anexo: anexo("a1") }], { p1: dp("p1", { status: "direcionado" }) });
  t("dividido: só a parte não confirmada recebe", y.feitos[0].partes === 1 && !y.lf.linhas[0].partes[0].comprovante && y.lf.linhas[0].partes[1].comprovante.nome === "a1.jpg", y.lf.linhas[0].partes);
  t("parte confirmada fica idêntica", JSON.stringify(y.lf.linhas[0].partes[0]) === JSON.stringify(l1.linhas[0].partes[0]));
  const l2 = lf([linha("p1", [parte({ descricao: "Conta C", comprovante: arq("a1") })])]);
  t("troca de conta com o mesmo arquivo: nada muda", leva(l2, [{ pid: "p1", anexo: anexo("a1") }], { p1: dp("p1", { status: "direcionado", comprovante: { nome: "a1.jpg" } }) }).lf === l2);
}
console.log("5. referência incompleta: só o nome não vale");
{
  t("nome com endereço vale", comArquivo(arq("a1")) && comArquivo({ nome: "a.jpg", dados: "data:image/jpeg;base64,AAAA" }));
  t("só o nome não vale", !comArquivo({ nome: "a1.jpg" }) && !comArquivo({ nome: "", url: "/api/arquivo/ar_a1.jpg" }) && !comArquivo(null));
  t("pedido não aceita só o nome", comprovanteParaPedido({ nome: "a1.jpg" }, null) === null && comprovanteParaPedido({ nome: "a1.jpg" }, linha("p1", [parte()])) === null);
  t("pedido aceita o nome quando a linha do mesmo pagamento tem o arquivo", !!comprovanteParaPedido({ nome: "a1.jpg" }, linha("p1", [parte({ comprovante: arq("a1") })])));
  t("nome diferente do arquivo da linha não entra", comprovanteParaPedido({ nome: "outro.jpg" }, linha("p1", [parte({ comprovante: arq("a1") })])) === null);
  t("pedido aceita referência completa", comprovanteParaPedido(arq("a1"), null).nome === "a1.jpg");
}
console.log("6. documento que só está em Negociações");
{
  const arquivos = { k1: { nome: "n1.jpg", url: "data:image/jpeg;base64,AAAA" }, k2: { nome: "n2.jpg", url: "data:image/jpeg;base64,BBBB" } };
  const le = (k) => arquivos[k] || null;
  const pags = pagamentosDeNegociacoes([{ id: 1, origemPix: "rp1#0", arqKey: "k1", valor: 100 }, { id: 2, origemPix: "manual", arqKey: "k2", valor: 100 }, { id: 3, origemPix: "rp3#0", arqKey: "nao-existe", valor: 50 }], le);
  t("só o lançamento nascido do pedido, com arquivo que existe", pags.length === 1 && pags[0].pid === "p1" && pags[0].pfId === 1, pags);
  const l0 = lf([linha("p1", [parte()])]), x = leva(l0, pags, { p1: dp("p1", { status: "direcionado" }) }, "negociacoes");
  t("a parte sem arquivo recebe", x.feitos.length === 1 && x.lf.linhas[0].partes[0].comprovante.nome === "n1.jpg" && x.lf.linhas[0].partes[0].compOrigem.de === "negociacoes", x.pulados);
  const l1 = lf([linha("p1", [parte({ comprovante: arq("a9") })])]);
  t("nunca troca o arquivo que a linha já tem", leva(l1, pags, { p1: dp("p1", { status: "direcionado" }) }, "negociacoes").lf === l1);
  const dois = pagamentosDeNegociacoes([{ id: 1, origemPix: "rp1#0", arqKey: "k1" }, { id: 2, origemPix: "rp1#1", arqKey: "k2" }], le);
  t("pedido com dois arquivos diferentes fica de fora", dois.length === 0, dois);
  const mesmo = pagamentosDeNegociacoes([{ id: 1, origemPix: "rp1#0", arqKey: "k1" }, { id: 2, origemPix: "rp1#1", arqKey: "k1" }], le);
  t("o mesmo arquivo nas duas partes vale uma vez", mesmo.length === 1);
  t("lançamento apagado não conta", pagamentosDeNegociacoes([{ id: 1, origemPix: "rp1#0", arqKey: "k1", _apagado: true }], le).length === 0);
}
console.log("7. documento antigo: a leitura do arquivo anterior não fica na parte que mudou de arquivo");
{
  const l0 = lf([linha("p1", [parte({ comprovante: arq("a1"), ia: { arq: "ar_a1.jpg", valor: 100 }, iaConta: { arq: "ar_a1.jpg", conta: "Conta A" }, iaAviso: { arq: "ar_a1.jpg", texto: "aviso antigo" } })])]);
  const x = leva(l0, [{ pid: "p1", anexo: anexo("a2") }], { p1: dp("p1", { status: "direcionado", comprovante: { nome: "a1.jpg" } }) }), q = x.lf.linhas[0].partes[0];
  t("as marcas da leitura antiga saem da parte", q.comprovante.nome === "a2.jpg" && q.ia === undefined && q.iaConta === undefined && q.iaAviso === undefined, q);
  t("a leitura antiga fica guardada", Array.isArray(q.leituraVelha) && q.leituraVelha.length === 1, q.leituraVelha);
}
console.log("8. arquivo recuperado: a linha tem o arquivo e o pedido ativo ganha o nome");
{
  const l0 = lf([linha("p1", [parte({ comprovante: arq("a1") })]), linha("p2", [parte({ comprovante: arq("a2") })]), linha("p3", [parte({ comprovante: arq("a3") })]), linha("p4", [parte({ comprovante: { nome: "so-nome.jpg" } })]), linha("p5", [parte({ comprovante: arq("a5") })]), linha("p6", [parte({ comprovante: arq("a6") })], { forma: "maquininha" })]);
  const dps = { p1: dp("p1"), p2: dp("p2", { status: "cancelado" }), p3: dp("p3", { status: "direcionado", comprovante: { nome: "outro.jpg" } }), p4: dp("p4"), p5: dp("p5", { comprovanteIncorreto: { nome: "a5.jpg" } }), p6: dp("p6", { forma: "maquininha", status: "direcionado" }) };
  const antes = copia(dps), m = marcarPedidosComArquivo(l0, dps, { ts: 7 });
  t("pedido Pix na fila vai para Conferência com o nome", m.dps.p1 && m.dps.p1.status === "direcionado" && m.dps.p1.comprovante.nome === "a1.jpg" && m.dps.p1.comprovanteEm === 7, m.dps.p1);
  t("maquininha já direcionada só ganha o nome", m.dps.p6 && m.dps.p6.status === "direcionado" && m.dps.p6.comprovante.nome === "a6.jpg");
  t("cancelado, com outro nome, só nome e incorreto não mudam", !m.dps.p2 && !m.dps.p3 && !m.dps.p4 && !m.dps.p5, Object.keys(m.dps));
  t("a entrada não muda", JSON.stringify(dps) === JSON.stringify(antes));
  const de2 = marcarPedidosComArquivo(l0, Object.assign({}, dps, m.dps), { ts: 8 });
  t("reprocessar não muda nada", de2.feitos.length === 0 && Object.keys(de2.dps).length === 0);
}
console.log("9. proteção contra sobrescrita");
{
  const l0 = lf([linha("p1", [parte({ ok: true, descricao: "Conta A", comprovante: arq("a1") })])]), d = { p1: dp("p1", { status: "direcionado", comprovante: { nome: "a1.jpg" } }) };
  const x = leva(l0, [{ pid: "p1", anexo: anexo("a2") }], d);
  t("parte confirmada nunca troca de arquivo", x.lf === l0 && x.pulados.length === 1, x.pulados);
  const l1 = lf([linha("p1", [parte()])]);
  t("pedido cancelado não recebe", leva(l1, [{ pid: "p1", anexo: anexo("a1") }], { p1: dp("p1", { status: "cancelado" }) }).lf === l1);
  t("arquivo marcado como incorreto não volta", leva(l1, [{ pid: "p1", anexo: anexo("a1") }], { p1: dp("p1", { comprovanteIncorreto: { nome: "a1.jpg" } }) }).lf === l1);
  t("código de outro pagamento nunca recebe (não vincula por valor nem por nome)", leva(l1, [{ pid: "p8", valor: 100, anexo: anexo("a1") }], {}).lf === l1);
  const apagado = Object.assign(lf([linha("p1", [parte()])]), { _apagado: true });
  t("lançamento apagado não é tocado", leva(apagado, [{ pid: "p1", anexo: anexo("a1") }], {}).lf === apagado);
}
console.log("10. reprocessamento sem duplicidade (tudo de novo, duas vezes)");
{
  const l0 = lf([linha("p1", [parte()]), linha("p2", [parte({ valor: 60 }), parte({ valor: 40 })])]), pags = [{ pid: "p1", anexo: anexo("a1") }, { pid: "p2", anexo: anexo("a2") }];
  let dps = { p1: dp("p1"), p2: dp("p2", { status: "direcionado" }) };
  const x1 = leva(l0, pags, dps); dps = Object.assign({}, dps, x1.dps);
  const m1 = marcarPedidosComArquivo(x1.lf, dps, { ts: 2 }); dps = Object.assign({}, dps, m1.dps);
  const foto = JSON.stringify([x1.lf, dps]);
  const x2 = leva(x1.lf, pags, dps), m2 = marcarPedidosComArquivo(x2.lf, Object.assign({}, dps, x2.dps), { ts: 3 });
  t("segunda passada idêntica", x2.lf === x1.lf && x2.feitos.length === 0 && m2.feitos.length === 0 && JSON.stringify([x2.lf, Object.assign({}, dps, x2.dps, m2.dps)]) === foto);
  t("nenhuma linha nem parte a mais", x2.lf.linhas.length === 2 && x2.lf.linhas[1].partes.length === 2);
}
console.log("11. edição interna que deixava a linha sem parte: o arquivo já enviado fica");
{
  const l0 = linha("p1", [parte({ descricao: "Conta A", comprovante: arq("a1"), extras: [arq("x1")], compTrocas: [{ de: arq("a0"), para: arq("a1"), ts: 1 }] })]);
  const ps = partesSemConta(l0, 150);
  t("uma parte pendente, sem conta, com o valor somado e o mesmo arquivo", ps.length === 1 && ps[0].descricao === "" && ps[0].valor === 150 && ps[0].ok === false && ps[0].comprovante.url === "/api/arquivo/ar_a1.jpg", ps);
  t("extras e histórico de troca ficam", ps[0].extras.length === 1 && ps[0].compTrocas.length === 1);
  t("linha sem arquivo continua sem parte", partesSemConta(linha("p1", [parte({ descricao: "Conta A" })]), 150).length === 0 && partesSemConta(linha("p1", []), 150).length === 0);
  t("só o nome não vira parte com comprovante", partesSemConta(linha("p1", [parte({ comprovante: { nome: "so-nome.jpg" } })]), 150).length === 0);
  t("a entrada não muda", l0.partes.length === 1 && l0.partes[0].descricao === "Conta A");
  const depois = lf([Object.assign({}, l0, { valor: 150, partes: ps })]);
  t("o arquivo que ficou não é levado de novo", leva(depois, [{ pid: "p1", anexo: anexo("a1") }], { p1: dp("p1") }).lf === depois);
}
console.log("\n" + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
