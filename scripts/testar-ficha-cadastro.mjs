// Ficha da Central de cadastros e edição da chave Pix pela ficha (15/12/2026). Dados só de teste; nada grava. Rodar na raiz: node scripts/testar-ficha-cadastro.mjs
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(), jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": raiz + "/src" }, interopDefault: true });
const { montarCentral } = await jiti.import("@/apps/montagem/domain/cadastro-central");
const { fontesDoEstado } = await jiti.import("@/apps/montagem/domain/cadastro-fontes");
const { indiceDoEstado, projetarFicha, negociacoesDaFicha, historicoDaFicha } = await jiti.import("@/apps/montagem/domain/cadastro-ficha");
const { acoesDaChave } = await jiti.import("@/apps/montagem/pages/CadastroPessoas");
const { ffReduz } = await jiti.import("@/apps/montagem/domain/financeiro-familiar");
const { cpReduz } = await jiti.import("@/apps/montagem/domain/controle-pagamentos");
const { pfReduz } = await jiti.import("@/apps/montagem/domain/pf");
const { prReduz } = await jiti.import("@/apps/montagem/domain/producao");
let ok = 0, bad = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  OK   " + n); } else { bad++; console.log("  FALHA " + n + " -> " + JSON.stringify(x)); } };
const cic = { periodicidade: "mensal", cortes: [31], prazoDias: 0 }, RED = { CP: cpReduz, FF: ffReduz, PF: pfReduz, PR: prReduz };
const base = () => ({
  rh: { config: { escalas: [{ id: "e", dias: [] }], escalaPadrao: "e" }, colab: {}, novos: [{ id: "lia-teste", nome: "Lia Teste Souza", setor: "Estoque Teste", cnpj: "34" }] },
  px: { contas: [] }, saldosContas: { blocos: [], contas: [] }, pr: { historico: [], movCasa: [], lancamentos: {}, pessoasCasa: [{ id: "pc1", nome: "Nair Teste", tipo: "externo", destinoId: "dNair" }] },
  cp: { func: {}, orientacoes: [], chaves: { "prest|Teo Teste|Nubank": { grupo: "prest", nome: "Teo Teste", banco: "Nubank", chave: "teo@teste.com", chaveTipo: "EMAIL", favorecido: "Rui Teste" } }, destinos: [
    { id: "dLia", nome: "Lia", tipo: "PRESTADOR", ativo: true, fornId: 91, numerario: "PS" },
    { id: "dTeo", nome: "Teo Teste", tipo: "PRESTADOR", ativo: true, chaveRef: "prest|Teo Teste|Nubank", numerario: "PPP" },
    { id: "dNair", nome: "Nair Teste", tipo: "PRESTADOR", ativo: true, numerario: "PPP" }] },
  pf: { seq: { F: 100, P: 3, L: 2 }, lancamentos: [{ id: 1, fornId: 91, chave: "91|2026-12-31", valor: 100, data: "2026-12-05", alocs: [] }], pagamentos: [], acertos: {}, mqDist: {}, mqFech: {}, mqPassadas: [], mqBaixas: [], mqFornId: null, ajustesPed: {}, linksPedido: {}, tokensAcerto: {}, ptBoleto: {}, ptAberto: {}, descontos: [], ajustes: [], fornecedores: [{ id: 91, nome: "Lia", tipo: "prestador", cat: "Segurança", ciclo: cic, identidade: "rh.colab:lia-teste" }],
    pedidos: [{ id: 1, fornId: 91, numero: "---", data: "2026-12-01", total: 1000, semNF: 1000, comNF: 0, parcelas: [{ valor: 900, venc: "2026-12-31", forma: "pix_revendedora", status: "Pendente" }, { valor: 100, venc: "2026-12-31", forma: "pix_revendedora", status: "Pago" }] }] },
  ff: { contas: [], parcelas: {}, transf: [], liberados: [], prolabore: {}, pixMeta: {}, pix: [], regras: [], fechamentos: {}, hist: [], contasBanc: [{ id: "cbLia", nome: "Conta Lia", banco: "Inter", prestadorId: "pLia", ativo: true }],
    personas: [{ id: "marcus", nome: "Marcus", tipo: "SOCIO", ativo: true }, { id: "anamaria", nome: "Anamaria", tipo: "SOCIO", ativo: true }],
    prest: [{ id: "pLia", nome: "Lia", servico: "Bônus", responsavelId: "marcus", ativo: false, encerrado: true, identidade: "rh.colab:lia-teste" }, { id: "pLia2", nome: "Lia", servico: "Mercado", responsavelId: "anamaria", ativo: true, identidade: "rh.colab:lia-teste" }],
    dividas: [{ id: "v1", prestId: "pLia2", valor: 200, data: "2026-12-01", descricao: "Teste" }, { id: "v0", prestId: "pLia", valor: 10, data: "2026-01-01" }], repasses: [{ id: "r0", prestId: "pLia", valor: 10, data: "2026-01-02" }] },
});
const monta = (s) => { const f = fontesDoEstado(s, { viewFam: true, verCpf: true }), fs = montarCentral(f.registros, f.ligacoes), ix = indiceDoEstado(s); return { fs, ix, acha: (rid) => projetarFicha(fs.find((x) => x.fontes.some((y) => y.rid === rid)), ix) }; };
const semCadastro = (s) => JSON.stringify([s.pf.pedidos, s.pf.lancamentos, s.pf.pagamentos, s.ff.dividas, s.ff.repasses, s.ff.contas, s.ff.transf, s.ff.pix, s.pr.movCasa, s.pr.lancamentos]);

console.log("1. Vínculos, negociações e responsáveis separados");
let s = base(), m = monta(s), lia = m.acha("rh.colab:lia-teste"), g = negociacoesDaFicha(lia.f, m.ix);
t("vínculo encerrado com o Marcus aparece inativo", lia.vinculos.some((v) => v.contexto === "Marcus" && v.situacao === "Inativo" && v.definitivo), lia.vinculos);
t("vínculo aberto com a Anamaria aparece ativo", lia.vinculos.some((v) => v.contexto === "Anamaria" && v.situacao === "Ativo"), lia.vinculos);
t("resumo da coluna não cita o Marcus, que está encerrado", !/Marcus/.test(lia.txVinculos) && /Estoque Teste/.test(lia.txVinculos), lia.txVinculos);
t("três negociações, uma por responsável, sem soma", g.length === 3 && g.find((x) => x.contexto === "Sorelly").saldo === 900 && g.find((x) => x.contexto === "Sorelly").linhas[0].situacao === "1 de 2 parcelas pagas" && g.find((x) => x.contexto === "Anamaria").saldo === 200 && g.find((x) => x.contexto === "Marcus").saldo === 0, g.map((x) => [x.contexto, x.saldo]));
t("conta só do vínculo encerrado não vira pendência", !lia.pendencias.some((p) => p.evidencia === "Conta Lia"), lia.pendencias);
const teo = m.acha("cp.destinos:dTeo");
t("titular diferente da pessoa aparece como conta de terceiro", teo.contas.length === 1 && teo.contas[0].terceiro && teo.contas[0].titular === "Rui Teste", teo.contas);
t("coluna Chaves Pix traz o tipo, nunca a chave", teo.txChaves === "E-mail" && !JSON.stringify([teo.txBanco, teo.txChaves, teo.txContas, teo.txPendencias]).includes("teo@"), teo.txChaves);
t("histórico não inventa alteração", historicoDaFicha(teo.f, m.ix).alteracoes.length === 0, historicoDaFicha(teo.f, m.ix).alteracoes);

console.log("2. Editar a chave pela linha grava só no cadastro dono e não mexe em dinheiro");
const grava = (s0, alvo, tipo, valor) => acoesDaChave(alvo, tipo, valor, "teste").reduce((x, a) => ({ ...x, ...(RED[a.type](x, a).patch || {}) }), s0);
const casos = [["troca a chave do prestador", "cp.destinos:dTeo", (p) => p.contas[0].editar], ["cadastra a chave do funcionário", "rh.colab:lia-teste", (p) => p.f.novaChave || (p.contas.find((c) => c.editar) || {}).editar], ["cadastra a chave da conta da família", "ff.contasBanc:cbLia", (p) => (p.contas.find((c) => c.c && c.c.id === "cbLia") || {}).editar], ["cadastra a chave da produtora externa", "pr.casa:pc1", (p) => p.f.novaChave]];
for (const [nome, rid, pega] of casos) {
  const s0 = base(), alvo = pega(monta(s0).acha(rid)), antes = semCadastro(s0);
  if (!alvo) { t(nome, false, "sem alvo"); continue; }
  const s1 = grava(s0, alvo, "EMAIL", "nova@teste.com"), p1 = monta(s1).acha(rid);
  t(nome + " (" + alvo.op + ")", p1.contas.some((c) => c.chave === "nova@teste.com"), p1.contas);
  t("  pedidos, dívidas, pagamentos e lançamentos iguais", semCadastro(s1) === antes);
}
{ const s0 = base(), s1 = grava(s0, monta(s0).acha("cp.destinos:dTeo").contas[0].editar, "EMAIL", "nova@teste.com"), a = monta(s1);
  t("só a chave do Teo mudou", JSON.stringify(a.acha("rh.colab:lia-teste").contas) === JSON.stringify(monta(s0).acha("rh.colab:lia-teste").contas));
  t("alteração aparece no histórico", historicoDaFicha(a.acha("cp.destinos:dTeo").f, a.ix).alteracoes.length === 1); }
console.log("\n" + ok + " OK, " + bad + " falha(s)"); process.exit(bad ? 1 : 0);
