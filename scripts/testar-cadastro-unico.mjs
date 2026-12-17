// Cadastro único na abertura de negociação (rodada 5, 15/12/2026). Dados só de teste; nada grava. Rodar na raiz: node scripts/testar-cadastro-unico.mjs
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(), jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": raiz + "/src" }, interopDefault: true });
const { montarCentral } = await jiti.import("@/apps/montagem/domain/cadastro-central");
const { fontesDoEstado } = await jiti.import("@/apps/montagem/domain/cadastro-fontes");
const { vinculoFamilia, vinculoEmpresa, fichaDeMesmoNome } = await jiti.import("@/apps/montagem/domain/cadastro-vinculo");
const { ffReduz } = await jiti.import("@/apps/montagem/domain/financeiro-familiar");
const { cpReduz, destinoDoPrestFam } = await jiti.import("@/apps/montagem/domain/controle-pagamentos");
const { pfReduz } = await jiti.import("@/apps/montagem/domain/pf");
let ok = 0, bad = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  OK   " + n); } else { bad++; console.log("  FALHA " + n + " -> " + JSON.stringify(x)); } };
const cic = { periodicidade: "mensal", cortes: [31], prazoDias: 0 };
const base = () => ({
  rh: { config: { escalas: [{ id: "e", dias: [] }], escalaPadrao: "e" }, colab: {}, novos: [{ id: "lia-teste", nome: "Lia Teste Souza", setor: "Teste", cnpj: "34" }] },
  px: { contas: [] }, saldosContas: { blocos: [], contas: [] }, pr: { movCasa: [], lancamentos: {} },
  cp: { func: {}, chaves: {}, orientacoes: [], destinos: [
    { id: "dLia", nome: "Lia", tipo: "PRESTADOR", ativo: true, fornId: 91, numerario: "PS" }, { id: "dBeto", nome: "Beto", tipo: "PRESTADOR", ativo: true, prestFamId: "pBeto", personaId: "marcus" }] },
  pf: { seq: { F: 100, P: 1, L: 1 }, pedidos: [], lancamentos: [], pagamentos: [], fornecedores: [{ id: 91, nome: "Lia", tipo: "prestador", cat: "Outros", ciclo: cic, identidade: "rh.colab:lia-teste" }] },
  ff: { ...JSON.parse(JSON.stringify({ contas: [], parcelas: {}, transf: [], liberados: [], prolabore: {}, pixMeta: {}, pix: [], regras: [], fechamentos: {}, hist: [], contasBanc: [] })),
    personas: [{ id: "marcus", nome: "Marcus", tipo: "SOCIO", ativo: true }, { id: "lucas", nome: "Lucas", tipo: "SOCIO", ativo: true }, { id: "anamaria", nome: "Anamaria", tipo: "SOCIO", ativo: true }],
    prest: [{ id: "pLia", nome: "Lia", responsavelId: "marcus", ativo: false, identidade: "rh.colab:lia-teste" }, { id: "pBeto", nome: "Beto", responsavelId: "marcus", ativo: true }, { id: "pFim", nome: "Caio", responsavelId: "marcus", ativo: false, encerrado: true }],
    dividas: [{ id: "v1", prestId: "pBeto", valor: 2000, data: "2026-12-01" }, { id: "v0", prestId: "pLia", valor: 10, data: "2026-01-01" }], repasses: [{ id: "r0", prestId: "pLia", valor: 10, data: "2026-01-02" }] },
});
const central = (s) => { const f = fontesDoEstado(s, { viewFam: true, verCpf: false }); return montarCentral(f.registros, f.ligacoes); };
const acha = (fs, rid) => fs.find((f) => f.fontes.some((x) => x.rid === rid));
const aplica = (s, red, a) => { const r = red(s, { por: "teste", ...a }); return { s: { ...s, ...(r.patch || {}) }, msg: r.msg, ok: !!(r.patch && Object.keys(r.patch).length) }; };

console.log("1. Quem já foi prestador do sócio volta no mesmo vínculo");
let s = base(), fs = central(s), lia = acha(fs, "rh.colab:lia-teste"), n0 = fs.length;
t("uma ficha com RH, Negociações e vínculo do sócio", lia.fontes.some((x) => x.rid === "pf.fornecedores:91") && lia.fontes.some((x) => x.rid === "ff.prest:pLia"), lia.fontes);
let r = vinculoFamilia(lia, s, { responsavelId: "marcus" }), x;
t("reabre, não cria", r.op === "prest_set" && r.dados.id === "pLia", r);
x = aplica(s, ffReduz, { op: r.op, ...r.dados }); s = x.s;
t("continua uma ficha, com o mesmo histórico", central(s).length === n0 && s.ff.prest.length === 3 && s.ff.dividas.length === 2 && s.ff.repasses.length === 1, s.ff.prest);
x = aplica(s, cpReduz, { op: "destinos_prest" }); s = x.s;
const dEmp = s.cp.destinos.find((d) => d.id === "dLia"), dFam = s.cp.destinos.find((d) => d.prestFamId === "pLia");
t("o destino da empresa NÃO vira destino do sócio", !dEmp.prestFamId && dEmp.numerario === "PS", dEmp);
t("o sócio ganha destino próprio, com o nome dele", dFam && dFam.nome === "Lia · Marcus" && dFam.personaId === "marcus", dFam);
t("rodar de novo não cria outro", !aplica(s, cpReduz, { op: "destinos_prest" }).ok && destinoDoPrestFam(s.cp, s.ff.prest[0]).pronto, s.cp.destinos.length);
t("depois do destino novo continua uma ficha", central(s).length === n0, central(s).map((f) => f.nome));

console.log("2. Mesma pessoa, vários sócios e a Sorelly ao mesmo tempo");
let beto = acha(central(s), "ff.prest:pBeto");
t("aberto com o mesmo sócio: avisa, não cria", vinculoFamilia(beto, s, { responsavelId: "marcus" }).ja === true, null);
for (const soc of ["lucas", "anamaria"]) { r = vinculoFamilia(acha(central(s), "ff.prest:pBeto"), s, { responsavelId: soc, servico: "Teste" }); x = aplica(s, ffReduz, { op: r.op, ...r.dados }); s = x.s; }
t("dois vínculos novos, nome com o sócio", s.ff.prest.filter((p) => p.identidade === "ff.prest:pBeto").map((p) => p.nome).join() === "Beto Lucas,Beto Anamaria", s.ff.prest.map((p) => p.nome));
r = vinculoEmpresa(beto, s, "prestador"); t("sem registro na empresa: cria com a identidade", r.identidade === "ff.prest:pBeto", r);
x = aplica(s, pfReduz, { op: "forn_add", nome: "Beto", tipo: "prestador", cat: "Outros", ciclo: cic, ...r }); s = x.s;
fs = central(s); beto = acha(fs, "ff.prest:pBeto");
t("uma ficha, 3 sócios e a empresa", fs.length === n0 && beto.vinculos.filter((v) => v.fonte === "Financeiro familiar").map((v) => v.responsavel).sort().join() === "Anamaria,Lucas,Marcus" && beto.vinculos.some((v) => v.fonte === "Negociações"), beto.vinculos);
t("segunda vez na empresa: usa o registro que existe", vinculoEmpresa(beto, s, "prestador").ja === true, null);
const pLucas = s.ff.prest.find((p) => p.nome === "Beto Lucas");
x = aplica(s, ffReduz, { op: "divida_add", prestId: pLucas.id, valor: 500, data: "2026-12-10" }); s = x.s;
const soma = (id) => s.ff.dividas.filter((d) => d.prestId === id).reduce((a, d) => a + d.valor, 0);
t("dívida de um sócio não muda a do outro", soma(pLucas.id) === 500 && soma("pBeto") === 2000, s.ff.dividas);
x = aplica(s, ffReduz, { op: "prest_set", id: pLucas.id, patch: { ativo: false } });
beto = acha(central(x.s), "ff.prest:pBeto");
t("encerrar um vínculo não inativa a pessoa nem os outros", beto.situacao === "Ativo" && x.s.ff.prest.find((p) => p.id === "pBeto").ativo === true, beto.situacao);

console.log("3. Vínculo encerrado em definitivo");
const caio = acha(central(s), "ff.prest:pFim");
t("escolher de novo com o mesmo sócio: recusa", !!vinculoFamilia(caio, s, { responsavelId: "marcus" }).recusa, null);
t("dívida nova: recusa", !aplica(s, ffReduz, { op: "divida_add", prestId: "pFim", valor: 5, data: "2026-12-10" }).ok, null);
t("reabrir: recusa", !aplica(s, ffReduz, { op: "prest_set", id: "pFim", patch: { ativo: true } }).ok, null);

console.log("4. Nome igual é só aviso");
t("acha a ficha de mesmo nome", fichaDeMesmoNome(central(s), "lia teste SOUZA")?.id === "rh.colab:lia-teste", null);
t("nome diferente não acusa", fichaDeMesmoNome(central(s), "Outra Pessoa") === null, null);
x = aplica(s, ffReduz, { op: "prest_add", nome: "Lia Teste Souza", responsavelId: "lucas" });
t("pessoa nova sem escolher cadastro NÃO é unida pelo nome", central(x.s).length === central(s).length + 1, null);
console.log("\n" + ok + " OK, " + bad + " falha(s)"); process.exit(bad ? 1 : 0);
