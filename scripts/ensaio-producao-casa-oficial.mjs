// ENSAIO SOMENTE LEITURA da regularização da Produção Casa nos dados oficiais (Marcus, 20/12/2026). NÃO GRAVA NADA: lê pr e pf do banco, calcula em memória e imprime.
//   node --env-file=.env.local --import ./scripts/lib/alias-src.mjs scripts/ensaio-producao-casa-oficial.mjs
// Mostra: quais entregas de pr já estão cobertas pelos pedidos do Financeiro, quais não, quais vencimentos mudariam (para o dia 29), quais identificadores e pagamentos precisam de vínculo preservado,
// quais produtoras não têm ligação em pessoasCasa e a diferença financeira antes e depois. Saída só no terminal (nada de chave Pix, CPF ou documento).
delete process.env.SIMULACAO_ACERTOS;
const { consulta, pool } = await import("../src/server/db.js");
const PF = await import("../src/apps/montagem/domain/pf.js");
const OB = await import("../src/apps/montagem/domain/producao-obrigacao.js");
const MES = await import("../src/apps/montagem/domain/pf-mes.js");
const CIC = await import("../src/apps/montagem/domain/producao-ciclo.js");
const lerModulo = async (m) => (await consulta("select conteudo from sorelly.estado_modulo where modulo=$1", [m])).rows[0].conteudo;
const pf = await lerModulo("pf"), pr = await lerModulo("pr");
const r2 = (n) => Math.round(n * 100) / 100, R = (n) => "R$ " + n.toFixed(2).replace(".", ",");
const forn = Object.fromEntries(pf.fornecedores.map((f) => [f.id, f]));
const nomeDe = (id) => (forn[id] || {}).nome || "forn " + id;

console.log("=== 1. ENTREGAS DA PRODUÇÃO (pr) E COBERTURA NO FINANCEIRO ===");
const sit = OB.situacaoDoReconhecimento(pr, pf);
const cont = {};
sit.entregas.forEach((e) => { cont[e.estado] = (cont[e.estado] || { n: 0, valor: 0, qtd: 0 }); cont[e.estado].n++; cont[e.estado].valor = r2(cont[e.estado].valor + e.valor); cont[e.estado].qtd += e.qtd; });
Object.entries(cont).forEach(([k, v]) => console.log(k.padEnd(20), "entregas", String(v.n).padStart(3), "peças", String(v.qtd).padStart(6), R(v.valor)));
console.log("\nentrega por pessoa e dia (pr):");
sit.entregas.forEach((e) => console.log("  ", e.dia, e.pessoa.padEnd(28), String(e.qtd).padStart(5), "pç ×", e.tarifa.toFixed(2), "=", R(e.valor).padStart(10), "·", e.estado, e.pedidos ? "(pedidos " + e.pedidos.map((p) => p.pedId).join(",") + ")" : ""));

console.log("\n=== 2. COMPARAÇÃO POR PESSOA (só pessoas que têm entrega em pr) ===");
const linhas = MES.linhasProducaoPf(pf, null).filter((l) => l.ciclo === "2026-12");
const resumo = OB.resumoDoCiclo(pr, pf).linhas;
resumo.forEach((g) => {
  const ls = linhas.filter((l) => l.fornId === g.fornId);
  const reg = r2(ls.reduce((t, l) => t + l.aPagar, 0)), pago = r2(ls.reduce((t, l) => t + l.pago, 0));
  console.log(g.pessoa.padEnd(28), "forn", String(g.fornId).padEnd(3), "pr:", R(g.produzido).padStart(10), "(coberta", R(g.coberta) + ", a reconhecer", R(g.aReconhecer) + ")", "| Financeiro:", R(reg).padStart(10), "pedidos", ls.length, "| pago", R(pago));
});

console.log("\n=== 3. TODAS AS OBRIGAÇÕES DE DEZEMBRO NO FINANCEIRO (pedidos 'levou') ===");
const pessoas = {};
linhas.forEach((l) => { const p = pessoas[l.fornId] || (pessoas[l.fornId] = { nome: nomeDe(l.fornId), ped: new Set(), reg: 0, pago: 0, vencs: new Set(), janelas: new Set() }); p.ped.add(l.pedidoId); p.reg = r2(p.reg + l.aPagar); p.pago = r2(p.pago + l.pago); p.vencs.add(l.ate); p.janelas.add(l.janela); });
const vincPessoas = new Set((pr.pessoasCasa || []).map((p) => Number(p.fornId)));
Object.entries(pessoas).sort((a, b) => b[1].reg - a[1].reg).forEach(([id, p]) => console.log(p.nome.padEnd(34), "forn", String(id).padEnd(3), "pedidos", String(p.ped.size).padStart(2), R(p.reg).padStart(10), "pago", R(p.pago).padStart(8), "venc atual", [...p.vencs].join(","), "janelas", [...p.janelas].join(","), vincPessoas.has(Number(id)) ? "" : "· SEM VÍNCULO em pessoasCasa"));
const totReg = r2(Object.values(pessoas).reduce((t, p) => t + p.reg, 0));
console.log("TOTAL pessoas", Object.keys(pessoas).length, "registrado", R(totReg), "pago", R(r2(Object.values(pessoas).reduce((t, p) => t + p.pago, 0))));

console.log("\n=== 4. VENCIMENTOS QUE MUDARIAM (regra: dia 29, ajustado) ===");
const alvo = CIC.pagamentoDoCiclo(2026, 12);
const peds = pf.pedidos.filter((pd) => PF.cicloDoPedido(pd) === "2026-12" && !pd.prodCasa);
let mudam = 0, pagas = 0; const clone = JSON.parse(JSON.stringify(pf));
clone.pedidos.forEach((pd) => { if (PF.cicloDoPedido(pd) !== "2026-12" || pd.prodCasa) return; pd.parcelas.forEach((p) => { if (p.venc !== alvo) { if (p.status === "Pago") pagas++; else { p.venc = alvo; mudam++; } } }); });
console.log("vencimento da regra:", alvo, "· parcelas abertas a mudar:", mudam, "· parcelas já pagas que NÃO mudariam (preservam a janela do pagamento):", pagas, "· pedidos:", peds.length);

console.log("\n=== 5. PAGAMENTOS E VÍNCULOS (a chave do pagamento precisa continuar existindo) ===");
const chavesAntes = new Set(), chavesDepois = new Set();
Object.keys(pessoas).forEach((id) => { PF.janelasDoForn(pf, Number(id)).forEach((j) => chavesAntes.add(j.chave)); PF.janelasDoForn(clone, Number(id)).forEach((j) => chavesDepois.add(j.chave)); });
const lancs = pf.lancamentos.filter((l) => pessoas[l.fornId] && !l.retirado && PF.cicloDoPedido && true);
let orfaos = 0; lancs.forEach((l) => { if (!chavesDepois.has(l.chave)) orfaos++; });
console.log("lançamentos de pagamento dessas pessoas (não retirados):", lancs.length, "· valor", R(r2(lancs.reduce((t, l) => t + l.valor, 0))), "· ficariam sem janela depois da mudança:", orfaos);
lancs.forEach((l) => console.log("  pagamento nº", l.id, nomeDe(l.fornId), R(l.valor), "janela", l.chave, "→", chavesDepois.has(l.chave) ? "preservada" : "PERDERIA O VÍNCULO", l.origemPix ? "· origem Direcionar" : ""));
const antes = r2(Object.keys(pessoas).reduce((t, id) => t + PF.janelasDoForn(pf, Number(id)).reduce((s, j) => s + Math.min(PF.pagoJanela(pf, j.chave), j.total), 0), 0));
const depois = r2(Object.keys(pessoas).reduce((t, id) => t + PF.janelasDoForn(clone, Number(id)).reduce((s, j) => s + Math.min(PF.pagoJanela(clone, j.chave), j.total), 0), 0));
console.log("pago reconhecido antes:", R(antes), "· depois:", R(depois), "· diferença:", R(r2(depois - antes)));

console.log("\n=== 6. O QUE AINDA PRECISA DE REVISÃO ===");
console.log("entregas de pr sem fornecedor ligado:", sit.semVinculo.length);
console.log("divergências / itens para revisão:", sit.divergencias.length);
sit.divergencias.forEach((d) => console.log("  -", d.tipo, "·", d.pessoa || "", d.datas ? d.datas.join(",") : d.dia || "", d.pedidos ? "pedidos " + d.pedidos.join(",") : "", d.observacao || (d.produzidas != null ? "produzidas " + d.produzidas + " × nos pedidos " + d.nosPedidos : "")));
const aRec = sit.acoes; console.log("ações de reconhecimento pendentes:", aRec.length, aRec.map((a) => nomeDe(a.fornId) + " " + R(a.total) + " (" + a.origens.length + " dia(s))").join(" ; ") || "nenhuma");
const total2 = r2(totReg + aRec.reduce((t, a) => t + a.total, 0));
console.log("\nTotal do ciclo de dezembro no Financeiro hoje:", R(totReg), "· com o que falta reconhecer:", R(total2), "· diferença:", R(r2(total2 - totReg)));
console.log("(nada foi gravado)");
await pool().end(); process.exit(0);
