// TESTE DE CONCORRÊNCIA DA TRAVA ATÔMICA DOS ACERTOS (diretoria, 05/12/2026: "a trava atual ainda permite dois salvamentos simultâneos").
// Roda a gravação DE VERDADE do servidor (gravarComCliente, src/server/estado-modulo.js) e as travas (trava-acertos.js, trava-creditos.js) contra um banco SIMULADO em memória.
// O banco simulado imita o que importa do Postgres para esta trava:
//   - transação: o que uma gravação escreve só aparece para as outras depois do commit (READ COMMITTED);
//   - "select ... for update" na linha do módulo: quem chega depois ESPERA o commit ou o rollback de quem chegou antes;
//   - cada consulta demora um tempo sorteado, para as gravações simultâneas se misturarem de verdade.
// Não toca em banco real, servidor nem acerto real. Uso: node scripts/testar-trava-acertos-atomica.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
delete process.env.DATABASE_URL;   // garantia: este teste nunca abre conexão
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { gravarComCliente } = await jiti.import("@/server/estado-modulo");
const { protegerAcertosRepetidos, acertoDoMesmoKit } = await jiti.import("@/server/trava-acertos");
const { protegerCreditoAci, limitarCreditoDoAcerto, tirarEdicaoDeCredito } = await jiti.import("@/server/trava-creditos");
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { contaDoRegistro, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const { faltaDe, pagoDe } = await jiti.import("@/apps/montagem/domain/comissoes");
const K = await jiti.import("@/apps/montagem/domain/credito-acerto");
const { pendenciasDoAcerto } = await jiti.import("@/apps/montagem/domain/inadimplencia");
const { diff } = await jiti.import("@/apps/montagem/lib/estado-patch");

let ok = 0, erro = 0; const falhas = [];
const confere = (nome, cond, extra) => { if (cond) ok++; else { erro++; falhas.push(nome + (extra !== undefined ? " -> " + extra : "")); } };
const titulo = (t) => console.log(t);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- banco simulado ----------
function bancoSimulado(inicial) {
  const base = { conteudo: Object.assign({}, inicial || {}), versao: 0 }, log = [];
  let dono = null; const fila = [];
  const soltar = (cli) => { if (dono === cli) { dono = null; fila.splice(0).forEach((r) => r()); } };
  function cliente() {
    const cli = { pend: null, versaoPend: null, async query(sql, params) {
      await espera(Math.random() * 3);
      sql = String(typeof sql === "string" ? sql : sql.text).trim();
      const visivel = () => Object.assign({}, base.conteudo, cli.pend || {});
      const acertosVivos = () => Object.keys(visivel()).filter((k) => k.startsWith("a_") && visivel()[k] && typeof visivel()[k] === "object" && visivel()[k].tipo === "acerto");
      if (/^begin/i.test(sql)) { cli.pend = {}; cli.versaoPend = null; return { rows: [] }; }
      if (/^commit/i.test(sql)) { Object.assign(base.conteudo, cli.pend || {}); if (cli.versaoPend != null) base.versao = cli.versaoPend; cli.pend = null; soltar(cli); return { rows: [] }; }
      if (/^rollback/i.test(sql)) { cli.pend = null; cli.versaoPend = null; soltar(cli); return { rows: [] }; }
      if (/^insert into sorelly\.estado_modulo \(/i.test(sql)) return { rows: [] };
      if (/for update/i.test(sql)) {
        while (dono && dono !== cli) await new Promise((r) => fila.push(r));   // espera quem travou antes
        dono = cli;
        if (/as parte/i.test(sql)) { const v = visivel(), parte = {}; (params[1] ? params[1] : Object.keys(v)).forEach((k) => { if (k in v) parte[k] = JSON.parse(JSON.stringify(v[k])); }); return { rows: [{ parte, versao: base.versao }] }; }
        return { rows: [{ versao: base.versao }] };
      }
      if (/unnest/i.test(sql)) return { rows: params[0].filter((k) => k in visivel()).map((k) => ({ chave: k })) };
      if (/internoId' = any/i.test(sql)) { const v = visivel(); return { rows: acertosVivos().filter((k) => params[0].includes(v[k].internoId) && !v[k]._apagado && !v[k].cancelado).map((k) => ({ chave: k, interno: v[k].internoId })) }; }
      if (/lower\(btrim/i.test(sql)) { const v = visivel(); return { rows: acertosVivos().filter((k) => params[0].includes(String(v[k].rev || "").toLowerCase().trim())).map((k) => ({ reg: JSON.parse(JSON.stringify(v[k])) })) }; }
      if (/^update sorelly\.estado_modulo set conteudo/i.test(sql)) { Object.assign(cli.pend, JSON.parse(params[1])); cli.versaoPend = base.versao + 1; return { rows: [{ versao: cli.versaoPend }] }; }
      if (/^insert into sorelly\.estado_modulo_log/i.test(sql)) { log.push({ versao: params[1], tipo: params[2] }); return { rows: [] }; }
      throw new Error("consulta não prevista no banco simulado: " + sql.slice(0, 80));
    } };
    return cli;
  }
  // gravação NOVA: a rota entrega as travas em `antes` (dentro da transação, módulo travado), igual a app/api/estado/[modulo]/route.js
  async function gravar(chegou, modo, opt) {
    let ignoradas = [], credito = [];
    const antes = async (q) => { if (opt && opt.falhaNoMeio) throw new Error("queda de conexão no meio"); ignoradas = await protegerAcertosRepetidos(chegou, modo, q); credito = await protegerCreditoAci(chegou, modo, q); };
    const versao = await gravarComCliente(cliente(), "aci", chegou, modo, "teste", undefined, {}, antes);
    return { versao, ignoradas, credito };
  }
  // gravação ANTIGA (a que foi corrigida): conferia ANTES de abrir a transação, fora da trava
  async function gravarAntiga(chegou, modo) {
    const solta = cliente(); const ignoradas = await protegerAcertosRepetidos(chegou, modo, (s, p) => solta.query(s, p));
    const versao = await gravarComCliente(cliente(), "aci", chegou, modo, "teste", undefined, {});
    return { versao, ignoradas };
  }
  const acertosDe = (interno) => Object.keys(base.conteudo).filter((k) => base.conteudo[k] && base.conteudo[k].tipo === "acerto" && base.conteudo[k].internoId === interno);
  return { base, log, gravar, gravarAntiga, acertosDe };
}

// ---------- registros de exemplo (mesma conta do sistema) ----------
const V1 = C.novaVersaoRegras({ id: "rv20261027", vigenciaDesde: "2026-10-27" });
const registro = (id, rev, data, form, extraReg) => { const ct = contaDoRegistro({ versaoBase: V1, modalidade: "padrao", especial: null, vez: 0, form: Object.assign({}, FORM_ACERTO_VAZIO, form), condicionais: [], autoPecas: true, dividaAnterior: 0, dataAcerto: data });
  return Object.assign({ id, rev, tipo: "acerto", origem: "interno", data, hora: "10:00", modalidade: "padrao", regrasVersaoId: "rv20261027", pagamentos: form.pagamentos || [], excedenteBrinde: ct.excedenteBrinde, contaUnica: true, totalAPagar: ct.totalAPagar, cobrancasAParte: ct.cobrancasAParte, abatidoDivida: 0 }, ct.res, extraReg || {}); };
const pix = (v, conf) => Object.assign({ forma: "pix", valor: v, data: "2026-12-01" }, conf ? { confirmado: true } : {});
let n = 1796000000000; const novoId = () => "AC" + (n += 7);
const acerto = (interno, extra) => { const id = novoId(); return registro(id, "Rev " + interno, "2026-12-05", { vendaBruta: 1000, pagamentos: [pix(600, false)] }, Object.assign({ internoId: interno }, extra)); };
const novo = (reg) => ({ ["a_" + reg.id]: { $set: reg } });

titulo("1. A falha que existia: conferência fora da transação deixa passar dois salvamentos simultâneos");
{ let rodadasComRepetido = 0;
  for (let i = 0; i < 20; i++) { const b = bancoSimulado(); await Promise.all([b.gravarAntiga(novo(acerto("IRV1")), "patch"), b.gravarAntiga(novo(acerto("IRV1")), "patch")]); if (b.acertosDe("IRV1").length > 1) rodadasComRepetido++; }
  confere("o jeito antigo duplica com dois salvamentos juntos (o teste enxerga a falha)", rodadasComRepetido > 0, rodadasComRepetido + " de 20 rodadas");
  console.log("   jeito antigo: " + rodadasComRepetido + " de 20 rodadas gravaram o acerto em dobro"); }

titulo("2. Trava atômica: 2 a 8 salvamentos simultâneos do mesmo atendimento, 200 rodadas");
{ let piores = 0, semVencedor = 0, recusasErradas = 0, pendDup = 0;
  for (let i = 0; i < 200; i++) {
    const b = bancoSimulado(), quantos = 2 + (i % 7), regs = Array.from({ length: quantos }, () => acerto("IRV1"));
    const res = await Promise.all(regs.map((r) => b.gravar(novo(r), "patch")));
    const guardados = b.acertosDe("IRV1");
    if (guardados.length > 1) piores++; if (guardados.length < 1) semVencedor++;
    if (res.filter((x) => x.ignoradas.length === 0).length !== 1 || res.filter((x) => x.ignoradas.length === 1).length !== quantos - 1) recusasErradas++;
    // inadimplência: nasce do registro gravado (uma dívida por acerto). Um acerto só = no máximo uma dívida.
    const dividas = guardados.reduce((t, k) => t + pendenciasDoAcerto(b.base.conteudo[k]).length, 0);
    if (dividas > 1) pendDup++;
  }
  confere("nunca fica mais de um acerto por atendimento", piores === 0, piores + " rodadas com repetido");
  confere("sempre fica exatamente um (o primeiro que chegou)", semVencedor === 0, semVencedor);
  confere("um vencedor e os outros avisados (ignoradas)", recusasErradas === 0, recusasErradas);
  confere("um acerto só = uma dívida só na inadimplência", pendDup === 0, pendDup); }

titulo("3. Vários aparelhos, atendimentos diferentes ao mesmo tempo: ninguém é barrado por engano");
{ const b = bancoSimulado(), regs = Array.from({ length: 12 }, (_, i) => acerto("IRV" + (100 + i)));
  const res = await Promise.all(regs.map((r) => b.gravar(novo(r), "patch")));
  confere("12 atendimentos, 12 acertos", regs.every((r) => ("a_" + r.id) in b.base.conteudo) && res.every((x) => x.ignoradas.length === 0));
  confere("12 versões, uma por gravação (nenhuma gravação perdida)", b.base.versao === 12, b.base.versao); }

titulo("4. Reenvio depois de falha de conexão");
{ const b = bancoSimulado(), r = acerto("IRV1");
  let caiu = false; try { await b.gravar(novo(r), "patch", { falhaNoMeio: true }); } catch { caiu = true; }
  confere("a gravação que caiu não deixa nada gravado", caiu && b.acertosDe("IRV1").length === 0 && b.base.versao === 0);
  const r1 = await b.gravar(novo(r), "patch");
  confere("a trava foi solta: o reenvio grava", r1.ignoradas.length === 0 && b.acertosDe("IRV1").length === 1 && b.base.versao === 1);
  const r2 = await b.gravar(novo(r), "patch");
  confere("mandar o MESMO registro de novo não duplica nem muda a versão", r2.ignoradas.length === 0 && b.acertosDe("IRV1").length === 1 && b.base.versao === 1, b.base.versao);
  const juntos = await Promise.all([b.gravar(novo(r), "patch"), b.gravar(novo(r), "patch"), b.gravar(novo(r), "patch")]);
  confere("três reenvios juntos do mesmo registro: um acerto, mesma versão", b.acertosDe("IRV1").length === 1 && b.base.versao === 1 && juntos.every((x) => x.ignoradas.length === 0));
  const outro = Object.assign({}, r, { id: novoId() });   // a tela recarregou e gerou outro código para o mesmo atendimento
  const r3 = await b.gravar(novo(outro), "patch");
  confere("reenvio com OUTRO código não entra", r3.ignoradas.length === 1 && b.acertosDe("IRV1").length === 1 && r3.ignoradas[0].ja === "a_" + r.id); }

titulo("5. Cliques repetidos em Finalizar (cinco, sem esperar)");
{ const b = bancoSimulado(), ps = []; for (let i = 0; i < 5; i++) { ps.push(b.gravar(novo(acerto("IRV7")), "patch")); await espera(1); }
  await Promise.all(ps);
  confere("cinco cliques, um acerto", b.acertosDe("IRV7").length === 1); }

titulo("6. Tela antiga (registro inteiro, sem diferença) junto com tela nova");
{ const b = bancoSimulado(), a1 = acerto("IRV9"), a2 = acerto("IRV9");
  await Promise.all([b.gravar({ ["a_" + a1.id]: a1 }, "chaves"), b.gravar(novo(a2), "patch")]);
  confere("um acerto só", b.acertosDe("IRV9").length === 1); }

titulo("7. Editar o acerto gravado continua passando (conferir recebimento, pagamento)");
{ const b = bancoSimulado(), r = acerto("IRV1"); await b.gravar(novo(r), "patch");
  const depois = Object.assign({}, r, { recebimento: { ok: true } });
  const res = await Promise.all([b.gravar({ ["a_" + r.id]: diff(r, depois) }, "patch"), b.gravar(novo(acerto("IRV1")), "patch")]);
  confere("edição entra e o repetido não", b.base.conteudo["a_" + r.id].recebimento.ok === true && b.acertosDe("IRV1").length === 1 && res[1].ignoradas.length === 1); }

titulo("8. Os registros repetidos antigos não são mexidos");
{ const v1 = acerto("IRV1"), v2 = acerto("IRV1"), b = bancoSimulado({ ["a_" + v1.id]: v1, ["a_" + v2.id]: v2 }), antes = JSON.stringify(b.base.conteudo);
  await Promise.all([b.gravar(novo(acerto("IRV1")), "patch"), b.gravar(novo(acerto("IRV1")), "patch")]);
  confere("os dois antigos ficam iguais e nenhum novo entra", JSON.stringify(b.base.conteudo) === antes); }

titulo("9. Crédito de pagamento a mais: dois acertos usando o MESMO crédito ao mesmo tempo");
{ const REV = "Maria da Silva";
  const origem = registro("AC_ORIGEM", REV, "2026-11-10", { vendaBruta: 1000, pagamentos: [pix(700, true)] }, { internoId: "IRV50" });   // devido 650, pagou 700 confirmado: crédito 50
  confere("crédito de origem R$ 50,00", K.creditoPagamentoDisponivel([origem], REV) === 50);
  const usa = (interno) => registro(novoId(), REV, "2026-12-05", { vendaBruta: 1000, pagamentos: [pix(600, false)], creditoPagamento: { itens: [{ origemId: "AC_ORIGEM", valor: 50 }] } }, { internoId: interno });
  let passou = 0, somaErrada = 0, faltaErrada = 0;
  for (let i = 0; i < 100; i++) {
    const b = bancoSimulado({ a_AC_ORIGEM: origem }), u1 = usa("IRV51"), u2 = usa("IRV52");
    confere("o acerto chega quitado com o crédito (pago 650)", pagoDe(u1) === 650 && faltaDe(u1) === 0);
    await Promise.all([b.gravar(novo(u1), "patch"), b.gravar(novo(u2), "patch")]);
    const g1 = b.base.conteudo["a_" + u1.id], g2 = b.base.conteudo["a_" + u2.id];
    if (!g1 || !g2) { passou++; continue; }   // os dois ACERTOS entram (atendimentos diferentes); só o crédito é disputado
    const usado = ((g1.creditoPagamento || {}).usado || 0) + ((g2.creditoPagamento || {}).usado || 0);
    if (Math.abs(usado - 50) > 0.005) somaErrada++;
    const perdeu = (g1.creditoPagamento || {}).recusado ? g1 : g2;
    if (!(perdeu.creditoPagamento.recusado === 50 && faltaDe(perdeu) === 50 && K.creditoPagamentoDisponivel([origem, g1, g2], REV) === 0)) faltaErrada++;
  }
  confere("os dois acertos são gravados (o atendimento não trava)", passou === 0, passou);
  confere("o crédito de R$ 50,00 é usado uma vez só, em 100 rodadas", somaErrada === 0, somaErrada);
  confere("quem ficou sem o crédito mostra R$ 50,00 de falta e a marca do recusado; saldo do crédito zerado", faltaErrada === 0, faltaErrada);
  // crédito parcial: saldo 50, um usa 30 e outro pede 40 → o segundo leva 20
  const b = bancoSimulado({ a_AC_ORIGEM: origem });
  const p1 = registro(novoId(), REV, "2026-12-05", { vendaBruta: 1000, pagamentos: [pix(620, false)], creditoPagamento: { itens: [{ origemId: "AC_ORIGEM", valor: 30 }] } }, { internoId: "IRV61" });
  await b.gravar(novo(p1), "patch");
  const p2 = registro(novoId(), REV, "2026-12-05", { vendaBruta: 1000, pagamentos: [pix(610, false)], creditoPagamento: { itens: [{ origemId: "AC_ORIGEM", valor: 40 }] } }, { internoId: "IRV62" });
  const rp = await b.gravar(novo(p2), "patch"), g2 = b.base.conteudo["a_" + p2.id];
  confere("saldo parcial: o segundo leva só os R$ 20,00 que sobraram", g2.creditoPagamento.usado === 20 && g2.creditoPagamento.recusado === 20 && rp.credito.length === 1 && faltaDe(g2) === 20, JSON.stringify(g2.creditoPagamento));
  const de_novo = await b.gravar(novo(Object.assign({}, p1)), "patch");
  confere("reenvio do acerto que usou o crédito não perde o crédito dele", b.base.conteudo["a_" + p1.id].creditoPagamento.usado === 30 && de_novo.credito.length === 0);
  // crédito ainda não confirmado, de outra revendedora, ou inventado: não entra
  const naoConf = registro("AC_NC", "Joana Souza", "2026-11-10", { vendaBruta: 1000, pagamentos: [pix(700, false)] }, { internoId: "IRV70" });
  const b2 = bancoSimulado({ a_AC_NC: naoConf, a_AC_ORIGEM: origem });
  const j = registro(novoId(), "Joana Souza", "2026-12-05", { vendaBruta: 1000, pagamentos: [pix(600, false)], creditoPagamento: { itens: [{ origemId: "AC_NC", valor: 50 }] } }, { internoId: "IRV71" });
  await b2.gravar(novo(j), "patch");
  confere("pagamento a mais ainda não confirmado não vira crédito no servidor", b2.base.conteudo["a_" + j.id].creditoPagamento.usado === 0 && b2.base.conteudo["a_" + j.id].creditoPagamento.recusado === 50);
  const j2 = registro(novoId(), "Joana Souza", "2026-12-05", { vendaBruta: 1000, pagamentos: [pix(600, false)], creditoPagamento: { itens: [{ origemId: "AC_ORIGEM", valor: 50 }] } }, { internoId: "IRV72" });
  await b2.gravar(novo(j2), "patch");
  confere("crédito de outra revendedora não entra", b2.base.conteudo["a_" + j2.id].creditoPagamento.usado === 0);
  // depois de gravado, a tela não muda o crédito
  const op = diff(g2, Object.assign({}, g2, { creditoPagamento: { usado: 40, itens: [{ origemId: "AC_ORIGEM", valor: 40 }] }, obs: "x" }));
  await b.gravar({ ["a_" + p2.id]: op }, "patch");
  confere("edição da tela não aumenta o crédito de acerto gravado (o resto da edição entra)", b.base.conteudo["a_" + p2.id].creditoPagamento.usado === 20 && b.base.conteudo["a_" + p2.id].obs === "x", JSON.stringify(b.base.conteudo["a_" + p2.id].creditoPagamento));
  confere("tirarEdicaoDeCredito não mexe em registro inteiro", tirarEdicaoDeCredito({ $set: { creditoPagamento: {} } }) === false);
  confere("limitarCreditoDoAcerto sem crédito devolve o mesmo registro", limitarCreditoDoAcerto(origem, []).reg === origem); }

titulo("10. Admin das representantes: o mesmo kit não ganha dois acertos");
{ const a1 = { tipo: "acerto", kitId: "K1", rev: "Rev K" }, guardado = { a_X1: a1 };
  confere("segundo acerto do mesmo kit é reconhecido", acertoDoMesmoKit(guardado, {}, "a_X2", { tipo: "acerto", kitId: "K1" }) === "a_X1");
  confere("o mesmo registro (mesma chave) passa", acertoDoMesmoKit(guardado, {}, "a_X1", a1) === null);
  confere("outro kit passa", acertoDoMesmoKit(guardado, {}, "a_X2", { tipo: "acerto", kitId: "K2" }) === null);
  confere("dois no mesmo envio: o segundo é reconhecido", acertoDoMesmoKit({}, { a_X1: a1 }, "a_X2", { tipo: "acerto", kitId: "K1" }) === "a_X1");
  confere("acerto reaberto (cancelado) não segura o kit", acertoDoMesmoKit({ a_X1: Object.assign({}, a1, { cancelado: { reaberto: true } }) }, {}, "a_X2", { tipo: "acerto", kitId: "K1" }) === null);
  confere("apagado não segura o kit", acertoDoMesmoKit({ a_X1: { _apagado: true } }, {}, "a_X2", { tipo: "acerto", kitId: "K1" }) === null);
  confere("entrega de kit novo não é acerto", acertoDoMesmoKit({ a_X1: { tipo: "kit_novo_entrega", kitId: "K1" } }, {}, "a_X2", { tipo: "acerto", kitId: "K1" }) === null);
  confere("acerto sem kit não é barrado aqui", acertoDoMesmoKit(guardado, {}, "a_X2", { tipo: "acerto" }) === null); }

if (falhas.length) { console.log("\nFALHAS:"); falhas.forEach((f) => console.log(" - " + f)); }
console.log("\nRESUMO: " + ok + " certos, " + erro + " errados"); if (erro) process.exit(1);
