// TESTE DA PEÇA "anexo ainda não enviado" (20/12/2026, rodada do Direcionar): domain/anexo-nao-enviado.js.
// O comprovante que a representante anexou e que ainda não saiu do aparelho é reaplicado em cima da cópia que veio do servidor; conta, valor, divisão e confirmação ficam os do servidor.
// Dados INVENTADOS. Não abre banco nem servidor. O fluxo inteiro (tela, rede, servidor) está no cenário 13 de scripts/testar-sync-tempo-real.mjs.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-anexo-nao-enviado.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { manterAnexoNaoEnviado } = await jiti.import("@/apps/montagem/domain/anexo-nao-enviado");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  ok    " + nome); } else { falha++; console.log("  FALHA " + nome + (extra === undefined ? "" : "  → " + JSON.stringify(extra))); } };
const copia = (v) => JSON.parse(JSON.stringify(v));
const arq = (n) => ({ nome: n + ".jpg", url: "/api/arquivo/ar_" + n + ".jpg" });
const parte = (o) => Object.assign({ descricao: "", valor: 100, comprovante: null, ok: false }, o);
const lf = (linhas) => ({ id: "LFR_PK1", origem: "rep", pedidoRep: "K1", nome: "Cliente Ficticia", por: "Rep Teste", linhas });
const linha = (pid, partes, o) => Object.assign({ tipo: "pagamento", forma: "pix", valor: 100, pid, partes }, o);
const K = "lf_LFR_PK1";
const p0 = (r, pid) => r.valor.linhas.find((l) => l.pid === (pid || "p1")).partes;

console.log("1) Lançamento: arquivo novo × conta que chegou");
{
  const base = lf([linha("p1", [parte()])]), local = lf([linha("p1", [parte({ comprovante: arq("a") })])]);
  const srv = lf([linha("p1", [parte({ descricao: "Destino · Conta Um", destinoId: "d1" })], { enviada: true })]);
  const antes = copia(srv), r = manterAnexoNaoEnviado(K, base, local, srv);
  t("o arquivo dela entra na parte que tem a conta do servidor", !!r && p0(r)[0].comprovante.url === arq("a").url && p0(r)[0].descricao === "Destino · Conta Um" && p0(r)[0].destinoId === "d1", r);
  t("a mudança dela era só anexo e nada faltou (sem aviso)", r.soAnexo === true && r.faltou === false, r);
  t("a cópia do servidor recebida não é alterada (devolve outro objeto)", JSON.stringify(srv) === JSON.stringify(antes) && r.valor !== srv);
  const srv2 = lf([linha("p1", [parte({ descricao: "Conta Um", valor: 60 }), parte({ descricao: "Conta Dois", valor: 40 })])]), r2 = manterAnexoNaoEnviado(K, base, local, srv2);
  t("pagamento dividido em duas contas: o arquivo vale para as duas partes, valores e contas iguais aos do servidor", p0(r2).length === 2 && p0(r2).every((q) => q.comprovante && q.comprovante.url === arq("a").url) && p0(r2)[0].valor === 60 && p0(r2)[1].descricao === "Conta Dois", p0(r2));
  const r3 = manterAnexoNaoEnviado(K, null, local, srv);
  t("chave que o servidor ainda não tinha confirmado (sem base): o arquivo dela também fica", !!r3 && p0(r3)[0].comprovante.url === arq("a").url && r3.soAnexo === true);
}
console.log("2) Lançamento: o que NÃO entra");
{
  const base = lf([linha("p1", [parte()])]), local = lf([linha("p1", [parte({ comprovante: arq("a") })])]);
  const conf = lf([linha("p1", [parte({ descricao: "Conta Um", ok: true })])]), r = manterAnexoNaoEnviado(K, base, local, conf);
  t("parte já confirmada: nada muda, e fica marcado que faltou (ela é avisada)", !!r && r.valor === conf && r.faltou === true, r);
  const outro = lf([linha("p1", [parte({ descricao: "Conta Um", comprovante: arq("x") })])]), r2 = manterAnexoNaoEnviado(K, base, local, outro);
  t("o servidor já tem OUTRO arquivo, que ela não tinha visto: vale o servidor", !!r2 && r2.valor === outro && r2.faltou === true, r2);
  const semLinha = lf([linha("p9", [parte()])]), r3 = manterAnexoNaoEnviado(K, base, local, semLinha);
  t("o pagamento saiu no servidor: nada é recriado", !!r3 && r3.valor === semLinha && r3.faltou === true, r3);
  const srv = lf([linha("p1", [parte({ descricao: "Conta Um" })])]);
  const r4 = manterAnexoNaoEnviado(K, base, local, srv, { dpDe: () => ({ status: "cancelado" }) });
  t("pedido cancelado no Direcionar: o arquivo não é reaplicado", !!r4 && r4.valor === srv && r4.faltou === true, r4);
  t("sem mudança de anexo dela: devolve null (a sincronização segue a regra de sempre)", manterAnexoNaoEnviado(K, base, lf([linha("p1", [parte()])], srv), srv) === null && manterAnexoNaoEnviado(K, local, local, srv) === null);
  const localMais = lf([linha("p1", [parte({ comprovante: arq("a") })]), linha("p2", [parte({ valor: 50 })], { valor: 50 })]), r5 = manterAnexoNaoEnviado(K, base, localMais, srv);
  t("ela mudou mais alguma coisa (pagamento novo): o anexo fica, mas não é \"só anexo\" (o aviso continua)", !!r5 && p0(r5)[0].comprovante.url === arq("a").url && r5.soAnexo === false && !r5.valor.linhas.some((l) => l.pid === "p2"), r5);
  t("lançamento que não é da representante não é tocado", manterAnexoNaoEnviado("lf_LF1", { id: "LF1", linhas: [] }, { id: "LF1", linhas: [linha("p1", [parte({ comprovante: arq("a") })])] }, { id: "LF1", linhas: [linha("p1", [parte()])] }) === null);
}
console.log("3) Lançamento: troca, retirada e comprovantes a mais");
{
  const base = lf([linha("p1", [parte({ comprovante: arq("a") })])]), local = lf([linha("p1", [parte({ comprovante: Object.assign(arq("b"), { trocaDe: [arq("a").url] }) })])]);
  const srv = lf([linha("p1", [parte({ descricao: "Conta Um", comprovante: arq("a") })])]), r = manterAnexoNaoEnviado(K, base, local, srv);
  t("troca de arquivo: o novo entra dizendo qual arquivo substitui (o servidor só troca o que ela viu)", !!r && p0(r)[0].comprovante.url === arq("b").url && (p0(r)[0].comprovante.trocaDe || []).indexOf(arq("a").url) >= 0 && r.faltou === false, p0(r));
  const localSem = lf([linha("p1", [parte()])]), srvSemConta = lf([linha("p1", [parte({ comprovante: arq("a") })], { auto: "regra" })]), r2 = manterAnexoNaoEnviado(K, base, localSem, srvSemConta);
  t("retirada antes da conta: o arquivo sai e o resto do servidor fica", !!r2 && !p0(r2)[0].comprovante && r2.valor.linhas[0].auto === "regra" && r2.faltou === false, r2);
  const r3 = manterAnexoNaoEnviado(K, base, localSem, srv);
  t("retirada depois da conta definida: não sai (vale o servidor, com aviso)", !!r3 && r3.valor === srv && r3.faltou === true, r3);
  const ex = (n) => Object.assign(arq(n), { rep: true });
  const baseE = lf([linha("p1", [parte({ comprovante: arq("a"), extras: [ex("e1")] })])]), localE = lf([linha("p1", [parte({ comprovante: arq("a"), extras: [ex("e2")] })])]);
  const srvE = lf([linha("p1", [parte({ descricao: "Conta Um", comprovante: arq("a"), extras: [{ nome: "fin.jpg", url: "/api/arquivo/ar_fin.jpg" }, ex("e1"), ex("e3")] })])]), r4 = manterAnexoNaoEnviado(K, baseE, localE, srvE);
  const urls = !!r4 && (p0(r4)[0].extras || []).map((x) => x.url);
  t("comprovantes a mais: entra o que ela juntou, sai o que ela tirou, ficam o do Financeiro e o que veio de outro aparelho dela", !!r4 && urls.indexOf(ex("e2").url) >= 0 && urls.indexOf(ex("e1").url) < 0 && urls.indexOf(ex("e3").url) >= 0 && urls.indexOf("/api/arquivo/ar_fin.jpg") >= 0 && r4.faltou === false, urls);
}
console.log("4) Pedido do Direcionar (dp_r<pid>)");
{
  const base = { id: "rp1", pid: "p1", origem: "rep", kitId: "K1", status: "fila", valor: 100, comprovante: null, divisoes: [] }, local = Object.assign({}, base, { comprovante: { nome: "a.jpg" } });
  const srv = Object.assign({}, base, { status: "direcionado", divisoes: [{ destinoId: "d1", valor: 100 }], confirmadoPor: "Financeiro" }), r = manterAnexoNaoEnviado("dp_rp1", base, local, srv);
  t("o nome do comprovante dela fica no pedido que o Financeiro direcionou", !!r && r.valor.comprovante.nome === "a.jpg" && r.valor.status === "direcionado" && r.valor.divisoes.length === 1 && r.soAnexo === true && r.faltou === false, r);
  t("pedido cancelado: não é tocado", manterAnexoNaoEnviado("dp_rp1", base, local, Object.assign({}, srv, { status: "cancelado" })).valor.comprovante === null);
  const r2 = manterAnexoNaoEnviado("dp_rp1", base, local, Object.assign({}, srv, { comprovante: { nome: "outro.jpg" } }));
  t("o servidor já tem outro nome de arquivo: vale o servidor", r2.valor.comprovante.nome === "outro.jpg" && r2.faltou === true);
  t("sem mudança no comprovante dela: null", manterAnexoNaoEnviado("dp_rp1", base, Object.assign({}, base, { valor: 90 }), srv) === null);
  t("pedido que não é da representante (atendimento interno): null", manterAnexoNaoEnviado("dp_PI1", { id: "PI1", internoId: "I1" }, { id: "PI1", internoId: "I1", comprovante: { nome: "a.jpg" } }, { id: "PI1", internoId: "I1", status: "direcionado" }) === null);
  t("outras chaves do módulo (kp_, lf de atendimento): null", manterAnexoNaoEnviado("kp_1", {}, { a: 1 }, {}) === null);
}
console.log("5) Formulário do acerto: o que a tela reenvia sozinha (anexosParaReenviar)");
{
  const { anexosParaReenviar, marcaDoAnexo } = await jiti.import("@/apps/montagem/domain/anexo-nao-enviado");
  const an = (n) => ({ nome: n + ".jpg", tipo: "image/jpeg", dados: "/api/arquivo/ar_" + n + ".jpg", tamanho: 1 });
  const est = { p1: { aguardando: true, comp: false, pago: false }, p2: { aguardando: false, comp: false, pago: false }, p3: { aguardando: false, comp: true, pago: false }, p4: { aguardando: false, comp: false, pago: true }, p6: { aguardando: false, comp: false, pago: false }, p7: { aguardando: false, comp: false, pago: false } };
  const form = [{ pid: "p1", anexo: an("a1") }, { pid: "p2", anexo: an("a2") }, { pid: "p3", anexo: an("a3") }, { pid: "p4", anexo: an("a4") }, { pid: "p5", anexo: an("a5") }, { pid: "p6", anexo: { nome: "do-link.pdf", link: "L1" } }, { pid: "p7", anexo: an("a7"), juntadoA: "p2" }, { pid: "", anexo: an("a8") }, { pid: "p2b" }, null];
  const estDe = (p) => est[p.pid] || null, feitos = {}, r = anexosParaReenviar(form, estDe, feitos, "K1");
  t("reenvia quem espera a conta (antes ficava de fora) e quem já tem a conta", r.map((x) => x.pid).join(",") === "p1,p2", r.map((x) => x.pid));
  t("fica de fora: já tem comprovante, já confirmado, sem linha no lançamento, anexo sem arquivo, juntado a outro, sem código", !r.some((x) => ["p3", "p4", "p5", "p6", "p7", ""].indexOf(x.pid) >= 0));
  r.forEach((x) => { feitos[x.pid] = x.marca; });
  t("um reenvio automático por arquivo: o mesmo arquivo não sai de novo (servidor recusou = sem laço)", anexosParaReenviar(form, estDe, feitos, "K1").length === 0);
  const form2 = form.map((p) => (p && p.pid === "p1" ? { pid: "p1", anexo: an("outro") } : p)), r2 = anexosParaReenviar(form2, estDe, feitos, "K1");
  t("arquivo trocado no formulário volta a ser reenviado (é outro arquivo)", r2.length === 1 && r2[0].pid === "p1" && r2[0].anexo.nome === "outro.jpg");
  t("a marca muda com o acerto, o pagamento e o arquivo", marcaDoAnexo("K1", form[0]) !== marcaDoAnexo("K2", form[0]) && marcaDoAnexo("K1", form[0]) !== marcaDoAnexo("K1", form[1]) && marcaDoAnexo("K1", form[0]) === marcaDoAnexo("K1", { pid: "p1", anexo: an("a1") }));
  // com o lançamento e o pedido: a mesma regra do servidor para a origem "rascunho"
  const lfDe = (partes, o) => ({ id: "LFR_PK1", origem: "rep", linhas: [Object.assign({ tipo: "pagamento", forma: "pix", valor: 100, pid: "p2", partes }, o)] }), so2 = [{ pid: "p2", anexo: an("a2") }];
  const com = (lfX, dp) => anexosParaReenviar(so2, estDe, {}, "K1", { lf: lfX, dpDe: () => dp || null }).length;
  t("parte sem arquivo: reenvia", com(lfDe([{ descricao: "Conta Um", valor: 100, comprovante: null, ok: false }])) === 1);
  t("pedido cancelado no Direcionar: não reenvia", com(lfDe([{ descricao: "Conta Um", valor: 100, comprovante: null, ok: false }]), { status: "cancelado" }) === 0);
  t("arquivo que o Financeiro marcou como incorreto: não volta", com(lfDe([{ descricao: "Conta Um", valor: 100, comprovante: null, ok: false }]), { status: "direcionado", comprovanteIncorreto: { nome: "a2.jpg" } }) === 0);
  t("arquivo que já foi substituído neste pagamento: não volta", com(lfDe([{ descricao: "Conta Um", valor: 100, comprovante: null, ok: false, compTrocas: [{ de: { nome: "a2.jpg", url: "/api/arquivo/ar_a2.jpg" }, para: { nome: "z.jpg", url: "/api/arquivo/ar_z.jpg" } }] }])) === 0);
  t("comprovante tratado pela direção (histórico na parte): não volta", com(lfDe([{ descricao: "Conta Um", valor: 100, comprovante: null, ok: false, compHist: [{ de: { nome: "q.jpg", url: "/api/arquivo/ar_q.jpg" }, para: null }] }])) === 0);
  t("lista vazia e formulário sem pagamentos não quebram", anexosParaReenviar(null, estDe, null, "K1").length === 0 && anexosParaReenviar([], estDe, {}, "").length === 0);
}
console.log("6) A tela dela usa as duas peças (confere o texto dos arquivos)");
{
  const fs = await import("node:fs");
  const rep = fs.readFileSync(path.join(raiz, "src/apps/montagem/mobile/representante.js"), "utf8"), sync = fs.readFileSync(path.join(raiz, "src/apps/montagem/lib/sync-modulos.js"), "utf8");
  t("mobile/representante.js reenvia quando acontece (efeito com anexosParaReenviar), não só no Finalizar", /useEffect\(function\(\)\{\s*if\(tela!=="calcacerto" \|\| !kitSel \|\| EXEMPLO\) return;\s*anexosParaReenviar\(acertoForm\.pagamentos, estPag, compReenviado\.current, kitSel\.id, \{lf:/.test(rep));
  t("o reenvio do Finalizar não exige mais a conta recebida (saiu o \"!es.aguardando\")", /var compSoNoCelular = [^\n]*p\.pid && p\.anexo && es && !es\.comp; \}\);/.test(rep) && !/p\.anexo && es && !es\.aguardando && !es\.comp/.test(rep));
  t("lib/sync-modulos.js reaplica o anexo dela na leitura (manterAnexoNaoEnviado), só na conta de representante", /if\(!jaEsta && repCodDaConta\(\)\)\{\s*try \{ var ra = manterAnexoNaoEnviado\(k, /.test(sync));
}
console.log("\nANEXO NÃO ENVIADO: " + ok + " ok, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
