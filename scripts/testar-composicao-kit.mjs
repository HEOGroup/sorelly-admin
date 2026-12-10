// Teste isolado da recomendação de composição do kit (domain/composicao-kit.js). Não lê banco, DevMaster nem app: só a conta.
// Rodar: node scripts/testar-composicao-kit.mjs   (com --exemplos mostra os dois exemplos comparáveis)
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const fonte = path.join(aqui, "..", "src", "apps", "montagem", "domain", "composicao-kit.js");
const copia = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "composicao-")), "composicao-kit.mjs");   // o projeto não é "type: module": o teste importa uma cópia .mjs
fs.copyFileSync(fonte, copia);
const m = await import(pathToFileURL(copia).href);
const { classificarItem, resumoVendas, composicaoKit, prefsPorTipo, inteirosQueSomam } = m;

let falhas = 0, feitos = 0;
const ok = (cond, nome) => { feitos++; if (!cond) { falhas++; console.log("FALHOU: " + nome); } };
const igual = (a, b, nome) => ok(JSON.stringify(a) === JSON.stringify(b), nome + " (veio " + JSON.stringify(a) + ", esperado " + JSON.stringify(b) + ")");

// linha de R$ 12.000 da tabela "Peças por kit" (domain/config.js), no formato de pecasPara
const CATS = ["Colares ouro", "Colares prata", "Pulseiras ouro", "Pulseiras prata", "Conjuntos ouro", "Conjuntos prata", "Trios de argolas ouro", "Trios de argolas prata",
  "Brincos grandes", "Brincos (B)", "Brincos Select (BB)", "Anéis", "Peças infantis", "Peças masculinas", "Tornozeleiras ouro", "Tornozeleiras prata", "Flanela"];
const Q12 = [12, 12, 12, 12, 2, 2, 2, 2, 6, 24, 20, 20, 4, 5, 2, 1, 1];
const tabela = { kit: 12000, itens: CATS.map((nome, i) => ({ nome, q: Q12[i] })) };
const TOTAL = Q12.reduce((t, v) => t + v, 0) - 1;   // 138 peças + 1 flanela

// 1) classificador, com descrições reais da DevMaster
const cls = (c, t) => { const k = classificarItem(c, t); return k.tipo + "/" + k.metal; };
igual(cls("CC0317", "CONJUNTO FOLHEADO PRATA CORAÇÃO VERDE ESMERALDA"), "conjuntos/prata", "conjunto prata");
igual(cls("P2265", "PULSEIRA FOLHEADA OURO 18K FLOR CRAVEJADA"), "pulseiras/ouro", "pulseira ouro");
igual(cls("M0709", "CORRENTE MASCULINA FOLHEADA OURO 18K ELOS CARTIER FINOS"), "masculino/ouro", "corrente masculina é peça masculina");
igual(cls("I0601", "BRINCO INFANTIL FOLHEADO OURO 18K PATINHA VAZADA"), "infantil/ouro", "brinco infantil é peça infantil");
igual(cls("BB1475", "BRINCO FOLHEADO PRATA PONTO DE LUZ FUMÊ"), "select/prata", "BB + brinco é Select");
igual(cls("BB1188", "TRIO DE BRINCOS FOLHEADO OURO 18K PONTO DE LUZ CORAÇÃO ROSA BEBÊ"), "select/ouro", "trio BB é Select");
igual(cls("B4246", "TRIO DE BRINCOS ARGOLA FOLHEADO OURO 18K CRAVEJADO LUXO"), "trios/ouro", "trio de argolas");
igual(cls("B5148", "TRIO DE BRINCOS FOLHEADO PRATA CORAÇÃO LISO"), "brincos/prata", "trio sem argola é brinco");
igual(cls("B4952", "BRINCO ARGOLA FOLHEADO OURO 18K CLICK GOTA VERDE ESMERALDA"), "brincos/ouro", "brinco argola");
igual(cls("A1914024", "ANEL FOLHEADO OURO 18K ORGÂNICO LISO 24"), "aneis/ouro", "anel");
igual(cls("CK0604", "CHOKER FOLHEADA PRATA CORAÇÕES PLAQUINHAS LISAS"), "colares/prata", "choker entra com colar");
igual(cls("SP0428", "COLAR FOLHEADO OURO 18K GRAVATINHA REGULÁVEL"), "colares/ouro", "colar");
igual(cls("P0192", "PULSEIRA BANHADA DIVERSAS"), "pulseiras/null", "pulseira sem metal na descrição");
igual(cls("X1", "PINGENTE FOLHEADO OURO 18K LETRA A"), "null/ouro", "pingente não tem linha na tabela");

// 2) resumo das vendas: só os 4 acertos mais novos, mesmo dia = um acerto
const itens = [];
const vende = (d, c, t, q, v) => itens.push({ d, c, t, q, v });
["2026-11-10", "2026-10-09", "2026-09-11", "2026-08-10", "2026-07-08"].forEach((d) => { vende(d, "CL1", "COLAR FOLHEADO PRATA VENEZIANA 45CM", 4, 44); vende(d, "A1018", "ANEL FOLHEADO OURO 18K LISO 18", 1, 78); });
vende("2026-11-10", "X9", "PINGENTE FOLHEADO PRATA", 1, 20);
const rv = resumoVendas(itens, 4);
igual(rv.acertos.map((a) => a.d), ["2026-11-10", "2026-10-09", "2026-09-11", "2026-08-10"], "4 acertos mais novos");
igual([rv.tipos.colares.q, rv.tipos.colares.prata, rv.tipos.colares.ultimo, rv.tipos.aneis.q, rv.semLinha.q, rv.total], [16, 16, 4, 4, 1, 20], "somas por tipo");

// 3) sem vendas lidas: quantidade igual à tabela, total preservado
const semHist = composicaoKit({ tabela, vendas: null, prefs: null, modalidade: "padrao" });
ok(semHist.ok && semHist.total === TOTAL, "sem histórico: total da tabela");
ok(semHist.tipos.every((t) => t.recomendado === t.tabela), "sem histórico: cada tipo igual à tabela");
ok(!semHist.usouHistorico, "sem histórico: avisa que não usou");

// 4) dois exemplos comparáveis: mesmo kit (R$ 12.000), vendas diferentes
const mk = (lista) => { const out = []; ["2026-11-10", "2026-10-09", "2026-09-11"].forEach((d) => lista.forEach((x) => out.push({ d, c: x[0], t: x[1], q: x[2], v: x[3] }))); return resumoVendas(out, 4); };
const vendasA = mk([["CL1", "COLAR FOLHEADO PRATA VENEZIANA", 6, 44], ["CL2", "COLAR FOLHEADO OURO 18K CRUZ", 2, 88], ["P1", "PULSEIRA FOLHEADA PRATA RIVIERA", 2, 68], ["BB1", "BRINCO FOLHEADO PRATA ABS 6MM", 4, 22], ["B1", "BRINCO FOLHEADO PRATA LAÇO", 2, 28], ["A1", "ANEL FOLHEADO PRATA FLOR 18", 2, 58], ["I1", "BRINCO INFANTIL FOLHEADO OURO 18K", 2, 28]]);
const vendasB = mk([["B1", "BRINCO ARGOLA FOLHEADO OURO 18K CLICK", 6, 68], ["BB1", "BRINCO FOLHEADO OURO 18K MEIA PÉROLA", 3, 28], ["A1", "ANEL FOLHEADO OURO 18K ORGÂNICO 18", 6, 88], ["CL1", "COLAR FOLHEADO OURO 18K CORAÇÃO", 1, 68], ["P1", "PULSEIRA FOLHEADA OURO 18K FLOR", 2, 88], ["CC1", "CONJUNTO FOLHEADO OURO 18K GOTA", 2, 125]]);
const prefsA = prefsPorTipo([{ titulo: "Colares", vende: true, ouroPct: 80 }, { titulo: "Tornozeleiras", vende: false }, { titulo: "Conjuntos", vende: true }], 50);
const prefsB = prefsPorTipo([{ titulo: "Peças masculinas", vende: false }, { titulo: "Anéis", vende: true }], 70);
const A = composicaoKit({ tabela, vendas: vendasA, prefs: prefsA, modalidade: "padrao", valorKit: 12000, precos: { colares: 80, pulseiras: 80, conjuntos: 120, trios: 150, brincos: 60, select: 25, aneis: 80, infantil: 30, masculino: 100, tornozeleiras: 50 } });
const B = composicaoKit({ tabela, vendas: vendasB, prefs: prefsB, modalidade: "padrao", valorKit: 12000, precos: { colares: 80, pulseiras: 80, conjuntos: 120, trios: 150, brincos: 60, select: 25, aneis: 80, infantil: 30, masculino: 100, tornozeleiras: 50 } });
const de = (r, id) => r.tipos.find((t) => t.id === id);
ok(A.total === TOTAL && B.total === TOTAL, "os dois exemplos fecham no total da tabela (" + TOTAL + ")");
ok(A.tipos.every((t) => Number.isInteger(t.recomendado) && t.recomendado >= 0) && B.tipos.every((t) => Number.isInteger(t.recomendado)), "quantidades inteiras");
ok(A.tipos.every((t) => t.linhas.reduce((s, l) => s + l.q, 0) === t.recomendado), "as linhas da tabela de cada tipo somam o recomendado");
ok(de(A, "colares").recomendado > de(B, "colares").recomendado, "A vende mais colar: recebe mais colar que B");
ok(de(B, "brincos").recomendado > de(A, "brincos").recomendado, "B vende mais brinco: recebe mais brinco que A");
ok(de(A, "colares").prata > de(A, "colares").ouro, "A vende colar prata: mais prata no colar");
ok(de(A, "colares").conflitos.length === 1, "A pediu 80% ouro no colar e vendeu 25%: conflito visível");
ok(de(A, "tornozeleiras").recomendado === 0, "A disse que não vende tornozeleira e não vendeu: 0");
ok(de(A, "conjuntos").conflitos.length === 1, "A disse que vende conjunto e não vendeu: conflito visível");
ok(de(B, "masculino").recomendado === 0, "B disse que não vende masculino e não vendeu: 0");
ok(de(A, "flanela").recomendado === 1 && de(B, "flanela").recomendado === 1, "flanela fixa");
ok(A.tipos.filter((t) => !t.fixo).every((t) => t.recomendado <= Math.ceil(t.tabela * 1.5 * 1.6)), "nenhum tipo explode");
ok(A.saldo !== null && Math.abs(A.saldo - (12000 - A.estimado)) < 0.01, "saldo = valor do kit − estimado");

// 5) mesma entrada, mesma saída
igual(composicaoKit({ tabela, vendas: vendasA, prefs: prefsA, modalidade: "padrao", valorKit: 12000 }), composicaoKit({ tabela, vendas: vendasA, prefs: prefsA, modalidade: "padrao", valorKit: 12000 }), "conta repetível");

// 6) Kit 100% Prata: nada em ouro nas linhas com par
const P = composicaoKit({ tabela, vendas: vendasA, prefs: prefsA, modalidade: "prata" });
ok(P.tipos.filter((t) => t.linhas.length === 2 && /ouro/.test(t.linhas[0].nome)).every((t) => t.linhas[0].q === 0), "100% Prata: linhas de ouro zeradas");
ok(P.total === TOTAL, "100% Prata: total da tabela");

// 7) "não vende" com venda registrada (04/12/2026, Marcus): a restrição dela FICA (0 peça) e o conflito aparece; o histórico não a troca sozinho
const C = composicaoKit({ tabela, vendas: vendasA, prefs: prefsPorTipo([{ titulo: "Colares", vende: false }], null), modalidade: "padrao" });
ok(de(C, "colares").recomendado === 0 && de(C, "colares").conflitos.length >= 1 && de(C, "colares").travaPref > 0, "não vende + vendeu: fica a restrição (0 peça), com conflito visível");
ok(C.total === TOTAL, "não vende + vendeu: o total volta ao da tabela (as peças vão para os outros tipos)");
// 7a) decisão explícita de quem tem permissão: aí vale o histórico
const C2 = composicaoKit({ tabela, vendas: vendasA, prefs: prefsPorTipo([{ titulo: "Colares", vende: false }], null), modalidade: "padrao", decisoes: { colares: "historico" } });
ok(de(C2, "colares").recomendado > 0 && de(C2, "colares").conflitos.length >= 1, "decisão explícita: vale o histórico, e o conflito continua escrito");
ok(C.situacao === "sugestao" && C.conferida === false && C.proposta === true && C.parametros.some((p) => p.origem === "existente") && C.parametros.some((p) => p.origem === "proposta"), "a saída diz que é sugestão, não conferida, regra proposta, com a origem de cada parâmetro");
ok(C.limitacoes.some((l) => /n[ãa]o comprova o valor atual/.test(l)) && C.limitacoes.some((l) => /SUGEST/.test(l)), "limitações: preço histórico não comprova o valor atual e é sugestão");

// 7b) "não vende bracelete" não vira "não vende pulseira" (caso real visto na 3000)
const pb = prefsPorTipo([{ titulo: "Pulseira", vende: null, ouroPct: 50 }, { titulo: "Bracelete", vende: false }, { titulo: "Pingentes Avulsos", vende: false }], null);
igual([pb.tipos.pulseiras.vende, pb.tipos.pulseiras.ouroPct, Object.keys(pb.tipos)], [null, 50, ["pulseiras"]], "bracelete e pingente não decidem o tipo");

// 7c) quem não vê dinheiro: mesma quantidade, nenhum preço, nenhum valor estimado
const SV = composicaoKit({ tabela, vendas: vendasA, prefs: prefsA, modalidade: "padrao", valorKit: 12000, precos: { colares: 80, aneis: 80 }, semValores: true });
igual(SV.tipos.map((t) => t.recomendado), A.tipos.map((t) => t.recomendado), "sem valores: quantidades iguais");
ok(SV.estimado === null && SV.saldo === null && SV.tipos.every((t) => t.preco === null && t.estimado === null) && !SV.limitacoes.some((l) => /estimado/i.test(l)), "sem valores: nada de preço, estimado ou saldo");

// 7d) ORDEM DE SEPARAÇÃO (03/12/2026): quantidade fechada = tabela do valor aprovado; o histórico vai junto como fato; nada zera; Kit 100% Prata vai inteiro em prata
const { ordemSeparacao, tipoDeExibicao } = m;
const O = ordemSeparacao({ tabela, vendas: vendasA, prefs: prefsPorTipo([{ titulo: "Colares", vende: false }, { titulo: "Tornozeleiras", vende: false }], null), modalidade: "padrao" });
ok(O.ok && O.fonte === "tabela" && O.total === TOTAL, "ordem: total de joias = total da tabela, sem a flanela");
igual(O.tipos.map((t) => t.q), [24, 24, 4, 4, 30, 20, 20, 4, 5, 3, 1], "ordem: cada tipo com a quantidade da tabela, mesmo com histórico e com não vende");
ok(de(O, "colares").naoVende === true && de(O, "colares").q === 24 && de(O, "colares").vendido === de(A, "colares").vendido, "ordem: não vende não zera e o vendido vem do histórico");
igual(de(O, "colares").linhas.map((l) => [l.rotulo, l.q]), [["Ouro", 12], ["Prata", 12]], "ordem: ouro e prata pelas linhas da tabela");
igual(de(O, "brincos").linhas.map((l) => [l.rotulo, l.q]), [["Brincos grandes", 6], ["Brincos (B)", 24]], "ordem: linhas de brincos da tabela");
const OP = ordemSeparacao({ tabela, vendas: null, prefs: null, modalidade: "prata" });
igual([de(OP, "colares").linhas.map((l) => [l.rotulo, l.q]), OP.total, OP.pecasVendidas], [[["Prata", 24]], TOTAL, null], "ordem: Kit 100% Prata inteiro em prata, total igual e sem leitura de vendas");
ok(ordemSeparacao({ tabela: null }).ok === false, "ordem: sem valor aprovado não há ordem");
const tabFaixa = { kit: 12000, itens: tabela.itens.map((i) => i.nome === "Anéis" ? { nome: i.nome, q: 17, max: 20 } : i) };
igual([de(ordemSeparacao({ tabela: tabFaixa }), "aneis").q, de(ordemSeparacao({ tabela: tabFaixa }), "aneis").max], [17, 20], "ordem: linha com faixa no Configurador sai com o mínimo e leva o máximo");
igual(["Choker", "Bracelete", "Pingentes Avulsos", "Colares"].map(tipoDeExibicao), ["colares", "pulseiras", null, "colares"], "exibição: choker com colares, bracelete com pulseiras, pingente sem tipo");

// 7e) TETO DO KIT (03/12/2026): o valor aprovado é teto absoluto. Preço de lista por tipo; acima do teto todos encolhem juntos; sem preço não libera
const PL = { colares: 110, pulseiras: 95, conjuntos: 190, trios: 150, brincos: 75, select: 45, aneis: 80, infantil: 60, masculino: 140, tornozeleiras: 70 };
const somaTab = 24 * 110 + 24 * 95 + 4 * 190 + 4 * 150 + 30 * 75 + 20 * 45 + 20 * 80 + 4 * 60 + 5 * 140 + 3 * 70;
const T0 = ordemSeparacao({ tabela, teto: 20000, precos: PL });
igual([T0.valorTabela, T0.valor, T0.cortou, T0.total, T0.liberada], [somaTab, somaTab, false, TOTAL, true], "teto: tabela que cabe no teto fica inteira e liberada");
const T1 = ordemSeparacao({ tabela, teto: 8000, precos: PL });
ok(T1.cortou && T1.valor <= 8000 && T1.valor > 8000 - 190 && T1.liberada, "teto: acima do teto encolhe até caber e usa bem o orçamento (veio R$ " + T1.valor + ")");
ok(T1.tipos.every((t) => t.fixo || (t.q >= 1 && t.q <= t.qTabela)) && T1.total < TOTAL && T1.totalTabela === TOTAL, "teto: nenhum tipo zera e nenhum passa da tabela");
ok(T1.tipos.filter((t) => !t.fixo).every((t) => t.linhas.reduce((s, l) => s + l.q, 0) === t.q), "teto: as linhas de cada tipo somam a quantidade nova");
ok(Math.abs(de(T1, "colares").q / 24 - de(T1, "brincos").q / 30) < 0.06, "teto: o corte é proporcional entre os tipos");
igual(T1.tipos.reduce((s, t) => s + (t.fixo ? 0 : t.q * PL[t.id]), 0), T1.valor, "teto: o valor é a soma de quantidade × preço");
const T2 = ordemSeparacao({ tabela, teto: 8000, precos: Object.assign({}, PL, { aneis: 0 }) });
// 07/12/2026 (direção): a conferência de preço não bloqueia o início. Sem preço: quantidade da tabela, ordem LIBERADA e confPendente = true
igual([T2.valor, T2.liberada, T2.confPendente, T2.semPreco, de(T2, "colares").q], [null, true, true, ["Anéis"], 24], "teto: sem preço de um tipo não há valor, a ordem é liberada pela tabela e a conferência fica pendente");
const T2b = ordemSeparacao({ tabela, teto: 12000 });   // caso Caroline: R$ 12.000 autorizado, preços da DevMaster não lidos
igual([T2b.liberada, T2b.confPendente, T2b.valor, T2b.total], [true, true, null, TOTAL], "caso Caroline: sem preços lidos a ordem é liberada com a quantidade da tabela");
igual([ordemSeparacao({ tabela, precos: PL }).liberada, ordemSeparacao({ tabela }).liberada], [false, false], "teto: sem valor autorizado não libera");
igual([T0.confPendente, T1.confPendente], [false, false], "teto: com preço lido não há conferência pendente");
igual([m.inicioDaOrdem(T2b), m.inicioDaOrdem(T0)], [{ pode: true, confPend: true }, { pode: true, confPend: false }], "início: sem preço inicia com pendência; com preço inicia sem pendência");
igual([m.inicioDaOrdem(ordemSeparacao({ tabela, teto: 500, precos: PL })), m.inicioDaOrdem(ordemSeparacao({ tabela })), m.inicioDaOrdem(null), m.inicioDaOrdem({ ok: false, liberada: true })],
  [{ pode: false, confPend: false }, { pode: false, confPend: false }, { pode: false, confPend: false }, { pode: false, confPend: false }], "início: valor calculado acima do teto, sem valor autorizado ou sem ordem não inicia");
ok(ordemSeparacao({ tabela, teto: 8000, precos: { colares: { v: 110 }, pulseiras: { v: 95 }, conjuntos: { v: 190 }, trios: { v: 150 }, brincos: { v: 75 }, select: { v: 45 }, aneis: { v: 80 }, infantil: { v: 60 }, masculino: { v: 140 }, tornozeleiras: { v: 70 } } }).valor === T1.valor, "teto: aceita o preço no formato do servidor ({v})");
const T3 = ordemSeparacao({ tabela, teto: 500, precos: PL });
ok(T3.valor > 500 && T3.liberada === false && T3.tipos.every((t) => t.fixo || t.q === 1), "teto: valor aprovado que não cobre 1 peça por tipo não é liberado");

// 7f) FAIXA DE QUANTIDADE (04/12/2026): a montadora separa entre o mínimo e o máximo; a faixa do tipo é a soma das faixas das linhas; faixa da tabela vale como está
igual([de(O, "colares").min, de(O, "colares").max, de(O, "colares").linhas.map((l) => [l.rotulo, l.min, l.max])], [20, 24, [["Ouro", 10, 12], ["Prata", 10, 12]]], "faixa: colares 20 a 24, ouro 10 a 12 e prata 10 a 12");
ok(O.tipos.every((t) => t.min >= 1 && t.min <= t.q && t.q <= t.max), "faixa: mínimo ≤ quantidade do motor ≤ máximo, em todo tipo");
ok(O.tipos.every((t) => t.min === t.linhas.reduce((s, l) => s + l.min, 0) && t.max === t.linhas.reduce((s, l) => s + l.max, 0)), "faixa: a do tipo é a soma das linhas");
igual([de(O, "flanela").min, de(O, "flanela").max], [1, 1], "faixa: flanela é 1 e 1");
igual([de(ordemSeparacao({ tabela: tabFaixa }), "aneis").min, de(ordemSeparacao({ tabela: tabFaixa }), "aneis").max], [17, 20], "faixa: a faixa aprovada na tabela vale como está (sem folga nova)");
igual([de(O, "aneis").min, de(O, "aneis").max], [de(O, "aneis").q, de(O, "aneis").q], "faixa: anéis é número fixo, sem a folga de 80% (10/12/2026)");
ok(T1.tipos.every((t) => t.min <= t.q && t.max <= (t.qTabela || t.max)), "faixa: com corte pelo teto o máximo nunca passa da quantidade cortada");
igual(de(OP, "colares").linhas.map((l) => [l.rotulo, l.min, l.max]), [["Prata", 20, 24]], "faixa: Kit 100% Prata junta ouro e prata numa linha só");

// 7g) ORIENTAÇÃO COMERCIAL (04/12/2026): só o que ela vendeu e se repete; amostra pequena não orienta; anéis: metais e tamanhos são a MESMA quantidade, nunca peça a mais
const { caracteristicas, prioridadesDe, distribuicaoAneis } = m;
igual(caracteristicas("BRINCO ARGOLA FOLHEADO OURO 18K LISO COM PONTO DE LUZ (CRISTAL OU COLORIDO)"), ["Argolas", "Pontos de luz", "Lisos", "Coloridos", "Cristais"], "orientação: reconhece as características da descrição (sem acento e sem depender de maiúscula)");
const venda = (t, q, c) => ({ d: "2026-11-1" + (c || 0), c: "X1", t, q });
const itensB = [venda("BRINCO ARGOLA FOLHEADO OURO 18K LISO", 3), venda("BRINCO ARGOLA FOLHEADO OURO 18K CRAVEJADO PRETO", 3, 1), venda("BRINCO ARGOLA FOLHEADO OURO 18K PONTO DE LUZ", 2, 2), venda("BRINCO FOLHEADO PRATA CORAÇÃO", 1, 3)];
const RB = resumoVendas(itensB, 4).tipos.brincos;
igual(prioridadesDe(RB, false, "brincos"), ["Argolas em ouro", "Brincos cravejados em ouro", "Brincos lisos em ouro"], "orientação: ouro dominante e as características que mais se repetem, sem relatório");
igual(prioridadesDe(RB, true, "brincos"), ["Argolas", "Brincos cravejados", "Brincos lisos"], "orientação: Kit 100% Prata não pede modelo em ouro");
igual(prioridadesDe(resumoVendas([venda("BRINCO ARGOLA FOLHEADO OURO 18K LISO", 5)], 4).tipos.brincos, false), [], "orientação: amostra pequena (5 peças) não orienta");
const itensP = [venda("PULSEIRA FOLHEADA OURO 18K CRISTAL", 3), venda("PULSEIRA FOLHEADA OURO 18K CRISTAL LISA", 2, 1), venda("PULSEIRA FOLHEADA OURO 18K ELOS", 1, 2)];
igual(prioridadesDe(resumoVendas(itensP, 4).tipos.pulseiras, false, "pulseiras"), ["Pulseiras com cristais em ouro"], "orientação: pulseira vira frase útil (tipo + característica), nunca a palavra solta Cristais");
ok(!prioridadesDe(resumoVendas(itensP, 4).tipos.pulseiras, false, "pulseiras").some((x) => /^(Cristais|Ouro|Lisos)$/.test(x)), "orientação: nenhuma palavra solta na lista");
igual(prioridadesDe(null, false), [], "orientação: sem venda não inventa nada");
const OB = ordemSeparacao({ tabela, vendas: resumoVendas(itensB, 4), modalidade: "padrao" });
igual(de(OB, "brincos").prioridades, ["Argolas em ouro", "Brincos cravejados em ouro", "Brincos lisos em ouro"], "ordem: a orientação do tipo vai na ordem de separação");

const tamsV = [{ tam: "18", qtd: 5 }, { tam: "16", qtd: 3 }, { tam: "20", qtd: 2 }, { tam: "14", qtd: 1 }, { tam: "Sem tamanho", qtd: 9 }];
const vendaA = { tipos: { aneis: { q: 14, ouro: 10, prata: 4, itens: [], car: {} } }, acertos: [], total: 14 };
const OA = ordemSeparacao({ tabela, vendas: vendaA, prefs: prefsPorTipo([{ titulo: "Anéis", ouroPct: 50 }], null), modalidade: "padrao", tamanhos: tamsV });
const da = de(OA, "aneis"), tA = da.dist;
const soma = (l, c) => l.reduce((s, x) => s + x[c], 0);
ok(soma(tA.metais, "min") === da.min && soma(tA.metais, "max") === da.max, "anéis: ouro e prata somam o total da faixa (sem peça a mais)");
ok(soma(tA.tamanhos, "min") === da.min && soma(tA.tamanhos, "max") === da.max, "anéis: os tamanhos somam o total da faixa (sem peça a mais)");
igual(tA.tamanhos.map((x) => x.rotulo), ["Tamanho 18", "Tamanho 16", "Tamanho 20", "Outros tamanhos"], "anéis: 3 tamanhos mais vendidos e o resto em Outros; Sem tamanho fica fora");
ok(tA.metais[0].rotulo === "Ouro" && tA.metais[0].min > tA.metais[1].min, "anéis: histórico dela (10 de ouro e 4 de prata) manda no metal");
const OA2 = ordemSeparacao({ tabela, vendas: { tipos: { aneis: { q: 3, ouro: 2, prata: 1, itens: [], car: {} } }, acertos: [], total: 3 }, prefs: prefsPorTipo([{ titulo: "Anéis", ouroPct: 50 }], null), modalidade: "padrao", tamanhos: [{ tam: "18", qtd: 2 }] });
igual([de(OA2, "aneis").dist.tamanhos, soma(de(OA2, "aneis").dist.metais, "max") === de(OA2, "aneis").max, de(OA2, "aneis").dist.metais[0].rotulo], [null, true, "Ouro"], "anéis: pouco tamanho vendido não distribui; pouco metal vendido usa a barra do app");
const OA3 = ordemSeparacao({ tabela, vendas: null, prefs: null, modalidade: "padrao" });
igual(de(OA3, "colares").prioridades, [], "ordem: sem venda nenhuma, nenhuma orientação");
igual([de(OA3, "aneis").dist.metais, de(OA3, "aneis").dist.tamanhos], [null, null], "anéis: sem histórico e sem app não inventa metal nem tamanho");
igual(de(ordemSeparacao({ tabela, vendas: vendaA, modalidade: "prata", tamanhos: tamsV }), "aneis").dist.metais, null, "anéis: Kit 100% Prata não divide metal");

// 8) arredondamento
igual(inteirosQueSomam([1.5, 1.5, 1], 4), [2, 1, 1], "maior resto, empate pela ordem");

if (process.argv.includes("--exemplos")) {
  const linha = (r) => r.tipos.map((t) => t.nome.padEnd(22) + " tabela " + String(t.tabela).padStart(3) + " · vendeu " + String(t.vendido).padStart(3) + " · recomendado " + String(t.recomendado).padStart(3) + (t.ouro !== null ? " (" + t.ouro + " ouro, " + t.prata + " prata)" : "") + (t.conflitos.length ? "  ! " + t.conflitos.join(" ") : "")).join("\n");
  console.log("\nEXEMPLO A (vende colar prata)\n" + linha(A) + "\nTotal " + A.total + " · estimado R$ " + A.estimado + " · saldo R$ " + A.saldo);
  console.log("\nEXEMPLO B (vende brinco e anel ouro)\n" + linha(B) + "\nTotal " + B.total + " · estimado R$ " + B.estimado + " · saldo R$ " + B.saldo);
}
console.log(falhas ? falhas + " de " + feitos + " conferências FALHARAM" : "OK: " + feitos + " conferências passaram");
process.exit(falhas ? 1 : 0);
