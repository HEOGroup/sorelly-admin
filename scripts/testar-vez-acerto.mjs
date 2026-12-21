// A VEZ DO ACERTO (botão Assumir) NO SERVIDOR, pelo CAMINHO REAL (sem o modo simulação): src/server/direcionador.js e a conferência da vez em src/server/edicao-acerto.js.
// Prova: dois operadores no mesmo instante (só um ganha, o outro vê o nome), renovação, expiração, aba fechada, perda de rede, antigo titular tentando salvar (409),
// liberação e retomada pelo segundo, e DUAS INSTÂNCIAS do servidor (dois processos, memórias separadas, um banco só).
// Sem banco de verdade e sem .env: banco de mentira em memória (scripts/lib/banco-mentira-edicao.mjs). Todos os nomes, contas e valores são FICTÍCIOS.
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-vez-acerto.mjs
import { fork } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { criarBanco, instalarPool, servirFilho, sorteio } from "./lib/banco-mentira-edicao.mjs";
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; globalThis.window = { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
const aqui = path.dirname(fileURLToPath(import.meta.url));
let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("FALHOU: " + n + (x !== undefined ? " -> " + JSON.stringify(x) : "")); } };
const avisoOriginal = console.warn; console.warn = () => {};

const arq = (n) => ({ nome: n + ".jpg", url: "/api/arquivo/ar_" + n.padEnd(32, "0") + ".jpg" });
const lfConf = (id, valor) => ({ id, linhas: [{ tipo: "pagamento", forma: "pix", valor, isento: false, parcelas: 1, data: "2026-01-10", enviada: true, partes: [{ descricao: "Conta Fictícia A", valor, comprovante: arq("c" + id.slice(-3).toLowerCase()), ok: false }] }] });
const modulos = () => ({ cp: { destinos: [] }, pf: { fornecedores: [], lancamentos: [], pedidos: [] },
  pag: { lf_LFVEZ_A: lfConf("LFVEZ_A", 100), lf_LFVEZ_B: lfConf("LFVEZ_B", 200), lf_LFVEZ_C: lfConf("LFVEZ_C", 300), lf_LFVEZ_D: lfConf("LFVEZ_D", 400), lf_LFVEZ_E: lfConf("LFVEZ_E", 500) } });
const FIN1 = { id: "conta-fin-1", nome: "Operadora Um", perfil: "MEMBER", setores: ["financeiro"], pessoaId: 901 };
const FIN2 = { id: "conta-fin-2", nome: "Operadora Dois", perfil: "MEMBER", setores: ["financeiro"], pessoaId: 902 };
const corpo = (id, valorCent) => ({ lfId: id, vez: "AUTO_" + id, linhas: [{ de: [{ i: 0, j: 0 }], forma: "pix", parcelas: 1, valorCent, data: "", conta: null }] });

const db = instalarPool(criarBanco(modulos()));
const { pegarTrava, soltarTrava, lerTravas, TRAVA_MS, travaViva } = await import("@/server/direcionador");
const { editarAcerto } = await import("@/server/edicao-acerto");
const { MOTIVOS_EDITAR } = await import("@/apps/montagem/domain/permissao-editar-acerto");
const editar = async (eu, b) => { try { return { cod: 200, r: await editarAcerto(eu, b) }; } catch (e) { return { cod: e.statusCode || 500, erro: String((e && e.message) || e) }; } };
const valorDe = (id) => db.mod.pag["lf_" + id].linhas[0].valor;

// ---------- 1. A VEZ NO BANCO (um comando só), relógio do banco ----------
t("a vez dura 45 s sem renovar", TRAVA_MS === 45000 && travaViva({ uid: "x", em: 0 }, 44999) && !travaViva({ uid: "x", em: 0 }, 45000));
let r = await pegarTrava("AUTO_LFVEZ_A", FIN1);
t("acerto livre: quem clica em Assumir fica com a vez", r.ok === true && r.por === "Operadora Um");
r = await pegarTrava("AUTO_LFVEZ_A", FIN2);
t("segunda pessoa: não fica com a vez e recebe o nome de quem está com o acerto", r.ok === false && r.por === "Operadora Um", r);
let l = await lerTravas(["AUTO_LFVEZ_A", "AUTO_LFVEZ_B"], FIN2);
t("leitura da segunda pessoa: mostra o nome e que não é dela; acerto livre não aparece", JSON.stringify(l) === JSON.stringify({ AUTO_LFVEZ_A: { por: "Operadora Um", minha: false } }), l);
l = await lerTravas(["AUTO_LFVEZ_A"], FIN1);
t("leitura de quem assumiu: é dela", l.AUTO_LFVEZ_A && l.AUTO_LFVEZ_A.minha === true);
// renovação (a tela renova a cada 15 s)
db.relogio.t += 30000; r = await pegarTrava("AUTO_LFVEZ_A", FIN1);
t("renovação aos 30 s: continua com a mesma pessoa", r.ok === true);
db.relogio.t += 30000; r = await pegarTrava("AUTO_LFVEZ_A", FIN2);
t("60 s depois do Assumir, renovada aos 30 s: a segunda pessoa continua barrada", r.ok === false && r.por === "Operadora Um");
// expiração (perda de rede, navegador fechado sem avisar): 45 s sem renovar
await pegarTrava("AUTO_LFVEZ_A", FIN1); db.relogio.t += 44999; l = await lerTravas(["AUTO_LFVEZ_A"], FIN2);
t("44,999 s sem renovar: a vez ainda vale", !!l.AUTO_LFVEZ_A);
db.relogio.t += 2; l = await lerTravas(["AUTO_LFVEZ_A"], FIN2);
t("passou de 45 s sem renovar: a vez venceu (ninguém aparece com o acerto)", !l.AUTO_LFVEZ_A, l);
r = await pegarTrava("AUTO_LFVEZ_A", FIN2);
t("vez vencida: a segunda pessoa assume", r.ok === true && r.por === "Operadora Dois");
r = await pegarTrava("AUTO_LFVEZ_A", FIN1);
t("antiga titular volta (rede voltou): não recupera a vez e vê o nome da nova", r.ok === false && r.por === "Operadora Dois", r);
// soltar (trocou de acerto, saiu da tela, fechou a aba com aviso)
await soltarTrava("AUTO_LFVEZ_A", FIN1); l = await lerTravas(["AUTO_LFVEZ_A"], FIN1);
t("soltar a vez de outra pessoa não faz nada", l.AUTO_LFVEZ_A && l.AUTO_LFVEZ_A.por === "Operadora Dois");
await soltarTrava("AUTO_LFVEZ_A", FIN2); l = await lerTravas(["AUTO_LFVEZ_A"], FIN1);
t("quem está com a vez solta: o acerto fica livre na hora", !l.AUTO_LFVEZ_A);
r = await pegarTrava("AUTO_LFVEZ_A", FIN1);
t("liberado: a outra pessoa retoma", r.ok === true); await soltarTrava("AUTO_LFVEZ_A", FIN1);
// entradas ruins
const codigo = async (f) => { try { await f(); return 200; } catch (e) { return e.statusCode || 500; } };
t("acerto com identificação inválida é recusado (400)", (await codigo(() => pegarTrava("a b;drop", FIN1))) === 400 && (await codigo(() => pegarTrava("", FIN1))) === 400);
t("conta sem identificação não assume (403)", (await codigo(() => pegarTrava("AUTO_LFVEZ_A", { nome: "Sem id" }))) === 403 && (await codigo(() => pegarTrava("AUTO_LFVEZ_A", null))) === 403);
t("nenhum Assumir mexe em módulo (só na linha da vez)", db.commits === 0 && Object.keys(db.versao).every((m) => db.versao[m] === 1));
// a vez é da CONTA: a mesma conta em duas abas continua com a vez nas duas (documentado no relatório)
r = await pegarTrava("AUTO_LFVEZ_A", FIN1); const r2 = await pegarTrava("AUTO_LFVEZ_A", { ...FIN1 });
t("a vez é da conta: a mesma conta em outra aba renova a mesma vez", r.ok && r2.ok); await soltarTrava("AUTO_LFVEZ_A", FIN1);

// ---------- 2. MESMO INSTANTE: muitos operadores clicam juntos, em várias rodadas com atrasos sorteados (semente fixa) ----------
{ const S = sorteio(20261220); let rodadasCertas = 0, nomesCertos = 0; const RODADAS = 40, N = 12;
  db.antes = async () => { const n = S.int(0, 3); for (let i = 0; i < n; i++) await null; };   // cada comando demora um número sorteado de passos
  for (let k = 0; k < RODADAS; k++) {
    const id = "AUTO_RODADA_" + k, gente = Array.from({ length: N }, (_, i) => ({ id: "conta-" + k + "-" + i, nome: "Operador " + i, perfil: "MEMBER", setores: ["financeiro"] }));
    const res = await Promise.all(gente.map((eu) => pegarTrava(id, eu))), ganhou = res.filter((x) => x.ok);
    if (ganhou.length === 1) rodadasCertas++;
    if (ganhou.length === 1 && res.filter((x) => !x.ok).every((x) => x.por === ganhou[0].por)) nomesCertos++;
  }
  db.antes = null;
  t("12 operadores no mesmo instante, 40 rodadas: em TODAS só um fica com a vez", rodadasCertas === RODADAS, rodadasCertas);
  t("nas 40 rodadas, todos os outros recebem o nome de quem ganhou", nomesCertos === RODADAS, nomesCertos);
}

// ---------- 3. ANTIGO TITULAR TENTA SALVAR (Editar acerto, servidor) ----------
// 3a. perdeu a rede, a vez venceu e outra pessoa assumiu: o salvar da antiga titular é recusado com o nome
await pegarTrava("AUTO_LFVEZ_A", FIN1);
db.relogio.t += 50000;   // 50 s sem renovar
await pegarTrava("AUTO_LFVEZ_A", FIN2);
let foto = db.foto();
r = await editar(FIN1, corpo("LFVEZ_A", 9000));
t("antiga titular salva depois de perder a vez para outra pessoa: 409 com o nome", r.cod === 409 && /Operadora Dois está com este acerto/.test(r.erro), r);
t("recusa não grava nada (módulos, versões, histórico e anexos iguais)", db.foto() === foto && valorDe("LFVEZ_A") === 100);
r = await editar(FIN2, corpo("LFVEZ_A", 9000));
t("a nova titular salva", r.cod === 200 && valorDe("LFVEZ_A") === 90, r);
await soltarTrava("AUTO_LFVEZ_A", FIN2);
// 3b. a vez venceu e ninguém assumiu: a equipe do Financeiro precisa Assumir de novo
await pegarTrava("AUTO_LFVEZ_B", FIN1); db.relogio.t += 50000; foto = db.foto();
r = await editar(FIN1, corpo("LFVEZ_B", 15000));
t("vez vencida sem outra pessoa: 409 pedindo o Assumir, nada gravado", r.cod === 409 && r.erro === MOTIVOS_EDITAR.semVez && db.foto() === foto, r);
await pegarTrava("AUTO_LFVEZ_B", FIN1); r = await editar(FIN1, corpo("LFVEZ_B", 15000));
t("assumiu de novo: salva", r.cod === 200 && valorDe("LFVEZ_B") === 150); await soltarTrava("AUTO_LFVEZ_B", FIN1);
// 3c. CORRIDA: a vez vale quando o servidor confere e vence ANTES da gravação; outra pessoa assume nesse intervalo. A gravação da antiga titular não pode entrar.
await pegarTrava("AUTO_LFVEZ_C", FIN1); db.relogio.t += 44000;   // faltava 1 s para vencer quando o Salvar chegou
let entrou = false; foto = db.foto();
db.antes = async (i) => { if (i.sql === "begin" && !entrou) { entrou = true; db.antes = null; db.relogio.t += 2000; await pegarTrava("AUTO_LFVEZ_C", FIN2); } };   // a vez vence e a segunda pessoa assume entre a conferência e a gravação
r = await editar(FIN1, corpo("LFVEZ_C", 25000)); db.antes = null;
t("corrida: a vez venceu e outra pessoa assumiu entre a conferência e a gravação: 409 com o nome", entrou && r.cod === 409 && /Operadora Dois está com este acerto/.test(r.erro), { entrou, r });
t("corrida: a gravação da antiga titular não entrou", valorDe("LFVEZ_C") === 300 && db.foto() === foto, valorDe("LFVEZ_C"));
l = await lerTravas(["AUTO_LFVEZ_C"], FIN2);
t("corrida: a vez continua com a segunda pessoa", l.AUTO_LFVEZ_C && l.AUTO_LFVEZ_C.minha === true); await soltarTrava("AUTO_LFVEZ_C", FIN2);
// 3d. CORRIDA sem outra pessoa: a vez vence entre a conferência e a gravação; a gravação renova a vez de quem está salvando (ninguém entra no meio)
await pegarTrava("AUTO_LFVEZ_D", FIN1); db.relogio.t += 44000; entrou = false;
db.antes = async (i) => { if (i.sql === "begin" && !entrou) { entrou = true; db.antes = null; db.relogio.t += 2000; } };
r = await editar(FIN1, corpo("LFVEZ_D", 39000)); db.antes = null;
l = await lerTravas(["AUTO_LFVEZ_D"], FIN2);
t("a gravação renova a vez de quem salva: logo depois de salvar, o acerto continua com ela", r.cod === 200 && valorDe("LFVEZ_D") === 390 && l.AUTO_LFVEZ_D && l.AUTO_LFVEZ_D.por === "Operadora Um", { r, l });
r = await pegarTrava("AUTO_LFVEZ_D", FIN2);
t("e a segunda pessoa continua barrada até a vez ser solta ou vencer", r.ok === false); await soltarTrava("AUTO_LFVEZ_D", FIN1);
// 3e. dois operadores salvam o MESMO acerto no mesmo instante (a segunda ainda não viu que perdeu a vez): só uma gravação entra
await pegarTrava("AUTO_LFVEZ_E", FIN1);
const [e1, e2] = await Promise.all([editar(FIN1, corpo("LFVEZ_E", 41000)), editar(FIN2, corpo("LFVEZ_E", 42000))]);
t("dois salvamentos juntos no mesmo acerto: entra só o de quem está com a vez", e1.cod === 200 && e2.cod === 409 && valorDe("LFVEZ_E") === 410, { e1: e1.cod, e2: e2.cod, valor: valorDe("LFVEZ_E") });
await soltarTrava("AUTO_LFVEZ_E", FIN1);

// ---------- 4. DUAS INSTÂNCIAS DO SERVIDOR (dois processos, um banco) ----------
const instancia = (modo, banco) => new Promise((pronto, erro) => {
  const f = fork(path.join(aqui, "lib", "instancia-edicao.mjs"), [modo], { execArgv: ["--import", pathToFileURL(path.join(aqui, "lib", "alias-src.mjs")).href, "--no-warnings"], stdio: ["ignore", "ignore", "inherit", "ipc"] });
  if (banco) servirFilho(banco, f);
  let n = 0; const espera = new Map();
  f.on("message", (m) => { if (m && m.t === "pronto") pronto({ cmd: (acao, x) => new Promise((okk) => { const k = ++n; espera.set(k, okk); f.send(Object.assign({ t: "cmd", n: k, acao }, x)); }), fim: () => f.disconnect() });
    else if (m && m.t === "cmd-r") { const e = espera.get(m.n); if (e) { espera.delete(m.n); e(m.erro ? { erro: m.erro } : { r: m.r }); } } });
  f.on("error", erro);
});
{ const banco2 = criarBanco(modulos());
  const [i1, i2] = await Promise.all([instancia("real", banco2), instancia("real", banco2)]);
  let umSo = 0, nome = 0; const N = 25;
  for (let k = 0; k < N; k++) {
    const id = "AUTO_INST_" + k, [a, b] = await Promise.all([i1.cmd("pegar", { id, eu: FIN1 }), i2.cmd("pegar", { id, eu: FIN2 })]);
    if (a.r && b.r && (a.r.ok ? 1 : 0) + (b.r.ok ? 1 : 0) === 1) umSo++;
    const perdeu = a.r && !a.r.ok ? a.r : b.r && !b.r.ok ? b.r : null, ganhou = a.r && a.r.ok ? "Operadora Um" : "Operadora Dois";
    if (perdeu && perdeu.por === ganhou) nome++;
  }
  t("duas instâncias, 25 acertos, as duas pessoas clicam no mesmo instante (uma em cada instância): sempre só uma ganha", umSo === N, umSo);
  t("duas instâncias: quem perde recebe o nome de quem ganhou na outra instância", nome === N, nome);
  let a = await i1.cmd("pegar", { id: "AUTO_LFVEZ_A", eu: FIN1 });
  let lb = await i2.cmd("ler", { ids: ["AUTO_LFVEZ_A"], eu: FIN2 });
  t("a instância 2 lê a vez assumida na instância 1", a.r.ok === true && lb.r.AUTO_LFVEZ_A && lb.r.AUTO_LFVEZ_A.por === "Operadora Um" && lb.r.AUTO_LFVEZ_A.minha === false, lb);
  let eb = await i2.cmd("editar", { eu: FIN2, b: corpo("LFVEZ_A", 7000) });
  t("a instância 2 recusa o salvar de quem não está com a vez (409 com o nome)", !!eb.erro && eb.erro.status === 409 && /Operadora Um está com este acerto/.test(eb.erro.msg), eb);
  let ea = await i2.cmd("editar", { eu: FIN1, b: corpo("LFVEZ_A", 7000) });
  t("quem assumiu na instância 1 salva pela instância 2 (a vez não mora na memória de uma instância)", !!ea.r && ea.r.ok === true && banco2.mod.pag.lf_LFVEZ_A.linhas[0].valor === 70, ea);
  await i1.cmd("soltar", { id: "AUTO_LFVEZ_A", eu: FIN1 });
  a = await i2.cmd("pegar", { id: "AUTO_LFVEZ_A", eu: FIN2 }); eb = await i1.cmd("editar", { eu: FIN2, b: corpo("LFVEZ_A", 6000) });
  t("liberou na instância 1: a segunda pessoa assume na 2 e salva pela 1", a.r.ok === true && !!eb.r && eb.r.ok === true && banco2.mod.pag.lf_LFVEZ_A.linhas[0].valor === 60, eb);
  // dois salvamentos do mesmo acerto, um em cada instância, no mesmo instante: a linha do módulo é travada no banco, só um entra
  await i1.cmd("pegar", { id: "AUTO_LFVEZ_B", eu: FIN1 });
  const [s1, s2] = await Promise.all([i1.cmd("editar", { eu: FIN1, b: corpo("LFVEZ_B", 21000) }), i2.cmd("editar", { eu: FIN2, b: corpo("LFVEZ_B", 22000) })]);
  t("duas instâncias salvando o mesmo acerto juntas: entra só o de quem tem a vez", !!s1.r && !!s2.erro && s2.erro.status === 409 && banco2.mod.pag.lf_LFVEZ_B.linhas[0].valor === 210, { s1, s2 });
  i1.fim(); i2.fim();
}
// MODO SIMULAÇÃO (3110): a vez fica na memória do processo. Com DOIS processos não há exclusão: fica registrado como limite do modo simulação (a produção nunca usa este modo).
{ const [m1, m2] = await Promise.all([instancia("simulacao", null), instancia("simulacao", null)]);
  const [a, b] = await Promise.all([m1.cmd("pegar", { id: "AUTO_SIM_1", eu: FIN1 }), m2.cmd("pegar", { id: "AUTO_SIM_1", eu: FIN2 })]);
  t("limite conhecido do modo simulação: em dois processos as duas pessoas ganham (a vez é da memória de cada processo)", a.r.ok === true && b.r.ok === true, { a, b });
  const c = await m1.cmd("pegar", { id: "AUTO_SIM_1", eu: FIN2 });
  t("modo simulação, mesmo processo: a exclusão vale", c.r.ok === false && c.r.por === "Operadora Um", c);
  m1.fim(); m2.fim();
}

console.warn = avisoOriginal;
console.log("vez do acerto: " + ok + " OK, " + falha + " falha(s)");
process.exit(falha ? 1 : 0);
