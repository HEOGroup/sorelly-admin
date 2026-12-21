// Teste do CICLO DE LEITURA do robô de comprovantes (rodada DIR-20261220). Sem banco, sem rede e sem IA: o banco é uma tabela em memória e o leitor é SIMULADO.
// Prova: comprovante novo ou trocado é lido depois de gravado (rc_imediato); a fila de 15 minutos recupera falhas (rc_tick); as revisões das 12h e das 17h de Brasília reaproveitam as leituras guardadas (rc_ultima);
// concorrência (dois processos, reserva vencida, queda depois da resposta da IA, resposta fora do formato, arquivo trocado no meio); limite de tentativas, teto do mês e estado fora do módulo pag.
// LIMITE DESTE TESTE: o banco em memória imita as instruções SQL que o robô usa. A atomicidade real do "insert ... on conflict ... returning" é do PostgreSQL e não é exercitada aqui.
// Dados fictícios. Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-robo-ciclo.mjs
import fs from "node:fs";
delete process.env.SIMULACAO_ACERTOS; delete process.env.COMPROVANTES_IA; delete process.env.ANTHROPIC_API_KEY; process.env.DATABASE_URL = "";
let ok = 0, falha = 0;
const t = async (nome, f) => { try { const r = await f(); if (r === true) ok++; else { falha++; console.log("  FALHA " + nome + (r !== false && r !== undefined ? " -> " + (typeof r === "string" ? r : JSON.stringify(r)) : "")); } } catch (e) { falha++; console.log("  FALHA " + nome + " -> exceção: " + String((e && e.message) || e).slice(0, 200)); } };

// ---------- banco em memória ----------
const B = { estado: new Map(), fila: new Map(), leitura: new Map(), modulos: { pag: {}, cp: {} }, escritasModulo: 0, falharGravarLeitura: false, desvio: 0, sqlDesconhecido: [] };
const agoraDb = () => Date.now() + B.desvio, MIN = 60000, livre = (x) => x.claim == null || x.claim < agoraDb() - 6 * MIN;
const banco = { query: async (sql, p = []) => {
  const s = String(typeof sql === "string" ? sql : sql.text).replace(/\s+/g, " ").trim();
  if (/^create table if not exists/i.test(s)) return { rows: [], rowCount: 0 };
  if (/estado_modulo/.test(s) && /^(insert|update|delete)/i.test(s)) { B.escritasModulo++; return { rows: [], rowCount: 0 }; }
  if (/^select chave, valor from sorelly\.robo_comprovantes_estado/.test(s)) return { rows: p[0].filter((k) => B.estado.has(k)).map((k) => ({ chave: k, valor: B.estado.get(k) })) };
  if (/^insert into sorelly\.robo_comprovantes_estado \(chave, valor\) values \(\$1, \$2::jsonb\)/.test(s)) { B.estado.set(p[0], JSON.parse(p[1])); return { rows: [], rowCount: 1 }; }
  if (/^insert into sorelly\.robo_comprovantes_estado \(chave, valor\) values \(\$1, jsonb_build_object/.test(s)) { const a = B.estado.get(p[0]) || {}; B.estado.set(p[0], { entrada: (a.entrada || 0) + p[1], saida: (a.saida || 0) + p[2], n: (a.n || 0) + p[3] }); return { rows: [], rowCount: 1 }; }
  if (/^select coalesce\(sum\(entrada\)/.test(s)) { let e = 0, x = 0; B.leitura.forEach((v) => { if (v.entrada != null) { e += v.entrada; x += v.saida || 0; } }); return { rows: [{ e, s: x }] }; }
  if (/^select e\.key, e\.value from sorelly\.estado_modulo/.test(s)) return { rows: Object.keys(B.modulos.pag).filter((k) => k.startsWith("lf_")).map((k) => ({ key: k, value: B.modulos.pag[k] })) };
  if (/^select conteudo from sorelly\.estado_modulo where modulo = 'pag'/.test(s)) return { rows: [{ conteudo: B.modulos.pag }] };
  if (/^select conteudo from sorelly\.estado_modulo where modulo = 'cp'/.test(s)) return { rows: [{ conteudo: B.modulos.cp }] };
  if (/^insert into sorelly\.robo_comprovantes_fila \(arquivo\) select unnest/.test(s)) { let n = 0; p[0].forEach((a) => { if (!B.fila.has(a)) { B.fila.set(a, { tentativas: 0, claim: null, erro: null, criado: agoraDb() + B.fila.size }); n++; } }); return { rows: [], rowCount: n }; }
  if (/^insert into sorelly\.robo_comprovantes_fila \(arquivo, claim, tentativas\) select unnest/.test(s)) { const m = Date.parse(p[1]) + B.desvio, rows = [];
    p[0].forEach((a) => { const x = B.fila.get(a); if (!x) { B.fila.set(a, { tentativas: 1, claim: m, marca: p[1], erro: null, criado: agoraDb() }); rows.push({ arquivo: a }); } else if (livre(x) && x.tentativas < 5) { x.claim = m; x.marca = p[1]; x.tentativas++; rows.push({ arquivo: a }); } });
    return { rows, rowCount: rows.length }; }
  if (/^select arquivo from sorelly\.robo_comprovantes_fila where tentativas < 5/.test(s)) return { rows: [...B.fila.entries()].filter(([, x]) => x.tentativas < 5 && livre(x)).sort((a, b) => a[1].criado - b[1].criado).slice(0, p[0]).map(([a]) => ({ arquivo: a })) };
  if (/^update sorelly\.robo_comprovantes_fila set claim = null, tentativas = greatest/.test(s)) { p[0].forEach((a) => { const x = B.fila.get(a); if (x && x.marca === p[1]) { x.claim = null; x.tentativas = Math.max(0, x.tentativas - 1); } }); return { rows: [] }; }
  if (/^delete from sorelly\.robo_comprovantes_fila where arquivo = any/.test(s)) { p[0].forEach((a) => B.fila.delete(a)); return { rows: [] }; }
  if (/^update sorelly\.robo_comprovantes_fila set claim = null, erro = \$2 where arquivo = \$1 and claim = \$3/.test(s)) { const x = B.fila.get(p[0]); if (x && x.marca === p[2]) { x.claim = null; x.erro = p[1]; } return { rows: [] }; }
  if (/^update sorelly\.robo_comprovantes_fila set tentativas = 0, claim = null/.test(s)) { let n = 0; p[0].forEach((a) => { const x = B.fila.get(a); if (x) { x.tentativas = 0; x.claim = null; n++; } }); return { rows: [], rowCount: n }; }
  if (/^select arquivo, versao, leitura, modelo, criado_em from sorelly\.comprovante_leitura where arquivo = any/.test(s)) return { rows: p[0].filter((a) => B.leitura.has(a) && B.leitura.get(a).versao === p[1]).map((a) => ({ arquivo: a, ...B.leitura.get(a) })) };
  if (/^select arquivo, versao, leitura, modelo, criado_em from sorelly\.comprovante_leitura where versao = \$1/.test(s)) return { rows: [...B.leitura.entries()].filter(([, v]) => v.versao === p[0]).map(([a, v]) => ({ arquivo: a, ...v })) };
  if (/^insert into sorelly\.comprovante_leitura/.test(s)) { if (B.falharGravarLeitura) throw new Error("banco fora do ar (simulado)"); B.leitura.set(p[0], { versao: p[1], leitura: JSON.parse(p[2]), modelo: p[3], entrada: p[4], saida: p[5], criado_em: new Date(agoraDb()).toISOString() }); return { rows: [], rowCount: 1 }; }
  B.sqlDesconhecido.push(s.slice(0, 120)); throw new Error("SQL não previsto no teste: " + s.slice(0, 90));
} };
globalThis.__sorellyPool = banco;
const zera = (cfg) => { B.estado.clear(); B.fila.clear(); B.leitura.clear(); B.modulos = { pag: {}, cp: {} }; B.falharGravarLeitura = false; B.desvio = 0; L.esquecerMemoriaDeLeitura(); B.estado.set("rc_cfg", Object.assign({ ligado: true, lerIA: true }, cfg || {})); };

const R = await import("@/server/robo-comprovantes");
const L = await import("@/server/comprovante-leitura");
const G = await import("@/server/robo-comprovantes-gancho");
const D = await import("@/apps/montagem/domain/robo-comprovantes");
const RES = await import("@/apps/montagem/domain/robo-resolucao");

// ---------- leitor simulado ----------
const arq = (n, ext) => "ar_" + String(n).padStart(32, "0").replace(/[^a-f0-9]/g, "a") + "." + (ext || "jpg");
const A = arq(1), A2 = arq(2), A3 = arq(3), A4 = arq(4), PDF = arq(5, "pdf");
const lido = (valor, extra) => Object.assign({ legivel: true, valor, data: "2026-12-10", modalidade: "pix", parcelas: 1, banco_origem: "Banco Pagador", beneficiario: { nome: "Titular Fictício da Silva", doc: "", banco: "Banco Fictício" }, txid: "", situacao: "aprovado" }, extra || {});
const leitor = (respostas) => { const x = { chamadas: [], pedidos: [], pendentes: {} };
  x.deps = { bytes: async (a) => ({ bytes: Buffer.from("conteudo de " + a), mime: /pdf$/.test(a) ? "application/pdf" : "image/jpeg" }),
    lerIa: async (bytes, mime, pedido) => { const a = String(Buffer.from(bytes)).replace("conteudo de ", ""); x.chamadas.push(a); x.pedidos.push(pedido);
      const r = typeof respostas === "function" ? respostas(a, x.chamadas.filter((c) => c === a).length) : respostas[a];
      if (r && r.espera) return new Promise((res, rej) => { x.pendentes[a] = { solta: (v) => res(v || { obj: lido(100), uso: { entrada: 1000, saida: 100 } }), falha: (m) => rej(new Error(m || "queda")) }; });
      if (r && r.erro) throw Object.assign(new Error(r.erro), r.uso ? { uso: r.uso } : {});
      return r || { obj: lido(100), uso: { entrada: 1000, saida: 100 } }; } };
  x.de = (a) => x.chamadas.filter((c) => c === a).length; return x; };
const boa = (valor) => ({ obj: lido(valor), uso: { entrada: 1000, saida: 100 } });
const pausa = (ms) => new Promise((r) => setTimeout(r, ms || 5));
const lf = (id, arqs, extra) => Object.assign({ id, nome: "Revendedora " + id, numeroAcerto: 1, linhas: arqs.map((a, i) => ({ pid: "p" + id + i, data: "2026-12-10", tipo: "pagamento", forma: "pix", valor: 100, parcelas: 1, partes: [{ ok: false, valor: 100, descricao: "", comprovante: a ? { url: "/api/arquivo/" + a, nome: a } : null }] })) }, extra || {});

// 1. comprovante novo dispara a leitura depois de gravado
await t("01 anexo novo: o gancho acha o arquivo, entra na fila e é lido; a leitura fica guardada e rc_imediato registra", async () => { zera(); const le = leitor({ [A]: boa(250) });
  const novos = G.arqsNovosDe({ lf_X: lf("X", []) }, { lf_X: lf("X", [A]) }); await R.enfileirar(novos); const naFila = B.fila.has(A) && B.fila.get(A).tentativas === 0;
  const r = await R.lerNovos({ arquivos: novos, por: "Leitura imediata (teste)", deps: le.deps }), im = B.estado.get("rc_imediato");
  return novos.join() === A && naFila && r.lidos === 1 && le.de(A) === 1 && B.leitura.get(A).leitura.valor === 250 && B.fila.size === 0 && im.lidos === 1 && im.origem === "anexo" && im.por === "Leitura imediata (teste)" && im.tokensEntrada === 1000 || { r, im, fila: [...B.fila] }; });
await t("02 o mesmo arquivo gravado de novo não dispara e, se for pedido, sai do guardado sem chamar a IA (sem custo repetido)", async () => { const le = leitor({});
  const novos = G.arqsNovosDe({ lf_X: lf("X", [A]) }, { lf_X: lf("X", [A]) }), r = await R.lerNovos({ arquivos: [A], deps: le.deps });
  return novos.length === 0 && le.chamadas.length === 0 && r.lidos === 0 && r.deCache === 1 || r; });
await t("03 comprovante trocado: o arquivo novo é lido; a leitura do antigo continua na linha do antigo", async () => { const le = leitor({ [A2]: boa(300) });
  const novos = G.arqsNovosDe({ lf_X: lf("X", [A]) }, { lf_X: lf("X", [A2]) }); await R.enfileirar(novos); await R.lerNovos({ arquivos: novos, deps: le.deps });
  return novos.join() === A2 && B.leitura.get(A).leitura.valor === 250 && B.leitura.get(A2).leitura.valor === 300 && le.de(A2) === 1 && le.de(A) === 0; });
await t("04 robô desligado ou leitura por IA desligada: nada é lido", async () => { zera({ ligado: false }); const le = leitor({}); const r1 = await R.lerNovos({ arquivos: [A], deps: le.deps });
  zera({ ligado: true, lerIA: false }); const r2 = await R.lerNovos({ arquivos: [A], deps: le.deps }); zera(); const r3 = await R.lerNovos({ arquivos: [A] });   // sem leitor simulado e sem COMPROVANTES_IA: a IA paga não é chamada
  return le.chamadas.length === 0 && /desligada/.test(r1.motivo) && /desligada/.test(r2.motivo) && /desligada neste servidor/.test(r3.motivo) || [r1, r2, r3]; });

// 2. a fila de 15 minutos recupera falhas
await t("05 falha na leitura imediata: o arquivo fica na fila com a tentativa e o erro; a passada de 15 minutos lê e registra o batimento", async () => { zera(); let n = 0; const le = leitor(() => (++n === 1 ? { erro: "rede caiu" } : boa(410)));
  await R.enfileirar([A]); const r1 = await R.lerNovos({ arquivos: [A], deps: le.deps }), f1 = Object.assign({}, B.fila.get(A));
  const r2 = await R.lerNovos({ por: "Robô de comprovantes (leitura dos novos)", deps: le.deps }); await R.registrarTick("novos", r2); const tk = B.estado.get("rc_tick");
  return r1.lidos === 0 && r1.erros.length === 1 && f1.tentativas === 1 && f1.claim === null && /rede caiu/.test(f1.erro) && r2.lidos === 1 && B.fila.size === 0 && B.leitura.get(A).leitura.valor === 410 && tk.tipo === "novos" && tk.lidos === 1 && tk.leituraEfetiva === true || { r1, f1, r2, tk }; });
await t("06 passada de 15 minutos sem nada na fila: não chama a IA e o batimento diz que não houve leitura", async () => { zera(); const le = leitor({}); const r = await R.lerNovos({ deps: le.deps }); await R.registrarTick("novos", r); const tk = B.estado.get("rc_tick");
  return le.chamadas.length === 0 && r.motivo === "Nada novo para ler" && tk.leituraEfetiva === false && tk.lidos === 0 || { r, tk }; });
await t("07 limite de tentativas: arquivo que sempre falha é tentado 5 vezes e para; só volta por decisão de pessoa (liberarTentativas)", async () => { zera(); const le = leitor(() => ({ erro: "arquivo corrompido" }));
  await R.enfileirar([A]); for (let i = 0; i < 8; i++) await R.lerNovos({ deps: le.deps });
  const depois5 = le.de(A), tent = B.fila.get(A).tentativas, direto = await R.lerNovos({ arquivos: [A], deps: le.deps }), aindaCinco = le.de(A);
  const n = await R.liberarTentativas([A]); await R.lerNovos({ deps: le.deps });
  return R.MAX_TENTATIVAS === 5 && depois5 === 5 && tent === 5 && aindaCinco === 5 && direto.reservados === 0 && n === 1 && le.de(A) === 6 || { depois5, tent, aindaCinco, direto, n, fim: le.de(A) }; });

// 3. concorrência
await t("08 dois processos ao mesmo tempo sobre os mesmos arquivos: cada arquivo é lido (e cobrado) uma vez só", async () => { zera(); const le = leitor(() => boa(100));
  const [r1, r2] = await Promise.all([R.lerNovos({ arquivos: [A, A2, A3], deps: le.deps }), R.lerNovos({ arquivos: [A, A2, A3], deps: le.deps })]);
  return le.de(A) === 1 && le.de(A2) === 1 && le.de(A3) === 1 && r1.lidos + r2.lidos === 3 && r1.reservados + r2.reservados === 3 && B.fila.size === 0 && B.leitura.size === 3 || { r1, r2, chamadas: le.chamadas }; });
await t("09 reserva vencida: outro processo assume depois de 6 minutos; a falha tardia do primeiro não solta a reserva do segundo", async () => { zera(); const le = leitor(() => ({ espera: true }));
  await R.enfileirar([A]); const w1 = R.lerNovos({ arquivos: [A], deps: le.deps }); await pausa(); const antes = await R.lerNovos({ deps: le.deps });   // dentro dos 6 minutos: ninguém mais pega
  const p1 = le.pendentes[A]; B.desvio += 7 * MIN; const w2 = R.lerNovos({ deps: le.deps }); await pausa(); const p2 = le.pendentes[A], marca2 = B.fila.get(A).marca;
  p1.falha("processo antigo caiu tarde"); const r1 = await w1; const meio = Object.assign({}, B.fila.get(A));
  p2.solta(boa(520)); const r2 = await w2;
  return antes.motivo === "Nada novo para ler" && le.de(A) === 2 && meio.claim !== null && meio.marca === marca2 && meio.tentativas === 2 && meio.erro === null && r1.erros.length === 1 && r2.lidos === 1 && B.fila.size === 0 && B.leitura.get(A).leitura.valor === 520 || { antes, meio, r1, r2 }; });
await t("10 queda depois da resposta da IA (o processo some): a tentativa já estava contada na reserva; no máximo 5 leituras pagas por arquivo", async () => { zera(); const le = leitor(() => ({ espera: true }));
  await R.enfileirar([A]); for (let i = 0; i < 7; i++) { R.lerNovos({ deps: le.deps }).catch(() => {}); await pausa(); B.desvio += 7 * MIN; }   // cada processo recebe a resposta e nunca conclui
  const x = B.fila.get(A); return le.de(A) === 5 && x.tentativas === 5 && B.leitura.size === 0 || { chamadas: le.de(A), x }; });
await t("11 resposta fora do formato: erro, o arquivo volta para a fila e os tokens cobrados entram no teto do mês", async () => { zera(); let n = 0; const le = leitor(() => (++n === 1 ? { obj: null, uso: { entrada: 1500, saida: 40 } } : boa(100)));
  await R.enfileirar([A]); const r = await R.lerNovos({ arquivos: [A], deps: le.deps }), mes = D.mesDe(Date.now()), fl = B.estado.get("rc_gasto_falhas_" + mes), est = await R.estadoDoRoboComprovantes({});
  const r2 = await R.lerNovos({ deps: le.deps }), est2 = await R.estadoDoRoboComprovantes({});
  return r.lidos === 0 && /fora do formato/.test(r.erros[0].erro) && B.fila.get(A) === undefined && fl.entrada === 1500 && fl.saida === 40 && fl.n === 1 && est.orcamento.entrada === 1500 && est.orcamento.saida === 40 && r2.lidos === 1 && est2.orcamento.entrada === 2500 && est2.orcamento.saida === 140 || { r, fl, o: est.orcamento, r2, o2: est2.orcamento, fila: [...B.fila] }; });
await t("12 a IA respondeu, mas o banco não gravou: o arquivo NÃO sai da fila; na passada seguinte a leitura é gravada sem chamar a IA de novo", async () => { zera(); const le = leitor({ [A]: boa(640) });
  await R.enfileirar([A]); B.falharGravarLeitura = true; const erroLog = console.error; console.error = () => {}; const r1 = await R.lerNovos({ arquivos: [A], deps: le.deps }); console.error = erroLog;
  const f1 = B.fila.has(A) && B.fila.get(A).claim === null, semLinha = !B.leitura.has(A), fl = B.estado.get("rc_gasto_falhas_" + D.mesDe(Date.now()));
  B.falharGravarLeitura = false; const r2 = await R.lerNovos({ deps: le.deps });
  return r1.lidos === 0 && /não gravada/.test(r1.erros[0].erro) && f1 && semLinha && fl.entrada === 1000 && le.de(A) === 1 && r2.deCache === 1 && B.leitura.get(A).leitura.valor === 640 && B.fila.size === 0 || { r1, f1, semLinha, fl, r2, chamadas: le.de(A) }; });
await t("13 arquivo trocado durante o processamento: o resultado do arquivo antigo fica no antigo e não cobre o novo; o plano usa só a leitura do arquivo atual", async () => { zera(); const le = leitor((a) => (a === A ? { espera: true } : boa(777)));
  await R.enfileirar([A]); const w1 = R.lerNovos({ arquivos: [A], deps: le.deps }); await pausa();                      // leitura do arquivo antigo em andamento
  await R.enfileirar([A2]); await R.lerNovos({ arquivos: [A2], deps: le.deps });                                         // o comprovante foi trocado e o novo já foi lido
  const antesDoFim = B.leitura.has(A2) && !B.leitura.has(A); le.pendentes[A].solta(boa(111)); await w1;                  // a leitura antiga termina DEPOIS
  const leituras = {}; B.leitura.forEach((v, k) => { leituras[k] = { leitura: v.leitura }; });
  const cp = { destinos: [{ id: "d1", nome: "Fornecedor Teste", tipo: "FORNECEDOR", fornId: 1, ativo: true, chaveRef: "forn|Fornecedor Teste" }], chaves: { "forn|Fornecedor Teste": { nome: "Fornecedor Teste", grupo: "forn", banco: "Banco Fictício", chaveTipo: "TELEFONE", chave: "(00) 90000-0000", favorecido: "Titular Fictício da Silva" } } };
  const lanc = (a, valor) => ({ lf_T: { id: "T", nome: "Revendedora T", numeroAcerto: 9, linhas: [{ pid: "pt", data: "2026-12-10", tipo: "pagamento", forma: "pix", valor, parcelas: 1, partes: [{ ok: false, valor, descricao: "Fornecedor Teste", comprovante: { url: "/api/arquivo/" + a, nome: a } }] }] } });
  const pNovo = RES.planejarResolucao({ lfs: lanc(A2, 777), dps: {}, leituras, cp }).acertos[0], soAntiga = RES.planejarResolucao({ lfs: lanc(A2, 111), dps: {}, leituras: { [A]: leituras[A] }, cp }).acertos[0];
  return antesDoFim && B.leitura.get(A).leitura.valor === 111 && B.leitura.get(A2).leitura.valor === 777 && pNovo.acoes[0].tipo === "confirmar" && pNovo.acoes[0].arq === A2 && soAntiga.acoes.length === 0 && soAntiga.pendencias[0].grupo === "sem_leitura" || { pNovo, soAntiga }; });

// 4. teto do mês
await t("14 teto do mês atingido: a IA não é chamada, o arquivo volta para a fila e a tentativa é devolvida", async () => { zera({ orcamentoMensal: 1 }); const le = leitor(() => boa(100));
  B.leitura.set(arq(90), { versao: 1, leitura: lido(1), modelo: "x", entrada: 5e8, saida: 1e7, criado_em: new Date().toISOString() });
  await R.enfileirar([A]); const r = await R.lerNovos({ arquivos: [A], deps: le.deps }), x = B.fila.get(A), im = B.estado.get("rc_imediato");
  return le.chamadas.length === 0 && r.parouOrcamento === true && x.tentativas === 0 && x.claim === null && im.parouOrcamento === true || { r, x, im }; });
await t("15 o teto conta os tokens das tentativas que falharam e é conferido antes de cada grupo de 4", async () => { zera({ orcamentoMensal: 1 }); const le = leitor(() => ({ obj: "texto solto", uso: { entrada: 5e8, saida: 0 } }));
  const nove = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => arq(20 + n)); await R.enfileirar(nove); const r = await R.lerNovos({ arquivos: nove, deps: le.deps });
  return le.chamadas.length === 4 && r.parouOrcamento === true && r.erros.length === 4 && nove.slice(4).every((a) => B.fila.get(a).tentativas === 0) && nove.slice(0, 4).every((a) => B.fila.get(a).tentativas === 1) || { chamadas: le.chamadas.length, r }; });

// 5. revisões das 12h e das 17h de Brasília: reaproveitam as leituras guardadas
const H = (hhmm) => Date.parse("2026-12-10T" + hhmm + ":00-03:00");
await t("16 revisão agendada: roda só às 12h e às 17h de Brasília, uma vez em cada horário", async () => { zera(); const le = leitor(() => boa(100)); B.modulos.pag = { lf_X: lf("X", [A]) };
  const antes = await R.rodarRoboComprovantes({ agora: H("11:59"), deps: le.deps }), doze = await R.rodarRoboComprovantes({ agora: H("12:00"), deps: le.deps }), dozeDez = await R.rodarRoboComprovantes({ agora: H("12:10"), deps: le.deps });
  const dezessete = await R.rodarRoboComprovantes({ agora: H("17:01"), deps: le.deps }), noite = await R.rodarRoboComprovantes({ agora: H("21:00"), deps: le.deps });
  return doze.rodou === true && dozeDez.rodou === false && /Fora do horário/.test(dozeDez.motivo) && dezessete.rodou === true && noite.rodou === false && D.CFG_PADRAO.horarios.join() === "12:00,17:00" && (antes.rodou === false || antes.ts === H("11:59")) || { antes: antes.motivo, doze: doze.rodou, dozeDez, dezessete: dezessete.rodou, noite }; });
await t("17 revisão sem arquivo novo: usa as leituras guardadas, não chama a IA e marca leituraEfetiva:false (execução separada da leitura de fato)", async () => { zera(); const le = leitor(() => boa(100));
  B.modulos.pag = { lf_X: lf("X", [A, A2]) }; B.leitura.set(A, { versao: 1, leitura: lido(100), modelo: "x", entrada: 900, saida: 90, criado_em: new Date().toISOString() });
  const r = await R.rodarRoboComprovantes({ agora: H("12:00"), por: "Robô de comprovantes (agendado)", deps: le.deps }); await R.registrarTick("revisao", r); const u = B.estado.get("rc_ultima"), tk = B.estado.get("rc_tick");
  return r.rodou === true && le.chamadas.length === 0 && r.iaUsada === false && r.lidos === 0 && r.leituraEfetiva === false && r.leiturasGuardadas === 1 && r.restamSemLeitura === 1 && u.ts === H("12:00") && u.leituraEfetiva === false && tk.tipo === "revisao" && tk.leituraEfetiva === false && r.classe.total >= 1 || { r: { rodou: r.rodou, iaUsada: r.iaUsada, lidos: r.lidos, ef: r.leituraEfetiva, lg: r.leiturasGuardadas, resta: r.restamSemLeitura, erro: r.erro, classe: r.classe }, tk, chamadas: le.chamadas.length }; });
await t("18 execução pedida por pessoa (Executar agora): lê o que falta até o limite manual e marca leituraEfetiva:true", async () => { zera({ limiteManual: 1 }); const le = leitor(() => boa(100)); B.modulos.pag = { lf_X: lf("X", [A, A2]) };
  const r = await R.rodarRoboComprovantes({ forcar: true, agora: H("09:00"), por: "Robô de comprovantes (Financeiro Teste)", deps: le.deps });
  return r.rodou === true && le.chamadas.length === 1 && r.lidos === 1 && r.leituraEfetiva === true && r.restamSemLeitura === 1 && B.estado.get("rc_ultima").por === "Robô de comprovantes (Financeiro Teste)" || { lidos: r.lidos, ef: r.leituraEfetiva, erro: r.erro, chamadas: le.chamadas.length }; });
await t("19 duas revisões ao mesmo tempo: a trava deixa uma só", async () => { zera(); const le = leitor(() => boa(100)); B.modulos.pag = { lf_X: lf("X", [A]) };
  const [a, b] = await Promise.all([R.rodarRoboComprovantes({ agora: H("12:00"), deps: le.deps }), R.rodarRoboComprovantes({ agora: H("12:00"), deps: le.deps })]);
  return [a, b].filter((x) => x.rodou).length === 1 && [a, b].some((x) => /andamento|Fora do horário/.test(x.motivo || "")) || [a.rodou, a.motivo, b.rodou, b.motivo]; });

// 6. estado fora do módulo pag, gravação desligada, agendador autenticado, modelo e versão
await t("20 o estado do robô fica na tabela própria: nenhuma escrita no módulo pag (nem em outro módulo) em todo o teste", async () => B.escritasModulo === 0 && [...B.estado.keys()].every((k) => /^rc_/.test(k)) && !Object.keys(B.modulos.pag).some((k) => /^rc_/.test(k)) && B.sqlDesconhecido.length === 0 || { escritas: B.escritasModulo, sql: B.sqlDesconhecido });
await t("21 gravação automática continua desligada por padrão (resolver e gravarOficial) e o servidor não chama a resolução", async () => { const fonte = fs.readFileSync("src/server/robo-comprovantes.js", "utf8");
  return D.CFG_PADRAO.resolver === false && D.CFG_PADRAO.gravarOficial === false && D.cfgDe({}).resolver === false && !/aplicarResolucao|planejarResolucao/.test(fonte); });
await t("22 agendador autenticado: a rota exige o segredo no cabeçalho, nunca o devolve nem o aceita pela URL", async () => { const rota = fs.readFileSync("app/api/automatico/comprovantes/route.js", "utf8");
  return /const ehCron = !!segredo && h === "Bearer " \+ segredo;/.test(rota) && /process\.env\.CRON_SECRET/.test(rota) && !/searchParams\.get\(["'](segredo|secret|token|cron)/i.test(rota) && !/json\([^)]*segredo/.test(rota) && !/deps/.test(rota) && /if \(!ehCron && !eu\) return erro\(/.test(rota); });
await t("23 nenhuma rota, gancho ou agendador passa o leitor simulado (deps)", async () => ["app/api/automatico/comprovantes/route.js", "app/api/comprovantes/leitura/route.js", "src/server/robo-comprovantes-gancho.js", "scripts/robo-comprovantes.mjs"].every((f) => !/\bdeps\b/.test(fs.readFileSync(f, "utf8"))));
await t("24 modelo do leitor e versão da leitura inalterados", async () => L.MODELO_LEITOR === "claude-sonnet-5-5" && L.VERSAO_LEITURA === 1);

// 7. releitura só da chave Pix (reler:"chave"), com leitor simulado
await t("25 reler a chave: pede só a chave, junta chave, agência e conta e NÃO muda valor, data, nome, documento nem banco", async () => { zera(); B.leitura.set(A, { versao: 1, leitura: lido(900, { beneficiario: { nome: "Titular Fictício da Silva", doc: "***.111.222-**", banco: "Banco Fictício" } }), modelo: "claude-sonnet-5-5", entrada: 1000, saida: 100, criado_em: new Date().toISOString() });
  const le = leitor({ [A]: { obj: { legivel: true, valor: 1, beneficiario: { nome: "OUTRO NOME", doc: "000", banco: "Outro Banco", chave: "(00) 9****-0000", chave_tipo: "telefone", agencia: "0001", conta: "12345-6" } }, uso: { entrada: 700, saida: 30 } } });
  const r = await L.lerComprovante(A, { confirmo: true, reler: "chave", deps: le.deps }), g = B.leitura.get(A), b = g.leitura.beneficiario;
  return le.pedidos[0] === L.PEDIDO_CHAVE && r.deCache === false && g.versao === 1 && g.leitura.valor === 900 && g.leitura.data === "2026-12-10" && b.nome === "Titular Fictício da Silva" && b.doc === "***.111.222-**" && b.banco === "Banco Fictício" && b.chave === "(00) 9****-0000" && b.chave_tipo === "telefone" && b.agencia === "0001" && b.conta === "12345-6" && g.leitura.releitura.campo === "chave" && g.leitura.releitura.campos.join() === "chave,chave_tipo,agencia,conta" && g.entrada === 700 || { b, rel: g.leitura.releitura }; });
await t("26 relê uma vez só; leitura que já tem a chave não é relida; sem reler vale o guardado; sem confirmação de custo não lê", async () => { const le = leitor(() => boa(1));
  const de2 = await L.lerComprovante(A, { confirmo: true, reler: "chave", deps: le.deps }), semReler = await L.lerComprovante(A, { confirmo: true, deps: le.deps });
  B.leitura.set(A3, { versao: 1, leitura: lido(50), modelo: "x", entrada: 1, saida: 1, criado_em: new Date().toISOString() }); let recusou = false; try { await L.lerComprovante(A3, { reler: "chave", deps: le.deps }); } catch (e) { recusou = /confirmação de custo/.test(e.message); }
  let invalido = false; try { await L.lerComprovante("../../etc/passwd", { confirmo: true, deps: le.deps }); } catch (e) { invalido = /inválido/.test(e.message); }
  return de2.deCache === true && semReler.deCache === true && recusou && invalido && le.chamadas.length === 0 || { de2: de2.deCache, semReler: semReler.deCache, recusou, invalido, chamadas: le.chamadas }; });
await t("27 leitura de versão antiga não vale: o arquivo é lido de novo; PDF segue como documento", async () => { zera(); B.leitura.set(PDF, { versao: 0, leitura: lido(5), modelo: "x", entrada: 1, saida: 1, criado_em: new Date().toISOString() }); const le = leitor({ [PDF]: boa(88) });
  const r = await L.lerComprovante(PDF, { confirmo: true, deps: le.deps }); return r.deCache === false && le.de(PDF) === 1 && B.leitura.get(PDF).versao === 1 && B.leitura.get(PDF).leitura.valor === 88; });

console.log(falha ? "FALHOU: " + falha + " de " + (ok + falha) : "robô · ciclo de leitura: " + ok + " OK, 0 falha(s)");
process.exit(falha ? 1 : 0);
