// CASOS OBRIGATÓRIOS DO SALDO DE FORNECEDORES contra o MOTOR REAL (agente E · Qualidade, 20/12/2026).
// Cada caso roda os mesmos eventos no motor (pf.js, posicao-estado.js, trava-saldo-fornecedor.js) e no modelo de referência (scripts/lib/referencia-saldo.mjs).
// Resultado de cada caso: PASSA · FALHA · NÃO COBERTO PELO MOTOR (com arquivo:linha). Nada toca o banco; dados 100% sintéticos; data congelada em 20/12/2026.
// Rodar: node --import ./scripts/lib/alias-src.mjs scripts/testar-casos-obrigatorios-saldo.mjs
// Relatório em arquivo: só com a variável SALDO_SAIDA=<pasta fora do Git>. Os casos listados em "casos" de scripts/lib/saldo-divergencias-conhecidas.json são diferenças entre a especificação
// de referência e as REGRAS VIGENTES (decisão pendente da direção): aparecem como DECISÃO e não reprovam. --estrito reprova também esses.
import fs from "node:fs";
import path from "node:path";
import { carregarMotor, Mundo, C, R, HOJE, SAIDA, lerBase } from "./testar-propriedades-saldo.mjs";
import * as REF from "./lib/referencia-saldo.mjs";

const M = await carregarMotor(), $ = REF.reais, cent = REF.centavos;
// ONDE: a linha é procurada pelo TEXTO do código no momento da execução (o motor está sendo editado por outros agentes; número fixo ficaria velho)
const DOM = "src/apps/montagem/domain/", ANCORAS = {
  "pe:negociado": [DOM + "posicao-estado.js", "out[cd.chave] = posicaoCiclo({negociado:cd.total"], "pe:semPosicao": [DOM + "posicao-estado.js", "return {semPosicao:true"], "pe:vazio": [DOM + "posicao-estado.js", "if(!pf || !pf.fornecedores || !pf.lancamentos) return out"],
  "pe:linhasVazio": [DOM + "posicao-estado.js", "if(!pf || !pf.fornecedores || !pf.pedidos) return []"], "pe:dispLinha": [DOM + "posicao-estado.js", "export function dispDaLinha"], "pe:semVinc": [DOM + "posicao-estado.js", "export function reservaSemVinculo"],
  "pe:vinc": [DOM + "posicao-estado.js", 'vinc[String(l.origemPix).split("~")[0]] = 1'], "pe:saldo": [DOM + "posicao-estado.js", "saldo += Math.max(0, x.saldo)"], "pe:desconta": [DOM + "posicao-estado.js", "disponivel:r2(Math.max(0, disp-sv))"],
  "tr:semPosicao": ["src/server/trava-saldo-fornecedor.js", "if (pos.semPosicao) return"], "tr:limite": ["src/server/trava-saldo-fornecedor.js", "if (a.aumento <= pos.disponivel + 0.005) return"], "tr:voltar": ["src/server/trava-saldo-fornecedor.js", "const voltar ="],
  "tr:vazio": ["src/server/trava-saldo-fornecedor.js", "m[x.modulo] = x.conteudo || {}"], "tr:aumentos": ["src/server/trava-saldo-fornecedor.js", "export function aumentosPorDestino"], "tr:recusa": ["src/server/trava-saldo-fornecedor.js", 'motivo: a.autorizado ? "autorização só da direção"'],
  "rf:semPosicao": [DOM + "reserva-fornecedor.js", "if(pos.semPosicao) return"],
  "pm:falta": [DOM + "pf-mes.js", "if(!(falta>0.005) && !(todos && doMes && !porData)) return"], "pm:pago": [DOM + "pf-mes.js", "var pago = Math.min(pagoJanela(pf, j.chave), j.total)"], "pm:dest": [DOM + "pf-mes.js", "z.ativo && z.nome.toLowerCase().indexOf(base.toLowerCase())===0"],
  "pf:ajustar": [DOM + "pf.js", "function ajustarExcessos(pf){"], "pf:pagoJanela": [DOM + "pf.js", "function pagoJanela(pf, chave)"], "pf:posteriores": [DOM + "pf.js", "k.limite<=j.limite || !veio[k.chave]"], "pf:fixa": [DOM + "pf.js", "var fixo = function(j)"],
  "pf:reabre": [DOM + "pf.js", 'if(jaP && jaP.retirado && jaP.retiradoMotivo==="reabertura"){ delete jaP.retirado'], "pf:dedupe": [DOM + "pf.js", "já lançado à mão: vale o manual"], "pf:desfaz": [DOM + "pf.js", 'x.retiradoMotivo = "reabertura"; (x.hist'], "pf:pix_dir": [DOM + "pf.js", 'case "pix_dir": {'],
  "pf:lanc_add": [DOM + "pf.js", 'case "lanc_add"'], "pf:lanc_del": [DOM + "pf.js", 'case "lanc_del"'], "pf:lanc_conferido": [DOM + "pf.js", 'case "lanc_conferido"'], "pf:mqParcela": [DOM + "pf.js", "function mqParcela(pf, m)"],
  "ed:legado": [DOM + "etapas-direcionar.js", "String(l.data) < SEM_CONFERENCIA_ANTES_DE ? 3 : 2"], "ed:conferido": [DOM + "etapas-direcionar.js", "if(!l || l.auto || l.conferido) return 3"],
  "po:r2": [DOM + "posicao-fornecedor.js", "var r2 = function(n)"], "po:ciclo": [DOM + "posicao-fornecedor.js", "var divida = r2(neg-aj-mq)"], "po:soma": [DOM + "posicao-fornecedor.js", "return posicaoCiclo(t)"], "po:avaliar": [DOM + "posicao-fornecedor.js", "export function avaliarDirecionamento"],
  "ng:linhas": [DOM + "pf-negociacao.js", "function linhasPixCiclo"],
  "em:forupdate": ["src/server/estado-modulo.js", "// trava a linha do módulo ANTES de conferir"], "em:mudou": ["src/server/estado-modulo.js", "if (!Object.keys(mudou).length)"], "em:trava": ["src/server/estado-modulo.js", "await travarSaldoFornecedor(c, guardado, novo, chaves"],
  "tela:disp": ["src/apps/montagem/pages/DirecionarPix.js", "var dispDe = function(x)"] };
const fontes = {};
const onde = (tag) => { const a = ANCORAS[tag]; if (!a) return "@" + tag + " (âncora desconhecida)"; const txt = fontes[a[0]] || (fontes[a[0]] = fs.readFileSync(a[0], "utf8").split("\n")); const i = txt.findIndex((l) => l.includes(a[1])); return a[0].replace(DOM, "") + ":" + (i < 0 ? "? (trecho mudou)" : i + 1); };
const resolve = (s) => String(s || "").replace(/@([a-z]+:[A-Za-z_0-9]+)/g, (_, g) => onde(g));
const res = [];
const reg = (id, nome, estado, esperado, obtido, evidencia) => { evidencia = resolve(evidencia); res.push({ id, nome, estado, esperado, obtido, evidencia: evidencia || "" }); console.log((estado === "PASSA" ? "  PASSA      " : estado === "FALHA" ? "  FALHA      " : estado === "NOTA" ? "  NOTA       " : estado === "DECISÃO" ? "  DECISÃO    " : "  NÃO COBERTO ") + id + " · " + nome + (estado === "PASSA" ? "" : "\n               esperado: " + esperado + "\n               obtido:   " + obtido + (evidencia ? "\n               onde:     " + evidencia : ""))); };
const DECISOES = new Set(process.argv.includes("--estrito") ? [] : (lerBase().casos || []));
const confere = (id, nome, cond, esperado, obtido, evidencia) => reg(id, nome, cond ? "PASSA" : DECISOES.has(id) ? "DECISÃO" : "FALHA", esperado, obtido, cond ? "" : evidencia);
const F = 10, D = "d10";
/** mundo + referência com um fornecedor (10) e as obrigações dadas [[limite, centavos]] */
function par(obrs, extraForn) {
  const cen = { fornecedores: [{ id: F, nome: "Fornecedor Sintetico Alfa" }].concat(extraForn || []), obrigacoes: obrs.map(([lim, v, f]) => ({ obr: (f || F) + "|" + lim, fornecedor: f || F, data: lim, valor: v, noHorizonte: lim <= "2026-12-31" })) };
  const m = new Mundo(M, cen), r = REF.novoEstado(); let n = 0;
  cen.obrigacoes.forEach((o) => REF.aplicar(r, Object.assign({ tipo: "obrigacao" }, o)));
  const ev = async (e) => { const x = Object.assign({ id: "c" + (++n), fornecedor: F }, e); return { ref: REF.aplicar(r, x), motor: await m.aplicar(x) }; };
  return { m, r, ev };
}
const pos = (m, lim, f) => m.leitura().porObr[(f || F) + "|" + lim];
const tri = (p) => "saldo " + $(p.saldoDevedor) + " · reserva " + $(p.reserva) + " · disponível " + $(p.disponivel);

console.log("\nCASOS OBRIGATÓRIOS");
// ───── 1, 2, 3 ─────
{ const { m, r, ev } = par([["2026-12-31", cent(50000)]]), k = F + "|2026-12-31";
  await ev({ tipo: "reservar", op: "A", valor: cent(30000) }); await ev({ tipo: "conferencia", op: "A" }); await ev({ tipo: "confirmar", op: "A" });
  await ev({ tipo: "reservar", op: "B", valor: cent(10000) }); await ev({ tipo: "conferencia", op: "B" });
  await ev({ tipo: "reservar", op: "C", valor: cent(5000) });
  let p = pos(m, "2026-12-31"), e = REF.posicao(r).porObr[k], d = m.leitura().porForn[F];
  confere("1", "R$ 50.000 negociados, 30.000 confirmados, 10.000 em conferência, 5.000 direcionados", p.saldoDevedor === 2000000 && p.reserva === 1500000 && p.disponivel === 500000 && d.disponivelDestino === 500000 && e.saldoDevedor === 2000000 && e.reserva === 1500000 && e.disponivel === 500000,
    "saldo R$ 20.000,00 · reserva R$ 15.000,00 · disponível R$ 5.000,00", tri(p) + " · disponível do destino " + $(d.disponivelDestino), "@pe:negociado");
  // o campo `saldo` de disponivelDoDestino não é o saldo devedor: já vem sem as reservas
  confere("1b", "disponivelDoDestino().saldo é o saldo devedor (R$ 20.000,00)", d.saldoDestino === 2000000, "R$ 20.000,00", $(d.saldoDestino) + " (é o que falta contando Direcionado e Conferência como pagos)", "@pe:saldo soma x.saldo, que vem de @pm:pago (pagoJanela conta Pix não confirmado)");
  await ev({ tipo: "confirmar", op: "B" }); p = pos(m, "2026-12-31"); e = REF.posicao(r).porObr[k];
  confere("2", "confirmar os R$ 10.000", p.saldoDevedor === 1000000 && p.reserva === 500000 && p.disponivel === 500000 && e.saldoDevedor === 1000000 && e.disponivel === 500000, "saldo R$ 10.000,00 · reserva R$ 5.000,00 · disponível R$ 5.000,00", tri(p), "@pe:negociado");
  const x = await ev({ tipo: "cancelar", op: "C" }); p = pos(m, "2026-12-31"); e = REF.posicao(r).porObr[k];
  confere("3", "cancelar a instrução restante sem pagamento", x.ref.ok && x.motor.ok && p.disponivel === 1000000 && p.reserva === 0 && e.disponivel === 1000000 && m.leitura().porForn[F].disponivelDestino === 1000000, "disponível R$ 10.000,00 · reserva R$ 0,00", tri(p), "@pf:desfaz"); }
// ───── 4 ─────
{ const { m, r } = par([["2026-12-31", cent(1000)]]);
  const pede = (op) => ({ id: "g" + op, tipo: "reservar", op, fornecedor: F, valor: cent(700), lancado: false });
  const [a, b] = await Promise.all([m.aplicar(pede("OP1")), m.aplicar(pede("OP2"))]);   // os dois ao mesmo tempo; a réplica grava um por vez, como o "for update"
  const ra = REF.aplicar(r, pede("OP1")), rb = REF.aplicar(r, pede("OP2"));
  const passou = [a, b].filter((x) => x.ok).length, rec = [a, b].find((x) => !x.ok);
  confere("4", "dois operadores disputam R$ 700 de um disponível de R$ 1.000, sem autorização", passou === 1 && rec && rec.disponivel === 30000 && ra.ok && !rb.ok && rb.disponivel === 30000, "um reserva R$ 700,00; o outro é recusado e recebe o novo disponível de R$ 300,00", passou + " passou(aram); o recusado recebeu " + (rec ? $(rec.disponivel) : "nada"), "@tr:limite");
  const c = await m.aplicar({ id: "g3", tipo: "reservar", op: rec === a ? "OP1" : "OP2", fornecedor: F, valor: cent(300), lancado: false });
  confere("4a", "o recusado reserva os R$ 300 informados", c.ok && m.leitura().porForn[F].disponivelDestino === 0, "passa; disponível R$ 0,00", (c.ok ? "passou" : "recusado") + "; disponível " + $(m.leitura().porForn[F].disponivelDestino), "@tr:limite");
  reg("4b", "a serialização das duas gravações no banco (select ... for update)", "NÃO COBERTO", "executar gravarComCliente com duas conexões reais", "só leitura de código: a fila deste teste faz o papel da trava de linha; sem banco não há como provar a trava real", "@em:forupdate");
  // variação: o primeiro já virou lançamento e tomou TUDO; o segundo pede R$ 700
  const v = par([["2026-12-31", cent(1000)]]); await v.ev({ tipo: "reservar", op: "OP1", valor: cent(1000) }); const antes = v.m.leitura().porForn[F];
  const s = await v.ev({ tipo: "reservar", op: "OP2", valor: cent(700) }), dep = v.m.leitura().porObr[F + "|2026-12-31"];
  confere("4c", "disponível R$ 0,00 (tudo reservado): segundo operador pede R$ 700 sem autorização", !s.ref.ok && !s.motor.ok, "recusado; disponível R$ 0,00", (s.motor.ok ? "ACEITO" : "recusado") + " · antes o motor informava disponível " + $(antes.disponivelDestino) + " com semPosicao=" + antes.semPosicao + " · depois: reserva " + $(dep.reserva) + " para dívida de " + $(dep.divida),
    "@pm:falta (janela coberta por Pix NÃO confirmado sai da lista) → @pe:semPosicao (sem linha = semPosicao) → @tr:semPosicao (semPosicao = não confere); o mesmo em @rf:semPosicao"); }
// ───── 5 ─────
{ const { m, ev } = par([["2026-12-31", cent(1000)]]); await ev({ tipo: "reservar", op: "A", valor: cent(400) });
  const l0 = m.leitura(), dp0 = JSON.stringify(m.dp), n0 = m.pf.lancamentos.length;
  const fora = await m.gravar({ dp_A: JSON.parse(JSON.stringify(m.dp.dp_A)) }, true), again = m.vincular("A");   // a MESMA gravação de novo (a resposta se perdeu)
  confere("5", "reenviar a MESMA gravação do Direcionar (pedido + ponte pix_dir)", fora.length === 0 && JSON.stringify(m.dp) === dp0 && m.pf.lancamentos.length === n0 && !again.ok && JSON.stringify(m.leitura()) === JSON.stringify(l0), "uma operação, uma reserva, nenhum efeito extra", "recusas da trava: " + fora.length + " · lançamentos " + n0 + " → " + m.pf.lancamentos.length + " · posição " + (JSON.stringify(m.leitura()) === JSON.stringify(l0) ? "igual" : "MUDOU"), "@tr:aumentos · @pf:pix_dir");
  await ev({ tipo: "conferencia", op: "A" }); await ev({ tipo: "confirmar", op: "A" }); const l1 = m.leitura(), r2 = m.reduz({ op: "lanc_conferido", id: m.lancDe("A").id, conferido: true });
  confere("5a", "reenviar a confirmação: a baixa acontece uma vez", !r2.ok && JSON.stringify(m.leitura()) === JSON.stringify(l1) && l1.porObr[F + "|2026-12-31"].confirmados === 40000, "confirmados R$ 400,00 (uma baixa)", "confirmados " + $(m.leitura().porObr[F + "|2026-12-31"].confirmados), "@pf:lanc_conferido");
  reg("5b", "reenvio da mesma gravação no SERVIDOR (PUT do módulo repetido)", "NÃO COBERTO", "a segunda gravação idêntica não cria versão nem efeito", "só leitura de código: a gravação é por estado (chave do módulo); conteúdo igual não gera versão nova. Não há chave de idempotência por operação. Sem banco não foi executado", "@em:mudou");
  // o mesmo pagamento lançado duas vezes à mão em Negociações (clique repetido): o motor não tem chave para reconhecer
  const acao = { op: "lanc_add", valor: 100, data: HOJE, revendedora: "Ana Sintetica", chave: F + "|2026-12-31", conta: "Conta Sintetica", arqNome: "comprovante.pdf", arqKey: "an_sint000001", por: "financeiro" };
  m.reduz(acao); const n1 = m.pf.lancamentos.length; m.reduz(acao); const n2 = m.pf.lancamentos.length;
  reg("5c", "a mesma AÇÃO de lançar pagamento manual repetida (mesmo valor, data, nome, conta e comprovante)", n2 === n1 ? "PASSA" : "NÃO COBERTO", "um lançamento só", (n2 - n1 + 1) + " lançamentos iguais (reserva em dobro: " + $(m.leitura().porObr[F + "|2026-12-31"].reserva) + ")", "@pf:lanc_add (não tem id de operação nem confere repetição)"); }
// ───── 6 ─────
{ const { m, r, ev } = par([["2026-12-10", cent(700)], ["2026-12-20", cent(3000)]]);
  await ev({ tipo: "reservar", op: "U", valor: cent(1700) });
  const cds = {}; M.cartoesLancamento(m.pf, "2026-12").grupos.forEach((g) => g.cards.forEach((cd) => { cds[cd.chave] = M.linhasPixCiclo(m.pf, cd, []).map((x) => ({ valor: C(x.valor), k: x.k, n: x.n })); }));
  const a = cds[F + "|2026-12-10"] || [], b = cds[F + "|2026-12-20"] || [], originais = m.pf.lancamentos.filter((l) => !l.auto && l.origemPix).length, pr = REF.partesDaOperacao(r, "U").map((x) => x.texto).join(" e ");
  const txt = (x) => x.map((y) => "(" + y.k + "/" + y.n + ") " + $(y.valor)).join(", ") || "nada";
  confere("6", "um Pix de R$ 1.700 com saldo anterior de R$ 700 e próxima parcela de R$ 3.000 (mesmo mês)", a.length === 1 && b.length === 1 && a[0].valor === 70000 && a[0].k === 1 && a[0].n === 2 && b[0].valor === 100000 && b[0].k === 2 && b[0].n === 2 && originais === 1 && pr === "(1/2) R$ 700,00 e (2/2) R$ 1.000,00",
    "(1/2) R$ 700,00 na anterior e (2/2) R$ 1.000,00 na próxima; uma operação original", "anterior: " + txt(a) + " · próxima: " + txt(b) + " · operações originais: " + originais, "@ng:linhas");
  await ev({ tipo: "confirmar", op: "U" }); const p1 = pos(m, "2026-12-10"), p2 = pos(m, "2026-12-20");
  confere("6a", "depois de confirmar: anterior quitada, faltam R$ 2.000 na próxima", p1.saldoDevedor === 0 && p2.saldoDevedor === 200000 && p2.negociado === 300000, "anterior R$ 0,00 · próxima R$ 2.000,00 · negociado da próxima R$ 3.000,00", "anterior " + $(p1.saldoDevedor) + " · próxima " + $(p2.saldoDevedor) + " · negociado da próxima " + $(p2.negociado), "@pe:negociado");
  // a mesma situação com as duas obrigações em MESES diferentes
  const v = par([["2026-11-30", cent(700)], ["2026-12-10", cent(3000)]]); await v.ev({ tipo: "reservar", op: "U", valor: cent(1700) });
  const q1 = pos(v.m, "2026-11-30"), q2 = pos(v.m, "2026-12-10"); const cd2 = M.cartoesLancamento(v.m.pf, "2026-12").grupos[0].cards[0], l2 = M.linhasPixCiclo(v.m.pf, cd2, []);
  confere("6b", "o mesmo Pix de R$ 1.700 com as obrigações em meses diferentes (30/11 e 10/12), ainda só Direcionado", q1.saldoDevedor === 70000 && q2.saldoDevedor === 300000 && q1.negociado === 70000 && q2.negociado === 300000 && q2.reserva === 100000,
    "30/11: negociado e saldo R$ 700,00 · 10/12: negociado e saldo R$ 3.000,00, reserva R$ 1.000,00 (2/2)", "30/11: negociado " + $(q1.negociado) + ", saldo " + $(q1.saldoDevedor) + ", reserva " + $(q1.reserva) + " · 10/12: negociado " + $(q2.negociado) + ", saldo " + $(q2.saldoDevedor) + ", reserva " + $(q2.reserva) + " · partes mostradas em 10/12: " + l2.length,
    "@pf:ajustar ajustarExcessos (usa @pf:pagoJanela: Pix NÃO confirmado já cria o ajuste \"Diferença enviada a mais\") + @pe:negociado (negociado = cd.total com o ajuste)"); }
// ───── 7 ─────
{ const { m, r, ev } = par([["2026-12-31", cent(423)], ["2027-01-10", cent(1000)]]);
  const p0 = M.posicoesPorChave(m.est(), [{ id: "fp10-2026-12-31" }])[F + "|2026-12-31"], av = M.avaliarDirecionamento(p0, 1000, false);
  const x = await ev({ tipo: "reservar", op: "S", valor: cent(1000) });
  const y = await ev({ tipo: "reservar", op: "S2", valor: cent(423) });
  confere("7", "Pix de R$ 1.000 com R$ 423 disponíveis, SEM autorização", av.ok === false && C(av.max) === 42300 && C(av.excesso) === 57700 && !x.motor.ok && x.motor.disponivel === 42300 && !x.ref.ok && x.ref.excedente === 57700 && y.motor.ok && y.ref.ok,
    "destina R$ 423,00 e sobram R$ 577,00 para outro destino", "avaliarDirecionamento: máximo " + $(C(av.max)) + ", excesso " + $(C(av.excesso)) + " · servidor: o pedido de R$ 1.000,00 " + (x.motor.ok ? "PASSOU" : "foi recusado inteiro, com disponível " + $(x.motor.disponivel)) + " · reservar R$ 423,00 em seguida: " + (y.motor.ok ? "passa" : "recusado"), "@po:avaliar · @tr:recusa");
  reg("7a", "o servidor parte sozinho o Pix em R$ 423,00 (fornecedor) + R$ 577,00 (outro destino)", "NÃO COBERTO", "divisão automática do excedente não autorizado", "o servidor devolve o pedido inteiro ao que estava (fila, sem divisão); quem reparte é o operador", "@tr:voltar · @tr:recusa");
  const w = par([["2026-12-31", cent(423)], ["2027-01-10", cent(1000)]]); const z = await w.ev({ tipo: "reservar", op: "S", valor: cent(1000), autorizado: true });
  const antesConf = pos(w.m, "2027-01-10"); await w.ev({ tipo: "confirmar", op: "S" }); const a1 = pos(w.m, "2026-12-31"), a2 = pos(w.m, "2027-01-10"), e2 = REF.posicao(w.r).porObr[F + "|2027-01-10"];
  confere("7b", "com autorização: aplica R$ 1.000 e leva R$ 577 à próxima obrigação (depois de confirmar)", z.motor.ok && z.ref.ok && a1.saldoDevedor === 0 && a2.saldoDevedor === 42300 && e2.saldoDevedor === 42300 && w.m.leitura().porForn[F].credito === 0, "31/12 quitada · 10/01 deve R$ 423,00 · sem crédito", "31/12 " + $(a1.saldoDevedor) + " · 10/01 " + $(a2.saldoDevedor) + " · crédito " + $(w.m.leitura().porForn[F].credito), "@pf:ajustar");
  confere("7c", "com autorização, ANTES de confirmar: a próxima obrigação continua devendo R$ 1.000,00 (R$ 577,00 só reservados)", antesConf.saldoDevedor === 100000 && antesConf.reserva === 57700, "10/01: saldo R$ 1.000,00 · reserva R$ 577,00", "10/01: saldo " + $(antesConf.saldoDevedor) + " · reserva " + $(antesConf.reserva) + " · negociado " + $(antesConf.negociado), "@pf:ajustar (o ajuste nasce de Pix não confirmado) + @pe:negociado");
  const u = par([["2026-12-31", cent(423)]]); await u.ev({ tipo: "reservar", op: "S", valor: cent(1000), autorizado: true }); await u.ev({ tipo: "confirmar", op: "S" }); const cu = pos(u.m, "2026-12-31"), ru = REF.posicao(u.r);
  confere("7d", "com autorização e sem próxima obrigação: R$ 577 viram crédito identificável; o valor contratado não muda", cu.credito === 57700 && cu.saldoDevedor === 0 && ru.creditos.length === 1 && ru.creditos[0].valor === 57700 && cu.negociado === 42300, "crédito R$ 577,00 · negociado R$ 423,00", "crédito " + $(cu.credito) + " · negociado " + $(cu.negociado) + " · dívida " + $(cu.divida), "@pe:negociado (negociado = cd.total, que inclui o ajuste automático de R$ 577,00)"); }

console.log("\nCASOS ADVERSOS (cada um é um contraexemplo mínimo ou uma confirmação)");
// A1 reabrir + direcionar de novo
{ const { m, r, ev } = par([["2026-12-31", cent(3000)]]); await ev({ tipo: "reservar", op: "P", valor: cent(700) }); await ev({ tipo: "conferencia", op: "P" }); await ev({ tipo: "confirmar", op: "P" }); await ev({ tipo: "reabrir", op: "P" });
  const p1 = pos(m, "2026-12-31"); await ev({ tipo: "reservar", op: "P", valor: cent(700), autorizado: true }); const p2 = pos(m, "2026-12-31"), e = REF.posicao(r).porObr[F + "|2026-12-31"];
  confere("A1", "reabertura prevalece sobre a marca antiga: reabrir e direcionar de novo NÃO confirma sozinho", p1.confirmados === 0 && p2.confirmados === 0 && p2.reserva === 70000 && e.reserva === 70000, "depois de direcionar de novo: confirmados R$ 0,00 · reserva R$ 700,00 (precisa de nova conferência)", "depois de reabrir: confirmados " + $(p1.confirmados) + " · depois de direcionar de novo: confirmados " + $(p2.confirmados) + ", reserva " + $(p2.reserva), "@pf:reabre (pix_dir tira o retirado e deixa o conferido:true antigo) + @ed:conferido"); }
// A2 dois Pix iguais legítimos
{ const { m, ev } = par([["2026-12-31", cent(3000)]]);
  await ev({ tipo: "reservar", op: "M1", manual: true, obr: F + "|2026-12-31", autorizado: true, etapa: "conferencia", valor: cent(500), revendedora: "Maria Sintetica Um" });
  await ev({ tipo: "reservar", op: "D2", valor: cent(500), revendedora: "Maria Sintetica Dois" });
  const n = m.pf.lancamentos.filter((l) => !l.auto).length, Fm = m.leitura().porForn[F], c = await m.aplicar({ tipo: "confirmar", op: "D2" });
  confere("A2", "dois Pix legítimos de mesmo valor no mesmo dia (um lançado à mão, outro pelo Direcionar; revendedoras de mesmo primeiro nome)", n === 2 && c.ok, "dois lançamentos; o segundo pode ser conferido", n + " lançamento(s); o do Direcionar " + (m.lancDe("D2") ? "existe" : "NÃO foi criado (descartado como repetido do manual)") + "; fica como reserva sem vínculo de " + $(Fm.semVinculo) + " e não há o que conferir em Negociações", "@pf:dedupe (mesmo fornecedor, valor igual, até 5 dias, primeiro nome igual = \"já lançado à mão\")"); }
// A3 destino corrigido
{ const { m, ev } = par([["2026-12-31", cent(3000)]]); await ev({ tipo: "reservar", op: "P", valor: cent(1200) }); await ev({ tipo: "trocar_destino", op: "P" }); const Fm = m.leitura().porForn[F];
  confere("A3", "Pix com destino corrigido (não era deste fornecedor) deixa de reservar", Fm.reserva === 0 && Fm.disponivelDestino === 300000, "reserva R$ 0,00 · disponível R$ 3.000,00", "reserva " + $(Fm.reserva) + " (sem vínculo " + $(Fm.semVinculo) + ") · disponível " + $(Fm.disponivelDestino), "@pe:vinc (lançamento retirado não conta como vínculo; o pedido do Direcionar segue apontando para o fornecedor)"); }
// A4 estorno em Negociações com o pedido ainda direcionado
{ const { m, ev } = par([["2026-12-31", cent(3000)]]); await ev({ tipo: "reservar", op: "P", valor: cent(1200) }); await ev({ tipo: "conferencia", op: "P" }); m.reduz({ op: "lanc_del", id: m.lancDe("P").id, por: "financeiro" }); const Fm = m.leitura().porForn[F];
  reg("A4", "estornar o pagamento em Negociações (lanc_del) sem reabrir o pedido no Direcionar", Fm.reserva === 0 ? "PASSA" : "NOTA", "reserva R$ 0,00 (o estorno desfaz a reserva)", "reserva " + $(Fm.reserva) + " volta como \"sem vínculo\"; disponível " + $(Fm.disponivelDestino) + " · leitura alternativa: a instrução do Direcionar continua válida e por isso reserva", "@pf:lanc_del + @pe:semVinc"); }
// A5 manual retroativo
{ const { m, ev } = par([["2026-12-31", cent(3000)]]); await ev({ tipo: "reservar", op: "M", manual: true, obr: F + "|2026-12-31", autorizado: true, etapa: "conferencia", valor: cent(800), semComprovante: true, dataPix: "2026-10-15" }); const p = pos(m, "2026-12-31");
  confere("A5", "pagamento lançado HOJE à mão, sem comprovante, com data de 15/10/2026: não abate sem conferência", p.confirmados === 0 && p.reserva === 80000, "confirmados R$ 0,00 · reserva R$ 800,00", "confirmados " + $(p.confirmados) + " · reserva " + $(p.reserva) + " · saldo " + $(p.saldoDevedor), "@ed:legado (data anterior a 01/11/2026 sem comprovante = Confirmado)"); }
// A6 cancelar com comprovante
{ const { m, ev } = par([["2026-12-31", cent(1000)]]); await ev({ tipo: "reservar", op: "P", valor: cent(600) }); await ev({ tipo: "conferencia", op: "P" }); const x = await ev({ tipo: "cancelar", op: "P" }), p = pos(m, "2026-12-31"), l = m.pf.lancamentos.find((y) => y.origemPix === "P#0");
  confere("A6", "cancelar não desfaz pagamento bancário já ocorrido (Pix com comprovante, em Conferência)", !x.ref.ok && p.reserva === 60000, "o cancelamento não libera: reserva R$ 600,00 até estorno documentado", "o motor libera: reserva " + $(p.reserva) + ", disponível " + $(p.disponivel) + "; o lançamento fica retirado (motivo " + (l && l.retiradoMotivo) + ")", "@pf:desfaz (pix_dir_desfaz retira também o que tem comprovante)"); }
// A7 destino explícito
{ const { m, ev } = par([["2026-12-10", cent(700)], ["2026-12-31", cent(3000)]]); await ev({ tipo: "reservar", op: "P", valor: cent(423), obr: F + "|2026-12-31" }); const a = pos(m, "2026-12-10"), b = pos(m, "2026-12-31");
  confere("A7", "destinação explícita preservada: Pix direcionado para a data 31/12 fica em 31/12", a.reserva === 0 && b.reserva === 42300, "10/12: reserva R$ 0,00 · 31/12: reserva R$ 423,00", "10/12: reserva " + $(a.reserva) + " · 31/12: reserva " + $(b.reserva), "@pf:fixa (\"o mês manda\": o pago do mês quita primeiro a data mais antiga; só fixaData prende o Pix à data)"); }
// A8 excedente autorizado vai para a obrigação elegível mais antiga
{ const { m, r, ev } = par([["2026-11-30", 33333], ["2026-12-31", 123456]]); await ev({ tipo: "reservar", op: "P", valor: 223456, obr: F + "|2026-12-31", autorizado: true }); const a = pos(m, "2026-11-30"), e = REF.posicao(r).porObr[F + "|2026-11-30"];
  confere("A8", "excedente autorizado de R$ 1.000,00 sobre 31/12 vai para a obrigação elegível mais antiga (30/11, R$ 333,33 em aberto)", a.reserva === 33333 && e.reserva === 33333, "30/11: reserva R$ 333,33 · resto reservado além", "30/11: reserva " + $(a.reserva) + ", disponível " + $(a.disponivel) + " · 31/12: reservado além " + $(pos(m, "2026-12-31").reservadoAlem), "@pf:posteriores (o excedente só desce para datas POSTERIORES: k.limite<=j.limite é pulado)"); }
// A9 reserva nova realoca pagamento confirmado
{ const { m, ev } = par([["2026-12-10", cent(1000)], ["2026-12-31", 123456]]); await ev({ tipo: "reservar", op: "P1", valor: 123556, obr: F + "|2026-12-31", autorizado: true }); await ev({ tipo: "confirmar", op: "P1" });
  const a = pos(m, "2026-12-10"), b = pos(m, "2026-12-31"); await ev({ tipo: "reservar", op: "P2", valor: cent(999) }); const a2 = pos(m, "2026-12-10"), b2 = pos(m, "2026-12-31");
  confere("A9", "reservar R$ 999,00 não muda o saldo devedor nem os confirmados de nenhuma obrigação", a.saldoDevedor === a2.saldoDevedor && b.saldoDevedor === b2.saldoDevedor && a.confirmados === a2.confirmados, "saldos e confirmados iguais antes e depois da reserva", "10/12: saldo " + $(a.saldoDevedor) + " → " + $(a2.saldoDevedor) + ", confirmados " + $(a.confirmados) + " → " + $(a2.confirmados) + " · 31/12: saldo " + $(b.saldoDevedor) + " → " + $(b2.saldoDevedor) + ", confirmados " + $(b.confirmados) + " → " + $(b2.confirmados), "@pf:ajustar (a conta do mês mistura Pix confirmado e não confirmado e corta sempre o último Pix)"); }

console.log("\nREVISÃO INDEPENDENTE (furos e recusas indevidas achados na segunda passagem, 20/12/2026)");
{ const ped1 = (id, divs, extra) => ({ ["dp_" + id]: Object.assign({ id, status: "direcionado", revendedora: "Ana Sintetica", divisoes: divs.map(([dest, v, ex]) => Object.assign({ destinoId: dest, valor: v, via: "pix", conta: "" }, ex || {})) }, extra || {}) });
  const dois = () => { const x = par([["2026-12-31", cent(1000)]]); x.m.cp = { destinos: [{ id: D, nome: "Fornecedor Sintetico Alfa", tipo: "FORNECEDOR", ativo: true, fornId: F }, { id: "d10b", nome: "Alfa Sintetico (segunda conta)", tipo: "FORNECEDOR", ativo: true, fornId: F }] }; return x; };
  // R1 dois destinos ligados ao mesmo cadastro dividem o mesmo saldo
  { const { m } = dois(); const f1 = await m.gravar(ped1("RA", [[D, 1000]]), false), f2 = await m.gravar(ped1("RB", [["d10b", 1000]]), false);
    confere("R1a", "dois destinos do mesmo fornecedor: o primeiro Pix reserva a dívida inteira (R$ 1.000,00) e o segundo, pelo outro destino, é recusado", f1.length === 0 && f2.length === 1, "primeiro aceito, segundo recusado", (f1.length ? "primeiro recusado" : "primeiro aceito") + " · " + (f2.length ? "segundo recusado" : "segundo ACEITO (R$ 2.000,00 reservados para R$ 1.000,00)"), ""); }
  { const { m } = dois(); const f = await m.gravar(ped1("RC", [[D, 1000], ["d10b", 1000]]), false);
    confere("R1b", "um pedido com R$ 1.000,00 em cada destino do mesmo fornecedor (dívida R$ 1.000,00): recusado", f.length === 1, "recusado", f.length ? "recusado" : "ACEITO", ""); }
  // R2 Adiantar próximo mês: a data escolhida na divisão vale mesmo fora do horizonte das linhas
  { const { m } = par([["2026-12-31", cent(1000)], ["2027-01-10", cent(5000)]]), jan = F + "|2027-01-10";
    const f = await m.gravar(ped1("RD", [[D, 3000, { janela: jan }]]), false), agora = M.disponivelDoDestino(m.est(), D), f2 = await m.gravar(ped1("RE", [[D, 3000, { janela: jan }]]), false);
    confere("R2a", "adiantamento de R$ 3.000,00 na data de 10/01/2027 (R$ 5.000,00 em aberto) passa sem autorização", f.length === 0, "aceito", f.length ? "recusado: " + f[0].motivo + " (disponível " + $(C(f[0].disponivel)) + ")" : "aceito", "");
    confere("R2b", "a reserva da data futura não tira o disponível das datas de agora", C(agora.disponivel) === 100000, "R$ 1.000,00", $(C(agora.disponivel)), "");
    confere("R2c", "o segundo adiantamento de R$ 3.000,00 na mesma data (restam R$ 2.000,00) é recusado", f2.length === 1, "recusado", f2.length ? "recusado" : "ACEITO", ""); }
  // R3 prestador da família: a ponte lança no Financeiro familiar, então a dívida da empresa não limita esse Pix
  { const { m } = par([["2026-12-31", cent(300)]]); m.cp = { destinos: m.cp.destinos.concat([{ id: "dfam", nome: "Fornecedor Sintetico Alfa", tipo: "PRESTADOR", ativo: true, prestFamId: "pfam1" }]) };
    const f = await m.gravar(ped1("RF", [["dfam", 2000]]), false);
    confere("R3", "Pix de R$ 2.000,00 para o destino de prestador da família, com dívida de R$ 300,00 na empresa e nenhuma na família: a dívida da empresa não limita", f.length === 0, "aceito", f.length ? "recusado: " + f[0].motivo : "aceito", ""); }
  // 29/12/2026: o prestador da família tem limite próprio, pela dívida dele no Financeiro familiar
  { const { m } = par([["2026-12-31", cent(300)]]); m.cp = { destinos: m.cp.destinos.concat([{ id: "dfam", nome: "Fornecedor Sintetico Alfa", tipo: "PRESTADOR", ativo: true, prestFamId: "pfam1" }]) };
    m.ff = { prest: [{ id: "pfam1", nome: "Prestador Sintetico", ativo: true, chavePix: "11900000001" }], contasBanc: [], dividas: [{ id: "dv1", prestId: "pfam1", valor: 300, data: "2026-12-01", prazo: "2026-12-01" }], repasses: [], pix: [] };
    const f = await m.gravar(ped1("RF2", [["dfam", 2000]]), false);
    confere("R3b", "Pix de R$ 2.000,00 para prestador da família que só tem R$ 300,00 a receber: recusado", f.length === 1, "recusado", f.length ? "recusado" : "ACEITO", ""); }
  // R5 "Pagamento já realizado" parcial: o dinheiro já saiu e o pedido ainda está na fila
  { const { m } = par([["2026-12-31", cent(1000)]]); m.dp.dp_RG = { id: "RG", status: "fila", revendedora: "Bia Sintetica", divisoes: [], recebimentos: [{ id: "rc1", valor: 600, destinoId: D, via: "pix", data: "2026-12-20" }, { id: "rc2", valor: 50, destinoId: D, via: "pix", data: "2026-12-20", estornadoEm: 1 }] };
    const d = M.disponivelDoDestino(m.est(), D), f = await m.gravar(ped1("RH", [[D, 1000]]), false), f2 = await m.gravar(ped1("RH2", [[D, 400]]), false);
    confere("R5", "recebimento vivo de R$ 600,00 num pedido da fila reserva: disponível R$ 400,00; Pix de R$ 1.000,00 recusado e de R$ 400,00 aceito", C(d.disponivel) === 40000 && f.length === 1 && f2.length === 0, "disponível R$ 400,00 · recusado · aceito", "disponível " + $(C(d.disponivel)) + " · " + (f.length ? "recusado" : "ACEITO") + " · " + (f2.length ? "recusado" : "aceito"), ""); }
  // R7 erro de leitura dentro da trava: recusa o aumento e devolve a transação ao ponto de retorno
  { const { m } = par([["2026-12-31", cent(1000)]]), sqls = [];
    const c = { query: async (sql) => { sqls.push(String(sql)); if (/jsonb_each/.test(sql)) throw new Error("falha simulada de leitura"); if (/modulo = any/.test(sql)) return { rows: [{ modulo: "pf", conteudo: m.pf }, { modulo: "cp", conteudo: m.cp }] }; return { rows: [] }; } };
    const novo = ped1("RI", [[D, 100]]), fora = await M.travarSaldoFornecedor(c, {}, novo, Object.keys(novo), { direcao: false });
    confere("R7", "erro de leitura dentro da trava: o aumento é recusado e a transação volta ao ponto de retorno (o resto da gravação continua)", fora.length === 1 && sqls.some((s) => /^savepoint /.test(s)) && sqls.some((s) => /^rollback to savepoint /.test(s)) && novo.dp_RI.status === "fila", "recusado · savepoint · rollback to savepoint", (fora.length ? "recusado" : "ACEITO") + " · " + sqls.filter((s) => /savepoint/.test(s)).join(" | "), ""); }
  // R8 dado malformado nunca derruba a gravação nem bloqueia o que cabe
  { const { m } = par([["2026-12-31", cent(1000)]]); m.dp.dp_RJ = { id: "RJ", status: "direcionado", revendedora: "Bia Sintetica", divisoes: [null, { destinoId: D, valor: 100, via: "pix", conta: "" }] };
    const f = await m.gravar(ped1("RK", [[D, 100]]), false); let caiu = "";
    try { await m.gravar({ dp_RL: { id: "RL", status: "direcionado", revendedora: "Bia Sintetica", divisoes: "x" } }, false); } catch (e) { caiu = e.message; }
    confere("R8", "pedido guardado com divisão nula e pedido novo com divisões que não são lista: Pix de R$ 100,00 (disponível R$ 900,00) passa e nada derruba a gravação", f.length === 0 && !caiu, "aceito · sem erro", (f.length ? "recusado: " + f[0].motivo : "aceito") + " · " + (caiu ? "ERRO: " + caiu : "sem erro"), ""); }
}

console.log("\nFALHAS SILENCIOSAS (ausência que vira zero ou desliga a trava)");
{ const base = () => par([["2026-12-31", cent(1000)]]);
  const pedido = (v) => ({ dp_X: { id: "X", status: "direcionado", revendedora: "Ana Sintetica", divisoes: [{ destinoId: D, valor: v, via: "pix", conta: "" }] } });
  // S1 módulo pf vazio ou nulo no banco
  for (const [modo, nome] of [["nulo", "conteúdo NULO"], ["vazio", "conteúdo {}"], ["linha", "linha AUSENTE"]]) { const { m } = base(); m.ausente.pf = modo; const fora = await m.gravar(pedido(999999), true);
    confere("S1-" + modo, "trava no servidor com o módulo pf (Negociações) de " + nome + ": Pix de R$ 999.999,00 sem autorização", fora.length === 1, "recusado (falha fechada)", fora.length ? "recusado: " + fora[0].motivo : "ACEITO sem conferir saldo (semPosicao)", "@tr:vazio (conteudo || {} passa no teste !m.pf da linha seguinte) → @pe:linhasVazio → @pe:semPosicao → @tr:semPosicao"); }
  // S2 destino ligado ao fornecedor pelo código, com nome diferente
  { const { m } = base(); m.cp = { destinos: [{ id: D, nome: "Alfa Sintetico (conta nova)", tipo: "FORNECEDOR", ativo: true, fornId: F }] }; const d = M.disponivelDoDestino(m.est(), D), fora = await m.gravar(pedido(999999), true), ponte = M.fornDoDestino(m.pf, "Alfa Sintetico (conta nova)", F);
    confere("S2", "destino ligado ao fornecedor pelo código (fornId), com nome que não começa igual ao do cadastro: trava vale", fora.length === 1 && !d.semPosicao, "disponível R$ 1.000,00; R$ 999.999,00 recusado", "disponivelDoDestino: semPosicao=" + d.semPosicao + ", disponível " + $(C(d.disponivel)) + " · gravação " + (fora.length ? "recusada" : "ACEITA") + " · a ponte pix_dir acha o fornecedor pelo código: " + (ponte ? "sim (o Pix abate a dívida dele)" : "não"), "@pm:dest (a linha só acha o destino pelo começo do nome; ignora fornId) → @pe:semPosicao"); }
  { const { m } = base(); m.cp = { destinos: [{ id: D, nome: "Fornecedor Sintetico Alfa", tipo: "FORNECEDOR", ativo: false, fornId: F }] }; const fora = await m.gravar(pedido(999999), true);
    confere("S2b", "destino marcado como inativo no cadastro: trava vale", fora.length === 1, "R$ 999.999,00 recusado", fora.length ? "recusado" : "ACEITO (a linha não acha destino inativo → semPosicao)", "@pm:dest (z.ativo) → @pe:semPosicao"); }
  // S3 tela: pf sem a lista de lançamentos
  { const { m, ev } = base(); await ev({ tipo: "reservar", op: "P", valor: cent(600) }); const pfSem = Object.assign({}, m.pf); delete pfSem.lancamentos; let out;
    try { const ps = M.posicoesPorChave(Object.assign(m.est(), { pf: pfSem }), [{ id: "fp10-2026-12-31" }]); out = "posições: " + Object.keys(ps).length + " · disponível da linha (saldo R$ 1.000,00): " + $(C(M.dispDaLinha(ps, { id: "fp10-2026-12-31", saldo: 1000 }))); } catch (e) { out = "erro: " + e.message; }
    confere("S3", "pf sem a lista de lançamentos (dado ausente): o disponível não pode aparecer cheio", /erro|R\$ 400,00/.test(out), "erro visível ou disponível R$ 400,00", out, "@pe:vazio (devolve {} calado) + @pe:dispLinha (sem posição, disponível = saldo da linha)"); }
  // S4 número que não é número
  { const p = M.posicaoCiclo({ negociado: "1.000,00", confirmados: 300 });
    reg("S4", "posicaoCiclo com negociado em texto \"1.000,00\" (hoje nenhum chamador manda texto; é defesa)", !(C(p.negociado) === 0 && C(p.credito) === 30000) ? "PASSA" : "NOTA", "erro, ou negociado R$ 1.000,00", "negociado " + $(C(p.negociado)) + " · saldo " + $(C(p.saldoDevedor)) + " · crédito " + $(C(p.credito)), "@po:r2 (Number(n) || 0)"); }
  // S5 pedido do Direcionar não carregado na tela
  { const { m, ev } = base(); await ev({ tipo: "reservar", op: "P", valor: cent(600), lancado: false }); const com = M.disponivelDoDestino(m.est(), D), sem = M.disponivelDoDestino(Object.assign(m.est(), { dp: undefined }), D), ps = M.posicoesPorChave(m.est(), [{ id: "fp10-2026-12-31" }]), linha = M.dispDasLinhas(m.est(), [{ id: "fp10-2026-12-31", saldo: 1000, destinoId: D, ate: "2026-12-31" }], ps)["fp10-2026-12-31"];   // 20/12/2026: a tela usa dispDasLinhas (já sem a reserva sem vínculo)
    confere("S5", "reserva sem vínculo de R$ 600,00: a coluna Disponível da linha (dispDasLinhas, usada na tela) mostra R$ 400,00", C(linha) === 40000, "R$ 400,00", "linha: " + $(C(linha)) + " · servidor (disponivelDoDestino): " + $(C(com.disponivel)) + " · com a lista do Direcionar ausente (dp undefined): " + (sem.naoCarregado ? "naoCarregado (falha fechada, correto)" : $(C(sem.disponivel)) + " SEM aviso"), "@pe:dispLinha (dispDaLinha não desconta reservaSemVinculo; só @pe:desconta desconta) · tela: @tela:disp"); } }

console.log("\nFLOAT × CENTAVOS");
{ // F1 desconto da maquininha dividido em parcelas: liquido/parcelas sem arredondar, arredondado janela a janela
  const cen = { fornecedores: [{ id: F, nome: "Fornecedor Sintetico Alfa" }], obrigacoes: ["2026-10-31", "2026-11-30", "2026-12-31"].map((l) => ({ obr: F + "|" + l, fornecedor: F, data: l, valor: cent(1000) })) };
  const m = new Mundo(M, cen); m.pf.mqFornId = F; m.pf.mqFech["2026-09"] = { bruto: 1100, liquido: 1000, parcelas: 3 }; m.pf = M.pfReduz({ pf: m.pf }, { op: "mut", fn: () => "fechamento sintético" }).patch.pf;
  const ps = M.posicoesPorChave(m.est(), cen.obrigacoes.map((o) => ({ id: "fp10-" + o.data }))), lista = Object.values(ps), tot = M.somarPosicoes(lista), somaMq = lista.reduce((t, p) => t + C(p.maquininha), 0), somaDiv = lista.reduce((t, p) => t + C(p.divida), 0);
  confere("F1", "líquido de máquina de R$ 1.000,00 em 3 parcelas: a soma das 3 janelas fecha em R$ 1.000,00 (dívida total R$ 2.000,00)", somaMq === 100000 && somaDiv === 200000 && C(tot.divida) === 200000, "maquininha R$ 1.000,00 · dívida R$ 2.000,00", "janelas: " + lista.map((p) => $(C(p.maquininha))).join(" + ") + " = " + $(somaMq) + " · dívida somada " + $(somaDiv) + " · somarPosicoes: maquininha " + $(C(tot.maquininha)) + ", dívida " + $(C(tot.divida)), "@pf:mqParcela (liquido/parcelas, sem centavos) + @po:ciclo (r2 por janela)");
  // F2 soma longa de valores com final 5 e dízimas: motor × centavos
  const g = par([["2026-12-10", cent(5000)], ["2026-12-20", cent(5000)], ["2026-12-31", cent(5000)]]); let soma = 0; const vs = [1, 5, 10, 15, 25, 35, 995, 1005, 3335, 6665, 20, 30, 7, 105, 2675];
  for (let i = 0; i < 90; i++) { const v = vs[i % vs.length]; soma += v; const x = await g.ev({ tipo: "reservar", op: "N" + i, valor: v }); if (!x.motor.ok) { soma -= v; continue; } if (i % 3 === 0) await g.ev({ tipo: "confirmar", op: "N" + i }); else if (i % 3 === 1) await g.ev({ tipo: "conferencia", op: "N" + i }); }
  const Fm = g.m.leitura().porForn[F], Fr = REF.posicao(g.r).porForn[F + "§"];
  confere("F2", "90 Pix pequenos (R$ 0,01, finais em 5, R$ 0,07, R$ 26,75...) em três etapas e três datas: totais do motor iguais aos centavos inteiros", Fm.confirmados === Fr.abatido && Fm.reserva === Fr.reserva && Fm.confirmados + Fm.reserva === soma && Fm.divida === 1500000 && Fm.disponivelDestino === 1500000 - soma, "confirmados " + $(Fr.abatido) + " · reserva " + $(Fr.reserva) + " · disponível " + $(1500000 - soma), "confirmados " + $(Fm.confirmados) + " · reserva " + $(Fm.reserva) + " · disponível " + $(Fm.disponivelDestino), "@pf:ajustar");
  // F4 tolerância em float: 500,01 − 500,00 = 0,00999999999999 < 0,01 → "mesmo valor"
  { const w = par([["2026-12-31", cent(3000)]]);
    await w.ev({ tipo: "reservar", op: "M1", manual: true, obr: F + "|2026-12-31", autorizado: true, etapa: "conferencia", valor: cent(500), revendedora: "Maria Sintetica Um" });
    await w.ev({ tipo: "reservar", op: "D2", valor: 50001, revendedora: "Maria Sintetica Dois" });
    const n = w.m.pf.lancamentos.filter((l) => !l.auto).length;
    confere("F4", "Pix de R$ 500,01 pelo Direcionar depois de um manual de R$ 500,00 (1 centavo de diferença): são valores diferentes, vira lançamento", n === 2, "2 lançamentos", n + " lançamento(s): 500.01 − 500 = " + (500.01 - 500) + " < 0.01, o Pix é descartado como repetido", "@pf:dedupe (Math.abs(x.valor-it.valor)<0.01 em float)"); }
  // F3 arredondamento de meio centavo
  const p = M.posicaoCiclo({ negociado: 1.005 }), q = M.posicaoCiclo({ negociado: 2.675 });
  reg("F3", "r2 em valor com meio centavo (1,005 e 2,675): arredonda para cima (1,01 e 2,68)", C(p.negociado) === 101 && C(q.negociado) === 268 ? "PASSA" : "NOTA", "R$ 1,01 e R$ 2,68", $(C(p.negociado)) + " e " + $(C(q.negociado)) + " (só importa se chegar valor com 3 casas, como a parcela da maquininha)", "@po:r2 (Math.round(n*100)/100 em binário)"); }

const cont = { PASSA: 0, FALHA: 0, "NÃO COBERTO": 0, NOTA: 0, "DECISÃO": 0 }; res.forEach((x) => { cont[x.estado]++; });
if (SAIDA) { fs.mkdirSync(SAIDA, { recursive: true }); fs.writeFileSync(path.join(SAIDA, "casos-obrigatorios.json"), JSON.stringify({ dataCongelada: HOJE, resumo: cont, casos: res }, null, 1)); }
console.log("\n" + cont.PASSA + " passam · " + cont.FALHA + " falham · " + cont["NÃO COBERTO"] + " não cobertos pelo motor · " + cont.NOTA + " notas (interpretação ou defesa) · " + (cont["DECISÃO"] || 0) + " diferença(s) de regra com decisão pendente" + (SAIDA ? " · gravado: " + path.join(SAIDA, "casos-obrigatorios.json") : ""));
void R;
process.exit(cont.FALHA ? 1 : 0);
