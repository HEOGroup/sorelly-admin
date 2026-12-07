// DIFERENÇA DO BRINDE DO ATENDIMENTO INTERNO PAGA OU ISENTA À PARTE NÃO VIRA DÍVIDA FALSA (direção, 07/12/2026, auditoria financeira).
// Dados INVENTADOS, tudo em memória: nada de banco real, nada de rede, nada de .env. Confere a conta (domain/comissoes.js), a leitura do lançamento
// (domain/atendimento-interno.js) e o servidor (src/server/brinde-a-parte.js dentro da gravação de verdade, com um banco de mentira).
// Uso: node scripts/testar-brinde-a-parte.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
delete process.env.SIMULACAO_ACERTOS;   // garantia: este teste nunca toca no banco nem no registro de decisões da 3110
delete process.env.DATABASE_URL;
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const cms = await jiti.import("@/apps/montagem/domain/comissoes");
const { brindeAParteDoLanc } = await jiti.import("@/apps/montagem/domain/atendimento-interno");
const { toleranciaDe, faltaOperacional } = await jiti.import("@/apps/montagem/domain/tolerancia-acerto");
const { gravarComCliente } = await jiti.import("@/server/estado-modulo");
const { marcarBrindeNoAcerto, internosComBrindeMudado } = await jiti.import("@/server/brinde-a-parte");

let ok = 0, falhou = 0;
const t = (n, c, x) => { if (c) { ok++; console.log("  ok      " + n); } else { falhou++; console.log("  FALHOU  " + n + (x !== undefined ? " -> " + (typeof x === "string" ? x : JSON.stringify(x)) : "")); } };
const titulo = (x) => console.log("\n" + x);
const copia = (v) => JSON.parse(JSON.stringify(v));
const calado = async (fn) => { const w = console.warn; console.warn = () => {}; try { return await fn(); } finally { console.warn = w; } };
const comp = { nome: "c.jpg", url: "/api/arquivo/ar_teste.jpg" };
const pi = (b) => b.pago + "|" + b.isento;   // pago|isento do lançamento

// acerto interno de mentira: joias e taxa R$ 809,90, diferença do brinde R$ 44,00, pagamentos do acerto R$ 809,90 (a diferença foi cobrada à parte)
const acerto = (extra) => Object.assign({ id: "AC1", internoId: "I1", rev: "Cliente Ficticia", rep: "Atendimento interno", origem: "interno", tipo: "acerto", data: "2026-12-07",
  valorDevido: 809.9, valorAcerto: 809.9, excedenteBrinde: 44, multas: 0, pagamentos: [{ forma: "pix", valor: 809.9 }] }, extra || {});
const linhaBrinde = (extra) => Object.assign({ tipo: "brinde", forma: "pix", valor: 44, isento: false, enviada: true, partes: [{ descricao: "CNPJ 34 · Sorelly Atacadista · Safra 34", valor: 44, comprovante: null, ok: false }] }, extra || {});
const lanc = (linhaB, extra) => Object.assign({ id: "LFI1", internoId: "I1", nome: "Cliente Ficticia", linhas: [{ tipo: "pagamento", forma: "pix", valor: 809.9, isento: false, enviada: true, partes: [{ descricao: "CNPJ 34 · Sorelly Atacadista · Safra 34", valor: 809.9, comprovante: comp, ok: true }] }].concat(linhaB ? [linhaB] : []) }, extra || {});

titulo("1. Leitura do lançamento (brindeAParteDoLanc)");
t("linha do brinde sem comprovante e sem conferência não conta", pi(brindeAParteDoLanc(lanc(linhaBrinde()))) === "0|0" && brindeAParteDoLanc(lanc(linhaBrinde())).total === 44, brindeAParteDoLanc(lanc(linhaBrinde())));
t("linha do brinde com comprovante conta como paga", brindeAParteDoLanc(lanc(linhaBrinde({ partes: [{ descricao: "x", valor: 44, comprovante: comp, ok: false }] }))).pago === 44);
t("linha do brinde conferida conta como paga", brindeAParteDoLanc(lanc(linhaBrinde({ partes: [{ descricao: "x", valor: 44, comprovante: null, ok: true }] }))).pago === 44);
t("linha do brinde isenta (desconto) conta como isenta, nunca como paga", pi(brindeAParteDoLanc(lanc(linhaBrinde({ isento: true, desconto: true, partes: [] })))) === "0|44");
t("isenção parcial: R$ 10,00 isentos e R$ 34,00 pagos", (() => { const b = brindeAParteDoLanc(lanc(linhaBrinde({ valor: 34, valorOriginal: 44, isencaoPedido: true, partes: [{ descricao: "x", valor: 34, comprovante: comp, ok: false }] }))); return pi(b) === "34|10" && b.total === 44; })());
t("pagamento comum com comprovante NÃO entra (só a linha do brinde)", brindeAParteDoLanc(lanc(null)).pago === 0);
t("lançamento cancelado não conta", brindeAParteDoLanc(lanc(linhaBrinde({ partes: [{ descricao: "x", valor: 44, comprovante: comp, ok: true }] }), { cancelado: true })).pago === 0);
t("sem lançamento não quebra", pi(brindeAParteDoLanc(null)) === "0|0" && brindeAParteDoLanc(null).total === 0);

titulo("2. A conta do acerto (devidoDe, pagoDe, faltaDe, dívida anterior, tolerância)");
const semMarca = acerto();
t("sem a marca a conta é a de sempre: devido 853,90 · pago 809,90 · falta 44,00", cms.devidoDe(semMarca) === 853.9 && cms.pagoDe(semMarca) === 809.9 && cms.faltaDe(semMarca) === 44, [cms.devidoDe(semMarca), cms.pagoDe(semMarca), cms.faltaDe(semMarca)]);
const paga = acerto({ brindeAParte: { pago: 44, isento: 0 } });
t("diferença paga à parte: devido 853,90 · pago 853,90 · falta 0,00", cms.devidoDe(paga) === 853.9 && cms.pagoDe(paga) === 853.9 && cms.faltaDe(paga) === 0, [cms.devidoDe(paga), cms.pagoDe(paga), cms.faltaDe(paga)]);
t("diferença paga à parte não vira dívida anterior no acerto seguinte", cms.dividasAnteriores([paga], "Cliente Ficticia").length === 0 && cms.totalDividaAnterior([semMarca], "Cliente Ficticia") === 44);
const isenta = acerto({ brindeAParte: { pago: 0, isento: 44 } });
t("diferença isenta à parte: devido 809,90 · pago 809,90 · falta 0,00 (isenção não é dinheiro recebido)", cms.devidoDe(isenta) === 809.9 && cms.pagoDe(isenta) === 809.9 && cms.faltaDe(isenta) === 0, [cms.devidoDe(isenta), cms.pagoDe(isenta)]);
t("isenção à parte aparece como brinde concedido", cms.brindeConcedidoDe(isenta).isencao === 44 && cms.brindeConcedidoDe(isenta).diferencaAPagar === 0 && cms.brindeConcedidoDe(paga).isencao === 0);
const parcial = acerto({ brindeAParte: { pago: 34, isento: 10 } });
t("isenção parcial: devido 843,90 · pago 843,90 · falta 0,00", cms.devidoDe(parcial) === 843.9 && cms.pagoDe(parcial) === 843.9 && cms.faltaDe(parcial) === 0, [cms.devidoDe(parcial), cms.pagoDe(parcial)]);
const tetoBrinde = acerto({ brindeAParte: { pago: 500, isento: 0 } });
t("teto 1: a marca nunca passa da diferença do brinde do acerto", cms.pagoDe(tetoBrinde) === 853.9 && cms.faltaDe(tetoBrinde) === 0, cms.pagoDe(tetoBrinde));
const jaCoberto = acerto({ pagamentos: [{ forma: "pix", valor: 853.9 }], brindeAParte: { pago: 44, isento: 0 } });
t("teto 2: pagamentos do acerto já cobrem tudo: a marca não cria pagamento a mais nem crédito", cms.pagoDe(jaCoberto) === 853.9 && cms.devidoDe(jaCoberto) === 853.9, [cms.pagoDe(jaCoberto), cms.devidoDe(jaCoberto)]);
const jaCobertoIsento = acerto({ pagamentos: [{ forma: "pix", valor: 853.9 }], brindeAParte: { pago: 0, isento: 44 } });
t("teto 2: acerto já pago inteiro e linha repetida isenta: o devido não cai (não nasce crédito)", cms.devidoDe(jaCobertoIsento) === 853.9 && cms.pagoDe(jaCobertoIsento) === 853.9, [cms.devidoDe(jaCobertoIsento), cms.pagoDe(jaCobertoIsento)]);
const faltaReal = acerto({ pagamentos: [{ forma: "pix", valor: 700 }], brindeAParte: { pago: 44, isento: 0 } });
t("dívida de verdade continua: pagou R$ 700,00 das joias e o brinde à parte = falta 109,90", cms.faltaDe(faltaReal) === 109.9 && cms.totalDividaAnterior([faltaReal], "Cliente Ficticia") === 109.9, cms.faltaDe(faltaReal));
const rep = acerto({ origem: "app", rep: "Rep Teste", internoId: undefined });
t("acerto da representante (sem a marca) não muda", cms.devidoDe(rep) === 853.9 && cms.pagoDe(rep) === 809.9 && cms.faltaDe(rep) === 44);
const semDif = acerto({ excedenteBrinde: 0, brindeAParte: { pago: 44, isento: 0 } });
t("acerto sem diferença de brinde ignora a marca", cms.pagoDe(semDif) === 809.9 && cms.devidoDe(semDif) === 809.9);
const comIsencaoReg = acerto({ isencaoBrinde: { valor: 10 }, brindeAParte: { pago: 34, isento: 10 } });
t("isenção já gravada no registro não é contada duas vezes", cms.devidoDe(comIsencaoReg) === 843.9 && cms.pagoDe(comIsencaoReg) === 843.9 && cms.faltaDe(comIsencaoReg) === 0, [cms.devidoDe(comIsencaoReg), cms.pagoDe(comIsencaoReg)]);
t("tolerância de fechamento vê o acerto quitado (sem diferença)", toleranciaDe(paga).dif === 0 && faltaOperacional(paga) === 0 && faltaOperacional(semMarca) === 44);
const cinco = acerto({ pagamentos: [{ forma: "pix", valor: 804.9 }], brindeAParte: { pago: 44, isento: 0 } });
t("faltou R$ 5,00 das joias e o brinde foi pago à parte: a diferença do acerto é R$ 5,00 (antes aparecia R$ 49,00)", toleranciaDe(cinco).dif === -500, toleranciaDe(cinco).dif);

// ── banco de mentira: só as consultas que a gravação dos módulos aci e pag faz ──
function banco(ini) {
  const b = { mod: copia(ini), versao: {}, log: [], falhaEm: null, consultas: [] };
  Object.keys(b.mod).forEach((m) => { b.versao[m] = 1; });
  b.cliente = () => { let antes = null; return { async query(sql, p) {
    const q = String(sql).replace(/\s+/g, " ").trim().toLowerCase(); b.consultas.push(q.slice(0, 60));
    if (b.falhaEm && b.falhaEm.test(q)) { b.falhaEm = null; throw new Error("leitura caiu (simulado)"); }
    if (q === "begin") { antes = copia({ mod: b.mod, versao: b.versao }); return { rows: [] }; }
    if (q === "commit") { antes = null; return { rows: [] }; }
    if (q === "rollback") { if (antes) { b.mod = antes.mod; b.versao = antes.versao; } return { rows: [] }; }
    if (q.startsWith("savepoint") || q.startsWith("release savepoint") || q.startsWith("rollback to savepoint")) return { rows: [] };
    if (q.startsWith("insert into sorelly.estado_modulo (")) { if (!(p[0] in b.mod)) { b.mod[p[0]] = {}; b.versao[p[0]] = 0; } return { rows: [] }; }
    if (q.startsWith("select (select coalesce(jsonb_object_agg") && q.includes("where modulo = 'pag'") && !q.includes("for update")) { const parte = {}; p[0].forEach((k) => { if (b.mod.pag && k in b.mod.pag) parte[k] = copia(b.mod.pag[k]); }); return { rows: [{ parte }] }; }
    if (q.startsWith("select (select coalesce(jsonb_object_agg")) { const parte = {}; p[1].forEach((k) => { if (k in b.mod[p[0]]) parte[k] = copia(b.mod[p[0]][k]); }); return { rows: [{ parte, versao: b.versao[p[0]] }] }; }
    if (q.includes("from sorelly.estado_modulo where modulo = 'int'")) return { rows: [{ tem: p[0].filter((k) => !b.semAtendimento || !b.semAtendimento[k]) }] };   // b.semAtendimento = {i_<id>: true} simula o atendimento ainda não gravado
    if (q.includes("where m.modulo = 'pag' and e.key = any")) return { rows: p[0].filter((k) => b.mod.pag && b.mod.pag[k]).map((k) => ({ chave: k })) };
    if (q.includes("from sorelly.estado_item where modulo = 'rpf'")) return { rows: [] };
    if (q.includes("where m.modulo = 'aci' and e.key like")) return { rows: Object.keys(b.mod.aci || {}).filter((k) => /^a_/.test(k) && p[0].includes(b.mod.aci[k].internoId) && b.mod.aci[k].tipo === "acerto" && !b.mod.aci[k].cancelado).map((k) => ({ chave: k, interno: b.mod.aci[k].internoId })) };
    if (q.startsWith("update sorelly.estado_modulo set conteudo")) { Object.assign(b.mod[p[0]], JSON.parse(p[1])); b.versao[p[0]]++; return { rows: [{ versao: b.versao[p[0]] }] }; }
    if (q.startsWith("insert into sorelly.estado_modulo_log")) { b.log.push({ modulo: p[0], versao: p[1], dados: JSON.parse(p[3]), por: p[4] }); return { rows: [] }; }
    throw new Error("consulta não prevista no teste: " + q.slice(0, 90));
  } }; };
  // a gravação como o servidor faz (gravarModulo): grava e, se a linha do brinde mudou em pag, remarca o acerto DEPOIS
  b.gravar = async (modulo, chegou, modo, por, ajustar, saida) => calado(async () => {
    const s2 = saida || (modulo === "pag" ? {} : saida);
    if (s2 && !s2.numeros) s2.numeros = async (itens) => { const o = {}; itens.forEach((x, i) => { o[x.chave] = 100 + i; }); return o; };   // número do acerto de mentira (o de verdade abre o banco)
    const v = await gravarComCliente(b.cliente(), modulo, copia(chegou), modo || "chaves", por || "teste", ajustar, s2);
    if (modulo === "pag" && s2 && s2.brindeMudou && s2.brindeMudou.length) await marcarBrindeNoAcerto(s2.brindeMudou, (sql, p) => b.cliente().query(sql, p), b.gravar);
    b.ultima = s2; return v;
  });
  return b;
}
const pagoB = { partes: [{ descricao: "CNPJ 34 · Sorelly Atacadista · Safra 34", valor: 44, comprovante: comp, ok: false }] };

titulo("3. Servidor: gravação do acerto (módulo aci)");
{
  const b = banco({ pag: { lf_LFI1: lanc(linhaBrinde(pagoB)) }, aci: {} });
  const sd = {}; await b.gravar("aci", { a_AC1: acerto() }, "chaves", "Edna", undefined, sd);
  t("acerto novo com a diferença já paga à parte nasce com a marca do servidor", JSON.stringify(b.mod.aci.a_AC1.brindeAParte) === '{"pago":44,"isento":0}', b.mod.aci.a_AC1.brindeAParte);
  t("a tela recebe o registro marcado de volta (devolver)", !!(sd.devolver && sd.devolver.a_AC1 && sd.devolver.a_AC1.brindeAParte));
  t("o acerto gravado não deve mais nada", cms.faltaDe(b.mod.aci.a_AC1) === 0);
  const v1 = b.versao.aci; await b.gravar("aci", { a_AC1: acerto() }, "chaves", "Edna");
  t("tela antiga regrava o acerto sem o campo: a marca continua", JSON.stringify(b.mod.aci.a_AC1.brindeAParte) === '{"pago":44,"isento":0}' && b.versao.aci === v1, [b.mod.aci.a_AC1.brindeAParte, b.versao.aci, v1]);
}
{
  const b = banco({ pag: { lf_LFI1: lanc(linhaBrinde()) }, aci: {} });
  await b.gravar("aci", { a_AC1: acerto({ brindeAParte: { pago: 44, isento: 0 } }) }, "chaves", "Edna");
  t("marca mandada pela tela não vale: linha do brinde sem pagamento = acerto sem marca", !("brindeAParte" in b.mod.aci.a_AC1) && cms.faltaDe(b.mod.aci.a_AC1) === 44, b.mod.aci.a_AC1.brindeAParte);
}
{
  const b = banco({ pag: { lf_LFI1: lanc(linhaBrinde(pagoB)) }, aci: {} });
  const n0 = b.consultas.length; await b.gravar("aci", { a_AC2: acerto({ id: "AC2", excedenteBrinde: 0 }), a_AC3: acerto({ id: "AC3", origem: "app", internoId: undefined, brindeAParte: { pago: 44, isento: 0 } }) }, "chaves", "Edna");
  t("acerto sem diferença de brinde e acerto de representante: sem marca e sem leitura extra do banco", !("brindeAParte" in b.mod.aci.a_AC2) && !("brindeAParte" in b.mod.aci.a_AC3) && !b.consultas.slice(n0).some((q) => q.includes("savepoint")), b.consultas.slice(n0));
}
{
  const b = banco({ pag: { lf_LFI1: lanc(linhaBrinde(pagoB)) }, aci: { a_AC1: acerto({ brindeAParte: { pago: 44, isento: 0 }, hora: "10:00" }) } });
  b.falhaEm = /where modulo = 'pag'/;
  await b.gravar("aci", { a_AC1: acerto({ hora: "11:00" }) }, "chaves", "Edna");
  t("leitura do lançamento falhou: o acerto é gravado mesmo assim e a marca guardada continua", b.mod.aci.a_AC1.hora === "11:00" && JSON.stringify(b.mod.aci.a_AC1.brindeAParte) === '{"pago":44,"isento":0}', b.mod.aci.a_AC1);
}

titulo("4. Servidor: gravação do pagamento (módulo pag) remarca o acerto");
{
  const reg = acerto({ assinatura: "ASSINATURA-GUARDADA", pagamentos: [{ forma: "pix", valor: 809.9, anexo: "comprovante-guardado" }] });
  const b = banco({ pag: { lf_LFI1: lanc(linhaBrinde()) }, aci: { a_AC1: reg, a_AC9: acerto({ id: "AC9", internoId: "I9" }) } });
  t("antes: a diferença do brinde está em aberto (R$ 44,00)", cms.faltaDe(b.mod.aci.a_AC1) === 44);
  await b.gravar("pag", { lf_LFI1: lanc(linhaBrinde(pagoB)) }, "chaves", "Edna");
  t("comprovante da diferença anexado: o acerto ganha a marca e a falta zera", JSON.stringify(b.mod.aci.a_AC1.brindeAParte) === '{"pago":44,"isento":0}' && cms.faltaDe(b.mod.aci.a_AC1) === 0, b.mod.aci.a_AC1.brindeAParte);
  t("nenhum outro campo do acerto muda (assinatura, pagamentos, valores)", b.mod.aci.a_AC1.assinatura === "ASSINATURA-GUARDADA" && JSON.stringify(b.mod.aci.a_AC1.pagamentos) === JSON.stringify(reg.pagamentos) && b.mod.aci.a_AC1.valorDevido === 809.9 && b.mod.aci.a_AC1.excedenteBrinde === 44);
  t("acerto de outro atendimento não é tocado", !("brindeAParte" in b.mod.aci.a_AC9));
  const ult = b.log[b.log.length - 1];
  t("o histórico guarda o registro inteiro e quem gravou (servidor)", ult.modulo === "aci" && ult.por === "servidor:brinde-a-parte" && ult.dados.a_AC1 && ult.dados.a_AC1.rev === "Cliente Ficticia", ult);
  const vAci = b.versao.aci, nLog = b.log.length;
  await b.gravar("pag", { lf_LFI1: lanc(linhaBrinde({ partes: [{ descricao: "CNPJ 34 · Sorelly Atacadista · Safra 34", valor: 44, comprovante: comp, ok: true }] })) }, "chaves", "Lucas");
  t("conferência do Financeiro depois do comprovante: valor igual, nada é regravado no acerto (idempotente)", b.versao.aci === vAci && b.log.filter((x) => x.modulo === "aci").length === b.log.slice(0, nLog).filter((x) => x.modulo === "aci").length);
  await b.gravar("pag", { lf_LFI1: lanc(linhaBrinde(pagoB.partes ? { partes: [{ descricao: "CNPJ 34 · Sorelly Atacadista · Safra 34", valor: 44, comprovante: null, ok: false }] } : {})) }, "chaves", "Lucas");
  t("tela comum não consegue apagar o comprovante já enviado: a marca continua (proteção que já existia)", JSON.stringify(b.mod.aci.a_AC1.brindeAParte) === '{"pago":44,"isento":0}', b.mod.aci.a_AC1.brindeAParte);
  await b.gravar("pag", { lf_LFI1: lanc(linhaBrinde()) }, "chaves", "Marcus", undefined, { comprovanteServidor: true, correcaoServidor: true });
  t("comprovante retirado pela rota da direção (estorno): a marca sai e a diferença volta a ficar em aberto", !("brindeAParte" in b.mod.aci.a_AC1) && cms.faltaDe(b.mod.aci.a_AC1) === 44, b.mod.aci.a_AC1.brindeAParte);
  await b.gravar("pag", { lf_LFI1: lanc(linhaBrinde({ isento: true, desconto: true, isencaoPedido: true, partes: [] })) }, "chaves", "Lucas");
  if (!b.mod.pag.lf_LFI1.linhas[1].isento) console.log("  (linha gravada: " + JSON.stringify(b.mod.pag.lf_LFI1.linhas[1]) + ")");
  t("isenção no Direcionar: marca de isento, devido cai, nada entra como recebido", JSON.stringify(b.mod.aci.a_AC1.brindeAParte) === '{"pago":0,"isento":44}' && cms.pagoDe(b.mod.aci.a_AC1) === 809.9 && cms.devidoDe(b.mod.aci.a_AC1) === 809.9 && cms.faltaDe(b.mod.aci.a_AC1) === 0);
}
{
  const b = banco({ pag: { lf_LFI1: lanc(linhaBrinde()) }, aci: { a_AC1: acerto() } });
  const sd = {}; await b.gravar("pag", { lf_LFI1: lanc(linhaBrinde(), { nome: "Cliente Ficticia Silva" }) }, "chaves", "Edna", undefined, sd);
  t("gravação que não mexe na linha do brinde não toca no acerto", !sd.brindeMudou && b.versao.aci === 1);
  t("internosComBrindeMudado só olha o lançamento do próprio atendimento", internosComBrindeMudado({ lf_LFR_PK1: { internoId: "I1", linhas: [linhaBrinde()] } }, { lf_LFR_PK1: { internoId: "I1", linhas: [linhaBrinde(pagoB)] } }).length === 0);
}
{
  const b = banco({ pag: { lf_LFI1: lanc(linhaBrinde(pagoB)) }, aci: {} });
  const n = await calado(() => marcarBrindeNoAcerto(["I1"], (sql, p) => b.cliente().query(sql, p), b.gravar));
  t("atendimento ainda sem acerto gravado: nada é criado", n === 0 && Object.keys(b.mod.aci).length === 0);
  await calado(() => gravarComCliente(b.cliente(), "aci", { a_NAOEXISTE: {} }, "chaves", "servidor:brinde-a-parte", undefined, { soMarcaBrinde: true }));
  t("remarcação do servidor nunca cria registro de acerto", Object.keys(b.mod.aci).length === 0, Object.keys(b.mod.aci));
}

titulo("5. Acerto repetido do mesmo atendimento (registros de antes da trava de 05/12/2026)");
{
  const b = banco({ pag: { lf_LFI1: lanc(linhaBrinde(Object.assign({ valor: 22 }, { partes: [{ descricao: "x", valor: 22, comprovante: comp, ok: true }] }))) },
    aci: { a_AC1: acerto({ excedenteBrinde: 22, valorDevido: 500, pagamentos: [{ forma: "pix", valor: 500 }] }), a_AC2: acerto({ id: "AC2", excedenteBrinde: 61, valorDevido: 500, pagamentos: [{ forma: "pix", valor: 475.8 }] }) } });
  await calado(() => marcarBrindeNoAcerto(["I1"], (sql, p) => b.cliente().query(sql, p), b.gravar));
  t("dois registros do mesmo atendimento: só o que tem a MESMA diferença do lançamento recebe a marca", JSON.stringify(b.mod.aci.a_AC1.brindeAParte) === '{"pago":22,"isento":0}' && !("brindeAParte" in b.mod.aci.a_AC2), [b.mod.aci.a_AC1.brindeAParte, b.mod.aci.a_AC2.brindeAParte]);
  t("o registro repetido continua como estava (caso para a direção)", cms.faltaDe(b.mod.aci.a_AC2) === 85.2, cms.faltaDe(b.mod.aci.a_AC2));
}
{
  const b = banco({ pag: { lf_LFI1: lanc(linhaBrinde({ valor: 34, partes: [{ descricao: "x", valor: 34, comprovante: comp, ok: false }] })) }, aci: {} });
  await b.gravar("aci", { a_AC1: acerto({ pagamentos: [{ forma: "pix", valor: 819.9 }] }) }, "chaves", "Edna");
  t("registro ÚNICO com lançamento menor que a diferença (parte do brinde já veio nos pagamentos): recebe a marca e quita", JSON.stringify(b.mod.aci.a_AC1.brindeAParte) === '{"pago":34,"isento":0}' && cms.faltaDe(b.mod.aci.a_AC1) === 0 && cms.pagoDe(b.mod.aci.a_AC1) === 853.9, [b.mod.aci.a_AC1.brindeAParte, cms.pagoDe(b.mod.aci.a_AC1)]);
}

titulo("6. Pedido do atendimento interno recusado pelo servidor avisa a tela (nunca some calado)");
{
  const ped = (id, interno) => ({ id, origem: "interno", internoId: interno, quem: "Cliente Ficticia", vendas: 1500, aPagar: 500, valor: 500, partes: [{ forma: "pix", valor: 500 }], linhas: [0], status: "fila", divisoes: [] });
  const b = banco({ pag: {}, aci: {} }); b.semAtendimento = { i_I7: true, i_WS123: true };
  const sd = {}; await b.gravar("pag", { dp_PII7: ped("PII7", "I7") }, "chaves", "Edna", undefined, sd);
  t("atendimento ainda não gravado: o pedido não entra (regra da direção de 07/12/2026 continua)", !("dp_PII7" in b.mod.pag) && sd.devolver && sd.devolver.dp_PII7 === null);
  t("a tela recebe o aviso com o nome da cliente e o que fazer", Array.isArray(sd.avisos) && sd.avisos.length === 1 && sd.avisos[0].indexOf("O pedido de pagamento de Cliente Ficticia NÃO foi para o Financeiro") === 0 && /Reenviar ao financeiro/.test(sd.avisos[0]), sd.avisos);
  const sc = {}; await b.gravar("pag", { dp_PIWS123: ped("PIWS123", "WS123") }, "chaves", "Edna", undefined, sc);
  t("pedido pelo chat (sem acerto): recusado com aviso próprio", !("dp_PIWS123" in b.mod.pag) && Array.isArray(sc.avisos) && /chat/.test(sc.avisos[0]) && /Calculadora de acertos/.test(sc.avisos[0]), sc.avisos);
  b.semAtendimento = {};
  const s3 = {}; await b.gravar("pag", { dp_PII7: ped("PII7", "I7") }, "chaves", "Edna", undefined, s3);
  t("atendimento gravado: o reenvio entra, sem aviso e com o número do acerto", !!b.mod.pag.dp_PII7 && b.mod.pag.dp_PII7.numeroAcerto > 0 && !s3.avisos, [Object.keys(b.mod.pag), s3.avisos]);
  const s4 = {}; await b.gravar("pag", { dp_PII7: Object.assign(ped("PII7", "I7"), { obs: "mudou" }) }, "chaves", "Edna", undefined, s4);
  t("pedido que já existe nunca gera aviso de recusa", !s4.avisos && b.mod.pag.dp_PII7.obs === "mudou");
}

console.log("\n" + (falhou ? `BRINDE À PARTE FALHOU ${falhou}/${ok + falhou}` : `BRINDE À PARTE OK ${ok}/${ok}`));
process.exit(falhou ? 1 : 0);
