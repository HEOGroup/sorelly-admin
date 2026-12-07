// Teste do caminho novo de edição dos destinos (Financeiro › Cadastro › Vínculo dos destinos, 06/12/2026). Dados sintéticos: não lê banco nem grava.
// Confere: editar numerário e situação não mexe em id, chaveRef, fornId nem nos outros campos; Direcionar/Produção continuam criando destino; destino com orientação não se exclui; endereços e permissão.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-vinculo-destinos.mjs
import fs from "node:fs";
import { cpReduz } from "../src/apps/montagem/domain/controle-pagamentos.js";
import { ENDERECO_DA_ABA } from "../src/apps/montagem/router/slugs.js";
import { semNumerario, vinculos } from "../src/apps/montagem/domain/numerarios-vinculos.js";
let falhas = 0; const ok = (c, t) => { if (!c) { falhas++; console.log("FALHOU: " + t); } else console.log("ok: " + t); };
const base = () => ({ cp: { destinos: [
  { id: "d1", nome: "Madeira Cor", tipo: "PRESTADOR", cnpjId: "", banco: "", chavePix: "", obs: "x", ativo: true, numerario: "", numerarioNome: "", fornId: 22, chaveRef: "forn|Madeira Cor" },
  { id: "d2", nome: "Outro", tipo: "FORNECEDOR", ativo: true, numerario: "PS", numerarioNome: "Pix Prestadores de Serviços" }], orientacoes: [{ id: "o1", destinoId: "d2", valor: 10, status: "aberta", lanc: [] }], chaves: {}, func: {} }, ff: { prest: [] } });
const s = base();
const a = cpReduz(s, { op: "destino_set", id: "d1", por: "teste", patch: { numerario: "PMC", numerarioNome: "Pix - Madeira Cor" } }).patch.cp.destinos;
const d1 = a.find((x) => x.id === "d1");
ok(d1.numerario === "PMC" && d1.numerarioNome === "Pix - Madeira Cor", "editar numerário grava código e nome");
ok(d1.id === "d1" && d1.chaveRef === "forn|Madeira Cor" && d1.fornId === 22 && d1.obs === "x" && d1.ativo === true, "editar numerário preserva id, chaveRef, fornId e demais campos");
ok(a.find((x) => x.id === "d2").numerario === "PS", "outro destino não muda");
const b = cpReduz(s, { op: "destino_set", id: "d1", por: "teste", patch: { ativo: false } }).patch.cp.destinos.find((x) => x.id === "d1");
ok(b.ativo === false && b.numerario === "" && b.chaveRef === "forn|Madeira Cor", "desativar só muda a situação (nada é apagado)");
ok(Object.keys(cpReduz(s, { op: "destino_set", id: "nao-existe", por: "t", patch: { ativo: false } }).patch).length === 0, "destino que não existe é recusado");
const n = cpReduz(s, { op: "destino_add", nome: "Novo", tipo: "PRESTADOR", por: "t", numerario: "PS", numerarioNome: "Pix Prestadores de Serviços" }).patch.cp.destinos;
ok(n.length === 3 && n[0].id === "d1" && n[1].id === "d2" && /^d/.test(n[2].id) && n[2].ativo === true, "Direcionar e Produção continuam criando destino na hora; ids antigos intactos");
ok(Object.keys(cpReduz(s, { op: "destino_del", id: "d2", por: "t" }).patch).length === 0, "destino com orientação não é excluído (preserva o histórico)");
ok(ENDERECO_DA_ABA.finvinculos === undefined, "a tela Vínculo dos destinos não existe mais como aba");
ok(ENDERECO_DA_ABA.finnumerarios === "financeiro/numerarios", "Numerários continua em /financeiro/numerarios");
const perfis = fs.readFileSync("src/apps/montagem/navigation/perfis.js", "utf8"), setores = fs.readFileSync("src/apps/montagem/navigation/setores.js", "utf8"), rotas = fs.readFileSync("src/router/rotas.js", "utf8"), abas = fs.readFileSync("src/apps/montagem/navigation/abas.js", "utf8");
ok(!/finvinculos/.test(perfis + setores + abas + rotas), "nenhum resto da aba Vínculo dos destinos no menu, nas abas, nos perfis nem nas rotas");
ok(perfis.includes('ABAS_PRODUCAO_ANTIGAS = {findestinos:"finnumerarios"'), "quem tinha acesso a Destinos passa a abrir Numerários (acesso não se perde)");
const cad = setores.slice(setores.indexOf('nome:"Cadastro"'), setores.indexOf('nome:"Cadastro"') + 300);
ok(cad.includes('M("Numerários","finnumerarios"), M("Chaves Pix","chavespixbanco")') && !setores.includes('M("Vínculo dos destinos"'), "menu Cadastro: Numerários e Chaves Pix, sem Vínculo dos destinos");
ok(!setores.includes('M("Destinos","findestinos")') && !setores.includes('T("findestinos"'), "Destinos saiu das duas listas de menu (Pagamentos)");
ok(rotas.includes('path: "financeiro/destinos-de-pagamento", element: e(Navigate, { to: "/financeiro/numerarios", replace: true, state: { vinculo: "Pendente" } })') && rotas.includes('path: "destinos-de-pagamento", element: e(Navigate') && rotas.includes('path: "financeiro/vinculo-dos-destinos", element: e(Navigate, { to: "/financeiro/numerarios"'), "endereços antigos (Destinos e Vínculo dos destinos) redirecionam para Numerários, o de Destinos já nas pendências");
ok(!fs.existsSync("src/apps/montagem/pages/cp/Destinos.js"), "a página antiga de Destinos foi retirada (o código mora na linha aberta de Numerários)");
// linha aberta: destinos sem numerário (empresa não é erro; nome de uma palavra e chave de teste ficam pendentes) e resumo do vínculo
const s2 = { cp: { destinos: [
  { id: "e1", nome: "CNPJ 34 · Empresa", tipo: "CNPJ", cnpjId: "34", ativo: true }, { id: "p1", nome: "Mayara", tipo: "PRESTADOR", ativo: true }, { id: "p2", nome: "Pessoa Comum", tipo: "PRESTADOR", ativo: true },
  { id: "p3", nome: "Nagela Hess", tipo: "PRESTADOR", ativo: true }, { id: "i1", nome: "Antigo", tipo: "FORNECEDOR", ativo: false }, { id: "p4", nome: "Com Numerario", tipo: "PRESTADOR", ativo: true, numerario: "PS" }, { id: "p5", nome: "Segundo", tipo: "PRESTADOR", ativo: true, numerario: "PS" }],
  chaves: { c1: { grupo: "rep", nome: "Nagela Hess Silva", chave: "teste@exemplo.com" } }, orientacoes: [] },
  saldosContas: { contas: [{ id: "itau_emp_34", nome: "Itaú 34", numerario: "PI3" }, { id: "sicredi_rot_34", nome: "Rotativo 34" }, { id: "aplic_sicredi", nome: "Aplicação" }, { id: "x_34", nome: "Sem numerário 34" }] }, ff: {} };
const sn = semNumerario(s2);
ok(sn.empresas.length === 1 && sn.empresas[0].nLigadas === 1 && sn.empresas[0].nContas === 3 && sn.empresas[0].faltam.join() === "Sem numerário 34", "destino de empresa não é erro: o numerário é da conta bancária (rotativo e aplicação não pedem numerário)");
ok(sn.pendentes.map((x) => x.nome).join() === "Mayara,Pessoa Comum,Nagela Hess" && sn.pendentes[0].motivo.indexOf("uma palavra") >= 0 && !sn.pendentes[0].retida && sn.pendentes[1].motivo.indexOf("Sem numerário") === 0, "pessoa sem numerário é pendência; nome de uma palavra pede confirmação");
ok(sn.pendentes[2].nome === "Nagela Hess" && sn.pendentes[2].retida === true, "ficha com chave de teste fica retida: a tela não deixa ligar numerário até regularizar");
ok(sn.inativos.length === 1 && sn.inativos[0].nome === "Antigo", "destino inativo sem numerário fica à mão para reativar");
const cat = [{ cod: "PS", nome: "Pix Prestadores", situacao: "Ativo", tipo: "Pix", n90: 3 }, { cod: "PI3", nome: "Pix Itaú", situacao: "Ativo", tipo: "Pix", n90: 1 }];
const vv = vinculos(s2, cat).linhas;
ok(vv.PS.resumo === "2 destinos" && vv.PS.itens.length === 2 && vv.PS.vinculo === "Compartilhado", "linha aberta de PS: dois destinos, compartilhado");
ok(vv.PI3.resumo === "Itaú 34" && vv.PI3.itens[0].origem === "Conta da empresa", "numerário de uma conta da empresa: um vínculo, origem conta da empresa");
console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTODOS OS TESTES PASSARAM");
process.exit(falhas ? 1 : 0);
