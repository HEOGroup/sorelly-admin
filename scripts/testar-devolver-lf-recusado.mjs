// TESTE: a linha do lançamento (lf_) volta junto com o pedido (dp_) que a gravação recusou (20/12/2026, rodada DIRECIONAR, pedido P4).
// Peça pura: src/server/devolver-lf-recusado.js, devolverLfDosRecusados(guardado, novo, chavesDp). Vale para as duas travas (conta elegível e saldo do fornecedor).
// O teste roda a trava de verdade da conta elegível (pixNovosInelegiveis, pura) e depois a peça, como a gravação vai fazer. Dado FICTÍCIO. Sem banco, sem rede.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-devolver-lf-recusado.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path"; import { fileURLToPath } from "node:url";
delete process.env.SIMULACAO_ACERTOS;
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), jiti = createJiti(import.meta.url, { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { pixNovosInelegiveis } = await jiti.import("@/server/trava-elegibilidade-pix");
const { mapaNumerarios } = await jiti.import("@/apps/montagem/domain/elegibilidade-pix");
let peca = {}; try { peca = await jiti.import("@/server/devolver-lf-recusado"); } catch (e) { peca = {}; }
const devolverLfDosRecusados = peca.devolverLfDosRecusados || (() => null);
let ok = 0, falhou = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  ok      " + n); } else { falhou++; console.log("  FALHOU  " + n + (x !== undefined ? " -> " + JSON.stringify(x) : "")); } };
const copia = (v) => JSON.parse(JSON.stringify(v));
const calado = (fn) => { const w = console.warn; console.warn = () => {}; try { return fn(); } finally { console.warn = w; } };

// ── cadastro fictício: uma conta boa no CNPJ 34 e uma Conta Garantida (não recebe Pix novo) no CNPJ 59
const CH = (i) => "9b9b9b9b-1111-4222-8333-abcdefabcd" + String(10 + i);
const S = { cp: { destinos: [{ id: "d34", nome: "CNPJ 34 · Loja Teste", tipo: "CNPJ", ativo: true, cnpjId: "34" }, { id: "d59", nome: "CNPJ 59 · Outra Loja", tipo: "CNPJ", ativo: true, cnpjId: "59" }], chaves: {} }, ff: { personas: [], contasBanc: [], prest: [] }, pr: {},
  px: { contas: ["b34", "g59"].map((id, i) => ({ id: "PIX " + id, caixaId: id, chave: CH(i), ativa: true })) },
  saldosContas: { blocos: [{ id: "34" }, { id: "59" }], contas: [{ id: "b34", nome: "Banco Teste 34", tipo: "PJ", bloco: "34", numerario: "PB3" }, { id: "g59", nome: "Banco Sul Conta Garantida", tipo: "PJ", bloco: "59", numerario: "PG5" }] } };
const NUMS = mapaNumerarios({ linhas: ["PB3", "PG5"].map((c) => ({ cod: c, pdv: "Sim", situacao: "Ativo" })) });
const BOA = "Banco Teste 34", GAR = "Banco Sul Conta Garantida";
const comp = { nome: "c.jpg", url: "/api/arquivo/ar_c.jpg" }, comp2 = { nome: "novo.jpg", url: "/api/arquivo/ar_novo.jpg" };
const parteSem = (v, c) => ({ descricao: "", valor: v, comprovante: c || null, ok: false });
const parteCom = (v, d, conta, contaId, c) => ({ descricao: (d === "d59" ? "CNPJ 59 · Outra Loja" : "CNPJ 34 · Loja Teste") + " · " + conta, valor: v, comprovante: c || null, ok: false, destinoId: d, contaId, contaOrigem: "sc", pix: { chave: "chave-de-teste", banco: "Banco" } });
const linha = (pid, v, partes, enviada) => ({ tipo: "pagamento", forma: "pix", pid, valor: v, isento: false, enviada: !!enviada, partes });
const ped = (id, pid, v) => ({ id, origem: "rep", kitId: "K1", pid, status: "fila", forma: "pix", valor: v, divisoes: [], pagos: [] });
const dirRep = (id, pid, v, d, conta) => Object.assign(ped(id, pid, v), { status: "direcionado", divisoes: [{ destinoId: d, conta, valor: v, via: "pix" }] });
const guardadoRep = () => ({ dp_r1: ped("r1", "p1", 300), dp_r2: ped("r2", "p2", 200), lf_LFR_PK1: { id: "LFR_PK1", origem: "rep", pedidoRep: "K1", finalizado: false, conferido: false, linhas: [linha("p1", 300, [parteSem(300, comp)]), linha("p2", 200, [parteSem(200)])] } });
const lfCom = (g, trocas) => { const l = copia(g.lf_LFR_PK1); Object.keys(trocas).forEach((pid) => { const i = l.linhas.findIndex((q) => q.pid === pid); l.linhas[i] = Object.assign({}, l.linhas[i], { enviada: true, partes: [trocas[pid]] }); }); return l; };
// a gravação, como o servidor faz: junta o que chegou por cima do guardado, roda a trava de verdade e depois a peça com as chaves dos pedidos recusados
const gravar = (guardado, chegou) => { const novo = Object.assign({}, guardado, copia(chegou)), chaves = Object.keys(chegou);
  const fora = calado(() => pixNovosInelegiveis(S, guardado, novo, chaves, NUMS)), recusados = fora.map((x) => x.k);
  const lfs = calado(() => devolverLfDosRecusados(guardado, novo, recusados));
  return { novo, recusados, lfs }; };

console.log("\n1. Pedido da representante recusado: a linha dele volta junto");
{ const g = guardadoRep(), antesG = JSON.stringify(g);
  { const chegou = { dp_r1: dirRep("r1", "p1", 300, "d59", GAR), lf_LFR_PK1: lfCom(g, { p1: parteCom(300, "d59", GAR, "g59", comp) }) }, novoA = Object.assign({}, g, copia(chegou));
    calado(() => pixNovosInelegiveis(S, g, novoA, Object.keys(chegou), NUMS));
    t("ANTES (só a trava, sem a peça): o pedido volta à fila mas a linha fica com a conta recusada, visível para a representante (defeito)", novoA.dp_r1.status === "fila" && novoA.lf_LFR_PK1.linhas[0].enviada === true && /Garantida/.test(novoA.lf_LFR_PK1.linhas[0].partes[0].descricao) && !!novoA.lf_LFR_PK1.linhas[0].partes[0].pix, novoA.lf_LFR_PK1.linhas[0]); }
  const r = gravar(g, { dp_r1: dirRep("r1", "p1", 300, "d59", GAR), lf_LFR_PK1: lfCom(g, { p1: parteCom(300, "d59", GAR, "g59", comp) }) });
  const l1 = r.novo.lf_LFR_PK1.linhas[0];
  t("a trava de verdade recusa a Conta Garantida e o pedido volta à fila", r.recusados.length === 1 && r.recusados[0] === "dp_r1" && r.novo.dp_r1.status === "fila", r.recusados);
  t("a linha do lançamento não fica com a conta recusada (texto, identidade, instrução e enviada)", l1.enviada === false && l1.partes.length === 1 && l1.partes[0].descricao === "" && !l1.partes[0].destinoId && !l1.partes[0].contaId && !l1.partes[0].pix, l1);
  t("o comprovante que já estava na linha continua", !!l1.partes[0].comprovante && l1.partes[0].comprovante.nome === "c.jpg", l1.partes[0]);
  t("a peça devolve a chave do lançamento ajustado (para a tela receber de volta)", JSON.stringify(r.lfs) === JSON.stringify(["lf_LFR_PK1"]), r.lfs);
  t("a linha do outro pedido do acerto não muda", JSON.stringify(r.novo.lf_LFR_PK1.linhas[1]) === JSON.stringify(g.lf_LFR_PK1.linhas[1]));
  t("o guardado não é alterado pela peça", JSON.stringify(g) === antesG);
  const foto = JSON.stringify(r.novo), de2 = calado(() => devolverLfDosRecusados(g, r.novo, r.recusados));
  t("idempotente: chamar de novo não muda nada e não devolve chave", JSON.stringify(r.novo) === foto && Array.isArray(de2) && de2.length === 0, de2);
}

console.log("\n2. Dois pedidos do mesmo acerto na mesma gravação: só a linha do recusado volta");
{ const g = guardadoRep();
  const r = gravar(g, { dp_r1: dirRep("r1", "p1", 300, "d34", BOA), dp_r2: dirRep("r2", "p2", 200, "d59", GAR), lf_LFR_PK1: lfCom(g, { p1: parteCom(300, "d34", BOA, "b34", comp), p2: parteCom(200, "d59", GAR, "g59") }) });
  const ls = r.novo.lf_LFR_PK1.linhas;
  t("o pedido aceito fica direcionado e a linha dele continua com a conta", r.novo.dp_r1.status === "direcionado" && ls[0].enviada === true && /Banco Teste 34/.test(ls[0].partes[0].descricao) && ls[0].partes[0].contaId === "b34", ls[0]);
  t("só a linha do pedido recusado volta", r.novo.dp_r2.status === "fila" && ls[1].enviada === false && ls[1].partes[0].descricao === "" && !ls[1].partes[0].pix, ls[1]);
}

console.log("\n3. O que a peça NÃO toca");
{ let g = guardadoRep();
  let r = gravar(g, { dp_r1: dirRep("r1", "p1", 300, "d34", BOA), lf_LFR_PK1: lfCom(g, { p1: parteCom(300, "d34", BOA, "b34", comp) }) });
  t("conta válida: nada recusado, nada devolvido, linha com a conta", r.recusados.length === 0 && r.lfs.length === 0 && r.novo.lf_LFR_PK1.linhas[0].partes[0].contaId === "b34", [r.recusados, r.lfs]);
  g = guardadoRep();
  r = gravar(g, { dp_r1: dirRep("r1", "p1", 300, "d59", GAR), lf_LFR_PK1: Object.assign(copia(g.lf_LFR_PK1), { obsTeste: "outra mudança" }) });
  t("lançamento que veio sem a conta recusada não é desfeito (a outra mudança da gravação segue)", r.novo.dp_r1.status === "fila" && r.novo.lf_LFR_PK1.obsTeste === "outra mudança" && r.lfs.length === 0, r.lfs);
  g = guardadoRep();
  r = gravar(g, { dp_r1: dirRep("r1", "p1", 300, "d59", GAR) });
  t("só o pedido na gravação: o lançamento guardado fica o mesmo objeto, sem cópia", r.novo.lf_LFR_PK1 === g.lf_LFR_PK1 && r.lfs.length === 0);
  // parte conciliada ou confirmada trazida pela gravação: não é conta nova esperando
  g = guardadoRep();
  for (const marca of [{ conc: { origem: "conciliação", em: 7 } }, { ok: true, confPor: "Direcao", confEm: 1 }, { extrato: true }, { lote: "L1" }, { verificacaoBancaria: { em: 1 } }]) {
    const novo = Object.assign({}, g, { dp_r1: g.dp_r1, lf_LFR_PK1: lfCom(g, { p1: Object.assign(parteCom(300, "d59", GAR, "g59", comp), marca) }) }), foto = JSON.stringify(novo.lf_LFR_PK1);
    const de = devolverLfDosRecusados(g, novo, ["dp_r1"]);
    t("parte com " + Object.keys(marca)[0] + " na gravação: a linha não é tocada", de.length === 0 && JSON.stringify(novo.lf_LFR_PK1) === foto, de);
  }
  // linha de venda, de desconto e isenta com o mesmo código: nunca
  g = guardadoRep(); g.lf_LFR_PK1.linhas.push({ tipo: "venda", pid: "p1", valor: 900, partes: [parteSem(900)] }, { tipo: "pagamento", forma: "desconto", pid: "p1", valor: 8, partes: [parteSem(8)] }, { tipo: "pagamento", forma: "pix", pid: "p1", valor: 5, isento: true, partes: [parteSem(5)] });
  { const veio = copia(g.lf_LFR_PK1); [2, 3, 4].forEach((i) => { veio.linhas[i].partes = [parteCom(veio.linhas[i].valor, "d59", GAR, "g59")]; veio.linhas[i].enviada = true; });
    const novo = Object.assign({}, g, { lf_LFR_PK1: veio }), foto = JSON.stringify(veio), de = devolverLfDosRecusados(g, novo, ["dp_r1"]);
    t("linha de venda, de desconto e isenta: nunca são tocadas", de.length === 0 && JSON.stringify(novo.lf_LFR_PK1) === foto, de); }
  // pedido que NÃO voltou (continua com o direcionamento novo): a chave veio na lista por engano, nada é devolvido
  g = guardadoRep();
  { const novo = Object.assign({}, g, { dp_r1: dirRep("r1", "p1", 300, "d34", BOA), lf_LFR_PK1: lfCom(g, { p1: parteCom(300, "d34", BOA, "b34", comp) }) }), foto = JSON.stringify(novo);
    const de = devolverLfDosRecusados(g, novo, ["dp_r1"]);
    t("pedido que continua direcionado (não foi recusado): nada é devolvido", de.length === 0 && JSON.stringify(novo) === foto, de); }
  // lançamento de OUTRO acerto com o mesmo código de pagamento: não é deste pedido
  g = guardadoRep(); g.lf_LFR_PK2 = { id: "LFR_PK2", origem: "rep", pedidoRep: "K2", linhas: [linha("p1", 300, [parteSem(300)])] };
  { const outro = copia(g.lf_LFR_PK2); outro.linhas[0] = Object.assign({}, outro.linhas[0], { enviada: true, partes: [parteCom(300, "d59", GAR, "g59")] });
    const novo = Object.assign({}, g, { lf_LFR_PK2: outro }), de = devolverLfDosRecusados(g, novo, ["dp_r1"]);
    t("lançamento de outro acerto não é tocado", de.length === 0 && novo.lf_LFR_PK2.linhas[0].partes[0].contaId === "g59", de); }
  t("lista vazia, chave que não é dp_ e entrada estranha: nada acontece e nada quebra", devolverLfDosRecusados(g, Object.assign({}, g), []).length === 0 && devolverLfDosRecusados(g, Object.assign({}, g), ["lf_LFR_PK1", null, 7, "dp_nao_existe"]).length === 0 && devolverLfDosRecusados(null, null, ["dp_r1"]).length === 0 && devolverLfDosRecusados(g, Object.assign({}, g), null).length === 0);
}

console.log("\n4. Comprovante nunca se perde");
{ // a mesma gravação trouxe a conta recusada E um comprovante novo, numa linha guardada sem comprovante
  let g = guardadoRep();
  let r = gravar(g, { dp_r2: dirRep("r2", "p2", 200, "d59", GAR), lf_LFR_PK1: lfCom(g, { p2: parteCom(200, "d59", GAR, "g59", comp2) }) });
  let l2 = r.novo.lf_LFR_PK1.linhas[1];
  t("linha guardada sem comprovante: volta sem a conta e FICA com o comprovante que veio na gravação", l2.partes[0].descricao === "" && !l2.partes[0].pix && !!l2.partes[0].comprovante && l2.partes[0].comprovante.nome === "novo.jpg", l2);
  // linha guardada já tinha comprovante e a gravação trouxe outro, em duas partes
  g = guardadoRep();
  { const veio = copia(g.lf_LFR_PK1); veio.linhas[0] = Object.assign({}, veio.linhas[0], { enviada: true, partes: [parteCom(200, "d59", GAR, "g59", comp), parteCom(100, "d59", GAR, "g59", comp2)] });
    r = gravar(g, { dp_r1: dirRep("r1", "p1", 300, "d59", GAR), lf_LFR_PK1: veio }); }
  const l1 = r.novo.lf_LFR_PK1.linhas[0], todos = [].concat.apply([], l1.partes.map((z) => [z.comprovante].concat(z.extras || []))).filter(Boolean).map((c) => c.nome).sort();
  t("linha guardada com comprovante e gravação com dois: os dois ficam (o novo vai para os anexos extras)", l1.partes.length === 1 && l1.partes[0].descricao === "" && JSON.stringify(todos) === JSON.stringify(["c.jpg", "novo.jpg"]), l1);
  t("o valor da linha continua inteiro", l1.valor === 300 && l1.partes[0].valor === 300);
  // pedido e lançamento novos na mesma gravação (nada guardado)
  r = gravar({}, { dp_r9: Object.assign(dirRep("r9", "p9", 300, "d59", GAR), { kitId: "K9" }), lf_LFR_PK9: { id: "LFR_PK9", origem: "rep", pedidoRep: "K9", obs: "fica", linhas: [linha("p9", 300, [parteCom(200, "d59", GAR, "g59", comp), parteCom(100, "d59", GAR, "g59", comp2)], true)] } });
  const p9 = r.novo.dp_r9, lf9 = r.novo.lf_LFR_PK9, l9 = lf9 && lf9.linhas[0];
  t("pedido e lançamento novos: o pedido entra na fila e o lançamento NÃO é apagado", !!p9 && p9.status === "fila" && !!lf9 && lf9.obs === "fica" && lf9.linhas.length === 1, [p9 && p9.status, !!lf9]);
  t("pedido e lançamento novos: a linha entra sem a conta e sem a instrução, com os dois comprovantes", !!l9 && l9.enviada === false && l9.partes.length === 1 && l9.partes[0].descricao === "" && !l9.partes[0].pix && !l9.partes[0].destinoId && l9.partes[0].comprovante.nome === "c.jpg" && (l9.partes[0].extras || []).length === 1 && l9.partes[0].extras[0].nome === "novo.jpg", l9);
}

console.log("\n5. Atendimento interno (sem código de pagamento: a linha é a posição guardada no pedido)");
{ const g = { dp_PII1: { id: "PII1", origem: "interno", internoId: "I1", linhas: [0], partes: [{ forma: "pix", valor: 300 }], status: "fila", forma: "pix", valor: 300, divisoes: [], pagos: [] },
    lf_LFI1: { id: "LFI1", internoId: "I1", nome: "Cliente Ficticia", finalizado: false, conferido: false, linhas: [{ tipo: "pagamento", forma: "pix", valor: 300, isento: false, partes: [parteSem(300)] }, { tipo: "pagamento", forma: "dinheiro", valor: 50, isento: false, partes: [{ descricao: "Dinheiro", valor: 50, comprovante: null, ok: false }] }] } };
  const l = copia(g.lf_LFI1); l.linhas[0] = Object.assign({}, l.linhas[0], { enviada: true, auto: "Direcionar · Teste", partes: [parteCom(300, "d59", GAR, "g59")] }); l.linhas[1] = Object.assign({}, l.linhas[1], { obsTeste: "mudou" });
  const r = gravar(g, { dp_PII1: Object.assign(copia(g.dp_PII1), { status: "direcionado", divisoes: [{ destinoId: "d59", conta: GAR, valor: 300, via: "pix", parte: "pix#0" }] }), lf_LFI1: l });
  const ls = r.novo.lf_LFI1.linhas;
  t("o pedido volta à fila e a linha dele volta sem a conta (como estava guardada)", r.novo.dp_PII1.status === "fila" && !ls[0].enviada && ls[0].partes[0].descricao === "" && !ls[0].auto, ls[0]);
  t("a outra linha do mesmo lançamento não é desfeita", ls[1].obsTeste === "mudou" && ls[1].partes[0].descricao === "Dinheiro", ls[1]);
}

console.log("\n6. Troca para conta recusada em pedido que já estava direcionado (as duas formas de devolver das travas)");
{ // guardado: pedido direcionado para a conta boa e linha confirmada. A gravação troca para a Conta Garantida: a trava devolve o pedido ao guardado.
  const g = guardadoRep(); g.dp_r1 = dirRep("r1", "p1", 300, "d34", BOA); g.lf_LFR_PK1.linhas[0] = linha("p1", 300, [Object.assign(parteCom(300, "d34", BOA, "b34", comp), { ok: true, confPor: "Direcao", confEm: 1 })], true);
  const guard = JSON.stringify(g.lf_LFR_PK1.linhas[0]);
  const r = gravar(g, { dp_r1: dirRep("r1", "p1", 300, "d59", GAR), lf_LFR_PK1: lfCom(g, { p1: parteCom(300, "d59", GAR, "g59", comp) }) });
  t("o pedido fica como estava guardado (direcionado para a conta boa)", r.novo.dp_r1.status === "direcionado" && r.novo.dp_r1.divisoes[0].conta === BOA, r.novo.dp_r1.divisoes);
  t("a linha fica como estava guardada: conta boa e confirmação intactas", JSON.stringify(r.novo.lf_LFR_PK1.linhas[0]) === guard && r.lfs.length === 1, r.novo.lf_LFR_PK1.linhas[0]);
  // a trava de saldo devolve do mesmo jeito (guardado, ou fila sem destino quando o pedido é novo): a peça só precisa das chaves
  const g2 = guardadoRep(), novo2 = Object.assign({}, g2, { dp_r1: g2.dp_r1, lf_LFR_PK1: lfCom(g2, { p1: parteCom(300, "d59", GAR, "g59", comp) }) });
  const de2 = devolverLfDosRecusados(g2, novo2, ["dp_r1", "dp_r1"]);
  t("pedido devolvido por outra trava (só a chave chega): a linha volta e a chave sai uma vez só", JSON.stringify(de2) === JSON.stringify(["lf_LFR_PK1"]) && novo2.lf_LFR_PK1.linhas[0].partes[0].descricao === "" && novo2.lf_LFR_PK1.linhas[0].partes[0].comprovante.nome === "c.jpg", de2);
}

console.log("\n7. Erro em um lançamento não derruba a gravação");
{ const g = guardadoRep(); g.lf_LFR_PK1b = { id: "LFR_PK1", origem: "rep", linhas: [linha("p1", 300, [parteSem(300)])] };
  const ruim = { id: "LFR_PK1", origem: "rep", get linhas() { throw new Error("lançamento ilegível (simulado)"); } };
  const novo = Object.assign({}, g, { lf_LFR_PK1b: ruim, lf_LFR_PK1: lfCom(g, { p1: parteCom(300, "d59", GAR, "g59", comp) }) });
  let de = null, erro = null; try { de = calado(() => devolverLfDosRecusados(g, novo, ["dp_r1"])); } catch (e) { erro = String(e && e.message); }
  t("lançamento ilegível: a peça não lança erro e ajusta o outro lançamento", erro === null && JSON.stringify(de) === JSON.stringify(["lf_LFR_PK1"]) && novo.lf_LFR_PK1b === ruim, erro || de);
}

console.log("\n8. Propriedade (300 gravações sorteadas, semente fixa)");
{ let sem = 20261220; const rnd = () => { sem = (sem * 1103515245 + 12345) & 0x7fffffff; return sem / 0x7fffffff; }, sim = (p) => rnd() < p;
  let comContaRecusada = 0, perdeuComp = 0, mexeuFora = 0, naoIdem = 0, recusas = 0, casos = 0;
  for (let k = 0; k < 300; k++) {
    const g = guardadoRep(); if (sim(0.3)) g.lf_LFR_PK1.linhas[1].partes[0].comprovante = comp2;
    const chegou = {}, trocas = {};
    ["p1", "p2"].forEach((pid, i) => { if (!sim(0.75)) return; const boa = sim(0.5), v = i ? 200 : 300; chegou["dp_r" + (i + 1)] = dirRep("r" + (i + 1), pid, v, boa ? "d34" : "d59", boa ? BOA : GAR);
      if (sim(0.8)) trocas[pid] = parteCom(v, boa ? "d34" : "d59", boa ? BOA : GAR, boa ? "b34" : "g59", sim(0.5) ? { nome: "x" + k + pid + ".jpg", url: "/api/arquivo/x" + k + pid + ".jpg" } : g.lf_LFR_PK1.linhas[i].partes[0].comprovante); });
    if (Object.keys(trocas).length) chegou.lf_LFR_PK1 = Object.assign(lfCom(g, trocas), sim(0.5) ? { obsTeste: "fica" } : {});
    if (!Object.keys(chegou).length) continue; casos++;
    const veioLf = chegou.lf_LFR_PK1 ? copia(chegou.lf_LFR_PK1) : null, r = gravar(g, chegou); recusas += r.recusados.length;
    const lf = r.novo.lf_LFR_PK1;
    ["p1", "p2"].forEach((pid, i) => { const dpk = "dp_r" + (i + 1), q = lf.linhas[i], recusado = r.recusados.indexOf(dpk) >= 0;
      if (recusado && (q.partes || []).some((z) => /Garantida/.test(z.descricao || "") || z.contaId === "g59" || z.pix)) comContaRecusada++;
      if (!recusado && veioLf && JSON.stringify(q) !== JSON.stringify(veioLf.linhas[i])) mexeuFora++;
      const antes = [].concat((g.lf_LFR_PK1.linhas[i].partes[0].comprovante || {}).nome || [], veioLf ? veioLf.linhas[i].partes.map((z) => (z.comprovante || {}).nome).filter(Boolean) : []);
      const depois = [].concat.apply([], q.partes.map((z) => [z.comprovante].concat(z.extras || []))).filter(Boolean).map((c) => c.nome);
      if (recusado && veioLf && antes.some((n) => depois.indexOf(n) < 0)) perdeuComp++; });   // na linha devolvida ficam o comprovante guardado E o que a gravação trouxe (linha de pedido aceito fica como veio: conferido acima)
    if (veioLf && veioLf.obsTeste && lf.obsTeste !== "fica") mexeuFora++;
    const foto = JSON.stringify(r.novo); if (calado(() => devolverLfDosRecusados(g, r.novo, r.recusados)).length || JSON.stringify(r.novo) !== foto) naoIdem++;
  }
  t("houve recusas de verdade na amostra (" + recusas + " em " + casos + " gravações)", recusas > 50 && casos > 200, [recusas, casos]);
  t("nenhuma linha de pedido recusado fica com a conta recusada", comContaRecusada === 0, comContaRecusada);
  t("nenhum comprovante se perde (guardado ou trazido na gravação)", perdeuComp === 0, perdeuComp);
  t("linha de pedido aceito e os outros campos do lançamento ficam como vieram", mexeuFora === 0, mexeuFora);
  t("idempotente em todas as gravações", naoIdem === 0, naoIdem);
}

console.log("\n" + ok + " certos, " + falhou + " falhas");
process.exit(falhou ? 1 : 0);
