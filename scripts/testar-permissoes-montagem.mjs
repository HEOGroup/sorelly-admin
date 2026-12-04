// Teste isolado das permissões de DINHEIRO na montagem (src/server/valores-montagem.js e src/server/composicao-kit.js). Só memória: sem banco, sem rede, sem DevMaster.
// Usa identidades inventadas (o servidor decide pela CONTA que pede; "Atuar como" na tela não muda isso). Rodar: node scripts/testar-permissoes-montagem.mjs
import { veValoresMontagem, registrosSemValor } from "../src/server/valores-montagem.js";

let ok = 0, falhas = 0;
const confere = (nome, cond, extra) => { if (cond) ok++; else { falhas++; console.log("FALHOU: " + nome + (extra ? " -> " + extra : "")); } };

const contas = {
  diretoria: { perfil: "ADMIN", setores: [], pessoaId: 1 },
  supervisaoDeysiane: { perfil: "FUNCIONARIO", setores: ["montagem"], pessoaId: 11, grupo: "supervisora" },
  montadora: { perfil: "FUNCIONARIO", setores: ["montagem"], pessoaId: 7, grupo: "montadora" },
  bipadora: { perfil: "FUNCIONARIO", setores: ["montagem"], pessoaId: 8, grupo: "bipadora" },
  semGrupo: { perfil: "FUNCIONARIO", setores: ["montagem"], pessoaId: 9 },
  representante: { perfil: "FUNCIONARIO", setores: ["montagem"], pessoaId: 11, grupo: "supervisora", repCod: "123" },
  anonimo: null,
};
confere("Diretoria vê dinheiro", veValoresMontagem(contas.diretoria) === true);
confere("supervisão da montagem vê dinheiro", veValoresMontagem(contas.supervisaoDeysiane) === true);
confere("montadora NÃO vê dinheiro", veValoresMontagem(contas.montadora) === false);
confere("bipadora NÃO vê dinheiro", veValoresMontagem(contas.bipadora) === false);
confere("conta sem grupo NÃO vê dinheiro", veValoresMontagem(contas.semGrupo) === false);
confere("conta de representante NÃO vê dinheiro, mesmo com grupo de supervisão", veValoresMontagem(contas.representante) === false);
confere("sem conta NÃO vê dinheiro", veValoresMontagem(contas.anonimo) === false);

// registros de montagem: o valor do kit sai zerado para quem não vê dinheiro, sem mexer na lista original
const reg = [{ id: "a", resellerNome: "Teste", valorKit: 12000, staffNome: "X" }, { id: "b", valorKit: 5000 }];
const sem = registrosSemValor(reg);
confere("registros sem valor: todos zerados", sem.every((r) => r.valorKit === 0) && sem.length === 2);
confere("registros sem valor: o resto fica", sem[0].staffNome === "X" && sem[0].resellerNome === "Teste");
confere("registros sem valor: a lista original não muda", reg[0].valorKit === 12000);
confere("registros sem valor: texto da resposta não tem o valor", !JSON.stringify(sem).includes("12000") && !JSON.stringify(sem).includes("5000"));

// resposta de composição (preço e valor das peças): usa o cache em memória, sem ler a DevMaster
let comp = null;
try { comp = await import("../src/server/composicao-kit.js"); } catch (x) { console.log("(composição do servidor não carregou fora do Next: " + (x && x.code || x.message) + "; só a parte das contas foi testada)"); }
if (comp) {
  const G = globalThis, agora = Date.now();
  G.__sorellyCompVendas = new Map([["005273", { em: agora, vendasLidas: 3, resumo: { acertos: [{ d: "2026-11-20", pecas: 10 }], total: 10, tipos: { colares: { q: 10, ouro: 5, prata: 5, ultimo: 10, valor: 450, pecasComValor: 10, itens: [{ t: "COLAR X", q: 10 }] } }, semLinha: { q: 0, itens: [] } } }]]);
  G.__sorellyCompPrecos = { em: agora, dados: { colares: 45 } };
  const semV = await comp.vendasPorTipo("5273", { comValores: false }), comV = await comp.vendasPorTipo("5273", { comValores: true });
  const txt = JSON.stringify(semV);
  confere("composição sem valores: precos nulo", semV.precos === null && semV.comValores === false);
  confere("composição sem valores: sem valor nem pecasComValor por tipo", semV.vendas.tipos.colares.valor === undefined && semV.vendas.tipos.colares.pecasComValor === undefined);
  confere("composição sem valores: o texto não traz 450 nem 45", !/\b450\b/.test(txt) && !/"colares":45\b/.test(txt), txt);
  confere("composição sem valores: quantidades continuam", semV.vendas.tipos.colares.q === 10 && semV.vendas.total === 10);
  confere("composição com valores: traz preço e valor", comV.precos && comV.precos.colares === 45 && comV.vendas.tipos.colares.valor === 450);
}
console.log(falhas ? falhas + " falha(s), " + ok + " ok" : "OK: " + ok + " conferências passaram");
process.exit(falhas ? 1 : 0);
