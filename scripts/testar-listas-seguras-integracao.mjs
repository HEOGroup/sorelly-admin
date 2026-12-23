// PROVA COM DOIS PROCESSOS E DADO GRAVADO EM ARQUIVO (23/12/2026). Cada processo é uma instância inteira (tela + rota + gravação de verdade), sem memória em comum; os dois gravam no mesmo arquivo.
// Refaz o caso real com dados INVENTADOS: lista com números repetidos, duas telas, inclusões ao mesmo tempo, cartão automático, exclusão. No fim um TERCEIRO processo abre do zero e confere.
// Uso: node scripts/testar-listas-seguras-integracao.mjs
import { fork } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const eu = fileURLToPath(import.meta.url), MES = "2026-12";
const passada = (id, rev, valor) => ({ id, data: MES + "-05", rev, valor, band: "VISA", parc: "1x", maq: "Getnet" });
if (process.argv[2] === "instancia") {
  const A = await import("./lib/arnes-sync-pix.mjs"), { ligarNoArquivo } = await import("./lib/banco-arquivo.mjs");
  const n = Number(process.argv[4]); A.semear(100 + n); A.semearCadastro(); ligarNoArquivo(process.argv[3]);
  let conta; for (let i = 0; i <= n; i++) conta = await A.criarConta({ perfil: "ADMIN", pessoaId: 70 + n, nome: "Conta " + n });
  const T = await A.abrirAparelho({ nome: "instância " + n, login: conta, modulos: ["pag", "pf"] }); await A.avancar(3000);
  const ops = { cartao: (r, v) => T.d({ type: "PF", op: "mq_passada_add", data: MES + "-23", rev: r, valor: v, band: "VISA", parc: "1x", maq: "Getnet" }), pix: (r, v) => T.d({ type: "PF", op: "lanc_add", chave: "1|2026-12-31", data: MES + "-23", revendedora: r, valor: v, conta: "Banco" }),
    excluir: (r) => { const x = T.s.pf.mqPassadas.find((q) => q.rev === r); T.d({ type: "PF", op: "mq_passada_del", id: x.id, ref: x }); }, ler: () => T.dentro(() => T.sm.recarregarModulos(["pf", "pag"])) };
  process.on("message", async (m) => { if (m.fim) process.exit(0); for (const o of m.ops || []) ops[o[0]](...o.slice(1)); await A.avancar(m.espera || 4000); process.send({ passadas: T.s.pf.mqPassadas.map((x) => x.rev), pix: T.s.pf.lancamentos.map((x) => x.revendedora) }); });
  process.send({ pronto: true });
} else {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "listas-")), arq = path.join(pasta, "banco.db"), { abrirArquivo } = await import("./lib/banco-arquivo.mjs"), d = abrirArquivo(arq);
  const pf = { fornecedores: [{ id: 1, nome: "Fornecedor Teste", ciclo: { tipo: "mensal", dia: 31 }, ativo: true }], acertos: {}, pagamentos: [], tokensAcerto: {}, mqBaixas: [], mqDist: {}, ptSaldoIni: 0, ptBoleto: {}, ptAberto: {}, mqFornId: 1, pedidos: [], lancamentos: [],
    mqPassadas: [passada(650, "Antigo 1", 10), passada(653, "Antigo 2", 20), passada(653, "Antigo 3", 30), passada(654, "Antigo 4", 40), passada(654, "Antigo 5", 50)], mqFech: { [MES]: { bruto: 150, liquido: 140, parcelas: 2 } }, seq: { L: 1, F: 2, P: 1, Pg: 1, mqP: 655, mqB: 1 } };
  const poe = d.prepare("insert into estado_modulo values (?,?,?,?,?)"); poe.run("pf", JSON.stringify(pf), 100, new Date().toISOString(), "teste"); poe.run("pag", "{}", 1, new Date().toISOString(), "teste");
  const abrir = (n) => new Promise((r, x) => { const p = fork(eu, ["instancia", arq, String(n)], { execArgv: ["--no-warnings"] }); p.once("message", () => r(p)); p.once("exit", (c) => x(new Error("instância saiu " + c))); });
  const pede = (p, m) => new Promise((r) => { p.once("message", r); p.send(m); }), banco = () => JSON.parse(d.prepare("select conteudo from estado_modulo where modulo='pf'").get().conteudo);
  let ok = 0, falha = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  ok    " + n); } else { falha++; console.log("  FALHA " + n + (x === undefined ? "" : "  → " + JSON.stringify(x))); } }, tem = (l, r) => l.filter((x) => (x.rev || x.revendedora) === r).length;
  const [p1, p2] = await Promise.all([abrir(1), abrir(2)]);
  await pede(p1, { ops: [["cartao", "Venda 1", 661.7]] }); await pede(p2, { ops: [["cartao", "Venda 2", 704.6]] });
  t("tela atrasada não apaga a venda da outra instância", tem(banco().mqPassadas, "Venda 1") === 1 && tem(banco().mqPassadas, "Venda 2") === 1, banco().mqPassadas.map((x) => x.rev));
  for (let i = 0; i < 6; i++) await Promise.all([pede(p1, { ops: [["cartao", "A" + i, i + 1.01], ["pix", "PA" + i, i + 2.02]], espera: 3000 }), pede(p2, { ops: [["cartao", "B" + i, i + 3.03], ["pix", "PB" + i, i + 4.04]], espera: 3000 })]);
  await pede(p1, { ops: [["ler"]] }); await pede(p1, { ops: [["excluir", "Antigo 3"]] }); await pede(p2, { ops: [["cartao", "Depois", 7.07]] });
  [p1, p2].forEach((p) => { p.removeAllListeners("exit"); p.send({ fim: 1 }); });
  const p3 = await abrir(3), tela = await pede(p3, { ops: [["ler"]] }); p3.removeAllListeners("exit"); p3.send({ fim: 1 });
  const f = banco(), m = f.mqPassadas, nomes = [...Array(6).keys()].flatMap((i) => ["A" + i, "B" + i]), cent = (l) => l.reduce((s, x) => s + Math.round(x.valor * 100), 0);
  const esperado = 15000 - 3000 + 66170 + 70460 + 707 + [0, 1, 2, 3, 4, 5].reduce((s, i) => s + 100 * i + 101 + 100 * i + 303, 0), espPix = [0, 1, 2, 3, 4, 5].reduce((s, i) => s + 100 * i + 202 + 100 * i + 404, 0);
  t("as 12 vendas simultâneas estão uma vez cada", nomes.every((r) => tem(m, r) === 1), nomes.filter((r) => tem(m, r) !== 1)); t("os 12 Pix simultâneos estão uma vez cada", nomes.every((r) => tem(f.lancamentos, "P" + r) === 1), nomes.filter((r) => tem(f.lancamentos, "P" + r) !== 1));
  t("a exclusão tirou só a venda escolhida, de número repetido, e ela não voltou", tem(m, "Antigo 3") === 0 && ["Antigo 1", "Antigo 2", "Antigo 4", "Antigo 5"].every((r) => tem(m, r) === 1), m.filter((x) => /Antigo/.test(x.rev)).map((x) => x.rev));
  t("total das passadas em centavos: " + esperado, cent(m) === esperado, cent(m)); t("total dos Pix em centavos: " + espPix, cent(f.lancamentos) === espPix, cent(f.lancamentos));
  t("bruto do mês = soma das passadas", Math.round(f.mqFech[MES].bruto * 100) === esperado, f.mqFech[MES].bruto); const novos = m.filter((x) => !/Antigo/.test(x.rev)); t("nenhum número novo repetido", new Set(novos.map((x) => x.id)).size === novos.length && new Set(f.lancamentos.map((x) => x.id)).size === f.lancamentos.length);
  t("um terceiro processo, aberto do zero, mostra o mesmo que o arquivo", tela.passadas.length === m.length && tela.pix.length === f.lancamentos.length, [tela.passadas.length, m.length]);
  const aud = d.prepare("select count(*) n from estado_modulo_log where modulo='pf:auditoria'").get().n; t("trilha gravada no arquivo (" + aud + " linhas)", aud >= 10);
  d.close(); try { fs.rmSync(pasta, { recursive: true, force: true }); } catch { /* pasta temporária */ } console.log("\n" + ok + " ok, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
}
