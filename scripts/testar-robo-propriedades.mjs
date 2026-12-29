// Teste de PROPRIEDADE do robô de comprovantes · pago × devido (rodada DIR-20261220). Tudo em CENTAVOS, com gerador de semente fixa (reproduzível). Dados fictícios. Nada grava.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-robo-propriedades.mjs            (semente 20261220, 400 casos)
//      SEMENTE=123 CASOS=2000 node --import ./scripts/lib/alias-src.mjs scripts/testar-robo-propriedades.mjs
// Propriedades conferidas em TODO caso gerado:
//   P1 o plano não altera a entrada;
//   P2 por comprovante (transação): soma das partes confirmadas = total apropriado ≤ valor da transação; grupo todo confirmado = valor exato da transação;
//   P3 dinheiro confirmado no acerto nunca passa da soma das transações distintas (o mesmo comprovante ou o mesmo identificador de transação não conta duas vezes);
//   P4 o devido do pedido, a venda, a comissão e o desconto nunca mudam; nenhuma linha nasce ou some; nenhuma linha vira isenta ou desconto;
//   P5 excedente = pago − devido e saldo = devido − pago, nunca os dois; o sinal para a outra frente (encaminhar) acompanha: "credito" só com excedente, "saldo" só com saldo;
//   P6 reaplicar o mesmo plano não muda nada (idempotência); planejar de novo depois de aplicar não cria ação nova de dinheiro;
//   P7 reabrir e reaplicar não multiplica crédito: pago, devido e excedente ficam iguais aos da primeira vez; o valor informado original continua guardado uma vez só;
//   P8 parte pendente nunca some: só fica confirmada a parte que teve ação de confirmar; o acerto só fecha quando a regra da tela (lancamentoConferido) diz que fechou;
//   P9 dinheiro nunca recebe pendência de comprovante; brinde pendente segura o acerto; prestador nunca é confirmado pelo robô;
//   P10 juntar e desmembrar: as mesmas partes num comprovante só, ou cada uma com o seu, apropriam o MESMO total (o da transação); duas cópias da mesma transação não apropriam nada a mais.
const R = await import("@/apps/montagem/domain/robo-resolucao");
const { lancamentoConferido } = await import("@/apps/montagem/domain/atendimento-interno");
const SEMENTE = Number(process.env.SEMENTE) || 20261220, CASOS = Number(process.env.CASOS) || 400;
let estado = SEMENTE >>> 0;
const rnd = () => { estado = (estado + 0x6D2B79F5) >>> 0; let x = estado; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };   // mulberry32
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), um = (l) => l[int(0, l.length - 1)], chance = (p) => rnd() < p;
const cent = (v) => Math.round((Number(v) || 0) * 100), reais = (c) => c / 100;
let falhas = 0, conferidas = 0; const erros = [], cob = { acertos: 0, resolvidos: 0, confirmar: 0, agrupadas: 0, corrigir: 0, excedente: 0, saldo: 0, duplicidade: 0, prestador: 0, brinde: 0, dinheiro: 0, reabertos: 0 };   // cobertura: prova que o gerador exercitou cada caminho
const exige = (caso, prop, cond, extra) => { conferidas++; if (cond) return; falhas++; if (erros.length < 12) erros.push("  FALHA caso " + caso + " (semente " + SEMENTE + ") · " + prop + (extra !== undefined ? " -> " + JSON.stringify(extra).slice(0, 400) : "")); };

const cp = {
  destinos: [{ id: "d_forn", nome: "Fornecedor Delta", tipo: "FORNECEDOR", fornId: 21, ativo: true, chaveRef: "forn|Fornecedor Delta" }, { id: "d_prest", nome: "Zelador (portaria)", tipo: "PRESTADOR", fornId: 22, ativo: true, chaveRef: "prest|Zelador" }],
  chaves: { "forn|Fornecedor Delta": { nome: "Fornecedor Delta", grupo: "forn", banco: "Banco Fictício", chaveTipo: "TELEFONE", chave: "(00) 90000-0000", favorecido: "Dona Titular da Chave" }, "prest|Zelador": { nome: "Zelador", grupo: "prest", banco: "Banco Fictício", chaveTipo: "TELEFONE", chave: "(00) 91111-1111", favorecido: "Zelador Modelo dos Santos" } } };
const TIT = { "Fornecedor Delta": "Dona Titular da Chave", "Zelador (portaria)": "Zelador Modelo dos Santos" };
const comp = (arq) => ({ url: "/api/arquivo/" + arq, nome: arq });
const lei = (nome, valorCent, txid) => ({ leitura: { legivel: true, valor: reais(valorCent), data: "2026-12-10", modalidade: "pix", parcelas: 1, beneficiario: { nome, doc: "", banco: "Banco Fictício" }, banco_origem: "Banco Pagador", txid: txid || "", situacao: "aprovado" } });
const SENT = { venda: 123456.78, comissao: 4321.09, descontoTotal: 55.5, kit: "K-1" };   // o robô nunca pode tocar nisto

// ---------- gerador ----------
function gerar(n) {
  const lfs = {}, dps = {}, leituras = {}, trans = {};   // trans[arq] = {valorCent, txid}
  const nLf = int(1, 3); let seq = 0;
  const novoArq = (valorCent, nome, txid) => { const a = "an_c" + n + "x" + (++seq); leituras[a] = lei(nome, valorCent, txid || "tx" + n + "x" + seq); trans[a] = { valorCent, txid: leituras[a].leitura.txid }; return a; };
  for (let i = 0; i < nLf; i++) {
    const id = "C" + n + "L" + i, destino = chance(0.12) ? "Zelador (portaria)" : "Fornecedor Delta", linhas = [], tipo = um(["um", "um", "um", "grupo", "grupo", "repetido", "mesmoTx"]);
    const pag = (pid, valorCent, arq, extra) => ({ pid, data: "2026-12-10", tipo: "pagamento", forma: "pix", valor: reais(valorCent), isento: false, desconto: false, parcelas: 1, partes: [Object.assign({ ok: false, valor: reais(valorCent), descricao: destino, comprovante: arq ? comp(arq) : null }, chance(0.5) ? { destinoId: destino === "Fornecedor Delta" ? "d_forn" : "d_prest" } : {}, extra || {})] });
    if (tipo === "um") {
      const T = int(100, 400000), d = um([0, 0, 0, int(1, 900), -int(1, 900), int(901, 30000), -int(901, 30000)]), informado = Math.max(1, T + d), pid = "p" + id;
      linhas.push(pag(pid, informado, chance(0.08) ? "" : novoArq(T, TIT[destino])));
      if (chance(0.7)) dps["dp_" + pid] = { id: pid, pid, status: "direcionado", valor: reais(informado), aPagar: reais(chance(0.75) ? informado : T), divisoes: [{ valor: reais(informado), conta: "" }] };
    } else if (tipo === "grupo") {
      const k = int(2, 4), T = int(k * 100, 300000), cortes = []; let resto = T; for (let j = 0; j < k - 1; j++) { const c = int(1, Math.max(1, resto - (k - 1 - j))); cortes.push(c); resto -= c; } cortes.push(resto);
      const erro = chance(0.3) ? um([int(1, 500), -Math.min(cortes[0] - 1, int(1, 500))]) : 0, arq = novoArq(T, TIT[destino]);
      cortes.forEach((c, j) => linhas.push(pag("p" + id + j, j === 0 ? Math.max(1, c + erro) : c, arq)));
    } else if (tipo === "repetido" && i > 0) {   // o mesmo arquivo de outro acerto
      const outro = Object.keys(trans)[0]; linhas.push(pag("p" + id, outro ? trans[outro].valorCent : 5000, outro || novoArq(5000, TIT[destino])));
    } else {   // duas cópias (arquivos diferentes) da MESMA transação
      const T = int(100, 90000), tx = "txdup" + n + "x" + i; linhas.push(pag("p" + id + "a", T, novoArq(T, TIT[destino], tx))); linhas.push(pag("p" + id + "b", T, novoArq(T, TIT[destino], tx)));
    }
    if (chance(0.25)) { const v = int(100, 1000), est = um(["pendente", "isento", "ok"]); linhas.push(est === "isento" ? { tipo: "brinde", data: "2026-12-10", forma: "", valor: reais(v), isento: true, desconto: true, partes: [] } : { tipo: "brinde", data: "2026-12-10", forma: "", valor: reais(v), isento: false, partes: [{ ok: est === "ok", valor: reais(v), descricao: destino, comprovante: null }] }); }
    if (chance(0.25)) { const v = int(100, 50000); linhas.push({ pid: "pd" + id, data: "2026-12-10", tipo: "pagamento", forma: "dinheiro", valor: reais(v), isento: false, parcelas: 1, partes: [{ ok: chance(0.7), valor: reais(v), descricao: "Dinheiro", comprovante: null }] }); }
    lfs["lf_" + id] = Object.assign({ id, nome: "Revendedora " + id, numeroAcerto: n * 10 + i, linhas }, SENT, chance(0.4) ? { finalizado: true, finalizadoTs: 1000 + i } : {});
  }
  return { lfs, dps, leituras, trans };
}
const dpsDe = (dps, acoes) => { const o = {}; acoes.forEach((a) => { if (a.tipo === "corrigir_valor") { const d = Object.values(dps).find((x) => x.pid === a.pid); if (d) o[a.pid] = d; } }); return o; };
const arqDe = (p) => { const m = /\/api\/arquivo\/(.+)$/.exec((p && p.comprovante && p.comprovante.url) || ""); return m ? m[1] : ""; };
const aplicarTudo = (c, plano, agora) => { const lfs = {}, dps = Object.assign({}, c.dps); Object.keys(c.lfs).forEach((k) => { const a = plano.acertos.find((x) => x.lfKey === k); if (!a) { lfs[k] = c.lfs[k]; return; } const r = R.aplicarResolucao(c.lfs[k], dpsDe(c.dps, a.acoes), a.acoes, { agora }); lfs[k] = r.lf; Object.keys(r.dps).forEach((pid) => { dps["dp_" + pid] = r.dps[pid]; }); }); return { lfs, dps }; };
const confirmadoPorArq = (lfs, soRobo) => { const o = {}; Object.values(lfs).forEach((lf) => lf.linhas.forEach((l) => { if (l.tipo !== "pagamento" || l.forma === "dinheiro") return; (l.partes || []).forEach((p) => { const a = arqDe(p); if (a && p.ok && (!soRobo || p.confOrigem === "robo")) o[a] = (o[a] || 0) + cent(p.valor); }); })); return o; };

for (let n = 1; n <= CASOS; n++) {
  const c = gerar(n), antes = JSON.stringify(c), plano = R.planejarResolucao({ lfs: c.lfs, dps: c.dps, leituras: c.leituras, cp });
  exige(n, "P1 plano não altera a entrada", JSON.stringify(c) === antes);
  plano.acertos.forEach((a) => { cob.acertos++; if (a.resolve) cob.resolvidos++; a.acoes.forEach((x) => { if (x.tipo === "confirmar") { cob.confirmar++; if (x.agrupado) cob.agrupadas++; } if (x.tipo === "juntar") cob.agrupadas++; if (x.tipo === "corrigir_valor") { cob.corrigir++; if (x.excedenteCent > 0) cob.excedente++; if (x.saldoCent > 0) cob.saldo++; } }); a.pendencias.forEach((p) => { if (cob[p.grupo] !== undefined) cob[p.grupo]++; }); });
  const d1 = aplicarTudo(c, plano, 5000);
  exige(n, "P1 aplicar não altera a entrada", JSON.stringify(c) === antes);
  // P2 · por transação
  const porArq = confirmadoPorArq(d1.lfs);
  Object.keys(porArq).forEach((a) => exige(n, "P2 apropriado ≤ transação", porArq[a] <= c.trans[a].valorCent, { arq: a, apropriado: porArq[a], transacao: c.trans[a].valorCent }));
  plano.acertos.forEach((a) => { const g = {}; a.acoes.filter((x) => x.tipo === "confirmar" && x.agrupado).forEach((x) => { g[x.arq] = (g[x.arq] || 0) + x.valorCent; if (x.grupoTotalCent !== c.trans[x.arq].valorCent) exige(n, "P2 total do grupo = transação", false, x); }); Object.keys(g).forEach((q) => exige(n, "P2 soma dos rateios do grupo = transação", g[q] === c.trans[q].valorCent, { arq: q, soma: g[q], T: c.trans[q].valorCent })); });
  // P3 · dinheiro confirmado ≤ transações distintas
  const txVistos = {}; let teto = 0; Object.keys(porArq).forEach((a) => { const tx = c.trans[a].txid; if (!txVistos[tx]) { txVistos[tx] = 1; teto += c.trans[a].valorCent; } });
  exige(n, "P3 confirmado ≤ soma das transações distintas", Object.values(porArq).reduce((s, v) => s + v, 0) <= teto, { porArq, teto });
  const usoArq = {}; Object.values(c.lfs).forEach((lf) => { const vist = new Set(); lf.linhas.forEach((l) => (l.partes || []).forEach((p) => { const a = arqDe(p); if (a) vist.add(a); })); vist.forEach((a) => { usoArq[a] = (usoArq[a] || 0) + 1; }); });
  plano.acertos.forEach((a) => a.acoes.filter((x) => x.tipo === "confirmar" || x.tipo === "juntar").forEach((x) => exige(n, "P3 arquivo usado em dois acertos nunca é confirmado", usoArq[x.arq] === 1, x)));
  // P4 · devido, venda, comissão, desconto e a estrutura das linhas
  Object.keys(c.dps).forEach((k) => exige(n, "P4 o devido do pedido não muda", d1.dps[k].aPagar === c.dps[k].aPagar, { antes: c.dps[k].aPagar, depois: d1.dps[k].aPagar }));
  Object.keys(c.lfs).forEach((k) => { const a = c.lfs[k], b = d1.lfs[k];
    exige(n, "P4 venda, comissão e desconto intocados", Object.keys(SENT).every((s) => b[s] === a[s]));
    // a junção de um Pix dividido é a ÚNICA coisa que tira linha: o esperado é o lançamento original com essas linhas somadas na principal
    const juntas = ((plano.acertos.find((x) => x.lfKey === k) || {}).acoes || []).filter((x) => x.tipo === "juntar"), a2 = JSON.parse(JSON.stringify(a)), sai = new Set(), jc = new Set();
    juntas.forEach((x) => { const alvo = a2.linhas[x.partes[0].linha]; alvo.valor = reais(x.valorCent); alvo.partes[0].valor = reais(x.valorCent); jc.add(alvo.pid); x.partes.slice(1).forEach((q) => sai.add(q.linha)); });
    const idx = a.linhas.map((_, i) => i).filter((i) => !sai.has(i)); a2.linhas = idx.map((i) => a2.linhas[i]);
    exige(n, "P4 nenhuma linha nasce, some (fora a junção), vira isenta ou desconto", b.linhas.length === a2.linhas.length && b.linhas.every((l, i) => l.tipo === a2.linhas[i].tipo && !!l.isento === !!a2.linhas[i].isento && !!l.desconto === !!a2.linhas[i].desconto && (l.partes || []).length === (a2.linhas[i].partes || []).length));
    if (juntas.length) exige(n, "P10 juntar não cria nem some dinheiro", juntas.every((x) => x.partes.reduce((s, q) => s + q.valorCent, 0) === x.valorCent && x.valorCent === c.trans[x.arq].valorCent), juntas);
    // P8 · parte pendente nunca some
    const pl = plano.acertos.find((x) => x.lfKey === k), conf = new Set(((pl && pl.acoes) || []).filter((x) => x.tipo === "confirmar").map((x) => x.linha + ":" + x.parte));
    b.linhas.forEach((l, i) => (l.partes || []).forEach((p, j) => { const era = !!a2.linhas[i].partes[j].ok; exige(n, "P8 só confirma a parte que teve ação de confirmar", era ? p.ok === true : p.ok === (conf.has(idx[i] + ":" + j) || jc.has(a2.linhas[i].pid)), { linha: i, parte: j, era, ficou: p.ok }); }));
    exige(n, "P8 o acerto só fecha quando a regra da tela diz que fechou", !!b.conferido === (!!(pl && pl.resolve)) && (!b.conferido || lancamentoConferido(b.linhas)), { conferido: b.conferido, tela: lancamentoConferido(b.linhas), resolve: pl && pl.resolve });
    if (b.conferido) exige(n, "P8 acerto fechado pelo robô tem a data de agora e a autoria do robô", b.finalizadoTs === 5000 && b.finalizado === true && b.ia.origem === "ia" && (!a.finalizado || b.ia.finalizadoTsAntes === a.finalizadoTs));
    // P9
    if (pl) { pl.pendencias.forEach((p) => { const l = a.linhas[p.linha]; if (l && l.forma === "dinheiro") exige(n, "P9 dinheiro nunca pede comprovante", p.grupo === "dinheiro", p); });
      if (a.linhas.some((l) => l.tipo === "brinde" && !l.isento && (l.partes || []).some((p) => !p.ok))) exige(n, "P9 brinde pendente segura o acerto", pl.resolve === false && pl.pendencias.some((p) => p.grupo === "brinde"));
      pl.acoes.forEach((x) => { if (x.tipo === "confirmar" || x.tipo === "corrigir_valor") exige(n, "P9 prestador nunca é confirmado nem corrigido pelo robô", x.destinoTipo !== "PRESTADOR" && a.linhas[x.linha].partes[0].descricao !== "Zelador (portaria)", x); }); }
  });
  // P5 · excedente e saldo
  plano.acertos.forEach((a) => a.acoes.filter((x) => x.tipo === "corrigir_valor").forEach((x) => {
    exige(n, "P5 a correção leva o pago ao valor da transação", x.paraCent === c.trans[x.arq].valorCent && x.difCent === x.paraCent - x.deCent, x);
    if (x.devidoCent != null) { exige(n, "P5 excedente = pago − devido; saldo = devido − pago; nunca os dois", x.excedenteCent === Math.max(0, x.pagoCent - x.devidoCent) && x.saldoCent === Math.max(0, x.devidoCent - x.pagoCent) && !(x.excedenteCent > 0 && x.saldoCent > 0), x);
      exige(n, "P5 sinal para a outra frente acompanha", (x.encaminhar || []).includes("credito") === (x.excedenteCent > 0) && (x.encaminhar || []).includes("saldo") === (x.saldoCent > 0), x); }
    else exige(n, "P5 sem devido conhecido não há sinal de crédito nem de saldo", !(x.encaminhar || []).includes("credito") && !(x.encaminhar || []).includes("saldo"), x); }));
  // P6 · idempotência
  let igual = true; Object.keys(c.lfs).forEach((k) => { const a = plano.acertos.find((x) => x.lfKey === k); if (!a) return; const r2 = R.aplicarResolucao(d1.lfs[k], dpsDe(d1.dps, a.acoes), a.acoes, { agora: 6000 }); if (r2.feitas.length || JSON.stringify(r2.lf) !== JSON.stringify(d1.lfs[k]) || Object.keys(r2.dps).length) igual = false; });
  exige(n, "P6 reaplicar o mesmo plano não muda nada", igual);
  const plano2 = R.planejarResolucao({ lfs: d1.lfs, dps: d1.dps, leituras: c.leituras, cp }), d2 = aplicarTudo({ lfs: d1.lfs, dps: d1.dps }, plano2, 7000);
  exige(n, "P6 planejar de novo depois de aplicar não cria correção nem confirmação nova", plano2.acertos.every((a) => !a.acoes.some((x) => x.tipo === "corrigir_valor" || x.tipo === "confirmar")), plano2.acertos.map((a) => a.acoes.map((x) => x.tipo)));
  exige(n, "P6 o dinheiro confirmado não cresce na segunda passada", JSON.stringify(confirmadoPorArq(d2.lfs)) === JSON.stringify(porArq));
  // P7 · reabrir e reaplicar
  const reab = JSON.parse(JSON.stringify(d1)); Object.values(reab.lfs).forEach((lf) => { if (!lf.conferido) return; lf.conferido = false; lf.linhas.forEach((l) => (l.partes || []).forEach((p) => { if (p.confOrigem === "robo") { p.ok = false; delete p.confPor; delete p.confEm; delete p.confOrigem; } })); });
  const plano3 = R.planejarResolucao({ lfs: reab.lfs, dps: reab.dps, leituras: c.leituras, cp }), d3 = aplicarTudo(reab, plano3, 8000);
  Object.keys(c.lfs).forEach((k) => { if (!d1.lfs[k].conferido) return; cob.reabertos++; const a = d1.lfs[k], b = d3.lfs[k];
    exige(n, "P7 reabrir e reaplicar fecha de novo com os MESMOS valores pagos", b.conferido === true && b.linhas.every((l, i) => cent(l.valor) === cent(a.linhas[i].valor) && (l.partes || []).every((p, j) => cent(p.valor) === cent(a.linhas[i].partes[j].valor) && p.ok === a.linhas[i].partes[j].ok)), { k });
    exige(n, "P7 o valor informado original continua guardado uma vez só (a correção não se repete)", b.linhas.every((l, i) => (!l.corr && !a.linhas[i].corr) || (l.corr.orig === a.linhas[i].corr.orig && l.corr.hist.length === a.linhas[i].corr.hist.length)));
    exige(n, "P7 a data de finalização é a da última vez e a anterior fica guardada", b.finalizadoTs === 8000 && b.ia.finalizadoTsAntes === 5000); });
  Object.keys(c.dps).forEach((k) => exige(n, "P7 devido e pago do pedido iguais depois de reabrir (crédito não multiplica)", d3.dps[k].aPagar === c.dps[k].aPagar && cent(d3.dps[k].valor) === cent(d1.dps[k].valor) && Math.max(0, cent(d3.dps[k].valor) - cent(d3.dps[k].aPagar)) === Math.max(0, cent(d1.dps[k].valor) - cent(d1.dps[k].aPagar))));
  exige(n, "P7 o dinheiro confirmado depois de reabrir é o mesmo", JSON.stringify(confirmadoPorArq(d3.lfs)) === JSON.stringify(porArq));
}

// P10 · juntar e desmembrar (casos próprios, mesma semente)
for (let n = 1; n <= Math.max(50, Math.floor(CASOS / 4)); n++) {
  const k = int(2, 5), partes = []; for (let j = 0; j < k; j++) partes.push(int(1, 80000)); const T = partes.reduce((s, v) => s + v, 0), tit = TIT["Fornecedor Delta"];
  const linhas = (arqs) => partes.map((v, j) => ({ pid: "pj" + n + "x" + j, data: "2026-12-10", tipo: "pagamento", forma: "pix", valor: reais(v), isento: false, parcelas: 1, partes: [{ ok: false, valor: reais(v), descricao: "Fornecedor Delta", comprovante: comp(arqs[j]) }] }));
  const roda = (arqs, leituras) => { const lfs = { lf_J: { id: "J", nome: "Revendedora J", numeroAcerto: 1, linhas: linhas(arqs) } }, pl = R.planejarResolucao({ lfs, dps: {}, leituras, cp }).acertos[0], r = R.aplicarResolucao(lfs.lf_J, {}, pl.acoes, { agora: 1 }); return { pl, total: r.lf.linhas.reduce((s, l) => s + (l.partes[0].ok ? cent(l.partes[0].valor) : 0), 0), conferido: !!r.lf.conferido }; };
  const junto = roda(partes.map(() => "an_jun" + n), { ["an_jun" + n]: lei(tit, T, "txj" + n) });
  const sepL = {}; partes.forEach((v, j) => { sepL["an_sep" + n + "x" + j] = lei(tit, v, "txs" + n + "x" + j); }); const separado = roda(partes.map((v, j) => "an_sep" + n + "x" + j), sepL);
  const volta = roda(partes.map(() => "an_jun" + n), { ["an_jun" + n]: lei(tit, T, "txj" + n) });
  exige("J" + n, "P10 juntar: todas as partes confirmam e a soma é a transação", junto.conferido && junto.total === T, { total: junto.total, T });
  exige("J" + n, "P10 desmembrar: cada parte com o seu comprovante apropria o mesmo total", separado.conferido && separado.total === T, { total: separado.total, T });
  exige("J" + n, "P10 juntar de novo restaura a composição, sem dinheiro a mais", volta.total === junto.total && volta.pl.acoes.length === junto.pl.acoes.length);
  const copL = {}; partes.forEach((v, j) => { copL["an_cop" + n + "x" + j] = lei(tit, T, "txj" + n); }); const copias = roda(partes.map((v, j) => "an_cop" + n + "x" + j), copL);
  exige("J" + n, "P10 cópias da mesma transação, somando o valor dela: um Pix só, apropriado UMA vez (junta)", copias.total === T && copias.conferido && copias.pl.acoes[0].tipo === "juntar", { total: copias.total, T });
  const falta = roda(partes.map(() => "an_fal" + n), { ["an_fal" + n]: lei(tit, T - 1, "txf" + n) });
  exige("J" + n, "P10 grupo com 1 centavo de diferença não confirma nada (sem tolerância)", falta.total === 0 && !falta.conferido, { total: falta.total });
}

const minimo = { resolvidos: 40, confirmar: 80, agrupadas: 30, corrigir: 30, excedente: 8, saldo: 8, duplicidade: 20, prestador: 10, brinde: 15, dinheiro: 10, reabertos: 40 };
if (CASOS >= 400) Object.keys(minimo).forEach((k) => exige("cobertura", "o gerador exercitou \"" + k + "\" pelo menos " + minimo[k] + " vezes", cob[k] >= minimo[k], cob));
erros.forEach((e) => console.log(e));
console.log("cobertura: " + JSON.stringify(cob));
console.log(falhas ? "FALHOU: " + falhas + " de " + conferidas + " verificações (semente " + SEMENTE + ", " + CASOS + " casos)" : "robô · propriedades pago × devido: " + conferidas + " verificações OK, 0 falha(s) (semente " + SEMENTE + ", " + CASOS + " casos)");
process.exit(falhas ? 1 : 0);
