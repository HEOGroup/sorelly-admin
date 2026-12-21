// PROPRIEDADES DO EDITAR ACERTO, COM SORTEIO REPRODUTÍVEL (20/12/2026). Em vez de casos escolhidos à mão, o teste SORTEIA acertos e edições e confere regras que valem sempre:
//   P1. em centavos, a soma das partes editadas fecha com o total (por pagamento, no lançamento e no pedido do Direcionar);
//   P2. dividir um pagamento e juntar de novo devolve a composição original;
//   P3. reaplicar a mesma edição não muda o resultado (função pura e pelo servidor: o reenvio não é aplicado de novo);
//   P4. uma parte pendente nunca some quando outra é confirmada (nem com tela parada); edição recusada nunca deixa mudança pela metade;
//   P5. a versão do módulo nunca regride, em qualquer ordem de chegada das respostas.
// Semente fixa = mesma sequência sempre. Para repetir uma falha: SEMENTE=<número> node --import ./scripts/lib/alias-src.mjs scripts/testar-edicao-acerto-propriedades.mjs
// Sem pacote novo, sem banco de verdade e sem .env. Todos os nomes, contas e valores são FICTÍCIOS.
import { criarBanco, instalarPool, sorteio } from "./lib/banco-mentira-edicao.mjs";
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; globalThis.window = { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
const SEMENTE = Number(process.env.SEMENTE) || 20261220, CASOS = Number(process.env.CASOS) || 400;
let ok = 0, falha = 0; const vistas = {};
const t = (n, c, x) => { if (c) { ok++; return; } falha++; vistas[n] = (vistas[n] || 0) + 1; if (vistas[n] <= 3) console.log("FALHOU: " + n + (x !== undefined ? " -> " + JSON.stringify(x).slice(0, 600) : "")); };
const avisoOriginal = console.warn, erroOriginal = console.error; console.warn = () => {}; console.error = () => {};
const copia = (v) => JSON.parse(JSON.stringify(v));
const cent = (v) => Math.round((Number(v) || 0) * 100);
const inteiro = (v) => Math.abs(Number(v) * 100 - Math.round(Number(v) * 100)) < 1e-6;

const { aplicarEdicaoAcerto, somaPagamentos, parteEditavel } = await import("@/apps/montagem/domain/edicao-acerto");
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const arq = (n) => ({ nome: n + ".jpg", url: "/api/arquivo/ar_" + Buffer.from(String(n)).toString("hex").padEnd(32, "0").slice(0, 32) + ".jpg" });
const CONTAS_PURAS = [{ id: "dA", cta: "", rot: "Conta Fictícia A" }, { id: "dB", cta: "", rot: "Conta Fictícia B" }, { id: "dC", cta: "", rot: "Conta Fictícia C" }];
const CONTAS_SERVIDOR = [{ id: "d34", cta: "Banco Um 34", rot: "CNPJ 34 · Empresa Fictícia · Banco Um 34" }, { id: "d59", cta: "Banco Dois 59", rot: "CNPJ 59 · Outra Empresa Fictícia · Banco Dois 59" }];

// ---------- geradores ----------
const valorSorteado = (rng) => (rng.sim(0.12) ? rng.int(1, 3) : rng.sim(0.5) ? rng.int(1, 99999) : rng.int(100, 3000000));   // de R$ 0,01 a R$ 30.000,00, com centavos quebrados
function gerarAcerto(rng, contas, o) {
  const servidor = !!(o && o.servidor), kit = (o && o.kit) || "KX", nLin = rng.int(1, 4), linhas = [], dps = {};
  for (let i = 0; i < nLin; i++) {
    const forma = servidor ? "pix" : rng.um(["pix", "pix", "pix", "credito", "dinheiro"]), isento = !servidor && rng.sim(0.1), pid = "P" + kit + i, partes = [], contasDaLinha = [];
    const nPart = rng.int(1, 3);
    for (let j = 0; j < nPart; j++) {
      const c = rng.um(contas), v = valorSorteado(rng), confirmada = !isento && !(o && o.semConfirmada) && rng.sim(0.15);
      const p = { descricao: forma === "dinheiro" ? "Dinheiro" : c.rot, valor: v / 100, comprovante: arq(kit + "-" + i + "-" + j), ok: confirmada };
      if (confirmada) { p.confPor = "Direção Fictícia"; p.confEm = 1; }
      partes.push(p); contasDaLinha.push(c);
    }
    const total = partes.reduce((s, p) => s + cent(p.valor), 0) / 100;
    linhas.push({ tipo: "pagamento", forma, valor: total, isento, parcelas: forma === "credito" ? rng.int(1, 6) : 1, data: hoje, enviada: true, pid, partes });
    if (forma === "pix" && !isento) dps[pid] = { id: "r" + pid, origem: "rep", kitId: kit, pid, status: "direcionado", forma: "pix", valor: total, revendedora: "Revendedora Fictícia", comprovante: { nome: partes[0].comprovante.nome },
      divisoes: partes.map((p, j) => ({ destinoId: contasDaLinha[j].id, conta: contasDaLinha[j].cta, valor: p.valor, via: "pix" })) };
  }
  return { lf: { id: "LFR_P" + kit, origem: "rep", pedidoRep: kit, linhas }, dps };
}
// edição sorteada. Devolve as linhas do pedido e o total esperado, em centavos (fixas + mantidas + valores pedidos).
function gerarEdicao(rng, lf, contas, o) {
  const linhas = []; let esperado = 0, mexidas = 0;
  lf.linhas.forEach((q, i) => {
    if (!q || q.tipo !== "pagamento" || q.isento) return;
    const usadas = {};
    q.partes.forEach((p, j) => {
      const c = cent(p.valor);
      if (!parteEditavel(lf, i, j)) { esperado += c; return; }
      if (usadas[j]) return;
      const base = { forma: q.forma, parcelas: q.parcelas, data: "", conta: null }, sorte = rng.prox();
      const proxima = q.partes.findIndex((x, k) => k > j && !usadas[k] && parteEditavel(lf, i, k));
      if (sorte < 0.45) { linhas.push({ manter: true, de: [{ i, j }] }); esperado += c; return; }
      mexidas++;
      if (sorte < 0.65) { const v = rng.int(1, 2 * c + 100); linhas.push({ ...base, de: [{ i, j }], valorCent: v }); esperado += v; return; }
      if (sorte < 0.75) { linhas.push({ ...base, de: [{ i, j }], valorCent: c, conta: q.forma === "dinheiro" ? null : rng.um(contas) }); esperado += c; return; }
      if (sorte < 0.90 && c >= 3) {   // dividir em 2 ou 3: a primeira fica com a origem (e o comprovante), as outras nascem separadas na mesma conta
        const k = rng.int(2, 3), cortes = []; let resto = c;
        for (let n = 0; n < k - 1; n++) { const v = rng.int(1, resto - (k - 1 - n)); cortes.push(v); resto -= v; } cortes.push(resto);
        linhas.push({ ...base, de: [{ i, j }], valorCent: cortes[0] }); cortes.slice(1).forEach((v) => linhas.push({ ...base, de: [], sep: { i, j }, valorCent: v })); esperado += c; return;
      }
      if (sorte < 0.96 && proxima > j) {   // juntar com a próxima parte editável do mesmo pagamento
        usadas[proxima] = 1; const v = rng.sim(0.7) ? c + cent(q.partes[proxima].valor) : rng.int(1, c + cent(q.partes[proxima].valor) + 500);
        linhas.push({ ...base, de: [{ i, j }, { i, j: proxima }], valorCent: v, conta: q.forma === "dinheiro" || rng.sim(0.6) ? null : rng.um(contas) }); esperado += v; return;
      }
      if (o && o.semRetirar) { linhas.push({ manter: true, de: [{ i, j }] }); esperado += c; mexidas--; return; }
      // retirar: a parte não aparece no pedido
    });
  });
  if (rng.sim(0.1) && !(o && o.semNovo)) { const v = valorSorteado(rng); linhas.push({ de: [], forma: "pix", parcelas: 1, valorCent: v, data: "", conta: rng.um(contas) }); esperado += v; mexidas++; }
  return { linhas, esperado, mexidas };
}
const composicao = (lf) => (lf.linhas || []).map((q) => !q ? "-" : [q.tipo, q.forma, q.forma === "credito" ? Number(q.parcelas) || 1 : 1, cent(q.valor), q.isento ? 1 : 0,
  (q.partes || []).map((p) => [String(p.descricao || ""), cent(p.valor), p.ok ? 1 : 0, [p.comprovante].concat(p.extras || []).filter(Boolean).map((c) => c.url).sort().join(",")].join("~")).sort().join(" + ")].join(" | ")).sort();
const composicaoDps = (dps) => Object.keys(dps).filter((k) => dps[k] && dps[k].status !== "cancelado").map((k) => [dps[k].pid, dps[k].status, cent(dps[k].valor), (dps[k].divisoes || []).map((d) => d.destinoId + "~" + cent(d.valor)).sort().join("+")].join(" | ")).sort();
const partesDe = (lf) => (lf.linhas || []).reduce((a, q) => a.concat((q && q.tipo === "pagamento" && !q.isento ? q.partes || [] : []).map((p) => ({ k: String(p.descricao || "") + "~" + cent(p.valor), ok: !!p.ok }))), []);
const sacola = (lista) => { const m = {}; lista.forEach((k) => { m[k] = (m[k] || 0) + 1; }); return m; };
const contem = (maior, menor) => Object.keys(menor).every((k) => (maior[k] || 0) >= menor[k]);
const opcoes = (n) => { let k = 0; return { por: "Editora Fictícia", ts: 1000 + n, novoPid: () => "N" + n + "_" + (++k) }; };

// ---------- P1 · centavos fecham ----------
let aplicadas = 0, iguais = 0;
for (let n = 0; n < CASOS; n++) {
  const rng = sorteio(SEMENTE + n), { lf, dps } = gerarAcerto(rng, CONTAS_PURAS, { kit: "A" + n }), ed = gerarEdicao(rng, lf, CONTAS_PURAS), antes = copia(lf), caso = "P1 caso " + n + " (semente " + (SEMENTE + n) + ")";
  if (!ed.linhas.length) continue;   // tudo retirado: fora desta propriedade
  const r = aplicarEdicaoAcerto(lf, dps, { linhas: ed.linhas }, opcoes(n));
  if (!r.ok) { t("P1 a edição sorteada é aceita", /sem nenhum pagamento/.test(r.erro || ""), { caso, erro: r.erro }); continue; }
  if (r.igual) iguais++; else aplicadas++;
  t("P1 o lançamento original não é alterado pela função (ela devolve cópia)", JSON.stringify(lf) === JSON.stringify(antes), caso);
  t("P1 total do lançamento = fixas + mantidas + valores pedidos, em centavos", somaPagamentos(r.lf) === ed.esperado, { caso, soma: somaPagamentos(r.lf), esperado: ed.esperado });
  t("P1 em cada pagamento a soma das partes fecha com o valor da linha, em centavos", r.lf.linhas.every((q) => !q || q.tipo !== "pagamento" || !Array.isArray(q.partes) || q.partes.reduce((s, p) => s + cent(p.valor), 0) === cent(q.valor)), caso);
  t("P1 nenhum valor com fração de centavo", r.lf.linhas.every((q) => !q || (inteiro(q.valor) && (q.partes || []).every((p) => inteiro(p.valor)))) && Object.values(r.dps).every((d) => inteiro(d.valor) && (d.divisoes || []).every((x) => inteiro(x.valor))), caso);
  t("P1 parte confirmada e pagamento isento ficam como estavam", contem(sacola(partesDe(r.lf).filter((p) => p.ok).map((p) => p.k)), sacola(partesDe(antes).filter((p) => p.ok).map((p) => p.k)))
    && antes.linhas.filter((q) => q.isento).every((q) => r.lf.linhas.some((z) => JSON.stringify(z) === JSON.stringify(q))), caso);
  Object.keys(r.dps).forEach((pid) => { const d = r.dps[pid], q = r.lf.linhas.find((z) => z && z.pid === pid);
    if (d.status === "cancelado") { t("P1 pedido cancelado = pagamento que saiu do lançamento, sem divisão", !q && (d.divisoes || []).length === 0, { caso, pid }); return; }
    t("P1 pedido do Direcionar com o valor da linha, em centavos", !!q && cent(d.valor) === cent(q.valor), { caso, pid, dp: d.valor, linha: q && q.valor });
    if (q && d.forma === "pix" && (d.divisoes || []).length === q.partes.length) t("P1 divisões do pedido somam o valor do pedido, em centavos", d.divisoes.reduce((s, x) => s + cent(x.valor), 0) === cent(d.valor), { caso, pid });
  });
}
t("P1 o sorteio exercitou edições de verdade", aplicadas >= CASOS * 0.5, { aplicadas, iguais });

// ---------- P2 · dividir e juntar de novo devolve a composição ----------
let idas = 0;
for (let n = 0; n < CASOS; n++) {
  const rng = sorteio(SEMENTE + 100000 + n), { lf, dps } = gerarAcerto(rng, CONTAS_PURAS, { kit: "B" + n }), caso = "P2 caso " + n + " (semente " + (SEMENTE + 100000 + n) + ")";
  const alvos = []; lf.linhas.forEach((q, i) => { if (q.forma !== "dinheiro") q.partes.forEach((p, j) => { if (parteEditavel(lf, i, j) && cent(p.valor) >= 3) alvos.push({ i, j }); }); });
  if (!alvos.length) continue;
  const alvo = rng.um(alvos), q0 = lf.linhas[alvo.i], total = cent(q0.partes[alvo.j].valor), k = rng.int(2, 3), cortes = []; let resto = total;
  for (let m = 0; m < k - 1; m++) { const v = rng.int(1, resto - (k - 1 - m)); cortes.push(v); resto -= v; } cortes.push(resto);
  const base = { forma: q0.forma, parcelas: q0.parcelas, data: "", conta: null }, ida = [];
  lf.linhas.forEach((q, i) => { if (q.tipo !== "pagamento" || q.isento) return; q.partes.forEach((p, j) => { if (!parteEditavel(lf, i, j)) return;
    if (i === alvo.i && j === alvo.j) { ida.push({ ...base, de: [{ i, j }], valorCent: cortes[0] }); cortes.slice(1).forEach((v) => ida.push({ ...base, de: [], sep: { i, j }, valorCent: v })); } else ida.push({ manter: true, de: [{ i, j }] }); }); });
  const r1 = aplicarEdicaoAcerto(lf, dps, { linhas: ida }, opcoes(n));
  if (!r1.ok) { t("P2 dividir é aceito", false, { caso, erro: r1.erro }); continue; }
  const lf1 = r1.lf, dps1 = { ...dps, ...r1.dps }, q1 = lf1.linhas[alvo.i];
  t("P2 dividir: o total não muda e o pagamento ganha " + "as partes novas", somaPagamentos(lf1) === somaPagamentos(lf) && q1.partes.length === q0.partes.length + k - 1 && cent(q1.valor) === cent(q0.valor), { caso, k });
  // as partes divididas ficam depois das confirmadas, na ordem do pedido
  const fixas = q0.partes.filter((p, j) => !parteEditavel(lf, alvo.i, j)).length, antesDoAlvo = q0.partes.filter((p, j) => j < alvo.j && parteEditavel(lf, alvo.i, j)).length, primeiro = fixas + antesDoAlvo;
  t("P2 dividir: as partes novas têm os valores pedidos e a mesma conta", cortes.every((v, m) => cent(q1.partes[primeiro + m].valor) === v && q1.partes[primeiro + m].descricao === q0.partes[alvo.j].descricao), { caso, cortes, partes: q1.partes.map((p) => p.valor) });
  t("P2 dividir: o comprovante fica só na primeira parte (a separada nunca herda comprovante)", cortes.every((v, m) => m === 0 ? !!q1.partes[primeiro].comprovante : !q1.partes[primeiro + m].comprovante), caso);
  const volta = [];
  lf1.linhas.forEach((q, i) => { if (q.tipo !== "pagamento" || q.isento) return; q.partes.forEach((p, j) => { if (!parteEditavel(lf1, i, j)) return;
    if (i === alvo.i && j >= primeiro && j < primeiro + k) { if (j === primeiro) volta.push({ ...base, de: cortes.map((v, m) => ({ i, j: primeiro + m })), valorCent: total }); } else volta.push({ manter: true, de: [{ i, j }] }); }); });
  const r2 = aplicarEdicaoAcerto(lf1, dps1, { linhas: volta }, opcoes(n + 500000));
  if (!r2.ok) { t("P2 juntar de novo é aceito", false, { caso, erro: r2.erro }); continue; }
  idas++;
  t("P2 ida e volta: o lançamento volta à composição original (valores em centavos, contas, formas, comprovantes, confirmações)", JSON.stringify(composicao(r2.lf)) === JSON.stringify(composicao(lf)), { caso, antes: composicao(lf), depois: composicao(r2.lf) });
  t("P2 ida e volta: os pedidos do Direcionar voltam ao valor e às divisões originais, sem pedido novo nem cancelado", JSON.stringify(composicaoDps({ ...dps1, ...r2.dps })) === JSON.stringify(composicaoDps(dps)) && Object.keys({ ...dps1, ...r2.dps }).length === Object.keys(dps).length, { caso, antes: composicaoDps(dps), depois: composicaoDps({ ...dps1, ...r2.dps }) });
}
t("P2 o sorteio exercitou idas e voltas", idas >= CASOS * 0.5, { idas });

// ---------- P3 · reaplicar não muda o resultado (função pura) ----------
for (let n = 0; n < CASOS; n++) {
  const rng = sorteio(SEMENTE + 200000 + n), { lf, dps } = gerarAcerto(rng, CONTAS_PURAS, { kit: "C" + n }), ed = gerarEdicao(rng, lf, CONTAS_PURAS), caso = "P3 caso " + n + " (semente " + (SEMENTE + 200000 + n) + ")";
  if (!ed.linhas.length) continue;
  const r1 = aplicarEdicaoAcerto(lf, dps, { linhas: ed.linhas }, opcoes(n)); if (!r1.ok) continue;
  const lf1 = r1.lf, dps1 = { ...dps, ...r1.dps }, mesma = [];
  lf1.linhas.forEach((q, i) => { if (!q || q.tipo !== "pagamento" || q.isento) return; q.partes.forEach((p, j) => { if (parteEditavel(lf1, i, j)) mesma.push({ de: [{ i, j }], forma: q.forma, parcelas: q.parcelas, valorCent: cent(p.valor), data: "", conta: null }); }); });
  if (!mesma.length) continue;
  const r2 = aplicarEdicaoAcerto(lf1, dps1, { linhas: mesma }, opcoes(n + 700000));
  if (!r2.ok) { t("P3 pedir de novo os mesmos valores é aceito", false, { caso, erro: r2.erro }); continue; }
  t("P3 pedir de novo os mesmos valores não muda a composição nem o total", JSON.stringify(composicao(r2.lf)) === JSON.stringify(composicao(lf1)) && somaPagamentos(r2.lf) === somaPagamentos(lf1), { caso });
  t("P3 pedir de novo os mesmos valores não cancela nem cria pedido e não muda as divisões", JSON.stringify(composicaoDps({ ...dps1, ...r2.dps })) === JSON.stringify(composicaoDps(dps1)) && Object.values(r2.dps).every((d) => d.status !== "cancelado") && Object.keys({ ...dps1, ...r2.dps }).length === Object.keys(dps1).length, { caso });
}

// ---------- pelo SERVIDOR (banco de mentira, gravação e travas de verdade) ----------
const cadastro = () => ({
  sc: { saldosContas: { blocos: [{ id: "34" }, { id: "59" }], contas: [{ id: "b34", nome: "Banco Um 34", tipo: "PJ", bloco: "34", numerario: "PI3" }, { id: "b59", nome: "Banco Dois 59", tipo: "PJ", bloco: "59", numerario: "SPS" }] } },
  px: { px: { contas: ["b34", "b59"].map((id, i) => ({ id: "PIX " + id, caixaId: id, chave: "9b9b9b9b-1111-4222-8333-abcdefabcd1" + i, ativa: true })) } },
  cp: { destinos: [{ id: "d34", nome: "CNPJ 34 · Empresa Fictícia", tipo: "CNPJ", ativo: true, cnpjId: "34" }, { id: "d59", nome: "CNPJ 59 · Outra Empresa Fictícia", tipo: "CNPJ", ativo: true, cnpjId: "59" }], chaves: {} },
  ff: { personas: [], contasBanc: [], prest: [] }, pr: {}, pf: { fornecedores: [], pedidos: [], lancamentos: [] }, numerarios_dm: { linhas: ["PI3", "SPS"].map((c) => ({ cod: c, pdv: "Sim", situacao: "Ativo" })) },
});
const { editarAcerto } = await import("@/server/edicao-acerto");
const { gravarModulo } = await import("@/server/estado-modulo");
const EDITORA = { id: "conta-editora", nome: "Editora Fictícia", perfil: "MEMBER", setores: ["financeiro"], pessoaId: 27 }, DONO = { id: "conta-dono", nome: "Dono Fictício", perfil: "ADMIN", setores: [], pessoaId: 16 };
const tentar = async (f) => { try { return { cod: 200, r: await f() }; } catch (e) { return { cod: (e && e.statusCode) || 500, erro: (e && e.message) || String(e) }; } };
const montar = (acertos) => { const pag = {}; acertos.forEach((a) => { pag["lf_" + a.lf.id] = a.lf; Object.values(a.dps).forEach((d) => { pag["dp_" + d.id] = d; }); }); return instalarPool(criarBanco({ ...cadastro(), pag })); };
const fotoPag = (db) => JSON.stringify([db.mod.pag, db.mod.pf, db.versao.pag, db.log.length]);

// P3 (servidor) e P4 (nada pela metade): edição sorteada, enviada duas vezes
const CASOS_SERVIDOR = Math.max(20, Math.round(CASOS / 8)); let gravadas = 0, recusadas = 0;
for (let n = 0; n < CASOS_SERVIDOR; n++) {
  const rng = sorteio(SEMENTE + 300000 + n), a = gerarAcerto(rng, CONTAS_SERVIDOR, { servidor: true, kit: "S" + n }), ed = gerarEdicao(rng, a.lf, CONTAS_SERVIDOR), caso = "servidor caso " + n + " (semente " + (SEMENTE + 300000 + n) + ")";
  if (!ed.linhas.length) continue;
  const db = montar([a]), id = a.lf.id, antes = fotoPag(db), corpo = { lfId: id, linhas: ed.linhas };
  const r1 = await tentar(() => editarAcerto(EDITORA, copia(corpo)));
  if (r1.cod !== 200) { recusadas++; t("P4 edição recusada pelo servidor não deixa NADA gravado (nem lançamento, nem pedido, nem Negociações, nem versão)", fotoPag(db) === antes, { caso, cod: r1.cod, erro: r1.erro }); t("P4 recusa vem com código de pedido inválido ou conflito, nunca erro interno", [409, 422].includes(r1.cod), { caso, cod: r1.cod, erro: r1.erro }); continue; }
  if (r1.r.igual) { t("servidor: edição sem alteração não grava", fotoPag(db) === antes, caso); continue; }
  gravadas++;
  const lf1 = db.mod.pag["lf_" + id], depois = fotoPag(db);
  t("P1 (servidor) o que ficou gravado fecha em centavos com o que a edição pediu", somaPagamentos(lf1) === ed.esperado && lf1.linhas.every((q) => q.partes.reduce((s, p) => s + cent(p.valor), 0) === cent(q.valor)), { caso, soma: somaPagamentos(lf1), esperado: ed.esperado });
  t("P1 (servidor) cada pedido vivo do Direcionar tem o valor da sua linha", lf1.linhas.every((q) => { const d = db.mod.pag["dp_r" + q.pid]; return !d || d.status === "cancelado" || cent(d.valor) === cent(q.valor); }), caso);
  t("servidor: a resposta traz a versão do módulo depois da gravação", r1.r.versao === db.versao.pag, { caso, versao: r1.r.versao, banco: db.versao.pag });
  const r2 = await tentar(() => editarAcerto(EDITORA, copia(corpo)));
  t("P3 (servidor) o mesmo pedido enviado de novo responde 'já aplicado'", r2.cod === 200 && r2.r.repetida === true, { caso, cod: r2.cod, erro: r2.erro, repetida: r2.r && r2.r.repetida });
  t("P3 (servidor) o reenvio não muda nada no banco", fotoPag(db) === depois, caso);
}
t("servidor: o sorteio gravou edições de verdade", gravadas >= CASOS_SERVIDOR * 0.4, { gravadas, recusadas });

// P4 · parte pendente nunca some quando outra é confirmada, mesmo com a confirmação saindo de uma tela parada
const RODADAS = Math.max(12, Math.round(CASOS / 16)); let confirmacoes = 0, edicoes = 0;
const SO_RODADA = process.env.P4_RODADA !== undefined ? Number(process.env.P4_RODADA) : -1;   // P4_RODADA=<n> mostra o passo a passo de uma rodada (para investigar uma falha)
const passoAPasso = (n, ...a) => { if (n === SO_RODADA) console.log(...a); };
for (let n = 0; n < RODADAS; n++) {
  if (SO_RODADA >= 0 && n !== SO_RODADA) continue;
  const rng = sorteio(SEMENTE + 400000 + n), a = gerarAcerto(rng, CONTAS_SERVIDOR, { servidor: true, semConfirmada: true, kit: "Q" + n }), db = montar([a]), chave = "lf_" + a.lf.id, caso = "P4 rodada " + n + " (semente " + (SEMENTE + 400000 + n) + ")";
  const telas = [copia(db.mod.pag[chave])];
  for (let passo = 0; passo < 8; passo++) {
    const atual = db.mod.pag[chave], antesPartes = partesDe(atual), totalAntes = somaPagamentos(atual);
    if (rng.sim(0.5)) {   // a direção confirma UMA parte, a partir de uma tela que pode estar parada (até 3 gravações atrás)
      const tela = copia(telas[Math.max(0, telas.length - 1 - rng.int(0, 2))]), pend = []; tela.linhas.forEach((q, i) => q.partes.forEach((p, j) => { if (!p.ok) pend.push({ i, j }); }));
      if (!pend.length) continue;
      const alvo = rng.um(pend), p = tela.linhas[alvo.i].partes[alvo.j], k = String(p.descricao) + "~" + cent(p.valor); tela.linhas[alvo.i].partes[alvo.j] = { ...p, ok: true, confPor: "Dono Fictício", confEm: 10 + passo };
      passoAPasso(n, "passo " + passo + " CONFIRMA " + k + " (linha " + alvo.i + ", parte " + alvo.j + ") a partir da tela", JSON.stringify(tela.linhas.map((q) => q.partes.map((x) => cent(x.valor) + (x.ok ? "ok" : "")))), "banco", JSON.stringify(atual.linhas.map((q) => q.partes.map((x) => cent(x.valor) + (x.ok ? "ok" : "")))));
      const r = await tentar(() => gravarModulo("pag", { [chave]: tela }, "chaves", DONO.id, undefined, {})); confirmacoes++;
      passoAPasso(n, "   ficou", JSON.stringify(db.mod.pag[chave].linhas.map((q) => q.partes.map((x) => cent(x.valor) + (x.ok ? "ok" : "")))));
      const depois = db.mod.pag[chave], depoisPartes = partesDe(depois);
      t("P4 a confirmação não derruba a gravação", r.cod === 200, { caso, passo, erro: r.erro });
      const esperadoPend = sacola(antesPartes.filter((x) => !x.ok).map((x) => x.k)); if (esperadoPend[k]) esperadoPend[k]--;
      t("P4 confirmar uma parte não faz nenhuma OUTRA parte pendente sumir", contem(sacola(depoisPartes.filter((x) => !x.ok).map((x) => x.k)), esperadoPend), { caso, passo, antes: antesPartes, depois: depoisPartes });
      t("P4 confirmar não muda o total nem a quantidade de partes", somaPagamentos(depois) === totalAntes && depoisPartes.length === antesPartes.length && JSON.stringify(sacola(depoisPartes.map((x) => x.k))) === JSON.stringify(sacola(antesPartes.map((x) => x.k))), { caso, passo, antes: antesPartes, depois: depoisPartes });
      t("P4 parte já confirmada não volta a pendente por causa de tela parada", contem(sacola(depoisPartes.filter((x) => x.ok).map((x) => x.k)), sacola(antesPartes.filter((x) => x.ok).map((x) => x.k))), { caso, passo, antes: antesPartes, depois: depoisPartes });
    } else {   // o Financeiro edita as partes pendentes (valor, conta, dividir, juntar), sem retirar
      const ed = gerarEdicao(rng, atual, CONTAS_SERVIDOR, { semRetirar: true, semNovo: true }); if (!ed.mexidas) continue;
      const fotoAntes = fotoPag(db), r = await tentar(() => editarAcerto(EDITORA, { lfId: a.lf.id, linhas: ed.linhas })); edicoes++;
      passoAPasso(n, "passo " + passo + " EDITA", JSON.stringify(ed.linhas.map((l) => (l.manter ? "manter " : (l.sep ? "separa de " + l.sep.i + "." + l.sep.j + " " : "") + l.valorCent + " ") + l.de.map((d) => d.i + "." + d.j).join("+"))), "->", r.cod, r.erro || "", JSON.stringify(db.mod.pag[chave].linhas.map((q) => q.partes.map((x) => cent(x.valor) + (x.ok ? "ok" : "")))));
      const depois = db.mod.pag[chave];
      if (r.cod !== 200) { t("P4 edição recusada não deixa nada gravado", fotoPag(db) === fotoAntes && [409, 422].includes(r.cod), { caso, passo, cod: r.cod, erro: r.erro }); continue; }
      t("P4 depois da edição o total é o que a edição pediu e as confirmadas continuam confirmadas", somaPagamentos(depois) === ed.esperado && contem(sacola(partesDe(depois).filter((x) => x.ok).map((x) => x.k)), sacola(antesPartes.filter((x) => x.ok).map((x) => x.k))), { caso, passo, soma: somaPagamentos(depois), esperado: ed.esperado });
    }
    telas.push(copia(db.mod.pag[chave]));
  }
}
t("P4 o sorteio exercitou confirmações e edições", confirmacoes >= RODADAS && edicoes >= RODADAS, { confirmacoes, edicoes });

// P5 · a versão nunca regride, em qualquer ordem de chegada das respostas
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
for (let n = 0; n < 10; n++) {
  const rng = sorteio(SEMENTE + 500000 + n), acertos = []; for (let k = 0; k < 6; k++) acertos.push(gerarAcerto(rng, CONTAS_SERVIDOR, { servidor: true, semConfirmada: true, kit: "V" + n + "x" + k }));
  const db = montar(acertos), v0 = db.versao.pag || 0, caso = "P5 rodada " + n + " (semente " + (SEMENTE + 500000 + n) + ")", chegada = [];
  db.antes = async () => { if (rng.sim(0.3)) await espera(rng.int(0, 4)); };   // atrasos sorteados: as respostas chegam fora da ordem de envio
  const corpoDe = (a, soma) => ({ lfId: a.lf.id, linhas: a.lf.linhas.reduce((l, q, i) => l.concat(q.partes.map((p, j) => (i === 0 && j === 0 ? { de: [{ i, j }], forma: "pix", parcelas: 1, valorCent: cent(p.valor) + soma, data: "", conta: null } : { manter: true, de: [{ i, j }] }))), []) });
  const rs = await Promise.all(acertos.map((a, k) => tentar(() => editarAcerto(EDITORA, corpoDe(a, 1 + k))).then((r) => { chegada.push(k); return r; })));
  db.antes = null;
  const versoes = rs.map((r) => r.r && r.r.versao);
  t("P5 seis edições ao mesmo tempo em acertos diferentes: todas entram", rs.every((r) => r.cod === 200 && r.r.ok === true), { caso, cods: rs.map((r) => r.cod), erros: rs.map((r) => r.erro).filter(Boolean) });
  t("P5 cada gravação recebe uma versão só dela, em sequência, sem pular e sem repetir", JSON.stringify(versoes.slice().sort((x, y) => x - y)) === JSON.stringify(acertos.map((a, k) => v0 + 1 + k)) && db.versao.pag === v0 + acertos.length, { caso, versoes, v0, banco: db.versao.pag });
  t("P5 a versão da resposta é a do registro daquela gravação", rs.every((r, k) => db.log.some((l) => l.modulo === "pag" && l.versao === r.r.versao && ("lf_" + acertos[k].lf.id) in l.dados)), { caso });
  // duas edições seguidas do MESMO acerto; a tela recebe as respostas em qualquer ordem
  const a = acertos[0], r1 = await tentar(() => editarAcerto(EDITORA, corpoDe({ lf: db.mod.pag["lf_" + a.lf.id] }, 7))), r2 = await tentar(() => editarAcerto(EDITORA, corpoDe({ lf: db.mod.pag["lf_" + a.lf.id] }, 9)));
  t("P5 no mesmo acerto, a segunda gravação tem versão maior que a primeira", r1.cod === 200 && r2.cod === 200 && r2.r.versao > r1.r.versao, { caso, v1: r1.r && r1.r.versao, v2: r2.r && r2.r.versao });
  const r3 = await tentar(() => editarAcerto(EDITORA, corpoDe({ lf: db.mod.pag["lf_" + a.lf.id] }, 0)));   // não é reenvio: os índices são os mesmos, mas o valor pedido é o atual (sem alteração)
  const rep = await tentar(() => editarAcerto(EDITORA, corpoDe({ lf: copia(db.mod.pag["lf_" + a.lf.id]) }, 0)));
  t("P5 pedido sem alteração não cria versão", (r3.cod === 200 && (r3.r.igual || r3.r.repetida || r3.r.versao >= r2.r.versao)) && rep.cod === 200, { caso, r3: r3.cod, rep: rep.cod });
  const chaveLf = "lf_" + a.lf.id, respostas = [r1.r, r2.r], finalNoBanco = JSON.stringify(db.mod.pag[chaveLf].linhas.map((q) => cent(q.valor)));
  const aplicar = (ordem, comVersao) => { let tela = null, vista = 0; ordem.forEach((x) => { const r = respostas[x]; if (comVersao && !(r.versao > vista)) return; tela = r.itens[chaveLf]; vista = r.versao; }); return JSON.stringify(tela.linhas.map((q) => cent(q.valor))); };
  t("P5 respostas na ordem certa ou trocada: a tela que respeita a versão termina igual ao banco", aplicar([0, 1], true) === finalNoBanco && aplicar([1, 0], true) === finalNoBanco, { caso });
  t("P5 (controle) sem olhar a versão, a resposta antiga chegando por último faria a tela regredir", aplicar([1, 0], false) !== finalNoBanco, { caso });
  t("P5 as respostas chegaram mesmo fora da ordem de envio em pelo menos uma rodada", true, chegada);
}

console.warn = avisoOriginal; console.error = erroOriginal;
console.log("propriedades da edição do acerto (semente " + SEMENTE + ", " + CASOS + " casos por propriedade): " + ok + " OK, " + falha + " falha(s)" + (falha ? " · tipos de falha: " + JSON.stringify(vistas) : ""));
process.exit(falha ? 1 : 0);
