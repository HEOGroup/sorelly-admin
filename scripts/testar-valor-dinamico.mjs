// Teste isolado da MONTAGEM INTELIGENTE 4.0 (07/12/2026): valor autorizado dinâmico, observações literais, metal por categoria e tamanhos de anel.
// Roda o reducer, o motor (ordemSeparacao) e a trava do servidor de verdade EM MEMÓRIA: não usa banco, servidor, rede nem kit real. Kits, vendas e preços abaixo são inventados aqui.
// Rodar: node scripts/testar-valor-dinamico.mjs
import { register } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url)), src = path.join(aqui, "..", "src");
// carregador: "@/x" vira src/x(.js) e imports sem extensão ganham ".js" (o mesmo de scripts/testar-falta-e-devolucao.mjs)
const hooks = `
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const SRC = ${JSON.stringify(src)};
const tenta = (p) => [p, p + ".js", path.join(p, "index.js")].find((x) => { try { return fs.statSync(x).isFile(); } catch { return false; } });
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) { const f = tenta(path.join(SRC, spec.slice(2))); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  else if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL && ctx.parentURL.startsWith("file:")) { const f = tenta(path.resolve(path.dirname(new URL(ctx.parentURL).pathname.replace(/^\\/([A-Za-z]:)/, "$1")), spec)); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  return next(spec, ctx);
}`;
register("data:text/javascript," + encodeURIComponent(hooks), import.meta.url);
globalThis.window = globalThis.window || undefined;
globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };

const imp = (p) => import(pathToFileURL(path.join(src, p)).href);
const { reducer } = await imp("apps/montagem/state/reducer.js");
const { inicial } = await imp("apps/montagem/state/store.js");
const { pecasPara } = await imp("apps/montagem/domain/regras.js");
const { ordemSeparacao, situacaoCategoria, resumoVendas } = await imp("apps/montagem/domain/composicao-kit.js");
const { observacoesLiterais } = await imp("apps/montagem/domain/observacoes-kit.js");
const { protegerMontagem } = await imp("server/trava-montagem.js");

let ok = 0, falhas = 0;
const confere = (nome, cond, extra) => { if (cond) ok++; else { falhas++; console.log("FALHOU: " + nome + (extra ? " -> " + extra : "")); } };

// ---------- base inventada ----------
let s = inicial();
const cfg = s.cfg, modelo = s.kits[0], A = 1, SUP = 11;
const novoKit = (id, valor) => Object.assign({}, modelo, { id, lid: "teste-lista-1", rev: "Revendedora Teste " + id, status: "pendente", montId: null, iniM: null, fimM: null, tempoM: null, sep: undefined, fx: undefined, exc: undefined, tentativas: undefined, designada: null, valor, valorM: undefined, manual: false, defEm: 100, cond: null, ajustes: 0, motivo: null, pausaMs: 0, pausadoEm: null });
s = Object.assign({}, s, { kits: [novoKit("vk1", 12000), novoKit("vk2", 17000), novoKit("vk3", 12000), novoKit("vk4", 12000)], listagens: [Object.assign({}, s.listagens[0], { id: "teste-lista-1", fechada: false, data: "2026-12-01", horario: "17:00" })], usuario: SUP });
const kit = (id) => s.kits.find((k) => k.id === id);
const como = (quem, acao) => { s = reducer(Object.assign({}, s, { usuario: quem }), acao); };
// preço de lista inventado por tipo (o real vem da DevMaster, por revendedora)
const PRECOS = { colares: 120, pulseiras: 100, conjuntos: 120, trios: 120, brincos: 90, select: 50, aneis: 110, infantil: 60, masculino: 100, tornozeleiras: 65 };
// vendas inventadas: brincos 11 ouro e 5 prata; colares 6 ouro e 3 prata; infantil 2 peças (amostra pequena); anéis 3 ouro e 1 prata
const item = (d, c, t, q) => ({ d, c, t, q });
const VENDAS = resumoVendas([item("2026-11-07", "B1", "BRINCO OURO ARGOLA LISA", 6), item("2026-11-07", "B2", "BRINCO OURO CRAVEJADO", 5), item("2026-10-05", "B3", "BRINCO PRATA ARGOLA", 5),
  item("2026-11-07", "C1", "COLAR OURO PINGENTE", 6), item("2026-10-05", "C2", "COLAR PRATA CORACAO", 3), item("2026-10-05", "I1", "PULSEIRA INFANTIL OURO", 2),
  item("2026-11-07", "A1", "ANEL OURO SOLITARIO", 3), item("2026-10-05", "A2", "ANEL PRATA CRAVEJADO", 1)], 4);
const ordemDe = (valor, extra) => ordemSeparacao(Object.assign({ tabela: pecasPara(valor, cfg), vendas: VENDAS, prefs: null, modalidade: "padrao", teto: valor, precos: PRECOS }, extra || {}));
const tipo = (o, id) => o.tipos.find((t) => t.id === id);

// ---------- 1 e 2. o valor da Listagens decide a tabela, a quantidade, as faixas e a projeção ----------
const o12 = ordemDe(12000), o17 = ordemDe(17000);
confere("1 ordem de R$ 12.000 usa a linha de 12.000 e cabe no teto", o12.ok && o12.kit === 12000 && o12.liberada && o12.valor <= 12000, JSON.stringify([o12.kit, o12.valor]));
confere("1b ordem de R$ 17.000 usa a maior linha até 17.000 e cabe no teto", o17.ok && o17.kit === 16000 && o17.liberada && o17.valor <= 17000, JSON.stringify([o17.kit, o17.valor]));
confere("1c 17.000 tem mais peças previstas que 12.000", o17.total > o12.total, o12.total + " x " + o17.total);
confere("1d as faixas por categoria mudam junto", tipo(o17, "colares").max > tipo(o12, "colares").max && tipo(o17, "brincos").max > tipo(o12, "brincos").max);
como(SUP, { type: "DEFINIR_VALOR", id: "vk1", valor: 17000 });
confere("1e 12.000 -> 17.000 antes da montagem: o kit passa a valer 17.000 e segue na fila", kit("vk1").valor === 17000 && kit("vk1").status === "pendente");
confere("1f a ordem calculada pelo kit é a de 17.000 (não a de 12.000)", ordemDe(kit("vk1").valor).total === o17.total);
como(SUP, { type: "DEFINIR_VALOR", id: "vk2", valor: 12000 });
confere("2 17.000 -> 12.000: o kit passa a valer 12.000 e a ordem encolhe", kit("vk2").valor === 12000 && ordemDe(kit("vk2").valor).total === o12.total && ordemDe(kit("vk2").valor).valor <= 12000);

// ---------- 3. kit novo: sem histórico não há metal individual nem número inventado ----------
const oNovo = ordemSeparacao({ tabela: pecasPara(7000, cfg), vendas: null, prefs: null, modalidade: "padrao", teto: 7000, precos: PRECOS });
confere("3 kit novo: ordem pela tabela do valor, dentro do teto", oNovo.ok && oNovo.kit === 7000 && oNovo.valor <= 7000 && oNovo.liberada);
confere("3b kit novo: tipo com ouro e prata na tabela mostra a divisão da tabela; os outros ficam sem metal", tipo(oNovo, "colares").metal.origem === "tabela" && tipo(oNovo, "brincos").metal.origem === null && tipo(oNovo, "brincos").metal.vendas === null);
confere("3c kit novo: nenhuma orientação de venda aparece", oNovo.tipos.every((t) => t.fixo || (!t.metal.vendas && t.prioridades.length === 0)));

// ---------- 4. kit iniciado sem separações: o valor muda e nada trava ----------
como(A, { type: "INICIAR_M", id: "vk3", montId: A });
confere("4 início guarda o valor para o qual a ordem foi calculada", kit("vk3").status === "montando" && kit("vk3").valorM === 12000);
como(SUP, { type: "DEFINIR_VALOR", id: "vk3", valor: 17000 });
const k3 = kit("vk3");
confere("4b valor muda com a montagem em andamento: o kit continua montando com a mesma montadora", k3.valor === 17000 && k3.status === "montando" && k3.montId === A && !!k3.iniM && k3.valorM === 12000 && k3.defEm > 100);
confere("4c sem separações, todas as categorias ficam pendentes na faixa nova", ordemDe(k3.valor).tipos.every((t) => situacaoCategoria(t, (k3.sep || {})["t:" + t.id], (k3.exc || {})[t.id]).st === "pendente"));
como(A, { type: "DEVOLVER", id: "vk3" });
confere("4d devolver limpa o valor de início e guarda o valor da tentativa", kit("vk3").valorM === null && kit("vk3").tentativas[0].valor === 17000 && kit("vk3").valor === 17000);

// ---------- 5. kit parcialmente separado: nada se perde; o que ficou fora da faixa nova volta para conferência ----------
const fxDe = (o, id) => ({ min: tipo(o, id).min, max: tipo(o, id).max });
como(A, { type: "INICIAR_M", id: "vk4", montId: A });
const c12 = fxDe(o12, "colares"), b12 = fxDe(o12, "brincos"), s12 = fxDe(o12, "select"), a12 = fxDe(o12, "aneis");
como(A, { type: "SEPARAR_M", id: "vk4", sep: { "t:colares": c12.min }, fx: { "t:colares": c12 } });
como(A, { type: "SEPARAR_M", id: "vk4", sep: { "t:colares": c12.min, "t:select": s12.max }, fx: { "t:select": s12 } });
como(A, { type: "EXCECAO_M", id: "vk4", tipo: "brincos", falta: b12.min - 10, qtd: 10 });
como(A, { type: "EXCECAO_M", id: "vk4", tipo: "aneis", falta: 1, qtd: a12.min - 1 });
const antes4 = JSON.stringify([kit("vk4").sep, kit("vk4").exc]);
como(SUP, { type: "DEFINIR_VALOR", id: "vk4", valor: 17000 });
const k4 = kit("vk4"), sitDe = (o, id) => situacaoCategoria(tipo(o, id), (kit("vk4").sep || {})["t:" + id], (kit("vk4").exc || {})[id]);
confere("5 12.000 -> 17.000 com separação parcial: quantidades e faltas gravadas continuam no kit", JSON.stringify([k4.sep, k4.exc]) === antes4 && k4.status === "montando" && k4.montId === A);
const c17 = fxDe(o17, "colares"), s17 = fxDe(o17, "select"), b17 = fxDe(o17, "brincos");
confere("5b quantidade abaixo do mínimo novo volta para conferência, com a quantidade guardada", c12.min < c17.min && sitDe(o17, "colares").st === "rever" && sitDe(o17, "colares").qtd === c12.min, JSON.stringify([c12, c17, sitDe(o17, "colares")]));
confere("5c quantidade ainda dentro da faixa nova segue concluída", (s12.max >= s17.min && s12.max <= s17.max) ? sitDe(o17, "select").st === "ok" : sitDe(o17, "select").st === "rever", JSON.stringify([s12, s17]));
confere("5d falta é recontada pelo mínimo novo", sitDe(o17, "brincos").st === "falta" && sitDe(o17, "brincos").falta === b17.min - 10 && sitDe(o17, "brincos").qtd === 10);
confere("5e categoria ainda não separada usa a faixa nova", sitDe(o17, "pulseiras").st === "pendente" && tipo(o17, "pulseiras").max > tipo(o12, "pulseiras").max);
// a montadora confere a categoria com a faixa nova: o reducer aceita dentro dela e recusa fora
como(A, { type: "SEPARAR_M", id: "vk4", sep: Object.assign({}, kit("vk4").sep, { "t:colares": c17.max + 1 }), fx: { "t:colares": c17 } });
confere("5f quantidade acima do máximo novo é recusada (não passa do autorizado)", kit("vk4").sep["t:colares"] === c12.min);
como(A, { type: "SEPARAR_M", id: "vk4", sep: Object.assign({}, kit("vk4").sep, { "t:colares": c17.min }), fx: { "t:colares": c17 } });
confere("5g quantidade dentro da faixa nova é gravada com a faixa nova", kit("vk4").sep["t:colares"] === c17.min && kit("vk4").fx["t:colares"].max === c17.max && sitDe(o17, "colares").st === "ok");
// 17.000 -> 5.000 com a montagem andando: o que passa do máximo novo volta para conferência; a falta que deixou de existir também
como(SUP, { type: "DEFINIR_VALOR", id: "vk4", valor: 5000 });
const o5 = ordemDe(5000);
confere("5h valor menor: quantidade acima do máximo novo volta para conferência", kit("vk4").sep["t:colares"] > fxDe(o5, "colares").max && sitDe(o5, "colares").st === "rever");
confere("5i valor menor: falta que deixou de existir volta para conferência (não fica falta falsa)", 10 >= fxDe(o5, "brincos").min ? sitDe(o5, "brincos").st === "rever" : sitDe(o5, "brincos").st === "falta", JSON.stringify(fxDe(o5, "brincos")));
confere("5j em todos os valores a ordem respeita o teto", [o5, o12, o17, oNovo].every((o) => o.valor <= o.teto && o.liberada));
// depois de concluída a montagem o valor não muda mais
como(A, { type: "DEVOLVER", id: "vk4" });
como(A, { type: "INICIAR_M", id: "vk4", montId: A });
como(A, { type: "CONCLUIR_M", id: "vk4", condPegas: true });
const vConc = kit("vk4").valor; como(SUP, { type: "DEFINIR_VALOR", id: "vk4", valor: 9000 });
confere("5k kit já concluído não troca de valor e segue para a bipagem", ["montado", "supervisao"].includes(kit("vk4").status) && kit("vk4").valor === vConc);

// ---------- 6. alteração concorrente antes de iniciar: o servidor fica com o valor autorizado ----------
const guardado = { kits: [Object.assign({}, novoKit("vk9", 17000), { defEm: 200, manual: true })] };
const telaVelha = { kits: [Object.assign({}, novoKit("vk9", 12000), { defEm: 100, status: "montando", montId: A, iniM: 555, valorM: 12000 })] };
const r6 = protegerMontagem(guardado, telaVelha);
const g6 = telaVelha.kits[0];
confere("6 tela atrasada inicia com o valor velho: o início vale, o valor guardado fica", r6.valorMantido === 1 && r6.devolvidos === 0 && g6.status === "montando" && g6.montId === A && g6.valor === 17000 && g6.defEm === 200 && g6.manual === true);
confere("6b a ordem do início passa a ser a do valor guardado", g6.valorM === 17000);
const telaNova = { kits: [Object.assign({}, novoKit("vk9", 15000), { defEm: 300, manual: true })] };
const r6b = protegerMontagem(guardado, telaNova);
confere("6c definição mais nova do valor é aceita", r6b.valorMantido === 0 && telaNova.kits[0].valor === 15000);
const montando = { kits: [Object.assign({}, g6)] };
const separaVelho = { kits: [Object.assign({}, g6, { valor: 12000, defEm: 100, sep: { "t:colares": 20 } })] };
const r6c = protegerMontagem(montando, separaVelho);
confere("6d separação gravada por tela atrasada não devolve o valor velho e não perde a separação", r6c.valorMantido === 1 && separaVelho.kits[0].valor === 17000 && separaVelho.kits[0].sep["t:colares"] === 20);

// ---------- 7. recarregar a página: a tela nasce do que está no servidor ----------
let s7 = Object.assign({}, inicial(), { kits: telaVelha.kits, listagens: s.listagens, usuario: A });
const k7 = s7.kits[0];
confere("7 depois de recarregar, a ordem é a do valor guardado no servidor", ordemDe(k7.valor).total === o17.total && k7.valor === 17000);
// a tela que ainda tem o valor velho recebe o vigente ao abrir ou iniciar (KIT_VALOR_SRV); valor mais antigo é ignorado
let s8 = Object.assign({}, inicial(), { kits: [novoKit("vk9", 12000)], listagens: s.listagens, usuario: A });
s8 = reducer(s8, { type: "KIT_VALOR_SRV", id: "vk9", valor: 17000, manual: true, defEm: 200, defPor: SUP });
confere("7b a tela atrasada recebe o valor vigente do servidor", s8.kits[0].valor === 17000 && s8.kits[0].defEm === 200 && s8.kits[0].status === "pendente");
s8 = reducer(s8, { type: "KIT_VALOR_SRV", id: "vk9", valor: 9000, manual: true, defEm: 50, defPor: SUP });
confere("7c valor mais antigo que o da tela é ignorado", s8.kits[0].valor === 17000);

// ---------- 8. observações: o texto exato da revendedora, na categoria certa, sem complemento ----------
const OBS = "Brincos de argola Duo prata e ouro\nColar 2 meninos (ATENÇÃO - igual da foto abaixo)\nnao quero pulseira grossa; Gosto de pecas delicadas.\nManda aneis tam 19 e colar com pingente de coraçao";
const lit = observacoesLiterais(OBS).trechos;
confere("8 cada trecho é cópia exata do que ela escreveu", lit.length > 0 && lit.every((t) => OBS.indexOf(t.texto) >= 0));
confere("8b nenhum complemento do sistema", lit.every((t) => !/como ela escreveu|texto original/i.test(t.texto)));
const de = (tx) => lit.find((t) => t.texto === tx);
confere("8c brincos na categoria Brincos, sem partir 'prata e ouro'", !!de("Brincos de argola Duo prata e ouro") && de("Brincos de argola Duo prata e ouro").categoriaId === "brincos");
confere("8d colar com maiúsculas e parênteses preservados, em Colares e com destaque", !!de("Colar 2 meninos (ATENÇÃO - igual da foto abaixo)") && de("Colar 2 meninos (ATENÇÃO - igual da foto abaixo)").categoriaId === "colares" && de("Colar 2 meninos (ATENÇÃO - igual da foto abaixo)").destaque);
confere("8e erro de português preservado e restrição em destaque", !!de("nao quero pulseira grossa;") && de("nao quero pulseira grossa;").categoriaId === "pulseiras" && de("nao quero pulseira grossa;").destaque);
confere("8f trecho sem categoria fica nas gerais", !!de("Gosto de pecas delicadas.") && de("Gosto de pecas delicadas.").categoriaId === null);
confere("8g frase com dois pedidos só se separa com o conteúdo de cada um intacto", !!de("Manda aneis tam 19") && de("Manda aneis tam 19").categoriaId === "aneis" && !!de("colar com pingente de coraçao") && de("colar com pingente de coraçao").categoriaId === "colares");
confere("8h nada duplicado", new Set(lit.map((t) => t.texto)).size === lit.length);
// texto real de uma listagem (07/12/2026): trecho com duas peças principais que não se separa fica nas gerais; "Trios de argolas" continua em Trios
const lit2 = observacoesLiterais("Peças até R$150\nTrios de argolas lisas e cravejadas\nChocker mais grossas combinando com pulseiras \nAnéis lisos pra usar no indicador").trechos, de2 = (tx) => lit2.find((t) => t.texto === tx);
confere("8j trecho com duas peças principais vai para as gerais, inteiro", !!de2("Chocker mais grossas combinando com pulseiras") && de2("Chocker mais grossas combinando com pulseiras").categoriaId === null);
confere("8k trios, anéis e geral continuam no lugar", !!de2("Trios de argolas lisas e cravejadas") && de2("Trios de argolas lisas e cravejadas").categoriaId === "trios" && de2("Anéis lisos pra usar no indicador").categoriaId === "aneis" && de2("Peças até R$150").categoriaId === null);
const letras = (x) => x.replace(/[^0-9A-Za-zÀ-ÿ]/g, "").length;
confere("8i nada cortado (só o conectivo 'e' entre dois pedidos separados sai)", letras(OBS) - lit.reduce((n, t) => n + letras(t.texto), 0) === 1, String(letras(OBS) - lit.reduce((n, t) => n + letras(t.texto), 0)));

// ---------- 9. metal por categoria: só com informação; a origem fica registrada ----------
const mB = tipo(o12, "brincos").metal, mC = tipo(o12, "colares").metal, mI = tipo(o12, "infantil").metal, mS = tipo(o12, "select").metal;
confere("9 brincos: metal vem das vendas dela (11 ouro e 5 prata)", mB.origem === "vendas" && mB.vendas.ouro === 11 && mB.vendas.prata === 5);
confere("9b colares: a quantidade por metal é a da tabela; a venda dela vai junto como fato", mC.origem === "tabela" && mC.vendas.ouro === 6 && mC.vendas.prata === 3 && tipo(o12, "colares").linhas.length === 2);
confere("9c amostra pequena (2 peças) não vira orientação de metal", mI.vendas === null && mI.origem === null);
confere("9d categoria sem venda fica sem metal (nada inventado)", mS.vendas === null && mS.origem === null);
const oPrata = ordemDe(12000, { modalidade: "prata" });
confere("9e Kit 100% Prata: tudo prata pela modalidade", tipo(oPrata, "colares").metal.origem === "modalidade" && tipo(oPrata, "colares").linhas.every((l) => l.rotulo === "Prata") && tipo(oPrata, "brincos").metal.vendas === null);
confere("9f a quantidade da categoria não muda por causa do metal", tipo(o12, "brincos").max === tipo(ordemSeparacao({ tabela: pecasPara(12000, cfg), vendas: null, prefs: null, modalidade: "padrao", teto: 12000, precos: PRECOS }), "brincos").max);

// ---------- 10. anéis: metal e tamanho são a MESMA quantidade ----------
const TAM = [{ tam: "19", qtd: 4 }, { tam: "22", qtd: 3 }, { tam: "17", qtd: 2 }, { tam: "24", qtd: 1 }];
const an = tipo(ordemDe(12000, { tamanhos: TAM }), "aneis"), soma = (l, c) => l.reduce((n, x) => n + x[c], 0);
confere("10 tamanhos: a soma por tamanho é igual ao total de anéis", !!an.dist.tamanhos && soma(an.dist.tamanhos, "max") === an.max && soma(an.dist.tamanhos, "min") === an.min, JSON.stringify(an.dist.tamanhos));
confere("10b metais: a soma por metal é igual ao total de anéis", !!an.dist.metais && soma(an.dist.metais, "max") === an.max && soma(an.dist.metais, "min") === an.min);
const anPouco = tipo(ordemDe(12000, { tamanhos: [{ tam: "22", qtd: 2 }, { tam: "19", qtd: 1 }] }), "aneis");
confere("10c poucas vendas com tamanho: só os tamanhos vendidos, sem quantidade inventada", anPouco.dist.tamanhos === null && JSON.stringify(anPouco.dist.tamanhosVendidos) === JSON.stringify(["22", "19"]));
const anNada = tipo(ordemDe(12000, { tamanhos: null }), "aneis");
confere("10d sem venda com tamanho: nada de tamanho", anNada.dist.tamanhos === null && !anNada.dist.tamanhosVendidos);

console.log(falhas ? falhas + " de " + (ok + falhas) + " conferências FALHARAM" : "OK: " + ok + " conferências passaram");
process.exit(falhas ? 1 : 0);
