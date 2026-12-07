// HOMOLOGAÇÃO DO CICLO COMPLETO (direção, 06/12/2026): Admin das representantes → servidor → motor de regras → destino → admin das representantes.
// Chama a MESMA função que a conta de representante chama ao pedir a conta (gravarPagRep, src/server/rep-pag.js) e a MESMA leitura da chave Pix (contasPixDaLinha, src/server/rep-pix-conta.js),
// com os cadastros REAIS (destinos, maquininhas, links, saldos, chaves), só para leitura.
// SEM EFEITO EXTERNO: SIMULACAO_ACERTOS=1 (toda gravação no banco termina em ROLLBACK) e o registro de decisões vai para um arquivo TEMPORÁRIO próprio (não toca o da 3110).
// As regras de teste (servidor ligado, conta de Pix exclusivo, Getnet) entram só em memória (opc.dpc): o módulo dpc gravado não muda. Não imprime chave, CPF nem telefone.
// Uso: node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/homologar-direcionamento-automatico.mjs
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
process.env.SIMULACAO_ACERTOS = "1";
const ARQ = path.join(os.tmpdir(), "homologa-direcionamento-" + process.pid + ".json");
process.env.DECISOES_3110_ARQUIVO = ARQ;
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const limpar = () => { try { fs.unlinkSync(ARQ); } catch { /* não existe */ } };
const overlay = () => { try { return JSON.parse(fs.readFileSync(ARQ, "utf8")).overlay.pag || {}; } catch { return {}; } };

// jiti carrega os módulos como o Next carrega (o motor do navegador usa import sem extensão)
import { createJiti } from "jiti";
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { consulta, pool } = await jiti.import("@/server/db");
const { gravarPagRep, kitsDaRep } = await jiti.import("@/server/rep-pag");
const { gravarModulo } = await jiti.import("@/server/estado-modulo");
const { contasPixDaLinha, estadoDosModulos } = await jiti.import("@/server/rep-pix-conta");
const { diaDoRobo, roboCfg } = await jiti.import("@/apps/montagem/domain/robo-noturno");
const { dataReferencia } = await jiti.import("@/apps/montagem/domain/saldos-contas");
const { lerPrefixos } = await jiti.import("@/server/estado-itens");

let ok = 0, falha = 0; const linhasRel = [];
const t = (n, c, x) => { if (c) ok++; else falha++; const l = (c ? "  OK    " : "  FALHA ") + n + (x && !c ? " -> " + x : ""); console.log(l); linhasRel.push(l); };
const mod = async (m) => { const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = $1", [m]); return (r.rows[0] && r.rows[0].conteudo) || {}; };
const sem = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// cadastros reais (só leitura)
const [dpc0, cp, lp, scM, agend] = await Promise.all([mod("dpc"), mod("cp"), mod("lp"), mod("sc"), consulta("select conteudo->'config'->'representantes' as reps from sorelly.estado_modulo where modulo = 'agend'")]);
const m5 = {}; for (const x of ["sc", "px", "cp"]) m5[x] = x === "sc" ? scM : x === "cp" ? cp : await mod(x);
{ const r = await consulta("select modulo, case when modulo = 'ff' then jsonb_build_object('prest', conteudo->'prest', 'contasBanc', conteudo->'contasBanc') else jsonb_build_object('fornecedores', conteudo->'fornecedores', 'pedidos', conteudo->'pedidos') end as conteudo from sorelly.estado_modulo where modulo = any($1::text[])", [["ff", "pf"]]); r.rows.forEach((x) => { m5[x.modulo] = x.conteudo || {}; }); }
const estChave = estadoDosModulos(m5);
const reps = (agend.rows[0] && agend.rows[0].reps) || [];
const rpo = await lerPrefixos("rpo", ["l_", "k_", "kx_"]);
const comAcerto = new Set((await consulta("select distinct valor->>'kitId' as k from sorelly.estado_item where modulo = 'rpf' and valor->>'tipo' = 'acerto'")).rows.map((x) => x.k));
const comPedido = new Set((await consulta("select distinct e.value->>'kitId' as k from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'dp\\_%'")).rows.map((x) => x.k));
const maqs = (nome) => { const ids = []; (lp.vinculos || []).forEach((v) => { const a = sem(v.representante), b = sem(nome); if (v.maquininhaId && a && b && (a === b || a.indexOf(b + " ") === 0 || b.indexOf(a + " ") === 0) && !ids.includes(v.maquininhaId)) ids.push(v.maquininhaId); }); return ids.map((id) => (lp.meios || []).find((m) => m.id === id)).filter((m) => m && m.ativo !== false); };
// representante com kit aberto (sem acerto finalizado e sem pedido de conta): {cod, nome, kit, rev}
async function acha(filtro) {
  for (const r of reps) { if (!r || !r.codigo || !filtro(r)) continue; const kits = Object.keys(await kitsDaRep([String(r.codigo)], rpo)).filter((k) => !comAcerto.has(k) && !comPedido.has(k) && /^[A-Za-z0-9_-]{1,64}$/.test(k)); if (kits.length) { const v = rpo["k_" + kits[0]] || rpo["kx_" + kits[0]] || {}; return { cod: String(r.codigo), nome: String(r.nome || ""), kit: kits[0], rev: String(v.rev || "Revendedora") }; } }
  return null;
}
const cnpjDe = (m) => ((String((m && m.cnpjId) || "").match(/(34|46|59|67)/) || [])[1] || "");
const REP_MAQ59 = await acha((r) => { const ms = maqs(r.nome); return ms.length === 1 && cnpjDe(ms[0]) === "59"; });
const REP_SEM = await acha((r) => maqs(r.nome).length === 0 && sem(r.nome) !== "sorelly");
const REP_EXC = (await acha((r) => /moroz/.test(sem(r.nome)))) || REP_SEM;
console.log("Representantes do ensaio (kits abertos reais, nada é gravado): maquininha CNPJ 59 = " + (REP_MAQ59 ? REP_MAQ59.nome.split(" ")[0] : "NÃO ACHEI") + " · sem maquininha = " + (REP_SEM ? REP_SEM.nome.split(" ")[0] : "NÃO ACHEI") + " · Pix exclusivo = " + (REP_EXC ? REP_EXC.nome.split(" ")[0] : "NÃO ACHEI"));
if (!REP_MAQ59 || !REP_SEM || !REP_EXC) { console.log("Sem representante com kit aberto para o ensaio: parei."); process.exit(2); }

// destinos reais
const dest = (f) => (cp.destinos || []).find((d) => d.ativo !== false && f(d));
const D46 = dest((d) => d.tipo === "CNPJ" && String(d.cnpjId) === "46"), D59 = dest((d) => d.tipo === "CNPJ" && String(d.cnpjId) === "59");
const sc = scM.saldosContas || {}, cfgR = Object.assign({}, roboCfg({}), { parado: 0 }), HOJE = diaDoRobo(Date.now(), cfgR), REF = dataReferencia(sc, HOJE);
const contasDo = (cn) => (sc.contas || []).filter((c) => String(c.bloco) === cn && !c.bloqueada && c.tipo !== "CAIXA" && !/rotativo/i.test(c.nome || ""));
const conta46 = (contasDo("46")[0] || {}).nome || "";
console.log("Saldo das contas: última data lançada = " + (REF || "nenhuma") + " · dia do ensaio = " + HOJE + (REF === HOJE ? " (saldo de hoje)" : " (saldo NÃO é de hoje)"));
// saldo com a data de hoje, só em memória, para provar a regra da conta mais negativa (o saldo gravado não muda)
const scHoje = REF && REF !== HOJE ? { saldosContas: Object.assign({}, sc, { saldos: Object.assign({}, sc.saldos, { [HOJE]: sc.saldos[REF] }) }) } : null;

// regras do ensaio, só em memória
const regras = (mais, repExtra) => { const d = JSON.parse(JSON.stringify(dpc0)); d.auto = Object.assign({}, d.auto, { servidor: true }, mais); d.contasRepExtra = d.contasRepExtra || {}; Object.entries(repExtra || {}).forEach(([k, v]) => { const ch = Object.keys(d.contasRepExtra).concat(Object.keys(d.contasRep || {})).find((q) => sem(q) === sem(k) || sem(k).indexOf(sem(q) + " ") === 0 || sem(q).indexOf(sem(k) + " ") === 0) || k; d.contasRepExtra[ch] = Object.assign({}, d.contasRepExtra[ch], v); }); return d; };
const excl = (rep, mais) => ({ [rep.nome]: Object.assign({ temp: { destinoId: D46.id, conta: conta46, duracao: "fixo", ate: "", ateTs: 0 } }, mais) });
// o que a tela da representante manda ao pedir a conta (uma chave por pedido + o lançamento do acerto)
let seq = 0;
const envio = (rep, pagamentos) => {
  const chaves = {}, linhas = [];
  pagamentos.forEach((p) => { const pid = p.pid || "hml" + process.pid + "x" + (++seq), fd = p.forma === "credito" || p.forma === "debito" ? "maquininha" : p.forma; p.pid = pid;
    chaves["dp_r" + pid] = { id: "r" + pid, origem: "rep", atendente: "", quem: "Representante " + rep.nome, repOrigem: rep.nome, revendedora: rep.rev, kitId: rep.kit, pid, vendas: 0, aPagar: p.valor, pagos: [], valor: p.valor, divida: 0, maq: "", obs: "Pagamento · pedido pelo admin das representantes", recebidoEm: Date.now(), status: "fila", divisoes: [], forma: fd, comprovante: null };
    linhas.push({ tipo: "pagamento", forma: p.forma, valor: p.valor, pid, parcelas: 1, data: "", pedidoTs: Date.now(), partes: [{ descricao: "", valor: p.valor, comprovante: null, ok: false }] }); });
  chaves["lf_LFR_P" + rep.kit] = { id: "LFR_P" + rep.kit, origem: "rep", pedidoRep: rep.kit, nome: rep.rev, linhas };
  return chaves;
};
const eu = (rep) => ({ repCod: rep.cod, repCods: [rep.cod], nome: rep.nome });
const pedir = async (rep, pagamentos, dpc, scT) => { const opc = { dpc, sc: scT || undefined }; const chaves = envio(rep, pagamentos); const r = await gravarPagRep(chaves, eu(rep), opc); return { r, chaves, opc, pag: pagamentos }; };
const pedido = (x, i) => x.r.devolver["dp_r" + x.pag[i || 0].pid] || overlay()["dp_r" + x.pag[i || 0].pid] || x.chaves["dp_r" + x.pag[i || 0].pid];
const linha = (x, rep, i) => ((x.r.devolver["lf_LFR_P" + rep.kit] || overlay()["lf_LFR_P" + rep.kit] || {}).linhas || []).find((l) => l.pid === x.pag[i || 0].pid);
const motivo = (x, i) => (((x.opc.rodada || {}).fila || []).find((f) => f.pid === x.pag[i || 0].pid) || {}).motivo || (x.opc.rodada || {}).motivo || "";
const chave = (l) => { const c = contasPixDaLinha(l, estChave); const a = (c.contas || [])[0] || {}; return { aguardando: !!c.aguardando, tem: !!a.chave, tipo: a.tipo || "", banco: a.banco || "", rotulo: a.rotulo || "", semChave: !!a.semChave, naoAchou: !!a.naoAchou }; };

console.log("\n1. Pix exclusivo de R$ 600,00");
limpar(); let x = await pedir(REP_EXC, [{ forma: "pix", valor: 600 }], regras({}, excl(REP_EXC)));
let p = pedido(x), l = linha(x, REP_EXC);
t("o servidor direcionou na hora, na mesma resposta do pedido", p.status === "direcionado" && p.divisoes[0].destinoId === D46.id && p.divisoes[0].conta === conta46, motivo(x));
t("regra responsável gravada: " + (p.autoRegra || ""), (p.autoDirecionamento || {}).regra === "pix-exclusivo" && !!p.autoServidor);
t("11. a conta voltou para a representante: \"" + ((l && l.partes[0].descricao) || "") + "\"", !!l && l.enviada === true && !!l.partes[0].descricao);
let ch = l ? chave(l) : {};
t("11. a rota da chave Pix devolve a chave dessa conta (tipo " + (ch.tipo || "?") + ", banco " + (ch.banco || "?") + ")", ch.aguardando === false && ch.tem === true, JSON.stringify(ch));
t("não confirmou recebimento (sem recebimento e sem OK do Financeiro)", !(p.recebimentos || []).length && l.partes[0].ok === false);
const ov1 = overlay(), nRb = Object.keys(ov1).filter((k) => k.startsWith("rb_")).length;
t("12. gravado: depois de \"atualizar a página\" o pedido continua direcionado, com a mesma conta", (ov1["dp_r" + x.pag[0].pid] || {}).status === "direcionado" && ((ov1["lf_LFR_P" + REP_EXC.kit] || {}).linhas || []).some((q) => q.pid === x.pag[0].pid && q.enviada && q.partes[0].descricao === l.partes[0].descricao));
const de = await gravarPagRep(x.chaves, eu(REP_EXC), { dpc: regras({}, excl(REP_EXC)) }), ov2 = overlay();
t("13. reenvio da mesma solicitação: nada duplica e a conta não muda", Object.keys(ov2).filter((k) => k.startsWith("dp_")).length === 1 && Object.keys(ov2).filter((k) => k.startsWith("rb_")).length === nRb && JSON.stringify(ov2["dp_r" + x.pag[0].pid].divisoes) === JSON.stringify(p.divisoes) && (de.devolver["dp_r" + x.pag[0].pid] || {}).status === "direcionado" && (ov2["lf_LFR_P" + REP_EXC.kit].linhas || []).length === 1);

console.log("\n7 e 8. limite de R$ 1.500,00");
limpar(); x = await pedir(REP_EXC, [{ forma: "pix", valor: 1500 }], regras({}, excl(REP_EXC)));
t("7. R$ 1.500,00: automático", pedido(x).status === "direcionado", motivo(x));
limpar(); x = await pedir(REP_EXC, [{ forma: "pix", valor: 1500.01 }], regras({}, excl(REP_EXC)));
t("8. R$ 1.500,01: fica na fila, mesmo com conta fixa (" + motivo(x) + ")", pedido(x).status === "fila" && /autorização humana/.test(motivo(x)) && linha(x, REP_EXC).enviada === false);
limpar(); x = await pedir(REP_EXC, [{ forma: "pix", valor: 800 }, { forma: "pix", valor: 800 }], regras({}, excl(REP_EXC)));
t("8. dois Pix de R$ 800,00 no mesmo acerto: os dois na fila (" + motivo(x) + ")", pedido(x, 0).status === "fila" && pedido(x, 1).status === "fila");

console.log("\n9. regra desligada");
limpar(); x = await pedir(REP_EXC, [{ forma: "pix", valor: 600 }], regras({ servidor: false }, excl(REP_EXC)));
t("direcionamento automático desligado: fila (" + motivo(x) + ")", pedido(x).status === "fila" && Object.keys(overlay()).filter((k) => k.startsWith("rb_")).length === 0);
limpar(); x = await pedir(REP_EXC, [{ forma: "pix", valor: 600 }], regras({ pixExclusivo: false }, excl(REP_EXC)));
t("regra do Pix exclusivo desligada: fila (" + motivo(x) + ")", pedido(x).status === "fila");
limpar(); x = await pedir(REP_EXC, [{ forma: "pix", valor: 600 }], regras({}, excl(REP_EXC, { desligada: true })));
t("representante desligada: fila (" + motivo(x) + ")", pedido(x).status === "fila");
limpar(); x = await pedir(REP_EXC, [{ forma: "pix", valor: 600 }], regras({}, {}));
t("sem conta de Pix exclusivo: fila (" + motivo(x) + ")", pedido(x).status === "fila");

console.log("\n6 e 2. maquininha única e Pix complementar da maquininha Serenity (CNPJ 59)");
limpar(); x = await pedir(REP_MAQ59, [{ forma: "credito", valor: 1000 }], regras({}, {}));
p = pedido(x);
t("6. cartão direcionado sozinho para o CNPJ 59 (" + (p.autoRegra || "") + ")", p.status === "direcionado" && p.divisoes[0].destinoId === D59.id, motivo(x));
limpar(); x = await pedir(REP_MAQ59, [{ forma: "credito", valor: 1000 }, { forma: "pix", valor: 800 }], regras({}, {}));
if (REF === HOJE) { p = pedido(x, 1); t("2. Pix de R$ 800,00 na conta mais negativa do CNPJ 59 (" + (p.autoRegra || "") + ")", p.status === "direcionado" && p.divisoes[0].destinoId === D59.id && !!p.divisoes[0].conta, motivo(x, 1)); }
else {
  t("10. saldo que não é de hoje: o Pix complementar fica na fila (" + motivo(x, 1) + ")", pedido(x, 1).status === "fila" && pedido(x, 0).status === "direcionado");
  limpar(); x = await pedir(REP_MAQ59, [{ forma: "credito", valor: 1000 }, { forma: "pix", valor: 800 }], regras({}, {}), scHoje); p = pedido(x, 1);
  t("2. com o saldo de hoje (data simulada só em memória): Pix de R$ 800,00 na conta mais negativa do CNPJ 59 (" + (p.autoRegra || "") + ")", p.status === "direcionado" && p.divisoes[0].destinoId === D59.id && !!p.divisoes[0].conta, motivo(x, 1));
}
l = linha(x, REP_MAQ59, 1); ch = l ? chave(l) : {};
t("11. chave Pix da conta do CNPJ 59 volta para a representante (tipo " + (ch.tipo || "?") + ", banco " + (ch.banco || "?") + ")", !!l && l.enviada === true && ch.tem === true, JSON.stringify(ch));
t("o Pix ficou no CNPJ da maquininha (nunca outro CNPJ)", (pedido(x, 1).autoDirecionamento || {}).cnpj === "59" && /^maquininha-cnpj-59$/.test((pedido(x, 1).autoDirecionamento || {}).regra || ""));

console.log("\n3. Pix complementar de link do CNPJ 59");
limpar();
// o link do acerto já definido pelo Financeiro no CNPJ 59 (como fica depois que o link é direcionado), só no arquivo temporário
const pidL = "hml" + process.pid + "link";
await gravarModulo("pag", { ["lf_LFR_P" + REP_SEM.kit]: { id: "LFR_P" + REP_SEM.kit, origem: "rep", pedidoRep: REP_SEM.kit, nome: REP_SEM.rev, por: REP_SEM.nome, etapaComprovantes: true, finalizado: true, linhas: [{ tipo: "pagamento", forma: "link", valor: 500, isento: false, pid: pidL, parcelas: 1, data: "", pedidoTs: Date.now(), enviada: true, partes: [{ descricao: D59.nome, valor: 500, comprovante: null, ok: false }] }] } }, "chaves", "homologação");
{ const pix = { forma: "pix", valor: 700 }, c = envio(REP_SEM, [pix]); c["lf_LFR_P" + REP_SEM.kit].linhas.unshift({ tipo: "pagamento", forma: "link", valor: 500, pid: pidL, parcelas: 1, partes: [{ descricao: "", valor: 500, comprovante: null, ok: false }] });
  const opc = { dpc: regras({}, {}), sc: scHoje || undefined }, r = await gravarPagRep(c, eu(REP_SEM), opc); x = { r, chaves: c, opc, pag: [pix] }; }
p = pedido(x); l = linha(x, REP_SEM);
t("3. Pix de R$ 700,00 na conta mais negativa do CNPJ 59, pela regra do link (" + (p.autoRegra || "") + ")" + (scHoje ? " [saldo com data simulada]" : ""), p.status === "direcionado" && (p.autoDirecionamento || {}).regra === "link-cnpj-59", motivo(x));
t("a linha do link, já definida pelo Financeiro, não foi alterada", ((overlay()["lf_LFR_P" + REP_SEM.kit] || {}).linhas || []).some((q) => q.pid === pidL && q.partes[0].descricao === D59.nome));

console.log("\n4 e 5. Getnet da Sorelly (representante sem maquininha própria)");
limpar(); x = await pedir(REP_SEM, [{ forma: "debito", valor: 400 }, { forma: "pix", valor: 300 }], regras({ getnetFixa: true }, {}));
p = pedido(x, 1); l = linha(x, REP_SEM, 1); ch = l ? chave(l) : {};
t("4. conta fixa ligada: Pix complementar para \"" + ((l && l.partes[0].descricao) || "") + "\" (" + (p.autoRegra || "") + ")", p.status === "direcionado" && (p.autoDirecionamento || {}).regra === "getnet-fixa" && /ita[uú]/i.test((l && l.partes[0].descricao) || ""), motivo(x, 1));
t("4. chave Pix da conta fixa da Getnet volta para a representante (tipo " + (ch.tipo || "?") + ", banco " + (ch.banco || "?") + ")", ch.tem === true, JSON.stringify(ch));
t("4. o cartão sem maquininha própria continua na fila do Direcionar", pedido(x, 0).status === "fila");
limpar(); x = await pedir(REP_SEM, [{ forma: "debito", valor: 400 }, { forma: "pix", valor: 300 }], regras({ getnetFixa: false }, {}));
t("5. conta fixa desligada: o Pix fica na fila (" + motivo(x, 1) + ")", pedido(x, 1).status === "fila" && linha(x, REP_SEM, 1).enviada === false);
limpar(); x = await pedir(REP_SEM, [{ forma: "pix", valor: 300 }], regras({ getnetFixa: true }, {}));
t("5. a conta fixa da Getnet não vale para o Pix exclusivo (" + motivo(x) + ")", pedido(x).status === "fila");

console.log("\n10. conta inelegível");
const bloq = (sc.contas || []).find((c) => c.bloqueada && /^(34|46|59|67)$/.test(String(c.bloco)));
if (bloq) { const dB = dest((d) => d.tipo === "CNPJ" && String(d.cnpjId) === String(bloq.bloco)); limpar(); x = await pedir(REP_EXC, [{ forma: "pix", valor: 600 }], regras({}, { [REP_EXC.nome]: { temp: { destinoId: dB.id, conta: bloq.nome, duracao: "fixo", ate: "", ateTs: 0 } } }), scHoje);
  t("conta bloqueada no cadastro como conta de Pix exclusivo: fila (" + motivo(x) + ")", pedido(x).status === "fila"); }
else console.log("  (sem conta bloqueada no cadastro real: o caso é coberto pelo teste isolado)");

// conferência final: o banco oficial não mudou e nenhuma chave do ensaio existe nele
limpar();
const resto = await consulta("select count(*)::int as n from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and (e.key like 'dp\\_rhml%' or e.key like 'rb\\_%')");
const dpcDepois = await mod("dpc");
t("nada ficou no banco: nenhum pedido do ensaio, nenhuma rodada gravada e as regras (dpc) iguais", resto.rows[0].n === (await consulta("select count(*)::int as n from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key like 'rb\\_%'")).rows[0].n && JSON.stringify(dpcDepois) === JSON.stringify(dpc0) && !fs.existsSync(ARQ));
console.log("\n" + ok + " ok, " + falha + " falha(s)");
try { await pool().end(); } catch { /* pool da simulação */ }
process.exit(falha ? 1 : 0);
