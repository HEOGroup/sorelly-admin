// Teste da Central de cadastros V1 (10/12/2026): identidade conservadora, normalização, vários vínculos e contas, conflitos, permissões e ausência de escrita.
// Dados daqui são só de teste (nunca entram na tela). Rodar na raiz do projeto: node scripts/testar-central-cadastros.mjs
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": raiz + "/src" }, interopDefault: true });
const { montarCentral, filtrarFichas, chaveComparavel, docValido } = await jiti.import("@/apps/montagem/domain/cadastro-central");
const { fontesDoEstado } = await jiti.import("@/apps/montagem/domain/cadastro-fontes");
let ok = 0, bad = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  OK   " + n); } else { bad++; console.log("  FALHA " + n + " -> " + JSON.stringify(x)); } };

const papel = (categoria, situacao = "", extra = {}) => ({ categoria, vinculo: categoria, contexto: "Empresa", responsavel: "", situacao, ...extra });
const reg = (rid, nome, extra = {}) => ({ rid, ordem: 10, fonte: rid.split(":")[0], entidade: "x", idOriginal: rid.split(":")[1], nome, contas: [], chaves: [], numerarios: [], alertas: [], ...extra });
const chave = (valor, banco = "Banco A") => ({ valor, tipo: "", banco, origem: "teste" });
const CPF = "529.982.247-25", CPF2 = "111.444.777-35";

console.log("1. Identidade");
let f = montarCentral([reg("a:1", "Joana Prado"), reg("b:1", "Joana Prado")], []);
t("nome igual NÃO junta: 2 fichas com possível duplicidade", f.length === 2 && f.every(x => x.pendente && x.candidatos.length === 1 && x.candidatos[0].motivo === "Mesmo nome"), f.map(x => x.candidatos));
f = montarCentral([reg("a:1", "Joana", { chaves: [chave("11 98888-7777")] }), reg("b:1", "Joana Prado", { chaves: [chave("+55 (11) 98888-7777")] })], []);
t("chave Pix igual NÃO junta: avisa mesma chave", f.length === 2 && f[0].candidatos[0].motivo === "Mesma chave Pix", f.map(x => x.candidatos));
f = montarCentral([reg("a:1", "Joana Prado", { doc: CPF, chaves: [chave(CPF)] }), reg("b:1", "Carla Dias", { doc: CPF2, chaves: [chave(CPF)] })], []);
t("chave que é o CPF de outra pessoa: sem duplicidade; aviso só em quem tem a chave errada", f.length === 2 && f.every(x => !x.candidatos.length) && f.filter(x => x.pendencias.some(p => p.texto === "Chave Pix é o CPF de outra pessoa")).map(x => x.nome).join() === "Carla Dias", f.map(x => x.pendencias));
f = montarCentral([reg("a:1", "Joana"), reg("b:1", "Joana Prado Silva")], []);
t("nome parcial NÃO junta: candidato 'Nome parecido'", f.length === 2 && f[0].candidatos[0].motivo === "Nome parecido", f.map(x => x.candidatos));
f = montarCentral([reg("a:1", "Joana", { numerarios: [{ cod: "PS", nome: "Prestadores", ligadoA: "x" }] }), reg("b:1", "Carla", { numerarios: [{ cod: "PS", nome: "Prestadores", ligadoA: "y" }] })], []);
t("numerário compartilhado não junta nem acusa duplicidade", f.length === 2 && f.every(x => !x.candidatos.length), f.map(x => x.candidatos));
f = montarCentral([reg("a:1", "Joana P."), reg("b:1", "Joana Prado Silva")], [{ a: "a:1", b: "b:1", como: "id guardado" }]);
t("ligação explícita junta e guarda como ligou", f.length === 1 && f[0].fontes.length === 2 && f[0].ligacoes[0].como === "id guardado", f);
f = montarCentral([reg("a:1", "Joana", { doc: CPF }), reg("b:1", "J. Prado", { doc: CPF.replace(/\D/g, "") })], []);
t("mesmo CPF válido junta", f.length === 1 && f[0].tipo === "PF", f.map(x => x.nome));
f = montarCentral([reg("a:1", "Joana", { doc: "111.111.111-11" }), reg("b:1", "Carla", { doc: "111.111.111-11" })], []);
t("CPF inválido não junta", f.length === 2, f.length);
f = montarCentral([reg("a:1", "Joana", { doc: CPF }), reg("b:1", "Joana", { doc: CPF2 }), reg("c:1", "Joana", { doc: CPF })], [{ a: "a:1", b: "b:1", como: "id" }]);
t("documento com conflito não junta e mostra divergência", f.length === 2 && f.some(x => x.pendencias.some(p => p.grupo === "divergencia")), f.map(x => x.docs));

console.log("2. Vários vínculos e várias contas");
f = montarCentral([
  reg("rh:h", "Helio Souza", { papel: papel("Funcionários", "Ativo"), chaves: [chave("helio@x.com", "Banco A")] }),
  reg("ff:h", "Helio Souza", { papel: papel("Prestadores familiares", "Inativo", { contexto: "Família", responsavel: "Marcus" }), chaves: [chave("11999990000", "Banco B"), chave("HELIO@x.com", "Banco A")] }),
], [{ a: "rh:h", b: "ff:h", como: "confirmado" }]);
t("1 ficha, 2 categorias, 2 chaves (a repetida junta as origens), obrigações continuam separadas", f.length === 1 && f[0].categorias.length === 2 && f[0].chaves.length === 2 && f[0].vinculos.length === 2 && f[0].vinculos.some(v => v.responsavel === "Marcus"), f[0]);
t("um vínculo ativo deixa a ficha Ativa", f[0].situacao === "Ativo", f[0].situacao);
f = montarCentral([reg("a:1", "Sem Nada", { papel: papel("Fornecedores") })], []);
t("sem situação na origem = Não informada (não inventa)", f[0].situacao === "Não informada" && f[0].incompleto, f[0]);
t("registro incompleto não some", f[0].pendencias.some(p => p.texto === "Chave Pix pendente") && f[0].pendencias.some(p => p.texto === "Sem CPF/CNPJ"), f[0].pendencias);
f = montarCentral([reg("a:1", "Alfa", { papel: papel("Sem categoria") }), reg("b:1", "Alfa", { papel: papel("Empresas do grupo") }), reg("c:1", "Gama", { papel: papel("Sem categoria") })], [{ a: "a:1", b: "b:1", como: "id" }]);
t("'Sem categoria' some quando há outra; conta sem titular fica fora da listagem (15/12/2026)", f.find(x => x.id === "a:1").categorias.join() === "Empresas do grupo" && !f.some(x => x.id === "c:1"), f.map(x => x.categorias));
const ids = () => montarCentral([reg("b:2", "Beta"), reg("a:1", "Alfa")], []).map(x => x.id).join();
t("id estável e ordem determinística", ids() === "a:1,b:2" && ids() === ids(), ids());

console.log("3. Busca e filtros");
f = montarCentral([reg("a:1", "João Çedro", { doc: CPF, papel: papel("Fornecedores", "Ativo"), chaves: [chave("+55 41 99999-1234", "Itaú")] }), reg("a:2", "Maria", { papel: papel("Representantes", "Inativo") })], []);
const q = (o) => filtrarFichas(f, o).map(x => x.nome).join();
t("busca sem acento e sem maiúscula", q({ busca: "joao cedro" }) === "João Çedro", q({ busca: "joao cedro" }));
t("busca por CPF com e sem pontuação", q({ busca: "52998224725" }) === "João Çedro" && q({ busca: CPF }) === "João Çedro", null);
t("busca por telefone com pontuação", q({ busca: "(41) 99999-1234" }) === "João Çedro", null);
t("busca por banco e categoria", q({ busca: "itau" }) === "João Çedro" && q({ busca: "representantes" }) === "Maria", null);
t("filtros combinam", q({ categoria: "Fornecedores", situacao: "ativo" }) === "João Çedro" && q({ categoria: "Fornecedores", situacao: "inativo" }) === "", null);
t("filtro cadastro incompleto", q({ situacao: "incompleto" }) === "Maria", q({ situacao: "incompleto" }));
t("o dado original não é alterado pela busca", f.find(x => x.id === "a:1").nome === "João Çedro" && f.find(x => x.id === "a:1").chaves[0].valor === "+55 41 99999-1234", null);
t("normalização de chave", chaveComparavel("+55 (41) 99999-1234") === "41999991234" && docValido("34.753.252/0001-03") === "34753252000103", chaveComparavel("+55 (41) 99999-1234"));

console.log("4. Leitura das fontes (estado congelado: qualquer escrita estoura erro)");
const gelar = (o) => { if (o && typeof o === "object") { Object.values(o).forEach(gelar); Object.freeze(o); } return o; };
const s = gelar({
  cnpjs: undefined, saldosContas: { blocos: [{ id: "34", nome: "CNPJ 34" }], contas: [{ id: "c1", bloco: "34", nome: "Itaú Teste", numerario: "PI3" }] }, px: { contas: [] },
  rh: { config: { escalas: [{ id: "e", dias: [] }], escalaPadrao: "e" }, colab: {}, novos: [{ id: "pessoa-de-teste", nome: "Pessoa De Teste", setor: "Teste", cnpj: "34" }] },
  pr: { movCasa: [], lancamentos: {} },
  pf: { fornecedores: [{ id: 7, nome: "Forn Teste", tipo: "fornecedor" }], pedidos: [] },
  cp: { func: {}, chaves: { "forn|Forn Teste": { grupo: "forn", nome: "Forn Teste", chave: "forn@teste.com", banco: "Itaú" } }, destinos: [
    { id: "d1", nome: "Outro nome", tipo: "FORNECEDOR", ativo: true, chaveRef: "forn|Forn Teste", numerario: "PPP", numerarioNome: "Produção" },
    { id: "d2", nome: "Casa Teste", tipo: "PRESTADOR", ativo: true, prestFamId: "p1", personaId: "dono" }] },
  ff: { personas: [{ id: "dono", nome: "Dono", tipo: "SOCIO", ativo: true }, { id: "casa", nome: "Casa/Praia", tipo: "FAMILIAR", ativo: true }], prest: [{ id: "p1", nome: "Casa Teste", ativo: true, responsavelId: "dono" }], contasBanc: [{ id: "b1", personaId: "dono", banco: "Nubank", nome: "Conta do Dono", ativo: true }] },
});
const antes = JSON.stringify(s);
const le = (o) => { const r = fontesDoEstado(s, o); return { r, f: montarCentral(r.registros, r.ligacoes) }; };
let x = le({ viewFam: true, verCpf: false });
const forn = x.f.find(y => y.fontes.some(z => z.rid === "pf.fornecedores:7"));
t("destino, ficha e fornecedor ligados numa ficha só", forn && ["cp.destinos:d1", "cp.chaves:forn|Forn Teste"].every(r => forn.fontes.some(z => z.rid === r)), forn && forn.fontes);
t("numerário do destino aparece na ficha", forn.numerarios[0].cod === "PPP", forn.numerarios);
const casa = x.f.find(y => y.fontes.some(z => z.rid === "cp.destinos:d2"));
const dono = x.f.find(y => y.fontes.some(z => z.rid === "ff.personas:dono"));
t("prestador da família NÃO vira o responsável", casa !== dono && casa.fontes.some(z => z.rid === "ff.prest:p1") && casa.vinculos.some(v => v.responsavel === "Dono"), casa && casa.fontes);
t("conta da pessoa fica na ficha dela, sem chave marcada", dono.contas.length === 1 && dono.pendencias.some(p => p.grupo === "conta"), dono.contas);
t("centro de custo não vira pessoa", x.r.fora.centrosDeCusto === 1 && !x.f.some(y => y.nome === "Casa/Praia"), x.r.fora);
const emp = x.f.find(y => y.empresa);
t("empresa com conta e numerário", emp && emp.contas.length === 1 && emp.numerarios[0].cod === "PI3", emp);
t("empresa do grupo traz o CNPJ do cadastro de CNPJs", emp.docs.length === 1 && /^34\.?753/.test(String(emp.docs[0])), emp.docs);
x = le({ viewFam: false, verCpf: false });
t("sem a autorização da família: nada da família aparece", !x.f.some(y => y.fontes.some(z => z.rid.indexOf("ff.") === 0 || z.rid === "cp.destinos:d2")), x.f.map(y => y.nome));
x = le({ viewFam: true, verCpf: false, tem: (m) => m !== "cp" && m !== "ff" });
t("módulo não lido do servidor fica de fora", !x.f.some(y => y.fontes.some(z => z.rid.indexOf("cp.") === 0 || z.rid.indexOf("ff.") === 0)), null);
t("CPF não é lido para quem não é diretoria", le({ viewFam: false, verCpf: false }).r.registros.every(r => !r.doc || r.rid.indexOf("sc.") === 0), null);
t("o estado não mudou", JSON.stringify(s) === antes, null);
t("a mesma leitura dá o mesmo resultado", JSON.stringify(le({ viewFam: true }).f) === JSON.stringify(le({ viewFam: true }).f), null);

console.log("\n" + ok + " OK, " + bad + " falha(s)");
process.exit(bad ? 1 : 0);
